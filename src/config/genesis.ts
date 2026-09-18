/* ═══════════════════════════════════════════════════════════════════════════
   [DÙNG CHUNG CẢ NHÓM]  genesis.ts — Cấu hình mạng
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Khai báo 4 validator, 4 ví demo và số dư ban đầu.
   • Ai gọi file này?  network/node.ts, cli/index.ts, src/main.ts, src/demo.ts
   • File này gọi ai?  wallet/keys.ts (sinh khoá)

   ⚠ Khoá được sinh TẤT ĐỊNH từ mật khẩu nên máy của cả 4 thành viên đều ra
     cùng địa chỉ → demo dễ đối chiếu. Hệ thống thật KHÔNG BAO GIỜ để khoá
     riêng trong mã nguồn.
   ═══════════════════════════════════════════════════════════════════════════ */
import { keyPairFromPassphrase } from '../wallet/keys.js';
import type { ValidatorInfo } from '../types.js';

/**
 * Thời điểm cố định của block genesis.
 * Nhờ hằng số này, 4 node khởi động ở 4 thời điểm khác nhau vẫn tự tạo ra
 * block đầu tiên GIỐNG HỆT NHAU (cùng hash) mà không cần trao đổi gì.
 */
export const GENESIS_TIMESTAMP = 1_700_000_000_000;

/** 4 validator — thứ tự id quyết định lượt làm leader */
const VALIDATOR_SEEDS = [
  { id: 'v1', name: 'Validator 1 - Hà Nội', port: 4001 },
  { id: 'v2', name: 'Validator 2 - Đà Nẵng', port: 4002 },
  { id: 'v3', name: 'Validator 3 - Huế', port: 4003 },
  { id: 'v4', name: 'Validator 4 - Sài Gòn', port: 4004 },
];

export interface ValidatorSecret extends ValidatorInfo {
  /** Khoá riêng — CHỈ node tương ứng mới được dùng khoá của mình */
  privateKey: string;
}

export const VALIDATOR_SECRETS: ValidatorSecret[] = VALIDATOR_SEEDS.map((v) => {
  const keys = keyPairFromPassphrase(`omc-blockchain-validator-${v.id}`);
  return {
    id: v.id,
    name: v.name,
    address: keys.address,
    publicKey: keys.publicKey,
    privateKey: keys.privateKey,
    host: '127.0.0.1',
    port: v.port,
  };
});

/** Phần thông tin CÔNG KHAI của validator — đây mới là thứ mọi node đều biết */
export const VALIDATORS: ValidatorInfo[] = VALIDATOR_SECRETS.map(({ privateKey, ...congKhai }) => congKhai);

/** 4 ví người dùng để demo chuyển tiền */
export const DEMO_ACCOUNTS = ['alice', 'bob', 'carol', 'dave'] as const;
export type DemoAccountName = (typeof DEMO_ACCOUNTS)[number];

/** Lấy ví theo tên (alice → cặp khoá + địa chỉ của alice) */
export function walletOf(name: string) {
  return keyPairFromPassphrase(`omc-blockchain-user-${name}`);
}

/** Số dư ban đầu ghi trong block genesis: mỗi ví demo có 1000 đồng */
export const GENESIS_BALANCES: Record<string, number> = Object.fromEntries(
  DEMO_ACCOUNTS.map((name) => [walletOf(name).address, 1000]),
);

export function validatorSecretById(id: string): ValidatorSecret {
  const found = VALIDATOR_SECRETS.find((v) => v.id === id);
  if (!found)
    throw new Error(`Không tìm thấy validator "${id}". Chọn một trong: ${VALIDATOR_SECRETS.map((v) => v.id).join(', ')}`);
  return found;
}

export function apiUrlOf(v: ValidatorInfo): string {
  return `http://${v.host}:${v.port}`;
}
