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

/* Hai hằng số dưới đây chỉ là "phần bao bì" theo chuẩn DER để Node hiểu được
   khoá Ed25519 thô 32 byte. Không cần thuộc, chỉ cần biết nó là định dạng đóng gói. */
const PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex'); // bao bì khoá riêng
const SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');          // bao bì khoá công khai

export interface KeyPair {
  privateKey: string; // 32 byte dạng hex — BÍ MẬT
  publicKey: string;  // 32 byte dạng hex — công khai
  address: string;    // 0x + 40 ký tự hex — địa chỉ ví
}

/**
 * ĐỊA CHỈ VÍ = 20 byte đầu của SHA-256(khoá công khai).
 * Cách làm này giống Ethereum. Nhờ nó, ai cũng tự kiểm tra được
 * "giao dịch này đúng là do chủ nhân địa chỉ đó ký" mà không cần
 * bất kỳ cơ quan cấp phát tài khoản nào.
 */
export function addressFromPublicKey(publicKeyHex: string): string {
  return '0x' + sha256(Buffer.from(publicKeyHex, 'hex')).slice(0, 40);
}

/** Tạo cặp khoá NGẪU NHIÊN (giống như tạo ví mới trong thực tế) */
export function generateKeyPair(): KeyPair {
  const { privateKey } = generateKeyPairSync('ed25519');
  const der = privateKey.export({ format: 'der', type: 'pkcs8' }) as Buffer;
  const hatGiong = der.subarray(der.length - 32).toString('hex'); // bóc lấy 32 byte lõi
  return keyPairFromSeed(hatGiong);
}

/**
 * Tạo cặp khoá TẤT ĐỊNH từ một mật khẩu (ví dụ: "alice").
 * ⚠ Chỉ dùng cho bài tập: nhờ vậy máy của cả 4 thành viên đều ra CÙNG địa chỉ,
 *   demo dễ đối chiếu. Hệ thống thật TUYỆT ĐỐI không làm thế, vì ai đoán được
 *   mật khẩu là chiếm được ví.
 */
export function keyPairFromPassphrase(passphrase: string): KeyPair {
  return keyPairFromSeed(sha256(passphrase)); // băm mật khẩu ra 32 byte làm hạt giống
}

/** Tạo cặp khoá từ "hạt giống" 32 byte */
export function keyPairFromSeed(seedHex: string): KeyPair {
  const hatGiong = Buffer.from(seedHex, 'hex');
  if (hatGiong.length !== 32) throw new Error('Hạt giống phải dài đúng 32 byte');

  // Đóng gói hạt giống thành đối tượng khoá riêng mà Node hiểu được
  const khoaRieng = createPrivateKey({
    key: Buffer.concat([PKCS8_PREFIX, hatGiong]),
    format: 'der',
    type: 'pkcs8',
  });

  // Từ khoá riêng suy ra khoá công khai (chiều ngược lại thì không thể)
  const spki = createPublicKey(khoaRieng).export({ format: 'der', type: 'spki' }) as Buffer;
  const publicKey = spki.subarray(spki.length - 32).toString('hex');

  return { privateKey: seedHex, publicKey, address: addressFromPublicKey(publicKey) };
}

/** KÝ một thông điệp bằng khoá riêng → trả về chữ ký dạng hex */
export function signMessage(message: string, privateKeyHex: string): string {
  const khoaRieng = createPrivateKey({
    key: Buffer.concat([PKCS8_PREFIX, Buffer.from(privateKeyHex, 'hex')]),
    format: 'der',
    type: 'pkcs8',
  });
  return sign(null, Buffer.from(message, 'utf8'), khoaRieng).toString('hex');
}

/**
 * XÁC MINH chữ ký: "chữ ký này có đúng do chủ nhân publicKey tạo ra,
 * và trên đúng thông điệp này không?"
 * Chỉ cần đổi 1 ký tự trong message → kết quả lập tức là false.
 */
export function verifySignature(message: string, signatureHex: string, publicKeyHex: string): boolean {
  try {
    const khoaCongKhai = createPublicKey({
      key: Buffer.concat([SPKI_PREFIX, Buffer.from(publicKeyHex, 'hex')]),
      format: 'der',
      type: 'spki',
    });
    return verify(null, Buffer.from(message, 'utf8'), khoaCongKhai, Buffer.from(signatureHex, 'hex'));
  } catch {
    return false; // dữ liệu rác / sai định dạng → coi như chữ ký không hợp lệ
  }
}
