/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 4 · VẬN HÀNH]  api.ts — REST API của một node
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Mở cổng HTTP với 3 nhóm đường dẫn:
        1. API cho ngân hàng / hệ thống lõi / CLI / giao diện web
           (đọc dữ liệu, gửi giao dịch đã ký, tra trạng thái lệnh thanh toán,
           nhận sự kiện block mới theo thời gian thực qua /events)
        2. /p2p/*  — kênh nội bộ giữa các node, BẮT BUỘC có chữ ký node (auth.ts)
        3. /ui/    — giao diện web (thư mục web/)
   • Ai gọi file này?  main.ts, tests/
   • File này gọi ai?  network/node.ts, network/auth.ts, express
   ═══════════════════════════════════════════════════════════════════════════ */
import express, { type NextFunction, type Request, type Response } from 'express';
import { existsSync } from 'node:fs';
import type { Server } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ApiConfig } from '../config/config.js';
import { DEFAULT_API } from '../config/config.js';
import { verifyMerkleProof } from '../core/merkle.js';
import type { Block, Transaction } from '../types.js';
import { verifyRequest } from './auth.js';
import type { BlockchainNode } from './node.js';

type RawRequest = Request & { rawBody?: string; nodeId?: string };

/** Tìm thư mục web/ (chạy bằng tsx từ src/ hoặc bản build trong dist/) */
function findWebDir(): string | undefined {
  const here = dirname(fileURLToPath(import.meta.url));
  return [join(here, '../../web'), join(here, '../../../web')].find((p) => existsSync(join(p, 'index.html')));
}

/** Tóm tắt block cho danh sách */
export function blockSummary(b: Block) {
  return {
    height: b.header.height,
    hash: b.hash,
    prevHash: b.header.prevHash,
    timestamp: b.header.timestamp,
    proposer: b.header.proposer,
    round: b.header.round,
    txCount: b.transactions.length,
    commitVotes: b.commitVotes.length,
    stateRoot: b.header.stateRoot,
  };
}

export function createApi(node: BlockchainNode, apiCfg: Partial<ApiConfig> = {}) {
  const cfg: ApiConfig = { ...DEFAULT_API, ...apiCfg };
  const app = express();
  app.disable('x-powered-by');
  app.use(
    express.json({
      limit: '4mb',
      verify: (req, _res, buf) => {
        (req as RawRequest).rawBody = buf.toString('utf8');
      },
    }),
  );

  const chain = node.chain;
  const state = () => chain.worldState;

  /* ── Xác thực ─────────────────────────────────────────────────────────── */
  const requireToken = (req: Request, res: Response, next: NextFunction) => {
    if (cfg.tokens.length === 0) return next();
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : String(req.query.token ?? '');
    if (cfg.tokens.includes(token)) return next();
    res.status(401).json({ error: 'Cần token truy cập (Authorization: Bearer …)' });
  };

  const requireNode = (req: Request, res: Response, next: NextFunction) => {
    const r = req as RawRequest;
    const result = verifyRequest(req.headers, req.method, req.originalUrl, r.rawBody ?? '', (id) => node.nodePublicKey(id));
    if (!result.ok) return void res.status(401).json({ error: result.error });
    r.nodeId = result.nodeId;
    next();
  };

  /* ── Giới hạn tần suất gửi giao dịch (theo IP, cửa sổ 1 phút) ──────────── */
  const hits = new Map<string, { n: number; reset: number }>();
  const rateLimit = (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip ?? 'unknown';
    const now = Date.now();
    const h = hits.get(ip);
    if (!h || h.reset < now) hits.set(ip, { n: 1, reset: now + 60_000 });
    else if (++h.n > cfg.txRateLimitPerMinute) return void res.status(429).json({ error: 'Gửi quá nhiều giao dịch, thử lại sau' });
    next();
  };

  /* ═════════════════════════════════════════════════════════════════════════
     NHÓM 3 — GIAO DIỆN WEB
     ═════════════════════════════════════════════════════════════════════════ */
  const webDir = findWebDir();
  if (webDir) app.use('/ui', express.static(webDir));
  app.get('/', (_req, res) => res.redirect('/ui/'));
  app.get('/health', (_req, res) => res.json({ ok: true, nodeId: node.nodeId, height: chain.height }));

  /* ═════════════════════════════════════════════════════════════════════════
     NHÓM 2 — KÊNH NỘI BỘ GIỮA CÁC NODE (có chữ ký)
     ═════════════════════════════════════════════════════════════════════════ */
  app.post('/p2p/message', requireNode, (req, res) => {
    node.handleMessage(req.body, (req as RawRequest).nodeId);
    res.json({ ok: true });
  });
  app.get('/p2p/status', requireNode, (_req, res) => res.json(node.peerStatus()));
  app.get('/p2p/blocks', requireNode, (req, res) => {
    const from = Math.max(0, Number(req.query.from ?? 0) || 0);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 100) || 100));
    res.json(node.peerBlocks(from, limit));
  });

  /* ═════════════════════════════════════════════════════════════════════════
     NHÓM 1 — API CHO NGÂN HÀNG / CLI / GIAO DIỆN
     ═════════════════════════════════════════════════════════════════════════ */
  const api = express.Router();
  api.use(requireToken);

  api.get('/status', (_req, res) => res.json(node.status()));

  /** Trạng thái của tất cả validator (node này hỏi hộ — giao diện không cần gọi từng node) */
  api.get('/network', async (_req, res) => {
    const self = node.peerStatus();
    const peers = await Promise.all(node.transport.peers().map(async (id) => ({ id, status: await node.transport.status(id) })));
    res.json({
      self: node.nodeId,
      nodes: [
        { id: self.id, online: true, height: self.height, latestHash: self.latestHash },
        ...peers.map((p) => ({ id: p.id, online: !!p.status, height: p.status?.height ?? null, latestHash: p.status?.latestHash ?? null })),
      ],
    });
  });

  api.get('/consensus', (_req, res) => res.json(node.engine.getState()));

  api.get('/validators', (_req, res) => {
    const vs = chain.validatorSet;
    res.json({ count: vs.size, quorum: vs.quorum, faultTolerance: vs.faultTolerance, validators: vs.validators, observers: state().getObservers() });
  });

  api.get('/blocks', (req, res) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 20) || 20));
    const before = req.query.before !== undefined ? Number(req.query.before) : chain.height + 1;
    const from = Math.max(0, before - limit);
    const blocks = chain.getBlocks(from, before - from).reverse();
    res.json({ height: chain.height, blocks: blocks.map(blockSummary) });
  });

  api.get('/blocks/:height', (req, res) => {
    const h = req.params.height === 'latest' ? chain.height : Number(req.params.height);
    const block = Number.isInteger(h) ? chain.getBlock(h) : undefined;
    if (!block) return void res.status(404).json({ error: 'Không tìm thấy block' });
    res.json(block);
  });

  api.get('/txs', (req, res) => {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit ?? 50) || 50));
    const address = typeof req.query.address === 'string' ? req.query.address : undefined;
    res.json({ txs: address ? chain.history(address, limit) : chain.recentTransactions(limit) });
  });

  /** Tra một giao dịch: đã chốt (kèm bằng chứng Merkle) / đang chờ / bị loại */
  api.get('/txs/:hash', (req, res) => {
    const found = chain.findTx(req.params.hash);
    if (found) {
      return void res.json({ status: 'committed', ...found, proofValid: verifyMerkleProof(found.tx.hash, found.proof, found.txRoot) });
    }
    const pending = node.mempool.list().find((t) => t.hash === req.params.hash);
    if (pending) return void res.json({ status: 'pending', tx: pending });
    const rejected = node.mempool.rejection(req.params.hash);
    if (rejected) return void res.json({ status: 'rejected', reason: rejected.reason, at: rejected.at });
    res.status(404).json({ status: 'unknown', error: 'Không tìm thấy giao dịch' });
  });

  /** Tra lệnh thanh toán theo (người gửi, paymentId) — dùng cho đối soát với hệ thống lõi */
  api.get('/payments/:from/:paymentId', (req, res) => {
    const { from, paymentId } = req.params;
    const hash = state().paymentTx(from, paymentId);
    if (hash) {
      const f = chain.findTx(hash);
      return void res.json({ status: 'committed', hash, height: f?.height, timestamp: f?.timestamp });
    }
    const pending = node.mempool.list().find((t) => t.type === 'transfer' && t.from === from && t.payload.paymentId === paymentId);
    if (pending) return void res.json({ status: 'pending', hash: pending.hash });
    res.status(404).json({ status: 'unknown' });
  });

  api.get('/accounts/:address', (req, res) => {
    const a = req.params.address;
    res.json({
      address: a,
      member: state().getMember(a) ?? null,
      validator: state().validatorByAddress(a)?.id ?? null,
      nonce: state().getNonce(a),
      nextNonce: node.mempool.nextNonce(a),
      balances: state().getBalances(a),
    });
  });

  api.get('/members', (_req, res) => {
    res.json({ members: state().listMembers().map((m) => ({ ...m, balances: state().getBalances(m.address) })) });
  });

  api.get('/currencies', (_req, res) => {
    const escrow = state().escrowed();
    res.json({ currencies: state().listCurrencies().map((c) => ({ ...c, escrowed: escrow[c.code] ?? '0' })) });
  });

  api.get('/offers', (_req, res) => res.json({ offers: state().listOffers() }));
  api.get('/proposals', (_req, res) => res.json({ quorum: state().govQuorum(), proposals: state().listProposals() }));
  api.get('/mempool', (_req, res) => res.json({ size: node.mempool.size(), txs: node.mempool.list() }));
  api.get('/verify', (_req, res) => res.json(chain.verifyChain()));

  api.post('/tx', rateLimit, (req, res) => {
    const tx = req.body as Transaction;
    const error = node.submitTransaction(tx);
    if (error) return void res.status(400).json({ ok: false, error });
    res.json({ ok: true, hash: tx.hash, status: 'pending' });
  });

  /** Sự kiện thời gian thực (Server-Sent Events): mỗi block mới đẩy về ngay */
  api.get('/events', (req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
    res.write(`event: hello\ndata: ${JSON.stringify({ height: chain.height })}\n\n`);
    const onBlock = (b: Block) => {
      res.write(`event: block\ndata: ${JSON.stringify({ ...blockSummary(b), txs: b.transactions.map((t) => ({ hash: t.hash, type: t.type, from: t.from })) })}\n\n`);
    };
    chain.on('block', onBlock);
    const ping = setInterval(() => res.write(': ping\n\n'), 15_000);
    req.on('close', () => {
      chain.off('block', onBlock);
      clearInterval(ping);
    });
  });

  if (cfg.enableDemo) {
    api.post('/demo/tamper/:height', (req, res) => {
      const error = chain.tamperForDemo(Number(req.params.height));
      if (error) return void res.status(400).json({ ok: false, error });
      res.json({ ok: true, note: `Đã sửa trộm số tiền trong block #${req.params.height} ngay trong file dữ liệu của node ${node.nodeId}. Chạy verify để xem.` });
    });
  }

  app.use(api);
  app.use((_req, res) => res.status(404).json({ error: 'Không có đường dẫn này' }));
  return app;
}

export function startApi(node: BlockchainNode, host: string, port: number, apiCfg: Partial<ApiConfig> = {}): Promise<Server> {
  return new Promise((resolve, reject) => {
    const server = createApi(node, apiCfg).listen(port, host, () => resolve(server));
    server.once('error', reject);
  });
}
