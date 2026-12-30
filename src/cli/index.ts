/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 4 · GIAO DIỆN]  cli/index.ts — Ví dòng lệnh phía người dùng (CLI)
   ───────────────────────────────────────────────────────────────────────────
   • HÌNH DUNG NGOÀI ĐỜI:
                  Như phần mềm Internet Banking / máy trạm kế toán cài trên máy ngân hàng —
                  cắm file ví vào ký ngay tại máy rồi mới gửi lệnh đã ký lên mạng.
   • LÀM GÌ:      Là công cụ để người dùng gõ lệnh thực hiện mọi thao tác: phát hành tiền,
                  chuyển tiền, hoán đổi PvP, bỏ phiếu quản trị, xem số dư và chạy kịch bản demo.
   • TẠI SAO CẦN: Khoá bí mật của ngân hàng KHÔNG BAO GIỜ được gửi lên server node.
                  CLI chạy ngay trên máy người dùng: tự nhập mật khẩu mở ví, tự ký giao dịch
                  tại máy rồi mới gửi gói giao dịch đã ký lên node qua HTTP.

   • BỐ CỤC 8 PHẦN TRONG FILE:
     1. Đọc tham số dòng lệnh       5. Ký giao dịch & gửi lên node (quan trọng nhất)
     2. Gọi API của node            6. Các lệnh nghiệp vụ (mint, transfer, swap, gov...)
     3. Tra tên ví & định dạng tiền 7. Kịch bản demo tự động 5 màn (runScenario)
     4. Mở khoá ví để ký            8. Điều phối chọn lệnh chạy (runCommand)
   ═══════════════════════════════════════════════════════════════════════════ */
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { generateTestnet } from '../config/testnet.js';
import { formatUnits, parseUnits } from '../ledger/amount.js';
import { generateKeyPair, type KeyPair } from '../ledger/keys.js';
import { encryptKey, loadKeyPair, plainKeyFile, readKeyFile, saveKeyFile } from '../ledger/keystore.js';
import { createTransaction, type TxPayload } from '../ledger/transaction.js';
import type { Currency, GovAction, Leg, Member, Transaction, TxType } from '../types.js';

/* ═══════════════════════════════════════════════════════════════════════════
   1. ĐỌC THAM SỐ DÒNG LỆNH
   Ví dụ gõ:  transfer --to bank-th --amount 500 --no-wait
     words = ['transfer']
     flags = { to: 'bank-th', amount: '500', 'no-wait': true }
   ═══════════════════════════════════════════════════════════════════════════ */
const words: string[] = []; // các từ vị trí (words[0] là tên lệnh)
const flags: Record<string, string | true> = {}; // các cờ --tên (cờ bật/tắt không có giá trị thì bằng true)

const args = process.argv.slice(2); // bỏ 2 mục mặc định đầu tiên của Node.js
for (let i = 0; i < args.length; i++) {
  const word = args[i];
  const next = args[i + 1];
  if (!word.startsWith('--')) {
    words.push(word);
  } else if (next !== undefined && !next.startsWith('--')) {
    flags[word.slice(2)] = next; // bỏ dấu "--" ở đầu tên cờ
    i++; // bỏ qua từ kế tiếp vì đã lấy làm giá trị của cờ này
  } else {
    flags[word.slice(2)] = true;
  }
}

/** LÀM GÌ: Lấy giá trị của cờ `--name`, không có thì trả undefined */
function flag(name: string): string | undefined {
  const value = flags[name];
  if (typeof value === 'string') return value;
  return undefined;
}

/** LÀM GÌ: Lấy cờ bắt buộc `--name`, thiếu thì báo lỗi và dừng ngay */
function need(name: string): string {
  const value = flag(name);
  if (!value) fail(`Thiếu tham số --${name}`);
  return value;
}

/** LÀM GÌ: Lấy từ vị trí thứ `index` sau tên lệnh, thiếu thì báo lỗi và dừng */
function needWord(index: number, errorMessage: string): string {
  const word = words[index];
  if (!word) fail(errorMessage);
  return word;
}

/** LÀM GÌ: In thông báo lỗi rồi dừng chương trình ngay (mã thoát 1) */
function fail(message: string): never {
  console.error(`✖ ${message}`);
  process.exit(1);
}

// Thứ tự ưu tiên: cờ dòng lệnh → biến môi trường → mặc định
const NODE = (flag('node') ?? process.env.NODE_URL ?? 'http://127.0.0.1:4001').replace(/\/$/, ''); // bỏ dấu '/' thừa ở cuối
const TOKEN = flag('token') ?? process.env.API_TOKEN;
const DIR = resolve(flag('dir') ?? process.env.TESTNET_DIR ?? 'testnet');

/* ═══════════════════════════════════════════════════════════════════════════
   2. GỌI NODE
   ═══════════════════════════════════════════════════════════════════════════ */

/** LÀM GÌ: Tạo tiêu đề HTTP gửi kèm mỗi request (gắn thêm Bearer token nếu có `--token`) */
function requestHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (TOKEN) headers.authorization = `Bearer ${TOKEN}`;
  return headers;
}

/**
 * LÀM GÌ: Gọi HTTP lên node (quá 10 giây tự ngắt) rồi trả về JSON.
 * TẠI SAO CẦN: Gặp lỗi mạng hoặc HTTP thì dừng gọn; riêng 404 trả về để nơi gọi tự xử lý.
 */
async function api(path: string, method = 'GET', content?: unknown): Promise<any> {
  let response: Response;
  try {
    response = await fetch(NODE + path, {
      method: method,
      headers: requestHeaders(),
      body: content ? JSON.stringify(content) : undefined,
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    fail(`Không kết nối được node ${NODE}. Node đã chạy chưa? (npm run start:all)`);
  }

  const body = await readJson(response);
  if (!response.ok && response.status !== 404) fail(body.error ?? `HTTP ${response.status}`);
  return body;
}

/** LÀM GÌ: Đọc JSON từ câu trả lời của node; nếu không phải JSON thì trả `{}` để không bị crash */
async function readJson(response: Response): Promise<any> {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

/** LÀM GÌ: Chờ `ms` mili giây (dùng khi đợi chốt block hoặc vẽ lại màn hình `watch`) */
function sleep(ms: number): Promise<void> {
  return new Promise((wake) => setTimeout(wake, ms));
}

/* ═══════════════════════════════════════════════════════════════════════════
   3. TRA TÊN VÀ SỐ TIỀN
   ═══════════════════════════════════════════════════════════════════════════ */

// Hỏi node 1 lần rồi nhớ lại trong bộ nhớ tạm để khỏi gọi lặp khi in bảng
let savedMembers: Member[] | undefined;
let savedCurrencies: Currency[] | undefined;

/** LÀM GÌ: Lấy danh sách thành viên (có nhớ tạm để đỡ gọi node nhiều lần) */
async function getMembers(): Promise<Member[]> {
  if (!savedMembers) {
    const response = await api('/members');
    savedMembers = response.members as Member[];
  }
  return savedMembers;
}

/** LÀM GÌ: Lấy danh sách đồng tiền (có nhớ tạm) */
async function getCurrencies(): Promise<Currency[]> {
  if (!savedCurrencies) {
    const response = await api('/currencies');
    savedCurrencies = response.currencies as Currency[];
  }
  return savedCurrencies;
}

/** LÀM GÌ: Tìm 1 đồng tiền theo mã (không phân biệt hoa/thường), không thấy thì báo lỗi */
async function getCurrency(code: string): Promise<Currency> {
  const currencies = await getCurrencies();
  const found = currencies.find((currency) => currency.code === code.toUpperCase());
  if (!found) fail(`Đồng tiền ${code} chưa có trên mạng`);
  return found;
}

/**
 * LÀM GÌ: Đổi mã thành viên (`"bank-th"`) sang địa chỉ `0x...` (nếu đã là `0x...` thì giữ nguyên).
 * TẠI SAO CẦN: Giúp người dùng gõ tên ngắn thay vì phải copy địa chỉ dài 42 ký tự.
 */
async function addressOf(idOrAddress: string): Promise<string> {
  if (/^0x[0-9a-f]{40}$/.test(idOrAddress)) return idOrAddress;
  const members = await getMembers();
  const found = members.find((member) => member.id === idOrAddress);
  if (!found) fail(`Không có thành viên "${idOrAddress}". Xem: npm run cli -- members`);
  return found.address;
}

/** LÀM GÌ: Đổi ngược địa chỉ `0x...` về mã dễ đọc (`"bank-vn"`) để in bảng cho dễ nhìn */
async function labelOf(address: string): Promise<string> {
  const members = await getMembers();
  const found = members.find((member) => member.address === address);
  if (!found) return `${address.slice(0, 10)}…`;
  return found.id;
}

/** LÀM GÌ: Đổi số tiền trên sổ cái sang dạng dễ đọc kèm mã tiền (vd `"1,500.25 THB"`) */
async function formatAmount(amount: string, code: string): Promise<string> {
  const currencies = await getCurrencies();
  const found = currencies.find((currency) => currency.code === code);
  const decimals = found?.decimals ?? 0;
  return `${formatUnits(amount, decimals)} ${code}`;
}

/** LÀM GÌ: Đổi bảng số dư nhiều đồng tiền của 1 ví thành danh sách chuỗi dễ đọc */
async function formatBalances(balances: Record<string, string>): Promise<string[]> {
  const result: string[] = [];
  for (const code of Object.keys(balances)) {
    result.push(await formatAmount(balances[code], code));
  }
  return result;
}

/** LÀM GÌ: Đọc 1 vế hoán đổi dạng `"130000:THB"` thành `{ currency, amount }` theo đơn vị nhỏ nhất */
async function parseLeg(text: string): Promise<Leg> {
  const [amount, code] = text.split(':');
  if (!amount || !code) fail(`Vế hoán đổi phải có dạng <số tiền>:<mã tiền>, vd 100000000:VND`);
  const currency = await getCurrency(code);
  return { currency: currency.code, amount: parseUnits(amount, currency.decimals) };
}

/** LÀM GÌ: Đổi chuỗi thời hạn (`"30s"`, `"10m"`, `"2h"`, `"1d"`) sang mili giây để tính hạn lệnh PvP */
function parseDuration(text: string): number {
  const match = /^(\d+)(s|m|h|d)?$/.exec(text);
  if (!match) fail(`Thời hạn không hợp lệ: ${text} (vd 30s, 10m, 2h)`);
  const count = Number(match[1]);
  const unit = match[2] ?? 's';
  if (unit === 'm') return count * 60_000;
  if (unit === 'h') return count * 3_600_000;
  if (unit === 'd') return count * 86_400_000;
  return count * 1000;
}

/* ═══════════════════════════════════════════════════════════════════════════
   4. LẤY KHOÁ ĐỂ KÝ
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * LÀM GÌ: Hỏi mật khẩu ví trên terminal mà không hiện chữ ra màn hình.
 * TẠI SAO CẦN: Dùng luồng đầu ra "câm" để ẩn mật khẩu, tránh bị lộ khi gõ trên màn hình chiếu.
 */
async function promptHidden(question: string): Promise<string> {
  if (!process.stdin.isTTY) fail('Cần mật khẩu ví: thêm --password hoặc đặt biến WALLET_PASSWORD');
  process.stdout.write(question);

  const silent = new Writable({
    write(_chunk, _encoding, done) {
      done(); // nuốt ký tự, không in ra màn hình
    },
  });
  const terminal = createInterface({ input: process.stdin, output: silent, terminal: true });
  terminal.on('SIGINT', () => process.exit(130)); // bấm Ctrl+C thì thoát gọn

  try {
    const password = await terminal.question('');
    console.log('');
    return password;
  } catch {
    fail('Đã huỷ nhập mật khẩu');
  } finally {
    terminal.close();
  }
}

/**
 * LÀM GÌ: Tìm đường dẫn file khoá từ `--key` hoặc `--from` (`bank-vn` → `wallets/`, `node-vn` → `nodes/vn/node-key.json`).
 * TẠI SAO CẦN: Giúp người dùng chỉ cần gõ tên ngắn thay vì đường dẫn file đầy đủ.
 */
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

/**
 * LÀM GÌ: Nạp cặp khoá người ký (khoá node đọc thẳng; ví mã hoá thì hỏi mật khẩu rồi giải mã tại máy).
 * TẠI SAO CẦN: Toàn bộ việc mở khoá diễn ra tại máy người dùng, không gửi mật khẩu hay khoá riêng lên mạng.
 */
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

/** LÀM GÌ: Lấy mật khẩu mẫu cho lệnh `testnet` và `scenario` (mặc định `"demo-password"`) */
function demoPassword(): string {
  return flag('password') ?? process.env.WALLET_PASSWORD ?? 'demo-password';
}

/* ═══════════════════════════════════════════════════════════════════════════
   5. KÝ VÀ GỬI GIAO DỊCH
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * LÀM GÌ: Hỏi node `chainId` và `nextNonce`, rồi tạo và ký giao dịch ngay tại máy (chưa gửi).
 * TẠI SAO CẦN: Tách bước ký ra riêng để dùng chung cho cả lệnh gửi thật (`send`) lẫn lệnh thử lỗi (`sendExpectingRejection`).
 */
async function signTransaction(type: TxType, payload: TxPayload, key: KeyPair): Promise<Transaction> {
  const status = await api('/status');
  const account = await api(`/accounts/${key.address}`);
  return createTransaction({ chainId: status.chainId, type: type, nonce: account.nextNonce, payload: payload }, key);
}

/**
 * LÀM GÌ: Luồng chính cho mọi lệnh giao dịch — lấy khoá, ký tại máy, gửi `POST /tx` rồi chờ chốt block.
 * TẠI SAO CẦN: Khoá riêng chỉ dùng tại máy rồi bỏ; chỉ gửi giao dịch đã ký và mặc định đợi vào block thật.
 */
async function send(type: TxType, payload: TxPayload, signer?: KeyPair): Promise<Transaction> {
  const key = signer ?? (await signerKey());
  const tx = await signTransaction(type, payload, key);

  const result = await api('/tx', 'POST', tx);
  if (!result.ok) fail(`Node từ chối: ${result.error}`);
  console.log(`→ Đã ký và gửi ${type} ${tx.hash.slice(0, 16)}… (nonce ${tx.nonce})`);

  if (!flags['no-wait']) await waitForCommit(tx);
  return tx;
}

/**
 * LÀM GÌ: Cứ 0,4 giây hỏi node xem giao dịch đã vào block hay bị loại chưa (tối đa 30 giây).
 * TẠI SAO CẦN: Cho người dùng biết chính xác giao dịch chốt ở block nào sau bao nhiêu giây.
 */
async function waitForCommit(tx: Transaction): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < 30_000) {
    await sleep(400);
    const result = await api(`/txs/${tx.hash}`);
    if (result.status === 'committed') {
      const seconds = ((Date.now() - start) / 1000).toFixed(1);
      console.log(`✔ Đã chốt trong block #${result.height} (${seconds} giây sau khi gửi)`);
      return;
    }
    if (result.status === 'rejected') fail(`Bị loại: ${result.reason}`);
  }
  console.log('… chưa thấy chốt sau 30 giây (mạng có đủ 3/4 node không?)');
}

/* ═══════════════════════════════════════════════════════════════════════════
   6. CÁC LỆNH — mỗi lệnh một hàm
   Trong phần này:  padEnd(9)   = thêm dấu cách vào cuối cho đủ 9 ký tự, để các cột thẳng hàng
                    slice(0, 16) = lấy 16 ký tự đầu
   ═══════════════════════════════════════════════════════════════════════════ */

/* ── Lệnh giao dịch ─────────────────────────────────────────────────────── */

/** LÀM GÌ: Lệnh `mint` — NHTW phát hành thêm tiền cho 1 thành viên */
async function mint(): Promise<void> {
  const currency = await getCurrency(flag('currency') ?? (await defaultCurrencyOfIssuer()));
  const to = await addressOf(need('to'));
  const amount = parseUnits(need('amount'), currency.decimals);
  await send('mint', { to: to, currency: currency.code, amount: amount, reference: flag('ref') ?? '' });
}

/** LÀM GÌ: Lệnh `burn` — NHTW thu hồi/huỷ tiền đang giữ trong ví của mình */
async function burn(): Promise<void> {
  const currency = await getCurrency(flag('currency') ?? (await defaultCurrencyOfIssuer()));
  const amount = parseUnits(need('amount'), currency.decimals);
  await send('burn', { currency: currency.code, amount: amount, reference: flag('ref') ?? '' });
}

/** LÀM GÌ: Tự tìm đồng tiền của ví NHTW đang ký nếu lệnh `mint`/`burn` không ghi `--currency` */
async function defaultCurrencyOfIssuer(): Promise<string> {
  const key = await signerKey();
  const currencies = await getCurrencies();
  const found = currencies.find((currency) => currency.issuer === key.address);
  if (!found) fail('Ví này không phát hành đồng tiền nào — thêm --currency');
  return found.code;
}

/** LÀM GÌ: Lệnh `transfer` — chuyển tiền kèm mã lệnh `paymentId` (không nhập thì tự tạo) */
async function transfer(): Promise<void> {
  const currency = await getCurrency(need('currency'));
  const paymentId = flag('payment-id') ?? newPaymentId('PAY');
  const to = await addressOf(need('to'));
  const amount = parseUnits(need('amount'), currency.decimals);
  const reference = flag('ref') ?? '';
  await send('transfer', { to: to, currency: currency.code, amount: amount, paymentId: paymentId, reference: reference });
  console.log(`  paymentId: ${paymentId}`);
}

/** LÀM GÌ: Tạo mã `paymentId` duy nhất theo thời gian (vd `"PAY-MJQ1X2AB"`) để tránh trùng */
function newPaymentId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}`; // hệ 36 dùng 0–9 và A–Z cho ngắn
}

/** LÀM GÌ: Lệnh `swap-offer` — chào hoán đổi PvP (khoá vế trả, đặt hạn mặc định 10 phút) */
async function swapOffer(): Promise<void> {
  const tx = await send('swap_offer', {
    counterparty: await addressOf(need('to')),
    give: await parseLeg(need('give')),
    receive: await parseLeg(need('receive')),
    expiresAt: Date.now() + parseDuration(flag('expires') ?? '10m'),
  });
  console.log(`  Mã lệnh chào: ${tx.hash}`);
  console.log(`  Đối tác chấp nhận bằng: npm run cli -- swap-accept --from ${need('to')} --offer ${tx.hash}`);
}

/** LÀM GÌ: Lệnh `swap-accept` — đối tác chấp nhận lệnh chào PvP để chuyển cả 2 vế cùng lúc */
async function swapAccept(): Promise<void> {
  await send('swap_accept', { offerId: need('offer') });
}

/** LÀM GÌ: Lệnh `swap-cancel` — huỷ lệnh chào PvP và hoàn lại tiền đã khoá cho bên chào */
async function swapCancel(): Promise<void> {
  await send('swap_cancel', { offerId: need('offer') });
}

/** LÀM GÌ: Lệnh `gov-propose` — validator tạo đề xuất quản trị mới và tự bỏ phiếu đầu tiên */
async function govPropose(): Promise<void> {
  const action = await buildGovAction(need('action'));
  const tx = await send('gov_propose', { action: action });
  console.log(`  Mã đề xuất: ${tx.hash}`);
  console.log(`  Validator khác đồng ý bằng: npm run cli -- gov-approve --from node-<id> --proposal ${tx.hash}`);
}

/** LÀM GÌ: Lệnh `gov-approve` — validator bỏ phiếu phê duyệt 1 đề xuất quản trị đang chờ */
async function govApprove(): Promise<void> {
  await send('gov_approve', { proposalId: need('proposal') });
}

/** LÀM GÌ: Đổi cờ `--action` và các cờ đi kèm thành nội dung quyết định quản trị tương ứng */
async function buildGovAction(action: string): Promise<GovAction> {
  switch (action) {
    case 'freeze': {
      const address = await addressOf(need('member'));
      return { type: 'set_frozen', address: address, frozen: true, reason: flag('reason') ?? '' };
    }
    case 'unfreeze': {
      const address = await addressOf(need('member'));
      return { type: 'set_frozen', address: address, frozen: false, reason: flag('reason') ?? '' };
    }
    case 'add-member':
      return {
        type: 'add_member',
        member: {
          address: need('address'),
          id: need('id'),
          name: need('name'),
          role: (flag('role') ?? 'bank') as Member['role'],
          country: need('country'),
        },
      };
    case 'add-currency':
      return {
        type: 'add_currency',
        currency: {
          code: need('code').toUpperCase(),
          name: need('name'),
          decimals: Number(need('decimals')),
          issuer: await addressOf(need('issuer')),
        },
      };
    case 'add-validator':
      return {
        type: 'add_validator',
        validator: {
          id: need('id'),
          name: need('name'),
          country: need('country'),
          publicKey: need('public-key'),
          url: flag('url'),
        },
      };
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

/* ── Lệnh xem sổ cái ────────────────────────────────────────────────────── */

/** LÀM GÌ: In danh sách thành viên (vai trò, quốc gia, địa chỉ, trạng thái đóng băng) */
async function showMembers(): Promise<void> {
  for (const member of await getMembers()) {
    const id = member.id.padEnd(9);
    const role = member.role.padEnd(13);
    const frozenMark = member.frozen ? '❄ ĐÓNG BĂNG ' : '';
    console.log(`  ${id} ${role} ${member.country}  ${member.address}  ${frozenMark}${member.name}`);
  }
}

/** LÀM GÌ: In số dư hiện tại của tất cả thành viên */
async function showBalances(): Promise<void> {
  const response = await api('/members');
  for (const member of response.members) {
    const amounts = await formatBalances(member.balances);
    console.log(`  ${member.id.padEnd(9)} ${amounts.join('  ·  ') || '—'}`);
  }
}

/** LÀM GÌ: In các đồng tiền kèm bên phát hành, tổng cung và số tiền đang khoá (gọi thẳng node lấy số mới nhất) */
async function showCurrencies(): Promise<void> {
  const response = await api('/currencies');
  for (const currency of response.currencies) {
    const code = currency.code.padEnd(5);
    const issuer = (await labelOf(currency.issuer)).padEnd(7);
    const supply = await formatAmount(currency.totalSupply, currency.code);
    const escrowed = await formatAmount(currency.escrowed, currency.code);
    console.log(`  ${code} phát hành bởi ${issuer} tổng cung ${supply}  (đang khoá trong lệnh chào: ${escrowed})`);
  }
}

/** LÀM GÌ: In danh sách các lệnh chào hoán đổi PvP đang mở */
async function showOffers(): Promise<void> {
  const response = await api('/offers');
  if (response.offers.length === 0) console.log('  (không có lệnh chào nào đang mở)');
  for (const offer of response.offers) {
    const shortId = `${offer.id.slice(0, 16)}…`;
    const maker = await labelOf(offer.maker);
    const counterparty = await labelOf(offer.counterparty);
    const give = await formatAmount(offer.give.amount, offer.give.currency);
    const receive = await formatAmount(offer.receive.amount, offer.receive.currency);
    const expiry = new Date(offer.expiresAt).toLocaleString();
    console.log(`  ${shortId}  ${maker} trả ${give} ⇄ nhận ${receive} từ ${counterparty}  (hết hạn ${expiry})`);
    console.log(`    mã đầy đủ: ${offer.id}`);
  }
}

/** LÀM GÌ: In các đề xuất quản trị đang chờ đủ phiếu */
async function showProposals(): Promise<void> {
  const response = await api('/proposals');
  if (response.proposals.length === 0) console.log('  (không có đề xuất quản trị nào đang chờ)');
  for (const proposal of response.proposals) {
    const approvals = proposal.approvals;
    console.log(`  ${proposal.id}`);
    console.log(`    ${JSON.stringify(proposal.action)}`);
    console.log(`    đã đồng ý: ${approvals.join(', ')} (${approvals.length}/${response.quorum})`);
  }
}

/* ── Lệnh xem block và giao dịch ────────────────────────────────────────── */

/** LÀM GÌ: In tóm tắt các block gần nhất */
async function showBlocks(): Promise<void> {
  const limit = flag('limit') ?? '10';
  const response = await api(`/blocks?limit=${limit}`);
  for (const block of response.blocks) {
    const height = String(block.height).padEnd(5);
    const hash = `${block.hash.slice(0, 20)}…`;
    const txCount = String(block.txCount).padStart(3);
    const leader = `leader ${block.proposer.padEnd(8)} vòng ${block.round}`;
    const time = new Date(block.timestamp).toLocaleTimeString();
    console.log(`  #${height} ${hash}  ${txCount} giao dịch  ${leader}  ${block.commitVotes} phiếu precommit  ${time}`);
  }
}

/** LÀM GÌ: In toàn bộ chi tiết JSON của 1 block (mặc định là block mới nhất `latest`) */
async function showBlock(): Promise<void> {
  const height = words[1] ?? 'latest';
  const block = await api(`/blocks/${height}`);
  if (block.error) fail(block.error);
  printJson(block);
}

/** LÀM GÌ: Tra cứu chi tiết và bằng chứng Merkle của 1 giao dịch theo `hash` */
async function showTx(): Promise<void> {
  const hash = needWord(1, 'Cần hash giao dịch');
  printJson(await api(`/txs/${hash}`));
}

/** LÀM GÌ: Tra xem một `paymentId` của người gửi đã dùng ở giao dịch nào chưa */
async function showPayment(): Promise<void> {
  const sender = await addressOf(needWord(1, 'Cần mã người gửi'));
  const paymentId = needWord(2, 'Cần paymentId');
  printJson(await api(`/payments/${sender}/${encodeURIComponent(paymentId)}`));
}

/** LÀM GÌ: In lịch sử giao dịch liên quan tới 1 thành viên hoặc địa chỉ */
async function showHistory(): Promise<void> {
  const address = await addressOf(needWord(1, 'Cần mã thành viên hoặc địa chỉ'));
  const limit = flag('limit') ?? '30';
  const response = await api(`/txs?address=${address}&limit=${limit}`);
  for (const entry of response.txs) {
    const height = String(entry.height).padEnd(5);
    const type = entry.tx.type.padEnd(12);
    const description = await describeTransaction(entry.tx);
    console.log(`  #${height} ${type} ${description}`);
  }
}

/** LÀM GÌ: Đổi 1 giao dịch thành 1 câu tiếng Việt ngắn gọn để in trong `history` */
async function describeTransaction(tx: Transaction): Promise<string> {
  const sender = await labelOf(tx.from);
  switch (tx.type) {
    case 'transfer': {
      const receiver = await labelOf(tx.payload.to);
      const amount = await formatAmount(tx.payload.amount, tx.payload.currency);
      return `${sender} → ${receiver}  ${amount}  [${tx.payload.paymentId}]`;
    }
    case 'mint': {
      const receiver = await labelOf(tx.payload.to);
      const amount = await formatAmount(tx.payload.amount, tx.payload.currency);
      return `phát hành ${amount} cho ${receiver}`;
    }
    case 'burn': {
      const amount = await formatAmount(tx.payload.amount, tx.payload.currency);
      return `thu hồi ${amount}`;
    }
    case 'swap_offer': {
      const give = await formatAmount(tx.payload.give.amount, tx.payload.give.currency);
      const receive = await formatAmount(tx.payload.receive.amount, tx.payload.receive.currency);
      const counterparty = await labelOf(tx.payload.counterparty);
      return `chào đổi ${give} ⇄ ${receive} với ${counterparty}`;
    }
    default:
      return `${tx.type} bởi ${sender}`;
  }
}

function printJson(value: unknown): void {
  console.log(JSON.stringify(value, null, 2));
}

/* ── Lệnh xem tình trạng mạng ───────────────────────────────────────────── */

/** LÀM GÌ: In JSON trạng thái của node đang gọi (`GET /status`) */
async function showStatus(): Promise<void> {
  printJson(await api('/status'));
}

/** LÀM GÌ: In trạng thái online/offline và chiều cao của tất cả các node trong mạng */
async function showNetwork(): Promise<void> {
  const response = await api('/network');
  for (const node of response.nodes) {
    const id = node.id.padEnd(8);
    const height = node.height ?? '-';
    const hash = node.latestHash?.slice(0, 16) ?? '';
    console.log(`  ${id} ${onlineLabel(node.online)}  chiều cao ${height}  ${hash}`);
  }
}

function onlineLabel(online: boolean): string {
  if (online) return '● online ';
  return '○ offline';
}

/** LÀM GÌ: In bước đồng thuận hiện tại (chiều cao, vòng, leader, vòng khoá) và nhật ký bỏ phiếu */
async function showConsensus(): Promise<void> {
  const state = await api('/consensus');
  const position = `Block #${state.height} vòng ${state.round} — bước ${state.step}`;
  const votesNeeded = `cần ${state.quorum}/${state.validatorCount} phiếu`;
  console.log(`${position}, leader ${state.leader}, ${votesNeeded}, khoá vòng ${state.lockedRound}\n`);
  for (const entry of state.history) {
    console.log(`  [#${entry.height}/v${entry.round}] ${entry.event.padEnd(16)} ${entry.message}`);
  }
}

/** LÀM GÌ: Gọi `/verify` để node tự kiểm toán lại toàn chuỗi từ block #0 phát hiện sửa trộm */
async function verifyChain(): Promise<void> {
  const result = await api('/verify');
  if (result.valid) {
    console.log(`✔ Chuỗi HỢP LỆ — đã phát lại và kiểm tra ${result.checkedBlocks} block từ genesis`);
  } else {
    console.log(`✖ PHÁT HIỆN DỮ LIỆU BỊ SỬA: ${result.error}`);
  }
}

/** LÀM GÌ: Lệnh demo giả làm kẻ xấu sửa trộm 1 block trên node (rồi chạy `verify` để thấy bị phát hiện) */
async function tamperBlock(): Promise<void> {
  const height = needWord(1, 'Cần số block');
  const result = await api(`/demo/tamper/${height}`, 'POST');
  if (result.error) fail(`${result.error} (node có bật api.enableDemo không?)`);
  console.log(`⚠ ${result.note}`);
}

/** LÀM GÌ: Bảng theo dõi trực tiếp cả mạng, tự cập nhật mỗi 1 giây cho tới khi bấm Ctrl+C */
async function watch(): Promise<void> {
  while (true) {
    const network = await api('/network');
    const consensus = await api('/consensus');
    const recent = await api('/blocks?limit=6');
    // Dựng xong chuỗi màn hình rồi mới xoá cũ để đỡ bị nháy
    const screen = buildWatchScreen(network.nodes, consensus, recent.blocks);
    console.clear();
    console.log(screen);
    await sleep(1000);
  }
}

/** LÀM GÌ: Ghép trạng thái node, đồng thuận, 6 block mới nhất và 8 dòng nhật ký cuối thành 1 màn hình `watch` */
function buildWatchScreen(nodes: any[], consensus: any, blocks: any[]): string {
  const lines: string[] = [];
  const now = new Date().toLocaleTimeString();
  lines.push(`Theo dõi mạng qua ${NODE} — ${now}   (Ctrl+C để thoát)`);
  lines.push('');

  lines.push('NODE      TRẠNG THÁI  CHIỀU CAO  HASH MỚI NHẤT');
  for (const node of nodes) {
    const id = node.id.padEnd(9);
    const height = String(node.height ?? '-').padEnd(9);
    const hash = node.latestHash?.slice(0, 16) ?? '';
    lines.push(`${id} ${onlineLabel(node.online)}   ${height}  ${hash}`);
  }
  lines.push('');

  const position = `block #${consensus.height} · vòng ${consensus.round} · bước ${consensus.step}`;
  const votesNeeded = `cần ${consensus.quorum}/${consensus.validatorCount} phiếu`;
  lines.push(`ĐỒNG THUẬN  ${position} · leader ${consensus.leader} · ${votesNeeded}`);
  lines.push(`  prevote:   ${formatVotes(consensus.prevotes)}`);
  lines.push(`  precommit: ${formatVotes(consensus.precommits)}`);
  lines.push('');

  lines.push('BLOCK GẦN ĐÂY');
  for (const block of blocks) {
    const height = String(block.height).padEnd(5);
    const hash = block.hash.slice(0, 16);
    const txCount = String(block.txCount).padStart(3);
    const proposer = block.proposer.padEnd(8);
    lines.push(`  #${height} ${hash}  ${txCount} gd  leader ${proposer} vòng ${block.round}  ${block.commitVotes} phiếu`);
  }
  lines.push('');

  lines.push('NHẬT KÝ');
  for (const entry of consensus.history.slice(-8)) {
    lines.push(`  ${entry.event.padEnd(16)} ${entry.message}`);
  }
  return lines.join('\n');
}

function formatVotes(votes: { validator: string; blockHash: string }[]): string {
  if (votes.length === 0) return '-';
  return votes.map((vote) => `${vote.validator}→${vote.blockHash}`).join('  ');
}

/* ── Lệnh dựng mạng ─────────────────────────────────────────────────────── */

/** LÀM GÌ: Sinh sẵn toàn bộ thư mục mạng mẫu (`genesis.json`, khoá 5 node, ví mã hoá, cấu hình) */
async function createTestnet(): Promise<void> {
  const network = generateTestnet({
    dir: DIR,
    password: demoPassword(),
    force: Boolean(flags.force),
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
}

/**
 * LÀM GÌ: Tạo 1 file khoá ngẫu nhiên mới (có `--encrypt` thì mã hoá bằng mật khẩu, không thì lưu `plain`).
 * TẠI SAO CẦN: Cấm ghi đè file cũ để tránh làm mất khoá của tài khoản đang dùng.
 */
async function createKeyFile(): Promise<void> {
  const path = need('out');
  if (existsSync(path)) fail(`${path} đã tồn tại`);

  const keyPair = generateKeyPair();
  if (flags.encrypt) {
    saveKeyFile(path, encryptKey(keyPair, need('password'), flag('label')));
  } else {
    saveKeyFile(path, plainKeyFile(keyPair, flag('label')));
  }
  console.log(`✔ Đã tạo ${path}`);
  console.log(`  địa chỉ:        ${keyPair.address}`);
  console.log(`  khoá công khai: ${keyPair.publicKey}`);
}

/** LÀM GÌ: In hướng dẫn danh sách toàn bộ lệnh CLI */
function showHelp(): void {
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
}

/* ═══════════════════════════════════════════════════════════════════════════
   7. KỊCH BẢN DEMO (npm run cli -- scenario)
   Chạy liên tiếp 5 màn trên mạng đang chạy: phát hành → chuyển tiền & chặn
   trùng paymentId → PvP thành công → PvP thất bại & huỷ → kiểm toán.
   ═══════════════════════════════════════════════════════════════════════════ */

/** LÀM GÌ: Mở khoá 4 ví mẫu rồi chạy lần lượt 5 màn demo nghiệp vụ */
async function runScenario(): Promise<void> {
  const cbVn = loadScenarioWallet('cb-vn');
  const cbTh = loadScenarioWallet('cb-th');
  const bankVn = loadScenarioWallet('bank-vn');
  const bankTh = loadScenarioWallet('bank-th');

  await sceneMint(cbVn, cbTh, bankVn, bankTh);
  await scenePayment(bankVn, bankTh);
  await sceneSwap(bankVn, bankTh);
  await sceneFailedSwap(bankVn, bankTh);
  await sceneAudit();
}

/** LÀM GÌ (Màn 1): NHTW VN phát hành 5 tỷ VND cho bank-vn và NHTW TH phát hành 10 triệu THB cho bank-th */
async function sceneMint(cbVn: KeyPair, cbTh: KeyPair, bankVn: KeyPair, bankTh: KeyPair): Promise<void> {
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
  await printBalances(['bank-vn', 'bank-th']);
}

/** LÀM GÌ (Màn 2): Chuyển 250 triệu VND rồi cố tình gửi lại cùng `paymentId` để chứng minh không bị ghi trùng */
async function scenePayment(bankVn: KeyPair, bankTh: KeyPair): Promise<void> {
  printTitle('2. Thanh toán xuyên biên giới — không cần tài khoản nostro');
  const paymentId = newPaymentId('INV');
  const payment = { to: bankTh.address, currency: 'VND', amount: '250000000', paymentId: paymentId };
  await send('transfer', { ...payment, reference: 'Thanh toán hoá đơn xuất khẩu' }, bankVn);

  console.log(`   Gửi lại đúng lệnh ${paymentId} lần nữa (mô phỏng hệ thống lõi gửi trùng):`);
  const outcome = await sendExpectingRejection('transfer', { ...payment, reference: '' }, bankVn);
  console.log(`   → ${outcome}`);
  await printBalances(['bank-vn', 'bank-th']);
}

/** LÀM GÌ (Màn 3): Hoán đổi PvP thành công — chào đổi khoá 1 tỷ VND, đối tác chấp nhận → đổi 2 vế cùng lúc */
async function sceneSwap(bankVn: KeyPair, bankTh: KeyPair): Promise<void> {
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
  await printBalances(['bank-vn']);
  await send('swap_accept', { offerId: offer.hash }, bankTh);
  console.log('   bank-th chấp nhận → hai vế chuyển trong CÙNG một giao dịch:');
  await printBalances(['bank-vn', 'bank-th']);
}

/** LÀM GÌ (Màn 4): Hoán đổi PvP thất bại (đối tác thiếu tiền → không vế nào chạy) rồi huỷ để hoàn tiền đã khoá */
async function sceneFailedSwap(bankVn: KeyPair, bankTh: KeyPair): Promise<void> {
  printTitle('4. Hoán đổi thất bại thì KHÔNG vế nào chạy');
  const offer = await send(
    'swap_offer',
    {
      counterparty: bankTh.address,
      give: { currency: 'VND', amount: '100000000' },
      receive: { currency: 'THB', amount: '999999999999' }, // cố ý đòi vượt số dư THB của bank-th
      expiresAt: Date.now() + 600_000,
    },
    bankVn,
  );
  const outcome = await sendExpectingRejection('swap_accept', { offerId: offer.hash }, bankTh);
  console.log(`   bank-th chấp nhận khi không đủ THB → ${outcome}`);
  await send('swap_cancel', { offerId: offer.hash }, bankVn);
  console.log('   bank-vn huỷ lệnh chào → tiền đã khoá được hoàn lại:');
  await printBalances(['bank-vn', 'bank-th']);
}

/** LÀM GÌ (Màn 5): Kiểm toán lại toàn chuỗi và in bảng tổng cung + tiền đang khoá */
async function sceneAudit(): Promise<void> {
  printTitle('5. Kiểm toán: phát lại toàn chuỗi');
  await verifyChain();
  await showCurrencies();
  console.log('\nXem thêm: npm run cli -- watch  ·  giao diện web: ' + NODE + '/ui/');
}

/* ── Hàm phụ cho kịch bản ───────────────────────────────────────────────── */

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

async function printBalances(memberIds: string[]): Promise<void> {
  const response = await api('/members');
  for (const id of memberIds) {
    const member = response.members.find((item: Member) => item.id === id);
    const amounts = await formatBalances(member.balances);
    console.log(`   ${id.padEnd(8)} ${amounts.join(' · ') || '—'}`);
  }
}

/**
 * LÀM GÌ: Gửi giao dịch mà ta biết trước node sẽ từ chối và trả về lý do từ chối.
 * TẠI SAO CẦN: Dùng thay `send()` trong kịch bản demo để gặp lỗi không bị dừng cả chương trình.
 */
async function sendExpectingRejection(type: TxType, payload: TxPayload, key: KeyPair): Promise<string> {
  const tx = await signTransaction(type, payload, key);
  const response = await fetch(NODE + '/tx', {
    method: 'POST',
    headers: requestHeaders(),
    body: JSON.stringify(tx),
  });
  const result = await readJson(response);
  if (result.ok) return 'được nhận (SAI!)';
  return `bị từ chối: ${result.error}`;
}

/* ═══════════════════════════════════════════════════════════════════════════
   8. CHỌN LỆNH ĐỂ CHẠY
   ═══════════════════════════════════════════════════════════════════════════ */

/** LÀM GÌ: Chọn đúng hàm xử lý tương ứng với tên lệnh người dùng gõ */
async function runCommand(name: string): Promise<void> {
  switch (name) {
    // Dựng mạng
    case 'help': return showHelp();
    case 'testnet': return createTestnet();
    case 'keygen': return createKeyFile();
    // Giao dịch
    case 'mint': return mint();
    case 'burn': return burn();
    case 'transfer': return transfer();
    case 'swap-offer': return swapOffer();
    case 'swap-accept': return swapAccept();
    case 'swap-cancel': return swapCancel();
    case 'gov-propose': return govPropose();
    case 'gov-approve': return govApprove();
    // Xem sổ cái
    case 'members': return showMembers();
    case 'balances': return showBalances();
    case 'currencies': return showCurrencies();
    case 'offers': return showOffers();
    case 'proposals': return showProposals();
    // Xem block và giao dịch
    case 'blocks': return showBlocks();
    case 'block': return showBlock();
    case 'tx': return showTx();
    case 'payment': return showPayment();
    case 'history': return showHistory();
    // Xem tình trạng mạng
    case 'status': return showStatus();
    case 'network': return showNetwork();
    case 'consensus': return showConsensus();
    case 'watch': return watch();
    case 'verify': return verifyChain();
    // Demo
    case 'tamper': return tamperBlock();
    case 'scenario': return runScenario();
    default:
      fail(`Không có lệnh "${name}". Xem: npm run cli -- help`);
  }
}

// Chương trình bắt đầu ở đây (không gõ lệnh thì hiện hướng dẫn)
try {
  await runCommand(words[0] ?? 'help');
} catch (error) {
  fail((error as Error).message);
}
