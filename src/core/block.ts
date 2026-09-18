/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 1 · CORE]  block.ts — Tạo và kiểm tra một block
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Đóng gói danh sách giao dịch thành một block có hash.
   • Ai gọi file này?  consensus/engine.ts (leader gọi để tạo block đề xuất),
                       core/blockchain.ts (tạo block genesis, kiểm tra block)
   • File này gọi ai?  core/hash.ts, core/merkle.ts
   ═══════════════════════════════════════════════════════════════════════════ */
import type { Block, BlockHeader, Transaction } from '../types.js';
import { hashObject } from './hash.js';
import { merkleRoot } from './merkle.js';

/**
 * Băm header → ra block hash.
 * ⚠ CHỈ băm header, KHÔNG băm commitVotes (xem lời giải thích trong types.ts).
 */
export function hashBlock(header: BlockHeader): string {
  return hashObject(header);
}

export interface CreateBlockInput {
  height: number;
  prevHash: string;
  transactions: Transaction[];
  proposer: string;
  round: number;
  timestamp?: number;
}

/** Tạo một block mới từ danh sách giao dịch */
export function createBlock(input: CreateBlockInput): Block {
  // Bước 1: gộp toàn bộ giao dịch thành 1 hash duy nhất
  const goc = merkleRoot(input.transactions.map((tx) => tx.hash));

  // Bước 2: dựng phần header
  const header: BlockHeader = {
    height: input.height,
    prevHash: input.prevHash,
    merkleRoot: goc,
    timestamp: input.timestamp ?? Date.now(),
    proposer: input.proposer,
    round: input.round,
  };

  // Bước 3: băm header ra "vân tay" của block. commitVotes để rỗng,
  //         sẽ được gắn vào sau khi mạng bỏ phiếu xong.
  return { header, transactions: input.transactions, hash: hashBlock(header), commitVotes: [] };
}

/**
 * Block đầu tiên của chuỗi (height = 0).
 * Timestamp truyền vào là hằng số cố định → cả 4 node đều tự tạo ra block
 * genesis GIỐNG HỆT NHAU mà không cần trao đổi gì với nhau.
 */
export function createGenesisBlock(timestamp: number): Block {
  return createBlock({
    height: 0,
    prevHash: '0'.repeat(64), // không có block trước → toàn số 0
    transactions: [],
    proposer: 'genesis',
    round: 0,
    timestamp,
  });
}

/**
 * Kiểm tra block có "tự nhất quán" không — tức là nội dung bên trong có khớp
 * với hash của chính nó không. Chưa xét tới chuỗi hay phiếu bầu.
 * @returns null nếu hợp lệ, hoặc chuỗi mô tả lỗi.
 */
export function validateBlockStructure(block: Block): string | null {
  if (!block?.header) return 'Block không có header';
  if (!Number.isInteger(block.header.height) || block.header.height < 0) return 'Chiều cao không hợp lệ';
  if (!Array.isArray(block.transactions)) return 'Danh sách giao dịch không hợp lệ';

  // Merkle root có đúng là gốc của đúng danh sách giao dịch này không?
  if (block.header.merkleRoot !== merkleRoot(block.transactions.map((tx) => tx.hash)))
    return 'Merkle root không khớp danh sách giao dịch (có người đã sửa giao dịch!)';

  // Hash có đúng là hash của chính header này không?
  if (block.hash !== hashBlock(block.header))
    return 'Block hash không khớp header (có người đã sửa nội dung block!)';

  return null;
}
