/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 3 · CẤU TRÚC DỮ LIỆU]  block.ts — Tạo và kiểm tra cấu trúc một block
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Đóng gói giao dịch thành block có hash, ký block, và
                       kiểm tra block "tự nhất quán" (chưa xét chuỗi/sổ cái).
   • Ai gọi file này?  core/blockchain.ts, consensus/engine.ts
   • File này gọi ai?  core/hash.ts, core/merkle.ts, ledger/keys.ts
   ═══════════════════════════════════════════════════════════════════════════ */
import type { Block, BlockHeader, Transaction } from '../types.js';
import { canonicalize, hashObject } from './hash.js';
import { merkleRoot } from './merkle.js';
import { signMessage, verifySignature } from '../ledger/keys.js';

/** Hash block = SHA-256(header). KHÔNG băm commitVotes (xem giải thích trong types.ts). */
export function hashBlock(header: BlockHeader): string {
  return hashObject(header);
}

/** Nội dung validator tạo block ký lên: gắn với chainId để không dùng lại ở mạng khác */
export function blockSignBytes(block: Pick<Block, 'hash' | 'header'>): string {
  return canonicalize({ chainId: block.header.chainId, blockHash: block.hash });
}

export interface CreateBlockInput {
  chainId: string;
  height: number;
  round: number;
  prevHash: string;
  timestamp: number;
  proposer: string;
  transactions: Transaction[];
  stateRoot: string;
  validatorsHash: string;
}

/** Tạo block (chưa ký, chưa có phiếu) */
export function createBlock(input: CreateBlockInput): Block {
  const header: BlockHeader = {
    chainId: input.chainId,
    height: input.height,
    round: input.round,
    prevHash: input.prevHash,
    timestamp: input.timestamp,
    proposer: input.proposer,
    txRoot: merkleRoot(input.transactions.map((tx) => tx.hash)),
    stateRoot: input.stateRoot,
    validatorsHash: input.validatorsHash,
  };
  return { header, hash: hashBlock(header), proposerSignature: '', transactions: input.transactions, commitVotes: [] };
}

/** Validator tạo block ký lên block hash */
export function signBlock(block: Block, privateKey: string): Block {
  return { ...block, proposerSignature: signMessage(blockSignBytes(block), privateKey) };
}

export function verifyBlockSignature(block: Block, publicKey: string): boolean {
  return verifySignature(blockSignBytes(block), block.proposerSignature, publicKey);
}

/**
 * Block số 0. Mọi node đọc cùng genesis.json ⇒ tự dựng ra block genesis giống
 * hệt nhau (cùng hash) mà không cần trao đổi gì. Hash genesis chính là "căn cước"
 * của mạng: node dùng genesis khác sẽ không nối được vào chuỗi.
 */
export function createGenesisBlock(chainId: string, genesisTime: number, stateRoot: string, validatorsHash: string): Block {
  return createBlock({
    chainId,
    height: 0,
    round: 0,
    prevHash: '0'.repeat(64),
    timestamp: genesisTime,
    proposer: 'genesis',
    transactions: [],
    stateRoot,
    validatorsHash,
  });
}

/**
 * Kiểm tra block tự nhất quán: đúng định dạng, Merkle root khớp danh sách giao
 * dịch, hash khớp header, không có giao dịch trùng.
 * @returns null nếu hợp lệ, hoặc mô tả lỗi.
 */
export function validateBlockStructure(block: Block, chainId: string): string | null {
  if (!block || typeof block !== 'object' || !block.header) return 'Block không có header';
  const h = block.header;
  if (h.chainId !== chainId) return 'Block của mạng khác';
  if (!Number.isInteger(h.height) || h.height < 0) return 'Chiều cao không hợp lệ';
  if (!Number.isInteger(h.round) || h.round < 0) return 'Vòng không hợp lệ';
  if (!Number.isSafeInteger(h.timestamp)) return 'Timestamp không hợp lệ';
  if (!Array.isArray(block.transactions)) return 'Danh sách giao dịch không hợp lệ';
  if (!Array.isArray(block.commitVotes)) return 'Danh sách phiếu không hợp lệ';

  // Chặn giao dịch trùng (cũng chặn kiểu tấn công nhân đôi lá cuối của cây Merkle)
  const hashes = block.transactions.map((tx) => tx?.hash);
  if (new Set(hashes).size !== hashes.length) return 'Block chứa giao dịch trùng lặp';

  if (h.txRoot !== merkleRoot(hashes)) return 'Merkle root không khớp danh sách giao dịch (có người đã sửa giao dịch!)';
  if (block.hash !== hashBlock(h)) return 'Block hash không khớp header (có người đã sửa nội dung block!)';
  return null;
}
