/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 4 · MẠNG]  p2p.ts — Nói chuyện với các node khác
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Phát bản tin cho 3 node còn lại, và tải block về khi
                       cần đồng bộ.
   • Ai gọi file này?  network/node.ts
   • File này gọi ai?  fetch() — gửi HTTP tới các node khác

   💡 Dùng HTTP cho DỄ QUAN SÁT khi demo (mở được bằng trình duyệt, curl).
      Blockchain thật dùng giao thức P2P riêng có mã hoá.

   💡 Gửi kiểu "GỬI VÀ QUÊN": không chờ kết quả, không gửi lại nếu thất bại —
      đúng như mạng thật, gói tin có thể mất hoặc tới trễ. Hệ thống vẫn chạy
      được nhờ cơ chế hết giờ (timeout) và đồng bộ định kỳ.
   ═══════════════════════════════════════════════════════════════════════════ */
import type { Block, P2PMessage, ValidatorInfo } from '../types.js';
import { apiUrlOf } from '../config/genesis.js';

export class P2PNetwork {
  /** Các node hiện không liên lạc được — dùng để hiển thị trạng thái mạng */
  readonly unreachable = new Set<string>();

  constructor(
    private readonly peers: ValidatorInfo[],
    private readonly log: (event: string, moTa: string, detail?: Record<string, unknown>) => void,
  ) {}

  /** Phát một bản tin tới TẤT CẢ node còn lại (không chờ ai trả lời) */
  broadcast(message: P2PMessage): void {
    for (const peer of this.peers) void this.send(peer, message);
  }

  private async send(peer: ValidatorInfo, message: P2PMessage): Promise<void> {
    try {
      const res = await fetch(`${apiUrlOf(peer)}/p2p/message`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(message),
        signal: AbortSignal.timeout(2000), // chờ tối đa 2 giây rồi bỏ
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      // Node này vừa sống lại
      if (this.unreachable.delete(peer.id)) this.log('MẠNG', `Node ${peer.id} đã liên lạc lại được`, { peer: peer.id });
    } catch {
      // Chỉ báo một lần cho mỗi lần node chết, tránh spam log
      if (!this.unreachable.has(peer.id)) {
        this.unreachable.add(peer.id);
        this.log('MẠNG', `Không gửi được bản tin tới ${peer.id} — có vẻ node đó đã tắt`, { peer: peer.id });
      }
    }
  }

  /** Hỏi một node: "bạn đang ở chiều cao nào?" */
  async fetchStatus(peer: ValidatorInfo): Promise<{ height: number } | null> {
    try {
      const res = await fetch(`${apiUrlOf(peer)}/status`, { signal: AbortSignal.timeout(2000) });
      if (!res.ok) return null;
      return (await res.json()) as { height: number };
    } catch {
      return null;
    }
  }

  /** Tải các block còn thiếu về từ một node khác */
  async fetchBlocks(peer: ValidatorInfo, from: number): Promise<Block[]> {
    try {
      const res = await fetch(`${apiUrlOf(peer)}/p2p/blocks?from=${from}`, { signal: AbortSignal.timeout(4000) });
      if (!res.ok) return [];
      return (await res.json()) as Block[];
    } catch {
      return [];
    }
  }

  get peerList(): ValidatorInfo[] {
    return this.peers;
  }
}
