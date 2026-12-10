/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 2 · VÍ]  genesis.ts — Cấu hình mạng
   ───────────────────────────────────────────────────────────────────────────
   • Tóm tắt 1 câu:   Quy định điểm khởi đầu chung cho cả 4 node ngay lúc bật:
                      thời điểm block #0 cố định, danh tính 4 validator, và
                      4 ví demo có sẵn 1000 đồng vốn ban đầu.
   • File này làm gì?  Khai báo 4 validator, 4 ví demo và số dư ban đầu.
   • Ai gọi file này?  network/node.ts, cli/index.ts, src/main.ts, src/demo.ts
   • File này gọi ai?  wallet/keys.ts (sinh khoá)

   ⚠ Khoá được sinh TẤT ĐỊNH từ mật khẩu nên máy của cả 4 thành viên đều ra
     cùng địa chỉ → demo dễ đối chiếu. Hệ thống thật KHÔNG BAO GIỜ để khoá
     riêng trong mã nguồn.
   ═══════════════════════════════════════════════════════════════════════════ */
import { keyPairFromPassphrase } from '../wallet/keys.js';
import type { ValidatorInfo } from '../types.js';

/* ── PHẦN 1: CẤU HÌNH BLOCK GỐC & 4 VALIDATOR ──────────────────────────────── */

/**
 * TÁC DỤNG: Cố định thời điểm của block genesis (block #0).
 * Ý NGHĨA: Vì `timestamp` nằm trong block header để tính hash — nếu dùng `Date.now()` thì
 * 4 node bật lệch nhau vài giây sẽ ra 4 block #0 khác hash → vĩnh viễn không nối chung chuỗi được!
 */
export const GENESIS_TIMESTAMP = 1_700_000_000_000;

/**
 * TÁC DỤNG: Khai báo danh sách gốc 4 validator (cổng 4001–4004).
 * Ý NGHĨA: Quy định trước tập thành viên có quyền bỏ phiếu (mạng PBFT cần biết trước danh sách N = 4),
 * và thứ tự mảng `[v1, v2, v3, v4]` quyết định lượt luân phiên làm leader `(height + round) % 4`.
 */
const VALIDATOR_SEEDS = [
  { id: 'v1', name: 'Validator 1 - Hà Nội', port: 4001 },
  { id: 'v2', name: 'Validator 2 - Đà Nẵng', port: 4002 },
  { id: 'v3', name: 'Validator 3 - Huế', port: 4003 },
  { id: 'v4', name: 'Validator 4 - Sài Gòn', port: 4004 },
];

/** Thông tin đầy đủ của 1 validator (gồm cả `privateKey` để tự ký phiếu bầu) */
export interface ValidatorSecret extends ValidatorInfo {
  privateKey: string;
}

/**
 * TÁC DỤNG: Sinh sẵn cặp khoá Ed25519 (cố định theo id) + địa chỉ ví + host/port cho cả 4 validator.
 * Ý NGHĨA: Vì sao validator cũng cần ví? Để dùng `privateKey` ký lá phiếu đồng thuận (chống người ngoài
 * bỏ phiếu giả), dùng `publicKey` cho 3 node kia kiểm tra phiếu, và dùng `address` nhận tiền phí giao dịch!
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
 * TÁC DỤNG: Lọc bỏ `privateKey`, chỉ giữ lại thông tin CÔNG KHAI của 4 validator.
 * Ý NGHĨA: Tránh vô tình làm lộ `privateKey` khi chia sẻ danh sách validator trong mạng hay trả ra API `/validators`.
 */
export const VALIDATORS: ValidatorInfo[] = VALIDATOR_SECRETS.map(({ privateKey, ...congKhai }) => congKhai);

/**
 * TÁC DỤNG: Tìm thông tin đầy đủ (gồm `privateKey`) của đúng 1 validator theo mã `"v1" | "v2" | "v3" | "v4"`.
 * Ý NGHĨA: Khi bật 4 tiến trình độc lập (`npm run node1`..`node4`), mỗi máy chỉ bốc đúng khoá riêng
 * của bản thân nó để tự ký phiếu, không dùng nhầm khoá của node khác.
 */
export function validatorSecretById(id: string): ValidatorSecret {
  const found = VALIDATOR_SECRETS.find((v) => v.id === id);
  if (!found)
    throw new Error(`Không tìm thấy validator "${id}". Chọn một trong: ${VALIDATOR_SECRETS.map((v) => v.id).join(', ')}`);
  return found;
}

/**
 * TÁC DỤNG: Ghép `host` và `port` thành địa chỉ HTTP gốc của validator (ví dụ `"http://127.0.0.1:4001"`).
 * Ý NGHĨA: Chuẩn hoá cách tạo URL ở 1 chỗ duy nhất để CLI và P2P không phải tự ghép chuỗi rải rác.
 */
export function apiUrlOf(v: ValidatorInfo): string {
  return `http://${v.host}:${v.port}`;
}

/* ── PHẦN 2: CẤU HÌNH 4 VÍ NGƯỜI DÙNG DEMO & SỐ DƯ KHỞI TẠO ───────────────── */

/**
 * TÁC DỤNG: Khai báo tên 4 ví người dùng demo (`alice`, `bob`, `carol`, `dave`).
 * Ý NGHĨA: Dùng tên thân mật dễ nhớ thay vì chuỗi `0x...` dài ngoằng để tiện thao tác khi demo trên lớp.
 */
export const DEMO_ACCOUNTS = ['alice', 'bob', 'carol', 'dave'] as const;
export type DemoAccountName = (typeof DEMO_ACCOUNTS)[number];

/**
 * TÁC DỤNG: Lấy trọn bộ ví `{ privateKey, publicKey, address }` theo tên người dùng (ví dụ `"alice"`).
 * Ý NGHĨA: Nhờ sinh tất định từ mật khẩu nên chỉ cần gõ tên `"alice"` ở bất kỳ máy nào cũng ra đúng 1 ví.
 */
export function walletOf(name: string) {
  return keyPairFromPassphrase(`omc-blockchain-user-${name}`);
}

/**
 * TÁC DỤNG: Cấp số dư khởi tạo cho 4 ví demo (mỗi ví 1000 đồng) khi mạng mới bật.
 * Ý NGHĨA: Nếu mọi tài khoản đều bắt đầu từ 0 đồng thì không ai chuyển tiền thử được → cần cấp vốn ban đầu
 * ở block genesis. Riêng 4 validator khởi đầu 0 đồng để lúc demo thấy rõ tiền phí chảy về ví của leader!
 */
export const GENESIS_BALANCES: Record<string, number> = Object.fromEntries(
  DEMO_ACCOUNTS.map((name) => [walletOf(name).address, 1000]),
);
