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

   👉 Đọc theo thứ tự: bảng `commands` (mỗi lệnh một hàm) → `send` (ký và gửi)
      → `signerKey` (lấy khoá) → `runScenario` (kịch bản demo, cuối file).

   Chạy `npm run cli -- help` để xem hướng dẫn.
   ═══════════════════════════════════════════════════════════════════════════ */
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { generateTestnet } from '../config/testnet.js';
import { formatUnits, parseUnits } from '../ledger/amount.js';
import { generateKeyPair, type KeyPair } from '../ledger/keys.js';
import { encryptKey, loadKeyPair, plainKeyFile, readKeyFile, saveKeyFile } from '../ledger/keystore.js';
import { createTransaction } from '../ledger/transaction.js';
import type { Currency, GovAction, Leg, Member, Transaction, TxPayloadMap, TxType } from '../types.js';

/* ── Đọc tham số dòng lệnh ──────────────────────────────────────────────── */
interface ParsedArguments {
  /** Các từ không thuộc cờ nào; từ đầu tiên là tên lệnh */
  positional: string[];
  /** Các cờ --ten; cờ không có giá trị đi kèm thì bằng true */
  flags: Record<string, string | true>;
}

/**
 * Ví dụ:  transfer --to bank-th --amount 500 --no-wait
 *   → positional = ['transfer']
 *     flags      = { to: 'bank-th', amount: '500', 'no-wait': true }
 */
function parseArguments(args: string[]): ParsedArguments {
  const positional: string[] = [];
  const flags: Record<string, string | true> = {};
  for (let i = 0; i < args.length; i++) {
    const word = args[i];
    if (!word.startsWith('--')) {
      positional.push(word);
      continue;
    }
    const name = word.slice(2);
    const next = args[i + 1];
    if (next !== undefined && !next.startsWith('--')) {
      flags[name] = next;
      i++; // từ kế tiếp là giá trị của cờ này, không xét lại nữa
    } else {
      flags[name] = true;
    }
  }
  return { positional, flags };
}

// Hai từ đầu của process.argv là đường dẫn node và đường dẫn file này
const { positional, flags } = parseArguments(process.argv.slice(2));
const commandName = positional[0] ?? 'help';

/** Giá trị của cờ --name; không có, hoặc có mà thiếu giá trị, thì trả về undefined */
function flag(name: string): string | undefined {
  const value = flags[name];
  return typeof value === 'string' ? value : undefined;
}

/** Như flag(), nhưng thiếu thì báo lỗi và dừng */
function need(name: string): string {
  const value = flag(name);
  if (!value) fail(`Thiếu tham số --${name}`);
  return value;
}

/** Tham số không có cờ, đếm từ 1 (số 0 là tên lệnh): `tx abc` → needPositional(1, …) = 'abc' */
function needPositional(index: number, errorMessage: string): string {
  return positional[index] ?? fail(errorMessage);
}

// Thứ tự ưu tiên: cờ trên dòng lệnh → biến môi trường → mặc định
const NODE = (flag('node') ?? process.env.NODE_URL ?? 'http://127.0.0.1:4001').replace(/\/$/, '');
const TOKEN = flag('token') ?? process.env.API_TOKEN;
const DIR = resolve(flag('dir') ?? process.env.TESTNET_DIR ?? 'testnet');

/** In lỗi rồi thoát với mã 1. Kiểu `never` cho TypeScript biết hàm này không quay lại. */
function fail(message: string): never {
  console.error(`✖ ${message}`);
  process.exit(1);
}

function sleep(ms: number): Promise<void> {
  return new Promise((wake) => setTimeout(wake, ms));
}

/* ── Gọi API ────────────────────────────────────────────────────────────── */
function requestHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (TOKEN) headers.authorization = `Bearer ${TOKEN}`;
  return headers;
}

/** Gọi node và trả về JSON; node báo lỗi hoặc không kết nối được thì dừng chương trình */
async function api<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(NODE + path, {
      ...options,
      headers: requestHeaders(),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    fail(`Không kết nối được node ${NODE}. Node đã chạy chưa? (npm run start:all)`);
  }
  // Node trả về thứ không phải JSON thì coi như object rỗng, dòng dưới sẽ báo lỗi theo mã HTTP
  const body: any = await response.json().catch(() => ({}));
  // 404 = "chưa tìm thấy", không phải sự cố → để nơi gọi tự xử lý
  if (!response.ok && response.status !== 404) fail(body.error ?? `HTTP ${response.status}`);
  return body;
}

/** Gửi giao dịch nhưng KHÔNG thoát khi bị từ chối (dùng trong kịch bản minh hoạ lỗi) */
async function tryPost(path: string, content: unknown): Promise<{ ok?: boolean; error?: string }> {
  const response = await fetch(NODE + path, {
    method: 'POST',
    headers: requestHeaders(),
    body: JSON.stringify(content),
  });
  const body: any = await response.json().catch(() => ({}));
  return body;
}

/* ── Tra thành viên và đồng tiền ────────────────────────────────────────── */
// Nhớ lại kết quả: in một bảng phải tra tên và số chữ số lẻ rất nhiều lần
let membersCache: Member[] | undefined;
let currenciesCache: Currency[] | undefined;

async function getMembers(): Promise<Member[]> {
  if (!membersCache) membersCache = (await api<{ members: Member[] }>('/members')).members;
  return membersCache;
}

async function getCurrencies(): Promise<Currency[]> {
  if (!currenciesCache) currenciesCache = (await api<{ currencies: Currency[] }>('/currencies')).currencies;
  return currenciesCache;
}

type MemberWithBalances = Member & { balances: Record<string, string> };

/** Luôn hỏi lại node, vì số dư thay đổi sau mỗi giao dịch */
async function fetchMembersWithBalances(): Promise<MemberWithBalances[]> {
  const response = await api<{ members: MemberWithBalances[] }>('/members');
  return response.members;
}

async function getCurrency(code: string): Promise<Currency> {
  const currencies = await getCurrencies();
  const found = currencies.find((currency) => currency.code === code.toUpperCase());
  if (!found) fail(`Đồng tiền ${code} chưa có trên mạng`);
  return found;
}

/** Mã thành viên (bank-th) hoặc địa chỉ 0x… → địa chỉ */
async function addressOf(idOrAddress: string): Promise<string> {
  if (/^0x[0-9a-f]{40}$/.test(idOrAddress)) return idOrAddress;
  const members = await getMembers();
  const found = members.find((member) => member.id === idOrAddress);
  if (!found) fail(`Không có thành viên "${idOrAddress}". Xem: npm run cli -- members`);
  return found.address;
}

/** Địa chỉ 0x… → mã thành viên cho dễ đọc; không phải thành viên (vd. validator) thì rút gọn địa chỉ */
async function labelOf(address: string): Promise<string> {
  const members = await getMembers();
  const found = members.find((member) => member.address === address);
  return found?.id ?? `${address.slice(0, 10)}…`;
}

/** Sổ cái lưu theo đơn vị nhỏ nhất; ở đây đổi sang dạng người đọc, kèm mã tiền */
async function formatAmount(amount: string, code: string): Promise<string> {
  const currencies = await getCurrencies();
  const found = currencies.find((currency) => currency.code === code);
  return `${formatUnits(amount, found?.decimals ?? 0)} ${code}`;
}

/** Số dư nhiều đồng tiền của một thành viên → mỗi đồng tiền một chuỗi */
function formatBalances(balances: Record<string, string>): Promise<string[]> {
  return Promise.all(Object.entries(balances).map(([code, amount]) => formatAmount(amount, code)));
}

/* ── Khoá và mật khẩu ───────────────────────────────────────────────────── */
// Ở chế độ raw, hai phím này đến dưới dạng ký tự điều khiển
const KEY_CTRL_C = '\u0003';
const KEY_BACKSPACE = '\u007f';

/** Hỏi mật khẩu mà không hiện ra màn hình: bật chế độ raw để terminal không tự in, tự đọc từng phím */
async function promptHidden(question: string): Promise<string> {
  const stdin = process.stdin;
  if (!stdin.isTTY) fail('Cần mật khẩu ví: thêm --password hoặc đặt biến WALLET_PASSWORD');
  process.stdout.write(question);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding('utf8');
  return new Promise((done) => {
    let password = '';
    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          process.stdout.write('\n');
          return done(password);
        }
        // Chế độ raw làm Ctrl+C mất tác dụng nên phải tự thoát
        if (char === KEY_CTRL_C) process.exit(130);
        if (char === KEY_BACKSPACE) password = password.slice(0, -1);
        else password += char;
      }
    };
    stdin.on('data', onData);
  });
}

/** --from bank-vn → testnet/wallets/bank-vn.json · --from node-vn → testnet/nodes/vn/node-key.json · --key <file> */
function signerKeyPath(): string {
  const from = flag('from');
  let path = flag('key');
  if (!path && from) {
    if (from.startsWith('node-')) {
      const nodeId = from.slice('node-'.length);
      path = join(DIR, 'nodes', nodeId, 'node-key.json');
    } else {
      path = join(DIR, 'wallets', `${from}.json`);
    }
  }
  if (!path) fail('Cần --from <mã ví> (vd. bank-vn, cb-vn, node-vn) hoặc --key <file khoá>');
  if (!existsSync(path)) fail(`Không thấy file khoá ${path}`);
  return path;
}

/** Đọc khoá của người ký. File khoá node không mã hoá; ví tổ chức phải có mật khẩu mới mở được. */
async function signerKey(): Promise<KeyPair> {
  const path = signerKeyPath();
  const keyFile = readKeyFile(path);
  if (keyFile.kind === 'plain') return loadKeyPair(path);

  let password = flag('password') ?? process.env.WALLET_PASSWORD;
  if (password === undefined) password = await promptHidden(`Mật khẩu ví ${keyFile.label ?? path}: `);
  try {
    return loadKeyPair(path, password);
  } catch (error) {
    fail((error as Error).message);
  }
}

/** Cho testnet và scenario: mạng thử thì dùng sẵn mật khẩu mẫu, khỏi phải gõ */
function demoPassword(): string {
  return flag('password') ?? process.env.WALLET_PASSWORD ?? 'demo-password';
}

/* ── Ký, gửi và chờ kết quả ─────────────────────────────────────────────── */
/**
 * Mọi lệnh giao dịch đều đi qua hàm này.
 * Không truyền `signer` thì lấy khoá theo --from / --key.
 * `K` là loại giao dịch: nhờ nó TypeScript báo lỗi nếu payload không khớp với type.
 */
async function send<K extends TxType>(type: K, payload: TxPayloadMap[K], signer?: KeyPair): Promise<Transaction> {
  // ① Lấy khoá — khoá bí mật chỉ nằm trong bộ nhớ máy này
  const key = signer ?? (await signerKey());

  // ② Hỏi node chainId (chống đem giao dịch sang mạng khác) và nonce (chống gửi lại)
  const status = await api<{ chainId: string }>('/status');
  const account = await api<{ nextNonce: number }>(`/accounts/${key.address}`);

  // ③ Tạo và ký tại máy
  const tx = createTransaction({ chainId: status.chainId, type, nonce: account.nextNonce, payload }, key);

  // ④ Gửi đi — trong tx chỉ có nội dung, chữ ký và khoá CÔNG KHAI
  const result = await api<{ ok: boolean; error?: string }>('/tx', { method: 'POST', body: JSON.stringify(tx) });
  if (!result.ok) fail(`Node từ chối: ${result.error}`);
  console.log(`→ Đã ký và gửi ${type} ${tx.hash.slice(0, 16)}… (nonce ${tx.nonce})`);

  // ⑤ Chờ chốt — node nhận mới chỉ là vào hàng chờ, nằm trong block rồi mới có hiệu lực
  if (!flags['no-wait']) await waitForCommit(tx);
  return tx;
}

/** Hỏi node mỗi 0,4 giây cho tới khi giao dịch được chốt, bị loại, hoặc quá 30 giây */
async function waitForCommit(tx: Transaction): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < 30_000) {
    await sleep(400);
    const result = await api<{ status: string; height?: number; reason?: string }>(`/txs/${tx.hash}`);
    if (result.status === 'committed') {
      const seconds = ((Date.now() - start) / 1000).toFixed(1);
      console.log(`✔ Đã chốt trong block #${result.height} (${seconds} giây sau khi gửi)`);
      return;
    }
    if (result.status === 'rejected') fail(`Bị loại: ${result.reason}`);
  }
  console.log('… chưa thấy chốt sau 30 giây (mạng có đủ 3/4 node không?)');
}

/* ── Đọc các giá trị có định dạng riêng ─────────────────────────────────── */
/** Một vế hoán đổi: "130000:THB" → { currency: 'THB', amount: '13000000' } (THB có 2 chữ số lẻ) */
async function parseLeg(text: string): Promise<Leg> {
  const [amount, code] = text.split(':');
  if (!amount || !code) fail(`Vế hoán đổi phải có dạng <số tiền>:<mã tiền>, vd 100000000:VND`);
  const currency = await getCurrency(code);
  return { currency: currency.code, amount: parseUnits(amount, currency.decimals) };
}

/** Thời hạn → mili giây: "30s" → 30000, "10m" → 600000; không ghi đơn vị thì hiểu là giây */
function parseDuration(text: string): number {
  const match = /^(\d+)(s|m|h|d)?$/.exec(text);
  if (!match) fail(`Thời hạn không hợp lệ: ${text} (vd 30s, 10m, 2h)`);
  const count = Number(match[1]);
  const unit = match[2] ?? 's';
  const msPerUnit: Record<string, number> = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
  return count * msPerUnit[unit];
}

/* ── Trình bày kết quả ──────────────────────────────────────────────────── */
function printJson(value: unknown): void {
  console.log(JSON.stringify(value, null, 2));
}

interface NodeRow {
  id: string;
  online: boolean;
  /** null khi không liên lạc được với node đó */
  height: number | null;
  latestHash: string | null;
}

// Hai nhãn dài bằng nhau để các cột phía sau thẳng hàng
function onlineLabel(node: NodeRow): string {
  return node.online ? '● online ' : '○ offline';
}

function formatVotes(votes: { validator: string; blockHash: string }[]): string {
  return votes.map((vote) => `${vote.validator}→${vote.blockHash}`).join('  ') || '-';
}

/** Nội dung một lần vẽ màn hình của lệnh watch */
function buildWatchScreen(network: any, consensus: any, recent: any): string {
  const now = new Date().toLocaleTimeString();
  const lines = [`Theo dõi mạng qua ${NODE} — ${now}   (Ctrl+C để thoát)`, ''];

  lines.push('NODE      TRẠNG THÁI  CHIỀU CAO  HASH MỚI NHẤT');
  for (const node of network.nodes) {
    const id = node.id.padEnd(9);
    const nodeHeight = String(node.height ?? '-').padEnd(9);
    const hash = node.latestHash?.slice(0, 16) ?? '';
    lines.push(`${id} ${onlineLabel(node)}   ${nodeHeight}  ${hash}`);
  }

  const { height, round, step, leader, quorum, validatorCount } = consensus;
  const votesNeeded = `cần ${quorum}/${validatorCount} phiếu`;
  lines.push('', `ĐỒNG THUẬN  block #${height} · vòng ${round} · bước ${step} · leader ${leader} · ${votesNeeded}`);
  lines.push(`  prevote:   ${formatVotes(consensus.prevotes)}`);
  lines.push(`  precommit: ${formatVotes(consensus.precommits)}`);

  lines.push('', 'BLOCK GẦN ĐÂY');
  for (const block of recent.blocks) {
    const blockHeight = String(block.height).padEnd(5);
    const hash = block.hash.slice(0, 16);
    const txCount = String(block.txCount).padStart(3);
    const proposer = block.proposer.padEnd(8);
    lines.push(`  #${blockHeight} ${hash}  ${txCount} gd  leader ${proposer} vòng ${block.round}  ${block.commitVotes} phiếu`);
  }

  lines.push('', 'NHẬT KÝ');
  for (const entry of consensus.history.slice(-8)) lines.push(`  ${entry.event.padEnd(16)} ${entry.message}`);
  return lines.join('\n');
}

/** Một câu mô tả giao dịch cho lệnh history; mỗi loại có thông tin đáng xem khác nhau */
async function describeTransaction(tx: Transaction): Promise<string> {
  if (tx.type === 'transfer') {
    const sender = await labelOf(tx.from);
    const receiver = await labelOf(tx.payload.to);
    const amount = await formatAmount(tx.payload.amount, tx.payload.currency);
    return `${sender} → ${receiver}  ${amount}  [${tx.payload.paymentId}]`;
  }
  if (tx.type === 'mint') {
    const amount = await formatAmount(tx.payload.amount, tx.payload.currency);
    const receiver = await labelOf(tx.payload.to);
    return `phát hành ${amount} cho ${receiver}`;
  }
  if (tx.type === 'burn') {
    const amount = await formatAmount(tx.payload.amount, tx.payload.currency);
    return `thu hồi ${amount}`;
  }
  if (tx.type === 'swap_offer') {
    const { give, receive } = tx.payload;
    const giveAmount = await formatAmount(give.amount, give.currency);
    const receiveAmount = await formatAmount(receive.amount, receive.currency);
    const counterparty = await labelOf(tx.payload.counterparty);
    return `chào đổi ${giveAmount} ⇄ ${receiveAmount} với ${counterparty}`;
  }
  // Các loại còn lại không mang số tiền nên chỉ cần biết ai gửi
  const sender = await labelOf(tx.from);
  return `${tx.type} bởi ${sender}`;
}

/* ═══════════════════════════════════════════════════════════════════════════
   CÁC LỆNH — tên lệnh người dùng gõ = tên hàm trong bảng này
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

  /* ── Dựng mạng ────────────────────────────────────────────────────────── */
  async testnet() {
    const network = generateTestnet({
      dir: DIR,
      password: demoPassword(),
      force: !!flags.force,
      enableDemo: !flags['no-demo'],
    });
    console.log(`✔ Đã tạo mạng ${network.chainId} trong ${network.dir}\n`);
    for (const node of network.nodes) {
      console.log(`  node ${node.id.padEnd(8)} ${node.role.padEnd(10)} http://127.0.0.1:${node.port}`);
    }
    console.log('\n  Ví tổ chức (mã hoá bằng mật khẩu):');
    for (const wallet of network.wallets) console.log(`  ${wallet.id.padEnd(8)} ${wallet.address}`);
    if (!flag('password') && !process.env.WALLET_PASSWORD) {
      console.log(`\n  ⚠ Mật khẩu ví mặc định là "demo-password" — chỉ dùng để thử. Mạng thật: --password <mật khẩu mạnh>`);
    }
    console.log(`\n  Bước tiếp:  npm run start:all     rồi mở http://127.0.0.1:4001/ui/`);
  },

  async keygen() {
    const outputPath = need('out');
    // Không ghi đè: mất file khoá cũ là mất luôn quyền dùng tài khoản đó
    if (existsSync(outputPath)) fail(`${outputPath} đã tồn tại`);
    const keyPair = generateKeyPair();
    if (flags.encrypt) saveKeyFile(outputPath, encryptKey(keyPair, need('password'), flag('label')));
    else saveKeyFile(outputPath, plainKeyFile(keyPair, flag('label')));
    console.log(`✔ Đã tạo ${outputPath}`);
    console.log(`  địa chỉ:        ${keyPair.address}`);
    console.log(`  khoá công khai: ${keyPair.publicKey}`);
  },

  /* ── Tra cứu mạng ─────────────────────────────────────────────────────── */
  async status() {
    printJson(await api('/status'));
  },

  async network() {
    const network = await api<{ nodes: NodeRow[] }>('/network');
    for (const node of network.nodes) {
      const id = node.id.padEnd(8);
      const height = node.height ?? '-';
      const hash = node.latestHash?.slice(0, 16) ?? '';
      console.log(`  ${id} ${onlineLabel(node)}  chiều cao ${height}  ${hash}`);
    }
  },

  async watch() {
    for (;;) {
      const [network, consensus, recent] = await Promise.all([
        api('/network'),
        api('/consensus'),
        api('/blocks?limit=6'),
      ]);
      // Dựng xong cả màn hình rồi mới xoá, để không bị nháy
      const screen = buildWatchScreen(network, consensus, recent);
      console.clear();
      console.log(screen);
      await sleep(1000);
    }
  },

  async consensus() {
    const state = await api('/consensus');
    const position = `Block #${state.height} vòng ${state.round} — bước ${state.step}`;
    const votesNeeded = `cần ${state.quorum}/${state.validatorCount} phiếu`;
    console.log(`${position}, leader ${state.leader}, ${votesNeeded}, khoá vòng ${state.lockedRound}\n`);
    for (const entry of state.history) {
      console.log(`  [#${entry.height}/v${entry.round}] ${entry.event.padEnd(16)} ${entry.message}`);
    }
  },

  async verify() {
    const result = await api<{ valid: boolean; error?: string; checkedBlocks: number }>('/verify');
    if (result.valid) {
      console.log(`✔ Chuỗi HỢP LỆ — đã phát lại và kiểm tra ${result.checkedBlocks} block từ genesis`);
    } else {
      console.log(`✖ PHÁT HIỆN DỮ LIỆU BỊ SỬA: ${result.error}`);
    }
  },

  /* ── Tra cứu sổ cái ───────────────────────────────────────────────────── */
  async members() {
    for (const member of await getMembers()) {
      const id = member.id.padEnd(9);
      const role = member.role.padEnd(13);
      const frozenMark = member.frozen ? '❄ ĐÓNG BĂNG ' : '';
      console.log(`  ${id} ${role} ${member.country}  ${member.address}  ${frozenMark}${member.name}`);
    }
  },

  async balances() {
    for (const member of await fetchMembersWithBalances()) {
      const amounts = await formatBalances(member.balances);
      console.log(`  ${member.id.padEnd(9)} ${amounts.join('  ·  ') || '—'}`);
    }
  },

  async currencies() {
    // Hỏi thẳng node, không dùng bản đã nhớ: tổng cung và số tiền đang khoá luôn thay đổi
    const response = await api<{ currencies: (Currency & { escrowed: string })[] }>('/currencies');
    for (const currency of response.currencies) {
      const code = currency.code.padEnd(5);
      const issuer = (await labelOf(currency.issuer)).padEnd(7);
      const supply = await formatAmount(currency.totalSupply, currency.code);
      const escrowed = await formatAmount(currency.escrowed, currency.code);
      console.log(`  ${code} phát hành bởi ${issuer} tổng cung ${supply}  (đang khoá trong lệnh chào: ${escrowed})`);
    }
  },

  async offers() {
    const offers = (await api('/offers')).offers;
    if (!offers.length) console.log('  (không có lệnh chào nào đang mở)');
    for (const offer of offers) {
      const shortId = `${offer.id.slice(0, 16)}…`;
      const maker = await labelOf(offer.maker);
      const give = await formatAmount(offer.give.amount, offer.give.currency);
      const receive = await formatAmount(offer.receive.amount, offer.receive.currency);
      const counterparty = await labelOf(offer.counterparty);
      const expiry = new Date(offer.expiresAt).toLocaleString();
      console.log(`  ${shortId}  ${maker} trả ${give} ⇄ nhận ${receive} từ ${counterparty}  (hết hạn ${expiry})`);
      console.log(`    mã đầy đủ: ${offer.id}`);
    }
  },

  async proposals() {
    const response = await api('/proposals');
    if (!response.proposals.length) console.log('  (không có đề xuất quản trị nào đang chờ)');
    for (const proposal of response.proposals) {
      const approvals = proposal.approvals;
      console.log(`  ${proposal.id}`);
      console.log(`    ${JSON.stringify(proposal.action)}`);
      console.log(`    đã đồng ý: ${approvals.join(', ')} (${approvals.length}/${response.quorum})`);
    }
  },

  /* ── Tra cứu block và giao dịch ───────────────────────────────────────── */
  async blocks() {
    const response = await api(`/blocks?limit=${flag('limit') ?? 10}`);
    for (const block of response.blocks) {
      const height = String(block.height).padEnd(5);
      const hash = `${block.hash.slice(0, 20)}…`;
      const txCount = String(block.txCount).padStart(3);
      const leader = `leader ${block.proposer.padEnd(8)} vòng ${block.round}`;
      const time = new Date(block.timestamp).toLocaleTimeString();
      console.log(`  #${height} ${hash}  ${txCount} giao dịch  ${leader}  ${block.commitVotes} phiếu precommit  ${time}`);
    }
  },

  async block() {
    const block = await api(`/blocks/${positional[1] ?? 'latest'}`);
    if (block.error) fail(block.error);
    printJson(block);
  },

  async tx() {
    const hash = needPositional(1, 'Cần hash giao dịch');
    printJson(await api(`/txs/${hash}`));
  },

  async payment() {
    const sender = await addressOf(needPositional(1, 'Cần mã người gửi'));
    const paymentId = needPositional(2, 'Cần paymentId');
    printJson(await api(`/payments/${sender}/${encodeURIComponent(paymentId)}`));
  },

  async history() {
    const address = await addressOf(needPositional(1, 'Cần mã thành viên hoặc địa chỉ'));
    const response = await api(`/txs?address=${address}&limit=${flag('limit') ?? 30}`);
    for (const entry of response.txs) {
      const tx: Transaction = entry.tx;
      const description = await describeTransaction(tx);
      console.log(`  #${String(entry.height).padEnd(5)} ${tx.type.padEnd(12)} ${description}`);
    }
  },

  /* ── Giao dịch ────────────────────────────────────────────────────────── */
  async mint() {
    // Phải biết đồng tiền trước thì mới đổi được --amount sang đơn vị nhỏ nhất
    const currency = await getCurrency(flag('currency') ?? (await defaultCurrencyOfIssuer()));
    const to = await addressOf(need('to'));
    const amount = parseUnits(need('amount'), currency.decimals);
    await send('mint', { to, currency: currency.code, amount, reference: flag('ref') ?? '' });
  },

  async burn() {
    const currency = await getCurrency(flag('currency') ?? (await defaultCurrencyOfIssuer()));
    const amount = parseUnits(need('amount'), currency.decimals);
    await send('burn', { currency: currency.code, amount, reference: flag('ref') ?? '' });
  },

  async transfer() {
    const currency = await getCurrency(need('currency'));
    // Không tự đặt mã lệnh thì sinh mã theo thời gian, để hai lần chuyển không trùng mã
    const paymentId = flag('payment-id') ?? `PAY-${Date.now().toString(36).toUpperCase()}`;
    const to = await addressOf(need('to'));
    const amount = parseUnits(need('amount'), currency.decimals);
    await send('transfer', { to, currency: currency.code, amount, paymentId, reference: flag('ref') ?? '' });
    console.log(`  paymentId: ${paymentId}`);
  },

  async 'swap-offer'() {
    const tx = await send('swap_offer', {
      counterparty: await addressOf(need('to')),
      give: await parseLeg(need('give')),
      receive: await parseLeg(need('receive')),
      expiresAt: Date.now() + parseDuration(flag('expires') ?? '10m'),
    });
    console.log(`  Mã lệnh chào: ${tx.hash}`);
    console.log(`  Đối tác chấp nhận bằng: npm run cli -- swap-accept --from ${need('to')} --offer ${tx.hash}`);
  },

  async 'swap-accept'() {
    await send('swap_accept', { offerId: need('offer') });
  },

  async 'swap-cancel'() {
    await send('swap_cancel', { offerId: need('offer') });
  },

  async 'gov-propose'() {
    const action = await buildGovAction(need('action'));
    const tx = await send('gov_propose', { action });
    console.log(`  Mã đề xuất: ${tx.hash}`);
    console.log(`  Validator khác đồng ý bằng: npm run cli -- gov-approve --from node-<id> --proposal ${tx.hash}`);
  },

  async 'gov-approve'() {
    await send('gov_approve', { proposalId: need('proposal') });
  },

  /* ── Demo ─────────────────────────────────────────────────────────────── */
  async tamper() {
    const height = needPositional(1, 'Cần số block');
    const result = await api(`/demo/tamper/${height}`, { method: 'POST' });
    if (result.error) fail(`${result.error} (node có bật api.enableDemo không?)`);
    console.log(`⚠ ${result.note}`);
  },

  async scenario() {
    await runScenario();
  },
};

/** Cho mint/burn: không ghi --currency thì lấy đồng tiền mà ví đang ký phát hành */
async function defaultCurrencyOfIssuer(): Promise<string> {
  const key = await signerKey();
  const currencies = await getCurrencies();
  const found = currencies.find((currency) => currency.issuer === key.address);
  if (!found) fail('Ví này không phát hành đồng tiền nào — thêm --currency');
  return found.code;
}

/** Đổi --action và các cờ đi kèm thành nội dung đề xuất quản trị */
async function buildGovAction(action: string): Promise<GovAction> {
  switch (action) {
    case 'freeze':
    case 'unfreeze': {
      const address = await addressOf(need('member'));
      return { type: 'set_frozen', address, frozen: action === 'freeze', reason: flag('reason') ?? '' };
    }
    case 'add-member': {
      const address = need('address');
      const id = need('id');
      const name = need('name');
      const role = (flag('role') ?? 'bank') as Member['role'];
      return { type: 'add_member', member: { address, id, name, role, country: need('country') } };
    }
    case 'add-currency': {
      const code = need('code').toUpperCase();
      const name = need('name');
      const decimals = Number(need('decimals'));
      const issuer = await addressOf(need('issuer'));
      return { type: 'add_currency', currency: { code, name, decimals, issuer } };
    }
    case 'add-validator': {
      const id = need('id');
      const name = need('name');
      const country = need('country');
      const publicKey = need('public-key');
      return { type: 'add_validator', validator: { id, name, country, publicKey, url: flag('url') } };
    }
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
   Số tiền ở đây viết thẳng theo đơn vị nhỏ nhất: THB có 2 chữ số lẻ nên
   '130000000' = 1.300.000 THB; VND không có chữ số lẻ.
   ═══════════════════════════════════════════════════════════════════════════ */
interface ScenarioWallets {
  cbVn: KeyPair;
  cbTh: KeyPair;
  bankVn: KeyPair;
  bankTh: KeyPair;
}

async function runScenario(): Promise<void> {
  const wallets: ScenarioWallets = {
    cbVn: loadScenarioWallet('cb-vn'),
    cbTh: loadScenarioWallet('cb-th'),
    bankVn: loadScenarioWallet('bank-vn'),
    bankTh: loadScenarioWallet('bank-th'),
  };
  await sceneMint(wallets);
  await scenePayment(wallets);
  await sceneSwap(wallets);
  await sceneFailedSwap(wallets);
  await sceneAudit();
}

async function sceneMint({ cbVn, cbTh, bankVn, bankTh }: ScenarioWallets): Promise<void> {
  printTitle('1. NHTW phát hành token (bảo chứng 1:1 bằng dự trữ đã nộp ngoài chuỗi)');
  await send(
    'mint',
    { to: bankVn.address, currency: 'VND', amount: '5000000000', reference: 'bank-vn nộp 5 tỷ VND dự trữ' },
    cbVn,
  );
  await send(
    'mint',
    { to: bankTh.address, currency: 'THB', amount: '1000000000', reference: 'bank-th nộp 10 triệu THB dự trữ' },
    cbTh,
  );
  await showBalances('bank-vn', 'bank-th');
}

async function scenePayment({ bankVn, bankTh }: ScenarioWallets): Promise<void> {
  printTitle('2. Thanh toán xuyên biên giới — không cần tài khoản nostro');
  const paymentId = `INV-${Date.now().toString(36).toUpperCase()}`;
  const payment = { to: bankTh.address, currency: 'VND', amount: '250000000', paymentId };
  await send('transfer', { ...payment, reference: 'Thanh toán hoá đơn xuất khẩu' }, bankVn);

  // Lần hai có nonce mới nên nonce không chặn được; chính paymentId trùng mới chặn trả tiền hai lần
  console.log(`   Gửi lại đúng lệnh ${paymentId} lần nữa (mô phỏng hệ thống lõi gửi trùng):`);
  const outcome = await sendExpectingRejection('transfer', { ...payment, reference: '' }, bankVn);
  console.log(`   → ${outcome}`);
  await showBalances('bank-vn', 'bank-th');
}

async function sceneSwap({ bankVn, bankTh }: ScenarioWallets): Promise<void> {
  printTitle('3. Đổi ngoại tệ VND ⇄ THB bằng hoán đổi hai vế đồng thời (PvP)');
  const offer = await send(
    'swap_offer',
    {
      counterparty: bankTh.address,
      give: { currency: 'VND', amount: '1000000000' },
      receive: { currency: 'THB', amount: '130000000' },
      expiresAt: Date.now() + 600_000,
    },
    bankVn,
  );
  console.log('   bank-vn chào đổi 1 tỷ VND lấy 1.300.000 THB — 1 tỷ VND đã bị KHOÁ:');
  await showBalances('bank-vn');
  await send('swap_accept', { offerId: offer.hash }, bankTh);
  console.log('   bank-th chấp nhận → hai vế chuyển trong CÙNG một giao dịch:');
  await showBalances('bank-vn', 'bank-th');
}

async function sceneFailedSwap({ bankVn, bankTh }: ScenarioWallets): Promise<void> {
  printTitle('4. Hoán đổi thất bại thì KHÔNG vế nào chạy');
  const offer = await send(
    'swap_offer',
    {
      counterparty: bankTh.address,
      give: { currency: 'VND', amount: '100000000' },
      receive: { currency: 'THB', amount: '999999999999' }, // cố ý đòi nhiều hơn số THB bank-th có
      expiresAt: Date.now() + 600_000,
    },
    bankVn,
  );
  const outcome = await sendExpectingRejection('swap_accept', { offerId: offer.hash }, bankTh);
  console.log(`   bank-th chấp nhận khi không đủ THB → ${outcome}`);
  await send('swap_cancel', { offerId: offer.hash }, bankVn);
  console.log('   bank-vn huỷ lệnh chào → tiền đã khoá được hoàn lại:');
  await showBalances('bank-vn', 'bank-th');
}

async function sceneAudit(): Promise<void> {
  printTitle('5. Kiểm toán: phát lại toàn chuỗi');
  await commands.verify();
  await commands.currencies();
  console.log('\nXem thêm: npm run cli -- watch  ·  giao diện web: ' + NODE + '/ui/');
}

/* ── Hàm dùng chung cho các cảnh ────────────────────────────────────────── */
function loadScenarioWallet(id: string): KeyPair {
  try {
    return loadKeyPair(join(DIR, 'wallets', `${id}.json`), demoPassword());
  } catch (error) {
    fail(`${id}: ${(error as Error).message}`);
  }
}

function printTitle(text: string): void {
  const line = '━'.repeat(Math.max(0, 70 - text.length));
  console.log(`\n━━━ ${text} ${line}`);
}

async function showBalances(...memberIds: string[]): Promise<void> {
  const members = await fetchMembersWithBalances();
  for (const id of memberIds) {
    const found = members.find((member) => member.id === id)!;
    const amounts = await formatBalances(found.balances);
    console.log(`   ${id.padEnd(8)} ${amounts.join(' · ') || '—'}`);
  }
}

/**
 * Gửi một giao dịch mà ta BIẾT TRƯỚC node phải từ chối, trả về câu mô tả kết quả.
 * Không dùng send() vì send() gặp lỗi là thoát, kịch bản sẽ dừng giữa chừng.
 */
async function sendExpectingRejection<K extends TxType>(type: K, payload: TxPayloadMap[K], key: KeyPair): Promise<string> {
  const status = await api<{ chainId: string }>('/status');
  const account = await api<{ nextNonce: number }>(`/accounts/${key.address}`);
  const tx = createTransaction({ chainId: status.chainId, type, nonce: account.nextNonce, payload }, key);
  const result = await tryPost('/tx', tx);
  return result.ok ? 'được nhận (SAI!)' : `bị từ chối: ${result.error}`;
}

/* ── Chạy ───────────────────────────────────────────────────────────────── */
const runCommand = commands[commandName];
if (!runCommand) fail(`Không có lệnh "${commandName}". Xem: npm run cli -- help`);
runCommand().catch((error) => fail((error as Error).message));
