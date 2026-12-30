# Ngân hàng câu hỏi vấn đáp và gợi ý trả lời

Trả lời ngắn trước (1–2 câu), rồi chỉ vào code hoặc kiểm thử nếu thầy muốn xem thêm. Mỗi câu ghi file liên quan.

---

## A. Câu hỏi chung (ai cũng phải trả lời được)

**A1. Đề tài yêu cầu "blockchain mini có voting đồng thuận". Voting ở đâu?**
Ở hai vòng phiếu prevote và precommit của Tendermint. Block chỉ vào chuỗi khi có ≥ 3/4 phiếu precommit
có chữ ký, và các phiếu đó được lưu trong block làm bằng chứng. Quản trị liên minh (kết nạp thành viên,
đóng băng tài khoản, thêm validator) cũng là biểu quyết 3/4 trên chuỗi. → `consensus/engine.ts`, `ledger/state.ts`

**A2. Tại sao chọn bài toán thanh toán liên ngân hàng?**
Đây là chỗ blockchain liên minh có lý do tồn tại: nhiều quốc gia cần một sổ chung nhưng không nước nào
chịu để nước khác giữ sổ. Các dự án thật như mBridge, Dunbar (BIS) đi đúng hướng này. Bài toán cũng cần
đúng những tính chất mà đồng thuận BFT đem lại: chốt ngay, không đảo ngược, chịu được một bên gian lận.

**A3. Khác gì Bitcoin/Ethereum?**
Mạng có cấp phép: chỉ 4 validator đã biết danh tính được bỏ phiếu, không đào, không phí gas, không token
đầu cơ. Block chốt ngay khi đủ 2/3 chữ ký, không cần chờ 6 block xác nhận như Bitcoin.

**A4. Ai tạo ra tiền trên chuỗi? Tiền đó có giá trị không?**
Chỉ NHTW phát hành đồng tiền của nước mình, và chỉ khi NHTM đã nộp dự trữ thật ở ngoài chuỗi. 1 token VND
= 1 VND dự trữ. Khi rút, token được chuyển về NHTW và bị `burn`. → `state.ts › applyMint`, `applyBurn`

**A5. Vì sao ngân hàng chịu dùng hệ thống này?**
(1) Giải phóng vốn chôn trong tài khoản nostro. (2) PvP loại bỏ rủi ro Herstatt (giao tiền một vế mà
không nhận được vế kia). (3) Đổi VND ⇄ THB trực tiếp, không vòng qua USD. (4) Không quốc gia nào kiểm soát
hạ tầng. (5) Chốt trong khoảng 1 giây, không đảo ngược.

**A6. 4 validator chịu được bao nhiêu node lỗi? Công thức?**
N = 3f + 1 ⇒ f = 1. Quorum = ⌊2N/3⌋ + 1 = 3. Tắt 1 node: vẫn chạy. Tắt 2: mạng dừng, không tạo block sai.
→ `consensus/validatorSet.ts`, kiểm thử `HỎNG 2 NODE`

**A7. Hệ thống có thực sự "deploy được" không, hay chỉ chạy trong một chương trình?**
Mỗi node là một tiến trình hoặc container riêng, có file cấu hình, khoá riêng, CSDL SQLite riêng, nói
chuyện qua HTTP có chữ ký. Nhóm đã chạy 5 tiến trình và 5 container Docker; tắt một node rồi bật lại thì
nó nạp dữ liệu từ đĩa và đồng bộ phần còn thiếu. Kiểm thử `tests/network.test.ts` dựng đúng cấu hình đó.

---

## B. Nhóm trưởng Nguyễn Hồng Phúc — Đồng thuận và chuỗi khối ★ hỏi nhiều nhất

**B1. Trình bày các bước đồng thuận.**
Leader đề xuất block có chữ ký → mỗi validator tự kiểm, hợp lệ thì prevote block, không thì prevote NIL →
thấy trên 2/3 prevote cho block thì khoá block và precommit → thấy trên 2/3 precommit thì chốt, lưu phiếu làm
bằng chứng. Không chốt được trong vòng này thì sang vòng mới với leader mới.

**B2. Vì sao cần hai vòng phiếu, một vòng không đủ sao?**
Với một vòng, node A có thể thấy đủ phiếu và chốt X, trong khi node B chưa thấy đủ, hết giờ, sang vòng mới
và chốt Y: phân nhánh. Vòng precommit cộng với khoá đảm bảo ai đã precommit X thì sẽ không bầu block khác,
nên không thể có 2/3 cho Y.

**B3. Khoá block (locking) là gì? Thiếu nó thì sao?**
Validator đã precommit X ở vòng r thì bị "khoá" vào X: chỉ prevote X ở các vòng sau, trừ khi thấy 2/3
prevote cho block khác ở vòng mới hơn r. Leader đang có `validBlock` thì bắt buộc đề xuất lại block đó.
Phiên bản trước của nhóm không có khoá và bị phân nhánh trong kịch bản ở Hình 11. Kiểm thử
`KỊCH BẢN PHÂN NHÁNH CỦA BẢN CŨ` dựng lại kịch bản đó. Tắt dòng khoá đi thì kiểm thử thất bại.

**B4. `polRound` là gì?**
Vòng mà block được đề xuất lại đã đạt 2/3 prevote (polka). Nó cho validator đang khoá ở vòng cũ hơn biết
rằng có bằng chứng mới hơn khoá của mình, nên được phép bỏ khoá và bầu block này.

**B5. Leader chết thì sao? Mất bao lâu?**
Các validator chờ đề xuất 3 giây, rồi prevote NIL → precommit NIL → chờ thêm 1 giây → sang vòng mới, leader
mới. Thường mất khoảng 4 giây. Mỗi vòng sau chờ thêm 0,5 giây để mạng chậm vẫn kịp. → `engine.ts › onTimeout`

**B6. Một validator bị chậm, tụt lại vòng cũ thì sao?**
Thấy ≥ f + 1 validator đã ở vòng cao hơn (tức ít nhất một người trung thực đã sang đó) thì nhảy theo ngay.
Thấy bản tin của chiều cao cao hơn thì giữ lại và đồng bộ block còn thiếu.

**B7. Leader gian lận thì sao?**
Đề xuất block sai (giao dịch hỏng, `stateRoot` khai man) thì validator bầu NIL và sang vòng sau. Gửi hai đề
xuất khác nhau cho cùng một vòng thì chỉ đề xuất đầu được giữ, và node ghi nhận `⚠ GIAN LẬN`.
→ kiểm thử `leader gửi block có giao dịch sai`

**B8. Validator ký hai phiếu khác nhau thì sao?**
Mỗi (vòng, loại phiếu, validator) chỉ tính phiếu đầu tiên. Bằng chứng chốt không nhận hai phiếu cùng một
người. Bản thân node trung thực được bộ ký `PrivValidator` ngăn ký đôi, kể cả sau khi khởi động lại.

**B9. Tắt node giữa chừng rồi bật lại có ký sai không?**
Không. `signer-state.json` lưu (chiều cao, vòng, bước) và dữ liệu đã ký, được ghi xuống đĩa bằng `fsync`
**trước khi** gửi chữ ký đi. `consensus-lock.json` lưu khoá. Bật lại, node từ chối ký nội dung khác ở vị
trí đã ký.

**B10. Sao mạng rảnh không tạo block rỗng?**
Không có giao dịch thì leader không đề xuất và không ai bấm giờ, nên chuỗi không phình ra và không đổi
leader vô ích. → kiểm thử `mạng rảnh thì KHÔNG tạo block rỗng`

**B11. So sánh với PBFT, Raft, PoW?**
Raft chỉ chịu lỗi dừng, không chịu node gian lận, nên không hợp với nhiều quốc gia không tin nhau. PBFT chịu
được gian lận nhưng đổi leader phức tạp. Tendermint đơn giản hoá việc đổi leader bằng khoá và luân phiên
leader. PoW tốn năng lượng và chỉ chốt theo xác suất, không cần thiết khi đã biết danh tính các bên.

**B12. Định lý FLP nói không có đồng thuận tất định trong mạng bất đồng bộ. Hệ thống xử lý thế nào?**
Tendermint giả định mạng đồng bộ một phần. **An toàn** (không phân nhánh) luôn đúng dù mạng tệ đến đâu.
**Sống** (tiến lên) chỉ đúng khi mạng ổn định trở lại. Thời gian chờ tăng dần đảm bảo tới lúc nào đó nó đủ
dài để chốt được.

**B13. `stateRoot` trong header để làm gì?**
Là mã băm của toàn bộ sổ cái sau khi áp dụng block. Validator tự áp dụng giao dịch và so: leader khai man
kết quả (ví dụ tự cộng tiền) thì bị bầu NIL. Khởi động lại cũng so `stateRoot` để phát hiện dữ liệu hỏng.
→ kiểm thử `leader ghi stateRoot sai`

**B14. Một block phải qua những kiểm tra nào?**
Sáu cửa: ① cấu trúc (Merkle, mã băm), ② đúng vị trí (`height`, `prevHash`), ③ thời gian, ④ đúng tập
validator, đúng leader, chữ ký leader, ⑤ áp dụng thử lên bản sao sổ cái và so `stateRoot`, ⑥ trên 2/3
precommit hợp lệ. → `core/blockchain.ts › check`, `commitBlock`

**B15. Mất điện đúng lúc đang ghi block thì sao?**
Block, chỉ mục giao dịch và ảnh chụp sổ cái được ghi trong **một** giao dịch SQLite (WAL, `synchronous = FULL`).
Hoặc có đủ cả ba, hoặc không có gì. → `core/storage.ts › saveBlock`

**B16. Nhầm thư mục dữ liệu của mạng khác thì sao?**
Khi mở CSDL, node so mã băm genesis lưu trong bảng `meta` với `genesis.json` hiện tại. Khác nhau thì từ chối
khởi động. → kiểm thử `mở thư mục dữ liệu bằng genesis của mạng KHÁC`

**B17. `verify` kiểm tra những gì? Sửa thẳng file SQLite có qua mặt được không?**
Dựng lại sổ cái từ genesis, đọc từng block từ đĩa và kiểm lại mọi thứ, kể cả áp dụng lại từng giao dịch.
Sửa một số tiền thì mã băm giao dịch không còn khớp nội dung. Sửa cả mã băm thì Merkle root lệch. Sửa cả
header thì mã băm block đổi, chữ ký leader và 3 phiếu precommit không còn hợp lệ. Muốn làm giả phải có
khoá của ≥ 3 validator.

---

## C. Nguyễn Hải Ninh — Sổ cái, ví ★

**C1. Chữ ký Ed25519 bảo vệ giao dịch thế nào?**
Ký lên JSON chuẩn hoá của toàn bộ thân giao dịch, gồm `chainId`, loại, người gửi, nonce, nội dung. Sửa một
ký tự là chữ ký sai. Địa chỉ = 20 byte đầu SHA-256(khoá công khai), nên khoá công khai kèm theo phải khớp
địa chỉ người gửi. → `ledger/keys.ts`, `transaction.ts`

**C2. Chống phát lại giao dịch thế nào?**
Nonce của mỗi tài khoản phải tăng đúng 1. Giao dịch cũ có nonce đã dùng nên bị từ chối. `chainId` trong dữ
liệu ký chặn việc đem giao dịch sang mạng khác.

**C3. `paymentId` khác nonce chỗ nào?**
Nonce chống phát lại *cùng một giao dịch*. `paymentId` chống *hai giao dịch khác nhau cho cùng một lệnh
thanh toán*, ví dụ hệ thống lõi của ngân hàng gửi lại do hết thời gian chờ. Lần gửi lại có nonce mới, chữ
ký mới, nhưng trùng `paymentId` nên bị từ chối. → kiểm thử `paymentId chống ghi trùng lệnh thanh toán`

**C4. Vì sao số tiền là chuỗi chứ không phải number?**
`number` của JavaScript chỉ chính xác tới 2⁵³ và có sai số thập phân (0,1 + 0,2 ≠ 0,3). Tiền phải chính xác
tuyệt đối, nên nhóm lưu số nguyên ở đơn vị nhỏ nhất dạng chuỗi và tính bằng BigInt. → `ledger/amount.ts`

**C5. PvP hoạt động thế nào? Nếu bên kia không trả thì sao?**
`swap_offer` trừ tiền của bên chào vào **ký quỹ** ngay. `swap_accept` kiểm tra bên nhận đủ tiền, rồi trong
**cùng một giao dịch** chuyển cả hai vế. Thiếu tiền thì cả giao dịch bị từ chối, không vế nào chạy, tiền vẫn
nằm trong ký quỹ. Bên chào có thể huỷ để lấy lại. → `state.ts`, kiểm thử PvP

**C6. "Tất cả hoặc không" được làm thế nào trong code?**
Một giao dịch: `applyTransaction` kiểm tra **đủ mọi điều kiện trước**, rồi mới ghi. Sai điều kiện nào thì trả
lý do khi chưa sửa gì. Cả block: chạy lần lượt trên **bản sao** sổ cái (`clone`), một giao dịch lỗi thì bỏ cả bản sao.
→ `ledger/state.ts › applyTransaction`, `core/blockchain.ts › executeBlock`

**C7. Mempool khác "danh sách chờ" bình thường chỗ nào?**
Mempool giữ một *trạng thái chờ* = sổ cái + mọi giao dịch đang chờ. Giao dịch mới phải áp dụng được lên
trạng thái đó: nonce nối tiếp, không chi vượt số dư khi cộng dồn với các giao dịch chờ trước nó. Nhờ vậy
leader lấy giao dịch theo thứ tự đến là luôn áp dụng được. → `ledger/mempool.ts`

**C8. Quản trị liên minh hoạt động thế nào?**
Validator gửi `gov_propose`, các validator khác gửi `gov_approve`. Đủ quorum thì hành động được **kiểm tra
lại** với trạng thái lúc đó rồi thực thi ngay trong block. Ngân hàng thương mại không có quyền đề xuất.
Thêm validator thứ 5 thì quorum tự đổi từ 3 thành 4.

**C9. Ví được bảo vệ thế nào?**
Khoá bí mật được mã hoá bằng AES-256-GCM với khoá dẫn xuất từ mật khẩu qua PBKDF2-SHA256 600.000 vòng, file
có quyền 0600. Đúng định dạng này cũng giải mã được bằng WebCrypto trong trình duyệt. → `ledger/keystore.ts`

**C10. Một NHTM có tự phát hành VND được không? NHTW Thái Lan phát hành VND được không?**
Không. `mint` chỉ hợp lệ khi người gửi là bên phát hành đã đăng ký của đúng đồng tiền đó.
→ kiểm thử `ngân hàng thương mại không phát hành được; NHTW nước khác cũng không`

---

## D. Nguyễn Hữu Quân — Cấu trúc dữ liệu nền

**D1. Vì sao phải chuẩn hoá JSON trước khi băm?**
`{"a":1,"b":2}` và `{"b":2,"a":1}` cùng nghĩa nhưng là hai chuỗi khác nhau, nên mã băm khác nhau. Sắp xếp
khoá giúp mọi máy tính ra cùng một mã băm cho cùng dữ liệu, và chữ ký mới kiểm được. → `core/hash.ts › canonicalize`

**D2. Cây Merkle dùng để làm gì trong hệ thống này?**
`txRoot` trong header cam kết toàn bộ giao dịch. API trả bằng chứng Merkle kèm giao dịch: ngân hàng chỉ cần
khoảng log₂N mã băm để tự kiểm giao dịch của mình nằm trong block, không cần tải cả block. → `core/merkle.ts`

**D3. Vì sao mã băm block không gồm các phiếu precommit?**
Validator ký lên mã băm block. Nếu phiếu nằm trong dữ liệu được băm thì phải có phiếu trước khi có mã băm,
mà phải có mã băm trước mới ký phiếu được. Phiếu vẫn an toàn vì mỗi phiếu có chữ ký riêng trên `blockHash`.

**D4. Leader được chọn thế nào?**
Sắp validator theo id (`my, sg, th, vn`), leader của (height h, round r) là phần tử thứ (h + r) mod N.
Mọi node tính ra cùng một kết quả, không cần trao đổi. → `validatorSet.ts › leaderFor`

---

## E. Trần Văn Hồng Quân — Node, P2P, vận hành và giao diện

**E1. Node quan sát dùng để làm gì?**
Đơn vị kiểm toán hoặc cơ quan giám sát chạy node này để có bản sao đầy đủ và tự kiểm chứng toàn chuỗi,
nhưng không có quyền bỏ phiếu. Nó cũng là nơi demo sửa trộm dữ liệu.

**E2. Triển khai thật lên nhiều máy thì làm gì?**
`npm run testnet` sinh `genesis.json`, khoá và cấu hình cho từng node. Mỗi tổ chức nhận thư mục node của
mình (khoá riêng chỉ nằm ở đó) và cùng một `genesis.json`, sửa địa chỉ peer, chạy `npm start` hoặc container
Docker. Thêm hoặc bớt validator sau này bằng biểu quyết trên chuỗi, không cần dựng lại mạng.

**E3. API có bảo vệ không?**
Tuỳ chọn token Bearer cho toàn bộ API. Giới hạn số giao dịch mỗi phút theo IP. Hàng đợi có giới hạn tổng
và theo từng người gửi. Đường dẫn demo `/demo/tamper` chỉ tồn tại khi bật `enableDemo`. → `network/api.ts`

**E4. Giao diện web ký giao dịch thế nào mà khoá không rời trình duyệt?**
File ví được đọc và giải mã ngay trong trình duyệt bằng WebCrypto (PBKDF2 + AES-GCM). Giao dịch được chuẩn
hoá JSON và ký Ed25519 tại chỗ, đúng như CLI. Chỉ giao dịch đã ký được gửi lên node. → `web/app.js`

**E5. Giao diện cập nhật thời gian thực thế nào?**
Server-Sent Events: trình duyệt mở `GET /events`, node đẩy sự kiện `block` mỗi khi chốt.

**E6. Dừng node thế nào cho an toàn?**
Nhận SIGINT/SIGTERM thì dừng bộ máy đồng thuận, đóng API, đóng CSDL. Dù bị tắt đột ngột, SQLite (WAL) và bộ
ký có `fsync` vẫn đảm bảo không mất block đã chốt và không ký đôi.

**E7. Gõ một lệnh `transfer` thì CLI làm những gì?**
Mở ví bằng mật khẩu → hỏi node `chainId` và nonce kế tiếp → tạo và ký giao dịch ngay tại máy → gửi `POST /tx`
→ cứ 0,4 giây hỏi lại một lần cho tới khi giao dịch được chốt hoặc bị loại (tối đa 30 giây). Khoá bí mật không
được gửi đi. → `cli/index.ts › send`, `waitForCommit`

**E8. Các node nói chuyện với nhau thế nào?**
HTTP. Đề xuất, phiếu, giao dịch được đẩy qua `POST /p2p/message`. Trạng thái và block được kéo qua
`GET /p2p/status`, `/p2p/blocks`. → `network/p2p.ts`

**E9. Người ngoài gửi phiếu giả vào `/p2p` được không?**
Không. Mọi yêu cầu `/p2p` phải có chữ ký Ed25519 của một node trong danh sách validator/quan sát, phủ phương
thức, đường dẫn, thời điểm và mã băm thân yêu cầu. Lệch giờ quá 60 giây bị từ chối, để chặn phát lại yêu cầu
cũ. Thêm vào đó, mỗi phiếu tự có chữ ký validator. → `network/auth.ts`, kiểm thử 401

**E10. Node mới bật lấy dữ liệu từ peer, có phải tin peer không?**
Không. Mỗi block tải về đều đi qua `commitBlock` với đủ sáu cửa, kể cả 2/3 chữ ký. Peer gửi block giả thì
block bị từ chối và node chuyển sang hỏi peer khác. → `network/node.ts › syncOnce`

**E11. Khi đo hiệu năng nhóm phát hiện lỗi gì?**
Giao dịch được lan truyền song song, nên peer nhận nonce 5 trước nonce 4 và từ chối. Leader thiếu giao dịch
nên các node chờ hết giờ. 200 giao dịch mất 7,2 giây. Sửa bằng hàng đợi tuần tự cho từng peer: còn 1,2 giây
(khoảng 165 giao dịch/giây). → `p2p.ts › enqueueTx`, `drain`

---

## F. Câu hỏi "khó" thầy có thể hỏi thêm

**F1. Nếu 2 trong 4 NHTW thông đồng thì sao?**
2 < 3 nên không chốt được block nào một mình, nhưng có thể làm mạng dừng (không đủ 3 phiếu). An toàn được
giữ, tính sẵn sàng thì không. Muốn chịu được 2 node xấu thì cần N ≥ 7.

**F2. Nếu 3 trong 4 thông đồng?**
Đủ quorum, nên họ ghi được bất cứ gì hợp lệ theo luật, ví dụ biểu quyết đóng băng nước thứ tư. Nhưng họ
không làm giả được giao dịch của người khác (cần chữ ký) và không sửa được lịch sử mà không bị node quan sát
phát hiện. Đây là giả định tin cậy của mọi hệ BFT: < 1/3 xấu.

**F3. Mọi ngân hàng thấy giao dịch của nhau, có vấn đề không?**
Có, đây là hạn chế đã nêu trong báo cáo. Hướng phát triển: chỉ đưa mã băm lên chuỗi và gửi nội dung riêng
cho hai bên và cơ quan giám sát, hoặc dùng bằng chứng không tiết lộ (zero-knowledge).

**F4. Tỷ giá trong PvP lấy từ đâu?**
Hai ngân hàng tự thoả thuận ngoài chuỗi, rồi ghi vào lệnh chào. Chuỗi chỉ đảm bảo hai vế được thanh toán
đồng thời, không định giá.

**F5. Đồng hồ các node lệch nhau thì sao?**
Block phải có thời gian lớn hơn block trước. Khi bỏ phiếu, block có giờ vượt đồng hồ người bầu quá 15 giây
thì bị bầu NIL. Kênh P2P chấp nhận lệch tối đa 60 giây. Đồng thuận dựa trên đếm phiếu, không dựa trên đồng hồ.

**F6. Thông lượng bao nhiêu? Đủ cho ngân hàng không?**
Đo trên một máy: khoảng 165–198 giao dịch/giây, chốt trong 0,4–0,8 giây. Thanh toán bán buôn giữa các ngân
hàng có số lượng ít nhưng giá trị lớn, nên mức này đủ cho mô hình mẫu. Muốn tăng thì gom nhiều giao dịch hơn
mỗi block hoặc dùng chữ ký gộp (BLS).

**F7. Vì sao không dùng luôn CometBFT hay Hyperledger Fabric?**
Đề bài yêu cầu tự viết cơ chế voting đồng thuận. Nhóm cài lại Tendermint theo bài báo gốc và tham khảo
CometBFT ở các cơ chế an toàn (bộ ký có trạng thái, nhật ký khoá), để hiểu và giải thích được từng dòng.

**F8. Kiểm thử có chứng minh được hệ thống đúng không?**
Kiểm thử không chứng minh tuyệt đối, nhưng nhóm kiểm thử đúng các kịch bản nguy hiểm: mất bản tin, leader
chết, hai node chết, leader gian lận, phân nhánh. Nhóm cũng làm kiểm thử đột biến để chắc kiểm thử phân nhánh
thật sự bắt được lỗi.
