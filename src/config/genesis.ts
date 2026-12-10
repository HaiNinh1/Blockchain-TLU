/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 2 · VÍ]  genesis.ts — Cấu hình mạng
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
 * Thời điểm cố định của block genesis (block #0) — tính bằng mili-giây Unix timestamp.
 * (Dấu gạch dưới `_` trong `1_700_000_000_000` chỉ giúp mắt người dễ đọc hàng nghìn, JS tự bỏ qua.)
 *
 * ⭐ Vì sao phải cố định mà không dùng `Date.now()`?
 *    Vì block hash = SHA-256(header), mà `timestamp` nằm trong header!
 *    Nếu dùng `Date.now()`, node v1 bật trước v2 5 giây sẽ ra block #0 có hash khác nhau
 *    → block #1 của v2 có `prevHash` khác block #0 của v1 → 4 node vĩnh viễn không nối được chuỗi!
 *    Cố định hằng số này giúp cả 4 node bật bất cứ lúc nào vẫn có block #0 GIỐNG HỆT NHAU.
 */
export const GENESIS_TIMESTAMP = 1_700_000_000_000;

/**
 * Danh sách gốc của 4 validator trong mạng (N = 4, chạy 4 tiến trình trên 4 cổng cục bộ).
 * Thứ tự mảng [v1, v2, v3, v4] rất quan trọng vì TV1 (`validatorSet.ts`) dùng công thức
 * `validators[(height + round) % 4]` để xoay vòng chọn leader.
 */
const VALIDATOR_SEEDS = [
  { id: 'v1', name: 'Validator 1 - Hà Nội', port: 4001 },
  { id: 'v2', name: 'Validator 2 - Đà Nẵng', port: 4002 },
  { id: 'v3', name: 'Validator 3 - Huế', port: 4003 },
  { id: 'v4', name: 'Validator 4 - Sài Gòn', port: 4004 },
];

/** Thông tin đầy đủ của 1 validator (kế thừa ValidatorInfo + bổ sung thêm privateKey) */
export interface ValidatorSecret extends ValidatorInfo {
  /** Khoá riêng để validator tự ký lá phiếu — CHỈ node tương ứng mới được giữ */
  privateKey: string;
}

/**
 * Sinh sẵn toàn bộ cặp khoá Ed25519 cho 4 validator từ mật khẩu cố định
 * ("omc-blockchain-validator-v1", ...).
 * Mỗi validator nhận đủ: id, name, address (để nhận phí giao dịch), publicKey, privateKey, host, port.
 */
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

/**
 * Tách lấy PHẦN CÔNG KHAI của 4 validator (lọc bỏ hoàn toàn `privateKey`).
 * Cú pháp destructuring `({ privateKey, ...congKhai }) => congKhai`:
 *   lấy riêng `privateKey` ra để vứt đi, gom tất cả các trường còn lại vào object `congKhai`.
 * Đây là danh sách an toàn để chia sẻ cho `ValidatorSet`, trả qua API `/validators`, hiển thị CLI.
 */
export const VALIDATORS: ValidatorInfo[] = VALIDATOR_SECRETS.map(({ privateKey, ...congKhai }) => congKhai);

/**
 * 4 tên ví người dùng dùng để demo chuyển tiền.
 * `as const` ép TypeScript hiểu đây là bộ hằng số cố định đúng 4 chuỗi này (readonly tuple),
 * từ đó suy ra kiểu union `DemoAccountName = 'alice' | 'bob' | 'carol' | 'dave'`.
 */
export const DEMO_ACCOUNTS = ['alice', 'bob', 'carol', 'dave'] as const;
export type DemoAccountName = (typeof DEMO_ACCOUNTS)[number];

/**
 * Lấy trọn bộ KeyPair { privateKey, publicKey, address } của một người dùng theo tên.
 * Ví dụ: `walletOf('alice')` → luôn băm `"omc-blockchain-user-alice"` → luôn ra cùng 1 ví.
 * Được gọi bởi CLI (khi người dùng gõ `tx alice bob 50`) và khi tạo số dư genesis bên dưới.
 */
export function walletOf(name: string) {
  return keyPairFromPassphrase(`omc-blockchain-user-${name}`);
}

/**
 * Số dư khởi tạo (Genesis Balances) nạp vào `WorldState` khi node mới bật:
 * mỗi ví demo (alice, bob, carol, dave) được cấp sẵn 1000 đồng để có tiền gửi thử ngay.
 *
 * Cách chạy dòng này:
 *  1. `DEMO_ACCOUNTS.map(...)` tạo mảng cặp `[địaChỉVí, 1000]` cho cả 4 người.
 *  2. `Object.fromEntries(...)` biến mảng cặp đó thành object `{ "0xabc...": 1000, ... }`.
 * (Chú ý: ví của 4 validator ban đầu có 0 đồng; chúng chỉ tăng tiền khi ăn phí giao dịch!)
 */
export const GENESIS_BALANCES: Record<string, number> = Object.fromEntries(
  DEMO_ACCOUNTS.map((name) => [walletOf(name).address, 1000]),
);

/**
 * Tìm thông tin bí mật (gồm cả privateKey) của 1 validator theo id ("v1" | "v2" | "v3" | "v4").
 * Được `src/main.ts` gọi ngay bước khởi động khi chạy `npm run node1` (truyền id = "v1").
 */
export function validatorSecretById(id: string): ValidatorSecret {
  const found = VALIDATOR_SECRETS.find((v) => v.id === id);
  if (!found)
    throw new Error(`Không tìm thấy validator "${id}". Chọn một trong: ${VALIDATOR_SECRETS.map((v) => v.id).join(', ')}`);
  return found;
}

/** Ghép host + port thành địa chỉ HTTP gốc của một validator, ví dụ: "http://127.0.0.1:4001" */
export function apiUrlOf(v: ValidatorInfo): string {
  return `http://${v.host}:${v.port}`;
}
