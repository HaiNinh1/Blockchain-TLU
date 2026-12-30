# Kịch bản demo trước lớp (khoảng 20 phút)

Năm đoạn: nhóm trưởng mở đầu và trình bày phần đồng thuận, Ninh trình bày nghiệp vụ, hai bạn Quân có
đoạn ngắn hơn. Tất cả chạy trên **mạng thật 5 tiến trình** (4 validator + 1 node kiểm toán).
Mọi lệnh chạy ở thư mục gốc của dự án. Nếu máy chiếu có sự cố, phương án dự phòng là `npm run demo`
(8 màn tường thuật, không cần mạng thật).

---

## Chuẩn bị TRƯỚC giờ trình bày (cả nhóm)

```bash
npm install
npm test                         # phải thấy 66 passed
npm run stop:all                 # phòng còn tiến trình cũ
npm run testnet -- --force       # mạng mới, khoá mới, chuỗi trống
npm run start:all
export WALLET_PASSWORD=demo-password
npm run cli -- network           # 5 node, cùng chiều cao 0, không peer nào mất kết nối
```

Mở sẵn 4 cửa sổ:

| Cửa sổ | Lệnh | Dùng cho |
|---|---|---|
| 1 — Theo dõi | `npm run cli -- watch` | Đồng thuận theo thời gian thực, để suốt buổi |
| 2 — Lệnh | (gõ lệnh demo) | Mọi người dùng chung |
| 3 — Log | `tail -f testnet/logs/vn.log` | Xem log tiếng Việt của một node |
| 4 — Trình duyệt | <http://127.0.0.1:4001/ui/> | Giao diện web, tab Tổng quan |

Nên phóng to chữ terminal (Ctrl + +) để cả lớp đọc được.

---

## Đoạn 1 — Mở đầu (TV1 — Nguyễn Hồng Phúc, ~2 phút)

**Nói:** chuyển tiền Việt Nam → Thái Lan hiện phải qua 2–3 ngân hàng đại lý, đổi VND → USD → THB, mất
1–3 ngày và phải chôn vốn trong tài khoản nostro. Nhóm em làm một sổ cái chung do 4 NHTW cùng vận hành.
Không ai giữ sổ một mình: block cần 3/4 chữ ký. Giới thiệu 3 con số N = 4, quorum = 3, f = 1, và phân công.

```bash
npm run cli -- members           # 4 NHTW + 4 NHTM, chưa ai có tiền
npm run cli -- currencies        # VND, THB, SGD, MYR — mỗi đồng tiền một bên phát hành
```

**Câu chuyển:** "Bây giờ bạn Ninh sẽ đưa tiền vào mạng và thực hiện các lệnh thanh toán."

---

## Đoạn 2 — Phát hành, chuyển tiền, PvP (TV2 — Nguyễn Hải Ninh, ~5 phút)

**Nói:** ví là file mã hoá bằng mật khẩu. CLI ký giao dịch ngay trên máy, khoá không bao giờ gửi đi.

```bash
# 1. NHTW Việt Nam phát hành 5 tỷ VND cho bank-vn (bank-vn đã nộp dự trữ ngoài chuỗi)
npm run cli -- mint --from cb-vn --to bank-vn --amount 5000000000
npm run cli -- mint --from cb-th --to bank-th --amount 10000000

# 2. Thanh toán xuyên biên giới, có mã nghiệp vụ
npm run cli -- transfer --from bank-vn --to bank-th --currency VND --amount 250000000 --payment-id INV-001
#    Gửi trùng đúng mã INV-001 → bị từ chối
npm run cli -- transfer --from bank-vn --to bank-th --currency VND --amount 250000000 --payment-id INV-001
npm run cli -- payment bank-vn INV-001     # tra lệnh theo mã nghiệp vụ

# 3. Đổi 1 tỷ VND lấy 1,3 triệu THB bằng PvP
npm run cli -- swap-offer --from bank-vn --to bank-th --give 1000000000:VND --receive 1300000:THB
npm run cli -- balances                    # 1 tỷ VND của bank-vn đã bị KHOÁ
npm run cli -- swap-accept --from bank-th --offer <mã lệnh chào in ở trên>
npm run cli -- balances                    # hai vế đã chuyển cùng lúc

# 4. PvP thất bại: bank-th không đủ THB
npm run cli -- swap-offer --from bank-vn --to bank-th --give 100000000:VND --receive 99000000:THB
npm run cli -- swap-accept --from bank-th --offer <mã>     # bị từ chối, không vế nào chạy
npm run cli -- swap-cancel --from bank-vn --offer <mã>     # bank-vn lấy lại tiền đã khoá
npm run cli -- currencies                  # tổng cung = số dư + ký quỹ
```

Nếu thiếu thời gian, thay cả đoạn bằng `npm run cli -- scenario` (chạy tự động phát hành → chuyển tiền
→ gửi trùng → PvP → PvP thất bại → kiểm toán).

**Câu chuyển:** "Mỗi lệnh vừa rồi nằm trong một block. Bạn Hữu Quân sẽ cho xem một block trông thế nào."

---

## Đoạn 3 — Block trông thế nào, sửa trộm bị phát hiện (TV3 — Nguyễn Hữu Quân, ~3 phút)

**Nói:** header có `prevHash` nối với block trước, `txRoot` là gốc cây Merkle của các giao dịch, `stateRoot`
là mã băm sổ cái sau block. Mã băm block = SHA-256 của header. Cuối block là các phiếu precommit có chữ ký.

```bash
npm run cli -- block latest       # chỉ vào header, txRoot, danh sách commitVotes (3–4 phiếu)
npm run cli -- tx <hash một giao dịch trong block>   # "proofValid": true — bằng chứng Merkle
```

**Sửa trộm dữ liệu trên node kiểm toán:**

```bash
npm run cli -- verify --node http://127.0.0.1:4005          # chuỗi hợp lệ
npm run cli -- tamper 1 --node http://127.0.0.1:4005        # sửa thẳng số tiền trong SQLite của node này
npm run cli -- verify --node http://127.0.0.1:4005          # Block #1: … Hash giao dịch không khớp nội dung
npm run cli -- verify                                       # node vn vẫn hợp lệ — kẻ xấu chỉ hỏng được máy của chính mình
```

**Nói:** sửa một con số thì mã băm giao dịch không còn khớp. Sửa cả mã băm thì Merkle root lệch, sửa cả
header thì mã băm block đổi và chữ ký của 3 validator mất hiệu lực.

**Câu chuyển:** "Còn làm sao để 4 nước cùng đồng ý ghi một block, kể cả khi có node hỏng, bạn Phúc sẽ trình bày."

---

## Đoạn 4 — Bỏ phiếu, khoá block, chịu lỗi (TV1 — Nguyễn Hồng Phúc, ~6 phút) ★

**Nói:** ba bước propose → prevote → precommit; cần 3/4 phiếu ở cả hai vòng. Chỉ vào cửa sổ `watch`.

```bash
npm run cli -- consensus          # nhật ký từng bước của các vòng gần nhất
```

**Tắt leader:**

```bash
npm run cli -- status             # xem dòng "leader" của block kế tiếp, ví dụ "my"
kill $(cat testnet/logs/my.pid)   # tắt đúng node đó
npm run cli -- transfer --from bank-vn --to bank-th --currency VND --amount 1000000
```

Chỉ vào `watch` hoặc log: `⏰ HẾT GIỜ` (không có đề xuất, bầu NIL) → `⏰ ĐỔI LEADER` (sang vòng 1,
leader mới) → `④ CHỐT BLOCK ✔` với 3/4 chữ ký. Giao dịch chốt sau khoảng 4 giây thay vì 0,5 giây.

**Giải thích khoá block (dùng Hình 11 trong báo cáo):** nếu một node đã chốt X ở vòng 0 mà các node khác
không biết, thì vòng 1 vẫn phải chốt X. Khoá buộc leader mới đề xuất lại X. Chạy kiểm thử chứng minh:

```bash
npx vitest run tests/consensus.test.ts    # 12 passed, gồm "KỊCH BẢN PHÂN NHÁNH CỦA BẢN CŨ"
```

(Tuỳ chọn) Tắt thêm node thứ hai → gửi giao dịch → không chốt được: mạng dừng an toàn, không ghi sai.

**Khởi động lại và đồng bộ:**

```bash
npm run start:all                 # chỉ bật lại node đã tắt; các node khác "đã chạy sẵn"
tail -n 5 testnet/logs/my.log     # "chiều cao hiện tại: N" (đọc từ SQLite) → "ĐỒNG BỘ Tải k block … đã kiểm chữ ký đầy đủ"
npm run cli -- network            # các node lại cùng chiều cao, cùng mã băm
```

**Nói:** node mới bật không cần tin peer: mỗi block tải về đều được kiểm đủ sáu cửa và 3 chữ ký.

**Câu chuyển:** "Bạn Hồng Quân sẽ cho thấy ngân hàng dùng hệ thống này qua giao diện web thế nào."

---

## Đoạn 5 — Giao diện, triển khai, kết luận (TV4 — Trần Văn Hồng Quân, ~4 phút)

**Giao diện web** (cửa sổ trình duyệt):

1. Tab **Tổng quan**: trạng thái 5 node, vòng phiếu hiện tại, khối mới nhất.
2. Tab **Ví**: chọn `testnet/wallets/bank-vn.json`, mật khẩu `demo-password` → ví được giải mã trong
   trình duyệt (khoá không gửi lên node).
3. Chuyển 1 triệu VND cho bank-th → bảng khối có ngay block mới (đẩy qua SSE), không cần tải lại trang.
4. Tab **Khối**: mở block vừa tạo, chỉ vào các phiếu precommit.

**Nói:** mỗi node chạy từ một file cấu hình; `npm run testnet` sinh khoá ngẫu nhiên và cấu hình cho cả mạng;
có sẵn `Dockerfile` và `docker-compose.yml` để mỗi tổ chức chạy node của mình trong container.

**Kết luận:**

```bash
npm test                          # 66 kiểm thử: đồng thuận 12, chuỗi 12, sổ cái 30, cấu trúc 4, mạng 8
```

Nhắc lại: chạy được như sản phẩm thật (mỗi node một tiến trình hoặc container, có cấu hình, khởi động lại
không mất dữ liệu), đúng đề bài (voting đồng thuận Tendermint), và nêu giới hạn: chưa có TLS, chưa có
quyền riêng tư giao dịch, chưa dùng HSM.

(Tuỳ chọn, nếu còn thời gian) `docker compose -f testnet/docker-compose.yml up -d --build` → 5 container
có trạng thái healthy. Phải `npm run stop:all` trước để giải phóng cổng.

---

## Dọn dẹp sau buổi trình bày

```bash
npm run stop:all
npm run reset                     # xoá dữ liệu chuỗi (kể cả block bị sửa trộm), giữ khoá và cấu hình
```

## Khi có sự cố

| Triệu chứng | Cách xử lý |
|---|---|
| `EADDRINUSE` khi `start:all` | Còn tiến trình cũ hoặc container Docker: `npm run stop:all`, `docker compose -f testnet/docker-compose.yml down` |
| CLI báo "chưa thấy chốt sau 30 giây" | `npm run cli -- network`: có ít nhất 3 validator đang chạy không? Bật lại bằng `npm run start:all` |
| Giải mã ví báo sai mật khẩu | Kiểm tra `WALLET_PASSWORD`; mạng tạo bằng `npm run testnet` có mật khẩu mặc định `demo-password` |
| `verify` báo hỏng ngoài ý muốn | Do lần `tamper` trước: `npm run reset` rồi `npm run start:all` |
| Máy chiếu không chạy được mạng thật | `npm run demo`: 8 màn tương tự trong một tiến trình |
