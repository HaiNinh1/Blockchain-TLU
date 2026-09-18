/** [THÀNH VIÊN 1] Kiểm thử: hàm băm, cây Merkle, block, chuỗi khối */
import { describe, expect, it } from 'vitest';
import { canonicalize, sha256 } from '../src/core/hash.js';
import { merkleProof, merkleRoot, verifyMerkleProof } from '../src/core/merkle.js';
import { createBlock, createGenesisBlock, hashBlock, validateBlockStructure } from '../src/core/block.js';
import { Blockchain } from '../src/core/blockchain.js';
import { ValidatorSet } from '../src/consensus/validatorSet.js';
import { WorldState } from '../src/wallet/state.js';
import { VALIDATORS, GENESIS_TIMESTAMP } from '../src/config/genesis.js';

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
