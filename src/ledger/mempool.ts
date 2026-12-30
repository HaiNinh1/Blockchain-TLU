/* ═══════════════════════════════════════════════════════════════════════════
   [TV2 · SỔ CÁI]  mempool.ts — Hàng đợi giao dịch chờ đóng vào block
   ───────────────────────────────────────────────────────────────────────────
   • HÌNH DUNG NGOÀI ĐỜI:
                  Như phòng chờ của các giao dịch trước khi được đóng vào block,
                  có kèm 1 cuốn "sổ nháp" (pending) để soát lỗi ngay từ cửa.
   • LÀM GÌ:      Nhận giao dịch từ người dùng gửi lên, xếp hàng theo thứ tự đến,
                  đưa cho node leader gom vào block mới, và dọn hàng đợi sau khi block chốt.
   • TẠI SAO CẦN: Giao dịch đến liên tục nhưng block vài giây mới chốt 1 lần, nên cần chỗ
                  tạm giữ. Đồng thời phải chặn ngay giao dịch trùng hoặc tiêu quá số tiền
                  đang chờ để tránh đưa rác vào quá trình đồng thuận.

   • Ý CHÍNH CẦN NHỚ:
     - Dùng cơ chế "sổ nháp" (pending) = sổ cái đã chốt + các giao dịch đang xếp hàng.
     - Ví dụ: ví có 1 tỷ, gửi lệnh 600 triệu rồi gửi tiếp 600 triệu nữa → trên sổ nháp chỉ
       còn 400 triệu nên lệnh thứ 2 bị từ chối ngay lập tức (chống chi tiêu hai lần).
     - Có giới hạn tổng số lệnh (5000), mỗi người gửi (200) và thời gian chờ (10 phút)
       để chống spam làm tràn bộ nhớ.
   ═══════════════════════════════════════════════════════════════════════════ */
import type { Transaction } from '../types.js';
import type { TxContext, WorldState } from './state.js';
import { validateTransaction } from './transaction.js';

/** Các giới hạn của hàng đợi để chống spam làm tràn bộ nhớ */
export interface MempoolOptions {
  maxSize: number; // tổng số giao dịch chờ tối đa
  ttlMs: number; // chờ quá thời gian này thì tự loại
  maxPerSender: number; // số giao dịch chờ tối đa của 1 người gửi
}

export const DEFAULT_MEMPOOL_OPTIONS: MempoolOptions = {
  maxSize: 5000,
  ttlMs: 10 * 60_000, // 10 phút
  maxPerSender: 200,
};

/** Các hàm phụ thuộc node truyền vào (dạng hàm để mỗi lần gọi luôn lấy trạng thái mới nhất) */
export interface MempoolDeps {
  chainId: string;
  state: () => WorldState; // sổ cái đã chốt
  nextContext: () => TxContext; // chiều cao và giờ của block kế tiếp
  now?: () => number; // đồng hồ hiện tại (mặc định Date.now())
}

interface WaitingTx {
  tx: Transaction;
  addedAt: number; // mốc lúc vào hàng đợi để tính hết hạn
}

export interface RejectedTx {
  reason: string;
  at: number;
}

/** Chỉ giữ tối đa 2000 lý do từ chối gần nhất để tránh tràn RAM */
const MAX_REJECTED = 2000;

export class Mempool {
  private deps: MempoolDeps;
  private opts: MempoolOptions;
  private queue: WaitingTx[] = []; // hàng đợi đến trước đứng trước (giữ đúng thứ tự nonce)
  private pending: WorldState; // sổ nháp = sổ đã chốt + các giao dịch đang chờ
  private rejected = new Map<string, RejectedTx>(); // mã giao dịch → lý do bị loại

  /** LÀM GÌ: Khởi tạo hàng đợi và sao chép sổ cái hiện tại làm sổ nháp ban đầu */
  constructor(deps: MempoolDeps, opts: Partial<MempoolOptions> = {}) {
    this.deps = deps;
    this.opts = { ...DEFAULT_MEMPOOL_OPTIONS, ...opts };
    this.pending = deps.state().clone();
  }

  private now(): number {
    if (this.deps.now) return this.deps.now();
    return Date.now();
  }

  /** LÀM GÌ: Đếm số giao dịch đang chờ trong hàng đợi */
  size(): number {
    return this.queue.length;
  }

  /**
   * LÀM GÌ: Kiểm tra giao dịch (theo hash) đã có trong hàng đợi chưa.
   * TẠI SAO CẦN: Giúp mạng P2P dừng lan truyền khi đã có sẵn, tránh gửi lặp vòng tròn.
   */
  has(hash: string): boolean {
    return this.queue.some((waiting) => waiting.tx.hash === hash);
  }

  /** LÀM GÌ: Lấy danh sách toàn bộ giao dịch đang chờ theo thứ tự đến trước đứng trước */
  list(): Transaction[] {
    return this.queue.map((waiting) => waiting.tx);
  }

  /**
   * LÀM GÌ: Lấy `nonce` kế tiếp cho người gửi (đọc từ sổ nháp `pending`).
   * TẠI SAO CẦN: Đã tính cả giao dịch đang chờ nên gửi nhiều lệnh liên tiếp vẫn đúng số thứ tự.
   */
  nextNonce(address: string): number {
    return this.pending.getNonce(address);
  }

  /** LÀM GÌ: Tra lý do 1 giao dịch từng bị loại khi dọn hàng đợi */
  rejection(hash: string): RejectedTx | undefined {
    return this.rejected.get(hash);
  }

  /**
   * LÀM GÌ: Nhận giao dịch mới sau khi kiểm tra trùng, đầy, lớp 1, giới hạn mỗi ví và ghi thử lên sổ nháp.
   * TẠI SAO CẦN: Nhờ ghi thử lên sổ nháp `pending`, mempool tự chặn luôn tiêu lố tiền đang chờ hay gửi trùng paymentId.
   */
  add(tx: Transaction): string | null {
    if (this.has(tx.hash)) return 'Giao dịch đã có trong hàng đợi';
    if (this.queue.length >= this.opts.maxSize) return 'Hàng đợi đã đầy, thử lại sau';

    // Lớp 1: định dạng, mã mạng, mã băm, chữ ký
    const invalid = validateTransaction(tx, this.deps.chainId);
    if (invalid) return invalid;

    // Không cho 1 người gửi chiếm hết hàng đợi
    const waitingFromSender = this.queue.filter((waiting) => waiting.tx.from === tx.from).length;
    if (waitingFromSender >= this.opts.maxPerSender) return `Người gửi đã có ${this.opts.maxPerSender} giao dịch đang chờ`;

    // Lớp 2: ghi thử lên sổ nháp (kiểm tra nonce, số dư còn lại, quyền, paymentId…)
    const rejectedReason = this.pending.applyTransaction(tx, this.deps.nextContext());
    if (rejectedReason) return rejectedReason;

    this.queue.push({ tx: tx, addedAt: this.now() });
    this.rejected.delete(tx.hash); // xoá lý do bị loại cũ nếu có
    return null;
  }

  /**
   * LÀM GÌ: Lấy tối đa `max` giao dịch ở đầu hàng để leader đóng vào block đề xuất.
   * TẠI SAO CẦN: Chỉ lấy ra đọc chứ chưa xoá — đề phòng block đề xuất bị huỷ thì giao dịch không bị mất.
   */
  reap(max: number): Transaction[] {
    return this.list().slice(0, max);
  }

  /**
   * LÀM GÌ: Làm lại sổ nháp từ sổ cái vừa chốt và xét lại từng giao dịch còn chờ.
   * TẠI SAO CẦN: Bỏ các giao dịch đã vào block, loại giao dịch quá hạn hoặc không còn hợp lệ sau block mới (và lưu lý do).
   */
  update(committed: Transaction[]): void {
    const now = this.now();
    const ctx = this.deps.nextContext();
    const committedHashes = new Set(committed.map((tx) => tx.hash));

    // ① Làm lại từ đầu: sổ nháp = sổ cái mới chốt, hàng đợi tạm rỗng
    const oldQueue = this.queue;
    this.pending = this.deps.state().clone();
    this.queue = [];

    // ② Xét lại từng giao dịch cũ theo đúng thứ tự
    for (const waiting of oldQueue) {
      const tx = waiting.tx;
      if (committedHashes.has(tx.hash)) continue; // đã vào block → xong việc

      if (now - waiting.addedAt > this.opts.ttlMs) {
        this.rememberRejection(tx.hash, 'Chờ quá lâu, đã bị loại khỏi hàng đợi');
        continue;
      }

      const rejectedReason = this.pending.applyTransaction(tx, ctx);
      if (rejectedReason) {
        this.rememberRejection(tx.hash, rejectedReason);
        continue;
      }

      this.queue.push(waiting);
    }
  }

  /**
   * LÀM GÌ: Lưu lý do 1 giao dịch bị loại và xoá mục cũ nhất nếu vượt quá 2000 mục.
   * TẠI SAO CẦN: Để người dùng tra được lý do bị loại mà không làm đầy bộ nhớ.
   */
  private rememberRejection(hash: string, reason: string): void {
    this.rejected.set(hash, { reason: reason, at: this.now() });
    if (this.rejected.size > MAX_REJECTED) {
      const oldest = [...this.rejected.keys()][0]; // mục đầu Map luôn là cũ nhất
      this.rejected.delete(oldest);
    }
  }
}
