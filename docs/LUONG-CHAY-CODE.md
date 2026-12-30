# Luồng chạy của code — truy vết từng bước

Tài liệu này trả lời câu: *gõ lệnh này thì code chạy qua file nào, hàm nào, theo thứ tự nào?*
Tên hàm ghi đúng như trong mã nguồn, có thể tìm bằng Ctrl+F.

## Cách nhanh nhất để thấy toàn bộ luồng

```bash
npm run demo                     # 8 màn trong một tiến trình, log tiếng Việt từng bước
# hoặc mạng thật:
npm run testnet && npm run start:all
npm run cli -- watch             # cửa sổ 1: theo dõi đồng thuận
npm run cli -- scenario          # cửa sổ 2: chạy kịch bản nghiệp vụ
npm run logs                     # cửa sổ 3: log của cả 5 node
```

---

## LUỒNG 1 — Khởi động một node

`npm run node -- testnet/nodes/vn/config.json` → `src/main.ts › main()`

| # | Việc | Ở đâu |
|---|---|---|
| ① | Đọc cấu hình, ghép đường dẫn tương đối theo thư mục của file cấu hình, áp biến môi trường (`PORT`, `DATA_DIR`…) | `config/config.ts › loadNodeConfig` |
| ② | Đọc và kiểm tra `genesis.json` | `config/genesis.ts › loadGenesis`, `validateGenesisDoc` |
| ③ | Đọc khoá node (giải mã nếu có `NODE_KEY_PASSWORD`) | `ledger/keystore.ts › loadKeyPair` |
| ④ | Mở `data/chain.db` (WAL, `synchronous=FULL`) | `core/storage.ts › SqliteBlockStore` |
| ⑤ | Lắp node: dựng `Blockchain` từ genesis. Nếu đĩa đã có dữ liệu thì **so mã băm genesis** (khác mạng → dừng) rồi nạp ảnh chụp sổ cái mới nhất | `network/node.ts › constructor` → `core/blockchain.ts › constructor` |
| ⑥ | Tạo `Mempool`, `PrivValidator` (đọc `signer-state.json`), `ConsensusEngine` (đọc `consensus-lock.json`), `HttpTransport` (danh sách peer lấy từ tập validator trên chuỗi) | `network/node.ts › constructor` |
| ⑦ | Mở REST API và giao diện web | `network/api.ts › startApi` |
| ⑧ | Bắt đầu: đồng thuận vào chiều cao kế tiếp, hẹn giờ đồng bộ (3 giây) và gửi lại giao dịch đang chờ (5 giây) | `BlockchainNode.start` → `ConsensusEngine.start` → `startHeight` |
| ⑨ | Ctrl+C / SIGTERM: dừng đồng thuận, đóng API, đóng CSDL | `main.ts › shutdown` |

Node quan sát (`auditor`) đi cùng luồng, nhưng `startHeight` thấy mình không có trong tập validator nên
chỉ ghi `QUAN SÁT` và không bỏ phiếu. Dữ liệu của nó đến từ đồng bộ (Luồng 6).

---

## LUỒNG 2 — Gửi một lệnh chuyển tiền (luồng quan trọng nhất)

`npm run cli -- transfer --from bank-vn --to bank-th --currency VND --amount 250000000 --payment-id INV-001`

### Giai đoạn A — Tại máy ngân hàng (chưa đụng tới mạng)

| # | Việc | Ở đâu |
|---|---|---|
| A1 | Đọc file ví `testnet/wallets/bank-vn.json`, giải mã bằng mật khẩu (PBKDF2 600.000 vòng + AES-256-GCM) | `cli/index.ts › signerKey` → `ledger/keystore.ts › decryptKey` |
| A2 | Đổi `250000000` sang đơn vị nhỏ nhất theo số chữ số thập phân của VND (0) | `ledger/amount.ts › parseUnits` |
| A3 | Hỏi node `chainId` và `nextNonce` của tài khoản | `GET /status`, `GET /accounts/:address` |
| A4 | Dựng giao dịch, JSON chuẩn hoá, băm SHA-256, ký Ed25519 | `ledger/transaction.ts › createTransaction` → `txSignBytes` → `ledger/keys.ts › signMessage` |
| A5 | Gửi `POST /tx` | `cli/index.ts › send` |

Giao diện web làm đúng các bước này bằng WebCrypto trong `web/app.js › signTx`. Khoá không rời trình duyệt.

### Giai đoạn B — Node nhận giao dịch

| # | Việc | Ở đâu |
|---|---|---|
| B1 | Giới hạn tần suất theo IP, kiểm tra token nếu bật | `network/api.ts › rateLimit`, `requireToken` |
| B2 | Bỏ qua nếu đã có trong hàng đợi; từ chối nếu đã nằm trong block | `network/node.ts › submitTransaction` |
| B3 | **Lớp 1 — tự thân:** định dạng, `chainId`, mã băm, chữ ký, khoá công khai khớp địa chỉ | `ledger/transaction.ts › validateTransaction` |
| B4 | **Lớp 2 — theo sổ cái:** áp dụng thử lên *trạng thái chờ* (sổ cái + các giao dịch đang chờ trước nó): nonce đúng kế tiếp, là thành viên, không bị đóng băng, đủ số dư, `paymentId` chưa dùng | `ledger/mempool.ts › add` → `ledger/state.ts › applyTransaction` |
| B5 | Lan truyền cho các validator khác qua **hàng đợi giữ thứ tự cho từng peer** | `network/p2p.ts › broadcast` → `enqueueTx` → `drain` |
| B6 | Báo bộ máy đồng thuận có việc | `ConsensusEngine.notifyNewTransaction` |
| B7 | Trả `{ ok: true, hash, status: 'pending' }` | `network/api.ts` |

Peer nhận bản tin ở `POST /p2p/message` → kiểm chữ ký node (`network/auth.ts › verifyRequest`) →
`BlockchainNode.handleMessage` → `submitTransaction(tx, false)` (lặp lại B2–B4, không lan truyền tiếp).

### Giai đoạn C — Đồng thuận (trọng tâm đề bài)

Ví dụ block #5, vòng 0: leader = `validators[(5 + 0) mod 4]` trên danh sách sắp theo id `my, sg, th, vn` → `sg`.

| # | Ai | Việc | Ở đâu |
|---|---|---|---|
| C1 | Leader `sg` | Chờ `proposeDelayMs` (300 ms) để gom thêm giao dịch | `notifyNewTransaction` → `schedule('build')` |
| C2 | Leader | Lấy tối đa 200 giao dịch theo thứ tự đến, áp dụng thử lên bản sao sổ cái, bỏ giao dịch hỏng, tính `txRoot` và `stateRoot`, ký block | `buildAndPropose` → `Blockchain.buildBlock` → `core/block.ts › createBlock`, `signBlock` |
| C3 | Leader | Ký đề xuất qua bộ ký chống ký đôi, phát cho cả mạng. Log `① ĐỀ XUẤT` | `propose` → `PrivValidator.sign` → `broadcast` |
| C4 | Mọi validator | Xác minh đề xuất: đúng leader, chữ ký đúng | `handleProposal` → `addProposal` → `consensus/proposal.ts › verifyProposal` |
| C5 | Mọi validator | Kiểm block 5 cửa (cấu trúc · vị trí · thời gian · validator · áp dụng thử lên bản sao sổ cái, so `stateRoot`). Hợp lệ và không bị khoá vào block khác → prevote block, ngược lại prevote NIL. Log `② PREVOTE` hoặc `② PHIẾU TRẮNG` | `applyRules` → `tryPrevoteNewBlock` → `isValid` → `Blockchain.validateCandidate`, rồi `prevote` → `castVote` |
| C6 | Mọi validator | Nhận phiếu, kiểm chữ ký, chặn phiếu trùng (một người hai phiếu khác nhau → `⚠ GIAN LẬN`) | `handleVote` → `addVote` → `consensus/vote.ts › verifyVote` |
| C7 | Mọi validator | Thấy ≥ 3 prevote cho block → **KHOÁ** block (ghi `consensus-lock.json`) và precommit. Log `③ PRECOMMIT` | `applyRules` → `tryLockAndPrecommit` → `precommit` → `saveLock` |
| C8 | Mọi validator | Thấy ≥ 3 precommit cho block ở **bất kỳ vòng nào** → chốt | `applyRules` → `tryCommitBlock` → `decide` |
| C9 | Mọi validator | `commitBlock`: chạy lại 5 cửa + cửa 6 (bằng chứng trên 2/3 precommit hợp lệ), ghi block + ảnh chụp sổ cái + chỉ mục giao dịch trong **một** giao dịch SQLite. Log `④ CHỐT BLOCK ✔` | `Blockchain.commitBlock` → `vote.ts › verifyCommitProof` → `SqliteBlockStore.saveBlock` |
| C10 | Mọi validator | Bỏ giao dịch đã vào block khỏi hàng đợi, kiểm lại phần còn lại, sang chiều cao kế tiếp sau 300 ms | `Mempool.update` → `startHeight(h + 1)` |

Trong lúc đó, API phát sự kiện `block` qua `/events` (SSE). Giao diện web và `cli watch` cập nhật ngay.

### Giai đoạn D — Ngân hàng xác nhận

CLI hỏi `GET /txs/:hash` mỗi 400 ms. Khi thấy `committed`, in số block và thời gian
(thường 0,4–0,8 giây). Kết quả trả về kèm **bằng chứng Merkle**, nên ngân hàng tự kiểm được giao dịch
nằm trong block mà không cần tải cả block (`core/merkle.ts › merkleProof`, `verifyMerkleProof`).

---

## LUỒNG 3 — Hoán đổi ngoại tệ PvP

| # | Lệnh | Sổ cái làm gì (`ledger/state.ts`: `applySwapOffer`, `applySwapAccept`, `applySwapCancel`) |
|---|---|---|
| 1 | `swap-offer --from bank-vn --to bank-th --give 100000000:VND --receive 130000:THB` | Kiểm tra hai bên là thành viên đang hoạt động, hai đồng tiền khác nhau, hạn trong tương lai. **Trừ 100 triệu VND của bank-vn vào ký quỹ** của lệnh chào. Mã lệnh chào = mã băm giao dịch |
| 2 | `swap-accept --from bank-th --offer <mã>` | Chỉ đúng đối tác được chỉ định, lệnh còn hạn. Trong **cùng một giao dịch**: trừ 130.000 THB của bank-th → cộng cho bank-vn, chuyển VND ký quỹ → bank-th, xoá lệnh chào |
| 2' | bank-th thiếu THB | Kiểm tra số dư **trước khi** chuyển vế nào → lỗi *"Số dư THB không đủ … — không vế nào được chuyển"*. VND vẫn nằm trong ký quỹ |
| 3 | `swap-cancel --from bank-vn --offer <mã>` | Một trong hai bên của lệnh chào huỷ (kể cả khi đã hết hạn; người ngoài cuộc không huỷ được) → hoàn VND ký quỹ cho người chào |

Tính "tất cả hoặc không" có ở hai mức:

- **Một giao dịch** (`applyTransaction`): kiểm tra **đủ mọi điều kiện trước**, rồi mới ghi. Sai điều kiện nào
  thì trả lý do ngay khi chưa sửa gì, nên sổ cái không đổi.
- **Một block** (`core/blockchain.ts › executeBlock`): áp dụng lần lượt từng giao dịch lên **bản sao** (`clone()`) của sổ cái.
  Một giao dịch lỗi thì bỏ cả bản sao. Chỉ khi chốt, `commitBlock` mới thay sổ cái cũ bằng bản sao đó.

---

## LUỒNG 4 — Quản trị liên minh (đóng băng một tài khoản)

| # | Lệnh | Ở đâu |
|---|---|---|
| 1 | `gov-propose --from node-vn --action freeze --member bank-th --reason "AML"` | CLI dùng **khoá node** `testnet/nodes/vn/node-key.json` → `buildGovAction` → giao dịch `gov_propose` |
| 2 | Sổ cái kiểm tra người gửi là validator, hành động hợp lệ ngay lúc này, tạo đề xuất với 1 phiếu đồng ý | `state.ts › applyGovPropose` → `checkGovAction` → `recordApproval` |
| 3 | `gov-approve --from node-th --proposal <mã>` → 2 phiếu | `applyGovApprove` → `recordApproval` |
| 4 | `gov-approve --from node-sg …` → 3 phiếu = quorum. **Kiểm tra lại** hành động với trạng thái hiện tại rồi thực thi trong cùng block | `recordApproval` → `checkGovAction` → `executeGov` |

Nếu hành động là thêm hoặc bớt validator thì `commitBlock` dựng lại `ValidatorSet` từ sổ cái
mới. Từ block kế tiếp, quorum và thứ tự leader theo tập mới, và `HttpTransport` tự thấy peer mới.

---

## LUỒNG 5 — Leader chết, mạng tự đổi leader

Tắt node `sg` đúng lúc nó là leader của block #5 vòng 0:

| Thời điểm | Việc | Ở đâu |
|---|---|---|
| t = 0 | Ba node còn lại có giao dịch chờ nhưng không nhận được đề xuất | `ensureProposeTimer` hẹn `timeoutProposeMs` (3 s) |
| t ≈ 3 s | `⏰ HẾT GIỜ` → prevote NIL | `onTimeout('propose')` |
| | Thấy 3 prevote NIL → precommit NIL | `applyRules` |
| | Thấy 3 precommit (lẫn lộn) → hẹn `timeoutPrecommitMs` (1 s) | `schedule('precommit')` |
| t ≈ 4 s | `⏰ ĐỔI LEADER` → vòng 1, leader = `validators[(5 + 1) mod 4]` = `th` | `onTimeout('precommit')` → `startRound(1)` |
| | `th` đề xuất, 3 phiếu đủ quorum → chốt ở vòng 1 | Luồng 2, giai đoạn C |

Mỗi vòng sau chờ lâu hơn 500 ms (`timeoutDeltaMs`), nên khi mạng chậm thì các vòng sau vẫn đủ thời gian.
Nếu tắt **2/4** node thì chỉ còn 2 phiếu < 3: mạng **dừng**, không tạo block nào. Đó là lựa chọn an
toàn có chủ đích (kiểm thử `HỎNG 2 NODE` trong `tests/consensus.test.ts`).

**Nhảy vòng.** Một node bị chậm thấy ≥ f + 1 = 2 validator đã ở vòng cao hơn thì nhảy theo ngay, không
chờ hết giờ (`findSkipRound`, log `⏩ NHẢY VÒNG`).

**Khoá giữ an toàn khi đổi leader.** Xem kịch bản phân nhánh ở `docs/KIEN-TRUC-HE-THONG.md` mục 5 và
kiểm thử `KỊCH BẢN PHÂN NHÁNH CỦA BẢN CŨ`.

---

## LUỒNG 6 — Node khởi động lại và bắt kịp mạng

| # | Việc | Ở đâu |
|---|---|---|
| 1 | Nạp chiều cao và sổ cái từ `chain.db`. Không phải phát lại từ đầu | `core/blockchain.ts › constructor` → `store.loadState` |
| 2 | Nạp khoá từ `consensus-lock.json`, vòng đã ký từ `signer-state.json` → không ký mâu thuẫn với điều đã ký trước khi tắt | `ConsensusEngine.startHeight(…, restoring = true)` |
| 3 | Mỗi 3 giây (và ngay khi nhận bản tin của chiều cao cao hơn): hỏi `GET /p2p/status` từng peer | `BlockchainNode.syncOnce`, `requestSync` |
| 4 | Peer nào cao hơn thì tải `GET /p2p/blocks?from=…` (100 block một trang) | `HttpTransport.blocks` |
| 5 | **Từng block đi qua `commitBlock`** với đủ 6 cửa, kể cả bằng chứng trên 2/3 chữ ký. Không tin peer: block giả bị từ chối, node chuyển sang peer khác | `syncOnce` |
| 6 | Báo bộ máy đồng thuận nhảy lên chiều cao mới | `notifyChainAdvanced` |

---

## LUỒNG 7 — Sửa trộm dữ liệu, kiểm toán phát hiện

```bash
npm run cli -- tamper 1 --node http://127.0.0.1:4005
npm run cli -- verify   --node http://127.0.0.1:4005
```

| # | Việc | Ở đâu |
|---|---|---|
| 1 | Mô phỏng kẻ có quyền ghi đĩa: đổi số tiền của giao dịch chuyển/phát hành đầu tiên trong block #1 thành `999999999999`, ghi đè thẳng vào SQLite (không đi qua kiểm tra nào) | `POST /demo/tamper/:height` → `Blockchain.tamperForDemo` → `store.overwriteBlockForDemo` |
| 2 | Kiểm toán: dựng lại sổ cái từ `genesis.json`, đọc từng block từ đĩa (200 block một trang) và kiểm: cấu trúc, Merkle root, mã băm block, `prevHash`, thời gian tăng, `validatorsHash`, chữ ký người tạo block, bằng chứng 2/3, rồi **áp dụng lại từng giao dịch (kiểm cả mã băm và chữ ký giao dịch) và so `stateRoot`** | `GET /verify` → `Blockchain.verifyChain` |
| 3 | Kết quả: `Block #1: Giao dịch 2c8281c62b (mint) lỗi: Hash giao dịch không khớp nội dung`, chỉ ra đúng block và giao dịch bị sửa | |

Chỉ node bị sửa báo lỗi. Các node khác vẫn hợp lệ, và node bị sửa không thể ép ai nhận dữ liệu sai vì
nó không có chữ ký của 2/3 validator cho nội dung mới.

---

## Bảng tra nhanh: "Chuyện này xảy ra ở file nào?"

| Chuyện | File › hàm |
|---|---|
| Băm JSON giống nhau trên mọi máy | `core/hash.ts › canonicalize` |
| Địa chỉ ví sinh từ khoá công khai | `ledger/keys.ts › addressFromPublicKey` |
| Giao dịch giả chữ ký bị chặn | `ledger/transaction.ts › validateTransaction` |
| Phát lại giao dịch cũ bị chặn | `ledger/state.ts › applyTransaction` (nonce) |
| Gửi trùng lệnh thanh toán bị chặn | `ledger/state.ts › applyTransfer` (`paymentId`) |
| Chỉ NHTW phát hành đồng tiền của mình | `ledger/state.ts › applyMint` |
| Tiền bị khoá khi chào PvP | `ledger/state.ts › applySwapOffer` |
| Biểu quyết đủ 2/3 thì thực thi | `ledger/state.ts › recordApproval`, `executeGov` |
| Chọn leader | `consensus/validatorSet.ts › leaderFor` |
| Đếm phiếu | `consensus/vote.ts › majorityBlock` |
| Khoá block | `consensus/engine.ts › tryLockAndPrecommit`, `saveLock` |
| Không ký đôi | `consensus/signer.ts › PrivValidator.sign` |
| Hết giờ, đổi leader | `consensus/engine.ts › onTimeout` |
| Kiểm block trước khi ghi | `core/blockchain.ts › validateCandidate`, `commitBlock` |
| Ghi đĩa nguyên tử | `core/storage.ts › SqliteBlockStore.saveBlock` |
| Xác thực bản tin giữa các node | `network/auth.ts › signRequest`, `verifyRequest` |
| Giữ thứ tự giao dịch khi lan truyền | `network/p2p.ts › enqueueTx`, `drain` |
| Đồng bộ chuỗi | `network/node.ts › syncOnce`, `syncWithPeer`, `applyBlocks` |
| Kiểm toán toàn chuỗi | `core/blockchain.ts › verifyChain` |
| Sinh mạng mới | `config/testnet.ts › generateTestnet` |
