/* ═══════════════════════════════════════════════════════════════════════════
   [TV2 · SỔ CÁI]  transaction.ts — Đóng gói, ký và kiểm tra nhanh giao dịch
   ───────────────────────────────────────────────────────────────────────────
   • HÌNH DUNG NGOÀI ĐỜI:
                  Như tờ uỷ nhiệm chi ngân hàng kèm nhân viên gác cổng vòng ngoài — viết,
                  ký phiếu rồi soi xem đúng mẫu, đúng chữ ký chưa trước khi đưa vào sổ kế toán.
   • LÀM GÌ:      Tạo ra 1 giao dịch hoàn chỉnh (có chữ ký + mã băm) cho 8 nghiệp vụ
                  và thực hiện kiểm tra "lớp 1" ngay khi giao dịch gửi tới.
   • TẠI SAO CẦN: Cần 1 khuôn mẫu thống nhất cho mọi giao dịch, và cần lọc bỏ ngay
                  những giao dịch giả mạo, sai định dạng, sai mạng trước khi chạm vào sổ cái.

   • Ý CHÍNH CẦN NHỚ:
     - Mỗi giao dịch có 3 phần: nội dung (body), chữ ký (signature) và mã băm (hash).
       Sửa 1 ký tự trong nội dung → mã băm lệch và chữ ký hỏng ngay.
     - Kiểm tra lớp 1 (ở file này): chỉ nhìn vào bản thân giao dịch — đúng định dạng,
       đúng chainId (chống lấy giao dịch mạng khác phát lại), đúng hash, đúng chữ ký.
     - Kiểm tra lớp 2 (ở state.ts): mới tra sổ cái xem có đủ tiền, đúng quyền, đúng nonce không.
     - Quy ước: hàm validate… trả về null = hợp lệ, trả về chuỗi = lý do lỗi.
   ═══════════════════════════════════════════════════════════════════════════ */
import { canonicalize, sha256 } from '../core/hash.js';
import type { GovAction, Leg, Transaction, TxBody, TxOf, TxPayloadMap, TxType } from '../types.js';
import { isPositiveAmount } from './amount.js';
import { addressFromPublicKey, signMessage, verifySignature, type KeyPair } from './keys.js';

/* Các mẫu định dạng dùng để chặn dữ liệu sai cấu trúc ngay từ lớp 1 */
export const ADDRESS_RE = /^0x[0-9a-f]{40}$/; // địa chỉ ví: 0x + 40 ký tự hex
export const HEX32_RE = /^[0-9a-f]{64}$/; // mã băm hoặc khoá công khai: 64 ký tự hex
export const CURRENCY_RE = /^[A-Z]{3,10}$/; // mã tiền in hoa: VND, THB
export const ID_RE = /^[a-z0-9][a-z0-9-]{1,31}$/; // mã thành viên / mã node: bank-vn, vn
export const COUNTRY_RE = /^[A-Z]{2}$/; // mã nước 2 chữ in hoa: VN, TH
export const PAYMENT_ID_RE = /^[A-Za-z0-9._:-]{1,64}$/; // mã lệnh thanh toán: INV-001

/** 8 loại giao dịch hệ thống hỗ trợ */
export const TX_TYPES: TxType[] = [
  'transfer', // chuyển tiền
  'mint', // phát hành tiền
  'burn', // thu hồi tiền
  'swap_offer', // chào hoán đổi PvP
  'swap_accept', // chấp nhận hoán đổi PvP
  'swap_cancel', // huỷ lệnh chào PvP
  'gov_propose', // đề xuất quản trị
  'gov_approve', // phê duyệt đề xuất
];

/* ═══════════════════════════════════════════════════════════════════════════
   TẠO VÀ KÝ
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * LÀM GÌ: Gộp 7 trường nội dung giao dịch thành 1 chuỗi JSON chuẩn (sắp key A→Z) để đem đi ký và băm.
 * TẠI SAO CẦN: Mọi máy luôn tạo ra cùng 1 chuỗi để kiểm tra khớp hash/chữ ký; bỏ `signature` và `hash` vì lúc ký chưa có.
 */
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

/**
 * LÀM GÌ: Băm SHA-256 nội dung giao dịch để tạo mã định danh duy nhất (`tx.hash`).
 * TẠI SAO CẦN: Dùng để tra cứu, chống trùng trong mempool, gom vào cây Merkle và phát hiện sửa dữ liệu.
 */
export function hashTransaction(tx: TxBody): string {
  return sha256(txSignBytes(tx));
}

export type TxPayload = TxPayloadMap[TxType];

export interface CreateTxInput {
  chainId: string;
  type: TxType;
  nonce: number;
  payload: TxPayload;
  timestamp?: number; // không đưa thì lấy giờ hiện tại
}

/**
 * LÀM GÌ: Đóng gói, ký bằng `key.privateKey` và gắn `hash` tạo ra một giao dịch hoàn chỉnh tại máy người gửi.
 * TẠI SAO CẦN: Khoá riêng chỉ dùng để ký rồi bỏ lại tại máy, tuyệt đối không gửi lên mạng.
 */
export function createTransaction(input: CreateTxInput, key: KeyPair): Transaction {
  // ① Nội dung giao dịch
  const body = {
    chainId: input.chainId,
    type: input.type,
    from: key.address,
    nonce: input.nonce,
    timestamp: input.timestamp ?? Date.now(),
    payload: input.payload,
    publicKey: key.publicKey,
  };

  // ② Chuẩn hoá thành 1 chuỗi duy nhất
  const signBytes = txSignBytes(body);

  // ③ Ký và băm chuỗi đó
  const signature = signMessage(signBytes, key.privateKey);
  const hash = sha256(signBytes);

  return { ...body, signature, hash } as Transaction;
}

/* ═══════════════════════════════════════════════════════════════════════════
   KIỂM TRA LỚP 1
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * LÀM GÌ: Kiểm tra bản thân giao dịch khi chưa cần xem sổ cái (trường chung, `chainId`, khớp địa chỉ, `payload`, hash và chữ ký).
 * TẠI SAO CẦN: Lọc sạch giao dịch rác/giả mạo ngay từ đầu và dùng lại được khi kiểm toán các block cũ.
 */
export function validateTransaction(tx: Transaction, chainId?: string): string | null {
  // ① Kiểm tra các trường chung và chống phát lại chéo mạng (`chainId`)
  if (!tx || typeof tx !== 'object') return 'Giao dịch rỗng';
  if (chainId !== undefined && tx.chainId !== chainId) return `Sai mã mạng: cần ${chainId}, nhận ${String(tx.chainId)}`;
  if (!TX_TYPES.includes(tx.type)) return `Loại giao dịch không hỗ trợ: ${String(tx.type)}`;
  if (!Number.isSafeInteger(tx.nonce) || tx.nonce < 0) return 'Nonce không hợp lệ';
  if (!Number.isSafeInteger(tx.timestamp) || tx.timestamp <= 0) return 'Timestamp không hợp lệ';
  if (typeof tx.publicKey !== 'string' || !HEX32_RE.test(tx.publicKey)) return 'Khoá công khai không hợp lệ';
  // Chống mạo danh: địa chỉ gửi phải tính ra được từ khoá công khai đi kèm
  if (tx.from !== addressFromPublicKey(tx.publicKey)) return 'Địa chỉ gửi không khớp khoá công khai';

  // ② Kiểm tra nội dung riêng theo loại giao dịch
  const payloadError = validatePayload(tx);
  if (payloadError) return payloadError;

  // ③ Kiểm tra mã băm và chữ ký số (sửa 1 ký tự cũng bị phát hiện)
  if (tx.hash !== hashTransaction(tx)) return 'Hash giao dịch không khớp nội dung';
  if (typeof tx.signature !== 'string') return 'Chữ ký số không hợp lệ';
  if (!verifySignature(txSignBytes(tx), tx.signature, tx.publicKey)) return 'Chữ ký số không hợp lệ';
  return null;
}

/** LÀM GÌ: Kiểm tra chuỗi không vượt quá `maxLength` ký tự để chặn nhồi văn bản quá dài vào block */
function isShortText(value: unknown, maxLength: number): boolean {
  return typeof value === 'string' && value.length <= maxLength;
}

/** LÀM GÌ: Kiểm tra tên hiển thị không rỗng và tối đa 100 ký tự */
function isValidName(name: string): boolean {
  return isShortText(name, 100) && name !== '';
}

/** LÀM GÌ: Kiểm tra 1 vế hoán đổi PvP phải có mã tiền đúng và số tiền dương */
function isValidLeg(leg: Leg): boolean {
  if (!leg) return false;
  return CURRENCY_RE.test(leg.currency) && isPositiveAmount(leg.amount);
}

/** LÀM GÌ: Chọn đúng hàm kiểm tra nội dung `payload` tương ứng với 1 trong 8 loại giao dịch */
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
      if (!HEX32_RE.test(tx.payload.offerId)) return 'Mã lệnh chào không hợp lệ';
      return null;
    case 'gov_propose':
      return validateGovActionShape(tx.payload.action);
    case 'gov_approve':
      if (!HEX32_RE.test(tx.payload.proposalId)) return 'Mã đề xuất không hợp lệ';
      return null;
  }
}

/** LÀM GÌ: Kiểm tra định dạng lệnh chuyển tiền (địa chỉ nhận, không tự chuyển, tiền dương, có `paymentId`) */
function validateTransfer(tx: TxOf<'transfer'>): string | null {
  const payload = tx.payload;
  if (!ADDRESS_RE.test(payload.to)) return 'Địa chỉ nhận không hợp lệ';
  if (payload.to === tx.from) return 'Không thể tự chuyển cho chính mình';
  if (!CURRENCY_RE.test(payload.currency)) return 'Mã tiền tệ không hợp lệ';
  if (!isPositiveAmount(payload.amount)) return 'Số tiền phải là số nguyên dương (đơn vị nhỏ nhất)';
  if (!PAYMENT_ID_RE.test(payload.paymentId)) return 'paymentId không hợp lệ (1–64 ký tự A-Z a-z 0-9 . _ : -)';
  if (!isShortText(payload.reference, 140)) return 'Nội dung tham chiếu tối đa 140 ký tự';
  return null;
}

/** LÀM GÌ: Kiểm tra định dạng lệnh phát hành tiền (địa chỉ nhận, mã tiền, số tiền dương) */
function validateMint(tx: TxOf<'mint'>): string | null {
  const payload = tx.payload;
  if (!ADDRESS_RE.test(payload.to)) return 'Địa chỉ nhận không hợp lệ';
  if (!CURRENCY_RE.test(payload.currency)) return 'Mã tiền tệ không hợp lệ';
  if (!isPositiveAmount(payload.amount)) return 'Số tiền phải là số nguyên dương';
  if (!isShortText(payload.reference, 140)) return 'Nội dung tham chiếu tối đa 140 ký tự';
  return null;
}

/** LÀM GÌ: Kiểm tra định dạng lệnh thu hồi tiền (chỉ cần mã tiền và số tiền dương vì NHTW tự đốt tiền của mình) */
function validateBurn(tx: TxOf<'burn'>): string | null {
  const payload = tx.payload;
  if (!CURRENCY_RE.test(payload.currency)) return 'Mã tiền tệ không hợp lệ';
  if (!isPositiveAmount(payload.amount)) return 'Số tiền phải là số nguyên dương';
  if (!isShortText(payload.reference, 140)) return 'Nội dung tham chiếu tối đa 140 ký tự';
  return null;
}

/**
 * LÀM GÌ: Kiểm tra định dạng lệnh chào PvP (đối tác khác mình, 2 vế phải khác đồng tiền, hạn sau lúc tạo).
 * TẠI SAO CẦN: Chặn các lệnh chào vô nghĩa ngay từ lớp 1 trước khi đưa lên sổ cái.
 */
function validateSwapOffer(tx: TxOf<'swap_offer'>): string | null {
  const { counterparty, give, receive, expiresAt } = tx.payload;
  if (!ADDRESS_RE.test(counterparty) || counterparty === tx.from) return 'Đối tác hoán đổi không hợp lệ';
  if (!isValidLeg(give) || !isValidLeg(receive)) return 'Vế hoán đổi không hợp lệ';
  if (give.currency === receive.currency) return 'Hai vế hoán đổi phải là hai đồng tiền khác nhau';
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= tx.timestamp) return 'Thời hạn chào phải sau thời điểm tạo';
  return null;
}

/**
 * LÀM GÌ: Kiểm tra định dạng của 7 loại quyết định quản trị (thêm/đóng băng thành viên, thêm tiền, thêm/bỏ node).
 * TẠI SAO CẦN: Dùng chung cho cả `gov_propose` lẫn kiểm tra file `genesis.json`.
 */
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
      if (!isShortText(action.reason, 140)) return 'Lý do tối đa 140 ký tự';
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
      if (!ID_RE.test(action.id)) return 'Mã không hợp lệ';
      return null;
    default:
      return `Loại quyết định không hỗ trợ: ${String((action as any).type)}`;
  }
}

/**
 * LÀM GÌ: Lấy danh sách các địa chỉ liên quan tới giao dịch (người gửi, người nhận, hoặc đối tác PvP).
 * TẠI SAO CẦN: Giúp SQLite đánh chỉ mục để tra nhanh lịch sử giao dịch của 1 ngân hàng.
 */
export function txParties(tx: Transaction): string[] {
  const parties = [tx.from];
  if (tx.type === 'transfer' || tx.type === 'mint') parties.push(tx.payload.to);
  if (tx.type === 'swap_offer') parties.push(tx.payload.counterparty);
  return [...new Set(parties)]; // bỏ địa chỉ trùng nếu có
}
