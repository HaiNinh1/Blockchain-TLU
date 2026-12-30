/* ═══════════════════════════════════════════════════════════════════════════
   [TV2 · SỔ CÁI]  keys.ts — Tạo ví, ký số và kiểm tra chữ ký
   ───────────────────────────────────────────────────────────────────────────
   • HÌNH DUNG NGOÀI ĐỜI:
                  Như con dấu thật (lõi bên trong USB Token) — đúc con dấu mới,
                  đóng dấu lên giấy chuyển tiền và soi xem dấu có thật không.
   • LÀM GÌ:      Tạo cặp khoá & số tài khoản (địa chỉ ví), dùng khoá riêng để ký
                  giao dịch và dùng khoá công khai để kiểm tra chữ ký (Ed25519).
   • TẠI SAO CẦN: Mạng không có ngân hàng trung tâm giữ mật khẩu đăng nhập.
                  Mỗi giao dịch phải có chữ ký số để chứng minh đúng chủ tài khoản
                  tạo ra và nội dung không bị sửa trên đường gửi.

   • Ý CHÍNH CẦN NHỚ:
     - Khoá riêng (privateKey)    = con dấu bí mật, dùng để KÝ.
     - Khoá công khai (publicKey) = mẫu dấu công khai, ai cũng dùng để KIỂM TRA chữ ký.
     - Địa chỉ (address, 0x...)   = số tài khoản, tự tính từ khoá công khai để chống mạo danh.
     - Ví KHÔNG giữ tiền: tiền nằm trên sổ cái chung (state.ts), ví chỉ giữ khoá chứng minh quyền chủ sở hữu.
   ═══════════════════════════════════════════════════════════════════════════ */
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify, type KeyObject } from 'node:crypto';
import { sha256 } from '../core/hash.js';

/** Bộ 3 thông tin của 1 ví (hoặc 1 node): khoá riêng để ký, khoá công khai để kiểm tra, địa chỉ làm số tài khoản */
export interface KeyPair {
  privateKey: string; // 64 ký tự hex (32 byte) — BÍ MẬT
  publicKey: string; // 64 ký tự hex (32 byte) — công khai
  address: string; // "0x" + 40 ký tự hex (20 byte) — địa chỉ ví
}

/* Khoá Ed25519 lõi chỉ có 32 byte nên Node.js không tự biết là loại khoá gì.
   Ghép 2 đoạn tiêu đề chuẩn (pkcs8 cho khoá riêng, spki cho khoá công khai, dạng nhị phân der)
   vào trước 32 byte lõi để Node.js nhận ra đây là khoá Ed25519. */
const PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex'); // tiêu đề khoá riêng (16 byte)
const SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex'); // tiêu đề khoá công khai (12 byte)

/**
 * LÀM GÌ: Đổi khoá riêng từ chuỗi hex sang đối tượng khoá để Node.js dùng ký.
 * TẠI SAO CẦN: Tách ra hàm riêng để đỡ phải lặp lại đoạn ghép PKCS8_PREFIX ở nhiều chỗ.
 */
function toPrivateKeyObject(privateKeyHex: string): KeyObject {
  const bytes = Buffer.concat([PKCS8_PREFIX, Buffer.from(privateKeyHex, 'hex')]);
  return createPrivateKey({ key: bytes, format: 'der', type: 'pkcs8' });
}

/**
 * LÀM GÌ: Đổi khoá công khai từ chuỗi hex sang đối tượng khoá để Node.js kiểm tra chữ ký.
 * TẠI SAO CẦN: Ghép SPKI_PREFIX vào trước 32 byte lõi để Node.js đọc được khoá công khai Ed25519.
 */
function toPublicKeyObject(publicKeyHex: string): KeyObject {
  const bytes = Buffer.concat([SPKI_PREFIX, Buffer.from(publicKeyHex, 'hex')]);
  return createPublicKey({ key: bytes, format: 'der', type: 'spki' });
}

/**
 * LÀM GÌ: Tính địa chỉ ví dạng "0x..." từ khoá công khai (lấy 40 ký tự đầu của SHA-256).
 * TẠI SAO CẦN: Ai cũng tự tính lại được địa chỉ từ khoá công khai để kiểm tra, chống mạo danh người gửi.
 */
export function addressFromPublicKey(publicKeyHex: string): string {
  const hash = sha256(Buffer.from(publicKeyHex, 'hex'));
  return '0x' + hash.slice(0, 40);
}

/**
 * LÀM GÌ: Từ khoá riêng 32 byte tính 1 chiều ra khoá công khai và địa chỉ ví.
 * TẠI SAO CẦN: Hàm lõi dùng chung cho mọi cách tạo ví; chỉ tính xuôi được, không tính ngược lại khoá riêng.
 */
export function keyPairFromSeed(seedHex: string): KeyPair {
  const seed = Buffer.from(seedHex, 'hex');
  if (seed.length !== 32) throw new Error('Hạt giống phải dài đúng 32 byte');

  // Tính khoá công khai từ khoá riêng rồi cắt lấy đúng 32 byte cuối (bỏ phần tiêu đề ở đầu)
  const publicKeyObject = createPublicKey(toPrivateKeyObject(seedHex));
  const publicKeyBytes = publicKeyObject.export({ format: 'der', type: 'spki' });
  const publicKey = publicKeyBytes.subarray(-32).toString('hex');

  return { privateKey: seedHex, publicKey: publicKey, address: addressFromPublicKey(publicKey) };
}

/**
 * LÀM GÌ: Sinh cặp khoá ngẫu nhiên mới hoàn toàn (dùng cho lệnh `testnet` và `keygen`).
 * TẠI SAO CẦN: Cách tạo ví an toàn dùng trên mạng thật, không ai đoán được khoá riêng.
 */
export function generateKeyPair(): KeyPair {
  const { privateKey } = generateKeyPairSync('ed25519');
  const privateKeyBytes = privateKey.export({ format: 'der', type: 'pkcs8' });
  const seedHex = privateKeyBytes.subarray(-32).toString('hex'); // lấy 32 byte lõi cuối
  return keyPairFromSeed(seedHex);
}

/**
 * LÀM GÌ: Sinh cặp khoá cố định từ một câu chữ (băm SHA-256 câu chữ đó làm hạt giống).
 * TẠI SAO CẦN: Chỉ dùng cho test và demo để lần nào chạy cũng ra cùng địa chỉ; mạng thật không dùng vì dễ đoán.
 */
export function keyPairFromPassphrase(passphrase: string): KeyPair {
  return keyPairFromSeed(sha256(passphrase));
}

/**
 * LÀM GÌ: Dùng khoá riêng ký số lên một chuỗi nội dung, trả về chữ ký dạng hex.
 * TẠI SAO CẦN: Chứng minh đúng chủ khoá đã ký và nội dung chưa bị sửa.
 */
export function signMessage(message: string, privateKeyHex: string): string {
  const messageBytes = Buffer.from(message, 'utf8');
  // Truyền null vì Ed25519 đã tự có sẵn hàm băm bên trong
  const signature = sign(null, messageBytes, toPrivateKeyObject(privateKeyHex));
  return signature.toString('hex');
}

/**
 * LÀM GÌ: Dùng khoá công khai kiểm tra chữ ký — trả true nếu chữ ký thật và nội dung nguyên vẹn.
 * TẠI SAO CẦN: Bọc try/catch trả false để nếu kẻ xấu gửi dữ liệu rác thì node chỉ từ chối, không bị sập.
 */
export function verifySignature(message: string, signatureHex: string, publicKeyHex: string): boolean {
  try {
    const messageBytes = Buffer.from(message, 'utf8');
    const signatureBytes = Buffer.from(signatureHex, 'hex');
    return verify(null, messageBytes, toPublicKeyObject(publicKeyHex), signatureBytes);
  } catch {
    return false;
  }
}
