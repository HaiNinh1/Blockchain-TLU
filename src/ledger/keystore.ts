/* ═══════════════════════════════════════════════════════════════════════════
   [TV2 · SỔ CÁI]  keystore.ts — Mã hoá và lưu/đọc file khoá bí mật
   ───────────────────────────────────────────────────────────────────────────
   • HÌNH DUNG NGOÀI ĐỜI:
                  Như cái vỏ USB Token có mã PIN (hoặc két sắt mật khẩu) để cất con dấu
                  ra file, lần sau mở ra đóng tiếp mà không phải gõ chuỗi 64 ký tự.
   • LÀM GÌ:      Đóng gói cặp khoá từ keys.ts ra file JSON trên máy và đọc lại khi cần.
                  Có 2 loại file: có mật khẩu ("encrypted") và không mật khẩu ("plain").
   • TẠI SAO CẦN: keys.ts chỉ tạo khoá trên RAM, tắt máy là mất. Muốn lưu lâu dài ra ổ đĩa
                  mà không sợ bị copy trộm khoá riêng thì phải mã hoá bằng mật khẩu.

   • Ý CHÍNH CẦN NHỚ:
     - File "encrypted": dùng cho ví ngân hàng (NHTW, NHTM) — muốn ký phải nhập mật khẩu.
     - File "plain": dùng cho máy chủ node (validator, auditor) — để node tự chạy lại được
       mà không cần người ngồi gõ mật khẩu (nhưng vẫn khoá quyền file 0600).
     - Cách mã hoá 2 bước:
       1. PBKDF2 băm mật khẩu 600.000 lần → tạo khoá AES (chống kẻ xấu dò mật khẩu).
       2. AES-256-GCM mã hoá khoá riêng + gắn thẻ xác thực 16 byte (sai mật khẩu hoặc
          file bị sửa 1 ký tự là báo lỗi ngay).
   ═══════════════════════════════════════════════════════════════════════════ */
import { createCipheriv, createDecipheriv, pbkdf2Sync, randomBytes } from 'node:crypto';
import { chmodSync, readFileSync, writeFileSync } from 'node:fs';
import { keyPairFromSeed, type KeyPair } from './keys.js';

/** Số lần băm mật khẩu (600.000 lần để kẻ xấu rất khó dò thử mật khẩu) */
export const DEFAULT_KDF_ITERATIONS = 600_000;

/** Độ dài thẻ xác thực (16 byte) gắn ở cuối bản mã để phát hiện sai mật khẩu hoặc sửa file */
const AUTH_TAG_LENGTH = 16;

/** File ví có mật khẩu (dùng cho NHTW và NHTM) */
export interface EncryptedKeyFile {
  version: 1;
  kind: 'encrypted';
  label?: string; // tên gợi nhớ: "bank-vn", "cb-th"…
  address: string; // lưu công khai để xem địa chỉ mà chưa cần nhập mật khẩu
  publicKey: string;
  crypto: {
    kdf: 'pbkdf2-sha256'; // thuật toán biến mật khẩu thành khoá AES
    iterations: number; // số lần băm
    salt: string; // chuỗi ngẫu nhiên 16 byte trộn vào mật khẩu
    cipher: 'aes-256-gcm'; // thuật toán mã hoá có kèm thẻ xác thực
    iv: string; // chuỗi ngẫu nhiên 12 byte cho mỗi lần mã hoá
    ciphertext: string; // bản mã khoá riêng + thẻ xác thực 16 byte ở cuối
  };
}

/** File khoá không mã hoá (dùng cho node để tự khởi động lại không cần người nhập mật khẩu) */
export interface PlainKeyFile {
  version: 1;
  kind: 'plain';
  label?: string;
  address: string;
  publicKey: string;
  privateKey: string;
}

export type KeyFile = EncryptedKeyFile | PlainKeyFile;

/**
 * LÀM GÌ: Biến mật khẩu và `salt` thành khoá AES 32 byte bằng cách băm lặp PBKDF2.
 * TẠI SAO CẦN: Mật khẩu người đặt thường ngắn và yếu → băm 600.000 lần để chống dò mật khẩu.
 */
function deriveAesKey(password: string, salt: Buffer, iterations: number): Buffer {
  return pbkdf2Sync(password, salt, iterations, 32, 'sha256');
}

/**
 * LÀM GÌ: Mã hoá khoá riêng bằng mật khẩu thành `EncryptedKeyFile` để cất ra file.
 * TẠI SAO CẦN: Có bị copy mất file ví thì kẻ xấu cũng không lấy được khoá riêng nếu không có mật khẩu.
 */
export function encryptKey(
  keyPair: KeyPair,
  password: string,
  label?: string,
  iterations: number = DEFAULT_KDF_ITERATIONS,
): EncryptedKeyFile {
  if (!password || password.length < 8) throw new Error('Mật khẩu keystore phải dài ít nhất 8 ký tự');

  // ① Tạo salt và iv ngẫu nhiên để mã hoá lại cùng khoá vẫn ra bản mã khác nhau (không cần giấu)
  const salt = randomBytes(16);
  const iv = randomBytes(12);

  // ② Đổi mật khẩu thành khoá AES 32 byte
  const aesKey = deriveAesKey(password, salt, iterations);

  // ③ Mã hoá khoá riêng bằng AES-256-GCM rồi ghép thẻ xác thực 16 byte vào cuối
  const cipher = createCipheriv('aes-256-gcm', aesKey, iv);
  const part1 = cipher.update(Buffer.from(keyPair.privateKey, 'hex'));
  const part2 = cipher.final();
  const authTag = cipher.getAuthTag();
  const ciphertext = Buffer.concat([part1, part2, authTag]);

  return {
    version: 1,
    kind: 'encrypted',
    label: label,
    address: keyPair.address,
    publicKey: keyPair.publicKey,
    crypto: {
      kdf: 'pbkdf2-sha256',
      iterations: iterations,
      salt: salt.toString('hex'),
      cipher: 'aes-256-gcm',
      iv: iv.toString('hex'),
      ciphertext: ciphertext.toString('hex'),
    },
  };
}

/**
 * LÀM GÌ: Giải mã file ví bằng mật khẩu để lấy lại cặp khoá (làm ngược `encryptKey`).
 * TẠI SAO CẦN: Nhập sai mật khẩu hoặc file bị sửa thì thẻ xác thực báo lỗi ngay; xong còn đối chiếu lại địa chỉ.
 */
export function decryptKey(file: EncryptedKeyFile, password: string): KeyPair {
  // ① Tính lại khoá AES từ mật khẩu và salt lưu trong file
  const salt = Buffer.from(file.crypto.salt, 'hex');
  const iv = Buffer.from(file.crypto.iv, 'hex');
  const aesKey = deriveAesKey(password, salt, file.crypto.iterations);

  // ② Tách 16 byte cuối làm thẻ xác thực, phần đầu là bản mã khoá riêng
  const ciphertext = Buffer.from(file.crypto.ciphertext, 'hex');
  const tagStart = ciphertext.length - AUTH_TAG_LENGTH;
  const encrypted = ciphertext.subarray(0, tagStart);
  const authTag = ciphertext.subarray(tagStart);

  // ③ Giải mã; sai mật khẩu hoặc file bị sửa thì decipher.final() báo lỗi
  const decipher = createDecipheriv('aes-256-gcm', aesKey, iv);
  decipher.setAuthTag(authTag);
  let privateKeyHex: string;
  try {
    const part1 = decipher.update(encrypted);
    const part2 = decipher.final();
    privateKeyHex = Buffer.concat([part1, part2]).toString('hex');
  } catch {
    throw new Error('Sai mật khẩu hoặc file khoá đã bị sửa');
  }

  // ④ Tính lại địa chỉ từ khoá vừa giải mã xem có khớp địa chỉ ghi trong file không
  const keyPair = keyPairFromSeed(privateKeyHex);
  if (keyPair.address !== file.address) throw new Error('File khoá không nhất quán (địa chỉ không khớp)');
  return keyPair;
}

/**
 * LÀM GÌ: Tạo nội dung file khoá không mã hoá (`plain`).
 * TẠI SAO CẦN: Dùng cho node validator/auditor để máy chủ tự chạy lại được mà không cần người nhập mật khẩu.
 */
export function plainKeyFile(keyPair: KeyPair, label?: string): PlainKeyFile {
  return {
    version: 1,
    kind: 'plain',
    label: label,
    address: keyPair.address,
    publicKey: keyPair.publicKey,
    privateKey: keyPair.privateKey,
  };
}

/**
 * LÀM GÌ: Lưu file khoá ra ổ đĩa với quyền `0o600` (chỉ chủ file đọc được trên Linux/macOS).
 * TẠI SAO CẦN: Chặn tài khoản khác trên cùng máy chủ đọc trộm file khoá.
 */
export function saveKeyFile(path: string, file: KeyFile): void {
  const text = JSON.stringify(file, null, 2) + '\n';
  writeFileSync(path, text, { mode: 0o600 });
  try {
    chmodSync(path, 0o600); // đổi quyền lại nếu file đã có sẵn từ trước
  } catch {
    // Windows không hỗ trợ chmod 0600 thì bỏ qua
  }
}

/**
 * LÀM GÌ: Đọc file khoá từ đĩa và kiểm tra đúng định dạng, chưa giải mã.
 * TẠI SAO CẦN: Giúp CLI biết trước file là `plain` hay `encrypted` để quyết định có hỏi mật khẩu không.
 */
export function readKeyFile(path: string): KeyFile {
  const file = JSON.parse(readFileSync(path, 'utf8'));
  const isKeyFile = file?.version === 1 && (file.kind === 'plain' || file.kind === 'encrypted');
  if (!isKeyFile) throw new Error(`${path} không phải file khoá hợp lệ`);
  return file;
}

/**
 * LÀM GÌ: Đọc file và trả về luôn cặp khoá `KeyPair` (file mã hoá thì tự giải mã bằng mật khẩu).
 * TẠI SAO CẦN: Gom 2 loại file về 1 hàm nạp duy nhất cho các nơi khác gọi gọn.
 */
export function loadKeyPair(path: string, password?: string): KeyPair {
  const file = readKeyFile(path);

  if (file.kind === 'encrypted') {
    if (password === undefined) throw new Error(`${path} được mã hoá — cần mật khẩu`);
    return decryptKey(file, password);
  }

  const keyPair = keyPairFromSeed(file.privateKey);
  if (keyPair.address !== file.address) throw new Error(`${path}: địa chỉ không khớp khoá`);
  return keyPair;
}
