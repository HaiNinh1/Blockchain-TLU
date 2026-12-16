/**
 * [THÀNH VIÊN 2] Kiểm thử SỔ CÁI: số tiền, giao dịch, quy tắc nghiệp vụ, hoán đổi PvP,
 * quản trị liên minh, hàng chờ (mempool), ví mã hoá.
 */
import { mkdtempSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { addAmount, formatUnits, parseUnits, subAmount } from '../src/ledger/amount.js';
import { generateKeyPair } from '../src/ledger/keys.js';
import { decryptKey, encryptKey, loadKeyPair, saveKeyFile } from '../src/ledger/keystore.js';
import { Mempool } from '../src/ledger/mempool.js';
import { WorldState } from '../src/ledger/state.js';
import { createTransaction, validateTransaction } from '../src/ledger/transaction.js';
import type { Transaction } from '../src/types.js';
import { CHAIN_ID, GENESIS, KEYS, tx, vtx, wallet } from './helpers.js';

/** "Giờ của block" trong các phép thử: dùng giờ thật vì giao dịch được ký với timestamp = Date.now() */
const T0 = Date.now() + 1000;
const ctx = (height = 1, time = T0) => ({ height, time });
const addr = (id: string) => wallet(id).address;

/** Sổ cái đã có: bank-vn 1 tỷ VND, bank-th 5.000.000,00 THB */
function funded(): WorldState {
  const s = WorldState.fromGenesis(GENESIS);
  expect(s.applyTransaction(tx('cb-vn', 'mint', 0, { to: addr('bank-vn'), currency: 'VND', amount: '1000000000', reference: '' }), ctx())).toBeNull();
  expect(s.applyTransaction(tx('cb-th', 'mint', 0, { to: addr('bank-th'), currency: 'THB', amount: '500000000', reference: '' }), ctx())).toBeNull();
  return s;
}

describe('Số tiền (số nguyên, không dùng số thực)', () => {
  it('đổi đơn vị hiển thị ⇄ đơn vị nhỏ nhất', () => {
    expect(parseUnits('1300000', 2)).toBe('130000000');
    expect(parseUnits('12.5', 2)).toBe('1250');
    expect(formatUnits('130000000', 2)).toBe('1,300,000.00');
    expect(formatUnits('5000000000', 0)).toBe('5,000,000,000');
    expect(() => parseUnits('1.234', 2)).toThrow();
  });
  it('cộng trừ chính xác với số rất lớn, không âm', () => {
    expect(addAmount('9007199254740993', '1')).toBe('9007199254740994'); // vượt giới hạn Number
    expect(() => subAmount('5', '6')).toThrow();
  });
});

describe('Giao dịch: chữ ký, chainId, định dạng', () => {
  it('giao dịch hợp lệ qua kiểm tra; sửa 1 trường là hỏng chữ ký', () => {
    const t = tx('bank-vn', 'transfer', 0, { to: addr('bank-th'), currency: 'VND', amount: '100', paymentId: 'P1', reference: '' });
    expect(validateTransaction(t, CHAIN_ID)).toBeNull();
    const forged = structuredClone(t) as Transaction & { type: 'transfer' };
    forged.payload.amount = '999999';
    expect(validateTransaction(forged, CHAIN_ID)).toMatch(/Hash/);
  });
  it('chống phát lại sang mạng khác: chainId nằm trong dữ liệu ký', () => {
    const t = tx('bank-vn', 'transfer', 0, { to: addr('bank-th'), currency: 'VND', amount: '100', paymentId: 'P1', reference: '' });
    expect(validateTransaction(t, 'mang-khac')).toMatch(/mã mạng/);
  });
  it('từ chối số tiền thập phân / âm / không phải chuỗi số', () => {
    for (const amount of ['1.5', '-1', '0', 'abc', '01']) {
      const t = tx('bank-vn', 'transfer', 0, { to: addr('bank-th'), currency: 'VND', amount, paymentId: 'P1', reference: '' });
      expect(validateTransaction(t, CHAIN_ID), amount).not.toBeNull();
    }
  });
  it('khoá công khai phải khớp địa chỉ người gửi', () => {
    const t = tx('bank-vn', 'transfer', 0, { to: addr('bank-th'), currency: 'VND', amount: '1', paymentId: 'P1', reference: '' });
    const other = generateKeyPair();
    expect(validateTransaction({ ...t, publicKey: other.publicKey } as Transaction, CHAIN_ID)).not.toBeNull();
  });
});

describe('Phát hành / thu hồi: chỉ NHTW phát hành đồng tiền của mình', () => {
  it('NHTW phát hành ⇒ tổng cung tăng; thu hồi ⇒ giảm', () => {
    const s = funded();
    expect(s.getCurrency('VND')!.totalSupply).toBe('1000000000');
    s.applyTransaction(tx('cb-vn', 'mint', 1, { to: addr('cb-vn'), currency: 'VND', amount: '500', reference: '' }), ctx());
    expect(s.applyTransaction(tx('cb-vn', 'burn', 2, { currency: 'VND', amount: '200', reference: '' }), ctx())).toBeNull();
    expect(s.getCurrency('VND')!.totalSupply).toBe('1000000300');
    expect(s.getBalance(addr('cb-vn'), 'VND')).toBe('300');
  });
  it('ngân hàng thương mại không phát hành được; NHTW nước khác cũng không', () => {
    const s = funded();
    expect(s.applyTransaction(tx('bank-vn', 'mint', 0, { to: addr('bank-vn'), currency: 'VND', amount: '1', reference: '' }), ctx())).toMatch(/bên phát hành/);
    expect(s.applyTransaction(tx('cb-th', 'mint', 1, { to: addr('bank-th'), currency: 'VND', amount: '1', reference: '' }), ctx())).toMatch(/bên phát hành/);
  });
  it('tổng cung luôn bằng tổng số dư + tiền đang khoá', () => {
    const s = funded();
    s.applyTransaction(tx('bank-vn', 'transfer', 0, { to: addr('bank-th'), currency: 'VND', amount: '123', paymentId: 'A', reference: '' }), ctx());
    s.applyTransaction(
      tx('bank-vn', 'swap_offer', 1, { counterparty: addr('bank-th'), give: { currency: 'VND', amount: '1000' }, receive: { currency: 'THB', amount: '10' }, expiresAt: T0 + 60_000 }),
      ctx(),
    );
    const sum = s.listMembers().reduce((acc, m) => acc + BigInt(s.getBalance(m.address, 'VND')), 0n) + BigInt(s.escrowed().VND ?? '0');
    expect(sum.toString()).toBe(s.getCurrency('VND')!.totalSupply);
  });
});

describe('Chuyển tiền xuyên biên giới', () => {
  it('chuyển thành công, nonce tăng, số dư 0 bị xoá', () => {
    const s = funded();
    expect(s.applyTransaction(tx('bank-vn', 'transfer', 0, { to: addr('bank-th'), currency: 'VND', amount: '1000000000', paymentId: 'P1', reference: '' }), ctx())).toBeNull();
    expect(s.getBalances(addr('bank-vn'))).toEqual({});
    expect(s.getBalance(addr('bank-th'), 'VND')).toBe('1000000000');
    expect(s.getNonce(addr('bank-vn'))).toBe(1);
  });
  it('không đủ số dư / sai nonce / phát lại giao dịch cũ đều bị từ chối', () => {
    const s = funded();
    const ok = tx('bank-vn', 'transfer', 0, { to: addr('bank-th'), currency: 'VND', amount: '1', paymentId: 'P1', reference: '' });
    expect(s.applyTransaction(ok, ctx())).toBeNull();
    expect(s.applyTransaction(ok, ctx())).toMatch(/nonce/i);
    expect(s.applyTransaction(tx('bank-vn', 'transfer', 5, { to: addr('bank-th'), currency: 'VND', amount: '1', paymentId: 'P2', reference: '' }), ctx())).toMatch(/nonce/i);
    expect(s.applyTransaction(tx('bank-vn', 'transfer', 1, { to: addr('bank-th'), currency: 'VND', amount: '99999999999', paymentId: 'P3', reference: '' }), ctx())).toMatch(/không đủ/);
  });
  it('paymentId chống ghi trùng lệnh thanh toán (idempotency)', () => {
    const s = funded();
    const p = { to: addr('bank-th'), currency: 'VND', amount: '5', paymentId: 'INV-1', reference: '' };
    expect(s.applyTransaction(tx('bank-vn', 'transfer', 0, p), ctx())).toBeNull();
    expect(s.applyTransaction(tx('bank-vn', 'transfer', 1, p), ctx())).toMatch(/đã được dùng/);
    expect(s.paymentTx(addr('bank-vn'), 'INV-1')).toBeDefined();
  });
  it('chỉ thành viên được chuyển và nhận; người ngoài không nhận được tiền', () => {
    const s = funded();
    const outsider = generateKeyPair();
    expect(s.applyTransaction(tx('bank-vn', 'transfer', 0, { to: outsider.address, currency: 'VND', amount: '1', paymentId: 'X', reference: '' }), ctx())).toMatch(/thành viên/);
    const fromOutsider = createTransaction({ chainId: CHAIN_ID, type: 'transfer', nonce: 0, payload: { to: addr('bank-vn'), currency: 'VND', amount: '1', paymentId: 'Y', reference: '' } }, outsider);
    expect(s.applyTransaction(fromOutsider, ctx())).toMatch(/thành viên/);
  });
  it('khối giao dịch là tất cả hoặc không: một giao dịch lỗi thì sổ cái không đổi', () => {
    const s = funded();
    const root = s.stateRoot();
    const err = s.applyTransactions(
      [
        tx('bank-vn', 'transfer', 0, { to: addr('bank-th'), currency: 'VND', amount: '1', paymentId: 'A', reference: '' }),
        tx('bank-vn', 'transfer', 1, { to: addr('bank-th'), currency: 'VND', amount: '99999999999', paymentId: 'B', reference: '' }),
      ],
      ctx(),
    );
    expect(err).not.toBeNull();
    expect(s.stateRoot()).toBe(root);
  });
});

describe('Hoán đổi ngoại tệ hai vế đồng thời (PvP)', () => {
  const offerTx = (nonce = 0, receiveAmt = '130000', expiresAt = T0 + 60_000) =>
    tx('bank-vn', 'swap_offer', nonce, { counterparty: addr('bank-th'), give: { currency: 'VND', amount: '100000000' }, receive: { currency: 'THB', amount: receiveAmt }, expiresAt });

  it('chào giá khoá tiền bên chào; chấp nhận chuyển cả hai vế cùng lúc', () => {
    const s = funded();
    const o = offerTx();
    expect(s.applyTransaction(o, ctx())).toBeNull();
    expect(s.getBalance(addr('bank-vn'), 'VND')).toBe('900000000');
    expect(s.escrowed().VND).toBe('100000000');
    expect(s.applyTransaction(tx('bank-th', 'swap_accept', 0, { offerId: o.hash }), ctx())).toBeNull();
    expect(s.getBalance(addr('bank-th'), 'VND')).toBe('100000000');
    expect(s.getBalance(addr('bank-vn'), 'THB')).toBe('130000');
    expect(s.getBalance(addr('bank-th'), 'THB')).toBe('499870000');
    expect(s.getOffer(o.hash)).toBeUndefined();
    expect(s.escrowed().VND ?? '0').toBe('0');
  });
  it('bên nhận không đủ tiền ⇒ KHÔNG vế nào chuyển, tiền khoá vẫn nằm trong lệnh chào', () => {
    const s = funded();
    const o = offerTx(0, '999999999999');
    s.applyTransaction(o, ctx());
    const before = s.stateRoot();
    expect(s.applyTransaction(tx('bank-th', 'swap_accept', 0, { offerId: o.hash }), ctx())).toMatch(/không vế nào/);
    expect(s.stateRoot()).toBe(before);
    expect(s.getOffer(o.hash)).toBeDefined();
  });
  it('chỉ đối tác được chỉ định mới chấp nhận được', () => {
    const s = funded();
    const o = offerTx();
    s.applyTransaction(o, ctx());
    expect(s.applyTransaction(tx('bank-sg', 'swap_accept', 0, { offerId: o.hash }), ctx())).toMatch(/đối tác/);
  });
  it('lệnh chào hết hạn thì không chấp nhận được, nhưng huỷ để lấy lại tiền được', () => {
    const s = funded();
    const o = offerTx(0, '130000', T0 + 1000);
    s.applyTransaction(o, ctx());
    expect(s.applyTransaction(tx('bank-th', 'swap_accept', 0, { offerId: o.hash }), ctx(2, T0 + 5000))).toMatch(/hết hạn/);
    expect(s.applyTransaction(tx('bank-vn', 'swap_cancel', 1, { offerId: o.hash }), ctx(2, T0 + 5000))).toBeNull();
    expect(s.getBalance(addr('bank-vn'), 'VND')).toBe('1000000000');
  });
  it('người ngoài cuộc không huỷ được lệnh chào', () => {
    const s = funded();
    const o = offerTx();
    s.applyTransaction(o, ctx());
    expect(s.applyTransaction(tx('bank-sg', 'swap_cancel', 0, { offerId: o.hash }), ctx())).not.toBeNull();
  });
});

describe('Quản trị liên minh: cần ≥ 2/3 validator', () => {
  it('đóng băng tài khoản cần 3/4 phiếu; tài khoản bị đóng băng không gửi/nhận được', () => {
    const s = funded();
    const p = vtx('vn', 'gov_propose', 0, { action: { type: 'set_frozen', address: addr('bank-th'), frozen: true, reason: 'AML' } });
    expect(s.applyTransaction(p, ctx())).toBeNull();
    expect(s.applyTransaction(vtx('th', 'gov_approve', 0, { proposalId: p.hash }), ctx())).toBeNull();
    expect(s.getMember(addr('bank-th'))!.frozen).toBe(false); // 2/4 chưa đủ
    expect(s.applyTransaction(vtx('th', 'gov_approve', 1, { proposalId: p.hash }), ctx())).toMatch(/đã phê duyệt/);
    expect(s.applyTransaction(vtx('sg', 'gov_approve', 0, { proposalId: p.hash }), ctx())).toBeNull();
    expect(s.getMember(addr('bank-th'))!.frozen).toBe(true);
    expect(s.getProposal(p.hash)).toBeUndefined();
    expect(s.applyTransaction(tx('bank-th', 'transfer', 0, { to: addr('bank-vn'), currency: 'THB', amount: '1', paymentId: 'Z', reference: '' }), ctx())).toMatch(/đóng băng/);
    expect(s.applyTransaction(tx('bank-vn', 'transfer', 0, { to: addr('bank-th'), currency: 'VND', amount: '1', paymentId: 'Z', reference: '' }), ctx())).toMatch(/đóng băng/);
  });
  it('ngân hàng không có quyền đề xuất quản trị', () => {
    const s = funded();
    expect(s.applyTransaction(tx('bank-vn', 'gov_propose', 0, { action: { type: 'set_frozen', address: addr('bank-th'), frozen: true, reason: '' } }), ctx())).toMatch(/validator/);
  });
  it('kết nạp thành viên + đồng tiền mới (Philippines, PHP) qua biểu quyết', () => {
    const s = funded();
    const cbPh = generateKeyPair();
    const approveAll = (p: Transaction, nonces: Record<string, number>) => {
      for (const v of ['th', 'sg']) expect(s.applyTransaction(vtx(v, 'gov_approve', nonces[v], { proposalId: p.hash }), ctx())).toBeNull();
    };
    const p1 = vtx('vn', 'gov_propose', 0, { action: { type: 'add_member', member: { address: cbPh.address, id: 'cb-ph', name: 'NHTW Philippines (giả định)', role: 'central_bank', country: 'PH' } } });
    s.applyTransaction(p1, ctx());
    approveAll(p1, { th: 0, sg: 0 });
    const p2 = vtx('vn', 'gov_propose', 1, { action: { type: 'add_currency', currency: { code: 'PHP', name: 'Peso Philippines', decimals: 2, issuer: cbPh.address } } });
    s.applyTransaction(p2, ctx());
    approveAll(p2, { th: 1, sg: 1 });
    expect(s.getCurrency('PHP')!.issuer).toBe(cbPh.address);
    const mint = createTransaction({ chainId: CHAIN_ID, type: 'mint', nonce: 0, payload: { to: cbPh.address, currency: 'PHP', amount: '100', reference: '' } }, cbPh);
    expect(s.applyTransaction(mint, ctx())).toBeNull();
  });
  it('thêm validator thứ 5 ⇒ quorum đổi từ 3 thành 4', () => {
    const s = funded();
    const newNode = generateKeyPair();
    expect(s.govQuorum()).toBe(3);
    const p = vtx('vn', 'gov_propose', 0, { action: { type: 'add_validator', validator: { id: 'ph', name: 'Node Philippines', country: 'PH', publicKey: newNode.publicKey } } });
    s.applyTransaction(p, ctx());
    s.applyTransaction(vtx('th', 'gov_approve', 0, { proposalId: p.hash }), ctx());
    s.applyTransaction(vtx('sg', 'gov_approve', 0, { proposalId: p.hash }), ctx());
    expect(s.getValidators().map((v) => v.id)).toEqual(['my', 'ph', 'sg', 'th', 'vn']);
    expect(s.govQuorum()).toBe(4);
  });
  it('bỏ một validator: node đó mất quyền quản trị, quorum tính lại theo N mới', () => {
    const s = funded();
    const p = vtx('vn', 'gov_propose', 0, { action: { type: 'remove_validator', id: 'my' } });
    s.applyTransaction(p, ctx());
    s.applyTransaction(vtx('th', 'gov_approve', 0, { proposalId: p.hash }), ctx());
    s.applyTransaction(vtx('sg', 'gov_approve', 0, { proposalId: p.hash }), ctx());
    expect(s.getValidators().map((v) => v.id)).toEqual(['sg', 'th', 'vn']);
    expect(s.govQuorum()).toBe(3); // N=3 ⇒ cần cả 3, không còn chịu được node lỗi nào
    expect(s.applyTransaction(vtx('my', 'gov_propose', 0, { action: { type: 'remove_validator', id: 'vn' } }), ctx())).toMatch(/validator/);
  });
});

describe('Mempool: hàng chờ mô phỏng trạng thái chờ', () => {
  function makePool(s = funded()) {
    return new Mempool({ chainId: CHAIN_ID, state: () => s, nextContext: () => ctx(3) });
  }
  it('nhận chuỗi giao dịch nối tiếp nonce 0,1,2 và cấp nonce kế tiếp đúng', () => {
    const pool = makePool();
    for (let n = 0; n < 3; n++)
      expect(pool.add(tx('bank-vn', 'transfer', n, { to: addr('bank-th'), currency: 'VND', amount: '1', paymentId: `P${n}`, reference: '' }))).toBeNull();
    expect(pool.nextNonce(addr('bank-vn'))).toBe(3);
  });
  it('lỗi cũ "xếp sai thứ tự nonce" không còn: reap luôn trả về tiền tố áp dụng được', () => {
    const s = funded();
    const pool = makePool(s);
    const a = tx('bank-vn', 'transfer', 0, { to: addr('bank-th'), currency: 'VND', amount: '1', paymentId: 'A', reference: '' });
    const b = tx('bank-vn', 'transfer', 1, { to: addr('bank-th'), currency: 'VND', amount: '1', paymentId: 'B', reference: '' });
    const c = tx('bank-th', 'transfer', 0, { to: addr('bank-vn'), currency: 'THB', amount: '1', paymentId: 'C', reference: '' });
    pool.add(a);
    pool.add(c);
    pool.add(b);
    for (let k = 1; k <= 3; k++) expect(s.clone().applyTransactions(pool.reap(k), ctx(3)), `reap(${k})`).toBeNull();
  });
  it('từ chối ngay: nonce nhảy cóc, chi vượt số dư khi cộng dồn giao dịch đang chờ, trùng lặp', () => {
    const pool = makePool();
    const big = (n: number) => tx('bank-vn', 'transfer', n, { to: addr('bank-th'), currency: 'VND', amount: '600000000', paymentId: `B${n}`, reference: '' });
    const first = big(0);
    expect(pool.add(first)).toBeNull();
    expect(pool.add(first)).toMatch(/đã có|đã nằm/);
    expect(pool.add(big(1))).toMatch(/không đủ/); // 600tr + 600tr > 1 tỷ
    expect(pool.add(tx('bank-vn', 'transfer', 7, { to: addr('bank-th'), currency: 'VND', amount: '1', paymentId: 'N', reference: '' }))).toMatch(/nonce/i);
  });
  it('sau khi block chốt: bỏ giao dịch đã vào block, giao dịch không còn hợp lệ bị loại kèm lý do', () => {
    const s = funded();
    const pool = makePool(s);
    const a = tx('bank-vn', 'transfer', 0, { to: addr('bank-th'), currency: 'VND', amount: '1', paymentId: 'A', reference: '' });
    const b = tx('bank-vn', 'transfer', 1, { to: addr('bank-th'), currency: 'VND', amount: '1', paymentId: 'B', reference: '' });
    pool.add(a);
    pool.add(b);
    // Một node khác chốt giao dịch nonce 0 KHÁC (cùng người gửi) ⇒ a và b đều thành sai nonce
    const other = tx('bank-vn', 'transfer', 0, { to: addr('bank-th'), currency: 'VND', amount: '999999999', paymentId: 'O', reference: '' });
    s.applyTransaction(other, ctx());
    pool.update([other]);
    expect(pool.size()).toBe(1); // b (nonce 1) vẫn hợp lệ
    expect(pool.rejection(a.hash)?.reason).toMatch(/nonce/i);
    expect(pool.add(tx('bank-vn', 'transfer', 2, { to: addr('bank-th'), currency: 'VND', amount: '5', paymentId: 'C', reference: '' }))).toMatch(/không đủ/);
  });
});

describe('Ví mã hoá (keystore)', () => {
  it('mã hoá bằng mật khẩu, giải mã lại đúng khoá; sai mật khẩu báo lỗi', () => {
    const kp = KEYS.wallets['bank-vn'];
    const file = encryptKey(kp, 'mat-khau-dai', 'bank-vn', 1000);
    expect(JSON.stringify(file)).not.toContain(kp.privateKey);
    expect(decryptKey(file, 'mat-khau-dai').privateKey).toBe(kp.privateKey);
    expect(() => decryptKey(file, 'sai-mat-khau')).toThrow(/mật khẩu/i);
  });
  it('file khoá được ghi với quyền 0600', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ks-'));
    const path = join(dir, 'w.json');
    saveKeyFile(path, encryptKey(KEYS.wallets['cb-vn'], 'mat-khau-dai', 'cb-vn', 1000));
    if (process.platform !== 'win32') expect(statSync(path).mode & 0o777).toBe(0o600);
    expect(loadKeyPair(path, 'mat-khau-dai').address).toBe(addr('cb-vn'));
    expect(JSON.parse(readFileSync(path, 'utf8')).crypto.kdf).toBe('pbkdf2-sha256');
  });
});
