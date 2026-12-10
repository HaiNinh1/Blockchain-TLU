/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 2 · VÍ]  mempool.ts — Phòng chờ của giao dịch
   ───────────────────────────────────────────────────────────────────────────
   • Tóm tắt 1 câu:   Phòng chờ tạm trong RAM giữ các giao dịch hợp lệ chưa vào
                      block — gác 5 cửa chống trùng/tiêu lố tiền đang chờ và
                      chọn giao dịch ưu tiên phí cao, đúng thứ tự nonce cho leader.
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

/**
 * Ý NGHĨA CỦA `Mempool` (tại sao không ghi thẳng giao dịch vào Blockchain mà phải có phòng chờ?):
 * • Tạo một block cần cả 4 node bỏ phiếu mất thời gian (~1 giây) và mỗi block gom nhiều giao dịch cùng lúc.
 * • Mempool đóng vai trò vùng đệm tạm trong RAM để giữ giao dịch vừa gửi tới và lọc sạch giao dịch rác/giả mạo
 *   ngay từ cửa trước khi lan truyền sang 3 node kia hay đưa vào đồng thuận.
 */
export class Mempool {
  /** Hàng đợi tạm trong RAM: key = `tx.hash`, value = `Transaction` (dùng hash làm key để chống trùng O(1)) */
  private pool = new Map<string, Transaction>();

  /**
   * TÁC DỤNG: Tạo phòng chờ gắn với `WorldState` (để tra số dư/nonce) và giới hạn tối đa `maxSize = 1000`.
   * Ý NGHĨA: Giới hạn `maxSize` ngăn kẻ xấu spam hàng triệu giao dịch làm tràn RAM chết node (chống DoS).
   */
  constructor(private readonly state: WorldState, private readonly maxSize = 1000) {}

  /** TÁC DỤNG: Đếm số lượng giao dịch hiện đang nằm chờ trong phòng chờ */
  size(): number {
    return this.pool.size;
  }

  /**
   * TÁC DỤNG: Kiểm tra giao dịch (theo `hash`) đã có trong phòng chờ chưa.
   * Ý NGHĨA: Giúp mạng P2P dừng lan truyền (gossip) ngay nếu đã nhận rồi, tránh 4 node gửi lặp nhau vô tận!
   */
  has(hash: string): boolean {
    return this.pool.has(hash);
  }

  /** TÁC DỤNG: Trả về danh sách toàn bộ giao dịch đang nằm chờ dưới dạng mảng */
  list(): Transaction[] {
    return [...this.pool.values()];
  }

  /**
   * TÁC DỤNG: Tiếp nhận giao dịch mới vào phòng chờ sau khi qua 5 cửa gác cổng (trả `null` = nhận, `string` = từ chối).
   * Ý NGHĨA:
   * • Lọc rác ngay từ đầu để không lãng phí băng thông mạng và công sức bỏ phiếu cho giao dịch lỗi.
   * • Cửa ④ và ⑤ tính gộp cả CÁC GIAO DỊCH ĐANG CHỜ để: (1) cho phép 1 người gửi nhiều lệnh liên tiếp đúng thứ tự,
   *   và (2) chặn trò lách luật "có 100 đồng nhưng gửi nhanh 2 lệnh 60 đồng cùng lúc trước khi block kịp chốt"!
   */
  add(tx: Transaction): string | null {
    // ① Phòng chờ đầy chưa? (chống tấn công làm ngập RAM)
    if (this.pool.size >= this.maxSize) return 'Mempool đầy';

    // ② Trùng `tx.hash` chưa?
    if (this.pool.has(tx.hash)) return 'Giao dịch đã tồn tại trong mempool';

    // ③ Kiểm tra 7 lớp tĩnh: chữ ký Ed25519, hash, địa chỉ khớp publicKey, số tiền > 0...
    const loi = validateTransaction(tx);
    if (loi) return loi;

    // ④ Kiểm tra `nonce` nối tiếp = nonce đã chốt trên sổ + số giao dịch cùng người gửi đang chờ
    //    (chặn gửi nhảy cóc hoặc gửi trùng nonce)
    const dangCho = this.list().filter((t) => t.from === tx.from).length;
    const nonceCanCo = this.state.getNextNonce(tx.from) + dangCho;
    if (tx.nonce !== nonceCanCo) return `Nonce sai: cần ${nonceCanCo}, nhận ${tx.nonce}`;

    // ⑤ Chống tiêu hai lần lúc đang chờ: số dư thật TRỪ tổng tiền các lệnh đang xếp hàng phải đủ trả lệnh mới
    //    (ví dụ có 100 đồng, đã gửi 1 lệnh 60 đồng đang chờ → gửi thêm lệnh 60 đồng nữa sẽ bị chặn ngay!)
    const soDu = this.state.getBalance(tx.from);
    const daGiuCho = this.list()
      .filter((t) => t.from === tx.from)
      .reduce((tong, t) => tong + t.amount + t.fee, 0);
    if (soDu - daGiuCho < tx.amount + tx.fee) return 'Số dư không đủ (đã tính cả giao dịch đang chờ)';

    this.pool.set(tx.hash, tx);
    return null;
  }

  /**
   * TÁC DỤNG: Chọn tối đa `limit` giao dịch để leader đóng vào block đề xuất (chỉ đọc, CHƯA xoá khỏi mempool).
   * Ý NGHĨA:
   * • Tại sao sắp xếp 2 lượt? Lượt 1 ưu tiên `fee` cao trước (ai trả phí cao được xác nhận sớm, giống Bitcoin/Ethereum).
   *   Nhưng nếu Alice gửi tx0 (phí 1) và tx1 (phí 5), lượt 1 sẽ đảo tx1 lên trước tx0 → `applyBlock` sẽ báo lỗi
   *   sai nonce! Nên lượt 2 bắt buộc chỉnh lại đúng thứ tự `nonce` tăng dần cho cùng 1 người gửi.
   * • Tại sao chưa xoá ngay? Vì block đề xuất có thể bị mạng bác bỏ hoặc leader chết giữa chừng — xoá sớm sẽ làm mất
   *   giao dịch của người dùng; chỉ khi block thực sự Commit mới gọi `remove()`.
   */
  take(limit: number): Transaction[] {
    return this.list()
      .sort((a, b) => b.fee - a.fee || a.nonce - b.nonce || a.timestamp - b.timestamp)
      .slice(0, limit)
      .sort((a, b) => (a.from === b.from ? a.nonce - b.nonce : 0));
  }

  /**
   * TÁC DỤNG: Xoá các giao dịch vừa được đóng vào block đã chốt khỏi phòng chờ.
   * Ý NGHĨA: Tránh để leader của block kế tiếp bốc nhầm lại giao dịch đã chạy rồi.
   */
  remove(txs: Transaction[]): void {
    for (const tx of txs) this.pool.delete(tx.hash);
  }

  /**
   * TÁC DỤNG: Dọn sạch các giao dịch lỗi thời (có `nonce` nhỏ hơn nonce hiện tại trên sổ số dư).
   * Ý NGHĨA: Khi node vừa đồng bộ chuỗi từ peer khác về, các giao dịch cũ có thể còn kẹt trong RAM — `prune()`
   * dọn sạch chúng để phòng chờ luôn khớp với trạng thái mới nhất của sổ số dư.
   */
  prune(): void {
    for (const [hash, tx] of [...this.pool.entries()]) {
      if (tx.nonce < this.state.getNextNonce(tx.from)) this.pool.delete(hash);
    }
  }
}
