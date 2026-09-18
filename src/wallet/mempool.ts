/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 2 · VÍ]  mempool.ts — Phòng chờ của giao dịch
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Giữ các giao dịch ĐÃ GỬI nhưng CHƯA ĐƯỢC XÁC NHẬN.
   • Ai gọi file này?  network/node.ts (nhận giao dịch mới),
                       consensus/engine.ts (leader lấy giao dịch để tạo block)
   • File này gọi ai?  wallet/transaction.ts, wallet/state.ts

   💡 VÒNG ĐỜI MỘT GIAO DỊCH:
      người dùng gửi → [MEMPOOL: đang chờ] → leader gom vào block đề xuất
      → mạng bỏ phiếu → block vào chuỗi → giao dịch bị xoá khỏi mempool ✔

      Mempool là bộ nhớ TẠM của riêng từng node (mỗi node có thể khác nhau
      một chút). Blockchain mới là dữ liệu VĨNH VIỄN và giống hệt nhau.
   ═══════════════════════════════════════════════════════════════════════════ */
import type { Transaction } from '../types.js';
import { validateTransaction } from './transaction.js';
import type { WorldState } from './state.js';

export class Mempool {
  /** khoá = hash giao dịch → tự động chống trùng lặp */
  private pool = new Map<string, Transaction>();

  constructor(private readonly state: WorldState, private readonly maxSize = 1000) {}

  size(): number {
    return this.pool.size;
  }

  has(hash: string): boolean {
    return this.pool.has(hash);
  }

  list(): Transaction[] {
    return [...this.pool.values()];
  }

  /* ═══════════════════════════════════════════════════════════════════════
     NHẬN MỘT GIAO DỊCH MỚI — 5 cửa kiểm tra
     ═══════════════════════════════════════════════════════════════════════
     @returns null nếu nhận, hoặc lý do từ chối. */
  add(tx: Transaction): string | null {
    // ① Phòng chờ đã đầy chưa? (chống tấn công làm ngập bộ nhớ)
    if (this.pool.size >= this.maxSize) return 'Mempool đầy';

    // ② Đã có giao dịch này rồi chưa?
    if (this.pool.has(tx.hash)) return 'Giao dịch đã tồn tại trong mempool';

    // ③ Chữ ký, hash, định dạng
    const loi = validateTransaction(tx);
    if (loi) return loi;

    // ④ Nonce phải nối tiếp: nonce trong sổ + số giao dịch của người này đang chờ.
    //    Ví dụ alice đã gửi 2 giao dịch (nonce 0, 1 đã vào chuỗi) và đang có
    //    1 giao dịch chờ (nonce 2) → giao dịch tiếp theo phải mang nonce 3.
    const dangCho = this.list().filter((t) => t.from === tx.from).length;
    const nonceCanCo = this.state.getNextNonce(tx.from) + dangCho;
    if (tx.nonce !== nonceCanCo) return `Nonce sai: cần ${nonceCanCo}, nhận ${tx.nonce}`;

    // ⑤ Số dư phải đủ SAU KHI đã trừ hết các giao dịch đang chờ của người này.
    //    Chặn trò: có 100 đồng nhưng gửi 2 giao dịch 60 đồng cùng lúc.
    const soDu = this.state.getBalance(tx.from);
    const daGiuCho = this.list()
      .filter((t) => t.from === tx.from)
      .reduce((tong, t) => tong + t.amount + t.fee, 0);
    if (soDu - daGiuCho < tx.amount + tx.fee) return 'Số dư không đủ (đã tính cả giao dịch đang chờ)';

    this.pool.set(tx.hash, tx);
    return null;
  }

  /**
   * Leader lấy tối đa `limit` giao dịch để đóng vào block.
   * Ưu tiên phí cao (giống blockchain thật: trả phí cao thì được xác nhận sớm),
   * nhưng giao dịch của cùng một người luôn giữ đúng thứ tự nonce.
   */
  take(limit: number): Transaction[] {
    return this.list()
      .sort((a, b) => b.fee - a.fee || a.nonce - b.nonce || a.timestamp - b.timestamp)
      .slice(0, limit)
      .sort((a, b) => (a.from === b.from ? a.nonce - b.nonce : 0));
  }

  /** Xoá các giao dịch vừa được đóng vào block (đã xác nhận xong) */
  remove(txs: Transaction[]): void {
    for (const tx of txs) this.pool.delete(tx.hash);
  }

  /** Dọn các giao dịch đã lỗi thời (nonce cũ hơn sổ số dư) */
  prune(): void {
    for (const [hash, tx] of [...this.pool.entries()]) {
      if (tx.nonce < this.state.getNextNonce(tx.from)) this.pool.delete(hash);
    }
  }
}
