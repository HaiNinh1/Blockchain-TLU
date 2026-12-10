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

/** Trạng thái của MỘT tài khoản trong World State (mô hình Account-based giống Ethereum) */
export interface Account {
  /** Số tiền hiện có của địa chỉ này */
  balance: number;
  /**
   * Số giao dịch tài khoản này ĐÃ GỬI THÀNH CÔNG vào chuỗi (bắt đầu từ 0).
   * • Giao dịch đầu tiên bắt buộc phải mang nonce = 0 → chạy xong nonce tăng thành 1.
   * • Giao dịch thứ 2 bắt buộc phải mang nonce = 1 → chạy xong nonce tăng thành 2.
   * • Lưu ý: NHẬN tiền KHÔNG làm tăng nonce, chỉ GỬI tiền mới tăng nonce!
   */
  nonce: number;
}

export class WorldState {
  /**
   * Bảng tra cứu trong RAM: địa chỉ ví ("0x...") ──► { balance, nonce }.
   * Dùng `Map` thay vì object thường để tra cứu/cập nhật nhanh O(1) và sạch hơn.
   */
  private accounts = new Map<string, Account>();

  /**
   * Khởi tạo sổ số dư ban đầu từ `GENESIS_BALANCES` (trong `config/genesis.ts`).
   * Mỗi ví demo (alice, bob, carol, dave) được nạp sẵn { balance: 1000, nonce: 0 }.
   */
  constructor(genesisBalances: Record<string, number> = {}) {
    for (const [address, balance] of Object.entries(genesisBalances)) {
      this.accounts.set(address, { balance, nonce: 0 });
    }
  }

  /**
   * Lấy thông tin tài khoản của 1 địa chỉ.
   * Nếu địa chỉ chưa từng có trong Map (ví dụ ví mới hoặc validator chưa từng nhận phí)
   * → trả về mặc định `{ balance: 0, nonce: 0 }` nhờ toán tử `??`.
   */
  getAccount(address: string): Account {
    return this.accounts.get(address) ?? { balance: 0, nonce: 0 };
  }

  /** Đọc nhanh số dư hiện tại của 1 địa chỉ */
  getBalance(address: string): number {
    return this.getAccount(address).balance;
  }

  /** Nonce mà giao dịch TIẾP THEO của địa chỉ này BẮT BUỘC phải mang khi vào chuỗi */
  getNextNonce(address: string): number {
    return this.getAccount(address).nonce;
  }

  /**
   * Xuất ảnh chụp toàn bộ bảng số dư dưới dạng object JSON thường để trả qua API `GET /balances`.
   * Dùng `{ ...v }` để sao chép nông từng object Account, tránh bên ngoài sửa nhầm dữ liệu gốc.
   */
  snapshot(): Record<string, Account> {
    return Object.fromEntries([...this.accounts.entries()].map(([k, v]) => [k, { ...v }]));
  }

  /**
   * Tạo BẢN SAO ĐỘC LẬP (deep copy) của toàn bộ WorldState.
   * • Dùng ở 2 chỗ cực kỳ quan trọng:
   *   1. `applyBlock()` bên dưới: chạy thử cả block trên bản nháp trước khi ghi thật.
   *   2. `core/blockchain.ts › validateCandidate()` (TV1): ở pha PREVOTE, validator
   *      chạy thử block đề xuất trên bản sao để xem các giao dịch có hợp lệ không,
   *      MÀ KHÔNG ĐỘNG VÀO số dư thật vì block lúc đó mới đang được bỏ phiếu!
   */
  clone(): WorldState {
    const banSao = new WorldState();
    for (const [address, account] of this.accounts) banSao.accounts.set(address, { ...account });
    return banSao;
  }

  /* ═══════════════════════════════════════════════════════════════════════
     ÁP DỤNG MỘT GIAO DỊCH — 3 lớp kiểm tra rồi mới thực sự chuyển tiền
     ═══════════════════════════════════════════════════════════════════════
     @param feeRecipient địa chỉ ví của validator đề xuất block (người được thưởng phí tx.fee)
     @returns null nếu thành công, hoặc chuỗi lý do thất bại. */
  applyTransaction(tx: Transaction, feeRecipient?: string): string | null {
    // ① Kiểm tra 7 lớp tĩnh (chữ ký số Ed25519, hash, địa chỉ khớp publicKey, số tiền > 0...)
    const loi = validateTransaction(tx);
    if (loi) return loi;

    // Lấy trạng thái hiện tại (số dư & nonce) của người gửi
    const nguoiGui = this.getAccount(tx.from);

    // ② CHỐNG TẤN CÔNG PHÁT LẠI (Replay Attack):
    //    Nonce trong giao dịch phải KHỚP ĐÚNG `nguoiGui.nonce` hiện tại.
    //    Ví dụ: Alice gửi tx0 (nonce=0) → chạy xong, sổ nâng nonce của Alice lên 1.
    //    Nếu kẻ xấu chép lại đúng gói tx0 gửi lần 2 → chữ ký vẫn thật, NHƯNG
    //    `tx.nonce (0) !== nguoiGui.nonce (1)` → bị chặn đứng ngay dòng này!
    if (tx.nonce !== nguoiGui.nonce) return `Nonce sai: cần ${nguoiGui.nonce}, nhận ${tx.nonce}`;

    // ③ KIỂM TRA ĐỦ TIỀN: người gửi phải trả cả tiền chuyển (`amount`) lẫn phí (`fee`).
    const tongPhaiTra = tx.amount + tx.fee;
    if (nguoiGui.balance < tongPhaiTra) return `Số dư không đủ: có ${nguoiGui.balance}, cần ${tongPhaiTra}`;

    // ✔ Qua đủ 3 cửa → cập nhật sổ số dư:
    //   • Trừ (amount + fee) và tăng nonce của người gửi lên +1.
    //   • Lưu ý: phải đọc `nguoiNhan` SAU khi cập nhật (hoặc trường hợp tự chuyển cho mình:
    //     nếu `tx.from === tx.to`, lấy `nguoiNhan` trước sẽ làm mất đoạn trừ tiền/tăng nonce ở dòng 81,
    //     trong demo các ví chuyển cho nhau nên `nguoiGui` và `nguoiNhan` là 2 ví khác nhau).
    const nguoiNhan = this.getAccount(tx.to);
    this.accounts.set(tx.from, { balance: nguoiGui.balance - tongPhaiTra, nonce: nguoiGui.nonce + 1 });
    this.accounts.set(tx.to, { ...nguoiNhan, balance: nguoiNhan.balance + tx.amount });

    // Trả phí giao dịch (`tx.fee`) cho ví của validator đã đề xuất block chứa giao dịch này
    // → Cơ chế khuyến khích validator làm việc và chống người dùng spam giao dịch rác.
    if (tx.fee > 0 && feeRecipient) {
      const validator = this.getAccount(feeRecipient);
      this.accounts.set(feeRecipient, { ...validator, balance: validator.balance + tx.fee });
    }
    return null;
  }

  /* ═══════════════════════════════════════════════════════════════════════
     ÁP DỤNG CẢ BLOCK — nguyên tắc NGUYÊN TỬ "tất cả hoặc không gì cả" (All-or-Nothing)
     ═══════════════════════════════════════════════════════════════════════
     ⚠ VÌ SAO PHẢI LÀM VẬY? (câu thầy hay hỏi)
       Giả sử 1 block có 5 giao dịch. Giao dịch #1, #2 hợp lệ nhưng #3 bị thiếu tiền.
       Nếu trừ tiền thẳng vào `this.accounts` thì #1, #2 đã bị trừ rồi mới phát hiện #3 lỗi
       → dữ liệu bị nửa vời (corrupt), hoặc node này dừng ở #3 còn node khác trạng thái lệch
       → cả mạng blockchain mất đồng bộ!
       Giải pháp chuẩn (giống Transaction trong CSDL):
         1. Clone ra `banNhap` để chạy thử từ đầu đến cuối.
         2. Hễ 1 giao dịch lỗi → return lỗi ngay, vứt bỏ `banNhap`, `this.accounts` NGUYÊN VẸN.
         3. Chỉ khi TẤT CẢ giao dịch đều qua → mới gán đè `this.accounts = banNhap.accounts`! */
  applyBlock(block: Block, feeRecipientAddress?: string): string | null {
    const banNhap = this.clone(); // bước 1: tạo bản nháp độc lập để chạy thử

    for (const tx of block.transactions) {
      const loi = banNhap.applyTransaction(tx, feeRecipientAddress);
      if (loi) return `Giao dịch ${tx.hash.slice(0, 10)} lỗi: ${loi}`; // bước 2: hỏng 1 → huỷ cả block, sổ thật không hề thay đổi
    }

    this.accounts = banNhap.accounts; // bước 3: toàn bộ hợp lệ → chính thức ghi đè vào sổ thật
    return null;
  }
}
