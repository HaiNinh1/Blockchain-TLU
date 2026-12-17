# Kịch bản thuyết trình và demo — TV2: Nguyễn Hải Ninh

**Phần phụ trách:** khoá Ed25519 · ví mã hoá · số tiền · giao dịch · sổ cái nghiệp vụ (phát hành, chuyển
tiền, PvP, quản trị) · mempool · genesis · CLI
**Thời lượng:** ~5 phút
**File:** `src/ledger/*` (keys, keystore, amount, transaction, state, mempool), `src/config/genesis.ts`, `src/cli/index.ts`
**Kiểm thử:** `tests/ledger.test.ts` (30)

---

## 0. Chuẩn bị TRƯỚC giờ trình bày

Cả nhóm đã chạy phần chuẩn bị trong [`docs/KICH-BAN-DEMO.md`](../docs/KICH-BAN-DEMO.md):
`npm run testnet -- --force` → `npm run start:all`. Ninh mở sẵn:

| Khung | Lệnh |
|---|---|
| Khung lớn (gõ lệnh) | `export WALLET_PASSWORD=demo-password` (PowerShell: `$env:WALLET_PASSWORD="demo-password"`) |
| Khung nhỏ (theo dõi) | `npm run cli -- watch` |

Trên Windows, nếu không chạy được `kill`/`tail` thì dùng `npm run demo` làm phương án dự phòng.

---

## 1. Mở đầu (20–30 giây)

> *"Em là **Nguyễn Hải Ninh**, phụ trách **sổ cái**: tất cả luật nghiệp vụ ngân hàng của hệ thống, gồm ai
> được phát hành tiền, chuyển tiền thế nào, đổi ngoại tệ PvP, biểu quyết quản trị, cùng phần ví và CLI phía
> ngân hàng.*
>
> *Trên chuỗi không có "tài khoản đăng nhập". Mỗi tổ chức có một **cặp khoá Ed25519**, địa chỉ là 20 byte
> đầu của SHA-256 khoá công khai. Ví là file chứa khoá bí mật đã mã hoá bằng mật khẩu. Tiền không nằm trong
> ví mà nằm trên **sổ cái chung** do 4 NHTW cùng xác nhận."*

---

## 2. Màn demo trực tiếp (~4 phút)

### Nhịp 1 — Ai tạo ra tiền? (`state.ts › applyMint`, `genesis.ts`)

```bash
npm run cli -- members
npm run cli -- mint --from cb-vn --to bank-vn --amount 5000000000
npm run cli -- mint --from cb-th --to bank-th --amount 10000000
npm run cli -- balances
```

- *"Genesis khai báo 4 nước, mỗi nước một NHTW, một NHTM và một đồng tiền. **Chỉ NHTW Việt Nam được phát
  hành VND**, khi bank-vn đã nộp dự trữ thật ở ngoài chuỗi. Tỷ lệ 1:1 nên token có giá trị thật."*
- *"CLI ký giao dịch ngay trên máy: giải mã ví bằng mật khẩu, hỏi node nonce kế tiếp, ký Ed25519, rồi chỉ gửi
  giao dịch đã ký. Khoá bí mật không bao giờ rời máy."*
- Chỉ dòng `✔ Đã chốt trong block #… (0.4 giây sau khi gửi)`.

### Nhịp 2 — Chuyển tiền xuyên biên giới và chống ghi trùng (`state.ts › applyTransfer`)

```bash
npm run cli -- transfer --from bank-vn --to bank-th --currency VND --amount 250000000 --payment-id INV-001
npm run cli -- transfer --from bank-vn --to bank-th --currency VND --amount 250000000 --payment-id INV-001
npm run cli -- payment bank-vn INV-001
```

- *"Lần hai bị từ chối: `paymentId "INV-001" đã được dùng`. Nonce chống phát lại **cùng một giao dịch**,
  còn `paymentId` chống **hai giao dịch khác nhau cho cùng một lệnh thanh toán**, ví dụ hệ thống lõi của
  ngân hàng gửi lại vì tưởng lần đầu bị lỗi."*

### Nhịp 3 — Đổi ngoại tệ PvP (`state.ts › applySwapOffer, applySwapAccept, applySwapCancel`)

```bash
npm run cli -- swap-offer --from bank-vn --to bank-th --give 1000000000:VND --receive 1300000:THB
npm run cli -- balances                  # 1 tỷ VND của bank-vn đã bị KHOÁ trong lệnh chào
npm run cli -- swap-accept --from bank-th --offer <mã lệnh chào>
npm run cli -- balances                  # hai vế đã chuyển cùng lúc
```

- *"Khi chào, tiền VND bị **ký quỹ** ngay. Khi bank-th chấp nhận, trong **cùng một giao dịch** THB của bank-th
  sang bank-vn và VND ký quỹ sang bank-th. Không có lúc nào một bên đã trả mà chưa nhận. Đó là rủi ro
  Herstatt mà hệ thống loại bỏ."*

### Nhịp 4 — PvP thất bại thì không vế nào chạy (tuỳ thời gian)

```bash
npm run cli -- swap-offer  --from bank-vn --to bank-th --give 100000000:VND --receive 99000000:THB
npm run cli -- swap-accept --from bank-th --offer <mã>     # "Số dư THB không đủ … — không vế nào được chuyển"
npm run cli -- swap-cancel --from bank-vn --offer <mã>     # hoàn VND ký quỹ
npm run cli -- currencies                                  # tổng cung = số dư + ký quỹ
npx vitest run tests/ledger.test.ts                        # 30 kiểm thử phần sổ cái
```

### Câu chuyển sang TV3 — Hữu Quân (15 giây)

> *"Mỗi lệnh vừa rồi đã nằm trong một block, được 3 trên 4 NHTW cùng ký. Bạn **Hữu Quân** sẽ cho xem một
> block trông thế nào, và vì sao sửa trộm dữ liệu cũ là bị phát hiện ngay."*

---

## 3. Luồng chạy tổng thể 8 bước (khi thầy hỏi bức tranh chung)

```text
① [TV2 cli/index.ts]        signerKey() giải mã ví → GET /accounts lấy nextNonce → createTransaction() ký → POST /tx
② [TV4 api.ts → TV1 node.ts] submitTransaction(): đã có trong hàng đợi? đã nằm trong block?
③ [TV2 mempool.ts › add]    validateTransaction() (lớp 1) → chạy thử trên sổ nháp (lớp 2) → vào hàng đợi
④ [TV1 p2p.ts]              Lan truyền cho các validator khác, giữ đúng thứ tự nonce
⑤ [TV1 engine.ts]           Leader: mempool.reap() → chain.buildBlock() → ký và đề xuất
⑥ [TV1 engine.ts]           Mọi node tự kiểm (gọi lại state.applyTransaction trên bản sao) → prevote → precommit
⑦ [TV1 blockchain.ts]       commitBlock(): 6 cửa + 3 chữ ký → ghi SQLite
⑧ [TV2 state.ts + mempool]  Sổ cái mới thay sổ cũ → mempool.update(): bỏ giao dịch đã chốt, kiểm lại phần còn lại
```

---

## 4. Nếu thầy yêu cầu mở code — mở theo thứ tự này

| # | File | Giới thiệu một câu |
|---|---|---|
| 1 | `src/ledger/keys.ts` | Ed25519 qua `node:crypto`: khoá 32 byte bọc tiền tố PKCS8/SPKI dạng DER; địa chỉ = `0x` + 20 byte đầu SHA-256(khoá công khai) |
| 2 | `src/ledger/keystore.ts` | Ví mã hoá: PBKDF2-SHA256 600.000 vòng → khoá AES-256-GCM; file quyền 0600; trình duyệt giải mã được bằng WebCrypto |
| 3 | `src/ledger/amount.ts` | Số tiền = chuỗi số nguyên ở đơn vị nhỏ nhất, tính bằng BigInt; `parseUnits`/`formatUnits` đổi theo số chữ số thập phân |
| 4 | `src/ledger/transaction.ts` | Giao dịch 8 loại; ký trên JSON chuẩn hoá có `chainId`; `validateTransaction` = lớp kiểm tra không cần sổ cái |
| 5 | `src/ledger/state.ts` | Sổ cái: số dư theo từng đồng tiền, thành viên, đồng tiền, validator, lệnh chào, đề xuất, `paymentId`; hàm `execute` chọn luật theo loại giao dịch, mỗi loại một hàm: `applyTransfer`, `applyMint`, `applySwapAccept`… |
| 6 | `src/ledger/mempool.ts` | Hàng đợi có sổ nháp: nhận giao dịch chỉ khi áp dụng được nối tiếp; `reap` theo thứ tự đến; `update` sau mỗi block |
| 7 | `src/config/genesis.ts` | `DEMO_COUNTRIES` (4 nước), `buildDemoGenesis`, `validateGenesisDoc` |
| 8 | `src/cli/index.ts` | `send()` ký và gửi rồi chờ chốt; `scenario` chạy trọn kịch bản nghiệp vụ |

---

## 5. Những ràng buộc cần nhớ

- **`keys.ts`:** khoá bí mật là seed 32 byte (hex). `verifySignature` bắt lỗi và trả `false` khi gặp dữ liệu rác, không làm sập node.
- **`transaction.ts` — lớp 1:** đúng `chainId` · loại hợp lệ · nonce và timestamp là số nguyên · khoá công khai đúng định dạng · **địa chỉ gửi khớp khoá công khai** · nội dung hợp lệ theo từng loại (số tiền nguyên dương, không tự chuyển cho mình, `paymentId` 1–64 ký tự, hai vế PvP khác đồng tiền…) · **mã băm khớp nội dung** · **chữ ký đúng**.
- **`state.ts` — lớp 2:** nonce đúng bằng nonce hiện tại · người gửi và người nhận là thành viên, không bị đóng băng · đồng tiền đã được chấp nhận · đủ số dư · `paymentId` chưa dùng · chỉ bên phát hành được `mint`/`burn` · chỉ đúng đối tác được `swap_accept` · chỉ validator được đề xuất/phê duyệt quản trị.
- **"Tất cả hoặc không":** với một giao dịch, `applyTransaction` kiểm tra đủ mọi điều kiện rồi mới ghi, nên giao dịch lỗi không đổi gì. Với cả block, `blockchain.ts › executeBlock` chạy trên bản sao (`clone()`), một giao dịch lỗi thì bỏ cả bản sao.
- **Bất biến:** với mỗi đồng tiền, tổng cung = tổng số dư + phần đang ký quỹ (có kiểm thử).
- **`mempool.ts`:** tối đa 5.000 giao dịch, 200 mỗi người gửi, quá 10 phút thì bỏ. Giao dịch bị loại được ghi lý do, tra được qua `GET /txs/:hash`.

---

## 6. Mười câu thầy hay hỏi TV2 — đáp án gọn

1. **Ví có đựng tiền không?**
   → Không. Tiền là số dư trên sổ cái chung. Ví chứa khoá bí mật để chứng minh quyền tiêu số dư đó.

2. **Khoá bí mật có bị gửi lên mạng không?**
   → Không. CLI và giao diện web ký tại chỗ, chỉ gửi khoá công khai + chữ ký + nội dung.

3. **Ai tạo ra tiền? NHTM tự phát hành được không?**
   → Chỉ bên phát hành đã đăng ký của đồng tiền đó (NHTW của nước đó). NHTM hay NHTW nước khác gửi `mint` đều bị từ chối.

4. **`nonce` và `paymentId` khác nhau thế nào?**
   → Nonce chống phát lại cùng một giao dịch. `paymentId` chống hai giao dịch khác nhau cho cùng một lệnh thanh toán.

5. **Vì sao số tiền là chuỗi chứ không phải `number`?**
   → `number` sai số với số thập phân và mất chính xác khi vượt 2⁵³. Tiền phải chính xác tuyệt đối nên dùng số nguyên dạng chuỗi + BigInt.

6. **bank-th thiếu THB mà vẫn bấm chấp nhận PvP thì sao?**
   → Cả giao dịch bị từ chối, không vế nào chuyển, VND vẫn nằm trong ký quỹ. bank-vn có thể huỷ để lấy lại, kể cả sau khi lệnh hết hạn.

7. **Gửi liên tiếp 2 lệnh mà tổng vượt số dư thì sao?**
   → Mempool chạy thử trên sổ nháp đã gồm lệnh thứ nhất, nên lệnh thứ hai bị từ chối ngay khi gửi.

8. **Biểu quyết quản trị hoạt động thế nào?**
   → Validator gửi `gov_propose`, các validator khác `gov_approve`. Đủ 3/4 thì hành động được kiểm tra lại với trạng thái lúc đó rồi thực thi. Thêm validator thứ 5 thì quorum thành 4.

9. **Mất file ví thì sao? Lộ file ví thì sao?**
   → Mất file thì mất quyền ký (giống mất chìa khoá két). Lộ file thì kẻ gian vẫn phải dò mật khẩu qua 600.000 vòng PBKDF2 cho mỗi lần thử. Khi đó liên minh có thể biểu quyết đóng băng tài khoản.

10. **`stateRoot` liên quan gì tới phần của bạn?**
    → Là mã băm của toàn bộ sổ cái do `state.ts` tính. Mọi validator tự áp dụng giao dịch và so với `stateRoot` trong header, nên leader không thể khai sai kết quả.
