# Kịch bản demo trước lớp (khoảng 20 phút)

> 💡 Nếu muốn bản demo gọn không cần mở nhiều cửa sổ, chạy `npm run demo` — nó tường thuật
> 4 màn (giao dịch vào chuỗi · bằng chứng đồng thuận · tắt leader · thử tấn công) trong 1 tiến trình.
> Kịch bản dưới đây là bản **chạy mạng thật trên 4 tiến trình**, dùng khi trình bày trước lớp.

**Thứ tự trình bày: TV1 → TV2 → TV3 → TV4**, mỗi người một màn, đi theo đúng tầng của mình:

| Màn | Người trình bày | Nội dung | Thời gian |
|---|---|---|---|
| 1 | **TV1 — Nguyễn Hồng Phúc** (nhóm trưởng) | Giới thiệu đề tài; block, chuỗi, bằng chứng đồng thuận; sửa trộm block | ~5' |
| 2 | **TV2 — Nguyễn Hải Ninh** | Ví, ký giao dịch tại máy, mempool, nonce | ~4' |
| 3 | **TV3 — Nguyễn Hữu Quân** | 4 pha bỏ phiếu; tắt leader → đổi leader | ~5' |
| 4 | **TV4 — Trần Văn Hồng Quân** | Node quay lại tự đồng bộ; tắt 2 node → dừng an toàn; kiểm thử; kết luận | ~5' |

---

## Chuẩn bị TRƯỚC giờ trình bày (cả nhóm, làm trước khi thầy vào)

Mở **5 cửa sổ terminal** — 4 cửa sổ chạy node (để thầy nhìn thấy log), 1 cửa sổ gõ lệnh CLI:
```bash
npm run node1    # terminal 1
npm run node2    # terminal 2
npm run node3    # terminal 3
npm run node4    # terminal 4
```

Ở cửa sổ CLI, tạo sẵn **block #1** để TV1 có block mà trình bày:
```bash
npm run cli -- tx alice bob 100 --fee 2
npm run cli -- chain      # phải thấy block #1 có phiếuĐồngThuận=3
```

> Không muốn mở 4 cửa sổ? Dùng `npm run start:all` (các node chạy nền, log ở `logs/`). Khi đó muốn tắt
> một node thì gõ `kill $(cat logs/v3.pid)`, muốn bật lại thì chạy lại `npm run start:all` — nó chỉ bật
> những node đang tắt. Dừng hẳn: `npm run stop:all`.

Chạy thử toàn bộ kịch bản **ít nhất một lần ở nhà** trước buổi trình bày.

---

## Màn 1 — Giới thiệu đề tài & cấu trúc chuỗi khối (TV1 — Nguyễn Hồng Phúc, ~5 phút)

**Giới thiệu (không cần lệnh):** mở README, chỉ vào sơ đồ 4 tầng.
> "Nhóm em xây một blockchain thu nhỏ chạy trên 4 node độc lập. Điểm chính của đề là
> **đồng thuận bằng bỏ phiếu** thay cho đào coin: block chỉ vào chuỗi khi ≥ 3/4 validator ký đồng ý.
> Em làm cấu trúc block và chuỗi, bạn Ninh làm ví và giao dịch, bạn Hữu Quân làm bộ máy bỏ phiếu,
> bạn Hồng Quân làm mạng nối 4 node."

```bash
npm run cli -- validators
```
> "Hệ có **4 validator**, cần **3 phiếu** để thông qua, chịu được **1 node hỏng** theo công thức
> N = 3f + 1. Leader luân phiên theo công thức (height + round) % 4."

```bash
npm run cli -- chain
npm run cli -- block 1
```
> Chỉ vào `commitVotes`: "Đây là **bằng chứng đồng thuận** — 3 chữ ký của 3 validator khác nhau, cùng ký
> lên đúng block hash này. Ai cũng kiểm tra lại được."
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
> "Kẻ xấu chỉ sửa được bản sao trên máy mình, và bị phát hiện ngay. Các node khác vẫn giữ bản đúng,
> nên không lừa được ai."

**Bắt buộc** khôi phục node v1 trước khi sang màn sau: Ctrl+C ở terminal 1, rồi `npm run node1`
→ sau vài giây nó tự tải lại chuỗi đúng. Kiểm tra: `npm run cli -- verify` → ✔.

---

## Màn 2 — Ví và chữ ký số (TV2 — Nguyễn Hải Ninh, ~4 phút)

```bash
npm run cli -- wallets
npm run cli -- balances
```
> "Mỗi ví có cặp khoá Ed25519. Địa chỉ ví là 20 byte đầu của SHA-256(khoá công khai)."

Gửi giao dịch rồi **gõ ngay** lệnh xem mempool (block được chốt sau khoảng 1 giây):
```bash
npm run cli -- tx alice carol 50
npm run cli -- mempool
```
> "CLI chính là cái ví. Nó ký giao dịch ngay tại máy bằng khoá riêng của alice, rồi chỉ gửi giao dịch
> **đã ký** lên node. Khoá riêng không bao giờ ra khỏi máy. Node kiểm tra chữ ký, nonce và số dư rồi mới
> cho vào phòng chờ. Nonce là số thứ tự của ví alice — chép lại giao dịch cũ gửi lần nữa sẽ bị từ chối."

```bash
npm run cli -- balances
```
> "Alice bị trừ tiền chuyển + phí, carol được cộng, phí trả cho validator đã tạo block."

---

## Màn 3 — Quy trình bỏ phiếu & chịu lỗi (TV3 — Nguyễn Hữu Quân, ~5 phút) ★

Nhìn vào log của các node (giao dịch bạn Ninh vừa gửi nằm ở block #2), chỉ rõ 4 dòng theo đúng thứ tự:
```
[v3] ① ĐỀ XUẤT       Tôi là leader → gom 1 giao dịch, tạo block #2 (hash ...) và phát cho cả mạng
[v1] ② PREVOTE       Đã kiểm tra block ... của v3: HỢP LỆ → tôi ký phiếu đồng ý
[v1] ③ PRECOMMIT     Đã đếm được 3/4 phiếu prevote cho block ... (cần 3) → tôi cam kết bằng phiếu precommit
[v1] ④ CHỐT BLOCK ✔  Đủ 3/4 phiếu precommit → block #2 chính thức vào chuỗi cùng 1 giao dịch
```

```bash
npm run cli -- consensus
```
> "Mỗi validator ký một lá phiếu. Đủ 3/4 phiếu prevote thì chuyển sang precommit; đủ 3/4 phiếu
> precommit thì block mới được nối vào chuỗi. Cần 2 vòng để không node nào chốt một block mà
> node khác chưa thấy đủ phiếu."

**Tắt leader:** xem ai là leader của block tiếp theo:
```bash
npm run cli -- status
```
Tắt đúng node đó (Ctrl+C ở terminal của nó — với block #3 là **v4**), rồi gửi giao dịch:
```bash
npm run cli -- tx bob dave 20
```
Chờ khoảng 5 giây, quan sát log các node còn lại:
```
[v1] ⏰ ĐỔI LEADER    Hết 5000ms mà chưa chốt được block — nghi ngờ v4 có vấn đề, chuyển quyền đề xuất sang v1
[v1] VÀO VÒNG        Bắt đầu block #3 vòng 1 — leader là v1 (chính tôi)
[v1] ④ CHỐT BLOCK ✔  Đủ 3/4 phiếu precommit → block #3 chính thức vào chuỗi
```
> "Leader chết, mạng chờ hết thời gian rồi tự đổi sang leader mới. Block vẫn được tạo —
> đây là khả năng chịu lỗi Byzantine."

---

## Màn 4 — Mạng P2P, đồng bộ, dừng an toàn, kết luận (TV4 — Trần Văn Hồng Quân, ~5 phút)

**Node quay lại tự đồng bộ:** bật lại node vừa bị tắt ở màn 3 (`npm run node4`), chờ vài giây:
```bash
npm run cli -- network
```
> "4 node là 4 tiến trình độc lập, không có máy chủ trung tâm. Node vừa quay lại bị tụt hậu, nó hỏi
> các node khác, tải block còn thiếu về và **kiểm tra lại toàn bộ chữ ký** trước khi nhận — nó không tin
> ai cả. Giờ cả 4 node cùng chiều cao, cùng hash."

**Tắt quá nửa:** tắt **v3 và v4** (còn 2/4 < quorum = 3). Đừng tắt v1, vì CLI mặc định nói chuyện với v1.
```bash
npm run cli -- tx carol alice 10
npm run cli -- chain
```
> "Chiều cao **không tăng**. Đây không phải lỗi mà là thiết kế đúng: thà **dừng lại** còn hơn tạo ra
> block mà mạng chưa chắc đồng thuận. PBFT chọn *an toàn* thay vì *luôn sẵn sàng*."

Bật lại 1 node → mạng tự chạy tiếp, giao dịch được chốt.

**Kiểm thử:**
```bash
npm test
```
> "55 test, mỗi thành viên một file: hash & Merkle & sửa trộm & quorum/leader (TV1), chữ ký số & chống
> replay & số dư (TV2), đếm phiếu & mô phỏng hỏng 1 node, hỏng 2 node (TV3), API & đồng bộ & từ chối
> block giả (TV4)."

**Kết luận:** nhắc lại 3 điều hệ làm được (bỏ phiếu 2/3, chịu 1 node hỏng, không sửa được lịch sử)
và nói thật những gì còn thiếu so với blockchain thật (câu 25 trong [`CAU-HOI-VAN-DAP.md`](CAU-HOI-VAN-DAP.md)).
