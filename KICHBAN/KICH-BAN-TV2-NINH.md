# Kịch Bản Thuyết Trình & Demo — TV2: Nguyễn Hải Ninh

**Phần phụ trách:** Ví · Chữ ký số Ed25519 · Giao dịch · Phòng chờ (Mempool) · Sổ số dư (World State) · Cấu hình Genesis · CLI người dùng  
**Thời lượng trình bày:** ~4 phút

---

## 0. Chuẩn bị TRƯỚC giờ trình bày (Windows / VS Code)

Mở **5 khung Terminal** trong VS Code (4 khung nhỏ bên phải chạy 4 node để thầy nhìn thấy log nhảy trực tiếp, 1 khung to bên trái gõ lệnh CLI):

```powershell
# Khung 1 - Node v1 (cổng 4001)
npm run node1

# Khung 2 - Node v2 (cổng 4002)
npm run node2

# Khung 3 - Node v3 (cổng 4003)
npm run node3

# Khung 4 - Node v4 (cổng 4004)
npm run node4
```

*(Trước khi TV1 bắt đầu, cả nhóm chạy sẵn 1 lệnh ở Khung 5 để có Block #1: `npm run cli -- tx alice bob 100 --fee 2`)*  
*(Lưu ý trước khi tới lượt bạn: nhớ nhắc TV1 đã tắt và bật lại `node1` sau màn `tamper 1` để `v1` đồng bộ lại chuỗi đúng!)*

---

## 1. Mở đầu (20–30 giây)

> *"Chào thầy và các bạn, em là **Nguyễn Hải Ninh** (Thành viên 2). Em phụ trách toàn bộ tầng **Ví, Chữ ký số, Giao dịch, Mempool, Sổ số dư và ứng dụng CLI phía người dùng**.*
>
> *Trong hệ thống blockchain mini của nhóm gồm **4 node độc lập (N = 4, quorum = 3, chịu 1 node hỏng)**, không có ngân hàng trung tâm quản lý đăng nhập hay OTP. Vì vậy **ví không hề đựng tiền** — tiền chỉ là con số trên sổ chung `WorldState`, còn cái ví thực chất là **cặp khoá mật mã Ed25519 + địa chỉ `0x...`** giúp người dùng ký lệnh chuyển tiền và chứng minh quyền sở hữu."*

---

## 2. Màn Demo Trực Tiếp (2,5 – 3 phút)

### Nhịp 1 — Xem danh sách ví và số dư ban đầu (`keys.ts`, `genesis.ts`, `state.ts`)

```powershell
npm run cli -- wallets
npm run cli -- balances
```

- **Chỉ vào `wallets` và nói:**
  - *"Mỗi ví gồm cặp khoá Ed25519; địa chỉ ví là `0x` + 20 byte đầu của `SHA-256(publicKey)`. Hệ thống có 4 ví demo (`alice`, `bob`, `carol`, `dave`) và 4 ví validator (`v1`–`v4`)."*
  - *"Trong `genesis.ts`, 4 ví demo khởi đầu với 1000 đồng, còn 4 validator khởi đầu 0 đồng và chỉ tăng tiền khi nhận phí giao dịch."*
- **Chỉ vào `balances` và nói:**
  - *"Đây là `WorldState` — bảng số dư hiện tại kèm bộ đếm `nonce` của từng ví. Em xin mời thầy để ý số dư và `nonce` hiện tại của **alice** và **carol** trước khi chuyển tiền."*

---

### Nhịp 2 — Ký giao dịch tại máy & bắt khoảnh khắc vào Mempool (`cli/index.ts`, `transaction.ts`, `mempool.ts`)

> ⚠️ **Gõ gộp 1 dòng bằng dấu `;`** để bắt ngay lúc giao dịch vừa vào phòng chờ trước khi block kịp chốt (~1 giây):

```powershell
npm run cli -- tx alice carol 50; npm run cli -- mempool
```

- **Chỉ dòng 1 (`✔ Đã ký tại máy và gửi lên node...`) và nói:**
  - *"CLI đóng vai trò ví của người dùng. Nó tự gọi `nextNonce()` (= nonce trên sổ + số giao dịch của alice đang chờ), dùng khoá riêng của Alice **ký ngay tại máy** rồi chỉ gửi gói giao dịch đã ký lên `POST /tx` — **khoá riêng không bao giờ đi qua mạng**."*
- **Chỉ dòng 2 (`Đang chờ: 1 giao dịch...`) và nói:**
  - *"Node nhận giao dịch, kiểm tra qua 7 lớp tĩnh (chữ ký, hash, khớp địa chỉ) và 5 cửa của **Mempool** (không đầy, không trùng, nonce nối tiếp, số dư đủ kể cả khi trừ các giao dịch đang chờ) rồi đưa vào phòng chờ và lan truyền sang 3 node kia."*
- **Chỉ sang 4 khung terminal của 4 node bên phải:**
  - *"Thầy thấy log 4 node đang chạy đồng thuận: Leader lấy giao dịch từ `mempool.take()` đóng vào block → 4 node bỏ phiếu Prevote → Precommit → Chốt block."*

---

### Nhịp 3 — Kiểm tra tiền thực sự nhảy số (`state.ts` + `mempool.ts`)

Chờ khoảng 2 giây rồi gõ:

```powershell
npm run cli -- mempool
npm run cli -- balances
```

- **Chỉ `mempool` về `0 giao dịch`:**
  - *"Block đã được chốt nên giao dịch được `mempool.remove()` xoá khỏi phòng chờ."*
- **Chỉ `balances` đã cập nhật:**
  - **Alice:** giảm đúng **51** (`50` tiền chuyển + `1` phí), **`nonce` tăng thêm `+1`** → *"Nhờ `nonce` tăng lên, nếu kẻ xấu chép lại giao dịch cũ gửi lại (Replay Attack) sẽ bị từ chối ngay."*
  - **Carol:** tăng đúng **`+50`**, `nonce` giữ nguyên (*nhận tiền không làm tăng nonce*).
  - **Validator leader tạo block:** tăng đúng **`+1`** tiền phí.

---

### Nhịp 4 — Thử chặn giao dịch sai (tuỳ chọn 20–30 giây nếu còn thời gian)

```powershell
# Thử tiêu quá số dư → bị chặn ngay ở cửa ⑤ Mempool
npm run cli -- tx alice carol 99999

# Thử chuyển số tiền âm → bị chặn ngay ở lớp ① Transaction
npm run cli -- tx alice carol -50

# Chạy riêng 17 unit test phần ví (chưa tới 1 giây)
npx vitest run tests/wallet.test.ts
```

---

### Câu chốt chuyển sang TV3 (15 giây)

> *"Như vậy phần của em đã hoàn thành từ lúc người dùng ký giao dịch tại máy, lọc rác ở mempool cho đến khi trừ/cộng tiền nguyên tử trên `WorldState`. Tiếp theo bạn **Hữu Quân (TV3)** sẽ trình bày chi tiết 4 pha bỏ phiếu và khả năng chịu lỗi khi tắt leader ạ."*

---

## 3. Luồng Chạy Tổng Thể 8 Bước (khi thầy hỏi bức tranh chung)

```text
① [TV2 - cli/index.ts]       Tính nextNonce → ký bằng privateKey NGAY TẠI MÁY → POST /tx
② [TV4 - api.ts → node.ts]   Node nhận POST /tx → chuyển vào Mempool
③ [TV2 - mempool.ts]         Gác 5 cửa (đầy? trùng? chữ ký? nonce? đủ tiền kể cả đang chờ?) → vào chờ
④ [TV4 - p2p.ts]             Lan truyền (gossip) sang 3 node kia (dùng mempool.has() tránh lặp vô tận)
⑤ [TV3 - engine.ts]          Leader gọi mempool.take() [TV2] (ưu tiên phí cao + đúng thứ tự nonce) → Propose
⑥ [TV3 + TV1 + TV2]          Các node thử trên state.clone() [TV2] → ký phiếu bằng keys.ts [TV2]:
                             Prevote (≥ 3/4) → Precommit (≥ 3/4)
⑦ [TV1 - blockchain.ts]      Đính kèm 3 chữ ký commitVotes → nối block vào chuỗi
⑧ [TV2 - state.ts + mempool] state.applyBlock() (nguyên tử trên clone) → trừ/cộng tiền, tăng nonce, trả phí
                             → mempool.remove() & prune() xoá khỏi phòng chờ ✔
```

---

## 4. Nếu Thầy Yêu Cầu Mở Code — Mở Đúng Thứ Tự Này (cuộn thẳng từ trên xuống)

| Thứ tự | File | Tóm tắt 1 câu để giới thiệu |
|---|---|---|
| 1 | `src/wallet/keys.ts` | Tầng mật mã Ed25519: sinh cặp khoá + địa chỉ `0x...`, ký số và xác minh chữ ký. |
| 2 | `src/config/genesis.ts` | Điểm khởi đầu chung: cố định `GENESIS_TIMESTAMP`, 4 validator (lọc bỏ `privateKey` cho bản công khai), 4 ví demo có sẵn 1000 đồng. |
| 3 | `src/wallet/transaction.ts` | Đóng gói `txPayload` (chuẩn hoá A→Z), ký bằng khoá riêng, gắn `tx.hash` và gác 7 chốt kiểm tra tĩnh. |
| 4 | `src/wallet/state.ts` | Bảng số dư `WorldState` trong RAM: `nonce` chống phát lại, trả phí leader, `applyBlock` nguyên tử bằng `clone()`. |
| 5 | `src/wallet/mempool.ts` | Phòng chờ tạm 5 cửa chống trùng/tiêu lố tiền đang chờ, `take()` ưu tiên phí cao + đúng thứ tự `nonce`, `remove()`/`prune()`. |
| 6 | `src/cli/index.ts` | Ví dòng lệnh: `nextNonce()` + `sendTx()` ký ngay tại máy rồi `POST /tx`, cùng bảng lệnh quan sát mạng. |

---

## 5. Bảng Ràng Buộc (Constraints) Cần Nhớ

- **`keys.ts`:** Seed/privateKey bắt buộc đúng **32 byte**; bọc header `pkcs8`/`spki` dạng `der` cho Node.js đọc Ed25519; `verifySignature` có `try/catch` tránh crash khi nhận dữ liệu rác.
- **`genesis.ts`:** `GENESIS_TIMESTAMP` cố định để 4 node ra cùng hash block #0; mảng `VALIDATORS` công khai không chứa `privateKey`.
- **`transaction.ts` (7 chốt tĩnh):** ① `amount > 0`, ② `fee >= 0`, ③ `nonce` nguyên `>= 0`, ④ `to` bắt đầu bằng `0x`, ⑤ `from === addressFromPublicKey(publicKey)` (chống mạo danh), ⑥ `tx.hash === hashTransaction(tx)` (chống sửa giữ hash cũ), ⑦ `verifySignature` (chống giả chữ ký).
- **`mempool.ts` (5 cửa):** ① `< maxSize (1000)`, ② không trùng `tx.hash`, ③ qua 7 chốt tĩnh, ④ `nonce === state.getNextNonce + dangCho`, ⑤ `soDu - daGiuCho >= amount + fee` (chống tiêu 2 lần khi đang chờ). `take()` sắp 2 lượt (phí cao → đúng thứ tự `nonce`) và **chưa xoá** khi lấy ra.
- **`state.ts` (3 lớp + nguyên tử):** ① `validateTransaction`, ② `tx.nonce === nguoiGui.nonce` (chống Replay Attack), ③ `balance >= amount + fee`. `applyBlock()` chạy trên `clone()`, 1 giao dịch lỗi → huỷ cả block.
- **`cli/index.ts`:** `privateKey` chỉ dùng tại máy, không đi qua mạng; `nextNonce = account.nonce + số tx cùng ví đang chờ trong mempool`.

---

## 6. Top 8 Câu Thầy Hay Hỏi Xoáy TV2 — Đáp Án Gọn 1–2 Câu

1. **Ví trong blockchain có đựng tiền không?**  
   → Không. Tiền nằm trên sổ `WorldState`; ví là cặp khoá Ed25519 + địa chỉ `0x...` để chứng minh quyền tiêu tiền khi không có ngân hàng trung tâm.

2. **Khoá riêng có bị lộ khi gửi giao dịch không?**  
   → Không. CLI gọi `createTransaction()` ký ngay tại máy người dùng rồi chỉ gửi `publicKey` + `signature` qua `POST /tx`.

3. **Vì sao `keys.ts` dùng `der`, `pkcs8`, `spki`?**  
   → Khoá Ed25519 lõi chỉ là 32 byte thô nên `node:crypto` bắt buộc bọc header `pkcs8` (khoá riêng) và `spki` (khoá công khai) để nhận diện thuật toán; chọn `der` (nhị phân) để nối `Buffer` trực tiếp, gọn hơn `pem` (Base64).

4. **`nonce` để làm gì và CLI tính thế nào?**  
   → Chống tấn công phát lại (Replay Attack — chép giao dịch cũ gửi lại nhiều lần). CLI tính `nextNonce = account.nonce + số tx cùng ví đang chờ trong mempool` để gửi liên tiếp nhiều lệnh không bị trùng nonce.

5. **Làm sao chặn Eve mạo danh ví Alice ký chuyển tiền?**  
   → Chốt ⑤ (`from === addressFromPublicKey(publicKey)`) bắt chết việc ghi `from = Alice` nhưng đính khoá của Eve; chốt ⑦ (`verifySignature`) bắt chết việc sửa nội dung hay giả chữ ký.

6. **Alice có 100 đồng mà gửi nhanh 2 lệnh 60 đồng liên tiếp thì sao?**  
   → Bị chặn ngay ở cửa ⑤ của `mempool.add()`: lấy `soDu - daGiuCho` (`100 - 60 = 40 < 60`) → từ chối ngay lệnh thứ 2.

7. **WorldState khác Blockchain ở đâu? Sao `applyBlock` phải `clone()`?**  
   → Blockchain là nhật ký lịch sử bất biến; WorldState là bảng số dư hiện tại để tra nhanh O(1). `clone()` để áp dụng nguyên tử *"tất cả hoặc không gì cả"*, tránh 1 giao dịch lỗi làm số dư các node lệch nhau.

8. **`tx.hash` là gì, tại sao cần nó khi đã có `signature`?**  
   → Là mã định danh duy nhất (ID) kiêm vân tay 64 ký tự hex (`SHA-256` của 7 trường nội dung), dùng cho Mempool chống trùng O(1), phát hiện sửa trộm (`tamper`), gom vào cây Merkle của block và tra cứu giao dịch.
