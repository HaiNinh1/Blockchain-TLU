/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 4 · VẬN HÀNH]  testnet.ts — Sinh trọn bộ cấu hình cho một mạng mới
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Lệnh `npm run cli -- testnet` gọi hàm này để tạo thư mục:

        testnet/
        ├── genesis.json              luật chung của mạng (giống nhau ở mọi node)
        ├── docker-compose.yml        chạy cả mạng bằng Docker
        ├── addresses.json            bảng tra mã tổ chức → địa chỉ (công khai)
        ├── nodes/<id>/config.json    cấu hình node khi chạy trực tiếp trên máy
        ├── nodes/<id>/config.docker.json   cấu hình node khi chạy trong Docker
        ├── nodes/<id>/node-key.json  khoá node (quyền 0600)
        └── wallets/<id>.json         ví tổ chức, MÃ HOÁ bằng mật khẩu

     Khoá được sinh NGẪU NHIÊN bằng bộ sinh số ngẫu nhiên mật mã của hệ điều hành.
     Mỗi lần chạy ra một mạng mới, hoàn toàn khác (chainId gắn với thời điểm tạo).
   • Ai gọi file này?  cli/index.ts, tests/
   • File này gọi ai?  config/genesis.ts, ledger/keystore.ts
   ═══════════════════════════════════════════════════════════════════════════ */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AUDITOR_ID, buildDemoGenesis, DEMO_COUNTRIES, generateNetworkKeys } from './genesis.js';
import { DEFAULT_KDF_ITERATIONS, encryptKey, plainKeyFile, saveKeyFile } from '../ledger/keystore.js';

export interface TestnetOptions {
  dir: string;
  password: string;
  chainId?: string;
  basePort?: number;
  /** Số vòng PBKDF2 khi mã hoá ví (giảm khi chạy test cho nhanh) */
  kdfIterations?: number;
  enableDemo?: boolean;
  force?: boolean;
}

export interface TestnetResult {
  dir: string;
  chainId: string;
  nodes: { id: string; role: 'validator' | 'observer'; port: number; config: string }[];
  wallets: { id: string; address: string; file: string }[];
}

export function generateTestnet(o: TestnetOptions): TestnetResult {
  if (existsSync(o.dir) && readdirSync(o.dir).length > 0 && !o.force)
    throw new Error(`Thư mục ${o.dir} đã có dữ liệu. Thêm --force để ghi đè (mạng cũ sẽ mất).`);
  const basePort = o.basePort ?? 4001;
  const chainId = o.chainId ?? `asean-settlement-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`;
  const keys = generateNetworkKeys(); // NGẪU NHIÊN

  const ids = [...DEMO_COUNTRIES.map((c) => c.validatorId), AUDITOR_ID];
  const port = (id: string) => basePort + ids.indexOf(id);
  const localUrl = (id: string) => `http://127.0.0.1:${port(id)}`;
  const dockerUrl = (id: string) => `http://node-${id}:${port(id)}`;

  const genesis = buildDemoGenesis({
    chainId,
    genesisTime: Date.now(),
    keys,
    urls: Object.fromEntries(DEMO_COUNTRIES.map((c) => [c.validatorId, localUrl(c.validatorId)])),
  });

  mkdirSync(join(o.dir, 'nodes'), { recursive: true });
  mkdirSync(join(o.dir, 'wallets'), { recursive: true });
  writeFileSync(join(o.dir, 'genesis.json'), JSON.stringify(genesis, null, 2) + '\n');

  const result: TestnetResult = { dir: o.dir, chainId, nodes: [], wallets: [] };

  for (const id of ids) {
    const nodeDir = join(o.dir, 'nodes', id);
    mkdirSync(nodeDir, { recursive: true });
    const kp = id === AUDITOR_ID ? keys.observers[id] : keys.validators[id];
    saveKeyFile(join(nodeDir, 'node-key.json'), plainKeyFile(kp, id));
    const validatorIds = DEMO_COUNTRIES.map((c) => c.validatorId).filter((v) => v !== id);
    const common = {
      nodeId: id,
      genesisFile: '../../genesis.json',
      keyFile: 'node-key.json',
      dataDir: 'data',
      consensus: { timeoutProposeMs: 3000, timeoutPrevoteMs: 1000, timeoutPrecommitMs: 1000, createEmptyBlocks: false },
      api: { tokens: [], enableDemo: o.enableDemo ?? true, txRateLimitPerMinute: 600 },
      syncIntervalMs: 3000,
    };
    writeFileSync(
      join(nodeDir, 'config.json'),
      JSON.stringify(
        { ...common, listen: { host: '127.0.0.1', port: port(id) }, peers: Object.fromEntries(validatorIds.map((v) => [v, localUrl(v)])), log: { format: 'pretty' } },
        null,
        2,
      ) + '\n',
    );
    writeFileSync(
      join(nodeDir, 'config.docker.json'),
      JSON.stringify(
        { ...common, listen: { host: '0.0.0.0', port: port(id) }, peers: Object.fromEntries(validatorIds.map((v) => [v, dockerUrl(v)])), log: { format: 'json' } },
        null,
        2,
      ) + '\n',
    );
    result.nodes.push({ id, role: id === AUDITOR_ID ? 'observer' : 'validator', port: port(id), config: join(nodeDir, 'config.json') });
  }

  const addresses: Record<string, string> = {};
  for (const [id, kp] of Object.entries(keys.wallets)) {
    const file = join(o.dir, 'wallets', `${id}.json`);
    saveKeyFile(file, encryptKey(kp, o.password, id, o.kdfIterations ?? DEFAULT_KDF_ITERATIONS));
    addresses[id] = kp.address;
    result.wallets.push({ id, address: kp.address, file });
  }
  for (const [id, kp] of Object.entries(keys.validators)) addresses[`node-${id}`] = kp.address;
  writeFileSync(join(o.dir, 'addresses.json'), JSON.stringify(addresses, null, 2) + '\n');
  writeFileSync(join(o.dir, 'docker-compose.yml'), dockerCompose(ids, port));
  writeFileSync(join(o.dir, '.gitignore'), '# Thư mục này chứa khoá bí mật — KHÔNG đưa lên git\n*\n');
  return result;
}

function dockerCompose(ids: string[], port: (id: string) => number): string {
  const services = ids
    .map(
      (id) => `  node-${id}:
    image: blockchain-tlu:latest
    build: { context: .., dockerfile: Dockerfile }
    container_name: node-${id}
    command: ["--config", "/testnet/nodes/${id}/config.docker.json"]
    volumes:
      - ./:/testnet
    ports:
      - "${port(id)}:${port(id)}"
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://127.0.0.1:${port(id)}/health"]
      interval: 10s
      timeout: 3s
      retries: 3`,
    )
    .join('\n\n');
  return `# Sinh tự động bởi: npm run cli -- testnet
# Chạy:  docker compose -f testnet/docker-compose.yml up -d --build
services:
${services}
`;
}
