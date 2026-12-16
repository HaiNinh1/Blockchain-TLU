/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 3 · CẤU TRÚC DỮ LIỆU]  hash.ts — Băm dữ liệu
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Biến dữ liệu bất kỳ thành một chuỗi 64 ký tự cố định
                       (SHA-256) — "vân tay" của dữ liệu.
   • Ai gọi file này?  core/merkle.ts, core/block.ts, ledger/*, consensus/*,
                       network/auth.ts
   • File này gọi ai?  Thư viện crypto có sẵn của Node.js

   💡 TÍNH CHẤT CỦA HÀM BĂM (cần thuộc để trả lời thầy):
      1. Cùng đầu vào → luôn cùng đầu ra.
      2. Đổi 1 bit ở đầu vào → đầu ra đổi hoàn toàn (hiệu ứng tuyết lở).
      3. Một chiều: từ hash KHÔNG suy ngược lại được dữ liệu gốc.
      4. Độ dài đầu ra luôn cố định dù đầu vào dài hay ngắn.
   ═══════════════════════════════════════════════════════════════════════════ */
import { createHash } from 'node:crypto';

/**
 * Chuyển object thành chuỗi JSON TẤT ĐỊNH (key luôn sắp xếp A→Z, đệ quy).
 *
 * ⚠ VÌ SAO PHẢI CÓ HÀM NÀY? (câu hỏi thầy hay hỏi)
 *   JSON.stringify({a:1, b:2}) → '{"a":1,"b":2}'
 *   JSON.stringify({b:2, a:1}) → '{"b":2,"a":1}'   ← khác chuỗi!
 *   Hai chuỗi khác nhau → hai hash khác nhau → hai node cùng dữ liệu nhưng
 *   tính ra hash khác nhau → mạng KHÔNG BAO GIỜ đồng thuận được.
 *   Sắp xếp key trước khi băm giải quyết triệt để chuyện đó.
 */
export function canonicalize(value: unknown): string {
  // Kiểu nguyên thuỷ (số, chuỗi, boolean, null): giữ nguyên
  if (value === null || typeof value !== 'object') return JSON.stringify(value);

  // Mảng: giữ nguyên thứ tự (thứ tự mảng là một phần của dữ liệu), đệ quy từng phần tử
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(',')}]`;

  // Object: sắp xếp key theo alphabet rồi mới nối lại
  const obj = value as Record<string, unknown>;
  const body = Object.keys(obj)
    .filter((key) => obj[key] !== undefined) // bỏ trường undefined (giống JSON.stringify)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalize(obj[key])}`)
    .join(',');
  return `{${body}}`;
}

/** Băm SHA-256, trả về chuỗi hex 64 ký tự */
export function sha256(data: string | Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}

/** Băm một object bất kỳ (chuẩn hoá trước rồi mới băm) */
export function hashObject(value: unknown): string {
  return sha256(canonicalize(value));
}
