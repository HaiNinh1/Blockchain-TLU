/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 2 · VÍ]  state.ts — Sổ số dư (World State)
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Ghi nhớ mỗi địa chỉ còn bao nhiêu tiền và đã gửi bao
                       nhiêu giao dịch.
   • Ai gọi file này?  core/blockchain.ts (áp dụng block), wallet/mempool.ts,
                       network/api.ts (trả số dư cho người dùng)
   • File này gọi ai?  wallet/transaction.ts

   💡 PHÂN BIỆT HAI THỨ (thầy hay hỏi):
      • Blockchain = cuốn NHẬT KÝ, ghi lại mọi giao dịch đã từng xảy ra.
      • World state = BẢNG SỐ DƯ hiện tại, là kết quả sau khi đọc hết nhật ký.
      Mất world state không sao — đọc lại blockchain từ đầu là dựng lại được.
   ═══════════════════════════════════════════════════════════════════════════ */
import type { Block, Transaction } from '../types.js';
import { validateTransaction } from './transaction.js';

export interface Account {
  balance: number;
  /** Số giao dịch tài khoản này đã gửi thành công — cũng là nonce của giao dịch kế tiếp */
  nonce: number;
}

export class WorldState {
  private accounts = new Map<string, Account>();

  /** Khởi tạo với số dư ban đầu ghi trong block genesis */
  constructor(genesisBalances: Record<string, number> = {}) {
    for (const [address, balance] of Object.entries(genesisBalances)) {
      this.accounts.set(address, { balance, nonce: 0 });
    }
  }

  /** Địa chỉ chưa từng xuất hiện thì coi như có 0 đồng, nonce 0 */
  getAccount(address: string): Account {
    return this.accounts.get(address) ?? { balance: 0, nonce: 0 };
  }

  getBalance(address: string): number {
    return this.getAccount(address).balance;
  }

  /** Nonce mà giao dịch TIẾP THEO của địa chỉ này bắt buộc phải mang */
  getNextNonce(address: string): number {
    return this.getAccount(address).nonce;
  }

  snapshot(): Record<string, Account> {
    return Object.fromEntries([...this.accounts.entries()].map(([k, v]) => [k, { ...v }]));
  }

  /** Tạo bản sao độc lập — dùng để "chạy thử" mà không đụng vào dữ liệu thật */
  clone(): WorldState {
    const banSao = new WorldState();
    for (const [address, account] of this.accounts) banSao.accounts.set(address, { ...account });
    return banSao;
  }

  /* ═══════════════════════════════════════════════════════════════════════
     ÁP DỤNG MỘT GIAO DỊCH — 3 lớp kiểm tra rồi mới chuyển tiền
     ═══════════════════════════════════════════════════════════════════════
     @param feeRecipient địa chỉ ví của validator tạo block (người nhận phí)
     @returns null nếu thành công, hoặc lý do thất bại. */
  applyTransaction(tx: Transaction, feeRecipient?: string): string | null {
    // ① Chữ ký, hash, định dạng có hợp lệ không?
    const loi = validateTransaction(tx);
    if (loi) return loi;

    const nguoiGui = this.getAccount(tx.from);

    // ② CHỐNG TẤN CÔNG PHÁT LẠI: nonce phải khớp đúng số thứ tự đang chờ.
    //    Kẻ xấu chép lại giao dịch cũ của alice gửi lần nữa → nonce đã dùng → chặn.
    if (tx.nonce !== nguoiGui.nonce) return `Nonce sai: cần ${nguoiGui.nonce}, nhận ${tx.nonce}`;

    // ③ Có đủ tiền để trả cả số tiền chuyển lẫn phí không?
    const tongPhaiTra = tx.amount + tx.fee;
    if (nguoiGui.balance < tongPhaiTra) return `Số dư không đủ: có ${nguoiGui.balance}, cần ${tongPhaiTra}`;

    // ✔ Qua hết → chuyển tiền
    const nguoiNhan = this.getAccount(tx.to);
    this.accounts.set(tx.from, { balance: nguoiGui.balance - tongPhaiTra, nonce: nguoiGui.nonce + 1 });
    this.accounts.set(tx.to, { ...nguoiNhan, balance: nguoiNhan.balance + tx.amount });

    // Phí giao dịch → trả công cho validator đã tạo block
    if (tx.fee > 0 && feeRecipient) {
      const validator = this.getAccount(feeRecipient);
      this.accounts.set(feeRecipient, { ...validator, balance: validator.balance + tx.fee });
    }
    return null;
  }

  /* ═══════════════════════════════════════════════════════════════════════
     ÁP DỤNG CẢ BLOCK — kiểu "tất cả hoặc không gì cả" (nguyên tử)
     ═══════════════════════════════════════════════════════════════════════
     ⚠ VÌ SAO PHẢI LÀM VẬY? Nếu áp dụng lần lượt rồi giữa chừng gặp giao dịch
       lỗi, node A có thể dừng ở giao dịch thứ 3, node B dừng ở thứ 5 → số dư
       hai node khác nhau → mạng tan rã. Nên: chạy thử trên bản sao, chỉ khi
       TOÀN BỘ hợp lệ mới ghi đè vào dữ liệu thật. */
  applyBlock(block: Block, feeRecipientAddress?: string): string | null {
    const banNhap = this.clone(); // chạy thử ở đây

    for (const tx of block.transactions) {
      const loi = banNhap.applyTransaction(tx, feeRecipientAddress);
      if (loi) return `Giao dịch ${tx.hash.slice(0, 10)} lỗi: ${loi}`; // hỏng 1 → huỷ cả block
    }

    this.accounts = banNhap.accounts; // tất cả đều ổn → ghi thật
    return null;
  }
}
