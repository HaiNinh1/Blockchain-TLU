/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 4 · VẬN HÀNH]  main.ts — Khởi động MỘT node thật
   ───────────────────────────────────────────────────────────────────────────
   Chạy:  npm run node -- testnet/nodes/vn/config.json
          node dist/src/main.js --config /đường/dẫn/config.json   (bản build / Docker)

   6 bước: đọc cấu hình → đọc genesis → đọc khoá → mở cơ sở dữ liệu →
           lắp node → mở API và bắt đầu đồng thuận. Ctrl+C để dừng an toàn.
   ═══════════════════════════════════════════════════════════════════════════ */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadNodeConfig } from './config/config.js';
import { loadGenesis } from './config/genesis.js';
import { SqliteBlockStore } from './core/storage.js';
import { loadKeyPair } from './ledger/keystore.js';
import { startApi } from './network/api.js';
import { BlockchainNode, type LogFn } from './network/node.js';
import { HttpTransport } from './network/p2p.js';

function argValue(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

/** Giờ địa phương HH:MM:SS.mmm cho log dễ đọc */
const localTime = (d: Date) => `${d.toTimeString().slice(0, 8)}.${String(d.getMilliseconds()).padStart(3, '0')}`;

function makeLogger(nodeId: string, format: 'pretty' | 'json'): LogFn {
  return (event, message, detail) => {
    const at = new Date();
    if (format === 'json') console.log(JSON.stringify({ t: at.toISOString(), node: nodeId, event, msg: message, ...detail }));
    else console.log(`[${localTime(at)}] [${nodeId}] ${event.padEnd(16)} ${message}`);
  };
}

async function main() {
  const configPath = argValue('--config') ?? process.argv[2];
  if (!configPath || configPath.startsWith('--')) {
    console.error('Cách dùng: npm run node -- <đường dẫn config.json>');
    console.error('Chưa có mạng? Tạo bằng: npm run cli -- testnet');
    process.exit(1);
  }

  const cfg = loadNodeConfig(configPath); // ① cấu hình
  const genesis = loadGenesis(cfg.genesisFile); // ② genesis
  const key = loadKeyPair(cfg.keyFile, process.env.NODE_KEY_PASSWORD); // ③ khoá node
  mkdirSync(cfg.dataDir, { recursive: true });
  const store = new SqliteBlockStore(join(cfg.dataDir, 'chain.db')); // ④ cơ sở dữ liệu
  const log = makeLogger(cfg.nodeId, cfg.log.format);

  // ⑤ lắp node; danh sách peer đọc từ sổ cái mỗi lần gửi → thêm/bớt validator không cần khởi động lại
  const node: BlockchainNode = new BlockchainNode({
    genesis,
    nodeId: cfg.nodeId,
    key,
    store,
    dataDir: cfg.dataDir,
    engineConfig: cfg.consensus,
    mempool: cfg.mempool,
    syncIntervalMs: cfg.syncIntervalMs,
    log,
    transport: (n) =>
      new HttpTransport(
        { id: cfg.nodeId, privateKey: key.privateKey },
        () =>
          n.chain.validatorSet.validators
            .filter((v) => v.id !== cfg.nodeId)
            .map((v) => ({ id: v.id, url: cfg.peers[v.id] ?? v.url ?? '' }))
            .filter((p) => p.url),
        (e, m) => log(e, m),
      ),
  });

  const self = node.chain.validatorSet.get(cfg.nodeId);
  console.log('═'.repeat(78));
  console.log(`  ${self?.name ?? cfg.nodeId}   (${cfg.nodeId} · ${node.role})`);
  console.log(`  Mạng: ${genesis.chainId}   genesis ${node.chain.genesisHash.slice(0, 16)}…`);
  console.log(`  Dữ liệu: ${cfg.dataDir}   chiều cao hiện tại: ${node.chain.height}`);
  console.log(`  API + giao diện: http://${cfg.listen.host}:${cfg.listen.port}/ui/`);
  if (cfg.api.enableDemo) console.log('  ⚠ Đang bật endpoint /demo/* (chỉ dùng khi trình diễn)');
  console.log('═'.repeat(78));

  const server = await startApi(node, cfg.listen.host, cfg.listen.port, cfg.api); // ⑥
  node.start();

  let stopping = false;
  const shutdown = () => {
    if (stopping) return;
    stopping = true;
    log('DỪNG', 'Đang dừng node an toàn…');
    node.stop();
    server.close(() => {
      store.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 1500).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((e) => {
  console.error(`Không khởi động được node: ${(e as Error).message}`);
  process.exit(1);
});
