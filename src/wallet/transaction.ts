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
 * Tạo chuỗi NỘI DUNG chuẩn hoá (canonical JSON) đem đi ký và băm.
 *
 * • Tại sao dùng `canonicalize()` (của TV1 trong core/hash.ts)?
 *   Vì nó sắp xếp các key theo thứ tự A → Z (`amount`, `fee`, `from`, `nonce`, `publicKey`, `timestamp`, `to`).
 *   Nhờ vậy, máy người dùng (CLI) và 4 máy validator nhận JSON qua HTTP chắc chắn
 *   tạo ra CÙNG MỘT CHUỖI từng ký tự → kiểm tra chữ ký và hash luôn khớp.
 *
 * • ⚠ Tại sao KHÔNG đưa `signature` và `hash` vào đây?
 *   Vì tại thời điểm ký, `signature` và `hash` chưa được tính ra; không thể ký lên
 *   chính chữ ký của mình (phụ thuộc vòng tròn). 7 trường bên dưới khoá chặt mọi thông tin
 *   cốt lõi: ai gửi, gửi cho ai, bao nhiêu tiền, phí bao nhiêu, thứ tự mấy, lúc nào, khoá nào.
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
 * Mã định danh duy nhất (ID) của giao dịch = SHA-256 của 7 trường nội dung.
 * Nếu bất kỳ trường nào (ví dụ `amount`) bị sửa → `hashTransaction(tx)` ra chuỗi khác hoàn toàn.
 */
export function hashTransaction(tx: Transaction): string {
  return sha256(txPayload(tx));
}

/** Dữ liệu đầu vào khi người dùng (hoặc test) muốn tạo giao dịch mới */
export interface CreateTxInput {
  privateKey: string; // Khoá riêng của người gửi — chỉ dùng ngay tại máy để ký, KHÔNG đưa vào object Transaction trả về!
  to: string;         // Địa chỉ ví người nhận (dạng 0x...)
  amount: number;     // Số tiền muốn chuyển (phải > 0)
  fee?: number;       // Phí trả cho validator tạo block (mặc định = 0 nếu không truyền)
  nonce: number;      // Số thứ tự giao dịch của người gửi (0, 1, 2, ...) để chống gửi lặp (replay)
  timestamp?: number; // Thời điểm tạo giao dịch (ms); mặc định lấy Date.now()
}

/* ═══════════════════════════════════════════════════════════════════════════
   TẠO MỘT GIAO DỊCH — chạy TẠI MÁY NGƯỜI DÙNG (CLI) gồm 4 bước
   ═══════════════════════════════════════════════════════════════════════════
   Chú ý quan trọng: `input.privateKey` chỉ được dùng ở Bước 1 & Bước 3 rồi bỏ đi,
   tuyệt đối KHÔNG nằm trong object `tx` gửi lên mạng! */
export function createTransaction(input: CreateTxInput): Transaction {
  // Bước 1: Từ khoá riêng tự suy ra khoá công khai và địa chỉ ví người gửi (`from`).
  //         Người dùng không cần tự gõ `from`, tránh gõ nhầm sang ví người khác.
  const { publicKey, address } = keyPairFromSeed(input.privateKey);

  // Bước 2: Lắp ráp gói giao dịch gồm 7 trường nội dung; tạm để `signature` và `hash` rỗng
  const tx: Transaction = {
    from: address,
    to: input.to,
    amount: input.amount,
    fee: input.fee ?? 0,                 // toán tử `??`: nếu input.fee là undefined/null thì lấy 0
    nonce: input.nonce,
    timestamp: input.timestamp ?? Date.now(),
    publicKey,
    signature: '',
    hash: '',
  };

  // Bước 3: KÝ lên chuỗi nội dung chuẩn hoá bằng khoá riêng Ed25519
  //         → Bằng chứng toán học: "chính chủ ví `from` đã đồng ý chuyển đúng số tiền này".
  tx.signature = signMessage(txPayload(tx), input.privateKey);

  // Bước 4: Băm SHA-256 nội dung để gắn mã định danh (`tx.hash`).
  //         Mã này sau đó được Mempool dùng làm khoá chống trùng, và cây Merkle dùng để gom vào block.
  tx.hash = hashTransaction(tx);

  return tx;
}

/* ═══════════════════════════════════════════════════════════════════════════
   KIỂM TRA GIAO DỊCH — 7 lớp bảo vệ TĨNH (không cần đụng vào sổ số dư)
   ═══════════════════════════════════════════════════════════════════════════
   • Được gọi ở 3 chỗ trong toàn hệ thống:
     1. `wallet/mempool.ts › add()`       (TV2): lọc ngay khi giao dịch mới tới phòng chờ.
     2. `wallet/state.ts › applyTransaction()` (TV2): kiểm lại trước khi thực sự trừ/cộng tiền.
     3. `core/blockchain.ts › verifyChain()`   (TV1): kiểm lại toàn lịch sử (bắt lỗi khi demo `tamper`).
   • Không kiểm tra số dư hay nonce đã dùng chưa ở đây — 2 việc đó phụ thuộc vào
     trạng thái hiện tại của sổ cái nên nằm ở `state.ts` và `mempool.ts`.
   • Quy ước trả về: `null` = HỢP LỆ; `string` = lý do từ chối. */
export function validateTransaction(tx: Transaction): string | null {
  if (!tx || typeof tx !== 'object') return 'Giao dịch rỗng';

  // ① Số tiền phải là số hữu hạn (chặn NaN / Infinity) và > 0
  //    → Chặn trò gian lận "chuyển -100 đồng" để tự cộng thêm tiền vào ví mình!
  if (!Number.isFinite(tx.amount) || tx.amount <= 0) return 'Số tiền phải lớn hơn 0';

  // ② Phí phải hữu hạn và không âm (cho phép phí = 0)
  if (!Number.isFinite(tx.fee) || tx.fee < 0) return 'Phí không hợp lệ';

  // ③ Nonce phải là số nguyên >= 0 (chặn nonce âm hoặc số thập phân như 1.5)
  if (!Number.isInteger(tx.nonce) || tx.nonce < 0) return 'Nonce không hợp lệ';

  // ④ Địa chỉ người nhận phải là chuỗi bắt đầu bằng "0x" (`?.` tránh lỗi crash nếu tx.to undefined)
  if (!tx.to?.startsWith('0x')) return 'Địa chỉ nhận không hợp lệ';

  // ⑤ CHỐNG MẠO DANH: tự tính lại địa chỉ từ `tx.publicKey` rồi so với `tx.from`.
  //    Tình huống chặn được: Eve muốn trộm tiền Alice nên ghi `from = ví Alice`,
  //    nhưng gắn `publicKey = của Eve` rồi ký bằng `privateKey của Eve`.
  //    Chữ ký ở bước ⑦ sẽ khớp với publicKey của Eve, NHƯNG bước ⑤ bắt chết vì
  //    `addressFromPublicKey(eve.publicKey) !== alice.address`!
  if (tx.from !== addressFromPublicKey(tx.publicKey)) return 'Địa chỉ gửi không khớp khoá công khai';

  // ⑥ CHỐNG SỬA NỘI DUNG GIỮ NGUYÊN MÃ: tính lại SHA-256(nội dung) so với `tx.hash`.
  //    Đây chính là dòng báo lỗi khi TV1 chạy màn demo `tamper 1` (đổi amount thành 999999
  //    nhưng giữ nguyên hash cũ) rồi chạy `verify`.
  if (tx.hash !== hashTransaction(tx)) return 'Hash giao dịch không khớp nội dung';

  // ⑦ CHỐNG GIẢ MẠO CHỮ KÝ: dùng `tx.publicKey` xác minh `tx.signature` trên đúng `txPayload(tx)`.
  //    Ngay cả khi kẻ xấu sửa `amount` VÀ tự tính lại `tx.hash` mới cho qua bước ⑥,
  //    nó vẫn KHÔNG có khoá riêng của người gửi để ký lại → chết chắc ở bước ⑦!
  if (!verifySignature(txPayload(tx), tx.signature, tx.publicKey)) return 'Chữ ký số không hợp lệ';

  return null; // Vượt qua đủ 7 lớp → giao dịch hợp lệ về mặt cấu trúc & chữ ký
}
