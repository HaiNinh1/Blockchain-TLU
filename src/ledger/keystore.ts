/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 2 · SỔ CÁI]  keystore.ts — Cất khoá bí mật an toàn trong file
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Đọc/ghi file khoá. Có 2 loại:
        - "encrypted": khoá bí mật được MÃ HOÁ bằng mật khẩu (ví của ngân hàng).
        - "plain":     khoá để trần, quyền file 0600 (khoá của node validator —
                       node phải tự khởi động lại được mà không cần người gõ mật
                       khẩu; CometBFT cũng làm như vậy với priv_validator_key.json).
   • Ai gọi file này?  config/testnet.ts, cli/index.ts, main.ts
   • File này gọi ai?  node:crypto, node:fs, ledger/keys.ts

   💡 CÁCH MÃ HOÁ (giống ví Ethereum, nhưng dùng thuật toán trình duyệt có sẵn):
      mật khẩu ──PBKDF2-SHA256 (600.000 vòng, salt ngẫu nhiên)──▶ khoá AES 256 bit
      khoá bí mật ──AES-256-GCM (iv ngẫu nhiên)──▶ bản mã + thẻ xác thực
      • 600.000 vòng làm việc dò mật khẩu chậm đi hàng trăm nghìn lần.
      • GCM có thẻ xác thực: sai mật khẩu hoặc file bị sửa → giải mã báo lỗi ngay.
      • Chọn PBKDF2 (thay vì scrypt) vì Web Crypto API có sẵn → giao diện web
        giải mã được cùng một file ngay trong trình duyệt.
   ═══════════════════════════════════════════════════════════════════════════ */
import { createCipheriv, createDecipheriv, pbkdf2Sync, randomBytes } from 'node:crypto';
import { chmodSync, readFileSync, writeFileSync } from 'node:fs';
import { keyPairFromSeed, type KeyPair } from './keys.js';

export const DEFAULT_KDF_ITERATIONS = 600_000;

export interface EncryptedKeyFile {
  version: 1;
  kind: 'encrypted';
  /** Nhãn gợi nhớ: "bank-vn", "cb-th"… */
  label?: string;
  address: string;
  publicKey: string;
  crypto: {
    kdf: 'pbkdf2-sha256';
    iterations: number;
    salt: string;
    cipher: 'aes-256-gcm';
    iv: string;
    /** bản mã ‖ thẻ xác thực 16 byte (đúng định dạng Web Crypto trả về) */
    ciphertext: string;
  };
}

export interface PlainKeyFile {
  version: 1;
  kind: 'plain';
  label?: string;
  address: string;
  publicKey: string;
  privateKey: string;
}

export type KeyFile = EncryptedKeyFile | PlainKeyFile;

/** Số byte của thẻ xác thực mà AES-GCM sinh ra, nằm ở cuối `ciphertext` */
const AUTH_TAG_LENGTH = 16;

/**
 * Mật khẩu → khoá AES 32 byte. Cố ý băm đi băm lại 600.000 vòng cho CHẬM: người dùng chỉ chờ
 * một lần, còn kẻ dò mật khẩu phải chờ ở mỗi lần thử.
 */
function deriveAesKey(password: string, salt: Buffer, iterations: number): Buffer {
  return pbkdf2Sync(password, salt, iterations, 32, 'sha256');
}

/** Mã hoá cặp khoá bằng mật khẩu. Chỉ khoá riêng bị mã hoá; địa chỉ và khoá công khai vốn không bí mật */
export function encryptKey(
  keyPair: KeyPair,
  password: string,
  label?: string,
  iterations = DEFAULT_KDF_ITERATIONS,
): EncryptedKeyFile {
  if (!password || password.length < 8) throw new Error('Mật khẩu keystore phải dài ít nhất 8 ký tự');

  // ① Số ngẫu nhiên, không cần giữ bí mật nên ghi thẳng vào file.
  //    salt: hai ví trùng mật khẩu vẫn ra hai khoá AES khác nhau · iv: mỗi lần mã hoá ra bản mã khác nhau
  const salt = randomBytes(16);
  const iv = randomBytes(12);

  // ② Mật khẩu → khoá AES
  const aesKey = deriveAesKey(password, salt, iterations);

  // ③ Mã hoá khoá riêng; thẻ xác thực nối vào cuối để lúc giải mã biết có đúng mật khẩu không
  const cipher = createCipheriv('aes-256-gcm', aesKey, iv);
  const encrypted = Buffer.concat([cipher.update(Buffer.from(keyPair.privateKey, 'hex')), cipher.final()]);
  const ciphertext = Buffer.concat([encrypted, cipher.getAuthTag()]);

  return {
    version: 1,
    kind: 'encrypted',
    label,
    address: keyPair.address,
    publicKey: keyPair.publicKey,
    crypto: {
      kdf: 'pbkdf2-sha256',
      iterations,
      salt: salt.toString('hex'),
      cipher: 'aes-256-gcm',
      iv: iv.toString('hex'),
      ciphertext: ciphertext.toString('hex'),
    },
  };
}

/** Giải mã (làm ngược encryptKey) — sai mật khẩu thì ném lỗi */
export function decryptKey(file: EncryptedKeyFile, password: string): KeyPair {
  // ① Tính lại khoá AES từ mật khẩu + salt ghi trong file
  const salt = Buffer.from(file.crypto.salt, 'hex');
  const iv = Buffer.from(file.crypto.iv, 'hex');
  const aesKey = deriveAesKey(password, salt, file.crypto.iterations);

  // ② Tách bản mã và thẻ xác thực
  const ciphertext = Buffer.from(file.crypto.ciphertext, 'hex');
  const tagStart = ciphertext.length - AUTH_TAG_LENGTH;
  const encrypted = ciphertext.subarray(0, tagStart);
  const authTag = ciphertext.subarray(tagStart);

  // ③ Giải mã. final() so thẻ xác thực, không khớp thì ném lỗi
  const decipher = createDecipheriv('aes-256-gcm', aesKey, iv);
  decipher.setAuthTag(authTag);
  let privateKey: Buffer;
  try {
    privateKey = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  } catch {
    throw new Error('Sai mật khẩu hoặc file khoá đã bị sửa');
  }

  // ④ Địa chỉ ghi trong file không được mã hoá nên có thể bị sửa → tính lại và so
  const keyPair = keyPairFromSeed(privateKey.toString('hex'));
  if (keyPair.address !== file.address) throw new Error('File khoá không nhất quán (địa chỉ không khớp)');
  return keyPair;
}

/** Nội dung file khoá không mã hoá (dành cho node) */
export function plainKeyFile(keyPair: KeyPair, label?: string): PlainKeyFile {
  return {
    version: 1,
    kind: 'plain',
    label,
    address: keyPair.address,
    publicKey: keyPair.publicKey,
    privateKey: keyPair.privateKey,
  };
}

/**
 * Ghi file khoá với quyền 0600 (Linux/macOS: chỉ chủ sở hữu đọc được).
 * Trên Windows quyền này KHÔNG chặn được người dùng khác đọc file.
 */
export function saveKeyFile(path: string, file: KeyFile): void {
  writeFileSync(path, JSON.stringify(file, null, 2) + '\n', { mode: 0o600 });
  try {
    chmodSync(path, 0o600);
  } catch {
    /* Hệ thống tệp không hỗ trợ đổi quyền thì bỏ qua */
  }
}

/** Đọc file và kiểm tra đúng là file khoá (chưa giải mã) */
export function readKeyFile(path: string): KeyFile {
  const file = JSON.parse(readFileSync(path, 'utf8')) as KeyFile;
  const knownKind = file?.kind === 'plain' || file?.kind === 'encrypted';
  if (file?.version !== 1 || !knownKind) throw new Error(`${path} không phải file khoá hợp lệ`);
  return file;
}

/** Đọc file khoá thành cặp khoá; file mã hoá thì cần mật khẩu */
export function loadKeyPair(path: string, password?: string): KeyPair {
  const file = readKeyFile(path);
  if (file.kind === 'plain') {
    const keyPair = keyPairFromSeed(file.privateKey);
    if (keyPair.address !== file.address) throw new Error(`${path}: địa chỉ không khớp khoá`);
    return keyPair;
  }
  if (password === undefined) throw new Error(`${path} được mã hoá — cần mật khẩu`);
  return decryptKey(file, password);
}
