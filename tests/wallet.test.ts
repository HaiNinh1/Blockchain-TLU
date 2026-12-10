/** [THÀNH VIÊN 2] Kiểm thử: chữ ký số, giao dịch, sổ số dư, phòng chờ giao dịch, cấu hình genesis */
import { describe, expect, it } from 'vitest';
import { generateKeyPair, keyPairFromPassphrase, signMessage, verifySignature } from '../src/wallet/keys.js';
import { createTransaction, validateTransaction } from '../src/wallet/transaction.js';
import { WorldState } from '../src/wallet/state.js';
import { Mempool } from '../src/wallet/mempool.js';
import { DEMO_ACCOUNTS, GENESIS_BALANCES, VALIDATORS, walletOf } from '../src/config/genesis.js';

const alice = keyPairFromPassphrase('alice');
const bob = keyPairFromPassphrase('bob');

describe('Chữ ký số Ed25519', () => {
  it('sinh khoá từ mật khẩu luôn ra cùng một địa chỉ', () => {
    expect(keyPairFromPassphrase('alice').address).toBe(alice.address);
  });
  it('ký rồi xác minh thì hợp lệ', () => {
    const sig = signMessage('xin chao', alice.privateKey);
    expect(verifySignature('xin chao', sig, alice.publicKey)).toBe(true);
  });
  it('sửa nội dung thì chữ ký lập tức vô hiệu', () => {
    const sig = signMessage('chuyen 10', alice.privateKey);
    expect(verifySignature('chuyen 1000', sig, alice.publicKey)).toBe(false);
  });
  it('không thể dùng khoá công khai của người khác để xác minh', () => {
    const sig = signMessage('xin chao', alice.privateKey);
    expect(verifySignature('xin chao', sig, bob.publicKey)).toBe(false);
  });
  it('khoá sinh ngẫu nhiên cũng hoạt động bình thường', () => {
    const kp = generateKeyPair();
    expect(verifySignature('m', signMessage('m', kp.privateKey), kp.publicKey)).toBe(true);
  });
});

describe('Giao dịch', () => {
  const tx = createTransaction({ privateKey: alice.privateKey, to: bob.address, amount: 100, fee: 1, nonce: 0 });

  it('giao dịch vừa tạo là hợp lệ', () => expect(validateTransaction(tx)).toBeNull());

  it('phát hiện bị sửa số tiền (tấn công giả mạo)', () => {
    const gia = { ...tx, amount: 999999 };
    expect(validateTransaction(gia)).toBeTruthy();
  });

  it('phát hiện mạo danh người gửi', () => {
    const gia = { ...tx, from: bob.address };
    expect(validateTransaction(gia)).toContain('không khớp khoá công khai');
  });

  it('từ chối số tiền âm', () => {
    const gia = { ...tx, amount: -5 };
    expect(validateTransaction(gia)).toContain('Số tiền');
  });
});

describe('Sổ số dư (World State)', () => {
  it('chuyển tiền: trừ đúng người gửi, cộng đúng người nhận, phí về ví validator', () => {
    const state = new WorldState({ [alice.address]: 1000 });
    const tx = createTransaction({ privateKey: alice.privateKey, to: bob.address, amount: 100, fee: 5, nonce: 0 });
    expect(state.applyTransaction(tx, '0xvalidator')).toBeNull();
    expect(state.getBalance(alice.address)).toBe(895);
    expect(state.getBalance(bob.address)).toBe(100);
    expect(state.getBalance('0xvalidator')).toBe(5);
    expect(state.getNextNonce(alice.address)).toBe(1);
  });

  it('không cho tiêu quá số dư', () => {
    const state = new WorldState({ [alice.address]: 10 });
    const tx = createTransaction({ privateKey: alice.privateKey, to: bob.address, amount: 100, fee: 0, nonce: 0 });
    expect(state.applyTransaction(tx)).toContain('Số dư không đủ');
  });

  it('chặn tấn công phát lại (gửi lại đúng một giao dịch cũ)', () => {
    const state = new WorldState({ [alice.address]: 1000 });
    const tx = createTransaction({ privateKey: alice.privateKey, to: bob.address, amount: 10, fee: 0, nonce: 0 });
    expect(state.applyTransaction(tx)).toBeNull();
    expect(state.applyTransaction(tx)).toContain('Nonce sai');
  });
});

describe('Mempool (phòng chờ giao dịch)', () => {
  it('nhận giao dịch hợp lệ, từ chối trùng lặp và sai nonce', () => {
    const state = new WorldState({ [alice.address]: 1000 });
    const pool = new Mempool(state);
    const tx0 = createTransaction({ privateKey: alice.privateKey, to: bob.address, amount: 10, fee: 1, nonce: 0 });
    expect(pool.add(tx0)).toBeNull();
    expect(pool.add(tx0)).toContain('đã tồn tại');
    const txSai = createTransaction({ privateKey: alice.privateKey, to: bob.address, amount: 10, fee: 1, nonce: 7 });
    expect(pool.add(txSai)).toContain('Nonce sai');
    const tx1 = createTransaction({ privateKey: alice.privateKey, to: bob.address, amount: 10, fee: 1, nonce: 1 });
    expect(pool.add(tx1)).toBeNull();
    expect(pool.size()).toBe(2);
  });

  it('không cho tiêu vượt số dư khi cộng cả giao dịch đang chờ', () => {
    const state = new WorldState({ [alice.address]: 100 });
    const pool = new Mempool(state);
    expect(pool.add(createTransaction({ privateKey: alice.privateKey, to: bob.address, amount: 60, fee: 0, nonce: 0 }))).toBeNull();
    expect(pool.add(createTransaction({ privateKey: alice.privateKey, to: bob.address, amount: 60, fee: 0, nonce: 1 }))).toContain('Số dư không đủ');
  });
});

describe('Cấu hình genesis (ví demo & validator)', () => {
  it('mỗi ví demo có sẵn 1000 đồng', () => {
    for (const ten of DEMO_ACCOUNTS) expect(GENESIS_BALANCES[walletOf(ten).address]).toBe(1000);
  });
  it('4 validator có 4 địa chỉ khác nhau', () => {
    expect(new Set(VALIDATORS.map((v) => v.address)).size).toBe(4);
  });
  it('thông tin công khai của validator KHÔNG chứa khoá riêng', () => {
    for (const v of VALIDATORS) expect('privateKey' in v).toBe(false);
  });
});
