/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 1 · NODE & P2P]  p2p.ts — Liên lạc giữa các node qua HTTP có chữ ký
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Định nghĩa giao diện Transport (gửi bản tin, hỏi trạng
                       thái, tải block) và bản cài đặt qua HTTP. Mọi yêu cầu đều
                       được ký bằng khoá node (xem auth.ts).
   • Ai gọi file này?  network/node.ts, main.ts
   • File này gọi ai?  network/auth.ts

   💡 HAI CƠ CHẾ BỔ TRỢ
      • ĐẨY (push): đề xuất, phiếu, giao dịch được gửi ngay tới mọi peer, không
        chờ xác nhận. Rơi thì bộ máy đồng thuận tự gửi lại theo chu kỳ.
      • KÉO (pull): định kỳ hỏi chiều cao của peer; ai cao hơn thì tải block theo
        TRANG (tối đa 100 block/lần) và tự kiểm chứng từng block.
   ═══════════════════════════════════════════════════════════════════════════ */
import type { Block, P2PMessage } from '../types.js';
import { signRequest } from './auth.js';

export interface PeerStatus {
  id: string;
  height: number;
  latestHash: string;
}

export interface PeerInfo {
  id: string;
  url: string;
}

/** Giao diện liên lạc — HTTP khi chạy thật, gọi hàm trực tiếp khi kiểm thử/demo */
export interface Transport {
  broadcast(message: P2PMessage): void;
  status(peerId: string): Promise<PeerStatus | null>;
  blocks(peerId: string, from: number, limit: number): Promise<Block[]>;
  peers(): string[];
  /** Peer đang không liên lạc được */
  unreachable(): string[];
}

export class HttpTransport implements Transport {
  private down = new Set<string>();
  /**
   * Hàng đợi giao dịch RIÊNG cho từng peer, gửi TUẦN TỰ.
   * Vì sao? Nếu bắn song song, các yêu cầu HTTP có thể tới nơi sai thứ tự
   * (nonce 5 tới trước nonce 4) → peer từ chối nonce 5 → leader thiếu giao dịch.
   * Phiếu bầu và đề xuất vẫn gửi song song (không phụ thuộc thứ tự, cần nhanh).
   */
  private txQueues = new Map<string, string[]>();
  private draining = new Set<string>();
  private static readonly MAX_QUEUE = 5000;

  constructor(
    private readonly self: { id: string; privateKey: string },
    private readonly peerList: () => PeerInfo[],
    private readonly log: (event: string, message: string) => void,
    private readonly timeoutMs = 2000,
  ) {}

  peers(): string[] {
    return this.peerList().map((p) => p.id);
  }

  unreachable(): string[] {
    return [...this.down];
  }

  broadcast(message: P2PMessage): void {
    const body = JSON.stringify(message);
    for (const peer of this.peerList()) {
      if (message.type === 'tx') this.enqueueTx(peer, body);
      else void this.post(peer, '/p2p/message', body);
    }
  }

  private enqueueTx(peer: PeerInfo, body: string): void {
    const q = this.txQueues.get(peer.id) ?? [];
    if (q.length >= HttpTransport.MAX_QUEUE) q.shift(); // peer quá chậm: bỏ bớt, cơ chế gửi lại định kỳ sẽ bù
    q.push(body);
    this.txQueues.set(peer.id, q);
    if (!this.draining.has(peer.id)) void this.drain(peer);
  }

  private async drain(peer: PeerInfo): Promise<void> {
    this.draining.add(peer.id);
    const q = this.txQueues.get(peer.id)!;
    while (q.length) {
      const ok = await this.post(peer, '/p2p/message', q.shift()!);
      if (!ok) q.length = 0; // peer không liên lạc được: bỏ hàng đợi, khi peer sống lại sẽ được gửi lại
    }
    this.draining.delete(peer.id);
  }

  async status(peerId: string): Promise<PeerStatus | null> {
    return this.get<PeerStatus>(peerId, '/p2p/status');
  }

  async blocks(peerId: string, from: number, limit: number): Promise<Block[]> {
    return (await this.get<Block[]>(peerId, `/p2p/blocks?from=${from}&limit=${limit}`, this.timeoutMs * 3)) ?? [];
  }

  private async post(peer: PeerInfo, path: string, body: string): Promise<boolean> {
    try {
      const res = await fetch(peer.url + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...signRequest('POST', path, body, this.self.id, this.self.privateKey) },
        body,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      this.markUp(peer.id);
      return true;
    } catch (e) {
      this.markDown(peer.id, (e as Error).message);
      return false;
    }
  }

  private async get<T>(peerId: string, path: string, timeout = this.timeoutMs): Promise<T | null> {
    const peer = this.peerList().find((p) => p.id === peerId);
    if (!peer) return null;
    try {
      const res = await fetch(peer.url + path, {
        headers: signRequest('GET', path, '', this.self.id, this.self.privateKey),
        signal: AbortSignal.timeout(timeout),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      this.markUp(peer.id);
      return (await res.json()) as T;
    } catch (e) {
      this.markDown(peer.id, (e as Error).message);
      return null;
    }
  }

  private markUp(id: string): void {
    if (this.down.delete(id)) this.log('MẠNG', `Đã liên lạc lại được với ${id}`);
  }

  private markDown(id: string, why: string): void {
    if (!this.down.has(id)) {
      this.down.add(id);
      this.log('MẠNG', `Không liên lạc được với ${id} (${why})`);
    }
  }
}
