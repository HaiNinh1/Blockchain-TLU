/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 2 · VÍ]  keys.ts — Khoá, chữ ký số, địa chỉ ví
   ───────────────────────────────────────────────────────────────────────────
   • Tóm tắt 1 câu:   Tầng mật mã Ed25519 của hệ thống — tạo danh tính ví
                      (cặp khoá + địa chỉ 0x...), ký số và xác minh chữ ký
                      để chứng minh quyền sở hữu mà không cần máy chủ trung tâm.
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
 *     - `privateKey` = chữ ký tay / mã PIN bí mật (dùng để KÝ lệnh chuyển tiền).
 *     - `publicKey`  = mẫu chữ ký treo công khai (để 4 node đối chiếu chữ ký).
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

/**
 * TÁC DỤNG (hàm lõi): Từ "hạt giống" 32 byte (`privateKey`) suy 1 chiều ra `{ privateKey, publicKey, address }`.
 * Ý NGHĨA:
 * • Gom quy trình dựng ví về 1 chỗ duy nhất để cả 2 cách tạo ví bên dưới đều dùng chung.
 * • Lúc tạo giao dịch (`transaction.ts`), chỉ cần đưa `privateKey` là tự suy ra đúng `publicKey`
 *   và địa chỉ `from` tương ứng, tránh nhập nhầm sang ví người khác.
 */
export function keyPairFromSeed(seedHex: string): KeyPair {
  // Đổi hex sang Buffer và kiểm tra bắt buộc dài đúng 32 byte
  const hatGiong = Buffer.from(seedHex, 'hex');
  if (hatGiong.length !== 32) throw new Error('Hạt giống phải dài đúng 32 byte');

  // Bước 1: Ghép header PKCS8 + 32 byte lõi thành khoá riêng chuẩn DER để Node.js đọc được
  const khoaRieng = createPrivateKey({
    key: Buffer.concat([PKCS8_PREFIX, hatGiong]),
    format: 'der',
    type: 'pkcs8',
  });

  // Bước 2: Suy ra khoá công khai từ khoá riêng, xuất SPKI DER (44 byte) rồi bóc 32 byte lõi cuối
  const spki = createPublicKey(khoaRieng).export({ format: 'der', type: 'spki' }) as Buffer;
  const publicKey = spki.subarray(spki.length - 32).toString('hex');

  // Bước 3: Tính địa chỉ ví từ publicKey và trả về bộ 3 hoàn chỉnh
  return { privateKey: seedHex, publicKey, address: addressFromPublicKey(publicKey) };
}

/**
 * TÁC DỤNG: "Sinh ví" NGẪU NHIÊN thật (mỗi lần gọi tạo ra 1 tài khoản mới hoàn toàn, giống MetaMask).
 * Ý NGHĨA:
 * • "Sinh ví" là bước tạo tài khoản mới để một người mới tham gia mạng có địa chỉ nhận tiền và khoá ký.
 * • Trong thực tế việc tạo ví BẮT BUỘC phải sinh ngẫu nhiên an toàn thế này chứ không sinh từ mật khẩu;
 *   cài đặt sẵn hàm này giúp module ví đúng chuẩn bảo mật và sẵn sàng mở rộng cho người dùng thật.
 */
export function generateKeyPair(): KeyPair {
  const { privateKey } = generateKeyPairSync('ed25519');
  const der = privateKey.export({ format: 'der', type: 'pkcs8' }) as Buffer;
  const hatGiong = der.subarray(der.length - 32).toString('hex');
  return keyPairFromSeed(hatGiong);
}

/**
 * TÁC DỤNG: Sinh cặp khoá CỐ ĐỊNH (tất định) từ một chuỗi mật khẩu (ví dụ `"alice"`).
 * Ý NGHĨA:
 * • Chỉ dùng cho bài tập/demo: nếu tạo ví ngẫu nhiên thì mỗi lần bật mạng địa chỉ của Alice lại
 *   đổi khác, không cấp sẵn 1000 đồng trong `genesis.ts` và 4 máy của 4 bạn không đối chiếu được.
 * • Hệ thống thật TUYỆT ĐỐI không dùng cách này vì ai đoán được mật khẩu là cướp được ví.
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
  const khoaRieng = createPrivateKey({
    key: Buffer.concat([PKCS8_PREFIX, Buffer.from(privateKeyHex, 'hex')]),
    format: 'der',
    type: 'pkcs8',
  });
  return sign(null, Buffer.from(message, 'utf8'), khoaRieng).toString('hex');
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
    const khoaCongKhai = createPublicKey({
      key: Buffer.concat([SPKI_PREFIX, Buffer.from(publicKeyHex, 'hex')]),
      format: 'der',
      type: 'spki',
    });
    return verify(null, Buffer.from(message, 'utf8'), khoaCongKhai, Buffer.from(signatureHex, 'hex'));
  } catch {
    return false;
  }
}
