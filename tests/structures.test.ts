/**
 * [THÀNH VIÊN 3] Kiểm thử CẤU TRÚC DỮ LIỆU NỀN: JSON chuẩn hoá, SHA-256, cây Merkle,
 * công thức của tập validator (quorum, số node lỗi chịu được, chọn leader).
 */
import { describe, expect, it } from 'vitest';
import { ValidatorSet } from '../src/consensus/validatorSet.js';
import { canonicalize, sha256 } from '../src/core/hash.js';
import { merkleProof, merkleRoot, verifyMerkleProof } from '../src/core/merkle.js';
import { GENESIS } from './helpers.js';

const vset = new ValidatorSet(
  GENESIS.validators.map((v) => ({ ...v, address: '' })),
);

describe('Băm và cây Merkle', () => {
  it('JSON chuẩn hoá: thứ tự khoá không ảnh hưởng hash', () => {
    expect(canonicalize({ b: 1, a: [2, { d: 3, c: 4 }] })).toBe(canonicalize({ a: [2, { c: 4, d: 3 }], b: 1 }));
    expect(sha256('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
  it('bằng chứng Merkle cho mọi phần tử, kể cả số phần tử lẻ', () => {
    const leaves = ['a', 'b', 'c', 'd', 'e'].map(sha256);
    const root = merkleRoot(leaves);
    leaves.forEach((l, i) => expect(verifyMerkleProof(l, merkleProof(leaves, i), root)).toBe(true));
    expect(verifyMerkleProof(sha256('x'), merkleProof(leaves, 0), root)).toBe(false);
  });
});

describe('Tập validator và công thức', () => {
  it('N = 4 ⇒ chịu được f = 1 node lỗi, cần quorum = 3 phiếu', () => {
    expect(vset.size).toBe(4);
    expect(vset.faultTolerance).toBe(1);
    expect(vset.quorum).toBe(3);
  });

  it('leader luân phiên theo (height + round) mod N trên danh sách đã sắp theo id', () => {
    const order = vset.validators.map((v) => v.id);
    expect(order).toEqual(['my', 'sg', 'th', 'vn']);
    expect(vset.leaderFor(1, 0).id).toBe('sg');
    expect(vset.leaderFor(1, 1).id).toBe('th'); // view change
    expect(vset.leaderFor(2, 0).id).toBe('th');
  });
});
