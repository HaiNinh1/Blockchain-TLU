# Tài liệu ôn tập vấn đáp — TV2: Nguyễn Hải Ninh

**Phần phụ trách:** Sổ cái nghiệp vụ đa tiền tệ, ví mã hoá, mempool và genesis (`src/ledger/*`, `src/config/genesis.ts`, 30 ca kiểm thử `tests/ledger.test.ts`).

---

## 1. Mở trang nào trong báo cáo để ôn nhanh?

Trong file `BaoCao_Blockchain_Nhom8.pdf` (68 trang), đọc đúng 6 cụm trang này (~13 trang):

| Trang | Mục trong báo cáo | Nội dung cần nắm |
|---|---|---|
| **Trang 6 & 40** | Tóm tắt & Hình 12 | Bức tranh toàn hệ thống và hành trình 1 lệnh thanh toán nối 4 người |
| **Trang 18** | Mục 2.2 (cuối) | Chữ ký Ed25519, địa chỉ ví, chống phát lại (`nonce`, `chainId`), mã hoá ví |
| **Trang 21** | Mục 2.4 | Token bảo chứng 1:1, bất biến tổng cung và cơ chế đổi ngoại tệ PvP |
| **Trang 30–31** | Mục 3.3.2 & 3.3.3 | Cấu trúc giao dịch, số tiền `BigInt`, 8 bảng dữ liệu của sổ cái |
| **Trang 35–38** | Mục 3.5.1 → đầu 3.5.3 | **Trọng tâm:** 2 lớp kiểm tra, Bảng 16 (8 loại giao dịch), PvP (Hình 10), Quản trị (Hình 11), Mempool |
| **Trang 43–45** | Mục 4.2.3 – 4.2.5 | Code thật: `applyTransaction`, `applySwapAccept`, `recordApproval`, `Mempool.add` |
| **Trang 62–63 & 65** | Phụ lục A (Bảng 32) & B.2 | 30 ca kiểm thử `LE-01 → LE-30` và tóm tắt file phụ trách |

---

## 2. Giải nhanh 3 khái niệm dễ nhầm

### 2.1. Quy ước đặt tên trong mạng mẫu
- **`cb-*`** (*Central Bank* — Ngân hàng trung ương / NHTW): `cb-vn`, `cb-th`, `cb-sg`, `cb-my` — bên duy nhất được phát hành (`mint`) và thu hồi (`burn`) đồng tiền nước mình (`VND`, `THB`, `SGD`, `MYR`).
- **`bank-*`** (Ngân hàng thương mại / NHTM): `bank-vn`, `bank-th`, `bank-sg`, `bank-my` — dùng để chuyển tiền và đổi ngoại tệ PvP.
- **`vn`, `th`, `sg`, `my`** (Node validator): 4 máy chủ do 4 NHTW vận hành để bỏ phiếu chốt block và biểu quyết quản trị.
- **`auditor`** (Node quan sát): đồng bộ chuỗi để kiểm toán và tra cứu, không có quyền bỏ phiếu.

### 2.2. Token bảo chứng 1:1 là gì? Nằm ở đâu trong code?
Hiểu giống hệt **tiền trong ví MoMo/ZaloPay**:
1. Ngoài đời thực, `bank-vn` nộp **1 tỷ VND tiền thật** vào tài khoản dự trữ tại NHTW (`cb-vn`).
2. `cb-vn` chạy lệnh **`mint`** tạo đúng **1 tỷ token VND** cấp cho `bank-vn` trên chuỗi → **1 token VND luôn có 1 VND tiền thật đứng sau bảo đảm** (tỷ lệ 1:1).
3. Token lưu chuyển giữa các ngân hàng trên chuỗi để thanh toán, đổi ngoại tệ.
4. Khi muốn rút tiền thật về, ngân hàng chuyển token trả `cb-vn` → `cb-vn` chạy lệnh **`burn`** (huỷ token trên chuỗi) rồi trả tiền thật ngoài đời.

**Nằm ở đâu trong code?**
- Phần nộp/rút tiền thật diễn ra **ngoài chuỗi** (không lập trình phần đó).
- Trong code của mình, cơ chế này thể hiện ở `src/config/genesis.ts` (gắn cứng mỗi đồng tiền chỉ có 1 `issuer` là đúng NHTW nước đó) và `src/ledger/state.ts` (hàm `applyMint` và `applyBurn` chỉ cho đúng `issuer` gọi; NHTM hay NHTW nước khác gọi đều bị từ chối).

> **Câu trả lời gọn nếu thầy hỏi:** *"Thưa thầy, token bảo chứng 1:1 nghĩa là 1 đơn vị VND trên chuỗi luôn tương ứng với 1 VND tiền dự trữ thật mà NHTM đã nộp tại NHTW ngoài chuỗi, giống cơ chế nạp/rút ví điện tử. Trong code của em (`genesis.ts` và `state.ts`), điều này thể hiện ở việc mỗi đồng tiền chỉ có đúng một bên phát hành là NHTW nước đó mới có quyền gọi `mint` và `burn`."*

### 2.3. Hiểu Hình 10 (Hoán đổi ngoại tệ PvP) trong 30 giây
Hình dung Blockchain giống **cái két sắt trung gian tự động** để không bao giờ có cảnh *"đưa tiền Việt rồi mà bên kia quỵt tiền Thái"* (**rủi ro Herstatt**):

- **Bước 1 — `bank-vn` tạo `swap_offer`:** đổi 1 tỷ VND lấy 1,3 triệu THB của `bank-th`, hạn 10 phút. Chuỗi kiểm tra đủ tiền → **trừ ngay 1 tỷ VND của `bank-vn` và khoá vào két ký quỹ (escrow)**, cấp mã lệnh (`offerId`). `bank-vn` không tiêu lại được, `bank-th` cũng chưa lấy được.
- **Bước 2 — Báo mã lệnh (mũi tên nét đứt):** `bank-vn` gửi `offerId` cho `bank-th` (ngoài chuỗi) hoặc `bank-th` tự tra trên chuỗi.
- **Bước 3 — `bank-th` gửi `swap_accept(offerId)`:** khung **`alt`** trên Hình 10 là nhánh `if / else`:
  - **Nhánh thành công (`bank-th` đủ 1,3 triệu THB và còn trong hạn 10 phút):** Trong **cùng 1 giao dịch duy nhất**, két mở trả **1 tỷ VND** cho `bank-th` đồng thời trừ **1,3 triệu THB** của `bank-th` cộng cho `bank-vn`, rồi đóng lệnh.
  - **Nhánh thất bại (`bank-th` thiếu THB hoặc quá hạn):** Từ chối thẳng `swap_accept` → không đồng nào được chuyển, **1 tỷ VND vẫn nằm an toàn trong két ký quỹ**.
- **Bước 4 — `swap_cancel`:** `bank-vn` (hoặc `bank-th`) gửi lệnh huỷ — **kể cả khi đã quá hạn 10 phút vẫn huỷ được** → chuỗi mở két hoàn đủ 1 tỷ VND về lại tài khoản `bank-vn`.

> **Câu nói mẫu 20 giây khi trình bày Hình 10:** *"Ở Hình 10, `bank-vn` muốn đổi 1 tỷ VND lấy 1,3 triệu THB của `bank-th`. Khi `bank-vn` gọi `swap_offer`, hệ thống lập tức khoá 1 tỷ VND vào ký quỹ. Khi `bank-th` gọi `swap_accept`, trong đúng một giao dịch duy nhất: nếu `bank-th` đủ THB và còn hạn thì cả hai vế tiền đổi chủ cùng lúc; nếu thiếu tiền hoặc hết hạn thì từ chối luôn, không vế nào chạy, và `bank-vn` gọi `swap_cancel` để lấy lại đủ 1 tỷ VND. Nhờ vậy loại bỏ hoàn toàn rủi ro một bên trả tiền mà không nhận được vế đối ứng."*

---

## 3. Toàn bộ phần của mình qua 7 mảnh ghép (7 file)

1. **Danh tính & chữ ký (`src/ledger/keys.ts`):**
   - Cặp khoá **Ed25519**: khoá bí mật 32 byte, khoá công khai 32 byte, chữ ký 64 byte.
   - **Địa chỉ ví** = `0x` + 20 byte đầu của `SHA-256(publicKey)`. Ai cũng tự tính lại được từ `publicKey` để xác minh người ký đúng là chủ địa chỉ `from`.

2. **File ví mã hoá (`src/ledger/keystore.ts`):**
   - **`encrypted`** (ví NHTW, NHTM): băm mật khẩu bằng **PBKDF2-SHA256 (600.000 vòng + salt 16 byte)** để sinh khoá AES, rồi mã hoá khoá bí mật bằng **AES-256-GCM** (IV 12 byte + thẻ xác thực 16 byte). Sai mật khẩu hoặc sửa 1 ký tự trong file đều báo lỗi ngay.
   - **`plain`** (khoá máy chủ node): không mã hoá mật khẩu để node tự bật lại được, nhưng khoá quyền file **`0600`**.
   - **Nhớ:** Ví không đựng tiền, ví chỉ đựng chìa khoá để ký.

3. **Số tiền chính xác (`src/ledger/amount.ts`):**
   - Lưu bằng **chuỗi số nguyên ở đơn vị nhỏ nhất** (VND 0 số lẻ: `"250000000"`; THB/SGD/MYR 2 số lẻ: `"150050"` = 1.500,50) và tính bằng **`BigInt`**.
   - Không dùng `number` vì sai số thập phân (`0.1 + 0.2 !== 0.3`) và mất chính xác khi vượt $2^{53}$.

4. **Giao dịch & Kiểm tra Lớp 1 (`src/ledger/transaction.ts`):**
   - **8 loại giao dịch:** `mint`, `burn`, `transfer`, `swap_offer`, `swap_accept`, `swap_cancel`, `gov_propose`, `gov_approve`.
   - Ký trên JSON chuẩn hoá (sắp xếp khoá) có chứa **`chainId`**.
   - **Lớp 1 (kiểm tra tự thân — không cần sổ cái):** định dạng, đúng `chainId`, số tiền nguyên dương, `publicKey` khớp địa chỉ `from`, `hash` khớp nội dung, chữ ký Ed25519 hợp lệ.

5. **Sổ cái trung tâm & Kiểm tra Lớp 2 (`src/ledger/state.ts`):**
   - Giữ **8 bảng dữ liệu:** tài khoản (`nonce` + số dư nhiều đồng tiền), thành viên, đồng tiền, validator, auditor, lệnh chào PvP (`offers`), đề xuất quản trị (`proposals`), chỉ mục `paymentId` (`payments`).
   - **3 nguyên tắc vàng:**
     1. *Kiểm tra hết rồi mới ghi* ("tất cả hoặc không"): sai 1 điều kiện là trả lỗi ngay trước khi sửa số dư; ở cấp block chạy thử trên bản sao (`clone()`).
     2. *Tính tất định (deterministic):* **không dùng `Date.now()`**, mà dùng giờ của block (`ctx.time`) để 4 nước luôn tính ra cùng một `stateRoot`.
     3. *Bất biến kế toán:* `Tổng cung = Tổng số dư mọi tài khoản + Tổng tiền đang ký quỹ PvP`.
   - **4 nhóm nghiệp vụ:**
     - `mint` / `burn`: chỉ đúng `issuer` (NHTW của đồng tiền đó).
     - `transfer`: thành viên không bị đóng băng, đủ số dư, đúng `nonce` kế tiếp, `paymentId` chưa từng dùng bởi người gửi đó.
     - `swap_offer` / `swap_accept` / `swap_cancel`: PvP ký quỹ như Hình 10.
     - `gov_propose` / `gov_approve`: chỉ **validator** được gọi; đủ quorum ($\lfloor 2N/3 \rfloor + 1$) thì **kiểm tra lại điều kiện hành động** rồi thực thi ngay trong block (gồm 7 hành động: `add_member`, `set_frozen`, `add_currency`, `add_validator`, `remove_validator`, `add_observer`, `remove_observer`).

6. **Hàng đợi có sổ nháp (`src/ledger/mempool.ts`):**
   - Giữ **sổ nháp (`pending`)** = sổ cái thật + các giao dịch đang xếp hàng → chặn ngay chi tiêu vượt số dư hoặc nhảy cóc `nonce` ngay tại cửa.
   - Trả giao dịch cho leader theo thứ tự đến (**FIFO**) để giữ đúng thứ tự `nonce`.
   - Giới hạn chống spam: tối đa **5.000** giao dịch, **200** giao dịch/người gửi, quá **10 phút** tự loại. Sau mỗi block, `update()` xoá lệnh đã chốt và chạy kiểm tra lại phần còn lại.

7. **Khởi tạo mạng mẫu (`src/config/genesis.ts`):**
   - Khai báo 4 quốc gia mẫu (VN, TH, SG, MY): 4 validator, 1 auditor, 4 NHTW, 4 NHTM và 4 đồng tiền. Mọi node đọc chung `genesis.json` để dựng ra Block 0 giống hệt nhau.

---

## 4. Bộ 18 câu hỏi lý thuyết thầy hay hỏi & đáp án gọn

### Nhóm A — Cơ bản (gần như chắc chắn hỏi)

**1. Phần của em nằm ở đâu trong kiến trúc và nối với phần đồng thuận thế nào?**
> Em làm tầng **Sổ cái** (`src/ledger/*`) và `genesis.ts`. Phần em nối với đồng thuận ở 2 điểm: (1) leader lấy giao dịch từ `Mempool` để đóng block; (2) mọi validator đều gọi `WorldState.applyTransaction` chạy thử block và đối chiếu `stateRoot` trước khi bỏ phiếu.

**2. Ai tạo ra tiền trên chuỗi? Tiền có giá trị từ đâu? NHTM tự `mint` được không?**
> Chỉ NHTW của nước đó mới được phát hành (`mint`) đồng tiền nước mình theo cơ chế bảo chứng 1:1 với tiền dự trữ thật ngoài chuỗi. NHTM hay NHTW nước khác gửi `mint` đều bị từ chối. Khi rút tiền thật, token được chuyển về NHTW để `burn`.

**3. Ví có chứa tiền không? Khoá bí mật có gửi lên mạng không?**
> Không. Tiền nằm trên sổ cái chung; file ví chỉ giữ khoá bí mật để ký. CLI và trình duyệt giải mã ví và ký ngay tại máy người dùng, khoá bí mật không bao giờ gửi lên node.

**4. Tại sao lưu số tiền bằng chuỗi (`string`) + `BigInt` chứ không dùng `number`?**
> `number` trong JS bị sai số làm tròn số thập phân (`0.1 + 0.2 !== 0.3`) và mất chính xác khi vượt $2^{53}$. Tiền liên ngân hàng phải chính xác tuyệt đối nên lưu số nguyên ở đơn vị nhỏ nhất dạng chuỗi và tính bằng `BigInt`.

**5. Phân biệt kiểm tra Lớp 1 (`transaction.ts`) và Lớp 2 (`state.ts`)?**
> - **Lớp 1 (tự thân, không cần sổ cái):** định dạng, `chainId`, khớp `publicKey` với `from`, khớp `hash`, chữ ký Ed25519.
> - **Lớp 2 (theo sổ cái):** `nonce`, quyền thành viên/đóng băng, số dư, `paymentId` chưa dùng, quyền `issuer`, hạn lệnh PvP, quyền validator.

### Nhóm B — Chuyên sâu nghiệp vụ & thiết kế

**6. `nonce` và `paymentId` khác nhau thế nào? Bỏ 1 cái được không?**
> Không bỏ được. `nonce` chống phát lại **cùng một giao dịch cũ** (copy y nguyên gói tin gửi lại). `paymentId` chống **hai giao dịch khác nhau cho cùng một lệnh thanh toán** (ví dụ ngân hàng bị timeout nên ký giao dịch mới có `nonce` mới nhưng vẫn trả cho đúng mã hoá đơn `INV-001`).

**7. Tại sao cần `chainId` trong giao dịch?**
> Chống phát lại chéo mạng: kẻ xấu không thể lấy giao dịch đã ký ở mạng thử nghiệm mang sang chạy lại trên mạng thật vì khác `chainId` → hỏng chữ ký.

**8. PvP giải quyết rủi ro gì? Code đảm bảo "tất cả hoặc không" ra sao?**
> Giải quyết **rủi ro Herstatt** (một bên trả tiền nhưng đối tác không giao tiền đối ứng). `swap_offer` khoá tiền bên chào vào ký quỹ trước; `swap_accept` kiểm tra xong toàn bộ điều kiện (đúng đối tác, còn hạn, đủ tiền) rồi mới ghi đồng thời hai vế. Nếu thiếu tiền thì trả lỗi ngay khi chưa đụng vào số dư nào.

**9. Tại sao lệnh `swap_cancel` KHÔNG kiểm tra hết hạn (`expiresAt`)?**
> Để tránh tiền ký quỹ bị **khoá chết vĩnh viễn** khi lệnh quá hạn mà đối tác không chấp nhận.

**10. Giao dịch lỗi giữa chừng trong một block thì số dư có bị sửa một nửa không?**
> Không. Ở mức giao dịch, `applyTransaction` kiểm tra đủ rồi mới ghi và chỉ tăng `nonce` khi thành công. Ở mức block, `executeBlock` chạy trên bản sao (`clone()`); 1 giao dịch lỗi thì bỏ cả bản sao, sổ cái thật không đổi.

**11. Mempool khác một mảng lưu giao dịch bình thường ở chỗ nào?**
> Mempool giữ **sổ nháp (`pending state`)** đã chạy thử các lệnh đang chờ. Nhờ vậy chặn được lỗi tiêu vượt số dư khi gửi liên tiếp nhiều lệnh, kiểm `nonce` nối tiếp ngay từ cửa, và lấy theo FIFO để không đảo thứ tự `nonce`.

**12. Tại sao quản trị đủ 3/4 phiếu rồi lại phải `checkGovAction` kiểm tra lại một lần nữa?**
> Vì từ lúc đề xuất tới lúc đủ phiếu, sổ cái có thể đã đổi bởi các block ở giữa (ví dụ thành viên định thêm vừa bị đề xuất khác thêm rồi). Kiểm tra lại giúp tránh làm hỏng trạng thái sổ cái.

**13. Khi quản trị thêm validator thứ 5 hoặc bớt 1 validator thì chuyện gì xảy ra?**
> Danh sách `validators` cập nhật ngay trong block đó, `validatorsHash` đổi, từ **block kế tiếp** quorum tính lại theo $N$ mới (thêm node 5 thì quorum thành 4). Khi đếm phiếu các đề xuất quản trị khác, `recordApproval` chỉ tính phiếu của validator còn hiệu lực.

### Nhóm C — Câu hỏi xoáy / gài bẫy (ghi điểm cao)

**14. Tại sao kiểm tra hạn lệnh PvP (`swap_accept`) lại dùng `ctx.time` từ block chứ không dùng `Date.now()`?**
> Vì đồng hồ 4 máy chủ lệch nhau. Nếu dùng `Date.now()`, sát giờ hết hạn có thể node này cho đậu, node kia từ chối → tính ra 2 `stateRoot` khác nhau và không đồng thuận được. Dùng `ctx.time` (cố định trong header block) giúp mọi node tính ra kết quả giống hệt nhau 100%.

**15. Mất file ví hoặc bị lộ file ví thì xử lý sao?**
> - **Mất file ví:** mất quyền ký; liên minh có thể biểu quyết đóng băng tài khoản cũ và cấp tài khoản mới.
> - **Lộ file ví:** kẻ gian phải dò mật khẩu qua **600.000 vòng PBKDF2** cho mỗi lần thử nên rất chậm, đủ thời gian để liên minh biểu quyết đóng băng (`set_frozen`) tài khoản.

**16. Một ngân hàng có gửi được 3 lệnh chuyển tiền liên tiếp trong cùng 1 giây trước khi block kịp chốt không?**
> **Được.** Lệnh 1 (`nonce = 0`) vào mempool làm `nextNonce` trên sổ nháp thành `1`; lệnh 2 lấy `nextNonce = 1`, lệnh 3 lấy `nextNonce = 2`. Mempool giữ đúng thứ tự `0 → 1 → 2` để leader đóng vào cùng 1 block hoặc các block liên tiếp.

**17. Làm sao chắc chắn code không làm "sinh thêm" hay "mất" tiền?**
> Kiểm chứng bằng **bất biến tổng cung** (ca kiểm thử `LE-09` trong 30 ca test `tests/ledger.test.ts`): sau mọi chuỗi `mint`, `burn`, `transfer`, `swap_*`, tổng cung mỗi đồng tiền luôn bằng tổng số dư mọi tài khoản cộng tổng tiền đang ký quỹ.

**18. Nếu leader gian lận tự cộng thêm 10 tỷ cho mình rồi đề xuất block, phần của em phát hiện kiểu gì?**
> Các validator khác chạy lại toàn bộ giao dịch trong block bằng chính `WorldState` của em để tự tính `stateRoot`. Kết quả sẽ khác `stateRoot` leader khai trong header → 3 validator trung thực bỏ phiếu trắng (`NIL`), block bị loại.

---

## 5. Phần chung cả nhóm cần nhớ (nếu thầy hỏi chéo)

- **Bài toán:** Blockchain liên minh cho thanh toán liên ngân hàng xuyên biên giới giữa 4 quốc gia giả lập (VN, TH, SG, MY). Không nước nào giữ sổ một mình: block chỉ chốt khi có trên 2/3 validator ký.
- **Con số vàng:** $N = 4$ validator (`vn`, `th`, `sg`, `my`) + 1 `auditor`; chịu tối đa $f = 1$ node lỗi ($N = 3f + 1$); ngưỡng $\text{quorum} = \lfloor 2N/3 \rfloor + 1 = 3$ phiếu. Tắt 1 node mạng vẫn chạy; tắt 2 node mạng dừng an toàn, không ghi sai.
- **Đồng thuận Tendermint:** Leader luân phiên theo `validators[(height + round) mod N]` đề xuất block → vòng 1 **`prevote`** (tự kiểm 5 cửa + `stateRoot`) → đủ 3 `prevote` thì **khoá block** và bỏ phiếu vòng 2 **`precommit`** → đủ 3 `precommit` thì chốt block kèm chữ ký làm bằng chứng. **Khoá block** ngăn phân nhánh khi mạng mất gói tin và phải đổi sang vòng mới.
- **Hành trình 1 lệnh chuyển tiền (8 bước):** Ký tại máy người dùng (CLI/Web) → `POST /tx` → `Mempool` kiểm 2 lớp → P2P lan truyền giữ thứ tự nonce → Leader đóng block & đề xuất → 2 vòng bỏ phiếu Tendermint → Kiểm 6 cửa + 3 chữ ký rồi ghi SQLite nguyên tử → `WorldState` cập nhật số dư và chỉ mục `paymentId`.
