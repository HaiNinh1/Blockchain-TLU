---
# ═══ THÔNG TIN TRANG BÌA — sửa trực tiếp ở đây ═══
output: BaoCao_Blockchain-TLU.docx
toc_title: MỤC LỤC
cover:
  school: TRƯỜNG ĐẠI HỌC THỦY LỢI
  faculty: KHOA CÔNG NGHỆ THÔNG TIN
  logo: images/logo-tlu.png
  kind: BÁO CÁO BÀI TẬP LỚN
  course: "MÔN: CHUỖI KHỐI VÀ CÔNG NGHỆ SỔ CÁI PHÂN TÁN"
  title: "ĐỀ TÀI: VIẾT CHƯƠNG TRÌNH TẠO BLOCKCHAIN MINI CÓ CƠ CHẾ VOTING ĐỒNG THUẬN"
  supervisor_label: "Giảng viên phụ trách:"
  supervisor: "ThS. Trương Xuân Nam"
  group_label: "Nhóm thực hiện:"
  group: "Nhóm 8"
  members_label: "Thành viên nhóm gồm:"
  members:
    - ["Nguyễn Hồng Phúc (Nhóm trưởng)", "2351170611"]
    - ["Nguyễn Hải Ninh", "2351170609"]
    - ["Nguyễn Hữu Quân", "2351170612"]
    - ["Trần Văn Hồng Quân", "2351170613"]
  place_date: Hà Nội, 2026
---

# BẢNG PHÂN CÔNG NHIỆM VỤ

| STT | Họ và tên | Mã sinh viên | Nhiệm vụ | Mức độ hoàn thành |
|:-:|----|:-:|----------|:-:|
| 1 | Nguyễn Hồng Phúc (Nhóm trưởng) | 2351170611 | Cài đặt thuật toán đồng thuận Tendermint (đề xuất, prevote, precommit, cơ chế khoá, đổi vòng), bộ ký chống ký đôi; lõi chuỗi, lưu trữ SQLite, kiểm toán toàn chuỗi; 24 ca kiểm thử đồng thuận và lõi chuỗi; điều phối chung. | 100% |
| 2 | Nguyễn Hải Ninh | 2351170609 | Xây dựng sổ cái nghiệp vụ đa tiền tệ: khoá Ed25519, ví mã hoá, xử lý số tiền nguyên, 8 loại giao dịch (phát hành, thu hồi, chuyển tiền có paymentId, hoán đổi PvP, quản trị), mempool và genesis mạng mẫu; 30 ca kiểm thử sổ cái. | 100% |
| 3 | Nguyễn Hữu Quân | 2351170612 | Xây dựng cấu trúc dữ liệu nền: kiểu dữ liệu dùng chung, chuẩn hoá JSON và SHA-256, cây Merkle và bằng chứng Merkle, định dạng block và block genesis, công thức tập validator; 4 ca kiểm thử cấu trúc; vẽ sơ đồ dữ liệu. | 100% |
| 4 | Trần Văn Hồng Quân | 2351170613 | Xây dựng tầng node, mạng P2P có xác thực, đồng bộ block, REST API, SSE và công cụ dòng lệnh (CLI); sinh cấu hình mạng mẫu, Docker, script vận hành; giao diện web và ví ký trong trình duyệt; 8 ca kiểm thử mạng; tổng hợp báo cáo. | 100% |

# LỜI MỞ ĐẦU

Trong hoạt động thanh toán quốc tế hiện nay, khi một ngân hàng ở nước này chuyển tiền sang ngân hàng ở nước khác, giao dịch thường phải đi qua nhiều ngân hàng đại lý trung gian. Mỗi chặng giữ một sổ sách riêng, phát sinh thêm thời gian đối soát và chi phí. Để khắc phục tình trạng này, nhiều ngân hàng trung ương trên thế giới đã thử nghiệm mô hình sổ cái phân tán dùng chung, nơi các bên cùng vận hành hạ tầng và xác nhận giao dịch mà không phụ thuộc vào một tổ chức trung gian duy nhất.

Trong khuôn khổ học phần Chuỗi khối và Công nghệ sổ cái phân tán, Nhóm 8 thực hiện đề tài **"Viết chương trình tạo blockchain mini có cơ chế voting đồng thuận"**. Để cơ chế bỏ phiếu đồng thuận gắn với một bài toán cụ thể, nhóm xây dựng mô hình mạng thanh toán liên ngân hàng xuyên biên giới đa tiền tệ. Trong mạng mẫu gồm bốn quốc gia giả định, mỗi ngân hàng trung ương vận hành một node validator, và một block chỉ được ghi nhận vào chuỗi khi có trên 2/3 số validator ký xác nhận theo thuật toán Tendermint.

Ngoài phần cốt lõi là đồng thuận, nhóm hoàn thiện đầy đủ các thành phần cần thiết để hệ thống có thể chạy thực tế trên nhiều tiến trình hoặc container Docker, bao gồm: sổ cái nghiệp vụ hỗ trợ nhiều đồng tiền và hoán đổi ngoại tệ đồng thời (PvP), lưu trữ bền vững bằng SQLite, kênh giao tiếp ngang hàng có xác thực chữ ký, REST API, công cụ dòng lệnh và giao diện web tích hợp ví ký trực tiếp trong trình duyệt.

Nhóm xin gửi lời cảm ơn chân thành đến thầy Trương Xuân Nam đã tận tình hướng dẫn và truyền đạt kiến thức trong suốt học phần. Do thời gian và kinh nghiệm còn hạn chế, bài làm khó tránh khỏi thiếu sót; nhóm rất mong nhận được nhận xét và góp ý của thầy để hoàn thiện hơn.

Nhóm 8 xin chân thành cảm ơn!

# TÓM TẮT

Báo cáo trình bày quá trình thiết kế và xây dựng một hệ thống blockchain liên minh (permissioned blockchain) bằng TypeScript trên nền tảng Node.js, áp dụng cho bài toán thanh toán liên ngân hàng xuyên biên giới giữa bốn quốc gia giả định: Việt Nam, Thái Lan, Singapore và Malaysia. Trong hệ thống, bốn ngân hàng trung ương (NHTW) vận hành bốn node validator, một đơn vị kiểm toán chạy node quan sát chỉ đọc, còn các ngân hàng thương mại (NHTM) gửi giao dịch đã ký số qua REST API. Với N = 4 validator, mạng chịu được tối đa f = 1 node gặp sự cố hoặc hành xử sai lệch, sử dụng ngưỡng đồng thuận quorum = ⌊2N/3⌋ + 1 = 3 phiếu.

Trọng tâm của hệ thống là thuật toán đồng thuận Tendermint với hai vòng bỏ phiếu prevote và precommit. Leader của từng vòng đề xuất block có chữ ký; các validator độc lập kiểm tra nội dung và bỏ phiếu. Block chỉ được chốt khi thu đủ ít nhất 3 phiếu precommit hợp lệ, và tập chữ ký này được lưu ngay trong block làm bằng chứng. Cơ chế khoá block (locking) kết hợp với quy tắc đề xuất lại đảm bảo mạng không xảy ra phân nhánh khi số node lỗi không vượt quá f. Bên cạnh đó, bộ ký có lưu trạng thái trên đĩa giúp ngăn validator vô tình ký đôi sau khi khởi động lại.

Ở tầng ứng dụng, sổ cái hỗ trợ nhiều đồng tiền bảo chứng 1:1 (VND, THB, SGD, MYR), trong đó mỗi đồng tiền chỉ có một NHTW được quyền phát hành và thu hồi. Hệ thống cung cấp các nghiệp vụ cơ bản gồm chuyển tiền có mã lệnh (`paymentId`) chống ghi trùng, hoán đổi ngoại tệ hai vế đồng thời (PvP) có ký quỹ, và quản trị liên minh trên chuỗi thông qua biểu quyết trên 2/3. Toàn bộ dữ liệu được lưu trong SQLite theo giao dịch nguyên tử.

Hệ thống đã được kiểm chứng với 66 ca kiểm thử tự động đạt 100%, kiểm thử đột biến cho cơ chế khoá và chạy thực nghiệm trên 5 tiến trình độc lập cũng như Docker Compose. Thời gian chốt giao dịch trên mạng cục bộ đạt khoảng 0,4 đến 0,8 giây, thông lượng đạt 165 đến 198 giao dịch/giây.

**Từ khoá:** Blockchain liên minh, đồng thuận BFT, Tendermint, voting đồng thuận, thanh toán xuyên biên giới, PvP, Ed25519, cây Merkle.

# DANH MỤC HÌNH ẢNH

[[DANH_MUC_HINH]]

# DANH MỤC BẢNG BIỂU

[[DANH_MUC_BANG]]

# DANH MỤC TỪ VIẾT TẮT VÀ THUẬT NGỮ

Table: Bảng 1. Danh mục từ viết tắt và thuật ngữ

| Viết tắt / thuật ngữ | Tên đầy đủ | Giải thích ngắn |
|----|------|--------|
| API | Application Programming Interface | Giao diện lập trình ứng dụng; ở đây là REST API để gửi giao dịch và tra cứu |
| BFT | Byzantine Fault Tolerance | Khả năng chịu lỗi Byzantine, tức hệ thống vẫn đúng khi một số node hỏng hoặc gian lận |
| BIS | Bank for International Settlements | Ngân hàng Thanh toán Quốc tế |
| CLI | Command-Line Interface | Công cụ thao tác qua dòng lệnh |
| CPMI | Committee on Payments and Market Infrastructures | Ủy ban Thanh toán và Hạ tầng Thị trường trực thuộc BIS |
| NHTW / NHTM | Ngân hàng trung ương / Ngân hàng thương mại | Hai nhóm tổ chức chính trong mạng mẫu |
| Validator | Validator | Node có quyền đề xuất block, bỏ phiếu đồng thuận và biểu quyết quản trị |
| Node quan sát | Observer node | Node đồng bộ đầy đủ chuỗi để kiểm toán và tra cứu nhưng không bỏ phiếu |
| Quorum | Quorum | Số phiếu tối thiểu để quyết định có hiệu lực, tính bằng ⌊2N/3⌋ + 1 |
| Leader / Proposer | Leader / Proposer | Validator đến lượt đề xuất block ở một chiều cao và vòng cụ thể |
| Prevote / Precommit | Prevote / Precommit | Hai vòng bỏ phiếu liên tiếp trong mỗi vòng đồng thuận Tendermint |
| Polka | Polka | Trạng thái một block nhận đủ trên 2/3 phiếu prevote ở cùng một vòng |
| NIL | Nil vote | Phiếu trắng, thể hiện không đồng ý với block nào trong vòng hiện tại |
| Khoá (Lock) | Lock | Cam kết của validator không bầu cho block khác sau khi đã precommit một block |
| Nostro | Nostro account | Tài khoản một ngân hàng mở sẵn tại ngân hàng đại lý nước ngoài |
| PvP | Payment versus Payment | Thanh toán đồng thời hai vế trong giao dịch đổi ngoại tệ |
| Rủi ro Herstatt | Herstatt risk | Rủi ro một bên đã chuyển tiền nhưng không nhận được tiền đối ứng |
| Token bảo chứng | Backed token | Đơn vị tiền trên chuỗi được bảo đảm 1:1 bằng tiền dự trữ thật tại NHTW |
| Mempool | Memory pool | Hàng đợi chứa các giao dịch hợp lệ đang chờ đưa vào block |
| `stateRoot` | State root | Mã băm của toàn bộ trạng thái sổ cái sau khi thực thi block |
| `txRoot` | Transaction root | Gốc cây Merkle của danh sách giao dịch trong block |
| SHA-256 | Secure Hash Algorithm 256-bit | Hàm băm mật mã tạo đầu ra 256 bit |
| Ed25519 | Edwards-curve Digital Signature Algorithm | Thuật toán chữ ký số khoá 32 byte, chữ ký 64 byte |
| PBKDF2 / AES-GCM | Password-Based Key Derivation Function 2 / AES Galois/Counter Mode | Thuật toán dẫn xuất khoá từ mật khẩu và mã hoá có xác thực dùng cho tệp ví |
| SSE | Server-Sent Events | Cơ chế đẩy sự kiện một chiều từ máy chủ về trình duyệt qua HTTP |

# CHƯƠNG 1. TỔNG QUAN ĐỀ TÀI

## 1.1. Đặt vấn đề và bối cảnh bài toán

Khi một doanh nghiệp ở Việt Nam thanh toán tiền hàng cho đối tác tại Thái Lan, dòng tiền hiếm khi đi thẳng giữa hai ngân hàng. Vì hai bên thường không có tài khoản trực tiếp với nhau, giao dịch phải đi qua một chuỗi ngân hàng đại lý (correspondent banking). Ngân hàng Việt Nam cần quy đổi sang USD, chuyển qua tài khoản nostro mở sẵn tại ngân hàng đại lý, rồi chuyển tiếp qua đại lý của phía Thái Lan trước khi đổi sang THB và ghi có cho người nhận.

Theo báo cáo của Ủy ban Thanh toán và Hạ tầng Thị trường (CPMI) thuộc Ngân hàng Thanh toán Quốc tế (BIS) \[1\], mô hình ngân hàng đại lý tồn tại bốn hạn chế rõ rệt: chi phí cao do phí trung gian ở từng chặng, thời gian xử lý kéo dài từ một đến nhiều ngày, khả năng tiếp cận hạn chế và thiếu minh bạch về trạng thái giao dịch. Từ năm 2020, nhóm G20 đã đặt mục tiêu cải thiện thanh toán xuyên biên giới vào lộ trình ưu tiên toàn cầu đến năm 2027 \[2\]. Nguyên nhân sâu xa của các hạn chế trên nằm ở việc mỗi tổ chức lưu giữ một sổ sách riêng, buộc thông tin phải truyền nối tiếp và đối soát lặp lại, đồng thời các ngân hàng phải chôn vốn dự trữ ở nhiều tài khoản nostro.

```mermaid
%% Hình 1. So sánh thanh toán qua ngân hàng đại lý và thanh toán trên sổ cái chung
%% width: 12.5cm
flowchart LR
  subgraph A["Mô hình truyền thống: nhiều trung gian, nhiều sổ cái"]
    direction TB
    VN1["NHTM Việt Nam"] -->|"đổi VND → USD"| C1["NH đại lý USD (nostro)"]
    C1 -->|"chuyển USD"| C2["NH đại lý phía Thái Lan"]
    C2 -->|"đổi USD → THB"| TH1["NHTM Thái Lan"]
  end
  subgraph B["Mô hình đề tài: một sổ cái chung"]
    direction TB
    VN2["NHTM Việt Nam"] -->|"1 giao dịch ký số"| L[("Sổ cái chung do<br/>4 NHTW cùng xác nhận,<br/>chốt sau ~1 giây")]
    L -->|"nhận VND, hoặc<br/>đổi PvP sang THB"| TH2["NHTM Thái Lan"]
  end
  A ~~~ B
```

Một hướng tiếp cận tự nhiên là đưa các ngân hàng lên cùng một sổ cái chung để ghi nhận giao dịch trực tiếp. Tuy nhiên, khi áp dụng giữa nhiều quốc gia, hai câu hỏi cốt lõi lập tức xuất hiện:

1. **Ai là người nắm giữ sổ cái chung?** Nếu giao toàn quyền cho NHTW của một quốc gia thì các nước còn lại sẽ phụ thuộc hoàn toàn vào hạ tầng của nước đó. Nếu giao cho một doanh nghiệp trung gian thì lại quay về mô hình tập trung phải đặt niềm tin vào một bên thứ ba. Blockchain liên minh giải quyết bài toán này bằng cách để mỗi NHTW chạy một node giữ bản sao đầy đủ của sổ cái, và một block mới chỉ được ghi khi có trên 2/3 số node cùng ký xác nhận.
2. **Ai có quyền tạo ra tiền trên chuỗi?** Trong mô hình nhóm xây dựng, mỗi NHTW là đơn vị duy nhất được phép phát hành token tương ứng với đồng nội tệ của mình, dựa trên tỷ lệ bảo chứng 1:1 với lượng tiền dự trữ mà NHTM đã nộp ngoài chuỗi. Việc kết nạp thành viên, thêm đồng tiền mới hay thay đổi danh sách validator đều phải thông qua biểu quyết trên 2/3 ngay trên chuỗi.

Từ bối cảnh đó, bài toán đặt ra cho hệ thống được xác định gồm:

- **Đầu vào:** Các giao dịch đã ký số của thành viên (phát hành, thu hồi, chuyển tiền, hoán đổi ngoại tệ, quản trị), các bản tin đề xuất và phiếu bầu trao đổi giữa validator, cùng tệp cấu hình khởi tạo (`genesis.json`) dùng chung.
- **Xử lý:** Kiểm tra tính hợp lệ của giao dịch và xếp vào hàng đợi; leader luân phiên đóng block và đề xuất; các validator tự kiểm tra rồi bỏ phiếu hai vòng theo thuật toán Tendermint; chốt block khi đủ quorum, lưu xuống đĩa và đồng bộ cho các node bị trễ.
- **Đầu ra:** Chuỗi block nhất quán trên mọi node trung thực kèm bằng chứng chữ ký đồng thuận, và trạng thái sổ cái có thể tra cứu qua API, dòng lệnh hoặc giao diện web.

## 1.2. Tổng quan các giải pháp liên quan

Trước khi thiết kế hệ thống, nhóm tìm hiểu một số dự án và nền tảng tiêu biểu trong lĩnh vực thanh toán xuyên biên giới và blockchain liên minh:

- **Project Dunbar** \[3\] và **Project mBridge** \[4\]: Hai dự án thử nghiệm do BIS Innovation Hub phối hợp với nhiều NHTW (Úc, Malaysia, Singapore, Nam Phi, Thái Lan, Hồng Kông, Trung Quốc, UAE) thực hiện. Cả hai đều áp dụng mô hình đa tiền tệ trên một nền tảng chung, trong đó mỗi NHTW kiểm soát quyền phát hành đồng tiền nước mình và các NHTM có thể hoán đổi ngoại tệ theo cơ chế PvP. Mô hình phân quyền của đề tài được xây dựng theo ý tưởng này.
- **CLS (Continuous Linked Settlement)** \[5\]: Hệ thống thanh toán ngoại hối PvP đang vận hành thực tế trên toàn cầu, ra đời nhằm triệt tiêu rủi ro Herstatt. Hạn chế của CLS là mới hỗ trợ 18 đồng tiền chủ chốt và chưa bao gồm VND, THB hay MYR.
- **Project Nexus** \[6\]: Sáng kiến của BIS nhằm kết nối các hệ thống thanh toán nhanh nội địa thông qua cổng kết nối chuẩn hoá mà không sử dụng blockchain. Điều này cho thấy công nghệ chuỗi khối chỉ phù hợp khi bài toán thực sự cần một sổ cái chung không phụ thuộc một chủ thể quản trị duy nhất.
- **Hyperledger Fabric** \[7\] và **CometBFT** \[8\]: Các nền tảng blockchain liên minh phổ biến có sẵn cơ chế đồng thuận BFT. Trong đề tài này, nhóm chọn tự lập trình toàn bộ cơ chế đồng thuận và sổ cái từ đầu để hiểu rõ bản chất thuật toán bỏ phiếu thay vì dùng sẵn framework.

## 1.3. Mục tiêu và phạm vi đề tài

Mục tiêu của đề tài là xây dựng một chương trình blockchain mini hoàn chỉnh, có cơ chế voting đồng thuận chịu lỗi Byzantine và có thể chạy thực tế với nhiều node độc lập. Các mục tiêu cụ thể bao gồm:

- **Về kỹ thuật blockchain:** Cài đặt đầy đủ cấu trúc dữ liệu nền (chuẩn hoá JSON, SHA-256, cây Merkle, block có `stateRoot`), chữ ký số Ed25519, thuật toán đồng thuận Tendermint (propose, prevote, precommit, khoá block, đổi vòng và thời gian chờ tăng dần), bộ ký chống ký đôi, lưu trữ SQLite bền vững và kênh P2P có xác thực.
- **Về nghiệp vụ thanh toán:** Hỗ trợ nhiều đồng tiền trên cùng một chuỗi với phân quyền phát hành riêng biệt; chuyển tiền có mã `paymentId` chống ghi trùng; hoán đổi ngoại tệ PvP nguyên tử có ký quỹ; quản trị liên minh bằng biểu quyết trên 2/3.
- **Về vận hành và kiểm chứng:** Cho phép dựng mạng nhiều tiến trình hoặc container Docker với khoá sinh ngẫu nhiên; cung cấp REST API, CLI và giao diện web có ví ký giao dịch tại máy người dùng; kiểm chứng độ đúng đắn bằng bộ kiểm thử tự động và chạy thực nghiệm.

Để phù hợp với quy mô bài tập lớn, phạm vi và giới hạn của đề tài được xác định như trong Bảng 2.

Table: Bảng 2. Phạm vi thực hiện và giới hạn của đề tài

| Khía cạnh | Trong phạm vi đề tài | Ngoài phạm vi đề tài |
|----|------|------|
| Quy mô mạng | Liên minh 4 validator và 1 node quan sát, chạy trên một máy (nhiều tiến trình) hoặc Docker Compose | Mạng công khai, quy mô hàng trăm validator triển khai xuyên biên giới thực tế |
| Đồng thuận | Tendermint đầy đủ: hai vòng phiếu, khoá block, đề xuất lại, đổi vòng, nhảy vòng, chống ký đôi | Xử phạt kinh tế (slashing) validator gian lận; chữ ký gộp BLS |
| Tổ chức tham gia | 4 NHTW và 4 NHTM giả lập (Việt Nam, Thái Lan, Singapore, Malaysia) | Tổ chức tài chính thật hoặc tích hợp hệ thống RTGS thật |
| Nghiệp vụ | Phát hành/thu hồi token bảo chứng 1:1, chuyển tiền, PvP, quản trị liên minh, kiểm toán | Quy trình nộp/rút tiền dự trữ ngoài chuỗi, tính tỷ giá tự động, chuẩn điện ISO 20022 |
| Bảo mật | Chữ ký Ed25519 cho giao dịch, phiếu bầu, đề xuất, P2P; tệp ví mã hoá bằng mật khẩu | Mã hoá kênh truyền TLS, thiết bị bảo mật phần cứng (HSM), ẩn nội dung giao dịch giữa các thành viên |
| Pháp lý | Không đề cập | Khung pháp lý về tính chung cuộc thanh toán và địa vị pháp lý của token |

Các phép đo hiệu năng trong báo cáo được thực hiện trên một máy tính cá nhân nhằm kiểm chứng tính khả thi về mặt vận hành, không đại diện cho độ trễ mạng thực tế giữa các quốc gia. Trọng tâm đánh giá của đề tài là tính chính xác của cơ chế bỏ phiếu đồng thuận và các ràng buộc nghiệp vụ.

## 1.4. Bố cục báo cáo

Ngoài phần mở đầu, tài liệu tham khảo và phụ lục, nội dung chính của báo cáo được tổ chức thành sáu chương:

- **Chương 1 (Tổng quan đề tài):** Trình bày bối cảnh thanh toán xuyên biên giới, các giải pháp liên quan, mục tiêu và phạm vi đề tài.
- **Chương 2 (Cơ sở lý thuyết và công nghệ):** Trình bày kiến thức nền về blockchain, mật mã, đồng thuận Tendermint, nghiệp vụ PvP và lựa chọn công nghệ.
- **Chương 3 (Phân tích và thiết kế hệ thống):** Phân tích yêu cầu, kiến trúc tổng thể, thiết kế dữ liệu, giao thức đồng thuận, quy tắc sổ cái và an toàn hệ thống.
- **Chương 4 (Xây dựng và triển khai hệ thống):** Trình bày tổ chức mã nguồn, cài đặt các thành phần chính, cách dựng mạng, CLI, giao diện web và quy trình vận hành minh hoạ.
- **Chương 5 (Kiểm thử và đánh giá thực nghiệm):** Trình bày kết quả 66 ca kiểm thử tự động, kiểm thử đột biến cơ chế khoá, chạy thực nghiệm đa tiến trình/Docker, đo hiệu năng và các lỗi kỹ thuật đã xử lý.
- **Chương 6 (Kết luận và hướng phát triển):** Tổng kết kết quả đạt được, các hạn chế còn tồn tại và định hướng mở rộng.

# CHƯƠNG 2. CƠ SỞ LÝ THUYẾT VÀ CÔNG NGHỆ

## 2.1. Tổng quan về Blockchain và sổ cái phân tán

Sổ cái phân tán (Distributed Ledger) là một cơ sở dữ liệu được sao lưu trên nhiều nút mạng (node) độc lập và cập nhật đồng bộ theo một giao thức chung mà không cần máy chủ trung tâm. Blockchain là một dạng sổ cái phân tán tổ chức dữ liệu thành các khối (block) nối tiếp nhau: mỗi block chứa mã băm của block liền trước, tạo nên cấu trúc chuỗi chống sửa đổi \[14\]. Nếu một nút cố tình thay đổi dữ liệu trong một block cũ, mã băm của block đó sẽ đổi và làm đứt liên kết tới toàn bộ các block phía sau.

Xét theo quyền tham gia, blockchain được chia thành hai nhóm chính:

- **Blockchain công khai (permissionless):** Bất kỳ ai cũng có thể tham gia vận hành node và xác thực giao dịch, điển hình như Bitcoin và Ethereum. Do không biết trước danh tính người tham gia, các mạng này phải dùng cơ chế đồng thuận gắn với tài nguyên như PoW (Proof of Work) hoặc PoS (Proof of Stake). Giao dịch trên mạng PoW chỉ được xác nhận theo xác suất và phải chờ nhiều block mới coi là an toàn.
- **Blockchain liên minh (permissioned / consortium):** Chỉ các tổ chức được chấp thuận mới được chạy node validator. Vì số lượng và danh tính các validator đã biết trước, mạng có thể sử dụng các thuật toán đồng thuận bỏ phiếu chịu lỗi Byzantine (BFT), mang lại tốc độ chốt giao dịch nhanh và tính chung cuộc tức thì (instant finality): một khi block đã có đủ chữ ký xác nhận thì không bao giờ bị đảo ngược.

Table: Bảng 3. So sánh một số thuật toán đồng thuận phổ biến

| Tiêu chí | PoW (Bitcoin) | PoS (Ethereum) | PBFT | Tendermint (đề tài chọn) |
|----|----|----|----|----|
| Tập validator | Mở, không biết trước | Mở, theo tài sản ký quỹ | Biết trước, cố định | Biết trước, đổi được qua quản trị |
| Cách đạt đồng thuận | Cạnh tranh giải bài toán băm | Bỏ phiếu theo tỷ lệ cổ phần | Ba pha truyền tin, ngưỡng 2/3 | Đề xuất và hai vòng phiếu, ngưỡng 2/3, có khoá |
| Tính chốt giao dịch | Xác suất (chờ nhiều block) | Chốt sau vài epoch | Tức thì | Tức thì |
| Ngưỡng chịu lỗi | Dưới 50% năng lực tính toán | Dưới 1/3 cổ phần | f < N/3 | f < N/3 |
| Cơ chế đổi leader | Không có leader cố định | Chọn ngẫu nhiên | Giao thức view-change phức tạp | Chuyển vòng tự nhiên theo công thức vòng tròn |
| Mức độ phù hợp | Không phù hợp (chậm, tốn điện) | Không phù hợp (phụ thuộc token cổ phần) | Phù hợp | Phù hợp và cài đặt gọn hơn PBFT |

Trong bài toán liên ngân hàng, các NHTW đều biết rõ danh tính của nhau và yêu cầu giao dịch đã chốt là không thể đảo ngược. Vì vậy, đồng thuận BFT kiểu Tendermint là lựa chọn phù hợp nhất.

## 2.2. Nền tảng mật mã sử dụng trong hệ thống

Hệ thống sử dụng ba nhóm kỹ thuật mật mã cơ bản để bảo đảm toàn vẹn dữ liệu, xác thực danh tính và bảo vệ khoá người dùng.

**Hàm băm SHA-256 và JSON chuẩn hoá.** SHA-256 \[15\] ánh xạ một chuỗi dữ liệu có độ dài bất kỳ sang một chuỗi 256 bit cố định. Chỉ cần thay đổi một bit ở đầu vào, mã băm đầu ra sẽ biến đổi hoàn toàn. Trước khi băm một đối tượng JSON, hệ thống thực hiện chuẩn hoá (canonicalize): sắp xếp tên thuộc tính theo thứ tự bảng chữ cái ở mọi cấp và loại bỏ các trường mang giá trị `undefined`. Bước này rất quan trọng vì trong lập trình, `{"a":1,"b":2}` và `{"b":2,"a":1}` là hai đối tượng giống nhau về nghĩa nhưng lại tạo ra hai chuỗi văn bản khác nhau; nếu không chuẩn hoá, các node sẽ tính ra mã băm không khớp và không thể ký hay đồng thuận.

**Cây Merkle.** Cây Merkle \[16\] gom mã băm của tất cả giao dịch trong một block thành một giá trị gốc duy nhất gọi là `txRoot` lưu trong header. Ở mỗi tầng, các mã băm được ghép từng cặp rồi băm tiếp cho đến khi còn một nút gốc; nếu số nút ở một tầng là lẻ thì nút cuối được ghép với chính nó. Nhờ cấu trúc này, khi có thay đổi ở bất kỳ giao dịch nào, `txRoot` lập tức thay đổi theo. Ngoài ra, cây Merkle cho phép tạo bằng chứng Merkle (Merkle proof) gồm khoảng log₂N mã băm nhánh phụ, giúp một ngân hàng tự kiểm chứng giao dịch của mình có nằm trong block hay không mà không cần tải toàn bộ các giao dịch khác.

```mermaid
%% Hình 2. Cây Merkle của bốn giao dịch và bằng chứng Merkle cho giao dịch T3
%% width: 13cm
flowchart BT
  T1["H1 = SHA-256(T1)"] --> H12["H12 = SHA-256(H1 ‖ H2)"]
  T2["H2 = SHA-256(T2)"] --> H12
  T3["H3 = SHA-256(T3)"] --> H34["H34 = SHA-256(H3 ‖ H4)"]
  T4["H4 = SHA-256(T4)"] --> H34
  H12 --> R["txRoot = SHA-256(H12 ‖ H34)<br/>lưu trong header block"]
  H34 --> R
  classDef proof fill:#d9d9d9,stroke:#000000,stroke-width:2px
  class T4,H12 proof
```

**Chữ ký số Ed25519, chống phát lại và mã hoá ví.** Hệ thống dùng Ed25519 \[17\] với kích thước khoá 32 byte và chữ ký 64 byte, cho tốc độ ký và xác minh nhanh. Mỗi tổ chức sở hữu một cặp khoá; địa chỉ tài khoản được tạo bằng cách lấy 20 byte đầu của `SHA-256(khoá công khai)` kèm tiền tố `0x`. Chữ ký Ed25519 được áp dụng ở năm vị trí: ký giao dịch, ký đề xuất block, ký xác nhận block, ký phiếu bầu và ký các yêu cầu HTTP nội bộ giữa các node.

Để chặn tấn công phát lại (replay attack), khi kẻ xấu bắt được một giao dịch hợp lệ rồi gửi lại lần nữa hoặc mang sang mạng khác, hệ thống áp dụng đồng thời hai biện pháp: mỗi tài khoản duy trì số thứ tự `nonce` tăng dần từng đơn vị, và mọi dữ liệu cần ký đều chứa mã mạng (`chainId`). Riêng khoá bí mật trong tệp ví của tổ chức không bao giờ lưu dạng văn bản thuần mà được mã hoá bằng AES-256-GCM với khoá dẫn xuất từ mật khẩu qua PBKDF2-SHA256 gồm 600.000 vòng lặp theo khuyến nghị của OWASP \[18\].

## 2.3. Đồng thuận chịu lỗi Byzantine và thuật toán Tendermint

### 2.3.1. Bài toán Byzantine, ngưỡng 2/3 và mô hình đồng bộ một phần

Bài toán các vị tướng Byzantine \[10\] đặt ra tình huống nhiều node phải thống nhất một quyết định chung trong khi một số node có thể bị tắt đột ngột, mất mạng hoặc cố tình gửi thông tin mâu thuẫn cho các node khác nhau. Kết quả lý thuyết kinh điển cho thấy: để chịu được tối đa `f` node lỗi Byzantine, mạng cần ít nhất `N = 3f + 1` node.

Cách hiểu trực quan của công thức này như sau: vì `f` node lỗi có thể im lặng hoàn toàn, hệ thống chỉ có thể chờ tối đa `N − f` phản hồi để ra quyết định. Trong số `N − f` phản hồi nhận được, vẫn có khả năng có tới `f` phản hồi đến từ các node gian dối. Do đó, số phản hồi chắc chắn thuộc về node trung thực là `N − 2f`. Để phe trung thực luôn thắng thế thì cần `N − 2f > f`, suy ra `N > 3f`.

Hệ thống xác định ngưỡng đồng thuận là `quorum = ⌊2N/3⌋ + 1`. Với `N = 4` validator, ta có `f = 1` và `quorum = 3`. Tính chất quan trọng nhất của ngưỡng này là hai tập quorum bất kỳ luôn giao nhau ở ít nhất `f + 1` validator, tức là luôn chứa ít nhất một validator trung thực. Vì validator trung thực không bao giờ ký hai phiếu trái ngược ở cùng một vị trí, không thể tồn tại hai block khác nhau cùng đạt quorum.

Table: Bảng 4. Mối quan hệ giữa số validator, ngưỡng chịu lỗi và quorum

| Số validator (N) | Số node lỗi chịu được (f) | Quorum ⌊2N/3⌋ + 1 | Phần giao tối thiểu giữa hai quorum |
|:-:|:-:|:-:|:-:|
| 4 | 1 | 3 | 2 |
| 5 | 1 | 4 | 3 |
| 7 | 2 | 5 | 3 |
| 10 | 3 | 7 | 4 |

Theo định lý bất khả FLP \[13\], trong một mạng hoàn toàn bất đồng bộ (gói tin có thể trễ vô hạn), không tồn tại thuật toán tất định nào vừa luôn đảm bảo an toàn vừa luôn đảm bảo kết thúc dù chỉ có một node lỗi. Do đó, các thuật toán BFT hiện đại như Tendermint \[9\] làm việc trên mô hình mạng đồng bộ một phần \[12\]: mạng có thể chập chờn trong một khoảng thời gian, nhưng sau một thời điểm nào đó các bản tin sẽ tới đích trong thời gian hữu hạn. Nhờ mô hình này, hệ thống đạt hai tính chất:

- **Tính an toàn (Safety):** Luôn được bảo đảm miễn số node lỗi không vượt quá `f`, bất chấp độ trễ mạng. Mạng không bao giờ ghi hai block khác nhau ở cùng một chiều cao.
- **Tính sống (Liveness):** Khi mạng ổn định trở lại và có đủ quorum node liên lạc được với nhau, hệ thống tiếp tục tạo và chốt block mới.

Trong bài toán thanh toán ngân hàng, tính an toàn luôn được đặt lên hàng đầu. Khi có 2 trong 4 validator bị tắt, mạng chấp nhận dừng tạm thời chứ không tạo block khi chưa đủ đồng thuận.

### 2.3.2. Cơ chế bỏ phiếu hai vòng của Tendermint

Hệ thống cài đặt thuật toán Tendermint theo bài báo gốc của Buchman, Kwon và Milosevic \[9\], phát triển từ hướng tiếp cận của PBFT \[11\] và là nền tảng của CometBFT \[8\]. Quá trình chốt block ở mỗi chiều cao (height) có thể diễn ra qua một hoặc nhiều vòng (round). Mỗi vòng có một leader luân phiên và thực hiện ba bước:

1. **Đề xuất (Propose):** Leader gom giao dịch từ mempool, dựng block mới, ký xác nhận và gửi bản tin đề xuất tới tất cả validator.
2. **Bỏ phiếu vòng 1 (Prevote):** Mỗi validator nhận đề xuất sẽ tự kiểm tra toàn bộ block (cấu trúc, chữ ký, thực thi thử giao dịch và so sánh `stateRoot`). Nếu hợp lệ, validator gửi phiếu `prevote` cho mã băm của block đó; nếu không hợp lệ hoặc chờ quá giờ, validator gửi phiếu trắng (`NIL`).
3. **Bỏ phiếu vòng 2 (Precommit):** Khi một validator thu đủ trên 2/3 phiếu `prevote` cho cùng một block (gọi là đạt một **polka**), nó khoá vào block đó và phát phiếu `precommit`. Khi thu đủ trên 2/3 phiếu `precommit` cho cùng một block, validator chốt block vào chuỗi và lưu kèm tập phiếu này làm bằng chứng đồng thuận.

```mermaid
%% Hình 3. Một vòng đồng thuận Tendermint với 4 validator khi mạng hoạt động bình thường
sequenceDiagram
  participant L as Leader (vd: sg)
  participant A as th
  participant B as vn
  participant C as my
  L->>A: Đề xuất block X (có chữ ký leader)
  L->>B: Đề xuất block X
  L->>C: Đề xuất block X
  Note over L,C: Mỗi node tự kiểm tra X và đối chiếu stateRoot
  L-->>C: Vòng 1: Prevote X (gửi cho tất cả validator)
  Note over L,C: Đủ ≥ 3 prevote X (polka) → khoá block X
  L-->>C: Vòng 2: Precommit X (gửi cho tất cả validator)
  Note over L,C: Đủ ≥ 3 precommit X → chốt block X kèm bằng chứng chữ ký
```

### 2.3.3. Cơ chế khoá block và đổi vòng

Chỉ có hai vòng bỏ phiếu là chưa đủ để loại bỏ hoàn toàn nguy cơ phân nhánh khi mạng bị trễ hoặc mất gói tin. Hãy xét tình huống với 4 validator A, B, C, D ở vòng 0: cả 4 node đều `prevote` cho block X; sau đó A, B, C thấy đủ 3 `prevote` nên gửi `precommit` cho X. Nếu phiếu `precommit` của B và C tới kịp A, A có đủ 3 `precommit` và chốt block X. Tuy nhiên, nếu mạng làm rơi phiếu `precommit` của A gửi cho các node còn lại, thì B, C và D không đủ 3 phiếu nên hết giờ và chuyển sang vòng 1. Lúc này B lên làm leader mới; nếu B tự do tạo một block khác là Y thì B, C, D có thể đồng thuận chốt Y, dẫn đến mạng bị phân nhánh (A giữ X, ba node còn lại giữ Y ở cùng chiều cao).

Tendermint giải quyết dứt điểm tình huống này bằng hai quy tắc đi kèm nhau:

- **Quy tắc khoá (Locking):** Một khi validator đã `precommit` cho block X ở vòng `r`, nó bị khoá vào X và sẽ không `prevote` cho bất kỳ block nào khác ở các vòng sau, trừ khi nhận được bằng chứng rằng block khác đó đã đạt polka (trên 2/3 `prevote`) ở một vòng mới hơn `r`.
- **Quy tắc đề xuất lại (Re-proposal):** Khi chuyển sang vòng mới, nếu leader từng chứng kiến polka cho block X (`validBlock`) ở vòng `polRound`, leader bắt buộc phải đề xuất lại chính block X đó thay vì tạo block mới.

Nhờ hai quy tắc này, trong tình huống nêu trên, B đã khoá block X nên ở vòng 1 bắt buộc đề xuất lại X, và cả mạng sẽ cùng chốt X. Bên cạnh đó, để mạng không bị treo khi leader gặp sự cố hoặc mạng chậm, Tendermint kết hợp ba cơ chế bổ trợ: thời gian chờ tăng dần theo từng vòng (`timeout + round × delta`), đổi leader tuần tự khi sang vòng mới, và nhảy vòng nhanh nếu thấy có ít nhất `f + 1` validator đã sang vòng cao hơn.

## 2.4. Nghiệp vụ thanh toán liên ngân hàng: Token bảo chứng và PvP

Khác với tiền mã hoá trên các mạng công khai, tiền lưu thông trên mạng thanh toán liên ngân hàng của đề tài hoạt động theo mô hình token bảo chứng 1:1 (tương tự tiền gửi được token hoá):

1. NHTM nộp tiền dự trữ thật vào tài khoản mở tại NHTW của quốc gia mình (thực hiện ngoài chuỗi).
2. NHTW ký giao dịch phát hành (`mint`) một lượng token tương ứng cấp cho NHTM trên chuỗi.
3. Các NHTM sử dụng lượng token này để thanh toán hoặc đổi ngoại tệ trực tiếp trên sổ cái chung.
4. Khi muốn rút về tiền mặt hoặc tài khoản dự trữ ngoài chuỗi, NHTM chuyển token trả lại NHTW để NHTW ký lệnh thu hồi (`burn`).

Nhờ quy trình khép kín này, sổ cái luôn duy trì một bất biến quan trọng: tại mọi thời điểm, tổng cung của từng đồng tiền luôn bằng tổng số dư đang có trên tất cả tài khoản cộng với lượng tiền đang bị khoá ký quỹ trong các lệnh hoán đổi đang mở.

Đối với giao dịch đổi ngoại tệ, rủi ro lớn nhất trong thực tế là rủi ro thanh toán (thường gọi là rủi ro Herstatt, đặt theo vụ sụp đổ của ngân hàng Herstatt năm 1974 khi một bên đã chuyển tiền nhưng đối tác phá sản giữa ngày và không trả vế đối ứng). Cơ chế thanh toán **PvP (Payment versus Payment)** loại bỏ rủi ro này theo nguyên tắc nguyên tử (hoặc cả hai vế cùng chuyển, hoặc không vế nào chuyển):

1. Ngân hàng A gửi lệnh chào hoán đổi (`swap_offer`), nêu rõ đối tác B, số tiền A trả, số tiền A muốn nhận và thời hạn hiệu lực. Ngay khi lệnh vào block, số tiền vế trả của A được trừ khỏi số dư khả dụng và giữ trong trạng thái ký quỹ (escrow).
2. Ngân hàng B gửi lệnh chấp nhận (`swap_accept`). Trong cùng một giao dịch duy nhất, sổ cái kiểm tra B có đủ số dư vế đối ứng hay không; nếu đủ, hệ thống chuyển đồng thời tiền ký quỹ cho B và tiền của B cho A. Nếu thiếu tiền hoặc lệnh đã quá hạn, toàn bộ giao dịch bị từ chối và không có vế nào bị chuyển.
3. Nếu B không chấp nhận hoặc lệnh hết hạn, A (hoặc B) có thể gửi lệnh huỷ (`swap_cancel`) để giải phóng tiền ký quỹ trả về tài khoản của A.

## 2.5. Lựa chọn phương án và công nghệ

Để xác định hướng cài đặt phù hợp, nhóm so sánh bốn phương án xây dựng sổ cái chung cho liên minh ngân hàng như trong Bảng 5.

Table: Bảng 5. So sánh các phương án xây dựng sổ cái chung

| Tiêu chí | CSDL tập trung một chủ quản | Blockchain công khai (Ethereum) | Nền tảng có sẵn (Fabric, CometBFT) | Blockchain mini tự xây (đề tài) |
|----|----|----|----|----|
| Quyền kiểm soát sổ cái | Một bên nắm toàn quyền | Mạng mở, ẩn danh | Chia sẻ giữa các thành viên | Các NHTW cùng vận hành |
| Độ tin cậy tập trung | Phải tin bên chủ quản | Không cần | Không cần | Không cần |
| Thời gian chốt | Tức thì | Vài phút | Tức thì | Tức thì (~1 giây) |
| Phí giao dịch | Thấp | Phí gas biến động | Không phí gas | Không phí gas |
| Quyền riêng tư | Dễ kiểm soát | Công khai hoàn toàn | Hỗ trợ kênh riêng | Thành viên trong mạng thấy nhau |
| Phù hợp mục tiêu học phần | Không có đồng thuận | Không tự cài đồng thuận | Không tự cài đồng thuận | Đáp ứng trực tiếp yêu cầu tự cài voting đồng thuận |

Trong triển khai thương mại thực tế, một liên minh ngân hàng thường chọn nền tảng đã qua kiểm định lâu năm như CometBFT hoặc giải pháp kết nối tập trung như Project Nexus \[6\] nếu không cần sổ cái phân tán. Đối với phạm vi bài tập lớn học phần, nhóm lựa chọn tự cài đặt toàn bộ blockchain mini nhằm nắm vững và kiểm soát được từng thành phần của thuật toán đồng thuận.

Danh sách công nghệ và công cụ được sử dụng trong dự án trình bày ở Bảng 6.

Table: Bảng 6. Công nghệ và công cụ sử dụng

| Thành phần | Công nghệ lựa chọn | Mục đích sử dụng |
|----|------|---------|
| Ngôn ngữ và runtime | TypeScript 5, Node.js ≥ 22.13 | Kiểm tra kiểu tĩnh chặt chẽ; dùng chung ngôn ngữ cho node, CLI và kiểm thử |
| Mật mã | `node:crypto` (tích hợp sẵn) | Cài đặt SHA-256, Ed25519, PBKDF2-SHA256, AES-256-GCM không cần gói ngoài |
| Lưu trữ | `node:sqlite` (SQLite chế độ WAL) | Lưu block, chỉ mục và ảnh chụp sổ cái với giao dịch ACID trên một tệp |
| Giao tiếp HTTP | Express 4 | Cung cấp REST API, kênh nội bộ `/p2p` và luồng sự kiện SSE |
| Giao diện web | HTML, CSS, JavaScript thuần + WebCrypto | Chạy trực tiếp không cần công cụ đóng gói; giải mã ví và ký Ed25519 ngay tại trình duyệt |
| Chạy mã và kiểm thử | `tsx`, Vitest 3 | Thực thi trực tiếp tệp TypeScript và chạy bộ 66 ca kiểm thử tự động |
| Đóng gói triển khai | Docker, Docker Compose | Chạy mỗi node trong một container độc lập kèm healthcheck |
| Quản lý mã và báo cáo | Git, GitHub, Pandoc, Mermaid | Quản lý phiên bản mã nguồn, vẽ sơ đồ và sinh báo cáo Word/PDF |

Khi vận hành thực tế, chương trình chỉ phụ thuộc duy nhất một thư viện ngoài là `express`. Toàn bộ mật mã, lưu trữ SQLite, cây Merkle, sổ cái và bộ máy đồng thuận đều dựa trên API chuẩn của Node.js và mã nguồn nhóm tự viết.

# CHƯƠNG 3. PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG

## 3.1. Phân tích yêu cầu hệ thống

### 3.1.1. Tác nhân và phân quyền

Hệ thống phân định rõ sáu nhóm tác nhân với quyền hạn tách biệt (Bảng 7). Mọi quy tắc phân quyền đều được kiểm tra trực tiếp trong tầng sổ cái khi thực thi giao dịch thay vì chỉ ẩn nút bấm trên giao diện. Chẳng hạn, nếu một NHTM gửi thẳng yêu cầu `mint` qua REST API, mọi validator vẫn từ chối giao dịch đó vì người gửi không phải bên phát hành của đồng tiền.

Table: Bảng 7. Các tác nhân và phân quyền trên hệ thống

| Tác nhân | Vai trò | Quyền hạn chính |
|----|--------|--------|
| NHTW (`central_bank`) | Cơ quan phát hành nội tệ | Phát hành (`mint`) và thu hồi (`burn`) đúng đồng tiền mình phụ trách; chuyển tiền; tham gia hoán đổi PvP |
| NHTM (`bank`) | Thành viên thanh toán | Chuyển tiền; tạo, chấp nhận hoặc huỷ lệnh hoán đổi PvP |
| Node validator | Hạ tầng đồng thuận do NHTW vận hành | Đề xuất block, bỏ phiếu đồng thuận, đề xuất và biểu quyết quản trị liên minh |
| Node quan sát (`observer`) | Đơn vị kiểm toán, giám sát | Đồng bộ toàn chuỗi, tra cứu và chạy kiểm toán toàn vẹn; không có quyền bỏ phiếu |
| Hệ thống lõi ngân hàng | Ứng dụng nghiệp vụ phía NHTM | Gửi giao dịch đã ký số và tra cứu kết quả qua REST API |
| Người vận hành | Quản trị kỹ thuật | Sinh cấu hình mạng, khởi động/dừng node, giám sát và chạy kiểm toán; không có quyền nghiệp vụ |

### 3.1.2. Yêu cầu chức năng và phi chức năng

Các yêu cầu chức năng (F1–F9) và phi chức năng (N1–N9) của hệ thống cùng tiêu chí kiểm chứng tương ứng được tổng hợp trong Bảng 8 và Bảng 9.

Table: Bảng 8. Danh sách yêu cầu chức năng

| Mã | Yêu cầu chức năng | Thành phần đáp ứng | Tiêu chí kiểm chứng |
|:-:|---------|------|------|
| F1 | NHTW phát hành và thu hồi token đúng đồng tiền quản lý | Giao dịch `mint`, `burn` | NHTM hoặc NHTW nước khác gửi `mint` bị từ chối; tổng cung cập nhật chính xác |
| F2 | Chuyển tiền đa tiền tệ có mã lệnh `paymentId` chống ghi trùng | Giao dịch `transfer` | Gửi trùng `paymentId` bị từ chối; tra cứu được theo cặp `(from, paymentId)` |
| F3 | Hoán đổi ngoại tệ PvP nguyên tử có ký quỹ và thời hạn | `swap_offer`, `swap_accept`, `swap_cancel` | Bên nhận thiếu tiền thì không vế nào chuyển; huỷ lệnh hoàn đủ tiền ký quỹ |
| F4 | Quản trị liên minh bằng biểu quyết trên 2/3 (thành viên, đồng tiền, đóng băng, validator, node quan sát) | `gov_propose`, `gov_approve` | Dưới 3/4 phiếu chưa thực thi; thêm validator thứ 5 làm quorum tăng lên 4 |
| F5 | Tra cứu số dư, lịch sử, trạng thái giao dịch kèm bằng chứng Merkle | REST API, CLI, Web UI | Giao dịch đã chốt trả về số block và bằng chứng Merkle hợp lệ |
| F6 | Kiểm toán độc lập toàn bộ chuỗi từ block genesis | `/verify`, node quan sát | Sửa trực tiếp dữ liệu trong SQLite bị phát hiện đúng số block sai |
| F7 | Theo dõi trạng thái mạng và tiến trình bỏ phiếu thời gian thực | `/network`, `/consensus`, `/events`, `cli watch` | Hiển thị trực tiếp các bước prevote/precommit của từng validator |
| F8 | Ký giao dịch tại máy người dùng, không gửi khoá bí mật lên node | CLI, ví trong trình duyệt | Giao dịch ký bằng CLI hoặc WebCrypto được node xác minh hợp lệ |
| F9 | Khởi tạo mạng mới với khoá ngẫu nhiên và chạy từng node độc lập | Lệnh `testnet`, `main.ts`, Docker | Sinh đủ genesis, cấu hình, ví mã hoá và chạy đồng thời 5 node |

Table: Bảng 9. Danh sách yêu cầu phi chức năng

| Mã | Yêu cầu phi chức năng | Giải pháp thiết kế | Cách kiểm chứng |
|:-:|---------|------|------|
| N1 | An toàn đồng thuận: không phân nhánh khi số node lỗi ≤ f | Tendermint có khoá và bộ ký lưu trạng thái trên đĩa | Kiểm thử kịch bản phân nhánh và kiểm thử đột biến |
| N2 | Chốt tức thì: block đã chốt không bị đảo ngược | Yêu cầu bằng chứng trên 2/3 precommit hợp lệ | Kiểm thử thiếu phiếu, phiếu trùng, phiếu khác vòng |
| N3 | Chịu lỗi 1/4 validator kể cả khi node lỗi là leader | Đổi vòng, đổi leader và thời gian chờ tăng dần | Kiểm thử tắt leader và tắt tiến trình node thật |
| N4 | Bền vững dữ liệu khi tắt nguồn đột ngột | Lưu block, chỉ mục, sổ cái trong một giao dịch SQLite | Kiểm thử đóng/mở CSDL và khởi động lại node thật |
| N5 | Xác thực kênh truyền nội bộ giữa các node | Chữ ký Ed25519 trên mọi yêu cầu `/p2p/*` | Kiểm thử bản tin không ký, ký giả hoặc quá hạn → 401 |
| N6 | Bảo vệ tệp ví và khoá node | PBKDF2 600.000 vòng + AES-256-GCM; quyền tệp 0600 | Kiểm thử mã hoá/giải mã, sai mật khẩu, kiểm quyền tệp |
| N7 | Triển khai độc lập theo tiến trình hoặc container | Cấu hình rời, Dockerfile, Docker Compose | Chạy 5 tiến trình cục bộ và 5 container trạng thái healthy |
| N8 | Thời gian chốt giao dịch ở mức giây trên mạng cục bộ | Không tạo block rỗng, gom 300 ms, tối đa 200 tx/block | Đo độ trễ chốt và thông lượng (Mục 5.4) |
| N9 | Hạn chế lạm dụng API | Giới hạn 600 giao dịch/phút/IP và tuỳ chọn token Bearer | Kiểm thử thiếu token (401) và vượt ngưỡng tần suất (429) |

### 3.1.3. Sơ đồ ca sử dụng

![Hình 4. Sơ đồ ca sử dụng của hệ thống](images/use-case.png){width=15.5cm}

Hình 4 mô tả 6 tác nhân và 11 ca sử dụng bao phủ toàn bộ yêu cầu từ F1 đến F9. Trong đó, NHTW kế thừa các ca sử dụng thanh toán của NHTM và có thêm quyền phát hành/thu hồi token. Mọi thao tác ghi lên chuỗi từ phía ngân hàng hoặc hệ thống lõi đều bắt buộc đi qua bước ký giao dịch bằng ví cục bộ. Các node validator đảm nhận ba chức năng đặc thù của mạng liên minh là bỏ phiếu đồng thuận, đồng bộ block và biểu quyết quản trị. Node quan sát chỉ có quyền đọc, đồng bộ và kiểm toán chuỗi, còn người vận hành thực hiện các tác vụ cấu hình và vận hành hạ tầng mà không can thiệp vào giao dịch nghiệp vụ.

## 3.2. Kiến trúc tổng thể

### 3.2.1. Mô hình triển khai

Trong mạng mẫu gồm 4 quốc gia, mỗi NHTW triển khai một node validator riêng (`vn`, `th`, `sg`, `my`). NHTM của quốc gia nào kết nối với node của NHTW nước đó thông qua REST API để gửi giao dịch đã ký và tra cứu dữ liệu. Các validator liên kết ngang hàng với nhau qua kênh HTTP có ký xác thực. Ngoài ra, một đơn vị kiểm toán vận hành node quan sát (`auditor`) kết nối để tải block về lưu trữ và tự kiểm chứng mà không tham gia bỏ phiếu.

```mermaid
%% Hình 5. Mô hình triển khai của mạng mẫu 4 quốc gia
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
  classDef bank fill:#f2f2f2,stroke:#555555
  classDef val fill:#e6e6e6,stroke:#000000,stroke-width:2px
  class bvn,bth,bsg,bmy bank
  class nvn,nth,nsg,nmy val
```

### 3.2.2. Kiến trúc phần mềm phân tầng

Mã nguồn được tổ chức thành năm tầng với nguyên tắc tầng trên chỉ gọi tầng dưới (Hình 6). Cách tách lớp này giúp phần sổ cái kiểm thử được độc lập không cần mạng, đồng thời cho phép chạy cùng một bộ máy đồng thuận trên hai lớp truyền tải khác nhau: `HttpTransport` cho mạng thật và `LocalNetwork` mô phỏng trong bộ nhớ để giả lập mất gói tin khi kiểm thử.

```mermaid
%% Hình 6. Kiến trúc phân tầng của mã nguồn
flowchart TB
  subgraph UI["Tầng giao diện"]
    direction LR
    web["web/ — giao diện web và ví"] ~~~ cli["cli/ — công cụ dòng lệnh"]
  end
  subgraph NET["Tầng mạng và vận hành"]
    direction LR
    api["api"] ~~~ node["node"] ~~~ p2p["p2p · auth"] ~~~ cfg["config · main"]
  end
  subgraph CONS["Tầng đồng thuận"]
    direction LR
    eng["engine"] ~~~ prop["proposal · vote"] ~~~ sig["signer"] ~~~ vs["validatorSet"]
  end
  subgraph CORE["Tầng lõi chuỗi"]
    direction LR
    bc["blockchain"] ~~~ blk["block"] ~~~ st["storage"] ~~~ mk["merkle · hash"]
  end
  subgraph LED["Tầng sổ cái"]
    direction LR
    ws["state"] ~~~ mp["mempool"] ~~~ tx["transaction"] ~~~ ks["keys · keystore · amount"]
  end
  UI --> NET
  NET --> CONS
  CONS --> CORE
  CORE --> LED
```

Table: Bảng 10. Nhiệm vụ của từng mô-đun phần mềm

| Tầng | Mô-đun | Nhiệm vụ chính |
|----|----------|------------------|
| Sổ cái | `ledger/keys.ts`, `keystore.ts`, `amount.ts` | Khoá Ed25519, địa chỉ ví, mã hoá tệp ví, tính toán số tiền nguyên bằng BigInt |
| Sổ cái | `ledger/transaction.ts` | Tạo giao dịch và kiểm tra lớp 1 (định dạng, `chainId`, mã băm, chữ ký) |
| Sổ cái | `ledger/state.ts` | Lưu trữ trạng thái sổ cái, thực thi 8 loại giao dịch, tính `stateRoot` |
| Sổ cái | `ledger/mempool.ts` | Hàng đợi giao dịch có trạng thái chờ, dọn giao dịch hết hạn hoặc mất hiệu lực |
| Lõi chuỗi | `core/hash.ts`, `merkle.ts`, `block.ts` | Chuẩn hoá JSON, SHA-256, cây Merkle, tạo và kiểm tra cấu trúc block |
| Lõi chuỗi | `core/blockchain.ts`, `storage.ts` | Kiểm tra 6 điều kiện block, chốt block, kiểm toán toàn chuỗi, lưu SQLite |
| Đồng thuận | `consensus/validatorSet.ts` | Tính quorum, ngưỡng `f`, chọn leader, băm tập validator |
| Đồng thuận | `consensus/vote.ts`, `proposal.ts`, `signer.ts` | Phiếu bầu, đề xuất, kiểm tra bằng chứng chốt, bộ ký chống ký đôi |
| Đồng thuận | `consensus/engine.ts` | Bộ máy đồng thuận Tendermint với 8 quy tắc, khoá block và bộ hẹn giờ |
| Mạng | `network/p2p.ts`, `auth.ts`, `local.ts` | Gửi/nhận bản tin HTTP có ký xác thực; mạng giả lập cho kiểm thử |
| Mạng | `network/node.ts`, `api.ts` | Lắp ráp các thành phần của node, đồng bộ chuỗi, REST API và SSE |
| Vận hành | `config/*`, `main.ts`, `demo.ts` | Đọc genesis, cấu hình node, lệnh sinh mạng mẫu, khởi động/dừng, demo |
| Giao diện | `cli/index.ts`, `web/*` | Công cụ dòng lệnh và giao diện web 9 trang có ví ký trực tiếp |

## 3.3. Thiết kế dữ liệu và lưu trữ

Toàn bộ cấu trúc dữ liệu dùng chung giữa các tầng được định nghĩa thống nhất trong tệp `src/types.ts`.

### 3.3.1. Cấu trúc block và liên kết chuỗi

Mỗi block gồm bốn thành phần chính: phần đầu (`header`), mã băm của header (`hash`), chữ ký của leader (`proposerSignature`), danh sách giao dịch (`transactions`) và danh sách phiếu precommit xác nhận (`commitVotes`). Chi tiết các trường của header được liệt kê ở Bảng 11.

Table: Bảng 11. Cấu trúc header của một block

| Trường | Kiểu dữ liệu | Ý nghĩa |
|----|:-:|---------|
| `chainId` | Chuỗi | Mã định danh mạng, ngăn trộn lẫn block giữa các mạng khác nhau |
| `height`, `round` | Số nguyên | Chiều cao của block trong chuỗi và vòng đồng thuận đã đề xuất block |
| `prevHash` | Hex 64 ký tự | Mã băm của block liền trước, tạo liên kết chuỗi |
| `timestamp` | Số nguyên (ms) | Thời điểm tạo block, phải lớn hơn block trước và không vượt đồng hồ người bầu quá 15 giây |
| `proposer` | Chuỗi | Mã validator đề xuất block (phải đúng leader của cặp height, round) |
| `txRoot` | Hex 64 ký tự | Gốc cây Merkle của danh sách giao dịch trong block |
| `stateRoot` | Hex 64 ký tự | Mã băm toàn bộ trạng thái sổ cái sau khi áp dụng block |
| `validatorsHash` | Hex 64 ký tự | Mã băm danh sách validator đang có hiệu lực |

Có hai điểm thiết kế cần lưu ý ở cấu trúc block:

- Mã băm `hash` chỉ được tính từ `header`, không bao gồm `commitVotes`. Lý do là các validator ký xác nhận lên chính mã băm của block; nếu đưa phiếu vào phần bị băm thì mỗi phiếu thêm vào sẽ làm đổi mã băm và làm hỏng chữ ký của các phiếu trước đó.
- Trường `stateRoot` được đặt trực tiếp trong header. Khi nhận đề xuất, mọi validator tự thực thi các giao dịch rồi đối chiếu `stateRoot`. Nếu leader cố tình khai sai số dư kết quả, `stateRoot` sẽ không khớp và block lập tức bị bầu `NIL`.

```mermaid
%% Hình 7. Cấu trúc liên kết của chuỗi block
flowchart LR
  G["Block 0 (genesis)<br/>dựng tất định từ genesis.json,<br/>giống nhau ở mọi node"]
  B1["Block 1<br/>prevHash = hash(Block 0)<br/>txRoot, stateRoot<br/>chữ ký leader<br/>≥ 3 phiếu precommit"]
  B2["Block 2<br/>prevHash = hash(Block 1)<br/>txRoot, stateRoot<br/>chữ ký leader<br/>≥ 3 phiếu precommit"]
  G --> B1 --> B2
```

Block 0 (genesis) được dựng hoàn toàn tất định từ tệp `genesis.json` chung, vì vậy mọi node đều tự tính ra cùng một mã băm khởi đầu mà không cần truyền block genesis qua mạng.

### 3.3.2. Giao dịch, phiếu bầu và đề xuất

Mọi giao dịch đều mang phần thân chuẩn gồm: `chainId`, `type` (một trong 8 loại), `from` (địa chỉ người gửi), `nonce`, `timestamp`, `payload` (nội dung riêng của từng loại giao dịch) và `publicKey`. Phần thân này được chuẩn hoá JSON để tính mã băm SHA-256 và ký bằng khoá bí mật Ed25519 của người gửi.

Để tránh sai số dấu phẩy động của kiểu `number` trong JavaScript (chỉ chính xác tới 2⁵³ và hay lệch khi tính số thập phân như `0.1 + 0.2`), mọi giá trị tiền tệ đều được biểu diễn bằng chuỗi số nguyên ở đơn vị nhỏ nhất (ví dụ 1 đồng với VND, 1 satang với THB) và tính toán bằng `BigInt`. Quy tắc chi tiết của từng loại giao dịch được trình bày tại Mục 3.5.1.

Cấu trúc của hai bản tin đồng thuận là phiếu bầu (`Vote`) và đề xuất (`Proposal`) được tóm tắt ở Bảng 12.

Table: Bảng 12. Cấu trúc phiếu bầu và đề xuất block

| Bản tin | Các trường dữ liệu | Ghi chú thiết kế |
|----|----|---------|
| Phiếu bầu (`Vote`) | `chainId`, `type` (`prevote`/`precommit`), `height`, `round`, `blockHash` (hoặc `NIL`), `validatorId`, `signature` | Không kèm khoá công khai trong phiếu; node nhận tự tra khoá công khai từ danh sách validator trên sổ cái để chống mạo danh |
| Đề xuất (`Proposal`) | `chainId`, `height`, `round`, `polRound`, `blockHash`, `proposer`, `signature`, `block` | `polRound = -1` khi đề xuất block mới; mang giá trị vòng có polka khi đề xuất lại block cũ |

### 3.3.3. Trạng thái sổ cái và lưu trữ SQLite

Trạng thái sổ cái (`WorldState`) quản lý tám tập dữ liệu: tài khoản (nonce và số dư theo từng đồng tiền), danh sách thành viên, danh sách đồng tiền, tập validator, tập node quan sát, các lệnh chào hoán đổi PvP đang mở (kèm tiền ký quỹ), các đề xuất quản trị đang chờ duyệt và chỉ mục `paymentId` theo từng người gửi. Mạng mẫu khởi tạo từ genesis gồm 4 validator (`vn`, `th`, `sg`, `my`), 1 node quan sát (`auditor`), 4 NHTW (`cb-vn`, `cb-th`, `cb-sg`, `cb-my` phát hành tương ứng VND, THB, SGD, MYR) và 4 NHTM (`bank-vn`, `bank-th`, `bank-sg`, `bank-my`).

Mỗi node lưu dữ liệu lâu dài vào một tệp SQLite (`data/chain.db`) bật chế độ WAL và `synchronous = FULL`. Cấu trúc năm bảng trong cơ sở dữ liệu được mô tả ở Bảng 13.

Table: Bảng 13. Các bảng dữ liệu trong cơ sở dữ liệu SQLite của mỗi node

| Tên bảng | Nội dung lưu trữ |
|----|---------|
| `meta` | Lưu `chainId` và mã băm genesis để phát hiện trường hợp khởi động nhầm thư mục dữ liệu của mạng khác |
| `blocks` | Chiều cao, mã băm và toàn bộ nội dung block dạng JSON |
| `txs` | Chỉ mục tra cứu nhanh theo mã băm giao dịch (trỏ tới chiều cao, vị trí và loại giao dịch) |
| `tx_parties` | Chỉ mục các địa chỉ liên quan đến giao dịch phục vụ truy vấn lịch sử tài khoản |
| `state` | Ảnh chụp toàn bộ trạng thái sổ cái sau block mới nhất |

Mỗi khi chốt block mới, việc ghi block, cập nhật các chỉ mục và lưu ảnh chụp sổ cái đều nằm trong một giao dịch SQLite duy nhất. Nhờ tính chất ACID, nếu node mất điện giữa chừng thì dữ liệu hoặc được ghi đầy đủ, hoặc giữ nguyên trạng thái của block trước đó. Khi khởi động lại, node đối chiếu mã băm genesis và kiểm tra `stateRoot` của ảnh chụp với block mới nhất; nếu phát hiện sai lệch, node dừng khởi động thay vì chạy trên dữ liệu hỏng.

## 3.4. Thiết kế cơ chế đồng thuận Tendermint

### 3.4.1. Chọn leader và máy trạng thái vòng đồng thuận

Tập validator hiện tại luôn được sắp xếp cố định theo mã định danh (`my`, `sg`, `th`, `vn`). Leader của chiều cao `h`, vòng `r` được xác định bằng công thức `validators[(h + r) mod N]`. Mọi node đều tự tính ra cùng một leader mà không cần trao đổi thông điệp. Quyền đề xuất xoay vòng đều đặn qua từng block và tự động chuyển sang validator kế tiếp nếu vòng hiện tại không chốt được.

```mermaid
%% Hình 8. Máy trạng thái của một vòng đồng thuận tại mỗi validator
stateDiagram-v2
  [*] --> Propose: Bắt đầu vòng r
  Propose --> Prevote: Nhận đề xuất hợp lệ → prevote block
  Propose --> Prevote: Đề xuất sai hoặc trái khoá → prevote NIL
  Propose --> Prevote: Hết giờ chờ đề xuất → prevote NIL
  Prevote --> Precommit: Đủ > 2/3 prevote cho block → khoá + precommit block
  Prevote --> Precommit: Đủ > 2/3 prevote NIL hoặc hết giờ → precommit NIL
  Precommit --> Commit: Đủ > 2/3 precommit cho block
  Precommit --> Propose: Hết giờ → chuyển vòng r+1, đổi leader
  Commit --> [*]: Lưu block, chuyển sang chiều cao kế tiếp
```

### 3.4.2. Tám quy tắc xử lý của bộ máy đồng thuận

Bộ máy đồng thuận trong `src/consensus/engine.ts` hoạt động theo cơ chế duyệt quy tắc lặp lại cho đến khi trạng thái ổn định (`applyRulesUntilStable`). Mỗi khi có đề xuất mới, phiếu bầu mới hoặc sự kiện hết giờ, bộ máy lần lượt kiểm tra tám quy tắc ở Bảng 14. Mỗi quy tắc được tách thành một hàm riêng và chỉ kích hoạt tối đa một lần trong một vòng.

Table: Bảng 14. Tám quy tắc xử lý của bộ máy đồng thuận

| STT | Hàm cài đặt | Điều kiện kích hoạt | Hành động thực hiện |
|:-:|-----------|------------|----------|
| 1 | `tryCommitBlock` | Có trên 2/3 precommit cho block B ở bất kỳ vòng nào và đã có nội dung B | Chốt block B kèm các phiếu đó, chuyển sang chiều cao kế tiếp |
| 2 | `trySkipRound` | Nhận phiếu của ít nhất f + 1 validator ở vòng `r' > r` | Nhảy ngay sang vòng `r'` |
| 3 | `tryPrevoteNewBlock` | Đang ở bước Propose, nhận đề xuất block mới (`polRound = -1`) | Prevote block nếu hợp lệ và (chưa khoá hoặc đang khoá chính block đó); ngược lại prevote NIL |
| 4 | `tryPrevoteReproposedBlock` | Đang ở bước Propose, nhận đề xuất lại có `polRound` và đã thấy đủ 2/3 prevote ở `polRound` | Prevote block nếu hợp lệ và (vòng khoá ≤ `polRound` hoặc đang khoá chính block đó); ngược lại prevote NIL |
| 5 | `armPrevoteTimer` | Đã nhận trên 2/3 prevote bất kỳ ở vòng hiện tại | Kích hoạt bộ đếm giờ chờ thêm phiếu prevote |
| 6 | `tryLockAndPrecommit` | Có trên 2/3 prevote cho block đang được đề xuất ở vòng này | Khoá block, lưu khoá xuống đĩa, cập nhật `validBlock` và gửi precommit |
| 7 | `tryPrecommitNil` | Có trên 2/3 prevote NIL ở vòng này | Gửi phiếu precommit NIL |
| 8 | `armPrecommitTimer` | Đã nhận trên 2/3 precommit bất kỳ ở vòng hiện tại | Kích hoạt bộ đếm giờ chờ thêm precommit; hết giờ sẽ chuyển vòng mới |

Ngoài tám quy tắc trên, bộ máy áp dụng ba cơ chế hỗ trợ vận hành thực tế: giữ các bản tin thuộc chiều cao cao hơn vào bộ đệm để xử lý ngay khi đồng bộ kịp; phát lại đề xuất và phiếu bầu của chính mình mỗi 2 giây để bù cho gói tin rơi; và không tạo block rỗng khi mempool không có giao dịch chờ để tránh phình chuỗi vô ích.

### 3.4.3. Kịch bản chống phân nhánh, chống ký đôi và tham số

Hình 9 minh hoạ luồng thông điệp thực tế trong tình huống mạng làm rơi phiếu `precommit` của `sg` ở vòng 0 (kịch bản này cũng được nhóm dựng thành ca kiểm thử tự động CS-10). Do `th` và `vn` đã khoá vào block X ở vòng 0, khi chuyển sang vòng 1, leader mới là `th` bắt buộc đề xuất lại X kèm `polRound = 0`, đảm bảo tất cả các node đều thống nhất chốt đúng block X ở chiều cao 1.

```mermaid
%% Hình 9. Kịch bản ngăn phân nhánh nhờ cơ chế khoá và đề xuất lại
sequenceDiagram
  participant SG as sg (leader vòng 0)
  participant TH as th (leader vòng 1)
  participant VN as vn
  participant MY as my
  SG->>TH: Đề xuất X (vòng 0)
  SG->>VN: Đề xuất X (vòng 0)
  Note over MY: Không nhận được đề xuất → prevote NIL
  Note over SG,VN: sg, th, vn prevote X → đủ 3 phiếu → khoá X và precommit X
  Note over SG: Nhận precommit của th, vn → đủ 3 phiếu → chốt X
  Note over TH,MY: Precommit của sg bị mất → chỉ thấy X, X, NIL → hết giờ, sang vòng 1
  Note over TH: Đang khoá X → đề xuất lại X (polRound = 0)
  TH->>VN: Đề xuất lại X (vòng 1)
  TH->>MY: Đề xuất lại X (vòng 1)
  Note over TH,MY: th, vn, my prevote X → precommit X → chốt X
  Note over SG,MY: Cả 4 node đều chốt cùng block X ở chiều cao 1
```

Để ngăn tình trạng một validator trung thực vô tình ký hai phiếu mâu thuẫn sau khi tắt bật lại đột ngột, mỗi validator duy trì hai tệp trạng thái riêng (tham khảo thiết kế từ CometBFT \[8\]):

- **Bộ ký chống ký đôi (`data/signer-state.json`):** Mọi thao tác ký đồng thuận đều đi qua lớp `PrivValidator` (`src/consensus/signer.ts`). Trước khi gửi chữ ký ra mạng, bộ ký ghi bộ ba `(height, round, step)` cùng dữ liệu đã ký xuống đĩa theo quy trình an toàn (ghi tệp tạm, gọi `fsync`, sau đó đổi tên tệp). Nếu nhận yêu cầu ký lại đúng dữ liệu cũ thì trả về chữ ký cũ; nếu ký lùi bước hoặc ký nội dung khác ở cùng vị trí thì từ chối ngay lập tức.
- **Nhật ký khoá (`data/consensus-lock.json`):** Lưu lại `lockedRound`, `lockedBlock`, `validRound` và `validBlock` mỗi khi có thay đổi để khôi phục đúng cam kết khoá sau sự cố.

Các tham số thời gian mặc định của bộ máy đồng thuận được liệt kê ở Bảng 15.

Table: Bảng 15. Các tham số thời gian mặc định của đồng thuận

| Tham số | Giá trị mặc định | Ý nghĩa |
|----|:-:|---------|
| `timeoutProposeMs` | 3.000 ms | Thời gian chờ đề xuất từ leader trước khi bầu NIL |
| `timeoutPrevoteMs` / `timeoutPrecommitMs` | 1.000 ms / 1.000 ms | Thời gian chờ thêm phiếu khi đã có 2/3 phiếu nhưng chưa hội tụ |
| `timeoutDeltaMs` | 500 ms | Thời gian cộng thêm vào các mức chờ sau mỗi lần tăng vòng |
| `proposeDelayMs` | 300 ms | Thời gian leader chờ gom thêm giao dịch trước khi dựng block |
| `commitDelayMs` | 300 ms | Khoảng nghỉ giữa hai chiều cao liên tiếp |
| `rebroadcastMs` | 2.000 ms | Chu kỳ phát lại đề xuất và phiếu bầu hiện tại |
| `maxClockDriftMs` | 15.000 ms | Mức lệch đồng hồ tối đa cho phép đối với timestamp của block |
| `maxTxPerBlock` (trong genesis) | 200 | Số giao dịch tối đa trong một block |

## 3.5. Thiết kế sổ cái nghiệp vụ và các dịch vụ của node

### 3.5.1. Hai lớp kiểm tra và quy tắc tám loại giao dịch

Mỗi giao dịch trước khi làm thay đổi sổ cái đều phải đi qua hai lớp kiểm tra nối tiếp:

- **Lớp 1 (kiểm tra tự thân — `ledger/transaction.ts`):** Không cần đọc sổ cái, chỉ kiểm tra định dạng trường dữ liệu, `chainId`, tính khớp của mã băm, tính hợp lệ của chữ ký Ed25519 và đối chiếu địa chỉ người gửi với khoá công khai.
- **Lớp 2 (kiểm tra theo sổ cái — `ledger/state.ts`):** Kiểm tra `nonce` khớp đúng số thứ tự kế tiếp của tài khoản và áp dụng các ràng buộc nghiệp vụ của từng loại giao dịch trong Bảng 16.

Table: Bảng 16. Quy tắc nghiệp vụ của tám loại giao dịch

| Loại giao dịch | Người gửi hợp lệ | Dữ liệu chính (`payload`) | Điều kiện kiểm tra và tác động lên sổ cái |
|----------------|------------------|---------------------------|-------------------------------------------|
| `mint` | Bên phát hành của đồng tiền | `to`, `currency`, `amount`, `reference` | Hai bên là thành viên chưa bị đóng băng; cộng số dư cho người nhận và tăng tổng cung |
| `burn` | Bên phát hành của đồng tiền | `currency`, `amount`, `reference` | Không bị đóng băng và đủ số dư; trừ số dư và giảm tổng cung |
| `transfer` | Thành viên đang hoạt động | `to`, `currency`, `amount`, `paymentId`, `reference` | Người nhận là thành viên hoạt động, khác người gửi; đồng tiền tồn tại; `paymentId` chưa dùng; đủ số dư → trừ người gửi, cộng người nhận, ghi chỉ mục `paymentId` |
| `swap_offer` | Thành viên đang hoạt động | `counterparty`, `give`, `receive`, `expiresAt` | Hai đồng tiền khác nhau, đối tác hợp lệ, hạn ở tương lai, đủ tiền vế trả → chuyển tiền vế trả vào ký quỹ, tạo lệnh chào có mã bằng mã giao dịch |
| `swap_accept` | Đúng đối tác được chỉ định | `offerId` | Lệnh chào còn mở, chưa hết hạn, hai bên không bị đóng băng, đối tác đủ tiền vế đối ứng → chuyển đồng thời cả hai vế và đóng lệnh chào |
| `swap_cancel` | Bên chào hoặc đối tác | `offerId` | Lệnh còn mở, người gửi không bị đóng băng (cho phép huỷ kể cả khi đã quá hạn) → hoàn tiền ký quỹ cho bên chào và đóng lệnh |
| `gov_propose` | Validator hiện tại | `action` (1 trong 7 hành động) | Hành động hợp lệ với trạng thái hiện tại → tạo đề xuất với phiếu đồng ý đầu tiên |
| `gov_approve` | Validator hiện tại | `proposalId` | Chưa phê duyệt đề xuất này → thêm phiếu; nếu đạt quorum thì kiểm tra lại hành động và thực thi ngay trong block |

Việc thực thi giao dịch tuân thủ nguyên tắc "tất cả hoặc không" ở cả hai cấp: trong mỗi giao dịch, sổ cái kiểm tra đủ toàn bộ điều kiện trước khi ghi bất kỳ thay đổi nào; còn ở cấp block, toàn bộ giao dịch được chạy thử trên một bản sao trạng thái (`clone()`), chỉ khi tất cả thành công và khớp `stateRoot` thì bản sao mới thay thế sổ cái thật.

### 3.5.2. Quy trình hoán đổi PvP và quản trị liên minh

Hình 10 mô tả trình tự thực hiện một giao dịch hoán đổi VND lấy THB theo cơ chế PvP. Lưu ý rằng lệnh `swap_cancel` cố ý không chặn theo thời hạn hết hạn, nhằm đảm bảo bên chào luôn rút lại được tiền ký quỹ nếu đối tác không chấp nhận kịp thời gian.

```mermaid
%% Hình 10. Trình tự hoán đổi ngoại tệ PvP hai vế đồng thời
sequenceDiagram
  autonumber
  participant A as NHTM Việt Nam
  participant C as Chuỗi (4 validator)
  participant B as NHTM Thái Lan
  A->>C: swap_offer: trả 1 tỷ VND, nhận 1.300.000 THB, hạn 10 phút
  Note over C: Kiểm tra số dư và ký quỹ 1 tỷ VND của A
  A-->>B: Gửi mã lệnh chào cho đối tác
  B->>C: swap_accept (mã lệnh)
  alt B đủ THB và lệnh còn hạn
    Note over C: Trong cùng 1 giao dịch: VND ký quỹ → B, THB của B → A
  else B thiếu THB hoặc lệnh quá hạn
    Note over C: Từ chối giao dịch — không vế nào chuyển, VND giữ nguyên ký quỹ
    A->>C: swap_cancel
    Note over C: Hoàn trả 1 tỷ VND cho A
  end
```

Đối với quản trị liên minh, mọi thay đổi cấu hình mạng đều được ghi nhận minh bạch trên chuỗi qua bảy hành động: `add_member`, `set_frozen`, `add_currency`, `add_validator`, `remove_validator`, `add_observer` và `remove_observer`. Khi một đề xuất thu đủ số phiếu của các validator đang hoạt động đạt mức quorum (ví dụ 3/4 ở Hình 11), hệ thống bắt buộc kiểm tra lại tính hợp lệ của hành động so với trạng thái tại thời điểm chốt (tránh xung đột với các đề xuất khác vừa thực thi trước đó) rồi mới áp dụng. Nếu hành động làm thay đổi tập validator, `validatorsHash` và mức quorum mới sẽ tự động có hiệu lực kể từ block kế tiếp.

```mermaid
%% Hình 11. Quy trình biểu quyết quản trị đóng băng một tài khoản
sequenceDiagram
  participant V as vn
  participant T as th
  participant S as sg
  participant C as Sổ cái
  V->>C: gov_propose: đóng băng bank-th
  Note over C: Lưu đề xuất — 1/4 phiếu (cần 3)
  T->>C: gov_approve
  Note over C: Cập nhật — 2/4 phiếu (cần 3)
  S->>C: gov_approve
  Note over C: Đủ 3/4 phiếu → kiểm tra lại → đóng băng bank-th
```

### 3.5.3. Hàng đợi giao dịch (mempool), mạng P2P và đồng bộ

**Hàng đợi mempool (`ledger/mempool.ts`):** Thay vì chỉ lưu một danh sách chờ đơn giản, mempool duy trì một *trạng thái chờ* là bản sao sổ cái đã áp dụng thử toàn bộ giao dịch đang đợi. Giao dịch mới chỉ được tiếp nhận nếu hợp lệ trên trạng thái chờ đó, đảm bảo chuỗi `nonce` luôn liền mạch và không chi vượt số dư khi gửi nhiều lệnh liên tiếp. Leader lấy giao dịch theo đúng thứ tự đến (`FIFO`). Sau mỗi lần chốt block, mempool loại bỏ các giao dịch đã vào block, dựng lại trạng thái chờ và ghi lại lý do loại đối với các giao dịch không còn hợp lệ. Hàng đợi giới hạn tối đa 5.000 giao dịch, 200 giao dịch mỗi người gửi và thời gian tồn tại tối đa 10 phút.

**Mạng ngang hàng P2P (`network/p2p.ts`, `auth.ts`):** Các node trao đổi ba loại bản tin `proposal`, `vote` và `tx` thông qua điểm cuối `POST /p2p/message`. Đề xuất và phiếu bầu được phát song song để giảm độ trễ đồng thuận, trong khi giao dịch được truyền qua một hàng đợi tuần tự riêng cho từng peer nhằm giữ đúng thứ tự nonce khi tới máy nhận. Mọi yêu cầu `/p2p/*` phải kèm mã node, thời điểm gửi và chữ ký Ed25519 phủ phương thức, đường dẫn, thời điểm và mã băm nội dung. Yêu cầu ký sai, từ node lạ hoặc lệch thời gian quá 60 giây đều bị trả mã lỗi 401.

**Cơ chế đồng bộ (`network/node.ts`):** Định kỳ mỗi 3 giây (hoặc ngay khi nhận bản tin ở chiều cao lớn hơn), node hỏi trạng thái các peer và tải các block còn thiếu theo từng trang tối đa 100 block. Mọi block tải về đều phải đi qua chính hàm `commitBlock` với đầy đủ sáu điều kiện kiểm tra và bằng chứng trên 2/3 chữ ký precommit. Nhờ đó, node không cần đặt niềm tin vào peer; nếu gặp peer gửi block giả, node tự động bỏ qua và đồng bộ từ peer khác.

### 3.5.4. Kiểm toán toàn chuỗi, theo dõi thời gian thực và REST API

**Kiểm toán toàn chuỗi (`verifyChain`):** Khác với thao tác kiểm tra nhanh `stateRoot` lúc khởi động, chức năng kiểm toán (`GET /verify`) dựng lại trạng thái ban đầu từ tệp `genesis.json`, đọc từng trang 200 block từ SQLite và phát lại toàn bộ lịch sử giao dịch. Với từng block, hệ thống kiểm tra cấu trúc, mã băm, cây Merkle, liên kết `prevHash`, `validatorsHash` tại thời điểm đó, chữ ký leader, bằng chứng trên 2/3 precommit và đối chiếu `stateRoot` sau khi thực thi lại tất cả giao dịch. Nếu phát hiện sai lệch, hàm dừng ngay và báo chính xác số block đầu tiên bị hỏng kèm nguyên nhân. Do thao tác phát lại tốn tài nguyên CPU khi chuỗi dài, kiểm toán được khuyến nghị chạy trên node quan sát để không ảnh hưởng độ trễ bỏ phiếu của validator.

**Theo dõi thời gian thực:** Hệ thống kết hợp hai cơ chế chỉ đọc là lấy trạng thái định kỳ qua HTTP (`/network`, `/consensus`) và đẩy sự kiện một chiều qua Server-Sent Events (`GET /events`) mỗi khi có block mới chốt. SSE được chọn thay cho WebSocket vì dữ liệu chỉ đi một chiều từ node sang trình duyệt, hoạt động trực tiếp trên HTTP chuẩn và tự động kết nối lại khi đứt mạng.

**REST API:** Các nhóm đường dẫn chính phục vụ hệ thống lõi ngân hàng, CLI và giao diện web được tổng hợp ở Bảng 17.

Table: Bảng 17. Các nhóm đường dẫn chính của REST API

| Đường dẫn | Chức năng |
|------------|--------------------|
| `POST /tx` | Tiếp nhận giao dịch đã ký (giới hạn 600 giao dịch/phút mỗi IP) |
| `GET /txs/:hash` | Kiểm tra trạng thái giao dịch: đã chốt (kèm bằng chứng Merkle), đang chờ hoặc bị loại |
| `GET /payments/:from/:paymentId` | Tra cứu lệnh thanh toán theo mã nghiệp vụ |
| `GET /accounts/:address` | Xem số dư các đồng tiền, nonce đã chốt và `nextNonce` kế tiếp |
| `GET /members`, `/currencies`, `/offers`, `/proposals`, `/validators` | Truy vấn danh sách thành viên, đồng tiền, lệnh chào PvP, đề xuất quản trị và validator |
| `GET /blocks`, `/blocks/:height`, `/txs?address=` | Duyệt block, xem chi tiết block kèm chữ ký chốt và lịch sử theo địa chỉ |
| `GET /status`, `/network`, `/consensus`, `/mempool` | Xem trạng thái node, toàn mạng, vòng bỏ phiếu hiện tại và hàng đợi |
| `GET /events` | Luồng sự kiện SSE thông báo block mới theo thời gian thực |
| `GET /verify`, `GET /health` | Chạy kiểm toán toàn chuỗi; kiểm tra sức khoẻ container Docker |
| `/p2p/message`, `/p2p/status`, `/p2p/blocks` | Kênh trao đổi nội bộ giữa các node, bắt buộc xác thực chữ ký |
| `/ui/` | Phục vụ giao diện web |

Hệ thống hỗ trợ bật xác thực bằng Bearer token (`api.tokens`) cho API người dùng. Riêng đường dẫn mô phỏng tấn công sửa dữ liệu `POST /demo/tamper/:height` chỉ được kích hoạt khi cấu hình `api.enableDemo` được bật.

## 3.6. Luồng xử lý chính và phân tích an toàn

### 3.6.1. Hành trình của một lệnh thanh toán

Hình 12 tóm tắt hành trình khép kín của một giao dịch chuyển tiền từ lúc hệ thống lõi ngân hàng tạo lệnh đến khi được chốt trên toàn mạng.

```mermaid
%% Hình 12. Hành trình của một lệnh chuyển tiền từ hệ thống lõi tới khi chốt block
sequenceDiagram
  autonumber
  participant K as Hệ thống lõi NHTM
  participant N as Node vn
  participant P as Các validator khác
  K->>N: GET /accounts → lấy nonce kế tiếp
  Note over K: Ký giao dịch tại máy người dùng bằng khoá bí mật
  K->>N: POST /tx
  Note over N: Kiểm tra lớp 1 & lớp 2 → đưa vào mempool
  N->>P: Lan truyền giao dịch qua hàng đợi giữ thứ tự
  Note over N,P: Leader đề xuất block → prevote → precommit → đủ 3/4 → chốt
  Note over N,P: Ghi block, chỉ mục và sổ cái vào SQLite trong 1 giao dịch
  K->>N: GET /txs/:hash
  N-->>K: Trả về trạng thái đã chốt kèm bằng chứng Merkle
```

Theo trình tự mã nguồn, giao dịch đi qua tám chặng: (1) CLI hoặc ví web giải mã khoá và ký tại máy người dùng; (2) `network/api.ts` tiếp nhận qua `POST /tx`; (3) `ledger/mempool.ts` kiểm tra hai lớp; (4) `network/p2p.ts` lan truyền cho các peer; (5) `consensus/engine.ts` ở node leader đóng gói và đề xuất block; (6) các validator tự kiểm tra và bỏ phiếu hai vòng; (7) `core/blockchain.ts` kiểm tra sáu điều kiện, xác minh bằng chứng đồng thuận và ghi SQLite; (8) `ledger/state.ts` cập nhật số dư và chỉ mục `paymentId`.

### 3.6.2. Phân tích các tình huống sự cố và an toàn

Bảng 18 tổng hợp các kịch bản rủi ro phổ biến về bảo mật, gian lận và sự cố vận hành cùng cơ chế phòng vệ tương ứng trong thiết kế.

Table: Bảng 18. Các tình huống sự cố, tấn công và cơ chế xử lý

| Tình huống | Cơ chế phát hiện và ngăn chặn | Vị trí cài đặt |
|-------------|------------------|-----------|
| Giả mạo giao dịch của ngân hàng khác | Chữ ký Ed25519; khoá công khai phải khớp địa chỉ gửi | `ledger/transaction.ts` |
| NHTM tự ý phát hành tiền | Chỉ bên phát hành đăng ký của đồng tiền mới được gọi `mint` | `ledger/state.ts` |
| Phát lại giao dịch cũ hoặc gửi trùng lệnh | `nonce` tăng dần; chỉ mục `paymentId` không cho dùng lặp | `ledger/state.ts` |
| Dùng chữ ký mạng thử nghiệm sang mạng khác | Đưa `chainId` vào mọi chuỗi dữ liệu ký | `ledger/`, `consensus/` |
| Đối tác PvP không giao tiền đối ứng | Ký quỹ trước khi chào; chuyển cả hai vế trong cùng một giao dịch | `ledger/state.ts` |
| Leader khai sai số dư hoặc giả mạo block | Validator tự chạy lại block so `stateRoot`; kiểm đúng leader và chữ ký | `core/blockchain.ts` |
| Mạng trễ gây chốt hai block khác nhau | Cơ chế khoá block và đề xuất lại của Tendermint | `consensus/engine.ts` |
| Validator vô tình ký đôi sau khi khởi động lại | `PrivValidator` ghi đĩa bằng `fsync` trước khi ký; lưu nhật ký khoá | `consensus/signer.ts` |
| Người ngoài giả mạo node hoặc phiếu bầu | Xác thực chữ ký HTTP trên `/p2p/*` (lệch ≤ 60s); tra khoá validator từ sổ cái | `network/auth.ts`, `vote.ts` |
| Peer gian lận gửi block giả khi đồng bộ | Block đồng bộ vẫn phải qua đủ 6 cửa kiểm tra và ≥ 2/3 precommit | `core/blockchain.ts` |
| Kẻ xấu sửa trực tiếp tệp SQLite trên đĩa | So `stateRoot` khi khởi động; chức năng kiểm toán phát lại toàn chuỗi | `core/blockchain.ts` |
| Lộ tệp ví hoặc gửi giao dịch ồ ạt gây nghẽn | Mã hoá PBKDF2 600.000 vòng + AES-256-GCM; giới hạn IP và kích thước mempool | `keystore.ts`, `api.ts` |
| Leader hỏng hoặc 2/4 validator cùng hỏng | Hết giờ tự đổi leader (1 node hỏng); dừng an toàn không ghi sai (2 node hỏng) | `consensus/engine.ts` |

# CHƯƠNG 4. XÂY DỰNG VÀ TRIỂN KHAI HỆ THỐNG

## 4.1. Môi trường phát triển và tổ chức mã nguồn

Hệ thống được phát triển trên môi trường Windows 11 và Linux với Node.js (phiên bản 22 trở lên), Visual Studio Code, Git và npm. Toàn bộ mã nguồn viết bằng TypeScript với chế độ kiểm tra kiểu chặt (`strict`) và luôn chạy `npm run typecheck` cùng bộ kiểm thử trước mỗi lần tích hợp mã. Cấu trúc thư mục và quy mô mã nguồn được thống kê trong Bảng 19.

Table: Bảng 19. Cấu trúc thư mục mã nguồn và quy mô

| Thư mục / tệp | Chức năng | Số dòng |
|----|---------|:-:|
| `src/types.ts` | Định nghĩa các kiểu dữ liệu chung (giao dịch, block, phiếu, đề xuất, genesis) | 321 |
| `src/core/` | `hash`, `merkle`, `block`, `blockchain`, `storage` | 805 |
| `src/ledger/` | `keys`, `amount`, `keystore`, `transaction`, `state`, `mempool` | 1.636 |
| `src/consensus/` | `validatorSet`, `vote`, `proposal`, `signer`, `engine` | 1.264 |
| `src/network/` | `auth`, `p2p`, `local`, `node`, `api` | 851 |
| `src/config/` | `genesis`, `config`, `testnet` | 423 |
| `src/cli/index.ts` | Công cụ dòng lệnh giao tiếp với node và ví | 1.006 |
| `src/main.ts`, `src/demo.ts` | Điểm khởi chạy một node thật; chương trình demo 4 node trong một tiến trình | 335 |
| `web/` | Giao diện web gồm `index.html`, `app.js`, `style.css` | 1.628 |
| `tests/` | 66 ca kiểm thử tự động chia trong 5 tệp | 1.052 |
| `report/`, `scripts/`, `Dockerfile` | Nguồn báo cáo Markdown, script vận hành, kịch bản đóng gói Docker | — |

Đầu mỗi tệp mã nguồn đều có phần chú thích nêu rõ vai trò của tệp, phụ thuộc gọi vào/gọi ra và thành viên phụ trách để thuận tiện khi bảo trì và đọc hiểu theo nhóm.

## 4.2. Cài đặt các thành phần cốt lõi

Phần này trình bày một số đoạn mã trọng tâm (có rút gọn chi tiết xử lý chuỗi lỗi cho ngắn gọn) minh hoạ cách hiện thực các thiết kế ở Chương 3.

### 4.2.1. Sáu điều kiện chấp nhận block

Hàm kiểm tra block trong `src/core/blockchain.ts` được dùng chung cho cả quá trình bỏ phiếu và đồng bộ từ peer. Năm điều kiện đầu xác minh nội dung block, còn điều kiện thứ sáu trong `commitBlock` xác minh bằng chứng đồng thuận.

```ts
// 1. Tự nhất quán: cấu trúc, mã băm, txRoot, không trùng giao dịch
const structural = validateBlockStructure(block, this.chainId);
if (structural) return { error: structural };
// 2. Đúng vị trí nối tiếp trong chuỗi
if (h.height !== this.nextHeight) return { error: 'Sai chiều cao' };
if (h.prevHash !== this.latestHash) return { error: 'prevHash không khớp' };
// 3. Thời gian tăng dần
if (h.timestamp <= this.latest.header.timestamp) return { error: 'Timestamp không tăng' };
// 4. Đúng tập validator, đúng leader và chữ ký leader hợp lệ
if (h.validatorsHash !== this.vset.hash()) return { error: 'validatorsHash không khớp' };
if (!this.vset.isLeader(h.proposer, h.height, h.round)) return { error: 'không phải leader' };
if (!verifyBlockSignature(block, proposer.publicKey)) return { error: 'Chữ ký không hợp lệ' };
// 5. Thực thi thử trên bản sao sổ cái và đối chiếu stateRoot
const exec = executeBlock(block, this.state);
if (exec.state.stateRoot() !== h.stateRoot) return { error: 'stateRoot không khớp' };
// 6. (Trong commitBlock) Đủ quorum precommit hợp lệ, cùng vòng, không trùng validator
const proofErr = verifyCommitProof(
  block.commitVotes, block.hash, h.height, this.vset, this.chainId);
```

### 4.2.2. Bảng quy tắc đồng thuận và cơ chế khoá

Hàm `applyRules` trong `src/consensus/engine.ts` triển khai trực tiếp tám quy tắc của Bảng 14. Khi một quy tắc được kích hoạt, hàm trả về `true` để vòng lặp ngoài duyệt lại từ quy tắc đầu tiên cho đến khi ổn định.

```ts
private applyRules(): boolean {
  if (this.tryCommitBlock()) return true;            // 1. Đủ 2/3 precommit → chốt block
  if (this.trySkipRound()) return true;              // 2. f+1 node ở vòng cao hơn → nhảy vòng
  if (this.tryPrevoteNewBlock()) return true;        // 3. Prevote block mới (tôn trọng khoá)
  if (this.tryPrevoteReproposedBlock()) return true; // 4. Prevote block đề xuất lại
  this.armPrevoteTimer();                            // 5. Bấm giờ chờ prevote
  if (this.tryLockAndPrecommit()) return true;       // 6. Đạt polka → khoá block + precommit
  if (this.tryPrecommitNil()) return true;           // 7. Đủ 2/3 NIL → precommit NIL
  this.armPrecommitTimer();                          // 8. Bấm giờ chờ precommit
  return false;
}
```

Ràng buộc khoá trong quy tắc 3 chỉ là một biểu thức gọn nhưng giữ vai trò quyết định đối với tính an toàn của chuỗi:

```ts
const lockAllowsVote =
  this.lockedRound === -1 || this.lockedBlock?.hash === proposal.blockHash;
```

Tại quy tắc 6, ngay khi đếm đủ quorum prevote cho block đang xét, validator cập nhật `lockedBlock`, `lockedRound`, `validBlock`, `validRound` và gọi `saveLock()` để lưu xuống đĩa trước khi phát phiếu precommit.

### 4.2.3. Áp dụng giao dịch và hoán đổi PvP

Hàm `applyTransaction` trong `src/ledger/state.ts` thực hiện tuần tự kiểm tra lớp 1, kiểm tra `nonce`, thực thi lớp 2 và chỉ tăng `nonce` khi giao dịch thành công:

```ts
applyTransaction(tx: Transaction, ctx: TxContext): string | null {
  // Lớp 1: định dạng, mã mạng, mã băm, chữ ký
  const invalid = validateTransaction(tx, this.chainId);
  if (invalid) return invalid;
  // Chống phát lại: nonce phải đúng số kế tiếp
  const nonce = this.getNonce(tx.from);
  if (tx.nonce !== nonce) return `Nonce sai: cần ${nonce}, nhận ${tx.nonce}`;
  // Lớp 2: kiểm tra và thực thi nghiệp vụ
  const rejectedReason = this.execute(tx, ctx);
  if (rejectedReason) return rejectedReason;
  // Thành công mới tăng nonce
  this.getOrCreateAccount(tx.from).nonce += 1;
  return null;
}
```

Trong hàm `applySwapAccept`, toàn bộ điều kiện được kiểm tra trước khi thực hiện bất kỳ thao tác cộng/trừ số dư nào. Vế của bên chào không bị trừ lại vì đã được chuyển vào ký quỹ từ lúc tạo `swap_offer`.

```ts
// Phần kiểm tra
if (!offer) return 'Lệnh chào không tồn tại hoặc đã đóng';
if (offer.counterparty !== tx.from) return 'Chỉ đối tác được chỉ định mới chấp nhận được';
if (ctx.time > offer.expiresAt) return 'Lệnh chào đã hết hạn';
if (isLess(balance, receive.amount)) return 'Số dư không đủ — không vế nào được chuyển';
// Phần ghi: chuyển đồng thời cả hai vế
this.debit(tx.from, receive.currency, receive.amount);
this.credit(offer.maker, receive.currency, receive.amount);
this.credit(tx.from, give.currency, give.amount);
this.offers.delete(offer.id);
```

### 4.2.4. Biểu quyết quản trị

Hàm `recordApproval` chỉ đếm phiếu của các validator đang có mặt trong tập hiện hành; khi đạt quorum, hệ thống kiểm tra lại điều kiện hành động một lần nữa trước khi thực thi:

```ts
let votes = 0;
for (const validator of this.validators) {
  if (proposal.approvals.includes(validator.id)) votes += 1;
}
if (votes < this.govQuorum()) {
  this.proposals.set(proposal.id, proposal);
  return null;
}
const error = this.checkGovAction(proposal.action);
if (error) return `Đủ phiếu nhưng không thực thi được: ${error}`;
this.proposals.delete(proposal.id);
this.executeGov(proposal.action);
return null;
```

### 4.2.5. Mempool hai lớp

Hàm `add` trong `src/ledger/mempool.ts` lọc sớm các giao dịch không hợp lệ bằng cách chạy thử trên trạng thái chờ (`this.pending`) trước khi cho vào hàng đợi:

```ts
if (this.queue.length >= this.opts.maxSize) return 'Hàng đợi đã đầy, thử lại sau';
const invalid = validateTransaction(tx, this.deps.chainId);
if (invalid) return invalid;
const waitingFromSender =
  this.queue.filter((waiting) => waiting.tx.from === tx.from).length;
if (waitingFromSender >= this.opts.maxPerSender) return 'Quá nhiều giao dịch chờ';
// Chạy thử trên trạng thái chờ (lớp 2)
const rejectedReason = this.pending.applyTransaction(tx, this.deps.nextContext());
if (rejectedReason) return rejectedReason;
this.queue.push({ tx: tx, addedAt: this.now() });
```

## 4.3. Cấu hình, dựng mạng và triển khai

Lệnh `npm run testnet` tự động sinh cấu hình cho một mạng mẫu mới trong thư mục `testnet/`. Toàn bộ cặp khoá đều được sinh ngẫu nhiên bằng nguồn ngẫu nhiên mật mã của hệ điều hành, và thư mục `testnet/` đã được loại khỏi Git qua `.gitignore` để tránh lộ khoá bí mật. Danh sách tệp sinh ra được nêu ở Bảng 20.

Table: Bảng 20. Các tệp cấu hình sinh ra bởi lệnh `npm run testnet`

| Tệp sinh ra | Nội dung | Phạm vi lưu trữ |
|--------------------------------|--------------------------------------|------------------------|
| `genesis.json` | Mã mạng, thời điểm khởi tạo, tham số, danh sách validator, node quan sát, thành viên, đồng tiền | Dùng chung giống hệt ở mọi node |
| `nodes/<id>/config.json` | Mã node, cổng lắng nghe, địa chỉ peer, tham số đồng thuận | Riêng từng node |
| `nodes/<id>/config.docker.json` | Cấu hình tương tự nhưng dùng tên dịch vụ trong mạng Docker | Riêng từng container |
| `nodes/<id>/node-key.json` | Khoá bí mật ký đồng thuận và P2P (quyền tệp 0600) | Chỉ lưu tại máy chủ node tương ứng |
| `wallets/<mã>.json` | Khoá bí mật của tổ chức đã mã hoá bằng mật khẩu | Chỉ lưu tại phía tổ chức sở hữu |
| `docker-compose.yml` | Khai báo 5 container kèm healthcheck | Phục vụ triển khai Docker |

Hệ thống hỗ trợ bốn chế độ chạy linh hoạt tuỳ theo mục đích thử nghiệm hoặc triển khai (Bảng 21). Khi nhận tín hiệu dừng (`SIGINT` hoặc `SIGTERM`), mỗi node thực hiện dừng bộ máy đồng thuận, đóng cổng HTTP rồi mới đóng tệp SQLite để tránh hỏng dữ liệu.

Table: Bảng 21. Các chế độ chạy và triển khai hệ thống

| Chế độ chạy | Câu lệnh | Mục đích sử dụng |
|----|------|------|
| Demo tích hợp | `npm run demo` | Chạy nhanh 8 màn minh hoạ trong một tiến trình duy nhất (~30 giây) |
| Mạng 5 tiến trình cục bộ | `npm run testnet` rồi `npm run start:all` | Chạy thật 4 validator (cổng 4001–4004) và 1 auditor (4005) trên cùng một máy |
| Docker Compose | `docker compose -f testnet/docker-compose.yml up -d --build` | Đóng gói mỗi node thành một container độc lập, tự khởi động lại khi lỗi |
| Nhiều máy độc lập | Chép `genesis.json` và thư mục node sang từng máy, cập nhật IP peer, chạy `npm run node -- config.json` | Triển khai phân tán giữa các máy chủ khác nhau |

## 4.4. Công cụ dòng lệnh (CLI) và giao diện web

**Công cụ dòng lệnh (`src/cli/index.ts`):** CLI cho phép quản trị mạng, gửi giao dịch và tra cứu trực tiếp từ terminal (Bảng 22). Khi gửi giao dịch, CLI tự giải mã tệp ví trên máy người dùng, hỏi `nextNonce` từ node, ký Ed25519 cục bộ rồi mới gửi giao dịch đã ký lên `POST /tx`, sau đó chờ xác nhận chốt block. Khoá bí mật không bao giờ rời khỏi máy người dùng.

Table: Bảng 22. Các nhóm lệnh chính của công cụ dòng lệnh (CLI)

| Nhóm lệnh | Các lệnh hỗ trợ |
|----|---------|
| Khởi tạo | `testnet`, `keygen` |
| Giao dịch | `mint`, `burn`, `transfer`, `swap-offer`, `swap-accept`, `swap-cancel`, `gov-propose`, `gov-approve` |
| Tra cứu & giám sát | `status`, `network`, `watch`, `consensus`, `verify`, `members`, `balances`, `currencies`, `offers`, `proposals`, `blocks`, `block`, `tx`, `payment`, `history` |
| Minh hoạ | `tamper` (mô phỏng sửa dữ liệu), `scenario` (chạy tự động chuỗi nghiệp vụ mẫu) |

**Giao diện web và ví trong trình duyệt (`web/`):** Mỗi node phục vụ giao diện web tại đường dẫn `/ui/` gồm chín trang: Tổng quan, Thành viên và số dư, Đồng tiền, Hoán đổi, Quản trị, Khối, Tra cứu, Ví và Kiểm toán. Trang Tổng quan (Hình 13) hiển thị trực tiếp trạng thái các node, vòng bỏ phiếu hiện tại (prevote/precommit của từng validator) và cập nhật tức thì khi có block mới qua SSE.

Trang Ví (Hình 14) cho phép người dùng tải tệp ví mã hoá ngay trên trình duyệt. Trình duyệt giải mã khoá bằng WebCrypto API (PBKDF2 + AES-GCM), chuẩn hoá JSON và ký Ed25519 tại chỗ dưới dạng khoá không trích xuất được (`extractable: false`), rồi chỉ gửi gói giao dịch đã ký lên node. Giao diện tự động hiển thị đúng chức năng theo vai trò của tệp ví (NHTM, NHTW hoặc validator). Trang Khối (Hình 15) hiển thị đầy đủ header, mã băm, chữ ký leader, danh sách chữ ký precommit và từng giao dịch trong block.

![Hình 13. Trang tổng quan trên giao diện web](images/ui-tong-quan.png)

![Hình 14. Trang ví: ký giao dịch trực tiếp trong trình duyệt](images/ui-vi.png)

![Hình 15. Trang khối: thông tin header, bằng chứng đồng thuận và giao dịch](images/ui-khoi.png)

## 4.5. Quy trình vận hành minh hoạ

Một chu trình vận hành tiêu biểu trên mạng thật 5 tiến trình đi qua các bước sau để kiểm tra trọn vẹn cả nghiệp vụ lẫn khả năng chịu lỗi:

1. **Khởi tạo mạng:** Chạy `npm run testnet -- --force` và `npm run start:all`; kiểm tra `npm run cli -- network` thấy đủ 5 node hoạt động ở chiều cao 0; mở `cli watch` và giao diện web tại `http://127.0.0.1:4001/ui/`.
2. **Phát hành token:** `cb-vn` phát hành 5 tỷ VND cho `bank-vn`, `cb-th` phát hành 10 triệu THB cho `bank-th`. Khi thử dùng ví `bank-vn` gửi lệnh `mint`, hệ thống từ chối vì không đúng quyền bên phát hành.
3. **Chuyển tiền và chống ghi trùng:** `bank-vn` chuyển 250 triệu VND cho `bank-th` với `paymentId` là `INV-001`. Gửi lặp lại đúng mã `INV-001` lần thứ hai sẽ bị từ chối ngay.
4. **Hoán đổi ngoại tệ PvP:** `bank-vn` tạo `swap-offer` đổi 1 tỷ VND lấy 1,3 triệu THB (số dư VND bị ký quỹ ngay); `bank-th` gửi `swap-accept` và cả hai vế được chuyển đồng thời. Khi thử một lệnh chào khác mà `bank-th` không đủ THB, `swap-accept` bị từ chối, không vế nào chuyển, và `bank-vn` huỷ lệnh để nhận lại tiền ký quỹ.
5. **Kiểm tra bằng chứng block và Merkle:** Tra cứu `cli block latest` xem các trường header và ≥ 3 chữ ký precommit; tra `cli tx <hash>` kiểm tra `proofValid: true` của bằng chứng Merkle.
6. **Chịu lỗi tắt leader và khôi phục:** Xác định leader của block kế tiếp qua `cli status` rồi tắt hẳn tiến trình node đó. Gửi thêm giao dịch chuyển tiền: mạng tự hết giờ đề xuất, đổi sang vòng 1 với leader mới và vẫn chốt block thành công với 3/4 chữ ký. Khi bật lại node đã tắt bằng `npm run start:all`, node nạp lại dữ liệu từ SQLite và tự đồng bộ block bị lỡ.
7. **Mô phỏng sửa trộm và kiểm toán:** Dùng `cli tamper 1` trên node quan sát (`auditor`) để thay đổi trực tiếp số tiền trong tệp SQLite. Chạy `cli verify` trên `auditor` báo chính xác lỗi ở Block #1, trong khi các validator khác vẫn hợp lệ.
8. **Quản trị liên minh:** `vn` gửi `gov-propose` đóng băng tài khoản `bank-th`; sau khi `th` và `sg` lần lượt gửi `gov-approve` đạt 3/4 phiếu, lệnh đóng băng có hiệu lực ngay và mọi giao dịch sau đó của `bank-th` đều bị từ chối.

# CHƯƠNG 5. KIỂM THỬ VÀ ĐÁNH GIÁ THỰC NGHIỆM

## 5.1. Chiến lược và kết quả kiểm thử tự động

Để kiểm chứng hệ thống ở nhiều mức độ khác nhau, bộ kiểm thử tự động được tổ chức thành ba lớp như trong Bảng 23. Đặc biệt, lớp mô phỏng mạng trong bộ nhớ cho phép lập trình chính xác những tình huống khó tái hiện trên mạng thật, chẳng hạn cố tình làm rơi toàn bộ phiếu precommit vòng 0 của một node cụ thể.

Table: Bảng 23. Ba lớp kiểm thử tự động của dự án

| Lớp kiểm thử | Phạm vi kiểm tra | Môi trường | Nhóm lỗi nhắm tới |
|----|----|----|----|
| Kiểm thử đơn vị | Sổ cái, cấu trúc dữ liệu, phiếu, đề xuất, bộ ký, điều kiện block, SQLite | Bộ nhớ hoặc tệp SQLite tạm | Sai luật nghiệp vụ, sai định dạng, lỗi chữ ký, mất dữ liệu khi đóng/mở |
| Kiểm thử mô phỏng mạng | Bộ máy đồng thuận 4 node | Mạng giả lập trong bộ nhớ, chủ động làm rơi bản tin, tắt/bật node | Phân nhánh, kẹt vòng đồng thuận, leader gian lận, sai thứ tự nonce |
| Kiểm thử tích hợp | Mạng HTTP thật 5 node có SQLite | Mở 5 cổng HTTP cục bộ thật | Lỗi xác thực P2P, REST API, đồng bộ sau khởi động lại, lệnh `testnet` |

Toàn bộ kiểm thử được chạy bằng `npm test` (Vitest) cùng bước kiểm tra kiểu `npm run typecheck`. Trên môi trường Windows 11, Node.js 26.14, bộ kiểm thử hoàn tất 5/5 tệp với 66/66 ca đạt trong 6,9 giây và không phát sinh lỗi kiểu tĩnh (riêng phép kiểm quyền tệp `0600` chỉ áp dụng trên Linux/macOS). Kết quả theo từng tệp được tổng hợp ở Bảng 24; danh mục chi tiết toàn bộ 66 ca kiểm thử nằm tại Phụ lục A.

Table: Bảng 24. Tổng hợp kết quả kiểm thử tự động

| Tệp kiểm thử | Thành viên phụ trách | Phạm vi chính | Số ca | Kết quả |
|-----------------------------|----------------------|-----------------------------|:-----:|:-----------:|
| `tests/consensus.test.ts` | Nguyễn Hồng Phúc | Phiếu, đề xuất, bộ ký, mô phỏng đồng thuận 4 node | 12 | Đạt 12/12 |
| `tests/core.test.ts` | Nguyễn Hồng Phúc | 6 điều kiện block, lưu trữ SQLite, kiểm toán | 12 | Đạt 12/12 |
| `tests/ledger.test.ts` | Nguyễn Hải Ninh | Giao dịch, nghiệp vụ, PvP, quản trị, mempool, ví | 30 | Đạt 30/30 |
| `tests/structures.test.ts` | Nguyễn Hữu Quân | Băm chuẩn hoá, cây Merkle, công thức validator | 4 | Đạt 4/4 |
| `tests/network.test.ts` | Trần Văn Hồng Quân | Mạng HTTP thật 5 node, xác thực P2P, API, testnet | 8 | Đạt 8/8 |
| **Tổng cộng** | | | **66** | **Đạt 66/66** |

## 5.2. Kiểm chứng cơ chế khoá bằng kiểm thử đột biến

Để đảm bảo ca kiểm thử phân nhánh (CS-10, tương ứng Hình 9) thực sự có khả năng phát hiện lỗi chứ không chỉ luôn trả về đạt, nhóm thực hiện kiểm thử đột biến (mutation testing): tạm thời vô hiệu hoá đoạn mã khoá trong `consensus/engine.ts` (không buộc leader đề xuất lại `validBlock` và bỏ qua kiểm tra khoá khi `prevote`) rồi chạy lại đúng ca kiểm thử đó. Kết quả ở Bảng 25 cho thấy khi tắt khoá, mạng lập tức sinh ra hai block khác nhau ở cùng chiều cao 1 và ca kiểm thử báo thất bại đúng như kỳ vọng.

Table: Bảng 25. Kết quả kiểm thử đột biến đối với cơ chế khoá

| Cấu hình mã nguồn | Kết quả chạy ca kiểm thử CS-10 | Nhận xét |
|----|----|---------|
| Mã thật (có cơ chế khoá) | Đạt — cả 4 node chốt cùng block X ở chiều cao 1; `th` đề xuất lại X ở vòng 1 | Cơ chế khoá ngăn chặn thành công tình huống phân nhánh |
| Tắt cơ chế khoá | Thất bại — `sg` chốt block `91cbed8a…`, trong khi `th`, `vn`, `my` chốt block `8d93d6ef…` ở chiều cao 1 | Xác nhận ca kiểm thử bắt đúng lỗi phân nhánh |

## 5.3. Thực nghiệm trên mạng nhiều tiến trình và Docker

Ngoài bộ kiểm thử tự động, nhóm triển khai và chạy thử nghiệm đầy đủ trên 5 tiến trình độc lập và 5 container Docker. Các kịch bản vận hành thực tế cùng kết quả quan sát được ghi nhận tại Bảng 26.

Table: Bảng 26. Các kịch bản chạy thực nghiệm và kết quả quan sát

| Kịch bản thực nghiệm | Kết quả quan sát |
|----|---------|
| Chạy `npm run cli -- scenario` (phát hành → chuyển 250 triệu VND → gửi trùng `paymentId` → PvP thành công → PvP thiếu tiền → huỷ lệnh → kiểm toán) | Mỗi giao dịch chốt sau 0,4–0,8 giây; lệnh trùng và PvP thiếu tiền bị từ chối với thông báo rõ ràng; huỷ hoàn đủ ký quỹ; kiểm toán báo hợp lệ |
| Tắt đột ngột tiến trình `th`, gửi giao dịch chuyển tiền mới | Mạng còn 3/4 validator vẫn chốt block trong khoảng 0,4 giây với 3 chữ ký |
| Khởi động lại tiến trình `th` | Node nạp lại dữ liệu từ SQLite ở chiều cao 10, tự tải block thiếu từ peer sau khi kiểm đủ chữ ký, cả 4 node khớp mã băm |
| Thao tác ví `bank-vn` trên trình duyệt (chuyển tiền và tạo lệnh chào PvP) | Giao dịch ký bằng WebCrypto trong trình duyệt được node chấp nhận và chốt trong 0,4–0,8 giây |
| Đóng gói và chạy `docker compose up` với dữ liệu đang có | 5 container khởi động đạt trạng thái `healthy`, đọc tiếp chuỗi ở chiều cao 13 và chốt được block mới |
| Dùng `tamper 1` sửa số tiền trong SQLite trên `auditor` rồi chạy `verify` | `auditor` phát hiện lỗi "Block #1: Hash giao dịch không khớp nội dung"; các validator khác vẫn hợp lệ |

## 5.4. Đánh giá hiệu năng sơ bộ

Nhóm thực hiện đo sơ bộ thông lượng trên một máy cá nhân chạy Linux với 5 tiến trình node giao tiếp qua `localhost`. Kịch bản đo gửi liên tiếp các giao dịch chuyển tiền từ hai tài khoản ngân hàng qua hai node khác nhau, ghi nhận tổng thời gian từ lúc gửi giao dịch đầu tiên đến khi giao dịch cuối cùng được chốt vào block.

Table: Bảng 27. Kết quả đo hiệu năng sơ bộ trên máy cục bộ

| Số lượng giao dịch | Thời gian gửi | Thời gian tới khi chốt hết | Số block tạo ra | Thông lượng ước tính |
|:-:|:-:|:-:|:-:|:-:|
| 200 | 0,53 giây | 1,21 giây | 2 | ≈ 165 giao dịch/giây |
| 380 | 0,82 giây | 1,92 giây | 3 | ≈ 198 giao dịch/giây |

Trong lần đo đầu tiên trước khi tối ưu, 200 giao dịch mất tới 7,2 giây để chốt. Khi kiểm tra nhật ký đồng thuận, nhóm phát hiện có vòng leader rơi vào trạng thái hàng đợi rỗng khiến các node khác phải chờ hết 3 giây mới đổi vòng. Nguyên nhân là việc phát tán giao dịch bằng nhiều yêu cầu HTTP song song khiến các gói tin đến peer bị đảo thứ tự `nonce` và bị từ chối. Sau khi chuyển sang hàng đợi gửi tuần tự riêng cho từng peer (Mục 3.5.3), hiện tượng hết giờ biến mất và tổng thời gian giảm xuống còn 1,21 giây.

Các con số ở Bảng 27 chỉ mang tính tham khảo trên môi trường nội bộ một máy. Hiện tốc độ bị chặn trên bởi nhịp gom block (`proposeDelayMs = 300 ms`, `commitDelayMs = 300 ms`, tối đa 200 giao dịch/block). Khi triển khai thực tế trên mạng diện rộng giữa nhiều quốc gia, độ trễ đường truyền sẽ làm thời gian chốt tăng lên, và độ phức tạp truyền tin O(N²) của các vòng phiếu cũng sẽ làm giảm thông lượng nếu tăng mạnh số lượng validator.

## 5.5. Một số lỗi kỹ thuật đã phát hiện và khắc phục

Trong quá trình phát triển từ bản mẫu ban đầu lên phiên bản hoàn thiện, nhóm đã phát hiện và xử lý nhiều vấn đề kỹ thuật quan trọng về đồng thuận, dữ liệu và bảo mật (Bảng 28).

Table: Bảng 28. Một số lỗi kỹ thuật đã phát hiện và khắc phục trong quá trình phát triển

| Vấn đề gặp phải ban đầu | Rủi ro / hậu quả | Giải pháp đã hoàn thiện |
|---------|---------|----------|
| Đồng thuận thiếu cơ chế khoá | Mạng bị trễ phiếu có thể chốt hai block khác nhau ở cùng chiều cao | Cài đặt đầy đủ cơ chế khoá và đề xuất lại theo Tendermint |
| Đề xuất block không có chữ ký | Không xác thực được bản tin có thật do leader gửi | Bắt buộc chữ ký Ed25519 của leader trên cả đề xuất và block |
| Mempool sắp xếp giao dịch theo phí | Có thể đẩy `nonce` sau lên trước `nonce` trước, gây lỗi block | Lưu trạng thái chờ (`pending state`) và lấy giao dịch theo thứ tự đến |
| Lan truyền giao dịch P2P song song | Gói tin đến peer sai thứ tự `nonce`, gây chậm chốt (7,2s cho 200 tx) | Dùng hàng đợi tuần tự riêng cho từng peer (giảm còn 1,21s) |
| Lưu số tiền bằng kiểu `number` | Phát sinh sai số làm tròn khi tính số thập phân hoặc số lớn | Lưu dạng chuỗi số nguyên ở đơn vị nhỏ nhất, tính bằng `BigInt` |
| Dữ liệu ký không chứa `chainId` | Chữ ký ở mạng này có thể bị phát lại trên mạng khác | Đưa `chainId` vào mọi cấu trúc dữ liệu ký |
| Kênh `/p2p` không xác thực | Node lạ có thể gửi phiếu hoặc đề xuất giả | Ký xác thực từng yêu cầu HTTP P2P và giới hạn lệch giờ 60 giây |
| Khoá sinh cố định từ mã nguồn | Bất kỳ ai đọc mã đều giả mạo được validator | Sinh khoá ngẫu nhiên theo mạng và mã hoá tệp ví bằng mật khẩu |
| Dữ liệu chỉ lưu trên RAM | Tắt node là mất toàn bộ lịch sử chuỗi | Lưu SQLite chế độ WAL theo giao dịch nguyên tử, kiểm `stateRoot` khi bật |
| Thời gian chờ đồng thuận cố định | Mạng chậm sẽ đổi vòng liên tục mà không kịp chốt | Tăng dần thời gian chờ sau mỗi vòng (`+500 ms/vòng`) |

## 5.6. Tổng hợp đánh giá hệ thống

Đối chiếu kết quả kiểm thử và chạy thực nghiệm với các mục tiêu đặt ra ở Chương 1, hệ thống đáp ứng tốt trên bốn phương diện chính:

- **Tính an toàn đồng thuận:** Không xảy ra phân nhánh trong toàn bộ các kịch bản kiểm thử kể cả khi làm rơi phiếu `precommit` (CS-09, CS-10); kiểm thử đột biến (Bảng 25) khẳng định cơ chế khoá hoạt động đúng vai trò.
- **Khả năng chịu lỗi:** Mạng 4 validator vẫn tiếp tục chốt block khi tắt một node bất kỳ bao gồm cả leader (CS-07, thực nghiệm tắt node `th`), và chủ động dừng an toàn thay vì ghi sai khi có 2/4 node dừng hoạt động (CS-08).
- **Tính đúng đắn nghiệp vụ:** Các ràng buộc phân quyền phát hành tiền, chống ghi trùng qua `paymentId`, nguyên tử hoá hai vế trong PvP, bảo toàn bất biến tổng cung và biểu quyết quản trị đều vượt qua 30 ca kiểm thử (`tests/ledger.test.ts`).
- **Tính khả thi khi triển khai:** Hệ thống chạy ổn định dưới dạng 5 tiến trình độc lập cũng như 5 container Docker, khôi phục đúng trạng thái sau khi khởi động lại, có giao diện web ký trực tiếp trong trình duyệt và đạt độ trễ chốt dưới 1 giây trên mạng cục bộ.

# CHƯƠNG 6. KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN

## 6.1. Kết quả đạt được

Nhóm đã hoàn thành việc thiết kế, cài đặt và kiểm thử một hệ thống blockchain liên minh bằng TypeScript đáp ứng yêu cầu đề tài về cơ chế voting đồng thuận. Các kết quả chính đạt được gồm:

- Cài đặt trọn vẹn bộ máy đồng thuận Tendermint với hai vòng bỏ phiếu, cơ chế khoá block, đề xuất lại, đổi vòng với thời gian chờ tăng dần và bộ ký chống ký đôi lưu trên đĩa.
- Xây dựng đầy đủ các thành phần lõi của blockchain gồm chuẩn hoá JSON, SHA-256, cây Merkle có bằng chứng kiểm chứng, chuỗi block có `stateRoot`, lưu trữ bền vững bằng SQLite và chức năng kiểm toán phát lại toàn chuỗi.
- Hiện thực sổ cái nghiệp vụ gắn với bài toán thanh toán liên ngân hàng đa tiền tệ: bảo chứng 1:1 theo từng NHTW, chuyển tiền chống ghi trùng qua `paymentId`, hoán đổi ngoại tệ PvP có ký quỹ và quản trị liên minh bằng biểu quyết trên 2/3.
- Hoàn thiện các công cụ vận hành gồm lệnh sinh mạng tự động, kênh P2P có xác thực, REST API, CLI, giao diện web 9 trang có ví ký bằng WebCrypto và cấu hình Docker Compose; đạt 66/66 ca kiểm thử tự động.

## 6.2. Hạn chế và rủi ro của hệ thống

Bên cạnh các kết quả đạt được, hệ thống vẫn còn khoảng cách nhất định so với một hạ tầng thanh toán tài chính thực tế:

- **Quyền riêng tư giao dịch:** Mọi thành viên trong mạng đều xem được số dư và giao dịch của nhau, điều khó chấp nhận trong môi trường ngân hàng thương mại thật.
- **Bảo mật tầng vận hành:** Kênh truyền HTTP giữa các node mới có chữ ký xác thực mà chưa mã hoá TLS; khoá node vẫn nằm trong tệp trên đĩa thay vì thiết bị bảo mật phần cứng (HSM); hành vi validator ký đôi mới dừng ở mức phát hiện và ghi nhật ký chứ chưa có cơ chế xử phạt tự động.
- **Khả năng mở rộng và hiệu lực quản trị:** Độ phức tạp truyền thông của đồng thuận BFT là O(N²) nên phù hợp với liên minh vài chục tổ chức nhưng không mở rộng lên hàng nghìn node. Ngoài ra, việc thay đổi tập validator hiện có hiệu lực ngay ở block kế tiếp thay vì có độ trễ giúp node mới kịp đồng bộ.
- **Nghiệp vụ và phạm vi đo đạc:** Hệ thống chưa tích hợp chuẩn điện thanh toán quốc tế ISO 20022, chưa có cơ chế bù trừ thanh khoản, tỷ giá hoán đổi hoàn toàn thoả thuận ngoài chuỗi, và hiệu năng mới được đo trên mạng cục bộ một máy.

Một số rủi ro chính khi đưa mô hình này ra vận hành và hướng kiểm soát được tóm tắt trong Bảng 29.

Table: Bảng 29. Các rủi ro khi triển khai và hướng giảm thiểu

| Rủi ro | Mức độ ảnh hưởng | Biện pháp giảm thiểu |
|----|----|----|
| Có từ 2 validator trở lên bị chiếm quyền (vượt ngưỡng f = 1) | Kẻ xấu có thể làm tê liệt mạng hoặc thông đồng ghi dữ liệu sai | Tăng số lượng validator, lưu khoá trong HSM, giám sát bất thường và bổ sung cơ chế xử phạt |
| Lộ khoá của NHTW | Có nguy cơ phát hành token trái phép cho đồng tiền đó | Tách khoá phát hành khỏi máy chủ node, dùng ví đa chữ ký và khoá tài khoản qua quản trị khi có sự cố |
| Mạng mất kết nối kéo dài | Mạng tạm dừng chốt block do ưu tiên an toàn | Tăng dần thời gian chờ, tự phát lại bản tin và đồng bộ tự động khi mạng khôi phục |
| Hỏng tệp dữ liệu cục bộ trên một node | Node đọc sai dữ liệu lịch sử | Kiểm tra `stateRoot` khi khởi động, chạy kiểm toán định kỳ trên node quan sát và đồng bộ lại từ peer |
| Lệch đồng hồ hệ thống giữa các máy chủ | Block bị bầu NIL hoặc bản tin P2P bị từ chối | Đồng bộ giờ qua NTP trên tất cả máy chủ (ngưỡng chịu lệch hiện tại là 15 giây với block và 60 giây với P2P) |

## 6.3. Hướng phát triển

Trong thời gian tới, hệ thống có thể mở rộng theo các hướng sau để tiệm cận hơn với môi trường sản xuất:

- Bổ sung mã hoá TLS hai chiều (mTLS) cho toàn bộ kênh P2P và API, kết hợp tích hợp thiết bị HSM cho khoá validator và khoá phát hành của NHTW.
- Đưa bằng chứng phát hiện ký đôi (equivocation evidence) lên chuỗi kèm cơ chế tự động loại bỏ hoặc xử phạt validator vi phạm.
- Tăng cường quyền riêng tư bằng cách mã hoá nội dung chi tiết giao dịch giữa hai bên liên quan và cơ quan giám sát, hoặc nghiên cứu áp dụng bằng chứng không tiết lộ (zero-knowledge proof).
- Hỗ trợ chuyển đổi định dạng sang chuẩn điện ISO 20022 (pacs.008, pacs.009) để kết nối với hệ thống lõi ngân hàng và hệ thống thanh toán RTGS nội địa.
- Nghiên cứu áp dụng chữ ký gộp (BLS) nhằm giảm kích thước bằng chứng đồng thuận trong mỗi block, thêm độ trễ hiệu lực khi đổi tập validator, và triển khai thử nghiệm trên nhiều máy chủ ở các vùng mạng khác nhau để đo độ trễ thực tế.

# TÀI LIỆU THAM KHẢO

\[1\] Committee on Payments and Market Infrastructures (CPMI), "Enhancing cross-border payments: building blocks of a global roadmap", Bank for International Settlements, 2020.

\[2\] Financial Stability Board, "Enhancing Cross-border Payments: Stage 3 roadmap", 2020.

\[3\] BIS Innovation Hub, Reserve Bank of Australia, Bank Negara Malaysia, Monetary Authority of Singapore, South African Reserve Bank, "Project Dunbar: International settlements using multi-CBDCs", 2022.

\[4\] BIS Innovation Hub, Hong Kong Monetary Authority, Bank of Thailand, Digital Currency Institute of the People's Bank of China, Central Bank of the UAE, "Project mBridge: Connecting economies through CBDC", 2022.

\[5\] CLS Group, "Currencies" (danh sách đồng tiền thanh toán qua CLSSettlement), https://www.cls-group.com.

\[6\] BIS Innovation Hub, "Nexus: a blueprint for instant cross-border payments", Bank for International Settlements, 2021.

\[7\] E. Androulaki và cộng sự, "Hyperledger Fabric: A Distributed Operating System for Permissioned Blockchains", *Proceedings of the Thirteenth EuroSys Conference*, 2018.

\[8\] CometBFT, "CometBFT Documentation" (Consensus, Validators, Write-Ahead Log), https://docs.cometbft.com.

\[9\] E. Buchman, J. Kwon, Z. Milosevic, "The latest gossip on BFT consensus", arXiv:1807.04938, 2018.

\[10\] L. Lamport, R. Shostak, M. Pease, "The Byzantine Generals Problem", *ACM Transactions on Programming Languages and Systems*, vol. 4, no. 3, pp. 382–401, 1982.

\[11\] M. Castro, B. Liskov, "Practical Byzantine Fault Tolerance", *Proceedings of the 3rd Symposium on Operating Systems Design and Implementation (OSDI)*, 1999.

\[12\] C. Dwork, N. Lynch, L. Stockmeyer, "Consensus in the Presence of Partial Synchrony", *Journal of the ACM*, vol. 35, no. 2, pp. 288–323, 1988.

\[13\] M. J. Fischer, N. A. Lynch, M. S. Paterson, "Impossibility of Distributed Consensus with One Faulty Process", *Journal of the ACM*, vol. 32, no. 2, pp. 374–382, 1985.

\[14\] S. Nakamoto, "Bitcoin: A Peer-to-Peer Electronic Cash System", 2008.

\[15\] NIST, "Secure Hash Standard (SHS)", FIPS PUB 180-4, 2015.

\[16\] R. C. Merkle, "A Digital Signature Based on a Conventional Encryption Function", *Advances in Cryptology — CRYPTO '87*, 1987.

\[17\] D. J. Bernstein, N. Duif, T. Lange, P. Schwabe, B.-Y. Yang, "High-speed high-security signatures", *Journal of Cryptographic Engineering*, vol. 2, pp. 77–89, 2012; S. Josefsson, I. Liusvaara, "Edwards-Curve Digital Signature Algorithm (EdDSA)", RFC 8032, 2017.

\[18\] K. Moriarty, B. Kaliski, A. Rusch, "PKCS #5: Password-Based Cryptography Specification Version 2.1", RFC 8018, 2017; OWASP, "Password Storage Cheat Sheet".

# PHỤ LỤC A. DANH MỤC KIỂM THỬ

Phụ lục liệt kê đầy đủ 66 ca kiểm thử tự động theo từng tệp mã nguồn. Tiền tố mã ca tương ứng với từng nhóm chức năng: `CS` (đồng thuận), `CO` (lõi chuỗi), `LE` (sổ cái), `ST` (cấu trúc dữ liệu) và `NW` (mạng và vận hành).

Table: Bảng 30. Kiểm thử đồng thuận (`tests/consensus.test.ts`)

| Mã | Kịch bản kiểm thử | Kết quả kỳ vọng | Kết quả |
|:-:|------|------|:-:|
| CS-01 | Phiếu hợp lệ; phiếu bị sửa, của người ngoài, hoặc sai mạng | Chấp nhận phiếu hợp lệ, từ chối các phiếu sai | Đạt |
| CS-02 | Bằng chứng chốt với số lượng phiếu khác nhau | Yêu cầu ≥ 3 precommit cùng vòng, không trùng người | Đạt |
| CS-03 | Đề xuất từ node không phải leader hoặc chữ ký giả | Chỉ chấp nhận leader của `(height, round)` có chữ ký hợp lệ | Đạt |
| CS-04 | Bộ ký nhận yêu cầu ký lại, ký khác nội dung, ký lùi vòng | Ký lại đúng nội dung trả chữ ký cũ; khác nội dung hoặc lùi vòng bị từ chối | Đạt |
| CS-05 | 4 node hoạt động bình thường, gửi giao dịch | Giao dịch được bỏ phiếu chốt; mọi node cùng block và `stateRoot` | Đạt |
| CS-06 | Mạng rảnh, không có giao dịch chờ | Không sinh block rỗng và không đổi leader vô ích | Đạt |
| CS-07 | Tắt node đang giữ vai trò leader | Mạng đổi leader sang vòng kế tiếp và vẫn chốt được block | Đạt |
| CS-08 | Tắt đồng thời 2 node (còn 2/4 < quorum) | Mạng dừng an toàn, không tạo block sai | Đạt |
| CS-09 | Phiếu precommit bị rơi tạm thời | Cơ chế phát lại giúp các node chốt đúng block | Đạt |
| CS-10 | Kịch bản phân nhánh: `sg` đã chốt X ở vòng 0, 3 node kia sang vòng 1 | Nhờ khoá và đề xuất lại, cả mạng cùng chốt X | Đạt |
| CS-11 | Leader đề xuất block chứa giao dịch sai | Validator bầu NIL, đổi leader và chốt giao dịch hợp lệ | Đạt |
| CS-12 | Gửi chuỗi giao dịch nối tiếp `nonce` tới các node khác nhau | Giao dịch vào chuỗi theo đúng thứ tự `nonce` | Đạt |

Table: Bảng 31. Kiểm thử lõi chuỗi và lưu trữ (`tests/core.test.ts`)

| Mã | Kịch bản kiểm thử | Kết quả kỳ vọng | Kết quả |
|:-:|------|------|:-:|
| CO-01 | Block hợp lệ kèm đủ bằng chứng chốt | Chốt thành công, cập nhật sổ cái, tra được bằng chứng Merkle | Đạt |
| CO-02 | Block chỉ có 2/4 phiếu precommit | Bị từ chối | Đạt |
| CO-03 | Một validator xuất hiện 2 lần trong bằng chứng | Không được tính thành 2 phiếu | Đạt |
| CO-04 | Node không đến lượt tự tạo block | Bị từ chối vì sai leader | Đạt |
| CO-05 | Leader khai `stateRoot` sai | Bị từ chối | Đạt |
| CO-06 | Chữ ký của người đề xuất không hợp lệ | Bị từ chối | Đạt |
| CO-07 | Block chứa giao dịch vượt số dư | Từ chối toàn bộ block | Đạt |
| CO-08 | Block có timestamp vượt đồng hồ quá mức cho phép | Bị từ chối khi bỏ phiếu | Đạt |
| CO-09 | Đóng và mở lại cơ sở dữ liệu SQLite | Chiều cao, sổ cái và chỉ mục giao dịch còn nguyên vẹn | Đạt |
| CO-10 | Mở thư mục dữ liệu bằng tệp genesis của mạng khác | Từ chối khởi động | Đạt |
| CO-11 | Sửa trực tiếp số tiền trong tệp dữ liệu SQLite | Chức năng kiểm toán phát hiện đúng block bị sửa | Đạt |
| CO-12 | Kiểm toán chuỗi dài trên 200 block | Đọc phân trang hoạt động bình thường, báo chuỗi hợp lệ | Đạt |

Table: Bảng 32. Kiểm thử sổ cái và nghiệp vụ (`tests/ledger.test.ts`)

| Mã | Kịch bản kiểm thử | Kết quả kỳ vọng | Kết quả |
|:-:|------|------|:-:|
| LE-01 | Chuyển đổi đơn vị hiển thị và đơn vị nhỏ nhất | Chuyển đổi chính xác hai chiều | Đạt |
| LE-02 | Cộng trừ số tiền rất lớn | Tính toán chính xác bằng BigInt, không tạo số âm | Đạt |
| LE-03 | Sửa một trường của giao dịch đã ký | Hỏng chữ ký và bị từ chối | Đạt |
| LE-04 | Đem giao dịch sang chạy ở mạng khác | Bị từ chối do sai `chainId` | Đạt |
| LE-05 | Số tiền thập phân, âm hoặc không phải chuỗi số | Bị từ chối | Đạt |
| LE-06 | Khoá công khai không khớp địa chỉ người gửi | Bị từ chối | Đạt |
| LE-07 | NHTW phát hành rồi thu hồi token | Tổng cung tăng và giảm tương ứng | Đạt |
| LE-08 | NHTM hoặc NHTW nước khác gửi lệnh `mint` | Bị từ chối | Đạt |
| LE-09 | Chuỗi giao dịch phát hành, chuyển tiền, ký quỹ | Tổng cung luôn bằng tổng số dư cộng tiền ký quỹ | Đạt |
| LE-10 | Chuyển tiền hợp lệ | Thành công, tăng `nonce`, dọn mục số dư bằng 0 | Đạt |
| LE-11 | Thiếu số dư, sai `nonce` hoặc phát lại giao dịch cũ | Cả ba trường hợp đều bị từ chối | Đạt |
| LE-12 | Gửi hai giao dịch có cùng `paymentId` | Giao dịch thứ hai bị từ chối | Đạt |
| LE-13 | Tài khoản ngoài danh sách thành viên gửi hoặc nhận tiền | Bị từ chối | Đạt |
| LE-14 | Danh sách giao dịch trong block có một giao dịch lỗi | Toàn bộ trạng thái sổ cái không thay đổi | Đạt |
| LE-15 | Tạo lệnh chào PvP rồi đối tác chấp nhận | Tiền bên chào được ký quỹ; chấp nhận chuyển đồng thời hai vế | Đạt |
| LE-16 | Bên nhận thiếu tiền khi gửi `swap_accept` | Không vế nào chuyển, tiền ký quỹ giữ nguyên trong lệnh chào | Đạt |
| LE-17 | Người không phải đối tác gửi `swap_accept` | Bị từ chối | Đạt |
| LE-18 | Chấp nhận lệnh chào đã hết hạn | Chấp nhận bị từ chối nhưng vẫn huỷ được để hoàn tiền | Đạt |
| LE-19 | Người ngoài cuộc gửi `swap_cancel` | Bị từ chối | Đạt |
| LE-20 | Biểu quyết đóng băng một tài khoản | Đủ 3/4 phiếu mới thực thi; tài khoản bị đóng băng không giao dịch được | Đạt |
| LE-21 | NHTM gửi đề xuất quản trị | Bị từ chối | Đạt |
| LE-22 | Kết nạp thành viên và đồng tiền mới (Philippines, PHP) | Thực thi khi đủ phiếu và phát hành được PHP | Đạt |
| LE-23 | Thêm validator thứ 5 | Ngưỡng quorum tự động tăng từ 3 lên 4 | Đạt |
| LE-24 | Loại bỏ một validator | Node bị loại mất quyền quản trị, quorum tính lại theo N mới | Đạt |
| LE-25 | Đưa chuỗi giao dịch `nonce` 0, 1, 2 vào mempool | Tiếp nhận đủ và trả về `nextNonce` chính xác | Đạt |
| LE-26 | Lấy giao dịch từ mempool để đóng block | Luôn trả về đoạn đầu áp dụng được theo đúng thứ tự `nonce` | Đạt |
| LE-27 | Nhảy cóc `nonce`, chi vượt số dư cộng dồn hoặc gửi trùng | Từ chối ngay tại cửa mempool | Đạt |
| LE-28 | Cập nhật mempool sau khi chốt block | Xoá giao dịch đã vào block, loại phần mất hiệu lực kèm lý do | Đạt |
| LE-29 | Mã hoá và giải mã tệp ví bằng mật khẩu | Giải mã đúng khoá ban đầu; sai mật khẩu báo lỗi | Đạt |
| LE-30 | Lưu tệp khoá ra đĩa | Thiết lập quyền tệp 0600 (kiểm tra trên Linux/macOS) | Đạt |

Table: Bảng 33. Kiểm thử cấu trúc dữ liệu (`tests/structures.test.ts`)

| Mã | Kịch bản kiểm thử | Kết quả kỳ vọng | Kết quả |
|:-:|------|------|:-:|
| ST-01 | Băm hai đối tượng có thứ tự thuộc tính khác nhau | Cho cùng mã băm nhờ chuẩn hoá JSON | Đạt |
| ST-02 | Tạo và xác minh bằng chứng Merkle với số giao dịch lẻ | Bằng chứng hợp lệ cho mọi vị trí | Đạt |
| ST-03 | Tập validator gồm N = 4 node | Tính đúng `f = 1` và `quorum = 3` | Đạt |
| ST-04 | Chọn leader theo `(height, round)` | Luân phiên đúng công thức `(height + round) mod N` | Đạt |

Table: Bảng 34. Kiểm thử mạng và vận hành (`tests/network.test.ts`)

| Mã | Kịch bản kiểm thử | Kết quả kỳ vọng | Kết quả |
|:-:|------|------|:-:|
| NW-01 | Gửi giao dịch qua REST API trên mạng thật 4 validator + 1 auditor | Chốt block thành công; cả 5 node có cùng block | Đạt |
| NW-02 | Gửi yêu cầu `/p2p` không ký, ký giả hoặc chữ ký quá hạn | Đều bị từ chối với mã lỗi 401 | Đạt |
| NW-03 | Gọi các API tra cứu thành viên, số dư, đồng tiền, lệnh thanh toán, mạng, kiểm toán | Trả đúng dữ liệu | Đạt |
| NW-04 | Gửi giao dịch không hợp lệ qua `POST /tx` | Bị từ chối kèm thông báo lỗi rõ ràng | Đạt |
| NW-05 | Khởi động lại một node sau khi mạng đã tạo thêm block | Đọc lại dữ liệu cũ từ đĩa và tự đồng bộ phần thiếu | Đạt |
| NW-06 | Sửa trộm dữ liệu trên một node duy nhất | Chỉ node bị sửa báo hỏng khi kiểm toán | Đạt |
| NW-07 | Bật xác thực Bearer token trên API | Yêu cầu thiếu token bị 401; `/p2p` và `/health` theo cơ chế riêng | Đạt |
| NW-08 | Chạy lệnh sinh mạng `testnet` | Tạo đủ `genesis.json`, cấu hình, khoá node, ví mã hoá và `docker-compose.yml` | Đạt |

# PHỤ LỤC B. PHÂN CÔNG CÔNG VIỆC CHI TIẾT

#### B.1. Nguyễn Hồng Phúc — Đồng thuận và chuỗi khối

- `consensus/engine.ts`: Cài đặt bộ máy đồng thuận Tendermint gồm 8 quy tắc, cơ chế khoá, đề xuất lại, thời gian chờ tăng dần, nhảy vòng, bộ đệm bản tin tương lai, phát lại định kỳ, nhật ký khoá và không tạo block rỗng.
- `consensus/vote.ts`, `consensus/proposal.ts`: Cấu trúc và xác minh phiếu bầu, đề xuất, đếm phiếu, kiểm tra bằng chứng chốt block (cùng vòng, không trùng validator, đủ quorum) và `polRound`.
- `consensus/signer.ts`: Bộ ký có lưu trạng thái trên đĩa chống ký lùi và ký đôi.
- `core/blockchain.ts`, `core/storage.ts`: Kiểm tra 6 điều kiện block, chốt block, dựng block cho leader, tra cứu kèm bằng chứng Merkle, kiểm toán toàn chuỗi; lưu trữ SQLite theo giao dịch nguyên tử và bản lưu bộ nhớ cho kiểm thử.
- Kiểm thử CS-01 đến CS-12, CO-01 đến CO-12; kiểm thử đột biến cơ chế khoá; điều phối nhóm.

#### B.2. Nguyễn Hải Ninh — Sổ cái và nghiệp vụ

- `ledger/keys.ts`, `ledger/keystore.ts`: Cặp khoá Ed25519, ký và xác minh, tạo địa chỉ từ khoá công khai; mã hoá tệp ví bằng PBKDF2-SHA256 và AES-256-GCM với quyền tệp 0600.
- `ledger/amount.ts`: Xử lý số tiền nguyên dạng chuỗi bằng BigInt và chuyển đổi đơn vị hiển thị.
- `ledger/transaction.ts`: Khởi tạo và kiểm tra lớp 1 cho 8 loại giao dịch.
- `ledger/state.ts`: Trạng thái sổ cái đa tiền tệ và toàn bộ quy tắc nghiệp vụ (phát hành, thu hồi, chuyển tiền có `paymentId`, hoán đổi PvP có ký quỹ, biểu quyết quản trị), tính `stateRoot` và chụp ảnh trạng thái.
- `ledger/mempool.ts`: Hàng đợi giao dịch duy trì trạng thái chờ, lọc sớm giao dịch lỗi và bảo toàn thứ tự `nonce`.
- `config/genesis.ts`: Khởi tạo và kiểm tra tệp genesis mạng mẫu 4 quốc gia.
- Kiểm thử LE-01 đến LE-30.

#### B.3. Nguyễn Hữu Quân — Cấu trúc dữ liệu nền

- `types.ts`: Khai báo toàn bộ kiểu dữ liệu dùng chung cho giao dịch, block, phiếu bầu, đề xuất và genesis.
- `core/hash.ts`, `core/merkle.ts`: Chuẩn hoá JSON, băm SHA-256, dựng cây Merkle và tạo/xác minh bằng chứng Merkle.
- `core/block.ts`: Đóng gói block kèm `txRoot`, `stateRoot`, `validatorsHash`; ký block; dựng block genesis tất định và kiểm tra cấu trúc block.
- `consensus/validatorSet.ts`: Công thức quorum, ngưỡng chịu lỗi `f`, chọn leader luân phiên và tính `validatorsHash`.
- Kiểm thử ST-01 đến ST-04; thiết kế các sơ đồ cấu trúc dữ liệu trong báo cáo.

#### B.4. Trần Văn Hồng Quân — Node, P2P, vận hành và giao diện

- `network/node.ts`, `p2p.ts`, `auth.ts`, `local.ts`: Lắp ráp các tầng của node; đồng bộ block theo trang; xác thực chữ ký trên từng yêu cầu HTTP P2P; hàng đợi giao dịch tuần tự theo từng peer; mạng mô phỏng trong bộ nhớ phục vụ kiểm thử.
- `network/api.ts`: REST API, luồng sự kiện SSE, xác thực token và giới hạn tần suất theo IP.
- `config/config.ts`, `config/testnet.ts`, `main.ts`: Nạp cấu hình node, sinh mạng mới với khoá ngẫu nhiên, khởi chạy và dừng node an toàn.
- `cli/index.ts`: Công cụ dòng lệnh ký giao dịch cục bộ và kịch bản `scenario`.
- `web/`: Giao diện web 9 trang tích hợp ví ký giao dịch ngay trong trình duyệt bằng WebCrypto.
- `Dockerfile`, `scripts/`, `demo.ts`: Đóng gói container, script khởi động/dừng mạng, chương trình demo 8 màn.
- Kiểm thử NW-01 đến NW-08; tổng hợp báo cáo và hoàn thiện script xuất tài liệu Word/PDF.

# PHỤ LỤC C. QUY ƯỚC DỮ LIỆU VÀ GIAO DIỆN LẬP TRÌNH

Table: Bảng 35. Quy ước biểu diễn dữ liệu trong hệ thống

| Loại dữ liệu | Quy ước biểu diễn | Ví dụ |
|----|----|----|
| Mã băm (block, giao dịch, `stateRoot`) | SHA-256 dạng hex chữ thường, 64 ký tự | `91cbed8a…` |
| Địa chỉ tài khoản | `0x` + 40 ký tự hex (20 byte đầu của SHA-256 khoá công khai) | `0x3f2a…` |
| Khoá công khai, chữ ký | Ed25519 dạng hex: khoá 32 byte (64 ký tự), chữ ký 64 byte (128 ký tự) | — |
| Số tiền | Chuỗi số nguyên không âm ở đơn vị nhỏ nhất, xử lý bằng BigInt | `"250000000"` (VND, 0 số lẻ); `"25000"` (250,00 THB, 2 số lẻ) |
| Thời gian | Mốc Unix epoch tính bằng mili-giây | `1765900000000` |
| Mã mạng (`chainId`) | Chuỗi định danh gắn trong mọi dữ liệu ký | `tlu-interbank-v1` |
| Chuỗi dữ liệu ký | JSON chuẩn hoá (sắp xếp khoá theo bảng chữ cái, bỏ trường `undefined`) | — |
| Mã thành viên, mã node | Chuỗi chữ thường phân cách bằng dấu gạch nối | `cb-vn`, `bank-th`, `vn`, `auditor` |

**Giao diện lập trình chính của các mô-đun:**

- `createTransaction(input, key)` → trả về giao dịch đã ký.
- `validateTransaction(tx, chainId)` → trả về `null` nếu hợp lệ hoặc chuỗi lý do từ chối.
- `WorldState.applyTransaction(tx, ctx)` → trả về `null` hoặc lý do từ chối.
- `WorldState.stateRoot()` → trả về mã băm trạng thái sổ cái hiện tại.
- `Mempool.add(tx)` → kiểm tra hai lớp và thêm vào hàng đợi; trả về `null` hoặc lý do từ chối.
- `Mempool.reap(max)` → lấy tối đa `max` giao dịch đầu hàng đợi.
- `Mempool.update(committed)` → loại giao dịch đã chốt và kiểm tra lại các giao dịch còn lại.
- `Blockchain.validateCandidate(block)` và `Blockchain.commitBlock(block)` → trả về `null` hoặc lý do từ chối.
- `Blockchain.verifyChain()` → thực hiện kiểm toán toàn chuỗi.
- `ValidatorSet.quorum`, `ValidatorSet.isLeader(id, height, round)`, `ValidatorSet.hash()` → cung cấp thông số và hàm tra cứu tập validator.

Quy ước chung trong mã nguồn là các hàm kiểm tra trả về `null` khi hợp lệ và trả về chuỗi mô tả lỗi bằng tiếng Việt khi từ chối; thông báo này được chuyển tiếp nguyên vẹn tới REST API, CLI và giao diện web.

**Định dạng phản hồi REST API:** Gửi giao dịch thành công trả về HTTP 200 với `{"ok": true, "hash": "…", "status": "pending"}`; thất bại trả về HTTP 400 với `{"ok": false, "error": "<lý do>"}`. Truy vấn trạng thái giao dịch trả về `status` là `committed` (kèm số block và bằng chứng Merkle), `pending`, `rejected` (kèm lý do) hoặc `unknown` (HTTP 404). Các lỗi xác thực trả HTTP 401 và vượt giới hạn tần suất trả HTTP 429.
