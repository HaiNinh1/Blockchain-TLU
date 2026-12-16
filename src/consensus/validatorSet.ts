/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 3 · TẬP VALIDATOR]  validatorSet.ts — Danh sách người bỏ phiếu
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Trả lời 3 câu: AI được bỏ phiếu? CẦN BAO NHIÊU phiếu?
                       AI là leader lúc này?
   • Ai gọi file này?  consensus/engine.ts, consensus/vote.ts, consensus/proposal.ts,
                       core/blockchain.ts, network/node.ts, network/api.ts
   • Tập validator KHÔNG cố định: nó được đọc từ sổ cái ở mỗi chiều cao, nên
     liên minh có thể thêm/bớt validator bằng giao dịch quản trị (≥ 2/3 đồng ý).
   • File này gọi ai?  Không gọi ai (chỉ tính toán trên danh sách có sẵn)

   ═══════════════════════════════════════════════════════════════════════════
   📐 HAI CÔNG THỨC
   ══════════════════════════════════════════════════════════════════════════
   ① N = 3f + 1   → với N = 4 validator thì f = 1 (chịu được 1 node hỏng)

      Vì sao? Ta chỉ dám chờ N − f phản hồi (f node có thể chết, chờ mãi không
      tới). Trong N − f phản hồi ấy có thể có tới f phản hồi dối trá, còn lại
      N − 2f là thật. Muốn phe thật luôn áp đảo phe dối:
            N − 2f > f  ⟺  N > 3f
      Lấy N nhỏ nhất: N = 3f + 1.

   ② quorum = ⌊2N/3⌋ + 1   → với N = 4 thì quorum = 3 phiếu

      Vì sao 2/3 mà không phải quá bán? Vì hai tập bất kỳ có kích thước 2/3
      luôn giao nhau ở HƠN 1/3 số validator. Số kẻ gian tối đa là f < 1/3,
      nên phần giao đó chắc chắn chứa ít nhất MỘT validator trung thực.
      Người trung thực không bỏ phiếu hai lần ⇒ không thể có hai block khác
      nhau cùng đạt ngưỡng ở cùng một chiều cao ⇒ chuỗi không bao giờ phân nhánh.
   ═══════════════════════════════════════════════════════════════════════════ */
import { hashObject } from '../core/hash.js';
import type { ValidatorInfo } from '../types.js';

export class ValidatorSet {
  readonly validators: ValidatorInfo[];

  constructor(validators: ValidatorInfo[]) {
    if (validators.length === 0) throw new Error('Phải có ít nhất 1 validator');
    // Sắp xếp theo id để MỌI node đều có cùng thứ tự → cùng tính ra cùng một leader
    this.validators = [...validators].sort((a, b) => a.id.localeCompare(b.id));
  }

  /** N — tổng số validator */
  get size(): number {
    return this.validators.length;
  }

  /** f — số node hỏng tối đa vẫn chịu được: f = ⌊(N − 1) / 3⌋ */
  get faultTolerance(): number {
    return Math.floor((this.size - 1) / 3);
  }

  /** Ngưỡng phiếu cần đạt: ⌊2N/3⌋ + 1  (N = 4 → 3 phiếu) */
  get quorum(): number {
    return Math.floor((2 * this.size) / 3) + 1;
  }

  has(id: string): boolean {
    return this.validators.some((v) => v.id === id);
  }

  get(id: string): ValidatorInfo | undefined {
    return this.validators.find((v) => v.id === id);
  }

  publicKeyOf(id: string): string | undefined {
    return this.get(id)?.publicKey;
  }

  /**
   * "Vân tay" của tập validator — ghi vào header mỗi block (validatorsHash) để ai
   * đọc block cũng biết block đó phải do tập validator nào ký.
   */
  hash(): string {
    return hashObject(this.validators.map((v) => ({ id: v.id, publicKey: v.publicKey })));
  }

  /* ═══════════════════════════════════════════════════════════════════════
     CHỌN LEADER — người có quyền đề xuất block

        leader = validators[(height + round) % N]

     • Tăng HEIGHT (sang block mới) → đổi leader
       ⇒ không ai được độc quyền tạo block mãi.
     • Tăng ROUND (vòng bỏ phiếu lại) → cũng đổi leader
       ⇒ leader chết thì người kế tiếp lên thay. Đây chính là VIEW CHANGE.

     Ví dụ với 4 validator đã sắp theo id [my, sg, th, vn]:
        block #1 vòng 0 → (1+0)%4 = 1 → sg làm leader
        block #1 vòng 1 → (1+1)%4 = 2 → th thay thế (nếu sg hỏng)
        block #2 vòng 0 → (2+0)%4 = 2 → th làm leader
     ═══════════════════════════════════════════════════════════════════════ */
  leaderFor(height: number, round: number): ValidatorInfo {
    return this.validators[(height + round) % this.size];
  }

  isLeader(id: string, height: number, round: number): boolean {
    return this.leaderFor(height, round).id === id;
  }

  /** Mọi validator khác trừ chính mình — dùng để phát bản tin */
  peersOf(id: string): ValidatorInfo[] {
    return this.validators.filter((v) => v.id !== id);
  }
}
