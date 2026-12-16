/** Tiện ích dùng chung cho các bộ kiểm thử: dựng mạng mẫu trong bộ nhớ */
import { buildDemoGenesis, generateNetworkKeys, type NetworkKeys } from '../src/config/genesis.js';
import { MemoryBlockStore, type BlockStore } from '../src/core/storage.js';
import type { EngineConfig } from '../src/consensus/engine.js';
import { createTransaction } from '../src/ledger/transaction.js';
import type { KeyPair } from '../src/ledger/keys.js';
import { LocalNetwork } from '../src/network/local.js';
import { BlockchainNode } from '../src/network/node.js';
import type { GenesisDoc, Transaction, TxPayloadMap, TxType } from '../src/types.js';

export const CHAIN_ID = 'test-chain';
export const GENESIS_TIME = 1_765_000_000_000;

/** Khoá tất định cho kiểm thử (mỗi lần chạy giống nhau) */
export const KEYS: NetworkKeys = generateNetworkKeys('unit-test');
export const GENESIS: GenesisDoc = buildDemoGenesis({ chainId: CHAIN_ID, genesisTime: GENESIS_TIME, keys: KEYS, maxTxPerBlock: 50 });

export const FAST: Partial<EngineConfig> = {
  timeoutProposeMs: 400,
  timeoutPrevoteMs: 150,
  timeoutPrecommitMs: 150,
  timeoutDeltaMs: 100,
  proposeDelayMs: 20,
  commitDelayMs: 20,
  rebroadcastMs: 250,
};

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Chờ tới khi điều kiện đúng (hoặc hết giờ) */
export async function waitFor(cond: () => boolean, timeoutMs = 8000, stepMs = 20): Promise<void> {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > timeoutMs) throw new Error(`waitFor: hết ${timeoutMs}ms mà điều kiện chưa đúng`);
    await sleep(stepMs);
  }
}

export function wallet(id: string): KeyPair {
  return KEYS.wallets[id];
}

/** Tạo giao dịch đã ký từ ví `id` */
export function tx<K extends TxType>(id: string, type: K, nonce: number, payload: TxPayloadMap[K], timestamp?: number): Transaction {
  return createTransaction({ chainId: CHAIN_ID, type, nonce, payload, timestamp }, KEYS.wallets[id] ?? KEYS.validators[id]);
}

/** Giao dịch của validator (dùng khoá node) */
export function vtx<K extends TxType>(validatorId: string, type: K, nonce: number, payload: TxPayloadMap[K]): Transaction {
  return createTransaction({ chainId: CHAIN_ID, type, nonce, payload }, KEYS.validators[validatorId]);
}

export interface TestNet {
  net: LocalNetwork;
  nodes: Map<string, BlockchainNode>;
  stores: Map<string, BlockStore>;
  node(id: string): BlockchainNode;
  stopAll(): void;
}

/** Dựng mạng 4 validator (+ tuỳ chọn node quan sát) nối qua LocalNetwork */
export function makeNet(opts: { ids?: string[]; observer?: boolean; config?: Partial<EngineConfig>; genesis?: GenesisDoc; start?: boolean } = {}): TestNet {
  const net = new LocalNetwork();
  const ids = opts.ids ?? ['vn', 'th', 'sg', 'my'];
  const nodes = new Map<string, BlockchainNode>();
  const stores = new Map<string, BlockStore>();
  const all = opts.observer ? [...ids, 'auditor'] : ids;
  for (const id of all) {
    const store = new MemoryBlockStore();
    const node = new BlockchainNode({
      genesis: opts.genesis ?? GENESIS,
      nodeId: id,
      key: KEYS.validators[id] ?? KEYS.observers[id],
      store,
      transport: (n) => net.transportFor(n.nodeId),
      engineConfig: { ...FAST, ...opts.config },
      syncIntervalMs: 300,
      txRegossipMs: 500,
    });
    net.register(node);
    nodes.set(id, node);
    stores.set(id, store);
  }
  if (opts.start !== false) for (const n of nodes.values()) n.start();
  return {
    net,
    nodes,
    stores,
    node: (id) => nodes.get(id)!,
    stopAll: () => {
      for (const n of nodes.values()) n.stop();
    },
  };
}

/** Phát hành 1 tỷ VND cho bank-vn và 5 triệu THB cho bank-th (giao dịch đầu tiên của 2 NHTW) */
export function mintTxs(): Transaction[] {
  return [
    tx('cb-vn', 'mint', 0, { to: wallet('bank-vn').address, currency: 'VND', amount: '1000000000', reference: 'nạp dự trữ' }),
    tx('cb-th', 'mint', 0, { to: wallet('bank-th').address, currency: 'THB', amount: '500000000', reference: 'nạp dự trữ' }),
  ];
}
