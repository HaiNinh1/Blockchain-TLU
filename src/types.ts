/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 3 · CẤU TRÚC DỮ LIỆU]  types.ts — Từ điển kiểu dữ liệu của toàn hệ thống
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Định nghĩa hình dạng của mọi thứ chạy trong mạng thanh
                       toán liên ngân hàng: thành viên, đồng tiền, giao dịch,
                       block, lá phiếu, đề xuất block, bản tin mạng, genesis.
   • Ai gọi file này?  Tất cả các file khác.
   • File này gọi ai?  Không gọi ai (chỉ khai báo kiểu).

   👉 BỐI CẢNH NGHIỆP VỤ (đọc trước khi đọc code):
      • Mỗi quốc gia tham gia có MỘT ngân hàng trung ương (NHTW). NHTW chạy một
        node validator và là bên DUY NHẤT được phát hành (mint) / thu hồi (burn)
        token của đồng tiền nước mình — token luôn được bảo chứng 1:1 bằng tiền
        thật mà ngân hàng thương mại đã nộp ngoài chuỗi.
      • Ngân hàng thương mại là thành viên: giữ số dư nhiều đồng tiền, chuyển
        tiền xuyên biên giới, đổi ngoại tệ bằng hoán đổi hai vế đồng thời (PvP).
      • Không ai một mình kiểm soát sổ cái: mỗi block cần ≥ 2/3 validator ký.
   ═══════════════════════════════════════════════════════════════════════════ */

/** Phiếu trắng: "tôi không đồng ý block nào ở vòng này". */
export const NIL = 'NIL';

/**
 * Số tiền: số nguyên KHÔNG ÂM tính theo đơn vị nhỏ nhất của đồng tiền,
 * viết dưới dạng chuỗi thập phân. Ví dụ 1.500,25 THB (2 chữ số lẻ) = "150025".
 * Dùng chuỗi + BigInt thay cho number để không bao giờ có lỗi làm tròn số thực.
 */
export type Amount = string;

/* ───────────────────────────────────────────────────────────────────────────
   1. THÀNH VIÊN, ĐỒNG TIỀN, VALIDATOR
   ─────────────────────────────────────────────────────────────────────────── */

/** central_bank = NHTW (phát hành tiền) · bank = ngân hàng thương mại */
export type MemberRole = 'central_bank' | 'bank';

/** Một tổ chức đã được liên minh chấp nhận (đã KYC) — chỉ thành viên mới được giao dịch */
export interface Member {
  /** Địa chỉ tài khoản trên chuỗi (0x + 40 hex, suy ra từ khoá công khai) */
  address: string;
  /** Mã ngắn, duy nhất, dễ gõ: "cb-vn", "bank-th"… */
  id: string;
  name: string;
  role: MemberRole;
  /** Mã quốc gia ISO 3166-1 alpha-2: VN, TH, SG, MY… */
  country: string;
  /** Bị đóng băng (theo quyết định quản trị) thì không gửi/nhận được tiền */
  frozen: boolean;
}

/** Một đồng tiền được token hoá trên chuỗi */
export interface Currency {
  /** Mã ISO 4217: VND, THB… */
  code: string;
  name: string;
  /** Số chữ số lẻ: VND = 0, THB = 2 */
  decimals: number;
  /** Địa chỉ bên phát hành — NHTW của nước đó, bên DUY NHẤT được mint/burn */
  issuer: string;
  /** Tổng lượng token đang lưu hành (phải khớp số dự trữ NHTW công bố) */
  totalSupply: Amount;
}

/** Validator = node có quyền bỏ phiếu (mỗi nước một node, do NHTW vận hành) */
export interface ValidatorInfo {
  id: string;
  name: string;
  country: string;
  publicKey: string;
  /** Địa chỉ suy ra từ publicKey — dùng làm "người gửi" của giao dịch quản trị */
  address: string;
  /** Gợi ý địa chỉ mạng; cấu hình node có thể ghi đè */
  url?: string;
}

/** Node quan sát (cơ quan giám sát, kiểm toán): được tải chuỗi nhưng không bỏ phiếu */
export interface ObserverInfo {
  id: string;
  name: string;
  publicKey: string;
}

/* ───────────────────────────────────────────────────────────────────────────
   2. HOÁN ĐỔI NGOẠI TỆ (PvP) VÀ QUẢN TRỊ
   ─────────────────────────────────────────────────────────────────────────── */

/** Một vế thanh toán: bao nhiêu tiền của đồng tiền nào */
export interface Leg {
  currency: string;
  amount: Amount;
}

/**
 * Lệnh chào hoán đổi đang mở. Vế "give" của bên chào đã bị KHOÁ (escrow) ngay khi
 * chào, nên khi đối tác chấp nhận, hai vế chuyển cùng lúc — không ai trả trước.
 */
export interface SwapOffer {
  /** = hash của giao dịch swap_offer đã tạo ra lệnh này */
  id: string;
  maker: string;
  counterparty: string;
  give: Leg;
  receive: Leg;
  /** Hết hạn (ms) — so với timestamp của block */
  expiresAt: number;
  createdHeight: number;
}

/** Các quyết định của liên minh — mỗi quyết định cần ≥ 2/3 validator đồng ý */
export type GovAction =
  | { type: 'add_member'; member: Omit<Member, 'frozen'> }
  | { type: 'set_frozen'; address: string; frozen: boolean; reason: string }
  | { type: 'add_currency'; currency: Omit<Currency, 'totalSupply'> }
  | { type: 'add_validator'; validator: Omit<ValidatorInfo, 'address'> }
  | { type: 'remove_validator'; id: string }
  | { type: 'add_observer'; observer: ObserverInfo }
  | { type: 'remove_observer'; id: string };

/** Đề xuất quản trị đang chờ đủ phiếu */
export interface GovProposal {
  /** = hash của giao dịch gov_propose */
  id: string;
  action: GovAction;
  /** id validator đề xuất */
  proposer: string;
  /** id các validator đã đồng ý (gồm cả người đề xuất) */
  approvals: string[];
  createdHeight: number;
}

/* ───────────────────────────────────────────────────────────────────────────
   3. GIAO DỊCH — 8 loại, cùng một "phong bì" có chữ ký
   ─────────────────────────────────────────────────────────────────────────── */

export interface TransferPayload {
  to: string;
  currency: string;
  amount: Amount;
  /** Mã lệnh do ngân hàng tự đặt, duy nhất theo người gửi → gửi lại không bị ghi trùng */
  paymentId: string;
  /** Nội dung/mã tham chiếu để đối soát với hệ thống lõi của ngân hàng */
  reference: string;
}

export interface MintPayload {
  to: string;
  currency: string;
  amount: Amount;
  reference: string;
}

export interface BurnPayload {
  currency: string;
  amount: Amount;
  reference: string;
}

export interface SwapOfferPayload {
  counterparty: string;
  give: Leg;
  receive: Leg;
  expiresAt: number;
}

export interface OfferRefPayload {
  offerId: string;
}

export interface GovProposePayload {
  action: GovAction;
}

export interface GovApprovePayload {
  proposalId: string;
}

/** Bảng tra: loại giao dịch → kiểu nội dung tương ứng */
export interface TxPayloadMap {
  transfer: TransferPayload;       // chuyển tiền
  mint: MintPayload;               // NHTW phát hành token
  burn: BurnPayload;               // NHTW thu hồi token
  swap_offer: SwapOfferPayload;    // chào hoán đổi (khoá vế của mình)
  swap_accept: OfferRefPayload;    // chấp nhận → hai vế chuyển đồng thời
  swap_cancel: OfferRefPayload;    // huỷ chào → hoàn tiền đã khoá
  gov_propose: GovProposePayload;  // validator đề xuất quyết định quản trị
  gov_approve: GovApprovePayload;  // validator đồng ý đề xuất
}

export type TxType = keyof TxPayloadMap;

/** Phần nội dung được ký của giao dịch */
export interface TxBody<K extends TxType = TxType> {
  /** Mã mạng — chặn việc lấy giao dịch đã ký ở mạng thử đem sang mạng thật */
  chainId: string;
  type: K;
  /** Địa chỉ người gửi (phải khớp publicKey) */
  from: string;
  /** Số thứ tự giao dịch của người gửi: 0, 1, 2… — chống gửi lại (replay) */
  nonce: number;
  timestamp: number;
  payload: TxPayloadMap[K];
  /** Khoá công khai của người gửi (hex) */
  publicKey: string;
}

/** Giao dịch đầy đủ: nội dung + chữ ký + hash */
export type TxOf<K extends TxType> = TxBody<K> & {
  /** Chữ ký Ed25519 lên nội dung */
  signature: string;
  /** SHA-256 của nội dung — mã định danh giao dịch */
  hash: string;
};

/** Hợp của 8 loại giao dịch — `switch (tx.type)` sẽ tự thu hẹp kiểu payload */
export type Transaction = { [K in TxType]: TxOf<K> }[TxType];

/* ───────────────────────────────────────────────────────────────────────────
   4. BLOCK
   ─────────────────────────────────────────────────────────────────────────── */

/** Phần ĐẦU của block — chỉ phần này được băm ra block hash */
export interface BlockHeader {
  chainId: string;
  /** Số thứ tự block. Genesis = 0 */
  height: number;
  /** Vòng bỏ phiếu lúc block được tạo */
  round: number;
  /** Hash block trước — sợi dây nối các block thành chuỗi */
  prevHash: string;
  timestamp: number;
  /** id validator đã tạo block */
  proposer: string;
  /** Gốc cây Merkle của danh sách giao dịch */
  txRoot: string;
  /** Hash toàn bộ sổ cái SAU khi áp dụng block — mọi node phải ra cùng giá trị */
  stateRoot: string;
  /** Hash tập validator có quyền ký block này */
  validatorsHash: string;
}

export interface Block {
  header: BlockHeader;
  /** = SHA-256(header) */
  hash: string;
  /** Chữ ký của validator tạo block lên block hash — không ai giả làm leader được */
  proposerSignature: string;
  transactions: Transaction[];
  /**
   * BẰNG CHỨNG ĐỒNG THUẬN: ≥ 2/3 phiếu precommit cùng một vòng cho block này.
   * Không nằm trong hash vì validator ký LÊN hash (tránh phụ thuộc vòng tròn).
   */
  commitVotes: Vote[];
}

/* ───────────────────────────────────────────────────────────────────────────
   5. ĐỒNG THUẬN — lá phiếu và đề xuất block
   ─────────────────────────────────────────────────────────────────────────── */

/**
 *  • prevote   (vòng 1) = "block này hợp lệ, tôi đồng ý"
 *  • precommit (vòng 2) = "tôi đã thấy ≥ 2/3 mạng đồng ý, tôi cam kết (và KHOÁ)"
 */
export type VoteType = 'prevote' | 'precommit';

export interface Vote {
  chainId: string;
  type: VoteType;
  height: number;
  round: number;
  /** Hash block được bầu, hoặc NIL */
  blockHash: string;
  validatorId: string;
  signature: string;
}

/**
 * Đề xuất block của leader cho một vòng. Có chữ ký riêng của leader.
 * polRound ≥ 0 nghĩa là "block này đã được ≥ 2/3 prevote ở vòng polRound"
 * (leader đề xuất lại block cũ để mạng có thể chốt nó — xem engine.ts).
 */
export interface Proposal {
  chainId: string;
  height: number;
  round: number;
  polRound: number;
  blockHash: string;
  proposer: string;
  signature: string;
  block: Block;
}

/** Ba loại bản tin các node đẩy cho nhau */
export type P2PMessage =
  | { type: 'proposal'; payload: Proposal }
  | { type: 'vote'; payload: Vote }
  | { type: 'tx'; payload: Transaction };

/** Các bước trong một vòng đồng thuận */
export type ConsensusStep = 'propose' | 'prevote' | 'precommit' | 'commit';

/* ───────────────────────────────────────────────────────────────────────────
   6. GENESIS — điểm khởi đầu chung của cả mạng (file genesis.json)
   ─────────────────────────────────────────────────────────────────────────── */

export interface GenesisParams {
  /** Số giao dịch tối đa trong một block (luật đồng thuận — mọi node giống nhau) */
  maxTxPerBlock: number;
}

export interface GenesisDoc {
  chainId: string;
  /** Mốc thời gian của block #0 (ms) */
  genesisTime: number;
  params: GenesisParams;
  validators: Omit<ValidatorInfo, 'address'>[];
  observers: ObserverInfo[];
  members: Omit<Member, 'frozen'>[];
  currencies: Omit<Currency, 'totalSupply'>[];
  /** Số dư ban đầu (thường để trống — NHTW sẽ mint sau khi mạng chạy) */
  balances?: { address: string; currency: string; amount: Amount }[];
}
