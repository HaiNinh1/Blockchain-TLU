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
        hàng luôn tạo được block hợp lệ. (Bản cũ sắp theo phí nên có thể lấy
        nonce 1 mà bỏ nonce 0 → block sai → leader kẹt mãi. Lỗi đó không còn.)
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
  /** Sổ cái đã chốt hiện tại */
  state: () => WorldState;
  /** Ngữ cảnh dự kiến của block kế tiếp (chiều cao, giờ hiện tại) */
  nextContext: () => TxContext;
  now?: () => number;
}

export class Mempool {
  private queue: Transaction[] = [];
  private hashes = new Set<string>();
  private addedAt = new Map<string, number>();
  private pending: WorldState;
  private rejected = new Map<string, { reason: string; at: number }>();
  private readonly opts: MempoolOptions;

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
  rejection(hash: string): { reason: string; at: number } | undefined {
    return this.rejected.get(hash);
  }

  /** Nhận giao dịch mới. Trả về null nếu nhận, hoặc lý do từ chối. */
  add(tx: Transaction): string | null {
    if (this.hashes.has(tx.hash)) return 'Giao dịch đã có trong hàng đợi';
    if (this.queue.length >= this.opts.maxSize) return 'Hàng đợi đã đầy, thử lại sau';
    const err = validateTransaction(tx, this.deps.chainId);
    if (err) return err;
    if (this.queue.filter((t) => t.from === tx.from).length >= this.opts.maxPerSender)
      return `Người gửi đã có ${this.opts.maxPerSender} giao dịch đang chờ`;

    // Chạy thử trên sổ nháp — áp dụng được thì mới nhận
    const loi = this.pending.applyTransaction(tx, this.deps.nextContext());
    if (loi) return loi;

    this.queue.push(tx);
    this.hashes.add(tx.hash);
    this.addedAt.set(tx.hash, this.now());
    this.rejected.delete(tx.hash);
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
    const done = new Set(committed.map((t) => t.hash));
    const now = this.now();
    const remaining = this.queue.filter((t) => !done.has(t.hash));
    for (const h of done) {
      this.hashes.delete(h);
      this.addedAt.delete(h);
    }

    this.pending = this.deps.state().clone();
    this.queue = [];
    const ctx = this.deps.nextContext();
    for (const tx of remaining) {
      const age = now - (this.addedAt.get(tx.hash) ?? now);
      const loi = age > this.opts.ttlMs ? 'Chờ quá lâu, đã bị loại khỏi hàng đợi' : this.pending.applyTransaction(tx, ctx);
      if (loi) {
        this.drop(tx.hash, loi);
      } else {
        this.queue.push(tx);
      }
    }
  }

  private drop(hash: string, reason: string): void {
    this.hashes.delete(hash);
    this.addedAt.delete(hash);
    this.rejected.set(hash, { reason, at: this.now() });
    if (this.rejected.size > 2000) {
      const oldest = this.rejected.keys().next().value;
      if (oldest) this.rejected.delete(oldest);
    }
  }
}
