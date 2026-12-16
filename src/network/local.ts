/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 1 · NODE & P2P]  local.ts — Mạng giả lập trong một tiến trình
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Nối nhiều BlockchainNode trong cùng một tiến trình bằng
                       lời gọi hàm thay cho HTTP. Logic đồng thuận giống hệt bản
                       chạy thật, nhưng ta điều khiển được mạng: tắt node, làm rơi
                       bản tin theo điều kiện, chia cắt mạng.
   • Ai gọi file này?  demo.ts, tests/
   • File này gọi ai?  network/p2p.ts (giao diện Transport)
   ═══════════════════════════════════════════════════════════════════════════ */
import type { Block, P2PMessage } from '../types.js';
import type { PeerStatus, Transport } from './p2p.js';

/** Đối tượng tối thiểu mà mạng giả lập cần ở mỗi node */
export interface LocalPeer {
  readonly nodeId: string;
  handleMessage(message: P2PMessage, from: string): void;
  peerStatus(): PeerStatus;
  peerBlocks(from: number, limit: number): Block[];
}

/** Hàm quyết định có làm rơi bản tin không: trả true = rơi */
export type DropRule = (from: string, to: string, message: P2PMessage) => boolean;

export class LocalNetwork {
  private peers = new Map<string, LocalPeer>();
  private offline = new Set<string>();
  private rules: DropRule[] = [];
  private noSync = new Set<string>();
  /** Độ trễ mỗi bản tin (ms) — mô phỏng mạng thật, 0 = gửi ở lượt kế tiếp của event loop */
  delayMs = 1;
  delivered = 0;
  dropped = 0;

  register(peer: LocalPeer): void {
    this.peers.set(peer.nodeId, peer);
  }

  /** Tắt / bật một node (node tắt không gửi, không nhận) */
  setOnline(id: string, online: boolean): void {
    if (online) this.offline.delete(id);
    else this.offline.add(id);
  }

  isOnline(id: string): boolean {
    return !this.offline.has(id);
  }

  addDropRule(rule: DropRule): () => void {
    this.rules.push(rule);
    return () => {
      this.rules = this.rules.filter((r) => r !== rule);
    };
  }

  clearDropRules(): void {
    this.rules = [];
  }

  /** Chặn việc tải block TỪ node `id` (để kiểm thử riêng đường đồng thuận, không cho đồng bộ "cứu") */
  setSyncBlocked(id: string, blocked: boolean): void {
    if (blocked) this.noSync.add(id);
    else this.noSync.delete(id);
  }

  transportFor(selfId: string): Transport {
    const net = this;
    return {
      peers: () => [...net.peers.keys()].filter((id) => id !== selfId),
      unreachable: () => [...net.peers.keys()].filter((id) => id !== selfId && net.offline.has(id)),
      broadcast(message: P2PMessage) {
        if (net.offline.has(selfId)) return;
        for (const [id, peer] of net.peers) {
          if (id === selfId) continue;
          if (net.offline.has(id) || net.rules.some((r) => r(selfId, id, message))) {
            net.dropped++;
            continue;
          }
          // structuredClone: mỗi node nhận bản sao riêng, như qua mạng thật
          const copy = structuredClone(message);
          setTimeout(() => {
            if (net.offline.has(id)) return;
            net.delivered++;
            peer.handleMessage(copy, selfId);
          }, net.delayMs);
        }
      },
      async status(peerId: string) {
        const p = net.peers.get(peerId);
        if (!p || net.offline.has(peerId) || net.offline.has(selfId) || net.noSync.has(peerId)) return null;
        return p.peerStatus();
      },
      async blocks(peerId: string, from: number, limit: number) {
        const p = net.peers.get(peerId);
        if (!p || net.offline.has(peerId) || net.offline.has(selfId) || net.noSync.has(peerId)) return [];
        return structuredClone(p.peerBlocks(from, limit));
      },
    };
  }
}
