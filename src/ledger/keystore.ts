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

/** Mã hoá cặp khoá bằng mật khẩu */
export function encryptKey(kp: KeyPair, password: string, label?: string, iterations = DEFAULT_KDF_ITERATIONS): EncryptedKeyFile {
  if (!password || password.length < 8) throw new Error('Mật khẩu keystore phải dài ít nhất 8 ký tự');
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = pbkdf2Sync(password, salt, iterations, 32, 'sha256');
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([cipher.update(Buffer.from(kp.privateKey, 'hex')), cipher.final(), cipher.getAuthTag()]);
  return {
    version: 1,
    kind: 'encrypted',
    label,
    address: kp.address,
    publicKey: kp.publicKey,
    crypto: {
      kdf: 'pbkdf2-sha256',
      iterations,
      salt: salt.toString('hex'),
      cipher: 'aes-256-gcm',
      iv: iv.toString('hex'),
      ciphertext: ct.toString('hex'),
    },
  };
}

/** Giải mã — sai mật khẩu thì ném lỗi */
export function decryptKey(file: EncryptedKeyFile, password: string): KeyPair {
  const { salt, iv, ciphertext, iterations } = file.crypto;
  const key = pbkdf2Sync(password, Buffer.from(salt, 'hex'), iterations, 32, 'sha256');
  const data = Buffer.from(ciphertext, 'hex');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'hex'));
  decipher.setAuthTag(data.subarray(data.length - 16));
  let seed: Buffer;
  try {
    seed = Buffer.concat([decipher.update(data.subarray(0, data.length - 16)), decipher.final()]);
  } catch {
    throw new Error('Sai mật khẩu hoặc file khoá đã bị sửa');
  }
  const kp = keyPairFromSeed(seed.toString('hex'));
  if (kp.address !== file.address) throw new Error('File khoá không nhất quán (địa chỉ không khớp)');
  return kp;
}

export function plainKeyFile(kp: KeyPair, label?: string): PlainKeyFile {
  return { version: 1, kind: 'plain', label, address: kp.address, publicKey: kp.publicKey, privateKey: kp.privateKey };
}

/** Ghi file khoá với quyền 0600 (chỉ chủ sở hữu đọc được) */
export function saveKeyFile(path: string, file: KeyFile): void {
  writeFileSync(path, JSON.stringify(file, null, 2) + '\n', { mode: 0o600 });
  try {
    chmodSync(path, 0o600);
  } catch {
    /* Windows không hỗ trợ chmod — bỏ qua */
  }
}

export function readKeyFile(path: string): KeyFile {
  const file = JSON.parse(readFileSync(path, 'utf8')) as KeyFile;
  if (file?.version !== 1 || (file.kind !== 'plain' && file.kind !== 'encrypted'))
    throw new Error(`${path} không phải file khoá hợp lệ`);
  return file;
}

/** Đọc file khoá thành cặp khoá; file mã hoá thì cần mật khẩu */
export function loadKeyPair(path: string, password?: string): KeyPair {
  const file = readKeyFile(path);
  if (file.kind === 'plain') {
    const kp = keyPairFromSeed(file.privateKey);
    if (kp.address !== file.address) throw new Error(`${path}: địa chỉ không khớp khoá`);
    return kp;
  }
  if (password === undefined) throw new Error(`${path} được mã hoá — cần mật khẩu`);
  return decryptKey(file, password);
}
