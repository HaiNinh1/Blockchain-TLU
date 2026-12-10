/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 4 · MẠNG]  api.ts — REST API của một node
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Mở cổng HTTP để người dùng gửi giao dịch và quan sát,
                       đồng thời làm hòm thư nhận bản tin từ các node khác.
   • Ai gọi file này?  src/main.ts
   • File này gọi ai?  network/node.ts (mọi việc thật đều do node xử lý)

   Hai nhóm địa chỉ:
     • /p2p/*        → dành cho NODE nói chuyện với nhau (máy đọc)
     • còn lại       → dành cho NGƯỜI DÙNG / CLI / trình duyệt (người đọc)
   ═══════════════════════════════════════════════════════════════════════════ */
import express from 'express';
import type { Server } from 'node:http';
import type { BlockchainNode } from './node.js';
import type { Transaction } from '../types.js';

export function createApi(node: BlockchainNode) {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  /* ─────────────────────── NHÓM 1: DÀNH CHO NGƯỜI DÙNG ─────────────────── */
  app.get('/', (_req, res) => {
    res.json({
      validator: node.self.id,
      ten: node.self.name,
      diaChi: node.self.address,
      endpoints: ['/status', '/chain', '/blocks/:height', '/mempool', '/consensus', '/validators', '/balances', '/balance/:address', '/verify', '/tx (POST)', '/demo/tamper/:height (POST)'],
    });
  });

  app.get('/status', (_req, res) => {
    const consensus = node.engine.getState();
    res.json({
      validator: node.self.id,
      height: node.chain.height,
      latestHash: node.chain.latestHash,
      mempool: node.mempool.size(),
      tongGiaoDich: node.chain.totalTransactions,
      dongThuan: { round: consensus.round, phase: consensus.phase, leader: consensus.leader },
      peerMatKetNoi: [...node.network.unreachable],
      uptimeGiay: Math.round((Date.now() - node.startedAt) / 1000),
    });
  });

  app.get('/chain', (_req, res) => {
    res.json({
      height: node.chain.height,
      soBlock: node.chain.height + 1,
      blocks: node.chain.getBlocks().map((b) => ({
        height: b.header.height,
        hash: b.hash,
        prevHash: b.header.prevHash,
        merkleRoot: b.header.merkleRoot,
        proposer: b.header.proposer,
        round: b.header.round,
        timestamp: b.header.timestamp,
        soGiaoDich: b.transactions.length,
        soPhieuCommit: b.commitVotes.length,
      })),
    });
  });

  app.get('/blocks/:height', (req, res) => {
    const block = node.chain.getBlock(Number(req.params.height));
    if (!block) return res.status(404).json({ error: 'Khong tim thay block' });
    res.json(block);
  });

  app.get('/mempool', (_req, res) => {
    res.json({ soLuong: node.mempool.size(), giaoDich: node.mempool.list() });
  });

  app.get('/consensus', (_req, res) => res.json(node.engine.getState()));

  app.get('/validators', (_req, res) => {
    res.json({
      soLuong: node.validators.size,
      quorum: node.validators.quorum,
      chiuLoiToiDa: node.validators.faultTolerance,
      leaderHienTai: node.validators.leaderFor(node.engine.height, node.engine.round).id,
      danhSach: node.validators.validators,
    });
  });

  app.get('/balances', (_req, res) => res.json(node.state.snapshot()));

  app.get('/balance/:address', (req, res) => {
    const account = node.state.getAccount(req.params.address);
    res.json({ address: req.params.address, ...account });
  });

  app.get('/verify', (_req, res) => res.json(node.chain.verifyChain()));

  app.get('/tx/:hash', (req, res) => {
    const found = node.chain.findTransaction(req.params.hash);
    if (!found) return res.status(404).json({ error: 'Khong tim thay giao dich trong chuoi' });
    res.json(found);
  });

  /**
   * Người dùng gửi giao dịch ĐÃ KÝ lên mạng.
   * Node chỉ nhận chữ ký + khoá công khai — đủ để kiểm chứng, KHÔNG đủ để giả mạo.
   */
  app.post('/tx', (req, res) => {
    const tx = req.body as Transaction;
    const error = node.submitTransaction(tx);
    if (error) return res.status(400).json({ ok: false, error });
    res.json({ ok: true, hash: tx.hash, ghiChu: 'Giao dich da vao mempool, doi duoc bo phieu vao block' });
  });

  /**
   * ⚠ CHỈ ĐỂ DEMO: giả làm kẻ xấu sửa trộm block cũ trên node NÀY.
   * Sau đó gọi GET /verify sẽ thấy hệ thống báo lỗi. Tắt bật lại node là hết.
   */
  app.post('/demo/tamper/:height', (req, res) => {
    const error = node.chain.tamperForDemo(Number(req.params.height));
    if (error) return res.status(400).json({ ok: false, error });
    res.json({ ok: true, ghiChu: `Da sua so tien giao dich dau tien cua block #${req.params.height} thanh 999999` });
  });

  /* ─────────────────────── NHÓM 2: DÀNH CHO CÁC NODE ───────────────────── */

  // Hòm thư nhận bản tin (block đề xuất / lá phiếu / giao dịch) từ node khác
  app.post('/p2p/message', (req, res) => {
    node.handleMessage(req.body);
    res.json({ ok: true });
  });

  // Node khác tải block về khi đồng bộ
  app.get('/p2p/blocks', (req, res) => {
    const from = Number(req.query.from ?? 0);
    res.json(node.chain.getBlocks(Number.isFinite(from) ? from : 0));
  });

  return app;
}

export function startApi(node: BlockchainNode): Server {
  return createApi(node).listen(node.self.port, () => {
    console.log(`  -> API: http://127.0.0.1:${node.self.port}`);
  });
}
