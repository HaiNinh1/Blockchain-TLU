/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 4 · VẬN HÀNH]  config.ts — Cấu hình riêng của từng node (config.json)
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Đọc config.json của một node: mã node, file genesis, file
                       khoá, thư mục dữ liệu, địa chỉ lắng nghe, địa chỉ các peer,
                       tham số đồng thuận, cấu hình API. Đường dẫn tương đối được
                       tính theo thư mục chứa config.json. Một số giá trị ghi đè
                       được bằng biến môi trường (tiện khi chạy Docker).
   • Ai gọi file này?  main.ts, config/testnet.ts
   • File này gọi ai?  node:fs, node:path

   💡 genesis.json GIỐNG HỆT nhau ở mọi node (luật chung của mạng);
      config.json KHÁC nhau ở mỗi node (máy nào, cổng nào, khoá nào).
   ═══════════════════════════════════════════════════════════════════════════ */
import { readFileSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import type { EngineConfig } from '../consensus/engine.js';
import type { MempoolOptions } from '../ledger/mempool.js';

export interface ApiConfig {
  /** Token truy cập API (Authorization: Bearer …). Rỗng = không yêu cầu (mạng nội bộ / demo) */
  tokens: string[];
  /** Bật các endpoint /demo/* (sửa trộm dữ liệu để trình diễn) — TẮT khi chạy thật */
  enableDemo: boolean;
  /** Số giao dịch tối đa mỗi IP gửi được trong 1 phút */
  txRateLimitPerMinute: number;
}

export interface NodeConfig {
  nodeId: string;
  genesisFile: string;
  keyFile: string;
  dataDir: string;
  listen: { host: string; port: number };
  /** mã node → URL gốc (http://host:port). Ghi đè url gợi ý trong genesis */
  peers: Record<string, string>;
  consensus: Partial<EngineConfig>;
  mempool: Partial<MempoolOptions>;
  api: ApiConfig;
  syncIntervalMs: number;
  log: { format: 'pretty' | 'json' };
}

export const DEFAULT_API: ApiConfig = { tokens: [], enableDemo: false, txRateLimitPerMinute: 600 };

/** Đọc config.json, điền giá trị mặc định, đổi đường dẫn tương đối thành tuyệt đối */
export function loadNodeConfig(path: string, env: NodeJS.ProcessEnv = process.env): NodeConfig {
  const file = resolve(path);
  const base = dirname(file);
  const raw = JSON.parse(readFileSync(file, 'utf8')) as Partial<NodeConfig>;
  const abs = (p: string | undefined, fallback: string) => {
    const v = p ?? fallback;
    return isAbsolute(v) ? v : resolve(base, v);
  };
  if (!raw.nodeId) throw new Error(`${path}: thiếu nodeId`);

  const cfg: NodeConfig = {
    nodeId: raw.nodeId,
    genesisFile: abs(raw.genesisFile, '../../genesis.json'),
    keyFile: abs(raw.keyFile, 'node-key.json'),
    dataDir: abs(env.DATA_DIR ?? raw.dataDir, 'data'),
    listen: {
      host: env.HOST ?? raw.listen?.host ?? '127.0.0.1',
      port: Number(env.PORT ?? raw.listen?.port ?? 4001),
    },
    peers: { ...(raw.peers ?? {}) },
    consensus: { ...(raw.consensus ?? {}) },
    mempool: { ...(raw.mempool ?? {}) },
    api: { ...DEFAULT_API, ...(raw.api ?? {}) },
    syncIntervalMs: raw.syncIntervalMs ?? 3000,
    log: { format: (env.LOG_FORMAT as 'pretty' | 'json') ?? raw.log?.format ?? 'pretty' },
  };
  if (env.ENABLE_DEMO !== undefined) cfg.api.enableDemo = env.ENABLE_DEMO === '1' || env.ENABLE_DEMO === 'true';
  if (env.API_TOKENS) cfg.api.tokens = env.API_TOKENS.split(',').map((s) => s.trim()).filter(Boolean);
  if (!Number.isInteger(cfg.listen.port) || cfg.listen.port <= 0) throw new Error(`${path}: cổng không hợp lệ`);
  return cfg;
}
