/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 2 · VÍ]  transaction.ts — Tạo & kiểm tra giao dịch
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Đóng gói một lần chuyển tiền, ký tên vào đó, và kiểm tra
                       xem một giao dịch nhận được có bị làm giả không.
   • Ai gọi file này?  cli/index.ts (người dùng tạo giao dịch),
                       wallet/mempool.ts, wallet/state.ts (kiểm tra giao dịch)
   • File này gọi ai?  wallet/keys.ts, core/hash.ts
   ═══════════════════════════════════════════════════════════════════════════ */
import { canonicalize, sha256 } from '../core/hash.js';
import type { Transaction } from '../types.js';
import { addressFromPublicKey, keyPairFromSeed, signMessage, verifySignature } from './keys.js';

/**
 * Phần NỘI DUNG được đem đi ký.
 * ⚠ Chú ý: KHÔNG gồm `signature` và `hash` — vì lúc ký thì hai trường đó
 *   chưa tồn tại. Không thể ký lên chính chữ ký của mình được.
 */
export function txPayload(tx: Transaction): string {
  return canonicalize({
    from: tx.from,
    to: tx.to,
    amount: tx.amount,
    fee: tx.fee,
    nonce: tx.nonce,
    timestamp: tx.timestamp,
    publicKey: tx.publicKey,
  });
}

/** Mã định danh của giao dịch = hash của nội dung */
export function hashTransaction(tx: Transaction): string {
  return sha256(txPayload(tx));
}

export interface CreateTxInput {
  privateKey: string;
  to: string;
  amount: number;
  fee?: number;
  nonce: number;
  timestamp?: number;
}

/* ═══════════════════════════════════════════════════════════════════════════
   TẠO MỘT GIAO DỊCH — 4 bước
   ═══════════════════════════════════════════════════════════════════════════ */
export function createTransaction(input: CreateTxInput): Transaction {
  // Bước 1: từ khoá riêng suy ra khoá công khai và địa chỉ người gửi
  const { publicKey, address } = keyPairFromSeed(input.privateKey);

  // Bước 2: điền nội dung, tạm để trống chữ ký và hash
  const tx: Transaction = {
    from: address,
    to: input.to,
    amount: input.amount,
    fee: input.fee ?? 0,
    nonce: input.nonce,
    timestamp: input.timestamp ?? Date.now(),
    publicKey,
    signature: '',
    hash: '',
  };

  // Bước 3: KÝ lên nội dung → đây là bằng chứng "chính chủ đồng ý"
  tx.signature = signMessage(txPayload(tx), input.privateKey);

  // Bước 4: băm nội dung ra mã định danh
  tx.hash = hashTransaction(tx);

  return tx;
}

/* ═══════════════════════════════════════════════════════════════════════════
   KIỂM TRA GIAO DỊCH — 6 lớp bảo vệ (chưa xét số dư, phần đó ở state.ts)
   ═══════════════════════════════════════════════════════════════════════════
   @returns null nếu hợp lệ, hoặc lý do từ chối. */
export function validateTransaction(tx: Transaction): string | null {
  if (!tx || typeof tx !== 'object') return 'Giao dịch rỗng';

  // ① Số tiền phải dương — chặn trò "chuyển -100" để tự cộng tiền cho mình
  if (!Number.isFinite(tx.amount) || tx.amount <= 0) return 'Số tiền phải lớn hơn 0';

  // ② Phí không được âm
  if (!Number.isFinite(tx.fee) || tx.fee < 0) return 'Phí không hợp lệ';

  // ③ Nonce phải là số nguyên không âm
  if (!Number.isInteger(tx.nonce) || tx.nonce < 0) return 'Nonce không hợp lệ';

  // ④ Địa chỉ nhận phải đúng định dạng
  if (!tx.to?.startsWith('0x')) return 'Địa chỉ nhận không hợp lệ';

  // ⑤ CHỐNG MẠO DANH: địa chỉ người gửi phải sinh ra được từ khoá công khai đính kèm.
  //    Kẻ xấu ghi from = ví của alice nhưng đính khoá công khai của mình → lộ ngay.
  if (tx.from !== addressFromPublicKey(tx.publicKey)) return 'Địa chỉ gửi không khớp khoá công khai';

  // ⑥ Hash phải khớp nội dung (chống sửa dữ liệu rồi giữ nguyên hash cũ)
  if (tx.hash !== hashTransaction(tx)) return 'Hash giao dịch không khớp nội dung';

  // ⑦ CHỐNG GIẢ MẠO: chữ ký phải hợp lệ trên đúng nội dung này.
  //    Sửa amount từ 10 → 10000 thì chữ ký lập tức vô hiệu.
  if (!verifySignature(txPayload(tx), tx.signature, tx.publicKey)) return 'Chữ ký số không hợp lệ';

  return null;
}
