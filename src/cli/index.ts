/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 2 · SỔ CÁI]  cli/index.ts — Công cụ dòng lệnh
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Ba nhóm lệnh:
        1. Dựng mạng:  testnet, keygen
        2. Giao dịch:  mint, burn, transfer, swap-offer, swap-accept, swap-cancel,
                       gov-propose, gov-approve — KÝ NGAY TẠI MÁY rồi mới gửi lên
                       node (khoá bí mật không bao giờ đi qua mạng)
        3. Tra cứu:    status, network, watch, blocks, block, tx, payment, history,
                       members, balances, currencies, offers, proposals, consensus,
                       verify, tamper (demo), scenario (chạy trọn kịch bản demo)
   • Ai gọi file này?  Người dùng: npm run cli -- <lệnh>
   • File này gọi ai?  REST API của node, config/testnet.ts, ledger/*

   Chạy `npm run cli -- help` để xem hướng dẫn.
   ═══════════════════════════════════════════════════════════════════════════ */
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { generateTestnet } from '../config/testnet.js';
import { formatUnits, parseUnits } from '../ledger/amount.js';
import { generateKeyPair, type KeyPair } from '../ledger/keys.js';
import { encryptKey, loadKeyPair, plainKeyFile, readKeyFile, saveKeyFile } from '../ledger/keystore.js';
import { createTransaction } from '../ledger/transaction.js';
import type { Currency, GovAction, Member, Transaction, TxPayloadMap, TxType } from '../types.js';

/* ── Đọc tham số dòng lệnh ──────────────────────────────────────────────── */
const argv = process.argv.slice(2);
const positional: string[] = [];
const flags: Record<string, string | true> = {};
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith('--')) {
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith('--')) {
      flags[key] = next;
      i++;
    } else flags[key] = true;
  } else positional.push(a);
}
const cmd = positional[0] ?? 'help';
const flag = (k: string): string | undefined => (typeof flags[k] === 'string' ? (flags[k] as string) : undefined);
const need = (k: string): string => {
  const v = flag(k);
  if (!v) fail(`Thiếu tham số --${k}`);
  return v!;
};

const NODE = (flag('node') ?? process.env.NODE_URL ?? 'http://127.0.0.1:4001').replace(/\/$/, '');
const TOKEN = flag('token') ?? process.env.API_TOKEN;
const DIR = resolve(flag('dir') ?? process.env.TESTNET_DIR ?? 'testnet');

function fail(msg: string): never {
  console.error(`✖ ${msg}`);
  process.exit(1);
}

/* ── Gọi API ────────────────────────────────────────────────────────────── */
async function api<T = any>(path: string, init: RequestInit = {}, base = NODE): Promise<T> {
  let res: Response;
  try {
    res = await fetch(base + path, {
      ...init,
      headers: { 'content-type': 'application/json', ...(TOKEN ? { authorization: `Bearer ${TOKEN}` } : {}), ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    fail(`Không kết nối được node ${base}. Node đã chạy chưa? (npm run start:all)`);
  }
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok && res.status !== 404) fail(body.error ?? `HTTP ${res.status}`);
  return body;
}

/** Gửi giao dịch nhưng KHÔNG thoát khi bị từ chối (dùng trong kịch bản minh hoạ lỗi) */
async function tryPost(path: string, body: unknown): Promise<{ ok?: boolean; error?: string }> {
  const res = await fetch(NODE + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(TOKEN ? { authorization: `Bearer ${TOKEN}` } : {}) },
    body: JSON.stringify(body),
  });
  return (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
}

let membersCache: Member[] | undefined;
let currenciesCache: Currency[] | undefined;
async function members(): Promise<Member[]> {
  return (membersCache ??= (await api<{ members: Member[] }>('/members')).members);
}
async function currencies(): Promise<Currency[]> {
  return (currenciesCache ??= (await api<{ currencies: Currency[] }>('/currencies')).currencies);
}
async function currency(code: string): Promise<Currency> {
  const c = (await currencies()).find((x) => x.code === code.toUpperCase());
  if (!c) fail(`Đồng tiền ${code} chưa có trên mạng`);
  return c!;
}
/** Mã thành viên (bank-th) hoặc địa chỉ 0x… → địa chỉ */
async function addressOf(idOrAddress: string): Promise<string> {
  if (/^0x[0-9a-f]{40}$/.test(idOrAddress)) return idOrAddress;
  const m = (await members()).find((x) => x.id === idOrAddress);
  if (!m) fail(`Không có thành viên "${idOrAddress}". Xem: npm run cli -- members`);
  return m!.address;
}
async function labelOf(address: string): Promise<string> {
  return (await members()).find((m) => m.address === address)?.id ?? `${address.slice(0, 10)}…`;
}
async function fmt(amount: string, code: string): Promise<string> {
  const c = (await currencies()).find((x) => x.code === code);
  return `${formatUnits(amount, c?.decimals ?? 0)} ${code}`;
}

/* ── Khoá và mật khẩu ───────────────────────────────────────────────────── */
async function promptHidden(question: string): Promise<string> {
  const stdin = process.stdin;
  if (!stdin.isTTY) fail('Cần mật khẩu ví: thêm --password hoặc đặt biến WALLET_PASSWORD');
  process.stdout.write(question);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding('utf8');
  return new Promise((done) => {
    let pw = '';
    const onData = (chunk: string) => {
      for (const c of chunk) {
        if (c === '\r' || c === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          process.stdout.write('\n');
          return done(pw);
        }
        if (c === '\u0003') process.exit(130);
        pw = c === '\u007f' ? pw.slice(0, -1) : pw + c;
      }
    };
    stdin.on('data', onData);
  });
}

/** --from bank-vn → testnet/wallets/bank-vn.json · --from node-vn → testnet/nodes/vn/node-key.json · --key <file> */
async function signerKey(): Promise<KeyPair> {
  const from = flag('from');
  let file = flag('key');
  if (!file && from) file = from.startsWith('node-') ? join(DIR, 'nodes', from.slice(5), 'node-key.json') : join(DIR, 'wallets', `${from}.json`);
  if (!file) fail('Cần --from <mã ví> (vd. bank-vn, cb-vn, node-vn) hoặc --key <file khoá>');
  if (!existsSync(file!)) fail(`Không thấy file khoá ${file}`);
  const kf = readKeyFile(file!);
  if (kf.kind === 'plain') return loadKeyPair(file!);
  const password = flag('password') ?? process.env.WALLET_PASSWORD ?? (await promptHidden(`Mật khẩu ví ${kf.label ?? file}: `));
  try {
    return loadKeyPair(file!, password);
  } catch (e) {
    fail((e as Error).message);
  }
}

/* ── Ký, gửi và chờ kết quả ─────────────────────────────────────────────── */
async function send<K extends TxType>(type: K, payload: TxPayloadMap[K], key?: KeyPair): Promise<Transaction> {
  const k = key ?? (await signerKey());
  const status = await api<{ chainId: string }>('/status');
  const acc = await api<{ nextNonce: number }>(`/accounts/${k.address}`);
  const tx = createTransaction({ chainId: status.chainId, type, nonce: acc.nextNonce, payload }, k);
  const res = await api<{ ok: boolean; error?: string }>('/tx', { method: 'POST', body: JSON.stringify(tx) });
  if (!res.ok) fail(`Node từ chối: ${res.error}`);
  console.log(`→ Đã ký và gửi ${type} ${tx.hash.slice(0, 16)}… (nonce ${tx.nonce})`);
  if (flags['no-wait']) return tx;
  const start = Date.now();
  while (Date.now() - start < 30_000) {
    await new Promise((r) => setTimeout(r, 400));
    const s = await api<{ status: string; height?: number; reason?: string }>(`/txs/${tx.hash}`);
    if (s.status === 'committed') {
      console.log(`✔ Đã chốt trong block #${s.height} (${((Date.now() - start) / 1000).toFixed(1)} giây sau khi gửi)`);
      return tx;
    }
    if (s.status === 'rejected') fail(`Bị loại: ${s.reason}`);
  }
  console.log('… chưa thấy chốt sau 30 giây (mạng có đủ 3/4 node không?)');
  return tx;
}

function parseLeg(s: string): Promise<{ currency: string; amount: string }> {
  const [amount, code] = s.split(':');
  if (!amount || !code) fail(`Vế hoán đổi phải có dạng <số tiền>:<mã tiền>, vd 100000000:VND`);
  return currency(code).then((c) => ({ currency: c.code, amount: parseUnits(amount, c.decimals) }));
}

function parseDuration(s: string): number {
  const m = /^(\d+)(s|m|h|d)?$/.exec(s);
  if (!m) fail(`Thời hạn không hợp lệ: ${s} (vd 30s, 10m, 2h)`);
  return Number(m![1]) * { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[(m![2] ?? 's') as 's'];
}

/* ═══════════════════════════════════════════════════════════════════════════
   CÁC LỆNH
   ═══════════════════════════════════════════════════════════════════════════ */
const commands: Record<string, () => Promise<void>> = {
  async help() {
    console.log(`
Mạng thanh toán liên ngân hàng xuyên biên giới — CLI

DỰNG MẠNG
  testnet [--dir testnet] [--password <mk>] [--force] [--no-demo]
                                   Sinh khoá ngẫu nhiên, genesis.json, cấu hình 4 validator + 1 node quan sát
  keygen --out <file> [--encrypt --password <mk>]

GIAO DỊCH (ký tại máy; --from <mã ví> đọc khoá trong <dir>/wallets/, node-<id> đọc khoá node)
  mint        --from cb-vn --to bank-vn --amount 1000000000 [--currency VND] [--ref "..."]
  burn        --from cb-vn --amount 500000 [--currency VND]
  transfer    --from bank-vn --to bank-th --currency VND --amount 100000000 [--payment-id ID] [--ref "..."]
  swap-offer  --from bank-vn --to bank-th --give 100000000:VND --receive 130000:THB [--expires 10m]
  swap-accept --from bank-th --offer <mã lệnh chào>
  swap-cancel --from bank-vn --offer <mã lệnh chào>
  gov-propose --from node-vn --action freeze --member bank-th --reason "..."
              (action: freeze | unfreeze | add-member | add-currency | add-validator |
                       remove-validator | add-observer | remove-observer)
  gov-approve --from node-th --proposal <mã đề xuất>

TRA CỨU
  status | network | watch | consensus | verify
  members | balances | currencies | offers | proposals
  blocks [--limit 10] | block <số|latest> | tx <hash> | history <mã|địa chỉ>
  payment <mã người gửi> <paymentId>
  tamper <số block>                (demo: sửa trộm dữ liệu trên node, sau đó chạy verify)
  scenario                         (chạy trọn kịch bản demo trên mạng đang chạy)

TUỲ CHỌN CHUNG
  --node <url>    node để gọi (mặc định http://127.0.0.1:4001 hoặc biến NODE_URL)
  --dir <thư mục> thư mục testnet (mặc định ./testnet)
  --password <mk> mật khẩu ví (hoặc biến WALLET_PASSWORD; không có thì hỏi)
  --token <tk>    token API nếu node bật xác thực
  --no-wait       gửi xong không chờ chốt
`);
  },

  async testnet() {
    const password = flag('password') ?? process.env.WALLET_PASSWORD ?? 'demo-password';
    const r = generateTestnet({ dir: DIR, password, force: !!flags.force, enableDemo: !flags['no-demo'] });
    console.log(`✔ Đã tạo mạng ${r.chainId} trong ${r.dir}\n`);
    for (const n of r.nodes) console.log(`  node ${n.id.padEnd(8)} ${n.role.padEnd(10)} http://127.0.0.1:${n.port}`);
    console.log('\n  Ví tổ chức (mã hoá bằng mật khẩu):');
    for (const w of r.wallets) console.log(`  ${w.id.padEnd(8)} ${w.address}`);
    if (!flag('password') && !process.env.WALLET_PASSWORD)
      console.log(`\n  ⚠ Mật khẩu ví mặc định là "demo-password" — chỉ dùng để thử. Mạng thật: --password <mật khẩu mạnh>`);
    console.log(`\n  Bước tiếp:  npm run start:all     rồi mở http://127.0.0.1:4001/ui/`);
  },

  async keygen() {
    const out = need('out');
    if (existsSync(out)) fail(`${out} đã tồn tại`);
    const kp = generateKeyPair();
    if (flags.encrypt) saveKeyFile(out, encryptKey(kp, need('password'), flag('label')));
    else saveKeyFile(out, plainKeyFile(kp, flag('label')));
    console.log(`✔ Đã tạo ${out}\n  địa chỉ:        ${kp.address}\n  khoá công khai: ${kp.publicKey}`);
  },

  async status() {
    const s = await api('/status');
    console.log(JSON.stringify(s, null, 2));
  },

  async network() {
    const n = await api<{ nodes: { id: string; online: boolean; height: number | null; latestHash: string | null }[] }>('/network');
    for (const x of n.nodes) console.log(`  ${x.id.padEnd(8)} ${x.online ? '● online ' : '○ offline'}  chiều cao ${x.height ?? '-'}  ${x.latestHash?.slice(0, 16) ?? ''}`);
  },

  async watch() {
    for (;;) {
      const [n, c, b] = await Promise.all([api('/network'), api('/consensus'), api('/blocks?limit=6')]);
      const lines = [`Theo dõi mạng qua ${NODE} — ${new Date().toLocaleTimeString()}   (Ctrl+C để thoát)`, ''];
      lines.push('NODE      TRẠNG THÁI  CHIỀU CAO  HASH MỚI NHẤT');
      for (const x of n.nodes) lines.push(`${x.id.padEnd(9)} ${x.online ? '● online ' : '○ offline'}   ${String(x.height ?? '-').padEnd(9)}  ${x.latestHash?.slice(0, 16) ?? ''}`);
      lines.push('', `ĐỒNG THUẬN  block #${c.height} · vòng ${c.round} · bước ${c.step} · leader ${c.leader} · cần ${c.quorum}/${c.validatorCount} phiếu`);
      lines.push(`  prevote:   ${c.prevotes.map((v: any) => `${v.validator}→${v.blockHash}`).join('  ') || '-'}`);
      lines.push(`  precommit: ${c.precommits.map((v: any) => `${v.validator}→${v.blockHash}`).join('  ') || '-'}`);
      lines.push('', 'BLOCK GẦN ĐÂY');
      for (const x of b.blocks) lines.push(`  #${String(x.height).padEnd(5)} ${x.hash.slice(0, 16)}  ${String(x.txCount).padStart(3)} gd  leader ${x.proposer.padEnd(8)} vòng ${x.round}  ${x.commitVotes} phiếu`);
      lines.push('', 'NHẬT KÝ');
      for (const e of c.history.slice(-8)) lines.push(`  ${e.event.padEnd(16)} ${e.message}`);
      console.clear();
      console.log(lines.join('\n'));
      await new Promise((r) => setTimeout(r, 1000));
    }
  },

  async consensus() {
    const c = await api('/consensus');
    console.log(`Block #${c.height} vòng ${c.round} — bước ${c.step}, leader ${c.leader}, cần ${c.quorum}/${c.validatorCount} phiếu, khoá vòng ${c.lockedRound}\n`);
    for (const e of c.history) console.log(`  [#${e.height}/v${e.round}] ${e.event.padEnd(16)} ${e.message}`);
  },

  async verify() {
    const r = await api<{ valid: boolean; error?: string; checkedBlocks: number }>('/verify');
    if (r.valid) console.log(`✔ Chuỗi HỢP LỆ — đã phát lại và kiểm tra ${r.checkedBlocks} block từ genesis`);
    else console.log(`✖ PHÁT HIỆN DỮ LIỆU BỊ SỬA: ${r.error}`);
  },

  async members() {
    for (const m of await members()) console.log(`  ${m.id.padEnd(9)} ${m.role.padEnd(13)} ${m.country}  ${m.address}  ${m.frozen ? '❄ ĐÓNG BĂNG ' : ''}${m.name}`);
  },

  async balances() {
    const list = (await api<{ members: (Member & { balances: Record<string, string> })[] }>('/members')).members;
    for (const m of list) {
      const parts = await Promise.all(Object.entries(m.balances).map(([c, a]) => fmt(a, c)));
      console.log(`  ${m.id.padEnd(9)} ${parts.join('  ·  ') || '—'}`);
    }
  },

  async currencies() {
    for (const c of (await api<{ currencies: (Currency & { escrowed: string })[] }>('/currencies')).currencies)
      console.log(`  ${c.code.padEnd(5)} phát hành bởi ${(await labelOf(c.issuer)).padEnd(7)} tổng cung ${await fmt(c.totalSupply, c.code)}  (đang khoá trong lệnh chào: ${await fmt(c.escrowed, c.code)})`);
  },

  async offers() {
    const list = (await api('/offers')).offers;
    if (!list.length) console.log('  (không có lệnh chào nào đang mở)');
    for (const o of list)
      console.log(`  ${o.id.slice(0, 16)}…  ${await labelOf(o.maker)} trả ${await fmt(o.give.amount, o.give.currency)} ⇄ nhận ${await fmt(o.receive.amount, o.receive.currency)} từ ${await labelOf(o.counterparty)}  (hết hạn ${new Date(o.expiresAt).toLocaleString()})\n    mã đầy đủ: ${o.id}`);
  },

  async proposals() {
    const r = await api('/proposals');
    if (!r.proposals.length) console.log('  (không có đề xuất quản trị nào đang chờ)');
    for (const p of r.proposals) console.log(`  ${p.id}\n    ${JSON.stringify(p.action)}\n    đã đồng ý: ${p.approvals.join(', ')} (${p.approvals.length}/${r.quorum})`);
  },

  async blocks() {
    const r = await api(`/blocks?limit=${flag('limit') ?? 10}`);
    for (const b of r.blocks)
      console.log(`  #${String(b.height).padEnd(5)} ${b.hash.slice(0, 20)}…  ${String(b.txCount).padStart(3)} giao dịch  leader ${b.proposer.padEnd(8)} vòng ${b.round}  ${b.commitVotes} phiếu precommit  ${new Date(b.timestamp).toLocaleTimeString()}`);
  },

  async block() {
    const b = await api(`/blocks/${positional[1] ?? 'latest'}`);
    if (b.error) fail(b.error);
    console.log(JSON.stringify(b, null, 2));
  },

  async tx() {
    const r = await api(`/txs/${positional[1] ?? fail('Cần hash giao dịch')}`);
    console.log(JSON.stringify(r, null, 2));
  },

  async payment() {
    const from = await addressOf(positional[1] ?? fail('Cần mã người gửi'));
    const r = await api(`/payments/${from}/${encodeURIComponent(positional[2] ?? fail('Cần paymentId'))}`);
    console.log(JSON.stringify(r, null, 2));
  },

  async history() {
    const address = await addressOf(positional[1] ?? fail('Cần mã thành viên hoặc địa chỉ'));
    const r = await api(`/txs?address=${address}&limit=${flag('limit') ?? 30}`);
    for (const f of r.txs) {
      const t = f.tx as Transaction;
      let what = '';
      if (t.type === 'transfer') what = `${await labelOf(t.from)} → ${await labelOf(t.payload.to)}  ${await fmt(t.payload.amount, t.payload.currency)}  [${t.payload.paymentId}]`;
      else if (t.type === 'mint') what = `phát hành ${await fmt(t.payload.amount, t.payload.currency)} cho ${await labelOf(t.payload.to)}`;
      else if (t.type === 'burn') what = `thu hồi ${await fmt(t.payload.amount, t.payload.currency)}`;
      else if (t.type === 'swap_offer') what = `chào đổi ${await fmt(t.payload.give.amount, t.payload.give.currency)} ⇄ ${await fmt(t.payload.receive.amount, t.payload.receive.currency)} với ${await labelOf(t.payload.counterparty)}`;
      else what = `${t.type} bởi ${await labelOf(t.from)}`;
      console.log(`  #${String(f.height).padEnd(5)} ${t.type.padEnd(12)} ${what}`);
    }
  },

  async mint() {
    const c = await currency(flag('currency') ?? (await defaultCurrencyOfIssuer()));
    await send('mint', { to: await addressOf(need('to')), currency: c.code, amount: parseUnits(need('amount'), c.decimals), reference: flag('ref') ?? '' });
  },

  async burn() {
    const c = await currency(flag('currency') ?? (await defaultCurrencyOfIssuer()));
    await send('burn', { currency: c.code, amount: parseUnits(need('amount'), c.decimals), reference: flag('ref') ?? '' });
  },

  async transfer() {
    const c = await currency(need('currency'));
    const paymentId = flag('payment-id') ?? `PAY-${Date.now().toString(36).toUpperCase()}`;
    await send('transfer', { to: await addressOf(need('to')), currency: c.code, amount: parseUnits(need('amount'), c.decimals), paymentId, reference: flag('ref') ?? '' });
    console.log(`  paymentId: ${paymentId}`);
  },

  async 'swap-offer'() {
    const tx = await send('swap_offer', {
      counterparty: await addressOf(need('to')),
      give: await parseLeg(need('give')),
      receive: await parseLeg(need('receive')),
      expiresAt: Date.now() + parseDuration(flag('expires') ?? '10m'),
    });
    console.log(`  Mã lệnh chào: ${tx.hash}\n  Đối tác chấp nhận bằng: npm run cli -- swap-accept --from ${need('to')} --offer ${tx.hash}`);
  },

  async 'swap-accept'() {
    await send('swap_accept', { offerId: need('offer') });
  },

  async 'swap-cancel'() {
    await send('swap_cancel', { offerId: need('offer') });
  },

  async 'gov-propose'() {
    const tx = await send('gov_propose', { action: await buildGovAction(need('action')) });
    console.log(`  Mã đề xuất: ${tx.hash}\n  Validator khác đồng ý bằng: npm run cli -- gov-approve --from node-<id> --proposal ${tx.hash}`);
  },

  async 'gov-approve'() {
    await send('gov_approve', { proposalId: need('proposal') });
  },

  async tamper() {
    const r = await api(`/demo/tamper/${positional[1] ?? fail('Cần số block')}`, { method: 'POST' });
    if (r.error) fail(`${r.error} (node có bật api.enableDemo không?)`);
    console.log(`⚠ ${r.note}`);
  },

  async scenario() {
    await runScenario();
  },
};

async function defaultCurrencyOfIssuer(): Promise<string> {
  const k = await signerKey();
  const c = (await currencies()).find((x) => x.issuer === k.address);
  if (!c) fail('Ví này không phát hành đồng tiền nào — thêm --currency');
  return c!.code;
}

async function buildGovAction(action: string): Promise<GovAction> {
  switch (action) {
    case 'freeze':
    case 'unfreeze':
      return { type: 'set_frozen', address: await addressOf(need('member')), frozen: action === 'freeze', reason: flag('reason') ?? '' };
    case 'add-member':
      return {
        type: 'add_member',
        member: { address: need('address'), id: need('id'), name: need('name'), role: (flag('role') ?? 'bank') as Member['role'], country: need('country') },
      };
    case 'add-currency':
      return { type: 'add_currency', currency: { code: need('code').toUpperCase(), name: need('name'), decimals: Number(need('decimals')), issuer: await addressOf(need('issuer')) } };
    case 'add-validator':
      return { type: 'add_validator', validator: { id: need('id'), name: need('name'), country: need('country'), publicKey: need('public-key'), url: flag('url') } };
    case 'remove-validator':
      return { type: 'remove_validator', id: need('id') };
    case 'add-observer':
      return { type: 'add_observer', observer: { id: need('id'), name: need('name'), publicKey: need('public-key') } };
    case 'remove-observer':
      return { type: 'remove_observer', id: need('id') };
    default:
      fail(`Không hỗ trợ action "${action}"`);
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   KỊCH BẢN DEMO TRÊN MẠNG THẬT (npm run cli -- scenario)
   ═══════════════════════════════════════════════════════════════════════════ */
async function runScenario() {
  const pw = flag('password') ?? process.env.WALLET_PASSWORD ?? 'demo-password';
  const w = (id: string) => {
    try {
      return loadKeyPair(join(DIR, 'wallets', `${id}.json`), pw);
    } catch (e) {
      fail(`${id}: ${(e as Error).message}`);
    }
  };
  const title = (s: string) => console.log(`\n━━━ ${s} ${'━'.repeat(Math.max(0, 70 - s.length))}`);
  const show = async (...ids: string[]) => {
    const list = (await api<{ members: (Member & { balances: Record<string, string> })[] }>('/members')).members;
    for (const id of ids) {
      const m = list.find((x) => x.id === id)!;
      console.log(`   ${id.padEnd(8)} ${(await Promise.all(Object.entries(m.balances).map(([c, a]) => fmt(a, c)))).join(' · ') || '—'}`);
    }
  };
  const cbVn = w('cb-vn');
  const cbTh = w('cb-th');
  const bankVn = w('bank-vn');
  const bankTh = w('bank-th');

  title('1. NHTW phát hành token (bảo chứng 1:1 bằng dự trữ đã nộp ngoài chuỗi)');
  await send('mint', { to: bankVn.address, currency: 'VND', amount: '5000000000', reference: 'bank-vn nộp 5 tỷ VND dự trữ' }, cbVn);
  await send('mint', { to: bankTh.address, currency: 'THB', amount: '1000000000', reference: 'bank-th nộp 10 triệu THB dự trữ' }, cbTh);
  await show('bank-vn', 'bank-th');

  title('2. Thanh toán xuyên biên giới — không cần tài khoản nostro');
  const pid = `INV-${Date.now().toString(36).toUpperCase()}`;
  await send('transfer', { to: bankTh.address, currency: 'VND', amount: '250000000', paymentId: pid, reference: 'Thanh toán hoá đơn xuất khẩu' }, bankVn);
  console.log(`   Gửi lại đúng lệnh ${pid} lần nữa (mô phỏng hệ thống lõi gửi trùng):`);
  const dup = createTransaction(
    { chainId: (await api('/status')).chainId, type: 'transfer', nonce: (await api(`/accounts/${bankVn.address}`)).nextNonce, payload: { to: bankTh.address, currency: 'VND', amount: '250000000', paymentId: pid, reference: '' } },
    bankVn,
  );
  const dupRes = await tryPost('/tx', dup);
  console.log(`   → ${dupRes.ok ? 'được nhận (SAI!)' : `bị từ chối: ${dupRes.error}`}`);
  await show('bank-vn', 'bank-th');

  title('3. Đổi ngoại tệ VND ⇄ THB bằng hoán đổi hai vế đồng thời (PvP)');
  const offer = await send(
    'swap_offer',
    { counterparty: bankTh.address, give: { currency: 'VND', amount: '1000000000' }, receive: { currency: 'THB', amount: '130000000' }, expiresAt: Date.now() + 600_000 },
    bankVn,
  );
  console.log('   bank-vn chào đổi 1 tỷ VND lấy 1.300.000 THB — 1 tỷ VND đã bị KHOÁ:');
  await show('bank-vn');
  await send('swap_accept', { offerId: offer.hash }, bankTh);
  console.log('   bank-th chấp nhận → hai vế chuyển trong CÙNG một giao dịch:');
  await show('bank-vn', 'bank-th');

  title('4. Hoán đổi thất bại thì KHÔNG vế nào chạy');
  const big = await send(
    'swap_offer',
    { counterparty: bankTh.address, give: { currency: 'VND', amount: '100000000' }, receive: { currency: 'THB', amount: '999999999999' }, expiresAt: Date.now() + 600_000 },
    bankVn,
  );
  const status = await api('/status');
  const bad = createTransaction({ chainId: status.chainId, type: 'swap_accept', nonce: (await api(`/accounts/${bankTh.address}`)).nextNonce, payload: { offerId: big.hash } }, bankTh);
  const badRes = await tryPost('/tx', bad);
  console.log(`   bank-th chấp nhận khi không đủ THB → ${badRes.ok ? 'được nhận (SAI!)' : `bị từ chối: ${badRes.error}`}`);
  await send('swap_cancel', { offerId: big.hash }, bankVn);
  console.log('   bank-vn huỷ lệnh chào → tiền đã khoá được hoàn lại:');
  await show('bank-vn', 'bank-th');

  title('5. Kiểm toán: phát lại toàn chuỗi');
  await commands.verify();
  await commands.currencies();
  console.log('\nXem thêm: npm run cli -- watch  ·  giao diện web: ' + NODE + '/ui/');
}

/* ── Chạy ───────────────────────────────────────────────────────────────── */
const run = commands[cmd];
if (!run) fail(`Không có lệnh "${cmd}". Xem: npm run cli -- help`);
run().catch((e) => fail((e as Error).message));
