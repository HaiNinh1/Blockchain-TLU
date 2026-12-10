# Kịch bản demo trước lớp (khoảng 20 phút)

> 💡 Nếu muốn bản demo gọn không cần mở nhiều cửa sổ, chạy `npm run demo` — nó tường thuật
> 4 màn (giao dịch vào chuỗi · bằng chứng đồng thuận · tắt leader · thử tấn công) trong 1 tiến trình.
> Kịch bản dưới đây là bản **chạy mạng thật trên 4 tiến trình**, dùng khi trình bày trước lớp.

Thứ tự này đi theo đúng **hành trình của một giao dịch** (xem Phần chung trong
[`PHAN-CONG-4-NGUOI.md`](PHAN-CONG-4-NGUOI.md)), nên thầy theo dõi được từ đầu đến cuối.

**Chuẩn bị:** mở **5 cửa sổ terminal** — 4 cửa sổ chạy node, 1 cửa sổ gõ lệnh CLI.
(Hoặc gọn hơn: `npm run start:all`, rồi `npm run stop:all` khi xong. Ở chế độ này các node chạy nền
nên không có cửa sổ để Ctrl+C: muốn tắt một node thì gõ `kill $(cat logs/v3.pid)`,
muốn bật lại thì chạy lại `npm run start:all` — nó chỉ bật những node đang tắt.)
Chạy thử toàn bộ kịch bản **ít nhất một lần ở nhà** trước buổi trình bày.

---

## Màn 0 — Giới thiệu đề tài (Thành viên 1, ~2 phút)

Không cần chạy lệnh. Mở README, chỉ vào sơ đồ 4 tầng.
> Nói: "Nhóm em xây một blockchain thu nhỏ chạy trên 4 node độc lập. Điểm chính của đề là
> **đồng thuận bằng bỏ phiếu** thay cho đào coin: block chỉ vào chuỗi khi ≥ 3/4 validator ký đồng ý.
> Bạn TV2 làm ví và giao dịch, TV3 làm bộ máy bỏ phiếu, em làm cấu trúc block và chuỗi,
> TV4 làm mạng nối 4 node. Hệ có **4 validator**, cần **3 phiếu** để thông qua, chịu được **1 node hỏng**
> theo công thức N = 3f + 1. Bây giờ nhóm em sẽ cho thầy xem một giao dịch đi qua cả 4 phần."

---

## Màn 1 — Khởi động mạng (Thành viên 4, ~1 phút)

```bash
npm run node1    # terminal 1
npm run node2    # terminal 2
npm run node3    # terminal 3
npm run node4    # terminal 4
```

```bash
npm run cli -- validators
```
> Nói: "4 tiến trình độc lập, không có máy chủ trung tâm. Mỗi node giữ một bản sao đầy đủ của chuỗi.
> Quorum 3/4, chịu được tối đa 1 node hỏng theo công thức N = 3f + 1."

---

## Màn 2 — Ví và chữ ký số (Thành viên 2, ~4 phút)

```bash
npm run cli -- wallets
npm run cli -- balances
npm run cli -- tx alice bob 100 --fee 2
```
> Nói: "CLI chính là cái ví. Nó ký giao dịch ngay tại máy bằng khoá riêng của alice, rồi chỉ gửi
> giao dịch **đã ký** lên node. Khoá riêng không bao giờ ra khỏi máy. Node kiểm tra chữ ký,
> nonce và số dư rồi mới cho vào phòng chờ."

Ngay lập tức (trước khi block được tạo):
```bash
npm run cli -- mempool
```
> Nói: "Giao dịch đang chờ trong mempool, chưa được xác nhận. Mỗi giao dịch mang một `nonce` — số thứ tự
> của ví alice — nên kẻ xấu chép lại giao dịch này gửi lần nữa cũng bị từ chối."

---

## Màn 3 — Quy trình bỏ phiếu (Thành viên 3, ~3 phút) ★

Nhìn vào log của các node, chỉ rõ 4 dòng theo đúng thứ tự (log in ra bằng tiếng Việt):
```
[v2] ① ĐỀ XUẤT       Tôi là leader → gom 1 giao dịch, tạo block #1 (hash bfff13be53) và phát cho cả mạng
[v1] ② PREVOTE       Đã kiểm tra block bfff13be53 của v2: HỢP LỆ → tôi ký phiếu đồng ý
[v1] ③ PRECOMMIT     Đã đếm được 3/4 phiếu prevote cho block bfff13be53 (cần 3) → tôi cam kết bằng phiếu precommit
[v1] ④ CHỐT BLOCK ✔  Đủ 3/4 phiếu precommit → block #1 chính thức vào chuỗi cùng 1 giao dịch
```

```bash
npm run cli -- consensus
```
> Nói: "Mỗi validator ký một lá phiếu. Đủ 3/4 phiếu prevote thì chuyển sang precommit;
> đủ 3/4 phiếu precommit thì block mới được nối vào chuỗi."

---

## Màn 4 — Block, bằng chứng đồng thuận và thử sửa trộm (Thành viên 1, ~3 phút)

```bash
npm run cli -- chain
npm run cli -- block 1
```
> Chỉ vào trường `commitVotes`: "Đây là **bằng chứng đồng thuận** — 3 chữ ký của 3 validator
> khác nhau, cùng ký lên đúng block hash này. Ai cũng kiểm tra lại được."
> Chỉ vào `prevHash` và `merkleRoot`: "Mỗi giao dịch có hash và chữ ký riêng; merkleRoot khoá cả danh sách
> giao dịch; prevHash khoá block trước. Sửa một chỗ là vỡ dây chuyền."

Thử làm kẻ xấu sửa trộm số tiền trong block #1 của node v1:
```bash
npm run cli -- tamper 1
npm run cli -- verify
#   ✘ LỖI: Block #1, giao dịch ...: Hash giao dịch không khớp nội dung
npm run cli -- verify --node http://127.0.0.1:4002
#   ✔ CHUỖI HỢP LỆ
```
> Nói: "Kẻ xấu chỉ sửa được bản sao trên máy mình, và bị phát hiện ngay. Muốn qua mặt phải tính lại
> hash, mà tính lại hash thì chữ ký của alice và 3 chữ ký validator đều vô hiệu. Các node khác
> vẫn giữ bản đúng, nên không lừa được ai."

**Bắt buộc** khôi phục node v1 trước khi sang màn sau: Ctrl+C ở terminal 1, rồi `npm run node1`
→ sau vài giây nó tự tải lại chuỗi đúng từ các node khác. Kiểm tra lại: `npm run cli -- verify` → ✔.

```bash
npm run cli -- balances
```
> Nói: "Số dư đã cập nhật, và phí giao dịch được trả cho validator đã tạo block."

---

## Màn 5 — Chịu lỗi: tắt leader (Thành viên 3 + 4, ~3 phút) ★ điểm nhấn

**TV3:** xem trước ai đang là leader của block tiếp theo:
```bash
npm run cli -- status
```

Tắt đúng node đó (Ctrl+C ở terminal của nó), rồi gửi giao dịch mới:
```bash
npm run cli -- tx alice carol 50
```

Quan sát log các node còn lại:
```
[v1] ⏰ ĐỔI LEADER    Hết 5000ms mà chưa chốt được block — nghi ngờ v3 có vấn đề, chuyển quyền đề xuất sang v4
[v1] VÀO VÒNG        Bắt đầu block #2 vòng 1 — leader là v4
[v1] ④ CHỐT BLOCK ✔  Đủ 3/4 phiếu precommit → block #2 chính thức vào chuỗi
```
> TV3 nói: "Leader chết, mạng chờ hết thời gian rồi tự đổi sang leader mới. Block vẫn được tạo —
> đây chính là khả năng chịu lỗi Byzantine."

**TV4:** bật lại node vừa tắt (ví dụ `npm run node3`):
> TV4 nói: "Node quay lại bị tụt hậu, nó hỏi các node khác, tải block còn thiếu về và **kiểm tra lại
> toàn bộ chữ ký** trước khi chấp nhận — nó không tin ai cả."

```bash
npm run cli -- network
```
> Cả 4 node cùng chiều cao, cùng hash. Chuỗi thống nhất.

---

## Màn 6 — Tắt quá nửa: mạng dừng an toàn, kiểm thử, kết luận (Thành viên 4, ~3 phút)

Tắt **v3 và v4** (còn 2/4 < quorum = 3). Đừng tắt v1, vì lệnh CLI mặc định nói chuyện với v1. Gửi giao dịch:
```bash
npm run cli -- tx bob dave 10
npm run cli -- chain
```
> Nói: "Chiều cao **không tăng**. Đây không phải lỗi mà là thiết kế đúng: thà **dừng lại**
> còn hơn tạo ra block mà mạng chưa chắc đồng thuận, vì như thế chuỗi sẽ bị phân nhánh.
> PBFT chọn *an toàn* thay vì *luôn sẵn sàng*."

Bật lại 1 node → mạng tự chạy tiếp ngay.

```bash
npm test
```
> "55 test, mỗi thành viên một file: hash & Merkle & phát hiện sửa trộm & quorum/leader (TV1), chữ ký số & chống
> replay & số dư (TV2), đếm phiếu & mô phỏng hỏng 1 node, hỏng 2 node (TV3), API & đồng bộ & từ chối
> block giả (TV4)."

**Kết luận:** nhắc lại 3 điều hệ làm được (bỏ phiếu 2/3, chịu 1 node hỏng, không sửa được lịch sử)
và nói thật những gì còn thiếu so với blockchain thật (câu 25 trong [`CAU-HOI-VAN-DAP.md`](CAU-HOI-VAN-DAP.md)).
