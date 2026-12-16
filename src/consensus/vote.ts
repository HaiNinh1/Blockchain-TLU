/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 1 · ĐỒNG THUẬN]  vote.ts — Lá phiếu: ký, xác minh, đếm
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Định nghĩa nội dung được ký của lá phiếu, xác minh phiếu
                       thật/giả, đếm phiếu, và kiểm tra "bằng chứng đồng thuận"
                       (tập phiếu precommit) đính kèm mỗi block.
   • Ai gọi file này?  consensus/engine.ts, core/blockchain.ts
   • File này gọi ai?  core/hash.ts, ledger/keys.ts, consensus/validatorSet.ts
   ═══════════════════════════════════════════════════════════════════════════ */
import { canonicalize } from '../core/hash.js';
import { verifySignature } from '../ledger/keys.js';
import { NIL, type Vote } from '../types.js';
import type { ValidatorSet } from './validatorSet.js';

/**
 * Nội dung được ký của lá phiếu. Có chainId ⇒ phiếu của mạng thử không dùng được
 * ở mạng thật. Không có timestamp ⇒ cùng một quyết định luôn cho cùng một chữ ký
 * (giúp bộ ký chống ký đôi nhận ra "đây là phiếu tôi đã ký rồi").
 */
export function voteSignBytes(v: Omit<Vote, 'signature'>): string {
  return canonicalize({
    chainId: v.chainId,
    type: v.type,
    height: v.height,
    round: v.round,
    blockHash: v.blockHash,
    validatorId: v.validatorId,
  });
}

/**
 * Xác minh một lá phiếu — 3 lớp chặn:
 *   ① người bỏ phiếu có trong tập validator không?
 *   ② đúng mạng, đúng định dạng?
 *   ③ chữ ký có khớp khoá công khai ĐÃ ĐĂNG KÝ của validator đó không?
 */
export function verifyVote(vote: Vote, validators: ValidatorSet, chainId: string): string | null {
  if (!vote || typeof vote !== 'object') return 'Phiếu rỗng';
  if (vote.type !== 'prevote' && vote.type !== 'precommit') return 'Loại phiếu không hợp lệ';
  if (vote.chainId !== chainId) return 'Phiếu của mạng khác';
  if (!Number.isInteger(vote.height) || !Number.isInteger(vote.round) || vote.round < 0) return 'Chiều cao/vòng không hợp lệ';
  if (typeof vote.blockHash !== 'string') return 'Thiếu blockHash';
  const publicKey = validators.publicKeyOf(vote.validatorId);
  if (!publicKey) return `${vote.validatorId} không phải validator`;
  if (!verifySignature(voteSignBytes(vote), vote.signature, publicKey)) return 'Chữ ký phiếu không hợp lệ';
  return null;
}

/**
 * Đếm phiếu theo blockHash, MỖI VALIDATOR CHỈ TÍNH 1 PHIẾU.
 * @returns số validator khác nhau đã bầu cho từng blockHash (kể cả NIL)
 */
export function tally(votes: Vote[]): Map<string, Set<string>> {
  const boxes = new Map<string, Set<string>>();
  for (const v of votes) {
    if (!boxes.has(v.blockHash)) boxes.set(v.blockHash, new Set());
    boxes.get(v.blockHash)!.add(v.validatorId);
  }
  return boxes;
}

/** Block (không tính NIL) đạt ngưỡng, hoặc null */
export function majorityBlock(votes: Vote[], quorum: number): string | null {
  for (const [hash, voters] of tally(votes)) if (hash !== NIL && voters.size >= quorum) return hash;
  return null;
}

/* ═══════════════════════════════════════════════════════════════════════════
   KIỂM TRA BẰNG CHỨNG ĐỒNG THUẬN ĐÍNH KÈM BLOCK
   ═══════════════════════════════════════════════════════════════════════════
   Cho phép một node xác nhận "block này đã được mạng thông qua" mà KHÔNG CẦN TIN
   AI — chỉ cần kiểm chữ ký. Đây là thứ giúp node mới / node khởi động lại tải
   chuỗi từ bất kỳ peer nào mà vẫn an toàn. Điều kiện:
     • toàn phiếu precommit, cùng chiều cao, cùng vòng, cùng blockHash
     • mỗi validator một phiếu, chữ ký hợp lệ
     • số validator ≥ quorum của tập validator TẠI chiều cao đó */
export function verifyCommitProof(
  votes: Vote[],
  blockHash: string,
  height: number,
  validators: ValidatorSet,
  chainId: string,
): string | null {
  if (!Array.isArray(votes) || votes.length === 0) return 'Thiếu bằng chứng đồng thuận';
  const round = votes[0].round;
  const seen = new Set<string>();
  for (const vote of votes) {
    if (vote.type !== 'precommit') return 'Bằng chứng phải gồm phiếu precommit';
    if (vote.height !== height) return 'Phiếu sai chiều cao block';
    if (vote.round !== round) return 'Các phiếu không cùng một vòng';
    if (vote.blockHash !== blockHash) return 'Phiếu bỏ cho block khác';
    const err = verifyVote(vote, validators, chainId);
    if (err) return err;
    if (seen.has(vote.validatorId)) return `${vote.validatorId} bỏ phiếu 2 lần`;
    seen.add(vote.validatorId);
  }
  if (seen.size < validators.quorum) return `Chưa đủ phiếu: có ${seen.size}, cần ${validators.quorum}`;
  return null;
}
