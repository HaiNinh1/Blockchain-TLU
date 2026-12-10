/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 2 · VÍ]  cli/index.ts — Công cụ dòng lệnh = "ví" của người dùng
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Cho phép tạo/gửi giao dịch và xem mọi thứ đang diễn ra.
   • Ai gọi file này?  Bạn, qua lệnh:  npm run cli -- <lệnh>
   • File này gọi ai?  wallet/transaction.ts (ký giao dịch),
                       REST API của node (qua fetch)

   🔐 ĐIỂM AN TOÀN QUAN TRỌNG: CLI ký giao dịch NGAY TẠI MÁY người dùng rồi
      chỉ gửi giao dịch ĐÃ KÝ lên node. Khoá riêng không bao giờ đi qua mạng.
   ═══════════════════════════════════════════════════════════════════════════ */
import { DEMO_ACCOUNTS, VALIDATORS, apiUrlOf, walletOf } from '../config/genesis.js';
import { createTransaction } from '../wallet/transaction.js';
import type { Transaction } from '../types.js';

/* ── BƯỚC 1: PHÂN TÍCH THAM SỐ DÒNG LỆNH ─────────────────────────────────────
   Ví dụ khi bạn gõ:  `npm run cli -- tx alice carol 50 --fee 2 --node http://127.0.0.1:4002`
   • `process.argv.slice(2)` cắt bỏ 2 phần đầu ([đường dẫn node, đường dẫn file]) để lấy:
       ['tx', 'alice', 'carol', '50', '--fee', '2', '--node', 'http://127.0.0.1:4002']
   • Vòng lặp bên dưới tách ra 2 chỗ:
       - `positional` = ['tx', 'alice', 'carol', '50']  (lệnh chính và các tham số theo vị trí)
       - `flags`      = Map { 'fee' => '2', 'node' => 'http://127.0.0.1:4002' } (các cờ --tên giáTrị) */
const args = process.argv.slice(2);
const flags = new Map<string, string>();
const positional: string[] = [];
for (let i = 0; i < args.length; i++) {
  if (args[i].startsWith('--')) flags.set(args[i].slice(2), args[i + 1] ?? '');
  else if (i === 0 || !args[i - 1]?.startsWith('--')) positional.push(args[i]);
}

/**
 * Chọn node mà CLI sẽ nói chuyện cùng theo thứ tự ưu tiên:
 *   1. Cờ `--node http://...` nếu người dùng truyền vào
 *   2. Biến môi trường `NODE_URL`
 *   3. Mặc định là node v1 (`http://127.0.0.1:4001`)
 * (Lưu ý: nếu tắt v1 khi demo thì nhớ truyền `--node http://127.0.0.1:4002`!)
 */
const NODE_URL = flags.get('node') ?? process.env.NODE_URL ?? apiUrlOf(VALIDATORS[0]);

/**
 * Hàm tiện ích gọi REST API của node bằng `fetch` chuẩn của Node.js.
 * • Gửi request tới `${NODE_URL}${path}` (ví dụ `GET http://127.0.0.1:4001/balances`).
 * • Đọc JSON trả về; nếu HTTP lỗi (400/404/500) thì lấy trường `error` của server ném ra ngoại lệ.
 */
async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${NODE_URL}${path}`, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`);
  return body as T;
}

/**
 * Đổi đầu vào của người dùng thành địa chỉ ví `0x...`:
 *  • Nếu đã gõ sẵn địa chỉ bắt đầu bằng `0x` → dùng nguyên.
 *  • Nếu gõ tên thân mật ("alice", "bob", "carol", "dave") → gọi `walletOf(tên)` lấy địa chỉ.
 */
function resolveAddress(nameOrAddress: string): string {
  if (nameOrAddress.startsWith('0x')) return nameOrAddress;
  return walletOf(nameOrAddress).address;
}

/* ── BƯỚC 2: BẢNG CÁC LỆNH HỖ TRỢ ────────────────────────────────────────────
   Mỗi key trong object `commands` tương ứng với 1 lệnh con của `npm run cli -- <lệnh>`. */
const commands: Record<string, () => Promise<void>> = {
  async help() {
    console.log(`
Blockchain mini - CLI
  npm run cli -- <lenh> [--node http://127.0.0.1:4002]

  wallets                    Danh sách ví demo và địa chỉ
  status                     Trạng thái node (chiều cao, mempool, leader)
  network                    Trạng thái cả 4 node cùng lúc
  chain                      Tóm tắt toàn bộ chuỗi khối
  block <height>             Xem chi tiết 1 block (kèm toàn bộ phiếu bầu)
  balances                   Số dư tất cả tài khoản
  mempool                    Giao dịch đang chờ xác nhận
  consensus                  Diễn biến bỏ phiếu + nhật ký từng bước
  validators                 Danh sách validator + ngưỡng quorum
  verify                     Kiểm tra tính toàn vẹn của cả chuỗi
  tamper <height>            [DEMO] Giả làm kẻ xấu sửa trộm 1 block cũ trên node này
  tx <từ> <đến> <sốTiền> [--fee 1]     Tạo + ký + gửi giao dịch
  spam <sốLượng>             Sinh nhiều giao dịch ngẫu nhiên (để demo)
  watch                      Theo dõi 4 node theo thời gian thực
`);
  },

  /** In địa chỉ 4 ví demo và 4 validator (tính trực tiếp cục bộ từ `genesis.ts`, không cần gọi mạng) */
  async wallets() {
    console.log('VÍ DEMO (địa chỉ được sinh tất định từ mật khẩu):');
    for (const name of DEMO_ACCOUNTS) console.log(`  ${name.padEnd(6)} ${walletOf(name).address}`);
    console.log('\nVALIDATOR (4 người có quyền bỏ phiếu):');
    for (const v of VALIDATORS) console.log(`  ${v.id.padEnd(6)} ${v.address}  cong ${v.port}`);
  },

  /** Hỏi `GET /status` của 1 node (chiều cao, mempool, pha đồng thuận, leader) */
  async status() {
    console.log(JSON.stringify(await api('/status'), null, 2));
  },

  /**
   * Hỏi song song/lần lượt `GET /status` của TẤT CẢ 4 validator (cổng 4001–4004).
   * `AbortSignal.timeout(1500)`: nếu 1 node đã bị tắt hoặc treo quá 1.5 giây thì tự ngắt
   * và in `[KHÔNG PHẢN HỒI — node này đang tắt]` thay vì đứng chờ mãi.
   */
  async network() {
    for (const v of VALIDATORS) {
      try {
        const s = await fetch(`${apiUrlOf(v)}/status`, { signal: AbortSignal.timeout(1500) }).then((r) => r.json()) as any;
        console.log(`  ${v.id}  cổng ${v.port}  chiềuCao=${s.height}  chờ=${s.mempool}  pha=${String(s.dongThuan.phase).padEnd(9)} leader=${s.dongThuan.leader}  hash=${String(s.latestHash).slice(0, 12)}`);
      } catch {
        console.log(`  ${v.id}  cổng ${v.port}  [KHÔNG PHẢN HỒI — node này đang tắt]`);
      }
    }
  },

  /** Gọi `GET /chain` và in gọn từng block kèm `prevHash`, `proposer`, số giao dịch, số phiếu commit */
  async chain() {
    const data = await api<any>('/chain');
    console.log(`Chiều cao: ${data.height} | Số block: ${data.soBlock}\n`);
    for (const b of data.blocks) {
      console.log(
        `  #${String(b.height).padEnd(3)} ${b.hash.slice(0, 12)}  ← nối vào ${b.prevHash.slice(0, 12)}  ` +
          `leader=${b.proposer.padEnd(8)} vòng=${b.round}  giaoDịch=${b.soGiaoDich}  phiếuĐồngThuận=${b.soPhieuCommit}`,
      );
    }
  },

  /** Gọi `GET /blocks/:height` in toàn bộ JSON của 1 block (gồm header, transactions và commitVotes) */
  async block() {
    const height = positional[1];
    const block = await api<any>(`/blocks/${height}`);
    console.log(JSON.stringify(block, null, 2));
  },

  /**
   * Gọi `GET /balances` để lấy bảng số dư từ `WorldState` của node.
   * Tạo bản đồ ngược `labels` (địa chỉ 0x... → tên "alice"/"v1"...) để in dễ đọc cho người xem.
   */
  async balances() {
    const data = await api<Record<string, { balance: number; nonce: number }>>('/balances');
    const labels = new Map<string, string>();
    for (const n of DEMO_ACCOUNTS) labels.set(walletOf(n).address, n);
    for (const v of VALIDATORS) labels.set(v.address, v.id);
    for (const [address, acc] of Object.entries(data)) {
      console.log(`  ${(labels.get(address) ?? '?').padEnd(6)} ${address}  so du=${String(acc.balance).padStart(6)}  nonce=${acc.nonce}`);
    }
  },

  /** Gọi `GET /mempool` xem những giao dịch đang đứng chờ ở phòng chờ (chưa vào block) */
  async mempool() {
    const data = await api<any>('/mempool');
    console.log(`Đang chờ: ${data.soLuong} giao dịch`);
    for (const tx of data.giaoDich)
      console.log(`  ${tx.hash.slice(0, 12)} ${tx.from.slice(0, 10)}… → ${tx.to.slice(0, 10)}…  ${tx.amount} (phí ${tx.fee}, nonce ${tx.nonce})`);
  },

  /** Gọi `GET /consensus` xem pha hiện tại, số phiếu prevote/precommit và nhật ký từng bước (TV3 dùng demo) */
  async consensus() {
    const s = await api<any>('/consensus');
    console.log(`Đang làm block #${s.height} | Vòng ${s.round} | Pha: ${s.phase} | Leader: ${s.leader}${s.isLeader ? ' (chính node này)' : ''}`);
    console.log(`Ngưỡng thông qua: ${s.quorum}/${s.validatorCount} phiếu (chịu được ${s.faultTolerance} node hỏng)`);
    console.log(`Phiếu prevote  : ${s.prevotes.total} → ${JSON.stringify(s.prevotes.chiTiet)}`);
    console.log(`Phiếu precommit: ${s.precommits.total} → ${JSON.stringify(s.precommits.chiTiet)}`);
    console.log(`Thống kê: đã chốt ${s.stats.blocksCommitted} block, đổi leader ${s.stats.viewChanges} lần, nhận ${s.stats.votesReceived} phiếu, loại ${s.stats.rejectedVotes} phiếu`);
    console.log('\nNHẬT KÝ TỪNG BƯỚC:');
    for (const h of s.history) {
      console.log(`  [${new Date(h.at).toISOString().slice(11, 19)}] block#${h.height} vòng${h.round}  ${String(h.event).padEnd(16)} ${h.moTa}`);
    }
  },

  /** Gọi `GET /validators` xem danh sách validator, ngưỡng quorum (3) và số lỗi chịu được (1) */
  async validators() {
    console.log(JSON.stringify(await api('/validators'), null, 2));
  },

  /** Gọi `GET /verify` yêu cầu node tự kiểm tra lại toàn chuỗi từ block #1 tới cuối */
  async verify() {
    const result = await api<any>('/verify');
    console.log(result.valid ? `✔ CHUỖI HỢP LỆ — đã kiểm tra ${result.checkedBlocks} block sau genesis (hash, liên kết, chữ ký từng giao dịch, và đủ 2/3 phiếu)` : `✘ LỖI: ${result.error}`);
  },

  /** Gọi `POST /demo/tamper/:height` giả làm kẻ xấu sửa trộm số tiền trong block cũ (TV1 dùng demo) */
  async tamper() {
    const height = positional[1];
    if (!height) throw new Error('Cú pháp: npm run cli -- tamper <height>   (ví dụ: tamper 1)');
    const result = await api<{ ghiChu: string }>(`/demo/tamper/${height}`, { method: 'POST' });
    console.log(`  ⚠ ${result.ghiChu} (chỉ trên node ${NODE_URL})`);
    console.log('  → Giờ chạy:  npm run cli -- verify   để xem hệ thống phát hiện');
  },

  /**
   * Lệnh trọng tâm của TV2: `npm run cli -- tx alice carol 50 --fee 1`
   * Đọc 3 tham số vị trí (từ, đến, số tiền) + cờ `--fee` (mặc định 1) rồi gọi `sendTx()`.
   */
  async tx() {
    const [, from, to, amountRaw] = positional;
    if (!from || !to || !amountRaw) throw new Error('Cú pháp: npm run cli -- tx <từ> <đến> <sốTiền> [--fee 1]');
    await sendTx(from, to, Number(amountRaw), Number(flags.get('fee') ?? 1));
  },

  /** Gửi liên tiếp `count` giao dịch xoay vòng alice→bob→carol→dave→alice (cách nhau 120ms) để demo nhanh */
  async spam() {
    const count = Number(positional[1] ?? 5);
    for (let i = 0; i < count; i++) {
      const from = DEMO_ACCOUNTS[i % DEMO_ACCOUNTS.length];
      const to = DEMO_ACCOUNTS[(i + 1) % DEMO_ACCOUNTS.length];
      await sendTx(from, to, 1 + Math.floor(Math.random() * 20), 1);
      await new Promise((r) => setTimeout(r, 120));
    }
  },

  /** Bảng điều khiển trực tiếp: cứ 1 giây xoá màn hình (`\x1Bc`) rồi in lại trạng thái cả 4 node */
  async watch() {
    console.log('Nhấn Ctrl+C để dừng.\n');
    for (;;) {
      const lines: string[] = [];
      for (const v of VALIDATORS) {
        try {
          const s = (await fetch(`${apiUrlOf(v)}/status`, { signal: AbortSignal.timeout(1200) }).then((r) => r.json())) as any;
          lines.push(`  ${v.id}  block#${String(s.height).padStart(3)}  chờ=${String(s.mempool).padStart(2)}  vòng${s.dongThuan.round}  ${String(s.dongThuan.phase).padEnd(9)} leader=${s.dongThuan.leader}  ${String(s.latestHash).slice(0, 12)}`);
        } catch {
          lines.push(`  ${v.id}  [ĐÃ TẮT]`);
        }
      }
      process.stdout.write('\x1Bc');
      console.log(`THEO DÕI MẠNG — ${new Date().toLocaleTimeString()}\n${lines.join('\n')}`);
      await new Promise((r) => setTimeout(r, 1000));
    }
  },
};

/**
 * ⭐ TÍNH NONCE TỰ ĐỘNG CHO GIAO DỊCH SẮP GỬI (câu thầy hay hỏi phần TV2):
 *   `nextNonce = nonce trên sổ đã chốt (WorldState) + số giao dịch cùng người gửi đang chờ trong Mempool`
 *
 * Ví dụ: Alice đã chốt 0 giao dịch (`account.nonce = 0`), và vừa gửi 1 giao dịch đang nằm
 * trong mempool (`filter(...).length = 1`). Lệnh `tx` tiếp theo sẽ tự lấy `nonce = 0 + 1 = 1`
 * → khớp khít với bước kiểm tra ④ trong `mempool.ts`, giúp gửi nhiều giao dịch liên tiếp không bị lỗi!
 */
async function nextNonce(address: string): Promise<number> {
  const account = await api<{ nonce: number }>(`/balance/${address}`);
  const pool = await api<{ giaoDich: Transaction[] }>('/mempool');
  return account.nonce + pool.giaoDich.filter((t) => t.from === address).length;
}

/**
 * ⭐ LUỒNG GỬI GIAO DỊCH TỪ PHÍA NGƯỜI DÙNG (4 bước, khoá riêng KHÔNG bao giờ rời khỏi máy):
 *   1. Lấy cặp khoá cục bộ của người gửi (`walletOf(fromName)`).
 *   2. Quy đổi tên người nhận thành địa chỉ ví `0x...` (`resolveAddress(toName)`).
 *   3. Gọi `nextNonce()` hỏi node lấy số thứ tự kế tiếp, rồi gọi `createTransaction()`
 *      để KÝ NGAY TẠI MÁY bằng `sender.privateKey`.
 *   4. Gửi object `tx` ĐÃ KÝ (chỉ gồm publicKey + signature, KHÔNG có privateKey) lên `POST /tx`
 *      → từ đây TV4 (`api.ts` → `node.ts`) nhận vào `Mempool`, gossip sang 3 node kia và đánh thức đồng thuận!
 */
async function sendTx(fromName: string, toName: string, amount: number, fee: number): Promise<void> {
  const sender = walletOf(fromName);
  const to = resolveAddress(toName);
  const tx = createTransaction({
    privateKey: sender.privateKey,
    to,
    amount,
    fee,
    nonce: await nextNonce(sender.address),
  });
  const result = await api<{ hash: string }>('/tx', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(tx),
  });
  console.log(`  ✔ Đã ký tại máy và gửi lên node: ${fromName} → ${toName}  ${amount} (phí ${fee})  hash=${result.hash.slice(0, 12)} nonce=${tx.nonce}`);
}

/* ── BƯỚC 3: ĐIỀU PHỐI THỰC THI LỆNH ─────────────────────────────────────────
   Lấy tên lệnh ở `positional[0]` (mặc định là 'help'), tra trong bảng `commands` và chạy. */
const command = positional[0] ?? 'help';
const handler = commands[command];
if (!handler) {
  console.error(`Không biết lệnh "${command}". Chạy: npm run cli -- help`);
  process.exit(1);
}
handler().catch((err) => {
  console.error('Lỗi:', err.message);
  process.exit(1);
});
