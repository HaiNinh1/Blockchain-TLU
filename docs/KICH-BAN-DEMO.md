# Kịch bản demo trước lớp (khoảng 10–12 phút)

> 💡 Nếu muốn bản demo gọn không cần mở nhiều cửa sổ, chạy `npm run demo` — nó tường thuật
> 4 màn (giao dịch vào chuỗi · bằng chứng đồng thuận · tắt leader · thử tấn công) trong 1 tiến trình.
> Kịch bản dưới đây là bản **chạy mạng thật trên 4 tiến trình**, dùng khi trình bày trước lớp.

Chuẩn bị: mở **5 cửa sổ terminal** — 4 cửa sổ chạy node, 1 cửa sổ gõ lệnh CLI.
(Hoặc gọn hơn: `npm run start:all` rồi `npm run logs`.)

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
> Nói: "4 validator, quorum 3/4, chịu được tối đa 1 node hỏng theo công thức N = 3f + 1."

---

## Màn 2 — Ví và chữ ký số (Thành viên 2, ~2 phút)

```bash
npm run cli -- wallets
npm run cli -- balances
npm run cli -- tx alice bob 100 --fee 2
```
> Nói: "CLI ký giao dịch ngay tại máy bằng khoá riêng của alice, chỉ gửi giao dịch **đã ký** lên node.
> Khoá riêng không bao giờ ra khỏi máy."

Ngay lập tức (trước khi block được tạo):
```bash
npm run cli -- mempool
```
> Nói: "Giao dịch đang chờ trong mempool, chưa được xác nhận."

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

## Màn 4 — Block và bằng chứng đồng thuận (Thành viên 1, ~2 phút)

```bash
npm run cli -- chain
npm run cli -- block 1
```
> Chỉ vào trường `commitVotes`: "Đây là **bằng chứng đồng thuận** — 3 chữ ký của 3 validator
> khác nhau, cùng ký lên đúng block hash này. Ai cũng kiểm tra lại được."
> Chỉ vào `prevHash` và `merkleRoot`: "Đây là hai thứ khiến không ai sửa được lịch sử."

```bash
npm run cli -- verify
npm run cli -- balances
```
> Nói: "Số dư đã cập nhật, và phí giao dịch được trả cho validator đã tạo block."

---

## Màn 5 — Chịu lỗi: tắt leader (Thành viên 3 + 4, ~3 phút) ★ điểm nhấn

Xem trước ai đang là leader của block tiếp theo:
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
> Nói: "Leader chết, mạng chờ hết thời gian rồi tự đổi sang leader mới. Block vẫn được tạo —
> đây chính là khả năng chịu lỗi Byzantine."

Bật lại node vừa tắt:
```bash
npm run node3
```
> Nói: "Node quay lại bị tụt hậu, nó hỏi các node khác, tải block còn thiếu về và **kiểm tra lại
> toàn bộ chữ ký** trước khi chấp nhận — nó không tin ai cả."

```bash
npm run cli -- network
```
> Cả 4 node cùng chiều cao, cùng hash. Chuỗi thống nhất.

---

## Màn 6 — Tắt quá nửa: mạng dừng an toàn (~1 phút)

Tắt thêm 1 node nữa (còn 2/4 < quorum = 3), gửi giao dịch:
```bash
npm run cli -- tx bob dave 10
npm run cli -- chain
```
> Nói: "Chiều cao **không tăng**. Đây không phải lỗi mà là thiết kế đúng: thà **dừng lại**
> còn hơn tạo ra block mà mạng chưa chắc đồng thuận, vì như thế chuỗi sẽ bị phân nhánh.
> Đây là đánh đổi kinh điển: PBFT chọn *an toàn* thay vì *luôn sẵn sàng*."

Bật lại 1 node → mạng tự chạy tiếp ngay.

---

## Màn 7 — Kiểm thử (bất kỳ ai, ~1 phút)

```bash
npm test
```
> 38 test: hash & Merkle, chữ ký số, chống giả mạo/replay/tiêu quá số dư,
> đếm phiếu, chặn bỏ phiếu 2 lần, mô phỏng 4 node đạt đồng thuận,
> mô phỏng hỏng 1 node và hỏng 2 node.
