/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 1 · ĐỒNG THUẬN]  engine.ts — BỘ MÁY BỎ PHIẾU (thuật toán Tendermint)
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Điều khiển quy trình: đề xuất → prevote → precommit →
                       chốt, có KHOÁ block (locking) để không bao giờ phân nhánh.
   • Ai gọi file này?  network/node.ts (khởi động, đưa bản tin nhận được vào)
   • File này gọi ai?  core/blockchain.ts, consensus/vote.ts, consensus/proposal.ts,
                       consensus/signer.ts, ledger/mempool.ts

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
      (Xem test "mất bản tin precommit vẫn không phân nhánh" trong consensus.test.ts)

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

export class ConsensusEngine {
  height = 0;
  round = 0;
  step: ConsensusStep = 'propose';

  private readonly cfg: EngineConfig;
  private running = false;
  private vset!: ValidatorSet;

  // Trạng thái khoá (Tendermint)
  private lockedRound = -1;
  private lockedBlock?: Block;
  private validRound = -1;
  private validBlock?: Block;

  // Dữ liệu của chiều cao hiện tại
  private proposals = new Map<number, Proposal>();
  private blocks = new Map<string, Block>();
  private validity = new Map<string, string | null>();
  private votes = new Map<string, Vote>();
  private ownProposal?: Proposal;
  private ownVotes: Vote[] = [];
  private once = new Set<string>();
  private armed = new Set<string>();
  private future: ConsensusMessage[] = [];
  private decided = false;

  private timers = new Set<NodeJS.Timeout>();
  private rebroadcastTimer?: NodeJS.Timeout;
  private processing = false;
  private dirty = false;

  readonly history: ConsensusEvent[] = [];
  stats = { blocksCommitted: 0, viewChanges: 0, votesReceived: 0, rejectedMessages: 0, equivocations: 0 };

  constructor(private readonly deps: EngineDeps) {
    this.cfg = { ...DEFAULT_ENGINE_CONFIG, ...deps.config };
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
    this.rebroadcastTimer = setInterval(() => this.rebroadcast(), this.cfg.rebroadcastMs);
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
    if (this.isSelfLeader() && !this.ownProposal) this.schedule('build', this.cfg.proposeDelayMs);
    else this.ensureProposeTimer();
  }

  /** Chuỗi đã tiến lên nhờ đồng bộ từ peer */
  notifyChainAdvanced(): void {
    if (!this.running) return;
    if (this.deps.chain.nextHeight > this.height) this.startHeight(this.deps.chain.nextHeight, false);
  }

  handleProposal(p: Proposal): void {
    if (!this.running || !p || typeof p !== 'object') return;
    if (p.height > this.height) return this.bufferFuture({ type: 'proposal', payload: p });
    if (p.height < this.height || !this.isValidator()) return;
    if (this.addProposal(p)) this.process();
  }

  handleVote(v: Vote): void {
    if (!this.running || !v || typeof v !== 'object') return;
    if (v.height > this.height) return this.bufferFuture({ type: 'vote', payload: v });
    if (v.height < this.height || !this.isValidator()) return;
    if (this.addVote(v)) this.process();
  }

  /** Ảnh chụp trạng thái cho API / giao diện */
  getState() {
    const summarize = (type: VoteType) =>
      [...this.votes.values()]
        .filter((v) => v.round === this.round && v.type === type)
        .map((v) => ({ validator: v.validatorId, blockHash: v.blockHash === NIL ? NIL : v.blockHash.slice(0, 10) }))
        .sort((a, b) => a.validator.localeCompare(b.validator));
    const p = this.proposals.get(this.round);
    const vset = this.vset ?? this.deps.chain.validatorSet;
    return {
      height: this.height,
      round: this.round,
      step: this.step,
      leader: vset.leaderFor(this.height, this.round).id,
      isLeader: this.isSelfLeader(),
      isValidator: vset.has(this.deps.selfId),
      quorum: vset.quorum,
      validatorCount: vset.size,
      faultTolerance: vset.faultTolerance,
      lockedRound: this.lockedRound,
      lockedBlock: this.lockedBlock?.hash.slice(0, 10) ?? null,
      validRound: this.validRound,
      proposal: p ? { blockHash: p.blockHash.slice(0, 10), proposer: p.proposer, polRound: p.polRound, txCount: p.block.transactions.length } : null,
      prevotes: summarize('prevote'),
      precommits: summarize('precommit'),
      stats: { ...this.stats },
      history: this.history.slice(-40),
    };
  }

  /* ═══════════════════════════════════════════════════════════════════════
     PHẦN B — VÒNG ĐỜI: chiều cao mới → vòng mới
     ═══════════════════════════════════════════════════════════════════════ */
  private startHeight(height: number, restoring: boolean): void {
    this.clearTimers();
    this.height = height;
    this.vset = this.deps.chain.validatorSet;
    this.proposals.clear();
    this.blocks.clear();
    this.validity.clear();
    this.votes.clear();
    this.ownProposal = undefined;
    this.ownVotes = [];
    this.once.clear();
    this.decided = false;
    this.lockedRound = -1;
    this.lockedBlock = undefined;
    this.validRound = -1;
    this.validBlock = undefined;

    let startRound = 0;
    if (restoring) {
      // Khởi động lại giữa chừng: khôi phục khoá và vòng đã ký gần nhất
      const lock = this.deps.wal?.load();
      if (lock && lock.height === height) {
        this.lockedRound = lock.lockedRound;
        this.lockedBlock = lock.lockedBlock;
        this.validRound = lock.validRound;
        this.validBlock = lock.validBlock;
        if (lock.lockedBlock) this.blocks.set(lock.lockedBlock.hash, lock.lockedBlock);
        if (lock.validBlock) this.blocks.set(lock.validBlock.hash, lock.validBlock);
      }
      const last = this.deps.signer.lastSigned;
      if (last && last.height === height) startRound = last.round;
    }

    if (!this.isValidator()) {
      this.record('QUAN SÁT', `Block #${height}: node ${this.deps.selfId} không có quyền bỏ phiếu — chỉ đồng bộ chuỗi`);
      return;
    }
    this.startRound(startRound);

    // Bản tin đến sớm của chiều cao này → xử lý ngay
    const ready = this.future.filter((m) => m.payload.height === height);
    this.future = this.future.filter((m) => m.payload.height > height);
    for (const m of ready) {
      if (m.type === 'proposal') this.addProposal(m.payload);
      else this.addVote(m.payload);
    }
    this.process();
  }

  private startRound(round: number): void {
    this.round = round;
    this.step = 'propose';
    this.ownProposal = undefined;
    const leader = this.vset.leaderFor(this.height, round);
    const self = leader.id === this.deps.selfId;
    this.record('VÀO VÒNG', `Block #${this.height} vòng ${round} — leader là ${leader.id}${self ? ' (chính tôi)' : ''}`);

    if (self) {
      if (this.validBlock) this.propose(this.validBlock, this.validRound); // BẮT BUỘC đề xuất lại block hợp lệ
      else if (this.hasWork()) this.schedule('build', this.cfg.proposeDelayMs);
      // không có việc → chờ giao dịch (notifyNewTransaction sẽ đánh thức)
    } else {
      this.ensureProposeTimer();
    }
  }

  /** Có lý do để chờ đề xuất không? (mạng rảnh hoàn toàn thì không bấm giờ, không đổi leader vô ích) */
  private hasWork(): boolean {
    return this.cfg.createEmptyBlocks || this.deps.mempool.size() > 0 || !!this.validBlock;
  }

  private ensureProposeTimer(): void {
    if (this.step !== 'propose') return;
    const activity = [...this.votes.values()].some((v) => v.round === this.round) || this.proposals.has(this.round);
    if (this.hasWork() || activity) this.schedule('propose', this.cfg.timeoutProposeMs + this.round * this.cfg.timeoutDeltaMs);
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
    if (block.transactions.length === 0 && !this.cfg.createEmptyBlocks) return; // không còn gì để đóng
    this.propose(block, -1);
  }

  private propose(block: Block, polRound: number): void {
    const base = { chainId: this.deps.chain.chainId, height: this.height, round: this.round, polRound, blockHash: block.hash, proposer: this.deps.selfId };
    let signature: string;
    try {
      signature = this.deps.signer.sign(this.height, this.round, 'proposal', proposalSignBytes(base));
    } catch (e) {
      this.record('TỪ CHỐI KÝ', (e as Error).message);
      return;
    }
    const p: Proposal = { ...base, signature, block };
    this.ownProposal = p;
    this.record(
      '① ĐỀ XUẤT',
      polRound >= 0
        ? `Tôi là leader → đề xuất LẠI block ${short(block.hash)} (đã đạt 2/3 prevote ở vòng ${polRound})`
        : `Tôi là leader → đóng ${block.transactions.length} giao dịch thành block #${this.height} (${short(block.hash)}), ký và phát cho cả mạng`,
    );
    this.deps.broadcast({ type: 'proposal', payload: p });
    this.addProposal(p);
    this.process();
  }

  /* ═══════════════════════════════════════════════════════════════════════
     PHẦN D — NHẬN BẢN TIN
     ═══════════════════════════════════════════════════════════════════════ */
  private addProposal(p: Proposal): boolean {
    const err = verifyProposal(p, this.vset, this.deps.chain.chainId);
    if (err) {
      this.stats.rejectedMessages++;
      this.record('LOẠI ĐỀ XUẤT', err);
      return false;
    }
    const existing = this.proposals.get(p.round);
    if (existing) {
      if (existing.blockHash !== p.blockHash) {
        this.stats.equivocations++;
        this.record('⚠ GIAN LẬN', `Leader ${p.proposer} gửi 2 đề xuất khác nhau ở vòng ${p.round} — chỉ giữ đề xuất đầu`);
      }
      return false;
    }
    this.proposals.set(p.round, p);
    this.blocks.set(p.blockHash, p.block);
    if (p.round === this.round) this.ensureProposeTimer();
    return true;
  }

  private addVote(v: Vote): boolean {
    const err = verifyVote(v, this.vset, this.deps.chain.chainId);
    if (err) {
      this.stats.rejectedMessages++;
      this.record('LOẠI PHIẾU', `Phiếu từ "${String(v?.validatorId)}": ${err}`);
      return false;
    }
    const key = `${v.round}:${v.type}:${v.validatorId}`;
    const existing = this.votes.get(key);
    if (existing) {
      if (existing.blockHash !== v.blockHash) {
        this.stats.equivocations++;
        this.record('⚠ GIAN LẬN', `${v.validatorId} ký 2 phiếu ${v.type} khác nhau ở vòng ${v.round} — chỉ tính phiếu đầu`);
      }
      return false;
    }
    this.votes.set(key, v);
    if (v.validatorId !== this.deps.selfId) this.stats.votesReceived++;
    if (v.round === this.round) this.ensureProposeTimer();
    return true;
  }

  private bufferFuture(m: ConsensusMessage): void {
    if (this.future.length < 2000) this.future.push(m);
    this.deps.requestSync?.(); // có người đã ở chiều cao cao hơn → có thể mình đang tụt hậu
  }

  /* ═══════════════════════════════════════════════════════════════════════
     PHẦN E — CÁC QUY TẮC (chạy lại mỗi khi có bản tin mới hoặc hết giờ)
     ═══════════════════════════════════════════════════════════════════════ */
  private process(): void {
    if (this.processing) {
      this.dirty = true; // đang xử lý dở → đánh dấu để vòng lặp ngoài chạy lại
      return;
    }
    this.processing = true;
    try {
      let guard = 0;
      do {
        this.dirty = false;
        while (this.running && !this.decided && this.applyRules() && guard++ < 50);
      } while (this.dirty && this.running && !this.decided && guard++ < 50);
    } finally {
      this.processing = false;
    }
  }

  /** Áp dụng MỘT quy tắc thoả mãn; trả về true nếu trạng thái thay đổi */
  private applyRules(): boolean {
    const r = this.round;
    const q = this.vset.quorum;

    // ④ CHỐT: ≥ 2/3 precommit cho cùng block ở BẤT KỲ vòng nào
    for (const rr of this.roundsWith('precommit')) {
      const hash = majorityBlock(this.votesOf(rr, 'precommit'), q);
      if (!hash) continue;
      const block = this.blocks.get(hash);
      if (!block) {
        if (this.first(`missing:${hash}`)) {
          this.record('CHỜ ĐỒNG BỘ', `Mạng đã chốt block ${short(hash)} nhưng tôi chưa nhận được nội dung — tải từ peer`);
          this.deps.requestSync?.();
        }
        continue;
      }
      // Không kiểm tra đồng hồ ở đây: 2/3 mạng đã cam kết thì chốt (commitBlock vẫn kiểm đủ luật)
      if (this.first(`decide:${hash}`)) {
        this.decide(block, rr);
        return true;
      }
    }

    // ⏩ NHẢY VÒNG: f+1 validator đã ở vòng cao hơn ⇒ ít nhất 1 người trung thực đã sang đó
    const skip = this.findSkipRound();
    if (skip > r) {
      this.record('⏩ NHẢY VÒNG', `Thấy ${this.vset.faultTolerance + 1}+ validator đã ở vòng ${skip} → nhảy theo`);
      this.startRound(skip);
      return true;
    }

    const p = this.proposals.get(r);

    // ② PREVOTE theo đề xuất của vòng hiện tại
    if (this.step === 'propose' && p) {
      if (p.polRound === -1) {
        const why = this.isValid(p.block);
        const lockedOk = this.lockedRound === -1 || this.lockedBlock?.hash === p.blockHash;
        if (why === null && lockedOk) {
          this.record('② PREVOTE', `Block ${short(p.blockHash)} của ${p.proposer} HỢP LỆ → ký phiếu đồng ý`);
          this.prevote(p.blockHash);
        } else {
          this.record('② PHIẾU TRẮNG', why ? `Từ chối block: ${why}` : `Đang khoá block ${short(this.lockedBlock!.hash)} từ vòng ${this.lockedRound} → không bầu block khác`);
          this.prevote(NIL);
        }
        return true;
      }
      if (p.polRound < r && this.countFor(p.polRound, 'prevote', p.blockHash) >= q) {
        const why = this.isValid(p.block);
        const lockedOk = this.lockedRound <= p.polRound || this.lockedBlock?.hash === p.blockHash;
        if (why === null && lockedOk) {
          this.record('② PREVOTE', `Block ${short(p.blockHash)} đã có 2/3 prevote ở vòng ${p.polRound} (mới hơn khoá của tôi) → đồng ý`);
          this.prevote(p.blockHash);
        } else {
          this.record('② PHIẾU TRẮNG', why ? `Từ chối block: ${why}` : `Khoá của tôi (vòng ${this.lockedRound}) mới hơn bằng chứng vòng ${p.polRound}`);
          this.prevote(NIL);
        }
        return true;
      }
    }

    // Thấy 2/3 prevote (lẫn lộn) lần đầu → bấm giờ chờ prevote
    if (this.step === 'prevote' && this.countAny(r, 'prevote') >= q && this.first(`prevoteWait:${r}`))
      this.schedule('prevote', this.cfg.timeoutPrevoteMs + r * this.cfg.timeoutDeltaMs);

    // ③ PRECOMMIT + KHOÁ: ≥ 2/3 prevote cho block của đề xuất vòng này
    if (p && (this.step === 'prevote' || this.step === 'precommit') && this.countFor(r, 'prevote', p.blockHash) >= q) {
      if (this.isValid(p.block) === null && this.first(`polka:${r}`)) {
        if (this.step === 'prevote') {
          this.lockedBlock = p.block;
          this.lockedRound = r;
          this.record('③ PRECOMMIT', `Đếm được ≥ ${q}/${this.vset.size} prevote cho block ${short(p.blockHash)} → KHOÁ block này và ký precommit`);
          this.precommit(p.blockHash);
        }
        this.validBlock = p.block;
        this.validRound = r;
        this.saveLock();
        return true;
      }
    }

    // ≥ 2/3 prevote NIL → precommit NIL
    if (this.step === 'prevote' && this.countFor(r, 'prevote', NIL) >= q) {
      this.record('③ PRECOMMIT NIL', `≥ ${q} validator bầu NIL ở vòng ${r} → precommit NIL`);
      this.precommit(NIL);
      return true;
    }

    // Thấy 2/3 precommit (lẫn lộn) lần đầu → bấm giờ, hết giờ thì sang vòng mới
    if (this.countAny(r, 'precommit') >= q && this.first(`precommitWait:${r}`))
      this.schedule('precommit', this.cfg.timeoutPrecommitMs + r * this.cfg.timeoutDeltaMs);

    return false;
  }

  /** ④ Chốt block với bằng chứng là các phiếu precommit của vòng rr */
  private decide(block: Block, rr: number): void {
    const commitVotes = this.votesOf(rr, 'precommit')
      .filter((v) => v.blockHash === block.hash)
      .sort((a, b) => a.validatorId.localeCompare(b.validatorId));
    const err = this.deps.chain.commitBlock({ ...block, commitVotes });
    if (err) {
      if (this.deps.chain.nextHeight > this.height) return this.startHeight(this.deps.chain.nextHeight, false); // đã có từ đồng bộ
      this.record('CHỐT THẤT BẠI', err);
      return;
    }
    this.decided = true;
    this.step = 'commit';
    this.clearTimers();
    this.stats.blocksCommitted++;
    this.deps.mempool.update(block.transactions);
    this.record(
      '④ CHỐT BLOCK ✔',
      `Đủ ${commitVotes.length}/${this.vset.size} precommit (vòng ${rr}) → block #${block.header.height} (${short(block.hash)}) vào chuỗi cùng ${block.transactions.length} giao dịch`,
    );
    const t = setTimeout(() => {
      this.timers.delete(t);
      if (this.running && this.deps.chain.nextHeight > this.height) this.startHeight(this.deps.chain.nextHeight, false);
    }, this.cfg.commitDelayMs);
    this.timers.add(t);
  }

  /* ═══════════════════════════════════════════════════════════════════════
     PHẦN F — HẾT GIỜ
     ═══════════════════════════════════════════════════════════════════════ */
  private schedule(kind: TimeoutKind, ms: number): void {
    const height = this.height;
    const round = this.round;
    const key = `${kind}:${height}:${round}`;
    if (this.armed.has(key)) return;
    this.armed.add(key);
    const t = setTimeout(() => {
      this.timers.delete(t);
      this.armed.delete(key);
      if (this.running && height === this.height && round === this.round && !this.decided) this.onTimeout(kind);
    }, ms);
    this.timers.add(t);
  }

  private onTimeout(kind: TimeoutKind): void {
    const r = this.round;
    if (kind === 'build') return this.buildAndPropose();
    if (kind === 'propose' && this.step === 'propose') {
      this.record('⏰ HẾT GIỜ', `Không nhận được đề xuất hợp lệ từ ${this.vset.leaderFor(this.height, r).id} → bầu NIL`);
      this.prevote(NIL);
    } else if (kind === 'prevote' && this.step === 'prevote') {
      this.record('⏰ HẾT GIỜ', `Prevote không thống nhất ở vòng ${r} → precommit NIL`);
      this.precommit(NIL);
    } else if (kind === 'precommit') {
      const oldLeader = this.vset.leaderFor(this.height, r).id;
      const newLeader = this.vset.leaderFor(this.height, r + 1).id;
      this.stats.viewChanges++;
      this.record('⏰ ĐỔI LEADER', `Vòng ${r} không chốt được block → sang vòng ${r + 1}, quyền đề xuất chuyển từ ${oldLeader} sang ${newLeader}`);
      this.startRound(r + 1);
    } else {
      return;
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
    const base = { chainId: this.deps.chain.chainId, type, height: this.height, round: this.round, blockHash, validatorId: this.deps.selfId };
    let signature: string;
    try {
      signature = this.deps.signer.sign(this.height, this.round, type, voteSignBytes(base));
    } catch (e) {
      this.record('TỪ CHỐI KÝ', (e as Error).message);
      return;
    }
    const vote: Vote = { ...base, signature };
    this.ownVotes.push(vote);
    this.deps.broadcast({ type: 'vote', payload: vote });
    this.addVote(vote); // phiếu của mình cũng được tính
  }

  /** Gửi lại đề xuất và phiếu của mình ở vòng hiện tại — bù cho bản tin bị rơi */
  private rebroadcast(): void {
    if (!this.running || this.decided) return;
    if (this.ownProposal && this.ownProposal.round === this.round) this.deps.broadcast({ type: 'proposal', payload: this.ownProposal });
    for (const v of this.ownVotes) if (v.round === this.round) this.deps.broadcast({ type: 'vote', payload: v });
  }

  private isValid(block: Block): string | null {
    const cached = this.validity.get(block.hash);
    if (cached !== undefined) return cached;
    const err = this.deps.chain.validateCandidate(block, { checkClock: true, now: this.now(), maxClockDriftMs: this.cfg.maxClockDriftMs });
    if (!err?.startsWith('Timestamp ở tương lai')) this.validity.set(block.hash, err); // lỗi đồng hồ có thể tự hết → không nhớ
    return err;
  }

  private votesOf(round: number, type: VoteType): Vote[] {
    return [...this.votes.values()].filter((v) => v.round === round && v.type === type);
  }

  private countFor(round: number, type: VoteType, blockHash: string): number {
    return tally(this.votesOf(round, type)).get(blockHash)?.size ?? 0;
  }

  private countAny(round: number, type: VoteType): number {
    return new Set(this.votesOf(round, type).map((v) => v.validatorId)).size;
  }

  private roundsWith(type: VoteType): number[] {
    return [...new Set([...this.votes.values()].filter((v) => v.type === type).map((v) => v.round))];
  }

  private findSkipRound(): number {
    const senders = new Map<number, Set<string>>();
    const add = (round: number, id: string) => {
      if (round <= this.round) return;
      if (!senders.has(round)) senders.set(round, new Set());
      senders.get(round)!.add(id);
    };
    for (const v of this.votes.values()) add(v.round, v.validatorId);
    for (const p of this.proposals.values()) add(p.round, p.proposer);
    let best = -1;
    for (const [round, ids] of senders) if (ids.size >= this.vset.faultTolerance + 1 && round > best) best = round;
    return best;
  }

  private first(key: string): boolean {
    if (this.once.has(key)) return false;
    this.once.add(key);
    return true;
  }

  private isValidator(): boolean {
    return !!this.vset && this.vset.has(this.deps.selfId);
  }

  private isSelfLeader(): boolean {
    return !!this.vset && this.vset.isLeader(this.deps.selfId, this.height, this.round);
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
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    this.armed.clear();
  }

  private record(event: string, message: string): void {
    this.history.push({ at: this.now(), event, message, height: this.height, round: this.round });
    if (this.history.length > 300) this.history.shift();
    this.deps.log(event, message);
  }
}

function short(hash: string): string {
  return hash.slice(0, 10);
}
