/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 1 · CHUỖI KHỐI]  blockchain.ts — Chuỗi khối: canh cửa, chốt block, kiểm toán
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  • Khởi tạo chuỗi từ genesis hoặc nạp lại từ đĩa.
                       • CANH CỬA: kiểm tra block ứng viên (validateCandidate).
                       • CHỐT block có đủ ≥ 2/3 chữ ký (commitBlock) và ghi đĩa.
                       • Leader dựng block mới từ hàng đợi (buildBlock).
                       • Kiểm toán: phát lại toàn chuỗi từ genesis (verifyChain).
   • Ai gọi file này?  consensus/engine.ts, network/node.ts, network/api.ts
   • File này gọi ai?  core/block.ts, core/storage.ts, ledger/state.ts,
                       consensus/validatorSet.ts, consensus/vote.ts

   💡 ĐIỀU KIỆN ĐỂ MỘT BLOCK ĐƯỢC NỐI VÀO CHUỖI
      ① tự nhất quán (hash, Merkle root, không trùng giao dịch)
      ② đúng chiều cao kế tiếp, prevHash trỏ đúng block cuối
      ③ timestamp tăng dần (và không vượt quá đồng hồ thật khi đang bỏ phiếu)
      ④ đúng tập validator (validatorsHash), người tạo là leader của vòng đó
         và có chữ ký hợp lệ của người tạo
      ⑤ mọi giao dịch áp dụng được lên sổ cái, stateRoot tính ra khớp header
      ⑥ (khi chốt) có ≥ 2/3 phiếu precommit hợp lệ cùng một vòng
   ═══════════════════════════════════════════════════════════════════════════ */
import { EventEmitter } from 'node:events';
import type { Block, GenesisDoc, Transaction } from '../types.js';
import { createBlock, createGenesisBlock, signBlock, validateBlockStructure, verifyBlockSignature } from './block.js';
import { merkleProof } from './merkle.js';
import type { BlockStore, TxIndexEntry, TxLocation } from './storage.js';
import { ValidatorSet } from '../consensus/validatorSet.js';
import { verifyCommitProof } from '../consensus/vote.js';
import { WorldState } from '../ledger/state.js';
import { txParties } from '../ledger/transaction.js';

export interface ValidateOptions {
  /** true khi đang BỎ PHIẾU: từ chối block có giờ vượt quá đồng hồ thật của mình */
  checkClock?: boolean;
  now?: number;
  maxClockDriftMs?: number;
}

export interface BuildBlockInput {
  round: number;
  proposer: string;
  privateKey: string;
  candidates: Transaction[];
  now?: number;
}

export interface FoundTx {
  tx: Transaction;
  height: number;
  index: number;
  blockHash: string;
  timestamp: number;
  /** Bằng chứng Merkle: chứng minh giao dịch nằm trong block mà không cần cả block */
  proof: { hash: string; position: 'left' | 'right' }[];
  txRoot: string;
}

export interface VerifyResult {
  valid: boolean;
  error?: string;
  checkedBlocks: number;
}

const DEFAULT_DRIFT_MS = 15_000;

export class Blockchain extends EventEmitter {
  private state: WorldState;
  private latest: Block;
  private vset: ValidatorSet;
  readonly genesisHash: string;

  constructor(
    readonly genesis: GenesisDoc,
    readonly store: BlockStore,
  ) {
    super();
    const genesisState = WorldState.fromGenesis(genesis);
    const genesisVset = new ValidatorSet(genesisState.getValidators());
    const genesisBlock = createGenesisBlock(genesis.chainId, genesis.genesisTime, genesisState.stateRoot(), genesisVset.hash());
    this.genesisHash = genesisBlock.hash;

    if (store.latestHeight() < 0) {
      // Thư mục dữ liệu trống → ghi block genesis
      store.setMeta('genesisHash', genesisBlock.hash);
      store.setMeta('chainId', genesis.chainId);
      store.saveBlock(genesisBlock, { height: 0, snapshot: genesisState.snapshot() }, []);
      this.state = genesisState;
      this.latest = genesisBlock;
    } else {
      // Đã có dữ liệu → nạp lại và kiểm tra khớp genesis + khớp stateRoot
      if (store.getMeta('genesisHash') !== genesisBlock.hash)
        throw new Error('Thư mục dữ liệu thuộc về mạng khác (genesis hash không khớp genesis.json)');
      const top = store.latestHeight();
      const saved = store.loadState();
      if (!saved || saved.height !== top) throw new Error('Dữ liệu hỏng: ảnh chụp sổ cái không khớp block mới nhất');
      this.state = WorldState.fromSnapshot(saved.snapshot);
      this.latest = store.getBlock(top)!;
      if (this.state.stateRoot() !== this.latest.header.stateRoot)
        throw new Error('Dữ liệu hỏng: stateRoot của sổ cái không khớp block mới nhất');
    }
    this.vset = new ValidatorSet(this.state.getValidators());
  }

  /* ── Thông tin nhanh ──────────────────────────────────────────────────── */
  get chainId(): string {
    return this.genesis.chainId;
  }
  get height(): number {
    return this.latest.header.height;
  }
  get nextHeight(): number {
    return this.latest.header.height + 1;
  }
  get latestBlock(): Block {
    return this.latest;
  }
  get latestHash(): string {
    return this.latest.hash;
  }
  /** Tập validator có quyền ký block KẾ TIẾP */
  get validatorSet(): ValidatorSet {
    return this.vset;
  }
  /** Sổ cái đã chốt (chỉ đọc — mọi thay đổi phải đi qua commitBlock) */
  get worldState(): WorldState {
    return this.state;
  }

  /* ═════════════════════════════════════════════════════════════════════════
     CANH CỬA
     ═════════════════════════════════════════════════════════════════════════ */

  /** Kiểm tra block ứng viên cho chiều cao kế tiếp. null = hợp lệ. */
  validateCandidate(block: Block, opts: ValidateOptions = {}): string | null {
    return this.check(block, opts).error;
  }

  private check(block: Block, opts: ValidateOptions): { error: string | null; draft?: WorldState; index?: TxIndexEntry[] } {
    // ① tự nhất quán
    const structural = validateBlockStructure(block, this.chainId);
    if (structural) return { error: structural };
    const h = block.header;

    // ② đúng vị trí
    if (h.height !== this.nextHeight) return { error: `Sai chiều cao: cần ${this.nextHeight}, nhận ${h.height}` };
    if (h.prevHash !== this.latestHash) return { error: 'prevHash không trỏ tới block cuối cùng (block thuộc nhánh khác)' };

    // ③ thời gian
    if (h.timestamp <= this.latest.header.timestamp) return { error: 'Timestamp phải lớn hơn block trước' };
    if (opts.checkClock) {
      const now = opts.now ?? Date.now();
      if (h.timestamp > now + (opts.maxClockDriftMs ?? DEFAULT_DRIFT_MS)) return { error: 'Timestamp ở tương lai quá xa so với đồng hồ của tôi' };
    }

    // ④ đúng tập validator, đúng người tạo
    if (h.validatorsHash !== this.vset.hash()) return { error: 'validatorsHash không khớp tập validator hiện tại' };
    const proposer = this.vset.get(h.proposer);
    if (!proposer) return { error: `${h.proposer} không phải validator` };
    if (!this.vset.isLeader(h.proposer, h.height, h.round)) return { error: `${h.proposer} không phải leader của block #${h.height} vòng ${h.round}` };
    if (!verifyBlockSignature(block, proposer.publicKey)) return { error: 'Chữ ký của người tạo block không hợp lệ' };
    if (block.transactions.length > this.genesis.params.maxTxPerBlock)
      return { error: `Quá nhiều giao dịch: tối đa ${this.genesis.params.maxTxPerBlock}` };

    // ⑤ áp dụng thử lên BẢN SAO sổ cái
    const exec = executeBlock(block, this.state);
    if ('error' in exec) return { error: exec.error };
    if (exec.state.stateRoot() !== h.stateRoot) return { error: 'stateRoot không khớp: sổ cái sau block này tính ra khác header' };
    return { error: null, draft: exec.state, index: exec.index };
  }

  /**
   * CHỐT block: kiểm tra đủ 6 điều kiện, ghi đĩa (nguyên tử), cập nhật sổ cái.
   * @returns null nếu thành công, hoặc lý do từ chối.
   */
  commitBlock(block: Block): string | null {
    const res = this.check(block, { checkClock: false });
    if (res.error) return res.error;
    // ⑥ bằng chứng đồng thuận
    const proofErr = verifyCommitProof(block.commitVotes, block.hash, block.header.height, this.vset, this.chainId);
    if (proofErr) return proofErr;

    this.store.saveBlock(block, { height: block.header.height, snapshot: res.draft!.snapshot() }, res.index!);
    this.state = res.draft!;
    this.latest = block;
    this.vset = new ValidatorSet(this.state.getValidators());
    this.emit('block', block);
    return null;
  }

  /**
   * Leader dựng block mới từ danh sách giao dịch ứng viên. Giao dịch nào không
   * còn áp dụng được thì bỏ qua (không bao giờ đề xuất block sai).
   */
  buildBlock(input: BuildBlockInput): { block: Block; rejected: { tx: Transaction; reason: string }[] } {
    const now = input.now ?? Date.now();
    const timestamp = Math.max(now, this.latest.header.timestamp + 1);
    const ctx = { height: this.nextHeight, time: timestamp };
    const draft = this.state.clone();
    const included: Transaction[] = [];
    const rejected: { tx: Transaction; reason: string }[] = [];
    for (const tx of input.candidates) {
      if (included.length >= this.genesis.params.maxTxPerBlock) break;
      const err = draft.applyTransaction(tx, ctx);
      if (err) rejected.push({ tx, reason: err });
      else included.push(tx);
    }
    const block = createBlock({
      chainId: this.chainId,
      height: this.nextHeight,
      round: input.round,
      prevHash: this.latestHash,
      timestamp,
      proposer: input.proposer,
      transactions: included,
      stateRoot: draft.stateRoot(),
      validatorsHash: this.vset.hash(),
    });
    return { block: signBlock(block, input.privateKey), rejected };
  }

  /* ═════════════════════════════════════════════════════════════════════════
     TRUY VẤN
     ═════════════════════════════════════════════════════════════════════════ */
  getBlock(height: number): Block | undefined {
    if (height === this.height) return this.latest;
    return this.store.getBlock(height);
  }

  getBlocks(from: number, limit: number): Block[] {
    return this.store.getBlocks(from, Math.min(Math.max(limit, 1), 500));
  }

  findTx(hash: string): FoundTx | undefined {
    const loc = this.store.findTx(hash);
    return loc ? this.resolve(loc) : undefined;
  }

  history(address: string, limit = 50, beforeHeight?: number): FoundTx[] {
    return this.store.txsByAddress(address, limit, beforeHeight).map((l) => this.resolve(l)).filter((x): x is FoundTx => !!x);
  }

  recentTransactions(limit = 50): FoundTx[] {
    return this.store.recentTxs(limit).map((l) => this.resolve(l)).filter((x): x is FoundTx => !!x);
  }

  private resolve(loc: TxLocation): FoundTx | undefined {
    const block = this.getBlock(loc.height);
    const tx = block?.transactions[loc.index];
    if (!block || !tx) return undefined;
    return {
      tx,
      height: loc.height,
      index: loc.index,
      blockHash: block.hash,
      timestamp: block.header.timestamp,
      proof: merkleProof(block.transactions.map((t) => t.hash), loc.index),
      txRoot: block.header.txRoot,
    };
  }

  /* ═════════════════════════════════════════════════════════════════════════
     KIỂM TOÁN: phát lại TOÀN BỘ chuỗi từ genesis, kiểm tra lại mọi thứ
     ═════════════════════════════════════════════════════════════════════════
     Đọc block từ đĩa (không tin dữ liệu đang có trong RAM), dựng lại sổ cái từ
     genesis.json và so stateRoot từng block. Sửa một con số trong file dữ liệu
     là bị phát hiện ngay. */
  verifyChain(): VerifyResult {
    let state = WorldState.fromGenesis(this.genesis);
    let vset = new ValidatorSet(state.getValidators());
    const g = this.store.getBlock(0);
    if (!g || g.hash !== this.genesisHash) return { valid: false, error: 'Block genesis đã bị thay đổi', checkedBlocks: 0 };
    let prev = g;
    const top = this.store.latestHeight();

    for (let from = 1; from <= top; from += 200) {
      for (const block of this.store.getBlocks(from, 200)) {
        const i = block.header.height;
        const fail = (error: string): VerifyResult => ({ valid: false, error: `Block #${i}: ${error}`, checkedBlocks: i - 1 });

        const structural = validateBlockStructure(block, this.chainId);
        if (structural) return fail(structural);
        if (block.header.prevHash !== prev.hash) return fail('đứt liên kết prevHash');
        if (block.header.timestamp <= prev.header.timestamp) return fail('timestamp không tăng');
        if (block.header.validatorsHash !== vset.hash()) return fail('validatorsHash sai');
        const proposer = vset.get(block.header.proposer);
        if (!proposer || !verifyBlockSignature(block, proposer.publicKey)) return fail('chữ ký người tạo block không hợp lệ');
        const proofErr = verifyCommitProof(block.commitVotes, block.hash, i, vset, this.chainId);
        if (proofErr) return fail(proofErr);

        const exec = executeBlock(block, state);
        if ('error' in exec) return fail(exec.error);
        if (exec.state.stateRoot() !== block.header.stateRoot) return fail('stateRoot không khớp khi phát lại');
        state = exec.state;
        vset = new ValidatorSet(state.getValidators());
        prev = block;
      }
    }
    return { valid: true, checkedBlocks: top };
  }

  /**
   * ⚠ CHỈ DÙNG ĐỂ DEMO (bật bằng api.enableDemo): đóng vai kẻ xấu sửa trộm số tiền
   * của giao dịch đầu tiên trong block cũ NGAY TRONG FILE DỮ LIỆU của node này.
   * Chạy verify để thấy bị phát hiện. Node khác không bị ảnh hưởng.
   */
  tamperForDemo(height: number): string | null {
    if (height < 1 || height > this.height) return `Chỉ sửa được block từ #1 tới #${this.height}`;
    const block = this.store.getBlock(height)!;
    const tx = block.transactions.find((t) => t.type === 'transfer' || t.type === 'mint');
    if (!tx) return `Block #${height} không có giao dịch chuyển/phát hành tiền để sửa`;
    (tx.payload as { amount: string }).amount = '999999999999';
    this.store.overwriteBlockForDemo(block);
    return null;
  }
}

/**
 * Áp dụng tuần tự giao dịch của block lên BẢN SAO của `base`, đồng thời ghi lại
 * các bên liên quan của từng giao dịch để lập chỉ mục lịch sử.
 */
function executeBlock(block: Block, base: WorldState): { state: WorldState; index: TxIndexEntry[] } | { error: string } {
  const draft = base.clone();
  const ctx = { height: block.header.height, time: block.header.timestamp };
  const index: TxIndexEntry[] = [];
  for (let i = 0; i < block.transactions.length; i++) {
    const tx = block.transactions[i];
    const parties = new Set(txParties(tx));
    if (tx.type === 'swap_accept' || tx.type === 'swap_cancel') {
      const offer = draft.getOffer(tx.payload.offerId);
      if (offer) {
        parties.add(offer.maker);
        parties.add(offer.counterparty);
      }
    }
    const err = draft.applyTransaction(tx, ctx);
    if (err) return { error: `Giao dịch ${String(tx?.hash).slice(0, 10)} (${tx?.type}) lỗi: ${err}` };
    index.push({ hash: tx.hash, height: block.header.height, index: i, type: tx.type, parties: [...parties] });
  }
  return { state: draft, index };
}
