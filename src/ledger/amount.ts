/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 2 · SỔ CÁI]  amount.ts — Số tiền là SỐ NGUYÊN, không bao giờ là số thực
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Kiểm tra, cộng, trừ, so sánh và định dạng số tiền.
   • Ai gọi file này?  ledger/transaction.ts, ledger/state.ts, cli/index.ts, demo.ts
                       (web/app.js có bản viết riêng của formatUnits, parseUnits)
   • File này gọi ai?  Không gọi ai.

   💡 VÌ SAO KHÔNG DÙNG number?
      0.1 + 0.2 = 0.30000000000000004 trong JavaScript. Với tiền thì sai 1 đồng
      cũng là sai. Ngoài ra number chỉ chính xác tới 2^53 ≈ 9 triệu tỷ.
      ⇒ Lưu số tiền theo ĐƠN VỊ NHỎ NHẤT (VND: đồng, THB: satang = 1/100 baht)
        dưới dạng chuỗi số nguyên, tính toán bằng BigInt. Ví dụ:
           1,500.25 THB  →  "150025"     (decimals = 2)
           2,000,000 VND →  "2000000"    (decimals = 0)
        Cách viết: dấu phẩy ngăn hàng nghìn, dấu chấm ngăn phần lẻ.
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

/** Chuỗi → BigInt để tính toán. Chuỗi không phải số tiền hợp lệ thì ném lỗi */
export function toBig(amount: Amount): bigint {
  if (!isAmount(amount)) throw new Error(`Số tiền không hợp lệ: ${String(amount)}`);
  return BigInt(amount);
}

export function addAmount(a: Amount, b: Amount): Amount {
  return (toBig(a) + toBig(b)).toString();
}

/** a − b; ném lỗi nếu kết quả âm (gọi sau khi đã kiểm tra đủ số dư) */
export function subAmount(a: Amount, b: Amount): Amount {
  const result = toBig(a) - toBig(b);
  if (result < 0n) throw new Error(`Số dư âm: ${a} − ${b}`); // 0n là số 0 kiểu BigInt
  return result.toString();
}

/** -1 nếu a < b, 0 nếu bằng, 1 nếu a > b */
export function cmpAmount(a: Amount, b: Amount): -1 | 0 | 1 {
  const left = toBig(a);
  const right = toBig(b);
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

/**
 * Đổi số người dùng gõ ("1500.25", "1,500.25", "2000000") sang đơn vị nhỏ nhất.
 * Ném lỗi nếu có nhiều chữ số lẻ hơn đồng tiền cho phép.
 * Ví dụ với THB (decimals = 2):  "1,500.5" → nguyên "1500", lẻ "5" → "1500" + "50" → "150050"
 */
export function parseUnits(human: string, decimals: number): Amount {
  const cleaned = String(human).trim().replace(/[_,\s]/g, ''); // bỏ dấu phân cách hàng nghìn
  // Cặp ngoặc thứ 1 bắt phần nguyên, thứ 2 bắt phần lẻ. (?:…)? = cả cụm ".số" có thể vắng mặt
  const match = /^([0-9]+)(?:\.([0-9]+))?$/.exec(cleaned);
  if (!match) throw new Error(`Không đọc được số tiền "${human}"`);

  const whole = match[1]; // phần trước dấu chấm
  const fraction = match[2] ?? ''; // phần sau dấu chấm, có thể không có
  if (fraction.length > decimals) throw new Error(`Đồng tiền này chỉ có ${decimals} chữ số lẻ`);

  // Thêm số 0 cho đủ số chữ số lẻ rồi ghép liền: chỉ là nối chuỗi, không nhân chia nên không sai số
  const units = BigInt(whole + fraction.padEnd(decimals, '0'));
  return units.toString();
}

/** Đổi từ đơn vị nhỏ nhất sang dạng dễ đọc — ngược với parseUnits: ("150025", 2) → "1,500.25" */
export function formatUnits(amount: Amount, decimals: number): string {
  // Thêm số 0 ở đầu để luôn có ít nhất 1 chữ số phần nguyên: ("5", 2) → "005" → "0.05"
  const digits = toBig(amount).toString().padStart(decimals + 1, '0');
  const splitAt = digits.length - decimals;
  const whole = digits.slice(0, splitAt);
  const fraction = digits.slice(splitAt);
  // Chèn dấu phẩy ở chỗ mà từ đó đến hết số còn đúng 3, 6, 9… chữ số: "2000000" → "2,000,000"
  // (\B: không chèn ở đầu số; (?=…): chỉ nhìn phía sau, không xoá ký tự nào)
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return fraction ? `${grouped}.${fraction}` : grouped;
}
