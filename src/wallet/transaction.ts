/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 2 · VÍ]  transaction.ts — Tạo & kiểm tra giao dịch
   ───────────────────────────────────────────────────────────────────────────
   • Tóm tắt 1 câu:   Đóng gói một lệnh chuyển tiền, ký bằng khoá riêng tại máy
                      người dùng, gắn mã định danh hash và gác 7 lớp kiểm tra
                      tĩnh chống giả mạo, mạo danh hay sửa trộm nội dung.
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
 * TÁC DỤNG: Gom 7 trường nội dung cốt lõi của giao dịch thành 1 chuỗi JSON chuẩn hoá (sắp key A→Z) để đem đi KÝ và BĂM.
 * Ý NGHĨA:
 * • Nếu dùng `JSON.stringify` thường, 2 máy khác thứ tự key (`{from, to}` vs `{to, from}`) sẽ ra 2 chuỗi khác nhau
 *   → chữ ký thật cũng bị báo sai! Dùng `canonicalize()` đảm bảo mọi máy luôn tạo ra cùng 1 chuỗi từng ký tự.
 * • Phải loại `signature` và `hash` ra vì lúc ký 2 trường đó chưa tồn tại (không thể tự ký lên chính chữ ký của mình).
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

/**
 * TÁC DỤNG: Tính mã định danh duy nhất (`hash`) của giao dịch bằng SHA-256 trên 7 trường nội dung.
 * Ý NGHĨA: Dù đã có `signature`, vẫn cần `hash` làm ID ngắn gọn cố định để Mempool chống trùng nhanh O(1),
 * người dùng tra cứu giao dịch, cây Merkle gom vào block, và phát hiện ngay nếu nội dung bị sửa trộm.
 */
export function hashTransaction(tx: Transaction): string {
  return sha256(txPayload(tx));
}

/** Dữ liệu đầu vào khi tạo giao dịch mới */
export interface CreateTxInput {
  privateKey: string; // Khoá riêng người gửi — chỉ dùng tại máy để ký, KHÔNG đưa vào object Transaction!
  to: string;         // Địa chỉ ví người nhận (dạng 0x...)
  amount: number;     // Số tiền chuyển (phải > 0)
  fee?: number;       // Phí trả cho validator tạo block (mặc định = 0)
  nonce: number;      // Số thứ tự giao dịch của người gửi (0, 1, 2, ...) để chống gửi lặp
  timestamp?: number; // Thời điểm tạo giao dịch (ms); mặc định lấy Date.now()
}

/**
 * TÁC DỤNG: Đóng gói và KÝ một giao dịch hoàn chỉnh ngay tại máy người dùng (4 bước).
 * Ý NGHĨA:
 * • Không cho người dùng tự gõ `from` mà tự suy ra từ `privateKey` → tránh gõ nhầm sang ví người khác.
 * • `input.privateKey` chỉ dùng xong rồi bỏ tại máy, tuyệt đối KHÔNG nằm trong gói `tx` gửi lên mạng.
 */
export function createTransaction(input: CreateTxInput): Transaction {
  // Bước 1: Từ khoá riêng tự suy ra khoá công khai và địa chỉ người gửi (`from`)
  const { publicKey, address } = keyPairFromSeed(input.privateKey);

  // Bước 2: Điền 7 trường nội dung, tạm để trống `signature` và `hash`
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

  // Bước 3: KÝ lên nội dung chuẩn hoá bằng khoá riêng → bằng chứng chính chủ đồng ý chuyển tiền
  tx.signature = signMessage(txPayload(tx), input.privateKey);

  // Bước 4: Băm SHA-256 nội dung để gắn mã định danh (`tx.hash`)
  tx.hash = hashTransaction(tx);

  return tx;
}

/**
 * TÁC DỤNG: Kiểm tra tính hợp lệ TĨNH của một giao dịch qua 7 lớp bảo vệ (trả `null` = hợp lệ, `string` = lý do lỗi).
 * Ý NGHĨA:
 * • Tách riêng kiểm tra "tĩnh" (cấu trúc, hash, chữ ký) khỏi kiểm tra "động" (số dư, nonce hiện tại trong `state.ts`)
 *   vì khi chạy `verify` duyệt lại block cũ trong quá khứ, số dư hiện tại đã đổi rồi nhưng chữ ký & hash của giao dịch
 *   cũ thì vĩnh viễn vẫn phải khớp — nhờ tách riêng nên dùng chung được ở cả Mempool, WorldState lẫn Verify!
 */
export function validateTransaction(tx: Transaction): string | null {
  if (!tx || typeof tx !== 'object') return 'Giao dịch rỗng';

  // ① Chặn số tiền âm / bằng 0 / NaN (chặn trò chuyển -100 để tự cộng tiền)
  if (!Number.isFinite(tx.amount) || tx.amount <= 0) return 'Số tiền phải lớn hơn 0';

  // ② Chặn phí âm (cho phép phí = 0)
  if (!Number.isFinite(tx.fee) || tx.fee < 0) return 'Phí không hợp lệ';

  // ③ Nonce phải là số nguyên >= 0
  if (!Number.isInteger(tx.nonce) || tx.nonce < 0) return 'Nonce không hợp lệ';

  // ④ Địa chỉ nhận phải bắt đầu bằng "0x"
  if (!tx.to?.startsWith('0x')) return 'Địa chỉ nhận không hợp lệ';

  // ⑤ CHỐNG MẠO DANH: tự tính lại địa chỉ từ `tx.publicKey` phải khớp `tx.from`
  //    (chặn Eve ghi `from = ví Alice` nhưng gắn `publicKey` của Eve để tự ký)
  if (tx.from !== addressFromPublicKey(tx.publicKey)) return 'Địa chỉ gửi không khớp khoá công khai';

  // ⑥ CHỐNG SỬA DỮ LIỆU GIỮ HASH CŨ: băm lại nội dung phải khớp `tx.hash`
  //    (đây là dòng bắt lỗi khi chạy demo `tamper 1` sửa số tiền thành 999999)
  if (tx.hash !== hashTransaction(tx)) return 'Hash giao dịch không khớp nội dung';

  // ⑦ CHỐNG GIẢ MẠO CHỮ KÝ: chữ ký Ed25519 phải khớp đúng nội dung và `publicKey`
  //    (dù kẻ xấu sửa số tiền rồi tính lại hash mới vẫn không có khoá riêng để ký lại)
  if (!verifySignature(txPayload(tx), tx.signature, tx.publicKey)) return 'Chữ ký số không hợp lệ';

  return null;
}
