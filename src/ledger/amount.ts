/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 2 · SỔ CÁI]  amount.ts — Số tiền là SỐ NGUYÊN, không bao giờ là số thực
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Kiểm tra, cộng, trừ, so sánh và định dạng số tiền.
   • Ai gọi file này?  ledger/transaction.ts, ledger/state.ts, cli/, web/
   • File này gọi ai?  Không gọi ai.

   💡 VÌ SAO KHÔNG DÙNG number?
      0.1 + 0.2 = 0.30000000000000004 trong JavaScript. Với tiền thì sai 1 đồng
      cũng là sai. Ngoài ra number chỉ chính xác tới 2^53 ≈ 9 triệu tỷ.
      ⇒ Lưu số tiền theo ĐƠN VỊ NHỎ NHẤT (VND: đồng, THB: satang = 1/100 baht)
        dưới dạng chuỗi số nguyên, tính toán bằng BigInt. Ví dụ:
           1.500,25 THB  →  "150025"     (decimals = 2)
           2.000.000 VND →  "2000000"    (decimals = 0)
   ═══════════════════════════════════════════════════════════════════════════ */
import type { Amount } from '../types.js';

/** Số nguyên không âm, không có số 0 ở đầu, tối đa 36 chữ số */
const AMOUNT_RE = /^(0|[1-9][0-9]{0,35})$/;

export function isAmount(value: unknown): value is Amount {
  return typeof value === 'string' && AMOUNT_RE.test(value);
}

/** Số tiền hợp lệ VÀ lớn hơn 0 */
export function isPositiveAmount(value: unknown): value is Amount {
  return isAmount(value) && value !== '0';
}

export function toBig(amount: Amount): bigint {
  if (!isAmount(amount)) throw new Error(`Số tiền không hợp lệ: ${String(amount)}`);
  return BigInt(amount);
}

export function addAmount(a: Amount, b: Amount): Amount {
  return (toBig(a) + toBig(b)).toString();
}

/** a − b; ném lỗi nếu kết quả âm (gọi sau khi đã kiểm tra đủ số dư) */
export function subAmount(a: Amount, b: Amount): Amount {
  const r = toBig(a) - toBig(b);
  if (r < 0n) throw new Error(`Số dư âm: ${a} − ${b}`);
  return r.toString();
}

/** -1 nếu a < b, 0 nếu bằng, 1 nếu a > b */
export function cmpAmount(a: Amount, b: Amount): -1 | 0 | 1 {
  const x = toBig(a);
  const y = toBig(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

/**
 * Đổi số người dùng gõ ("1500.25", "1,500.25", "2000000") sang đơn vị nhỏ nhất.
 * Ném lỗi nếu có nhiều chữ số lẻ hơn đồng tiền cho phép.
 */
export function parseUnits(human: string, decimals: number): Amount {
  const s = String(human).trim().replace(/[_,\s]/g, '');
  const m = /^([0-9]+)(?:\.([0-9]+))?$/.exec(s);
  if (!m) throw new Error(`Không đọc được số tiền "${human}"`);
  const [, whole, frac = ''] = m;
  if (frac.length > decimals) throw new Error(`Đồng tiền này chỉ có ${decimals} chữ số lẻ`);
  const units = BigInt(whole + frac.padEnd(decimals, '0'));
  return units.toString();
}

/** Đổi từ đơn vị nhỏ nhất sang dạng dễ đọc: ("150025", 2) → "1,500.25" */
export function formatUnits(amount: Amount, decimals: number): string {
  const s = toBig(amount).toString().padStart(decimals + 1, '0');
  const whole = s.slice(0, s.length - decimals) || '0';
  const frac = decimals > 0 ? s.slice(s.length - decimals) : '';
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return frac ? `${grouped}.${frac}` : grouped;
}
