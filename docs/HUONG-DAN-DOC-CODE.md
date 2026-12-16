# Hướng dẫn đọc code cho người mới

Mục tiêu: sau khoảng 2 giờ, nói được hệ thống làm gì, một giao dịch đi qua những file nào, và vì sao
mạng không bao giờ phân nhánh. Mỗi file `.ts` đều mở đầu bằng khối chú thích **[THÀNH VIÊN n]** trả lời
*file này làm gì · ai gọi nó · nó gọi ai*. Đọc khối đó trước khi đọc code bên dưới.

---

## Bước 0 — Chạy trước, đọc sau (5 phút)

```bash
npm install
npm run demo      # 8 màn tường thuật bằng tiếng Việt, khoảng 30 giây
npm test          # 66 kiểm thử
```

Đọc lướt log của `npm run demo`. Mỗi dòng có dạng `[node] SỰ KIỆN  nội dung`, ví dụ
`① ĐỀ XUẤT`, `② PREVOTE`, `③ PRECOMMIT` (kèm chữ "KHOÁ block này"), `④ CHỐT BLOCK ✔`, `⏰ HẾT GIỜ`,
`⏰ ĐỔI LEADER`. Đó chính là các bước trong `consensus/engine.ts`.

## Bước 1 — Mười thuật ngữ cần nhớ (10 phút)

| Thuật ngữ | Nghĩa trong dự án này |
|---|---|
| **NHTW / NHTM** | Ngân hàng trung ương (phát hành tiền, chạy validator) / ngân hàng thương mại (chuyển tiền, đổi ngoại tệ) |
| **Validator** | Node có quyền đề xuất block và bỏ phiếu. Mạng mẫu có 4: `vn`, `th`, `sg`, `my` |
| **Node quan sát** | Node `auditor`: tải block về, tự kiểm chứng toàn bộ, **không** bỏ phiếu |
| **Chiều cao / vòng** | Chiều cao (height) = số thứ tự block. Một chiều cao có thể cần nhiều vòng (round) nếu leader lỗi |
| **Leader** | Validator được quyền đề xuất ở (chiều cao h, vòng r): `validators[(h + r) mod N]`, sắp theo id |
| **Prevote / Precommit** | Hai vòng phiếu của Tendermint. Phiếu NIL = phiếu trắng |
| **Quorum** | Số phiếu tối thiểu = ⌊2N/3⌋ + 1. Với N = 4 là 3 |
| **Khoá (lock)** | Validator đã precommit block X thì không bỏ phiếu cho block khác, trừ khi thấy 2/3 prevote cho block khác ở vòng mới hơn |
| **Token bảo chứng** | 1 VND trên chuỗi = 1 VND dự trữ thật mà NHTM đã nộp ở NHTW (ngoài chuỗi) |
| **PvP** | Payment versus Payment: hai vế của giao dịch đổi tiền chuyển trong cùng một giao dịch, hoặc không vế nào |

## Bước 2 — Đọc code theo đúng thứ tự này (khoảng 90 phút)

Đi từ dưới lên: dữ liệu → sổ cái → chuỗi → đồng thuận → mạng.

| # | File | Đọc để hiểu | Ai |
|---|---|---|---|
| 1 | `src/types.ts` | Mọi kiểu dữ liệu: `Transaction`, `Block`, `Vote`, `Proposal`, `GenesisDoc` | TV3 |
| 2 | `src/core/hash.ts` | JSON chuẩn hoá (`canonicalize`) và SHA-256. Vì sao phải sắp khoá trước khi băm | TV3 |
| 3 | `src/ledger/keys.ts` | Ed25519: sinh khoá, ký, xác minh, địa chỉ = 20 byte đầu SHA-256(khoá công khai) | TV2 |
| 4 | `src/ledger/amount.ts` | Số tiền là **chuỗi số nguyên**, cộng trừ bằng BigInt, không dùng số thực | TV2 |
| 5 | `src/ledger/transaction.ts` | Tạo và kiểm tra giao dịch (lớp 1: không cần sổ cái). Có `chainId` để chống phát lại sang mạng khác | TV2 |
| 6 | `src/ledger/state.ts` | **Trái tim nghiệp vụ**: hàm `execute()` áp dụng 8 loại giao dịch, quản trị, PvP, `stateRoot()` | TV2 |
| 7 | `src/core/merkle.ts`, `block.ts` | Merkle root, bằng chứng Merkle, tạo và ký block | TV3 |
| 8 | `src/consensus/validatorSet.ts` | Quorum, f, chọn leader, `validatorsHash` | TV3 |
| 9 | `src/core/blockchain.ts` | `validateCandidate` (5 cửa) và `commitBlock` (+ cửa 6: bằng chứng 2/3) | TV1 |
| 10 | `src/core/storage.ts` | SQLite: lưu block, sổ cái, chỉ mục giao dịch trong **một** giao dịch CSDL | TV1 |
| 11 | `src/ledger/mempool.ts` | Hàng đợi có trạng thái chờ: nhận giao dịch nonce kế tiếp, giữ thứ tự | TV2 |
| 12 | `src/consensus/vote.ts`, `proposal.ts` | Phiếu và đề xuất có chữ ký, đếm phiếu, kiểm bằng chứng chốt | TV1 |
| 13 | `src/consensus/signer.ts` | Bộ ký nhớ (chiều cao, vòng, bước) đã ký để không ký đôi | TV1 |
| 14 | `src/consensus/engine.ts` | **Trọng tâm đề bài**: đọc khối chú thích đầu file, rồi `applyRules()` | TV1 |
| 15 | `src/network/node.ts` | Lắp ráp: chuỗi + mempool + bộ ký + đồng thuận + mạng; đồng bộ `syncOnce()` | TV1 |
| 16 | `src/network/p2p.ts`, `auth.ts` | Gửi bản tin HTTP có chữ ký node; hàng đợi giao dịch theo thứ tự cho từng peer | TV1 |
| 17 | `src/network/api.ts` | REST API cho ngân hàng, SSE, giao diện web | TV4 |
| 18 | `src/main.ts`, `config/config.ts`, `config/testnet.ts` | Khởi động node thật từ file cấu hình; sinh mạng mới | TV4 |
| 19 | `src/cli/index.ts`, `web/app.js` | Ký giao dịch ở phía người dùng (CLI và trình duyệt) | TV2, TV4 |

Mẹo: đọc file kiểm thử tương ứng song song với code. Tên mỗi `it(...)` là một câu mô tả hành vi,
ví dụ `tests/ledger.test.ts` → *"bên nhận không đủ tiền ⇒ KHÔNG vế nào chuyển, tiền khoá vẫn nằm trong lệnh chào"*.

## Bước 3 — Truy vết luồng chạy

Mở [`LUONG-CHAY-CODE.md`](LUONG-CHAY-CODE.md) và đi theo **Luồng 2 — Gửi một giao dịch**. Đặt
`console.log` hoặc breakpoint ở `BlockchainNode.submitTransaction`, `ConsensusEngine.applyRules` và
`Blockchain.commitBlock`, rồi chạy `npm run demo` để thấy thứ tự gọi.

## Bước 4 — Tự kiểm tra xem đã hiểu chưa

Trả lời được hết là đủ để vấn đáp. Đáp án nằm trong [`CAU-HOI-VAN-DAP.md`](CAU-HOI-VAN-DAP.md).

1. Ai tạo ra tiền trên chuỗi, và vì sao 1 token VND có giá trị bằng 1 VND?
2. Vì sao `canonicalize` phải sắp xếp khoá trước khi băm?
3. Tại sao số tiền là chuỗi chứ không phải `number`?
4. Một block phải qua những cửa kiểm tra nào trước khi được ghi?
5. Vì sao cần **hai** vòng phiếu? Khoá block giải quyết tình huống gì?
6. Mạng có 4 validator, tắt 1 thì sao? Tắt 2 thì sao?
7. Node vừa khởi động lại lấy block từ peer. Nó có phải tin peer đó không?
8. Khi bên nhận thiếu tiền, giao dịch `swap_accept` bị xử lý thế nào? Tiền bên chào có mất không?
9. Gửi trùng một lệnh thanh toán hai lần thì sao?
10. Sửa trực tiếp một block trong file SQLite thì bị phát hiện ở đâu?

## Mẹo đọc TypeScript nếu chưa quen

| Cú pháp | Nghĩa |
|---|---|
| `x?: number` | Thuộc tính tuỳ chọn, có thể không có |
| `a ?? b` | Lấy `a`, nếu `a` là `null`/`undefined` thì lấy `b` |
| `a?.b` | Đọc `a.b`, nếu `a` không có thì trả `undefined` thay vì lỗi |
| `string \| null` | Kiểu hợp: hoặc chuỗi hoặc `null`. Trong dự án, hàm kiểm tra trả `null` = hợp lệ, chuỗi = lý do từ chối |
| `readonly` | Gán một lần trong constructor rồi không đổi |
| `private` | Chỉ dùng bên trong lớp |
| `bigint`, `10n` | Số nguyên lớn tuỳ ý, dùng cho số tiền |
| `Record<string, T>` | Đối tượng dạng từ điển: khoá chuỗi → giá trị kiểu T |
| `import type` | Chỉ nhập kiểu, không sinh code khi chạy |

## Khi cần sửa code, sửa ở đâu?

| Muốn | Sửa ở |
|---|---|
| Thêm một loại giao dịch | `types.ts` (payload) → `ledger/transaction.ts` (kiểm tra hình thức) → `ledger/state.ts` (`execute`) → `cli/index.ts` → kiểm thử trong `tests/ledger.test.ts` |
| Thêm một hành động quản trị | `types.ts` (`GovAction`) → `transaction.ts` (`validateGovActionShape`) → `state.ts` (`checkGovAction`, `executeGov`) |
| Đổi thời gian chờ đồng thuận | Mục `consensus` trong `config.json` của từng node (mặc định ở `DEFAULT_ENGINE_CONFIG`, `consensus/engine.ts`) |
| Đổi số giao dịch tối đa mỗi block | `params.maxTxPerBlock` trong genesis (mọi node phải dùng cùng giá trị) |
| Thêm một quốc gia vào mạng mẫu | `DEMO_COUNTRIES` trong `config/genesis.ts`. Với mạng đang chạy thì dùng `gov-propose --action add-validator` |
| Thêm đường dẫn API | `network/api.ts`, rồi thêm kiểm thử trong `tests/network.test.ts` |
| Đổi giao diện | `web/index.html`, `web/app.js`, `web/style.css` (không cần build) |
