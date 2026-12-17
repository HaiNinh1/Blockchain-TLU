/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 1 · ĐỒNG THUẬN]  engine.ts — BỘ MÁY BỎ PHIẾU (thuật toán Tendermint)
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Điều khiển quy trình: đề xuất → prevote → precommit →
                       chốt, có KHOÁ block (locking) để không bao giờ phân nhánh.
   • Ai gọi file này?  network/node.ts (khởi động, đưa bản tin nhận được vào)
   • File này gọi ai?  core/blockchain.ts, consensus/vote.ts, consensus/proposal.ts,
                       consensus/signer.ts, ledger/mempool.ts
   • Đọc từ đâu?       applyRules() ở PHẦN E — mục lục các quy tắc, mỗi quy tắc một hàm.

   🔁 MỘT CHIỀU CAO (tạo ra ĐÚNG MỘT block) gồm một hoặc nhiều VÒNG, mỗi vòng:
     ① PROPOSE   leader của (height, round) gửi đề xuất CÓ CHỮ KÝ.
                 Nếu đã có "block hợp lệ" từ vòng trước (validBlock) thì PHẢI đề
                 xuất lại đúng block đó, kèm polRound = vòng block đó đạt 2/3 prevote.
     ② PREVOTE   mỗi validator bầu cho block nếu: block hợp lệ VÀ (mình chưa khoá,
                 hoặc đang khoá đúng block này, hoặc có bằng chứng 2/3 prevote mới
                 hơn lúc mình khoá). Ngược lại bầu NIL.
     ③ PRECOMMIT thấy ≥ 2/3 prevote cho block B ⇒ KHOÁ B (lockedBlock = B) rồi
                 precommit B. Thấy ≥ 2/3 prevote NIL ⇒ precommit NIL.
     ④ COMMIT    thấy ≥ 2/3 precommit cho B (ở bất kỳ vòng nào) ⇒ chốt B.
     ⏰ Mỗi bước có thời gian chờ, tăng dần theo vòng. Hết giờ mà chưa chốt
        ⇒ sang vòng mới, leader mới (VIEW CHANGE).
     ⏩ Thấy f+1 validator đã ở vòng cao hơn ⇒ nhảy lên vòng đó luôn.

   ❓ VÌ SAO PHẢI KHOÁ? (lỗi của phiên bản trước)
      Vòng 0: A, B, C precommit X nhưng chỉ A nhận đủ 3 phiếu và chốt X. B, C, D
      hết giờ sang vòng 1. Nếu không có khoá, B, C, D có thể bầu và chốt block Y
      ⇒ CÙNG CHIỀU CAO HAI BLOCK KHÁC NHAU — chuỗi phân nhánh, tiền bị chi hai lần.
      Có khoá: B, C đã precommit X nên đang khoá X ⇒ không prevote Y ⇒ Y không đủ
      2/3. Leader sau thấy X là validBlock nên đề xuất lại X ⇒ cả mạng chốt X.
      (Xem test "KỊCH BẢN PHÂN NHÁNH CỦA BẢN CŨ" trong tests/consensus.test.ts)

   📖 Cài đặt theo: E. Buchman, J. Kwon, Z. Milosevic, "The latest gossip on BFT
      consensus", 2018 — Algorithm 1.
   ═══════════════════════════════════════════════════════════════════════════ */
import type { Blockchain } from '../core/blockchain.js';
import type { Mempool } from '../ledger/mempool.js';
import { NIL, type Block, type ConsensusStep, type P2PMessage, type Proposal, type Vote, type VoteType } from '../types.js';
import { proposalSignBytes, verifyProposal } from './proposal.js';
import type { PrivValidator } from './signer.js';
import type { ValidatorSet } from './validatorSet.js';
import { majorityBlock, tally, verifyVote, voteSignBytes } from './vote.js';

export interface EngineConfig {
  /** Chờ đề xuất ở vòng 0 (ms); vòng r chờ thêm r × timeoutDeltaMs */
  timeoutProposeMs: number;
  /** Sau khi thấy 2/3 prevote lẫn lộn, chờ thêm trước khi precommit NIL */
  timeoutPrevoteMs: number;
  /** Sau khi thấy 2/3 precommit lẫn lộn, chờ thêm trước khi sang vòng mới */
  timeoutPrecommitMs: number;
  timeoutDeltaMs: number;
  /** Leader chờ một chút để gom thêm giao dịch trước khi đóng block */
  proposeDelayMs: number;
  /** Nghỉ sau khi chốt trước khi bắt đầu chiều cao mới */
  commitDelayMs: number;
  /** false = chỉ tạo block khi có giao dịch (mạng rảnh thì không phình chuỗi) */
  createEmptyBlocks: boolean;
  /** Chu kỳ gửi lại đề xuất/phiếu của chính mình (bù cho bản tin bị rơi) */
  rebroadcastMs: number;
  /** Độ lệch đồng hồ tối đa chấp nhận cho timestamp block */
  maxClockDriftMs: number;
}

export const DEFAULT_ENGINE_CONFIG: EngineConfig = {
  timeoutProposeMs: 3000,
  timeoutPrevoteMs: 1000,
  timeoutPrecommitMs: 1000,
  timeoutDeltaMs: 500,
  proposeDelayMs: 300,
  commitDelayMs: 300,
  createEmptyBlocks: false,
  rebroadcastMs: 2000,
  maxClockDriftMs: 15_000,
};

/** Trạng thái khoá cần nhớ qua lần khởi động lại (ghi vào file WAL) */
export interface LockState {
  height: number;
  lockedRound: number;
  lockedBlock?: Block;
  validRound: number;
  validBlock?: Block;
}

export interface EngineDeps {
  selfId: string;
  signer: PrivValidator;
  chain: Blockchain;
  mempool: Mempool;
  broadcast: (message: P2PMessage) => void;
  log: (event: string, message: string, detail?: Record<string, unknown>) => void;
  /** Gợi ý tầng mạng đồng bộ ngay (thấy block đã chốt mà mình chưa có) */
  requestSync?: () => void;
  /** Lưu/đọc trạng thái khoá */
  wal?: { load(): LockState | undefined; save(state: LockState): void };
  config?: Partial<EngineConfig>;
  now?: () => number;
}

export interface ConsensusEvent {
  at: number;
  event: string;
  message: string;
  height: number;
  round: number;
}

type TimeoutKind = 'propose' | 'prevote' | 'precommit' | 'build';
type ConsensusMessage = { type: 'proposal'; payload: Proposal } | { type: 'vote'; payload: Vote };

/** Số lần lặp tối đa trong một lần process() — xem applyRulesUntilStable() */
const MAX_RULE_REPEATS = 50;
/** Số bản tin đến sớm được cất lại — có giới hạn để kẻ xấu không làm đầy bộ nhớ */
const MAX_FUTURE_MESSAGES = 2000;

export class ConsensusEngine {
  // Vị trí hiện tại: đang làm block số mấy, vòng thứ mấy, bước nào
  height = 0;
  round = 0;
  step: ConsensusStep = 'propose';

  // Cấu hình, trạng thái bật/tắt, và tập validator của chiều cao hiện tại (đọc lại từ chuỗi khi sang block mới)
  private readonly config: EngineConfig;
  private running = false;
  private validators!: ValidatorSet;

  // KHOÁ: block mình đã precommit và vòng lúc khoá (−1 = chưa khoá)
  private lockedRound = -1;
  private lockedBlock?: Block;
  // BLOCK HỢP LỆ: block gần nhất được ≥ 2/3 prevote — tới lượt làm leader thì phải đề xuất lại block này
  private validRound = -1;
  private validBlock?: Block;

  // Dữ liệu đã nhận ở chiều cao hiện tại (xoá hết khi sang chiều cao mới)
  private proposals = new Map<number, Proposal>(); // vòng → đề xuất
  private blocks = new Map<string, Block>(); // mã băm → nội dung block
  private validationResults = new Map<string, string | null>(); // mã băm → lý do từ chối (null = hợp lệ)
  private votes = new Map<string, Vote>(); // "vòng:loại:validator" → phiếu

  // Đề xuất và phiếu do chính mình ký — giữ lại để gửi lại định kỳ, phòng khi bản tin bị rơi
  private ownProposal?: Proposal;
  private ownVotes: Vote[] = [];

  // Bản tin đến sớm, thuộc chiều cao sau — cất lại, tới chiều cao đó thì xử lý
  private futureMessages: ConsensusMessage[] = [];

  // Các việc chỉ làm một lần ở mỗi chiều cao (xem isFirstTime), và cờ "chiều cao này đã chốt xong"
  private doneOnce = new Set<string>();
  private decided = false;

  // Các hẹn giờ đang chạy, và khoá "loại:chiều cao:vòng" để không hẹn trùng
  private timers = new Set<NodeJS.Timeout>();
  private scheduledKeys = new Set<string>();
  private rebroadcastTimer?: NodeJS.Timeout;

  // Hai cờ chống process() chạy lồng vào chính nó (giải thích ở process())
  private processing = false;
  private needsRerun = false;

  // Nhật ký và số liệu cho giao diện — không ảnh hưởng tới đồng thuận
  readonly history: ConsensusEvent[] = [];
  stats = { blocksCommitted: 0, viewChanges: 0, votesReceived: 0, rejectedMessages: 0, equivocations: 0 };

  constructor(private readonly deps: EngineDeps) {
    this.config = { ...DEFAULT_ENGINE_CONFIG, ...deps.config };
  }

  private now(): number {
    return this.deps.now ? this.deps.now() : Date.now();
  }

  /* ═══════════════════════════════════════════════════════════════════════
     PHẦN A — CỬA RA VÀO (network/node.ts gọi các hàm này)
     ═══════════════════════════════════════════════════════════════════════ */
  start(): void {
    if (this.running) return;
    this.running = true;
    this.startHeight(this.deps.chain.nextHeight, true);
    this.rebroadcastTimer = setInterval(() => this.rebroadcast(), this.config.rebroadcastMs);
  }

  stop(): void {
    this.running = false;
    this.clearTimers();
    if (this.rebroadcastTimer) clearInterval(this.rebroadcastTimer);
    this.rebroadcastTimer = undefined;
  }

  get isRunning(): boolean {
    return this.running;
  }

  /** Có giao dịch mới trong hàng đợi */
  notifyNewTransaction(): void {
    if (!this.running || !this.isValidator() || this.step !== 'propose') return;
    if (this.isSelfLeader() && !this.ownProposal) this.schedule('build', this.config.proposeDelayMs);
    else this.ensureProposeTimer();
  }

  /** Chuỗi đã tiến lên nhờ đồng bộ từ peer */
  notifyChainAdvanced(): void {
    if (!this.running) return;
    if (this.deps.chain.nextHeight > this.height) this.startHeight(this.deps.chain.nextHeight, false);
  }

  handleProposal(proposal: Proposal): void {
    if (!this.running || !proposal || typeof proposal !== 'object') return;
    if (proposal.height > this.height) return this.bufferFuture({ type: 'proposal', payload: proposal });
    if (proposal.height < this.height || !this.isValidator()) return;
    if (this.addProposal(proposal)) this.process();
  }

  handleVote(vote: Vote): void {
    if (!this.running || !vote || typeof vote !== 'object') return;
    if (vote.height > this.height) return this.bufferFuture({ type: 'vote', payload: vote });
    if (vote.height < this.height || !this.isValidator()) return;
    if (this.addVote(vote)) this.process();
  }

  /** Ảnh chụp trạng thái cho API / giao diện */
  getState() {
    const validators = this.validators ?? this.deps.chain.validatorSet; // chưa start() thì lấy từ chuỗi
    const proposal = this.proposals.get(this.round);
    const proposalSummary = proposal
      ? {
          blockHash: shortHash(proposal.blockHash),
          proposer: proposal.proposer,
          polRound: proposal.polRound,
          txCount: proposal.block.transactions.length,
        }
      : null;
    return {
      height: this.height,
      round: this.round,
      step: this.step,
      leader: validators.leaderFor(this.height, this.round).id,
      isLeader: this.isSelfLeader(),
      isValidator: validators.has(this.deps.selfId),
      quorum: validators.quorum,
      validatorCount: validators.size,
      faultTolerance: validators.faultTolerance,
      lockedRound: this.lockedRound,
      lockedBlock: this.lockedBlock ? shortHash(this.lockedBlock.hash) : null,
      validRound: this.validRound,
      proposal: proposalSummary,
      prevotes: this.summarizeVotes('prevote'),
      precommits: this.summarizeVotes('precommit'),
      stats: { ...this.stats },
      history: this.history.slice(-40),
    };
  }

  private summarizeVotes(type: VoteType) {
    return this.votesOf(this.round, type)
      .map((vote) => ({
        validator: vote.validatorId,
        blockHash: vote.blockHash === NIL ? NIL : shortHash(vote.blockHash),
      }))
      .sort((a, b) => a.validator.localeCompare(b.validator));
  }

  /* ═══════════════════════════════════════════════════════════════════════
     PHẦN B — VÒNG ĐỜI: chiều cao mới → vòng mới
     ═══════════════════════════════════════════════════════════════════════ */
  /** @param restoring true = node vừa bật lên, cần nhớ lại khoá và vòng đã ký trước khi tắt */
  private startHeight(height: number, restoring: boolean): void {
    this.resetForHeight(height);
    const firstRound = restoring ? this.restoreAfterRestart(height) : 0;

    if (!this.isValidator()) {
      this.record('QUAN SÁT', `Block #${height}: node ${this.deps.selfId} không có quyền bỏ phiếu — chỉ đồng bộ chuỗi`);
      return;
    }
    this.startRound(firstRound);
    this.replayEarlyMessages(height);
    this.process();
  }

  /** Quên mọi thứ của chiều cao cũ, kể cả khoá: block ở chiều cao đó đã chốt nên khoá hết tác dụng */
  private resetForHeight(height: number): void {
    this.clearTimers();
    this.height = height;
    this.validators = this.deps.chain.validatorSet;
    this.proposals.clear();
    this.blocks.clear();
    this.validationResults.clear();
    this.votes.clear();
    this.ownProposal = undefined;
    this.ownVotes = [];
    this.doneOnce.clear();
    this.decided = false;
    this.lockedRound = -1;
    this.lockedBlock = undefined;
    this.validRound = -1;
    this.validBlock = undefined;
  }

  /**
   * Node bị tắt giữa chừng: đọc lại khoá đã lưu để không bầu cho block khác với block đang
   * khoá. Trả về vòng đã ký gần nhất, vì bộ ký không cho ký lùi về vòng cũ hơn.
   */
  private restoreAfterRestart(height: number): number {
    const savedLock = this.deps.wal?.load();
    if (savedLock && savedLock.height === height) {
      this.lockedRound = savedLock.lockedRound;
      this.lockedBlock = savedLock.lockedBlock;
      this.validRound = savedLock.validRound;
      this.validBlock = savedLock.validBlock;
      if (savedLock.lockedBlock) this.blocks.set(savedLock.lockedBlock.hash, savedLock.lockedBlock);
      if (savedLock.validBlock) this.blocks.set(savedLock.validBlock.hash, savedLock.validBlock);
    }
    const lastSigned = this.deps.signer.lastSigned;
    if (lastSigned && lastSigned.height === height) return lastSigned.round;
    return 0;
  }

  /** Xử lý các bản tin đến sớm của chiều cao này; bản tin của chiều cao sau nữa thì cất tiếp */
  private replayEarlyMessages(height: number): void {
    const readyMessages = this.futureMessages.filter((message) => message.payload.height === height);
    this.futureMessages = this.futureMessages.filter((message) => message.payload.height > height);
    for (const message of readyMessages) {
      if (message.type === 'proposal') this.addProposal(message.payload);
      else this.addVote(message.payload);
    }
  }

  private startRound(round: number): void {
    this.round = round;
    this.step = 'propose';
    this.ownProposal = undefined;
    const leader = this.validators.leaderFor(this.height, round);
    const isMe = leader.id === this.deps.selfId;
    this.record('VÀO VÒNG', `Block #${this.height} vòng ${round} — leader là ${leader.id}${isMe ? ' (chính tôi)' : ''}`);

    if (!isMe) {
      this.ensureProposeTimer();
    } else if (this.validBlock) {
      this.propose(this.validBlock, this.validRound); // BẮT BUỘC đề xuất lại block hợp lệ
    } else if (this.hasWork()) {
      this.schedule('build', this.config.proposeDelayMs);
    }
    // là leader mà không có việc → chờ giao dịch (notifyNewTransaction sẽ đánh thức)
  }

  /** Có lý do để chờ đề xuất không? (mạng rảnh hoàn toàn thì không bấm giờ, không đổi leader vô ích) */
  private hasWork(): boolean {
    return this.config.createEmptyBlocks || this.deps.mempool.size() > 0 || !!this.validBlock;
  }

  /** Bấm giờ chờ đề xuất — khi mình có việc, hoặc thấy đã có người hoạt động ở vòng này */
  private ensureProposeTimer(): void {
    if (this.step !== 'propose') return;
    const someoneVoted = [...this.votes.values()].some((vote) => vote.round === this.round);
    const roundIsActive = someoneVoted || this.proposals.has(this.round);
    if (this.hasWork() || roundIsActive) {
      this.schedule('propose', this.config.timeoutProposeMs + this.round * this.config.timeoutDeltaMs);
    }
  }

  /* ═══════════════════════════════════════════════════════════════════════
     PHẦN C — ① ĐỀ XUẤT
     ═══════════════════════════════════════════════════════════════════════ */
  private buildAndPropose(): void {
    if (!this.running || this.step !== 'propose' || !this.isSelfLeader() || this.ownProposal) return;
    if (this.validBlock) return this.propose(this.validBlock, this.validRound);
    const { block, rejected } = this.deps.chain.buildBlock({
      round: this.round,
      proposer: this.deps.selfId,
      privateKey: this.deps.signer.key.privateKey,
      candidates: this.deps.mempool.reap(this.deps.chain.genesis.params.maxTxPerBlock),
      now: this.now(),
    });
    if (rejected.length) this.deps.mempool.update([]); // dọn giao dịch không còn hợp lệ
    if (block.transactions.length === 0 && !this.config.createEmptyBlocks) return; // không còn gì để đóng
    this.propose(block, -1);
  }

  /** @param polRound −1 = block mới; ≥ 0 = đề xuất lại block đã đạt 2/3 prevote ở vòng polRound */
  private propose(block: Block, polRound: number): void {
    const unsignedProposal = {
      chainId: this.deps.chain.chainId,
      height: this.height,
      round: this.round,
      polRound,
      blockHash: block.hash,
      proposer: this.deps.selfId,
    };
    let signature: string;
    try {
      signature = this.deps.signer.sign(this.height, this.round, 'proposal', proposalSignBytes(unsignedProposal));
    } catch (error) {
      this.record('TỪ CHỐI KÝ', (error as Error).message);
      return;
    }
    const proposal: Proposal = { ...unsignedProposal, signature, block };
    this.ownProposal = proposal;

    const hash = shortHash(block.hash);
    const txCount = block.transactions.length;
    this.record(
      '① ĐỀ XUẤT',
      polRound >= 0
        ? `Tôi là leader → đề xuất LẠI block ${hash} (đã đạt 2/3 prevote ở vòng ${polRound})`
        : `Tôi là leader → đóng ${txCount} giao dịch thành block #${this.height} (${hash}), ký và phát cho cả mạng`,
    );
    this.deps.broadcast({ type: 'proposal', payload: proposal });
    this.addProposal(proposal);
    this.process();
  }

  /* ═══════════════════════════════════════════════════════════════════════
     PHẦN D — NHẬN BẢN TIN
     ═══════════════════════════════════════════════════════════════════════ */
  /** Trả về true nếu ghi nhận đề xuất (có thông tin mới → cần xét lại các quy tắc) */
  private addProposal(proposal: Proposal): boolean {
    const error = verifyProposal(proposal, this.validators, this.deps.chain.chainId);
    if (error) {
      this.stats.rejectedMessages++;
      this.record('LOẠI ĐỀ XUẤT', error);
      return false;
    }
    const existing = this.proposals.get(proposal.round);
    if (existing) {
      if (existing.blockHash !== proposal.blockHash) {
        this.stats.equivocations++;
        this.record(
          '⚠ GIAN LẬN',
          `Leader ${proposal.proposer} gửi 2 đề xuất khác nhau ở vòng ${proposal.round} — chỉ giữ đề xuất đầu`,
        );
      }
      return false;
    }
    this.proposals.set(proposal.round, proposal);
    this.blocks.set(proposal.blockHash, proposal.block);
    if (proposal.round === this.round) this.ensureProposeTimer();
    return true;
  }

  /** Trả về true nếu ghi nhận phiếu (có thông tin mới → cần xét lại các quy tắc) */
  private addVote(vote: Vote): boolean {
    const error = verifyVote(vote, this.validators, this.deps.chain.chainId);
    if (error) {
      this.stats.rejectedMessages++;
      this.record('LOẠI PHIẾU', `Phiếu từ "${String(vote?.validatorId)}": ${error}`);
      return false;
    }
    const key = `${vote.round}:${vote.type}:${vote.validatorId}`;
    const existing = this.votes.get(key);
    if (existing) {
      if (existing.blockHash !== vote.blockHash) {
        this.stats.equivocations++;
        this.record(
          '⚠ GIAN LẬN',
          `${vote.validatorId} ký 2 phiếu ${vote.type} khác nhau ở vòng ${vote.round} — chỉ tính phiếu đầu`,
        );
      }
      return false;
    }
    this.votes.set(key, vote);
    if (vote.validatorId !== this.deps.selfId) this.stats.votesReceived++;
    if (vote.round === this.round) this.ensureProposeTimer();
    return true;
  }

  private bufferFuture(message: ConsensusMessage): void {
    if (this.futureMessages.length < MAX_FUTURE_MESSAGES) this.futureMessages.push(message);
    this.deps.requestSync?.(); // có người đã ở chiều cao cao hơn → có thể mình đang tụt hậu
  }

  /* ═══════════════════════════════════════════════════════════════════════
     PHẦN E — CÁC QUY TẮC (chạy lại mỗi khi có bản tin mới hoặc hết giờ)
     ═══════════════════════════════════════════════════════════════════════ */
  /**
   * Xét các quy tắc cho tới khi không còn quy tắc nào áp dụng được.
   *
   * VÌ SAO PHẢI XÉT NHIỀU LẦN? Quy tắc này mở đường cho quy tắc kia: phiếu prevote của
   * chính mình có thể là phiếu thứ 3, đủ để precommit ngay.
   *
   * VÌ SAO process() BỊ GỌI LỒNG? Ví dụ: process() → quy tắc nhảy vòng → startRound() →
   * mình là leader VÀ đang có validBlock → propose() đề xuất lại ngay → lại gọi process(),
   * trong khi lần gọi ngoài chưa xong. Nếu cứ
   * chạy lồng thì các quy tắc chen ngang nhau. Vì vậy lần gọi trong chỉ bật cờ needsRerun rồi
   * về ngay, lần gọi ngoài thấy cờ thì xét lại.
   */
  private process(): void {
    if (this.processing) {
      this.needsRerun = true;
      return;
    }
    this.processing = true;
    try {
      this.applyRulesUntilStable();
    } finally {
      this.processing = false;
    }
  }

  /** Bình thường chỉ lặp vài lần. MAX_RULE_REPEATS là cầu chì: lỡ có lỗi lập trình thì node không treo ở đây */
  private applyRulesUntilStable(): void {
    let repeats = 0;
    do {
      this.needsRerun = false;
      while (this.canApplyRules() && this.applyRules()) {
        if (repeats++ >= MAX_RULE_REPEATS) break;
      }
    } while (this.needsRerun && this.canApplyRules() && repeats++ < MAX_RULE_REPEATS);
  }

  /** Đã chốt rồi thì ngừng xét, chờ sang chiều cao mới */
  private canApplyRules(): boolean {
    return this.running && !this.decided;
  }

  /**
   * MỤC LỤC CÁC QUY TẮC — áp dụng quy tắc ĐẦU TIÊN thoả mãn.
   * Trả về true = đã áp dụng một quy tắc, cần xét lại từ đầu; false = không còn gì để làm.
   * Thứ tự có ý nghĩa: chốt được thì chốt luôn, rồi mới tới việc của vòng hiện tại.
   * Hai hàm arm… chỉ bấm giờ, không đổi bước, nên xét tiếp quy tắc sau chứ không dừng.
   */
  private applyRules(): boolean {
    if (this.tryCommitBlock()) return true;
    if (this.trySkipRound()) return true;
    if (this.tryPrevoteNewBlock()) return true;
    if (this.tryPrevoteReproposedBlock()) return true;
    this.armPrevoteTimer();
    if (this.tryLockAndPrecommit()) return true;
    if (this.tryPrecommitNil()) return true;
    this.armPrecommitTimer();
    return false;
  }

  /**
   * ④ CHỐT
   * KHI NÀO: ≥ 2/3 precommit cho cùng một block, ở BẤT KỲ vòng nào.
   * LÀM GÌ:  chốt block đó. Chưa có nội dung block thì nhờ tầng mạng tải về.
   * VÌ SAO:  phiếu của vòng cũ có thể đến muộn, nhưng đủ 2/3 thì vẫn là quyết định của cả mạng.
   */
  private tryCommitBlock(): boolean {
    for (const round of this.roundsWithVotes('precommit')) {
      const hash = majorityBlock(this.votesOf(round, 'precommit'), this.validators.quorum);
      if (!hash) continue;

      const block = this.blocks.get(hash);
      if (!block) {
        if (this.isFirstTime(`missing:${hash}`)) {
          this.record('CHỜ ĐỒNG BỘ', `Mạng đã chốt block ${shortHash(hash)} nhưng tôi chưa nhận được nội dung — tải từ peer`);
          this.deps.requestSync?.();
        }
        continue;
      }

      // Không kiểm tra đồng hồ ở đây: 2/3 mạng đã cam kết thì chốt (commitBlock vẫn kiểm đủ luật)
      if (this.isFirstTime(`decide:${hash}`)) {
        this.decide(block, round);
        return true;
      }
    }
    return false;
  }

  /**
   * ⏩ NHẢY VÒNG
   * KHI NÀO: thấy bản tin của ≥ f+1 validator ở một vòng cao hơn.
   * LÀM GÌ:  sang thẳng vòng đó, không chờ hết giờ.
   * VÌ SAO:  kẻ gian nhiều nhất là f ⇒ trong f+1 validator có ít nhất 1 người trung thực đã sang đó.
   */
  private trySkipRound(): boolean {
    const higherRound = this.findSkipRound();
    if (higherRound <= this.round) return false;
    const minSenders = this.validators.faultTolerance + 1;
    this.record('⏩ NHẢY VÒNG', `Thấy ${minSenders}+ validator đã ở vòng ${higherRound} → nhảy theo`);
    this.startRound(higherRound);
    return true;
  }

  /**
   * ② PREVOTE CHO BLOCK MỚI
   * KHI NÀO: đang chờ đề xuất và nhận được block mới (polRound = −1).
   * LÀM GÌ:  bầu cho block nếu nó hợp lệ VÀ (mình chưa khoá, hoặc đang khoá đúng block này).
   *          Ngược lại bầu NIL.
   * VÌ SAO:  block mới không kèm bằng chứng 2/3 nào, nên ai đang khoá block khác thì không được đổi ý.
   */
  private tryPrevoteNewBlock(): boolean {
    const proposal = this.proposals.get(this.round);
    if (this.step !== 'propose' || !proposal) return false;
    if (proposal.polRound !== -1) return false;

    const invalidReason = this.isValid(proposal.block);
    const lockAllowsVote = this.lockedRound === -1 || this.lockedBlock?.hash === proposal.blockHash;
    if (invalidReason !== null) {
      this.record('② PHIẾU TRẮNG', `Từ chối block: ${invalidReason}`);
      this.prevote(NIL);
    } else if (!lockAllowsVote) {
      const lockedHash = shortHash(this.lockedBlock!.hash);
      this.record('② PHIẾU TRẮNG', `Đang khoá block ${lockedHash} từ vòng ${this.lockedRound} → không bầu block khác`);
      this.prevote(NIL);
    } else {
      const hash = shortHash(proposal.blockHash);
      this.record('② PREVOTE', `Block ${hash} của ${proposal.proposer} HỢP LỆ → ký phiếu đồng ý`);
      this.prevote(proposal.blockHash);
    }
    return true;
  }

  /**
   * ② PREVOTE CHO BLOCK ĐƯỢC ĐỀ XUẤT LẠI
   * KHI NÀO: đang chờ đề xuất, nhận được block cũ kèm polRound, và CHÍNH MÌNH cũng đã thấy
   *          ≥ 2/3 prevote cho block đó ở vòng polRound (không tin lời leader).
   * LÀM GÌ:  bầu cho block nếu nó hợp lệ VÀ (mình khoá từ vòng ≤ polRound, hoặc đang khoá
   *          đúng block này). Ngược lại bầu NIL.
   * VÌ SAO:  bằng chứng không cũ hơn khoá thì được bầu khác khoá mà vẫn an toàn. Không có lối
   *          này, các node lỡ khoá hai block khác nhau sẽ không bao giờ thống nhất được.
   */
  private tryPrevoteReproposedBlock(): boolean {
    const proposal = this.proposals.get(this.round);
    if (this.step !== 'propose' || !proposal) return false;
    const polRound = proposal.polRound;
    if (polRound === -1 || polRound >= this.round) return false;
    if (this.countVotesFor(polRound, 'prevote', proposal.blockHash) < this.validators.quorum) return false;

    const invalidReason = this.isValid(proposal.block);
    const lockAllowsVote = this.lockedRound <= polRound || this.lockedBlock?.hash === proposal.blockHash;
    if (invalidReason !== null) {
      this.record('② PHIẾU TRẮNG', `Từ chối block: ${invalidReason}`);
      this.prevote(NIL);
    } else if (!lockAllowsVote) {
      this.record('② PHIẾU TRẮNG', `Khoá của tôi (vòng ${this.lockedRound}) mới hơn bằng chứng vòng ${polRound}`);
      this.prevote(NIL);
    } else {
      const hash = shortHash(proposal.blockHash);
      this.record('② PREVOTE', `Block ${hash} đã có 2/3 prevote ở vòng ${polRound} (mới hơn khoá của tôi) → đồng ý`);
      this.prevote(proposal.blockHash);
    }
    return true;
  }

  /**
   * BẤM GIỜ CHỜ PREVOTE
   * KHI NÀO: mình đã prevote và lần đầu thấy ≥ 2/3 validator đã prevote, dù bầu khác nhau.
   * LÀM GÌ:  hẹn giờ; hết giờ mà vẫn chưa precommit được thì precommit NIL (xem onTimeout).
   * VÌ SAO:  phiếu còn thiếu có thể đang trên đường tới nên chờ thêm một chút, nhưng không chờ mãi.
   */
  private armPrevoteTimer(): void {
    if (this.step !== 'prevote') return;
    if (this.countVoters(this.round, 'prevote') < this.validators.quorum) return;
    if (!this.isFirstTime(`prevoteWait:${this.round}`)) return;
    this.schedule('prevote', this.config.timeoutPrevoteMs + this.round * this.config.timeoutDeltaMs);
  }

  /**
   * ③ KHOÁ + PRECOMMIT (tiếng Anh gọi việc block đủ 2/3 prevote là "polka")
   * KHI NÀO: ≥ 2/3 prevote cho block được đề xuất ở vòng này, và block hợp lệ.
   * LÀM GÌ:  đang ở bước prevote → KHOÁ block và precommit nó. Lỡ precommit rồi (vd: NIL do hết
   *          giờ) → không khoá, không ký lại. Cả hai trường hợp đều ghi nhớ block là validBlock.
   * VÌ SAO:  khoá để vòng sau không bầu block khác ⇒ không phân nhánh. Nhớ validBlock để khi
   *          làm leader thì đề xuất lại đúng block mà 2/3 mạng đã ủng hộ.
   */
  private tryLockAndPrecommit(): boolean {
    const round = this.round;
    const quorum = this.validators.quorum;
    const proposal = this.proposals.get(round);
    if (!proposal) return false;
    if (this.step !== 'prevote' && this.step !== 'precommit') return false;
    if (this.countVotesFor(round, 'prevote', proposal.blockHash) < quorum) return false;
    if (this.isValid(proposal.block) !== null) return false;
    if (!this.isFirstTime(`polka:${round}`)) return false;

    if (this.step === 'prevote') {
      this.lockedBlock = proposal.block;
      this.lockedRound = round;
      const hash = shortHash(proposal.blockHash);
      this.record(
        '③ PRECOMMIT',
        `Đếm được ≥ ${quorum}/${this.validators.size} prevote cho block ${hash} → KHOÁ block này và ký precommit`,
      );
      this.precommit(proposal.blockHash);
    }
    this.validBlock = proposal.block;
    this.validRound = round;
    this.saveLock();
    return true;
  }

  /**
   * ③ PRECOMMIT NIL
   * KHI NÀO: ≥ 2/3 prevote NIL ở vòng này.
   * LÀM GÌ:  precommit NIL. Khoá cũ (nếu có) vẫn giữ nguyên.
   * VÌ SAO:  ≥ 2/3 đã bầu NIL (không nhận được đề xuất, block sai, hoặc đang khoá block khác)
   *          ⇒ vòng này không block nào đủ 2/3 prevote nữa, khỏi chờ hết giờ.
   */
  private tryPrecommitNil(): boolean {
    const quorum = this.validators.quorum;
    if (this.step !== 'prevote') return false;
    if (this.countVotesFor(this.round, 'prevote', NIL) < quorum) return false;
    this.record('③ PRECOMMIT NIL', `≥ ${quorum} validator bầu NIL ở vòng ${this.round} → precommit NIL`);
    this.precommit(NIL);
    return true;
  }

  /**
   * BẤM GIỜ CHỜ PRECOMMIT
   * KHI NÀO: lần đầu thấy ≥ 2/3 validator đã precommit ở vòng này, dù bầu khác nhau.
   * LÀM GÌ:  hẹn giờ; hết giờ mà chưa chốt được thì sang vòng mới, đổi leader (xem onTimeout).
   * VÌ SAO:  chờ thêm phiếu đến muộn để có thể chốt ngay vòng này, nhưng không chờ mãi.
   */
  private armPrecommitTimer(): void {
    if (this.countVoters(this.round, 'precommit') < this.validators.quorum) return;
    if (!this.isFirstTime(`precommitWait:${this.round}`)) return;
    this.schedule('precommit', this.config.timeoutPrecommitMs + this.round * this.config.timeoutDeltaMs);
  }

  /** ④ Chốt block với bằng chứng là các phiếu precommit của vòng commitRound */
  private decide(block: Block, commitRound: number): void {
    const commitVotes = this.votesOf(commitRound, 'precommit')
      .filter((vote) => vote.blockHash === block.hash)
      .sort((a, b) => a.validatorId.localeCompare(b.validatorId));
    const error = this.deps.chain.commitBlock({ ...block, commitVotes });
    if (error) {
      // Chuỗi đã có block này nhờ đồng bộ từ peer → không phải lỗi, đi tiếp
      if (this.deps.chain.nextHeight > this.height) return this.startHeight(this.deps.chain.nextHeight, false);
      this.record('CHỐT THẤT BẠI', error);
      return;
    }
    this.decided = true;
    this.step = 'commit';
    this.clearTimers();
    this.stats.blocksCommitted++;
    this.deps.mempool.update(block.transactions);
    this.record(
      '④ CHỐT BLOCK ✔',
      `Đủ ${commitVotes.length}/${this.validators.size} precommit (vòng ${commitRound}) → ` +
        `block #${block.header.height} (${shortHash(block.hash)}) vào chuỗi cùng ${block.transactions.length} giao dịch`,
    );

    const timer = setTimeout(() => {
      this.timers.delete(timer);
      if (this.running && this.deps.chain.nextHeight > this.height) this.startHeight(this.deps.chain.nextHeight, false);
    }, this.config.commitDelayMs);
    this.timers.add(timer);
  }

  /* ═══════════════════════════════════════════════════════════════════════
     PHẦN F — HẾT GIỜ
     ═══════════════════════════════════════════════════════════════════════ */
  /** Hẹn giờ cho vòng hiện tại. Tới giờ mà đã sang vòng khác hoặc đã chốt thì bỏ qua */
  private schedule(kind: TimeoutKind, ms: number): void {
    const height = this.height;
    const round = this.round;
    const key = `${kind}:${height}:${round}`;
    if (this.scheduledKeys.has(key)) return;
    this.scheduledKeys.add(key);
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      this.scheduledKeys.delete(key);
      const stillSameRound = height === this.height && round === this.round;
      if (this.running && stillSameRound && !this.decided) this.onTimeout(kind);
    }, ms);
    this.timers.add(timer);
  }

  private onTimeout(kind: TimeoutKind): void {
    if (kind === 'build') return this.buildAndPropose();

    const round = this.round;
    const leader = this.validators.leaderFor(this.height, round).id;
    if (kind === 'propose' && this.step === 'propose') {
      this.record('⏰ HẾT GIỜ', `Không nhận được đề xuất hợp lệ từ ${leader} → bầu NIL`);
      this.prevote(NIL);
    } else if (kind === 'prevote' && this.step === 'prevote') {
      this.record('⏰ HẾT GIỜ', `Prevote không thống nhất ở vòng ${round} → precommit NIL`);
      this.precommit(NIL);
    } else if (kind === 'precommit') {
      const nextRound = round + 1;
      const nextLeader = this.validators.leaderFor(this.height, nextRound).id;
      this.stats.viewChanges++;
      this.record(
        '⏰ ĐỔI LEADER',
        `Vòng ${round} không chốt được block → sang vòng ${nextRound}, ` +
          `quyền đề xuất chuyển từ ${leader} sang ${nextLeader}`,
      );
      this.startRound(nextRound);
    } else {
      return; // bước đó đã xong trước khi hết giờ
    }
    this.process();
  }

  /* ═══════════════════════════════════════════════════════════════════════
     PHẦN G — Tiện ích
     ═══════════════════════════════════════════════════════════════════════ */
  private prevote(blockHash: string): void {
    this.step = 'prevote';
    this.castVote('prevote', blockHash);
  }

  private precommit(blockHash: string): void {
    this.step = 'precommit';
    this.castVote('precommit', blockHash);
  }

  private castVote(type: VoteType, blockHash: string): void {
    const unsignedVote = {
      chainId: this.deps.chain.chainId,
      type,
      height: this.height,
      round: this.round,
      blockHash,
      validatorId: this.deps.selfId,
    };
    let signature: string;
    try {
      signature = this.deps.signer.sign(this.height, this.round, type, voteSignBytes(unsignedVote));
    } catch (error) {
      this.record('TỪ CHỐI KÝ', (error as Error).message);
      return;
    }
    const vote: Vote = { ...unsignedVote, signature };
    this.ownVotes.push(vote);
    this.deps.broadcast({ type: 'vote', payload: vote });
    this.addVote(vote); // phiếu của mình cũng được tính
  }

  /** Gửi lại đề xuất và phiếu của mình ở vòng hiện tại — bù cho bản tin bị rơi */
  private rebroadcast(): void {
    if (!this.running || this.decided) return;
    if (this.ownProposal && this.ownProposal.round === this.round) {
      this.deps.broadcast({ type: 'proposal', payload: this.ownProposal });
    }
    for (const vote of this.ownVotes) {
      if (vote.round === this.round) this.deps.broadcast({ type: 'vote', payload: vote });
    }
  }

  /** Trả về null nếu block hợp lệ, hoặc LÝ DO từ chối. Nhớ kết quả vì phải chạy thử mọi giao dịch, khá tốn công */
  private isValid(block: Block): string | null {
    const cached = this.validationResults.get(block.hash);
    if (cached !== undefined) return cached;
    const error = this.deps.chain.validateCandidate(block, {
      checkClock: true,
      now: this.now(),
      maxClockDriftMs: this.config.maxClockDriftMs,
    });
    const isClockError = error !== null && error.startsWith('Timestamp ở tương lai');
    if (!isClockError) this.validationResults.set(block.hash, error); // lỗi đồng hồ có thể tự hết → không nhớ
    return error;
  }

  private votesOf(round: number, type: VoteType): Vote[] {
    return [...this.votes.values()].filter((vote) => vote.round === round && vote.type === type);
  }

  /** Số validator bầu cho ĐÚNG blockHash này (blockHash có thể là NIL) */
  private countVotesFor(round: number, type: VoteType, blockHash: string): number {
    return tally(this.votesOf(round, type)).get(blockHash)?.size ?? 0;
  }

  /** Số validator đã bỏ phiếu, bất kể bầu cho block nào hay NIL */
  private countVoters(round: number, type: VoteType): number {
    return new Set(this.votesOf(round, type).map((vote) => vote.validatorId)).size;
  }

  /** Các vòng đã có ít nhất một phiếu loại này */
  private roundsWithVotes(type: VoteType): number[] {
    const rounds = new Set<number>();
    for (const vote of this.votes.values()) {
      if (vote.type === type) rounds.add(vote.round);
    }
    return [...rounds];
  }

  /** Vòng cao nhất, cao hơn vòng hiện tại, mà ≥ f+1 validator đã gửi bản tin; −1 nếu không có */
  private findSkipRound(): number {
    const sendersByRound = new Map<number, Set<string>>();
    const addSender = (round: number, validatorId: string) => {
      if (round <= this.round) return;
      if (!sendersByRound.has(round)) sendersByRound.set(round, new Set());
      sendersByRound.get(round)!.add(validatorId);
    };
    for (const vote of this.votes.values()) addSender(vote.round, vote.validatorId);
    for (const proposal of this.proposals.values()) addSender(proposal.round, proposal.proposer);

    let highestRound = -1;
    for (const [round, senders] of sendersByRound) {
      const enoughSenders = senders.size >= this.validators.faultTolerance + 1;
      if (enoughSenders && round > highestRound) highestRound = round;
    }
    return highestRound;
  }

  /** true ở lần hỏi đầu tiên với `key`, các lần sau false. Hỏi là đã tính, nên luôn để ở điều kiện CUỐI CÙNG */
  private isFirstTime(key: string): boolean {
    if (this.doneOnce.has(key)) return false;
    this.doneOnce.add(key);
    return true;
  }

  private isValidator(): boolean {
    return !!this.validators && this.validators.has(this.deps.selfId);
  }

  private isSelfLeader(): boolean {
    return !!this.validators && this.validators.isLeader(this.deps.selfId, this.height, this.round);
  }

  private saveLock(): void {
    this.deps.wal?.save({
      height: this.height,
      lockedRound: this.lockedRound,
      lockedBlock: this.lockedBlock,
      validRound: this.validRound,
      validBlock: this.validBlock,
    });
  }

  private clearTimers(): void {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    this.scheduledKeys.clear();
  }

  private record(event: string, message: string): void {
    this.history.push({ at: this.now(), event, message, height: this.height, round: this.round });
    if (this.history.length > 300) this.history.shift();
    this.deps.log(event, message);
  }
}

function shortHash(hash: string): string {
  return hash.slice(0, 10);
}
