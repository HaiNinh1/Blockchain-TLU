# Ngân hàng câu hỏi vấn đáp & gợi ý trả lời

Sắp xếp theo phần phụ trách. Mỗi câu có **câu trả lời ngắn** để nói và **chỗ chỉ vào code**.

---

## A. Câu hỏi cho Thành viên 1 (Core + types.ts)

**1. Blockchain khác cơ sở dữ liệu thường ở chỗ nào?**
CSDL thường cho phép sửa/xoá bản ghi tại chỗ. Blockchain chỉ cho *thêm vào cuối*, và mỗi block
giữ hash của block trước, nên sửa một block cũ sẽ làm sai hash của toàn bộ block phía sau,
đồng thời phá hỏng chữ ký của các validator. → `src/core/blockchain.ts`

**2. Tại sao phải sắp xếp key JSON trước khi băm?**
`JSON.stringify` giữ nguyên thứ tự key theo lúc tạo object. Hai node cùng dữ liệu nhưng khác
thứ tự key sẽ ra hash khác nhau và không bao giờ đồng thuận được. → `canonicalize()` trong `core/hash.ts`

**3. Cây Merkle để làm gì? Không có nó thì sao?**
Gộp N giao dịch thành 1 hash duy nhất đặt trong header. Nhờ đó chỉ cần ký header là đã bảo vệ
toàn bộ giao dịch. Ngoài ra nó cho phép chứng minh "giao dịch X nằm trong block" chỉ với log₂(N)
hash thay vì tải cả block — nền tảng của ví nhẹ (SPV). → `core/merkle.ts`

**4. Vì sao `commitVotes` không nằm trong block hash?**
Vì validator ký *lên* block hash. Nếu phiếu nằm trong hash thì mỗi lần thêm phiếu, hash lại đổi,
khiến các chữ ký trước đó vô hiệu — phụ thuộc vòng tròn. Phiếu vì thế là *bằng chứng đính kèm*,
được kiểm tra riêng. → `core/block.ts` (`hashBlock` chỉ băm header)

**5. Nếu em sửa một giao dịch trong block #1 thì chuyện gì xảy ra?**
Bị chặn theo từng lớp, sửa lớp nào lộ lớp đó:
(1) Nội dung mới không khớp **hash giao dịch** và **chữ ký của người gửi** → `validateTransaction()` báo lỗi
(đây chính là lỗi bạn thấy khi chạy `npm run cli -- tamper 1` rồi `verify`).
(2) Nếu tính lại hash giao dịch → **merkleRoot** không còn khớp → block hash đổi.
(3) Block hash đổi → `prevHash` của block #2 không khớp, và 3 chữ ký trong `commitVotes` ký lên hash cũ
nên vô hiệu. Muốn vá hết phải có khoá riêng của người gửi **và** của 3 validator.

**28. Lệnh `tamper` sửa gì, và vì sao `verify` phát hiện được?**
Nó đổi số tiền của giao dịch đầu tiên trong block thành 999999 nhưng giữ nguyên hash và chữ ký cũ
(`blockchain.ts › tamperForDemo`). `verifyChain()` kiểm tra lại từng giao dịch bằng
`validateTransaction()`: hash tính lại từ nội dung mới không khớp hash cũ → báo lỗi. Nếu kẻ xấu tính
lại hash thì chữ ký của alice sai; sửa tiếp thì Merkle root vỡ → block hash đổi → 3 chữ ký validator
và `prevHash` của block sau đều sai. Không có đường thoát.

**29. Sửa trộm trên node v1 thì node v2 có bị ảnh hưởng không?**
Không. Mỗi node giữ **bản sao riêng** của chuỗi. Node khác chỉ tải block mà nó còn thiếu, và mọi block
tải về đều bị kiểm tra lại đầy đủ (chữ ký giao dịch + đủ 2/3 phiếu) trước khi nhận. Đó là ý nghĩa
của chữ "phi tập trung": không có một bản gốc duy nhất để sửa.

**30. `types.ts` để làm gì, sao không viết luôn trong từng file?**
Nó là "hợp đồng" chung: 4 người code 4 phần khác nhau nhưng phải hiểu giống nhau thế nào là một
giao dịch, một block, một lá phiếu. Đặt ở một chỗ thì sửa một lần, TypeScript báo lỗi ngay ở mọi file
dùng sai kiểu.

---

## B. Câu hỏi cho Thành viên 2 (Ví, giao dịch, genesis, CLI)

**6. Chữ ký số hoạt động thế nào? Vì sao không giả mạo được?**
Ed25519 dùng cặp khoá: khoá riêng ký, khoá công khai xác minh. Từ khoá công khai không suy ngược
được khoá riêng (bài toán logarit rời rạc trên đường cong elliptic). Muốn giả chữ ký của alice
phải có khoá riêng của alice. → `wallet/keys.ts`

**7. Địa chỉ ví từ đâu ra?**
`địa chỉ = 20 byte đầu của SHA-256(public key)`. Nhờ vậy ai cũng kiểm tra được "giao dịch này
đúng là do chủ nhân địa chỉ đó ký" mà không cần cơ quan cấp phát nào. → `addressFromPublicKey()`

**8. Nonce để làm gì?**
Chống tấn công phát lại. Nếu không có nonce, kẻ tấn công chỉ cần **chép lại** một giao dịch hợp lệ
của alice và gửi nhiều lần — chữ ký vẫn đúng nên vẫn được chấp nhận. Nonce bắt mỗi giao dịch phải
mang số thứ tự tăng liên tiếp, gửi lại giao dịch cũ sẽ bị từ chối. → `wallet/state.ts`

**9. Mempool là gì, khác gì với blockchain?**
Mempool là hàng đợi *tạm thời* trong bộ nhớ chứa giao dịch chưa được xác nhận, mỗi node một bản
có thể khác nhau. Blockchain là dữ liệu *vĩnh viễn* đã được đồng thuận, mọi node giống hệt nhau.

**10. Vì sao áp dụng block phải "tất cả hoặc không gì cả"?**
Nếu áp dụng nửa chừng rồi gặp giao dịch lỗi, các node sẽ dừng ở những điểm khác nhau → world state
khác nhau → mạng phân rã. Nên ta thử trên bản sao trước, hợp lệ toàn bộ mới ghi thật.
→ `WorldState.applyBlock()`

**31. CLI tính `nonce` cho giao dịch sắp gửi thế nào?**
`nonce` hiện tại trong sổ số dư **cộng** số giao dịch của người này đang nằm trong mempool
(`cli/index.ts › nextNonce`). Nhờ vậy gửi liên tiếp 3 giao dịch thì chúng mang nonce 0, 1, 2 đúng thứ tự.

**32. Vì sao máy của 4 thành viên ra cùng địa chỉ ví và cùng block genesis?**
Khoá được sinh **tất định từ mật khẩu** (`keyPairFromPassphrase`), và block genesis dùng
`GENESIS_TIMESTAMP` cố định (`config/genesis.ts`). Cùng đầu vào → cùng kết quả, không cần trao đổi.
Hệ thật thì sinh khoá ngẫu nhiên và không bao giờ để khoá riêng trong mã nguồn.

---

## C. Câu hỏi cho Thành viên 3 (Đồng thuận) ★ hỏi nhiều nhất

**11. Vì sao chọn ngưỡng 2/3 mà không phải quá bán (1/2)?**
Với quá bán, hai tập 51% có thể chỉ giao nhau ở vài node, và nếu những node đó gian lận (bỏ phiếu
cho cả hai bên) thì hai block khác nhau cùng được thông qua ở một chiều cao → phân nhánh.
Với 2/3, bất kỳ hai tập 2/3 nào cũng giao nhau ở **hơn 1/3** số validator, mà số node gian lận
tối đa chỉ là f < 1/3, nên chắc chắn có ít nhất **một validator trung thực** nằm trong cả hai tập —
người này không bỏ phiếu hai lần, nên hai block đối nghịch không thể cùng đạt ngưỡng.

**12. Vì sao N = 3f + 1?** *(TV1 trả lời — `validatorSet.ts` thuộc TV1)*
Cần chờ được N − f phản hồi (f node có thể im lặng vĩnh viễn). Trong N − f phản hồi đó có thể có
tới f phản hồi dối trá, còn lại N − 2f là thật. Để phe thật luôn thắng: N − 2f > f ⟹ N > 3f.
Với N = 4 thì f = 1.

**13. Vì sao cần **hai** vòng bỏ phiếu?**
Vòng prevote cho biết "tôi đồng ý block này". Nhưng nếu commit ngay sau prevote, một node có thể
thấy đủ 2/3 và commit, trong khi node khác chưa thấy đủ, đến round sau lại commit block khác →
phân nhánh. Vòng precommit là lời tuyên bố công khai "tôi đã **thấy** 2/3 mạng đồng ý", nhờ đó
mọi node commit đều dựa trên cùng một sự kiện đã được đa số chứng kiến.

**14. Leader được chọn thế nào? Có bị độc quyền không?** *(TV1 trả lời — `validatorSet.ts` thuộc TV1)*
`leader = validators[(height + round) % N]`. Đổi chiều cao thì đổi leader nên không ai tạo block
mãi; đổi round thì đổi leader nên leader chết sẽ có người thay. → `validatorSet.ts`

**15. Leader gian lận thì sao?**
Leader chỉ có quyền *đề xuất*, không có quyền quyết định. Nếu nó đưa giao dịch không hợp lệ,
mọi validator kiểm tra và bỏ phiếu NIL → không đủ 2/3 → hết giờ → view change đổi leader khác.
Nếu nó đề xuất hai block khác nhau cho cùng một round, hệ ghi nhận `double-vote-detected` và
mỗi validator chỉ tính một phiếu cho nó.

**16. Phiếu NIL (phiếu trắng) để làm gì?**
Để phân biệt "tôi còn sống nhưng tôi không đồng ý" với "tôi đã chết". Phiếu NIL không bao giờ
được tính vào ngưỡng commit, nhưng cho mạng biết vòng này chắc chắn thất bại, nên chuyển sang
round mới sớm hơn. → `tallyVotes()` bỏ qua NIL

**17. Người ngoài có bỏ phiếu được không?**
Không. `verifyVote` kiểm tra 3 lớp: (1) id có trong danh sách validator không, (2) public key gửi
kèm có đúng là của validator đó không (chặn mạo danh), (3) chữ ký có hợp lệ không (chặn sửa nội dung).

**18. Tắt 2/4 node thì sao? Hệ hỏng à?**
Không — đó là hành vi đúng. Còn 2 < quorum 3 nên không block nào được commit, mạng **dừng chờ**.
Đây là đánh đổi kinh điển: PBFT ưu tiên **an toàn** (không bao giờ có hai lịch sử mâu thuẫn) hơn
**tính sẵn sàng**. Bật lại một node là mạng chạy tiếp ngay, không mất dữ liệu.

**19. So với Proof-of-Work (Bitcoin) thì khác gì?**
| | PoW | Bỏ phiếu (PBFT) |
|---|---|---|
| Ai tạo block | ai giải được bài toán băm | leader luân phiên |
| Tốn tài nguyên | rất lớn (điện) | gần như không |
| Xác nhận | *xác suất*, phải chờ nhiều block | **tức thời và vĩnh viễn** sau khi commit |
| Có thể phân nhánh | có (reorg) | không, nếu số node lỗi ≤ f |
| Số node | mở, hàng chục nghìn | phải biết trước danh sách, quy mô nhỏ |

**20. Vì sao cần timeout? Không có thì sao?**
Không có timeout, nếu leader chết thì mọi node sẽ chờ vô hạn — mạng đứng mãi mãi. Timeout biến
"chờ vô hạn" thành "chờ có hạn rồi đổi người". → `onRoundTimeout()` trong `engine.ts`

---

## D. Câu hỏi cho Thành viên 4 (Mạng, main.ts, demo.ts)

**21. Node mới tham gia làm sao tin được chuỗi nó tải về?**
Nó không cần tin ai. Với mỗi block tải về, nó tự kiểm tra: hash đúng không, prevHash có nối đúng
không, và **có đủ ≥ 2/3 chữ ký validator hợp lệ ký lên đúng hash đó không**. Không đạt thì loại.
→ `BlockchainNode.syncWithPeers()` gọi `chain.addBlock()` — cùng đường kiểm tra như block mới.

**22. Nếu ban tin bị mất giữa đường thì sao?**
Node gửi theo kiểu "gửi và quên", không đảm bảo tới nơi. Nếu một node lỡ mất phiếu, nó sẽ không
commit được ở vòng đó, nhưng cơ chế đồng bộ định kỳ (4 giây/lần) sẽ kéo nó theo kịp. Mạng vẫn
tiến lên miễn còn ≥ 2/3 node liên lạc được với nhau.

**23. Vì sao dùng HTTP mà không dùng TCP/WebSocket như blockchain thật?**
Chỉ vì mục đích học tập: HTTP dễ quan sát bằng trình duyệt và `curl`, dễ trình bày. Blockchain
thật dùng giao thức P2P riêng có mã hoá và cơ chế khám phá node.

**24. Khoá riêng có bị lộ khi gửi giao dịch không?** *(TV2 trả lời — CLI thuộc phần TV2)*
Không. CLI ký ngay tại máy người dùng rồi chỉ gửi giao dịch **đã ký** qua `POST /tx`.
Node nhận chỉ có chữ ký và public key — đủ để xác minh, không đủ để giả mạo.

**33. Một node khởi động qua những bước nào?**
`main.ts`: ① đọc id validator từ dòng lệnh → ② lấy khoá của validator đó trong `genesis.ts` →
③ `new BlockchainNode()` lắp 6 bộ phận (validators, state, chain, mempool, network, engine) →
④ mở REST API ở cổng 400x → ⑤ `node.start()` chạy bộ máy đồng thuận và đồng bộ định kỳ 4 giây/lần.

**34. `npm run demo` khác chạy mạng thật ở chỗ nào?**
`demo.ts` cho 4 node chạy trong **một** tiến trình: nó tự lắp chain, mempool, engine (không dùng
`node.ts`, `api.ts`, `p2p.ts`), hàm `broadcast` gọi thẳng sang node khác thay vì gửi HTTP, và không có
đồng bộ định kỳ. Còn bộ máy đồng thuận, chuỗi, ví thì dùng **y hệt** code chạy thật — nhờ `engine.ts`
không biết gì về HTTP, chỉ nhận một hàm `broadcast` từ bên ngoài.

**35. Test phần mạng kiểm tra gì mà không cần bật 4 node?**
`tests/network.test.ts` mở API ở cổng ngẫu nhiên (cổng 0), thay `broadcast` bằng một mảng để xem node
đã "phát" gì, và dùng "peer giả" trả về block tuỳ ý để thử đồng bộ: block đủ 3 chữ ký thì nhận,
block không có phiếu hoặc bị sửa số tiền thì từ chối.

---

## E. Câu hỏi "khó" thầy hay hỏi thêm

**25. Hệ này còn thiếu gì so với blockchain thật?**
Trung thực nói: (a) dữ liệu chỉ nằm trong RAM, tắt node là mất — thật cần LevelDB/RocksDB;
(b) danh sách validator cố định — thật có cơ chế thêm/bớt validator và đặt cọc (staking);
(c) chưa phạt validator gian lận (slashing); (d) chưa có hợp đồng thông minh;
(e) chưa có xác thực/mã hoá tầng mạng.

**26. Nếu muốn mở rộng lên 100 validator thì sao?**
PBFT có độ phức tạp ban tin O(N²) nên sẽ nghẽn. Hướng giải quyết thực tế: gộp chữ ký (BLS
aggregate signature) để nhiều phiếu thành một, hoặc dùng ủy quyền như DPoS chọn ra nhóm nhỏ
validator luân phiên.

**27. Tại sao có phí giao dịch?**
Hai mục đích: (a) trả công cho validator tạo block, (b) chống spam — gửi rác cũng tốn tiền.
Trong code, toàn bộ phí của block được cộng cho địa chỉ của validator đề xuất block đó.
