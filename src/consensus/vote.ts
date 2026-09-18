/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 3 · ĐỒNG THUẬN]  vote.ts — Lá phiếu: tạo, xác minh, đếm
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Ký lá phiếu, kiểm tra phiếu thật/giả, và ĐẾM xem đã đủ
                       ngưỡng 2/3 chưa.
   • Ai gọi file này?  consensus/engine.ts (bỏ phiếu và đếm phiếu),
                       core/blockchain.ts (kiểm tra bằng chứng đồng thuận)
   • File này gọi ai?  wallet/keys.ts (ký & xác minh), core/hash.ts
   ═══════════════════════════════════════════════════════════════════════════ */
import { canonicalize } from '../core/hash.js';
import { signMessage, verifySignature } from '../wallet/keys.js';
import { NIL, type Vote, type VoteType } from '../types.js';
import type { ValidatorSet } from './validatorSet.js';

/** Nội dung lá phiếu được đem đi ký (không gồm chính chữ ký) */
export function votePayload(vote: Vote): string {
  return canonicalize({
    type: vote.type,
    height: vote.height,
    round: vote.round,
    blockHash: vote.blockHash,
    validatorId: vote.validatorId,
    timestamp: vote.timestamp,
  });
}

export interface CreateVoteInput {
  type: VoteType;
  height: number;
  round: number;
  /** hash block đồng ý, hoặc NIL nếu bỏ phiếu trắng */
  blockHash: string;
  validatorId: string;
  publicKey: string;
  privateKey: string;
}

/** Tạo lá phiếu và KÝ tên vào — không ai giả mạo được phiếu của người khác */
export function createVote(input: CreateVoteInput): Vote {
  const vote: Vote = {
    type: input.type,
    height: input.height,
    round: input.round,
    blockHash: input.blockHash,
    validatorId: input.validatorId,
    publicKey: input.publicKey,
    signature: '',
    timestamp: Date.now(),
  };
  vote.signature = signMessage(votePayload(vote), input.privateKey);
  return vote;
}

/* ═══════════════════════════════════════════════════════════════════════════
   XÁC MINH LÁ PHIẾU — 3 lớp chặn gian lận
   ═══════════════════════════════════════════════════════════════════════════ */
export function verifyVote(vote: Vote, validators: ValidatorSet): string | null {
  if (!vote || typeof vote !== 'object') return 'Phiếu rỗng';
  if (vote.type !== 'prevote' && vote.type !== 'precommit') return 'Loại phiếu không hợp lệ';

  // ① CHẶN NGƯỜI NGOÀI: id phải nằm trong danh sách validator đã đăng ký
  if (!validators.has(vote.validatorId)) return `${vote.validatorId} không phải validator`;

  // ② CHẶN MẠO DANH: kẻ xấu có thể ghi validatorId = "v1" nhưng đính khoá công
  //    khai của chính mình. Ta đối chiếu với khoá đã đăng ký từ đầu → lộ ngay.
  if (validators.publicKeyOf(vote.validatorId) !== vote.publicKey) return 'Khoá công khai không khớp validator';

  // ③ CHẶN SỬA NỘI DUNG: đổi blockHash trong phiếu → chữ ký lập tức vô hiệu
  if (!verifySignature(votePayload(vote), vote.signature, vote.publicKey)) return 'Chữ ký phiếu không hợp lệ';

  return null;
}

/* ═══════════════════════════════════════════════════════════════════════════
   ĐẾM PHIẾU — đã có block nào đạt ngưỡng chưa?
   ═══════════════════════════════════════════════════════════════════════════
   Gom phiếu theo blockHash, MỖI VALIDATOR CHỈ TÍNH 1 PHIẾU (dùng Set).
   ⇒ Kẻ xấu gửi 100 lá phiếu cũng chỉ được tính là 1.
   @returns block đạt ngưỡng, hoặc null nếu chưa đủ. */
export function tallyVotes(votes: Vote[], quorum: number): { blockHash: string; count: number } | null {
  const thungPhieu = new Map<string, Set<string>>(); // blockHash → tập validator đã bầu

  for (const vote of votes) {
    // Phiếu trắng KHÔNG BAO GIỜ giúp một block được thông qua
    if (vote.blockHash === NIL) continue;

    if (!thungPhieu.has(vote.blockHash)) thungPhieu.set(vote.blockHash, new Set());
    thungPhieu.get(vote.blockHash)!.add(vote.validatorId); // Set tự loại trùng
  }

  for (const [blockHash, nguoiBau] of thungPhieu) {
    if (nguoiBau.size >= quorum) return { blockHash, count: nguoiBau.size };
  }
  return null; // chưa block nào đủ 2/3
}

/** Đếm tổng số validator đã lên tiếng (kể cả phiếu trắng) */
export function countDistinctVoters(votes: Vote[]): number {
  return new Set(votes.map((v) => v.validatorId)).size;
}

/* ═══════════════════════════════════════════════════════════════════════════
   KIỂM TRA "BẰNG CHỨNG ĐỒNG THUẬN" ĐÍNH KÈM BLOCK
   ═══════════════════════════════════════════════════════════════════════════
   Đây là hàm quan trọng nhất khi một node NHẬN block từ người khác (lúc đồng
   bộ). Nó cho phép node kiểm chứng "block này thật sự đã được mạng thông qua"
   mà KHÔNG CẦN TIN AI CẢ — chỉ cần kiểm tra chữ ký. */
export function verifyCommitProof(
  votes: Vote[],
  blockHash: string,
  height: number,
  validators: ValidatorSet,
): string | null {
  if (!Array.isArray(votes)) return 'Thiếu bằng chứng đồng thuận';

  const daDem = new Set<string>();
  for (const vote of votes) {
    // ① Phải là phiếu precommit (vòng 2), không nhận phiếu prevote
    if (vote.type !== 'precommit') return 'Bằng chứng phải gồm phiếu precommit';

    // ② Phải bỏ cho đúng block này, đúng chiều cao này
    if (vote.height !== height) return 'Phiếu sai chiều cao block';
    if (vote.blockHash !== blockHash) return 'Phiếu bỏ cho block khác';

    // ③ Chữ ký phải thật và người bỏ phiếu phải là validator hợp lệ
    const loi = verifyVote(vote, validators);
    if (loi) return loi;

    // ④ CHẶN NHÂN BẢN PHIẾU: gửi cùng một phiếu 3 lần để giả vờ đủ quorum
    if (daDem.has(vote.validatorId)) return `${vote.validatorId} bỏ phiếu 2 lần`;
    daDem.add(vote.validatorId);
  }

  // ⑤ Cuối cùng: đủ ngưỡng 2/3 chưa?
  if (daDem.size < validators.quorum) return `Chưa đủ phiếu: có ${daDem.size}, cần ${validators.quorum}`;

  return null;
}
