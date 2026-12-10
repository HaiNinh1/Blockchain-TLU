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

const args = process.argv.slice(2);
const flags = new Map<string, string>();
const positional: string[] = [];
for (let i = 0; i < args.length; i++) {
  if (args[i].startsWith('--')) flags.set(args[i].slice(2), args[i + 1] ?? '');
  else if (i === 0 || !args[i - 1]?.startsWith('--')) positional.push(args[i]);
}

const NODE_URL = flags.get('node') ?? process.env.NODE_URL ?? apiUrlOf(VALIDATORS[0]);

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${NODE_URL}${path}`, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`);
  return body as T;
}

/** Đổi tên thân mật (alice/bob/…) hoặc địa chỉ 0x… thành địa chỉ ví */
function resolveAddress(nameOrAddress: string): string {
  if (nameOrAddress.startsWith('0x')) return nameOrAddress;
  return walletOf(nameOrAddress).address;
}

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

  async wallets() {
    console.log('VÍ DEMO (địa chỉ được sinh tất định từ mật khẩu):');
    for (const name of DEMO_ACCOUNTS) console.log(`  ${name.padEnd(6)} ${walletOf(name).address}`);
    console.log('\nVALIDATOR (4 người có quyền bỏ phiếu):');
    for (const v of VALIDATORS) console.log(`  ${v.id.padEnd(6)} ${v.address}  cong ${v.port}`);
  },

  async status() {
    console.log(JSON.stringify(await api('/status'), null, 2));
  },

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

  async block() {
    const height = positional[1];
    const block = await api<any>(`/blocks/${height}`);
    console.log(JSON.stringify(block, null, 2));
  },

  async balances() {
    const data = await api<Record<string, { balance: number; nonce: number }>>('/balances');
    const labels = new Map<string, string>();
    for (const n of DEMO_ACCOUNTS) labels.set(walletOf(n).address, n);
    for (const v of VALIDATORS) labels.set(v.address, v.id);
    for (const [address, acc] of Object.entries(data)) {
      console.log(`  ${(labels.get(address) ?? '?').padEnd(6)} ${address}  so du=${String(acc.balance).padStart(6)}  nonce=${acc.nonce}`);
    }
  },

  async mempool() {
    const data = await api<any>('/mempool');
    console.log(`Đang chờ: ${data.soLuong} giao dịch`);
    for (const tx of data.giaoDich)
      console.log(`  ${tx.hash.slice(0, 12)} ${tx.from.slice(0, 10)}… → ${tx.to.slice(0, 10)}…  ${tx.amount} (phí ${tx.fee}, nonce ${tx.nonce})`);
  },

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

  async validators() {
    console.log(JSON.stringify(await api('/validators'), null, 2));
  },

  async verify() {
    const result = await api<any>('/verify');
    console.log(result.valid ? `✔ CHUỖI HỢP LỆ — đã kiểm tra ${result.checkedBlocks} block sau genesis (hash, liên kết, chữ ký từng giao dịch, và đủ 2/3 phiếu)` : `✘ LỖI: ${result.error}`);
  },

  async tamper() {
    const height = positional[1];
    if (!height) throw new Error('Cú pháp: npm run cli -- tamper <height>   (ví dụ: tamper 1)');
    const result = await api<{ ghiChu: string }>(`/demo/tamper/${height}`, { method: 'POST' });
    console.log(`  ⚠ ${result.ghiChu} (chỉ trên node ${NODE_URL})`);
    console.log('  → Giờ chạy:  npm run cli -- verify   để xem hệ thống phát hiện');
  },

  async tx() {
    const [, from, to, amountRaw] = positional;
    if (!from || !to || !amountRaw) throw new Error('Cú pháp: npm run cli -- tx <từ> <đến> <sốTiền> [--fee 1]');
    await sendTx(from, to, Number(amountRaw), Number(flags.get('fee') ?? 1));
  },

  async spam() {
    const count = Number(positional[1] ?? 5);
    for (let i = 0; i < count; i++) {
      const from = DEMO_ACCOUNTS[i % DEMO_ACCOUNTS.length];
      const to = DEMO_ACCOUNTS[(i + 1) % DEMO_ACCOUNTS.length];
      await sendTx(from, to, 1 + Math.floor(Math.random() * 20), 1);
      await new Promise((r) => setTimeout(r, 120));
    }
  },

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
 * Tính nonce cho giao dịch sắp gửi:
 *   nonce trong sổ số dư  +  số giao dịch của người này đang nằm trong phòng chờ
 * Nhờ vậy gửi liên tiếp nhiều giao dịch vẫn đúng thứ tự.
 */
async function nextNonce(address: string): Promise<number> {
  const account = await api<{ nonce: number }>(`/balance/${address}`);
  const pool = await api<{ giaoDich: Transaction[] }>('/mempool');
  return account.nonce + pool.giaoDich.filter((t) => t.from === address).length;
}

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
