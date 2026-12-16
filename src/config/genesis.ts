/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 2 · SỔ CÁI]  genesis.ts — Điểm khởi đầu chung của mạng
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  • Đọc và kiểm tra file genesis.json.
                       • Dựng genesis mẫu cho mạng thử nghiệm 4 quốc gia:
                         VN (VND), TH (THB), SG (SGD), MY (MYR) — mỗi nước có
                         một NHTW (validator + bên phát hành) và một ngân hàng
                         thương mại, cộng một node quan sát của kiểm toán.
   • Ai gọi file này?  config/testnet.ts, main.ts, demo.ts, tests/
   • File này gọi ai?  ledger/keys.ts, ledger/state.ts (kiểm tra genesis)

   ⚠ Tên tổ chức trong mạng mẫu đều là GIẢ LẬP, không đại diện tổ chức thật.
   ⚠ Khoá KHÔNG nằm trong mã nguồn: lệnh `testnet` sinh khoá ngẫu nhiên vào file.
     Riêng demo/test trong bộ nhớ dùng khoá tất định từ một chuỗi hạt giống.
   ═══════════════════════════════════════════════════════════════════════════ */
import { readFileSync } from 'node:fs';
import type { GenesisDoc } from '../types.js';
import { generateKeyPair, keyPairFromPassphrase, type KeyPair } from '../ledger/keys.js';
import { WorldState } from '../ledger/state.js';

/** Bốn quốc gia của mạng mẫu */
export const DEMO_COUNTRIES = [
  {
    country: 'VN',
    validatorId: 'vn',
    nodeName: 'Node Việt Nam',
    currency: { code: 'VND', name: 'Đồng Việt Nam (token)', decimals: 0 },
    centralBank: 'Ngân hàng trung ương Việt Nam (giả lập)',
    bank: 'Ngân hàng thương mại Việt Nam (giả lập)',
  },
  {
    country: 'TH',
    validatorId: 'th',
    nodeName: 'Node Thái Lan',
    currency: { code: 'THB', name: 'Baht Thái (token)', decimals: 2 },
    centralBank: 'Ngân hàng trung ương Thái Lan (giả lập)',
    bank: 'Ngân hàng thương mại Thái Lan (giả lập)',
  },
  {
    country: 'SG',
    validatorId: 'sg',
    nodeName: 'Node Singapore',
    currency: { code: 'SGD', name: 'Đô la Singapore (token)', decimals: 2 },
    centralBank: 'Cơ quan tiền tệ Singapore (giả lập)',
    bank: 'Ngân hàng thương mại Singapore (giả lập)',
  },
  {
    country: 'MY',
    validatorId: 'my',
    nodeName: 'Node Malaysia',
    currency: { code: 'MYR', name: 'Ringgit Malaysia (token)', decimals: 2 },
    centralBank: 'Ngân hàng trung ương Malaysia (giả lập)',
    bank: 'Ngân hàng thương mại Malaysia (giả lập)',
  },
] as const;

export const AUDITOR_ID = 'auditor';

/** Toàn bộ khoá của mạng mẫu */
export interface NetworkKeys {
  /** khoá node validator, theo mã validator (vn, th…) */
  validators: Record<string, KeyPair>;
  /** khoá node quan sát */
  observers: Record<string, KeyPair>;
  /** khoá ví tổ chức, theo mã thành viên (cb-vn, bank-vn…) */
  wallets: Record<string, KeyPair>;
}

/**
 * Sinh khoá cho mạng mẫu.
 * @param seed bỏ trống = NGẪU NHIÊN (chạy thật); có seed = tất định (chỉ demo/test)
 */
export function generateNetworkKeys(seed?: string): NetworkKeys {
  const make = (label: string) => (seed ? keyPairFromPassphrase(`${seed}/${label}`) : generateKeyPair());
  const keys: NetworkKeys = { validators: {}, observers: {}, wallets: {} };
  for (const c of DEMO_COUNTRIES) {
    keys.validators[c.validatorId] = make(`validator/${c.validatorId}`);
    keys.wallets[`cb-${c.validatorId}`] = make(`wallet/cb-${c.validatorId}`);
    keys.wallets[`bank-${c.validatorId}`] = make(`wallet/bank-${c.validatorId}`);
  }
  keys.observers[AUDITOR_ID] = make(`observer/${AUDITOR_ID}`);
  return keys;
}

export interface BuildGenesisOptions {
  chainId: string;
  genesisTime: number;
  keys: NetworkKeys;
  /** URL gợi ý của từng validator (theo mã) */
  urls?: Record<string, string>;
  maxTxPerBlock?: number;
}

/** Dựng genesis.json cho mạng mẫu 4 quốc gia */
export function buildDemoGenesis(o: BuildGenesisOptions): GenesisDoc {
  const g: GenesisDoc = {
    chainId: o.chainId,
    genesisTime: o.genesisTime,
    params: { maxTxPerBlock: o.maxTxPerBlock ?? 200 },
    validators: [],
    observers: [{ id: AUDITOR_ID, name: 'Cơ quan kiểm toán liên minh (giả lập)', publicKey: o.keys.observers[AUDITOR_ID].publicKey }],
    members: [],
    currencies: [],
    balances: [],
  };
  for (const c of DEMO_COUNTRIES) {
    const v = { id: c.validatorId, name: c.nodeName, country: c.country, publicKey: o.keys.validators[c.validatorId].publicKey } as GenesisDoc['validators'][number];
    if (o.urls?.[c.validatorId]) v.url = o.urls[c.validatorId];
    g.validators.push(v);
    const cb = o.keys.wallets[`cb-${c.validatorId}`];
    const bank = o.keys.wallets[`bank-${c.validatorId}`];
    g.members.push({ address: cb.address, id: `cb-${c.validatorId}`, name: c.centralBank, role: 'central_bank', country: c.country });
    g.members.push({ address: bank.address, id: `bank-${c.validatorId}`, name: c.bank, role: 'bank', country: c.country });
    g.currencies.push({ code: c.currency.code, name: c.currency.name, decimals: c.currency.decimals, issuer: cb.address });
  }
  validateGenesisDoc(g);
  return g;
}

/** Kiểm tra genesis — ném lỗi kèm lý do nếu sai */
export function validateGenesisDoc(g: GenesisDoc): void {
  if (!g || typeof g !== 'object') throw new Error('genesis.json rỗng');
  if (typeof g.chainId !== 'string' || !/^[a-z0-9][a-z0-9-]{2,63}$/.test(g.chainId)) throw new Error('chainId không hợp lệ (chữ thường, số, gạch nối)');
  if (!Number.isSafeInteger(g.genesisTime) || g.genesisTime <= 0) throw new Error('genesisTime không hợp lệ');
  if (!g.params || !Number.isInteger(g.params.maxTxPerBlock) || g.params.maxTxPerBlock < 1) throw new Error('params.maxTxPerBlock không hợp lệ');
  WorldState.fromGenesis(g); // kiểm tra toàn bộ luật nghiệp vụ (trùng mã, bên phát hành phải là NHTW…)
}

export function loadGenesis(path: string): GenesisDoc {
  let g: GenesisDoc;
  try {
    g = JSON.parse(readFileSync(path, 'utf8')) as GenesisDoc;
  } catch (e) {
    throw new Error(`Không đọc được ${path}: ${(e as Error).message}`);
  }
  validateGenesisDoc(g);
  return g;
}
