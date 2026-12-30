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
| 1 | Nguyễn Hồng Phúc (Nhóm trưởng) | 2351170611 | Thiết kế và cài đặt thuật toán đồng thuận Tendermint (đề xuất, prevote, precommit, cơ chế khoá, đổi vòng); bộ ký chống ký đôi; kiểm tra và chốt block, lưu trữ SQLite, kiểm toán toàn chuỗi; 24 kiểm thử đồng thuận và lõi chuỗi; điều phối nhóm. | 100% |
| 2 | Nguyễn Hải Ninh | 2351170609 | Thiết kế và cài đặt sổ cái nghiệp vụ đa tiền tệ: khoá Ed25519, ví mã hoá, số tiền nguyên, tám loại giao dịch, phát hành/thu hồi, chuyển tiền có paymentId, hoán đổi PvP có ký quỹ, quản trị liên minh, mempool có trạng thái chờ; genesis mạng mẫu; 30 kiểm thử sổ cái. | 100% |
| 3 | Nguyễn Hữu Quân | 2351170612 | Cấu trúc dữ liệu nền: kiểu dữ liệu dùng chung, JSON chuẩn hoá và SHA-256, cây Merkle và bằng chứng Merkle, định dạng block và block genesis, công thức tập validator (quorum, leader); 4 kiểm thử cấu trúc dữ liệu; sơ đồ dữ liệu trong báo cáo. | 100% |
| 4 | Trần Văn Hồng Quân | 2351170613 | Phụ trách node và mạng P2P (lắp ráp node, đồng bộ block, kênh truyền có xác thực) và công cụ dòng lệnh (CLI); REST API có token và giới hạn tần suất, luồng sự kiện thời gian thực; cấu hình node, sinh mạng mới, khởi động/dừng node, Docker và script vận hành; giao diện web chín trang có ví ký trong trình duyệt; demo tường thuật; 8 kiểm thử mạng HTTP thật; tổng hợp báo cáo. | 100% |

# LỜI MỞ ĐẦU

Thanh toán xuyên biên giới giữa các ngân hàng hiện nay vẫn phải đi qua một chuỗi ngân hàng đại lý, mỗi chặng là một sổ cái riêng, một lần đối soát và một khoản phí riêng. Các tổ chức quốc tế như Ủy ban Thanh toán và Hạ tầng Thị trường (CPMI) của Ngân hàng Thanh toán Quốc tế (BIS) đã chỉ ra bốn vấn đề lớn của mô hình này: chi phí cao, tốc độ chậm, khả năng tiếp cận hạn chế và thiếu minh bạch. Nhiều ngân hàng trung ương đã thử nghiệm giải pháp dùng một sổ cái chung do nhiều quốc gia cùng vận hành, trong đó công nghệ chuỗi khối (blockchain) liên minh đóng vai trò hạ tầng ghi sổ.

Xuất phát từ thực tế đó, Nhóm 8 thực hiện đề tài **"Viết chương trình tạo blockchain mini có cơ chế voting đồng thuận"** trong khuôn khổ học phần Chuỗi khối và Công nghệ sổ cái phân tán. Thay vì dừng ở một chuỗi khối minh hoạ chỉ có một node, nhóm đặt cơ chế bỏ phiếu đồng thuận vào một bài toán cụ thể: **mạng thanh toán liên ngân hàng xuyên biên giới đa tiền tệ**, trong đó bốn ngân hàng trung ương (giả lập) mỗi bên vận hành một node validator, và một block chỉ được ghi vào sổ cái khi có trên 2/3 số validator ký xác nhận qua hai vòng bỏ phiếu theo thuật toán Tendermint.

Bên cạnh phần trọng tâm là đồng thuận, nhóm xây dựng sổ cái nghiệp vụ (phát hành token bảo chứng, chuyển tiền có mã lệnh chống ghi trùng, hoán đổi ngoại tệ hai vế đồng thời PvP, quản trị liên minh bằng biểu quyết trên chuỗi), lưu trữ bền vững trên đĩa, kênh truyền có xác thực, REST API, công cụ dòng lệnh, giao diện web có ví ký giao dịch ngay trong trình duyệt và đóng gói Docker. Hệ thống được kiểm chứng bằng 66 kiểm thử tự động, kiểm thử đột biến cho cơ chế khoá, chạy thật trên nhiều tiến trình và container.

Báo cáo trình bày quá trình nghiên cứu cơ sở lý thuyết, phân tích bài toán, thiết kế kiến trúc, cài đặt, kiểm thử và đánh giá. Qua đó, nhóm làm rõ cách cơ chế bỏ phiếu đồng thuận bảo đảm tính an toàn của sổ cái khi có node lỗi, đồng thời nêu những giới hạn của giải pháp khi đặt vào bối cảnh thực tế.

Nhóm xin chân thành cảm ơn giảng viên đã hướng dẫn và truyền đạt những kiến thức cần thiết trong quá trình học tập và thực hiện đề tài. Do giới hạn về thời gian và kinh nghiệm, báo cáo khó tránh khỏi thiếu sót; nhóm rất mong nhận được ý kiến góp ý của thầy để tiếp tục hoàn thiện.

Nhóm 8 xin chân thành cảm ơn!

# TÓM TẮT

Đề tài xây dựng một **blockchain liên minh (permissioned blockchain)** bằng TypeScript trên Node.js, áp dụng cho mạng thanh toán liên ngân hàng xuyên biên giới giữa bốn quốc gia giả định: Việt Nam, Thái Lan, Singapore và Malaysia. Mỗi ngân hàng trung ương (NHTW) vận hành một node validator; các ngân hàng thương mại (NHTM) gửi giao dịch đã ký qua REST API. Mạng gồm N = 4 validator nên chịu được f = 1 node lỗi Byzantine, với ngưỡng đồng thuận quorum = ⌊2N/3⌋ + 1 = 3 phiếu.

Cơ chế voting đồng thuận là **thuật toán Tendermint đầy đủ**: leader luân phiên đề xuất block có chữ ký; các validator bỏ phiếu prevote, rồi precommit; block được chốt khi có ít nhất 3 phiếu precommit, và tập phiếu này được lưu kèm block làm bằng chứng mà ai cũng tự kiểm chứng được. Cơ chế **khoá block** và **đề xuất lại** bảo đảm không có hai block khác nhau ở cùng chiều cao khi số validator lỗi không vượt quá f, kể cả khi mạng mất bản tin. Bộ ký có trạng thái trên đĩa ngăn validator vô tình ký đôi sau khi khởi động lại.

Sổ cái hỗ trợ nhiều đồng tiền trên cùng một chuỗi, mỗi đồng tiền có đúng một bên phát hành; chuyển tiền có mã lệnh thanh toán (paymentId) chống ghi trùng; hoán đổi ngoại tệ **PvP** nguyên tử có ký quỹ và thời hạn; quản trị liên minh (kết nạp thành viên, thêm đồng tiền, đóng băng tài khoản, thêm/bớt validator) bằng biểu quyết trên 2/3 trên chuỗi. Dữ liệu được lưu trong SQLite theo giao dịch nguyên tử; mọi sửa đổi nội dung block đã chốt đều bị chức năng kiểm toán phát hiện.

Kết quả: 66/66 kiểm thử tự động đạt; kiểm thử đột biến cho thấy khi tắt cơ chế khoá, mạng phân nhánh đúng như dự đoán; mạng 5 tiến trình tiếp tục chốt block khi tắt một node và dừng an toàn khi chỉ còn 2/4 node; thời gian chốt một giao dịch 0,4–0,8 giây, thông lượng đo trên một máy khoảng 165–198 giao dịch/giây. Báo cáo cũng nêu rõ các giới hạn: quyền riêng tư giữa các thành viên, kênh truyền chưa mã hoá TLS, chưa có cơ chế xử phạt validator vi phạm và khung pháp lý chưa được giải quyết.

**Từ khoá:** Blockchain liên minh; đồng thuận BFT; Tendermint; voting đồng thuận; chịu lỗi Byzantine; thanh toán xuyên biên giới; PvP; token bảo chứng; Ed25519; cây Merkle.

# DANH MỤC HÌNH ẢNH

[[DANH_MUC_HINH]]

# DANH MỤC BẢNG BIỂU

[[DANH_MUC_BANG]]

# DANH MỤC TỪ VIẾT TẮT VÀ THUẬT NGỮ

Table: Bảng 1. Danh mục từ viết tắt và thuật ngữ

| Viết tắt / thuật ngữ | Tiếng Anh / tên đầy đủ | Diễn giải |
|----|------|--------|
| API | Application Programming Interface | Giao diện lập trình ứng dụng; ở đây là REST API để hệ thống lõi ngân hàng gửi giao dịch và tra cứu |
| BFT | Byzantine Fault Tolerance | Chịu lỗi Byzantine: hệ thống vẫn đúng khi một số node hỏng hoặc gian lận |
| BIS | Bank for International Settlements | Ngân hàng Thanh toán Quốc tế |
| CLI | Command-Line Interface | Công cụ dòng lệnh |
| CPMI | Committee on Payments and Market Infrastructures | Ủy ban Thanh toán và Hạ tầng Thị trường thuộc BIS |
| NHTW | — | Ngân hàng trung ương; trong mạng mẫu vừa là bên phát hành token vừa vận hành node validator |
| NHTM | — | Ngân hàng thương mại; thành viên thanh toán |
| Validator | Validator | Node có quyền đề xuất và bỏ phiếu cho block |
| Node quan sát | Observer node | Node lưu bản sao đầy đủ và tự kiểm chứng chuỗi nhưng không bỏ phiếu (dùng cho kiểm toán, cơ quan giám sát) |
| Quorum | Quorum | Số phiếu tối thiểu để một quyết định có hiệu lực: ⌊2N/3⌋ + 1 |
| Leader / proposer | Leader / proposer | Validator có quyền đề xuất block ở một vòng (round) cụ thể |
| Prevote, precommit | Prevote, precommit | Hai vòng bỏ phiếu của thuật toán Tendermint |
| Polka | Polka | Tình huống một block nhận được trên 2/3 phiếu prevote ở cùng một vòng |
| NIL | Nil vote | Phiếu trắng — không đồng ý block nào ở vòng này |
| Khoá (lock) | Lock | Cam kết của validator không bỏ phiếu cho block khác sau khi đã precommit một block |
| Nostro / vostro | Nostro / vostro account | Tài khoản một ngân hàng mở tại ngân hàng nước ngoài (nostro: "của chúng tôi ở chỗ các anh") |
| PvP | Payment versus Payment | Hai vế của giao dịch đổi tiền được thanh toán đồng thời: hoặc cả hai, hoặc không vế nào |
| Rủi ro Herstatt | Herstatt risk | Rủi ro một bên đã trả tiền nhưng chưa nhận được tiền đối ứng trong giao dịch ngoại hối |
| Token bảo chứng | Backed token | Đơn vị tiền trên chuỗi, mỗi đơn vị được bảo đảm 1:1 bằng tiền dự trữ thật tại NHTW |
| Mempool | Memory pool | Hàng đợi giao dịch đã kiểm tra, chờ được đưa vào block |
| stateRoot | State root | Mã băm của toàn bộ trạng thái sổ cái sau khi áp dụng block |
| txRoot | Transaction root | Gốc cây Merkle của các giao dịch trong block |
| SHA-256 | Secure Hash Algorithm 256-bit | Hàm băm mật mã cho kết quả 256 bit |
| Ed25519 | Edwards-curve Digital Signature Algorithm | Thuật toán chữ ký số trên đường cong Edwards 25519 |
| PBKDF2, AES-GCM | Password-Based Key Derivation Function 2; Advanced Encryption Standard – Galois/Counter Mode | Thuật toán dẫn xuất khoá từ mật khẩu và thuật toán mã hoá có xác thực, dùng để bảo vệ tệp ví |
| WAL | Write-Ahead Log | Nhật ký ghi trước, dùng để khôi phục trạng thái sau sự cố |
| SSE | Server-Sent Events | Luồng sự kiện một chiều từ máy chủ tới trình duyệt |
| GST | Global Stabilization Time | Thời điểm (không biết trước) mà từ đó mạng trở lại ổn định trong mô hình đồng bộ một phần |

# CHƯƠNG 1. TỔNG QUAN ĐỀ TÀI

## 1.1. Bối cảnh và đặt vấn đề

### 1.1.1. Thanh toán xuyên biên giới qua ngân hàng đại lý

Khi một doanh nghiệp Việt Nam trả tiền hàng cho đối tác ở Thái Lan, tiền không đi thẳng từ ngân hàng Việt Nam sang ngân hàng Thái Lan. Hai ngân hàng thường không có quan hệ tài khoản trực tiếp với nhau, nên lệnh thanh toán phải đi qua một chuỗi **ngân hàng đại lý** (correspondent banking): ngân hàng Việt Nam mua USD, chuyển qua tài khoản **nostro** của mình tại một ngân hàng đại lý USD, ngân hàng đại lý chuyển tiếp cho ngân hàng đại lý của phía Thái Lan, rồi mới tới ngân hàng nhận và được đổi sang baht. Mỗi chặng là một sổ cái riêng, một lần đối soát và một khoản phí riêng.

CPMI đã chỉ ra bốn vấn đề lớn của mô hình này: **chi phí cao, tốc độ chậm, khả năng tiếp cận hạn chế và thiếu minh bạch** \[1\]. Từ năm 2020, nhóm G20 đưa việc cải thiện thanh toán xuyên biên giới thành ưu tiên, với lộ trình và các mục tiêu định lượng đến năm 2027 \[2\]. Một nguyên nhân gốc rễ là **mỗi bên giữ một sổ cái riêng**: thông tin phải được truyền và đối soát lại ở từng chặng, và tiền phải được ký quỹ sẵn ở nhiều nơi.

```mermaid
%% Hình 1. Thanh toán qua chuỗi ngân hàng đại lý so với thanh toán trên sổ cái chung của liên minh
%% width: 12.5cm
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

### 1.1.2. Khảo sát các giải pháp liên quan

Nhóm khảo sát các hướng tiếp cận đã được thử nghiệm hoặc vận hành thực tế để xác định vị trí của đề tài:

- **Project Dunbar** (BIS cùng NHTW Úc, Malaysia, Singapore, Nam Phi) \[3\] và **Project mBridge** (BIS cùng NHTW Trung Quốc, Hồng Kông, Thái Lan, UAE) \[4\] thử nghiệm một nền tảng chung cho tiền số NHTW bán buôn của nhiều quốc gia. Điểm chung: mỗi NHTW chỉ phát hành đồng tiền của mình, các NHTW cùng vận hành hạ tầng, và giao dịch đổi tiền được thanh toán PvP. Đề tài lấy cảm hứng trực tiếp từ mô hình phân quyền này.
- **CLS** là hệ thống thanh toán PvP cho giao dịch ngoại hối, ra đời sau sự cố ngân hàng Herstatt năm 1974, nhưng chỉ hỗ trợ 18 đồng tiền lớn; VND, THB và MYR không nằm trong danh sách \[5\].
- **Project Nexus** của BIS kết nối các hệ thống thanh toán nhanh nội địa với nhau mà không dùng blockchain \[6\]. Đây là đối trọng quan trọng: không phải bài toán thanh toán xuyên biên giới nào cũng cần sổ cái phân tán.
- Các nền tảng blockchain liên minh như **Hyperledger Fabric** \[7\] hay **CometBFT** (hậu duệ của Tendermint Core) \[8\] cung cấp sẵn đồng thuận BFT. Đề tài không dùng các nền tảng này mà **tự cài đặt** thuật toán đồng thuận, vì yêu cầu của học phần là hiểu và hiện thực được cơ chế bỏ phiếu.

### 1.1.3. Phát biểu bài toán

Nếu các ngân hàng ở nhiều nước cùng ghi chép trên một sổ cái chung, câu hỏi đầu tiên là: **ai giữ sổ cái đó?** Giao cho NHTW của một nước thì các nước còn lại phải chấp nhận hạ tầng thanh toán của mình nằm trong tay nước khác. Giao cho một công ty trung gian thì lại quay về mô hình có một bên trung tâm phải tin tưởng tuyệt đối. Blockchain liên minh giải quyết đúng chỗ này: **mỗi NHTW vận hành một node** giữ bản sao đầy đủ của sổ cái, và một block chỉ được ghi khi **trên 2/3 số node cùng ký xác nhận**. Đây chính là cơ chế "voting đồng thuận" mà đề tài yêu cầu, được đặt vào một bài toán thực tế.

Câu hỏi thứ hai là: **ai được tạo ra tiền trên chuỗi?** Câu trả lời của nhóm là: mỗi NHTW là bên phát hành *duy nhất* của token đồng tiền nước mình, mỗi token được bảo chứng 1:1 bằng dự trữ mà NHTM đã nộp tại NHTW. Việc *ai là bên phát hành của đồng tiền nào*, ai được làm thành viên, thì do liên minh quyết định bằng biểu quyết của trên 2/3 validator.

Bài toán được phát biểu như sau:

- **Đầu vào:** giao dịch đã ký số của các tổ chức thành viên (phát hành, chuyển tiền, hoán đổi, quản trị); bản tin đề xuất và phiếu bầu giữa các validator; tệp genesis chung của mạng.
- **Xử lý:** kiểm tra giao dịch (chữ ký, mã mạng, nonce, quy tắc nghiệp vụ); xếp hàng chờ; leader đóng block; các validator kiểm tra độc lập và bỏ phiếu hai vòng; chốt block khi đủ quorum; ghi bền vững; đồng bộ cho node tụt hậu.
- **Đầu ra:** chuỗi block giống hệt nhau ở mọi node trung thực, mỗi block mang bằng chứng đồng thuận; trạng thái sổ cái (số dư, tổng cung, lệnh chào, đề xuất quản trị) tra cứu được qua API, CLI và giao diện web.
- **Ràng buộc:** không bao giờ có hai block khác nhau ở cùng chiều cao khi số node lỗi ≤ f; không giao dịch nào được thực thi hai lần; chỉ bên phát hành được tạo tiền; giao dịch đổi tiền hoặc chuyển đủ cả hai vế, hoặc không vế nào.

## 1.2. Mục tiêu và câu hỏi nghiên cứu

**Mục tiêu tổng quát:** xây dựng một blockchain mini có cơ chế bỏ phiếu đồng thuận chịu lỗi Byzantine, đủ hoàn chỉnh để chạy như một mạng thật nhiều node, và kiểm chứng tính đúng đắn của cơ chế đồng thuận bằng kiểm thử.

**Mục tiêu về kỹ thuật blockchain:**

- Cài đặt đầy đủ các thành phần lõi: hàm băm và JSON chuẩn hoá, cây Merkle, block có liên kết băm và mã băm trạng thái (stateRoot), chữ ký số Ed25519, sổ cái nhiều tài khoản, hàng đợi giao dịch.
- Cài đặt **thuật toán đồng thuận Tendermint đầy đủ** (đề xuất – prevote – precommit, có **cơ chế khoá** và thời gian chờ tăng dần), chịu được f = 1 node lỗi trên N = 4 validator và kiểm chứng bằng kiểm thử rằng mạng không phân nhánh, kể cả trong kịch bản mất bản tin.
- Lưu trữ bền vững trên đĩa (SQLite), khởi động lại không mất dữ liệu; kênh truyền giữa các node có xác thực chữ ký; đồng bộ node tụt hậu theo từng trang và tự kiểm chứng.
- Triển khai được thật: mỗi node là một tiến trình riêng hoặc một container Docker, cấu hình bằng tệp, khoá sinh ngẫu nhiên.

**Mục tiêu về nghiệp vụ:**

- Nhiều đồng tiền trên cùng một chuỗi, mỗi đồng tiền có đúng một bên phát hành.
- Chuyển tiền xuyên biên giới có mã lệnh thanh toán (paymentId) chống ghi trùng.
- Hoán đổi ngoại tệ PvP nguyên tử có ký quỹ và thời hạn.
- Quản trị liên minh trên chuỗi: kết nạp thành viên, thêm đồng tiền, đóng băng tài khoản, thêm/bớt validator và node quan sát — tất cả qua biểu quyết trên 2/3.
- REST API cho hệ thống lõi ngân hàng, công cụ dòng lệnh, giao diện web có ví ký giao dịch ngay trong trình duyệt.

**Câu hỏi nghiên cứu** định hướng cho phần kiểm chứng ở Chương 5:

- **RQ1 (an toàn):** Cơ chế bỏ phiếu hai vòng có khoá có ngăn được việc chốt hai block khác nhau ở cùng chiều cao, kể cả khi bản tin bị mất hoặc đến trễ không?
- **RQ2 (chịu lỗi):** Mạng 4 validator có tiếp tục chốt block khi một node (kể cả leader) hỏng, và có dừng an toàn thay vì ghi sai khi số node hỏng vượt ngưỡng không?
- **RQ3 (đúng nghiệp vụ):** Các quy tắc sổ cái có ngăn được việc tạo tiền trái phép, ghi trùng lệnh thanh toán và thanh toán một vế trong giao dịch đổi tiền không?
- **RQ4 (khả thi):** Hệ thống có triển khai được như các tiến trình hoặc container độc lập, khôi phục sau sự cố, và đạt thời gian chốt ở mức giây trên mạng cục bộ không?

## 1.3. Đối tượng, phạm vi và giới hạn

**Đối tượng nghiên cứu** gồm: thuật toán đồng thuận BFT họ Tendermint; cấu trúc dữ liệu của blockchain (block, cây Merkle, chuỗi băm); chữ ký số và cơ chế chống phát lại; mô hình sổ cái nhiều tài khoản đa tiền tệ; quy trình thanh toán liên ngân hàng và hoán đổi ngoại tệ PvP. **Đối tượng sử dụng** của hệ thống gồm NHTW, NHTM, đơn vị vận hành node và đơn vị kiểm toán.

Table: Bảng 2. Phạm vi và giới hạn của đề tài

| Nội dung | Trong phạm vi | Ngoài phạm vi |
|----|------|------|
| Mạng blockchain | Liên minh 4 validator + 1 node quan sát; chạy trên một máy (nhiều tiến trình) hoặc Docker Compose | Mạng công khai, hàng trăm validator, triển khai thật qua nhiều quốc gia |
| Đồng thuận | Tendermint đầy đủ: khoá, đề xuất lại, đổi vòng, nhảy vòng, chống ký đôi | Xử phạt (slashing) validator vi phạm; chữ ký gộp BLS |
| Tổ chức tham gia | 4 NHTW và 4 NHTM **giả lập** (Việt Nam, Thái Lan, Singapore, Malaysia) | Tổ chức thật; tích hợp với hệ thống RTGS thật |
| Tiền | Token bảo chứng 1:1; phát hành/thu hồi do NHTW ký | Quy trình nộp/rút dự trữ thật (diễn ra ngoài chuỗi) |
| Nghiệp vụ | Chuyển tiền, PvP, quản trị liên minh, tra cứu, kiểm toán | Tỷ giá trên chuỗi, bù trừ thanh khoản, chuẩn điện ISO 20022 |
| Bảo mật | Chữ ký Ed25519 cho giao dịch, phiếu, đề xuất, yêu cầu P2P; ví mã hoá bằng mật khẩu | Mã hoá kênh TLS, thiết bị bảo mật phần cứng (HSM), quyền riêng tư giữa các thành viên |
| Pháp lý | — | Tính chung cuộc của thanh toán theo luật, địa vị pháp lý của token |

Về phương pháp đánh giá, việc chạy thành công trên một máy **không** chứng minh hiệu năng khi triển khai qua nhiều quốc gia với độ trễ mạng lớn. Các số đo hiệu năng ở Chương 5 chỉ mang tính tham khảo; trọng tâm kiểm chứng là **tính đúng** của cơ chế đồng thuận và quy tắc nghiệp vụ. Kiểm thử cho thấy hệ thống đúng trong các kịch bản đã xét, không thay thế cho chứng minh hình thức; cơ sở lý thuyết của tính an toàn là chứng minh trong bài báo gốc của Tendermint \[9\].

## 1.4. Phương pháp thực hiện

Nhóm kết hợp nghiên cứu tài liệu, phân tích thiết kế, phát triển lặp và kiểm thử thực nghiệm:

1. **Nghiên cứu tài liệu:** bài báo gốc về bài toán các vị tướng Byzantine \[10\], PBFT \[11\], Tendermint \[9\], mô hình đồng bộ một phần \[12\] và kết quả bất khả FLP \[13\]; tài liệu vận hành CometBFT \[8\]; các báo cáo của BIS về thanh toán xuyên biên giới \[1\]–\[4\].
2. **Phân tích yêu cầu:** xác định các bên tham gia, quyền hạn, yêu cầu chức năng và phi chức năng có tiêu chí kiểm chứng (Chương 3).
3. **Thiết kế:** chia hệ thống thành năm tầng (sổ cái, lõi chuỗi, đồng thuận, mạng, giao diện); khoá định dạng dữ liệu dùng chung trong `src/types.ts` trước khi cài đặt.
4. **Phát triển lặp theo mô-đun:** mỗi thành viên phụ trách một nhóm tệp cùng bộ kiểm thử tương ứng; mỗi thay đổi phải qua `npm run typecheck` và `npm test` trước khi đẩy lên Git.
5. **Kiểm thử nhiều lớp:** kiểm thử đơn vị, kiểm thử mô phỏng mạng có khả năng giả lập mất bản tin theo kịch bản, kiểm thử tích hợp trên mạng HTTP thật 5 node, kiểm thử đột biến cho cơ chế khoá, chạy thật bằng nhiều tiến trình và Docker.
6. **Đánh giá:** đối chiếu kết quả với các câu hỏi nghiên cứu RQ1–RQ4 và nêu rõ giới hạn.

## 1.5. Đóng góp và cấu trúc báo cáo

Đóng góp chính của đề tài:

- Một cài đặt **Tendermint đầy đủ và dễ đọc** (khoảng 1.260 dòng cho tầng đồng thuận), trong đó tám quy tắc của thuật toán được viết thành tám hàm có tên riêng, mỗi hàm có chú thích "khi nào – làm gì – vì sao".
- Một **kiểm thử dựng lại đúng kịch bản phân nhánh** của phiên bản trước và kiểm thử đột biến chứng minh kiểm thử đó phát hiện được lỗi khi tắt cơ chế khoá.
- Một **sổ cái nghiệp vụ đa tiền tệ** gắn với bài toán thực tế: phân quyền phát hành theo đồng tiền, PvP có ký quỹ, quản trị liên minh bằng biểu quyết trên chuỗi.
- Một hệ thống **triển khai được**: nhiều tiến trình, Docker, cấu hình bằng tệp, khoá ngẫu nhiên, ví mã hoá, REST API, CLI và giao diện web.

Cấu trúc báo cáo: Chương 2 trình bày cơ sở lý thuyết và so sánh phương án. Chương 3 phân tích yêu cầu và thiết kế hệ thống. Chương 4 trình bày cài đặt và triển khai. Chương 5 trình bày kiểm thử và đánh giá thực nghiệm. Chương 6 tổng kết mức độ đáp ứng mục tiêu, hạn chế, rủi ro và hướng phát triển. Các phụ lục liệt kê đầy đủ 66 ca kiểm thử, phân công chi tiết và quy ước dữ liệu; cách dựng và chạy mạng nằm ở Mục 4.3.

# CHƯƠNG 2. CƠ SỞ LÝ THUYẾT VÀ CÔNG NGHỆ

## 2.1. Blockchain và sổ cái phân tán

**Sổ cái phân tán** là một cơ sở dữ liệu được nhiều bên cùng lưu giữ bản sao và cùng cập nhật theo một giao thức chung, không phụ thuộc vào một bên trung tâm. **Blockchain** là một dạng sổ cái phân tán trong đó các giao dịch được gom thành **block**; mỗi block chứa mã băm của block trước, tạo thành một chuỗi mà sửa bất kỳ block cũ nào cũng làm đứt liên kết của mọi block sau nó \[14\].

Có hai mô hình quyền tham gia:

- **Blockchain công khai (permissionless)** như Bitcoin, Ethereum: ai cũng chạy được node và tham gia tạo block. Vì không biết trước số người tham gia, đồng thuận phải dựa vào tài nguyên kinh tế (bằng chứng công việc PoW, bằng chứng cổ phần PoS). Với PoW, giao dịch chỉ được **chốt theo xác suất**: block càng sâu thì càng khó bị đảo ngược; với PoS của Ethereum, phải chờ vài epoch thì block mới được chốt.
- **Blockchain liên minh (permissioned / consortium)**: chỉ các tổ chức được kết nạp mới vận hành node. Vì tập validator đã biết, hệ thống dùng được **đồng thuận bỏ phiếu BFT** với **chốt tức thì**: block đã có đủ chữ ký thì không bao giờ bị đảo ngược.

Table: Bảng 3. So sánh các họ thuật toán đồng thuận

| Tiêu chí | PoW (Bitcoin) | PoS (Ethereum) | PBFT | Tendermint (đề tài chọn) |
|----|----|----|----|----|
| Tập người tham gia | Mở, không biết trước | Mở, theo tiền đặt cọc | Cố định, biết trước | Biết trước, thay đổi được bằng quản trị |
| Cơ chế quyết định | Chuỗi nhiều công việc nhất | Bỏ phiếu theo cổ phần | Ba pha bỏ phiếu, ngưỡng 2/3 | Đề xuất + hai vòng phiếu, ngưỡng 2/3, có khoá |
| Tính chốt | Xác suất | Chốt sau vài epoch | Tức thì | Tức thì |
| Chịu lỗi | < 50% sức tính toán | < 1/3 cổ phần (cho chốt) | f < N/3 | f < N/3 |
| Đổi leader khi lỗi | Không có leader | Theo lịch ngẫu nhiên | Giao thức view change riêng, phức tạp | Đổi vòng tự nhiên: leader = validators[(h + r) mod N] |
| Phù hợp mạng liên ngân hàng | Không (tốn năng lượng, chốt chậm) | Không (cần token cổ phần) | Có | Có, đơn giản hơn PBFT |

Với mạng liên ngân hàng, các NHTW đều đã biết danh tính của nhau và yêu cầu **chốt tức thì** (một khoản thanh toán đã ghi thì không bao giờ bị đảo ngược), nên đồng thuận BFT là lựa chọn tự nhiên. Đề tài chọn Tendermint vì nó đơn giản hoá phần đổi leader của PBFT nhưng vẫn giữ ngưỡng 2/3 và tính chốt tức thì.

## 2.2. Hàm băm SHA-256, JSON chuẩn hoá và cây Merkle

**SHA-256** \[15\] biến dữ liệu bất kỳ thành một chuỗi 256 bit. Hệ thống dựa vào ba tính chất của nó: cùng đầu vào luôn cho cùng kết quả; đổi một bit đầu vào làm kết quả thay đổi hoàn toàn; và không khả thi về mặt tính toán để tìm hai đầu vào khác nhau có cùng mã băm. Nhờ vậy mã băm đóng vai trò "dấu vân tay" của dữ liệu.

Trước khi băm một đối tượng, hệ thống **chuẩn hoá JSON**: sắp xếp khoá theo thứ tự chữ cái ở mọi cấp và bỏ các trường không có giá trị. Lý do là `{"a":1,"b":2}` và `{"b":2,"a":1}` biểu diễn cùng một dữ liệu nhưng cho hai chuỗi JSON khác nhau; nếu không chuẩn hoá, hai node trung thực có thể tính ra hai mã băm khác nhau cho cùng một block và không bao giờ đồng thuận được.

**Cây Merkle** \[16\] gộp N mã băm giao dịch thành một mã gốc (txRoot) lưu trong header của block: băm từng cặp để tạo tầng trên, lặp lại tới khi còn một nút; nếu một tầng có số nút lẻ thì nút cuối được ghép với chính nó. Sửa một giao dịch làm đổi mã băm của nó, kéo theo đổi mọi nút trên đường lên gốc, đổi txRoot, đổi mã băm block và làm vô hiệu mọi chữ ký của validator.

```mermaid
%% Hình 2. Cây Merkle của bốn giao dịch: để chứng minh T3 nằm trong block chỉ cần H4 và H12
%% width: 13cm
flowchart BT
  T1["H1 = SHA-256(T1)"] --> H12["H12 = SHA-256(H1 ‖ H2)"]
  T2["H2 = SHA-256(T2)"] --> H12
  T3["H3 = SHA-256(T3)"] --> H34["H34 = SHA-256(H3 ‖ H4)"]
  T4["H4 = SHA-256(T4)"] --> H34
  H12 --> R["txRoot = SHA-256(H12 ‖ H34)<br/>nằm trong header block"]
  H34 --> R
  classDef proof fill:#d9d9d9,stroke:#000000,stroke-width:2px
  class T4,H12 proof
```

Ngoài việc phát hiện sửa đổi, cây Merkle cho phép tạo **bằng chứng Merkle**: chỉ với log₂N mã băm (H4 và H12 trong Hình 2), một ngân hàng chứng minh được giao dịch T3 nằm trong block mà không cần tải cả block. API tra cứu giao dịch của hệ thống trả kèm bằng chứng này.

## 2.3. Chữ ký số Ed25519 và chống phát lại

**Ed25519** \[17\] là thuật toán chữ ký số trên đường cong Edwards, khoá 32 byte, chữ ký 64 byte, ký và xác minh rất nhanh. Mỗi tổ chức có một cặp khoá: khoá bí mật dùng để ký, khoá công khai dùng để xác minh. Địa chỉ tài khoản là `0x` ghép với 20 byte đầu của SHA-256(khoá công khai); ai cũng tự tính lại được địa chỉ từ khoá công khai để kiểm tra người gửi có đúng là chủ địa chỉ đó không.

Trong hệ thống, Ed25519 được dùng ở năm nơi: tổ chức ký giao dịch; leader ký đề xuất block; leader ký xác nhận block; validator ký từng phiếu bầu; node ký từng yêu cầu HTTP gửi cho node khác.

Một chữ ký đúng vẫn có thể bị **phát lại** (replay): kẻ xấu bắt được giao dịch hợp lệ rồi gửi lại lần nữa, hoặc gửi sang một mạng khác dùng cùng khoá. Hệ thống chặn cả hai: mỗi tài khoản có **nonce** tăng dần (giao dịch nonce cũ bị từ chối), và **mã mạng (chainId)** nằm trong dữ liệu được ký của mọi giao dịch, phiếu bầu và đề xuất, nên chữ ký của mạng thử nghiệm không dùng được trên mạng thật.

Để bảo vệ khoá bí mật lưu trên đĩa, tệp ví được mã hoá: khoá AES-256 được dẫn xuất từ mật khẩu bằng **PBKDF2-SHA256 với 600.000 vòng lặp** (theo khuyến nghị của OWASP \[18\]), rồi khoá bí mật được mã hoá bằng **AES-256-GCM** — chế độ mã hoá có xác thực, nên sai mật khẩu hoặc tệp bị sửa đều bị phát hiện.

## 2.4. Mô hình lỗi Byzantine và ngưỡng 2/3

Bài toán các vị tướng Byzantine \[10\] mô tả nhiều bên phải thống nhất một quyết định trong khi một số bên có thể im lặng, chậm, hoặc cố tình nói dối (gửi thông tin khác nhau cho những người khác nhau). Kết quả kinh điển: để chịu được **f** node Byzantine, cần ít nhất **N = 3f + 1** node.

Lập luận ngắn gọn: hệ thống chỉ có thể chờ N − f phản hồi, vì f node lỗi có thể không bao giờ trả lời. Trong N − f phản hồi đó vẫn có thể có tới f phản hồi gian dối, nên số phản hồi trung thực chắc chắn là N − 2f. Muốn phe trung thực áp đảo phe gian dối thì N − 2f > f, tức N > 3f.

Hệ thống dùng **quorum = ⌊2N/3⌋ + 1**. Với N = 4: f = 1, quorum = 3. Trong báo cáo, "trên 2/3" và cách nói gọn "đủ 2/3 phiếu" đều chỉ ngưỡng quorum này. Tính chất then chốt: **hai tập quorum bất kỳ luôn giao nhau ở ít nhất f + 1 node**, nên trong phần giao có ít nhất một node trung thực. Node trung thực không bao giờ ký cho hai block khác nhau ở cùng một vị trí, vì vậy không thể có hai block khác nhau cùng đạt quorum.

Table: Bảng 4. Số node lỗi chịu được và quorum theo số validator

| Số validator N | Chịu được f node lỗi | Quorum ⌊2N/3⌋+1 | Phần giao tối thiểu của hai quorum |
|:-:|:-:|:-:|:-:|
| 4 | 1 | 3 | 2 |
| 5 | 1 | 4 | 3 |
| 7 | 2 | 5 | 3 |
| 10 | 3 | 7 | 4 |

## 2.5. Mô hình mạng đồng bộ một phần

Fischer, Lynch và Paterson \[13\] chứng minh rằng trong mạng **hoàn toàn bất đồng bộ** (bản tin có thể trễ tuỳ ý), không thuật toán tất định nào vừa luôn an toàn vừa luôn kết thúc, dù chỉ một node có thể hỏng. Dwork, Lynch và Stockmeyer \[12\] đưa ra mô hình **đồng bộ một phần**: mạng có thể hỗn loạn trong một thời gian, nhưng sau một thời điểm không biết trước (GST) thì bản tin tới nơi trong thời gian giới hạn.

Thuật toán Tendermint \[9\] mà hệ thống lựa chọn và cài đặt được xây dựng dựa trên mô hình này:

- **Tính an toàn (safety) luôn được bảo đảm** khi số node lỗi không vượt quá f, bất kể mạng trễ thế nào: không bao giờ có hai block khác nhau ở cùng chiều cao.
- **Tính sống (liveness) được bảo đảm khi mạng ổn định trở lại**: khi đủ số node đạt quorum liên lạc được với nhau, mạng sẽ tiếp tục chốt block.

Khi phải chọn giữa hai tính chất, hệ thống luôn **ưu tiên an toàn**: nếu chỉ còn 2/4 node hoạt động, mạng dừng lại chứ không tạo block thiếu đồng thuận. Với hệ thống thanh toán, dừng vài phút còn tốt hơn nhiều so với ghi sai một khoản tiền.

## 2.6. Thuật toán đồng thuận Tendermint

Hệ thống cài đặt thuật toán Tendermint theo bài báo của Buchman, Kwon và Milosevic \[9\], là hậu duệ của PBFT \[11\] và được dùng trong CometBFT \[8\].

### 2.6.1. Ba bước bỏ phiếu ở mỗi vòng

Mỗi chiều cao (height) gồm một hoặc nhiều **vòng** (round). Mỗi vòng có một leader cố định, đi qua ba bước:

1. **Đề xuất (propose).** Leader đóng gói giao dịch thành block, ký và gửi đề xuất cho mọi validator.
2. **Prevote.** Mỗi validator tự kiểm tra block (cấu trúc, chữ ký, từng giao dịch, stateRoot). Hợp lệ thì ký prevote cho block, không thì ký prevote NIL (phiếu trắng).
3. **Precommit.** Validator thấy trên 2/3 prevote cho cùng một block (gọi là một **polka**) thì **khoá** block đó và ký precommit cho nó.

Khi thấy trên 2/3 precommit cho cùng một block, validator **chốt** (commit) block. Tập phiếu precommit được gắn vào block làm **bằng chứng đồng thuận**, để bất kỳ ai sau này cũng tự kiểm chứng được.

```mermaid
%% Hình 3. Một vòng đồng thuận Tendermint với 4 validator khi mạng bình thường
sequenceDiagram
  participant L as Leader (vd: sg)
  participant A as th
  participant B as vn
  participant C as my
  L->>A: ① Đề xuất block X (có chữ ký leader)
  L->>B: ① Đề xuất block X
  L->>C: ① Đề xuất block X
  Note over L,C: Mỗi node tự thực thi X, so stateRoot
  L-->>C: ② Prevote X (mọi node gửi cho mọi node)
  Note over L,C: Mỗi node đếm được ≥ 3 prevote X → KHOÁ X
  L-->>C: ③ Precommit X (mọi node gửi cho mọi node)
  Note over L,C: Mỗi node đếm được ≥ 3 precommit X → CHỐT X, lưu kèm 3 chữ ký
```

### 2.6.2. Vì sao cần hai vòng phiếu và cơ chế khoá

Hai vòng phiếu chưa đủ để chống phân nhánh. Xét kịch bản sau với 4 validator A, B, C, D:

- Ở vòng 0, cả bốn prevote cho block X. A, B, C thấy polka và precommit X.
- Phiếu precommit của B và C tới được A, nên A có đủ 3 precommit và **chốt X**.
- Nhưng các phiếu precommit bị trễ, không tới B, C, D. Ba node này hết giờ, sang vòng 1.
- Leader vòng 1 là B. Nếu B được tự do đề xuất **block mới Y**, B, C, D có thể chốt Y. Khi đó mạng có **hai block khác nhau ở cùng chiều cao**: A giữ X, ba node còn lại giữ Y.

Phiên bản trước của nhóm không có cơ chế khoá và mắc đúng lỗi này. Tendermint chặn kịch bản trên bằng hai quy tắc:

- **Khoá:** validator đã precommit X ở vòng r sẽ không prevote cho block nào khác X ở các vòng sau, trừ khi thấy bằng chứng 2/3 prevote cho block khác ở một vòng **mới hơn** r.
- **Đề xuất lại:** leader đã thấy polka cho X (validBlock) phải đề xuất lại **chính X** ở vòng sau, kèm số vòng của polka (polRound), chứ không được tạo block mới.

Áp vào kịch bản: B, C đã khoá X nên ở vòng 1, B đề xuất lại X, và cả mạng chốt X. Nhóm có kiểm thử dựng lại đúng kịch bản này; tắt cơ chế khoá thì kiểm thử phát hiện ngay hai block khác nhau (Mục 5.3).

### 2.6.3. Đổi vòng, thời gian chờ tăng dần và nhảy vòng

- **Thời gian chờ:** chờ đề xuất 3 giây; chờ phiếu prevote và precommit mỗi loại 1 giây. Mỗi vòng sau cộng thêm 0,5 giây, để khi mạng chậm, các vòng sau đủ dài cho bản tin tới nơi.
- **Đổi leader (view change):** vòng r không chốt được thì sang vòng r + 1, quyền đề xuất chuyển cho validator kế tiếp.
- **Nhảy vòng:** thấy f + 1 validator đã ở vòng cao hơn thì nhảy theo ngay, vì chắc chắn có ít nhất một node trung thực đã ở đó.
- **Chốt ở bất kỳ vòng nào:** thấy 2/3 precommit cho một block ở vòng nào (kể cả vòng cũ) cũng chốt ngay.

## 2.7. Token bảo chứng và thanh toán PvP

Các dự án như Dunbar \[3\] và mBridge \[4\] dùng tiền số NHTW bán buôn (wholesale CBDC). Đề tài chọn một mô hình đơn giản hơn, giống **tiền gửi được token hoá**:

1. NHTM nộp dự trữ thật vào tài khoản tại NHTW của nước mình (ngoài chuỗi).
2. NHTW ký giao dịch `mint` phát hành số token tương ứng cho NHTM trên chuỗi.
3. Token lưu chuyển tự do giữa các thành viên trên chuỗi.
4. Khi ngân hàng muốn rút, token được chuyển về NHTW và bị `burn`; NHTW trả lại dự trữ ngoài chuỗi.

Bất biến được bảo đảm ở mọi thời điểm: **tổng cung của mỗi đồng tiền = tổng số dư mọi tài khoản + phần đang ký quỹ trong lệnh hoán đổi**. Kiểm thử tự động kiểm tra bất biến này.

**Thanh toán PvP** giải quyết rủi ro Herstatt: năm 1974, ngân hàng Herstatt (Đức) bị đóng cửa giữa ngày giao dịch, các đối tác đã trả mác Đức nhưng không nhận được đô la. Trên mạng của đề tài, hoán đổi giữa ngân hàng A (trả VND) và ngân hàng B (trả THB) diễn ra hai bước:

1. A gửi **lệnh chào** (swap_offer) nêu rõ đối tác B, vế A trả, vế A nhận, thời hạn. Ngay khi lệnh chào vào block, số VND của A bị **ký quỹ** (escrow): trừ khỏi số dư, giữ trong lệnh chào.
2. B gửi **chấp nhận** (swap_accept). Trong **cùng một giao dịch**, hệ thống kiểm tra B đủ THB, chuyển VND đang ký quỹ cho B và chuyển THB của B cho A. Thiếu bất kỳ điều kiện nào thì giao dịch bị từ chối và **không vế nào** được chuyển.

Nếu B không chấp nhận, A (hoặc B, để từ chối) có thể huỷ (swap_cancel) và tiền ký quỹ trả về A. Lệnh chào hết hạn thì không chấp nhận được nữa, chỉ còn huỷ được. Vì mọi bước đều là giao dịch trên chuỗi do 2/3 validator xác nhận, không bên nào có thể "đã trả mà chưa nhận".

## 2.8. Công cụ và công nghệ sử dụng

Table: Bảng 5. Công nghệ và thư viện sử dụng

| Thành phần | Công nghệ | Lý do lựa chọn |
|----|------|---------|
| Ngôn ngữ | TypeScript 5 trên Node.js ≥ 22.13 | Kiểm tra kiểu chặt chẽ, cùng một ngôn ngữ cho node, CLI và kiểm thử |
| Mật mã | `node:crypto` (SHA-256, Ed25519, PBKDF2, AES-256-GCM) | Có sẵn trong Node.js, không phụ thuộc thư viện ngoài |
| Lưu trữ | `node:sqlite` (SQLite, chế độ WAL) | Giao dịch ACID, một tệp duy nhất, có sẵn trong Node.js |
| Mạng | HTTP/JSON với Express 4 | Dễ quan sát, dễ tích hợp với hệ thống lõi ngân hàng |
| Giao diện | HTML/CSS/JavaScript thuần + WebCrypto | Không cần bước build; trình duyệt tự ký giao dịch bằng Ed25519 |
| Chạy TypeScript trực tiếp | tsx | Chạy node, CLI và demo không cần biên dịch trước |
| Kiểm thử | Vitest 3 | Chạy nhanh, hỗ trợ TypeScript trực tiếp |
| Triển khai | Docker, Docker Compose | Mỗi node một container, khởi động cả mạng bằng một lệnh |
| Quản lý mã nguồn | Git, GitHub | Quản lý phiên bản mã nguồn và báo cáo, lưu lịch sử thay đổi |
| Báo cáo | Markdown → DOCX bằng pandoc + python-docx; sơ đồ Mermaid | Báo cáo được quản lý như mã nguồn, dễ sửa và so sánh phiên bản |

Khi chạy, hệ thống chỉ phụ thuộc **một thư viện bên ngoài duy nhất** là Express (không kể công cụ phát triển như TypeScript, tsx, Vitest). Các phép toán mật mã và SQLite dùng thư viện chuẩn của Node.js; đồng thuận, sổ cái, cây Merkle và định dạng block do nhóm tự xây dựng, không dùng nền tảng blockchain có sẵn. Điều này giúp mọi chi tiết của blockchain đều nằm trong mã nguồn của nhóm và có thể giải thích được.

## 2.9. So sánh phương án và lựa chọn giải pháp

Table: Bảng 6. So sánh các phương án xây dựng sổ cái chung cho liên minh ngân hàng

| Tiêu chí | CSDL tập trung do một bên giữ | Blockchain công khai (Ethereum) | Nền tảng liên minh có sẵn (Fabric, CometBFT) | Blockchain mini tự xây (đề tài) |
|----|----|----|----|----|
| Ai kiểm soát sổ cái | Bên giữ CSDL | Không ai (mạng mở) | Các thành viên liên minh | Các NHTW, mỗi bên một node |
| Cần tin bên trung tâm | Có | Không | Không | Không |
| Tính chốt | Tức thì | Sau vài phút | Tức thì | Tức thì (~1 giây) |
| Chi phí giao dịch | Thấp | Phí gas, biến động | Thấp | Không phí; chi phí node do NHTW chia sẻ |
| Quyền riêng tư | Tuỳ thiết kế | Công khai cho mọi người | Có kênh riêng | Mọi thành viên thấy mọi giao dịch (giới hạn) |
| Độ phức tạp vận hành | Thấp | Thấp (dùng dịch vụ có sẵn) | Cao | Trung bình |
| Đáp ứng yêu cầu học phần | Không có đồng thuận | Không tự cài đồng thuận | Không tự cài đồng thuận | **Tự cài đặt cơ chế voting đồng thuận** |

Phương án tự xây được chọn **không phải vì nó vượt trội ở mọi tiêu chí**, mà vì đề tài yêu cầu hiểu và hiện thực cơ chế bỏ phiếu đồng thuận, đồng thời muốn đặt cơ chế đó vào một bài toán mà tính phi tập trung có ý nghĩa thực sự. Trong thực tế, một liên minh ngân hàng nên dùng nền tảng đã được kiểm định như CometBFT, hoặc cân nhắc giải pháp không dùng blockchain như Project Nexus \[6\] nếu không cần sổ cái chung.

# CHƯƠNG 3. PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG

## 3.1. Tác nhân và phân quyền

Table: Bảng 7. Các tác nhân và quyền hạn

| Tác nhân | Định nghĩa | Quyền trên chuỗi |
|----|--------|--------|
| NHTW (central_bank) | Bên phát hành đồng tiền nước mình, vận hành node validator | Phát hành và thu hồi **đúng** đồng tiền mình quản lý; chuyển tiền; chào và chấp nhận hoán đổi |
| NHTM (bank) | Thành viên thanh toán | Chuyển tiền; chào, chấp nhận và huỷ hoán đổi |
| Node validator | Do NHTW vận hành, có khoá node riêng | Đề xuất và bỏ phiếu cho block; đề xuất và biểu quyết quản trị |
| Node quan sát | Đơn vị kiểm toán, cơ quan giám sát | Lưu bản sao đầy đủ, tự kiểm chứng, tra cứu; không bỏ phiếu |
| Hệ thống lõi ngân hàng | Phần mềm nội bộ của NHTM | Gửi giao dịch đã ký và tra trạng thái qua REST API |
| Người vận hành | Kỹ thuật viên của từng tổ chức | Sinh cấu hình, khởi động/dừng node, chạy kiểm toán; không có quyền nghiệp vụ trên chuỗi |

Quyền được kiểm tra **bên trong sổ cái**, không dựa vào giao diện: một NHTM có gửi giao dịch `mint` qua API thì vẫn bị mọi validator từ chối vì không phải bên phát hành. Quyền quản trị thuộc về **tập validator hiện tại**; khi một validator bị loại khỏi liên minh, phiếu quản trị trước đó của nó không còn được tính.

## 3.2. Yêu cầu chức năng

Table: Bảng 8. Yêu cầu chức năng và tiêu chí nghiệm thu

| Mã | Yêu cầu | Đáp ứng bởi | Tiêu chí nghiệm thu |
|:-:|---------|------|------|
| F1 | NHTW phát hành và thu hồi token đồng tiền của mình; không ai khác làm được | Giao dịch `mint`, `burn` | NHTM hoặc NHTW nước khác gửi `mint` bị từ chối; tổng cung tăng/giảm đúng |
| F2 | Thành viên chuyển tiền cho nhau bằng bất kỳ đồng tiền nào; mỗi lệnh có mã paymentId không được ghi trùng | `transfer` + chỉ mục paymentId | Gửi lại cùng paymentId bị từ chối; tra được lệnh theo (người gửi, paymentId) |
| F3 | Hai ngân hàng đổi hai đồng tiền nguyên tử (PvP) có ký quỹ và thời hạn | `swap_offer`, `swap_accept`, `swap_cancel` | Bên nhận thiếu tiền thì không vế nào chuyển; huỷ hoàn đủ tiền ký quỹ |
| F4 | Liên minh kết nạp thành viên, thêm đồng tiền, đóng băng/gỡ đóng băng tài khoản, thêm/bớt validator và node quan sát với trên 2/3 phiếu | `gov_propose`, `gov_approve` | Chưa đủ 3/4 phiếu thì chưa thực thi; thêm validator thứ 5 thì quorum đổi thành 4 |
| F5 | Tra cứu số dư, lịch sử, trạng thái một giao dịch hay một lệnh thanh toán, kèm bằng chứng Merkle | REST API, CLI, giao diện web | Giao dịch đã chốt trả về số block và bằng chứng Merkle hợp lệ |
| F6 | Kiểm toán: phát lại toàn chuỗi từ genesis và phát hiện mọi sửa đổi nội dung block | `/verify`, node quan sát | Sửa một con số trong tệp dữ liệu thì kiểm toán chỉ ra đúng block bị sửa |
| F7 | Theo dõi trạng thái mạng và quá trình bỏ phiếu theo thời gian thực | `/network`, `/consensus`, `/events`, `cli watch` | Thấy từng bước prevote/precommit của từng validator |
| F8 | Ký giao dịch phía người dùng; khoá bí mật không đi qua mạng | CLI, ví trong trình duyệt | Node chỉ nhận giao dịch đã ký; giao diện ký bằng WebCrypto được node chấp nhận |
| F9 | Dựng mạng mới với khoá ngẫu nhiên và chạy mỗi node độc lập | Lệnh `testnet`, `main.ts`, Docker | Sinh đủ genesis, cấu hình, khoá, ví, docker-compose; 5 node khởi động được |

## 3.3. Yêu cầu phi chức năng

Table: Bảng 9. Yêu cầu phi chức năng và phương pháp kiểm chứng

| Mã | Yêu cầu | Cách đáp ứng | Phương pháp kiểm chứng |
|:-:|---------|------|------|
| N1 | An toàn: không bao giờ có hai block khác nhau ở cùng chiều cao khi số node lỗi ≤ f | Tendermint có khoá; chống ký đôi được lưu trên đĩa | Kiểm thử kịch bản phân nhánh + kiểm thử đột biến |
| N2 | Chốt tức thì: giao dịch đã vào block thì không bị đảo ngược | Block chỉ vào chuỗi khi có trên 2/3 precommit | Kiểm thử bằng chứng chốt (thiếu phiếu, phiếu trùng, khác vòng) |
| N3 | Chịu lỗi: mạng 4 node vẫn chạy khi 1 node hỏng, kể cả khi đó là leader | Đổi vòng, đổi leader, thời gian chờ tăng dần | Kiểm thử tắt leader; chạy thật tắt tiến trình node th |
| N4 | Bền vững: tắt máy đột ngột không mất block đã chốt | SQLite, ghi block và trạng thái trong một giao dịch ACID | Kiểm thử đóng/mở lại; khởi động lại node thật |
| N5 | Xác thực: chỉ node trong danh sách mới gửi được bản tin nội bộ | Mọi yêu cầu `/p2p/*` phải có chữ ký Ed25519 của node | Kiểm thử yêu cầu không ký, ký giả, quá hạn → 401 |
| N6 | Bảo vệ khoá: tệp ví không chứa khoá ở dạng rõ | PBKDF2-SHA256 600.000 vòng + AES-256-GCM; tệp khoá quyền 0600 | Kiểm thử mã hoá/giải mã, sai mật khẩu, quyền tệp |
| N7 | Triển khai được: mỗi node chạy độc lập trên máy hoặc container riêng | Tệp cấu hình, Docker, Docker Compose | Chạy 5 tiến trình; `docker compose up` trạng thái healthy |
| N8 | Hiệu năng: chốt giao dịch trong khoảng một giây trên mạng cục bộ | Không tạo block rỗng; leader gom 300 ms; tối đa 200 giao dịch/block | Đo thời gian chốt và thông lượng (Mục 5.5) |
| N9 | Chống lạm dụng API | Giới hạn 600 giao dịch/phút/IP; tuỳ chọn token truy cập | Kiểm thử token; trả 429 khi vượt ngưỡng |

## 3.4. Sơ đồ ca sử dụng

![Hình 4. Sơ đồ ca sử dụng của hệ thống](images/use-case.png){width=15.5cm}

Sơ đồ gồm đủ sáu tác nhân của Bảng 7 và mười một ca sử dụng phủ các yêu cầu F1–F9. NHTW kế thừa mọi ca sử dụng của NHTM và có thêm quyền phát hành, thu hồi token. NHTM tương tác với chuỗi trực tiếp hoặc qua hệ thống lõi ngân hàng gọi REST API; mọi giao dịch ghi lên chuỗi đều bao gồm (include) bước ký giao dịch bằng ví ở phía người gửi. Node validator tham gia ba ca sử dụng đặc thù của blockchain liên minh: bỏ phiếu đồng thuận, đồng bộ block và biểu quyết quản trị (kết nạp thành viên, thêm đồng tiền, đóng băng/gỡ đóng băng tài khoản, thêm/bớt validator và node quan sát). Node quan sát của đơn vị kiểm toán chỉ đọc: đồng bộ block, tra cứu, theo dõi và tự kiểm chứng, không có quyền ghi. Người vận hành dựng mạng, khởi động/dừng node, theo dõi và chạy kiểm toán nhưng không có quyền nghiệp vụ trên chuỗi.

## 3.5. Kiến trúc tổng thể

### 3.5.1. Mô hình triển khai

Mỗi NHTW vận hành một node validator trên hạ tầng của mình. NHTM của nước nào kết nối với node của NHTW nước đó qua REST API; khoá ký nằm ở phía ngân hàng, node chỉ nhận giao dịch đã ký. Các validator nói chuyện trực tiếp với nhau qua kênh HTTP có chữ ký. Node quan sát của đơn vị kiểm toán đồng bộ block từ các validator và tự kiểm chứng, không tham gia bỏ phiếu.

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

### 3.5.2. Kiến trúc phần mềm phân tầng

Mã nguồn được chia thành năm tầng; tầng trên chỉ gọi tầng dưới. Nhờ vậy sổ cái có thể kiểm thử độc lập không cần mạng, và bộ máy đồng thuận có thể chạy trên mạng mô phỏng trong bộ nhớ thay cho HTTP thật.

```mermaid
%% Hình 6. Kiến trúc phân tầng của mã nguồn (mũi tên: tầng trên gọi tầng dưới)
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

Table: Bảng 10. Trách nhiệm của từng mô-đun

| Tầng | Mô-đun | Trách nhiệm chính |
|----|----------|------------------|
| Sổ cái | `ledger/keys.ts`, `keystore.ts`, `amount.ts` | Cặp khoá Ed25519, ký/xác minh, địa chỉ; ví mã hoá; số tiền số nguyên |
| Sổ cái | `ledger/transaction.ts` | Tạo giao dịch, kiểm tra tự thân (định dạng, chainId, mã băm, chữ ký) |
| Sổ cái | `ledger/state.ts` | Trạng thái sổ cái, quy tắc nghiệp vụ của tám loại giao dịch, stateRoot |
| Sổ cái | `ledger/mempool.ts` | Hàng đợi có trạng thái chờ, loại giao dịch hết hạn hoặc mất hiệu lực |
| Lõi chuỗi | `core/hash.ts`, `merkle.ts`, `block.ts` | JSON chuẩn hoá, SHA-256, cây Merkle, dựng và kiểm tra cấu trúc block |
| Lõi chuỗi | `core/blockchain.ts`, `storage.ts` | Sáu điều kiện chấp nhận block, chốt block, tra cứu, kiểm toán; lưu SQLite |
| Đồng thuận | `consensus/validatorSet.ts` | Quorum, số lỗi chịu được, chọn leader, mã băm tập validator |
| Đồng thuận | `consensus/vote.ts`, `proposal.ts`, `signer.ts` | Phiếu và đề xuất có chữ ký, bằng chứng chốt, bộ ký chống ký đôi |
| Đồng thuận | `consensus/engine.ts` | Bộ máy Tendermint: tám quy tắc, bộ đếm giờ, khoá, đổi vòng |
| Mạng | `network/p2p.ts`, `auth.ts`, `local.ts` | Truyền bản tin HTTP có chữ ký; mạng mô phỏng cho kiểm thử |
| Mạng | `network/node.ts`, `api.ts` | Lắp ráp node, đồng bộ; REST API, SSE, token, giới hạn tần suất |
| Vận hành | `config/*`, `main.ts`, `demo.ts` | Genesis, cấu hình node, sinh mạng mới, khởi động/dừng, demo |
| Giao diện | `cli/index.ts`, `web/*` | Công cụ dòng lệnh; giao diện web chín trang và ví |

## 3.6. Thiết kế dữ liệu

Mọi kiểu dữ liệu trao đổi giữa các tầng được khai báo tập trung trong `src/types.ts`.

### 3.6.1. Block

Table: Bảng 11. Các trường trong header của block

| Trường | Kiểu | Ý nghĩa |
|----|:-:|---------|
| chainId | chuỗi | Mã mạng; block của mạng khác bị từ chối |
| height, round | số nguyên | Chiều cao trong chuỗi và vòng đồng thuận mà block được đề xuất |
| prevHash | hex 64 ký tự | Mã băm block trước — tạo liên kết chuỗi |
| timestamp | mili-giây | Thời điểm tạo, luôn lớn hơn block trước và không vượt đồng hồ của người bỏ phiếu quá 15 giây |
| proposer | chuỗi | Mã validator đề xuất block (phải đúng leader của vòng) |
| txRoot | hex 64 ký tự | Gốc cây Merkle của các giao dịch |
| stateRoot | hex 64 ký tự | Mã băm toàn bộ sổ cái **sau** khi áp dụng block |
| validatorsHash | hex 64 ký tự | Mã băm danh sách validator đang có hiệu lực |

Ngoài header, block gồm: `hash` (mã băm của header), `proposerSignature` (chữ ký của leader lên mã băm block), `transactions` và `commitVotes` (các phiếu precommit làm bằng chứng). Hai quyết định thiết kế đáng chú ý:

- **Mã băm block chỉ tính từ header**, không gồm commitVotes. Validator ký lên mã băm block; nếu phiếu nằm trong dữ liệu được băm thì mỗi phiếu mới lại làm đổi mã băm và vô hiệu các chữ ký trước đó.
- **stateRoot nằm trong header.** Hai node trung thực áp dụng cùng một block lên cùng một trạng thái phải ra cùng stateRoot. Leader khai sai kết quả (ví dụ cộng nhầm tiền cho mình) thì stateRoot không khớp và validator trung thực bỏ phiếu NIL. Khi khởi động lại, node cũng so stateRoot để phát hiện dữ liệu trên đĩa bị hỏng.

```mermaid
%% Hình 7. Cấu trúc chuỗi block: mỗi block trỏ về mã băm block trước và mang bằng chứng đồng thuận
flowchart LR
  G["Block 0 (genesis)<br/>dựng từ genesis.json,<br/>giống hệt ở mọi node"]
  B1["Block 1<br/>prevHash = hash(Block 0)<br/>txRoot, stateRoot<br/>chữ ký leader<br/>≥ 3 phiếu precommit"]
  B2["Block 2<br/>prevHash = hash(Block 1)<br/>txRoot, stateRoot<br/>chữ ký leader<br/>≥ 3 phiếu precommit"]
  G --> B1 --> B2
```

Block genesis (chiều cao 0) được dựng **tất định** từ tệp `genesis.json` chung: cùng tệp genesis thì mọi node tính ra cùng mã băm block 0, nên không cần truyền block genesis qua mạng.

### 3.6.2. Giao dịch

Mọi giao dịch có chung phần thân: `chainId`, `type`, `from` (địa chỉ người gửi), `nonce`, `timestamp`, `payload` (nội dung riêng theo loại), `publicKey`. Chữ ký là chữ ký Ed25519 lên chuỗi JSON chuẩn hoá của phần thân; mã băm giao dịch là SHA-256 của cùng chuỗi đó. Số tiền luôn là **chuỗi số nguyên** ở đơn vị nhỏ nhất (đồng với VND, satang với THB), xử lý bằng BigInt, nên không bao giờ có sai số làm tròn của số thực.

Table: Bảng 12. Tám loại giao dịch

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

### 3.6.3. Phiếu bầu và đề xuất

Table: Bảng 13. Cấu trúc phiếu bầu và đề xuất

| Bản tin | Trường | Ghi chú |
|----|----|---------|
| Phiếu (Vote) | chainId, type (prevote/precommit), height, round, blockHash hoặc NIL, validatorId, signature | Không mang khoá công khai: người nhận tra khoá theo validatorId trong danh sách validator của sổ cái, nên không ai mạo danh được bằng cách tự gắn khoá của mình |
| Đề xuất (Proposal) | chainId, height, round, polRound, blockHash, proposer, signature, block | `polRound` = −1 với block mới, hoặc số vòng đã có polka khi đề xuất lại block cũ (Mục 2.6.2) |

### 3.6.4. Trạng thái sổ cái

Trạng thái (world state) gồm tám thành phần, tất cả được băm thành stateRoot sau mỗi block:

- **Tài khoản:** nonce và số dư theo từng đồng tiền của mỗi địa chỉ;
- **Thành viên:** mã, tên, vai trò, quốc gia, trạng thái đóng băng;
- **Đồng tiền:** mã, tên, số chữ số thập phân, bên phát hành, tổng cung;
- **Validator** và **node quan sát** đang có hiệu lực (hai thành phần);
- **Lệnh chào hoán đổi** đang mở (kèm số tiền ký quỹ);
- **Đề xuất quản trị** đang chờ (kèm danh sách validator đã đồng ý);
- **Chỉ mục paymentId:** (người gửi, paymentId) → mã giao dịch.

Mạng mẫu được khởi tạo từ genesis gồm 4 validator (`vn`, `th`, `sg`, `my`), 1 node quan sát (`auditor`), 4 NHTW (`cb-vn`, `cb-th`, `cb-sg`, `cb-my`, mỗi bên là bên phát hành của một trong bốn đồng tiền VND, THB, SGD, MYR) và 4 NHTM (`bank-vn`, `bank-th`, `bank-sg`, `bank-my`).

### 3.6.5. Lưu trữ bền vững

Mỗi node lưu dữ liệu trong một tệp SQLite (`chain.db`) ở chế độ WAL, `synchronous = FULL`.

Table: Bảng 14. Các bảng trong cơ sở dữ liệu của node

| Bảng | Nội dung |
|----|---------|
| meta | chainId, mã băm genesis — để phát hiện thư mục dữ liệu của mạng khác |
| blocks | chiều cao, mã băm, nội dung block (JSON) |
| txs | chỉ mục giao dịch: mã băm → (chiều cao, vị trí, loại) |
| tx_parties | chỉ mục lịch sử: địa chỉ liên quan → giao dịch |
| state | ảnh chụp toàn bộ sổ cái sau block mới nhất |

Khi chốt một block, node ghi **block, chỉ mục và ảnh chụp sổ cái trong cùng một giao dịch SQLite**. Mất điện giữa chừng thì hoặc có đủ cả ba, hoặc không có gì. Khi khởi động, node kiểm tra mã băm genesis trong tệp khớp `genesis.json` và stateRoot của ảnh chụp khớp block mới nhất; sai thì từ chối chạy thay vì chạy trên dữ liệu hỏng. Ngoài ra, mỗi validator có hai tệp nhỏ cho đồng thuận: `signer-state.json` (bộ ký) và `consensus-lock.json` (nhật ký khoá), trình bày ở Mục 3.8.5.

## 3.7. Thiết kế quy tắc nghiệp vụ của sổ cái

### 3.7.1. Hai lớp kiểm tra giao dịch

Mỗi giao dịch phải qua hai lớp kiểm tra. Lớp thứ nhất kiểm tra **tự thân**, không cần sổ cái: định dạng, chainId, mã băm, chữ ký, và địa chỉ người gửi khớp khoá công khai. Lớp thứ hai kiểm tra **theo sổ cái**, gồm nonce đúng bằng số kế tiếp và các quy tắc nghiệp vụ trong Bảng 15.

Table: Bảng 15. Quy tắc nghiệp vụ của từng loại giao dịch

| Loại | Điều kiện để được chấp nhận | Tác động lên sổ cái |
|----|---------|---------|
| transfer | Người gửi và người nhận là thành viên chưa bị đóng băng, khác nhau; đồng tiền tồn tại; paymentId chưa dùng; đủ số dư | Trừ người gửi, cộng người nhận, ghi chỉ mục paymentId |
| mint | Người gửi là bên phát hành của đồng tiền; hai bên là thành viên chưa bị đóng băng | Cộng người nhận, tăng tổng cung |
| burn | Người gửi là bên phát hành, chưa bị đóng băng và đủ số dư | Trừ số dư, giảm tổng cung |
| swap_offer | Hai bên là thành viên hoạt động; hai đồng tiền khác nhau và tồn tại; đủ tiền vế trả; thời hạn ở tương lai | Ký quỹ vế trả; tạo lệnh chào với mã = mã giao dịch |
| swap_accept | Lệnh chào còn mở, chưa hết hạn; người gửi đúng đối tác; hai bên chưa bị đóng băng; đủ tiền vế đối ứng | Chuyển đồng thời hai vế; đóng lệnh chào |
| swap_cancel | Lệnh chào còn mở; người gửi là bên chào hoặc đối tác, chưa bị đóng băng | Hoàn tiền ký quỹ cho bên chào; đóng lệnh chào |
| gov_propose | Người gửi là validator; hành động hợp lệ với trạng thái hiện tại | Tạo đề xuất với phiếu đồng ý đầu tiên của người đề xuất |
| gov_approve | Người gửi là validator, chưa đồng ý đề xuất này | Thêm phiếu; đủ quorum thì kiểm tra lại và thực thi hành động |

Áp dụng một block theo nguyên tắc **tất cả hoặc không**: các giao dịch được chạy lần lượt trên một *bản sao* của trạng thái. Chỉ khi mọi giao dịch hợp lệ và stateRoot khớp, bản sao mới thay thế trạng thái thật.

### 3.7.2. Hoán đổi PvP

```mermaid
%% Hình 8. Trình tự hoán đổi VND ⇄ THB hai vế đồng thời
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

Lệnh huỷ **không** kiểm tra thời hạn: nếu lệnh quá hạn mà không huỷ được thì tiền ký quỹ sẽ bị khoá vĩnh viễn.

### 3.7.3. Quản trị liên minh

Mọi thay đổi luật chơi đều là giao dịch trên chuỗi. Một validator gửi `gov_propose` với một trong bảy hành động: `add_member`, `set_frozen`, `add_currency`, `add_validator`, `remove_validator`, `add_observer`, `remove_observer`. Các validator khác gửi `gov_approve`. Khi số validator **hiện tại** đồng ý đạt quorum, hành động được **kiểm tra lại** với trạng thái lúc đó rồi thực thi ngay trong block ấy. Việc kiểm tra lại là cần thiết vì từ lúc đề xuất tới lúc đủ phiếu, sổ cái có thể đã thay đổi (ví dụ mã thành viên vừa được một đề xuất khác sử dụng).

Thêm hay bớt validator làm đổi `validatorsHash`, và **từ block kế tiếp** quorum được tính theo danh sách mới. Ví dụ thêm validator thứ 5 thì quorum tăng từ 3 lên 4. Node của validator mới chỉ cần khởi động với cùng genesis.json, tự đồng bộ chuỗi, rồi bắt đầu bỏ phiếu khi thấy mình có trong danh sách.

```mermaid
%% Hình 9. Quy trình biểu quyết đóng băng một tài khoản
sequenceDiagram
  participant V as vn
  participant T as th
  participant S as sg
  participant C as Sổ cái
  V->>C: gov_propose: đóng băng bank-th
  Note over C: Chờ — đã đồng ý: vn (1/4, cần 3)
  T->>C: gov_approve
  Note over C: Đã đồng ý: vn, th (2/4, cần 3)
  S->>C: gov_approve
  Note over C: Đủ 3/4 → kiểm tra lại → thực thi. bank-th bị đóng băng
```

## 3.8. Thiết kế giao thức đồng thuận

### 3.8.1. Chọn leader

Danh sách validator được sắp theo mã (với mạng mẫu: my, sg, th, vn). Leader của chiều cao h, vòng r là `validators[(h + r) mod N]`. Mọi node tự tính ra cùng một leader mà không cần trao đổi. Khi chiều cao tăng, quyền đề xuất xoay vòng; khi vòng tăng (leader cũ không làm việc), quyền chuyển ngay sang người kế tiếp.

### 3.8.2. Máy trạng thái của một vòng

```mermaid
%% Hình 10. Máy trạng thái của một vòng đồng thuận tại mỗi validator
stateDiagram-v2
  [*] --> Propose: bắt đầu vòng r
  Propose --> Prevote: nhận đề xuất hợp lệ → prevote block
  Propose --> Prevote: đề xuất sai hoặc trái khoá → prevote NIL
  Propose --> Prevote: hết giờ chờ đề xuất → prevote NIL
  Prevote --> Precommit: trên 2/3 prevote cho block → KHOÁ + precommit block
  Prevote --> Precommit: trên 2/3 prevote NIL hoặc hết giờ → precommit NIL
  Precommit --> Commit: trên 2/3 precommit cho block
  Precommit --> Propose: hết giờ → vòng r+1, đổi leader
  Commit --> [*]: lưu block, sang chiều cao kế tiếp
```

### 3.8.3. Bảng quy tắc của bộ máy đồng thuận

Bộ máy đồng thuận (`src/consensus/engine.ts`) xử lý theo kiểu **quy tắc trên tập bản tin**. Mỗi khi nhận đề xuất, phiếu bầu hay hết giờ, nó duyệt lại các quy tắc dưới đây theo thứ tự, áp dụng quy tắc đầu tiên thoả mãn, rồi lặp lại cho tới khi không quy tắc nào kích hoạt (hàm `applyRulesUntilStable`). Mỗi quy tắc được cài thành một hàm riêng và chỉ kích hoạt một lần cho mỗi vòng.

Table: Bảng 16. Tám quy tắc của bộ máy đồng thuận và hàm cài đặt tương ứng

| Thứ tự | Hàm | Điều kiện | Hành động |
|:-:|-----------|------------|----------|
| 1 | `tryCommitBlock` | Có trên 2/3 precommit cho block B ở bất kỳ vòng nào và đã có nội dung B | Chốt B kèm các phiếu đó; sang chiều cao kế tiếp |
| 2 | `trySkipRound` | Có phiếu của ≥ f+1 validator ở vòng r' > vòng hiện tại | Nhảy sang vòng r' |
| 3 | `tryPrevoteNewBlock` | Đang chờ đề xuất, nhận đề xuất block mới (polRound = −1) | Prevote block nếu hợp lệ **và** (chưa khoá hoặc đang khoá chính block đó); ngược lại prevote NIL |
| 4 | `tryPrevoteReproposedBlock` | Đang chờ đề xuất, nhận đề xuất lại kèm polRound, **chính mình** đã thấy 2/3 prevote ở polRound | Prevote block nếu hợp lệ **và** (vòng khoá ≤ polRound hoặc đang khoá chính block đó); ngược lại NIL |
| 5 | `armPrevoteTimer` | Đã thấy trên 2/3 prevote bất kỳ ở vòng này | Bắt đầu đếm giờ chờ prevote |
| 6 | `tryLockAndPrecommit` | Có trên 2/3 prevote cho block của đề xuất vòng này | Khoá block, precommit nó; ghi nhận validBlock; lưu khoá xuống đĩa |
| 7 | `tryPrecommitNil` | Có trên 2/3 prevote NIL | Precommit NIL |
| 8 | `armPrecommitTimer` | Đã thấy trên 2/3 precommit bất kỳ ở vòng này | Bắt đầu đếm giờ chờ precommit |

Bản tin của chiều cao cao hơn (do mạng trễ khác nhau) được giữ trong bộ đệm và xử lý lại khi node tới chiều cao đó. Node tự gửi lại đề xuất và phiếu của mình định kỳ (2 giây) để bù cho bản tin bị rơi.

**Không tạo block rỗng:** khi mạng rảnh (không có giao dịch chờ), leader không đề xuất và không ai bấm giờ, nên không sinh block rỗng và không đổi leader vô ích. Giao dịch đến thì vòng đồng thuận bắt đầu ngay.

### 3.8.4. Kịch bản phân nhánh và cách cơ chế khoá ngăn chặn

Hình 11 là đúng kịch bản mà kiểm thử `KỊCH BẢN PHÂN NHÁNH CỦA BẢN CŨ` dựng lại trên mạng mô phỏng (leader vòng 0 là sg, leader vòng 1 là th).

```mermaid
%% Hình 11. Kịch bản phân nhánh: sg đã chốt X; nhờ khoá, vòng 1 vẫn chốt lại X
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

### 3.8.5. Chống ký đôi và nhật ký khoá

Một validator trung thực có thể *vô tình* ký đôi: ví dụ node bị tắt ngay sau khi gửi phiếu, khởi động lại, quên rằng mình đã bỏ phiếu và ký một phiếu khác. Để chống điều này, hệ thống có hai cơ chế, học theo CometBFT \[8\]:

- **Bộ ký có trạng thái (`src/consensus/signer.ts`).** Mọi chữ ký đồng thuận đều đi qua bộ ký. Bộ ký ghi xuống đĩa bộ ba (chiều cao, vòng, bước) cuối cùng đã ký, cùng dữ liệu đã ký. Nó từ chối ký lùi về bước cũ; ký lại *đúng* dữ liệu cũ thì trả lại chữ ký cũ; ký *khác* dữ liệu ở cùng vị trí thì báo lỗi "từ chối ký đôi". Tệp được ghi an toàn: ghi tệp tạm, `fsync`, rồi đổi tên.
- **Nhật ký khoá (`consensus-lock.json`).** Mỗi khi khoá thay đổi, node ghi lockedRound, lockedBlock, validRound, validBlock xuống đĩa. Khởi động lại giữa chừng một chiều cao, node nạp lại khoá nên vẫn giữ cam kết cũ.

### 3.8.6. Tham số thời gian

Table: Bảng 17. Tham số mặc định của bộ máy đồng thuận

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

## 3.9. Thiết kế hàng đợi giao dịch (mempool)

Mempool giữ giao dịch đã kiểm tra, chờ vào block. Thiết kế mới khắc phục một lỗi của phiên bản trước: bản cũ sắp giao dịch theo phí, có thể đưa nonce 2 lên trước nonce 1 của cùng một người gửi, khiến block bị từ chối và mạng kẹt.

Cách làm mới: mempool giữ một **trạng thái chờ** — bản sao của sổ cái đã áp dụng thêm mọi giao dịch đang chờ. Giao dịch mới chỉ được nhận nếu áp dụng được lên trạng thái chờ đó, tức là đúng nonce kế tiếp, đủ số dư sau khi tính cả các giao dịch đang chờ trước nó, và paymentId chưa dùng. Leader lấy giao dịch theo đúng **thứ tự đến**, nên bất kỳ đoạn đầu nào của hàng đợi cũng luôn áp dụng được.

Sau mỗi block, mempool bỏ các giao dịch đã vào block, dựng lại trạng thái chờ và loại những giao dịch không còn hợp lệ (ghi lại lý do để API trả lời "bị loại vì sao"). Giới hạn: tối đa 5.000 giao dịch, 200 giao dịch mỗi người gửi, giao dịch quá 10 phút bị loại.

## 3.10. Thiết kế mạng ngang hàng và đồng bộ

**Ba loại bản tin** đi qua `POST /p2p/message`: `proposal` (đề xuất), `vote` (phiếu), `tx` (giao dịch lan truyền). Đề xuất và phiếu được gửi song song cho mọi peer. Giao dịch được gửi qua **hàng đợi tuần tự riêng cho từng peer** để giữ đúng thứ tự nonce: nếu gửi song song, các yêu cầu HTTP có thể tới sai thứ tự và peer từ chối giao dịch nonce sau. Lỗi này nhóm phát hiện khi đo hiệu năng (Mục 5.5). Ngoài ra, node lan truyền lại các giao dịch còn trong mempool mỗi 5 giây để bù cho bản tin bị mất.

**Xác thực.** Mọi yêu cầu tới `/p2p/*` phải kèm ba header: mã node, thời điểm, và chữ ký Ed25519 cho chuỗi dữ liệu gồm phương thức, đường dẫn, thời điểm, SHA-256 của nội dung. Node nhận tra khoá công khai của người gửi trong danh sách validator/node quan sát trên sổ cái. Chữ ký sai, node lạ, hoặc thời điểm lệch quá 60 giây (chống phát lại yêu cầu cũ) đều bị trả 401.

**Đồng bộ.** Định kỳ 3 giây (hoặc ngay khi thấy bản tin của chiều cao cao hơn), node hỏi chiều cao của các peer. Thấy mình tụt hậu thì tải block theo từng trang tối đa 100 block. Mỗi block tải về đi qua **đúng hàm chốt block như khi tự bỏ phiếu** (`commitBlock`), tức phải có trên 2/3 chữ ký precommit hợp lệ. Peer gửi block giả thì bị bỏ qua và node hỏi peer khác. Nhờ vậy node không cần tin bất kỳ peer nào.

## 3.11. Thiết kế chức năng kiểm toán toàn chuỗi

Kiểm toán trả lời câu hỏi: *dữ liệu đang nằm trên đĩa của node này có đúng là chuỗi mà liên minh đã đồng thuận không?* Mỗi node quan sát (và mọi node khác) tự trả lời được câu hỏi đó mà không cần tin bất kỳ ai, chỉ cần tệp `genesis.json` chung. Chức năng được cài trong hàm `verifyChain` (`core/blockchain.ts`), gọi qua `GET /verify`, lệnh `cli verify` hoặc trang Kiểm toán trên giao diện web.

**Nguyên tắc.** Kiểm toán **không tin dữ liệu đang có trong bộ nhớ** và cũng không tin ảnh chụp sổ cái đã lưu. Nó dựng lại sổ cái từ đầu bằng `genesis.json`, rồi đọc lại từng block từ SQLite và phát lại toàn bộ giao dịch.

**Các bước.**

1. Dựng trạng thái ban đầu và tập validator từ `genesis.json`; so mã băm block 0 trên đĩa với mã băm tính từ genesis. Khác nhau nghĩa là genesis đã bị thay.
2. Đọc block theo từng trang 200 block, để chuỗi dài không làm tràn bộ nhớ. Với mỗi block, kiểm tra lần lượt:
   - cấu trúc tự nhất quán: đúng chainId, mã băm block khớp header, txRoot khớp danh sách giao dịch, không có giao dịch trùng;
   - liên kết: `prevHash` bằng mã băm block trước, timestamp tăng dần;
   - quyền tạo block: `validatorsHash` khớp tập validator **tại thời điểm đó** (tập này có thể đã đổi qua biểu quyết quản trị), người đề xuất thuộc tập validator và chữ ký của người đề xuất hợp lệ. Kiểm toán không kiểm lại người đề xuất có đúng leader của (chiều cao, vòng) hay không và giới hạn số giao dịch mỗi block, vì hai điều kiện này đã được kiểm khi chốt block và bằng chứng trên 2/3 precommit ở bước sau đã đủ chứng minh block được liên minh chấp nhận;
   - bằng chứng đồng thuận: có trên 2/3 phiếu precommit hợp lệ cho đúng block này;
   - kết quả thực thi: áp dụng lại mọi giao dịch lên trạng thái đang dựng, stateRoot thu được phải bằng stateRoot ghi trong header.
3. Block hợp lệ thì trạng thái và tập validator được cập nhật để kiểm tra block kế tiếp. Gặp lỗi đầu tiên thì dừng ngay.

**Kết quả** gồm ba trường: `valid` (hợp lệ hay không), `checkedBlocks` (số block đã qua kiểm tra) và `error` dạng "Block #k: lý do" (hoặc "Block genesis đã bị thay đổi"), chỉ ra **block đầu tiên** bị sai cùng loại sai phạm. Ví dụ, sửa một số tiền trong block 1 làm mã băm giao dịch không còn khớp nội dung, nên kiểm toán báo đúng block 1 (Mục 5.4).

**Quan hệ với các cơ chế khác.** Khi khởi động, node chỉ so stateRoot của ảnh chụp với block mới nhất (Mục 3.6.5), nhanh nhưng không phát hiện được block cũ bị sửa. Kiểm toán chậm hơn (tỉ lệ với độ dài chuỗi) nhưng kiểm được toàn bộ lịch sử. Vì mỗi node tự kiểm toán bản sao của chính mình, chạy kiểm toán trên nhiều node cho phép khoanh vùng: node nào báo lỗi thì dữ liệu của node đó hỏng, và có thể xoá dữ liệu để đồng bộ lại từ các peer (Mục 3.10). Kiểm toán cục bộ không tự phát hiện được việc xoá bớt các block **cuối** chuỗi, vì phần còn lại vẫn là một chuỗi hợp lệ; trường hợp này lộ ra khi so chiều cao với các node khác qua `/network`, và node sẽ tự đồng bộ lại phần thiếu. Kiểm toán chỉ đọc nên không làm thay đổi dữ liệu; tuy nhiên hàm chạy đồng bộ trên luồng duy nhất của node, nên với chuỗi rất dài, lúc kiểm toán node sẽ tạm chậm xử lý bản tin đồng thuận. Vì vậy nên chạy kiểm toán định kỳ trên node quan sát thay vì trên validator.

## 3.12. Thiết kế chức năng theo dõi mạng thời gian thực

Chức năng này giúp người vận hành và đơn vị giám sát thấy mạng có khoẻ không và từng validator đang bỏ phiếu ra sao (yêu cầu F7). Mọi đường dẫn theo dõi đều **chỉ đọc**, không ảnh hưởng đến bộ máy đồng thuận. Dữ liệu được cung cấp theo hai cách: **hỏi định kỳ** (polling) cho trạng thái thay đổi liên tục, và **đẩy sự kiện** cho những thay đổi rời rạc.

**Dữ liệu theo dõi.**

- `GET /status`: trạng thái của chính node (mã node, vai trò, chiều cao, mã băm block mới nhất, số giao dịch đang chờ).
- `GET /network`: node **hỏi hộ** các validator khác rồi trả về một danh sách gồm mỗi node: có trực tuyến không, chiều cao, mã băm block mới nhất. Giao diện chỉ cần kết nối tới một node vẫn thấy được cả tập validator (node quan sát không nằm trong danh sách peer nên không xuất hiện ở đây). Một node có chiều cao thấp hơn hẳn là đang tụt hậu hoặc mất kết nối.
- `GET /consensus`: ảnh chụp bộ máy đồng thuận của node: chiều cao, vòng, bước hiện tại (propose/prevote/precommit), leader của vòng, quorum và số lỗi chịu được, vòng và block đang khoá, đề xuất đang xét, **danh sách prevote và precommit của từng validator** trong vòng hiện tại (bỏ cho block nào hay NIL), thống kê tích luỹ (số block đã chốt, số lần đổi vòng, số phiếu nhận, số bản tin bị từ chối, số lần phát hiện ký đôi) và 40 sự kiện đồng thuận gần nhất.
- `GET /events`: luồng Server-Sent Events. Khi kết nối, node gửi sự kiện `hello` kèm chiều cao hiện tại; mỗi lần chốt block, node đẩy sự kiện `block` gồm tóm tắt block và danh sách giao dịch (mã băm, loại, người gửi); cứ 15 giây gửi một dòng chú thích rỗng để proxy không cắt kết nối.

**Cách giao diện sử dụng.** Giao diện web mở một kết nối `/events` duy nhất cho cả ứng dụng; mỗi khi có block mới, trang đang mở được vẽ lại ngay (trừ trang Tra cứu và Kiểm toán, vốn chỉ chạy khi người dùng bấm nút). Vì trạng thái bỏ phiếu thay đổi cả *giữa* hai block, trang Tổng quan còn hỏi lại `/network`, `/consensus`, block và giao dịch mới nhất, `/mempool` mỗi 1,5 giây, nhưng chỉ khi đang mở tab này và cửa sổ đang hiển thị. Lệnh `cli watch` hỏi `/network`, `/consensus` và 6 block mới nhất mỗi giây rồi vẽ lại cả màn hình; `cli consensus` in nhật ký đồng thuận một lần.

**Lựa chọn thiết kế.** Server-Sent Events được chọn thay cho WebSocket vì luồng dữ liệu chỉ một chiều (node → người xem), chạy trên HTTP thường, trình duyệt tự kết nối lại khi mất mạng, và không cần thêm thư viện. Do `EventSource` của trình duyệt không gửi được header, khi node bật xác thực thì token được truyền qua tham số `?token=` trên địa chỉ.

## 3.13. Thiết kế REST API

Table: Bảng 18. Các nhóm đường dẫn của REST API

| Đường dẫn | Chức năng |
|------------|--------------------|
| `POST /tx` | Gửi giao dịch đã ký (giới hạn 600 giao dịch/phút cho mỗi IP) |
| `GET /txs/:hash` | Trạng thái giao dịch: đã chốt (kèm bằng chứng Merkle) / đang chờ / bị loại kèm lý do |
| `GET /payments/:from/:paymentId` | Tra lệnh thanh toán theo mã nghiệp vụ — dùng cho đối soát |
| `GET /accounts/:address` | Số dư mọi đồng tiền, nonce đã chốt, nonce kế tiếp nên dùng |
| `GET /members`, `/currencies`, `/offers`, `/proposals`, `/validators` | Danh sách thành viên (kèm số dư), đồng tiền (kèm tổng cung, ký quỹ), lệnh chào, đề xuất, validator |
| `GET /blocks`, `/blocks/:height`, `/txs?address=` | Duyệt block, xem chi tiết block, lịch sử của một địa chỉ |
| `GET /status`, `/network`, `/consensus`, `/mempool` | Trạng thái node, toàn mạng, vòng đồng thuận hiện tại, hàng đợi |
| `GET /events` | Luồng sự kiện thời gian thực (Server-Sent Events) mỗi khi có block mới |
| `GET /verify` | Phát lại và kiểm chứng toàn chuỗi |
| `GET /health` | Kiểm tra sức khoẻ cho Docker |
| `/p2p/message`, `/p2p/status`, `/p2p/blocks` | Kênh nội bộ giữa các node, bắt buộc chữ ký node |
| `/ui/` | Giao diện web |

API có thể bật xác thực bằng token (`Authorization: Bearer …`). Đường dẫn trình diễn `POST /demo/tamper/:height` chỉ tồn tại khi cấu hình bật `api.enableDemo`. Quy ước định dạng phản hồi được nêu ở Phụ lục C.

## 3.14. Luồng nghiệp vụ chính: hành trình của một lệnh thanh toán

```mermaid
%% Hình 12. Hành trình của một lệnh chuyển tiền từ hệ thống lõi tới khi được chốt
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

Tóm tắt theo mã nguồn: (1) CLI hoặc ví trên web ký giao dịch tại máy người dùng; (2) `network/api.ts` nhận qua `POST /tx`; (3) `ledger/mempool.ts` kiểm tra hai lớp; (4) `network/p2p.ts` lan truyền; (5) `consensus/engine.ts` của leader dựng và đề xuất block; (6) các validator bỏ phiếu hai vòng; (7) `core/blockchain.ts` kiểm tra sáu điều kiện và bằng chứng đồng thuận rồi ghi SQLite; (8) `ledger/state.ts` cập nhật số dư và chỉ mục paymentId.

## 3.15. Phân tích an toàn

Table: Bảng 19. Các tình huống tấn công hoặc sự cố và cơ chế xử lý

| Tình huống | Cơ chế phát hiện / ngăn chặn | Vị trí |
|-------------|------------------|-----------|
| Giả mạo người gửi tiền | Chữ ký Ed25519; địa chỉ phải khớp khoá công khai | ledger/transaction.ts |
| Ngân hàng tự "in tiền" | Chỉ bên phát hành của đồng tiền được mint; bên phát hành do liên minh chỉ định | ledger/state.ts |
| Gửi lại giao dịch cũ | Nonce tăng dần; paymentId không được dùng lại | ledger/state.ts |
| Dùng chữ ký của mạng khác | chainId nằm trong mọi dữ liệu được ký | ledger/, consensus/ |
| Đổi tiền nhưng bên kia không trả | PvP nguyên tử với ký quỹ | ledger/state.ts |
| Leader khai sai kết quả (stateRoot) | Validator tự thực thi block và so stateRoot | core/blockchain.ts |
| Node không phải leader tự đề xuất | Đề xuất và block phải có chữ ký đúng leader của (chiều cao, vòng) | consensus/proposal.ts, blockchain.ts |
| Mạng trễ gây chốt hai block khác nhau | Cơ chế khoá và đề xuất lại của Tendermint | consensus/engine.ts |
| Validator ký đôi sau khi khởi động lại | Bộ ký lưu trạng thái trên đĩa; nhật ký khoá | consensus/signer.ts |
| Người ngoài gửi phiếu / mạo danh validator | Khoá xác minh lấy từ danh sách validator trên sổ cái; phiếu trùng chỉ tính một | consensus/vote.ts |
| Người ngoài gửi bản tin nội bộ | Chữ ký node trên từng yêu cầu HTTP, lệch giờ tối đa 60 giây | network/auth.ts |
| Peer gửi block giả khi đồng bộ | Block đồng bộ phải có trên 2/3 precommit hợp lệ | core/blockchain.ts |
| Sửa trộm tệp dữ liệu của một node | Khởi động kiểm stateRoot; kiểm toán phát lại toàn chuỗi | core/blockchain.ts |
| Lộ tệp ví | Khoá được mã hoá PBKDF2 600.000 vòng + AES-256-GCM; tệp khoá quyền 0600 | ledger/keystore.ts |
| Gửi ồ ạt giao dịch làm nghẽn node | Giới hạn tần suất theo IP; mempool giới hạn 5.000 giao dịch và 200 giao dịch mỗi người gửi | network/api.ts, ledger/mempool.ts |
| Leader hỏng hoặc mất kết nối | Hết giờ → đổi vòng → leader mới | consensus/engine.ts |
| Hai node hỏng (còn 2/4) | Mạng dừng an toàn, không tạo block | consensus/engine.ts |

# CHƯƠNG 4. XÂY DỰNG VÀ TRIỂN KHAI HỆ THỐNG

## 4.1. Môi trường phát triển và cấu trúc mã nguồn

Nhóm phát triển trên Windows 11 và Linux với Node.js 22–26, Visual Studio Code, Git/GitHub và npm; phiên bản thư viện được khoá trong `package-lock.json`. Toàn bộ mã nguồn viết bằng TypeScript ở chế độ kiểm tra kiểu chặt chẽ (`strict`), kiểm tra bằng `npm run typecheck` trước mỗi lần đẩy mã.

Table: Bảng 20. Cấu trúc thư mục mã nguồn và quy mô

| Thư mục / tệp | Nội dung | Số dòng |
|----|---------|:-:|
| `src/types.ts` | Kiểu dữ liệu dùng chung: giao dịch, block, phiếu, đề xuất, genesis | 321 |
| `src/core/` | hash, merkle, block, blockchain, storage | 805 |
| `src/ledger/` | keys, amount, keystore, transaction, state, mempool | 1.636 |
| `src/consensus/` | validatorSet, vote, proposal, signer, engine | 1.264 |
| `src/network/` | auth, p2p, local, node, api | 851 |
| `src/config/` | genesis, config, testnet | 423 |
| `src/cli/index.ts` | Công cụ dòng lệnh | 1.006 |
| `src/main.ts`, `src/demo.ts` | Khởi động một node thật; demo 4 node trong một tiến trình | 335 |
| `web/` | Giao diện web: index.html, app.js, style.css | 1.628 |
| `tests/` | 66 kiểm thử tự động trong 5 tệp | 1.052 |
| `report/`, `scripts/`, `Dockerfile` | Báo cáo Markdown, script bật/tắt mạng, tạo tệp Word, đóng gói container | — |

Mỗi tệp mã nguồn mở đầu bằng một khối chú thích ghi rõ thành viên phụ trách, tệp làm gì, ai gọi nó và nó gọi ai, giúp người đọc lần theo luồng chạy giữa các tầng.

## 4.2. Cài đặt các thành phần chính

Các đoạn mã dưới đây được trích từ mã nguồn, có lược bớt một số dòng và rút gọn thông báo lỗi, để minh hoạ cách các quyết định thiết kế ở Chương 3 được hiện thực.

### 4.2.1. Sáu điều kiện để một block được chấp nhận

Hàm `check` trong `core/blockchain.ts` được dùng chung cho cả validator khi bỏ phiếu và node khi đồng bộ. Năm điều kiện đầu kiểm tra nội dung; điều kiện thứ sáu (bằng chứng đồng thuận) được kiểm tra trong `commitBlock`.

```ts
// ① tự nhất quán: cấu trúc, mã băm, txRoot, không trùng giao dịch
const structural = validateBlockStructure(block, this.chainId);
if (structural) return { error: structural };
// ② đúng vị trí trong chuỗi
if (h.height !== this.nextHeight) return { error: 'Sai chiều cao' };
if (h.prevHash !== this.latestHash) return { error: 'prevHash không khớp' };
// ③ thời gian tăng dần, không ở tương lai xa
if (h.timestamp <= this.latest.header.timestamp) return { error: 'Timestamp không tăng' };
// ④ đúng tập validator, đúng leader, chữ ký leader hợp lệ
if (h.validatorsHash !== this.vset.hash()) return { error: 'validatorsHash không khớp' };
if (!this.vset.isLeader(h.proposer, h.height, h.round)) return { error: 'không phải leader' };
if (!verifyBlockSignature(block, proposer.publicKey)) return { error: 'Chữ ký không hợp lệ' };
// ⑤ áp dụng thử lên BẢN SAO sổ cái, so stateRoot
const exec = executeBlock(block, this.state);
if (exec.state.stateRoot() !== h.stateRoot) return { error: 'stateRoot không khớp' };
// ⑥ (trong commitBlock) đủ quorum precommit hợp lệ, cùng vòng, không trùng validator
const proofErr = verifyCommitProof(
  block.commitVotes, block.hash, h.height, this.vset, this.chainId);
```

### 4.2.2. Bảng quy tắc đồng thuận và cơ chế khoá

Hàm `applyRules` trong `consensus/engine.ts` thể hiện trực tiếp Bảng 16: tám quy tắc được thử theo thứ tự, quy tắc đầu tiên kích hoạt thì dừng để duyệt lại từ đầu.

```ts
private applyRules(): boolean {
  if (this.tryCommitBlock()) return true;            // 1. đủ 2/3 precommit → chốt
  if (this.trySkipRound()) return true;              // 2. f+1 node ở vòng cao hơn → nhảy vòng
  if (this.tryPrevoteNewBlock()) return true;        // 3. prevote block mới (tôn trọng khoá)
  if (this.tryPrevoteReproposedBlock()) return true; // 4. prevote block đề xuất lại
  this.armPrevoteTimer();                            // 5. hẹn giờ chờ prevote
  if (this.tryLockAndPrecommit()) return true;       // 6. polka → KHOÁ + precommit
  if (this.tryPrecommitNil()) return true;           // 7. 2/3 NIL → precommit NIL
  this.armPrecommitTimer();                          // 8. hẹn giờ chờ precommit
  return false;
}
```

Điều kiện khoá trong quy tắc 3 chỉ là một biểu thức nhưng quyết định tính an toàn của cả hệ thống:

```ts
const lockAllowsVote =
  this.lockedRound === -1 || this.lockedBlock?.hash === proposal.blockHash;
```

Trong quy tắc 6, khi đếm đủ quorum prevote cho block đề xuất, validator ghi lại `lockedBlock`, `lockedRound`, `validBlock`, `validRound` rồi gọi `saveLock()` để lưu xuống `consensus-lock.json` trước khi gửi precommit.

### 4.2.3. Áp dụng giao dịch và hoán đổi PvP

Hàm `applyTransaction` trong `ledger/state.ts` gộp hai lớp kiểm tra, và chỉ tăng nonce khi giao dịch thực thi thành công:

```ts
applyTransaction(tx: Transaction, ctx: TxContext): string | null {
  // ① Lớp 1: định dạng, mã mạng, mã băm, chữ ký
  const invalid = validateTransaction(tx, this.chainId);
  if (invalid) return invalid;
  // ② Chống gửi lại giao dịch cũ: nonce phải đúng số kế tiếp
  const nonce = this.getNonce(tx.from);
  if (tx.nonce !== nonce) return `Nonce sai: cần ${nonce}, nhận ${tx.nonce}`;
  // ③ Lớp 2: quy tắc nghiệp vụ
  const rejectedReason = this.execute(tx, ctx);
  if (rejectedReason) return rejectedReason;
  // ④ Thành công thì tăng nonce
  this.getOrCreateAccount(tx.from).nonce += 1;
  return null;
}
```

Hàm `applySwapAccept` tách rõ phần **kiểm tra** và phần **ghi**: mọi điều kiện được kiểm tra trước, chỉ khi tất cả đều thoả mới ghi cả hai vế. Vế của bên chào không bị trừ lần nữa vì đã bị trừ từ lúc ký quỹ.

```ts
// KIỂM TRA
if (!offer) return 'Lệnh chào không tồn tại hoặc đã đóng';
if (offer.counterparty !== tx.from) return 'Chỉ đối tác được chỉ định mới chấp nhận được';
if (ctx.time > offer.expiresAt) return 'Lệnh chào đã hết hạn';
if (isLess(balance, receive.amount)) return 'Số dư không đủ — không vế nào được chuyển';
// GHI — hai vế đổi chủ cùng lúc
this.debit(tx.from, receive.currency, receive.amount);
this.credit(offer.maker, receive.currency, receive.amount);
this.credit(tx.from, give.currency, give.amount);
this.offers.delete(offer.id);
```

### 4.2.4. Biểu quyết quản trị

Hàm `recordApproval` chỉ đếm phiếu của **validator hiện tại**, và kiểm tra lại hành động trước khi thực thi:

```ts
let votes = 0;
for (const validator of this.validators) {
  if (proposal.approvals.includes(validator.id)) votes += 1;
}
if (votes < this.govQuorum()) {            // chưa đủ phiếu → lưu lại, chờ thêm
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

Hàm `add` trong `ledger/mempool.ts` từ chối sớm mọi giao dịch không thể vào block, nhờ chạy thử trên trạng thái chờ:

```ts
if (this.queue.length >= this.opts.maxSize) return 'Hàng đợi đã đầy, thử lại sau';
const invalid = validateTransaction(tx, this.deps.chainId); // lớp 1
if (invalid) return invalid;
const waitingFromSender =
  this.queue.filter((waiting) => waiting.tx.from === tx.from).length;
if (waitingFromSender >= this.opts.maxPerSender) return 'Quá nhiều giao dịch chờ';
// lớp 2: chạy thử trên trạng thái chờ
const rejectedReason = this.pending.applyTransaction(tx, this.deps.nextContext());
if (rejectedReason) return rejectedReason;
this.queue.push({ tx: tx, addedAt: this.now() });
```

## 4.3. Dựng và chạy mạng

Lệnh `npm run testnet` sinh toàn bộ cấu hình trong thư mục `testnet/`. Mọi khoá được sinh **ngẫu nhiên** bằng bộ sinh số ngẫu nhiên mật mã của hệ điều hành, nên mỗi lần chạy là một mạng hoàn toàn mới.

Table: Bảng 21. Các tệp sinh ra khi dựng mạng

| Tệp | Nội dung | Ai giữ |
|-----------|-------------|--------|
| genesis.json | chainId, thời điểm bắt đầu, tham số, validator, node quan sát, thành viên, đồng tiền | Giống hệt ở mọi node |
| nodes/&lt;id&gt;/config.json | Mã node, cổng, địa chỉ peer, tham số đồng thuận | Riêng từng node |
| nodes/&lt;id&gt;/config.docker.json | Như trên nhưng địa chỉ peer theo tên container | Riêng từng node |
| nodes/&lt;id&gt;/node-key.json | Khoá ký của node (quyền 0600) | Chỉ máy chủ của node đó |
| wallets/&lt;mã&gt;.json | Khoá của tổ chức, mã hoá bằng mật khẩu | Chỉ tổ chức đó |
| docker-compose.yml | Khai báo 5 container | Người vận hành |

Thư mục `testnet/` chứa khoá bí mật nên đã được đưa vào `.gitignore`.

Table: Bảng 22. Các cách chạy hệ thống

| Cách chạy | Lệnh | Dùng khi |
|----|------|------|
| Demo tường thuật | `npm run demo` | Trình bày nhanh 8 màn trong khoảng 30 giây, không cần cấu hình |
| Nhiều tiến trình trên một máy | `npm run testnet` rồi `npm run start:all` | Chạy thật 5 node, mỗi node một tiến trình, dữ liệu trong testnet/nodes/&lt;id&gt;/data |
| Docker Compose | `docker compose -f testnet/docker-compose.yml up -d --build` | Mỗi node một container, tự khởi động lại khi lỗi, có kiểm tra sức khoẻ |
| Nhiều máy thật | Chép genesis.json + thư mục node tương ứng sang từng máy, sửa địa chỉ peer, chạy `npm run node -- config.json` | Triển khai cho các tổ chức khác nhau |

Node dừng an toàn khi nhận tín hiệu SIGINT/SIGTERM: dừng bộ máy đồng thuận, đóng cổng API rồi đóng cơ sở dữ liệu, nên khởi động lại không mất gì.

## 4.4. Công cụ dòng lệnh

CLI ký giao dịch ngay trên máy người dùng rồi mới gửi lên node, nên khoá bí mật không bao giờ đi qua mạng. Ví được chỉ định bằng mã tổ chức (`--from bank-vn`), mật khẩu nhập ẩn hoặc lấy từ biến môi trường. Sau khi gửi, CLI chờ và báo giao dịch đã chốt ở block nào.

Table: Bảng 23. Các lệnh chính của CLI

| Nhóm | Lệnh |
|----|---------|
| Dựng mạng | `testnet`, `keygen` |
| Giao dịch | `mint`, `burn`, `transfer`, `swap-offer`, `swap-accept`, `swap-cancel`, `gov-propose`, `gov-approve` |
| Tra cứu | `status`, `network`, `watch`, `consensus`, `verify`, `members`, `balances`, `currencies`, `offers`, `proposals`, `blocks`, `block`, `tx`, `payment`, `history` |
| Trình diễn | `tamper`, `scenario` (chạy trọn kịch bản: phát hành → chuyển tiền → PvP thành công và thất bại → kiểm toán) |

## 4.5. Giao diện web và ví trong trình duyệt

Mỗi node phục vụ một giao diện web tại `/ui/`. Giao diện gồm chín trang: tổng quan, thành viên và số dư, đồng tiền, hoán đổi, quản trị, khối, tra cứu, ví, kiểm toán. Trang tổng quan (Hình 13) hiện trạng thái các node, vòng bỏ phiếu đang diễn ra (từng validator đã prevote/precommit cho block nào), nhật ký đồng thuận và các khối mới nhất. Trang được cập nhật ngay khi có block mới qua luồng sự kiện `/events`.

Trang **Ví** (Hình 14) cho phép mở tệp ví mã hoá ngay trong trình duyệt. Trình duyệt giải mã khoá bằng WebCrypto (PBKDF2 + AES-GCM), tạo giao dịch với **đúng định dạng JSON chuẩn hoá** như phía máy chủ, ký bằng Ed25519 của WebCrypto và gửi lên node. Khoá bí mật chỉ tồn tại trong bộ nhớ của trang dưới dạng khoá không trích xuất được. Ví hiện đúng chức năng theo vai trò: NHTM có chuyển tiền và hoán đổi; NHTW có thêm phát hành/thu hồi; khoá node validator có đề xuất và biểu quyết quản trị.

Trang **Khối** (Hình 15) cho xem chi tiết từng block: các mã băm trong header, chữ ký của leader, danh sách chữ ký precommit làm bằng chứng đồng thuận và nội dung từng giao dịch.

![Hình 13. Trang tổng quan: trạng thái node, vòng bỏ phiếu hiện tại, khối và giao dịch mới nhất](images/ui-tong-quan.png)

![Hình 14. Trang ví: giao dịch được ký ngay trong trình duyệt và chốt sau dưới 1 giây](images/ui-vi.png)

![Hình 15. Trang khối: header, bằng chứng đồng thuận và giao dịch của một block](images/ui-khoi.png)

## 4.6. Kịch bản trình diễn xuyên suốt

Kịch bản dưới đây được dùng khi bảo vệ đề tài, đi qua toàn bộ chức năng và các tình huống lỗi:

1. **Chuẩn bị:** `npm run testnet -- --force`, `npm run start:all`; mở `cli watch` và giao diện web tại `http://127.0.0.1:4001/ui/`.
2. **Phát hành:** `cb-vn` phát hành 5 tỷ VND cho `bank-vn`, `cb-th` phát hành 10 triệu THB cho `bank-th`; trang Đồng tiền thấy tổng cung tăng. Thử cho `bank-vn` tự phát hành → bị từ chối.
3. **Chuyển tiền:** `bank-vn` chuyển 250 triệu VND cho `bank-th` với paymentId `INV-001`; gửi lại cùng paymentId → bị từ chối "đã dùng".
4. **PvP thành công:** `bank-vn` chào đổi 1 tỷ VND lấy 1.300.000 THB; xem tiền bị ký quỹ; `bank-th` chấp nhận → hai vế chuyển cùng lúc.
5. **PvP thất bại:** chào một lệnh mà bên kia không đủ tiền → chấp nhận bị từ chối, không vế nào chuyển; huỷ → hoàn đủ tiền ký quỹ.
6. **Cấu trúc block:** `cli block latest` chỉ header, txRoot, chữ ký precommit; `cli tx <hash>` cho bằng chứng Merkle.
7. **Đồng thuận:** trên `cli watch` thấy từng bước ① đề xuất ② prevote ③ precommit ④ chốt. Tắt node đang là leader → hết giờ, đổi leader, vẫn chốt với 3 chữ ký.
8. **Khôi phục:** bật lại node vừa tắt → node nạp từ SQLite và tự đồng bộ phần thiếu.
9. **Kiểm toán:** sửa trộm một con số trong block 1 trên node quan sát (`tamper 1`) → `verify` chỉ ra đúng block bị sửa; các node khác vẫn hợp lệ.
10. **Quản trị:** `vn` đề xuất đóng băng `bank-th`, `th` và `sg` phê duyệt → đủ 3/4 thì `bank-th` không gửi/nhận được tiền.
11. **Kết thúc:** chạy `npm test` (66 kiểm thử) và trình bày kết luận.

# CHƯƠNG 5. KIỂM THỬ VÀ ĐÁNH GIÁ THỰC NGHIỆM

## 5.1. Chiến lược kiểm thử

Chiến lược kiểm thử được chia làm ba lớp, mỗi lớp nhắm vào một loại lỗi khác nhau:

Table: Bảng 24. Ba lớp kiểm thử

| Lớp | Phạm vi | Môi trường | Loại lỗi nhắm tới |
|----|----|----|----|
| Kiểm thử đơn vị | Sổ cái, cấu trúc dữ liệu, phiếu, đề xuất, bộ ký, điều kiện block, lưu trữ | Trong bộ nhớ hoặc SQLite tạm | Sai quy tắc nghiệp vụ, sai định dạng, sai chữ ký, mất dữ liệu |
| Kiểm thử mô phỏng mạng | Bộ máy đồng thuận 4 node | Mạng mô phỏng trong bộ nhớ, **giả lập mất bản tin theo kịch bản**, tắt/bật node, chặn đồng bộ | Phân nhánh, kẹt mạng, xử lý leader lỗi, thứ tự nonce |
| Kiểm thử tích hợp | 5 node HTTP thật với SQLite | Tiến trình kiểm thử mở 5 cổng HTTP thật | Lỗi xác thực P2P, API, khởi động lại và đồng bộ, sinh cấu hình |

Mạng mô phỏng cho phép dựng chính xác những tình huống hiếm gặp ngoài thực tế, ví dụ: "làm rơi mọi phiếu precommit vòng 0 của sg". Bên cạnh kiểm thử tự động, nhóm còn thực hiện kiểm thử đột biến (Mục 5.3) và chạy thật trên nhiều tiến trình, Docker (Mục 5.4). Danh sách đầy đủ 66 ca kiểm thử kèm kết quả kỳ vọng nằm ở Phụ lục A.

## 5.2. Kết quả kiểm thử tự động

Toàn bộ kiểm thử chạy bằng `npm test`; kiểm tra kiểu tĩnh bằng `npm run typecheck`. Bộ kiểm thử được chạy lặp lại nhiều lần liên tiếp để bảo đảm không có kiểm thử "lúc đạt lúc không" (các kiểm thử mạng phụ thuộc thời gian). Lần chạy gần nhất ghi trong báo cáo: ngày 30/12/2026, Windows 11, Node.js 26.14, Vitest 3.2 — 5/5 tệp và 66/66 ca đạt trong 6,9 giây; `tsc --noEmit` không báo lỗi. Riêng phép kiểm quyền tệp 0600 chỉ có hiệu lực trên Linux và macOS; trên Windows phép kiểm này được bỏ qua.

Table: Bảng 25. Kết quả kiểm thử tự động

| Tệp kiểm thử | Phụ trách | Nội dung | Số ca | Kết quả |
|---------|--------|-----------|:--:|:----:|
| tests/consensus.test.ts | Nguyễn Hồng Phúc | Phiếu, đề xuất, bộ ký, mô phỏng 4 node | 12 | Đạt 12/12 |
| tests/core.test.ts | Nguyễn Hồng Phúc | Điều kiện chấp nhận block, SQLite, kiểm toán | 12 | Đạt 12/12 |
| tests/ledger.test.ts | Nguyễn Hải Ninh | Giao dịch, nghiệp vụ, PvP, quản trị, mempool, ví | 30 | Đạt 30/30 |
| tests/structures.test.ts | Nguyễn Hữu Quân | Băm, Merkle, công thức tập validator | 4 | Đạt 4/4 |
| tests/network.test.ts | Trần Văn Hồng Quân | Mạng HTTP thật 5 node, xác thực, API, dựng mạng | 8 | Đạt 8/8 |
| **Tổng** | | | **66** | **Đạt 66/66** |

## 5.3. Kiểm chứng cơ chế khoá bằng kiểm thử đột biến

Một kiểm thử chỉ có giá trị khi nó thất bại lúc mã sai. Nhóm kiểm chứng điều này cho kiểm thử quan trọng nhất (kịch bản phân nhánh ở Hình 11) bằng **kiểm thử đột biến**: tạm thời vô hiệu hoá các dòng cài đặt cơ chế khoá (leader không đề xuất lại validBlock; validator bỏ qua điều kiện khoá khi prevote) rồi chạy lại.

Table: Bảng 26. Kết quả kiểm thử đột biến cơ chế khoá

| Phiên bản | Kết quả kiểm thử | Ý nghĩa |
|----|----|---------|
| Có cơ chế khoá (mã thật) | Đạt — cả 4 node có cùng block X ở chiều cao 1; th ghi nhật ký "đề xuất LẠI" | Khoá ngăn được phân nhánh |
| Tắt cơ chế khoá | **Thất bại** — sg giữ block `91cbed8a…`, th/vn/my giữ block `8d93d6ef…` ở cùng chiều cao 1 | Kiểm thử phát hiện đúng lỗi phân nhánh của phiên bản trước |

## 5.4. Chạy thật trên nhiều tiến trình và Docker

Ngoài kiểm thử tự động, nhóm chạy hệ thống theo đúng cách triển khai: sinh mạng mới bằng `npm run testnet`, khởi động 5 tiến trình node (4 validator + 1 node quan sát) và thao tác bằng CLI, giao diện web và Docker.

Table: Bảng 27. Kịch bản chạy thật và kết quả quan sát

| Kịch bản | Kết quả quan sát |
|----|---------|
| `npm run cli -- scenario`: NHTW phát hành → chuyển 250 triệu VND sang Thái Lan → gửi trùng paymentId → PvP 1 tỷ VND lấy 1,3 triệu THB → PvP thiếu tiền → huỷ → kiểm toán | Mỗi giao dịch chốt sau 0,4–0,8 giây; lệnh trùng bị từ chối với lý do rõ ràng; PvP thiếu tiền bị từ chối, không vế nào chuyển; huỷ hoàn đủ tiền ký quỹ; kiểm toán báo chuỗi hợp lệ |
| Tắt hẳn tiến trình node th, chuyển tiền | Mạng còn 3/4 node, giao dịch vẫn chốt trong 0,4 giây với 3 chữ ký |
| Khởi động lại node th | Node nạp lại chiều cao 10 từ SQLite, tự tải 1 block còn thiếu (đã kiểm đủ chữ ký), cả 4 node cùng mã băm |
| Mở ví bank-vn trên giao diện web (Chrome headless), chuyển tiền và chào hoán đổi | Giao dịch ký bằng WebCrypto được node chấp nhận và chốt sau 0,4–0,8 giây; không có lỗi trên console |
| Dựng image Docker, chạy `docker compose up` với dữ liệu sẵn có | 5 container khởi động, trạng thái healthy, tiếp tục từ chiều cao 13 và chốt block mới |
| Sửa trộm số tiền trong block 1 trên node quan sát rồi kiểm toán | Node đó báo "Block #1: Hash giao dịch không khớp nội dung"; các node khác vẫn hợp lệ |

## 5.5. Đo hiệu năng sơ bộ

**Phương pháp đo:** một máy tính cá nhân chạy Linux, 5 tiến trình node, mạng nội bộ của máy (localhost). Chương trình đo gửi liên tiếp giao dịch chuyển tiền từ hai ngân hàng qua hai node khác nhau và đo thời gian từ lúc gửi giao dịch đầu tiên tới khi giao dịch cuối cùng được chốt. Thông lượng = số giao dịch / tổng thời gian tới khi chốt hết.

Table: Bảng 28. Kết quả đo hiệu năng

| Số giao dịch | Thời gian gửi | Tổng thời gian tới khi chốt hết | Số block | Thông lượng |
|:-:|:-:|:-:|:-:|:-:|
| 200 | 0,53 giây | 1,21 giây | 2 | ≈ 165 giao dịch/giây |
| 380 | 0,82 giây | 1,92 giây | 3 | ≈ 198 giao dịch/giây |

Lần đo đầu tiên (trước khi sửa) cho thấy 200 giao dịch mất tới 7,2 giây. Nhật ký cho thấy leader của một chiều cao có hàng đợi rỗng nên không đề xuất, các node khác phải chờ hết 3 giây rồi đổi vòng. Nguyên nhân: giao dịch được lan truyền bằng nhiều yêu cầu HTTP song song nên tới nơi sai thứ tự nonce và bị peer từ chối. Sau khi chuyển sang hàng đợi tuần tự cho từng peer (Mục 3.10), không còn vòng nào hết giờ và thông lượng đạt khoảng 165–198 giao dịch/giây.

Ở mức này, giới hạn nằm ở tốc độ gửi của chương trình đo và nhịp block (chờ gom 300 ms + nghỉ 300 ms, tối đa 200 giao dịch/block). Đây là số đo trên một máy, chỉ mang tính tham khảo; triển khai qua nhiều quốc gia sẽ có độ trễ mạng lớn hơn đáng kể, và mỗi block cần O(N²) bản tin phiếu nên thông lượng sẽ giảm khi tăng số validator.

## 5.6. Đối chiếu câu hỏi nghiên cứu với bằng chứng

Table: Bảng 29. Đối chiếu câu hỏi nghiên cứu và bằng chứng thực nghiệm

| Câu hỏi | Kết luận | Bằng chứng |
|-----|------------|----------|
| RQ1 — An toàn | Đạt: không có hai block khác nhau ở cùng chiều cao trong mọi kịch bản kiểm thử, kể cả khi mất bản tin precommit | Kiểm thử kịch bản phân nhánh (CS-10) và precommit bị rơi (CS-09); kiểm thử đột biến (Bảng 26); bằng chứng chốt (CS-02, CO-02, CO-03) |
| RQ2 — Chịu lỗi | Đạt: 1 node hỏng (kể cả leader) mạng vẫn chốt; 2 node hỏng mạng dừng, không tạo block sai | CS-07, CS-08; chạy thật tắt node th (Bảng 27) |
| RQ3 — Đúng nghiệp vụ | Đạt: chỉ bên phát hành tạo được tiền; paymentId không ghi trùng; PvP không bao giờ chuyển một vế; tổng cung luôn bằng số dư + ký quỹ | LE-07 đến LE-19 (Phụ lục A) |
| RQ4 — Khả thi | Đạt trong phạm vi một máy: chạy 5 tiến trình và 5 container, khôi phục sau khởi động lại, chốt 0,4–0,8 giây | NW-01, NW-05; Bảng 27, Bảng 28 |

## 5.7. So sánh với phiên bản trước

Table: Bảng 30. Những điểm phiên bản trước còn thiếu và cách phiên bản này khắc phục

| Phiên bản trước | Hậu quả | Phiên bản này |
|---------|---------|----------|
| Không có cơ chế khoá | Mạng trễ có thể chốt hai block khác nhau ở cùng chiều cao | Tendermint đầy đủ, có khoá và đề xuất lại |
| Đề xuất block không có chữ ký | Không xác định được block có thật do leader gửi | Đề xuất và block đều có chữ ký leader |
| Mempool sắp theo phí, phá thứ tự nonce | Leader dựng block không hợp lệ, mạng kẹt | Trạng thái chờ, lấy theo thứ tự đến |
| Số tiền kiểu số thực | Sai số làm tròn | Số nguyên dạng chuỗi, xử lý bằng BigInt |
| Không có mã mạng trong chữ ký | Chữ ký dùng lại được trên mạng khác | chainId trong mọi dữ liệu ký |
| Kênh /p2p mở cho mọi người | Ai cũng gửi được phiếu, đề xuất giả vào node | Mọi yêu cầu P2P phải có chữ ký node |
| Khoá validator suy ra từ mã nguồn | Ai đọc mã nguồn cũng ký được thay validator | Khoá ngẫu nhiên trong tệp riêng, ví mã hoá bằng mật khẩu |
| Dữ liệu chỉ trong bộ nhớ | Tắt node là mất toàn bộ chuỗi | SQLite, ghi nguyên tử, kiểm tra khi khởi động |
| Đồng bộ tải cả chuỗi một lần | Chuỗi dài thì quá tải | Tải theo trang 100 block |
| Thời gian chờ cố định 5 giây | Mạng chậm thì đổi vòng mãi không chốt | Thời gian chờ tăng dần theo vòng |
| Chỉ có một đồng tiền và chuyển tiền đơn giản | Chưa gắn với bài toán thực tế | Đa tiền tệ, PvP, quản trị liên minh, API |
| Chỉ có CLI | Khó trình diễn và sử dụng | Giao diện web có ví, Docker |

# CHƯƠNG 6. KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN

## 6.1. Mức độ đáp ứng mục tiêu

Nhóm đã xây dựng một blockchain liên minh hoàn chỉnh bằng TypeScript, áp dụng cho bài toán thanh toán liên ngân hàng xuyên biên giới đa tiền tệ. Trọng tâm của đề tài là **cơ chế voting đồng thuận**: thuật toán Tendermint với hai vòng bỏ phiếu, ngưỡng 2/3 và cơ chế khoá. Mỗi block chỉ được ghi khi có ít nhất 3/4 validator ký, và tập chữ ký được lưu kèm block làm bằng chứng để ai cũng tự kiểm chứng được.

Table: Bảng 31. Mức độ đáp ứng các mục tiêu đề ra

| Mục tiêu | Mức độ | Bằng chứng |
|----|:-:|----|
| Thành phần lõi blockchain (băm, Merkle, block, chữ ký, sổ cái, mempool) | Hoàn thành | Kiểm thử ST-01 đến ST-04, LE-01 đến LE-06, LE-25 đến LE-28 |
| Tendermint đầy đủ, chịu f = 1 lỗi, không phân nhánh | Hoàn thành | Kiểm thử CS-01 đến CS-12; kiểm thử đột biến |
| Lưu trữ bền vững, P2P có xác thực, đồng bộ tự kiểm chứng | Hoàn thành | CO-09 đến CO-12, NW-02, NW-05 |
| Triển khai được: nhiều tiến trình, Docker, khoá ngẫu nhiên | Hoàn thành | NW-08; chạy thật (Bảng 27) |
| Đa tiền tệ, mỗi đồng tiền một bên phát hành | Hoàn thành | LE-07 đến LE-09 |
| Chuyển tiền có paymentId chống ghi trùng | Hoàn thành | LE-10 đến LE-14 |
| PvP nguyên tử có ký quỹ và thời hạn | Hoàn thành | LE-15 đến LE-19 |
| Quản trị liên minh bằng biểu quyết trên 2/3 | Hoàn thành | LE-20 đến LE-24 |
| REST API, CLI, giao diện web có ví | Hoàn thành | NW-03, NW-04, NW-07; chạy thật giao diện (Bảng 27) |
| Hiệu năng ở mức giây | Đạt trên một máy | Bảng 28 (chưa đo trên nhiều máy thật) |

Kết quả kiểm thử và chạy thật cho thấy hệ thống đạt các tính chất đã đặt ra: **an toàn** (không phân nhánh, kể cả trong kịch bản mất bản tin gây phân nhánh ở phiên bản trước); **chịu lỗi** (tiếp tục chốt khi một node hỏng, dừng an toàn khi còn dưới quorum); **bền vững và kiểm chứng được** (dữ liệu sống sót qua khởi động lại, mọi sửa đổi nội dung block đều bị kiểm toán phát hiện); **đúng nghiệp vụ** và **triển khai được**.

## 6.2. Đánh đổi và hạn chế của giải pháp

- **Quyền riêng tư.** Mọi thành viên thấy mọi giao dịch, kể cả số dư của ngân hàng khác. Ngân hàng thật khó chấp nhận điều này. Các dự án thực tế dùng kênh riêng, mã hoá hoặc bằng chứng không tiết lộ (zero-knowledge).
- **Hiệu ứng mạng và mô hình kinh doanh.** Hệ thống chỉ có giá trị khi đủ nhiều ngân hàng tham gia. Nhiều liên minh blockchain ngân hàng trước đây đã dừng vì không đạt quy mô. Các giải pháp không dùng blockchain như Project Nexus \[6\] cũng là lựa chọn cạnh tranh.
- **Pháp lý.** Cần khung pháp lý về tính chung cuộc của thanh toán (settlement finality), địa vị pháp lý của token, và cơ chế giải quyết tranh chấp giữa các quốc gia.
- **Bảo mật vận hành.** Kênh truyền chưa mã hoá TLS (hiện chỉ xác thực bằng chữ ký); khoá node lưu trong tệp thay vì thiết bị bảo mật phần cứng (HSM); chưa có cơ chế xử phạt validator ký đôi (mới phát hiện và ghi nhật ký).
- **Thay đổi tập validator** có hiệu lực ngay từ block kế tiếp. Hệ thống thật nên có độ trễ để node mới kịp đồng bộ.
- **Quy mô.** Mỗi block cần O(N²) bản tin phiếu; phù hợp với vài chục validator (đủ cho liên minh NHTW), không phù hợp cho hàng nghìn node.
- **Nghiệp vụ.** Chưa có cơ chế tiết kiệm thanh khoản (bù trừ, hàng đợi thanh toán), chưa ánh xạ chuẩn điện ISO 20022, tỷ giá hoàn toàn thoả thuận ngoài chuỗi.
- **Phạm vi đánh giá.** Hiệu năng mới đo trên một máy; chưa thử nghiệm độ trễ mạng diện rộng và chưa có kiểm thử tải kéo dài.

## 6.3. Rủi ro và biện pháp giảm thiểu

Table: Bảng 32. Rủi ro triển khai và biện pháp kiểm soát

| Rủi ro | Ảnh hưởng | Biện pháp |
|----|----|----|
| Từ 2 validator trở lên bị chiếm quyền | Có thể chốt block sai (vượt giả định f = 1) | Tăng số validator; khoá node trong HSM; giám sát chữ ký bất thường; bổ sung xử phạt |
| Lộ khoá của NHTW | Phát hành token trái phép đồng tiền đó | Ví mã hoá; tách khoá phát hành khỏi máy chủ node; quản trị có thể đóng băng tài khoản |
| Mạng chập chờn kéo dài | Mạng dừng chốt (ưu tiên an toàn) | Thời gian chờ tăng dần; gửi lại bản tin; đồng bộ tự động khi kết nối lại |
| Hỏng dữ liệu trên đĩa | Node chạy trên dữ liệu sai | Kiểm stateRoot khi khởi động; kiểm toán phát lại toàn chuỗi; đồng bộ lại từ peer |
| Sai lệch đồng hồ giữa các node | Block bị bầu NIL, chậm chốt | Giới hạn lệch 15 giây cho block, 60 giây cho yêu cầu P2P; đồng bộ NTP |
| Thay đổi định dạng dữ liệu giữa các thành viên | Các mô-đun không tương thích | Khoá kiểu dữ liệu trong `src/types.ts`; chạy typecheck và toàn bộ kiểm thử trước khi đẩy mã |

## 6.4. Hướng phát triển

- Mã hoá kênh truyền bằng TLS hai chiều; hỗ trợ HSM cho khoá node và khoá NHTW.
- Ghi nhận bằng chứng ký đôi lên chuỗi và cơ chế xử lý validator vi phạm.
- Quyền riêng tư: mã hoá nội dung giao dịch, chỉ hai bên và cơ quan giám sát đọc được.
- Ánh xạ giao dịch sang/từ điện ISO 20022 (pacs.008, pacs.009) để tích hợp trực tiếp với hệ thống lõi và hệ thống RTGS của từng nước.
- Cơ chế tiết kiệm thanh khoản và hàng đợi thanh toán có ưu tiên.
- Chữ ký gộp (BLS) để giảm kích thước bằng chứng đồng thuận; ảnh chụp trạng thái để node mới đồng bộ nhanh.
- Thay đổi tập validator có độ trễ (hiệu lực sau một số block) và thử nghiệm triển khai trên nhiều máy ở các vùng mạng khác nhau để đo độ trễ thực tế.

## 6.5. Kết luận

Đề tài đã hiện thực được yêu cầu "blockchain mini có cơ chế voting đồng thuận" ở mức một hệ thống chạy được như mạng thật: bốn validator độc lập, mỗi block cần ba chữ ký qua hai vòng bỏ phiếu, chịu được một node lỗi mà không phân nhánh. Việc đặt cơ chế đồng thuận vào bài toán thanh toán liên ngân hàng xuyên biên giới cho thấy rõ ý nghĩa của sổ cái phân tán: không quốc gia nào một mình kiểm soát hạ tầng, mọi thay đổi đều cần đa số 2/3 và ai cũng tự kiểm chứng được lịch sử. Đồng thời, nhóm cũng nhận thức rõ khoảng cách giữa một nguyên mẫu học thuật và hệ thống thanh toán thật, thể hiện qua các hạn chế về quyền riêng tư, bảo mật vận hành và khung pháp lý đã nêu.

# TÀI LIỆU THAM KHẢO

\[1\] Committee on Payments and Market Infrastructures (CPMI), "Enhancing cross-border payments: building blocks of a global roadmap", Bank for International Settlements, 2020.

\[2\] Financial Stability Board, "Enhancing Cross-border Payments: Stage 3 roadmap", 2020.

\[3\] BIS Innovation Hub, Reserve Bank of Australia, Bank Negara Malaysia, Monetary Authority of Singapore, South African Reserve Bank, "Project Dunbar: International settlements using multi-CBDCs", 2022.

\[4\] BIS Innovation Hub, Hong Kong Monetary Authority, Bank of Thailand, Digital Currency Institute of the People's Bank of China, Central Bank of the UAE, "Project mBridge: Connecting economies through CBDC", 2022.

\[5\] CLS Group, "Currencies" (danh sách đồng tiền được thanh toán qua CLSSettlement), https://www.cls-group.com.

\[6\] BIS Innovation Hub, "Nexus: a blueprint for instant cross-border payments", Bank for International Settlements, 2021.

\[7\] E. Androulaki và cộng sự, "Hyperledger Fabric: A Distributed Operating System for Permissioned Blockchains", *Proceedings of the Thirteenth EuroSys Conference*, 2018.

\[8\] CometBFT, "CometBFT Documentation" (các mục Consensus, Validators, Write-Ahead Log), https://docs.cometbft.com.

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

Phụ lục liệt kê toàn bộ 66 ca kiểm thử tự động theo từng tệp. Mã ca gồm tiền tố theo tệp (CS: đồng thuận, CO: lõi chuỗi, LE: sổ cái, ST: cấu trúc dữ liệu, NW: mạng) và số thứ tự theo vị trí trong tệp. Cột kết quả ghi theo lần chạy ngày 30/12/2026 (Mục 5.2).

Table: Bảng 33. Kiểm thử đồng thuận (tests/consensus.test.ts)

| Mã | Kịch bản | Kết quả kỳ vọng | Kết quả |
|:-:|------|------|:-:|
| CS-01 | Phiếu hợp lệ; phiếu bị sửa, của người ngoài, hoặc sai mạng | Chấp nhận phiếu hợp lệ, từ chối ba loại phiếu sai | Đạt |
| CS-02 | Bằng chứng chốt với số phiếu khác nhau | Cần ≥ 3 precommit cùng vòng, không trùng người | Đạt |
| CS-03 | Đề xuất của node không phải leader; đề xuất giả chữ ký | Chỉ leader của (height, round) đề xuất được; chữ ký giả bị loại | Đạt |
| CS-04 | Bộ ký nhận yêu cầu ký lại, ký khác nội dung, ký lùi vòng | Ký lại đúng nội dung trả chữ ký cũ; khác nội dung hoặc lùi vòng bị từ chối | Đạt |
| CS-05 | 4 node khoẻ, gửi giao dịch | Giao dịch được bỏ phiếu, chốt; mọi node cùng block và cùng stateRoot | Đạt |
| CS-06 | Mạng rảnh, không có giao dịch | Không tạo block rỗng, không đổi leader vô ích | Đạt |
| CS-07 | Tắt node đang là leader | Mạng đổi leader và vẫn chốt được | Đạt |
| CS-08 | Tắt 2 node (còn 2/4 < quorum) | Mạng dừng, không tạo block sai | Đạt |
| CS-09 | Phiếu precommit bị rơi tạm thời | Cơ chế gửi lại giúp các node còn lại chốt đúng block đó | Đạt |
| CS-10 | Kịch bản phân nhánh của bản cũ: sg đã chốt X, 3 node kia sang vòng 1 | Nhờ khoá, cả mạng vẫn chốt X | Đạt |
| CS-11 | Leader gửi block có giao dịch sai | Validator bầu NIL, mạng đổi leader và vẫn chốt giao dịch đúng | Đạt |
| CS-12 | Giao dịch nối tiếp nonce gửi tới các node khác nhau | Giao dịch vào chuỗi theo đúng thứ tự nonce | Đạt |

Table: Bảng 34. Kiểm thử lõi chuỗi và lưu trữ (tests/core.test.ts)

| Mã | Kịch bản | Kết quả kỳ vọng | Kết quả |
|:-:|------|------|:-:|
| CO-01 | Block đúng có đủ bằng chứng | Được chốt, sổ cái cập nhật, tra được giao dịch kèm bằng chứng Merkle | Đạt |
| CO-02 | Block chỉ có 2/4 precommit | Từ chối | Đạt |
| CO-03 | Một validator ký 2 lần trong bằng chứng | Không được tính 2 phiếu | Đạt |
| CO-04 | Node không đến lượt tự tạo block | Từ chối: sai leader | Đạt |
| CO-05 | Leader ghi stateRoot sai | Từ chối | Đạt |
| CO-06 | Chữ ký người tạo block giả | Từ chối | Đạt |
| CO-07 | Block chứa giao dịch vượt số dư | Từ chối cả block | Đạt |
| CO-08 | Block có giờ ở tương lai xa | Bị từ chối khi bỏ phiếu | Đạt |
| CO-09 | Đóng và mở lại cơ sở dữ liệu | Chiều cao, sổ cái, chỉ mục giao dịch còn nguyên | Đạt |
| CO-10 | Mở thư mục dữ liệu bằng genesis của mạng khác | Từ chối khởi động | Đạt |
| CO-11 | Sửa trộm số tiền trong tệp dữ liệu | Kiểm toán phát hiện, chỉ ra đúng block | Đạt |
| CO-12 | Phát lại chuỗi dài hơn 200 block | Kiểm toán đọc theo trang, chuỗi hợp lệ | Đạt |

Table: Bảng 35. Kiểm thử sổ cái và nghiệp vụ (tests/ledger.test.ts)

| Mã | Kịch bản | Kết quả kỳ vọng | Kết quả |
|:-:|------|------|:-:|
| LE-01 | Đổi đơn vị hiển thị ⇄ đơn vị nhỏ nhất | Chuyển đổi chính xác hai chiều | Đạt |
| LE-02 | Cộng trừ số rất lớn | Chính xác, không ra số âm | Đạt |
| LE-03 | Sửa một trường của giao dịch hợp lệ | Hỏng chữ ký, bị từ chối | Đạt |
| LE-04 | Gửi giao dịch sang mạng khác | Bị từ chối vì chainId nằm trong dữ liệu ký | Đạt |
| LE-05 | Số tiền thập phân, âm, không phải chuỗi số | Bị từ chối | Đạt |
| LE-06 | Khoá công khai không khớp địa chỉ người gửi | Bị từ chối | Đạt |
| LE-07 | NHTW phát hành rồi thu hồi | Tổng cung tăng rồi giảm tương ứng | Đạt |
| LE-08 | NHTM hoặc NHTW nước khác phát hành | Bị từ chối | Đạt |
| LE-09 | Chuỗi thao tác phát hành, chuyển, ký quỹ | Tổng cung luôn bằng tổng số dư + tiền đang khoá | Đạt |
| LE-10 | Chuyển tiền hợp lệ | Thành công, nonce tăng, số dư 0 bị xoá khỏi trạng thái | Đạt |
| LE-11 | Không đủ số dư; sai nonce; phát lại giao dịch cũ | Cả ba bị từ chối | Đạt |
| LE-12 | Gửi lại cùng paymentId | Bị từ chối (idempotency) | Đạt |
| LE-13 | Người ngoài chuyển hoặc nhận tiền | Chỉ thành viên được chuyển và nhận | Đạt |
| LE-14 | Danh sách giao dịch có một giao dịch lỗi | Tất cả hoặc không: sổ cái không đổi | Đạt |
| LE-15 | Chào hoán đổi rồi chấp nhận | Tiền bên chào bị khoá; chấp nhận chuyển cả hai vế cùng lúc | Đạt |
| LE-16 | Bên nhận không đủ tiền khi chấp nhận | Không vế nào chuyển, tiền khoá vẫn nằm trong lệnh chào | Đạt |
| LE-17 | Người không phải đối tác chấp nhận | Bị từ chối | Đạt |
| LE-18 | Chấp nhận lệnh chào đã hết hạn | Bị từ chối, nhưng huỷ để lấy lại tiền được | Đạt |
| LE-19 | Người ngoài cuộc huỷ lệnh chào | Bị từ chối | Đạt |
| LE-20 | Đóng băng tài khoản | Cần 3/4 phiếu; tài khoản bị đóng băng không gửi/nhận được | Đạt |
| LE-21 | Ngân hàng gửi đề xuất quản trị | Bị từ chối | Đạt |
| LE-22 | Kết nạp thành viên và đồng tiền mới (Philippines, PHP) | Thực thi sau khi đủ phiếu; phát hành được PHP | Đạt |
| LE-23 | Thêm validator thứ 5 | Quorum đổi từ 3 thành 4 | Đạt |
| LE-24 | Bỏ một validator | Node đó mất quyền quản trị, quorum tính lại theo N mới | Đạt |
| LE-25 | Chuỗi giao dịch nonce 0, 1, 2 vào mempool | Nhận đủ, cấp nonce kế tiếp đúng | Đạt |
| LE-26 | Lấy giao dịch ra để đóng block | Luôn trả về đoạn đầu áp dụng được (lỗi thứ tự nonce cũ không còn) | Đạt |
| LE-27 | Nonce nhảy cóc; chi vượt số dư khi cộng dồn giao dịch chờ; trùng lặp | Từ chối ngay khi vào mempool | Đạt |
| LE-28 | Sau khi block chốt | Bỏ giao dịch đã vào block; giao dịch không còn hợp lệ bị loại kèm lý do | Đạt |
| LE-29 | Mã hoá ví bằng mật khẩu | Giải mã lại đúng khoá; sai mật khẩu báo lỗi | Đạt |
| LE-30 | Ghi tệp khoá | Tệp có quyền 0600 (kiểm trên Linux/macOS) | Đạt |

Table: Bảng 36. Kiểm thử cấu trúc dữ liệu (tests/structures.test.ts)

| Mã | Kịch bản | Kết quả kỳ vọng | Kết quả |
|:-:|------|------|:-:|
| ST-01 | Băm hai đối tượng khác thứ tự khoá | Cùng mã băm nhờ JSON chuẩn hoá | Đạt |
| ST-02 | Bằng chứng Merkle với số phần tử lẻ | Bằng chứng hợp lệ cho mọi phần tử | Đạt |
| ST-03 | N = 4 validator | f = 1, quorum = 3 | Đạt |
| ST-04 | Chọn leader | Luân phiên theo (height + round) mod N trên danh sách đã sắp theo mã | Đạt |

Table: Bảng 37. Kiểm thử mạng và vận hành (tests/network.test.ts)

| Mã | Kịch bản | Kết quả kỳ vọng | Kết quả |
|:-:|------|------|:-:|
| NW-01 | Gửi giao dịch qua REST tới mạng 4 validator + 1 node quan sát | Được chốt; mọi node (kể cả node quan sát) có cùng block | Đạt |
| NW-02 | Yêu cầu P2P không ký, ký bằng khoá giả, chữ ký quá hạn | Đều bị từ chối | Đạt |
| NW-03 | API tra cứu thành viên, tài khoản, đồng tiền, lệnh thanh toán, mạng, kiểm toán | Trả dữ liệu đúng | Đạt |
| NW-04 | Gửi giao dịch sai qua API | Bị từ chối, báo lý do rõ ràng | Đạt |
| NW-05 | Khởi động lại một node | Giữ dữ liệu từ đĩa và tự đồng bộ phần còn thiếu | Đạt |
| NW-06 | Sửa trộm dữ liệu trên một node | Chỉ node đó báo hỏng | Đạt |
| NW-07 | Bật token truy cập | Yêu cầu thiếu token bị 401; kênh P2P và /health theo luật riêng | Đạt |
| NW-08 | Lệnh testnet | Tạo genesis, cấu hình từng node, khoá node 0600, ví mã hoá, docker-compose | Đạt |

# PHỤ LỤC B. PHÂN CÔNG CÔNG VIỆC CHI TIẾT

#### B.1. Nguyễn Hồng Phúc — Đồng thuận và chuỗi khối

- `consensus/engine.ts`: bộ máy Tendermint đầy đủ theo Bảng 16 — tám quy tắc viết thành tám hàm có tên, khoá, đề xuất lại, thời gian chờ tăng dần, nhảy vòng, bộ đệm bản tin tương lai, gửi lại định kỳ, nhật ký khoá, không tạo block rỗng.
- `consensus/vote.ts`, `consensus/proposal.ts`: phiếu và đề xuất có chữ ký; xác minh theo khoá đã đăng ký; đếm phiếu; kiểm tra bằng chứng chốt (cùng vòng, không trùng validator, đủ quorum); kiểm tra polRound và đúng leader.
- `consensus/signer.ts`: bộ ký có trạng thái lưu trên đĩa, chống ký lùi và ký đôi.
- `core/blockchain.ts`: kiểm tra block ứng viên theo sáu điều kiện; chốt block khi có bằng chứng đồng thuận; leader dựng block; tra cứu giao dịch kèm bằng chứng Merkle; kiểm toán phát lại toàn chuỗi.
- `core/storage.ts`: lưu trữ SQLite với giao dịch nguyên tử, chỉ mục giao dịch và lịch sử theo địa chỉ; bản lưu trong bộ nhớ cho kiểm thử.
- Kiểm thử CS-01 đến CS-12 và CO-01 đến CO-12; kiểm thử đột biến cơ chế khoá; điều phối nhóm.

#### B.2. Nguyễn Hải Ninh — Sổ cái và nghiệp vụ

- `ledger/keys.ts`, `ledger/keystore.ts`: khoá Ed25519, ký và xác minh, địa chỉ từ khoá công khai; tệp ví mã hoá PBKDF2 + AES-256-GCM, tệp khoá quyền 0600.
- `ledger/amount.ts`: số tiền số nguyên dạng chuỗi, cộng trừ bằng BigInt, đổi đơn vị hiển thị.
- `ledger/transaction.ts`: tạo và kiểm tra tự thân tám loại giao dịch.
- `ledger/state.ts`: sổ cái đa tiền tệ với toàn bộ quy tắc nghiệp vụ ở Bảng 15: phát hành, chuyển tiền, PvP có ký quỹ, quản trị liên minh; stateRoot; ảnh chụp để lưu trữ. Mỗi loại giao dịch là một hàm riêng (`applyTransfer`, `applyMint`, `applyBurn`, `applySwapOffer`, `applySwapAccept`, `applySwapCancel`, `applyGovPropose`, `applyGovApprove`), tách rõ phần kiểm tra và phần ghi.
- `ledger/mempool.ts`: hàng đợi có trạng thái chờ, sửa lỗi thứ tự nonce của bản cũ.
- `config/genesis.ts`: genesis của mạng mẫu 4 quốc gia.
- Kiểm thử LE-01 đến LE-30.

#### B.3. Nguyễn Hữu Quân — Cấu trúc dữ liệu nền

- `types.ts`: định nghĩa chung cho giao dịch, block, phiếu, đề xuất, genesis.
- `core/hash.ts`, `core/merkle.ts`: JSON chuẩn hoá, SHA-256, cây Merkle và bằng chứng Merkle.
- `core/block.ts`: dựng block với txRoot, stateRoot, validatorsHash; leader ký block; block genesis tất định; kiểm tra cấu trúc (gồm cả chặn giao dịch trùng trong block).
- `consensus/validatorSet.ts`: quorum, số lỗi chịu được, chọn leader, mã băm tập validator.
- Kiểm thử ST-01 đến ST-04; sơ đồ cấu trúc dữ liệu trong báo cáo.

#### B.4. Trần Văn Hồng Quân — Node, P2P, vận hành và giao diện

- `network/node.ts`, `p2p.ts`, `auth.ts`, `local.ts`: phụ trách phần lắp ráp node; đồng bộ theo trang; chữ ký node trên từng yêu cầu HTTP; hàng đợi giao dịch có thứ tự cho từng peer; mạng mô phỏng có thể làm rơi bản tin để kiểm thử.
- `network/api.ts`: REST API, luồng sự kiện, token, giới hạn tần suất.
- `config/config.ts`, `config/testnet.ts`, `main.ts`: cấu hình node, sinh mạng mới với khoá ngẫu nhiên, khởi động và dừng an toàn.
- `cli/index.ts`: phụ trách CLI, gồm cả lệnh `scenario` chạy trọn kịch bản trên mạng thật.
- `web/`: giao diện chín trang và ví ký giao dịch bằng WebCrypto.
- `Dockerfile`, `scripts/`: đóng gói và vận hành; `demo.ts`: demo tường thuật 8 màn.
- Kiểm thử NW-01 đến NW-08; tổng hợp báo cáo và script sinh tệp Word.

# PHỤ LỤC C. QUY ƯỚC DỮ LIỆU VÀ GIAO DIỆN LẬP TRÌNH

Table: Bảng 38. Quy ước biểu diễn dữ liệu

| Dữ liệu | Quy ước | Ví dụ |
|----|----|----|
| Mã băm (block, giao dịch, stateRoot) | SHA-256 dạng hex chữ thường, 64 ký tự | `91cbed8a…` |
| Địa chỉ tài khoản | `0x` + 40 ký tự hex = 20 byte đầu của SHA-256(khoá công khai) | `0x3f2a…` |
| Khoá công khai, chữ ký | Ed25519 dạng hex: khoá 32 byte (64 ký tự), chữ ký 64 byte (128 ký tự) | — |
| Số tiền | Chuỗi số nguyên không âm ở đơn vị nhỏ nhất; xử lý bằng BigInt | `"250000000"` = 250.000.000 VND (0 chữ số thập phân); `"25000"` = 250,00 THB (2 chữ số thập phân) |
| Thời gian | Unix epoch tính bằng mili-giây | `1765900000000` |
| Mã mạng (chainId) | Chuỗi, nằm trong dữ liệu được ký của mọi giao dịch, phiếu, đề xuất | — |
| Dữ liệu được ký | JSON chuẩn hoá (khoá sắp theo chữ cái, bỏ trường rỗng) của phần thân | — |
| Mã thành viên, mã node | Chuỗi chữ thường có gạch nối | `cb-vn`, `bank-th`, `vn`, `auditor` |

**Giao diện lập trình chính của các mô-đun:**

- `createTransaction(input, key)` → giao dịch đã ký.
- `validateTransaction(tx, chainId)` → `null` nếu hợp lệ, hoặc lý do từ chối.
- `WorldState.applyTransaction(tx, ctx)` → `null` hoặc lý do.
- `WorldState.stateRoot()` → mã băm trạng thái.
- `Mempool.add(tx)` → `null` hoặc lý do.
- `Mempool.reap(max)` → đoạn đầu hàng đợi.
- `Mempool.update(committed)`: bỏ giao dịch đã chốt, kiểm lại phần còn lại.
- `Blockchain.validateCandidate(block)` → `null` hoặc lý do.
- `Blockchain.commitBlock(block)` → `null` hoặc lý do.
- `Blockchain.verifyChain()` → kết quả kiểm toán.
- `ValidatorSet.quorum` → ngưỡng phiếu.
- `ValidatorSet.isLeader(id, height, round)` → đúng hoặc sai.
- `ValidatorSet.hash()` → mã băm tập validator.

Quy ước chung: các hàm kiểm tra trả về `null` khi hợp lệ, hoặc **chuỗi lý do bằng tiếng Việt** khi từ chối; lý do này được truyền nguyên vẹn tới API, CLI và giao diện web để người dùng biết vì sao giao dịch bị từ chối.

**Định dạng phản hồi của API:** gửi giao dịch thành công trả `{"ok": true, "hash": "…", "status": "pending"}`; bị từ chối trả HTTP 400 với `{"ok": false, "error": "<lý do>"}`. Tra giao dịch trả `status` là `committed` (kèm số block và bằng chứng Merkle), `pending`, `rejected` (kèm lý do) hoặc `unknown` (HTTP 404). Lỗi xác thực trả HTTP 401, vượt giới hạn tần suất trả HTTP 429. Tên trường dữ liệu dùng tiếng Anh thống nhất; thông báo cho người dùng dùng tiếng Việt.