/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 2 · SỔ CÁI]  transaction.ts — Tạo, ký và kiểm tra giao dịch
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Ký giao dịch tại máy người gửi và kiểm tra giao dịch
                       "tự thân" — tức những gì kiểm được mà KHÔNG cần sổ cái:
                       đúng định dạng, đúng mã mạng, đúng hash, đúng chữ ký.
                       (Kiểm tra theo sổ cái — số dư, quyền, nonce — nằm ở state.ts.)
   • Ai gọi file này?  ledger/mempool.ts, ledger/state.ts, core/blockchain.ts,
                       cli/index.ts, demo.ts, tests
   • File này gọi ai?  core/hash.ts, ledger/keys.ts, ledger/amount.ts

   💡 GIAO DỊCH GỒM 2 PHẦN
      ┌─ nội dung được ký ─────────────────────────────────────────────┐
      │ chainId · type · from · nonce · timestamp · payload · publicKey │
      └────────────────────────────────────────────────────────────────┘
      + signature = Ed25519(nội dung)      + hash = SHA-256(nội dung)
      Sửa bất kỳ ký tự nào trong nội dung → hash đổi, chữ ký hết hợp lệ.
   ═══════════════════════════════════════════════════════════════════════════ */
import { canonicalize, sha256 } from '../core/hash.js';
import type { GovAction, Leg, Transaction, TxBody, TxOf, TxPayloadMap, TxType } from '../types.js';
import { isPositiveAmount } from './amount.js';
import { addressFromPublicKey, signMessage, verifySignature, type KeyPair } from './keys.js';

/* ── Các mẫu định dạng dùng chung ─────────────────────────────────────────
   Cách đọc: ^ = bắt đầu, $ = kết thúc, [a-z] = một ký tự trong khoảng, {40} = lặp 40 lần.
   Ví dụ ADDRESS_RE: "0x" rồi đúng 40 ký tự hex. `MẪU.test(chuỗi)` trả true nếu khớp. */
export const ADDRESS_RE = /^0x[0-9a-f]{40}$/;
export const HEX32_RE = /^[0-9a-f]{64}$/; // 32 byte = 64 ký tự hex: hash, khoá công khai
export const CURRENCY_RE = /^[A-Z]{3,10}$/;
export const ID_RE = /^[a-z0-9][a-z0-9-]{1,31}$/;
export const COUNTRY_RE = /^[A-Z]{2}$/;
export const PAYMENT_ID_RE = /^[A-Za-z0-9._:-]{1,64}$/;
export const TX_TYPES: TxType[] = ['transfer', 'mint', 'burn', 'swap_offer', 'swap_accept', 'swap_cancel', 'gov_propose', 'gov_approve'];

/** Chuỗi đem đi ký và băm — chuẩn hoá để mọi node ra cùng một chuỗi */
export function txSignBytes(tx: TxBody): string {
  return canonicalize({
    chainId: tx.chainId,
    type: tx.type,
    from: tx.from,
    nonce: tx.nonce,
    timestamp: tx.timestamp,
    payload: tx.payload,
    publicKey: tx.publicKey,
  });
}

export function hashTransaction(tx: TxBody): string {
  return sha256(txSignBytes(tx));
}

export interface CreateTxInput<K extends TxType> {
  chainId: string;
  type: K;
  nonce: number;
  payload: TxPayloadMap[K];
  timestamp?: number;
}

/**
 * Tạo và KÝ giao dịch ngay tại máy người gửi.
 * Khoá bí mật chỉ dùng để ký, không bao giờ nằm trong giao dịch gửi đi.
 * `K` là loại giao dịch: nhờ nó TypeScript bắt lỗi nếu payload không khớp với type.
 */
export function createTransaction<K extends TxType>(input: CreateTxInput<K>, key: KeyPair): Transaction {
  // ① Nội dung giao dịch
  const body: TxBody<K> = {
    chainId: input.chainId,
    type: input.type,
    from: key.address,
    nonce: input.nonce,
    timestamp: input.timestamp ?? Date.now(),
    payload: input.payload,
    publicKey: key.publicKey,
  };
  // ② Chuỗi chuẩn hoá của nội dung — chữ ký và hash đều tính trên đúng chuỗi này
  const signBytes = txSignBytes(body);
  // ③ Ký và băm
  const signature = signMessage(signBytes, key.privateKey);
  const hash = sha256(signBytes);
  // `as unknown as`: TypeScript không tự suy ra được K là loại nào trong 8 loại nên phải nói rõ
  return { ...body, signature, hash } as unknown as Transaction;
}

/* ═══════════════════════════════════════════════════════════════════════════
   KIỂM TRA TỰ THÂN — trả về null nếu hợp lệ, hoặc chuỗi mô tả lỗi
   ═══════════════════════════════════════════════════════════════════════════ */
export function validateTransaction(tx: Transaction, chainId?: string): string | null {
  // Định dạng chung. Dữ liệu đến từ mạng nên có thể là bất cứ thứ gì, không tin kiểu khai báo
  if (!tx || typeof tx !== 'object') return 'Giao dịch rỗng';
  if (chainId !== undefined && tx.chainId !== chainId) return `Sai mã mạng: cần ${chainId}, nhận ${String(tx.chainId)}`;
  if (!TX_TYPES.includes(tx.type)) return `Loại giao dịch không hỗ trợ: ${String(tx.type)}`;
  if (!Number.isSafeInteger(tx.nonce) || tx.nonce < 0) return 'Nonce không hợp lệ';
  if (!Number.isSafeInteger(tx.timestamp) || tx.timestamp <= 0) return 'Timestamp không hợp lệ';
  if (typeof tx.publicKey !== 'string' || !HEX32_RE.test(tx.publicKey)) return 'Khoá công khai không hợp lệ';
  // Không có dòng này thì kẻ gian ký bằng khoá của mình mà ghi `from` là địa chỉ người khác
  if (tx.from !== addressFromPublicKey(tx.publicKey)) return 'Địa chỉ gửi không khớp khoá công khai';

  // Nội dung riêng của từng loại giao dịch
  const payloadError = validatePayload(tx);
  if (payloadError) return payloadError;

  // Hash và chữ ký: nội dung bị sửa dù một ký tự cũng không qua được
  if (tx.hash !== hashTransaction(tx)) return 'Hash giao dịch không khớp nội dung';
  if (typeof tx.signature !== 'string' || !verifySignature(txSignBytes(tx), tx.signature, tx.publicKey))
    return 'Chữ ký số không hợp lệ';
  return null;
}

/** Là chuỗi và không quá dài — giới hạn để không ai nhét dữ liệu lớn vào chuỗi khối */
function isShortText(value: unknown, maxLength = 140): boolean {
  return typeof value === 'string' && value.length <= maxLength;
}

/** Tên hiển thị: bắt buộc có, tối đa 100 ký tự */
function isValidName(name: string): boolean {
  return isShortText(name, 100) && name !== '';
}

/** Một vế hoán đổi: đúng mã tiền và số tiền dương */
function isValidLeg(leg: Leg | undefined): boolean {
  return !!leg && CURRENCY_RE.test(leg.currency) && isPositiveAmount(leg.amount);
}

/** Kiểm tra nội dung theo từng loại giao dịch — mỗi loại một hàm ở ngay bên dưới */
function validatePayload(tx: Transaction): string | null {
  if (!tx.payload || typeof tx.payload !== 'object') return 'Thiếu nội dung giao dịch';
  switch (tx.type) {
    case 'transfer':
      return validateTransfer(tx);
    case 'mint':
      return validateMint(tx);
    case 'burn':
      return validateBurn(tx);
    case 'swap_offer':
      return validateSwapOffer(tx);
    case 'swap_accept':
    case 'swap_cancel':
      return HEX32_RE.test(tx.payload.offerId) ? null : 'Mã lệnh chào không hợp lệ';
    case 'gov_propose':
      return validateGovActionShape(tx.payload.action);
    case 'gov_approve':
      return HEX32_RE.test(tx.payload.proposalId) ? null : 'Mã đề xuất không hợp lệ';
  }
}

function validateTransfer(tx: TxOf<'transfer'>): string | null {
  const payload = tx.payload;
  if (!ADDRESS_RE.test(payload.to)) return 'Địa chỉ nhận không hợp lệ';
  if (payload.to === tx.from) return 'Không thể tự chuyển cho chính mình';
  if (!CURRENCY_RE.test(payload.currency)) return 'Mã tiền tệ không hợp lệ';
  if (!isPositiveAmount(payload.amount)) return 'Số tiền phải là số nguyên dương (đơn vị nhỏ nhất)';
  if (!PAYMENT_ID_RE.test(payload.paymentId)) return 'paymentId không hợp lệ (1–64 ký tự A-Z a-z 0-9 . _ : -)';
  if (!isShortText(payload.reference)) return 'Nội dung tham chiếu tối đa 140 ký tự';
  return null;
}

function validateMint(tx: TxOf<'mint'>): string | null {
  const payload = tx.payload;
  if (!ADDRESS_RE.test(payload.to)) return 'Địa chỉ nhận không hợp lệ';
  if (!CURRENCY_RE.test(payload.currency)) return 'Mã tiền tệ không hợp lệ';
  if (!isPositiveAmount(payload.amount)) return 'Số tiền phải là số nguyên dương';
  if (!isShortText(payload.reference)) return 'Nội dung tham chiếu tối đa 140 ký tự';
  return null;
}

function validateBurn(tx: TxOf<'burn'>): string | null {
  const payload = tx.payload;
  if (!CURRENCY_RE.test(payload.currency)) return 'Mã tiền tệ không hợp lệ';
  if (!isPositiveAmount(payload.amount)) return 'Số tiền phải là số nguyên dương';
  if (!isShortText(payload.reference)) return 'Nội dung tham chiếu tối đa 140 ký tự';
  return null;
}

function validateSwapOffer(tx: TxOf<'swap_offer'>): string | null {
  const { counterparty, give, receive, expiresAt } = tx.payload;
  if (!ADDRESS_RE.test(counterparty) || counterparty === tx.from) return 'Đối tác hoán đổi không hợp lệ';
  if (!isValidLeg(give) || !isValidLeg(receive)) return 'Vế hoán đổi không hợp lệ';
  if (give.currency === receive.currency) return 'Hai vế hoán đổi phải là hai đồng tiền khác nhau';
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= tx.timestamp) return 'Thời hạn chào phải sau thời điểm tạo';
  return null;
}

/** Kiểm tra định dạng của một quyết định quản trị (chưa xét tới sổ cái — việc đó của state.ts › checkGovAction) */
export function validateGovActionShape(action: GovAction): string | null {
  if (!action || typeof action !== 'object') return 'Thiếu nội dung quyết định';
  switch (action.type) {
    case 'add_member': {
      const member = action.member;
      if (!member || !ADDRESS_RE.test(member.address)) return 'Địa chỉ thành viên không hợp lệ';
      if (!ID_RE.test(member.id)) return 'Mã thành viên không hợp lệ (chữ thường, số, gạch nối)';
      if (!isValidName(member.name)) return 'Tên thành viên không hợp lệ';
      if (member.role !== 'bank' && member.role !== 'central_bank') return 'Vai trò phải là bank hoặc central_bank';
      if (!COUNTRY_RE.test(member.country)) return 'Mã quốc gia phải gồm 2 chữ in hoa';
      return null;
    }
    case 'set_frozen':
      if (!ADDRESS_RE.test(action.address)) return 'Địa chỉ không hợp lệ';
      if (typeof action.frozen !== 'boolean') return 'frozen phải là true/false';
      if (!isShortText(action.reason)) return 'Lý do tối đa 140 ký tự';
      return null;
    case 'add_currency': {
      const currency = action.currency;
      if (!currency || !CURRENCY_RE.test(currency.code)) return 'Mã tiền tệ không hợp lệ';
      if (!isValidName(currency.name)) return 'Tên tiền tệ không hợp lệ';
      const decimals = currency.decimals;
      if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) return 'Số chữ số lẻ phải từ 0 đến 18';
      if (!ADDRESS_RE.test(currency.issuer)) return 'Địa chỉ bên phát hành không hợp lệ';
      return null;
    }
    case 'add_validator': {
      const validator = action.validator;
      if (!validator || !ID_RE.test(validator.id)) return 'Mã validator không hợp lệ';
      if (!isValidName(validator.name)) return 'Tên validator không hợp lệ';
      if (!COUNTRY_RE.test(validator.country)) return 'Mã quốc gia phải gồm 2 chữ in hoa';
      if (validator.url !== undefined && !isShortText(validator.url, 200)) return 'URL quá dài';
      if (!HEX32_RE.test(validator.publicKey)) return 'Khoá công khai validator không hợp lệ';
      return null;
    }
    case 'add_observer': {
      const observer = action.observer;
      if (!observer || !ID_RE.test(observer.id)) return 'Mã node quan sát không hợp lệ';
      if (!isValidName(observer.name)) return 'Tên node quan sát không hợp lệ';
      if (!HEX32_RE.test(observer.publicKey)) return 'Khoá công khai không hợp lệ';
      return null;
    }
    case 'remove_validator':
    case 'remove_observer':
      return ID_RE.test(action.id) ? null : 'Mã không hợp lệ';
    default:
      return `Loại quyết định không hỗ trợ: ${String((action as { type?: string }).type)}`;
  }
}

/** Các địa chỉ liên quan tới giao dịch — dùng để lập chỉ mục lịch sử tài khoản */
export function txParties(tx: Transaction): string[] {
  // Set tự bỏ phần tử trùng, vd NHTW phát hành tiền cho chính mình thì chỉ tính một lần
  const parties = new Set<string>([tx.from]);
  if (tx.type === 'transfer' || tx.type === 'mint') parties.add(tx.payload.to);
  if (tx.type === 'swap_offer') parties.add(tx.payload.counterparty);
  return [...parties];
}
