---
# ═══ THÔNG TIN TRANG BÌA — sửa trực tiếp ở đây ═══
output: BaoCao_Blockchain-TLU.docx
toc_title: MỤC LỤC
cover:
  top: ["BỘ GIÁO DỤC VÀ ĐÀO TẠO", "BỘ NÔNG NGHIỆP VÀ MÔI TRƯỜNG"]
  school: TRƯỜNG ĐẠI HỌC THỦY LỢI
  faculty: KHOA CÔNG NGHỆ THÔNG TIN
  logo: images/logo-tlu.png
  kind: BÁO CÁO BÀI TẬP LỚN
  course: "MÔN: CHUỖI KHỐI VÀ CÔNG NGHỆ SỔ CÁI PHÂN TÁN"
  title: VIẾT CHƯƠNG TRÌNH TẠO BLOCKCHAIN MINI CÓ CƠ CHẾ VOTING ĐỒNG THUẬN
  subtitle: "Ứng dụng: mạng thanh toán liên ngân hàng xuyên biên giới đa tiền tệ"
  group: NHÓM 8
  members_label: "Thành viên nhóm:"
  members:
    - ["Nguyễn Hồng Phúc (Nhóm trưởng)", "2351170611"]
    - ["Nguyễn Hải Ninh", "2351170609"]
    - ["Nguyễn Hữu Quân", "2351170612"]
    - ["Trần Văn Hồng Quân", "2351170613"]
  place_date: Hà Nội, tháng 12 năm 2026
---

# DANH MỤC TỪ VIẾT TẮT VÀ THUẬT NGỮ

Table: Bảng 1. Từ viết tắt và thuật ngữ dùng trong báo cáo

| Viết tắt / thuật ngữ | Ý nghĩa |
|---|-------------|
| BFT | Byzantine Fault Tolerance — chịu lỗi Byzantine: hệ thống vẫn đúng khi một số node hỏng hoặc gian lận |
| NHTW | Ngân hàng trung ương |
| NHTM | Ngân hàng thương mại |
| Validator | Node có quyền đề xuất và bỏ phiếu cho block |
| Node quan sát | Node lưu bản sao đầy đủ và tự kiểm chứng chuỗi nhưng không bỏ phiếu (dùng cho kiểm toán, cơ quan giám sát) |
| Quorum | Số phiếu tối thiểu để một quyết định có hiệu lực: ⌊2N/3⌋ + 1 |
| Leader / proposer | Validator có quyền đề xuất block ở một vòng (round) cụ thể |
| Prevote, precommit | Hai vòng bỏ phiếu của thuật toán Tendermint |
| NIL | Phiếu trắng — không đồng ý block nào ở vòng này |
| Khoá (lock) | Cam kết của validator không bỏ phiếu cho block khác sau khi đã precommit một block |
| Nostro / vostro | Tài khoản một ngân hàng mở tại ngân hàng nước ngoài (nostro: "của chúng tôi ở chỗ các anh") |
| PvP | Payment versus Payment — hai vế của giao dịch đổi tiền được thanh toán đồng thời, hoặc cả hai, hoặc không vế nào |
| Rủi ro Herstatt | Rủi ro một bên đã trả tiền nhưng chưa nhận được tiền đối ứng trong giao dịch ngoại hối |
| Token bảo chứng | Đơn vị tiền trên chuỗi, mỗi đơn vị được bảo đảm 1:1 bằng tiền dự trữ thật tại NHTW |
| Mempool | Hàng đợi giao dịch đã kiểm tra, chờ được đưa vào block |
| stateRoot | Mã băm của toàn bộ trạng thái sổ cái sau khi áp dụng block |
| PBKDF2, AES-GCM | Thuật toán dẫn xuất khoá từ mật khẩu và thuật toán mã hoá có xác thực, dùng để bảo vệ file ví |
| WAL | Write-Ahead Log — nhật ký ghi trước, dùng để khôi phục trạng thái sau sự cố |

# I. GIỚI THIỆU ĐỀ TÀI

## 1. Bối cảnh: thanh toán xuyên biên giới giữa các ngân hàng

Khi một doanh nghiệp Việt Nam trả tiền hàng cho đối tác ở Thái Lan, tiền không đi thẳng từ ngân hàng Việt Nam sang ngân hàng Thái Lan. Hai ngân hàng thường không có quan hệ tài khoản trực tiếp với nhau, nên lệnh thanh toán phải đi qua một chuỗi **ngân hàng đại lý** (correspondent banking): ngân hàng Việt Nam mua USD, chuyển qua tài khoản **nostro** của mình tại một ngân hàng đại lý USD, ngân hàng đại lý chuyển tiếp cho ngân hàng đại lý của phía Thái Lan, rồi mới tới ngân hàng nhận và được đổi sang baht. Mỗi chặng là một sổ cái riêng, một lần đối soát và một khoản phí riêng.

Ủy ban Thanh toán và Hạ tầng Thị trường (CPMI) thuộc Ngân hàng Thanh toán Quốc tế (BIS) đã chỉ ra bốn vấn đề lớn của mô hình này: **chi phí cao, tốc độ chậm, khả năng tiếp cận hạn chế và thiếu minh bạch** \[10\]. Từ năm 2020, nhóm G20 đưa việc cải thiện thanh toán xuyên biên giới thành ưu tiên, với lộ trình và các mục tiêu định lượng đến năm 2027 \[11\]. Cũng từ đó, nhiều NHTW thử nghiệm cách dùng **một sổ cái chung** cho nhiều quốc gia, tiêu biểu là Project Dunbar (NHTW Úc, Malaysia, Singapore, Nam Phi cùng BIS) \[12\] và Project mBridge (NHTW Trung Quốc, Hồng Kông, Thái Lan, UAE cùng BIS) \[13\].

```mermaid
%% Hình 1. Thanh toán qua chuỗi ngân hàng đại lý so với thanh toán trên sổ cái chung của liên minh
flowchart LR
  subgraph A["Hiện nay: nhiều trung gian, nhiều sổ cái"]
    direction TB
    VN1["NHTM Việt Nam"] -->|"đổi VND → USD"| C1["NH đại lý USD (nostro)"]
    C1 -->|"chuyển USD"| C2["NH đại lý phía Thái Lan"]
    C2 -->|"đổi USD → THB"| TH1["NHTM Thái Lan"]
  end
  subgraph B["Đề tài: một sổ cái chung"]
    direction TB
    VN2["NHTM Việt Nam"] -->|"1 giao dịch ký số"| L[("Sổ cái chung do<br/>4 NHTW cùng xác nhận,<br/>chốt sau ~1 giây")]
    L -->|"nhận VND, hoặc<br/>đổi PvP sang THB"| TH2["NHTM Thái Lan"]
  end
  A ~~~ B
```

## 2. Bài toán đặt ra

Nếu các ngân hàng ở nhiều nước cùng ghi chép trên một sổ cái chung, câu hỏi đầu tiên là: **ai giữ sổ cái đó?** Giao cho NHTW của một nước thì các nước còn lại phải chấp nhận hạ tầng thanh toán của mình nằm trong tay nước khác. Giao cho một công ty trung gian thì lại quay về mô hình có một bên trung tâm phải tin tưởng tuyệt đối.

Blockchain liên minh (permissioned / consortium blockchain) giải quyết đúng chỗ này: **mỗi NHTW vận hành một node** giữ bản sao đầy đủ của sổ cái, và một block chỉ được ghi khi **trên 2/3 số node cùng ký xác nhận**. Không quốc gia nào một mình sửa được sổ cái, và hệ thống vẫn chạy khi một node bị hỏng hay mất kết nối. Đây chính là cơ chế "voting đồng thuận" mà đề tài yêu cầu, được đặt vào một bài toán thực tế.

Đề tài trả lời thêm câu hỏi thứ hai: **ai được tạo ra tiền trên chuỗi?** Câu trả lời của nhóm là: mỗi NHTW là bên phát hành *duy nhất* của token đồng tiền nước mình (chỉ NHTW Việt Nam phát hành VND, chỉ NHTW Thái Lan phát hành THB…), mỗi token được bảo chứng 1:1 bằng dự trữ mà NHTM đã nộp tại NHTW. Còn việc *ai là bên phát hành của đồng tiền nào*, ai được làm thành viên, thì do liên minh quyết định bằng biểu quyết của trên 2/3 validator.

## 3. Vì sao các ngân hàng có động lực tham gia

Một hệ thống liên ngân hàng chỉ có ý nghĩa nếu các ngân hàng thấy lợi ích khi dùng nó. Nhóm xác định năm động lực chính:

1. **Giải phóng thanh khoản bị chôn trong tài khoản nostro.** Hiện nay mỗi ngân hàng phải ký quỹ sẵn ngoại tệ ở nhiều ngân hàng đại lý. Trên sổ cái chung, tiền chỉ cần nằm ở một nơi và được chuyển ngay khi cần.
2. **Loại bỏ rủi ro Herstatt bằng PvP.** Năm 1974, ngân hàng Herstatt (Đức) bị đóng cửa giữa ngày giao dịch: các đối tác đã trả mác Đức nhưng không nhận được đô la. Hệ thống CLS ra đời để thanh toán PvP, nhưng chỉ cho 18 đồng tiền lớn; VND, THB và MYR không nằm trong danh sách này \[14\]. Trên mạng của đề tài, giao dịch đổi tiền hai vế xảy ra trong **cùng một giao dịch nguyên tử**.
3. **Đổi trực tiếp VND ⇄ THB, không cần đi vòng qua USD.** Hai ngân hàng tự thoả thuận tỷ giá và hoán đổi trực tiếp, bỏ được một chặng đổi tiền và một chặng phí.
4. **Không quốc gia nào nắm quyền kiểm soát hạ tầng.** Quyền ghi sổ được chia đều cho các NHTW; thay đổi luật chơi (kết nạp thành viên, thêm đồng tiền, thêm hoặc bớt node) đều cần trên 2/3 đồng ý.
5. **Một sổ cái chung, chốt tức thì.** Khi giao dịch đã vào block thì không bao giờ bị đảo ngược. Hai bên nhìn cùng một bản ghi nên gần như không còn việc đối soát chéo cuối ngày.

Nhóm cũng ghi nhận các lý do khiến những hệ thống như vậy khó thành công ngoài thực tế (hiệu ứng mạng, quyền riêng tư dữ liệu, khung pháp lý); các điểm này được thảo luận ở Chương VIII.

## 4. Mục tiêu của đề tài

**Về kỹ thuật blockchain:**

- Cài đặt đầy đủ các thành phần lõi: hàm băm và JSON chuẩn hoá, cây Merkle, block có liên kết băm và mã băm trạng thái (stateRoot), chữ ký số Ed25519, sổ cái nhiều tài khoản, hàng đợi giao dịch.
- Cài đặt **thuật toán đồng thuận Tendermint đầy đủ** (đề xuất – prevote – precommit, có **cơ chế khoá** và thời gian chờ tăng dần), chịu được f = 1 node lỗi trên N = 4 validator và chứng minh bằng kiểm thử rằng mạng không bao giờ phân nhánh.
- Lưu trữ bền vững trên đĩa (SQLite), khởi động lại không mất dữ liệu; kênh truyền giữa các node có xác thực chữ ký; đồng bộ node tụt hậu theo từng trang và tự kiểm chứng.
- Triển khai được thật: mỗi node là một tiến trình riêng hoặc một container Docker, cấu hình bằng file, khoá sinh ngẫu nhiên.

**Về nghiệp vụ:**

- Nhiều đồng tiền trên cùng một chuỗi, mỗi đồng tiền có đúng một bên phát hành.
- Chuyển tiền xuyên biên giới có mã lệnh thanh toán (paymentId) chống ghi trùng.
- Hoán đổi ngoại tệ PvP nguyên tử có ký quỹ và thời hạn.
- Quản trị liên minh trên chuỗi: kết nạp thành viên, thêm đồng tiền, đóng băng tài khoản, thêm/bớt validator — tất cả qua biểu quyết ≥ 2/3.
- REST API cho hệ thống lõi ngân hàng, công cụ dòng lệnh, giao diện web có ví ký giao dịch ngay trong trình duyệt.

## 5. Phạm vi và giả định

- Mạng mẫu gồm **4 quốc gia giả định**: Việt Nam, Thái Lan, Singapore, Malaysia. Mọi tổ chức trong mạng mẫu đều là **giả lập**; tên thật của các NHTW chỉ được nhắc tới khi trích dẫn tài liệu.
- Mỗi nước có một NHTW (phát hành token) và một NHTM; mỗi NHTW vận hành một node validator; thêm một node quan sát cho đơn vị kiểm toán.
- Việc nộp và rút dự trữ thật diễn ra **ngoài chuỗi**, theo quy trình hiện có của từng NHTW. Trên chuỗi chỉ ghi kết quả: phát hành (mint) khi ngân hàng nộp dự trữ, thu hồi (burn) khi rút.
- Tỷ giá do hai ngân hàng tự thoả thuận ngoài chuỗi; chuỗi chỉ bảo đảm việc đổi tiền là nguyên tử.
- Không có phí giao dịch: chi phí vận hành node do các NHTW chia sẻ theo thoả thuận liên minh.
- Đề tài **không** giải quyết bài toán quyền riêng tư (mọi thành viên thấy mọi giao dịch) và khung pháp lý. Đây là giới hạn có chủ đích, được nêu rõ ở Chương VIII.

## 6. Công nghệ sử dụng

Table: Bảng 2. Công nghệ và thư viện

| Thành phần | Công nghệ | Lý do lựa chọn |
|----|------|---------|
| Ngôn ngữ | TypeScript 5 trên Node.js ≥ 22 | Kiểm tra kiểu chặt chẽ, cùng một ngôn ngữ cho node, CLI và kiểm thử |
| Mật mã | `node:crypto` (SHA-256, Ed25519, PBKDF2, AES-256-GCM) | Có sẵn trong Node.js, không phụ thuộc thư viện ngoài |
| Lưu trữ | `node:sqlite` (SQLite, chế độ WAL) | Giao dịch ACID, một file duy nhất, có sẵn trong Node.js |
| Mạng | HTTP/JSON với Express | Dễ quan sát, dễ tích hợp với hệ thống lõi ngân hàng |
| Giao diện | HTML/CSS/JavaScript thuần + WebCrypto | Không cần bước build; trình duyệt tự ký giao dịch bằng Ed25519 |
| Kiểm thử | Vitest | Chạy nhanh, hỗ trợ TypeScript trực tiếp |
| Triển khai | Docker, Docker Compose | Mỗi node một container, khởi động cả mạng bằng một lệnh |
| Báo cáo | Markdown → DOCX bằng pandoc + python-docx | Báo cáo được quản lý như mã nguồn, dễ sửa và so sánh phiên bản |

# II. CƠ SỞ LÝ THUYẾT

## 1. Hàm băm SHA-256, JSON chuẩn hoá và cây Merkle

**SHA-256** \[7\] biến dữ liệu bất kỳ thành một chuỗi 256 bit. Hệ thống dựa vào ba tính chất của nó: cùng đầu vào luôn cho cùng kết quả; đổi một bit đầu vào làm kết quả thay đổi hoàn toàn; và không thể tìm hai đầu vào khác nhau có cùng mã băm. Nhờ vậy mã băm đóng vai trò "dấu vân tay" của dữ liệu.

Trước khi băm một đối tượng, hệ thống **chuẩn hoá JSON**: sắp xếp khoá theo thứ tự chữ cái ở mọi cấp và bỏ các trường không có giá trị. Lý do là `{"a":1,"b":2}` và `{"b":2,"a":1}` biểu diễn cùng một dữ liệu nhưng cho hai chuỗi JSON khác nhau; nếu không chuẩn hoá, hai node trung thực có thể tính ra hai mã băm khác nhau cho cùng một block và không bao giờ đồng thuận được.

**Cây Merkle** \[6\] gộp N mã băm giao dịch thành một mã gốc (txRoot) lưu trong header của block: băm từng cặp để tạo tầng trên, lặp lại tới khi còn một nút. Ngoài việc phát hiện sửa đổi, cây Merkle cho phép tạo **bằng chứng Merkle**: chỉ với log₂N mã băm, một ngân hàng chứng minh được giao dịch của mình nằm trong block mà không cần tải cả block. API tra cứu giao dịch của hệ thống trả kèm bằng chứng này.

## 2. Chữ ký số Ed25519 và chống phát lại

**Ed25519** \[5\] là thuật toán chữ ký số trên đường cong Edwards, khoá 32 byte, chữ ký 64 byte, ký và xác minh rất nhanh. Mỗi tổ chức có một cặp khoá: khoá bí mật dùng để ký, khoá công khai dùng để xác minh. Địa chỉ tài khoản là 20 byte đầu của SHA-256(khoá công khai).

Trong hệ thống, Ed25519 được dùng ở năm nơi: tổ chức ký giao dịch; leader ký đề xuất block; leader ký lên block; validator ký từng phiếu bầu; node ký từng yêu cầu HTTP gửi cho node khác.

Một chữ ký đúng vẫn có thể bị **phát lại** (replay): kẻ xấu bắt được giao dịch hợp lệ rồi gửi lại lần nữa, hoặc gửi sang một mạng khác dùng cùng khoá. Hệ thống chặn cả hai: mỗi tài khoản có **nonce** tăng dần (giao dịch nonce cũ bị từ chối), và **mã mạng (chainId)** nằm trong dữ liệu được ký của mọi giao dịch, phiếu bầu và đề xuất, nên chữ ký của mạng thử nghiệm không dùng được trên mạng thật.

## 3. Mô hình lỗi Byzantine và ngưỡng 2/3

Bài toán các vị tướng Byzantine \[2\] mô tả nhiều bên phải thống nhất một quyết định trong khi một số bên có thể im lặng, chậm, hoặc cố tình nói dối (gửi thông tin khác nhau cho những người khác nhau). Kết quả kinh điển: để chịu được **f** node Byzantine, cần ít nhất **N = 3f + 1** node.

Lập luận ngắn gọn: hệ thống chỉ có thể chờ N − f phản hồi, vì f node lỗi có thể không bao giờ trả lời. Trong N − f phản hồi đó vẫn có thể có tới f phản hồi gian dối, nên số phản hồi trung thực chắc chắn là N − 2f. Muốn phe trung thực áp đảo phe gian dối thì N − 2f > f, tức N > 3f.

Hệ thống dùng **quorum = ⌊2N/3⌋ + 1**. Với N = 4: f = 1, quorum = 3. Tính chất then chốt: **hai tập quorum bất kỳ luôn giao nhau ở ít nhất f + 1 node**, nên trong phần giao có ít nhất một node trung thực. Node trung thực không bao giờ ký cho hai block khác nhau ở cùng một vị trí, vì vậy không thể có hai block khác nhau cùng đạt quorum.

Table: Bảng 3. Số node lỗi chịu được theo số validator

| Số validator N | Chịu được f node lỗi | Quorum ⌊2N/3⌋+1 |
|:-:|:-:|:-:|
| 4 | 1 | 3 |
| 5 | 1 | 4 |
| 7 | 2 | 5 |
| 10 | 3 | 7 |

## 4. Mô hình mạng đồng bộ một phần

Fischer, Lynch và Paterson \[9\] chứng minh rằng trong mạng **hoàn toàn bất đồng bộ** (bản tin có thể trễ tuỳ ý), không thuật toán tất định nào vừa luôn an toàn vừa luôn kết thúc, dù chỉ một node có thể hỏng. Dwork, Lynch và Stockmeyer \[8\] đưa ra mô hình **đồng bộ một phần**: mạng có thể hỗn loạn trong một thời gian, nhưng sau một thời điểm không biết trước (GST) thì bản tin tới nơi trong thời gian giới hạn.

Thuật toán của hệ thống được thiết kế theo mô hình này:

- **An toàn (safety) luôn đúng**, bất kể mạng trễ thế nào: không bao giờ có hai block khác nhau ở cùng chiều cao.
- **Sống (liveness) đúng khi mạng ổn định trở lại**: khi đủ quorum node liên lạc được với nhau, mạng sẽ tiếp tục chốt block.

Khi phải chọn giữa hai tính chất, hệ thống luôn **ưu tiên an toàn**: nếu chỉ còn 2/4 node hoạt động, mạng dừng lại chứ không tạo block thiếu đồng thuận. Với hệ thống thanh toán, dừng vài phút còn tốt hơn nhiều so với ghi sai một khoản tiền.

## 5. Thuật toán đồng thuận Tendermint

Hệ thống cài đặt thuật toán Tendermint theo bài báo của Buchman, Kwon và Milosevic \[4\], là hậu duệ của PBFT \[3\] và được dùng trong CometBFT \[15\].

### 5.1. Ba bước bỏ phiếu ở mỗi vòng

Mỗi chiều cao (height) gồm một hoặc nhiều **vòng** (round). Mỗi vòng có một leader cố định, đi qua ba bước:

1. **Đề xuất (propose).** Leader đóng gói giao dịch thành block, ký và gửi đề xuất cho mọi validator.
2. **Prevote.** Mỗi validator tự kiểm tra block (cấu trúc, chữ ký, từng giao dịch, stateRoot). Hợp lệ thì ký prevote cho block, không thì ký prevote NIL (phiếu trắng).
3. **Precommit.** Validator thấy ≥ 2/3 prevote cho cùng một block (gọi là một **polka**) thì **khoá** block đó và ký precommit cho nó.

Khi thấy ≥ 2/3 precommit cho cùng một block, validator **chốt** (commit) block. Tập phiếu precommit được gắn vào block làm **bằng chứng đồng thuận**, để bất kỳ ai sau này cũng tự kiểm chứng được.

### 5.2. Vì sao cần hai vòng phiếu và cơ chế khoá

Hai vòng phiếu chưa đủ để chống phân nhánh. Xét kịch bản sau với 4 validator A, B, C, D:

- Ở vòng 0, cả bốn prevote cho block X. A, B, C thấy polka và precommit X.
- Phiếu precommit của B và C tới được A, nên A có đủ 3 precommit và **chốt X**.
- Nhưng các phiếu precommit bị trễ, không tới B, C, D. Ba node này hết giờ, sang vòng 1.
- Leader vòng 1 là B. Nếu B được tự do đề xuất **block mới Y**, B, C, D có thể chốt Y. Khi đó mạng có **hai block khác nhau ở cùng chiều cao**: A giữ X, ba node còn lại giữ Y.

Phiên bản trước của nhóm không có cơ chế khoá và mắc đúng lỗi này. Tendermint chặn kịch bản trên bằng hai quy tắc:

- **Khoá:** validator đã precommit X ở vòng r sẽ không prevote cho block nào khác X ở các vòng sau, trừ khi thấy bằng chứng 2/3 prevote cho block khác ở một vòng **mới hơn** r.
- **Đề xuất lại:** leader đã thấy polka cho X (validBlock) phải đề xuất lại **chính X** ở vòng sau, kèm số vòng của polka (polRound), chứ không được tạo block mới.

Áp vào kịch bản: B, C đã khoá X nên ở vòng 1, B đề xuất lại X, và cả mạng chốt X. Nhóm có kiểm thử dựng lại đúng kịch bản này; tắt cơ chế khoá thì kiểm thử phát hiện ngay hai block khác nhau (Mục VII.2).

### 5.3. Đổi vòng, thời gian chờ tăng dần và nhảy vòng

- **Thời gian chờ:** chờ đề xuất 3 giây; chờ phiếu prevote và precommit mỗi loại 1 giây. Mỗi vòng sau cộng thêm 0,5 giây, để khi mạng chậm, các vòng sau đủ dài cho bản tin tới nơi.
- **Đổi leader (view change):** vòng r không chốt được thì sang vòng r + 1, quyền đề xuất chuyển cho validator kế tiếp.
- **Nhảy vòng:** thấy f + 1 validator đã ở vòng cao hơn thì nhảy theo ngay, vì chắc chắn có ít nhất một node trung thực đã ở đó.
- **Chốt ở bất kỳ vòng nào:** thấy 2/3 precommit cho một block ở vòng nào (kể cả vòng cũ) cũng chốt ngay.

## 6. Token bảo chứng và mô hình phát hành

Các dự án như Dunbar \[12\] và mBridge \[13\] dùng tiền số NHTW bán buôn (wholesale CBDC). Đề tài chọn một mô hình đơn giản hơn, giống **tiền gửi được token hoá**:

1. NHTM nộp dự trữ thật vào tài khoản tại NHTW của nước mình (ngoài chuỗi).
2. NHTW ký giao dịch `mint` phát hành số token tương ứng cho NHTM trên chuỗi.
3. Token lưu chuyển tự do giữa các thành viên trên chuỗi.
4. Khi ngân hàng muốn rút, token được chuyển về NHTW và bị `burn`; NHTW trả lại dự trữ ngoài chuỗi.

Bất biến được bảo đảm ở mọi thời điểm: **tổng cung của mỗi đồng tiền = tổng số dư mọi tài khoản + phần đang ký quỹ trong lệnh hoán đổi**. Kiểm thử tự động kiểm tra bất biến này.

## 7. Thanh toán PvP và ký quỹ

Hoán đổi giữa ngân hàng A (trả VND) và ngân hàng B (trả THB) diễn ra hai bước:

1. A gửi **lệnh chào** (swap_offer) nêu rõ đối tác B, vế A trả, vế A nhận, thời hạn. Ngay khi lệnh chào vào block, số VND của A bị **ký quỹ** (escrow): trừ khỏi số dư, giữ trong lệnh chào.
2. B gửi **chấp nhận** (swap_accept). Trong **cùng một giao dịch**, hệ thống kiểm tra B đủ THB, chuyển VND đang ký quỹ cho B và chuyển THB của B cho A. Thiếu bất kỳ điều kiện nào thì giao dịch bị từ chối và **không vế nào** được chuyển.

Nếu B không chấp nhận, A (hoặc B, để từ chối) có thể huỷ (swap_cancel) và tiền ký quỹ trả về A. Lệnh chào hết hạn thì không chấp nhận được nữa, chỉ còn huỷ được. Vì mọi bước đều là giao dịch trên chuỗi do 2/3 validator xác nhận, không bên nào có thể "đã trả mà chưa nhận".

# III. PHÂN TÍCH YÊU CẦU

## 1. Các bên tham gia

Table: Bảng 4. Các bên tham gia và quyền hạn

| Bên tham gia | Vai trò | Quyền trên chuỗi |
|----|--------|--------|
| NHTW (central_bank) | Bên phát hành đồng tiền nước mình, vận hành node validator | Phát hành và thu hồi đúng đồng tiền mình quản lý; chuyển tiền |
| NHTM (bank) | Thành viên thanh toán | Chuyển tiền, chào, chấp nhận và huỷ hoán đổi |
| Node validator | Do NHTW vận hành | Đề xuất và bỏ phiếu cho block; đề xuất và biểu quyết quản trị |
| Node quan sát | Đơn vị kiểm toán, cơ quan giám sát | Lưu bản sao đầy đủ, tự kiểm chứng, tra cứu; không bỏ phiếu |
| Hệ thống lõi ngân hàng | Phần mềm nội bộ của NHTM | Gửi giao dịch đã ký và tra trạng thái qua REST API |

## 2. Yêu cầu chức năng

Table: Bảng 5. Yêu cầu chức năng

| Mã | Yêu cầu | Đáp ứng bởi |
|:-:|---------|------|
| F1 | NHTW phát hành và thu hồi token đồng tiền của mình; không ai khác làm được | Giao dịch `mint`, `burn` |
| F2 | Thành viên chuyển tiền cho nhau bằng bất kỳ đồng tiền nào; mỗi lệnh có mã paymentId không được ghi trùng | `transfer` + chỉ mục paymentId |
| F3 | Hai ngân hàng đổi hai đồng tiền nguyên tử (PvP) có ký quỹ và thời hạn | `swap_offer`, `swap_accept`, `swap_cancel` |
| F4 | Liên minh kết nạp thành viên, thêm đồng tiền, đóng băng/gỡ đóng băng tài khoản, thêm/bớt validator và node quan sát với ≥ 2/3 phiếu | `gov_propose`, `gov_approve` |
| F5 | Tra cứu số dư, lịch sử, trạng thái một giao dịch hay một lệnh thanh toán, kèm bằng chứng Merkle | REST API, CLI, giao diện web |
| F6 | Kiểm toán: phát lại toàn chuỗi từ genesis và phát hiện mọi sửa đổi | `/verify`, node quan sát |
| F7 | Theo dõi trạng thái mạng và quá trình bỏ phiếu theo thời gian thực | `/network`, `/consensus`, `/events` |

## 3. Yêu cầu phi chức năng

Table: Bảng 6. Yêu cầu phi chức năng

| Mã | Yêu cầu | Cách đáp ứng |
|:-:|---------|------|
| N1 | An toàn: không bao giờ có hai block khác nhau ở cùng chiều cao khi số node lỗi ≤ f | Tendermint có khoá; chống ký đôi được lưu trên đĩa |
| N2 | Chốt tức thì: giao dịch đã vào block thì không bị đảo ngược | Block chỉ vào chuỗi khi có ≥ 2/3 precommit |
| N3 | Chịu lỗi: mạng 4 node vẫn chạy khi 1 node hỏng, kể cả khi đó là leader | Đổi vòng, đổi leader, thời gian chờ tăng dần |
| N4 | Bền vững: tắt máy đột ngột không mất block đã chốt | SQLite, ghi block và trạng thái trong một giao dịch ACID |
| N5 | Xác thực: chỉ node trong danh sách mới gửi được bản tin nội bộ | Mọi yêu cầu `/p2p/*` phải có chữ ký Ed25519 của node |
| N6 | Bảo vệ khoá: file ví không chứa khoá ở dạng rõ | PBKDF2-SHA256 600.000 vòng + AES-256-GCM |
| N7 | Triển khai được: mỗi node chạy độc lập trên máy hoặc container riêng | File cấu hình, Docker, Docker Compose |

## 4. Sơ đồ ca sử dụng

```mermaid
%% Hình 2. Sơ đồ ca sử dụng của hệ thống
flowchart LR
  CB(["NHTW"])
  BK(["NHTM"])
  VA(["Node validator"])
  AU(["Kiểm toán"])
  subgraph S["Mạng thanh toán liên ngân hàng"]
    U1["Phát hành / thu hồi token"]
    U2["Chuyển tiền xuyên biên giới"]
    U3["Hoán đổi ngoại tệ PvP"]
    U6["Tra cứu số dư, lệnh thanh toán,<br/>bằng chứng Merkle"]
    U4["Đề xuất, biểu quyết quản trị"]
    U5["Bỏ phiếu đồng thuận cho block"]
    U7["Kiểm chứng toàn chuỗi"]
  end
  CB --> U1
  CB --> U2
  BK --> U2
  BK --> U3
  BK --> U6
  VA --> U4
  VA --> U5
  AU --> U6
  AU --> U7
```

# IV. THIẾT KẾ HỆ THỐNG

## 1. Mô hình triển khai

Mỗi NHTW vận hành một node validator trên hạ tầng của mình. NHTM của nước nào kết nối với node của NHTW nước đó qua REST API; khoá ký nằm ở phía ngân hàng, node chỉ nhận giao dịch đã ký. Các validator nói chuyện trực tiếp với nhau qua kênh HTTP có chữ ký. Node quan sát của đơn vị kiểm toán đồng bộ block từ các validator và tự kiểm chứng, không tham gia bỏ phiếu.

```mermaid
%% Hình 3. Mô hình triển khai của mạng mẫu 4 quốc gia
flowchart TB
  bvn["Hệ thống lõi<br/>NHTM Việt Nam"] -->|"REST API"| nvn["Validator vn<br/>NHTW Việt Nam"]
  bth["Hệ thống lõi<br/>NHTM Thái Lan"] -->|"REST API"| nth["Validator th<br/>NHTW Thái Lan"]
  bsg["Hệ thống lõi<br/>NHTM Singapore"] -->|"REST API"| nsg["Validator sg<br/>NHTW Singapore"]
  bmy["Hệ thống lõi<br/>NHTM Malaysia"] -->|"REST API"| nmy["Validator my<br/>NHTW Malaysia"]
  nvn <--> p2p(["Kênh P2P ngang hàng — đề xuất, phiếu, giao dịch đều có chữ ký"])
  nth <--> p2p
  nsg <--> p2p
  nmy <--> p2p
  p2p -.->|"đồng bộ block"| aud["Node quan sát (đơn vị kiểm toán)<br/>tự kiểm chứng, không bỏ phiếu"]
  classDef bank fill:#f6f8fb,stroke:#a7b4c6
  classDef val fill:#e3ecf8,stroke:#4a6a96,stroke-width:2px
  class bvn,bth,bsg,bmy bank
  class nvn,nth,nsg,nmy val
```

## 2. Kiến trúc phần mềm

Mã nguồn được chia thành các tầng; tầng trên chỉ gọi tầng dưới. Phân công theo từng file xem Chương VI.

```mermaid
%% Hình 4. Kiến trúc phân tầng của mã nguồn (mũi tên: tầng trên gọi tầng dưới)
flowchart TB
  subgraph UI["Giao diện"]
    direction LR
    web["web/ — bảng điều khiển + ví"] ~~~ cli["cli/ — dòng lệnh"]
  end
  subgraph NET["Mạng và vận hành"]
    direction LR
    api["api"] ~~~ node["node"] ~~~ p2p["p2p · auth"] ~~~ cfg["config · main"]
  end
  subgraph CONS["Đồng thuận"]
    direction LR
    eng["engine"] ~~~ prop["proposal · vote"] ~~~ sig["signer"] ~~~ vs["validatorSet"]
  end
  subgraph CORE["Lõi chuỗi"]
    direction LR
    bc["blockchain"] ~~~ blk["block"] ~~~ st["storage"] ~~~ mk["merkle · hash"]
  end
  subgraph LED["Sổ cái"]
    direction LR
    ws["state"] ~~~ mp["mempool"] ~~~ tx["transaction"] ~~~ ks["keys · keystore · amount"]
  end
  UI --> NET
  NET --> CONS
  CONS --> CORE
  CORE --> LED
```

## 3. Cấu trúc dữ liệu

Mọi kiểu dữ liệu trao đổi giữa các tầng được khai báo tập trung trong `src/types.ts`.

### 3.1. Block

Table: Bảng 7. Các trường trong header của block

| Trường | Ý nghĩa |
|----|---------|
| chainId | Mã mạng; block của mạng khác bị từ chối |
| height, round | Chiều cao trong chuỗi và vòng đồng thuận mà block được đề xuất |
| prevHash | Mã băm block trước — tạo liên kết chuỗi |
| timestamp | Thời điểm tạo, luôn lớn hơn block trước và không vượt đồng hồ của người bỏ phiếu quá 15 giây |
| proposer | Mã validator đề xuất block (phải đúng leader của vòng) |
| txRoot | Gốc cây Merkle của các giao dịch |
| stateRoot | Mã băm toàn bộ sổ cái **sau** khi áp dụng block |
| validatorsHash | Mã băm danh sách validator đang có hiệu lực |

Ngoài header, block gồm: `hash` (mã băm của header), `proposerSignature` (chữ ký của leader lên mã băm block), `transactions` và `commitVotes` (các phiếu precommit làm bằng chứng).

Hai quyết định thiết kế đáng chú ý:

- **Mã băm block chỉ tính từ header**, không gồm commitVotes. Validator ký lên mã băm block; nếu phiếu nằm trong dữ liệu được băm thì mỗi phiếu mới lại làm đổi mã băm và vô hiệu các chữ ký trước đó.
- **stateRoot nằm trong header.** Hai node trung thực áp dụng cùng một block lên cùng một trạng thái phải ra cùng stateRoot. Leader khai sai kết quả (ví dụ cộng nhầm tiền cho mình) thì stateRoot không khớp và validator trung thực bỏ phiếu NIL. Khi khởi động lại, node cũng so stateRoot để phát hiện dữ liệu trên đĩa bị hỏng.

```mermaid
%% Hình 5. Cấu trúc chuỗi block: mỗi block trỏ về mã băm block trước và mang bằng chứng đồng thuận
flowchart LR
  G["Block 0 (genesis)<br/>dựng từ genesis.json,<br/>giống hệt ở mọi node"]
  B1["Block 1<br/>prevHash = hash(Block 0)<br/>txRoot, stateRoot<br/>chữ ký leader<br/>≥ 3 phiếu precommit"]
  B2["Block 2<br/>prevHash = hash(Block 1)<br/>txRoot, stateRoot<br/>chữ ký leader<br/>≥ 3 phiếu precommit"]
  G --> B1 --> B2
```

### 3.2. Giao dịch

Mọi giao dịch có chung phần thân: `chainId`, `type`, `from` (địa chỉ người gửi), `nonce`, `timestamp`, `payload` (nội dung riêng theo loại), `publicKey`. Chữ ký là chữ ký Ed25519 lên chuỗi JSON chuẩn hoá của phần thân; mã băm giao dịch là SHA-256 của cùng chuỗi đó. Số tiền luôn là **chuỗi số nguyên** ở đơn vị nhỏ nhất (đồng với VND, xu với THB), xử lý bằng BigInt, nên không bao giờ có sai số làm tròn của số thực.

Table: Bảng 8. Tám loại giao dịch

| Loại | Người gửi hợp lệ | Nội dung (payload) |
|----|------|---------|
| transfer | Thành viên đang hoạt động | to, currency, amount, paymentId, reference |
| mint | Bên phát hành của đồng tiền | to, currency, amount, reference |
| burn | Bên phát hành của đồng tiền | currency, amount, reference |
| swap_offer | NHTM/NHTW đang hoạt động | counterparty, give {currency, amount}, receive {currency, amount}, expiresAt |
| swap_accept | Đúng đối tác được chỉ định | offerId |
| swap_cancel | Bên chào hoặc đối tác | offerId |
| gov_propose | Validator | action (một trong 7 loại hành động quản trị) |
| gov_approve | Validator | proposalId |

### 3.3. Phiếu bầu và đề xuất

- **Phiếu bầu (Vote):** chainId, loại (prevote / precommit), height, round, blockHash (hoặc NIL), validatorId, chữ ký. Phiếu không mang khoá công khai: người nhận tra khoá theo validatorId trong danh sách validator của sổ cái, nên không ai mạo danh được bằng cách tự gắn khoá của mình.
- **Đề xuất (Proposal):** chainId, height, round, polRound, blockHash, proposer, chữ ký, và chính block. `polRound` = −1 với block mới, hoặc số vòng đã có polka khi đề xuất lại block cũ (Mục II.5.2).

## 4. Sổ cái và quy tắc nghiệp vụ

### 4.1. Trạng thái sổ cái

Trạng thái (world state) gồm tám thành phần, tất cả được băm thành stateRoot sau mỗi block:

- **Tài khoản:** nonce và số dư theo từng đồng tiền của mỗi địa chỉ;
- **Thành viên:** mã, tên, vai trò, quốc gia, trạng thái đóng băng;
- **Đồng tiền:** mã, tên, số chữ số thập phân, bên phát hành, tổng cung;
- **Validator** và **node quan sát** đang có hiệu lực;
- **Lệnh chào hoán đổi** đang mở (kèm số tiền ký quỹ);
- **Đề xuất quản trị** đang chờ (kèm danh sách validator đã đồng ý);
- **Chỉ mục paymentId:** (người gửi, paymentId) → mã giao dịch.

Áp dụng một block theo nguyên tắc **tất cả hoặc không**: các giao dịch được chạy lần lượt trên một *bản sao* của trạng thái. Chỉ khi mọi giao dịch hợp lệ và stateRoot khớp, bản sao mới thay thế trạng thái thật.

### 4.2. Quy tắc của từng loại giao dịch

Mỗi giao dịch phải qua hai lớp kiểm tra. Lớp thứ nhất kiểm tra **tự thân**, không cần sổ cái: định dạng, chainId, mã băm, chữ ký, và địa chỉ người gửi khớp khoá công khai. Lớp thứ hai kiểm tra **theo sổ cái**, gồm nonce đúng bằng số kế tiếp và các quy tắc nghiệp vụ trong Bảng 9.

Table: Bảng 9. Quy tắc nghiệp vụ

| Loại | Điều kiện để được chấp nhận | Tác động lên sổ cái |
|----|---------|---------|
| transfer | Người gửi và người nhận là thành viên chưa bị đóng băng, khác nhau; đồng tiền tồn tại; paymentId chưa dùng; đủ số dư | Trừ người gửi, cộng người nhận, ghi chỉ mục paymentId |
| mint | Người gửi là bên phát hành của đồng tiền; người nhận là thành viên | Cộng người nhận, tăng tổng cung |
| burn | Người gửi là bên phát hành và đủ số dư | Trừ số dư, giảm tổng cung |
| swap_offer | Hai bên là thành viên hoạt động; hai đồng tiền khác nhau và tồn tại; đủ tiền vế trả; thời hạn ở tương lai | Ký quỹ vế trả; tạo lệnh chào với mã = mã giao dịch |
| swap_accept | Lệnh chào còn mở, chưa hết hạn; người gửi đúng đối tác; đủ tiền vế đối ứng | Chuyển đồng thời hai vế; đóng lệnh chào |
| swap_cancel | Lệnh chào còn mở; người gửi là bên chào hoặc đối tác | Hoàn tiền ký quỹ cho bên chào; đóng lệnh chào |
| gov_propose | Người gửi là validator; hành động hợp lệ với trạng thái hiện tại | Tạo đề xuất với phiếu đồng ý đầu tiên của người đề xuất |
| gov_approve | Người gửi là validator, chưa đồng ý đề xuất này | Thêm phiếu; đủ quorum thì kiểm tra lại và thực thi hành động |

### 4.3. Hoán đổi PvP

```mermaid
%% Hình 6. Trình tự hoán đổi VND ⇄ THB hai vế đồng thời
sequenceDiagram
  autonumber
  participant A as NHTM Việt Nam
  participant C as Chuỗi (4 validator)
  participant B as NHTM Thái Lan
  A->>C: swap_offer: trả 1 tỷ VND, nhận 1.300.000 THB, hạn 10 phút
  Note over C: Kiểm tra số dư, KÝ QUỸ 1 tỷ VND của A
  A-->>B: Báo mã lệnh chào (ngoài chuỗi)
  B->>C: swap_accept (mã lệnh)
  alt B đủ THB, lệnh còn hạn
    Note over C: CÙNG một giao dịch: VND ký quỹ → B, THB của B → A
  else B thiếu THB hoặc lệnh hết hạn
    Note over C: Từ chối — không vế nào chuyển, VND vẫn ký quỹ
    A->>C: swap_cancel
    Note over C: Hoàn 1 tỷ VND cho A
  end
```

### 4.4. Quản trị liên minh

Mọi thay đổi luật chơi đều là giao dịch trên chuỗi. Một validator gửi `gov_propose` với một trong bảy hành động: `add_member`, `set_frozen`, `add_currency`, `add_validator`, `remove_validator`, `add_observer`, `remove_observer`. Các validator khác gửi `gov_approve`. Khi số validator **hiện tại** đồng ý đạt quorum, hành động được **kiểm tra lại** với trạng thái lúc đó rồi thực thi ngay trong block ấy.

Thêm hay bớt validator làm đổi `validatorsHash`, và **từ block kế tiếp** quorum được tính theo danh sách mới. Ví dụ thêm validator thứ 5 thì quorum tăng từ 3 lên 4. Node của validator mới chỉ cần khởi động với cùng genesis.json, tự đồng bộ chuỗi, rồi bắt đầu bỏ phiếu khi thấy mình có trong danh sách.

```mermaid
%% Hình 7. Quy trình biểu quyết đóng băng một tài khoản
sequenceDiagram
  participant V as vn
  participant T as th
  participant S as sg
  participant C as Sổ cái
  V->>C: gov_propose: đóng băng bank-th
  Note over C: Chờ — đã đồng ý: vn (1/3)
  T->>C: gov_approve
  Note over C: Đã đồng ý: vn, th (2/3)
  S->>C: gov_approve
  Note over C: Đủ 3/3 → kiểm tra lại → thực thi. bank-th bị đóng băng
```

## 5. Giao thức đồng thuận

### 5.1. Chọn leader

Danh sách validator được sắp theo mã (với mạng mẫu: my, sg, th, vn). Leader của chiều cao h, vòng r là `validators[(h + r) mod N]`. Mọi node tự tính ra cùng một leader mà không cần trao đổi. Khi chiều cao tăng, quyền đề xuất xoay vòng; khi vòng tăng (leader cũ không làm việc), quyền chuyển ngay sang người kế tiếp.

### 5.2. Máy trạng thái

```mermaid
%% Hình 8. Máy trạng thái của một vòng đồng thuận tại mỗi validator
stateDiagram-v2
  [*] --> Propose: bắt đầu vòng r
  Propose --> Prevote: nhận đề xuất hợp lệ → prevote block
  Propose --> Prevote: đề xuất sai hoặc trái khoá → prevote NIL
  Propose --> Prevote: hết giờ chờ đề xuất → prevote NIL
  Prevote --> Precommit: ≥ 2/3 prevote cho block → KHOÁ + precommit block
  Prevote --> Precommit: ≥ 2/3 prevote NIL hoặc hết giờ → precommit NIL
  Precommit --> Commit: ≥ 2/3 precommit cho block
  Precommit --> Propose: hết giờ → vòng r+1, đổi leader
  Commit --> [*]: lưu block, sang chiều cao kế tiếp
```

### 5.3. Bảng quy tắc

Bộ máy đồng thuận (`src/consensus/engine.ts`) xử lý theo kiểu **quy tắc trên tập bản tin**. Mỗi khi nhận đề xuất, phiếu bầu hay hết giờ, nó duyệt lại các quy tắc dưới đây theo thứ tự, áp dụng quy tắc đầu tiên thoả mãn, rồi lặp lại cho tới khi không quy tắc nào kích hoạt. Mỗi quy tắc chỉ được kích hoạt một lần cho mỗi vòng.

Table: Bảng 10. Quy tắc của bộ máy đồng thuận

| Thứ tự | Điều kiện | Hành động |
|:-:|---------|---------|
| 1 | Có ≥ 2/3 precommit cho block B ở bất kỳ vòng nào và đã có nội dung B | Chốt B kèm các phiếu đó; sang chiều cao kế tiếp |
| 2 | Có phiếu của ≥ f+1 validator ở vòng r' > vòng hiện tại | Nhảy sang vòng r' |
| 3 | Đang chờ đề xuất, nhận đề xuất block mới (polRound = −1) | Prevote block nếu hợp lệ **và** (chưa khoá hoặc đang khoá chính block đó); ngược lại prevote NIL |
| 4 | Đang chờ đề xuất, nhận đề xuất lại kèm polRound, đã thấy 2/3 prevote ở polRound | Prevote block nếu hợp lệ **và** (vòng khoá ≤ polRound hoặc đang khoá chính block đó); ngược lại NIL |
| 5 | Đã thấy ≥ 2/3 prevote bất kỳ ở vòng này | Bắt đầu đếm giờ chờ prevote |
| 6 | Có ≥ 2/3 prevote cho block của đề xuất vòng này | Khoá block, precommit nó; ghi nhận validBlock; lưu khoá xuống đĩa |
| 7 | Có ≥ 2/3 prevote NIL | Precommit NIL |
| 8 | Đã thấy ≥ 2/3 precommit bất kỳ ở vòng này | Bắt đầu đếm giờ chờ precommit |

Bản tin của chiều cao cao hơn (do mạng trễ khác nhau) được giữ trong bộ đệm và xử lý lại khi node tới chiều cao đó. Node tự gửi lại đề xuất và phiếu của mình định kỳ (2 giây) để bù cho bản tin bị rơi.

**Không tạo block rỗng:** khi mạng rảnh (không có giao dịch chờ), leader không đề xuất và không ai bấm giờ, nên không sinh block rỗng và không đổi leader vô ích. Giao dịch đến thì vòng đồng thuận bắt đầu ngay.

### 5.4. Kịch bản phân nhánh và cách cơ chế khoá ngăn chặn

Hình 9 là đúng kịch bản mà kiểm thử `KỊCH BẢN PHÂN NHÁNH CỦA BẢN CŨ` dựng lại trên mạng mô phỏng (leader vòng 0 là sg, leader vòng 1 là th).

```mermaid
%% Hình 9. Kịch bản phân nhánh: sg đã chốt X; nhờ khoá, vòng 1 vẫn chốt lại X
sequenceDiagram
  participant SG as sg (leader vòng 0)
  participant TH as th (leader vòng 1)
  participant VN as vn
  participant MY as my
  SG->>TH: Đề xuất X (vòng 0)
  SG->>VN: Đề xuất X (vòng 0)
  Note over MY: Không nhận được đề xuất → prevote NIL
  Note over SG,VN: sg, th, vn prevote X → thấy 3 prevote → KHOÁ X, precommit X
  Note over SG: Nhận precommit của th, vn → đủ 3 → CHỐT X
  Note over TH,MY: Precommit của sg bị mất → chỉ thấy X, X, NIL → hết giờ, sang vòng 1
  Note over TH: Đang khoá X → ĐỀ XUẤT LẠI X (polRound = 0), không tạo block mới
  TH->>VN: Đề xuất lại X (vòng 1)
  TH->>MY: Đề xuất lại X (vòng 1)
  Note over TH,MY: th, vn, my prevote X → precommit X → CHỐT X
  Note over SG,MY: Cả 4 node có cùng block X ở chiều cao 1
```

### 5.5. Chống ký đôi và nhật ký khoá

Một validator trung thực có thể *vô tình* ký đôi: ví dụ node bị tắt ngay sau khi gửi phiếu, khởi động lại, quên rằng mình đã bỏ phiếu và ký một phiếu khác. Để chống điều này, hệ thống có hai cơ chế, học theo CometBFT \[15\]:

- **Bộ ký có trạng thái (`src/consensus/signer.ts`).** Mọi chữ ký đồng thuận đều đi qua bộ ký. Bộ ký ghi xuống đĩa bộ ba (chiều cao, vòng, bước) cuối cùng đã ký, cùng dữ liệu đã ký. Nó từ chối ký lùi về bước cũ; ký lại *đúng* dữ liệu cũ thì trả lại chữ ký cũ; ký *khác* dữ liệu ở cùng vị trí thì báo lỗi "từ chối ký đôi". File được ghi an toàn: ghi file tạm, `fsync`, rồi đổi tên.
- **Nhật ký khoá (`consensus-lock.json`).** Mỗi khi khoá thay đổi, node ghi lockedRound, lockedBlock, validRound, validBlock xuống đĩa. Khởi động lại giữa chừng một chiều cao, node nạp lại khoá nên vẫn giữ cam kết cũ.

### 5.6. Tham số thời gian

Table: Bảng 11. Tham số mặc định của bộ máy đồng thuận

| Tham số | Giá trị | Ý nghĩa |
|----|:-:|---------|
| timeoutProposeMs | 3000 | Chờ đề xuất từ leader trước khi bầu NIL |
| timeoutPrevoteMs / timeoutPrecommitMs | 1000 / 1000 | Chờ thêm phiếu khi đã có 2/3 phiếu lẫn lộn |
| timeoutDeltaMs | 500 | Mỗi vòng sau cộng thêm vào các thời gian chờ |
| proposeDelayMs | 300 | Leader chờ gom thêm giao dịch trước khi đề xuất |
| commitDelayMs | 300 | Nghỉ giữa hai chiều cao |
| rebroadcastMs | 2000 | Chu kỳ gửi lại đề xuất và phiếu của chính mình |
| maxClockDriftMs | 15000 | Block có giờ vượt đồng hồ người bỏ phiếu quá mức này bị bầu NIL |
| maxTxPerBlock (genesis) | 200 | Số giao dịch tối đa mỗi block |

## 6. Hàng đợi giao dịch (mempool)

Mempool giữ giao dịch đã kiểm tra, chờ vào block. Thiết kế mới khắc phục một lỗi của phiên bản trước: bản cũ sắp giao dịch theo phí, có thể đưa nonce 2 lên trước nonce 1 của cùng một người gửi, khiến block bị từ chối và mạng kẹt.

Cách làm mới: mempool giữ một **trạng thái chờ** — bản sao của sổ cái đã áp dụng thêm mọi giao dịch đang chờ. Giao dịch mới chỉ được nhận nếu áp dụng được lên trạng thái chờ đó, tức là đúng nonce kế tiếp, đủ số dư sau khi tính cả các giao dịch đang chờ trước nó, và paymentId chưa dùng. Leader lấy giao dịch theo đúng **thứ tự đến**, nên bất kỳ đoạn đầu nào của hàng đợi cũng luôn áp dụng được.

Sau mỗi block, mempool bỏ các giao dịch đã vào block, dựng lại trạng thái chờ và loại những giao dịch không còn hợp lệ (ghi lại lý do để API trả lời "bị loại vì sao"). Giới hạn: tối đa 5.000 giao dịch, 200 giao dịch mỗi người gửi, giao dịch quá 10 phút bị loại.

## 7. Lưu trữ bền vững

Mỗi node lưu dữ liệu trong một file SQLite (`chain.db`) ở chế độ WAL, `synchronous = FULL`.

Table: Bảng 12. Các bảng trong cơ sở dữ liệu của node

| Bảng | Nội dung |
|----|---------|
| meta | chainId, mã băm genesis — để phát hiện thư mục dữ liệu của mạng khác |
| blocks | chiều cao, mã băm, nội dung block (JSON) |
| txs | chỉ mục giao dịch: mã băm → (chiều cao, vị trí, loại) |
| tx_parties | chỉ mục lịch sử: địa chỉ liên quan → giao dịch |
| state | ảnh chụp toàn bộ sổ cái sau block mới nhất |

Khi chốt một block, node ghi **block, chỉ mục và ảnh chụp sổ cái trong cùng một giao dịch SQLite**. Mất điện giữa chừng thì hoặc có đủ cả ba, hoặc không có gì. Khi khởi động, node kiểm tra mã băm genesis trong file khớp `genesis.json` và stateRoot của ảnh chụp khớp block mới nhất; sai thì từ chối chạy thay vì chạy trên dữ liệu hỏng.

**Kiểm toán (`verifyChain`)** đọc lại toàn bộ block từ đĩa theo từng trang 200 block, dựng lại sổ cái từ `genesis.json`, và với mỗi block kiểm tra: cấu trúc, liên kết prevHash, thời gian tăng dần, validatorsHash, chữ ký leader, bằng chứng đồng thuận, từng giao dịch, stateRoot. Chỉ cần sửa một con số trong file dữ liệu là bị phát hiện, kèm số block bị sửa.

## 8. Mạng ngang hàng và đồng bộ

**Ba loại bản tin** đi qua `POST /p2p/message`: `proposal` (đề xuất), `vote` (phiếu), `tx` (giao dịch lan truyền). Đề xuất và phiếu được gửi song song cho mọi peer. Giao dịch được gửi qua **hàng đợi tuần tự riêng cho từng peer** để giữ đúng thứ tự nonce: nếu gửi song song, các yêu cầu HTTP có thể tới sai thứ tự và peer từ chối giao dịch nonce sau. Lỗi này nhóm phát hiện khi đo hiệu năng (Mục VII.4).

**Xác thực.** Mọi yêu cầu tới `/p2p/*` phải kèm ba header: mã node, thời điểm, và chữ ký Ed25519 của node lên (phương thức, đường dẫn, thời điểm, SHA-256 của nội dung). Node nhận tra khoá công khai của người gửi trong danh sách validator/node quan sát trên sổ cái. Chữ ký sai, node lạ, hoặc thời điểm lệch quá 60 giây (chống phát lại yêu cầu cũ) đều bị trả 401.

**Đồng bộ.** Định kỳ 3 giây (hoặc ngay khi thấy bản tin của chiều cao cao hơn), node hỏi chiều cao của các peer. Thấy mình tụt hậu thì tải block theo từng trang tối đa 100 block. Mỗi block tải về đi qua **đúng hàm chốt block như khi tự bỏ phiếu**, tức phải có đủ ≥ 2/3 chữ ký precommit hợp lệ. Peer gửi block giả thì bị bỏ qua và node hỏi peer khác. Nhờ vậy node không cần tin bất kỳ peer nào.

## 9. REST API cho ngân hàng

Table: Bảng 13. Các nhóm đường dẫn của REST API

| Đường dẫn | Chức năng |
|----|---------|
| `POST /tx` | Gửi giao dịch đã ký (có giới hạn tần suất theo IP) |
| `GET /txs/:hash` | Trạng thái giao dịch: đã chốt (kèm bằng chứng Merkle) / đang chờ / bị loại kèm lý do |
| `GET /payments/:from/:paymentId` | Tra lệnh thanh toán theo mã nghiệp vụ — dùng cho đối soát |
| `GET /accounts/:address` | Số dư mọi đồng tiền, nonce đã chốt, nonce kế tiếp nên dùng |
| `GET /members`, `/currencies`, `/offers`, `/proposals`, `/validators` | Danh sách thành viên (kèm số dư), đồng tiền (kèm tổng cung, ký quỹ), lệnh chào, đề xuất, validator |
| `GET /blocks`, `/blocks/:height`, `/txs?address=` | Duyệt block, xem chi tiết block, lịch sử của một địa chỉ |
| `GET /status`, `/network`, `/consensus`, `/mempool` | Trạng thái node, toàn mạng, vòng đồng thuận hiện tại, hàng đợi |
| `GET /events` | Luồng sự kiện thời gian thực (Server-Sent Events) mỗi khi có block mới |
| `GET /verify` | Phát lại và kiểm chứng toàn chuỗi |
| `/p2p/message`, `/p2p/status`, `/p2p/blocks` | Kênh nội bộ giữa các node, bắt buộc chữ ký node |
| `/ui/` | Giao diện web |

API có thể bật xác thực bằng token (`Authorization: Bearer …`). Đường dẫn trình diễn `POST /demo/tamper/:height` chỉ tồn tại khi cấu hình bật `api.enableDemo`.

## 10. Hành trình của một lệnh thanh toán

```mermaid
%% Hình 10. Hành trình của một lệnh chuyển tiền từ hệ thống lõi tới khi được chốt
sequenceDiagram
  autonumber
  participant K as Hệ thống lõi NHTM
  participant N as Node vn
  participant P as Các validator khác
  K->>N: GET /accounts → nonce kế tiếp
  Note over K: Ký giao dịch tại chỗ bằng khoá của ngân hàng
  K->>N: POST /tx
  Note over N: Kiểm tra chữ ký, nonce, số dư, paymentId → vào mempool
  N->>P: Lan truyền giao dịch (giữ thứ tự)
  Note over N,P: Leader đề xuất block → prevote → precommit → đủ 3/4 → chốt
  Note over N,P: Ghi block + sổ cái vào SQLite trong một giao dịch
  K->>N: GET /txs/:hash
  N-->>K: Đã chốt ở block số …, kèm bằng chứng Merkle
```

## 11. Phân tích an toàn

Table: Bảng 14. Các tình huống tấn công hoặc sự cố và cơ chế xử lý

| Tình huống | Cơ chế phát hiện / ngăn chặn | Vị trí |
|----|---------|----|
| Giả mạo người gửi tiền | Chữ ký Ed25519; địa chỉ phải khớp khoá công khai | ledger/transaction.ts |
| Ngân hàng tự "in tiền" | Chỉ bên phát hành của đồng tiền được mint; bên phát hành do liên minh chỉ định | ledger/state.ts |
| Gửi lại giao dịch cũ / gửi trùng lệnh | Nonce tăng dần; paymentId không được dùng lại | ledger/state.ts |
| Dùng chữ ký của mạng thử trên mạng thật | chainId nằm trong mọi dữ liệu được ký | transaction.ts, vote.ts, proposal.ts |
| Một bên đổi tiền nhưng bên kia không trả | PvP nguyên tử với ký quỹ | ledger/state.ts |
| Leader khai sai kết quả (stateRoot) | Validator tự thực thi block và so stateRoot | core/blockchain.ts |
| Node không phải leader tự đề xuất | Đề xuất và block phải có chữ ký đúng leader của (chiều cao, vòng) | consensus/proposal.ts, blockchain.ts |
| Mạng trễ gây chốt hai block khác nhau | Cơ chế khoá và đề xuất lại của Tendermint | consensus/engine.ts |
| Validator ký đôi sau khi khởi động lại | Bộ ký lưu trạng thái trên đĩa; nhật ký khoá | consensus/signer.ts |
| Người ngoài gửi phiếu / mạo danh validator | Khoá xác minh lấy từ danh sách validator trên sổ cái; phiếu trùng chỉ tính một | consensus/vote.ts |
| Người ngoài gửi bản tin nội bộ | Chữ ký node trên từng yêu cầu HTTP, lệch giờ tối đa 60 giây | network/auth.ts |
| Peer gửi block giả khi đồng bộ | Block đồng bộ phải có ≥ 2/3 precommit hợp lệ | core/blockchain.ts |
| Sửa trộm file dữ liệu của một node | Khởi động kiểm stateRoot; kiểm toán phát lại toàn chuỗi | core/blockchain.ts |
| Lộ file ví | Khoá được mã hoá PBKDF2 600.000 vòng + AES-256-GCM; file khoá quyền 0600 | ledger/keystore.ts |
| Leader hỏng hoặc mất kết nối | Hết giờ → đổi vòng → leader mới | consensus/engine.ts |
| Hai node hỏng (còn 2/4 < quorum) | Mạng dừng an toàn, không tạo block | consensus/engine.ts |

# V. CÀI ĐẶT VÀ TRIỂN KHAI

## 1. Cấu trúc mã nguồn

```
src/
  types.ts       kiểu dữ liệu dùng chung
  core/          hash, merkle, block, blockchain, storage
  ledger/        keys, amount, keystore, transaction,
                 state, mempool
  consensus/     validatorSet, vote, proposal, signer, engine
  network/       auth, p2p, local, node, api
  config/        genesis, config, testnet
  cli/index.ts   công cụ dòng lệnh
  main.ts        khởi động một node thật
  demo.ts        demo 4 node trong một tiến trình
web/             giao diện web: index.html, app.js, style.css
tests/           66 kiểm thử tự động
report/          báo cáo Markdown + ảnh
scripts/         bật/tắt mạng; md2docx.py tạo file Word
Dockerfile       đóng gói container
```

## 2. Dựng một mạng mới

Lệnh `npm run testnet` sinh toàn bộ cấu hình trong thư mục `testnet/`. Mọi khoá được sinh **ngẫu nhiên** bằng bộ sinh số ngẫu nhiên mật mã của hệ điều hành, nên mỗi lần chạy là một mạng hoàn toàn mới.

Table: Bảng 15. Các file sinh ra khi dựng mạng

| File | Nội dung | Ai giữ |
|----|---------|----|
| genesis.json | chainId, thời điểm bắt đầu, tham số, validator, node quan sát, thành viên, đồng tiền | Giống hệt ở mọi node |
| nodes/&lt;id&gt;/config.json | Mã node, cổng, địa chỉ peer, tham số đồng thuận | Riêng từng node |
| nodes/&lt;id&gt;/config.docker.json | Như trên nhưng địa chỉ peer theo tên container | Riêng từng node |
| nodes/&lt;id&gt;/node-key.json | Khoá ký của node (quyền 0600) | Chỉ máy chủ của node đó |
| wallets/&lt;mã&gt;.json | Khoá của tổ chức, mã hoá bằng mật khẩu | Chỉ tổ chức đó |
| docker-compose.yml | Khai báo 5 container | Người vận hành |

Thư mục `testnet/` chứa khoá bí mật nên đã được đưa vào `.gitignore`.

## 3. Chạy mạng

Table: Bảng 16. Các cách chạy hệ thống

| Cách chạy | Lệnh | Dùng khi |
|----|------|------|
| Demo tường thuật | `npm run demo` | Trình bày nhanh 8 màn trong khoảng 30 giây, không cần cấu hình |
| Nhiều tiến trình trên một máy | `npm run testnet` rồi `npm run start:all` | Chạy thật 5 node, mỗi node một tiến trình, dữ liệu trong testnet/nodes/&lt;id&gt;/data |
| Docker Compose | `docker compose -f testnet/docker-compose.yml up -d --build` | Mỗi node một container, tự khởi động lại khi lỗi, có kiểm tra sức khoẻ |
| Nhiều máy thật | Chép genesis.json + thư mục node tương ứng sang từng máy, sửa địa chỉ peer, chạy `npm run node -- config.json` | Triển khai cho các tổ chức khác nhau |

Node dừng an toàn khi nhận tín hiệu SIGINT/SIGTERM. Nó dừng bộ máy đồng thuận, đóng cổng API rồi đóng cơ sở dữ liệu, nên khởi động lại không mất gì.

## 4. Công cụ dòng lệnh

CLI ký giao dịch ngay trên máy người dùng rồi mới gửi lên node, nên khoá bí mật không bao giờ đi qua mạng. Ví được chỉ định bằng mã tổ chức (`--from bank-vn`), mật khẩu nhập ẩn hoặc lấy từ biến môi trường. Sau khi gửi, CLI chờ và báo giao dịch đã chốt ở block nào.

Table: Bảng 17. Các lệnh chính của CLI

| Nhóm | Lệnh |
|----|---------|
| Dựng mạng | `testnet`, `keygen` |
| Giao dịch | `mint`, `burn`, `transfer`, `swap-offer`, `swap-accept`, `swap-cancel`, `gov-propose`, `gov-approve` |
| Tra cứu | `status`, `network`, `watch`, `consensus`, `verify`, `members`, `balances`, `currencies`, `offers`, `proposals`, `blocks`, `block`, `tx`, `payment`, `history` |
| Trình diễn | `tamper`, `scenario` (chạy trọn kịch bản: phát hành → chuyển tiền → PvP thành công và thất bại → kiểm toán) |

## 5. Giao diện web và ví trong trình duyệt

Mỗi node phục vụ một giao diện web tại `/ui/`. Giao diện gồm chín trang: tổng quan, thành viên và số dư, đồng tiền, hoán đổi, quản trị, khối, tra cứu, ví, kiểm toán. Trang tổng quan (Hình 11) hiện trạng thái các node, vòng bỏ phiếu đang diễn ra (từng validator đã prevote/precommit cho block nào), nhật ký đồng thuận và các khối mới nhất. Trang được cập nhật ngay khi có block mới qua luồng sự kiện `/events`.

![Hình 11. Trang tổng quan: trạng thái node, vòng bỏ phiếu hiện tại, khối và giao dịch mới nhất](images/ui-tong-quan.png)

Trang **Ví** (Hình 12) cho phép mở file ví mã hoá ngay trong trình duyệt. Trình duyệt giải mã khoá bằng WebCrypto (PBKDF2 + AES-GCM), tạo giao dịch với **đúng định dạng JSON chuẩn hoá** như phía máy chủ, ký bằng Ed25519 của WebCrypto và gửi lên node. Khoá bí mật chỉ tồn tại trong bộ nhớ của trang dưới dạng khoá không trích xuất được. Ví hiện đúng chức năng theo vai trò: NHTM có chuyển tiền và hoán đổi; NHTW có thêm phát hành/thu hồi; khoá node validator có đề xuất và biểu quyết quản trị.

![Hình 12. Trang ví: giao dịch được ký ngay trong trình duyệt và chốt sau dưới 1 giây](images/ui-vi.png)

Trang **Khối** (Hình 13) cho xem chi tiết từng block: các mã băm trong header, chữ ký của leader, danh sách chữ ký precommit làm bằng chứng đồng thuận và nội dung từng giao dịch.

![Hình 13. Trang khối: header, bằng chứng đồng thuận và giao dịch của một block](images/ui-khoi.png)

# VI. PHÂN CÔNG CÔNG VIỆC

Hai phần cốt lõi của đề tài là **đồng thuận** (đúng yêu cầu "cơ chế voting đồng thuận") và **sổ cái nghiệp vụ** (quy tắc thanh toán liên ngân hàng). Hai phần này do nhóm trưởng và Nguyễn Hải Ninh đảm nhận. Hai thành viên còn lại phụ trách các phần nền tảng và vận hành bao quanh. Mỗi thành viên chịu trách nhiệm trọn vẹn một nhóm file và bộ kiểm thử tương ứng. Số dòng tính cả chú thích.

Table: Bảng 18. Phân công nhiệm vụ

| Thành viên | Nhiệm vụ | File phụ trách | Dòng | Kiểm thử |
|----|------|---------|:-:|:-:|
| **Nguyễn Hồng Phúc** (Nhóm trưởng) | Đồng thuận Tendermint và chuỗi khối: bộ máy đồng thuận có khoá, phiếu, đề xuất, bộ ký chống ký đôi; kiểm tra và chốt block, lưu trữ SQLite, kiểm toán; lắp ráp node, đồng bộ, P2P có xác thực | consensus/engine.ts, vote.ts, proposal.ts, signer.ts; core/blockchain.ts, storage.ts; network/node.ts, p2p.ts, auth.ts, local.ts | ~2.040 | 24 |
| **Nguyễn Hải Ninh** | Sổ cái nghiệp vụ: khoá, ví mã hoá, số tiền, giao dịch, phát hành, chuyển tiền, PvP, quản trị, mempool; genesis; CLI | ledger/\*, config/genesis.ts, cli/index.ts | ~1.900 | 30 |
| **Nguyễn Hữu Quân** | Cấu trúc dữ liệu nền: kiểu dữ liệu, JSON chuẩn hoá và SHA-256, cây Merkle, định dạng block, công thức tập validator | types.ts, core/hash.ts, merkle.ts, block.ts, consensus/validatorSet.ts | ~670 | 4 |
| **Trần Văn Hồng Quân** | Vận hành và giao diện: REST API, cấu hình node, sinh mạng mới, khởi động node, demo, giao diện web, Docker, script | network/api.ts, config/config.ts, testnet.ts, main.ts, demo.ts, web/\*, Dockerfile, scripts/ | ~1.910 | 8 |

Phần của Trần Văn Hồng Quân nhiều dòng chủ yếu do giao diện web (khoảng 1.030 dòng HTML, CSS, JavaScript). Báo cáo do cả nhóm cùng viết; mỗi thành viên viết phần thiết kế tương ứng với phần mình phụ trách.

## 1. Nguyễn Hồng Phúc — Đồng thuận và chuỗi khối

- `consensus/engine.ts`: bộ máy Tendermint đầy đủ theo Bảng 10 — khoá, đề xuất lại, thời gian chờ tăng dần, nhảy vòng, bộ đệm bản tin tương lai, gửi lại định kỳ, nhật ký khoá, không tạo block rỗng.
- `consensus/vote.ts`, `consensus/proposal.ts`: phiếu và đề xuất có chữ ký; xác minh theo khoá đã đăng ký; đếm phiếu; kiểm tra bằng chứng chốt (cùng vòng, không trùng validator, đủ quorum); kiểm tra polRound và đúng leader.
- `consensus/signer.ts`: bộ ký có trạng thái lưu trên đĩa, chống ký lùi và ký đôi.
- `core/blockchain.ts`: kiểm tra block ứng viên (chiều cao, prevHash, thời gian, validatorsHash, đúng leader, chữ ký leader, số giao dịch, thực thi thử và so stateRoot); chốt block khi có bằng chứng đồng thuận; leader dựng block; tra cứu giao dịch kèm bằng chứng Merkle; kiểm toán phát lại toàn chuỗi.
- `core/storage.ts`: lưu trữ SQLite với giao dịch nguyên tử, chỉ mục giao dịch và lịch sử theo địa chỉ; bản lưu trong bộ nhớ cho kiểm thử.
- `network/node.ts`, `network/p2p.ts`, `network/auth.ts`, `network/local.ts`: lắp ráp node; đồng bộ theo trang; chữ ký node trên từng yêu cầu HTTP; hàng đợi giao dịch có thứ tự cho từng peer; mạng mô phỏng có thể làm rơi bản tin để kiểm thử.
- Kiểm thử `tests/consensus.test.ts` (12 ca): phiếu và bằng chứng chốt, đề xuất có chữ ký, chống ký đôi, và mô phỏng mạng: hoạt động bình thường, mạng rảnh, leader hỏng, hai node hỏng, mất bản tin precommit, kịch bản phân nhánh, leader gửi block sai, thứ tự nonce.
- Kiểm thử `tests/core.test.ts` (12 ca): các điều kiện từ chối block, khởi động lại từ SQLite, từ chối dữ liệu của mạng khác, phát hiện sửa trộm, phát lại chuỗi hơn 200 block.

## 2. Nguyễn Hải Ninh — Sổ cái, nghiệp vụ và CLI

- `ledger/keys.ts`, `ledger/keystore.ts`: khoá Ed25519, ký và xác minh; file ví mã hoá PBKDF2 + AES-256-GCM, file khoá quyền 0600.
- `ledger/amount.ts`: số tiền số nguyên, đổi đơn vị hiển thị.
- `ledger/transaction.ts`: tạo và kiểm tra tự thân tám loại giao dịch.
- `ledger/state.ts`: sổ cái đa tiền tệ với toàn bộ quy tắc nghiệp vụ ở Bảng 9: phát hành, chuyển tiền, PvP có ký quỹ, quản trị liên minh; stateRoot; ảnh chụp để lưu trữ.
- `ledger/mempool.ts`: hàng đợi có trạng thái chờ, sửa lỗi thứ tự nonce của bản cũ.
- `config/genesis.ts`, `cli/index.ts`: genesis của mạng mẫu 4 quốc gia; CLI đầy đủ, gồm cả lệnh `scenario` chạy trọn kịch bản trên mạng thật.
- Kiểm thử `tests/ledger.test.ts` (30 ca): số tiền, chữ ký, chainId, phát hành, bất biến tổng cung, chuyển tiền, paymentId, PvP (thành công, thiếu tiền, sai đối tác, hết hạn, huỷ), quản trị (đóng băng, kết nạp đồng tiền mới, thêm và bớt validator), mempool, keystore.

## 3. Nguyễn Hữu Quân — Cấu trúc dữ liệu nền

- `types.ts`: định nghĩa chung cho giao dịch, block, phiếu, đề xuất, genesis.
- `core/hash.ts`, `core/merkle.ts`: JSON chuẩn hoá, SHA-256, cây Merkle và bằng chứng Merkle.
- `core/block.ts`: dựng block với txRoot, stateRoot, validatorsHash; leader ký block; block genesis tất định; kiểm tra cấu trúc (gồm cả chặn giao dịch trùng trong block).
- `consensus/validatorSet.ts`: quorum, số lỗi chịu được, chọn leader, mã băm tập validator.
- Kiểm thử `tests/structures.test.ts` (4 ca): JSON chuẩn hoá, bằng chứng Merkle với số phần tử lẻ, công thức quorum, luân phiên leader.

## 4. Trần Văn Hồng Quân — Vận hành và giao diện

- `network/api.ts`: REST API, luồng sự kiện, token, giới hạn tần suất.
- `config/config.ts`, `config/testnet.ts`, `main.ts`: cấu hình node, sinh mạng mới với khoá ngẫu nhiên, khởi động và dừng an toàn.
- `web/`: giao diện chín trang và ví ký giao dịch bằng WebCrypto.
- `Dockerfile`, `scripts/`: đóng gói và vận hành; `demo.ts`: demo tường thuật 8 màn.
- Kiểm thử `tests/network.test.ts` (8 ca): mạng 5 node HTTP thật với SQLite, từ chối yêu cầu P2P không ký / ký giả / quá hạn, các API tra cứu, khởi động lại và đồng bộ, token, sinh cấu hình mạng.

# VII. KIỂM THỬ VÀ ĐÁNH GIÁ

## 1. Kiểm thử tự động

Toàn bộ kiểm thử chạy bằng `npm test`; kiểm tra kiểu tĩnh bằng `npm run typecheck`. Bộ kiểm thử được chạy lặp lại nhiều lần liên tiếp để bảo đảm không có kiểm thử "lúc đạt lúc không" (các kiểm thử mạng phụ thuộc thời gian).

Table: Bảng 19. Kết quả kiểm thử tự động

| File kiểm thử | Người viết | Nội dung | Số ca | Kết quả |
|----|----|---------|:-:|:-:|
| tests/consensus.test.ts | Nguyễn Hồng Phúc | Phiếu, đề xuất, bộ ký, mô phỏng 4 node | 12 | Đạt 12/12 |
| tests/core.test.ts | Nguyễn Hồng Phúc | Điều kiện chấp nhận block, SQLite, kiểm toán | 12 | Đạt 12/12 |
| tests/ledger.test.ts | Nguyễn Hải Ninh | Giao dịch, nghiệp vụ, PvP, quản trị, mempool, ví | 30 | Đạt 30/30 |
| tests/structures.test.ts | Nguyễn Hữu Quân | Băm, Merkle, công thức tập validator | 4 | Đạt 4/4 |
| tests/network.test.ts | Trần Văn Hồng Quân | Mạng HTTP thật 5 node, xác thực, API, dựng mạng | 8 | Đạt 8/8 |
| **Tổng** | | | **66** | **Đạt 66/66** |

Các kiểm thử đồng thuận dùng mạng mô phỏng có khả năng **làm rơi bản tin theo luật** (ví dụ: "mọi phiếu precommit vòng 0 của sg"), tắt/bật node và **chặn đồng bộ** từ một node. Nhờ vậy có thể dựng chính xác những tình huống hiếm gặp ngoài thực tế.

## 2. Kiểm chứng cơ chế khoá bằng kiểm thử đột biến

Một kiểm thử chỉ có giá trị khi nó thất bại lúc mã sai. Nhóm kiểm chứng điều này cho kiểm thử quan trọng nhất (kịch bản phân nhánh ở Hình 9) bằng **kiểm thử đột biến**: tạm thời vô hiệu hoá ba dòng cài đặt cơ chế khoá (leader không đề xuất lại validBlock; validator bỏ qua điều kiện khoá khi prevote) rồi chạy lại.

Table: Bảng 20. Kết quả kiểm thử đột biến cơ chế khoá

| Phiên bản | Kết quả kiểm thử | Ý nghĩa |
|----|----|---------|
| Có cơ chế khoá (mã thật) | Đạt — cả 4 node có cùng block X ở chiều cao 1; th ghi nhật ký "đề xuất LẠI" | Khoá ngăn được phân nhánh |
| Tắt cơ chế khoá | **Thất bại** — sg giữ block `91cbed8a…`, th/vn/my giữ block `8d93d6ef…` ở cùng chiều cao 1 | Kiểm thử phát hiện đúng lỗi phân nhánh của phiên bản trước |

## 3. Chạy thật trên nhiều tiến trình và Docker

Ngoài kiểm thử tự động, nhóm chạy hệ thống theo đúng cách triển khai: sinh mạng mới bằng `npm run testnet`, khởi động 5 tiến trình node (4 validator + 1 node quan sát) và thao tác bằng CLI, giao diện web và Docker.

Table: Bảng 21. Kịch bản chạy thật và kết quả quan sát

| Kịch bản | Kết quả quan sát |
|----|---------|
| `npm run cli -- scenario`: NHTW phát hành → chuyển 250 triệu VND sang Thái Lan → gửi trùng paymentId → PvP 1 tỷ VND lấy 1,3 triệu THB → PvP thiếu tiền → huỷ → kiểm toán | Mỗi giao dịch chốt sau 0,4–0,8 giây; lệnh trùng bị từ chối với lý do rõ ràng; PvP thiếu tiền bị từ chối, không vế nào chuyển; huỷ hoàn đủ tiền ký quỹ; kiểm toán báo chuỗi hợp lệ |
| Tắt hẳn tiến trình node th, chuyển tiền | Mạng còn 3/4 node, giao dịch vẫn chốt trong 0,4 giây với 3 chữ ký |
| Khởi động lại node th | Node nạp lại chiều cao 10 từ SQLite, tự tải 1 block còn thiếu (đã kiểm đủ chữ ký), cả 4 node cùng mã băm |
| Mở ví bank-vn trên giao diện web (Chrome headless), chuyển tiền và chào hoán đổi | Giao dịch ký bằng WebCrypto được node chấp nhận và chốt sau 0,4–0,8 giây; không có lỗi trên console |
| Dựng image Docker, chạy `docker compose up` với dữ liệu sẵn có | 5 container khởi động, trạng thái healthy, tiếp tục từ chiều cao 13 và chốt block mới |
| Sửa trộm số tiền trong block 1 trên node quan sát rồi kiểm toán | Node đó báo "Block #1: Hash giao dịch không khớp nội dung"; các node khác vẫn hợp lệ |

## 4. Đo hiệu năng sơ bộ

Nhóm đo trên một máy tính cá nhân chạy Linux, 5 tiến trình node, mạng nội bộ của máy (localhost). Chương trình đo gửi liên tiếp giao dịch chuyển tiền từ hai ngân hàng qua hai node khác nhau và đo thời gian tới khi giao dịch cuối cùng được chốt.

Table: Bảng 22. Kết quả đo hiệu năng

| Số giao dịch | Thời gian gửi | Tổng thời gian tới khi chốt hết | Số block | Thông lượng |
|:-:|:-:|:-:|:-:|:-:|
| 200 | 0,53 giây | 1,21 giây | 2 | ≈ 165 giao dịch/giây |
| 380 | 0,82 giây | 1,92 giây | 3 | ≈ 198 giao dịch/giây |

Lần đo đầu tiên (trước khi sửa) cho thấy 200 giao dịch mất tới 7,2 giây. Nhật ký cho thấy leader của một chiều cao có hàng đợi rỗng nên không đề xuất, các node khác phải chờ hết 3 giây rồi đổi vòng. Nguyên nhân: giao dịch được lan truyền bằng nhiều yêu cầu HTTP song song nên tới nơi sai thứ tự nonce và bị peer từ chối. Sau khi chuyển sang hàng đợi tuần tự cho từng peer (Mục IV.8), không còn vòng nào hết giờ và thông lượng ổn định quanh 200 giao dịch/giây. Ở mức này, giới hạn nằm ở tốc độ gửi của chương trình đo và nhịp block (chờ gom 300 ms + nghỉ 300 ms, tối đa 200 giao dịch/block). Đây là số đo trên một máy, chỉ mang tính tham khảo; triển khai qua nhiều quốc gia sẽ có độ trễ mạng lớn hơn đáng kể.

## 5. So sánh với phiên bản trước

Table: Bảng 23. Những điểm phiên bản trước còn thiếu và cách phiên bản này khắc phục

| Phiên bản trước | Hậu quả | Phiên bản này |
|----|---------|---------|
| Không có cơ chế khoá | Mạng trễ có thể chốt hai block khác nhau ở cùng chiều cao | Tendermint đầy đủ có khoá và đề xuất lại; kiểm thử đột biến chứng minh |
| Đề xuất block không có chữ ký | Không xác định được block có thật do leader gửi | Đề xuất và block đều có chữ ký leader |
| Mempool sắp theo phí, phá thứ tự nonce | Leader dựng block không hợp lệ, mạng kẹt | Trạng thái chờ, lấy theo thứ tự đến |
| Số tiền kiểu số thực | Sai số làm tròn | Số nguyên dạng chuỗi, xử lý bằng BigInt |
| Không có mã mạng trong chữ ký | Chữ ký dùng lại được trên mạng khác | chainId trong mọi dữ liệu ký |
| Kênh /p2p mở cho mọi người | Ai cũng gửi được phiếu, đề xuất giả vào node | Mọi yêu cầu P2P phải có chữ ký node |
| Khoá validator suy ra từ cụm từ công khai trong mã nguồn | Ai đọc mã nguồn cũng ký được thay validator | Khoá ngẫu nhiên trong file riêng, ví mã hoá bằng mật khẩu |
| Dữ liệu chỉ trong bộ nhớ | Tắt node là mất toàn bộ chuỗi | SQLite, ghi nguyên tử, kiểm tra khi khởi động |
| Đồng bộ tải toàn bộ chuỗi một lần | Chuỗi dài thì quá tải | Tải theo trang 100 block |
| Thời gian chờ cố định 5 giây | Mạng chậm thì đổi vòng mãi không chốt | Thời gian chờ tăng dần theo vòng |
| Chỉ có một đồng tiền và chuyển tiền đơn giản | Chưa gắn với bài toán thực tế | Đa tiền tệ, phát hành, PvP, quản trị liên minh, API cho ngân hàng |
| Chỉ có CLI | Khó trình diễn và sử dụng | Giao diện web với ví ký trong trình duyệt, Docker |

# VIII. KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN

## 1. Kết luận

Nhóm đã xây dựng một blockchain liên minh hoàn chỉnh bằng TypeScript, áp dụng cho bài toán thanh toán liên ngân hàng xuyên biên giới đa tiền tệ. Trọng tâm của đề tài là **cơ chế voting đồng thuận**: thuật toán Tendermint với hai vòng bỏ phiếu, ngưỡng 2/3 và cơ chế khoá. Mỗi block chỉ được ghi khi có ít nhất 3/4 validator ký, và tập chữ ký được lưu kèm block làm bằng chứng để ai cũng tự kiểm chứng được.

Kết quả kiểm thử và chạy thật cho thấy hệ thống đạt các tính chất đã đặt ra:

- **An toàn:** không phân nhánh, kể cả trong kịch bản mất bản tin gây phân nhánh ở phiên bản trước; được chứng minh bằng kiểm thử đột biến.
- **Chịu lỗi:** mạng tiếp tục chốt block khi một node (kể cả leader) hỏng; dừng an toàn khi còn dưới quorum.
- **Bền vững và kiểm chứng được:** dữ liệu sống sót qua khởi động lại; mọi sửa đổi dữ liệu đều bị kiểm toán phát hiện.
- **Đúng nghiệp vụ:** chỉ NHTW phát hành được đồng tiền của mình; PvP nguyên tử; lệnh thanh toán không bị ghi trùng; liên minh tự quản trị bằng biểu quyết 2/3.
- **Triển khai được:** chạy như các tiến trình hoặc container độc lập, cấu hình bằng file, có API cho hệ thống lõi và giao diện cho người dùng.

## 2. Hạn chế

- **Quyền riêng tư.** Mọi thành viên thấy mọi giao dịch, kể cả số dư của ngân hàng khác. Ngân hàng thật khó chấp nhận điều này. Các dự án thực tế dùng kênh riêng, mã hoá hoặc bằng chứng không tiết lộ (zero-knowledge).
- **Hiệu ứng mạng và mô hình kinh doanh.** Hệ thống chỉ có giá trị khi đủ nhiều ngân hàng tham gia. Nhiều liên minh blockchain ngân hàng trước đây đã dừng vì không đạt quy mô. Các giải pháp không dùng blockchain như kết nối các hệ thống thanh toán nhanh nội địa (Project Nexus của BIS) cũng là lựa chọn cạnh tranh.
- **Pháp lý.** Cần khung pháp lý về tính chung cuộc của thanh toán (settlement finality), địa vị pháp lý của token, và cơ chế giải quyết tranh chấp giữa các quốc gia.
- **Bảo mật vận hành.** Kênh truyền chưa mã hoá TLS (hiện chỉ xác thực bằng chữ ký); khoá node lưu trong file thay vì thiết bị bảo mật phần cứng (HSM); chưa có cơ chế xử phạt validator ký đôi (mới phát hiện và ghi nhật ký).
- **Thay đổi tập validator** có hiệu lực ngay từ block kế tiếp. Hệ thống thật nên có độ trễ để node mới kịp đồng bộ.
- **Quy mô.** Mỗi block cần O(N²) bản tin phiếu; phù hợp với vài chục validator (đủ cho liên minh NHTW), không phù hợp cho hàng nghìn node.
- **Nghiệp vụ.** Chưa có cơ chế tiết kiệm thanh khoản (bù trừ, hàng đợi thanh toán), chưa ánh xạ chuẩn điện ISO 20022, tỷ giá hoàn toàn thoả thuận ngoài chuỗi.

## 3. Hướng phát triển

- Mã hoá kênh truyền bằng TLS hai chiều; hỗ trợ HSM cho khoá node và khoá NHTW.
- Ghi nhận bằng chứng ký đôi lên chuỗi và cơ chế xử lý validator vi phạm.
- Quyền riêng tư: mã hoá nội dung giao dịch, chỉ hai bên và cơ quan giám sát đọc được.
- Ánh xạ giao dịch sang/từ điện ISO 20022 (pacs.008, pacs.009) để tích hợp trực tiếp với hệ thống lõi và hệ thống RTGS của từng nước.
- Cơ chế tiết kiệm thanh khoản và hàng đợi thanh toán có ưu tiên.
- Chữ ký gộp (BLS) để giảm kích thước bằng chứng đồng thuận; ảnh chụp trạng thái để node mới đồng bộ nhanh.

# TÀI LIỆU THAM KHẢO

\[1\] S. Nakamoto, "Bitcoin: A Peer-to-Peer Electronic Cash System", 2008.

\[2\] L. Lamport, R. Shostak, M. Pease, "The Byzantine Generals Problem", *ACM Transactions on Programming Languages and Systems*, vol. 4, no. 3, pp. 382–401, 1982.

\[3\] M. Castro, B. Liskov, "Practical Byzantine Fault Tolerance", *Proceedings of the 3rd Symposium on Operating Systems Design and Implementation (OSDI)*, 1999.

\[4\] E. Buchman, J. Kwon, Z. Milosevic, "The latest gossip on BFT consensus", arXiv:1807.04938, 2018.

\[5\] D. J. Bernstein, N. Duif, T. Lange, P. Schwabe, B.-Y. Yang, "High-speed high-security signatures", *Journal of Cryptographic Engineering*, vol. 2, pp. 77–89, 2012; S. Josefsson, I. Liusvaara, "Edwards-Curve Digital Signature Algorithm (EdDSA)", RFC 8032, 2017.

\[6\] R. C. Merkle, "A Digital Signature Based on a Conventional Encryption Function", *Advances in Cryptology — CRYPTO '87*, 1987.

\[7\] NIST, "Secure Hash Standard (SHS)", FIPS PUB 180-4, 2015.

\[8\] C. Dwork, N. Lynch, L. Stockmeyer, "Consensus in the Presence of Partial Synchrony", *Journal of the ACM*, vol. 35, no. 2, pp. 288–323, 1988.

\[9\] M. J. Fischer, N. A. Lynch, M. S. Paterson, "Impossibility of Distributed Consensus with One Faulty Process", *Journal of the ACM*, vol. 32, no. 2, pp. 374–382, 1985.

\[10\] Committee on Payments and Market Infrastructures (CPMI), "Enhancing cross-border payments: building blocks of a global roadmap", Bank for International Settlements, 2020.

\[11\] Financial Stability Board, "Enhancing Cross-border Payments: Stage 3 roadmap", 2020.

\[12\] BIS Innovation Hub, Reserve Bank of Australia, Bank Negara Malaysia, Monetary Authority of Singapore, South African Reserve Bank, "Project Dunbar: International settlements using multi-CBDCs", 2022.

\[13\] BIS Innovation Hub, Hong Kong Monetary Authority, Bank of Thailand, Digital Currency Institute of the People's Bank of China, Central Bank of the UAE, "Project mBridge: Connecting economies through CBDC", 2022.

\[14\] CLS Group, "Currencies" (danh sách đồng tiền được thanh toán qua CLSSettlement), https://www.cls-group.com.

\[15\] CometBFT, "CometBFT Documentation" (các mục Consensus, Validators, Write-Ahead Log), https://docs.cometbft.com.

\[16\] K. Moriarty, B. Kaliski, A. Rusch, "PKCS #5: Password-Based Cryptography Specification Version 2.1", RFC 8018, 2017; OWASP, "Password Storage Cheat Sheet".

# PHỤ LỤC: HƯỚNG DẪN CHẠY CHƯƠNG TRÌNH

**Yêu cầu:** Node.js 22.13 trở lên (khuyến nghị 24), npm. Docker là tuỳ chọn.

**1. Cài đặt và kiểm thử**

```
npm install
npm test             # 66 kiểm thử
npm run typecheck
```

**2. Demo nhanh trong một tiến trình (không cần cấu hình)**

```
npm run demo
```

**3. Chạy mạng thật 5 node trên một máy**

```
npm run testnet                      # sinh testnet/ với khoá ngẫu nhiên
npm run start:all                    # 5 tiến trình, log trong testnet/logs/
npm run cli -- network               # xem trạng thái các node
npm run cli -- scenario              # chạy trọn kịch bản nghiệp vụ
npm run cli -- watch                 # theo dõi đồng thuận theo thời gian thực
npm run stop:all
```

Giao diện web: mở `http://127.0.0.1:4001/ui/`. Vào trang **Ví**, chọn file `testnet/wallets/bank-vn.json`, mật khẩu mặc định `demo-password`.

**4. Một số lệnh giao dịch**

```
export WALLET_PASSWORD=demo-password
npm run cli -- mint --from cb-vn --to bank-vn --amount 1000000000
npm run cli -- transfer --from bank-vn --to bank-th --currency VND --amount 250000000 --payment-id INV-001
npm run cli -- swap-offer --from bank-vn --to bank-th --give 100000000:VND --receive 130000:THB
npm run cli -- swap-accept --from bank-th --offer <mã lệnh chào>
npm run cli -- gov-propose --from node-vn --action freeze --member bank-th --reason "AML"
npm run cli -- gov-approve --from node-th --proposal <mã đề xuất>
```

**5. Thử khả năng chịu lỗi**

```
kill $(cat testnet/logs/th.pid)      # tắt node th, mạng vẫn chạy với 3/4
npm run start:all                    # bật lại, node tự đồng bộ
npm run cli -- tamper 1 --node http://127.0.0.1:4005
npm run cli -- verify --node http://127.0.0.1:4005   # phát hiện dữ liệu bị sửa
```

**6. Chạy bằng Docker**

```
npm run testnet
docker compose -f testnet/docker-compose.yml up -d --build
docker compose -f testnet/docker-compose.yml down
```

**7. Tạo lại file Word của báo cáo**

```
npm run report                       # report/baocao.md → BaoCao_Blockchain-TLU.docx
uv run scripts/md2docx.py --pdf      # thêm bản PDF
```
