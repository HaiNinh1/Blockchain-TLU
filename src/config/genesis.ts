/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 2 · SỔ CÁI]  genesis.ts — Điểm khởi đầu chung của mạng
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  • Đọc và kiểm tra file genesis.json.
                       • Dựng genesis mẫu cho mạng thử nghiệm 4 quốc gia:
                         VN (VND), TH (THB), SG (SGD), MY (MYR) — mỗi nước có
                         một NHTW và một ngân hàng thương mại, cộng một node
                         quan sát của kiểm toán. NHTW giữ 2 khoá riêng biệt: khoá
                         node validator để bỏ phiếu, khoá ví cb-… để phát hành tiền.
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
 * Sinh khoá cho mạng mẫu: mỗi nước 3 khoá (node validator, ví NHTW, ví NHTM), cộng 1 khoá node kiểm toán.
 * @param seed bỏ trống = NGẪU NHIÊN (chạy thật); có seed = tất định (chỉ demo/test)
 */
export function generateNetworkKeys(seed?: string): NetworkKeys {
  const makeKey = (label: string): KeyPair => {
    if (seed) return keyPairFromPassphrase(`${seed}/${label}`);
    return generateKeyPair();
  };
  const keys: NetworkKeys = { validators: {}, observers: {}, wallets: {} };
  for (const { validatorId } of DEMO_COUNTRIES) {
    const centralBankId = `cb-${validatorId}`;
    const bankId = `bank-${validatorId}`;
    keys.validators[validatorId] = makeKey(`validator/${validatorId}`);
    keys.wallets[centralBankId] = makeKey(`wallet/${centralBankId}`);
    keys.wallets[bankId] = makeKey(`wallet/${bankId}`);
  }
  keys.observers[AUDITOR_ID] = makeKey(`observer/${AUDITOR_ID}`);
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
export function buildDemoGenesis(options: BuildGenesisOptions): GenesisDoc {
  const { keys } = options;
  const genesis: GenesisDoc = {
    chainId: options.chainId,
    genesisTime: options.genesisTime,
    params: { maxTxPerBlock: options.maxTxPerBlock ?? 200 },
    validators: [],
    observers: [
      {
        id: AUDITOR_ID,
        name: 'Cơ quan kiểm toán liên minh (giả lập)',
        publicKey: keys.observers[AUDITOR_ID].publicKey,
      },
    ],
    members: [],
    currencies: [],
    balances: [], // trống: chưa ai có tiền, NHTW phát hành sau khi mạng chạy
  };

  for (const demo of DEMO_COUNTRIES) {
    const { country, validatorId } = demo;
    const centralBankId = `cb-${validatorId}`;
    const bankId = `bank-${validatorId}`;
    const centralBankAddress = keys.wallets[centralBankId].address;
    const bankAddress = keys.wallets[bankId].address;

    // Mỗi nước góp 1 validator, 2 thành viên (NHTW + NHTM) và 1 đồng tiền do NHTW nước đó phát hành
    // Kiểu GenesisDoc['validators'][number] nghĩa là: MỘT phần tử của mảng validators trong GenesisDoc
    const validator: GenesisDoc['validators'][number] = {
      id: validatorId,
      name: demo.nodeName,
      country,
      publicKey: keys.validators[validatorId].publicKey,
    };
    const url = options.urls?.[validatorId];
    if (url) validator.url = url;
    genesis.validators.push(validator);

    genesis.members.push({
      address: centralBankAddress,
      id: centralBankId,
      name: demo.centralBank,
      role: 'central_bank',
      country,
    });
    genesis.members.push({ address: bankAddress, id: bankId, name: demo.bank, role: 'bank', country });

    const { code, name, decimals } = demo.currency;
    genesis.currencies.push({ code, name, decimals, issuer: centralBankAddress });
  }

  validateGenesisDoc(genesis);
  return genesis;
}

/** Kiểm tra genesis — ném lỗi kèm lý do nếu sai. Genesis sai thì node không được phép khởi động */
export function validateGenesisDoc(genesis: GenesisDoc): void {
  if (!genesis || typeof genesis !== 'object') throw new Error('genesis.json rỗng');

  const { chainId, genesisTime, params } = genesis;
  if (typeof chainId !== 'string' || !/^[a-z0-9][a-z0-9-]{2,63}$/.test(chainId)) {
    throw new Error('chainId không hợp lệ (chữ thường, số, gạch nối)');
  }
  if (!Number.isSafeInteger(genesisTime) || genesisTime <= 0) throw new Error('genesisTime không hợp lệ');
  if (!params || !Number.isInteger(params.maxTxPerBlock) || params.maxTxPerBlock < 1) {
    throw new Error('params.maxTxPerBlock không hợp lệ');
  }

  // Dựng thử sổ cái để kiểm tra toàn bộ luật nghiệp vụ (trùng mã, bên phát hành phải là NHTW…)
  WorldState.fromGenesis(genesis);
}

/**
 * Đọc genesis.json. Mọi node phải dùng CÙNG một file: khác chainId, thời điểm, validator hay
 * thành viên thì block #0 khác nhau. Riêng `params` không nằm trong block #0 nên lệch sẽ
 * không lộ ra ngay.
 */
export function loadGenesis(path: string): GenesisDoc {
  let genesis: GenesisDoc;
  try {
    genesis = JSON.parse(readFileSync(path, 'utf8')) as GenesisDoc;
  } catch (error) {
    throw new Error(`Không đọc được ${path}: ${(error as Error).message}`);
  }
  validateGenesisDoc(genesis);
  return genesis;
}
