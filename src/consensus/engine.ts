/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 3 · ĐỒNG THUẬN]  engine.ts — BỘ MÁY BỎ PHIẾU (trái tim đề bài)
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Điều khiển toàn bộ quy trình: đề xuất block → bỏ phiếu
                       2 vòng → chốt block → sang block tiếp theo.
   • Ai gọi file này?  network/node.ts (khởi động máy, đưa bản tin nhận được vào)
   • File này gọi ai?  core/block.ts (tạo block), core/blockchain.ts (nối block),
                       consensus/vote.ts (ký & đếm phiếu), wallet/mempool.ts

   ═══════════════════════════════════════════════════════════════════════════
   🔁 MỘT VÒNG ĐỒNG THUẬN (tạo ra ĐÚNG MỘT block) đi qua 4 pha:
   ═══════════════════════════════════════════════════════════════════════════

     ① PROPOSE (đề xuất)
        Chỉ LEADER làm. Gom giao dịch từ mempool → tạo block → phát cho cả mạng.

     ② PREVOTE (bỏ phiếu vòng 1)  — "Tôi đồng ý block này"
        MỌI validator tự kiểm tra block. Hợp lệ → ký phiếu cho block hash.
        Không hợp lệ → ký phiếu NIL (phiếu trắng).

     ③ PRECOMMIT (bỏ phiếu vòng 2) — "Tôi ĐÃ THẤY 2/3 mạng đồng ý"
        Ai đếm được ≥ 3/4 phiếu prevote cùng trỏ về một block thì ký tiếp
        phiếu precommit cho block đó.

     ④ COMMIT (chốt)
        Ai đếm được ≥ 3/4 phiếu precommit thì đính tập phiếu ấy vào block làm
        BẰNG CHỨNG ĐỒNG THUẬN và nối block vào chuỗi. Xong → sang block sau.

     ⏰ NẾU HẾT GIỜ MÀ CHƯA CHỐT ĐƯỢC (leader chết / mạng lỗi):
        round + 1 → công thức (height + round) % N cho ra LEADER MỚI
        → mạng tự phục hồi. Đây gọi là VIEW CHANGE.

   ❓ VÌ SAO PHẢI HAI VÒNG PHIẾU MÀ KHÔNG PHẢI MỘT? (câu hỏi kinh điển)
      Nếu chốt ngay sau vòng 1: node A thấy đủ 2/3 → chốt block X; node B do
      mạng trễ chưa thấy đủ → hết giờ → sang vòng sau chốt block Y.
      ⇒ Hai node có hai lịch sử khác nhau — CHUỖI BỊ PHÂN NHÁNH.
      Vòng precommit buộc mỗi validator tuyên bố công khai "tôi đã CHỨNG KIẾN
      2/3 mạng đồng ý", nên mọi node chốt đều dựa trên cùng một sự kiện đã
      được đa số làm chứng ⇒ không thể có hai block cùng được chốt.
   ═══════════════════════════════════════════════════════════════════════════ */
import { createBlock } from '../core/block.js';
import type { Blockchain } from '../core/blockchain.js';
import type { Mempool } from '../wallet/mempool.js';
import { NIL, type Block, type ConsensusPhase, type P2PMessage, type ValidatorInfo, type Vote, type VoteType } from '../types.js';
import { createVote, tallyVotes, verifyVote } from './vote.js';
import type { ValidatorSet } from './validatorSet.js';

export interface EngineConfig {
  /** Leader chờ bao lâu trước khi đóng block (để gom thêm giao dịch) */
  proposeDelayMs: number;
  /** Quá thời gian này mà chưa chốt được → đổi vòng, đổi leader */
  roundTimeoutMs: number;
  maxTxPerBlock: number;
  /** Có tạo block rỗng khi không có giao dịch nào không */
  allowEmptyBlocks: boolean;
}

export const DEFAULT_ENGINE_CONFIG: EngineConfig = {
  proposeDelayMs: 800,
  roundTimeoutMs: 5000,
  maxTxPerBlock: 10,
  allowEmptyBlocks: false,
};

export interface EngineDeps {
  self: ValidatorInfo;
  privateKey: string;
  validators: ValidatorSet;
  chain: Blockchain;
  mempool: Mempool;
  /** Hàm phát bản tin cho các node khác (do network/node.ts cung cấp) */
  broadcast: (message: P2PMessage) => void;
  log: (event: string, moTa: string, detail?: Record<string, unknown>) => void;
  config?: Partial<EngineConfig>;
}

export interface ConsensusEvent {
  at: number;
  /** Nhãn ngắn của sự kiện, ví dụ "① ĐỀ XUẤT" */
  event: string;
  /** Câu mô tả bằng tiếng Việt để người xem đọc hiểu ngay */
  moTa: string;
  height: number;
  round: number;
  detail?: Record<string, unknown>;
}

export class ConsensusEngine {
  /** Đang làm block thứ mấy */
  height = 0;
  /** Vòng bỏ phiếu thứ mấy cho block đó (0 = suôn sẻ ngay lần đầu) */
  round = 0;
  /** Đang ở pha nào trong 4 pha */
  phase: ConsensusPhase = 'propose';

  private readonly config: EngineConfig;
  /** Block đang được xem xét ở vòng này */
  private proposal?: Block;
  /** Toàn bộ phiếu nhận được cho chiều cao hiện tại (mọi vòng) */
  private votes: Vote[] = [];
  /** Bản tin đến SỚM (cho block tương lai) → cất đi, phát lại sau */
  private futureVotes: Vote[] = [];
  private futureProposals: Block[] = [];
  private roundTimer?: NodeJS.Timeout;
  private proposeTimer?: NodeJS.Timeout;
  private running = false;

  /** Nhật ký để hiển thị trên API/CLI cho thấy diễn biến bỏ phiếu */
  readonly history: ConsensusEvent[] = [];
  stats = { blocksCommitted: 0, viewChanges: 0, votesReceived: 0, rejectedVotes: 0 };

  constructor(private readonly deps: EngineDeps) {
    this.config = { ...DEFAULT_ENGINE_CONFIG, ...deps.config };
  }

  /* ════════════════════════════════════════════════════════════════════════
     PHẦN A — CỬA RA VÀO (network/node.ts gọi vào 4 hàm này)
     ════════════════════════════════════════════════════════════════════════ */

  start(): void {
    if (this.running) return;
    this.running = true;
    this.startHeight(this.deps.chain.nextHeight); // bắt đầu làm block kế tiếp
  }

  stop(): void {
    this.running = false;
    this.clearTimers();
  }

  /** Node vừa nhận giao dịch mới → nếu mình là leader thì có việc để làm rồi */
  notifyNewTransaction(): void {
    if (!this.running || this.phase !== 'propose') return;
    this.armRoundTimer();
    if (this.isSelfLeader()) this.scheduleProposal(0);
  }

  /** Node vừa tải block từ peer về (đồng bộ) → nhảy tới chiều cao mới */
  notifyChainAdvanced(): void {
    if (!this.running) return;
    if (this.deps.chain.nextHeight !== this.height) this.startHeight(this.deps.chain.nextHeight);
  }

  /** Ảnh chụp trạng thái để API `/consensus` trả về */
  getState() {
    const phieuVongNay = this.votes.filter((v) => v.round === this.round);
    return {
      height: this.height,
      round: this.round,
      phase: this.phase,
      leader: this.deps.validators.leaderFor(this.height, this.round).id,
      isLeader: this.isSelfLeader(),
      quorum: this.deps.validators.quorum,
      validatorCount: this.deps.validators.size,
      faultTolerance: this.deps.validators.faultTolerance,
      proposalHash: this.proposal?.hash ?? null,
      prevotes: this.summarize(phieuVongNay.filter((v) => v.type === 'prevote')),
      precommits: this.summarize(phieuVongNay.filter((v) => v.type === 'precommit')),
      stats: this.stats,
      history: this.history.slice(-25),
    };
  }

  /* ════════════════════════════════════════════════════════════════════════
     PHẦN B — VÒNG ĐỜI: bắt đầu chiều cao mới → vào vòng → hết giờ thì đổi vòng
     ════════════════════════════════════════════════════════════════════════ */

  /** Bắt đầu làm block ở chiều cao `height`, luôn khởi động lại từ vòng 0 */
  private startHeight(height: number): void {
    this.height = height;
    this.votes = []; // phiếu của block cũ không còn giá trị
    this.futureVotes = this.futureVotes.filter((v) => v.height >= height);
    this.futureProposals = this.futureProposals.filter((b) => b.header.height >= height);
    this.enterRound(0);
    this.replayBuffered(); // xử lý các bản tin đã đến sớm
  }

  /** Vào một vòng bỏ phiếu mới (vòng 0 là bình thường, ≥ 1 là sau view change) */
  private enterRound(round: number): void {
    this.clearTimers();
    this.round = round;
    this.phase = 'propose';
    this.proposal = undefined;

    const leader = this.deps.validators.leaderFor(this.height, round);
    const laMinh = leader.id === this.deps.self.id;
    this.record('VÀO VÒNG', `Bắt đầu block #${this.height} vòng ${round} — leader là ${leader.id}${laMinh ? ' (chính tôi)' : ''}`);

    // Chỉ bấm giờ khi thật sự có việc để làm (có giao dịch chờ), tránh việc
    // mạng rảnh rỗi mà cứ đổi vòng liên tục cho rối log lúc demo.
    if (this.hasWorkToDo()) this.armRoundTimer();

    if (laMinh) this.scheduleProposal(this.config.proposeDelayMs);
  }

  private hasWorkToDo(): boolean {
    return this.config.allowEmptyBlocks || this.deps.mempool.size() > 0;
  }

  /** Bấm đồng hồ đếm ngược cho vòng hiện tại */
  private armRoundTimer(): void {
    if (this.roundTimer) return; // đã bấm rồi
    const height = this.height;
    const round = this.round;
    this.roundTimer = setTimeout(() => this.onRoundTimeout(height, round), this.config.roundTimeoutMs);
  }

  private clearTimers(): void {
    if (this.roundTimer) clearTimeout(this.roundTimer);
    if (this.proposeTimer) clearTimeout(this.proposeTimer);
    this.roundTimer = undefined;
    this.proposeTimer = undefined;
  }

  /** ⏰ HẾT GIỜ → VIEW CHANGE: tăng vòng để đổi sang leader khác */
  private onRoundTimeout(height: number, round: number): void {
    this.roundTimer = undefined;
    if (!this.running || this.height !== height || this.round !== round) return; // đã đi tiếp rồi
    if (this.phase === 'commit') return; // đã chốt xong rồi

    const leaderCu = this.deps.validators.leaderFor(height, round).id;
    const leaderMoi = this.deps.validators.leaderFor(height, round + 1).id;
    this.stats.viewChanges++;
    this.record(
      '⏰ ĐỔI LEADER',
      `Hết ${this.config.roundTimeoutMs}ms mà chưa chốt được block — nghi ngờ ${leaderCu} có vấn đề, chuyển quyền đề xuất sang ${leaderMoi}`,
      { leaderCu, leaderMoi },
    );
    this.enterRound(round + 1);
  }

  /* ════════════════════════════════════════════════════════════════════════
     PHẦN C — ① PHA ĐỀ XUẤT (chỉ leader chạy phần này)
     ════════════════════════════════════════════════════════════════════════ */

  private isSelfLeader(): boolean {
    return this.deps.validators.isLeader(this.deps.self.id, this.height, this.round);
  }

  private scheduleProposal(delayMs: number): void {
    if (this.proposeTimer) return;
    this.proposeTimer = setTimeout(() => {
      this.proposeTimer = undefined;
      this.tryPropose();
    }, delayMs);
  }

  private tryPropose(): void {
    if (!this.running || this.phase !== 'propose' || !this.isSelfLeader()) return;

    // Bước 1: lấy giao dịch từ phòng chờ
    const transactions = this.deps.mempool.take(this.config.maxTxPerBlock);
    if (transactions.length === 0 && !this.config.allowEmptyBlocks) {
      this.scheduleProposal(this.config.proposeDelayMs); // chưa có gì để đóng → chờ tiếp
      return;
    }

    // Bước 2: đóng gói thành block, nối vào cuối chuỗi hiện tại
    const block = createBlock({
      height: this.height,
      prevHash: this.deps.chain.latestHash,
      transactions,
      proposer: this.deps.self.id,
      round: this.round,
    });

    // Bước 3: tự kiểm tra block của mình trước khi làm phiền cả mạng
    const loi = this.deps.chain.validateCandidate(block, false); // false = chưa cần phiếu
    if (loi) {
      this.record('ĐỀ XUẤT LỖI', `Không tạo được block hợp lệ: ${loi}`, { loi });
      this.deps.mempool.prune();
      this.scheduleProposal(this.config.proposeDelayMs);
      return;
    }

    // Bước 4: phát cho cả mạng, đồng thời tự mình cũng xử lý như mọi validator khác
    this.record(
      '① ĐỀ XUẤT',
      `Tôi là leader → gom ${transactions.length} giao dịch, tạo block #${this.height} (hash ${short(block.hash)}) và phát cho cả mạng`,
      { blockHash: short(block.hash), soGiaoDich: transactions.length },
    );
    this.deps.broadcast({ type: 'proposal', payload: block });
    this.handleProposal(block);
  }

  /* ════════════════════════════════════════════════════════════════════════
     PHẦN D — ② PHA PREVOTE (mọi validator chạy, kể cả leader)
     ════════════════════════════════════════════════════════════════════════ */

  /** Nhận được block đề xuất → kiểm tra → bỏ phiếu vòng 1 */
  handleProposal(block: Block): void {
    if (!this.running || !block?.header) return;

    // Block cho chiều cao tương lai → cất đi, xử lý sau (bản tin đến sớm)
    if (block.header.height > this.height) {
      this.futureProposals.push(block);
      return;
    }
    if (block.header.height < this.height) return; // block cũ, bỏ qua

    // Người khác đã sang vòng mới → mình đi theo cho kịp
    if (block.header.round > this.round) this.enterRound(block.header.round);
    if (block.header.round < this.round) return; // đề xuất của vòng đã qua
    if (this.phase !== 'propose') return;        // vòng này mình đã bỏ phiếu rồi

    this.armRoundTimer();

    // KIỂM TRA BLOCK — đây là lúc mỗi validator "tự thẩm định", không tin leader
    const loi = this.deps.chain.validateCandidate(block, false);
    const dungLeader = this.deps.validators.isLeader(block.header.proposer, block.header.height, block.header.round);

    if (loi || !dungLeader) {
      // ❌ Block có vấn đề → bỏ PHIẾU TRẮNG.
      // Vì sao vẫn bỏ phiếu chứ không im lặng? Để mạng biết "tôi còn sống
      // nhưng tôi không đồng ý" — khác hẳn với việc node đã chết.
      this.phase = 'prevote';
      this.record('② PHIẾU TRẮNG', `Từ chối block vì: ${loi ?? 'người đề xuất không phải leader của vòng này'}`, { loi });
      this.castVote('prevote', NIL);
      return;
    }

    // ✔ Block hợp lệ → bỏ phiếu đồng ý
    this.proposal = block;
    this.phase = 'prevote';
    this.record(
      '② PREVOTE',
      `Đã kiểm tra block ${short(block.hash)} của ${block.header.proposer}: HỢP LỆ → tôi ký phiếu đồng ý`,
      { blockHash: short(block.hash), proposer: block.header.proposer },
    );
    this.castVote('prevote', block.hash);
  }

  /* ════════════════════════════════════════════════════════════════════════
     PHẦN E — ③ PRECOMMIT và ④ COMMIT (kích hoạt mỗi khi nhận thêm phiếu)
     ════════════════════════════════════════════════════════════════════════ */

  /** Nhận một lá phiếu từ validator khác (hoặc của chính mình) */
  handleVote(vote: Vote): void {
    if (!this.running || !vote) return;

    // ① Phiếu thật hay giả?
    const loi = verifyVote(vote, this.deps.validators);
    if (loi) {
      this.stats.rejectedVotes++;
      this.record('PHIẾU BỊ LOẠI', `Loại một phiếu từ "${vote?.validatorId}" vì: ${loi}`, { loi });
      return;
    }

    // ② Phiếu của block tương lai → cất đi dùng sau
    if (vote.height > this.height) {
      this.futureVotes.push(vote);
      return;
    }
    if (vote.height !== this.height) return; // phiếu của block cũ

    // ③ CHỐNG BỎ PHIẾU HAI LẦN: mỗi validator, mỗi loại phiếu, mỗi vòng → 1 phiếu
    const daCo = this.votes.find(
      (v) => v.type === vote.type && v.round === vote.round && v.validatorId === vote.validatorId,
    );
    if (daCo) {
      if (daCo.blockHash !== vote.blockHash) {
        // Cùng một validator ký hai phiếu khác nhau → đây là hành vi gian lận rõ ràng
        this.record('⚠ GIAN LẬN', `Phát hiện ${vote.validatorId} bỏ 2 phiếu ${vote.type} khác nhau trong cùng một vòng — chỉ tính phiếu đầu`, {
          validator: vote.validatorId,
        });
      }
      return;
    }

    this.votes.push(vote);
    this.stats.votesReceived++;
    this.armRoundTimer();

    // ④ Có phiếu mới → đếm lại xem đã đủ ngưỡng chưa
    this.checkThresholds();
  }

  /** ĐẾM PHIẾU: đủ 2/3 prevote thì precommit; đủ 2/3 precommit thì chốt */
  private checkThresholds(): void {
    const quorum = this.deps.validators.quorum;
    const phieuVongNay = this.votes.filter((v) => v.round === this.round);
    const prevotes = phieuVongNay.filter((v) => v.type === 'prevote');
    const precommits = phieuVongNay.filter((v) => v.type === 'precommit');

    // ③ Đủ 2/3 phiếu prevote cho CÙNG một block → chuyển sang precommit
    if (this.phase === 'prevote') {
      const ketQua = tallyVotes(prevotes, quorum);
      if (ketQua && this.proposal?.hash === ketQua.blockHash) {
        this.phase = 'precommit';
        this.record(
          '③ PRECOMMIT',
          `Đã đếm được ${ketQua.count}/${this.deps.validators.size} phiếu prevote cho block ${short(ketQua.blockHash)} (cần ${quorum}) → tôi cam kết bằng phiếu precommit`,
          { blockHash: short(ketQua.blockHash), soPhieu: `${ketQua.count}/${this.deps.validators.size}` },
        );
        this.castVote('precommit', ketQua.blockHash);
      }
    }

    // ④ Đủ 2/3 phiếu precommit → CHỐT BLOCK
    if (this.phase === 'precommit') {
      const ketQua = tallyVotes(precommits, quorum);
      if (ketQua) this.commit(ketQua.blockHash, precommits);
    }
  }

  /** ④ CHỐT: đính phiếu vào block làm bằng chứng rồi nối vào chuỗi */
  private commit(blockHash: string, precommits: Vote[]): void {
    // Trường hợp hiếm: đủ phiếu nhưng mình chưa nhận được block (mạng trễ)
    // → không tự bịa ra block, cứ để cơ chế đồng bộ kéo về sau.
    if (!this.proposal || this.proposal.hash !== blockHash) {
      this.record('CHỜ ĐỒNG BỘ', `Đủ phiếu cho block ${short(blockHash)} nhưng tôi chưa nhận được block đó — sẽ tải về khi đồng bộ`);
      return;
    }

    // Đính BẰNG CHỨNG ĐỒNG THUẬN vào block
    const block: Block = {
      ...this.proposal,
      commitVotes: precommits.filter((v) => v.blockHash === blockHash),
    };

    const loi = this.deps.chain.addBlock(block); // cửa kiểm tra cuối cùng
    if (loi) {
      this.record('CHỐT THẤT BẠI', `Chuỗi từ chối block: ${loi}`, { loi });
      this.enterRound(this.round + 1);
      return;
    }

    this.phase = 'commit';
    this.clearTimers();
    this.deps.mempool.remove(block.transactions); // giao dịch đã xác nhận → rời phòng chờ
    this.deps.mempool.prune();
    this.stats.blocksCommitted++;
    this.record(
      '④ CHỐT BLOCK ✔',
      `Đủ ${block.commitVotes.length}/${this.deps.validators.size} phiếu precommit → block #${block.header.height} (${short(block.hash)}) chính thức vào chuỗi cùng ${block.transactions.length} giao dịch`,
      { blockHash: short(block.hash), soGiaoDich: block.transactions.length, soPhieuCommit: block.commitVotes.length },
    );

    // Nghỉ một nhịp rồi bắt đầu block tiếp theo
    setTimeout(() => {
      if (this.running) this.startHeight(this.deps.chain.nextHeight);
    }, 200);
  }

  /* ════════════════════════════════════════════════════════════════════════
     PHẦN F — Tiện ích nội bộ
     ════════════════════════════════════════════════════════════════════════ */

  /** Ký một lá phiếu, phát cho cả mạng, và tự đếm phiếu của chính mình */
  private castVote(type: VoteType, blockHash: string): void {
    const vote = createVote({
      type,
      height: this.height,
      round: this.round,
      blockHash,
      validatorId: this.deps.self.id,
      publicKey: this.deps.self.publicKey,
      privateKey: this.deps.privateKey,
    });
    this.deps.broadcast({ type: 'vote', payload: vote });
    this.handleVote(vote); // phiếu của mình cũng phải được tính
  }

  /** Lấy các bản tin đã đến sớm ra xử lý khi tới đúng chiều cao của chúng */
  private replayBuffered(): void {
    const proposals = this.futureProposals.filter((b) => b.header.height === this.height);
    this.futureProposals = this.futureProposals.filter((b) => b.header.height !== this.height);
    for (const block of proposals) this.handleProposal(block);

    const votes = this.futureVotes.filter((v) => v.height === this.height);
    this.futureVotes = this.futureVotes.filter((v) => v.height !== this.height);
    for (const vote of votes) this.handleVote(vote);
  }

  private summarize(votes: Vote[]) {
    return {
      total: votes.length,
      chiTiet: votes.map((v) => ({ validator: v.validatorId, bauCho: v.blockHash === NIL ? 'PHIẾU TRẮNG' : short(v.blockHash) })),
    };
  }

  private record(event: string, moTa: string, detail?: Record<string, unknown>): void {
    this.history.push({ at: Date.now(), event, moTa, height: this.height, round: this.round, detail });
    if (this.history.length > 200) this.history.shift();
    this.deps.log(event, moTa, detail);
  }
}

/** Rút gọn hash cho dễ đọc khi in ra màn hình */
function short(hash: string): string {
  return hash.slice(0, 10);
}
