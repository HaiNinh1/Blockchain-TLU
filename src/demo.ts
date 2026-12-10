/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 4 · MẠNG]  demo.ts — DEMO TƯỜNG THUẬT — chạy cả 4 node trong MỘT tiến trình, in ra từng bước
   ───────────────────────────────────────────────────────────────────────────
   Chạy:   npm run demo

   Mục đích: xem toàn bộ luồng chạy một mạch, không cần mở 4 cửa sổ terminal,
   không cần HTTP. Đây là cách nhanh nhất để hiểu hệ thống làm gì.

   4 màn:
     Màn 1 — một giao dịch đi từ lúc gửi tới lúc vào chuỗi
     Màn 2 — soi kỹ bằng chứng đồng thuận đính kèm block
     Màn 3 — tắt leader, xem mạng tự đổi leader (view change)
     Màn 4 — thử sửa trộm dữ liệu, xem hệ thống phát hiện thế nào
   ═══════════════════════════════════════════════════════════════════════════ */
import { Blockchain } from './core/blockchain.js';
import { ConsensusEngine } from './consensus/engine.js';
import { ValidatorSet } from './consensus/validatorSet.js';
import { Mempool } from './wallet/mempool.js';
import { WorldState } from './wallet/state.js';
import { createTransaction } from './wallet/transaction.js';
import { GENESIS_BALANCES, GENESIS_TIMESTAMP, VALIDATORS, VALIDATOR_SECRETS, walletOf } from './config/genesis.js';
import type { P2PMessage } from './types.js';

const nghi = (ms: number) => new Promise((r) => setTimeout(r, ms));
const line = (ch = '─') => console.log(ch.repeat(78));

function tieuDe(so: number, ten: string) {
  console.log('');
  line('═');
  console.log(`  MÀN ${so} — ${ten}`);
  line('═');
}

/* ─────────────────────────────────────────────────────────────────────────
   Dựng 4 node trong bộ nhớ. Thay vì gửi HTTP, hàm broadcast gọi thẳng sang
   các node khác — logic đồng thuận hoàn toàn giống bản chạy thật.
   ───────────────────────────────────────────────────────────────────────── */
function taoMang(nodeDangChay: string[]) {
  const validators = new ValidatorSet(VALIDATORS);

  const nodes = VALIDATOR_SECRETS.filter((v) => nodeDangChay.includes(v.id)).map((self) => {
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
      broadcast: (msg) => guiToiMoiNguoi(self.id, msg),
      // Chỉ in log của v1 và v2 cho đỡ rối; đủ để thấy "leader nói gì, người
      // bỏ phiếu nói gì" mà không lặp lại 4 lần giống nhau.
      log: (event, moTa) => {
        if (self.id === 'v1' || self.id === 'v2') console.log(`   [${self.id}] ${event.padEnd(16)} ${moTa}`);
      },
      config: { proposeDelayMs: 200, roundTimeoutMs: 2000, maxTxPerBlock: 10, allowEmptyBlocks: false },
    });
    return node;
  });

  function guiToiMoiNguoi(tuAi: string, message: P2PMessage) {
    for (const node of nodes) {
      if (node.self.id === tuAi) continue;
      setTimeout(() => {
        if (message.type === 'proposal') node.engine.handleProposal(message.payload);
        else if (message.type === 'vote') node.engine.handleVote(message.payload);
        else if (message.type === 'tx') {
          node.mempool.add(message.payload);
          node.engine.notifyNewTransaction();
        }
      }, 5); // giả lập độ trễ mạng 5ms
    }
  }

  return {
    nodes,
    validators,
    batDau: () => nodes.forEach((n) => n.engine.start()),
    dung: () => nodes.forEach((n) => n.engine.stop()),
    /** Người dùng gửi một giao dịch: ký tại "máy" rồi đưa cho mọi node */
    guiGiaoDich(tu: string, den: string, soTien: number, nonce: number) {
      const vi = walletOf(tu);
      const tx = createTransaction({ privateKey: vi.privateKey, to: walletOf(den).address, amount: soTien, fee: 1, nonce });
      for (const node of nodes) node.mempool.add(tx);
      for (const node of nodes) node.engine.notifyNewTransaction();
      return tx;
    },
  };
}

async function main() {
  console.log('');
  line('═');
  console.log('  BLOCKCHAIN MINI — ĐỒNG THUẬN BẰNG BỎ PHIẾU (bản demo tường thuật)');
  line('═');
  const validators = new ValidatorSet(VALIDATORS);
  console.log(`  Số validator N = ${validators.size}`);
  console.log(`  Chịu được tối đa f = ${validators.faultTolerance} node hỏng   (công thức N = 3f + 1)`);
  console.log(`  Ngưỡng thông qua quorum = ${validators.quorum}/${validators.size} phiếu   (công thức ⌊2N/3⌋ + 1)`);

  /* ═══════════════════ MÀN 1 ═══════════════════ */
  tieuDe(1, 'MỘT GIAO DỊCH ĐI TỪ VÍ VÀO CHUỖI KHỐI');
  const mang = taoMang(['v1', 'v2', 'v3', 'v4']);
  mang.batDau();

  const alice = walletOf('alice').address;
  const bob = walletOf('bob').address;
  console.log(`\n① Alice (${alice.slice(0, 10)}…) ký giao dịch gửi 100 cho Bob (${bob.slice(0, 10)}…), phí 1`);
  console.log('   → Chữ ký được tạo bằng khoá riêng của Alice, ngay tại máy Alice.');
  const tx = mang.guiGiaoDich('alice', 'bob', 100, 0);
  console.log(`   → Mã giao dịch: ${tx.hash.slice(0, 16)}…`);
  console.log(`\n② Giao dịch vào phòng chờ (mempool) của cả 4 node. Bắt đầu quy trình bỏ phiếu:\n`);

  await nghi(1500);
  const n1 = mang.nodes[0];
  console.log(`\n③ Kết quả: chuỗi cao ${n1.chain.height} block.`);
  console.log(`   Số dư Alice: 1000 → ${n1.state.getBalance(alice)}  (trừ 100 tiền chuyển + 1 tiền phí)`);
  console.log(`   Số dư Bob  : 1000 → ${n1.state.getBalance(bob)}`);
  const leaderBlock1 = n1.chain.getBlock(1)!.header.proposer;
  const viLeader = validators.get(leaderBlock1)!.address;
  console.log(`   Ví của ${leaderBlock1} (leader tạo block): +${n1.state.getBalance(viLeader)} tiền phí`);

  console.log(`\n   4 node có cùng một chuỗi không? ${new Set(mang.nodes.map((n) => n.chain.latestHash)).size === 1 ? 'CÓ ✔ (cùng hash, không phân nhánh)' : 'KHÔNG ✘'}`);

  /* ═══════════════════ MÀN 2 ═══════════════════ */
  tieuDe(2, 'SOI BẰNG CHỨNG ĐỒNG THUẬN ĐÍNH KÈM BLOCK');
  const block1 = n1.chain.getBlock(1)!;
  console.log(`  Block #${block1.header.height}`);
  console.log(`    hash        : ${block1.hash}`);
  console.log(`    prevHash    : ${block1.header.prevHash}   ← trỏ về block genesis`);
  console.log(`    merkleRoot  : ${block1.header.merkleRoot}   ← đại diện ${block1.transactions.length} giao dịch`);
  console.log(`    leader      : ${block1.header.proposer}   (vòng ${block1.header.round})`);
  console.log(`\n    BẰNG CHỨNG ĐỒNG THUẬN — ${block1.commitVotes.length} phiếu precommit:`);
  for (const phieu of block1.commitVotes) {
    console.log(`      • ${phieu.validatorId} ký lên block ${phieu.blockHash.slice(0, 16)}…  chữ ký ${phieu.signature.slice(0, 24)}…`);
  }
  console.log(`\n    → Đủ ${block1.commitVotes.length}/${validators.size} ≥ quorum ${validators.quorum}. Bất kỳ ai cũng tự kiểm tra lại được`);
  console.log(`      bằng khoá công khai của 4 validator — KHÔNG CẦN TIN AI CẢ.`);

  const ketQua = n1.chain.verifyChain();
  console.log(`\n    Duyệt lại cả chuỗi từ đầu: ${ketQua.valid ? '✔ HỢP LỆ' : '✘ ' + ketQua.error}`);
  mang.dung();

  /* ═══════════════════ MÀN 3 ═══════════════════ */
  tieuDe(3, 'TẮT LEADER — MẠNG TỰ ĐỔI NGƯỜI (VIEW CHANGE)');
  console.log(`  Leader của block #1 theo công thức (height + round) % N là: ${validators.leaderFor(1, 0).id}`);
  console.log(`  → Ta chỉ khởi động 3 node, CỐ TÌNH tắt ${validators.leaderFor(1, 0).id}.`);
  console.log(`  → Dự đoán: hết 2000ms không ai đề xuất, mạng chuyển sang leader vòng 1 = ${validators.leaderFor(1, 1).id}\n`);

  const nodeConLai = VALIDATOR_SECRETS.map((v) => v.id).filter((id) => id !== validators.leaderFor(1, 0).id);
  const mang2 = taoMang(nodeConLai);
  mang2.batDau();
  mang2.guiGiaoDich('carol', 'dave', 30, 0);
  await nghi(3500);

  const n2 = mang2.nodes[0];
  const blockMoi = n2.chain.getBlock(1);
  if (blockMoi) {
    console.log(`\n   ✔ Vẫn tạo được block #1: leader ${blockMoi.header.proposer}, ở VÒNG ${blockMoi.header.round} (không phải vòng 0)`);
    console.log(`     Số lần đổi leader đã xảy ra: ${n2.engine.stats.viewChanges}`);
    console.log(`     → Mất 1 trong 4 node, mạng vẫn hoạt động bình thường. Đây là chịu lỗi Byzantine.`);
  }
  mang2.dung();

  /* ═══════════════════ MÀN 4 ═══════════════════ */
  tieuDe(4, 'THỬ SỬA TRỘM DỮ LIỆU — HỆ THỐNG PHÁT HIỆN THẾ NÀO');

  const { validateTransaction, hashTransaction } = await import('./wallet/transaction.js');
  const { validateBlockStructure } = await import('./core/block.js');

  console.log('  Thử 1 — Kẻ xấu sửa số tiền trong giao dịch đã ký của Alice (100 → 999999):');
  const txGia = { ...tx, amount: 999999 };
  console.log(`     Lớp 1 (mã định danh): ✘ ${validateTransaction(txGia)}`);
  console.log('     Kẻ xấu khôn hơn: tính lại luôn hash cho khớp nội dung mới...');
  const txGiaTinhVi = { ...txGia, hash: hashTransaction(txGia) };
  console.log(`     Lớp 2 (chữ ký số) : ✘ ${validateTransaction(txGiaTinhVi)}`);
  console.log('     → Muốn qua được lớp 2 phải có khoá riêng của Alice. Bế tắc.\n');

  console.log('  Thử 2 — Kẻ xấu sửa một giao dịch ĐÃ NẰM TRONG block #1 đã được bỏ phiếu:');
  const blockBiSua = structuredClone(n1.chain.getBlock(1)!);
  blockBiSua.transactions[0].amount = 999999;
  console.log(`     Nhìn bề ngoài block có vẻ nguyên vẹn? ${validateBlockStructure(blockBiSua) ?? 'CÓ (vì merkleRoot tính từ mã giao dịch, mà mã chưa đổi)'}`);
  // Đây đúng là đường mà node thật đi: điều kiện ⑤ trong Blockchain.validateCandidate
  console.log(`     Nhưng khi node áp dụng giao dịch lên sổ số dư: ✘ ${n1.state.clone().applyBlock(blockBiSua)}`);
  console.log('     Kẻ xấu sửa luôn mã giao dịch cho khớp...');
  blockBiSua.transactions[0].hash = hashTransaction(blockBiSua.transactions[0]);
  console.log(`     → Lúc này Merkle root vỡ: ✘ ${validateBlockStructure(blockBiSua)}`);
  console.log('     → Muốn vá tiếp phải sửa merkleRoot, mà sửa merkleRoot thì block hash đổi,');
  console.log('       mà block hash đổi thì 3 chữ ký validator vô hiệu. Không có đường thoát.\n');

  console.log('  Thử 3 — Kẻ xấu tự tạo block rồi tự nhét vào chuỗi (không xin phiếu ai):');
  const { createBlock } = await import('./core/block.js');
  const blockMa = createBlock({
    height: n1.chain.nextHeight,
    prevHash: n1.chain.latestHash,
    transactions: [],
    proposer: validators.leaderFor(n1.chain.nextHeight, 0).id,
    round: 0,
  });
  console.log(`     Kết quả kiểm tra: ✘ ${n1.chain.addBlock(blockMa)}`);
  console.log('     → Không có ≥ 2/3 chữ ký validator thì không node nào nhận block.\n');

  console.log('  Thử 4 — Người ngoài (không phải validator) bỏ phiếu:');
  const { createVote, verifyVote } = await import('./consensus/vote.js');
  const { keyPairFromPassphrase } = await import('./wallet/keys.js');
  const keXau = keyPairFromPassphrase('ke-tan-cong');
  const phieuGia = createVote({
    type: 'precommit', height: 1, round: 0, blockHash: block1.hash,
    validatorId: 'v9', publicKey: keXau.publicKey, privateKey: keXau.privateKey,
  });
  console.log(`     Kết quả kiểm tra: ✘ ${verifyVote(phieuGia, validators)}`);

  console.log('  Thử 5 — Kẻ xấu mạo danh v1 (ghi validatorId "v1" nhưng ký bằng khoá của mình):');
  const phieuMaoDanh = createVote({
    type: 'precommit', height: 1, round: 0, blockHash: block1.hash,
    validatorId: 'v1', publicKey: keXau.publicKey, privateKey: keXau.privateKey,
  });
  console.log(`     Kết quả kiểm tra: ✘ ${verifyVote(phieuMaoDanh, validators)}`);

  console.log('');
  line('═');
  console.log('  HẾT DEMO. Muốn xem mạng thật chạy trên 4 tiến trình:  npm run start:all');
  line('═');
  console.log('');
  process.exit(0);
}

main();
