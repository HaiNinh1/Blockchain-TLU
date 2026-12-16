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
                       (chạy thử giao dịch), network/api.ts (đọc dữ liệu)
   • File này gọi ai?  ledger/transaction.ts, ledger/amount.ts, core/hash.ts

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

const short = (s: string) => s.slice(0, 10);

export class WorldState {
  private accounts = new Map<string, AccountState>();
  private members = new Map<string, Member>();
  private currencies = new Map<string, Currency>();
  private validators: ValidatorInfo[] = [];
  private observers: ObserverInfo[] = [];
  private offers = new Map<string, SwapOffer>();
  private proposals = new Map<string, GovProposal>();
  private payments = new Map<string, string>();

  private constructor(readonly chainId: string) {}

  /* ═════════════════════════════════════════════════════════════════════════
     KHỞI TẠO / SAO CHÉP / CHỤP ẢNH
     ═════════════════════════════════════════════════════════════════════════ */

  /** Dựng trạng thái ban đầu từ genesis.json — ném lỗi nếu genesis mâu thuẫn */
  static fromGenesis(g: GenesisDoc): WorldState {
    const s = new WorldState(g.chainId);
    if (!g.validators?.length) throw new Error('Genesis phải có ít nhất 1 validator');
    for (const v of g.validators) {
      const action: GovAction = { type: 'add_validator', validator: v };
      const err = validateGovActionShape(action) ?? s.checkGovAction(action);
      if (err) throw new Error(`Genesis — validator ${v.id}: ${err}`);
      s.executeGov(action);
    }
    for (const o of g.observers ?? []) {
      const action: GovAction = { type: 'add_observer', observer: o };
      const err = validateGovActionShape(action) ?? s.checkGovAction(action);
      if (err) throw new Error(`Genesis — node quan sát ${o.id}: ${err}`);
      s.executeGov(action);
    }
    for (const m of g.members ?? []) {
      const action: GovAction = { type: 'add_member', member: m };
      const err = validateGovActionShape(action) ?? s.checkGovAction(action);
      if (err) throw new Error(`Genesis — thành viên ${m.id}: ${err}`);
      s.executeGov(action);
    }
    for (const c of g.currencies ?? []) {
      const action: GovAction = { type: 'add_currency', currency: c };
      const err = validateGovActionShape(action) ?? s.checkGovAction(action);
      if (err) throw new Error(`Genesis — đồng tiền ${c.code}: ${err}`);
      s.executeGov(action);
    }
    for (const b of g.balances ?? []) {
      const cur = s.currencies.get(b.currency);
      if (!cur) throw new Error(`Genesis — số dư dùng đồng tiền lạ ${b.currency}`);
      if (!s.members.has(b.address)) throw new Error(`Genesis — số dư cho địa chỉ không phải thành viên ${b.address}`);
      s.credit(b.address, b.currency, b.amount);
      s.currencies.set(cur.code, { ...cur, totalSupply: addAmount(cur.totalSupply, b.amount) });
    }
    return s;
  }

  static fromSnapshot(snap: StateSnapshot): WorldState {
    const s = new WorldState(snap.chainId);
    for (const [k, v] of Object.entries(snap.accounts)) s.accounts.set(k, { nonce: v.nonce, balances: { ...v.balances } });
    for (const [k, v] of Object.entries(snap.members)) s.members.set(k, { ...v });
    for (const [k, v] of Object.entries(snap.currencies)) s.currencies.set(k, { ...v });
    s.validators = snap.validators.map((v) => ({ ...v }));
    s.observers = snap.observers.map((o) => ({ ...o }));
    for (const [k, v] of Object.entries(snap.offers)) s.offers.set(k, structuredClone(v));
    for (const [k, v] of Object.entries(snap.proposals)) s.proposals.set(k, structuredClone(v));
    for (const [k, v] of Object.entries(snap.payments)) s.payments.set(k, v);
    return s;
  }

  snapshot(): StateSnapshot {
    const obj = <T>(m: Map<string, T>, copy: (v: T) => T) => Object.fromEntries([...m.entries()].map(([k, v]) => [k, copy(v)]));
    return {
      chainId: this.chainId,
      accounts: obj(this.accounts, (a) => ({ nonce: a.nonce, balances: { ...a.balances } })),
      members: obj(this.members, (m) => ({ ...m })),
      currencies: obj(this.currencies, (c) => ({ ...c })),
      validators: this.validators.map((v) => ({ ...v })),
      observers: this.observers.map((o) => ({ ...o })),
      offers: obj(this.offers, (o) => structuredClone(o)),
      proposals: obj(this.proposals, (p) => structuredClone(p)),
      payments: obj(this.payments, (p) => p),
    };
  }

  /** Hash của toàn bộ trạng thái (canonicalize sắp xếp key ⇒ không phụ thuộc thứ tự chèn) */
  stateRoot(): string {
    return hashObject(this.snapshot());
  }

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
    return [...this.members.values()].find((m) => m.id === id);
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
    return this.validators.map((v) => ({ ...v }));
  }
  validatorByAddress(address: string): ValidatorInfo | undefined {
    return this.validators.find((v) => v.address === address);
  }
  getObservers(): ObserverInfo[] {
    return this.observers.map((o) => ({ ...o }));
  }
  getOffer(id: string): SwapOffer | undefined {
    return this.offers.get(id);
  }
  listOffers(): SwapOffer[] {
    return [...this.offers.values()].sort((a, b) => a.createdHeight - b.createdHeight || a.id.localeCompare(b.id));
  }
  getProposal(id: string): GovProposal | undefined {
    return this.proposals.get(id);
  }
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
    const out: Record<string, Amount> = {};
    for (const o of this.offers.values()) out[o.give.currency] = addAmount(out[o.give.currency] ?? '0', o.give.amount);
    return out;
  }

  /* ═════════════════════════════════════════════════════════════════════════
     ÁP DỤNG GIAO DỊCH
     ═════════════════════════════════════════════════════════════════════════ */

  /**
   * Áp dụng MỘT giao dịch. Trả về null nếu thành công, hoặc lý do từ chối
   * (khi bị từ chối, trạng thái KHÔNG thay đổi gì).
   */
  applyTransaction(tx: Transaction, ctx: TxContext): string | null {
    const err = validateTransaction(tx, this.chainId);
    if (err) return err;
    const nonce = this.getNonce(tx.from);
    if (tx.nonce !== nonce) return `Nonce sai: cần ${nonce}, nhận ${tx.nonce}`;

    const result = this.execute(tx, ctx);
    if (result) return result;

    const acc = this.account(tx.from);
    this.accounts.set(tx.from, { ...acc, nonce: acc.nonce + 1 });
    return null;
  }

  /** Áp dụng cả danh sách theo nguyên tắc "tất cả hoặc không" */
  applyTransactions(txs: Transaction[], ctx: TxContext): string | null {
    const draft = this.clone();
    for (const tx of txs) {
      const err = draft.applyTransaction(tx, ctx);
      if (err) return `Giao dịch ${short(tx.hash)} (${tx.type}) lỗi: ${err}`;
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

  private execute(tx: Transaction, ctx: TxContext): string | null {
    switch (tx.type) {
      case 'transfer': {
        const p = tx.payload;
        const e = this.requireActive(tx.from, 'Người gửi') ?? this.requireActive(p.to, 'Người nhận');
        if (e) return e;
        const cur = this.currencies.get(p.currency);
        if (!cur) return `Đồng tiền ${p.currency} chưa được liên minh chấp nhận`;
        const used = this.paymentTx(tx.from, p.paymentId);
        if (used) return `paymentId "${p.paymentId}" đã được dùng ở giao dịch ${short(used)} — không ghi trùng`;
        const bal = this.getBalance(tx.from, p.currency);
        if (cmpAmount(bal, p.amount) < 0)
          return `Số dư ${p.currency} không đủ: có ${formatUnits(bal, cur.decimals)}, cần ${formatUnits(p.amount, cur.decimals)}`;
        this.debit(tx.from, p.currency, p.amount);
        this.credit(p.to, p.currency, p.amount);
        this.payments.set(`${tx.from}:${p.paymentId}`, tx.hash);
        return null;
      }

      case 'mint': {
        const p = tx.payload;
        const cur = this.currencies.get(p.currency);
        if (!cur) return `Đồng tiền ${p.currency} chưa được liên minh chấp nhận`;
        if (cur.issuer !== tx.from)
          return `Chỉ bên phát hành của ${p.currency} (${this.members.get(cur.issuer)?.id ?? cur.issuer}) được phát hành`;
        const e = this.requireActive(tx.from, 'Bên phát hành') ?? this.requireActive(p.to, 'Người nhận');
        if (e) return e;
        this.credit(p.to, p.currency, p.amount);
        this.currencies.set(cur.code, { ...cur, totalSupply: addAmount(cur.totalSupply, p.amount) });
        return null;
      }

      case 'burn': {
        const p = tx.payload;
        const cur = this.currencies.get(p.currency);
        if (!cur) return `Đồng tiền ${p.currency} chưa được liên minh chấp nhận`;
        if (cur.issuer !== tx.from) return `Chỉ bên phát hành của ${p.currency} được thu hồi`;
        const e = this.requireActive(tx.from, 'Bên phát hành');
        if (e) return e;
        const bal = this.getBalance(tx.from, p.currency);
        if (cmpAmount(bal, p.amount) < 0) return `Bên phát hành chỉ giữ ${formatUnits(bal, cur.decimals)} ${p.currency}`;
        this.debit(tx.from, p.currency, p.amount);
        this.currencies.set(cur.code, { ...cur, totalSupply: subAmount(cur.totalSupply, p.amount) });
        return null;
      }

      case 'swap_offer': {
        const p = tx.payload;
        const e = this.requireActive(tx.from, 'Bên chào') ?? this.requireActive(p.counterparty, 'Đối tác');
        if (e) return e;
        const give = this.currencies.get(p.give.currency);
        if (!give || !this.currencies.has(p.receive.currency)) return 'Có đồng tiền chưa được liên minh chấp nhận';
        if (p.expiresAt <= ctx.time) return 'Lệnh chào đã hết hạn ngay khi vào block';
        const bal = this.getBalance(tx.from, p.give.currency);
        if (cmpAmount(bal, p.give.amount) < 0)
          return `Số dư ${p.give.currency} không đủ để khoá: có ${formatUnits(bal, give.decimals)}, cần ${formatUnits(p.give.amount, give.decimals)}`;
        // KHOÁ vế "give": trừ khỏi tài khoản bên chào, giữ trong lệnh chào
        this.debit(tx.from, p.give.currency, p.give.amount);
        this.offers.set(tx.hash, {
          id: tx.hash,
          maker: tx.from,
          counterparty: p.counterparty,
          give: { ...p.give },
          receive: { ...p.receive },
          expiresAt: p.expiresAt,
          createdHeight: ctx.height,
        });
        return null;
      }

      case 'swap_accept': {
        const offer = this.offers.get(tx.payload.offerId);
        if (!offer) return 'Lệnh chào không tồn tại hoặc đã đóng';
        if (offer.counterparty !== tx.from) return 'Chỉ đối tác được chỉ định mới chấp nhận được lệnh chào này';
        const e = this.requireActive(tx.from, 'Bên chấp nhận') ?? this.requireActive(offer.maker, 'Bên chào');
        if (e) return e;
        if (ctx.time > offer.expiresAt) return 'Lệnh chào đã hết hạn';
        const bal = this.getBalance(tx.from, offer.receive.currency);
        if (cmpAmount(bal, offer.receive.amount) < 0) {
          const dec = this.currencies.get(offer.receive.currency)?.decimals ?? 0;
          return `Số dư ${offer.receive.currency} không đủ: có ${formatUnits(bal, dec)}, cần ${formatUnits(offer.receive.amount, dec)} — không vế nào được chuyển`;
        }
        // HAI VẾ CHUYỂN CÙNG LÚC (PvP): hoặc cả hai, hoặc không vế nào
        this.debit(tx.from, offer.receive.currency, offer.receive.amount);
        this.credit(offer.maker, offer.receive.currency, offer.receive.amount);
        this.credit(tx.from, offer.give.currency, offer.give.amount); // tiền đã khoá → đối tác
        this.offers.delete(offer.id);
        return null;
      }

      case 'swap_cancel': {
        const offer = this.offers.get(tx.payload.offerId);
        if (!offer) return 'Lệnh chào không tồn tại hoặc đã đóng';
        if (tx.from !== offer.maker && tx.from !== offer.counterparty) return 'Chỉ hai bên của lệnh chào được huỷ';
        const e = this.requireActive(tx.from, 'Người huỷ');
        if (e) return e;
        this.credit(offer.maker, offer.give.currency, offer.give.amount); // hoàn tiền đã khoá
        this.offers.delete(offer.id);
        return null;
      }

      case 'gov_propose': {
        const v = this.validatorByAddress(tx.from);
        if (!v) return 'Chỉ validator hiện tại mới được đề xuất quyết định quản trị';
        const action = tx.payload.action;
        const e = this.checkGovAction(action);
        if (e) return e;
        const proposal: GovProposal = { id: tx.hash, action: structuredClone(action), proposer: v.id, approvals: [v.id], createdHeight: ctx.height };
        return this.recordApproval(proposal);
      }

      case 'gov_approve': {
        const v = this.validatorByAddress(tx.from);
        if (!v) return 'Chỉ validator hiện tại mới được phê duyệt';
        const existing = this.proposals.get(tx.payload.proposalId);
        if (!existing) return 'Đề xuất không tồn tại hoặc đã được thực thi';
        if (existing.approvals.includes(v.id)) return `${v.id} đã phê duyệt đề xuất này rồi`;
        return this.recordApproval({ ...existing, approvals: [...existing.approvals, v.id] });
      }
    }
  }

  /**
   * Ghi nhận phiếu quản trị; nếu đủ ⌊2N/3⌋+1 validator HIỆN TẠI đồng ý thì thực thi
   * ngay trong block này. Kiểm tra quyết định còn hợp lệ trước khi ghi bất cứ thứ gì.
   */
  private recordApproval(p: GovProposal): string | null {
    const current = new Set(this.validators.map((v) => v.id));
    const votes = p.approvals.filter((id) => current.has(id)).length;
    if (votes >= this.govQuorum()) {
      const e = this.checkGovAction(p.action);
      if (e) return `Đủ phiếu nhưng không thực thi được: ${e}`;
      this.proposals.delete(p.id);
      this.executeGov(p.action);
    } else {
      this.proposals.set(p.id, p);
    }
    return null;
  }

  /** Kiểm tra quyết định quản trị có còn hợp lệ với trạng thái hiện tại không */
  checkGovAction(a: GovAction): string | null {
    switch (a.type) {
      case 'add_member': {
        const m = a.member;
        if (this.members.has(m.address)) return `Địa chỉ ${m.address} đã là thành viên`;
        if (this.memberById(m.id)) return `Mã thành viên ${m.id} đã tồn tại`;
        return null;
      }
      case 'set_frozen': {
        const m = this.members.get(a.address);
        if (!m) return 'Địa chỉ không phải thành viên';
        if (m.frozen === a.frozen) return a.frozen ? `${m.id} đã bị đóng băng sẵn` : `${m.id} đang không bị đóng băng`;
        return null;
      }
      case 'add_currency': {
        const c = a.currency;
        if (this.currencies.has(c.code)) return `Đồng tiền ${c.code} đã tồn tại`;
        const issuer = this.members.get(c.issuer);
        if (!issuer || issuer.role !== 'central_bank') return 'Bên phát hành phải là thành viên có vai trò central_bank (NHTW)';
        if (issuer.frozen) return 'Bên phát hành đang bị đóng băng';
        return null;
      }
      case 'add_validator': {
        const v = a.validator;
        if (this.validators.some((x) => x.id === v.id) || this.observers.some((o) => o.id === v.id)) return `Mã ${v.id} đã được dùng`;
        if (this.validators.some((x) => x.publicKey === v.publicKey)) return 'Khoá công khai đã thuộc validator khác';
        return null;
      }
      case 'remove_validator':
        if (!this.validators.some((v) => v.id === a.id)) return `Không có validator ${a.id}`;
        if (this.validators.length <= 1) return 'Không thể bỏ validator cuối cùng';
        return null;
      case 'add_observer': {
        const o = a.observer;
        if (this.observers.some((x) => x.id === o.id) || this.validators.some((v) => v.id === o.id)) return `Mã ${o.id} đã được dùng`;
        return null;
      }
      case 'remove_observer':
        return this.observers.some((o) => o.id === a.id) ? null : `Không có node quan sát ${a.id}`;
    }
  }

  /** Thực thi quyết định (đã được kiểm tra hợp lệ) */
  private executeGov(a: GovAction): void {
    switch (a.type) {
      case 'add_member':
        this.members.set(a.member.address, {
          address: a.member.address,
          id: a.member.id,
          name: a.member.name,
          role: a.member.role,
          country: a.member.country,
          frozen: false,
        });
        break;
      case 'set_frozen': {
        const m = this.members.get(a.address)!;
        this.members.set(a.address, { ...m, frozen: a.frozen });
        break;
      }
      case 'add_currency':
        this.currencies.set(a.currency.code, {
          code: a.currency.code,
          name: a.currency.name,
          decimals: a.currency.decimals,
          issuer: a.currency.issuer,
          totalSupply: '0',
        });
        break;
      case 'add_validator': {
        const v = a.validator;
        const info: ValidatorInfo = { id: v.id, name: v.name, country: v.country, publicKey: v.publicKey, address: addressFromPublicKey(v.publicKey) };
        if (v.url) info.url = v.url;
        this.validators = [...this.validators, info].sort((x, y) => x.id.localeCompare(y.id));
        break;
      }
      case 'remove_validator':
        this.validators = this.validators.filter((v) => v.id !== a.id);
        break;
      case 'add_observer':
        this.observers = [...this.observers, { id: a.observer.id, name: a.observer.name, publicKey: a.observer.publicKey }].sort((x, y) =>
          x.id.localeCompare(y.id),
        );
        break;
      case 'remove_observer':
        this.observers = this.observers.filter((o) => o.id !== a.id);
        break;
    }
  }

  /* ── Tiện ích nội bộ ──────────────────────────────────────────────────── */

  /** null nếu là thành viên đang hoạt động, ngược lại trả lý do */
  private requireActive(address: string, label: string): string | null {
    const m = this.members.get(address);
    if (!m) return `${label} (${short(address)}…) không phải thành viên của mạng`;
    if (m.frozen) return `${label} ${m.id} đang bị đóng băng`;
    return null;
  }

  private account(address: string): AccountState {
    return this.accounts.get(address) ?? { nonce: 0, balances: {} };
  }

  private credit(address: string, currency: string, amount: Amount): void {
    const acc = this.account(address);
    this.accounts.set(address, { ...acc, balances: { ...acc.balances, [currency]: addAmount(acc.balances[currency] ?? '0', amount) } });
  }

  private debit(address: string, currency: string, amount: Amount): void {
    const acc = this.account(address);
    const left = subAmount(acc.balances[currency] ?? '0', amount);
    const balances = { ...acc.balances };
    if (left === '0') delete balances[currency]; // không lưu số dư 0 ⇒ trạng thái gọn và tất định
    else balances[currency] = left;
    this.accounts.set(address, { ...acc, balances });
  }
}
