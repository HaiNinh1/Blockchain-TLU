/** [THÀNH VIÊN 1] Kiểm thử: hàm băm, cây Merkle, block, chuỗi khối, tập validator */
import { describe, expect, it } from 'vitest';
import { canonicalize, sha256 } from '../src/core/hash.js';
import { merkleProof, merkleRoot, verifyMerkleProof } from '../src/core/merkle.js';
import { createBlock, createGenesisBlock, hashBlock, validateBlockStructure } from '../src/core/block.js';
import { Blockchain } from '../src/core/blockchain.js';
import { ValidatorSet } from '../src/consensus/validatorSet.js';
import { WorldState } from '../src/wallet/state.js';
import { createVote } from '../src/consensus/vote.js';
import { createTransaction } from '../src/wallet/transaction.js';
import { VALIDATORS, VALIDATOR_SECRETS, GENESIS_BALANCES, GENESIS_TIMESTAMP, walletOf } from '../src/config/genesis.js';
import type { Transaction } from '../src/types.js';

/**
 * Tạo sẵn một block ĐÃ ĐƯỢC BẦU (kèm 3/4 phiếu precommit) — giống hệt block
 * mà bộ máy đồng thuận tạo ra, nhưng làm bằng tay cho test ngắn gọn.
 */
function taoBlockDaDuocBau(chain: Blockchain, validators: ValidatorSet, transactions: Transaction[]) {
  const height = chain.nextHeight;
  const leader = validators.leaderFor(height, 0);
  const block = createBlock({ height, prevHash: chain.latestHash, transactions, proposer: leader.id, round: 0 });
  block.commitVotes = VALIDATOR_SECRETS.slice(0, 3).map((v) =>
    createVote({ type: 'precommit', height, round: 0, blockHash: block.hash, validatorId: v.id, publicKey: v.publicKey, privateKey: v.privateKey }),
  );
  return block;
}

describe('Tập validator', () => {
  const set = new ValidatorSet(VALIDATORS);
  it('quorum = ⌊2N/3⌋ + 1 = 3 trên 4 validator', () => expect(set.quorum).toBe(3));
  it('chịu được tối đa 1 node hỏng (N = 3f + 1)', () => expect(set.faultTolerance).toBe(1));
  it('leader luân phiên theo chiều cao', () => {
    const leaders = [0, 1, 2, 3, 4].map((h) => set.leaderFor(h, 0).id);
    expect(leaders).toEqual(['v1', 'v2', 'v3', 'v4', 'v1']);
  });
  it('tăng round thì đổi leader (view change)', () => {
    expect(set.leaderFor(0, 1).id).not.toBe(set.leaderFor(0, 0).id);
  });
});

describe('Hàm băm & chuẩn hoá JSON', () => {
  it('thứ tự key khác nhau vẫn cho cùng một hash', () => {
    expect(canonicalize({ b: 1, a: 2 })).toBe(canonicalize({ a: 2, b: 1 }));
  });
  it('đổi 1 ký tự thì hash đổi hoàn toàn', () => {
    expect(sha256('abc')).not.toBe(sha256('abd'));
  });
});

describe('Cây Merkle', () => {
  it('đổi 1 giao dịch làm đổi Merkle root', () => {
    expect(merkleRoot(['a', 'b', 'c'])).not.toBe(merkleRoot(['a', 'b', 'd']));
  });
  it('bằng chứng Merkle xác minh đúng, hàng giả bị loại', () => {
    const hashes = ['h1', 'h2', 'h3', 'h4', 'h5'].map(sha256);
    const root = merkleRoot(hashes);
    for (let i = 0; i < hashes.length; i++) {
      expect(verifyMerkleProof(hashes[i], merkleProof(hashes, i), root)).toBe(true);
    }
    expect(verifyMerkleProof(sha256('gia-mao'), merkleProof(hashes, 0), root)).toBe(false);
  });
});

describe('Block', () => {
  it('mọi node đều tạo ra block genesis giống hệt nhau', () => {
    expect(createGenesisBlock(GENESIS_TIMESTAMP).hash).toBe(createGenesisBlock(GENESIS_TIMESTAMP).hash);
  });
  it('sửa nội dung block bị phát hiện ngay', () => {
    const block = createBlock({ height: 1, prevHash: 'a'.repeat(64), transactions: [], proposer: 'v1', round: 0 });
    expect(validateBlockStructure(block)).toBeNull();
    block.header.timestamp += 1; // kẻ tấn công sửa dữ liệu
    expect(validateBlockStructure(block)).toContain('Block hash không khớp');
  });
});

describe('Blockchain', () => {
  it('từ chối block không có đủ phiếu đồng thuận', () => {
    const validators = new ValidatorSet(VALIDATORS);
    const chain = new Blockchain(new WorldState(), validators, GENESIS_TIMESTAMP);
    const leader = validators.leaderFor(1, 0);
    const block = createBlock({ height: 1, prevHash: chain.latestHash, transactions: [], proposer: leader.id, round: 0 });
    expect(chain.addBlock(block)).toContain('Chưa đủ phiếu');
    expect(chain.height).toBe(0);
  });
  it('từ chối block sai prevHash (thuộc nhánh khác)', () => {
    const validators = new ValidatorSet(VALIDATORS);
    const chain = new Blockchain(new WorldState(), validators, GENESIS_TIMESTAMP);
    const block = createBlock({ height: 1, prevHash: 'f'.repeat(64), transactions: [], proposer: validators.leaderFor(1, 0).id, round: 0 });
    expect(chain.validateCandidate(block, false)).toContain('prevHash');
  });
  it('block hash không phụ thuộc vào phiếu bầu đính kèm', () => {
    const block = createBlock({ height: 1, prevHash: '0'.repeat(64), transactions: [], proposer: 'v1', round: 0 });
    const before = block.hash;
    block.commitVotes = [{} as never];
    expect(hashBlock(block.header)).toBe(before);
  });
});

describe('Kiểm tra toàn vẹn chuỗi (lệnh verify)', () => {
  function chuoiCoMotGiaoDich() {
    const validators = new ValidatorSet(VALIDATORS);
    const chain = new Blockchain(new WorldState(GENESIS_BALANCES), validators, GENESIS_TIMESTAMP);
    const tx = createTransaction({ privateKey: walletOf('alice').privateKey, to: walletOf('bob').address, amount: 10, fee: 1, nonce: 0 });
    expect(chain.addBlock(taoBlockDaDuocBau(chain, validators, [tx]))).toBeNull();
    return chain;
  }

  it('block có đủ 3/4 phiếu được nối vào chuỗi, verify báo hợp lệ', () => {
    const chain = chuoiCoMotGiaoDich();
    expect(chain.height).toBe(1);
    expect(chain.verifyChain().valid).toBe(true);
  });
  it('sửa trộm số tiền trong block cũ → verify phát hiện ngay', () => {
    const chain = chuoiCoMotGiaoDich();
    expect(chain.tamperForDemo(1)).toBeNull();
    const ketQua = chain.verifyChain();
    expect(ketQua.valid).toBe(false);
    expect(ketQua.error).toContain('Block #1');
    expect(ketQua.error).toContain('Hash giao dịch không khớp nội dung');
  });
  it('không cho sửa block genesis hay block chưa tồn tại', () => {
    const chain = chuoiCoMotGiaoDich();
    expect(chain.tamperForDemo(0)).not.toBeNull();
    expect(chain.tamperForDemo(99)).not.toBeNull();
  });
});
