/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 2 · VÍ]  state.ts — Sổ số dư (World State)
   ───────────────────────────────────────────────────────────────────────────
   • Tóm tắt 1 câu:   Bảng số dư và số thứ tự nonce hiện tại trong RAM — nơi
                      tiền thực sự bị trừ/cộng sau khi block được đồng thuận,
                      chống phát lại (replay) và áp dụng kiểu "tất cả hoặc không".
   • File này làm gì?  Ghi nhớ mỗi địa chỉ còn bao nhiêu tiền và đã gửi bao
                       nhiêu giao dịch.
   • Ai gọi file này?  core/blockchain.ts (áp dụng block), wallet/mempool.ts,
                       network/api.ts (trả số dư cho người dùng)
   • File này gọi ai?  wallet/transaction.ts

   💡 PHÂN BIỆT HAI THỨ:
      • Blockchain = cuốn NHẬT KÝ, ghi lại mọi giao dịch đã từng xảy ra.
      • World state = BẢNG SỐ DƯ hiện tại, là kết quả sau khi đọc hết nhật ký.
      Mất world state không sao — đọc lại blockchain từ đầu là dựng lại được.
   ═══════════════════════════════════════════════════════════════════════════ */
import type { Block, Transaction } from '../types.js';
import { validateTransaction } from './transaction.js';

/** Trạng thái của MỘT tài khoản trong World State (mô hình Account-based giống Ethereum) */
export interface Account {
  /** Số tiền hiện có của tài khoản */
  balance: number;
  /** Số giao dịch tài khoản này đã gửi thành công (0, 1, 2...) — chỉ GỬI tiền mới tăng, NHẬN tiền không tăng */
  nonce: number;
}

/**
 * Ý NGHĨA CỦA `WorldState` (tại sao đã có Blockchain rồi vẫn cần WorldState?):
 * • Nếu muốn biết Alice còn bao nhiêu tiền mà mỗi lần đều phải đọc lại từ block #0 đến block #10000
 *   để cộng trừ thì cực chậm → `WorldState` giữ sẵn BẢNG SỐ DƯ HIỆN TẠI trong RAM để tra cứu tức thì O(1).
 * • Mất `WorldState` không sao: chỉ cần đọc lại toàn bộ lịch sử Blockchain từ đầu là dựng lại được y hệt.
 */
export class WorldState {
  /** Bảng lưu số dư trong RAM: địa chỉ ví ("0x...") ──► { balance, nonce } */
  private accounts = new Map<string, Account>();

  /**
   * TÁC DỤNG: Khởi tạo sổ số dư ban đầu từ `GENESIS_BALANCES` (mỗi ví demo có sẵn 1000 đồng, nonce = 0).
   * Ý NGHĨA: Đảm bảo cả 4 node khởi động lên đều có cùng điểm xuất phát trước khi nhận giao dịch đầu tiên.
   */
  constructor(genesisBalances: Record<string, number> = {}) {
    for (const [address, balance] of Object.entries(genesisBalances)) {
      this.accounts.set(address, { balance, nonce: 0 });
    }
  }

  /**
   * TÁC DỤNG: Lấy `{ balance, nonce }` của 1 địa chỉ ví; ví chưa từng xuất hiện thì trả mặc định `{ balance: 0, nonce: 0 }`.
   * Ý NGHĨA: Trong blockchain KHÔNG cần bước "đăng ký mở tài khoản" trên server — bất kỳ địa chỉ `0x...` mới nào
   * chỉ cần có người chuyển tiền tới là tự động có số dư ngay.
   */
  getAccount(address: string): Account {
    return this.accounts.get(address) ?? { balance: 0, nonce: 0 };
  }

  /** TÁC DỤNG: Lấy nhanh số dư tiền hiện tại của 1 địa chỉ ví (phục vụ kiểm tra đủ tiền và API `/balance`) */
  getBalance(address: string): number {
    return this.getAccount(address).balance;
  }

  /** TÁC DỤNG: Lấy `nonce` mà giao dịch TIẾP THEO của địa chỉ này bắt buộc phải mang để chống phát lại */
  getNextNonce(address: string): number {
    return this.getAccount(address).nonce;
  }

  /**
   * TÁC DỤNG: Xuất toàn bộ bảng số dư sang object JSON thường để trả ra API `/balances`.
   * Ý NGHĨA: `Map` không chuyển trực tiếp thành JSON được; phải copy từng `{ ...v }` để bên ngoài
   * không vô tình sửa trực tiếp dữ liệu số dư gốc trong RAM.
   */
  snapshot(): Record<string, Account> {
    return Object.fromEntries([...this.accounts.entries()].map(([k, v]) => [k, { ...v }]));
  }

  /**
   * TÁC DỤNG: Tạo BẢN SAO ĐỘC LẬP của toàn bộ bảng số dư.
   * Ý NGHĨA: Có 2 lúc bắt buộc phải "chạy thử nháp" mà không được đụng vào tiền thật:
   *   (1) Khi các validator kiểm tra block đề xuất ở pha Prevote (block chưa chốt nên chưa được trừ tiền thật),
   *   (2) Trong `applyBlock()` bên dưới để đảm bảo tính nguyên tử "tất cả hoặc không gì cả".
   */
  clone(): WorldState {
    const banSao = new WorldState();
    for (const [address, account] of this.accounts) banSao.accounts.set(address, { ...account });
    return banSao;
  }

  /**
   * TÁC DỤNG: Kiểm tra qua 3 lớp và thực hiện chuyển tiền cho MỘT giao dịch (trả `null` = thành công, `string` = lỗi).
   * Ý NGHĨA:
   * • Kiểm `nonce` để chống Replay Attack: nếu không có `nonce`, kẻ xấu chỉ cần chép lại 1 giao dịch cũ của Alice
   *   gửi lại 10 lần — chữ ký vẫn đúng 100% nên Alice sẽ bị trừ tiền 10 lần!
   * • Cộng `fee` cho validator tạo block để trả công duy trì mạng và chống spam giao dịch rác (gửi rác cũng mất phí).
   */
  applyTransaction(tx: Transaction, feeRecipient?: string): string | null {
    // ① Kiểm tra 7 lớp tĩnh (chữ ký số Ed25519, hash, địa chỉ khớp publicKey, số tiền > 0...)
    const loi = validateTransaction(tx);
    if (loi) return loi;

    const nguoiGui = this.getAccount(tx.from);

    // ② CHỐNG TẤN CÔNG PHÁT LẠI (Replay Attack): nonce phải khớp đúng số thứ tự hiện tại
    if (tx.nonce !== nguoiGui.nonce) return `Nonce sai: cần ${nguoiGui.nonce}, nhận ${tx.nonce}`;

    // ③ Kiểm tra đủ tiền trả cả số tiền chuyển lẫn phí giao dịch
    const tongPhaiTra = tx.amount + tx.fee;
    if (nguoiGui.balance < tongPhaiTra) return `Số dư không đủ: có ${nguoiGui.balance}, cần ${tongPhaiTra}`;

    // ✔ Qua đủ 3 cửa → cập nhật số dư người gửi (trừ tiền + tăng nonce) và người nhận (cộng tiền)
    const nguoiNhan = this.getAccount(tx.to);
    this.accounts.set(tx.from, { balance: nguoiGui.balance - tongPhaiTra, nonce: nguoiGui.nonce + 1 });
    this.accounts.set(tx.to, { ...nguoiNhan, balance: nguoiNhan.balance + tx.amount });

    // Trả phí giao dịch cho ví của validator đã đề xuất block
    if (tx.fee > 0 && feeRecipient) {
      const validator = this.getAccount(feeRecipient);
      this.accounts.set(feeRecipient, { ...validator, balance: validator.balance + tx.fee });
    }
    return null;
  }

  /**
   * TÁC DỤNG: Áp dụng TOÀN BỘ giao dịch trong 1 block theo nguyên tắc nguyên tử "tất cả hoặc không gì cả".
   * Ý NGHĨA: Nếu trừ thẳng vào sổ thật từng giao dịch một, giả sử block có 5 giao dịch mà giao dịch #3 bị lỗi
   * thì #1 và #2 đã lỡ bị trừ tiền → sổ bị hỏng nửa vời, các node lệch số dư → mạng mất đồng bộ!
   * Chạy thử hết trên bản nháp `clone()` trước: toàn bộ hợp lệ mới ghi đè vào `this.accounts`.
   */
  applyBlock(block: Block, feeRecipientAddress?: string): string | null {
    const banNhap = this.clone(); // Bước 1: chạy thử trên bản nháp

    for (const tx of block.transactions) {
      const loi = banNhap.applyTransaction(tx, feeRecipientAddress);
      if (loi) return `Giao dịch ${tx.hash.slice(0, 10)} lỗi: ${loi}`; // Bước 2: 1 giao dịch lỗi → huỷ cả block (in 10 ký tự đầu của mã định danh tx.hash)
    }

    this.accounts = banNhap.accounts; // Bước 3: toàn bộ hợp lệ → ghi đè vào sổ thật
    return null;
  }
}
