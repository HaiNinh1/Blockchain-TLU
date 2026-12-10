/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 2 · VÍ]  keys.ts — Khoá, chữ ký số, địa chỉ ví
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Sinh cặp khoá, KÝ dữ liệu và XÁC MINH chữ ký.
   • Ai gọi file này?  wallet/transaction.ts, consensus/vote.ts,
                       config/genesis.ts, cli/index.ts
   • File này gọi ai?  Thư viện crypto có sẵn của Node.js, core/hash.ts

   💡 MÃ HOÁ BẤT ĐỐI XỨNG — giải thích bằng đời thường:
      • Khoá riêng (private key) = chữ ký tay của bạn → GIỮ BÍ MẬT, dùng để KÝ.
      • Khoá công khai (public key) = mẫu chữ ký treo ở ngân hàng → công bố cho
        mọi người, dùng để KIỂM TRA chữ ký có phải của bạn không.
      • Từ khoá công khai KHÔNG suy ngược ra khoá riêng được (bài toán logarit
        rời rạc trên đường cong elliptic — chưa ai giải nổi).
      ⇒ Ai cũng kiểm tra được chữ ký của bạn, nhưng không ai giả được nó.
   ═══════════════════════════════════════════════════════════════════════════ */
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto';
import { sha256 } from '../core/hash.js';

/* Hai hằng số dưới đây là "phần bao bì" (header) theo chuẩn mã hoá ASN.1 DER
   của Node.js (`node:crypto`).
   • Vì sao cần? Khoá Ed25519 "lõi" thực chất chỉ dài đúng 32 byte (64 ký tự hex),
     nhưng hàm `createPrivateKey` / `createPublicKey` của Node.js không chịu nhận
     trực tiếp 32 byte thô — nó đòi phải bọc thêm phần tiêu đề (prefix) nói rằng
     "đây là khoá thuật toán Ed25519".
   • PKCS8_PREFIX (16 byte) + 32 byte khoá riêng thô = 48 byte chuẩn PKCS#8 DER.
   • SPKI_PREFIX  (12 byte) + 32 byte khoá công khai thô = 44 byte chuẩn SPKI DER.
   Không cần học thuộc 2 chuỗi hex này, chỉ cần hiểu: ghép prefix + 32 byte lõi
   để đổi qua lại giữa chuỗi hex gọn nhẹ và đối tượng KeyObject của Node.js. */
const PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex'); // bao bì khoá riêng (16 byte)
const SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');          // bao bì khoá công khai (12 byte)

/** Bộ 3 thông tin đại diện cho 1 ví (hoặc danh tính 1 validator) */
export interface KeyPair {
  privateKey: string; // 32 byte = 64 ký tự hex — BÍ MẬT TUYỆT ĐỐI, ai có là tiêu được tiền
  publicKey: string;  // 32 byte = 64 ký tự hex — công khai, gắn vào giao dịch/phiếu để mọi người xác minh
  address: string;    // "0x" + 40 ký tự hex (20 byte) — số tài khoản rút gọn dẫn xuất từ publicKey
}

/**
 * ĐỊA CHỈ VÍ = "0x" + 20 byte đầu (40 ký tự hex) của SHA-256(khoá công khai).
 *
 * Chi tiết từng bước chạy trong dòng return:
 *  1. `Buffer.from(publicKeyHex, 'hex')`: đổi chuỗi hex 64 ký tự về 32 byte nhị phân thật
 *     (băm trên byte thật, không băm trên chữ ASCII).
 *  2. `sha256(...)`: băm ra chuỗi hex 64 ký tự (= 32 byte).
 *  3. `.slice(0, 40)`: cắt lấy 40 ký tự hex đầu tiên (= 20 byte, giống độ dài địa chỉ Ethereum).
 *  4. `'0x' + ...`: thêm tiền tố "0x" để phân biệt đây là địa chỉ ví dạng hệ cơ số 16.
 *
 * Ý nghĩa: Không cần ngân hàng cấp số tài khoản! Ai nhận được (from, publicKey) đều tự
 * chạy lại hàm này để kiểm tra `from === addressFromPublicKey(publicKey)`.
 */
export function addressFromPublicKey(publicKeyHex: string): string {
  return '0x' + sha256(Buffer.from(publicKeyHex, 'hex')).slice(0, 40);
}

/**
 * Tạo cặp khoá NGẪU NHIÊN bằng bộ sinh số ngẫu nhiên an toàn của hệ điều hành
 * (giống cách MetaMask / ví thật tạo ví mới).
 */
export function generateKeyPair(): KeyPair {
  // Node.js sinh ngẫu nhiên 1 cặp khoá Ed25519; ở đây chỉ cần lấy privateKey vì publicKey tự suy ra được
  const { privateKey } = generateKeyPairSync('ed25519');
  // Xuất privateKey ra dạng nhị phân DER (48 byte = 16 byte PKCS8_PREFIX + 32 byte hạt giống lõi)
  const der = privateKey.export({ format: 'der', type: 'pkcs8' }) as Buffer;
  // Cắt đúng 32 byte cuối cùng (bỏ lớp bao bì PKCS8_PREFIX ở đầu) rồi đổi thành chuỗi hex 64 ký tự
  const hatGiong = der.subarray(der.length - 32).toString('hex');
  // Đưa 32 byte lõi vào hàm chung để suy ra đủ { privateKey, publicKey, address }
  return keyPairFromSeed(hatGiong);
}

/**
 * Tạo cặp khoá TẤT ĐỊNH (deterministic) từ một chuỗi mật khẩu bất kỳ (ví dụ: "alice").
 * • Cách làm: băm SHA-256 mật khẩu → luôn ra ĐÚNG 32 byte (64 ký tự hex) cố định → dùng làm hạt giống.
 * • ⚠ Chỉ dùng cho bài tập: nhờ vậy chạy ở máy nào (Phúc, Ninh, Hữu Quân, Hồng Quân)
 *   thì ví "alice" cũng ra CÙNG 1 địa chỉ 0x..., dễ đối chiếu lúc demo.
 * • Hệ thống thật TUYỆT ĐỐI không làm thế, vì kẻ xấu thử đoán mật khẩu phổ biến là cướp được ví.
 */
export function keyPairFromPassphrase(passphrase: string): KeyPair {
  return keyPairFromSeed(sha256(passphrase)); // SHA-256 luôn trả 64 ký tự hex = đúng 32 byte
}

/**
 * Hàm lõi: từ "hạt giống" 32 byte (chính là privateKey dạng hex) suy ra trọn bộ KeyPair.
 * Luồng chuyển đổi 1 chiều: seed (privateKey) ──► publicKey ──► address
 */
export function keyPairFromSeed(seedHex: string): KeyPair {
  // Đổi chuỗi hex sang mảng byte (Buffer) và kiểm tra đúng 32 byte (64 ký tự hex hợp lệ)
  const hatGiong = Buffer.from(seedHex, 'hex');
  if (hatGiong.length !== 32) throw new Error('Hạt giống phải dài đúng 32 byte');

  // Bước 1: Dán bao bì PKCS8_PREFIX vào trước 32 byte lõi để Node.js dựng đối tượng KeyObject khoá riêng
  const khoaRieng = createPrivateKey({
    key: Buffer.concat([PKCS8_PREFIX, hatGiong]),
    format: 'der',
    type: 'pkcs8',
  });

  // Bước 2: Dùng thuật toán đường cong elliptic Ed25519 để suy ra khoá công khai từ khoá riêng.
  // Chiều ngược lại (từ publicKey → privateKey) về mặt toán học là bất khả thi.
  // Sau đó export ra DER (44 byte = 12 byte SPKI_PREFIX + 32 byte lõi) và bóc 32 byte cuối làm publicKey hex.
  const spki = createPublicKey(khoaRieng).export({ format: 'der', type: 'spki' }) as Buffer;
  const publicKey = spki.subarray(spki.length - 32).toString('hex');

  // Bước 3: Tính địa chỉ ví từ publicKey và trả về bộ 3 hoàn chỉnh
  return { privateKey: seedHex, publicKey, address: addressFromPublicKey(publicKey) };
}

/**
 * KÝ một thông điệp bằng khoá riêng → trả về chữ ký Ed25519 dạng hex (64 byte = 128 ký tự hex).
 *
 * • Được gọi ở 2 nơi chính:
 *   1. `wallet/transaction.ts` (TV2): người dùng ký lên nội dung giao dịch chuyển tiền.
 *   2. `consensus/vote.ts`     (TV3): validator ký lên lá phiếu prevote / precommit.
 * • Tham số đầu tiên của `sign(null, ...)` là `null` vì Ed25519 tự tích hợp hàm băm SHA-512
 *   bên trong thuật toán (PureEdDSA), không cần truyền tên thuật toán băm ngoài như RSA/ECDSA.
 */
export function signMessage(message: string, privateKeyHex: string): string {
  // Bọc lại privateKeyHex thành KeyObject để Node.js dùng ký
  const khoaRieng = createPrivateKey({
    key: Buffer.concat([PKCS8_PREFIX, Buffer.from(privateKeyHex, 'hex')]),
    format: 'der',
    type: 'pkcs8',
  });
  // Chuyển chuỗi message sang UTF-8 bytes → ký → trả chữ ký dạng hex (128 ký tự)
  return sign(null, Buffer.from(message, 'utf8'), khoaRieng).toString('hex');
}

/**
 * XÁC MINH chữ ký: trả về `true` nếu và chỉ nếu:
 *   (1) Chữ ký này đúng do chủ nhân của `publicKeyHex` tạo ra, VÀ
 *   (2) Nội dung `message` chưa bị sửa dù chỉ 1 ký tự kể từ lúc ký.
 *
 * Nếu bất kỳ ai sửa `amount` từ 50 thành 5000, hoặc dùng publicKey người khác,
 * hoặc gửi chuỗi chữ ký rác → trả về `false` ngay lập tức.
 */
export function verifySignature(message: string, signatureHex: string, publicKeyHex: string): boolean {
  try {
    // Bọc publicKeyHex (32 byte) thêm SPKI_PREFIX (12 byte) thành KeyObject khoá công khai
    const khoaCongKhai = createPublicKey({
      key: Buffer.concat([SPKI_PREFIX, Buffer.from(publicKeyHex, 'hex')]),
      format: 'der',
      type: 'spki',
    });
    // Kiểm tra toán học giữa (message, signature, publicKey) bằng Ed25519
    return verify(null, Buffer.from(message, 'utf8'), khoaCongKhai, Buffer.from(signatureHex, 'hex'));
  } catch {
    // Nếu hex sai độ dài / ký tự rác làm `createPublicKey` hay `verify` ném lỗi → coi như chữ ký giả (false),
    // tuyệt đối không để crash node khi kẻ xấu gửi dữ liệu hỏng lên API.
    return false;
  }
}
