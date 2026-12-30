/* ═══════════════════════════════════════════════════════════════════════════
   [TV2 · SỔ CÁI]  amount.ts — Tính toán và định dạng số tiền chính xác
   ───────────────────────────────────────────────────────────────────────────
   • HÌNH DUNG NGOÀI ĐỜI:
                  Như máy tính tiền chuyên dụng của ngân hàng — tính mọi số tiền theo
                  đơn vị xu/satang bằng số nguyên lớn để không bao giờ sai dù 1 đồng.
   • LÀM GÌ:      Kiểm tra, cộng, trừ, so sánh số tiền và đổi qua lại giữa dạng
                  người đọc ("1,500.25") với dạng máy lưu ("150025").
   • TẠI SAO CẦN: Kiểu số thường (number) trong JavaScript bị sai số lẻ
                  (0.1 + 0.2 = 0.30000000000000004) và tràn số khi tính hàng nghìn tỷ.
                  Trong thanh toán ngân hàng không được phép sai dù 1 đồng.

   • Ý CHÍNH CẦN NHỚ:
     - Số tiền luôn lưu theo ĐƠN VỊ NHỎ NHẤT dưới dạng chuỗi số nguyên (vd "150025" = 1500.25 THB).
     - Khi cộng, trừ, so sánh thì chuyển sang BigInt (số nguyên lớn tuỳ ý) nên luôn chính xác 100%.
     - Mỗi đồng tiền có số chữ số lẻ riêng: VND có 0 số lẻ, THB/SGD/MYR có 2 số lẻ.
   ═══════════════════════════════════════════════════════════════════════════ */
import type { Amount } from '../types.js';

/** Mẫu số tiền hợp lệ: "0", hoặc số nguyên dương không có số 0 thừa ở đầu (tối đa 36 chữ số) */
const AMOUNT_RE = /^(0|[1-9][0-9]{0,35})$/;

/**
 * LÀM GÌ: Kiểm tra giá trị có phải chuỗi số tiền hợp lệ không (không âm, không thập phân, không số 0 thừa).
 * TẠI SAO CẦN: Chặn dữ liệu rác và đảm bảo cùng 1 số tiền luôn viết giống nhau (vd "10" chứ không phải "010").
 */
export function isAmount(value: unknown): boolean {
  return typeof value === 'string' && AMOUNT_RE.test(value);
}

/** LÀM GÌ: Kiểm tra số tiền hợp lệ và lớn hơn 0 (chặn giao dịch 0 đồng) */
export function isPositiveAmount(value: unknown): boolean {
  return isAmount(value) && value !== '0';
}

/** LÀM GÌ: Kiểm tra rồi đổi chuỗi số tiền sang kiểu BigInt để tính toán chính xác */
export function toBig(amount: Amount): bigint {
  if (!isAmount(amount)) throw new Error(`Số tiền không hợp lệ: ${String(amount)}`);
  return BigInt(amount);
}

/** LÀM GÌ: Cộng 2 số tiền (`a + b`) bằng BigInt để không bị tràn số khi giao dịch hàng nghìn tỷ */
export function addAmount(a: Amount, b: Amount): Amount {
  const result = toBig(a) + toBig(b);
  return result.toString();
}

/**
 * LÀM GÌ: Trừ 2 số tiền (`a − b`), báo lỗi ngay nếu kết quả nhỏ hơn 0.
 * TẠI SAO CẦN: Chốt an toàn cuối cùng để số dư và tổng cung không bao giờ bị âm.
 */
export function subAmount(a: Amount, b: Amount): Amount {
  const result = toBig(a) - toBig(b);
  if (result < 0n) throw new Error(`Số dư âm: ${a} − ${b}`); // 0n = số 0 kiểu BigInt
  return result.toString();
}

/**
 * LÀM GÌ: So sánh `a < b` bằng BigInt.
 * TẠI SAO CẦN: Không so thẳng 2 chuỗi được vì JavaScript coi chuỗi "9" lớn hơn "10".
 */
export function isLess(a: Amount, b: Amount): boolean {
  return toBig(a) < toBig(b);
}

/**
 * LÀM GÌ: Đổi số tiền người dùng gõ sang đơn vị nhỏ nhất (vd THB 2 số lẻ: "1,500.5" → "150050").
 * TẠI SAO CẦN: Người dùng nhập số bình thường còn sổ cái lưu số nguyên chính xác; báo lỗi nếu nhập dư số lẻ.
 */
export function parseUnits(human: string, decimals: number): Amount {
  const cleaned = String(human).replace(/[_,\s]/g, ''); // bỏ dấu phẩy, gạch dưới, dấu cách
  if (!/^[0-9]+(\.[0-9]+)?$/.test(cleaned)) throw new Error(`Không đọc được số tiền "${human}"`);

  const parts = cleaned.split('.');
  const whole = parts[0]; // phần nguyên
  const fraction = parts[1] ?? ''; // phần lẻ
  if (fraction.length > decimals) throw new Error(`Đồng tiền này chỉ có ${decimals} chữ số lẻ`);

  // Bù số 0 cho đủ `decimals` chữ số lẻ rồi qua BigInt để bỏ số 0 thừa ở đầu
  const digits = whole + fraction.padEnd(decimals, '0');
  return BigInt(digits).toString();
}

/**
 * LÀM GÌ: Đổi đơn vị nhỏ nhất về dạng dễ đọc có dấu phẩy và dấu chấm (vd "150025" → "1,500.25").
 * TẠI SAO CẦN: Ngược lại với `parseUnits`, dùng để in số dư đẹp cho người xem.
 */
export function formatUnits(amount: Amount, decimals: number): string {
  // Thêm số 0 ở đầu để số nhỏ hơn 1 vẫn có số 0 phần nguyên (vd "5" → "005" → "0.05")
  const digits = toBig(amount).toString().padStart(decimals + 1, '0');

  const whole = digits.slice(0, digits.length - decimals);
  const fraction = digits.slice(digits.length - decimals);

  const wholeWithCommas = BigInt(whole).toLocaleString('en-US'); // chèn dấu phẩy hàng nghìn
  if (fraction === '') return wholeWithCommas;
  return `${wholeWithCommas}.${fraction}`;
}
