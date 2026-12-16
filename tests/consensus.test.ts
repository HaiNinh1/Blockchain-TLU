/** [THÀNH VIÊN 1] Kiểm thử ĐỒNG THUẬN: phiếu, đề xuất, bộ ký chống ký đôi, bộ máy đồng thuận 4 node */
import { afterEach, describe, expect, it } from 'vitest';
import { ValidatorSet } from '../src/consensus/validatorSet.js';
import { verifyCommitProof, verifyVote, voteSignBytes } from '../src/consensus/vote.js';
import { proposalSignBytes, verifyProposal } from '../src/consensus/proposal.js';
import { PrivValidator } from '../src/consensus/signer.js';
import { signMessage } from '../src/ledger/keys.js';
import { NIL, type Vote } from '../src/types.js';
import { CHAIN_ID, GENESIS, KEYS, makeNet, mintTxs, sleep, tx, waitFor, wallet, type TestNet } from './helpers.js';

const vset = new ValidatorSet(
  GENESIS.validators.map((v) => ({ ...v, address: '' })),
);

function signedVote(id: string, type: 'prevote' | 'precommit', blockHash: string, round = 0, height = 1): Vote {
  const base = { chainId: CHAIN_ID, type, height, round, blockHash, validatorId: id };
  return { ...base, signature: signMessage(voteSignBytes(base), KEYS.validators[id].privateKey) };
}

describe('Lá phiếu và bằng chứng đồng thuận', () => {
  const hash = 'a'.repeat(64);

  it('chấp nhận phiếu hợp lệ, từ chối phiếu bị sửa / người ngoài / sai mạng', () => {
    const v = signedVote('vn', 'prevote', hash);
    expect(verifyVote(v, vset, CHAIN_ID)).toBeNull();
    expect(verifyVote({ ...v, blockHash: 'b'.repeat(64) }, vset, CHAIN_ID)).toMatch(/Chữ ký/);
    expect(verifyVote({ ...v, validatorId: 'hacker' }, vset, CHAIN_ID)).toMatch(/không phải validator/);
    expect(verifyVote(v, vset, 'other-chain')).toMatch(/mạng khác/);
  });

  it('bằng chứng cần ≥ 3 precommit cùng vòng, không trùng người', () => {
    const three = ['vn', 'th', 'sg'].map((id) => signedVote(id, 'precommit', hash));
    expect(verifyCommitProof(three, hash, 1, vset, CHAIN_ID)).toBeNull();
    expect(verifyCommitProof(three.slice(0, 2), hash, 1, vset, CHAIN_ID)).toMatch(/Chưa đủ phiếu/);
    expect(verifyCommitProof([three[0], three[0], three[1]], hash, 1, vset, CHAIN_ID)).toMatch(/2 lần/);
    const mixed = [three[0], three[1], signedVote('sg', 'precommit', hash, 1)];
    expect(verifyCommitProof(mixed, hash, 1, vset, CHAIN_ID)).toMatch(/không cùng một vòng/);
    const withPrevote = [three[0], three[1], signedVote('sg', 'prevote', hash)];
    expect(verifyCommitProof(withPrevote, hash, 1, vset, CHAIN_ID)).toMatch(/precommit/);
  });
});

describe('Đề xuất có chữ ký', () => {
  it('chỉ leader của (height, round) mới đề xuất được; giả chữ ký bị loại', () => {
    const leader = vset.leaderFor(1, 0).id; // sg
    const block = { header: { height: 1 }, hash: 'c'.repeat(64) } as never;
    const base = { chainId: CHAIN_ID, height: 1, round: 0, polRound: -1, blockHash: 'c'.repeat(64), proposer: leader };
    const good = { ...base, block, signature: signMessage(proposalSignBytes(base), KEYS.validators[leader].privateKey) };
    expect(verifyProposal(good, vset, CHAIN_ID)).toBeNull();

    // vn giả làm leader: ghi proposer = sg nhưng ký bằng khoá của vn
    const forged = { ...good, signature: signMessage(proposalSignBytes(base), KEYS.validators.vn.privateKey) };
    expect(verifyProposal(forged, vset, CHAIN_ID)).toMatch(/Chữ ký đề xuất/);

    const wrongLeader = { ...base, proposer: 'vn' };
    const notLeader = { ...wrongLeader, block, signature: signMessage(proposalSignBytes(wrongLeader), KEYS.validators.vn.privateKey) };
    expect(verifyProposal(notLeader, vset, CHAIN_ID)).toMatch(/không phải leader/);
  });
});

describe('Bộ ký chống ký đôi', () => {
  it('ký lại đúng nội dung thì trả chữ ký cũ, nội dung khác thì từ chối, lùi vòng thì từ chối', () => {
    const s = new PrivValidator(KEYS.validators.vn);
    const a = s.sign(5, 1, 'prevote', 'X');
    expect(s.sign(5, 1, 'prevote', 'X')).toBe(a);
    expect(() => s.sign(5, 1, 'prevote', 'Y')).toThrow(/KÝ ĐÔI/);
    s.sign(5, 1, 'precommit', 'X');
    expect(() => s.sign(5, 0, 'precommit', 'Z')).toThrow(/ký lùi/);
    expect(() => s.sign(5, 1, 'prevote', 'X')).toThrow(/ký lùi/);
    expect(() => s.sign(6, 0, 'prevote', 'W')).not.toThrow();
  });
});

describe('Bộ máy đồng thuận — mô phỏng 4 node', () => {
  let t: TestNet | undefined;
  afterEach(() => {
    t?.stopAll();
    t = undefined;
  });

  it('4 node khoẻ: giao dịch được bỏ phiếu, chốt, mọi node cùng block và cùng stateRoot', async () => {
    t = makeNet();
    for (const m of mintTxs()) expect(t.node('vn').submitTransaction(m)).toBeNull();
    await waitFor(() => [...t!.nodes.values()].every((n) => n.chain.height >= 1 && n.mempool.size() === 0));
    const heads = new Set([...t.nodes.values()].map((n) => n.chain.getBlock(1)!.hash));
    expect(heads.size).toBe(1);
    const roots = new Set([...t.nodes.values()].map((n) => n.chain.worldState.stateRoot()));
    expect(roots.size).toBe(1);
    const b1 = t.node('th').chain.getBlock(1)!;
    expect(b1.commitVotes.length).toBeGreaterThanOrEqual(3);
    expect(t.node('my').chain.worldState.getBalance(wallet('bank-vn').address, 'VND')).toBe('1000000000');
  });

  it('mạng rảnh thì KHÔNG tạo block rỗng và không đổi leader vô ích', async () => {
    t = makeNet();
    await sleep(1200);
    for (const n of t.nodes.values()) {
      expect(n.chain.height).toBe(0);
      expect(n.engine.stats.viewChanges).toBe(0);
    }
  });

  it('HỎNG 1 NODE (là leader): mạng đổi leader và vẫn chốt được', async () => {
    t = makeNet();
    t.net.setOnline('sg', false); // sg là leader của block #1 vòng 0
    for (const m of mintTxs()) t.node('vn').submitTransaction(m);
    await waitFor(() => t!.node('vn').chain.height >= 1);
    const b = t.node('vn').chain.getBlock(1)!;
    expect(b.header.round).toBeGreaterThanOrEqual(1);
    expect(b.header.proposer).not.toBe('sg');
    // bật lại sg → tự đồng bộ
    t.net.setOnline('sg', true);
    await waitFor(() => t!.node('sg').chain.height >= 1);
    expect(t.node('sg').chain.getBlock(1)!.hash).toBe(b.hash);
  });

  it('HỎNG 2 NODE (còn 2/4 < quorum): mạng DỪNG, không tạo block sai', async () => {
    t = makeNet();
    t.net.setOnline('sg', false);
    t.net.setOnline('my', false);
    for (const m of mintTxs()) t.node('vn').submitTransaction(m);
    await sleep(2000);
    expect(t.node('vn').chain.height).toBe(0);
    expect(t.node('th').chain.height).toBe(0);
    // khôi phục → mạng tự chạy tiếp
    t.net.setOnline('sg', true);
    t.net.setOnline('my', true);
    await waitFor(() => [...t!.nodes.values()].every((n) => n.chain.height >= 1));
  });

  it('precommit bị rơi tạm thời: cơ chế gửi lại giúp các node còn lại chốt đúng block đó', async () => {
    t = makeNet({ start: false });
    const stop = t.net.addDropRule((_from, to, m) => m.type === 'vote' && m.payload.type === 'precommit' && m.payload.round === 0 && to !== 'sg');
    for (const n of t.nodes.values()) n.start();
    for (const m of mintTxs()) t.node('sg').submitTransaction(m);
    await waitFor(() => t!.node('sg').chain.height >= 1, 5000);
    const decided = t.node('sg').chain.getBlock(1)!;
    await sleep(300);
    stop();
    await waitFor(() => [...t!.nodes.values()].every((n) => n.chain.height >= 1), 8000);
    for (const n of t.nodes.values()) expect(n.chain.getBlock(1)!.hash).toBe(decided.hash);
  });

  it('KỊCH BẢN PHÂN NHÁNH CỦA BẢN CŨ: sg đã chốt X, 3 node kia sang vòng 1 — nhờ KHOÁ, cả mạng vẫn chốt X', async () => {
    t = makeNet({ start: false });
    // Vòng 0 (leader sg): my không nhận được đề xuất → bầu NIL.
    // Precommit của sg không tới ai → chỉ sg thấy đủ 3 precommit X và chốt X;
    // th, vn, my chỉ thấy {X, X, NIL} → hết giờ → sang vòng 1 (leader th).
    // Bản cũ (không khoá): th đề xuất block mới Y, 3 node bầu Y → HAI BLOCK #1 KHÁC NHAU.
    const stop = t.net.addDropRule(
      (from, to, m) =>
        (m.type === 'proposal' && m.payload.round === 0 && to === 'my') ||
        (m.type === 'vote' && m.payload.type === 'precommit' && m.payload.round === 0 && from === 'sg'),
    );
    t.net.setSyncBlocked('sg', true); // không cho th/vn/my tải block X từ sg — phải tự đồng thuận
    for (const n of t.nodes.values()) n.start();
    for (const m of mintTxs()) t.node('sg').submitTransaction(m);

    await waitFor(() => t!.node('sg').chain.height >= 1, 5000);
    const x = t.node('sg').chain.getBlock(1)!;
    expect(x.header.round).toBe(0);
    await waitFor(() => ['th', 'vn', 'my'].every((id) => t!.node(id).chain.height >= 1), 8000);
    stop();

    // th đã đổi vòng thật sự (đi qua đúng nhánh nguy hiểm)…
    expect(t.node('th').engine.stats.viewChanges).toBeGreaterThanOrEqual(1);
    // …nhưng do đang khoá X (validBlock), th đề xuất LẠI X chứ không tạo block mới
    for (const id of ['th', 'vn', 'my']) expect(t.node(id).chain.getBlock(1)!.hash).toBe(x.hash);
    expect(t.node('th').engine.history.some((e) => e.event === '① ĐỀ XUẤT' && e.message.includes('đề xuất LẠI'))).toBe(true);
  });

  it('leader gửi block có giao dịch sai → validator bầu NIL, mạng đổi leader và vẫn chốt giao dịch đúng', async () => {
    t = makeNet();
    // Giao dịch hợp lệ chỉ đi vào mempool của th; nhưng sg (leader) bị "cài" để dựng block sai
    const sg = t.node('sg');
    const original = sg.chain.buildBlock.bind(sg.chain);
    sg.chain.buildBlock = (input) => {
      const r = original(input);
      return { ...r, block: { ...r.block, header: { ...r.block.header, stateRoot: 'f'.repeat(64) } } };
    };
    for (const m of mintTxs()) t.node('th').submitTransaction(m);
    await waitFor(() => t!.node('vn').chain.height >= 1);
    expect(t.node('vn').chain.getBlock(1)!.header.proposer).not.toBe('sg');
  });

  it('giao dịch vào chuỗi theo đúng thứ tự nonce dù gửi tới các node khác nhau', async () => {
    t = makeNet();
    for (const m of mintTxs()) t.node('vn').submitTransaction(m);
    await waitFor(() => t!.node('vn').chain.height >= 1);
    const to = wallet('bank-th').address;
    for (let i = 0; i < 5; i++)
      expect(t.node('vn').submitTransaction(tx('bank-vn', 'transfer', i, { to, currency: 'VND', amount: '1000', paymentId: `P${i}`, reference: '' }))).toBeNull();
    await waitFor(() => [...t!.nodes.values()].every((n) => n.chain.worldState.getNonce(wallet('bank-vn').address) === 5));
    expect(t.node('my').chain.worldState.getBalance(to, 'VND')).toBe('5000');
  });
});

void NIL;
