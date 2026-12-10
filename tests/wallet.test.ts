/**
 * [THÀNH VIÊN 2 — NGUYỄN HẢI NINH] Bộ kiểm thử đơn vị (17 test) cho tầng Ví & Giao dịch:
 *   1. `wallet/keys.ts`        (5 test): sinh khoá, ký & xác minh Ed25519
 *   2. `wallet/transaction.ts` (4 test): tạo giao dịch & chặn giả mạo/mạo danh/số tiền âm
 *   3. `wallet/state.ts`       (3 test): trừ-cộng tiền, trả phí leader, chặn tiêu quá & replay attack
 *   4. `wallet/mempool.ts`     (2 test): chặn trùng lặp, sai nonce, tiêu vượt số dư khi tính cả tx đang chờ
 *   5. `config/genesis.ts`     (3 test): số dư khởi tạo 1000, 4 validator khác ví, không lộ privateKey
 * Chạy riêng bộ test này: `npx vitest run tests/wallet.test.ts` hoặc chạy cả nhóm: `npm test`
 */
import { describe, expect, it } from 'vitest';
import { generateKeyPair, keyPairFromPassphrase, signMessage, verifySignature } from '../src/wallet/keys.js';
import { createTransaction, validateTransaction } from '../src/wallet/transaction.js';
import { WorldState } from '../src/wallet/state.js';
import { Mempool } from '../src/wallet/mempool.js';
import { DEMO_ACCOUNTS, GENESIS_BALANCES, VALIDATORS, walletOf } from '../src/config/genesis.js';

// Tạo sẵn 2 ví thử nghiệm cục bộ (chỉ dùng trong file test này)
const alice = keyPairFromPassphrase('alice');
const bob = keyPairFromPassphrase('bob');

/* ── NHÓM 1: KIỂM THỬ MẬT MÃ ED25519 (`keys.ts`) ─────────────────────────── */
describe('Chữ ký số Ed25519', () => {
  // Đảm bảo tính tất định: cùng passphrase → luôn ra cùng địa chỉ ví (để 4 thành viên khớp nhau)
  it('sinh khoá từ mật khẩu luôn ra cùng một địa chỉ', () => {
    expect(keyPairFromPassphrase('alice').address).toBe(alice.address);
  });
  // Trường hợp chuẩn: Alice ký bằng privateKey → xác minh bằng publicKey của Alice ra true
  it('ký rồi xác minh thì hợp lệ', () => {
    const sig = signMessage('xin chao', alice.privateKey);
    expect(verifySignature('xin chao', sig, alice.publicKey)).toBe(true);
  });
  // Chống sửa dữ liệu: chỉ đổi '10' thành '1000' → chữ ký lập tức bị bác (false)
  it('sửa nội dung thì chữ ký lập tức vô hiệu', () => {
    const sig = signMessage('chuyen 10', alice.privateKey);
    expect(verifySignature('chuyen 1000', sig, alice.publicKey)).toBe(false);
  });
  // Chống dùng sai khoá: chữ ký của Alice đem kiểm bằng publicKey của Bob → false
  it('không thể dùng khoá công khai của người khác để xác minh', () => {
    const sig = signMessage('xin chao', alice.privateKey);
    expect(verifySignature('xin chao', sig, bob.publicKey)).toBe(false);
  });
  // Kiểm tra hàm sinh khoá ngẫu nhiên thật (`generateKeyPair`) cũng ký & xác minh chuẩn
  it('khoá sinh ngẫu nhiên cũng hoạt động bình thường', () => {
    const kp = generateKeyPair();
    expect(verifySignature('m', signMessage('m', kp.privateKey), kp.publicKey)).toBe(true);
  });
});

/* ── NHÓM 2: KIỂM THỬ GIAO DỊCH (`transaction.ts`) ───────────────────────── */
describe('Giao dịch', () => {
  const tx = createTransaction({ privateKey: alice.privateKey, to: bob.address, amount: 100, fee: 1, nonce: 0 });

  // Quy ước: validateTransaction trả `null` nghĩa là KHÔNG có lỗi (hợp lệ)
  it('giao dịch vừa tạo là hợp lệ', () => expect(validateTransaction(tx)).toBeNull());

  // Giả lập kẻ xấu chặn gói tin đổi amount → hash & chữ ký không còn khớp
  it('phát hiện bị sửa số tiền (tấn công giả mạo)', () => {
    const gia = { ...tx, amount: 999999 };
    expect(validateTransaction(gia)).toBeTruthy();
  });

  // Giả lập kẻ xấu sửa trường `from` thành ví Bob nhưng publicKey vẫn là của Alice → lớp ⑤ chặn ngay
  it('phát hiện mạo danh người gửi', () => {
    const gia = { ...tx, from: bob.address };
    expect(validateTransaction(gia)).toContain('không khớp khoá công khai');
  });

  // Giả lập trò chuyển số tiền âm (-5) để gian lận → lớp ① chặn ngay
  it('từ chối số tiền âm', () => {
    const gia = { ...tx, amount: -5 };
    expect(validateTransaction(gia)).toContain('Số tiền');
  });
});

/* ── NHÓM 3: KIỂM THỬ SỔ SỐ DƯ (`state.ts`) ──────────────────────────────── */
describe('Sổ số dư (World State)', () => {
  // Kiểm tra đủ 4 hệ quả sau 1 giao dịch thành công:
  // Alice: 1000 - (100 + 5) = 895, nonce tăng 0 → 1; Bob: +100; Validator nhận phí: +5
  it('chuyển tiền: trừ đúng người gửi, cộng đúng người nhận, phí về ví validator', () => {
    const state = new WorldState({ [alice.address]: 1000 });
    const tx = createTransaction({ privateKey: alice.privateKey, to: bob.address, amount: 100, fee: 5, nonce: 0 });
    expect(state.applyTransaction(tx, '0xvalidator')).toBeNull();
    expect(state.getBalance(alice.address)).toBe(895);
    expect(state.getBalance(bob.address)).toBe(100);
    expect(state.getBalance('0xvalidator')).toBe(5);
    expect(state.getNextNonce(alice.address)).toBe(1);
  });

  // Alice chỉ có 10 đồng mà đòi chuyển 100 → bị chặn ở lớp ③ của `applyTransaction`
  it('không cho tiêu quá số dư', () => {
    const state = new WorldState({ [alice.address]: 10 });
    const tx = createTransaction({ privateKey: alice.privateKey, to: bob.address, amount: 100, fee: 0, nonce: 0 });
    expect(state.applyTransaction(tx)).toContain('Số dư không đủ');
  });

  // Replay Attack: áp dụng cùng 1 giao dịch `tx` (nonce=0) lần 1 thành công (nonce tăng lên 1),
  // gửi lại y hệt `tx` lần 2 → chữ ký vẫn đúng nhưng bị chặn vì cần nonce=1 mà nhận nonce=0!
  it('chặn tấn công phát lại (gửi lại đúng một giao dịch cũ)', () => {
    const state = new WorldState({ [alice.address]: 1000 });
    const tx = createTransaction({ privateKey: alice.privateKey, to: bob.address, amount: 10, fee: 0, nonce: 0 });
    expect(state.applyTransaction(tx)).toBeNull();
    expect(state.applyTransaction(tx)).toContain('Nonce sai');
  });
});

/* ── NHÓM 4: KIỂM THỬ PHÒNG CHỜ (`mempool.ts`) ───────────────────────────── */
describe('Mempool (phòng chờ giao dịch)', () => {
  // Kiểm tra cùng lúc 4 hành vi: nhận tx0 (nonce 0) → chặn gửi trùng tx0 →
  // chặn nhảy cóc nonce 7 → nhận tx1 nối tiếp (nonce 1) → tổng size = 2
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

  // Chống Double-Spend trong mempool: có 100 đồng, tx0 đặt cọc 60 đồng rồi
  // → tx1 đòi 60 đồng nữa (dù tx0 chưa vào block) vẫn bị chặn vì 100 - 60 = 40 < 60!
  it('không cho tiêu vượt số dư khi cộng cả giao dịch đang chờ', () => {
    const state = new WorldState({ [alice.address]: 100 });
    const pool = new Mempool(state);
    expect(pool.add(createTransaction({ privateKey: alice.privateKey, to: bob.address, amount: 60, fee: 0, nonce: 0 }))).toBeNull();
    expect(pool.add(createTransaction({ privateKey: alice.privateKey, to: bob.address, amount: 60, fee: 0, nonce: 1 }))).toContain('Số dư không đủ');
  });
});

/* ── NHÓM 5: KIỂM THỬ CẤU HÌNH GENESIS (`genesis.ts`) ────────────────────── */
describe('Cấu hình genesis (ví demo & validator)', () => {
  // Đảm bảo alice, bob, carol, dave mỗi người đều khởi đầu với 1000 đồng
  it('mỗi ví demo có sẵn 1000 đồng', () => {
    for (const ten of DEMO_ACCOUNTS) expect(GENESIS_BALANCES[walletOf(ten).address]).toBe(1000);
  });
  // Đảm bảo 4 validator có 4 địa chỉ riêng biệt (Set tự lọc trùng → size phải bằng 4)
  it('4 validator có 4 địa chỉ khác nhau', () => {
    expect(new Set(VALIDATORS.map((v) => v.address)).size).toBe(4);
  });
  // Đảm bảo mảng `VALIDATORS` công khai đã lọc sạch `privateKey`, không làm lộ khoá riêng ra ngoài
  it('thông tin công khai của validator KHÔNG chứa khoá riêng', () => {
    for (const v of VALIDATORS) expect('privateKey' in v).toBe(false);
  });
});
