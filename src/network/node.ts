/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 4 · MẠNG]  node.ts — LẮP GHÉP TẤT CẢ THÀNH MỘT MÁY CHỦ
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Nối 4 module của 4 thành viên lại thành một node chạy được.
   • Ai gọi file này?  src/main.ts (khởi động node thật), src/demo.ts,
                       network/api.ts (đọc dữ liệu)
   • File này gọi ai?  gọi TẤT CẢ: core, wallet, consensus, p2p

   ┌──────────────── SƠ ĐỒ MỘT NODE ───────────────────────────────────────┐
   │                                                                        │
   │   Người dùng ──POST /tx──►  Mempool  ──lấy giao dịch──►  Bộ máy       │
   │                            (TV2)                        đồng thuận    │
   │                                                          (TV3)         │
   │                                                            │           │
   │                                          block đủ 2/3 phiếu│           │
   │                                                            ▼           │
   │                                                       Blockchain       │
   │                                                          (TV1)         │
   │                            ▲                               │           │
   │                            └──── Mạng P2P (TV4) ───────────┘           │
   │                              phát/nhận bản tin, đồng bộ chuỗi          │
   └────────────────────────────────────────────────────────────────────────┘
   ═══════════════════════════════════════════════════════════════════════════ */
import { Blockchain } from '../core/blockchain.js';
import { ConsensusEngine, type EngineConfig } from '../consensus/engine.js';
import { ValidatorSet } from '../consensus/validatorSet.js';
import { Mempool } from '../wallet/mempool.js';
import { WorldState } from '../wallet/state.js';
import { GENESIS_BALANCES, GENESIS_TIMESTAMP, VALIDATORS, type ValidatorSecret } from '../config/genesis.js';
import type { P2PMessage, Transaction } from '../types.js';
import { P2PNetwork } from './p2p.js';

export interface NodeOptions {
  self: ValidatorSecret;
  engineConfig?: Partial<EngineConfig>;
  syncIntervalMs?: number;
  verbose?: boolean;
}

export class BlockchainNode {
  readonly validators: ValidatorSet;  // TV3 — ai được bỏ phiếu
  readonly state: WorldState;         // TV2 — sổ số dư
  readonly chain: Blockchain;         // TV1 — chuỗi khối
  readonly mempool: Mempool;          // TV2 — phòng chờ giao dịch
  readonly engine: ConsensusEngine;   // TV3 — bộ máy bỏ phiếu
  readonly network: P2PNetwork;       // TV4 — liên lạc với node khác
  readonly startedAt = Date.now();

  private syncTimer?: NodeJS.Timeout;

  constructor(private readonly options: NodeOptions) {
    const { self } = options;

    // Lắp lần lượt theo đúng thứ tự phụ thuộc
    this.validators = new ValidatorSet(VALIDATORS);
    this.state = new WorldState(GENESIS_BALANCES);
    this.chain = new Blockchain(this.state, this.validators, GENESIS_TIMESTAMP);
    this.mempool = new Mempool(this.state);
    this.network = new P2PNetwork(this.validators.peersOf(self.id), (e, m, d) => this.log(e, m, d));

    this.engine = new ConsensusEngine({
      self,
      privateKey: self.privateKey,
      validators: this.validators,
      chain: this.chain,
      mempool: this.mempool,
      // Bộ máy đồng thuận không biết gì về HTTP — nó chỉ gọi hàm này khi cần
      // phát bản tin. Nhờ vậy có thể thay mạng thật bằng mạng giả lập trong test.
      broadcast: (msg) => this.network.broadcast(msg),
      log: (e, m, d) => this.log(e, m, d),
      config: options.engineConfig,
    });
  }

  get self(): ValidatorSecret {
    return this.options.self;
  }

  start(): void {
    this.engine.start();
    // Cứ vài giây lại kiểm tra xem mình có bị tụt hậu so với các node khác không
    this.syncTimer = setInterval(() => void this.syncWithPeers(), this.options.syncIntervalMs ?? 4000);
    this.log('KHỞI ĐỘNG', `Node ${this.self.id} sẵn sàng ở cổng ${this.self.port} — cần ${this.validators.quorum}/${this.validators.size} phiếu để chốt một block`);
  }

  stop(): void {
    this.engine.stop();
    if (this.syncTimer) clearInterval(this.syncTimer);
  }

  /* ═══════════════════════════════════════════════════════════════════════
     NHẬN GIAO DỊCH MỚI (từ người dùng qua POST /tx, hoặc từ node khác)
     ═══════════════════════════════════════════════════════════════════════ */
  submitTransaction(tx: Transaction, gossip = true): string | null {
    if (this.mempool.has(tx.hash)) return null; // đã có rồi, không lan truyền lại (tránh vòng lặp vô tận)

    const loi = this.mempool.add(tx); // mempool tự kiểm tra chữ ký, nonce, số dư
    if (loi) return loi;

    this.log('GIAO DỊCH', `Nhận giao dịch ${tx.hash.slice(0, 10)}: ${tx.from.slice(0, 8)}… gửi ${tx.amount} cho ${tx.to.slice(0, 8)}… (phí ${tx.fee}) → vào phòng chờ`);

    if (gossip) this.network.broadcast({ type: 'tx', payload: tx }); // báo cho các node khác
    this.engine.notifyNewTransaction(); // đánh thức bộ máy đồng thuận
    return null;
  }

  /** Xử lý bản tin nhận được từ node khác — chỉ có 3 loại */
  handleMessage(message: P2PMessage): void {
    switch (message?.type) {
      case 'proposal':
        this.engine.handleProposal(message.payload); // → pha ② prevote
        break;
      case 'vote':
        this.engine.handleVote(message.payload);     // → đếm phiếu, pha ③ ④
        break;
      case 'tx':
        this.submitTransaction(message.payload, false); // false = đừng lan truyền tiếp
        break;
      default:
        this.log('MẠNG', `Nhận bản tin lạ, bỏ qua`, { type: (message as { type?: string })?.type });
    }
  }

  /* ═══════════════════════════════════════════════════════════════════════
     ĐỒNG BỘ — cách một node tụt hậu bắt kịp cả mạng
     ═══════════════════════════════════════════════════════════════════════
     Tình huống: node vừa khởi động lại, hoặc vừa bị mất mạng một lúc.

     ⭐ ĐIỂM QUAN TRỌNG NHẤT: block tải về KHÔNG được tin ngay. Nó đi qua
        đúng cửa kiểm tra `chain.addBlock()` như block mới — nghĩa là vẫn
        phải có đủ ≥ 2/3 chữ ký validator hợp lệ. Node mới KHÔNG CẦN TIN AI. */
  async syncWithPeers(): Promise<void> {
    for (const peer of this.network.peerList) {
      const status = await this.network.fetchStatus(peer);
      if (!status || status.height <= this.chain.height) continue; // peer này không cao hơn mình

      const blocks = await this.network.fetchBlocks(peer, this.chain.nextHeight);
      let daThem = 0;
      for (const block of blocks) {
        const loi = this.chain.addBlock(block); // ← kiểm tra đầy đủ, kể cả bằng chứng phiếu
        if (loi) {
          this.log('ĐỒNG BỘ', `Từ chối block #${block.header?.height} do ${peer.id} gửi: ${loi}`, { loi });
          break;
        }
        this.mempool.remove(block.transactions);
        daThem++;
      }

      if (daThem === 0) continue; // peer này gửi block hỏng/giả → thử hỏi peer tiếp theo

      this.mempool.prune();
      this.log('ĐỒNG BỘ', `Tải ${daThem} block từ ${peer.id}, đã kiểm tra chữ ký đầy đủ → chiều cao hiện tại ${this.chain.height}`);
      this.engine.notifyChainAdvanced(); // báo bộ máy đồng thuận nhảy tới chiều cao mới
      return; // đã tải được từ một peer là đủ cho lượt này
    }
  }

  /** In log dạng:  [giờ] [v1] ② PREVOTE  Đã kiểm tra block… */
  log(event: string, moTa: string, detail?: Record<string, unknown>): void {
    if (this.options.verbose === false) return;
    const gio = new Date().toISOString().slice(11, 23);
    console.log(`[${gio}] [${this.self.id}] ${event.padEnd(16)} ${moTa}`);
  }
}
