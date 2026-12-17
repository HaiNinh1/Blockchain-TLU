/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 1 · NODE & P2P]  node.ts — Lắp ráp một node hoàn chỉnh
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Ghép các bộ phận của cả nhóm thành một node:
                         chuỗi khối + lưu trữ + đồng thuận + P2P (TV1)
                         sổ cái + hàng đợi (TV2) · block, băm, tập validator (TV3)
                         API + cấu hình vận hành (TV4)
                       rồi điều phối: nhận giao dịch, chuyển bản tin vào bộ máy
                       đồng thuận, đồng bộ chuỗi với peer.
   • Ai gọi file này?  main.ts, network/api.ts, demo.ts, tests/
   • File này gọi ai?  core/*, ledger/*, consensus/*, network/p2p.ts

   💡 HAI VAI TRÒ
      • validator: có trong tập validator ⇒ bỏ phiếu, đề xuất block.
      • observer (node quan sát — kiểm toán, giám sát): chỉ tải chuỗi về và tự
        kiểm chứng từng block, không bỏ phiếu. Vai trò được đọc từ sổ cái nên
        thay đổi được bằng giao dịch quản trị mà không phải sửa code.
   ═══════════════════════════════════════════════════════════════════════════ */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Blockchain } from '../core/blockchain.js';
import type { BlockStore } from '../core/storage.js';
import { ConsensusEngine, type EngineConfig, type LockState } from '../consensus/engine.js';
import { PrivValidator } from '../consensus/signer.js';
import type { KeyPair } from '../ledger/keys.js';
import { Mempool, type MempoolOptions } from '../ledger/mempool.js';
import type { Block, GenesisDoc, P2PMessage, Transaction } from '../types.js';
import type { PeerStatus, Transport } from './p2p.js';

export type LogFn = (event: string, message: string, detail?: Record<string, unknown>) => void;

export interface NodeOptions {
  genesis: GenesisDoc;
  nodeId: string;
  key: KeyPair;
  store: BlockStore;
  /** Transport hoặc hàm tạo transport (khi transport cần biết node) */
  transport: Transport | ((node: BlockchainNode) => Transport);
  engineConfig?: Partial<EngineConfig>;
  mempool?: Partial<MempoolOptions>;
  /** Thư mục lưu trạng thái bộ ký + khoá đồng thuận. Bỏ trống = chỉ trong RAM */
  dataDir?: string;
  syncIntervalMs?: number;
  /** Chu kỳ gửi lại giao dịch đang chờ cho peer (bù bản tin rơi) */
  txRegossipMs?: number;
  log?: LogFn;
}

export class BlockchainNode {
  readonly nodeId: string;
  readonly chain: Blockchain;
  readonly mempool: Mempool;
  readonly signer: PrivValidator;
  readonly engine: ConsensusEngine;
  readonly transport: Transport;
  readonly startedAt = Date.now();
  private readonly log: LogFn;

  // Các việc chạy định kỳ (đồng bộ, gửi lại giao dịch) — giữ lại để stop() tắt được
  private timers: NodeJS.Timeout[] = [];

  // Mỗi lúc chỉ chạy MỘT lượt đồng bộ; có yêu cầu đến giữa chừng thì ghi nhớ để chạy thêm lượt nữa
  private syncing = false;
  private syncQueued = false;

  constructor(private readonly opts: NodeOptions) {
    this.nodeId = opts.nodeId;
    this.log = opts.log ?? (() => {});
    this.chain = new Blockchain(opts.genesis, opts.store);
    this.mempool = new Mempool(
      {
        chainId: opts.genesis.chainId,
        state: () => this.chain.worldState,
        nextContext: () => ({ height: this.chain.nextHeight, time: Date.now() }),
      },
      opts.mempool,
    );
    this.signer = new PrivValidator(opts.key, opts.dataDir ? join(opts.dataDir, 'signer-state.json') : undefined);
    this.transport = typeof opts.transport === 'function' ? opts.transport(this) : opts.transport;

    this.engine = new ConsensusEngine({
      selfId: opts.nodeId,
      signer: this.signer,
      chain: this.chain,
      mempool: this.mempool,
      broadcast: (message) => this.transport.broadcast(message),
      log: (event, message, detail) => this.log(event, message, detail),
      requestSync: () => this.requestSync(),
      wal: opts.dataDir ? createLockFile(join(opts.dataDir, 'consensus-lock.json')) : undefined,
      config: opts.engineConfig,
    });
  }

  /** validator / observer / unknown — đọc từ sổ cái hiện tại */
  get role(): 'validator' | 'observer' | 'unknown' {
    if (this.chain.validatorSet.has(this.nodeId)) return 'validator';
    if (this.chain.worldState.getObservers().some((observer) => observer.id === this.nodeId)) return 'observer';
    return 'unknown';
  }

  start(): void {
    this.engine.start();
    this.timers.push(setInterval(() => void this.syncOnce(), this.opts.syncIntervalMs ?? 3000));
    this.timers.push(setInterval(() => this.regossip(), this.opts.txRegossipMs ?? 5000));
    void this.syncOnce();
    const validators = this.chain.validatorSet;
    this.log(
      'KHỞI ĐỘNG',
      `Node ${this.nodeId} (${this.role}) — chuỗi ${this.chain.chainId}, chiều cao ${this.chain.height}, ` +
        `cần ${validators.quorum}/${validators.size} phiếu để chốt block`,
    );
  }

  stop(): void {
    this.engine.stop();
    for (const timer of this.timers) clearInterval(timer);
    this.timers = [];
  }

  /** Nhận giao dịch đã ký (từ API hoặc từ peer). Trả về null nếu nhận, hoặc lý do từ chối. */
  submitTransaction(tx: Transaction, gossip = true): string | null {
    if (!tx || typeof tx !== 'object' || typeof tx.hash !== 'string') return 'Giao dịch không hợp lệ';
    if (this.mempool.has(tx.hash)) return null; // đã có → không lan truyền lại (tránh vòng lặp)
    const committed = this.chain.findTx(tx.hash);
    if (committed) return `Giao dịch đã nằm trong block #${committed.height}`;
    const error = this.mempool.add(tx);
    if (error) return error;
    this.log(
      'GIAO DỊCH',
      `Nhận ${tx.type} ${tx.hash.slice(0, 10)} từ ${tx.from.slice(0, 10)}… → ` +
        `vào hàng đợi (${this.mempool.size()} đang chờ)`,
    );
    if (gossip) this.transport.broadcast({ type: 'tx', payload: tx });
    this.engine.notifyNewTransaction();
    return null;
  }

  /** Điều phối bản tin đẩy từ peer */
  handleMessage(message: P2PMessage, _from?: string): void {
    switch (message?.type) {
      case 'proposal':
        this.engine.handleProposal(message.payload);
        break;
      case 'vote':
        this.engine.handleVote(message.payload);
        break;
      case 'tx':
        this.submitTransaction(message.payload, false);
        break;
      default:
        this.log('MẠNG', 'Nhận bản tin lạ, bỏ qua');
    }
  }

  /** Trả lời peer hỏi trạng thái */
  peerStatus(): PeerStatus {
    return { id: this.nodeId, height: this.chain.height, latestHash: this.chain.latestHash };
  }

  /** Trả block cho peer đang đồng bộ */
  peerBlocks(from: number, limit: number): Block[] {
    return this.chain.getBlocks(from, Math.min(limit, 100));
  }

  /** Khoá công khai của một node (validator hoặc quan sát) — để xác thực yêu cầu /p2p */
  nodePublicKey(id: string): string | undefined {
    const validatorKey = this.chain.validatorSet.publicKeyOf(id);
    if (validatorKey !== undefined) return validatorKey;
    return this.chain.worldState.getObservers().find((observer) => observer.id === id)?.publicKey;
  }

  /** Yêu cầu đồng bộ sớm (gom nhiều yêu cầu liên tiếp thành một) */
  requestSync(): void {
    if (this.syncing) {
      this.syncQueued = true;
      return;
    }
    setTimeout(() => void this.syncOnce(), 0);
  }

  /**
   * ĐỒNG BỘ KÉO: hỏi chiều cao các peer; ai cao hơn thì tải block theo trang và
   * đưa TỪNG block qua chain.commitBlock() — kiểm tra đầy đủ như block mới, kể cả
   * bằng chứng ≥ 2/3 chữ ký. Không cần tin peer nào.
   */
  async syncOnce(): Promise<void> {
    if (this.syncing) return;
    this.syncing = true;
    try {
      for (const peerId of this.transport.peers()) {
        const caughtUp = await this.syncWithPeer(peerId);
        if (caughtUp) break;
      }
    } finally {
      this.syncing = false;
      if (this.syncQueued) {
        this.syncQueued = false;
        setTimeout(() => void this.syncOnce(), 50);
      }
    }
  }

  /**
   * Tải các block mình còn thiếu từ MỘT peer.
   * Trả về true nếu đã bắt kịp peer này (khỏi hỏi ai nữa); false = nên thử peer kế tiếp.
   */
  private async syncWithPeer(peerId: string): Promise<boolean> {
    const status = await this.transport.status(peerId);
    if (!status || status.height <= this.chain.height) return false; // không liên lạc được, hoặc không cao hơn mình

    let addedCount = 0;
    let foundBadBlock = false;
    while (this.chain.height < status.height && !foundBadBlock) {
      const blocks = await this.transport.blocks(peerId, this.chain.nextHeight, 100);
      if (blocks.length === 0) break;
      const result = this.applyBlocks(blocks, peerId);
      addedCount += result.addedCount;
      foundBadBlock = result.foundBadBlock;
    }

    if (addedCount > 0) {
      this.log('ĐỒNG BỘ', `Tải ${addedCount} block từ ${peerId}, đã kiểm chữ ký đầy đủ → chiều cao ${this.chain.height}`);
      this.engine.notifyChainAdvanced();
    }
    return !foundBadBlock && this.chain.height >= status.height;
  }

  /** Nối một trang block vào chuỗi theo thứ tự. Gặp block sai thì dừng ngay: các block sau nối tiếp nó, không dùng được */
  private applyBlocks(blocks: Block[], peerId: string): { addedCount: number; foundBadBlock: boolean } {
    let addedCount = 0;
    for (const block of blocks) {
      if (block?.header?.height !== this.chain.nextHeight) continue; // đã có (do đồng thuận chốt song song)
      const error = this.chain.commitBlock(block);
      if (error) {
        this.log('ĐỒNG BỘ', `Từ chối block #${block.header.height} do ${peerId} gửi: ${error}`);
        return { addedCount, foundBadBlock: true };
      }
      this.mempool.update(block.transactions);
      addedCount++;
    }
    return { addedCount, foundBadBlock: false };
  }

  /** Gửi lại giao dịch đang chờ — phòng khi bản tin lần đầu bị rơi */
  private regossip(): void {
    if (this.role !== 'validator') return;
    for (const tx of this.mempool.list().slice(0, 200)) this.transport.broadcast({ type: 'tx', payload: tx });
  }

  status() {
    const consensus = this.engine.getState();
    return {
      nodeId: this.nodeId,
      role: this.role,
      chainId: this.chain.chainId,
      genesisHash: this.chain.genesisHash,
      height: this.chain.height,
      latestHash: this.chain.latestHash,
      latestTime: this.chain.latestBlock.header.timestamp,
      mempool: this.mempool.size(),
      consensus: {
        round: consensus.round,
        step: consensus.step,
        leader: consensus.leader,
        lockedRound: consensus.lockedRound,
      },
      validators: this.chain.validatorSet.size,
      quorum: this.chain.validatorSet.quorum,
      peers: this.transport.peers(),
      unreachablePeers: this.transport.unreachable(),
      uptimeSec: Math.round((Date.now() - this.startedAt) / 1000),
    };
  }
}

/**
 * Nơi cất khoá đồng thuận trên đĩa, để node tắt rồi bật lại vẫn nhớ mình đang khoá block nào.
 * Ghi ra file tạm rồi mới đổi tên: node sập giữa lúc ghi thì file cũ vẫn còn nguyên.
 */
function createLockFile(filePath: string) {
  return {
    load(): LockState | undefined {
      if (!existsSync(filePath)) return undefined;
      return JSON.parse(readFileSync(filePath, 'utf8')) as LockState;
    },
    save(state: LockState): void {
      const tempPath = `${filePath}.tmp`;
      writeFileSync(tempPath, JSON.stringify(state));
      renameSync(tempPath, filePath);
    },
  };
}
