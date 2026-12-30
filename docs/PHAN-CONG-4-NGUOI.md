# Phân công 4 thành viên

Hai phần **cốt lõi** của đề tài do nhóm trưởng và Ninh đảm nhận:

- **Đồng thuận và chuỗi khối**, đúng yêu cầu "cơ chế voting đồng thuận".
- **Sổ cái nghiệp vụ**: luật thanh toán liên ngân hàng.

Hữu Quân làm **cấu trúc dữ liệu nền**; Hồng Quân làm **node, mạng P2P, vận hành và giao diện**. Mỗi người vẫn sở hữu một nhóm file,
có kiểm thử riêng và một đoạn trình bày. **Ai cũng phải nắm Phần chung** bên dưới.

---

## Bảng tổng

| | Người | Chủ đề | File phụ trách | Kiểm thử | Trình bày |
|---|---|---|---|---|---|
| **TV1** | **Nguyễn Hồng Phúc** (nhóm trưởng) | ★ **Đồng thuận Tendermint và chuỗi khối** | `consensus/engine.ts`, `vote.ts`, `proposal.ts`, `signer.ts`; `core/blockchain.ts`, `storage.ts` | `consensus.test.ts` (12), `core.test.ts` (12) | Mở đầu; hai vòng phiếu, khoá block, tắt leader, khởi động lại và đồng bộ |
| **TV2** | **Nguyễn Hải Ninh** | ★ **Sổ cái nghiệp vụ, ví** | `ledger/*` (keys, keystore, amount, transaction, state, mempool), `config/genesis.ts` | `ledger.test.ts` (30) | Phát hành, chuyển tiền, `paymentId`, PvP |
| **TV3** | **Nguyễn Hữu Quân** | Cấu trúc dữ liệu nền | `types.ts`, `core/hash.ts`, `merkle.ts`, `block.ts`, `consensus/validatorSet.ts` | `structures.test.ts` (4) | Block trông thế nào; sửa trộm → kiểm toán phát hiện |
| **TV4** | **Trần Văn Hồng Quân** | Node, P2P, vận hành và giao diện | `network/*` (node, p2p, auth, local, api), `config/config.ts`, `testnet.ts`, `main.ts`, `demo.ts`, `cli/index.ts`, `web/*`, `Dockerfile`, `scripts/` | `network.test.ts` (8) | Giao diện web, Docker, kết luận |

### Độ khó từng phần

| Người | Độ khó | Chỗ khó nhất |
|---|---|---|
| **TV1 — Phúc** | ★★★★★ | Vì sao cần khoá block; bảng quy tắc `applyRules`; kịch bản phân nhánh; sáu cửa kiểm tra block |
| **TV2 — Ninh** | ★★★★☆ | "Tất cả hoặc không"; ký quỹ PvP; mempool có trạng thái chờ; biểu quyết quản trị |
| **TV3 — Hữu Quân** | ★★☆☆☆ | Vì sao phải chuẩn hoá JSON trước khi băm; cây Merkle với số phần tử lẻ; công thức N = 3f + 1 |
| **TV4 — Hồng Quân** | ★★★☆☆ | Đồng bộ không cần tin peer; giữ thứ tự giao dịch khi lan truyền; cấu hình node và testnet; API có token và giới hạn tần suất; CLI và ví trong trình duyệt ký giao dịch tại máy người dùng |

---

## ⭐ PHẦN CHUNG — ai cũng phải nói được

### 1. Đề tài này là gì? (30 giây)

> Nhóm em xây một **blockchain liên minh** cho thanh toán liên ngân hàng xuyên biên giới. Bốn ngân hàng
> trung ương (giả lập) Việt Nam, Thái Lan, Singapore, Malaysia, mỗi bên chạy **một node validator**.
> Các ngân hàng thương mại chuyển tiền và đổi ngoại tệ trên **một sổ cái chung**, không qua ngân hàng
> đại lý. Không nước nào giữ sổ một mình: một block chỉ được ghi khi **≥ 3/4 validator ký xác nhận** qua
> hai vòng bỏ phiếu của thuật toán **Tendermint**. Mạng vẫn chạy khi 1 node hỏng, và dừng an toàn,
> không ghi sai, khi 2 node hỏng.

### 2. Ba câu hỏi "vì sao" về nghiệp vụ

| Câu hỏi | Trả lời ngắn |
|---|---|
| **Ai tạo ra tiền?** | Mỗi NHTW chỉ phát hành đồng tiền của nước mình, khi NHTM đã nộp dự trữ thật ở ngoài chuỗi. Tỷ lệ 1:1, giống mô hình mBridge và Dunbar của BIS |
| **Vì sao ngân hàng chịu dùng?** | Không phải chôn vốn trong tài khoản nostro; đổi VND ⇄ THB trực tiếp, không vòng qua USD; PvP loại bỏ rủi ro Herstatt; chốt trong khoảng 1 giây; không quốc gia nào kiểm soát hạ tầng |
| **Vì sao không dùng một CSDL chung?** | Ai giữ CSDL thì nước đó kiểm soát. Ở đây phải có 3/4 nước cùng ký thì dữ liệu mới được ghi, và ai cũng tự kiểm chứng được |

### 3. Hành trình của MỘT lệnh chuyển tiền — 8 bước

```
 ① TV4  cli/index.ts          bank-vn gõ lệnh chuyển 250 triệu VND cho bank-th → KÝ bằng khoá tại máy
 ② TV4  network/api.ts        Node vn nhận giao dịch đã ký qua POST /tx
 ③ TV2  ledger/mempool.ts     Kiểm chữ ký, chainId, nonce, số dư, paymentId → vào hàng đợi
 ④ TV4  network/p2p.ts        Lan truyền cho các validator khác (giữ đúng thứ tự)
 ⑤ TV1  consensus/engine.ts   Leader (chọn theo công thức của TV3) đóng block, ký, ĐỀ XUẤT
 ⑥ TV1  consensus/engine.ts   Mọi node tự kiểm → PREVOTE → đủ 3 → KHOÁ + PRECOMMIT → đủ 3 → CHỐT
 ⑦ TV1  core/blockchain.ts    Sáu cửa kiểm tra (băm, Merkle của TV3) + 3 chữ ký → ghi SQLite
 ⑧ TV2  ledger/state.ts       Trừ bank-vn, cộng bank-th, ghi paymentId đã dùng
```

Chi tiết từng hàm ở [`LUONG-CHAY-CODE.md`](LUONG-CHAY-CODE.md).

### 4. Các con số phải nhớ

| Con số | Ý nghĩa |
|---|---|
| **N = 4** | 4 validator `vn`, `th`, `sg`, `my` (cổng 4001–4004) + 1 node quan sát `auditor` (4005) |
| **quorum = 3** | ⌊2N/3⌋ + 1 phiếu để chốt block hoặc thông qua đề xuất quản trị |
| **f = 1** | Chịu được 1 node hỏng hoặc gian lận (N = 3f + 1) |
| **3 s / 1 s / +0,5 s** | Chờ đề xuất / chờ thêm phiếu / mỗi vòng sau cộng thêm |
| **0,4–0,8 s** | Thời gian từ lúc gửi tới lúc chốt khi mạng bình thường |
| **≈ 165–198 giao dịch/giây** | Thông lượng đo được trên một máy (5 tiến trình) |
| **66** | Số kiểm thử tự động (24 + 30 + 4 + 8) |

---

## Thành viên 1 — Nguyễn Hồng Phúc (nhóm trưởng): Đồng thuận và chuỗi khối ★

**Phải nói được:**

- Ba bước propose → prevote → precommit; vì sao cần hai vòng phiếu.
- **Khoá block** và **đề xuất lại** (`validBlock`, `polRound`); kịch bản phân nhánh của bản cũ và cách khoá chặn nó (Hình 11).
- Bảng quy tắc `applyRules`; chốt ở bất kỳ vòng nào; nhảy vòng khi thấy f + 1 validator ở vòng cao hơn; thời gian chờ tăng dần; không tạo block rỗng.
- Phiếu và đề xuất có chữ ký, có `chainId`; phát hiện leader gửi hai đề xuất, validator bỏ hai phiếu.
- Bộ ký chống ký đôi (`signer-state.json`), nhật ký khoá (`consensus-lock.json`).
- Sáu cửa kiểm tra block; vì sao `stateRoot` nằm trong header; ghi SQLite nguyên tử; kiểm toán `verifyChain`.
- Kiểm thử đột biến: tắt dòng khoá → kiểm thử phân nhánh thất bại.

**Màn demo:** `cli watch` thấy từng bước. Tắt node đang là leader → `⏰ HẾT GIỜ` → `⏰ ĐỔI LEADER` → vẫn
chốt với 3 chữ ký. Bật lại → node nạp từ SQLite và đồng bộ. Chạy `npx vitest run tests/consensus.test.ts`.

## Thành viên 2 — Nguyễn Hải Ninh: Sổ cái nghiệp vụ, ví ★

**Phải nói được:**

- Ed25519, địa chỉ từ khoá công khai, ví mã hoá PBKDF2 + AES-GCM (`keys.ts`, `keystore.ts`).
- Số tiền là chuỗi số nguyên + BigInt (`amount.ts`).
- Hai lớp kiểm tra giao dịch: tự thân (`transaction.ts`) và theo sổ cái (`state.ts`).
- Tám loại giao dịch. Chỉ bên phát hành được `mint`. `paymentId` chống ghi trùng.
- PvP: ký quỹ khi chào; hai vế chuyển trong cùng một giao dịch; thất bại thì không vế nào chạy.
- Quản trị: đề xuất, phê duyệt, đủ 3/4 thì kiểm tra lại và thực thi. Thêm validator thì quorum đổi.
- Mempool có trạng thái chờ. Bất biến: tổng cung = số dư + ký quỹ.

**Màn demo:** `mint` → `transfer` có `paymentId` → gửi trùng bị từ chối → `swap-offer` (xem tiền bị khoá)
→ `swap-accept` → PvP thiếu tiền bị từ chối → `swap-cancel` hoàn tiền. Kịch bản chi tiết:
[`KICHBAN/KICH-BAN-TV2-NINH.md`](../KICHBAN/KICH-BAN-TV2-NINH.md).

## Thành viên 3 — Nguyễn Hữu Quân: Cấu trúc dữ liệu nền

**Phải nói được:**

- Các kiểu dữ liệu chính trong `types.ts`: giao dịch, block (header + giao dịch + phiếu), phiếu, đề xuất.
- JSON chuẩn hoá: cùng dữ liệu thì cùng mã băm trên mọi máy (`hash.ts`).
- Cây Merkle, cách xử lý số phần tử lẻ, bằng chứng Merkle (`merkle.ts`).
- Các trường của header. Mã băm block = SHA-256(header), không gồm phiếu (`block.ts`).
- Công thức N = 3f + 1, quorum = ⌊2N/3⌋ + 1, leader = `validators[(h + r) mod N]` (`validatorSet.ts`).
- Vì sao sửa một con số trong block cũ là bị phát hiện ngay: mã băm giao dịch không còn khớp nội dung.

**Màn demo:** `cli block latest` (chỉ vào header, `txRoot`, phiếu precommit) → `cli tx <hash>` (bằng
chứng Merkle hợp lệ) → `tamper 1` trên node kiểm toán → `verify` báo đúng block và giao dịch bị sửa.

## Thành viên 4 — Trần Văn Hồng Quân: Node, P2P, vận hành và giao diện

**Phải nói được:**

- Lắp ráp node (`node.ts`); đồng bộ kéo, không cần tin peer; xác thực P2P (`auth.ts`); lỗi thứ tự nonce khi lan truyền song song và cách sửa (`p2p.ts`).
- Mỗi node chạy từ một file `config.json`; `npm run testnet` sinh khoá ngẫu nhiên, genesis, cấu hình, ví mã hoá, `docker-compose.yml` (`config/*`).
- Khởi động và dừng node an toàn (`main.ts`); chạy bằng Docker (`Dockerfile`).
- REST API cho ngân hàng, token, giới hạn tần suất, SSE cho giao diện (`api.ts`).
- Giao diện web: ví giải mã và ký ngay trong trình duyệt bằng WebCrypto, khoá không gửi lên node (`web/app.js`).
- CLI: mở ví, hỏi nonce, ký tại máy, gửi `POST /tx` rồi chờ chốt; `watch` và `scenario` (`cli/index.ts`).
- Demo tường thuật 8 màn (`demo.ts`).

**Màn demo:** giao diện web: mở ví bank-vn, chuyển tiền, block mới hiện ngay; (tuỳ chọn) `docker compose up`;
chạy `npm test` (66 kiểm thử) rồi kết luận.

---

## Thứ tự trình bày (~20 phút)

| # | Ai | Nội dung | Thời gian |
|---|---|---|---|
| — | Cả nhóm | **Chuẩn bị:** `npm run testnet -- --force`, `npm run start:all`, mở `cli watch` và giao diện web | — |
| 1 | TV1 — Phúc | Mở đầu: bài toán, động lực, kiến trúc, phân công | 2' |
| 2 | TV2 — Ninh | Phát hành, chuyển tiền, `paymentId`, PvP thành công và thất bại | 5' |
| 3 | TV3 — Hữu Quân | Block vừa tạo trông thế nào: header, băm, Merkle; sửa trộm → kiểm toán phát hiện | 3' |
| 4 | TV1 — Phúc | Hai vòng phiếu trên `watch`, khoá block, tắt leader, khởi động lại và đồng bộ | 6' |
| 5 | TV4 — Hồng Quân | Giao diện web, Docker, `npm test`, kết luận | 4' |
| — | Cả nhóm | Vấn đáp: mỗi người trả lời phần mình, ai cũng nói được Phần chung | |

Kịch bản lệnh chi tiết: [`KICH-BAN-DEMO.md`](KICH-BAN-DEMO.md). Câu hỏi luyện tập: [`CAU-HOI-VAN-DAP.md`](CAU-HOI-VAN-DAP.md).

---

## Quy tắc làm việc trên Git

- Mỗi người tự commit bằng tài khoản của mình khi sửa file mình phụ trách.
- Lời commit ghi rõ phần, ví dụ `TV2: thêm kiểm thử PvP hết hạn`, `TV1: chú thích quy tắc đề xuất lại`.
- Trước khi đẩy code: `npm run typecheck && npm test`.
- **Báo cáo chỉ sửa trong `report/baocao.md`**, rồi chạy `npm run report`. Không sửa trực tiếp file `.docx`.
- Không commit thư mục `testnet/` vì nó chứa khoá bí mật.
- Trước buổi trình bày, mỗi người tự chạy màn demo của mình ít nhất một lần trên máy sẽ dùng để chiếu.
