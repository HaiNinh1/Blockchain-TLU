/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 2 · SỔ CÁI]  mempool.ts — Hàng đợi giao dịch chờ vào block
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Nhận giao dịch, chạy thử trước khi nhận, giữ theo thứ tự
                       đến, đưa cho leader đóng block, và kiểm tra lại toàn bộ
                       hàng đợi mỗi khi có block mới.
   • Ai gọi file này?  network/node.ts (nhận giao dịch), consensus/engine.ts
                       (lấy giao dịch đóng block, dọn sau khi chốt)
   • File này gọi ai?  ledger/state.ts, ledger/transaction.ts

   💡 Ý TƯỞNG CHÍNH: "SỔ NHÁP"
      pending = sổ cái đã chốt + lần lượt mọi giao dịch đang chờ (theo thứ tự đến)
      • Giao dịch mới chỉ được nhận nếu áp dụng được lên sổ nháp — tự động kiểm
        đúng nonce tiếp theo, đủ số dư sau khi trừ các lệnh đang chờ, đúng quyền…
        cho CẢ 8 loại giao dịch mà không phải viết luật riêng cho mempool.
      • Vì hàng đợi đã chạy thử hợp lệ theo đúng thứ tự, nên lấy N giao dịch ĐẦU
        hàng thì nonce và số dư luôn khớp. (Bản cũ sắp theo phí nên có thể lấy
        nonce 1 mà bỏ nonce 0 → block sai → leader kẹt mãi. Lỗi đó không còn.)
        Riêng lệnh hoán đổi có thể hết hạn trong lúc chờ: khi đó buildBlock
        (core/blockchain.ts) thử lại thấy sai thì bỏ qua, block vẫn hợp lệ.
      • Có block mới → dựng lại sổ nháp từ sổ cái mới, giao dịch nào không còn
        hợp lệ (đã vào block khác, hết hạn, mất số dư…) thì loại và ghi lý do.
   ═══════════════════════════════════════════════════════════════════════════ */
import type { Transaction } from '../types.js';
import type { TxContext, WorldState } from './state.js';
import { validateTransaction } from './transaction.js';

export interface MempoolOptions {
  /** Số giao dịch tối đa trong hàng đợi */
  maxSize: number;
  /** Giao dịch chờ quá lâu thì bỏ (ms) */
  ttlMs: number;
  /** Số giao dịch đang chờ tối đa của một người gửi */
  maxPerSender: number;
}

export const DEFAULT_MEMPOOL_OPTIONS: MempoolOptions = { maxSize: 5000, ttlMs: 10 * 60_000, maxPerSender: 200 };

export interface MempoolDeps {
  chainId: string;
  /** Lấy sổ cái đã chốt. Là HÀM vì mỗi block chốt xong có một WorldState mới, gọi lại mới được bản mới nhất */
  state: () => WorldState;
  /** Ngữ cảnh dự kiến của block kế tiếp (chiều cao, giờ hiện tại) */
  nextContext: () => TxContext;
  now?: () => number;
}

export interface RejectedTx {
  reason: string;
  at: number;
}

/** Chỉ nhớ lý do của chừng này giao dịch bị loại gần nhất, để không đầy bộ nhớ */
const MAX_REJECTED = 2000;

export class Mempool {
  private queue: Transaction[] = []; // giao dịch đang chờ, theo thứ tự đến
  private hashes = new Set<string>(); // hash của các giao dịch trong queue, để tra nhanh "đã có chưa"
  private addedAt = new Map<string, number>(); // hash → lúc vào hàng đợi, để bỏ giao dịch chờ quá lâu
  private pending: WorldState; // SỔ NHÁP (xem phần Ý tưởng chính ở đầu file)
  private rejected = new Map<string, RejectedTx>(); // hash → lý do bị loại, để người gửi tra lại
  private readonly opts: MempoolOptions;

  // Ghi "private readonly deps" ngay trong ngoặc = TypeScript tự tạo trường this.deps và gán luôn
  constructor(private readonly deps: MempoolDeps, opts: Partial<MempoolOptions> = {}) {
    this.opts = { ...DEFAULT_MEMPOOL_OPTIONS, ...opts };
    this.pending = deps.state().clone();
  }

  private now(): number {
    return this.deps.now ? this.deps.now() : Date.now();
  }

  size(): number {
    return this.queue.length;
  }

  has(hash: string): boolean {
    return this.hashes.has(hash);
  }

  list(): Transaction[] {
    return [...this.queue];
  }

  /** Nonce tiếp theo người gửi nên dùng (đã tính các giao dịch đang chờ) */
  nextNonce(address: string): number {
    return this.pending.getNonce(address);
  }

  /** Lý do một giao dịch bị loại khỏi hàng đợi (nếu có) */
  rejection(hash: string): RejectedTx | undefined {
    return this.rejected.get(hash);
  }

  /** Nhận giao dịch mới. Trả về null nếu nhận, hoặc lý do từ chối. */
  add(tx: Transaction): string | null {
    if (this.hashes.has(tx.hash)) return 'Giao dịch đã có trong hàng đợi';
    if (this.queue.length >= this.opts.maxSize) return 'Hàng đợi đã đầy, thử lại sau';

    // Lớp 1 — tự thân: định dạng, mã mạng, hash, chữ ký (không cần sổ cái)
    const invalid = validateTransaction(tx, this.deps.chainId);
    if (invalid) return invalid;

    // Không để một người gửi chiếm hết hàng đợi
    const waitingFromSender = this.queue.filter((waiting) => waiting.from === tx.from).length;
    if (waitingFromSender >= this.opts.maxPerSender) return `Người gửi đã có ${this.opts.maxPerSender} giao dịch đang chờ`;

    // Lớp 2 — theo sổ cái: chạy thử trên sổ nháp, áp dụng được thì mới nhận
    const rejectedReason = this.pending.applyTransaction(tx, this.deps.nextContext());
    if (rejectedReason) return rejectedReason;

    this.queue.push(tx);
    this.hashes.add(tx.hash);
    this.addedAt.set(tx.hash, this.now());
    this.rejected.delete(tx.hash); // lần trước bị loại, lần này nhận được → xoá lý do cũ
    return null;
  }

  /** Lấy tối đa `max` giao dịch đầu hàng để leader đóng block */
  reap(max: number): Transaction[] {
    return this.queue.slice(0, max);
  }

  /**
   * Gọi sau mỗi block được chốt: bỏ giao dịch đã vào chuỗi, dựng lại sổ nháp từ
   * sổ cái mới và loại các giao dịch không còn hợp lệ.
   */
  update(committed: Transaction[]): void {
    const now = this.now();

    // ① Bỏ các giao dịch đã nằm trong block
    const committedHashes = new Set(committed.map((tx) => tx.hash));
    const remaining = this.queue.filter((tx) => !committedHashes.has(tx.hash));
    for (const hash of committedHashes) {
      this.hashes.delete(hash);
      this.addedAt.delete(hash);
    }

    // ② Sổ nháp mới bắt đầu từ sổ cái vừa chốt
    this.pending = this.deps.state().clone();
    this.queue = [];

    // ③ Áp dụng lại từng giao dịch còn chờ lên sổ nháp, theo đúng thứ tự cũ
    const ctx = this.deps.nextContext();
    for (const tx of remaining) {
      const waitedMs = now - (this.addedAt.get(tx.hash) ?? now);
      if (waitedMs > this.opts.ttlMs) {
        this.drop(tx.hash, 'Chờ quá lâu, đã bị loại khỏi hàng đợi');
        continue;
      }
      const rejectedReason = this.pending.applyTransaction(tx, ctx);
      if (rejectedReason) this.drop(tx.hash, rejectedReason);
      else this.queue.push(tx);
    }
  }

  /** Loại một giao dịch và nhớ lý do, để GET /txs/:hash trả lời được cho người gửi */
  private drop(hash: string, reason: string): void {
    this.hashes.delete(hash);
    this.addedAt.delete(hash);
    this.rejected.set(hash, { reason, at: this.now() });
    if (this.rejected.size > MAX_REJECTED) {
      const oldest = this.rejected.keys().next().value; // Map giữ thứ tự thêm vào nên khoá đầu là cũ nhất
      if (oldest) this.rejected.delete(oldest);
    }
  }
}
