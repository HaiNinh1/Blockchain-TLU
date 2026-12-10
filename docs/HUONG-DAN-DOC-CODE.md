# Hướng dẫn đọc code cho người mới

Dành cho thành viên chưa quen TypeScript hoặc chưa từng đọc code blockchain.
Làm theo đúng thứ tự dưới đây, đừng nhảy cóc.

---

## Bước 0 — Chạy trước, đọc sau (5 phút)

```bash
npm install
npm run demo
```

Đọc kỹ những gì in ra màn hình. Nó tường thuật bằng tiếng Việt toàn bộ hành trình
của một giao dịch, cho xem bằng chứng đồng thuận, mô phỏng leader chết, và thử 5 kiểu
tấn công. **Hiểu được màn hình này thì đọc code sẽ nhẹ nhàng hơn rất nhiều.**

---

## Bước 1 — Học 8 thuật ngữ (10 phút)

| Thuật ngữ | Nghĩa dễ hiểu |
|---|---|
| **Hash** | "Vân tay" của dữ liệu. Đổi 1 ký tự → vân tay khác hoàn toàn. Không suy ngược được. |
| **Chữ ký số** | Ký bằng khoá riêng (bí mật), ai cũng kiểm tra được bằng khoá công khai. |
| **Giao dịch (transaction)** | Một lần chuyển tiền đã được chủ ví ký tên. |
| **Mempool** | Phòng chờ: nơi giao dịch nằm tạm trước khi được đưa vào block. |
| **Block** | Một "trang sổ" gói nhiều giao dịch, có vân tay riêng và trỏ về trang trước. |
| **Validator** | Người có quyền bỏ phiếu. Hệ này có 4 người: v1, v2, v3, v4. |
| **Leader** | Validator đến lượt được đề xuất block. Luân phiên, không cố định. |
| **Quorum** | Số phiếu tối thiểu để thông qua = 3/4 trong hệ này. |

---

## Bước 2 — Đọc code theo đúng thứ tự này

Mỗi file đều có **khối chú thích ở đầu** trả lời 3 câu: *file này làm gì, ai gọi nó, nó gọi ai*.
Đọc khối đó trước khi đọc thân file.

| Thứ tự | File | Vì sao đọc lúc này | Thời gian |
|---|---|---|---|
| 1 | `src/types.ts` | Từ điển của cả hệ thống. Hiểu 5 kiểu dữ liệu ở đây là hiểu 80% | 10 phút |
| 2 | `src/core/hash.ts` | Nền móng: mọi thứ đều dựa trên hàm băm | 5 phút |
| 3 | `src/wallet/keys.ts` | Chữ ký số — thứ khiến không ai giả mạo được ai | 10 phút |
| 4 | `src/wallet/transaction.ts` | Ghép hash + chữ ký thành một giao dịch | 10 phút |
| 5 | `src/core/merkle.ts` | Gộp nhiều giao dịch thành 1 hash | 10 phút |
| 6 | `src/core/block.ts` | Đóng gói thành block | 5 phút |
| 7 | `src/consensus/validatorSet.ts` | Ai bỏ phiếu, cần bao nhiêu phiếu, ai là leader | 10 phút |
| 8 | `src/consensus/vote.ts` | Ký phiếu, kiểm phiếu, đếm phiếu | 15 phút |
| 9 | **`src/consensus/engine.ts`** | ⭐ Trái tim đề bài. Đọc phần A→F theo thứ tự | 30 phút |
| 10 | `src/core/blockchain.ts` | Cửa cuối: 5 điều kiện (+ đủ phiếu khi nối thật) để block vào chuỗi | 10 phút |
| 11 | `src/wallet/state.ts` | Tiền được chuyển thật ở đây | 10 phút |
| 12 | `src/wallet/mempool.ts` | Phòng chờ giao dịch | 10 phút |
| 13 | `src/network/node.ts` | Xem 4 module trên được lắp lại thế nào | 10 phút |
| 14 | `src/network/p2p.ts` + `api.ts` | Các node nói chuyện ra sao | 10 phút |
| 15 | `src/cli/index.ts` | Công cụ dòng lệnh = ví của người dùng | 10 phút |
| 16 | `src/main.ts` | 5 bước khởi động một node | 5 phút |

**Mỗi thành viên** sau khi đọc xong lượt chung ở trên thì đọc kỹ lại file của mình
(danh sách ở [`PHAN-CONG-4-NGUOI.md`](PHAN-CONG-4-NGUOI.md)) và file test tương ứng trong `tests/` —
test chính là các ví dụ ngắn nhất cho thấy code của mình làm gì.

Nếu chỉ có 30 phút: đọc **1 → 9 → 10** là đủ nắm ý chính.

---

## Bước 3 — Truy vết luồng chạy

Đọc [`LUONG-CHAY-CODE.md`](LUONG-CHAY-CODE.md): tài liệu này vẽ đúng thứ tự
file → hàm mà chương trình đi qua khi bạn gõ một lệnh.

---

## Bước 4 — Tự kiểm tra xem đã hiểu chưa

Tự trả lời (đáp án đầy đủ có trong [`CAU-HOI-VAN-DAP.md`](CAU-HOI-VAN-DAP.md)):

1. Vì sao phải sắp xếp key JSON trước khi băm?
2. Vì sao `commitVotes` không nằm trong block hash?
3. Nonce dùng để chống loại tấn công nào?
4. Ai quyết định block nào được vào chuỗi — leader hay cả mạng?
5. Vì sao cần **hai** vòng bỏ phiếu chứ không phải một?
6. Tắt 2 trong 4 node thì chuyện gì xảy ra, và vì sao đó là hành vi ĐÚNG?
7. Node vừa khởi động lại làm sao tin được chuỗi nó tải về?

---

## Mẹo đọc code TypeScript nếu chưa quen

```ts
// 1. Dấu ? nghĩa là "có thể không có"
fee?: number            // trường này có thể vắng mặt

// 2. Kiểu trả về `string | null` = "hoặc là chuỗi lỗi, hoặc là null nếu ổn"
function validateTransaction(tx: Transaction): string | null
//   → cách viết này lặp lại khắp dự án: null = HỢP LỆ, có chuỗi = LỖI (và chuỗi đó là lý do)

// 3. private = chỉ dùng được bên trong class
private votes: Vote[] = [];

// 4. readonly = gán một lần rồi không đổi được nữa
readonly validators: ValidatorInfo[];

// 5. ?? là "nếu bên trái không có thì lấy bên phải"
input.fee ?? 0          // không truyền fee thì mặc định 0

// 6. ?. là "nếu có thì lấy, không có thì trả undefined thay vì lỗi"
this.proposal?.hash
```

---

## Khi cần sửa code, sửa ở đâu?

| Muốn làm gì | Sửa file nào |
|---|---|
| Đổi số validator (4 → 7 chẳng hạn) | `src/config/genesis.ts` — thêm vào `VALIDATOR_SEEDS`. Quorum tự tính lại. |
| Đổi thời gian chờ đổi leader | Biến môi trường `ROUND_TIMEOUT_MS`, hoặc `DEFAULT_ENGINE_CONFIG` trong `engine.ts` |
| Đổi số giao dịch tối đa mỗi block | `MAX_TX_PER_BLOCK` hoặc `DEFAULT_ENGINE_CONFIG` |
| Đổi số dư ban đầu của ví demo | `GENESIS_BALANCES` trong `src/config/genesis.ts` |
| Thêm thông tin mới vào block | `BlockHeader` trong `src/types.ts` + `createBlock()` trong `core/block.ts` |
| Thêm một API mới | `src/network/api.ts` |
| Thêm một lệnh CLI mới | object `commands` trong `src/cli/index.ts` |
