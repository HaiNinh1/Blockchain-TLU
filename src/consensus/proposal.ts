/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 1 · ĐỒNG THUẬN]  proposal.ts — Đề xuất block có chữ ký của leader
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Định nghĩa nội dung ký của bản tin đề xuất và kiểm tra
                       đề xuất có đúng do leader của (height, round) gửi không.
   • Ai gọi file này?  consensus/engine.ts
   • File này gọi ai?  core/hash.ts, ledger/keys.ts, consensus/validatorSet.ts

   💡 VÌ SAO PHẢI KÝ ĐỀ XUẤT?
      Bản cũ chỉ kiểm tra trường "proposer" — một chuỗi ai cũng ghi được. Kẻ xấu
      gọi được API là giả làm leader, chen block của mình vào. Nay đề xuất phải
      kèm chữ ký của leader ⇒ chỉ người giữ khoá bí mật của leader mới đề xuất được.
   ═══════════════════════════════════════════════════════════════════════════ */
import { canonicalize } from '../core/hash.js';
import { verifySignature } from '../ledger/keys.js';
import type { Proposal } from '../types.js';
import type { ValidatorSet } from './validatorSet.js';

export function proposalSignBytes(p: Omit<Proposal, 'signature' | 'block'>): string {
  return canonicalize({
    chainId: p.chainId,
    height: p.height,
    round: p.round,
    polRound: p.polRound,
    blockHash: p.blockHash,
    proposer: p.proposer,
  });
}

/** Kiểm tra bản tin đề xuất (chưa kiểm tra nội dung block — việc đó của blockchain.ts) */
export function verifyProposal(p: Proposal, validators: ValidatorSet, chainId: string): string | null {
  if (!p || typeof p !== 'object' || !p.block?.header) return 'Đề xuất rỗng';
  if (p.chainId !== chainId) return 'Đề xuất của mạng khác';
  if (!Number.isInteger(p.round) || p.round < 0) return 'Vòng không hợp lệ';
  if (!Number.isInteger(p.polRound) || p.polRound < -1 || p.polRound >= p.round) return 'polRound không hợp lệ';
  if (p.block.hash !== p.blockHash) return 'blockHash không khớp block đính kèm';
  if (p.block.header.height !== p.height) return 'Chiều cao đề xuất không khớp block';
  const leader = validators.leaderFor(p.height, p.round);
  if (p.proposer !== leader.id) return `${p.proposer} không phải leader của block #${p.height} vòng ${p.round} (leader là ${leader.id})`;
  if (!verifySignature(proposalSignBytes(p), p.signature, leader.publicKey)) return 'Chữ ký đề xuất không hợp lệ';
  return null;
}
