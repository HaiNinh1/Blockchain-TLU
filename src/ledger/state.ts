/* ═══════════════════════════════════════════════════════════════════════════
   [TV2 · SỔ CÁI]  state.ts — Sổ cái trung tâm và toàn bộ luật nghiệp vụ
   ───────────────────────────────────────────────────────────────────────────
   • HÌNH DUNG NGOÀI ĐỜI:
                  Như cuốn sổ kế toán tổng 8 trang kèm bộ luật nghiệp vụ mà cả 4 nước
                  cùng giữ giống hệt nhau để tự ghi sổ và đối chiếu số dư từng đồng.
   • LÀM GÌ:      Lưu toàn bộ trạng thái hiện tại của mạng (số dư các ngân hàng, danh sách
                  thành viên, đồng tiền, lệnh hoán đổi PvP, đề xuất quản trị) và xử lý
                  luật nghiệp vụ (kiểm tra lớp 2) cho đủ 8 loại giao dịch.
   • TẠI SAO CẦN: Đây là "bộ não kế toán" của blockchain. Mọi node trong mạng đều chạy
                  đúng file này trên cùng các block để tự tính ra cùng một bảng số dư giống hệt nhau.

   • Ý CHÍNH CẦN NHỚ:
     - 8 nghiệp vụ gồm: chuyển tiền (transfer), phát hành/thu hồi (mint/burn),
       hoán đổi ngoại tệ PvP an toàn (swap_offer/accept/cancel), và bỏ phiếu quản trị
       đạt >= 2/3 validator (gov_propose/approve).
     - Nguyên tắc "kiểm tra hết rồi mới ghi": sai bất kỳ điều kiện nào thì từ chối luôn,
       không làm thay đổi một số liệu nào trên sổ cái.
     - Không dùng giờ máy (Date.now) hay số ngẫu nhiên mà lấy giờ của block (ctx.time),
       để 4 node ở 4 nước luôn tính ra stateRoot (dấu vân tay sổ cái) giống hệt nhau.
   ═══════════════════════════════════════════════════════════════════════════ */
import { hashObject } from '../core/hash.js';
import type {
  Amount,
  Currency,
  GenesisDoc,
  GovAction,
  GovProposal,
  Member,
  ObserverInfo,
  SwapOffer,
  Transaction,
  TxOf,
  ValidatorInfo,
} from '../types.js';
import { addAmount, formatUnits, isLess, subAmount } from './amount.js';
import { addressFromPublicKey } from './keys.js';
import { validateGovActionShape, validateTransaction } from './transaction.js';

/** Thông tin của block chứa giao dịch — dùng `ctx.time` thay `Date.now()` để mọi node tính ra cùng kết quả */
export interface TxContext {
  height: number; // số thứ tự block
  time: number; // giờ của block (mili giây)
}

/** Một tài khoản (giữ số thứ tự `nonce` và số dư nhiều đồng tiền cùng lúc) */
export interface AccountState {
  nonce: number; // số giao dịch đã gửi, cũng là nonce của giao dịch kế tiếp
  balances: Record<string, Amount>; // mã tiền → số dư, vd { VND: "5000000", THB: "150025" }
}

/** Toàn bộ sổ cái dạng object thường (không chứa Map) để lưu đĩa và băm ra `stateRoot` */
export interface StateSnapshot {
  chainId: string;
  accounts: Record<string, AccountState>;
  members: Record<string, Member>;
  currencies: Record<string, Currency>;
  validators: ValidatorInfo[];
  observers: ObserverInfo[];
  offers: Record<string, SwapOffer>;
  proposals: Record<string, GovProposal>;
  payments: Record<string, string>;
}

/** LÀM GÌ: Cắt 10 ký tự đầu của địa chỉ hoặc mã băm cho thông báo lỗi đỡ dài */
function short(text: string): string {
  return text.slice(0, 10);
}

export class WorldState {
  readonly chainId: string;

  // 8 bảng dữ liệu của sổ cái trong RAM:
  private accounts = new Map<string, AccountState>(); // địa chỉ → tài khoản (nonce + số dư nhiều đồng tiền)
  private members = new Map<string, Member>(); // địa chỉ → thành viên (NHTW / NHTM)
  private currencies = new Map<string, Currency>(); // mã tiền → thông tin đồng tiền & tổng cung
  private validators: ValidatorInfo[] = []; // danh sách validator hiện tại
  private observers: ObserverInfo[] = []; // danh sách node kiểm toán (auditor)
  private offers = new Map<string, SwapOffer>(); // mã lệnh chào → lệnh PvP đang mở & giữ tiền khoá
  private proposals = new Map<string, GovProposal>(); // mã đề xuất → đề xuất quản trị đang chờ đủ phiếu
  private payments = new Map<string, string>(); // "địa chỉ gửi:paymentId" → mã giao dịch đã dùng

  constructor(chainId: string) {
    this.chainId = chainId;
  }

  /* ═════════════════════════════════════════════════════════════════════════
     TẠO SỔ CÁI, SAO CHÉP, TÍNH STATEROOT
     ═════════════════════════════════════════════════════════════════════════ */

  /**
   * LÀM GÌ: Dựng sổ cái ban đầu từ `genesis.json` (nạp validator, auditor, thành viên, đồng tiền và số dư).
   * TẠI SAO CẦN: Kiểm tra chặt từng mục giống luật quản trị để chặn file genesis bị sai ngay lúc khởi động.
   */
  static fromGenesis(genesis: GenesisDoc): WorldState {
    const state = new WorldState(genesis.chainId);
    if (!genesis.validators?.length) throw new Error('Genesis phải có ít nhất 1 validator');

    // Thêm thành viên trước đồng tiền vì đồng tiền cần bên phát hành là thành viên NHTW
    for (const validator of genesis.validators) {
      state.applyGenesisAction(`validator ${validator.id}`, { type: 'add_validator', validator });
    }
    for (const observer of genesis.observers ?? []) {
      state.applyGenesisAction(`node quan sát ${observer.id}`, { type: 'add_observer', observer });
    }
    for (const member of genesis.members ?? []) {
      state.applyGenesisAction(`thành viên ${member.id}`, { type: 'add_member', member });
    }
    for (const currency of genesis.currencies ?? []) {
      state.applyGenesisAction(`đồng tiền ${currency.code}`, { type: 'add_currency', currency });
    }

    // Số dư ban đầu (mạng mẫu để trống, NHTW tự phát hành sau)
    for (const entry of genesis.balances ?? []) {
      const currency = state.currencies.get(entry.currency);
      if (!currency) throw new Error(`Genesis — số dư dùng đồng tiền lạ ${entry.currency}`);
      if (!state.members.has(entry.address)) {
        throw new Error(`Genesis — số dư cho địa chỉ không phải thành viên ${entry.address}`);
      }
      state.credit(entry.address, entry.currency, entry.amount);
      currency.totalSupply = addAmount(currency.totalSupply, entry.amount);
    }
    return state;
  }

  /** LÀM GÌ: Kiểm tra và nạp 1 mục của genesis theo đúng luật quản trị (nhưng không cần bỏ phiếu) */
  private applyGenesisAction(label: string, action: GovAction): void {
    const shapeError = validateGovActionShape(action);
    if (shapeError) throw new Error(`Genesis — ${label}: ${shapeError}`);
    const error = this.checkGovAction(action);
    if (error) throw new Error(`Genesis — ${label}: ${error}`);
    this.executeGov(action);
  }

  /**
   * LÀM GÌ: Đổi toàn bộ sổ cái sang object thường (sao chép sâu bằng `structuredClone`).
   * TẠI SAO CẦN: Dùng để lưu xuống SQLite, tính `stateRoot` và sao chép mà không sợ sửa nhầm dữ liệu thật.
   */
  snapshot(): StateSnapshot {
    return structuredClone({
      chainId: this.chainId,
      accounts: Object.fromEntries(this.accounts),
      members: Object.fromEntries(this.members),
      currencies: Object.fromEntries(this.currencies),
      validators: this.validators,
      observers: this.observers,
      offers: Object.fromEntries(this.offers),
      proposals: Object.fromEntries(this.proposals),
      payments: Object.fromEntries(this.payments),
    });
  }

  /** LÀM GÌ: Dựng lại sổ cái `WorldState` từ object `StateSnapshot` (ngược với `snapshot`) */
  static fromSnapshot(snapshot: StateSnapshot): WorldState {
    const copy = structuredClone(snapshot);
    const state = new WorldState(copy.chainId);
    state.accounts = new Map(Object.entries(copy.accounts));
    state.members = new Map(Object.entries(copy.members));
    state.currencies = new Map(Object.entries(copy.currencies));
    state.validators = copy.validators;
    state.observers = copy.observers;
    state.offers = new Map(Object.entries(copy.offers));
    state.proposals = new Map(Object.entries(copy.proposals));
    state.payments = new Map(Object.entries(copy.payments));
    return state;
  }

  /**
   * LÀM GÌ: Tạo bản sao độc lập của sổ cái hiện tại.
   * TẠI SAO CẦN: Dùng làm sổ nháp để chạy thử giao dịch/block mà không làm hỏng sổ thật.
   */
  clone(): WorldState {
    return WorldState.fromSnapshot(this.snapshot());
  }

  /**
   * LÀM GÌ: Băm toàn bộ sổ cái thành 1 mã `stateRoot` duy nhất (ghi vào header block).
   * TẠI SAO CẦN: Hai node chỉ cần lệch nhau 1 đồng thì `stateRoot` khác ngay → phát hiện sai lệch tức thì.
   */
  stateRoot(): string {
    return hashObject(this.snapshot());
  }

  /* ═════════════════════════════════════════════════════════════════════════
     ĐỌC DỮ LIỆU
     ═════════════════════════════════════════════════════════════════════════ */

  /** LÀM GÌ: Lấy `nonce` kế tiếp của địa chỉ này (chưa gửi lần nào thì là 0) */
  getNonce(address: string): number {
    return this.accounts.get(address)?.nonce ?? 0;
  }

  /** LÀM GÌ: Lấy số dư của 1 đồng tiền (chưa có thì trả "0") */
  getBalance(address: string, currency: string): Amount {
    return this.accounts.get(address)?.balances[currency] ?? '0';
  }

  /** LÀM GÌ: Lấy bảng số dư tất cả đồng tiền của 1 địa chỉ (trả bản sao chống sửa gốc) */
  getBalances(address: string): Record<string, Amount> {
    const account = this.accounts.get(address);
    if (!account) return {};
    return { ...account.balances };
  }

  /** LÀM GÌ: Tìm thành viên theo địa chỉ ví */
  getMember(address: string): Member | undefined {
    return this.members.get(address);
  }

  /** LÀM GÌ: Lấy danh sách mọi thành viên, sắp theo mã */
  listMembers(): Member[] {
    return [...this.members.values()].sort((a, b) => a.id.localeCompare(b.id));
  }

  /** LÀM GÌ: Tìm thành viên theo mã dễ đọc (vd "bank-vn") */
  memberById(id: string): Member | undefined {
    return [...this.members.values()].find((member) => member.id === id);
  }

  /** LÀM GÌ: Tìm thông tin đồng tiền theo mã (vd "VND") */
  getCurrency(code: string): Currency | undefined {
    return this.currencies.get(code);
  }

  /** LÀM GÌ: Lấy danh sách mọi đồng tiền, sắp theo mã */
  listCurrencies(): Currency[] {
    return [...this.currencies.values()].sort((a, b) => a.code.localeCompare(b.code));
  }

  /** LÀM GÌ: Lấy bản sao danh sách validator hiện tại */
  getValidators(): ValidatorInfo[] {
    return structuredClone(this.validators);
  }

  /** LÀM GÌ: Tìm validator theo địa chỉ ví (dùng kiểm tra quyền quản trị) */
  validatorByAddress(address: string): ValidatorInfo | undefined {
    return this.validators.find((validator) => validator.address === address);
  }

  /** LÀM GÌ: Lấy bản sao danh sách node quan sát (auditor) */
  getObservers(): ObserverInfo[] {
    return structuredClone(this.observers);
  }

  /** LÀM GÌ: Tìm 1 lệnh chào PvP đang mở theo mã lệnh */
  getOffer(id: string): SwapOffer | undefined {
    return this.offers.get(id);
  }

  /** LÀM GÌ: Liệt kê mọi lệnh chào PvP đang mở (cũ đứng trước) */
  listOffers(): SwapOffer[] {
    return [...this.offers.values()].sort(olderFirst);
  }

  /** LÀM GÌ: Tìm 1 đề xuất quản trị đang chờ theo mã đề xuất */
  getProposal(id: string): GovProposal | undefined {
    return this.proposals.get(id);
  }

  /** LÀM GÌ: Liệt kê mọi đề xuất quản trị đang chờ (cũ đứng trước) */
  listProposals(): GovProposal[] {
    return [...this.proposals.values()].sort(olderFirst);
  }

  /**
   * LÀM GÌ: Tra xem người gửi này đã dùng `paymentId` này ở giao dịch nào chưa.
   * TẠI SAO CẦN: Dùng khoá `from:paymentId` để chống cùng 1 ngân hàng gửi trùng hoá đơn mà không ảnh hưởng ngân hàng khác.
   */
  paymentTx(from: string, paymentId: string): string | undefined {
    return this.payments.get(`${from}:${paymentId}`);
  }

  /**
   * LÀM GÌ: Tính số phiếu tối thiểu để thông qua đề xuất quản trị (`⌊2N/3⌋ + 1`).
   * TẠI SAO CẦN: Có 4 validator cần 3 phiếu; nếu quản trị thêm validator thứ 5 thì tự đổi thành 4 phiếu.
   */
  govQuorum(): number {
    return Math.floor((2 * this.validators.length) / 3) + 1;
  }

  /**
   * LÀM GÌ: Tính tổng số tiền đang bị khoá trong các lệnh chào PvP theo từng đồng tiền.
   * TẠI SAO CẦN: Để kiểm toán bất biến: tổng cung luôn bằng tổng số dư các ví cộng với tiền đang khoá.
   */
  escrowed(): Record<string, Amount> {
    const totals: Record<string, Amount> = {};
    for (const offer of this.offers.values()) {
      const currency = offer.give.currency;
      const oldTotal = totals[currency] ?? '0';
      totals[currency] = addAmount(oldTotal, offer.give.amount);
    }
    return totals;
  }

  /* ═════════════════════════════════════════════════════════════════════════
     ÁP DỤNG GIAO DỊCH
     ═════════════════════════════════════════════════════════════════════════ */

  /**
   * LÀM GÌ: Kiểm tra lớp 1, kiểm tra `nonce` rồi chạy luật nghiệp vụ cho 1 giao dịch; thành công mới tăng `nonce + 1`.
   * TẠI SAO CẦN: Nếu bị từ chối ở bất kỳ bước nào thì sổ cái và `nonce` không hề thay đổi.
   */
  applyTransaction(tx: Transaction, ctx: TxContext): string | null {
    // ① Lớp 1: định dạng, mã mạng, mã băm, chữ ký
    const invalid = validateTransaction(tx, this.chainId);
    if (invalid) return invalid;

    // ② Chống gửi lại giao dịch cũ (replay): nonce phải đúng số kế tiếp
    const nonce = this.getNonce(tx.from);
    if (tx.nonce !== nonce) return `Nonce sai: cần ${nonce}, nhận ${tx.nonce}`;

    // ③ Lớp 2: chạy luật nghiệp vụ
    const rejectedReason = this.execute(tx, ctx);
    if (rejectedReason) return rejectedReason;

    // ④ Thành công thì tăng nonce
    this.getOrCreateAccount(tx.from).nonce += 1;
    return null;
  }

  /**
   * LÀM GÌ: Áp dụng cả danh sách giao dịch theo kiểu "tất cả hoặc không" (chạy trên bản nháp `clone()` trước).
   * TẠI SAO CẦN: Hỏng 1 giao dịch thì huỷ cả danh sách, sổ thật không bị cập nhật nửa vời.
   */
  applyTransactions(txs: Transaction[], ctx: TxContext): string | null {
    const draft = this.clone();
    for (const tx of txs) {
      const error = draft.applyTransaction(tx, ctx);
      if (error) return `Giao dịch ${short(tx.hash)} (${tx.type}) lỗi: ${error}`;
    }
    Object.assign(this, draft); // tất cả đều qua → chép bản nháp đè lên sổ thật
    return null;
  }

  /** LÀM GÌ: Chọn đúng hàm xử lý luật nghiệp vụ cho 1 trong 8 loại giao dịch */
  private execute(tx: Transaction, ctx: TxContext): string | null {
    switch (tx.type) {
      case 'transfer':
        return this.applyTransfer(tx);
      case 'mint':
        return this.applyMint(tx);
      case 'burn':
        return this.applyBurn(tx);
      case 'swap_offer':
        return this.applySwapOffer(tx, ctx);
      case 'swap_accept':
        return this.applySwapAccept(tx, ctx);
      case 'swap_cancel':
        return this.applySwapCancel(tx);
      case 'gov_propose':
        return this.applyGovPropose(tx, ctx);
      case 'gov_approve':
        return this.applyGovApprove(tx);
    }
  }

  /**
   * LÀM GÌ: Chuyển tiền giữa 2 thành viên — kiểm tra quyền, đồng tiền, `paymentId`, đủ số dư rồi trừ/cộng tiền.
   * TẠI SAO CẦN: Lưu `paymentId` đã dùng để chống lỗi mạng gửi trùng hoá đơn (dù mang `nonce` mới vẫn không bị trừ tiền 2 lần).
   */
  private applyTransfer(tx: TxOf<'transfer'>): string | null {
    const { to, currency: code, amount, paymentId } = tx.payload;

    // KIỂM TRA
    const senderError = this.requireActive(tx.from, 'Người gửi');
    if (senderError) return senderError;
    const receiverError = this.requireActive(to, 'Người nhận');
    if (receiverError) return receiverError;

    const currency = this.currencies.get(code);
    if (!currency) return `Đồng tiền ${code} chưa được liên minh chấp nhận`;

    const usedBy = this.paymentTx(tx.from, paymentId);
    if (usedBy) return `paymentId "${paymentId}" đã được dùng ở giao dịch ${short(usedBy)} — không ghi trùng`;

    const balance = this.getBalance(tx.from, code);
    if (isLess(balance, amount)) {
      const have = formatUnits(balance, currency.decimals);
      const need = formatUnits(amount, currency.decimals);
      return `Số dư ${code} không đủ: có ${have}, cần ${need}`;
    }

    // GHI
    this.debit(tx.from, code, amount);
    this.credit(to, code, amount);
    this.payments.set(`${tx.from}:${paymentId}`, tx.hash);
    return null;
  }

  /**
   * LÀM GÌ: Phát hành thêm tiền vào tài khoản người nhận và tăng tổng cung (`totalSupply`).
   * TẠI SAO CẦN: Chỉ NHTW phát hành đồng tiền đó mới được làm — bảo vệ chủ quyền tiền tệ 1:1 của từng nước.
   */
  private applyMint(tx: TxOf<'mint'>): string | null {
    const { to, currency: code, amount } = tx.payload;

    // KIỂM TRA
    const currency = this.currencies.get(code);
    if (!currency) return `Đồng tiền ${code} chưa được liên minh chấp nhận`;
    if (currency.issuer !== tx.from) {
      const issuerId = this.members.get(currency.issuer)?.id ?? currency.issuer;
      return `Chỉ bên phát hành của ${code} (${issuerId}) được phát hành`;
    }
    const issuerError = this.requireActive(tx.from, 'Bên phát hành');
    if (issuerError) return issuerError;
    const receiverError = this.requireActive(to, 'Người nhận');
    if (receiverError) return receiverError;

    // GHI
    this.credit(to, code, amount);
    currency.totalSupply = addAmount(currency.totalSupply, amount);
    return null;
  }

  /**
   * LÀM GÌ: Thu hồi/huỷ tiền từ chính ví của NHTW phát hành và giảm tổng cung (`totalSupply`).
   * TẠI SAO CẦN: Ngược lại với phát hành; NHTW chỉ được đốt số tiền chính mình đang giữ.
   */
  private applyBurn(tx: TxOf<'burn'>): string | null {
    const { currency: code, amount } = tx.payload;

    // KIỂM TRA
    const currency = this.currencies.get(code);
    if (!currency) return `Đồng tiền ${code} chưa được liên minh chấp nhận`;
    if (currency.issuer !== tx.from) return `Chỉ bên phát hành của ${code} được thu hồi`;
    const issuerError = this.requireActive(tx.from, 'Bên phát hành');
    if (issuerError) return issuerError;
    const balance = this.getBalance(tx.from, code);
    if (isLess(balance, amount)) return `Bên phát hành chỉ giữ ${formatUnits(balance, currency.decimals)} ${code}`;

    // GHI
    this.debit(tx.from, code, amount);
    currency.totalSupply = subAmount(currency.totalSupply, amount);
    return null;
  }

  /**
   * LÀM GÌ: Hoán đổi PvP bước 1 — tạo lệnh chào và KHOÁ ngay tiền vế đi (`give`) khỏi ví bên chào.
   * TẠI SAO CẦN: Khoá trước tiền để đảm bảo bên chào không tiêu mất số tiền này trong lúc chờ đối tác chấp nhận.
   */
  private applySwapOffer(tx: TxOf<'swap_offer'>, ctx: TxContext): string | null {
    const { counterparty, give, receive, expiresAt } = tx.payload;

    // KIỂM TRA
    const makerError = this.requireActive(tx.from, 'Bên chào');
    if (makerError) return makerError;
    const counterpartyError = this.requireActive(counterparty, 'Đối tác');
    if (counterpartyError) return counterpartyError;

    const giveCurrency = this.currencies.get(give.currency);
    const receiveCurrency = this.currencies.get(receive.currency);
    if (!giveCurrency || !receiveCurrency) return 'Có đồng tiền chưa được liên minh chấp nhận';

    if (expiresAt <= ctx.time) return 'Lệnh chào đã hết hạn ngay khi vào block';

    const balance = this.getBalance(tx.from, give.currency);
    if (isLess(balance, give.amount)) {
      const have = formatUnits(balance, giveCurrency.decimals);
      const need = formatUnits(give.amount, giveCurrency.decimals);
      return `Số dư ${give.currency} không đủ để khoá: có ${have}, cần ${need}`;
    }

    // GHI: trừ tiền ví bên chào để khoá vào bảng `offers`
    this.debit(tx.from, give.currency, give.amount);
    this.offers.set(tx.hash, {
      id: tx.hash,
      maker: tx.from,
      counterparty: counterparty,
      give: { ...give },
      receive: { ...receive },
      expiresAt: expiresAt,
      createdHeight: ctx.height,
    });
    return null;
  }

  /**
   * LÀM GÌ: Hoán đổi PvP bước 2 — chuyển đồng thời cả 2 vế tiền trong cùng 1 giao dịch.
   * TẠI SAO CẦN: Loại bỏ rủi ro một bên trả rồi mà bên kia không trả (rủi ro Herstatt); thiếu tiền thì không vế nào chạy.
   */
  private applySwapAccept(tx: TxOf<'swap_accept'>, ctx: TxContext): string | null {
    // KIỂM TRA
    const offer = this.offers.get(tx.payload.offerId);
    if (!offer) return 'Lệnh chào không tồn tại hoặc đã đóng';
    if (offer.counterparty !== tx.from) return 'Chỉ đối tác được chỉ định mới chấp nhận được lệnh chào này';

    const accepterError = this.requireActive(tx.from, 'Bên chấp nhận');
    if (accepterError) return accepterError;
    const makerError = this.requireActive(offer.maker, 'Bên chào');
    if (makerError) return makerError;

    if (ctx.time > offer.expiresAt) return 'Lệnh chào đã hết hạn';

    const { give, receive } = offer;
    const balance = this.getBalance(tx.from, receive.currency);
    if (isLess(balance, receive.amount)) {
      const decimals = this.currencies.get(receive.currency)?.decimals ?? 0;
      const have = formatUnits(balance, decimals);
      const need = formatUnits(receive.amount, decimals);
      return `Số dư ${receive.currency} không đủ: có ${have}, cần ${need} — không vế nào được chuyển`;
    }

    // GHI — hai vế đổi chủ cùng lúc
    this.debit(tx.from, receive.currency, receive.amount);
    this.credit(offer.maker, receive.currency, receive.amount);
    this.credit(tx.from, give.currency, give.amount); // tiền đã trừ lúc chào nên giờ chỉ cộng cho bên chấp nhận
    this.offers.delete(offer.id);
    return null;
  }

  /**
   * LÀM GÌ: Huỷ lệnh chào PvP và hoàn trả toàn bộ tiền đã khoá về cho bên chào.
   * TẠI SAO CẦN: Cho phép cả 2 bên huỷ kể cả khi đã hết hạn để tiền ký quỹ không bị kẹt vĩnh viễn.
   */
  private applySwapCancel(tx: TxOf<'swap_cancel'>): string | null {
    // KIỂM TRA
    const offer = this.offers.get(tx.payload.offerId);
    if (!offer) return 'Lệnh chào không tồn tại hoặc đã đóng';
    if (tx.from !== offer.maker && tx.from !== offer.counterparty) return 'Chỉ hai bên của lệnh chào được huỷ';
    const senderError = this.requireActive(tx.from, 'Người huỷ');
    if (senderError) return senderError;

    // GHI
    this.credit(offer.maker, offer.give.currency, offer.give.amount);
    this.offers.delete(offer.id);
    return null;
  }

  /* ═════════════════════════════════════════════════════════════════════════
     QUẢN TRỊ: đề xuất → phê duyệt → đủ 2/3 phiếu thì thực thi
     ═════════════════════════════════════════════════════════════════════════ */

  /**
   * LÀM GÌ: Validator tạo đề xuất quản trị mới và tự được tính luôn 1 phiếu đồng ý.
   * TẠI SAO CẦN: Chỉ validator hiện tại mới có quyền đề xuất, ngân hàng thường không được làm.
   */
  private applyGovPropose(tx: TxOf<'gov_propose'>, ctx: TxContext): string | null {
    const validator = this.validatorByAddress(tx.from);
    if (!validator) return 'Chỉ validator hiện tại mới được đề xuất quyết định quản trị';
    const error = this.checkGovAction(tx.payload.action);
    if (error) return error;

    return this.recordApproval({
      id: tx.hash,
      action: structuredClone(tx.payload.action),
      proposer: validator.id,
      approvals: [validator.id],
      createdHeight: ctx.height,
    });
  }

  /**
   * LÀM GÌ: Validator bỏ thêm 1 phiếu phê duyệt cho đề xuất đang chờ (mỗi validator chỉ được bỏ 1 lần).
   * TẠI SAO CẦN: Thêm phiếu trên bản sao trước để nếu bước thực thi bị lỗi thì đề xuất gốc không bị thay đổi.
   */
  private applyGovApprove(tx: TxOf<'gov_approve'>): string | null {
    const validator = this.validatorByAddress(tx.from);
    if (!validator) return 'Chỉ validator hiện tại mới được phê duyệt';
    const proposal = this.proposals.get(tx.payload.proposalId);
    if (!proposal) return 'Đề xuất không tồn tại hoặc đã được thực thi';
    if (proposal.approvals.includes(validator.id)) return `${validator.id} đã phê duyệt đề xuất này rồi`;

    const updated = structuredClone(proposal);
    updated.approvals.push(validator.id);
    return this.recordApproval(updated);
  }

  /**
   * LÀM GÌ: Đếm phiếu của validator hiện tại — chưa đủ 2/3 thì cất chờ, đủ thì kiểm tra lại rồi thực thi ngay.
   * TẠI SAO CẦN: Phải kiểm tra lại lúc đủ phiếu vì từ lúc đề xuất đến giờ sổ cái có thể đã thay đổi.
   */
  private recordApproval(proposal: GovProposal): string | null {
    let votes = 0;
    for (const validator of this.validators) {
      if (proposal.approvals.includes(validator.id)) votes += 1;
    }

    if (votes < this.govQuorum()) {
      this.proposals.set(proposal.id, proposal);
      return null;
    }

    const error = this.checkGovAction(proposal.action);
    if (error) return `Đủ phiếu nhưng không thực thi được: ${error}`;
    this.proposals.delete(proposal.id);
    this.executeGov(proposal.action);
    return null;
  }

  /**
   * LÀM GÌ: Kiểm tra quyết định quản trị có hợp lệ với sổ cái hiện tại không (trùng mã, sai vai trò, bỏ node cuối…).
   * TẠI SAO CẦN: Chặn các quyết định vô lý như thêm mã trùng hay xoá mất validator cuối cùng của mạng.
   */
  checkGovAction(action: GovAction): string | null {
    switch (action.type) {
      case 'add_member': {
        const { address, id } = action.member;
        if (this.members.has(address)) return `Địa chỉ ${address} đã là thành viên`;
        if (this.memberById(id)) return `Mã thành viên ${id} đã tồn tại`;
        return null;
      }
      case 'set_frozen': {
        const member = this.members.get(action.address);
        if (!member) return 'Địa chỉ không phải thành viên';
        if (action.frozen && member.frozen) return `${member.id} đã bị đóng băng sẵn`;
        if (!action.frozen && !member.frozen) return `${member.id} đang không bị đóng băng`;
        return null;
      }
      case 'add_currency': {
        const { code, issuer: issuerAddress } = action.currency;
        if (this.currencies.has(code)) return `Đồng tiền ${code} đã tồn tại`;
        const issuer = this.members.get(issuerAddress);
        if (issuer?.role !== 'central_bank') return 'Bên phát hành phải là thành viên có vai trò central_bank (NHTW)';
        if (issuer.frozen) return 'Bên phát hành đang bị đóng băng';
        return null;
      }
      case 'add_validator': {
        const { id, publicKey } = action.validator;
        if (this.isNodeIdUsed(id)) return `Mã ${id} đã được dùng`;
        const keyUsed = this.validators.some((validator) => validator.publicKey === publicKey);
        if (keyUsed) return 'Khoá công khai đã thuộc validator khác';
        return null;
      }
      case 'remove_validator': {
        const exists = this.validators.some((validator) => validator.id === action.id);
        if (!exists) return `Không có validator ${action.id}`;
        if (this.validators.length === 1) return 'Không thể bỏ validator cuối cùng';
        return null;
      }
      case 'add_observer': {
        const id = action.observer.id;
        if (this.isNodeIdUsed(id)) return `Mã ${id} đã được dùng`;
        return null;
      }
      case 'remove_observer': {
        const exists = this.observers.some((observer) => observer.id === action.id);
        if (!exists) return `Không có node quan sát ${action.id}`;
        return null;
      }
    }
  }

  /**
   * LÀM GÌ: Ghi thay đổi của quyết định quản trị vào sổ cái.
   * TẠI SAO CẦN: Khi thêm validator/observer luôn sắp xếp lại theo `id` để danh sách trên mọi node giống hệt nhau.
   */
  private executeGov(action: GovAction): void {
    switch (action.type) {
      case 'add_member': {
        const { address, id, name, role, country } = action.member;
        this.members.set(address, { address, id, name, role, country, frozen: false });
        break;
      }
      case 'set_frozen': {
        const member = this.members.get(action.address);
        if (member) member.frozen = action.frozen;
        break;
      }
      case 'add_currency': {
        const { code, name, decimals, issuer } = action.currency;
        this.currencies.set(code, { code, name, decimals, issuer, totalSupply: '0' });
        break;
      }
      case 'add_validator': {
        const { id, name, country, publicKey, url } = action.validator;
        const validator: ValidatorInfo = { id, name, country, publicKey, address: addressFromPublicKey(publicKey) };
        if (url) validator.url = url;
        this.validators = [...this.validators, validator].sort((a, b) => a.id.localeCompare(b.id));
        break;
      }
      case 'remove_validator':
        this.validators = this.validators.filter((validator) => validator.id !== action.id);
        break;
      case 'add_observer': {
        const { id, name, publicKey } = action.observer;
        const observer: ObserverInfo = { id, name, publicKey };
        this.observers = [...this.observers, observer].sort((a, b) => a.id.localeCompare(b.id));
        break;
      }
      case 'remove_observer':
        this.observers = this.observers.filter((observer) => observer.id !== action.id);
        break;
    }
  }

  /* ═════════════════════════════════════════════════════════════════════════
     HÀM PHỤ
     ═════════════════════════════════════════════════════════════════════════ */

  /**
   * LÀM GÌ: Kiểm tra địa chỉ có phải thành viên và không bị đóng băng không.
   * TẠI SAO CẦN: Chặn người ngoài liên minh và chặn tài khoản đã bị đóng băng gửi/nhận tiền.
   */
  private requireActive(address: string, label: string): string | null {
    const member = this.members.get(address);
    if (!member) return `${label} (${short(address)}…) không phải thành viên của mạng`;
    if (member.frozen) return `${label} ${member.id} đang bị đóng băng`;
    return null;
  }

  /** LÀM GÌ: Kiểm tra mã node đã bị validator hoặc auditor nào dùng chưa (không cho trùng mã) */
  private isNodeIdUsed(id: string): boolean {
    const usedByValidator = this.validators.some((validator) => validator.id === id);
    const usedByObserver = this.observers.some((observer) => observer.id === id);
    return usedByValidator || usedByObserver;
  }

  /** LÀM GÌ: Lấy tài khoản của 1 địa chỉ, chưa có thì tự tạo tài khoản trống `{ nonce: 0, balances: {} }` */
  private getOrCreateAccount(address: string): AccountState {
    let account = this.accounts.get(address);
    if (!account) {
      account = { nonce: 0, balances: {} };
      this.accounts.set(address, account);
    }
    return account;
  }

  /** LÀM GÌ: Cộng thêm tiền vào tài khoản */
  private credit(address: string, currency: string, amount: Amount): void {
    const account = this.getOrCreateAccount(address);
    const oldBalance = account.balances[currency] ?? '0';
    account.balances[currency] = addAmount(oldBalance, amount);
  }

  /**
   * LÀM GÌ: Trừ tiền khỏi tài khoản; nếu về 0 thì xoá luôn mã tiền đó khỏi bảng số dư.
   * TẠI SAO CẦN: Không lưu rác số 0 để `stateRoot` gọn và đồng nhất giữa mọi tài khoản.
   */
  private debit(address: string, currency: string, amount: Amount): void {
    const account = this.getOrCreateAccount(address);
    const oldBalance = account.balances[currency] ?? '0';
    const newBalance = subAmount(oldBalance, amount);
    if (newBalance === '0') {
      delete account.balances[currency];
    } else {
      account.balances[currency] = newBalance;
    }
  }
}

/** LÀM GÌ: Sắp xếp lệnh chào / đề xuất theo thứ tự cũ trước mới sau để mọi node in ra giống nhau */
function olderFirst(a: SwapOffer | GovProposal, b: SwapOffer | GovProposal): number {
  if (a.createdHeight !== b.createdHeight) return a.createdHeight - b.createdHeight;
  return a.id.localeCompare(b.id);
}
