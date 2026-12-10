/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 4 · MẠNG]  main.ts — ĐIỂM KHỞI CHẠY MỘT NODE
   ───────────────────────────────────────────────────────────────────────────
   Chạy:   npm run node1        (tương đương: npx tsx src/main.ts v1)

   Biến môi trường tuỳ chọn (dùng khi muốn demo nhanh/chậm khác đi):
     ROUND_TIMEOUT_MS    chờ bao lâu thì đổi leader        (mặc định 5000)
     PROPOSE_DELAY_MS    độ trễ gom giao dịch trước khi đóng block (mặc định 800)
     MAX_TX_PER_BLOCK    số giao dịch tối đa mỗi block     (mặc định 10)
     ALLOW_EMPTY_BLOCKS  =1 để tạo block rỗng liên tục
   ═══════════════════════════════════════════════════════════════════════════ */
import { validatorSecretById, VALIDATORS } from './config/genesis.js';
import { BlockchainNode } from './network/node.js';
import { startApi } from './network/api.js';

// Bước 1: đọc xem người dùng muốn chạy validator nào
const id = process.argv[2];
if (!id) {
  console.error('Thiếu tham số. Ví dụ: npx tsx src/main.ts v1');
  console.error('Các validator có sẵn: ' + VALIDATORS.map((v) => v.id).join(', '));
  process.exit(1);
}

// Bước 2: lấy danh tính + khoá riêng của validator đó
const self = validatorSecretById(id);

// Bước 3: dựng node (lắp đủ 4 module của 4 thành viên)
const node = new BlockchainNode({
  self,
  engineConfig: {
    roundTimeoutMs: Number(process.env.ROUND_TIMEOUT_MS ?? 5000),
    proposeDelayMs: Number(process.env.PROPOSE_DELAY_MS ?? 800),
    maxTxPerBlock: Number(process.env.MAX_TX_PER_BLOCK ?? 10),
    allowEmptyBlocks: process.env.ALLOW_EMPTY_BLOCKS === '1',
  },
});

console.log('═'.repeat(70));
console.log(`  ${self.name}   (${self.id})`);
console.log(`  Địa chỉ nhận phí: ${self.address}`);
console.log('═'.repeat(70));

// Bước 4: mở cổng HTTP để người dùng và các node khác gọi tới
const server = startApi(node);

// Bước 5: khởi động bộ máy đồng thuận + đồng bộ định kỳ
node.start();

// Khi tắt: dọn dẹp cho gọn khi nhấn Ctrl+C
function shutdown() {
  console.log(`\n[${self.id}] Đang dừng node...`);
  node.stop();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 500);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
