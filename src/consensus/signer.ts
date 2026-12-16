/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 1 · ĐỒNG THUẬN]  signer.ts — Bộ ký của validator, chống KÝ ĐÔI
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Mọi chữ ký đồng thuận (đề xuất, prevote, precommit) đều
                       đi qua đây. Bộ ký nhớ lần ký gần nhất (height, round, bước)
                       — LƯU XUỐNG ĐĨA trước khi trả chữ ký — và từ chối ký nếu:
                         ① lùi về (height, round, bước) cũ hơn, hoặc
                         ② cùng (height, round, bước) nhưng nội dung KHÁC.
   • Ai gọi file này?  consensus/engine.ts, network/node.ts (tạo bộ ký)
   • File này gọi ai?  node:fs, ledger/keys.ts, core/hash.ts

   💡 VÌ SAO CẦN?
      Validator bị sập ngay sau khi gửi phiếu cho block X, khởi động lại thì quên
      mất đã bỏ phiếu → có thể bỏ phiếu cho block Y ở cùng vòng = KÝ ĐÔI, đúng hành
      vi của kẻ gian. Đủ nhiều node như vậy là chuỗi có thể phân nhánh. Ghi nhớ
      xuống đĩa TRƯỚC khi phát chữ ký đảm bảo điều đó không xảy ra dù sập lúc nào.
      (Cách làm giống priv_validator_state.json của CometBFT.)
   ═══════════════════════════════════════════════════════════════════════════ */
import { closeSync, existsSync, fsyncSync, openSync, readFileSync, renameSync, writeSync } from 'node:fs';
import { sha256 } from '../core/hash.js';
import { signMessage, type KeyPair } from '../ledger/keys.js';

/** Thứ tự các bước trong một vòng */
export const SignStep = { proposal: 1, prevote: 2, precommit: 3 } as const;
export type SignStepName = keyof typeof SignStep;

export interface LastSignState {
  height: number;
  round: number;
  step: number;
  /** SHA-256 của nội dung đã ký */
  signBytesHash: string;
  signature: string;
}

/** Bộ ký có lưu trạng thái — dùng chung cho chạy thật (lưu file) và kiểm thử (không lưu) */
export class PrivValidator {
  private last?: LastSignState;

  /** @param stateFile đường dẫn file lưu trạng thái; bỏ trống = chỉ nhớ trong RAM */
  constructor(readonly key: KeyPair, private readonly stateFile?: string) {
    if (stateFile && existsSync(stateFile)) this.last = JSON.parse(readFileSync(stateFile, 'utf8')) as LastSignState;
  }

  get publicKey(): string {
    return this.key.publicKey;
  }

  get lastSigned(): LastSignState | undefined {
    return this.last ? { ...this.last } : undefined;
  }

  /**
   * Ký `signBytes` cho bước `step` tại (height, round).
   * Ném lỗi nếu việc ký có thể gây ký đôi.
   */
  sign(height: number, round: number, step: SignStepName, signBytes: string): string {
    const s = SignStep[step];
    const bytesHash = sha256(signBytes);
    const last = this.last;
    if (last) {
      const cmp = height - last.height || round - last.round || s - last.step;
      if (cmp < 0) throw new Error(`Từ chối ký lùi: đã ký tới (${last.height}, ${last.round}, ${last.step}), yêu cầu (${height}, ${round}, ${s})`);
      if (cmp === 0) {
        if (bytesHash === last.signBytesHash) return last.signature; // ký lại đúng nội dung cũ → trả chữ ký cũ
        throw new Error(`Từ chối KÝ ĐÔI tại block #${height} vòng ${round} bước ${step}`);
      }
    }
    const signature = signMessage(signBytes, this.key.privateKey);
    this.last = { height, round, step: s, signBytesHash: bytesHash, signature };
    this.persist();
    return signature;
  }

  /** Ghi file an toàn: ghi ra file tạm → fsync → đổi tên (đổi tên là thao tác nguyên tử) */
  private persist(): void {
    if (!this.stateFile) return;
    const tmp = `${this.stateFile}.tmp`;
    const fd = openSync(tmp, 'w', 0o600);
    try {
      writeSync(fd, JSON.stringify(this.last));
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameSync(tmp, this.stateFile);
  }
}
