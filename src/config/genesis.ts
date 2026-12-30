/* ═══════════════════════════════════════════════════════════════════════════
   [TV2 · SỔ CÁI]  genesis.ts — Cấu hình điểm khởi đầu chung (Block 0)
   ───────────────────────────────────────────────────────────────────────────
   • HÌNH DUNG NGOÀI ĐỜI:
                  Như biên bản thành lập liên minh (trang 0 của cuốn sổ) — chốt rõ 4 nước
                  tham gia, danh sách ngân hàng, đồng tiền và quyền của từng bên trước ngày chạy.
   • LÀM GÌ:      Tạo bộ khoá cho mạng mẫu 4 nước (VN, TH, SG, MY), dựng file cấu hình
                  khởi tạo genesis.json và kiểm tra file đó có hợp lệ không trước khi chạy node.
   • TẠI SAO CẦN: Mọi node khi mới bật lên phải bắt đầu từ CÙNG 1 điểm xuất phát giống hệt nhau
                  (cùng danh sách validator, thành viên, đồng tiền) thì sau này chạy giao dịch
                  mới khớp được số dư với nhau.

   • Ý CHÍNH CẦN NHỚ:
     - Mỗi nước có 3 khoá tách biệt quyền:
       1. Node validator (vn, th, sg, my): bỏ phiếu đồng thuận block và biểu quyết quản trị.
       2. Ví NHTW (cb-vn...): chỉ phát hành/thu hồi đồng tiền của nước mình (mint/burn).
       3. Ví NHTM (bank-vn...): chuyển tiền và hoán đổi ngoại tệ PvP.
     - Số dư ban đầu của mọi ví đều bằng 0 (tiền phải do NHTW tự phát hành qua lệnh mint).
     - Mọi tên ngân hàng trong mạng mẫu đều là GIẢ LẬP phục vụ demo.
   ═══════════════════════════════════════════════════════════════════════════ */
import { readFileSync } from 'node:fs';
import type { GenesisDoc } from '../types.js';
import { generateKeyPair, keyPairFromPassphrase, type KeyPair } from '../ledger/keys.js';
import { WorldState } from '../ledger/state.js';

/** Danh sách 4 nước mẫu (VN, TH, SG, MY) — mỗi nước có 1 validator, 1 đồng tiền, 1 NHTW và 1 NHTM */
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
];

/** Mã của node kiểm toán (chỉ giữ bản sao sổ cái để kiểm tra, không bỏ phiếu) */
export const AUDITOR_ID = 'auditor';

/** Toàn bộ khoá sinh ra cho mạng mẫu, chia làm 3 nhóm: validator, auditor và ví tổ chức */
export interface NetworkKeys {
  validators: Record<string, KeyPair>; // khoá node bỏ phiếu: vn, th, sg, my
  observers: Record<string, KeyPair>; // khoá node kiểm toán: auditor
  wallets: Record<string, KeyPair>; // khoá ví ngân hàng: cb-vn, bank-vn…
}

/**
 * LÀM GÌ: Sinh 1 cặp khoá — có `seed` thì sinh cố định (test/demo), không có thì sinh ngẫu nhiên (mạng thật).
 * TẠI SAO CẦN: Dùng chung 1 hàm cho cả test lẫn chạy thật.
 */
function makeKey(name: string, seed?: string): KeyPair {
  if (seed) return keyPairFromPassphrase(`${seed}/${name}`);
  return generateKeyPair();
}

/**
 * LÀM GÌ: Sinh đủ 13 cặp khoá cho mạng mẫu (mỗi nước 3 khoá: node, NHTW, NHTM + 1 khoá auditor).
 * TẠI SAO CẦN: Tách riêng 3 khoá mỗi nước để lộ 1 ví ngân hàng không ảnh hưởng quyền bỏ phiếu của node hay quyền phát hành tiền.
 */
export function generateNetworkKeys(seed?: string): NetworkKeys {
  const keys: NetworkKeys = { validators: {}, observers: {}, wallets: {} };
  for (const demo of DEMO_COUNTRIES) {
    const nodeId = demo.validatorId; // vd "vn"
    const centralBankId = `cb-${nodeId}`; // vd "cb-vn"
    const bankId = `bank-${nodeId}`; // vd "bank-vn"
    keys.validators[nodeId] = makeKey(`validator/${nodeId}`, seed);
    keys.wallets[centralBankId] = makeKey(`wallet/${centralBankId}`, seed);
    keys.wallets[bankId] = makeKey(`wallet/${bankId}`, seed);
  }
  keys.observers[AUDITOR_ID] = makeKey(`observer/${AUDITOR_ID}`, seed);
  return keys;
}

export interface BuildGenesisOptions {
  chainId: string; // mã riêng của mạng (chống lấy giao dịch mạng này phát lại ở mạng khác)
  genesisTime: number; // giờ cố định của block #0 để mọi node ra cùng hash block gốc
  keys: NetworkKeys;
  urls?: Record<string, string>; // địa chỉ mạng của từng validator: mã → url
  maxTxPerBlock?: number; // số giao dịch tối đa 1 block (mặc định 200)
}

/**
 * LÀM GÌ: Dựng đối tượng `GenesisDoc` cho mạng 4 nước (chỉ chứa khoá công khai và địa chỉ) rồi kiểm tra hợp lệ.
 * TẠI SAO CẦN: Để `balances: []` rỗng vì tiền không tự có sẵn — chỉ NHTW mới được phát hành (`mint`) sau khi nhận dự trữ thật.
 */
export function buildDemoGenesis(options: BuildGenesisOptions): GenesisDoc {
  const keys = options.keys;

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
    balances: [], // chưa ai có tiền, NHTW phát hành sau khi mạng chạy
  };

  // Mỗi nước góp 1 validator, 2 thành viên (NHTW + NHTM) và 1 đồng tiền do NHTW nước đó phát hành
  for (const demo of DEMO_COUNTRIES) {
    const nodeId = demo.validatorId;
    const centralBankId = `cb-${nodeId}`;
    const bankId = `bank-${nodeId}`;

    genesis.validators.push({
      id: nodeId,
      name: demo.nodeName,
      country: demo.country,
      publicKey: keys.validators[nodeId].publicKey,
      url: options.urls?.[nodeId],
    });

    genesis.members.push({
      address: keys.wallets[centralBankId].address,
      id: centralBankId,
      name: demo.centralBank,
      role: 'central_bank',
      country: demo.country,
    });
    genesis.members.push({
      address: keys.wallets[bankId].address,
      id: bankId,
      name: demo.bank,
      role: 'bank',
      country: demo.country,
    });

    genesis.currencies.push({
      code: demo.currency.code,
      name: demo.currency.name,
      decimals: demo.currency.decimals,
      issuer: keys.wallets[centralBankId].address, // chỉ NHTW nước đó được phát hành đồng tiền này
    });
  }

  validateGenesisDoc(genesis);
  return genesis;
}

/**
 * LÀM GÌ: Kiểm tra `GenesisDoc` (mã mạng, giờ gốc, tham số block và dựng thử `WorldState`), sai thì báo lỗi ngay.
 * TẠI SAO CẦN: Chặn không cho node khởi động với file `genesis.json` bị lỗi hoặc trùng mã.
 */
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

  // Dựng thử sổ cái: trùng mã, bên phát hành không phải NHTW… thì fromGenesis sẽ báo lỗi
  WorldState.fromGenesis(genesis);
}

/**
 * LÀM GÌ: Đọc file `genesis.json` từ đĩa và kiểm tra hợp lệ.
 * TẠI SAO CẦN: Cả 5 node dùng chung 1 file này để chắc chắn có cùng block #0 và cùng sổ cái ban đầu.
 */
export function loadGenesis(path: string): GenesisDoc {
  let genesis: GenesisDoc;
  try {
    genesis = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(`Không đọc được ${path}: ${(error as Error).message}`);
  }
  validateGenesisDoc(genesis);
  return genesis;
}
