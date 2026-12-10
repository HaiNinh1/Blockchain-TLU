/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 1 · CORE]  blockchain.ts — Chuỗi khối
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Giữ danh sách block theo thứ tự và CANH CỬA: chỉ cho
                       block hợp lệ + đủ phiếu bầu được nối vào chuỗi.
   • Ai gọi file này?  consensus/engine.ts (nối block sau khi commit),
                       network/node.ts (nối block tải về khi đồng bộ),
                       network/api.ts (đọc dữ liệu trả cho người dùng)
   • File này gọi ai?  core/block.ts, consensus/vote.ts, wallet/state.ts,
                       wallet/transaction.ts (kiểm tra lại giao dịch khi verify)

   💡 ĐIỂM KHÁC BIỆT LỚN NHẤT so với Bitcoin: ở đây KHÔNG AI ĐÀO cả.
      Điều kiện để một block được vào chuỗi là "có ≥ 2/3 validator ký đồng ý",
      chứ không phải "ai giải xong bài toán băm trước".
   ═══════════════════════════════════════════════════════════════════════════ */
import type { Block, Transaction } from '../types.js';
import { createGenesisBlock, validateBlockStructure } from './block.js';
import { verifyCommitProof } from '../consensus/vote.js';
import type { ValidatorSet } from '../consensus/validatorSet.js';
import type { WorldState } from '../wallet/state.js';
import { validateTransaction } from '../wallet/transaction.js';

export class Blockchain {
  /** Toàn bộ chuỗi, phần tử [0] luôn là block genesis */
  private blocks: Block[] = [];

  constructor(
    private readonly state: WorldState,        // sổ số dư (của Thành viên 2)
    private readonly validators: ValidatorSet, // danh sách người bỏ phiếu (Thành viên 3)
    genesisTimestamp: number,
  ) {
    this.blocks.push(createGenesisBlock(genesisTimestamp));
  }

  /** Chiều cao của block mới nhất (genesis = 0) */
  get height(): number {
    return this.blocks.length - 1;
  }

  /** Chiều cao mà block TIẾP THEO sẽ mang */
  get nextHeight(): number {
    return this.blocks.length;
  }

  get latestBlock(): Block {
    return this.blocks[this.blocks.length - 1];
  }

  get latestHash(): string {
    return this.latestBlock.hash;
  }

  getBlock(height: number): Block | undefined {
    return this.blocks[height];
  }

  getBlocks(from = 0, to = this.blocks.length): Block[] {
    return this.blocks.slice(from, to);
  }

  get totalTransactions(): number {
    return this.blocks.reduce((tong, block) => tong + block.transactions.length, 0);
  }

  /* ═════════════════════════════════════════════════════════════════════════
     5 ĐIỀU KIỆN ĐỂ MỘT BLOCK ĐƯỢC CHẤP NHẬN (+ điều kiện ⑥ khi nối thật)
     ═════════════════════════════════════════════════════════════════════════
     @param requireCommitProof
        false → đang ở pha ĐỀ XUẤT, block chưa có phiếu nào, bỏ qua điều kiện 5.
        true  → sắp nối vào chuỗi thật, BẮT BUỘC phải có đủ phiếu.
     @returns null nếu hợp lệ, hoặc lý do từ chối.
  */
  validateCandidate(block: Block, requireCommitProof: boolean): string | null {
    // ① Nội dung block có khớp hash của chính nó không?
    const loiCauTruc = validateBlockStructure(block);
    if (loiCauTruc) return loiCauTruc;

    // ② Chiều cao có đúng là block kế tiếp không? (không nhảy cóc, không trùng)
    if (block.header.height !== this.nextHeight)
      return `Sai chiều cao: cần ${this.nextHeight}, nhận ${block.header.height}`;

    // ③ Có nối đúng vào cuối chuỗi hiện tại không?
    if (block.header.prevHash !== this.latestHash)
      return 'prevHash không trỏ tới block cuối cùng (block này thuộc nhánh khác)';

    // ④ Người đề xuất có đúng là leader của vòng này không?
    //    → chặn việc một validator tự ý tạo block khi chưa tới lượt.
    if (!this.validators.isLeader(block.header.proposer, block.header.height, block.header.round))
      return `${block.header.proposer} không phải leader của vòng này`;

    // ⑤ Toàn bộ giao dịch có áp dụng được lên sổ số dư không?
    //    Thử trên BẢN SAO trước để không làm bẩn dữ liệu thật.
    const banSao = this.state.clone();
    const viValidator = this.validators.get(block.header.proposer)?.address;
    const loiGiaoDich = banSao.applyBlock(block, viValidator);
    if (loiGiaoDich) return loiGiaoDich;

    // ⑥ (chỉ khi nối thật) Có đủ ≥ 2/3 chữ ký validator đồng ý không?
    if (requireCommitProof) {
      const loiPhieu = verifyCommitProof(block.commitVotes, block.hash, block.header.height, this.validators);
      if (loiPhieu) return loiPhieu;
    }

    return null;
  }

  /** Nối block vào chuỗi và cập nhật số dư. Trả về null nếu thành công. */
  addBlock(block: Block): string | null {
    const loi = this.validateCandidate(block, true); // lần này BẮT BUỘC có phiếu
    if (loi) return loi;

    const viValidator = this.validators.get(block.header.proposer)?.address;
    const loiApDung = this.state.applyBlock(block, viValidator); // ghi số dư thật
    if (loiApDung) return loiApDung;

    this.blocks.push(block);
    return null;
  }

  /**
   * Duyệt lại TOÀN BỘ chuỗi từ đầu — dùng cho lệnh `npm run cli -- verify`.
   * Đây chính là thứ chứng minh "không ai sửa được lịch sử".
   */
  verifyChain(): { valid: boolean; error?: string; checkedBlocks: number } {
    for (let i = 1; i < this.blocks.length; i++) {
      const block = this.blocks[i];

      const loiCauTruc = validateBlockStructure(block);
      if (loiCauTruc) return { valid: false, error: `Block #${i}: ${loiCauTruc}`, checkedBlocks: i };

      if (block.header.prevHash !== this.blocks[i - 1].hash)
        return { valid: false, error: `Block #${i}: đứt liên kết prevHash`, checkedBlocks: i };

      // Kiểm tra lại TỪNG giao dịch: nội dung có còn khớp hash và chữ ký không?
      // (bắt được trường hợp kẻ xấu sửa số tiền nhưng giữ nguyên mã giao dịch)
      for (const tx of block.transactions) {
        const loiGiaoDich = validateTransaction(tx);
        if (loiGiaoDich) return { valid: false, error: `Block #${i}, giao dịch ${tx.hash.slice(0, 10)}: ${loiGiaoDich}`, checkedBlocks: i };
      }

      const loiPhieu = verifyCommitProof(block.commitVotes, block.hash, block.header.height, this.validators);
      if (loiPhieu) return { valid: false, error: `Block #${i}: ${loiPhieu}`, checkedBlocks: i };
    }
    return { valid: true, checkedBlocks: this.blocks.length - 1 }; // không tính block genesis
  }

  /**
   * ⚠ CHỈ DÙNG ĐỂ DEMO: đóng vai kẻ xấu sửa trộm một block CŨ ngay trong bộ nhớ
   * của node này (đổi số tiền của giao dịch đầu tiên thành 999999).
   * Mục đích: chạy `npm run cli -- verify` để thấy hệ thống phát hiện ngay.
   * Node khác KHÔNG bị ảnh hưởng — mỗi node giữ bản sao riêng của chuỗi.
   * @returns null nếu sửa được, hoặc lý do không sửa được.
   */
  tamperForDemo(height: number): string | null {
    const block = this.blocks[height];
    if (!block || height === 0) return 'Chỉ sửa được block đã có, từ #1 trở đi';
    if (block.transactions.length === 0) return `Block #${height} không có giao dịch nào để sửa`;
    block.transactions[0].amount = 999999; // sửa số tiền, giữ nguyên hash và chữ ký cũ
    return null;
  }

  /** Tra cứu một giao dịch trong toàn chuỗi theo hash */
  findTransaction(hash: string): { tx: Transaction; height: number } | undefined {
    for (const block of this.blocks) {
      const tx = block.transactions.find((t) => t.hash === hash);
      if (tx) return { tx, height: block.header.height };
    }
    return undefined;
  }
}
