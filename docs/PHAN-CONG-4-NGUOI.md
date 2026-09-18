# Phân công 4 thành viên

Mỗi người **sở hữu một thư mục riêng + một file test riêng**, khối lượng tương đương nhau
và có phần lý thuyết riêng để trả lời thầy. Khi vấn đáp, mỗi người chỉ cần mở đúng thư mục của mình.

---

## Thành viên 1 — Cấu trúc dữ liệu blockchain (`src/core/`)

**File phụ trách:** `hash.ts`, `merkle.ts`, `block.ts`, `blockchain.ts`, `tests/core.test.ts`

**Nội dung trình bày:**
- Hàm băm SHA-256: tính một chiều, hiệu ứng tuyết lở (đổi 1 bit → hash đổi hoàn toàn).
- **Canonical JSON**: vì sao phải sắp xếp key trước khi băm? → nếu không, hai node cùng dữ liệu
  nhưng khác thứ tự key sẽ ra hai hash khác nhau → mạng bất đồng vĩnh viễn.
- **Cây Merkle**: gộp N giao dịch thành 1 hash; giải thích cách nhân đôi node cuối khi số lẻ;
  bằng chứng Merkle cho phép chứng minh "giao dịch này nằm trong block" chỉ với log₂(N) hash.
- **Cấu trúc block**: header (height, prevHash, merkleRoot, timestamp, proposer, round) +
  danh sách giao dịch + `commitVotes`.
  → Điểm cần nhấn: **`commitVotes` KHÔNG nằm trong hash**, vì phiếu được ký *trên* block hash,
  nếu đưa phiếu vào hash sẽ tạo phụ thuộc vòng tròn.
- **Chuỗi khối**: `prevHash` tạo liên kết; sửa block cũ làm hỏng mọi block sau.
- Quy tắc kiểm tra block trước khi nối chuỗi (5 điều kiện trong `validateCandidate`).

**Câu demo:** sửa 1 ký tự trong block cũ → chạy `npm run cli -- verify` → hệ báo lỗi ngay.

---

## Thành viên 2 — Mật mã & giao dịch (`src/wallet/`)

**File phụ trách:** `keys.ts`, `transaction.ts`, `state.ts`, `mempool.ts`, `tests/wallet.test.ts`

**Nội dung trình bày:**
- **Mã hoá bất đối xứng Ed25519**: khoá riêng ký — khoá công khai xác minh; không thể suy ngược.
- **Địa chỉ ví** = 20 byte đầu của SHA-256(public key) — giống ý tưởng của Ethereum.
- Sinh khoá **tất định từ mật khẩu** để cả nhóm demo ra cùng địa chỉ (nêu rõ: hệ thật không làm vậy).
- **Quy trình ký giao dịch**: chuẩn hoá nội dung → ký → gắn chữ ký + hash.
  Nhấn mạnh: chữ ký chỉ ký phần nội dung, **không ký chính chữ ký**.
- **Nonce** chống tấn công phát lại (replay attack): mỗi giao dịch của một ví phải có số thứ tự
  tăng liên tiếp, gửi lại giao dịch cũ sẽ bị từ chối.
- **World state**: blockchain lưu *lịch sử*, world state là *kết quả* sau khi áp dụng lịch sử.
- **Áp dụng block kiểu "tất cả hoặc không gì cả"**: thử trên bản sao trước, chỉ ghi thật khi
  toàn bộ giao dịch hợp lệ → không bao giờ có trạng thái nửa vời.
- **Mempool**: hàng đợi giao dịch chờ; kiểm tra cả số dư *đã trừ phần đang chờ*;
  sắp xếp ưu tiên phí cao.

**Câu demo:** sửa số tiền trong giao dịch đã ký → `validateTransaction` báo "Chữ ký số không hợp lệ".

---

## Thành viên 3 — Cơ chế đồng thuận bỏ phiếu (`src/consensus/`) ★ trọng tâm đề bài

**File phụ trách:** `validatorSet.ts`, `vote.ts`, `engine.ts`, `tests/consensus.test.ts`

**Nội dung trình bày:**
- **Bài toán các vị tướng Byzantine** và công thức `N = 3f + 1`: vì sao 4 node chịu được 1 node hỏng.
- **Quorum = ⌊2N/3⌋ + 1 = 3/4**: vì sao chọn 2/3 mà không phải quá bán?
  → Bất kỳ hai tập 2/3 nào cũng giao nhau ở ≥ 1 validator trung thực → không thể có hai block
  cùng được thông qua ở một chiều cao.
- **Chọn leader luân phiên**: `(height + round) % N` — đổi chiều cao thì đổi leader (không ai độc quyền),
  đổi round thì đổi leader (leader chết thì người khác thay).
- **4 pha**: Propose → Prevote → Precommit → Commit. Giải thích rõ vai trò của vòng precommit.
- **Phiếu NIL (phiếu trắng)**: khi block không hợp lệ, validator vẫn bỏ phiếu — để mạng biết
  "tôi còn sống nhưng tôi không đồng ý", khác hẳn với việc im lặng.
- **View change**: hết thời gian chờ → round + 1 → leader mới. Đây là cách mạng tự phục hồi.
- **Chống gian lận phiếu**: người ngoài không bỏ phiếu được; mạo danh bị chặn vì public key
  phải khớp với validator đã đăng ký; bỏ phiếu 2 lần bị phát hiện và chỉ tính 1.
- **Bằng chứng đồng thuận** đính kèm block: ai cũng kiểm tra lại được, kể cả node vừa khởi động.

**Câu demo:** tắt node đang là leader → xem log `timeout-view-change` → block vẫn được tạo bởi leader mới.
Tắt tiếp node thứ hai (còn 2/4 < quorum) → mạng dừng, **không tạo block sai**.

---

## Thành viên 4 — Mạng P2P, API và CLI (`src/network/`, `src/cli/`)

**File phụ trách:** `p2p.ts`, `node.ts`, `api.ts`, `cli/index.ts`, `scripts/*.sh`

**Nội dung trình bày:**
- **Mô hình phi tập trung**: 4 tiến trình độc lập, không có máy chủ trung tâm; mỗi node giữ
  một bản sao đầy đủ của chuỗi.
- **Lan truyền ban tin (gossip)**: giao dịch/đề xuất/phiếu được phát cho mọi node;
  gửi kiểu "gửi và quên" — mô phỏng mạng thật có thể mất gói, trễ gói.
- **Cơ chế đồng bộ (sync)**: node vừa khởi động lại sẽ tụt hậu → định kỳ hỏi các peer,
  tải block còn thiếu về và **kiểm tra lại đầy đủ bằng chứng phiếu** trước khi chấp nhận
  → node mới không cần tin ai cả.
- **Tách bạch API**: nhóm `/p2p/*` cho node nói chuyện với nhau, phần còn lại cho người dùng.
- **Bảo mật khoá**: CLI ký giao dịch **ngay tại máy người dùng**, chỉ gửi giao dịch đã ký lên node;
  khoá riêng không bao giờ đi qua mạng.
- Cách chạy nhiều node, đọc log, dùng lệnh `watch` để theo dõi cả 4 node trực tiếp.

**Câu demo:** `npm run cli -- watch` — 4 node cùng nhảy chiều cao đồng loạt; tắt 1 node → cột đó
báo OFFLINE; bật lại → tự đồng bộ về đúng chiều cao trong vài giây.
