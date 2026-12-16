/**
 * [THÀNH VIÊN 4] Kiểm thử MẠNG THẬT: 4 validator + 1 node quan sát chạy REST API trên cổng
 * HTTP thật, nói chuyện với nhau qua HTTP có chữ ký, ghi dữ liệu xuống SQLite.
 * Đây là cấu hình giống hệt khi triển khai (chỉ khác là chung một tiến trình).
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadNodeConfig } from '../src/config/config.js';
import { loadGenesis } from '../src/config/genesis.js';
import { generateTestnet } from '../src/config/testnet.js';
import { SqliteBlockStore } from '../src/core/storage.js';
import { loadKeyPair } from '../src/ledger/keystore.js';
import { startApi } from '../src/network/api.js';
import { signRequest } from '../src/network/auth.js';
import { BlockchainNode } from '../src/network/node.js';
import { HttpTransport } from '../src/network/p2p.js';
import type { Transaction } from '../src/types.js';
import { FAST, GENESIS, KEYS, sleep, tx, waitFor, wallet } from './helpers.js';

interface Running {
  id: string;
  node: BlockchainNode;
  server: Server;
  store: SqliteBlockStore;
  url: string;
  dir: string;
}

const urls = new Map<string, string>();
const running = new Map<string, Running>();
const root = mkdtempSync(join(tmpdir(), 'net-'));

async function startNode(id: string, port = 0): Promise<Running> {
  const dir = join(root, id);
  mkdirSync(dir, { recursive: true });
  const store = new SqliteBlockStore(join(dir, 'chain.db'));
  const key = KEYS.validators[id] ?? KEYS.observers[id];
  const node: BlockchainNode = new BlockchainNode({
    genesis: GENESIS,
    nodeId: id,
    key,
    store,
    dataDir: dir,
    engineConfig: { ...FAST, timeoutProposeMs: 800 },
    syncIntervalMs: 300,
    txRegossipMs: 500,
    transport: (n) =>
      new HttpTransport(
        { id, privateKey: key.privateKey },
        () => n.chain.validatorSet.validators.filter((v) => v.id !== id && urls.has(v.id)).map((v) => ({ id: v.id, url: urls.get(v.id)! })),
        () => {},
        1000,
      ),
  });
  const server = await startApi(node, '127.0.0.1', port, { enableDemo: true });
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  urls.set(id, url);
  node.start();
  const r = { id, node, server, store, url, dir };
  running.set(id, r);
  return r;
}

async function stopNode(id: string): Promise<number> {
  const r = running.get(id)!;
  const port = (r.server.address() as AddressInfo).port;
  r.node.stop();
  await new Promise<void>((done) => {
    r.server.close(() => done());
    r.server.closeAllConnections();
  });
  r.store.close();
  urls.delete(id);
  running.delete(id);
  return port;
}

const get = async (id: string, path: string, headers: Record<string, string> = {}) => {
  const res = await fetch(running.get(id)!.url + path, { headers });
  return { status: res.status, body: (await res.json()) as any };
};
const post = async (id: string, path: string, body: unknown, headers: Record<string, string> = {}) => {
  const res = await fetch(running.get(id)!.url + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  return { status: res.status, body: (await res.json()) as any };
};

async function submit(t: Transaction, via = 'vn') {
  const r = await post(via, '/tx', t);
  expect(r.body.error).toBeUndefined();
  for (let i = 0; i < 100; i++) {
    const s = await get(via, `/txs/${t.hash}`);
    if (s.body.status === 'committed') return s.body;
    if (s.body.status === 'rejected') throw new Error(s.body.reason);
    await sleep(60);
  }
  throw new Error('quá giờ chờ chốt');
}

describe('Mạng HTTP thật: 4 validator + 1 node quan sát', () => {
  beforeAll(async () => {
    for (const id of ['vn', 'th', 'sg', 'my', 'auditor']) await startNode(id);
  });
  afterAll(async () => {
    for (const id of [...running.keys()]) await stopNode(id);
  });

  it('giao dịch gửi qua REST được chốt; mọi node (kể cả node quan sát) có cùng block', async () => {
    const mint = tx('cb-vn', 'mint', 0, { to: wallet('bank-vn').address, currency: 'VND', amount: '1000000000', reference: '' });
    const res = await submit(mint);
    expect(res.proofValid).toBe(true);
    await waitFor(() => [...running.values()].every((r) => r.node.chain.height >= res.height), 5000);
    const hashes = new Set([...running.values()].map((r) => r.node.chain.getBlock(res.height)!.hash));
    expect(hashes.size).toBe(1);
    expect(running.get('auditor')!.node.role).toBe('observer');
    expect(running.get('auditor')!.node.engine.getState().isValidator).toBe(false);
    expect(running.get('auditor')!.node.engine.stats.blocksCommitted).toBe(0); // không tham gia đồng thuận, chỉ đồng bộ block đã chốt
    expect(running.get('auditor')!.node.signer.lastSigned).toBeUndefined(); // chưa từng ký phiếu nào
  });

  it('kênh /p2p từ chối yêu cầu không ký, ký bằng khoá giả, hoặc chữ ký quá hạn', async () => {
    const body = { type: 'tx', payload: {} };
    expect((await post('vn', '/p2p/message', body)).status).toBe(401);
    expect((await get('vn', '/p2p/status')).status).toBe(401);
    // Kẻ tấn công xưng là "th" nhưng ký bằng khoá ví ngân hàng
    const fake = signRequest('GET', '/p2p/status', '', 'th', KEYS.wallets['bank-vn'].privateKey);
    expect((await get('vn', '/p2p/status', fake)).status).toBe(401);
    // Chữ ký thật nhưng đã cũ 5 phút (phát lại yêu cầu bắt được)
    const old = signRequest('GET', '/p2p/status', '', 'th', KEYS.validators.th.privateKey, Date.now() - 300_000);
    expect((await get('vn', '/p2p/status', old)).status).toBe(401);
    // Ký đúng thì được
    const ok = signRequest('GET', '/p2p/status', '', 'th', KEYS.validators.th.privateKey);
    const r = await get('vn', '/p2p/status', ok);
    expect(r.status).toBe(200);
    expect(r.body.id).toBe('vn');
  });

  it('API tra cứu: thành viên, tài khoản, đồng tiền, lệnh thanh toán, mạng, kiểm toán', async () => {
    const pay = tx('bank-vn', 'transfer', 0, { to: wallet('bank-th').address, currency: 'VND', amount: '1234', paymentId: 'INV-77', reference: 'test' });
    await submit(pay, 'th');
    const acc = await get('sg', `/accounts/${wallet('bank-vn').address}`);
    expect(acc.body.nonce).toBe(1);
    expect(acc.body.nextNonce).toBe(1);
    expect(acc.body.member.id).toBe('bank-vn');
    const p = await get('my', `/payments/${wallet('bank-vn').address}/INV-77`);
    expect(p.body.status).toBe('committed');
    expect(p.body.hash).toBe(pay.hash);
    const cur = await get('vn', '/currencies');
    expect(cur.body.currencies.find((c: any) => c.code === 'VND').totalSupply).toBe('1000000000');
    const net = await get('vn', '/network');
    expect(net.body.nodes.filter((n: any) => n.online).length).toBe(4);
    expect((await get('auditor', '/verify')).body.valid).toBe(true);
    const hist = await get('vn', `/txs?address=${wallet('bank-th').address}`);
    expect(hist.body.txs[0].tx.hash).toBe(pay.hash);
  });

  it('API từ chối giao dịch sai và báo lý do rõ ràng', async () => {
    const bad = tx('bank-th', 'transfer', 0, { to: wallet('bank-vn').address, currency: 'THB', amount: '1', paymentId: 'X', reference: '' });
    const r = await post('vn', '/tx', bad);
    expect(r.status).toBe(400);
    expect(r.body.error).toMatch(/không đủ/);
    const forged = { ...bad, payload: { ...bad.payload, amount: '2' } };
    expect((await post('vn', '/tx', forged)).body.error).toMatch(/Hash/);
  });

  it('node khởi động lại từ đĩa, giữ dữ liệu và tự đồng bộ phần còn thiếu', async () => {
    const before = running.get('my')!.node.chain.height;
    const port = await stopNode('my');
    // Mạng vẫn chạy với 3/4 node
    await submit(tx('cb-th', 'mint', 0, { to: wallet('bank-th').address, currency: 'THB', amount: '100', reference: '' }));
    const target = running.get('vn')!.node.chain.height;
    expect(target).toBeGreaterThan(before);
    const again = await startNode('my', port);
    expect(again.node.chain.height).toBe(before); // nạp lại từ SQLite
    await waitFor(() => again.node.chain.height >= target, 5000);
    expect(again.node.chain.getBlock(target)!.hash).toBe(running.get('vn')!.node.chain.getBlock(target)!.hash);
    expect(existsSync(join(root, 'my', 'signer-state.json'))).toBe(true); // trạng thái chống ký đôi được lưu
  });

  it('demo sửa trộm dữ liệu trên một node: chỉ node đó báo hỏng', async () => {
    expect((await post('auditor', '/demo/tamper/1', {})).body.ok).toBe(true);
    expect((await get('auditor', '/verify')).body.valid).toBe(false);
    expect((await get('vn', '/verify')).body.valid).toBe(true);
  });
});

describe('Bảo vệ API bằng token', () => {
  it('bật token thì yêu cầu thiếu token bị 401, kênh p2p và /health vẫn theo luật riêng', async () => {
    const store = new SqliteBlockStore(join(mkdtempSync(join(tmpdir(), 'tok-')), 'c.db'));
    const node = new BlockchainNode({ genesis: GENESIS, nodeId: 'vn', key: KEYS.validators.vn, store, transport: { broadcast() {}, async status() { return null; }, async blocks() { return []; }, peers: () => [], unreachable: () => [] } });
    const server = await startApi(node, '127.0.0.1', 0, { tokens: ['bi-mat'] });
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      expect((await fetch(`${base}/status`)).status).toBe(401);
      expect((await fetch(`${base}/status`, { headers: { authorization: 'Bearer bi-mat' } })).status).toBe(200);
      expect((await fetch(`${base}/health`)).status).toBe(200);
      expect((await fetch(`${base}/demo/tamper/1`, { method: 'POST', headers: { authorization: 'Bearer bi-mat' } })).status).toBe(404); // demo tắt mặc định
    } finally {
      server.close();
      store.close();
    }
  });
});

describe('Sinh cấu hình mạng (lệnh testnet)', () => {
  it('tạo genesis, cấu hình từng node, khoá node 0600, ví mã hoá, docker-compose', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tn-'));
    const r = generateTestnet({ dir, password: 'mat-khau-test', kdfIterations: 1000, basePort: 5001 });
    expect(r.nodes.map((n) => n.id)).toEqual(['vn', 'th', 'sg', 'my', 'auditor']);
    const g = loadGenesis(join(dir, 'genesis.json'));
    expect(g.validators.length).toBe(4);
    const cfg = loadNodeConfig(join(dir, 'nodes', 'th', 'config.json'), {});
    expect(cfg.listen.port).toBe(5002);
    expect(cfg.genesisFile).toBe(join(dir, 'genesis.json'));
    expect(Object.keys(cfg.peers).sort()).toEqual(['my', 'sg', 'vn']);
    const nodeKey = loadKeyPair(cfg.keyFile);
    expect(g.validators.find((v) => v.id === 'th')!.publicKey).toBe(nodeKey.publicKey);
    if (process.platform !== 'win32') expect(statSync(cfg.keyFile).mode & 0o777).toBe(0o600);
    const w = loadKeyPair(join(dir, 'wallets', 'bank-vn.json'), 'mat-khau-test');
    expect(g.members.find((m) => m.id === 'bank-vn')!.address).toBe(w.address);
    expect(readFileSync(join(dir, 'docker-compose.yml'), 'utf8')).toContain('node-auditor');
    // Hai lần sinh là hai mạng khác nhau (khoá ngẫu nhiên)
    const r2 = generateTestnet({ dir: mkdtempSync(join(tmpdir(), 'tn-')), password: 'mat-khau-test', kdfIterations: 1000 });
    expect(r2.wallets[0].address).not.toBe(r.wallets[0].address);
    expect(() => generateTestnet({ dir, password: 'mat-khau-test', kdfIterations: 1000 })).toThrow(/force/);
  });
});
