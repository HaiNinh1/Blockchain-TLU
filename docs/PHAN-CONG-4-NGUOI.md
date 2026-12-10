# Phân công 4 thành viên

Mỗi người **sở hữu một nhóm file + một file test riêng**, khối lượng code tương đương nhau,
có **một phần trình bày 4–6 phút** và **một màn demo riêng trên mạng thật**.
Khi vấn đáp, mỗi người mở đúng file của mình — nhưng **ai cũng phải nắm Phần chung** bên dưới,
vì thầy có thể hỏi bất kỳ ai về bức tranh tổng thể.

---

## Bảng tổng — chia việc đã cân bằng

| | Người | Chủ đề | File phụ trách | Dòng code | Test | Trình bày |
|---|---|---|---|---|---|---|
| **TV1** | **Nguyễn Hồng Phúc** (nhóm trưởng) | Cấu trúc dữ liệu, toàn vẹn chuỗi, tập validator **+ mở đầu giới thiệu đề tài** | `src/core/*` (hash, merkle, block, blockchain), `src/types.ts`, `src/consensus/validatorSet.ts` | ~620 | `core.test.ts` (16 test) | Mở đầu + màn "sửa trộm block" |
| **TV2** | **Nguyễn Hải Ninh** | Ví, chữ ký số, giao dịch, phía người dùng | `src/wallet/*` (keys, transaction, state, mempool), `src/config/genesis.ts`, `src/cli/index.ts` | ~710 | `wallet.test.ts` (17 test) | Màn "gửi giao dịch" |
| **TV3** | **Nguyễn Hữu Quân** | Đồng thuận bỏ phiếu ★ trọng tâm đề bài | `src/consensus/vote.ts`, `src/consensus/engine.ts` | ~630 | `consensus.test.ts` (11 test) | Màn "bỏ phiếu" + "tắt leader" |
| **TV4** | **Trần Văn Hồng Quân** | Mạng P2P, lắp ghép node, vận hành **+ kết luận** | `src/network/*` (p2p, node, api), `src/main.ts`, `src/demo.ts`, `scripts/*.sh` | ~700 | `network.test.ts` (11 test) | Khởi động mạng, đồng bộ, dừng an toàn, kết luận |

**Vì sao chia như vậy là hợp lý:**
- **TV1** gánh **phần mở đầu**: giới thiệu đề tài và kiến trúc cho thầy hiểu trước khi vào chi tiết.
  Nhận thêm `types.ts` vì đó chính là "hình dạng dữ liệu" (giao dịch, block, phiếu) — đúng chuyên môn cấu trúc dữ liệu.
  Nhận thêm `validatorSet.ts` — phần dễ nhất của đồng thuận, chỉ là vài công thức (quorum, số node hỏng
  chịu được, ai là leader) — để san bớt độ khó cho TV3. Phần code core vốn dễ, nên TV1 gánh thêm hợp lý.
- **TV2** nhận thêm `cli/index.ts` vì CLI chính là **cái ví của người dùng**: nơi khoá riêng được dùng để ký giao dịch.
  `genesis.ts` khai báo ví demo và số dư ban đầu — cũng thuộc về ví.
- **TV3** chỉ giữ `vote.ts` + `engine.ts` vì `engine.ts` là file khó nhất dự án và là trọng tâm đề bài.
  TV3 **dùng** các công thức của TV1 (quorum, leader) nhưng không phải giải thích cách tính.
- **TV4** nhận `main.ts` (khởi động node) và `demo.ts` (dựng 4 node trong một tiến trình) vì cả hai đều là
  chuyện **lắp ghép và vận hành mạng**. TV4 chốt lại bằng phần kết luận.

### Độ khó từng phần (sau khi đã cân lại)

| Người | Độ khó | Chỗ khó nhất |
|---|---|---|
| **TV3** | ★★★★☆ — **khó nhất** | `engine.ts`: 4 pha, nhiều vòng, đồng hồ hết giờ, bản tin đến sớm; lý thuyết "vì sao 2 vòng phiếu" |
| **TV4** | ★★★☆☆ | Code bất đồng bộ (`async/await`), gửi-và-quên, đồng bộ chuỗi |
| **TV2** | ★★★☆☆ | Chữ ký số; áp dụng block "tất cả hoặc không"; mempool trừ cả tiền đang chờ |
| **TV1** | ★★★☆☆ | Cây Merkle (số lẻ nhân đôi), công thức N = 3f + 1; phải mở đầu cho cả nhóm |

👉 **Giao TV3 cho bạn nắm vững nhất nhóm.** Đề bài là về đồng thuận nên thầy hỏi phần này nhiều nhất —
3 bạn còn lại cũng nên đọc qua 4 pha bỏ phiếu (Phần chung mục 2, bước ⑤ ⑥).

---

## ⭐ PHẦN CHUNG — ai cũng phải nói được (thầy hỏi ai cũng trả lời được)

### 1. Đề tài này là gì? (nói trong 30 giây)

> Nhóm em xây một **blockchain thu nhỏ** chạy trên **4 máy (node) độc lập**. Điểm chính của đề là
> **cơ chế đồng thuận bằng bỏ phiếu** thay cho đào coin: một block chỉ được ghi vào chuỗi khi
> **ít nhất 3/4 validator ký tên đồng ý**, qua 2 vòng bỏ phiếu (prevote → precommit).
> Chữ ký của họ được đính kèm block làm **bằng chứng**, ai cũng kiểm tra lại được.
> Hệ thống vẫn chạy khi **1 node chết**, và **dừng an toàn** (không ghi sai) khi 2 node chết.

### 2. Hành trình của MỘT giao dịch — 8 bước, đi qua cả 4 người

```
 ① TV2  cli/index.ts         Alice gõ lệnh chuyển 100 cho Bob → CLI KÝ bằng khoá riêng ngay tại máy
 ② TV4  network/api.ts       Node nhận giao dịch đã ký qua POST /tx
 ③ TV2  wallet/mempool.ts    Kiểm tra chữ ký, nonce, số dư → cho vào phòng chờ (mempool)
 ④ TV4  network/p2p.ts       Lan truyền giao dịch cho 3 node còn lại
 ⑤ TV3  consensus/engine.ts  Leader gom giao dịch → tạo block → ĐỀ XUẤT cho cả mạng
 ⑥ TV3  consensus/engine.ts  Mọi node tự kiểm tra → PREVOTE → đủ 3/4 → PRECOMMIT → đủ 3/4 → CHỐT
 ⑦ TV1  core/blockchain.ts   Cửa kiểm tra cuối: hash, prevHash, đủ chữ ký → nối block vào chuỗi
 ⑧ TV2  wallet/state.ts      Trừ tiền Alice, cộng tiền Bob, trả phí cho leader
```

Thuộc lòng sơ đồ này là trả lời được câu "code chạy như thế nào?". Chi tiết từng hàm ở
[`LUONG-CHAY-CODE.md`](LUONG-CHAY-CODE.md).

### 3. Ba con số phải nhớ

| Con số | Ý nghĩa |
|---|---|
| **N = 4** | 4 validator (v1–v4), cổng 4001–4004 |
| **quorum = 3** | Cần ≥ 3/4 phiếu để thông qua (công thức ⌊2N/3⌋ + 1) |
| **f = 1** | Chịu được tối đa 1 node hỏng (công thức N = 3f + 1) |

---

## Thành viên 1 — Nguyễn Hồng Phúc (nhóm trưởng): Cấu trúc dữ liệu & toàn vẹn chuỗi (+ mở đầu)

**File:** `src/types.ts`, `src/core/hash.ts`, `merkle.ts`, `block.ts`, `blockchain.ts`,
`src/consensus/validatorSet.ts`, `tests/core.test.ts`

**Phần mở đầu (~2 phút):** giới thiệu đề tài (Phần chung mục 1), vẽ kiến trúc 4 tầng trong README,
nói ai phụ trách tầng nào, nêu **3 con số** N = 4, quorum = 3, f = 1, rồi vào phần demo của mình.

**Phải hiểu và giải thích được:**
- `types.ts`: 5 kiểu dữ liệu chính — Transaction, Block, Vote, ValidatorInfo, P2PMessage.
- Hàm băm SHA-256: một chiều, đổi 1 ký tự là hash đổi hoàn toàn.
- **Canonical JSON** (`hash.ts › canonicalize`): vì sao phải sắp xếp key trước khi băm.
- **Cây Merkle**: gộp N giao dịch thành 1 hash; số lẻ thì nhân đôi node cuối.
- **Block**: header + giao dịch + `commitVotes`. Vì sao `commitVotes` **không** nằm trong hash.
- **Chuỗi**: `prevHash` tạo liên kết; điều kiện trong `validateCandidate`.
- **`verifyChain`**: duyệt lại cả chuỗi — kiểm tra hash, liên kết, **chữ ký từng giao dịch**, đủ 2/3 phiếu.
- **Tập validator** (`validatorSet.ts`):
  - **N = 3f + 1** → 4 node chịu được 1 node hỏng (`faultTolerance`).
  - **quorum = ⌊2N/3⌋ + 1 = 3** (`quorum`).
  - **Leader luân phiên** `(height + round) % N` (`leaderFor`): đổi chiều cao thì đổi leader (không ai độc quyền),
    đổi round thì đổi leader (leader chết có người thay).

**Màn demo của TV1 — sửa trộm lịch sử:**
```bash
npm run cli -- tamper 1                               # giả làm kẻ xấu sửa block #1 trên node v1
npm run cli -- verify                                 # ✘ LỖI: Block #1, giao dịch ...: Hash giao dịch không khớp nội dung
npm run cli -- verify --node http://127.0.0.1:4002    # ✔ node v2 vẫn hợp lệ
```
> Nói: "Kẻ xấu chỉ sửa được bản sao của chính mình, và bị phát hiện ngay. Các node khác vẫn giữ
> bản đúng, nên không lừa được ai."
> Sau đó **bắt buộc** tắt rồi bật lại node v1 để nó tự đồng bộ lại chuỗi đúng, rồi mới sang màn sau.

---

## Thành viên 2 — Nguyễn Hải Ninh: Ví, chữ ký số, giao dịch

**File:** `src/wallet/keys.ts`, `transaction.ts`, `state.ts`, `mempool.ts`, `src/config/genesis.ts`,
`src/cli/index.ts`, `tests/wallet.test.ts`

**Phải hiểu và giải thích được:**
- **Ed25519**: khoá riêng để ký, khoá công khai để xác minh; không suy ngược được.
- **Địa chỉ ví** = 20 byte đầu của SHA-256(public key).
- **Genesis**: khoá sinh tất định từ mật khẩu để cả nhóm ra cùng địa chỉ (hệ thật không làm vậy);
  mỗi ví demo có sẵn 1000.
- **CLI = ví người dùng**: ký **tại máy**, chỉ gửi giao dịch đã ký lên node; khoá riêng không đi qua mạng.
  Cách CLI tính `nonce` (`nextNonce`).
- **Ký giao dịch**: chỉ ký phần nội dung, không ký chính chữ ký.
- **Nonce** chống gửi lại giao dịch cũ (replay attack).
- **World state**: blockchain lưu *lịch sử*, state là *kết quả*. Áp dụng block kiểu "tất cả hoặc không".
- **Mempool**: phòng chờ, kiểm tra số dư *đã trừ phần đang chờ*, ưu tiên phí cao.

**Màn demo của TV2:**
```bash
npm run cli -- wallets
npm run cli -- tx alice carol 50
npm run cli -- mempool      # gõ ngay, trước khi block được chốt
npm run cli -- balances
```

---

## Thành viên 3 — Nguyễn Hữu Quân: Cơ chế đồng thuận bỏ phiếu ★ trọng tâm đề bài

**File:** `src/consensus/vote.ts`, `engine.ts`, `tests/consensus.test.ts`

**Phải hiểu và giải thích được:**
- **Bài toán các vị tướng Byzantine**: vì sao phải bỏ phiếu khi có thể có node gian lận.
- **Vì sao ngưỡng là 2/3 chứ không phải quá bán** → hai tập 2/3 luôn giao nhau ở ≥ 1 node trung thực
  ⇒ không thể có hai block cùng được chốt. (Cách *tính* quorum và leader là phần của TV1.)
- **4 pha** Propose → Prevote → Precommit → Commit; **vì sao cần 2 vòng phiếu**.
- **Phiếu trắng (NIL)**: "tôi còn sống nhưng không đồng ý" — khác với im lặng.
- **View change**: hết giờ → round + 1 → leader mới.
- **Chống gian lận phiếu**: người ngoài, mạo danh, bỏ phiếu 2 lần (`vote.ts › verifyVote`, `tallyVotes`).
- **Bản tin đến sớm** (`futureVotes`): node chậm nhận phiếu của block sau → cất đi, xử lý khi tới lượt.

**Màn demo của TV3:** chỉ 4 dòng log ① → ④ trên màn hình, chạy `npm run cli -- consensus`;
rồi tắt node đang là leader → xem log `⏰ ĐỔI LEADER` → block vẫn được tạo.

---

## Thành viên 4 — Trần Văn Hồng Quân: Mạng P2P, lắp ghép node, vận hành (+ kết luận)

**File:** `src/network/p2p.ts`, `node.ts`, `api.ts`, `src/main.ts`, `src/demo.ts`, `scripts/*.sh`,
`tests/network.test.ts`

**Phải hiểu và giải thích được:**
- **`main.ts`**: 5 bước khởi động một node (đọc id → lấy khoá → dựng node → mở API → chạy đồng thuận).
- **`node.ts`**: lắp 4 module của 4 người thành một node; xử lý 3 loại bản tin (proposal, vote, tx).
- **Phi tập trung**: 4 tiến trình độc lập, không có máy chủ trung tâm, mỗi node giữ bản sao đầy đủ.
- **Gossip "gửi và quên"**: mô phỏng mạng thật có thể mất gói; hệ vẫn chạy nhờ timeout + đồng bộ.
- **Đồng bộ (`syncWithPeers`)**: node tụt hậu tải block về và **kiểm tra lại đủ chữ ký** — không tin ai.
- **API tách 2 nhóm**: `/p2p/*` cho node nói với node; phần còn lại cho người dùng.
- **`demo.ts`**: dựng 4 node trong một tiến trình, thay HTTP bằng gọi hàm trực tiếp — logic đồng thuận y hệt.

**Màn demo của TV4:** bật lại node vừa tắt ở màn của TV3 → tự đồng bộ; tắt 2 node → mạng dừng an toàn;
`npm test` (55 test). **Kết luận:** tóm tắt những gì hệ làm được và còn thiếu (câu 25 trong
[`CAU-HOI-VAN-DAP.md`](CAU-HOI-VAN-DAP.md)).

---

## Thứ tự trình bày (~20 phút)

| # | Ai | Nội dung | Thời gian |
|---|---|---|---|
| — | Cả nhóm | **Chuẩn bị trước giờ:** bật 4 node, gửi sẵn 1 giao dịch để có block #1 | — |
| 1 | TV1 — Phúc | Giới thiệu đề tài, kiến trúc 4 tầng, 3 con số; block, bằng chứng đồng thuận; **sửa trộm → verify phát hiện** | 5' |
| 2 | TV2 — Ninh | Ví, ký giao dịch tại máy, mempool, nonce chống gửi lại, số dư | 4' |
| 3 | TV3 — Hữu Quân | 4 pha bỏ phiếu trên log, `consensus`; tắt leader → đổi leader | 5' |
| 4 | TV4 — Hồng Quân | Bật lại node → tự đồng bộ; tắt 2 node → dừng an toàn; `npm test`; kết luận | 5' |
| — | Cả nhóm | Vấn đáp — mỗi người trả lời phần mình, ai cũng nói được Phần chung | |

Kịch bản lệnh chi tiết: [`KICH-BAN-DEMO.md`](KICH-BAN-DEMO.md).

---

## Quy tắc làm việc trên Git

Thầy có thể xem lịch sử commit để biết ai làm gì. Vì vậy:
- **Mỗi người tự commit bằng tài khoản GitHub của mình** khi sửa file mình phụ trách
  (thêm chú thích, thêm test, sửa lỗi...).
- Lời commit ghi rõ phần: ví dụ `TV2: thêm test chống replay`, `TV3: giải thích view change`.
- Trước khi trình bày, mỗi người **tự chạy `npm test` và tự chạy màn demo của mình** ít nhất một lần.
