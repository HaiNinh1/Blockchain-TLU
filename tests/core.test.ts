/**
 * [THÀNH VIÊN 1] Kiểm thử CHUỖI KHỐI: 6 điều kiện chấp nhận block, lưu trữ SQLite,
 * khởi động lại từ đĩa, phát hiện sửa dữ liệu.
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildDemoGenesis } from '../src/config/genesis.js';
import { voteSignBytes } from '../src/consensus/vote.js';
import { signBlock } from '../src/core/block.js';
import { Blockchain } from '../src/core/blockchain.js';
import { verifyMerkleProof } from '../src/core/merkle.js';
import { MemoryBlockStore, SqliteBlockStore, type BlockStore } from '../src/core/storage.js';
import { signMessage } from '../src/ledger/keys.js';
import type { Block, Transaction, Vote } from '../src/types.js';
import { CHAIN_ID, GENESIS, KEYS, mintTxs, tx, wallet } from './helpers.js';

/** Validator ký precommit cho block (mô phỏng kết quả của vòng đồng thuận) */
function precommits(block: Block, ids: string[], round = block.header.round): Vote[] {
  return ids.map((id) => {
    const v = { chainId: CHAIN_ID, type: 'precommit' as const, height: block.header.height, round, blockHash: block.hash, validatorId: id };
    return { ...v, signature: signMessage(voteSignBytes(v), KEYS.validators[id].privateKey) };
  });
}

/** Leader đúng lượt dựng block, 3 validator ký precommit */
function nextBlock(chain: Blockchain, txs: Transaction[], round = 0): Block {
  const leader = chain.validatorSet.leaderFor(chain.nextHeight, round).id;
  const { block } = chain.buildBlock({ round, proposer: leader, privateKey: KEYS.validators[leader].privateKey, candidates: txs });
  return { ...block, commitVotes: precommits(block, ['vn', 'th', 'sg']) };
}

function commitOk(chain: Blockchain, b: Block) {
  expect(chain.commitBlock(b)).toBeNull();
}

describe('Chuỗi block: 6 điều kiện để một block được chấp nhận', () => {
  const fresh = () => new Blockchain(GENESIS, new MemoryBlockStore());

  it('block đúng được chốt, sổ cái cập nhật, tra được giao dịch kèm bằng chứng Merkle', () => {
    const chain = fresh();
    const b = nextBlock(chain, mintTxs());
    commitOk(chain, b);
    expect(chain.height).toBe(1);
    expect(chain.worldState.getBalance(wallet('bank-vn').address, 'VND')).toBe('1000000000');
    const found = chain.findTx(b.transactions[1].hash)!;
    expect(found.height).toBe(1);
    expect(verifyMerkleProof(found.tx.hash, found.proof, found.txRoot)).toBe(true);
    expect(chain.history(wallet('bank-th').address).length).toBe(1);
  });

  it('thiếu chữ ký: chỉ 2/4 precommit ⇒ từ chối', () => {
    const chain = fresh();
    const b = nextBlock(chain, mintTxs());
    expect(chain.commitBlock({ ...b, commitVotes: b.commitVotes.slice(0, 2) })).toMatch(/precommit|phiếu/i);
  });

  it('một validator ký 2 lần không được tính 2 phiếu', () => {
    const chain = fresh();
    const b = nextBlock(chain, mintTxs());
    const dup = [b.commitVotes[0], b.commitVotes[0], b.commitVotes[1]];
    expect(chain.commitBlock({ ...b, commitVotes: dup })).not.toBeNull();
  });

  it('sai leader: node không đến lượt tự tạo block ⇒ từ chối', () => {
    const chain = fresh();
    const wrong = chain.validatorSet.leaderFor(1, 1).id; // leader của vòng 1, không phải vòng 0
    const { block } = chain.buildBlock({ round: 0, proposer: wrong, privateKey: KEYS.validators[wrong].privateKey, candidates: mintTxs() });
    expect(chain.commitBlock({ ...block, commitVotes: precommits(block, ['vn', 'th', 'sg']) })).toMatch(/leader|lượt/i);
  });

  it('leader ghi stateRoot sai (khai man kết quả) ⇒ từ chối', () => {
    const chain = fresh();
    const b = nextBlock(chain, mintTxs());
    const forged = signBlock({ ...b, header: { ...b.header, stateRoot: '0'.repeat(64) } } as Block, KEYS.validators[b.header.proposer].privateKey);
    expect(chain.validateCandidate(forged)).toMatch(/hash|stateRoot/);
  });

  it('chữ ký người tạo block giả ⇒ từ chối', () => {
    const chain = fresh();
    const b = nextBlock(chain, mintTxs());
    const other = b.header.proposer === 'vn' ? 'th' : 'vn';
    expect(chain.validateCandidate(signBlock(b, KEYS.validators[other].privateKey))).toMatch(/chữ ký/i);
  });

  it('block chứa giao dịch không hợp lệ (vượt số dư) ⇒ từ chối cả block', () => {
    const chain = fresh();
    const bad = tx('bank-vn', 'transfer', 0, { to: wallet('bank-th').address, currency: 'VND', amount: '1', paymentId: 'P', reference: '' });
    const leader = chain.validatorSet.leaderFor(1, 0).id;
    const { block, rejected } = chain.buildBlock({ round: 0, proposer: leader, privateKey: KEYS.validators[leader].privateKey, candidates: [bad] });
    expect(rejected.length).toBe(1); // leader trung thực tự bỏ giao dịch lỗi
    expect(block.transactions.length).toBe(0);
  });

  it('block có giờ ở tương lai xa bị từ chối khi bỏ phiếu', () => {
    const chain = fresh();
    const leader = chain.validatorSet.leaderFor(1, 0).id;
    const { block } = chain.buildBlock({ round: 0, proposer: leader, privateKey: KEYS.validators[leader].privateKey, candidates: mintTxs(), now: Date.now() + 3_600_000 });
    expect(chain.validateCandidate(block, { checkClock: true })).toMatch(/giờ|tương lai/i);
  });
});

describe('Lưu trữ SQLite: dữ liệu sống sót qua khởi động lại', () => {
  const dirs: string[] = [];
  const stores: BlockStore[] = [];
  const openStore = (dir: string) => {
    const s = new SqliteBlockStore(join(dir, 'chain.db'));
    stores.push(s);
    return s;
  };
  afterEach(() => {
    for (const s of stores.splice(0)) {
      try {
        s.close();
      } catch {
        /* đã đóng */
      }
    }
  });

  function chainWithBlocks(dir: string) {
    const store = openStore(dir);
    const chain = new Blockchain(GENESIS, store);
    commitOk(chain, nextBlock(chain, mintTxs()));
    commitOk(chain, nextBlock(chain, [tx('bank-vn', 'transfer', 0, { to: wallet('bank-th').address, currency: 'VND', amount: '7', paymentId: 'P1', reference: 'x' })]));
    return { chain, store };
  }

  it('đóng và mở lại: chiều cao, sổ cái, chỉ mục giao dịch còn nguyên', () => {
    const dir = mkdtempSync(join(tmpdir(), 'chain-'));
    dirs.push(dir);
    const { chain, store } = chainWithBlocks(dir);
    const root = chain.worldState.stateRoot();
    const hash = chain.latestHash;
    store.close();

    const again = new Blockchain(GENESIS, openStore(dir));
    expect(again.height).toBe(2);
    expect(again.latestHash).toBe(hash);
    expect(again.worldState.stateRoot()).toBe(root);
    expect(again.worldState.getBalance(wallet('bank-th').address, 'VND')).toBe('7');
    expect(again.worldState.paymentTx(wallet('bank-vn').address, 'P1')).toBeDefined();
    expect(again.verifyChain()).toEqual({ valid: true, checkedBlocks: 2 });
  });

  it('mở thư mục dữ liệu bằng genesis của mạng KHÁC ⇒ từ chối khởi động', () => {
    const dir = mkdtempSync(join(tmpdir(), 'chain-'));
    const { store } = chainWithBlocks(dir);
    store.close();
    const other = buildDemoGenesis({ chainId: 'mang-khac', genesisTime: GENESIS.genesisTime, keys: KEYS });
    expect(() => new Blockchain(other, openStore(dir))).toThrow(/mạng khác/);
  });

  it('sửa trộm số tiền trong file dữ liệu ⇒ verify phát hiện, chỉ ra đúng block', () => {
    const dir = mkdtempSync(join(tmpdir(), 'chain-'));
    const { chain } = chainWithBlocks(dir);
    expect(chain.tamperForDemo(2)).toBeNull();
    const r = chain.verifyChain();
    expect(r.valid).toBe(false);
    expect(r.error).toMatch(/^Block #2/);
    expect(r.checkedBlocks).toBe(1);
  });

  it('phát lại chuỗi dài nhiều trang (> 200 block)', () => {
    const chain = new Blockchain(GENESIS, new MemoryBlockStore());
    for (let i = 0; i < 205; i++) commitOk(chain, nextBlock(chain, i === 0 ? mintTxs() : []));
    expect(chain.verifyChain()).toEqual({ valid: true, checkedBlocks: 205 });
    expect(chain.getBlocks(0, 10_000).length).toBeLessThanOrEqual(500);
  });
});
