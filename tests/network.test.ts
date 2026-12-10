/** [THÀNH VIÊN 4] Kiểm thử: REST API của node, lan truyền giao dịch, đồng bộ chuỗi */
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BlockchainNode } from '../src/network/node.js';
import { createApi } from '../src/network/api.js';
import { P2PNetwork } from '../src/network/p2p.js';
import { createBlock } from '../src/core/block.js';
import { createVote } from '../src/consensus/vote.js';
import { createTransaction } from '../src/wallet/transaction.js';
import { VALIDATOR_SECRETS, validatorSecretById, walletOf } from '../src/config/genesis.js';
import type { Block, P2PMessage } from '../src/types.js';

/** Một giao dịch hợp lệ: alice chuyển 10 cho bob */
function giaoDichMau() {
  return createTransaction({ privateKey: walletOf('alice').privateKey, to: walletOf('bob').address, amount: 10, fee: 1, nonce: 0 });
}

/** Block #1 ĐÃ ĐƯỢC BẦU (kèm 3/4 chữ ký precommit) — như thể tải về từ một node khác */
function blockDaDuocBau(node: BlockchainNode): Block {
  const leader = node.validators.leaderFor(1, 0);
  const block = createBlock({ height: 1, prevHash: node.chain.latestHash, transactions: [giaoDichMau()], proposer: leader.id, round: 0 });
  block.commitVotes = VALIDATOR_SECRETS.slice(0, 3).map((v) =>
    createVote({ type: 'precommit', height: 1, round: 0, blockHash: block.hash, validatorId: v.id, publicKey: v.publicKey, privateKey: v.privateKey }),
  );
  return block;
}

describe('REST API của một node', () => {
  let node: BlockchainNode;
  let server: Server;
  let url: string;
  let banTinDaGui: P2PMessage[];

  beforeEach(async () => {
    // Dựng node v1 nhưng KHÔNG chạy bộ máy đồng thuận — chỉ thử phần mạng
    node = new BlockchainNode({ self: validatorSecretById('v1'), verbose: false });
    // Thay mạng thật bằng một danh sách: bản tin "phát đi" được ghi lại để kiểm tra
    banTinDaGui = [];
    node.network.broadcast = (msg) => banTinDaGui.push(msg);
    // Mở API ở cổng ngẫu nhiên (cổng 0) để không đụng node thật đang chạy
    server = createApi(node).listen(0);
    await new Promise((r) => server.once('listening', r));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterEach(async () => {
    await new Promise((r) => server.close(r));
  });

  /** Gọi GET tới API rồi đọc kết quả JSON */
  async function layJson(path: string): Promise<any> {
    const res = await fetch(`${url}${path}`);
    return res.json();
  }

  it('GET /status trả về chiều cao 0 khi mới khởi động', async () => {
    const status = await layJson('/status');
    expect(status.validator).toBe('v1');
    expect(status.height).toBe(0);
  });

  it('POST /tx nhận giao dịch hợp lệ, cho vào mempool và lan truyền cho các node khác', async () => {
    const tx = giaoDichMau();
    const res = await fetch(`${url}/tx`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(tx) });
    expect(res.status).toBe(200);
    expect(node.mempool.size()).toBe(1);
    expect(banTinDaGui).toEqual([{ type: 'tx', payload: tx }]);
  });

  it('POST /tx từ chối giao dịch bị sửa số tiền (HTTP 400) và không lan truyền', async () => {
    const tx = { ...giaoDichMau(), amount: 999999 };
    const res = await fetch(`${url}/tx`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(tx) });
    expect(res.status).toBe(400);
    expect(node.mempool.size()).toBe(0);
    expect(banTinDaGui).toHaveLength(0);
  });

  it('GET /p2p/blocks cho node khác tải block (lúc đầu chỉ có genesis)', async () => {
    const blocks = await layJson('/p2p/blocks?from=0');
    expect(blocks).toHaveLength(1);
    expect(blocks[0].header.height).toBe(0);
  });

  it('POST /demo/tamper làm hỏng bản sao của node này → GET /verify báo lỗi', async () => {
    expect(node.chain.addBlock(blockDaDuocBau(node))).toBeNull();
    expect((await layJson('/verify')).valid).toBe(true);

    const res = await fetch(`${url}/demo/tamper/1`, { method: 'POST' });
    expect(res.status).toBe(200);
    expect((await layJson('/verify')).valid).toBe(false);
  });
});

describe('Đồng bộ chuỗi từ node khác', () => {
  /** Node v1 với một "peer giả": trả về chiều cao và danh sách block tuỳ ý */
  function nodeVoiPeerGia(blocksCuaPeer: (node: BlockchainNode) => Block[]) {
    const node = new BlockchainNode({ self: validatorSecretById('v1'), verbose: false });
    const blocks = blocksCuaPeer(node);
    node.network.fetchStatus = async () => ({ height: blocks.length });
    node.network.fetchBlocks = async () => blocks;
    return node;
  }

  it('tải block có đủ 3/4 chữ ký → chấp nhận, chiều cao tăng lên 1', async () => {
    const node = nodeVoiPeerGia((n) => [blockDaDuocBau(n)]);
    await node.syncWithPeers();
    expect(node.chain.height).toBe(1);
  });

  it('peer gửi block KHÔNG có phiếu bầu → từ chối, không tin ai cả', async () => {
    const node = nodeVoiPeerGia((n) => [{ ...blockDaDuocBau(n), commitVotes: [] }]);
    await node.syncWithPeers();
    expect(node.chain.height).toBe(0);
  });

  it('peer gửi block đã bị sửa số tiền → từ chối', async () => {
    const node = nodeVoiPeerGia((n) => {
      const block = blockDaDuocBau(n);
      block.transactions[0].amount = 999999;
      return [block];
    });
    await node.syncWithPeers();
    expect(node.chain.height).toBe(0);
  });

  it('peer đầu tiên gửi block giả → không bỏ cuộc, hỏi tiếp peer sau và tải được block thật', async () => {
    const node = new BlockchainNode({ self: validatorSecretById('v1'), verbose: false });
    const blockThat = blockDaDuocBau(node);
    const blockGia = { ...blockThat, commitVotes: [] }; // không có phiếu bầu
    node.network.fetchStatus = async () => ({ height: 1 });
    node.network.fetchBlocks = async (peer) => (peer.id === 'v2' ? [blockGia] : [blockThat]);
    await node.syncWithPeers();
    expect(node.chain.height).toBe(1);
  });
});

describe('Lớp mạng P2P', () => {
  it('mỗi node chỉ nói chuyện với 3 node còn lại, không gửi cho chính mình', () => {
    const node = new BlockchainNode({ self: validatorSecretById('v1'), verbose: false });
    expect(node.network.peerList.map((p) => p.id)).toEqual(['v2', 'v3', 'v4']);
  });

  it('hỏi một node đã tắt thì nhận null, chương trình không bị treo hay sập', async () => {
    const nodeDaTat = { ...VALIDATOR_SECRETS[1], port: 9 }; // cổng 9: không có ai chạy
    const network = new P2PNetwork([nodeDaTat], () => {});
    expect(await network.fetchStatus(nodeDaTat)).toBeNull();
    expect(await network.fetchBlocks(nodeDaTat, 0)).toEqual([]);
  });
});
