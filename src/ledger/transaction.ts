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
import type { GovAction, Leg, Transaction, TxBody, TxPayloadMap, TxType } from '../types.js';
import { isPositiveAmount } from './amount.js';
import { addressFromPublicKey, signMessage, verifySignature, type KeyPair } from './keys.js';

/* ── Các mẫu định dạng dùng chung ───────────────────────────────────────── */
export const ADDRESS_RE = /^0x[0-9a-f]{40}$/;
export const HEX32_RE = /^[0-9a-f]{64}$/;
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
 */
export function createTransaction<K extends TxType>(input: CreateTxInput<K>, key: KeyPair): Transaction {
  const body: TxBody<K> = {
    chainId: input.chainId,
    type: input.type,
    from: key.address,
    nonce: input.nonce,
    timestamp: input.timestamp ?? Date.now(),
    payload: input.payload,
    publicKey: key.publicKey,
  };
  const signBytes = txSignBytes(body);
  return { ...body, signature: signMessage(signBytes, key.privateKey), hash: sha256(signBytes) } as unknown as Transaction;
}

/* ═══════════════════════════════════════════════════════════════════════════
   KIỂM TRA TỰ THÂN — trả về null nếu hợp lệ, hoặc chuỗi mô tả lỗi
   ═══════════════════════════════════════════════════════════════════════════ */
export function validateTransaction(tx: Transaction, chainId?: string): string | null {
  if (!tx || typeof tx !== 'object') return 'Giao dịch rỗng';
  if (chainId !== undefined && tx.chainId !== chainId) return `Sai mã mạng: cần ${chainId}, nhận ${String(tx.chainId)}`;
  if (!TX_TYPES.includes(tx.type)) return `Loại giao dịch không hỗ trợ: ${String(tx.type)}`;
  if (!Number.isSafeInteger(tx.nonce) || tx.nonce < 0) return 'Nonce không hợp lệ';
  if (!Number.isSafeInteger(tx.timestamp) || tx.timestamp <= 0) return 'Timestamp không hợp lệ';
  if (typeof tx.publicKey !== 'string' || !HEX32_RE.test(tx.publicKey)) return 'Khoá công khai không hợp lệ';
  if (tx.from !== addressFromPublicKey(tx.publicKey)) return 'Địa chỉ gửi không khớp khoá công khai';

  const payloadError = validatePayload(tx);
  if (payloadError) return payloadError;

  if (tx.hash !== hashTransaction(tx)) return 'Hash giao dịch không khớp nội dung';
  if (typeof tx.signature !== 'string' || !verifySignature(txSignBytes(tx), tx.signature, tx.publicKey))
    return 'Chữ ký số không hợp lệ';
  return null;
}

function isRef(s: unknown, max = 140): boolean {
  return typeof s === 'string' && s.length <= max;
}

function validLeg(leg: Leg | undefined): boolean {
  return !!leg && CURRENCY_RE.test(leg.currency) && isPositiveAmount(leg.amount);
}

/** Kiểm tra nội dung theo từng loại giao dịch */
function validatePayload(tx: Transaction): string | null {
  const p = tx.payload as unknown as Record<string, unknown>;
  if (!p || typeof p !== 'object') return 'Thiếu nội dung giao dịch';
  switch (tx.type) {
    case 'transfer': {
      const t = tx.payload;
      if (!ADDRESS_RE.test(t.to)) return 'Địa chỉ nhận không hợp lệ';
      if (t.to === tx.from) return 'Không thể tự chuyển cho chính mình';
      if (!CURRENCY_RE.test(t.currency)) return 'Mã tiền tệ không hợp lệ';
      if (!isPositiveAmount(t.amount)) return 'Số tiền phải là số nguyên dương (đơn vị nhỏ nhất)';
      if (!PAYMENT_ID_RE.test(t.paymentId)) return 'paymentId không hợp lệ (1–64 ký tự A-Z a-z 0-9 . _ : -)';
      if (!isRef(t.reference)) return 'Nội dung tham chiếu tối đa 140 ký tự';
      return null;
    }
    case 'mint': {
      const t = tx.payload;
      if (!ADDRESS_RE.test(t.to)) return 'Địa chỉ nhận không hợp lệ';
      if (!CURRENCY_RE.test(t.currency)) return 'Mã tiền tệ không hợp lệ';
      if (!isPositiveAmount(t.amount)) return 'Số tiền phải là số nguyên dương';
      if (!isRef(t.reference)) return 'Nội dung tham chiếu tối đa 140 ký tự';
      return null;
    }
    case 'burn': {
      const t = tx.payload;
      if (!CURRENCY_RE.test(t.currency)) return 'Mã tiền tệ không hợp lệ';
      if (!isPositiveAmount(t.amount)) return 'Số tiền phải là số nguyên dương';
      if (!isRef(t.reference)) return 'Nội dung tham chiếu tối đa 140 ký tự';
      return null;
    }
    case 'swap_offer': {
      const t = tx.payload;
      if (!ADDRESS_RE.test(t.counterparty) || t.counterparty === tx.from) return 'Đối tác hoán đổi không hợp lệ';
      if (!validLeg(t.give) || !validLeg(t.receive)) return 'Vế hoán đổi không hợp lệ';
      if (t.give.currency === t.receive.currency) return 'Hai vế hoán đổi phải là hai đồng tiền khác nhau';
      if (!Number.isSafeInteger(t.expiresAt) || t.expiresAt <= tx.timestamp) return 'Thời hạn chào phải sau thời điểm tạo';
      return null;
    }
    case 'swap_accept':
    case 'swap_cancel':
      return HEX32_RE.test(tx.payload.offerId) ? null : 'Mã lệnh chào không hợp lệ';
    case 'gov_propose':
      return validateGovActionShape(tx.payload.action);
    case 'gov_approve':
      return HEX32_RE.test(tx.payload.proposalId) ? null : 'Mã đề xuất không hợp lệ';
  }
}

/** Kiểm tra định dạng của một quyết định quản trị (chưa xét tới sổ cái) */
export function validateGovActionShape(a: GovAction): string | null {
  if (!a || typeof a !== 'object') return 'Thiếu nội dung quyết định';
  switch (a.type) {
    case 'add_member': {
      const m = a.member;
      if (!m || !ADDRESS_RE.test(m.address)) return 'Địa chỉ thành viên không hợp lệ';
      if (!ID_RE.test(m.id)) return 'Mã thành viên không hợp lệ (chữ thường, số, gạch nối)';
      if (!isRef(m.name, 100) || !m.name) return 'Tên thành viên không hợp lệ';
      if (m.role !== 'bank' && m.role !== 'central_bank') return 'Vai trò phải là bank hoặc central_bank';
      if (!COUNTRY_RE.test(m.country)) return 'Mã quốc gia phải gồm 2 chữ in hoa';
      return null;
    }
    case 'set_frozen':
      if (!ADDRESS_RE.test(a.address)) return 'Địa chỉ không hợp lệ';
      if (typeof a.frozen !== 'boolean') return 'frozen phải là true/false';
      return isRef(a.reason) ? null : 'Lý do tối đa 140 ký tự';
    case 'add_currency': {
      const c = a.currency;
      if (!c || !CURRENCY_RE.test(c.code)) return 'Mã tiền tệ không hợp lệ';
      if (!isRef(c.name, 100) || !c.name) return 'Tên tiền tệ không hợp lệ';
      if (!Number.isInteger(c.decimals) || c.decimals < 0 || c.decimals > 18) return 'Số chữ số lẻ phải từ 0 đến 18';
      return ADDRESS_RE.test(c.issuer) ? null : 'Địa chỉ bên phát hành không hợp lệ';
    }
    case 'add_validator': {
      const v = a.validator;
      if (!v || !ID_RE.test(v.id)) return 'Mã validator không hợp lệ';
      if (!isRef(v.name, 100) || !v.name) return 'Tên validator không hợp lệ';
      if (!COUNTRY_RE.test(v.country)) return 'Mã quốc gia phải gồm 2 chữ in hoa';
      if (v.url !== undefined && !isRef(v.url, 200)) return 'URL quá dài';
      return HEX32_RE.test(v.publicKey) ? null : 'Khoá công khai validator không hợp lệ';
    }
    case 'add_observer': {
      const o = a.observer;
      if (!o || !ID_RE.test(o.id)) return 'Mã node quan sát không hợp lệ';
      if (!isRef(o.name, 100) || !o.name) return 'Tên node quan sát không hợp lệ';
      return HEX32_RE.test(o.publicKey) ? null : 'Khoá công khai không hợp lệ';
    }
    case 'remove_validator':
    case 'remove_observer':
      return ID_RE.test(a.id) ? null : 'Mã không hợp lệ';
    default:
      return `Loại quyết định không hỗ trợ: ${String((a as { type?: string }).type)}`;
  }
}

/** Các địa chỉ liên quan tới giao dịch — dùng để lập chỉ mục lịch sử tài khoản */
export function txParties(tx: Transaction): string[] {
  const set = new Set<string>([tx.from]);
  switch (tx.type) {
    case 'transfer':
    case 'mint':
      set.add(tx.payload.to);
      break;
    case 'swap_offer':
      set.add(tx.payload.counterparty);
      break;
    default:
      break;
  }
  return [...set];
}
