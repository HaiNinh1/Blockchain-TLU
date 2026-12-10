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
  /**
   * Hàng đợi tạm trong RAM: key = `tx.hash`, value = `Transaction`.
   * Dùng `tx.hash` làm khoá của `Map` giúp kiểm tra trùng lặp trong O(1) (`this.pool.has(hash)`).
   */
  private pool = new Map<string, Transaction>();

  /**
   * `state`: tham chiếu tới `WorldState` của node này để tra số dư & nonce đã chốt.
   * `maxSize`: giới hạn tối đa 1000 giao dịch chờ (chống bị spam tràn RAM).
   */
  constructor(private readonly state: WorldState, private readonly maxSize = 1000) {}

  /** Số giao dịch hiện đang nằm chờ trong mempool */
  size(): number {
    return this.pool.size;
  }

  /** Kiểm tra 1 giao dịch đã nằm trong mempool chưa (dùng bởi `node.ts` để tránh gossip lặp vô tận) */
  has(hash: string): boolean {
    return this.pool.has(hash);
  }

  /** Trả về danh sách tất cả giao dịch đang chờ dưới dạng mảng */
  list(): Transaction[] {
    return [...this.pool.values()];
  }

  /* ═══════════════════════════════════════════════════════════════════════
     NHẬN MỘT GIAO DỊCH MỚI — 5 cửa kiểm tra gác cổng trước khi cho vào chờ
     ═══════════════════════════════════════════════════════════════════════
     Được gọi bởi `network/node.ts › submitTransaction()` ngay khi node nhận
     giao dịch từ người dùng (`POST /tx`) hoặc từ peer khác (`POST /p2p/message`).
     @returns null nếu hợp lệ và đã thêm vào pool, hoặc chuỗi lý do từ chối. */
  add(tx: Transaction): string | null {
    // ① Phòng chờ đã đầy chưa? (chống tấn công DoS làm ngập bộ nhớ RAM)
    if (this.pool.size >= this.maxSize) return 'Mempool đầy';

    // ② Đã có giao dịch này rồi chưa? (trùng hash → bỏ qua, không lưu 2 lần)
    if (this.pool.has(tx.hash)) return 'Giao dịch đã tồn tại trong mempool';

    // ③ Kiểm tra 7 lớp tĩnh: chữ ký Ed25519, hash, địa chỉ khớp publicKey, số tiền > 0...
    const loi = validateTransaction(tx);
    if (loi) return loi;

    // ④ KIỂM TRA NONCE NỐI TIẾP (tính cả các giao dịch đang chờ chưa vào chuỗi):
    //    • `this.state.getNextNonce(tx.from)` = nonce kế tiếp trên sổ đã chốt.
    //    • `dangCho` = số giao dịch của chính người này đang đợi trong mempool.
    //    Ví dụ: Alice đã chốt 2 giao dịch (nonce 0, 1 → state.getNextNonce = 2),
    //    và đang có 1 giao dịch chờ trong mempool (nonce 2 → dangCho = 1)
    //    → giao dịch mới gửi lên BẮT BUỘC phải mang nonce = 2 + 1 = 3!
    //    Nhờ vậy không cho gửi nhảy cóc (ví dụ gửi thẳng nonce 7) và không cho gửi trùng nonce.
    const dangCho = this.list().filter((t) => t.from === tx.from).length;
    const nonceCanCo = this.state.getNextNonce(tx.from) + dangCho;
    if (tx.nonce !== nonceCanCo) return `Nonce sai: cần ${nonceCanCo}, nhận ${tx.nonce}`;

    // ⑤ CHỐNG TIÊU HAI LẦN TRONG PHÒNG CHỜ (Double-Spend lúc chưa chốt block):
    //    • `soDu`: số tiền hiện tại trên sổ đã chốt (WorldState).
    //    • `daGiuCho`: tổng (amount + fee) của TẤT CẢ giao dịch cùng người gửi đang xếp hàng trong mempool.
    //    Ví dụ: Alice có 100 đồng. Gửi tx0 = 60 đồng (qua, daGiuCho = 60).
    //    Chưa kịp tạo block, Alice gửi tiếp tx1 = 60 đồng → `100 - 60 = 40 < 60` → CHẶN NGAY!
    const soDu = this.state.getBalance(tx.from);
    const daGiuCho = this.list()
      .filter((t) => t.from === tx.from)
      .reduce((tong, t) => tong + t.amount + t.fee, 0);
    if (soDu - daGiuCho < tx.amount + tx.fee) return 'Số dư không đủ (đã tính cả giao dịch đang chờ)';

    // ✔ Qua hết 5 cửa → cất vào phòng chờ để leader sắp tới gom vào block
    this.pool.set(tx.hash, tx);
    return null;
  }

  /**
   * Leader gọi hàm này ở pha ① PROPOSE (`consensus/engine.ts › tryPropose`) để lấy tối đa
   * `limit` giao dịch đóng vào block đề xuất.
   *
   * Lưu ý: hàm này CHỈ LẤY RA ĐỌC chứ KHÔNG xoá ngay khỏi mempool!
   * Vì block đề xuất có thể bị mạng từ chối hoặc hết giờ (view change); chỉ khi block
   * CHÍNH THỨC COMMIT ở pha ④ thì `engine.ts` mới gọi `mempool.remove()`.
   *
   * Quy tắc sắp xếp 2 lượt:
   *  • Lượt 1: ưu tiên `fee` cao trước (`b.fee - a.fee`) — giống Bitcoin/Ethereum, ai trả phí
   *    cao được ưu tiên lên block sớm; bằng phí thì ưu tiên `nonce` nhỏ hơn, rồi `timestamp` sớm hơn.
   *  • Cắt lấy tối đa `limit` giao dịch đầu tiên (`.slice(0, limit)`).
   *  • Lượt 2: đảm bảo các giao dịch của CÙNG 1 người gửi luôn xếp theo `nonce` tăng dần
   *    (nonce 0 phải chạy trước nonce 1, nếu đảo ngược thì `state.applyBlock` sẽ báo lỗi sai nonce!).
   */
  take(limit: number): Transaction[] {
    return this.list()
      .sort((a, b) => b.fee - a.fee || a.nonce - b.nonce || a.timestamp - b.timestamp)
      .slice(0, limit)
      .sort((a, b) => (a.from === b.from ? a.nonce - b.nonce : 0));
  }

  /**
   * Xoá danh sách giao dịch vừa được đóng vào block đã chốt (gọi sau pha ④ COMMIT
   * hoặc khi node đồng bộ nhận block mới trong `node.ts › syncWithPeers`).
   */
  remove(txs: Transaction[]): void {
    for (const tx of txs) this.pool.delete(tx.hash);
  }

  /**
   * Dọn rác mempool: xoá mọi giao dịch đã lỗi thời (có `tx.nonce` nhỏ hơn nonce hiện tại
   * trong `WorldState` — tức là số thứ tự đó đã được dùng bởi một block khác rồi).
   * Được gọi trong `engine.ts` sau khi commit và trong `node.ts` sau khi đồng bộ chuỗi.
   */
  prune(): void {
    for (const [hash, tx] of [...this.pool.entries()]) {
      if (tx.nonce < this.state.getNextNonce(tx.from)) this.pool.delete(hash);
    }
  }
}
