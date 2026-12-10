/* ═══════════════════════════════════════════════════════════════════════════
   [THÀNH VIÊN 1 · CORE]  types.ts — Từ điển kiểu dữ liệu của toàn hệ thống
   ───────────────────────────────────────────────────────────────────────────
   • File này làm gì?  Định nghĩa hình dạng của mọi thứ chạy trong hệ thống:
                       giao dịch, block, lá phiếu, validator, bản tin mạng.
                       Đây là "hợp đồng" giữa 4 thành viên — ai cũng phải theo.
                       TV1 phụ trách giải thích; ai sửa kiểu thì báo cả nhóm.
   • Ai gọi file này?  Tất cả các file khác.
   • File này gọi ai?  Không gọi ai cả (chỉ khai báo kiểu, không có logic).

   👉 ĐỌC FILE NÀY ĐẦU TIÊN. Hiểu 5 kiểu dữ liệu dưới đây là hiểu 80% hệ thống.
   ═══════════════════════════════════════════════════════════════════════════ */

/** Giá trị đặc biệt dùng cho PHIẾU TRẮNG: "tôi không đồng ý block nào cả". */
export const NIL = 'NIL';

/* ───────────────────────────────────────────────────────────────────────────
   1. GIAO DỊCH — đơn vị nhỏ nhất: một lần chuyển tiền, đã được ký tên
   ─────────────────────────────────────────────────────────────────────────── */
export interface Transaction {
  /** Địa chỉ ví người gửi (được tính ra từ khoá công khai bên dưới) */
  from: string;
  /** Địa chỉ ví người nhận */
  to: string;
  /** Số tiền chuyển */
  amount: number;
  /** Phí giao dịch — sẽ được trả cho validator tạo ra block chứa giao dịch này */
  fee: number;
  /**
   * Số thứ tự giao dịch của người gửi (0, 1, 2, ...).
   * Tác dụng: chống "tấn công phát lại" — kẻ xấu chép lại giao dịch cũ gửi
   * thêm lần nữa sẽ bị từ chối vì số thứ tự đã dùng rồi.
   */
  nonce: number;
  timestamp: number;
  /** Khoá công khai của người gửi (hex) — dùng để kiểm tra chữ ký */
  publicKey: string;
  /** Chữ ký số Ed25519 (hex) — bằng chứng "chính chủ đã đồng ý giao dịch này" */
  signature: string;
  /** SHA-256 của nội dung giao dịch (hex) — dùng làm mã định danh */
  hash: string;
}

/* ───────────────────────────────────────────────────────────────────────────
   2. BLOCK — một "trang sổ" chứa nhiều giao dịch
   ─────────────────────────────────────────────────────────────────────────── */

/** Phần ĐẦU của block — chỉ đúng phần này được đem đi băm ra block hash */
export interface BlockHeader {
  /** Số thứ tự block trong chuỗi. Block đầu tiên (genesis) = 0 */
  height: number;
  /** Hash của block ngay trước → chính sợi dây nối các block thành "chuỗi" */
  prevHash: string;
  /** Gốc cây Merkle — đại diện cho toàn bộ giao dịch trong block */
  merkleRoot: string;
  timestamp: number;
  /** ID của validator đã đề xuất block này (v1 / v2 / v3 / v4) */
  proposer: string;
  /** Vòng bỏ phiếu thứ mấy. Bình thường = 0; leader hỏng thì tăng lên 1, 2, ... */
  round: number;
}

/** Một block hoàn chỉnh nằm trong chuỗi */
export interface Block {
  header: BlockHeader;
  transactions: Transaction[];
  /** = SHA-256(header). Đây là "vân tay" của block */
  hash: string;
  /**
   * BẰNG CHỨNG ĐỒNG THUẬN — tập phiếu precommit của ≥ 2/3 validator,
   * chứng minh block này đã được cả mạng bỏ phiếu thông qua.
   *
   * ⚠ Vì sao phiếu KHÔNG nằm trong hash? Vì validator ký LÊN block hash.
   *   Nếu phiếu nằm trong hash thì cứ thêm một phiếu là hash lại đổi,
   *   làm hỏng luôn các chữ ký vừa ký → phụ thuộc vòng tròn, không giải được.
   */
  commitVotes: Vote[];
}

/* ───────────────────────────────────────────────────────────────────────────
   3. LÁ PHIẾU — trái tim của cơ chế đồng thuận
   ─────────────────────────────────────────────────────────────────────────── */

/**
 * Hai loại phiếu, bỏ theo đúng thứ tự này:
 *  • 'prevote'   (vòng 1) = "Tôi đã kiểm tra, tôi ĐỒNG Ý block này"
 *  • 'precommit' (vòng 2) = "Tôi đã THẤY 2/3 mạng đồng ý, tôi CAM KẾT"
 */
export type VoteType = 'prevote' | 'precommit';

/** Một lá phiếu đã ký — không ai giả mạo được phiếu của người khác */
export interface Vote {
  type: VoteType;
  /** Bỏ phiếu cho block ở chiều cao nào */
  height: number;
  /** Ở vòng bỏ phiếu thứ mấy */
  round: number;
  /** Hash của block được bầu, hoặc NIL nếu bỏ phiếu trắng */
  blockHash: string;
  validatorId: string;
  publicKey: string;
  /** Chữ ký của validator lên nội dung lá phiếu */
  signature: string;
  timestamp: number;
}

/* ───────────────────────────────────────────────────────────────────────────
   4. VALIDATOR — người có quyền bỏ phiếu (hệ thống có 4 người)
   ─────────────────────────────────────────────────────────────────────────── */
export interface ValidatorInfo {
  /** v1 / v2 / v3 / v4 */
  id: string;
  name: string;
  /** Địa chỉ ví để nhận phí giao dịch */
  address: string;
  publicKey: string;
  host: string;
  /** Cổng chạy REST API: 4001 / 4002 / 4003 / 4004 */
  port: number;
}

/* ───────────────────────────────────────────────────────────────────────────
   5. BẢN TIN MẠNG — 3 thứ duy nhất các node gửi cho nhau
   ─────────────────────────────────────────────────────────────────────────── */
export type P2PMessage =
  | { type: 'proposal'; payload: Block }       // leader gửi block đề xuất
  | { type: 'vote'; payload: Vote }            // validator gửi lá phiếu
  | { type: 'tx'; payload: Transaction };      // lan truyền giao dịch mới

/** 4 pha của một vòng đồng thuận, đi lần lượt từ trái sang phải */
export type ConsensusPhase = 'propose' | 'prevote' | 'precommit' | 'commit';
