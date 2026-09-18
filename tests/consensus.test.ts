/** [THÀNH VIÊN 3] Kiểm thử: tập validator, lá phiếu và bộ máy đồng thuận */
import { describe, expect, it } from 'vitest';
import { ValidatorSet } from '../src/consensus/validatorSet.js';
import { createVote, tallyVotes, verifyCommitProof, verifyVote } from '../src/consensus/vote.js';
import { ConsensusEngine } from '../src/consensus/engine.js';
import { Blockchain } from '../src/core/blockchain.js';
import { Mempool } from '../src/wallet/mempool.js';
import { WorldState } from '../src/wallet/state.js';
import { createTransaction } from '../src/wallet/transaction.js';
import { keyPairFromPassphrase } from '../src/wallet/keys.js';
import {
  GENESIS_BALANCES,
  GENESIS_TIMESTAMP,
  VALIDATORS,
  VALIDATOR_SECRETS,
  walletOf,
} from '../src/config/genesis.js';
import { NIL, type P2PMessage } from '../src/types.js';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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

describe('Lá phiếu', () => {
  const v1 = VALIDATOR_SECRETS[0];
  const set = new ValidatorSet(VALIDATORS);
  const vote = createVote({ type: 'prevote', height: 1, round: 0, blockHash: 'abc', validatorId: v1.id, publicKey: v1.publicKey, privateKey: v1.privateKey });

  it('phiếu thật được chấp nhận', () => expect(verifyVote(vote, set)).toBeNull());

  it('sửa nội dung phiếu thì chữ ký hỏng', () => {
    expect(verifyVote({ ...vote, blockHash: 'xyz' }, set)).toContain('Chữ ký');
  });

  it('người ngoài không bỏ phiếu được', () => {
    const ngoai = keyPairFromPassphrase('ke-la-mat');
    const fake = createVote({ type: 'prevote', height: 1, round: 0, blockHash: 'abc', validatorId: 'v9', publicKey: ngoai.publicKey, privateKey: ngoai.privateKey });
    expect(verifyVote(fake, set)).toContain('không phải validator');
  });

  it('mạo danh validator thật (dùng id thật, khoá của mình) bị chặn', () => {
    const ngoai = keyPairFromPassphrase('ke-mao-danh');
    const fake = createVote({ type: 'prevote', height: 1, round: 0, blockHash: 'abc', validatorId: 'v1', publicKey: ngoai.publicKey, privateKey: ngoai.privateKey });
    expect(verifyVote(fake, set)).toContain('Khoá công khai không khớp');
  });

  it('đếm phiếu: chưa đủ 3 thì chưa thông qua', () => {
    const votes = VALIDATOR_SECRETS.slice(0, 2).map((v) =>
      createVote({ type: 'precommit', height: 1, round: 0, blockHash: 'block-A', validatorId: v.id, publicKey: v.publicKey, privateKey: v.privateKey }),
    );
    expect(tallyVotes(votes, 3)).toBeNull();
    const third = VALIDATOR_SECRETS[2];
    votes.push(createVote({ type: 'precommit', height: 1, round: 0, blockHash: 'block-A', validatorId: third.id, publicKey: third.publicKey, privateKey: third.privateKey }));
    expect(tallyVotes(votes, 3)?.blockHash).toBe('block-A');
  });

  it('phiếu trắng (NIL) không bao giờ giúp block được thông qua', () => {
    const votes = VALIDATOR_SECRETS.map((v) =>
      createVote({ type: 'precommit', height: 1, round: 0, blockHash: NIL, validatorId: v.id, publicKey: v.publicKey, privateKey: v.privateKey }),
    );
    expect(tallyVotes(votes, 3)).toBeNull();
  });

  it('một validator bỏ phiếu 2 lần không được tính thành 2', () => {
    const v = VALIDATOR_SECRETS[0];
    const votes = [1, 2, 3].map(() =>
      createVote({ type: 'precommit', height: 1, round: 0, blockHash: 'block-A', validatorId: v.id, publicKey: v.publicKey, privateKey: v.privateKey }),
    );
    expect(tallyVotes(votes, 3)).toBeNull();
    expect(verifyCommitProof(votes, 'block-A', 1, new ValidatorSet(VALIDATORS))).toContain('bỏ phiếu 2 lần');
  });
});

/** Mô phỏng cả mạng trong bộ nhớ: 4 node nói chuyện trực tiếp, không qua HTTP */
function createNetwork(activeIds: string[] = VALIDATOR_SECRETS.map((v) => v.id)) {
  const validators = new ValidatorSet(VALIDATORS);
  const nodes = VALIDATOR_SECRETS.filter((v) => activeIds.includes(v.id)).map((self) => {
    const state = new WorldState(GENESIS_BALANCES);
    const chain = new Blockchain(state, validators, GENESIS_TIMESTAMP);
    const mempool = new Mempool(state);
    const node = { self, state, chain, mempool, engine: null as unknown as ConsensusEngine };
    node.engine = new ConsensusEngine({
      self,
      privateKey: self.privateKey,
      validators,
      chain,
      mempool,
      broadcast: (msg) => deliver(self.id, msg),
      log: () => {},
      config: { proposeDelayMs: 20, roundTimeoutMs: 400, maxTxPerBlock: 10, allowEmptyBlocks: false },
    });
    return node;
  });

  function deliver(fromId: string, message: P2PMessage) {
    for (const node of nodes) {
      if (node.self.id === fromId) continue;
      setTimeout(() => {
        if (message.type === 'proposal') node.engine.handleProposal(message.payload);
        else if (message.type === 'vote') node.engine.handleVote(message.payload);
        else if (message.type === 'tx') {
          node.mempool.add(message.payload);
          node.engine.notifyNewTransaction();
        }
      }, 1);
    }
  }

  return {
    nodes,
    validators,
    start: () => nodes.forEach((n) => n.engine.start()),
    stop: () => nodes.forEach((n) => n.engine.stop()),
    submit(txCount: number) {
      const alice = walletOf('alice');
      const bobAddr = walletOf('bob').address;
      for (let i = 0; i < txCount; i++) {
        const tx = createTransaction({ privateKey: alice.privateKey, to: bobAddr, amount: 10, fee: 1, nonce: i });
        for (const node of nodes) node.mempool.add(tx);
        for (const node of nodes) node.engine.notifyNewTransaction();
      }
    },
  };
}

describe('Bộ máy đồng thuận (mô phỏng 4 node)', () => {
  it('4 node khoẻ mạnh: giao dịch được bỏ phiếu và vào block', async () => {
    const net = createNetwork();
    net.start();
    net.submit(2);
    await sleep(1200);
    net.stop();

    for (const node of net.nodes) {
      expect(node.chain.height).toBeGreaterThanOrEqual(1);
      expect(node.chain.getBlock(1)!.transactions.length).toBe(2);
      // Block chỉ vào chuỗi khi có đủ bằng chứng ≥ quorum
      expect(node.chain.getBlock(1)!.commitVotes.length).toBeGreaterThanOrEqual(net.validators.quorum);
    }
    // Tất cả node phải có CÙNG một chuỗi → không phân nhánh
    const hashes = new Set(net.nodes.map((n) => n.chain.latestHash));
    expect(hashes.size).toBe(1);
    expect(net.nodes[0].chain.verifyChain().valid).toBe(true);
  });

  it('số dư được cập nhật giống nhau trên mọi node sau khi chốt block', async () => {
    const net = createNetwork();
    net.start();
    net.submit(3);
    await sleep(1200);
    net.stop();
    const alice = walletOf('alice').address;
    const balances = new Set(net.nodes.map((n) => n.state.getBalance(alice)));
    expect(balances.size).toBe(1);
    expect([...balances][0]).toBe(1000 - 3 * 11);
  });

  it('HỎNG 1 NODE (còn 3/4): mạng vẫn chốt được block nhờ đổi leader', async () => {
    // Leader của chiều cao 1 là v2 (theo công thức (height + round) % N) → tắt v2
    const net = createNetwork(['v1', 'v3', 'v4']);
    net.start();
    net.submit(1);
    await sleep(2500); // đủ thời gian để hết giờ và chuyển sang leader mới
    net.stop();

    for (const node of net.nodes) {
      expect(node.chain.height).toBeGreaterThanOrEqual(1);
      expect(node.chain.getBlock(1)!.header.round).toBeGreaterThanOrEqual(1); // đã phải đổi vòng
    }
    expect(net.nodes.some((n) => n.engine.stats.viewChanges > 0)).toBe(true);
  });

  it('HỎNG 2 NODE (còn 2/4 < quorum): mạng DỪNG lại, không tạo block sai', async () => {
    const net = createNetwork(['v1', 'v2']);
    net.start();
    net.submit(1);
    await sleep(1500);
    net.stop();
    for (const node of net.nodes) expect(node.chain.height).toBe(0);
  });
});
