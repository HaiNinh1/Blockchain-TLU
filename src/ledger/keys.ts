/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 2 · SỔ CÁI]  keys.ts — Khoá, chữ ký số, địa chỉ ví
   ───────────────────────────────────────────────────────────────────────────
   • Tóm tắt 1 câu:   Tầng mật mã Ed25519 của hệ thống — tạo danh tính ví
                      (cặp khoá + địa chỉ 0x...), ký số và xác minh chữ ký
                      để chứng minh quyền sở hữu mà không cần máy chủ trung tâm.
   • File này làm gì?  Sinh cặp khoá, KÝ dữ liệu và XÁC MINH chữ ký.
   • Ai gọi file này?  ledger/transaction.ts, ledger/keystore.ts, ledger/state.ts,
                       core/block.ts, consensus/*, network/auth.ts,
                       config/genesis.ts, cli/index.ts
   • File này gọi ai?  Thư viện crypto có sẵn của Node.js, core/hash.ts

   💡 CHỮ KÝ SỐ (thuộc mật mã khoá bất đối xứng) — giải thích bằng đời thường:
      • Khoá riêng (private key) = con dấu chỉ mình bạn giữ → BÍ MẬT, dùng để KÝ.
      • Khoá công khai (public key) = mẫu dấu đăng ký ở ngân hàng → công bố cho
        mọi người, dùng để KIỂM TRA chữ ký có phải của bạn không.
      • Ở đây chỉ KÝ chứ KHÔNG mã hoá: nội dung giao dịch ai trong mạng cũng đọc
        được. Việc mã hoá (cất khoá riêng bằng mật khẩu) nằm ở keystore.ts.
      • Từ khoá công khai KHÔNG suy ngược ra khoá riêng được (bài toán logarit
        rời rạc trên đường cong elliptic — chưa ai giải nổi).
      ⇒ Ai cũng kiểm tra được chữ ký của bạn, nhưng không ai giả được nó.
   ═══════════════════════════════════════════════════════════════════════════ */
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify, type KeyObject } from 'node:crypto';
import { sha256 } from '../core/hash.js';

/* TÁC DỤNG & Ý NGHĨA CỦA 2 HẰNG SỐ NÀY:
   • TÁC DỤNG: Là 2 phần tiêu đề (header) chuẩn quốc tế `pkcs8` (16 byte cho khoá riêng)
     và `spki` (12 byte cho khoá công khai) ở định dạng nhị phân `der`.
   • Ý NGHĨA: Khoá Ed25519 lõi chỉ là 32 byte thô nên Node.js (`node:crypto`) không tự biết
     nó thuộc thuật toán nào (Ed25519, RSA hay ECDSA) → bắt buộc bọc header này (bên trong có
     cụm `06032b6570` là mã OID quốc tế của Ed25519). Chọn `der` (nhị phân Buffer) thay vì
     `pem` (Base64 chữ) để nối thẳng bằng `Buffer.concat`, nhanh gọn không phải đổi qua Base64. */
const PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex'); // header PKCS#8 cho khoá riêng (16 byte)
const SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');          // header SPKI cho khoá công khai (12 byte)

/**
 * Ý NGHĨA CỦA "VÍ" TRONG BLOCKCHAIN:
 * • Ví KHÔNG hề đựng tiền — tiền chỉ là con số ghi trên sổ cái chung (`WorldState`).
 * • Ví thực chất là CHÙM CHÌA KHOÁ + SỐ TÀI KHOẢN để chứng minh quyền tiêu tiền khi
 *   không có ngân hàng trung tâm quản lý đăng nhập hay gửi mã OTP:
 *     - `privateKey` = con dấu bí mật (dùng để KÝ lệnh chuyển tiền).
 *     - `publicKey`  = mẫu dấu công khai (để 4 node đối chiếu chữ ký).
 *     - `address`    = số tài khoản rút gọn `0x...` (đưa cho người khác chuyển tiền vào).
 */
export interface KeyPair {
  privateKey: string; // 32 byte = 64 ký tự hex — BÍ MẬT TUYỆT ĐỐI, dùng để KÝ
  publicKey: string;  // 32 byte = 64 ký tự hex — công khai, dùng để XÁC MINH chữ ký
  address: string;    // "0x" + 40 ký tự hex (20 byte) — địa chỉ ví rút gọn tính từ publicKey
}

/**
 * TÁC DỤNG: Đổi khoá công khai thành ĐỊA CHỈ VÍ rút gọn dạng `0x...` (20 byte đầu của SHA-256).
 * Ý NGHĨA:
 * • Rút gọn `publicKey` thành số tài khoản dễ dùng (giống độ dài địa chỉ Ethereum).
 * • Không cần ngân hàng cấp số tài khoản: ai cũng tự tính lại được từ `publicKey` để kiểm
 *   tra xem người gửi có đúng là chủ địa chỉ đó không (chống mạo danh).
 */
export function addressFromPublicKey(publicKeyHex: string): string {
  return '0x' + sha256(Buffer.from(publicKeyHex, 'hex')).slice(0, 40);
}

/** Ghép header PKCS8 + 32 byte lõi → khoá riêng dạng đối tượng mà `node:crypto` dùng được */
function toPrivateKeyObject(privateKeyHex: string): KeyObject {
  return createPrivateKey({
    key: Buffer.concat([PKCS8_PREFIX, Buffer.from(privateKeyHex, 'hex')]),
    format: 'der',
    type: 'pkcs8',
  });
}

/** Ghép header SPKI + 32 byte lõi → khoá công khai dạng đối tượng mà `node:crypto` dùng được */
function toPublicKeyObject(publicKeyHex: string): KeyObject {
  return createPublicKey({
    key: Buffer.concat([SPKI_PREFIX, Buffer.from(publicKeyHex, 'hex')]),
    format: 'der',
    type: 'spki',
  });
}

/**
 * TÁC DỤNG (hàm lõi): Từ "hạt giống" 32 byte (`privateKey`) suy 1 chiều ra `{ privateKey, publicKey, address }`.
 * Ý NGHĨA:
 * • Gom quy trình dựng ví về 1 chỗ duy nhất để cả 2 cách tạo ví bên dưới đều dùng chung.
 * • Khi mở file ví (`keystore.ts`), từ khoá riêng tính lại được `publicKey` và `address`, rồi so
 *   với địa chỉ ghi trong file: không khớp tức là file đã hỏng hoặc bị sửa.
 */
export function keyPairFromSeed(seedHex: string): KeyPair {
  // Đổi hex sang Buffer và kiểm tra bắt buộc dài đúng 32 byte
  const seed = Buffer.from(seedHex, 'hex');
  if (seed.length !== 32) throw new Error('Hạt giống phải dài đúng 32 byte');

  // Bước 1: Đổi 32 byte lõi thành khoá riêng mà Node.js hiểu
  const privateKeyObject = toPrivateKeyObject(seedHex);

  // Bước 2: Suy ra khoá công khai từ khoá riêng, xuất SPKI DER (44 byte) rồi bóc 32 byte lõi cuối
  const spki = createPublicKey(privateKeyObject).export({ format: 'der', type: 'spki' }) as Buffer;
  const publicKey = spki.subarray(spki.length - 32).toString('hex');

  // Bước 3: Tính địa chỉ ví từ publicKey và trả về bộ 3 hoàn chỉnh
  return { privateKey: seedHex, publicKey, address: addressFromPublicKey(publicKey) };
}

/**
 * TÁC DỤNG: "Sinh ví" NGẪU NHIÊN thật (mỗi lần gọi tạo ra 1 tài khoản mới hoàn toàn, giống MetaMask).
 * Ý NGHĨA:
 * • "Sinh ví" là bước tạo tài khoản mới để một người mới tham gia mạng có địa chỉ nhận tiền và khoá ký.
 * • Ví thật BẮT BUỘC phải sinh ngẫu nhiên, không sinh từ mật khẩu hay câu chữ dễ đoán.
 *   Lệnh `testnet` và `keygen` đều dùng hàm này.
 */
export function generateKeyPair(): KeyPair {
  const { privateKey } = generateKeyPairSync('ed25519');
  const der = privateKey.export({ format: 'der', type: 'pkcs8' }) as Buffer;
  const seedHex = der.subarray(der.length - 32).toString('hex'); // bỏ header, giữ 32 byte lõi
  return keyPairFromSeed(seedHex);
}

/**
 * Sinh cặp khoá CỐ ĐỊNH (tất định) từ một chuỗi — CHỈ DÙNG CHO KIỂM THỬ và demo
 * chạy trong bộ nhớ (src/demo.ts, tests/). Mạng thật sinh khoá ngẫu nhiên bằng
 * generateKeyPair() (lệnh `testnet` / `keygen`) và cất trong file keystore.
 */
export function keyPairFromPassphrase(passphrase: string): KeyPair {
  return keyPairFromSeed(sha256(passphrase));
}

/**
 * TÁC DỤNG: KÝ SỐ một thông điệp bằng khoá riêng Ed25519 → trả về chữ ký 64 byte (128 ký tự hex).
 * Ý NGHĨA:
 * • Vì mạng phi tập trung không có mật khẩu đăng nhập hay OTP, chữ ký số là bằng chứng duy nhất
 *   khẳng định: (1) đúng chính chủ ra lệnh, và (2) nội dung chưa bị ai sửa đổi.
 * • Tham số đầu là `null` vì Ed25519 tự tích hợp hàm băm SHA-512 bên trong, không cần chỉ định ngoài.
 */
export function signMessage(message: string, privateKeyHex: string): string {
  const signature = sign(null, Buffer.from(message, 'utf8'), toPrivateKeyObject(privateKeyHex));
  return signature.toString('hex');
}

/**
 * TÁC DỤNG: XÁC MINH CHỮ KÝ bằng khoá công khai → trả `true` nếu chữ ký thật & nội dung nguyên vẹn, ngược lại `false`.
 * Ý NGHĨA:
 * • Giúp mọi node tự kiểm tra giao dịch và lá phiếu mà không cần tin ai hay cần biết khoá riêng.
 * • Phải bọc trong `try/catch` trả `false` để nếu kẻ xấu cố tình gửi chuỗi hex rác/sai độ dài
 *   lên API thì node chỉ từ chối giao dịch chứ KHÔNG bị crash sập tiến trình.
 */
export function verifySignature(message: string, signatureHex: string, publicKeyHex: string): boolean {
  try {
    const messageBytes = Buffer.from(message, 'utf8');
    const signature = Buffer.from(signatureHex, 'hex');
    return verify(null, messageBytes, toPublicKeyObject(publicKeyHex), signature);
  } catch {
    return false;
  }
}
