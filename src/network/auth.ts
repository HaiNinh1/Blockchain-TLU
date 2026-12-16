/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 1 · NODE & P2P]  auth.ts — Xác thực yêu cầu giữa các node
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Mỗi yêu cầu tới /p2p/* phải kèm 3 header:
                         x-node-id   — mã node gửi (validator hoặc node quan sát)
                         x-node-time — thời điểm gửi (ms)
                         x-node-sig  — chữ ký Ed25519 lên (method, path, time,
                                       SHA-256(body), nodeId)
                       Node nhận tra khoá công khai của node gửi TRONG SỔ CÁI rồi
                       kiểm chữ ký. Người ngoài không có khoá → bị từ chối 401.
   • Ai gọi file này?  network/p2p.ts (ký), network/api.ts (kiểm)
   • File này gọi ai?  core/hash.ts, ledger/keys.ts

   💡 Vì sao không dùng mật khẩu chung? Lộ một mật khẩu là lộ cả mạng, và không
      biết ai gửi. Ký bằng khoá riêng từng node ⇒ biết chính xác ai gửi, thu hồi
      quyền một node chỉ cần bỏ node đó khỏi sổ cái bằng giao dịch quản trị.
      Thời gian trong chữ ký giới hạn việc phát lại yêu cầu cũ trong ±60 giây.
   ═══════════════════════════════════════════════════════════════════════════ */
import { canonicalize, sha256 } from '../core/hash.js';
import { signMessage, verifySignature } from '../ledger/keys.js';

export const AUTH_HEADERS = { id: 'x-node-id', time: 'x-node-time', sig: 'x-node-sig' } as const;
export const MAX_CLOCK_SKEW_MS = 60_000;

function authSignBytes(method: string, path: string, time: number, body: string, nodeId: string): string {
  return canonicalize({ method: method.toUpperCase(), path, time, bodyHash: sha256(body), nodeId });
}

/** Tạo header xác thực cho một yêu cầu */
export function signRequest(method: string, path: string, body: string, nodeId: string, privateKey: string, now = Date.now()): Record<string, string> {
  return {
    [AUTH_HEADERS.id]: nodeId,
    [AUTH_HEADERS.time]: String(now),
    [AUTH_HEADERS.sig]: signMessage(authSignBytes(method, path, now, body, nodeId), privateKey),
  };
}

/**
 * Kiểm tra header xác thực.
 * @param lookup tra khoá công khai theo mã node (undefined = node lạ)
 */
export function verifyRequest(
  headers: Record<string, string | string[] | undefined>,
  method: string,
  path: string,
  body: string,
  lookup: (nodeId: string) => string | undefined,
  now = Date.now(),
): { ok: true; nodeId: string } | { ok: false; error: string } {
  const id = headers[AUTH_HEADERS.id];
  const time = Number(headers[AUTH_HEADERS.time]);
  const sig = headers[AUTH_HEADERS.sig];
  if (typeof id !== 'string' || typeof sig !== 'string' || !Number.isFinite(time)) return { ok: false, error: 'Thiếu header xác thực node' };
  if (Math.abs(now - time) > MAX_CLOCK_SKEW_MS) return { ok: false, error: 'Yêu cầu quá cũ hoặc đồng hồ lệch quá 60 giây' };
  const publicKey = lookup(id);
  if (!publicKey) return { ok: false, error: `Node "${id}" không có trong danh sách validator/node quan sát` };
  if (!verifySignature(authSignBytes(method, path, time, body, id), sig, publicKey)) return { ok: false, error: 'Chữ ký node không hợp lệ' };
  return { ok: true, nodeId: id };
}
