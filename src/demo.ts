/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 4 · VẬN HÀNH]  demo.ts — DEMO TƯỜNG THUẬT trong MỘT tiến trình
   ───────────────────────────────────────────────────────────────────────────
   Chạy:   npm run demo

   Dựng 4 node (VN, TH, SG, MY) nối với nhau bằng mạng giả lập, mỗi node ghi
   dữ liệu THẬT xuống một file SQLite trong thư mục tạm. Logic đồng thuận, sổ
   cái, lưu trữ giống hệt bản chạy thật — chỉ thay HTTP bằng lời gọi hàm để
   có thể tắt node, xem log tập trung và chạy một mạch trong ~30 giây.

   Các màn:
     1. NHTW phát hành token          5. Tắt leader → đổi leader
     2. Thanh toán xuyên biên giới    6. Quản trị: đóng băng tài khoản (≥ 2/3 phiếu)
     3. Đổi ngoại tệ PvP              7. Tắt node, bật lại → dữ liệu còn nguyên
     4. PvP thất bại → không vế nào   8. Sửa trộm dữ liệu → bị phát hiện
   ═══════════════════════════════════════════════════════════════════════════ */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildDemoGenesis, generateNetworkKeys } from './config/genesis.js';
import { SqliteBlockStore } from './core/storage.js';
import { formatUnits } from './ledger/amount.js';
import { createTransaction } from './ledger/transaction.js';
import { LocalNetwork } from './network/local.js';
import { BlockchainNode } from './network/node.js';
import type { Transaction, TxPayloadMap, TxType } from './types.js';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const line = (ch = '─') => console.log(ch.repeat(78));
const say = (s: string) => console.log(`  ${s}`);
const scene = (n: number, title: string) => {
  console.log('');
  line('═');
  console.log(`  MÀN ${n} — ${title}`);
  line('═');
};

/* ── Dựng mạng ──────────────────────────────────────────────────────────── */
const keys = generateNetworkKeys('demo'); // khoá tất định — CHỈ cho demo
const genesis = buildDemoGenesis({ chainId: 'demo-asean-settlement', genesisTime: Date.now() - 1000, keys });
const dir = mkdtempSync(join(tmpdir(), 'blockchain-tlu-demo-'));
const net = new LocalNetwork();
net.delayMs = 5;
const IDS = ['vn', 'th', 'sg', 'my'];
const SHOW = new Set(['VÀO VÒNG', '① ĐỀ XUẤT', '② PREVOTE', '② PHIẾU TRẮNG', '③ PRECOMMIT', '④ CHỐT BLOCK ✔', '⏰ HẾT GIỜ', '⏰ ĐỔI LEADER', '⏩ NHẢY VÒNG']);
let watchNode = 'none'; // node in log đồng thuận ra màn hình ('none' = tắt)
let viewNode = 'vn'; // node dùng để đọc số dư

const stores = new Map<string, SqliteBlockStore>();
const nodes = new Map<string, BlockchainNode>();

function startNode(id: string): BlockchainNode {
  const store = new SqliteBlockStore(join(dir, `${id}.db`));
  const node = new BlockchainNode({
    genesis,
    nodeId: id,
    key: keys.validators[id],
    store,
    transport: (n) => net.transportFor(n.nodeId),
    engineConfig: { timeoutProposeMs: 1500, timeoutPrevoteMs: 400, timeoutPrecommitMs: 400, timeoutDeltaMs: 200, proposeDelayMs: 150, commitDelayMs: 150, rebroadcastMs: 800 },
    syncIntervalMs: 700,
    log: (event, message) => {
      if (id === watchNode && SHOW.has(event)) console.log(`     [${id}] ${event.padEnd(16)} ${message}`);
    },
  });
  net.register(node);
  stores.set(id, store);
  nodes.set(id, node);
  node.start();
  return node;
}

const node = (id: string) => nodes.get(id)!;
const w = (id: string) => keys.wallets[id];
const nonces = new Map<string, number>();
function tx<K extends TxType>(signer: string, type: K, payload: TxPayloadMap[K]): Transaction {
  const kp = keys.wallets[signer] ?? keys.validators[signer];
  const nonce = nonces.get(signer) ?? 0;
  nonces.set(signer, nonce + 1);
  return createTransaction({ chainId: genesis.chainId, type, nonce, payload }, kp);
}

async function submitAndWait(t: Transaction, via = 'vn'): Promise<void> {
  const err = node(via).submitTransaction(t);
  if (err) throw new Error(err);
  const start = Date.now();
  while (!node(via).chain.findTx(t.hash)) {
    if (Date.now() - start > 15000) throw new Error('Quá 15 giây chưa chốt');
    await sleep(50);
  }
  await sleep(250);
}

function balances(...ids: string[]) {
  const st = node(viewNode).chain.worldState;
  for (const id of ids) {
    const b = st.getBalances(w(id).address);
    const parts = Object.entries(b).map(([c, a]) => `${formatUnits(a, st.getCurrency(c)!.decimals)} ${c}`);
    say(`   ${id.padEnd(8)} ${parts.join(' · ') || '—'}`);
  }
}

async function main() {
  console.log('');
  line('═');
  console.log('  MẠNG THANH TOÁN LIÊN NGÂN HÀNG XUYÊN BIÊN GIỚI — DEMO TƯỜNG THUẬT');
  line('═');
  for (const id of IDS) startNode(id);
  const vs = node('vn').chain.validatorSet;
  say(`4 node validator do 4 NHTW vận hành: ${vs.validators.map((v) => `${v.id} (${v.name})`).join(', ')}`);
  say(`N = ${vs.size} ⇒ chịu được f = ${vs.faultTolerance} node lỗi; mỗi block cần ≥ ${vs.quorum} chữ ký.`);
  say(`Dữ liệu mỗi node ghi vào file SQLite riêng trong: ${dir}`);
  say('Mạng đang rảnh → không tạo block rỗng, không ai bấm giờ đổi leader.');
  await sleep(500);

  scene(1, 'NHTW PHÁT HÀNH TOKEN (bảo chứng 1:1)');
  say('cb-vn (NHTW Việt Nam) phát hành 5 tỷ VND cho bank-vn sau khi bank-vn nộp dự trữ.');
  say('Theo dõi log đồng thuận của node vn:');
  watchNode = 'vn';
  await submitAndWait(tx('cb-vn', 'mint', { to: w('bank-vn').address, currency: 'VND', amount: '5000000000', reference: 'nạp dự trữ' }));
  await submitAndWait(tx('cb-th', 'mint', { to: w('bank-th').address, currency: 'THB', amount: '1000000000', reference: 'nạp dự trữ' }));
  balances('bank-vn', 'bank-th');
  const b1 = node('th').chain.getBlock(1)!;
  say(`Block #1 kèm ${b1.commitVotes.length} chữ ký precommit: ${b1.commitVotes.map((v) => v.validatorId).join(', ')} — đây là BẰNG CHỨNG ĐỒNG THUẬN.`);
  say('Thử để bank-vn tự phát hành VND (không phải bên phát hành):');
  say(`   → ${node('vn').submitTransaction(tx('bank-vn', 'mint', { to: w('bank-vn').address, currency: 'VND', amount: '1', reference: '' })) ?? 'được nhận (SAI!)'}`);
  nonces.set('bank-vn', 0);

  scene(2, 'THANH TOÁN XUYÊN BIÊN GIỚI — không cần tài khoản nostro');
  watchNode = 'none';
  say('bank-vn trả 250 triệu VND cho bank-th (paymentId INV-001). bank-th giữ VND ngay trên chuỗi chung.');
  await submitAndWait(tx('bank-vn', 'transfer', { to: w('bank-th').address, currency: 'VND', amount: '250000000', paymentId: 'INV-001', reference: 'Hoá đơn xuất khẩu' }));
  balances('bank-vn', 'bank-th');
  say('Hệ thống lõi gửi trùng lệnh INV-001:');
  const dup = tx('bank-vn', 'transfer', { to: w('bank-th').address, currency: 'VND', amount: '250000000', paymentId: 'INV-001', reference: '' });
  say(`   → ${node('vn').submitTransaction(dup) ?? 'được nhận (SAI!)'}`);
  nonces.set('bank-vn', nonces.get('bank-vn')! - 1);

  scene(3, 'ĐỔI NGOẠI TỆ VND ⇄ THB — HOÁN ĐỔI HAI VẾ ĐỒNG THỜI (PvP)');
  const offer = tx('bank-vn', 'swap_offer', {
    counterparty: w('bank-th').address,
    give: { currency: 'VND', amount: '1000000000' },
    receive: { currency: 'THB', amount: '130000000' },
    expiresAt: Date.now() + 600_000,
  });
  await submitAndWait(offer);
  say('bank-vn chào đổi 1 tỷ VND lấy 1.300.000,00 THB. 1 tỷ VND bị KHOÁ trong lệnh chào:');
  balances('bank-vn');
  await submitAndWait(tx('bank-th', 'swap_accept', { offerId: offer.hash }), 'th');
  say('bank-th chấp nhận → VND sang bank-th và THB sang bank-vn trong CÙNG một giao dịch:');
  balances('bank-vn', 'bank-th');

  scene(4, 'PvP THẤT BẠI THÌ KHÔNG VẾ NÀO ĐƯỢC CHUYỂN');
  const big = tx('bank-vn', 'swap_offer', {
    counterparty: w('bank-th').address,
    give: { currency: 'VND', amount: '100000000' },
    receive: { currency: 'THB', amount: '99999999999' },
    expiresAt: Date.now() + 600_000,
  });
  await submitAndWait(big);
  const bad = tx('bank-th', 'swap_accept', { offerId: big.hash });
  say(`bank-th chấp nhận khi không đủ THB → ${node('th').submitTransaction(bad) ?? 'được nhận (SAI!)'}`);
  nonces.set('bank-th', nonces.get('bank-th')! - 1);
  await submitAndWait(tx('bank-vn', 'swap_cancel', { offerId: big.hash }));
  say('bank-vn huỷ lệnh chào → 100 triệu VND được hoàn lại:');
  balances('bank-vn', 'bank-th');

  scene(5, 'TẮT LEADER — MẠNG TỰ ĐỔI LEADER');
  const h = node('vn').chain.nextHeight;
  const leader = node('vn').chain.validatorSet.leaderFor(h, 0).id;
  say(`Leader của block #${h} vòng 0 là ${leader}. Tắt node ${leader}…`);
  net.setOnline(leader, false);
  watchNode = leader === 'vn' ? 'th' : 'vn';
  viewNode = watchNode;
  await submitAndWait(tx('bank-vn', 'transfer', { to: w('bank-th').address, currency: 'VND', amount: '1000000', paymentId: 'INV-002', reference: '' }), watchNode);
  const bk = node(watchNode).chain.latestBlock;
  say(`Block #${bk.header.height} được chốt ở vòng ${bk.header.round} do ${bk.header.proposer} đề xuất, ${bk.commitVotes.length} chữ ký (thiếu ${leader}).`);
  net.setOnline(leader, true);
  watchNode = 'none';
  viewNode = 'vn';
  say(`Bật lại ${leader} → tự đồng bộ block còn thiếu, kiểm tra đủ chữ ký trước khi nhận…`);
  while (node(leader).chain.height < node('vn').chain.height) await sleep(100);
  say(`${leader} đã ở chiều cao ${node(leader).chain.height}, cùng hash ${node(leader).chain.latestHash.slice(0, 16)}…`);

  scene(6, 'QUẢN TRỊ LIÊN MINH: ĐÓNG BĂNG TÀI KHOẢN (cần ≥ 3/4 validator)');
  const freeze = tx('vn', 'gov_propose', { action: { type: 'set_frozen', address: w('bank-th').address, frozen: true, reason: 'Yêu cầu của cơ quan chống rửa tiền' } });
  await submitAndWait(freeze);
  say(`vn đề xuất đóng băng bank-th → đề xuất đang chờ: ${node('vn').chain.worldState.getProposal(freeze.hash)?.approvals.join(', ')}`);
  await submitAndWait(tx('th', 'gov_approve', { proposalId: freeze.hash }), 'th');
  say(`th đồng ý → ${node('vn').chain.worldState.getProposal(freeze.hash)?.approvals.join(', ')} (2/4, chưa đủ)`);
  await submitAndWait(tx('sg', 'gov_approve', { proposalId: freeze.hash }), 'sg');
  say(`sg đồng ý → đủ 3/4 → thực thi. bank-th frozen = ${node('vn').chain.worldState.getMember(w('bank-th').address)?.frozen}`);
  const blocked = tx('bank-vn', 'transfer', { to: w('bank-th').address, currency: 'VND', amount: '1', paymentId: 'INV-003', reference: '' });
  say(`bank-vn chuyển cho bank-th → ${node('vn').submitTransaction(blocked) ?? 'được nhận (SAI!)'}`);
  nonces.set('bank-vn', nonces.get('bank-vn')! - 1);

  scene(7, 'TẮT NODE RỒI BẬT LẠI — DỮ LIỆU CÒN NGUYÊN TRÊN ĐĨA');
  const before = node('my').chain.height;
  node('my').stop();
  stores.get('my')!.close();
  say(`Đã tắt node my ở chiều cao ${before} và đóng file ${join(dir, 'my.db')}.`);
  const reborn = startNode('my');
  say(`Khởi động lại từ file: chiều cao ${reborn.chain.height}, stateRoot khớp block mới nhất, số dư bank-vn:`);
  viewNode = 'my';
  balances('bank-vn');
  viewNode = 'vn';

  scene(8, 'SỬA TRỘM DỮ LIỆU — KIỂM TOÁN PHÁT HIỆN NGAY');
  say('Kẻ xấu mở file chain.db của node my và sửa số tiền trong block #1:');
  say(`   ${node('my').chain.tamperForDemo(1) ?? 'đã sửa số tiền của giao dịch đầu tiên trong block #1 ngay trong file SQLite'}`);
  const r1 = node('my').chain.verifyChain();
  const r2 = node('vn').chain.verifyChain();
  say(`verify trên my: ${r1.valid ? 'hợp lệ (SAI!)' : `✖ ${r1.error}`}`);
  say(`verify trên vn: ${r2.valid ? `✔ hợp lệ (${r2.checkedBlocks} block)` : r2.error}`);
  say('Mỗi node giữ bản sao riêng và tự kiểm chứng ⇒ sửa một nơi không lừa được cả mạng.');

  console.log('');
  line('═');
  say('Xong. Chạy mạng thật nhiều tiến trình:  npm run testnet && npm run start:all');
  line('═');
  for (const n of nodes.values()) n.stop();
  for (const s of stores.values()) s.close();
  rmSync(dir, { recursive: true, force: true });
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
