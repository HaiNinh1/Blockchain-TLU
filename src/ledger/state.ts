/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 2 · SỔ CÁI]  state.ts — Sổ cái nhiều đồng tiền (world state)
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Giữ TOÀN BỘ trạng thái hiện tại của mạng và áp dụng
                       từng giao dịch theo luật nghiệp vụ:
                         - số dư từng tài khoản theo từng đồng tiền, nonce
                         - danh sách thành viên (ai được giao dịch, ai bị đóng băng)
                         - danh mục đồng tiền và bên phát hành, tổng cung
                         - tập validator / node quan sát
                         - lệnh chào hoán đổi đang mở (tiền đang bị khoá)
                         - đề xuất quản trị đang chờ đủ phiếu
                         - các paymentId đã dùng (chống ghi trùng)
   • Ai gọi file này?  core/blockchain.ts (áp dụng block), ledger/mempool.ts
                       (chạy thử giao dịch), config/genesis.ts (kiểm tra genesis),
                       network/api.ts (đọc dữ liệu, thông qua blockchain.ts)
   • File này gọi ai?  ledger/transaction.ts, ledger/amount.ts, ledger/keys.ts,
                       core/hash.ts

   💡 3 NGUYÊN TẮC
      1. TẤT ĐỊNH: cùng trạng thái + cùng giao dịch ⇒ mọi node ra cùng kết quả.
         Vì vậy không dùng Date.now() hay số ngẫu nhiên ở đây; thời gian lấy từ
         timestamp của block (ctx.time).
      2. KIỂM TRA TRƯỚC, GHI SAU: mỗi giao dịch kiểm tra đủ mọi điều kiện rồi
         mới thay đổi dữ liệu ⇒ giao dịch lỗi không để lại dấu vết.
      3. stateRoot = SHA-256(toàn bộ trạng thái đã chuẩn hoá). Được ghi vào
         header block ⇒ node nào tính lệch một đồng cũng bị phát hiện ngay.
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
import { addAmount, cmpAmount, formatUnits, subAmount } from './amount.js';
import { addressFromPublicKey } from './keys.js';
import { validateGovActionShape, validateTransaction } from './transaction.js';

/** Ngữ cảnh của block đang áp dụng */
export interface TxContext {
  height: number;
  /** timestamp của block (ms) */
  time: number;
}

export interface AccountState {
  nonce: number;
  /** mã tiền → số dư (không lưu số dư 0) */
  balances: Record<string, Amount>;
}

/** Dạng JSON thuần của trạng thái — để lưu xuống đĩa và tính stateRoot */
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

/** 10 ký tự đầu của địa chỉ/hash — đủ để nhận ra trong thông báo lỗi */
const short = (text: string) => text.slice(0, 10);

export class WorldState {
  private accounts = new Map<string, AccountState>();
  private members = new Map<string, Member>();
  private currencies = new Map<string, Currency>();
  private validators: ValidatorInfo[] = [];
  private observers: ObserverInfo[] = [];
  private offers = new Map<string, SwapOffer>();
  private proposals = new Map<string, GovProposal>();
  /** "địa chỉ gửi:paymentId" → hash giao dịch đã dùng mã đó */
  private payments = new Map<string, string>();

  // Ghi "readonly chainId" ngay trong ngoặc = TypeScript tự tạo trường this.chainId và gán luôn.
  // private: bên ngoài không `new` được, phải đi qua fromGenesis / fromSnapshot
  private constructor(readonly chainId: string) {}

  /* ═════════════════════════════════════════════════════════════════════════
     KHỞI TẠO / SAO CHÉP / CHỤP ẢNH
     ═════════════════════════════════════════════════════════════════════════ */

  /**
   * Dựng trạng thái ban đầu từ genesis.json — ném lỗi nếu genesis mâu thuẫn.
   * Thứ tự là bắt buộc: đồng tiền cần bên phát hành đã là thành viên, số dư cần
   * cả thành viên lẫn đồng tiền đã có.
   */
  static fromGenesis(genesis: GenesisDoc): WorldState {
    const state = new WorldState(genesis.chainId);
    if (!genesis.validators?.length) throw new Error('Genesis phải có ít nhất 1 validator');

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

    for (const entry of genesis.balances ?? []) {
      const currency = state.currencies.get(entry.currency);
      if (!currency) throw new Error(`Genesis — số dư dùng đồng tiền lạ ${entry.currency}`);
      if (!state.members.has(entry.address)) {
        throw new Error(`Genesis — số dư cho địa chỉ không phải thành viên ${entry.address}`);
      }
      state.credit(entry.address, entry.currency, entry.amount);
      state.currencies.set(currency.code, { ...currency, totalSupply: addAmount(currency.totalSupply, entry.amount) });
    }
    return state;
  }

  /**
   * Mỗi mục trong genesis đi qua đúng các bước kiểm tra của một quyết định quản trị,
   * chỉ khác là không cần bỏ phiếu. `label` cho biết mục nào sai khi báo lỗi.
   */
  private applyGenesisAction(label: string, action: GovAction): void {
    const error = validateGovActionShape(action) ?? this.checkGovAction(action);
    if (error) throw new Error(`Genesis — ${label}: ${error}`);
    this.executeGov(action);
  }

  /*
   * VÌ SAO PHẢI CHÉP OBJECT?
   * Trong JavaScript, `b = a` không tạo object mới: a và b cùng trỏ tới một object,
   * sửa b là a đổi theo. Sổ nháp (clone) phải tách hẳn sổ thật, nên ta chép:
   *   - { ...x }            chép một lớp, đủ khi các trường chỉ là chuỗi/số
   *   - structuredClone(x)  chép mọi lớp, cần khi bên trong còn object/mảng
   *                         (lệnh chào có give/receive, đề xuất có action/approvals)
   * Cũng vì vậy, trong file này { ...account, nonce: 5 } nghĩa là "tạo bản mới, giữ
   * nguyên các trường cũ của account, chỉ thay nonce".
   */

  /** Dựng lại trạng thái từ ảnh chụp */
  static fromSnapshot(snap: StateSnapshot): WorldState {
    const state = new WorldState(snap.chainId);
    for (const [address, account] of Object.entries(snap.accounts)) {
      state.accounts.set(address, { nonce: account.nonce, balances: { ...account.balances } });
    }
    for (const [address, member] of Object.entries(snap.members)) state.members.set(address, { ...member });
    for (const [code, currency] of Object.entries(snap.currencies)) state.currencies.set(code, { ...currency });
    state.validators = snap.validators.map((validator) => ({ ...validator }));
    state.observers = snap.observers.map((observer) => ({ ...observer }));
    for (const [id, offer] of Object.entries(snap.offers)) state.offers.set(id, structuredClone(offer));
    for (const [id, proposal] of Object.entries(snap.proposals)) state.proposals.set(id, structuredClone(proposal));
    for (const [key, txHash] of Object.entries(snap.payments)) state.payments.set(key, txHash);
    return state;
  }

  /** Chụp ảnh trạng thái: đổi các Map thành object thường để ghi được ra JSON */
  snapshot(): StateSnapshot {
    const snap: StateSnapshot = {
      chainId: this.chainId,
      accounts: {},
      members: {},
      currencies: {},
      validators: this.getValidators(),
      observers: this.getObservers(),
      offers: {},
      proposals: {},
      payments: {},
    };
    for (const [address, account] of this.accounts) {
      snap.accounts[address] = { nonce: account.nonce, balances: { ...account.balances } };
    }
    for (const [address, member] of this.members) snap.members[address] = { ...member };
    for (const [code, currency] of this.currencies) snap.currencies[code] = { ...currency };
    for (const [id, offer] of this.offers) snap.offers[id] = structuredClone(offer);
    for (const [id, proposal] of this.proposals) snap.proposals[id] = structuredClone(proposal);
    for (const [key, txHash] of this.payments) snap.payments[key] = txHash;
    return snap;
  }

  /** Hash của toàn bộ trạng thái (canonicalize sắp xếp key ⇒ không phụ thuộc thứ tự chèn) */
  stateRoot(): string {
    return hashObject(this.snapshot());
  }

  /** Bản sao độc lập, dùng làm sổ nháp để chạy thử giao dịch */
  clone(): WorldState {
    return WorldState.fromSnapshot(this.snapshot());
  }

  /* ═════════════════════════════════════════════════════════════════════════
     TRUY VẤN
     ═════════════════════════════════════════════════════════════════════════ */
  getNonce(address: string): number {
    return this.accounts.get(address)?.nonce ?? 0;
  }
  getBalance(address: string, currency: string): Amount {
    return this.accounts.get(address)?.balances[currency] ?? '0';
  }
  getBalances(address: string): Record<string, Amount> {
    return { ...(this.accounts.get(address)?.balances ?? {}) };
  }
  getMember(address: string): Member | undefined {
    return this.members.get(address);
  }
  memberById(id: string): Member | undefined {
    return [...this.members.values()].find((member) => member.id === id);
  }
  listMembers(): Member[] {
    return [...this.members.values()].sort((a, b) => a.id.localeCompare(b.id));
  }
  getCurrency(code: string): Currency | undefined {
    return this.currencies.get(code);
  }
  listCurrencies(): Currency[] {
    return [...this.currencies.values()].sort((a, b) => a.code.localeCompare(b.code));
  }
  getValidators(): ValidatorInfo[] {
    return this.validators.map((validator) => ({ ...validator }));
  }
  validatorByAddress(address: string): ValidatorInfo | undefined {
    return this.validators.find((validator) => validator.address === address);
  }
  getObservers(): ObserverInfo[] {
    return this.observers.map((observer) => ({ ...observer }));
  }
  getOffer(id: string): SwapOffer | undefined {
    return this.offers.get(id);
  }
  /** Lệnh cũ đứng trước; cùng block thì xếp theo id (hiệu bằng 0 thì `||` mới xét vế sau) */
  listOffers(): SwapOffer[] {
    return [...this.offers.values()].sort((a, b) => a.createdHeight - b.createdHeight || a.id.localeCompare(b.id));
  }
  getProposal(id: string): GovProposal | undefined {
    return this.proposals.get(id);
  }
  /** Đề xuất cũ đứng trước; cùng block thì xếp theo id (hiệu bằng 0 thì `||` mới xét vế sau) */
  listProposals(): GovProposal[] {
    return [...this.proposals.values()].sort((a, b) => a.createdHeight - b.createdHeight || a.id.localeCompare(b.id));
  }
  /** Hash giao dịch đã dùng paymentId này (nếu có) */
  paymentTx(from: string, paymentId: string): string | undefined {
    return this.payments.get(`${from}:${paymentId}`);
  }
  /** Ngưỡng phiếu quản trị = ngưỡng đồng thuận: ⌊2N/3⌋ + 1 */
  govQuorum(): number {
    return Math.floor((2 * this.validators.length) / 3) + 1;
  }
  /** Tổng số tiền đang bị khoá trong lệnh chào hoán đổi, theo đồng tiền */
  escrowed(): Record<string, Amount> {
    const totals: Record<string, Amount> = {};
    for (const offer of this.offers.values()) {
      const { currency, amount } = offer.give;
      totals[currency] = addAmount(totals[currency] ?? '0', amount);
    }
    return totals;
  }

  /* ═════════════════════════════════════════════════════════════════════════
     ÁP DỤNG GIAO DỊCH
     ═════════════════════════════════════════════════════════════════════════ */

  /**
   * Áp dụng MỘT giao dịch. Trả về null nếu thành công, hoặc lý do từ chối
   * (khi bị từ chối, trạng thái KHÔNG thay đổi gì).
   */
  applyTransaction(tx: Transaction, ctx: TxContext): string | null {
    const invalid = validateTransaction(tx, this.chainId);
    if (invalid) return invalid;
    const nonce = this.getNonce(tx.from);
    if (tx.nonce !== nonce) return `Nonce sai: cần ${nonce}, nhận ${tx.nonce}`;

    const rejectedReason = this.execute(tx, ctx);
    if (rejectedReason) return rejectedReason;

    // Phải đọc tài khoản SAU execute, vì số dư có thể vừa thay đổi
    const account = this.account(tx.from);
    this.accounts.set(tx.from, { ...account, nonce: account.nonce + 1 });
    return null;
  }

  /**
   * Áp dụng cả danh sách theo nguyên tắc "tất cả hoặc không": chạy trên sổ nháp,
   * mọi giao dịch đều ổn mới lấy sổ nháp thay sổ thật.
   * Hiện chỉ dùng trong kiểm thử; block thật đi qua executeBlock ở core/blockchain.ts (cùng ý tưởng).
   */
  applyTransactions(txs: Transaction[], ctx: TxContext): string | null {
    const draft = this.clone();
    for (const tx of txs) {
      const error = draft.applyTransaction(tx, ctx);
      if (error) return `Giao dịch ${short(tx.hash)} (${tx.type}) lỗi: ${error}`;
    }
    this.replaceWith(draft);
    return null;
  }

  private replaceWith(other: WorldState): void {
    this.accounts = other.accounts;
    this.members = other.members;
    this.currencies = other.currencies;
    this.validators = other.validators;
    this.observers = other.observers;
    this.offers = other.offers;
    this.proposals = other.proposals;
    this.payments = other.payments;
  }

  /**
   * Chọn luật nghiệp vụ theo loại giao dịch — mỗi loại một hàm apply… ở ngay bên dưới.
   *
   * QUY ƯỚC CHUNG của các hàm apply…, checkGovAction và requireActive:
   *   - Trả về `string | null`: null = ĐƯỢC, chuỗi = lý do từ chối.
   *   - `kiểm tra A ?? kiểm tra B`: A trả null (ổn) thì mới xét tiếp B.
   *   - Mỗi hàm apply… có hai phần: KIỂM TRA (không sửa gì) rồi mới GHI. Nhờ vậy
   *     giao dịch bị từ chối giữa chừng không để lại dấu vết.
   *   - Giao dịch sai nhiều chỗ thì bước kiểm tra đứng trước quyết định lý do mà người
   *     dùng nhìn thấy. Đồng thuận không so câu chữ này, chỉ cần mọi node cùng kết luận
   *     ĐƯỢC hay KHÔNG.
   *   - `cmpAmount(a, b) < 0` nghĩa là a < b. Số tiền là chuỗi nên không so trực
   *     tiếp được: JavaScript coi chuỗi "9" lớn hơn chuỗi "10".
   *
   * Kiểu `TxOf<'transfer'>` = giao dịch loại transfer, nhờ đó TypeScript biết payload
   * có những trường nào.
   */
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
   * CHUYỂN TIỀN giữa hai thành viên. Ví dụ: bank-vn chuyển 5 triệu VND cho bank-th
   * ⇒ bank-vn giảm 5 triệu, bank-th tăng 5 triệu, tổng cung không đổi.
   * paymentId là mã lệnh do ngân hàng gửi tự đặt: lỡ gửi lại cùng một lệnh thì lần
   * sau bị từ chối, tiền không bị trừ hai lần.
   */
  private applyTransfer(tx: TxOf<'transfer'>): string | null {
    const payload = tx.payload;

    // KIỂM TRA
    const inactive = this.requireActive(tx.from, 'Người gửi') ?? this.requireActive(payload.to, 'Người nhận');
    if (inactive) return inactive;
    const currency = this.currencies.get(payload.currency);
    if (!currency) return `Đồng tiền ${payload.currency} chưa được liên minh chấp nhận`;
    const usedBy = this.paymentTx(tx.from, payload.paymentId);
    if (usedBy) return `paymentId "${payload.paymentId}" đã được dùng ở giao dịch ${short(usedBy)} — không ghi trùng`;
    const balance = this.getBalance(tx.from, payload.currency);
    if (cmpAmount(balance, payload.amount) < 0) {
      const have = formatUnits(balance, currency.decimals);
      const need = formatUnits(payload.amount, currency.decimals);
      return `Số dư ${payload.currency} không đủ: có ${have}, cần ${need}`;
    }

    // GHI
    this.debit(tx.from, payload.currency, payload.amount);
    this.credit(payload.to, payload.currency, payload.amount);
    this.payments.set(`${tx.from}:${payload.paymentId}`, tx.hash);
    return null;
  }

  /**
   * PHÁT HÀNH token — chỉ NHTW phát hành đồng tiền đó được làm. Ví dụ: bank-vn nộp
   * 1 tỷ VND thật vào NHTW Việt Nam, cb-vn mint 1 tỷ token VND cho bank-vn.
   * Khi mạng đã chạy, đây là cách DUY NHẤT làm tổng cung tăng.
   */
  private applyMint(tx: TxOf<'mint'>): string | null {
    const payload = tx.payload;

    // KIỂM TRA
    const currency = this.currencies.get(payload.currency);
    if (!currency) return `Đồng tiền ${payload.currency} chưa được liên minh chấp nhận`;
    if (currency.issuer !== tx.from) {
      const issuerId = this.members.get(currency.issuer)?.id ?? currency.issuer;
      return `Chỉ bên phát hành của ${payload.currency} (${issuerId}) được phát hành`;
    }
    const inactive = this.requireActive(tx.from, 'Bên phát hành') ?? this.requireActive(payload.to, 'Người nhận');
    if (inactive) return inactive;

    // GHI
    this.credit(payload.to, payload.currency, payload.amount);
    this.currencies.set(currency.code, { ...currency, totalSupply: addAmount(currency.totalSupply, payload.amount) });
    return null;
  }

  /**
   * THU HỒI token — ngược với mint, khi ngân hàng rút tiền thật ra khỏi mạng.
   * Ví dụ: bank-vn chuyển 200 triệu token VND về cb-vn, rồi cb-vn burn 200 triệu đó.
   * NHTW chỉ huỷ được token MÌNH đang giữ, không đụng được vào tài khoản bên khác.
   */
  private applyBurn(tx: TxOf<'burn'>): string | null {
    const payload = tx.payload;

    // KIỂM TRA
    const currency = this.currencies.get(payload.currency);
    if (!currency) return `Đồng tiền ${payload.currency} chưa được liên minh chấp nhận`;
    if (currency.issuer !== tx.from) return `Chỉ bên phát hành của ${payload.currency} được thu hồi`;
    const inactive = this.requireActive(tx.from, 'Bên phát hành');
    if (inactive) return inactive;
    const balance = this.getBalance(tx.from, payload.currency);
    if (cmpAmount(balance, payload.amount) < 0) {
      return `Bên phát hành chỉ giữ ${formatUnits(balance, currency.decimals)} ${payload.currency}`;
    }

    // GHI
    this.debit(tx.from, payload.currency, payload.amount);
    this.currencies.set(currency.code, { ...currency, totalSupply: subAmount(currency.totalSupply, payload.amount) });
    return null;
  }

  /**
   * CHÀO HOÁN ĐỔI (PvP, bước 1). Ví dụ: bank-vn chào "tôi trả 100 triệu VND (give),
   * bank-th trả 130.000 THB (receive)". 100 triệu VND bị KHOÁ ngay vào lệnh chào, nên
   * bank-vn không tiêu được số tiền đó vào việc khác trong lúc chờ bank-th trả lời.
   */
  private applySwapOffer(tx: TxOf<'swap_offer'>, ctx: TxContext): string | null {
    const { counterparty, give, receive, expiresAt } = tx.payload;

    // KIỂM TRA
    const inactive = this.requireActive(tx.from, 'Bên chào') ?? this.requireActive(counterparty, 'Đối tác');
    if (inactive) return inactive;
    const giveCurrency = this.currencies.get(give.currency);
    if (!giveCurrency || !this.currencies.has(receive.currency)) return 'Có đồng tiền chưa được liên minh chấp nhận';
    if (expiresAt <= ctx.time) return 'Lệnh chào đã hết hạn ngay khi vào block';
    const balance = this.getBalance(tx.from, give.currency);
    if (cmpAmount(balance, give.amount) < 0) {
      const have = formatUnits(balance, giveCurrency.decimals);
      const need = formatUnits(give.amount, giveCurrency.decimals);
      return `Số dư ${give.currency} không đủ để khoá: có ${have}, cần ${need}`;
    }

    // GHI — khoá vế "give": trừ khỏi tài khoản bên chào, giữ trong lệnh chào
    this.debit(tx.from, give.currency, give.amount);
    this.offers.set(tx.hash, {
      id: tx.hash,
      maker: tx.from,
      counterparty,
      give: { ...give },
      receive: { ...receive },
      expiresAt,
      createdHeight: ctx.height,
    });
    return null;
  }

  /**
   * CHẤP NHẬN HOÁN ĐỔI (PvP, bước 2). Ví dụ: bank-th chấp nhận ⇒ trong CÙNG giao dịch
   * này, bank-vn nhận 130.000 THB và bank-th nhận 100 triệu VND đã khoá. Không có lúc
   * nào một bên đã trả mà bên kia chưa trả.
   */
  private applySwapAccept(tx: TxOf<'swap_accept'>, ctx: TxContext): string | null {
    // KIỂM TRA
    const offer = this.offers.get(tx.payload.offerId);
    if (!offer) return 'Lệnh chào không tồn tại hoặc đã đóng';
    if (offer.counterparty !== tx.from) return 'Chỉ đối tác được chỉ định mới chấp nhận được lệnh chào này';
    const inactive = this.requireActive(tx.from, 'Bên chấp nhận') ?? this.requireActive(offer.maker, 'Bên chào');
    if (inactive) return inactive;
    if (ctx.time > offer.expiresAt) return 'Lệnh chào đã hết hạn';
    const { give, receive } = offer;
    const balance = this.getBalance(tx.from, receive.currency);
    if (cmpAmount(balance, receive.amount) < 0) {
      const decimals = this.currencies.get(receive.currency)?.decimals ?? 0;
      const have = formatUnits(balance, decimals);
      const need = formatUnits(receive.amount, decimals);
      return `Số dư ${receive.currency} không đủ: có ${have}, cần ${need} — không vế nào được chuyển`;
    }

    // GHI — hai vế chuyển cùng lúc. Không debit vế "give" của bên chào: đã trừ từ lúc khoá
    this.debit(tx.from, receive.currency, receive.amount);
    this.credit(offer.maker, receive.currency, receive.amount);
    this.credit(tx.from, give.currency, give.amount);
    this.offers.delete(offer.id);
    return null;
  }

  /**
   * HUỶ LỆNH CHÀO và hoàn tiền đã khoá cho bên chào. Ví dụ: bank-th không trả lời,
   * bank-vn huỷ để lấy lại 100 triệu VND. Cả hai bên đều huỷ được. KHÔNG kiểm tra hết
   * hạn, vì lệnh quá hạn mà không huỷ được thì tiền sẽ bị khoá mãi.
   */
  private applySwapCancel(tx: TxOf<'swap_cancel'>): string | null {
    // KIỂM TRA
    const offer = this.offers.get(tx.payload.offerId);
    if (!offer) return 'Lệnh chào không tồn tại hoặc đã đóng';
    if (tx.from !== offer.maker && tx.from !== offer.counterparty) return 'Chỉ hai bên của lệnh chào được huỷ';
    const inactive = this.requireActive(tx.from, 'Người huỷ');
    if (inactive) return inactive;

    // GHI
    this.credit(offer.maker, offer.give.currency, offer.give.amount);
    this.offers.delete(offer.id);
    return null;
  }

  /**
   * ĐỀ XUẤT QUẢN TRỊ. Ví dụ: validator vn đề xuất đóng băng bank-th. Người đề xuất
   * được tính luôn 1 phiếu đồng ý, nên mạng 4 validator chỉ cần thêm 2 phiếu nữa.
   */
  private applyGovPropose(tx: TxOf<'gov_propose'>, ctx: TxContext): string | null {
    // KIỂM TRA
    const validator = this.validatorByAddress(tx.from);
    if (!validator) return 'Chỉ validator hiện tại mới được đề xuất quyết định quản trị';
    const action = tx.payload.action;
    const error = this.checkGovAction(action);
    if (error) return error;

    // GHI (nằm trong recordApproval)
    return this.recordApproval({
      id: tx.hash,
      action: structuredClone(action),
      proposer: validator.id,
      approvals: [validator.id],
      createdHeight: ctx.height,
    });
  }

  /**
   * PHÊ DUYỆT một đề xuất đang chờ, mỗi validator một phiếu. Ví dụ: vn đã đề xuất,
   * th phê duyệt (2/4, còn chờ), sg phê duyệt (3/4, đủ ngưỡng ⇒ thực thi ngay).
   */
  private applyGovApprove(tx: TxOf<'gov_approve'>): string | null {
    // KIỂM TRA
    const validator = this.validatorByAddress(tx.from);
    if (!validator) return 'Chỉ validator hiện tại mới được phê duyệt';
    const proposal = this.proposals.get(tx.payload.proposalId);
    if (!proposal) return 'Đề xuất không tồn tại hoặc đã được thực thi';
    if (proposal.approvals.includes(validator.id)) return `${validator.id} đã phê duyệt đề xuất này rồi`;

    // GHI (nằm trong recordApproval). Thêm phiếu vào BẢN MỚI chứ không sửa đề xuất
    // đang lưu, vì recordApproval vẫn có thể từ chối
    return this.recordApproval({ ...proposal, approvals: [...proposal.approvals, validator.id] });
  }

  /**
   * Ghi nhận phiếu quản trị; nếu đủ ⌊2N/3⌋+1 validator HIỆN TẠI đồng ý thì thực thi
   * ngay trong block này.
   *   - Chỉ đếm validator hiện tại: phiếu của node đã bị loại không còn giá trị.
   *   - Kiểm tra lại trước khi thực thi: từ lúc đề xuất tới lúc đủ phiếu, sổ cái có
   *     thể đã đổi (ví dụ mã thành viên đó vừa được một đề xuất khác dùng mất).
   */
  private recordApproval(proposal: GovProposal): string | null {
    const currentIds = new Set(this.validators.map((validator) => validator.id));
    const votes = proposal.approvals.filter((id) => currentIds.has(id)).length;
    if (votes >= this.govQuorum()) {
      const error = this.checkGovAction(proposal.action);
      if (error) return `Đủ phiếu nhưng không thực thi được: ${error}`;
      this.proposals.delete(proposal.id);
      this.executeGov(proposal.action);
    } else {
      this.proposals.set(proposal.id, proposal);
    }
    return null;
  }

  /** Kiểm tra quyết định quản trị có còn hợp lệ với trạng thái hiện tại không */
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
        if (member.frozen !== action.frozen) return null;
        return action.frozen ? `${member.id} đã bị đóng băng sẵn` : `${member.id} đang không bị đóng băng`;
      }
      case 'add_currency': {
        const currency = action.currency;
        if (this.currencies.has(currency.code)) return `Đồng tiền ${currency.code} đã tồn tại`;
        const issuer = this.members.get(currency.issuer);
        if (!issuer || issuer.role !== 'central_bank') return 'Bên phát hành phải là thành viên có vai trò central_bank (NHTW)';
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
      case 'remove_validator':
        if (!this.validators.some((validator) => validator.id === action.id)) return `Không có validator ${action.id}`;
        if (this.validators.length <= 1) return 'Không thể bỏ validator cuối cùng';
        return null;
      case 'add_observer':
        return this.isNodeIdUsed(action.observer.id) ? `Mã ${action.observer.id} đã được dùng` : null;
      case 'remove_observer':
        return this.observers.some((observer) => observer.id === action.id) ? null : `Không có node quan sát ${action.id}`;
    }
  }

  /**
   * Thực thi quyết định (đã được kiểm tra hợp lệ).
   * Các nhánh add_… lấy ra đúng từng trường cần lưu thay vì chép cả object: ai đó nhét
   * thêm trường lạ vào đề xuất thì trường đó không lọt vào danh sách thành viên, đồng tiền,
   * validator hay node quan sát (chỉ còn trong giao dịch gov_propose đã ghi vào block).
   */
  private executeGov(action: GovAction): void {
    switch (action.type) {
      case 'add_member': {
        const { address, id, name, role, country } = action.member;
        this.members.set(address, { address, id, name, role, country, frozen: false });
        break;
      }
      case 'set_frozen': {
        const member = this.members.get(action.address)!; // "!" = chắc chắn có, checkGovAction đã kiểm tra
        this.members.set(action.address, { ...member, frozen: action.frozen });
        break;
      }
      case 'add_currency': {
        const { code, name, decimals, issuer } = action.currency;
        this.currencies.set(code, { code, name, decimals, issuer, totalSupply: '0' });
        break;
      }
      case 'add_validator': {
        const { id, name, country, publicKey, url } = action.validator;
        const added: ValidatorInfo = { id, name, country, publicKey, address: addressFromPublicKey(publicKey) };
        if (url) added.url = url;
        // Xếp theo id vì thứ tự danh sách ảnh hưởng tới stateRoot, mọi node phải giống nhau
        this.validators = [...this.validators, added].sort((a, b) => a.id.localeCompare(b.id));
        break;
      }
      case 'remove_validator':
        this.validators = this.validators.filter((validator) => validator.id !== action.id);
        break;
      case 'add_observer': {
        const { id, name, publicKey } = action.observer;
        this.observers = [...this.observers, { id, name, publicKey }].sort((a, b) => a.id.localeCompare(b.id));
        break;
      }
      case 'remove_observer':
        this.observers = this.observers.filter((observer) => observer.id !== action.id);
        break;
    }
  }

  /* ── Tiện ích nội bộ ──────────────────────────────────────────────────── */

  /** null nếu là thành viên đang hoạt động, ngược lại trả lý do */
  private requireActive(address: string, label: string): string | null {
    const member = this.members.get(address);
    if (!member) return `${label} (${short(address)}…) không phải thành viên của mạng`;
    if (member.frozen) return `${label} ${member.id} đang bị đóng băng`;
    return null;
  }

  /** Validator và node quan sát dùng chung một bộ mã, không được trùng nhau */
  private isNodeIdUsed(id: string): boolean {
    return this.validators.some((validator) => validator.id === id) || this.observers.some((observer) => observer.id === id);
  }

  /** Địa chỉ chưa từng giao dịch thì coi như tài khoản trống: nonce 0, không có tiền */
  private account(address: string): AccountState {
    return this.accounts.get(address) ?? { nonce: 0, balances: {} };
  }

  /** Cộng tiền vào tài khoản */
  private credit(address: string, currency: string, amount: Amount): void {
    const account = this.account(address);
    const total = addAmount(account.balances[currency] ?? '0', amount);
    // [currency] = tên trường lấy từ biến: currency là 'VND' thì thay trường VND
    this.accounts.set(address, { ...account, balances: { ...account.balances, [currency]: total } });
  }

  /** Trừ tiền khỏi tài khoản — nơi gọi phải kiểm tra đủ số dư trước */
  private debit(address: string, currency: string, amount: Amount): void {
    const account = this.account(address);
    const left = subAmount(account.balances[currency] ?? '0', amount);
    const balances = { ...account.balances };
    if (left === '0') delete balances[currency]; // không lưu số dư 0 ⇒ trạng thái gọn và tất định
    else balances[currency] = left;
    this.accounts.set(address, { ...account, balances });
  }
}
