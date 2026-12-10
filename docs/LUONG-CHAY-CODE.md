# Luồng chạy của code — truy vết từng bước

Tài liệu này trả lời câu hỏi: **"Gõ một lệnh thì code chạy qua những file nào, theo thứ tự nào?"**

Ký hiệu: `file.ts › tênHàm()`

---

## 🚀 Cách nhanh nhất để thấy toàn bộ luồng

```bash
npm run demo
```

Lệnh này chạy cả 4 node trong một tiến trình và **tường thuật từng bước bằng tiếng Việt**:
một giao dịch đi từ ví vào chuỗi, bằng chứng đồng thuận trông thế nào, tắt leader thì mạng
xử lý ra sao, và 5 kiểu tấn công bị chặn ở đâu. Xem xong file này sẽ dễ hiểu hơn nhiều.

---

## LUỒNG 1 — Khởi động một node

```
Bạn gõ:  npm run node1
   │
   ▼
main.ts
   │  ① đọc tham số "v1"
   │  ② config/genesis.ts › validatorSecretById('v1')   → lấy danh tính + khoá riêng
   │  ③ new BlockchainNode({ self })
   │        │
   │        ├─ new ValidatorSet(VALIDATORS)      ← TV1: ai được bỏ phiếu, quorum = 3
   │        ├─ new WorldState(GENESIS_BALANCES)  ← TV2: sổ số dư ban đầu
   │        ├─ new Blockchain(state, validators) ← TV1: tạo sẵn block genesis
   │        ├─ new Mempool(state)                ← TV2: phòng chờ rỗng
   │        ├─ new P2PNetwork(3 peer còn lại)    ← TV4: đường liên lạc
   │        └─ new ConsensusEngine({...})        ← TV3: bộ máy bỏ phiếu (chưa chạy)
   │  ④ network/api.ts › startApi(node)          → mở cổng 4001
   │  ⑤ node.start()
   │        ├─ engine.start() → startHeight(1) → enterRound(0)
   │        │     └─ in log: "VÀO VÒNG  Bắt đầu block #1 vòng 0 — leader là v2"
   │        └─ setInterval(syncWithPeers, 4000)  → cứ 4 giây kiểm tra có bị tụt hậu không
   ▼
Node sẵn sàng, đứng chờ giao dịch.
```

---

## LUỒNG 2 — Gửi một giao dịch (luồng quan trọng nhất) ⭐

```bash
npm run cli -- tx alice bob 100 --fee 1
```

### Giai đoạn A — Tại máy người dùng (chưa đụng tới mạng)

```
cli/index.ts › sendTx()
   │
   ├─ config/genesis.ts › walletOf('alice')
   │     └─ wallet/keys.ts › keyPairFromPassphrase()
   │           → ra khoá riêng, khoá công khai, địa chỉ ví của alice
   │
   ├─ GET /balance/<địa chỉ alice>  +  GET /mempool
   │     → tính nonce cho giao dịch sắp gửi
   │
   └─ wallet/transaction.ts › createTransaction()
         ├─ dựng nội dung: from, to, amount, fee, nonce, timestamp, publicKey
         ├─ wallet/keys.ts › signMessage()   ← 🔐 KÝ bằng khoá riêng, NGAY TẠI MÁY
         └─ hashTransaction()                ← băm ra mã định danh
   │
   └─ POST /tx  → gửi giao dịch ĐÃ KÝ lên node (khoá riêng KHÔNG hề rời máy)
```

### Giai đoạn B — Node nhận giao dịch

```
network/api.ts › app.post('/tx')
   │
   └─ network/node.ts › submitTransaction(tx)
         │
         ├─ wallet/mempool.ts › add(tx)   ← 5 cửa kiểm tra:
         │     ① mempool đầy chưa
         │     ② đã có giao dịch này chưa
         │     ③ wallet/transaction.ts › validateTransaction()
         │           → kiểm chữ ký, hash, địa chỉ khớp khoá công khai, số tiền dương
         │     ④ nonce có nối tiếp không
         │     ⑤ số dư có đủ không (đã trừ các giao dịch đang chờ)
         │
         ├─ network/p2p.ts › broadcast({type:'tx'})   → báo cho 3 node kia
         │     └─ 3 node kia: api.ts › POST /p2p/message → node.handleMessage()
         │           → cũng gọi submitTransaction(tx, gossip=false)  ← false để không lan truyền vòng lặp
         │
         └─ consensus/engine.ts › notifyNewTransaction()  → đánh thức bộ máy đồng thuận
```

### Giai đoạn C — Đồng thuận: 4 pha (phần trọng tâm của đề bài)

```
━━━ ① PHA ĐỀ XUẤT — chỉ leader chạy ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
engine.ts › notifyNewTransaction()
   └─ isSelfLeader()?  ← validatorSet.ts › leaderFor(height, round) = (h + r) % 4
         │ ĐÚNG (giả sử là v2)
         └─ scheduleProposal() → chờ 800ms gom thêm giao dịch → tryPropose()
               ├─ mempool.take(10)                      → lấy giao dịch ra
               ├─ core/block.ts › createBlock()
               │     ├─ core/merkle.ts › merkleRoot()   → gộp giao dịch thành 1 hash
               │     └─ core/block.ts › hashBlock()     → băm header ra block hash
               ├─ blockchain.ts › validateCandidate(block, false)  → tự kiểm tra trước
               ├─ p2p.ts › broadcast({type:'proposal'}) → phát cho 3 node kia
               └─ handleProposal(block)                 → tự mình cũng xử lý như mọi người

━━━ ② PHA PREVOTE — cả 4 validator đều chạy ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
engine.ts › handleProposal(block)
   ├─ blockchain.ts › validateCandidate(block, false)   ← 5 điều kiện:
   │     ① nội dung khớp hash?  ② đúng chiều cao?  ③ nối đúng chuỗi?
   │     ④ đúng người là leader?  ⑤ giao dịch áp dụng được lên sổ số dư?
   │
   ├─ HỢP LỆ  → castVote('prevote', block.hash)
   └─ KHÔNG   → castVote('prevote', NIL)   ← phiếu trắng
         │
         └─ consensus/vote.ts › createVote()
               └─ wallet/keys.ts › signMessage()  ← ký lá phiếu
         └─ p2p.ts › broadcast({type:'vote'})  +  tự đếm phiếu của mình

━━━ ③ PHA PRECOMMIT — kích hoạt mỗi khi nhận thêm một phiếu ━━━━━━━━━━━━━━
engine.ts › handleVote(vote)
   ├─ vote.ts › verifyVote()      ← phiếu thật hay giả (3 lớp chặn)
   ├─ chống bỏ phiếu 2 lần        ← 1 validator / 1 loại phiếu / 1 vòng = 1 phiếu
   └─ checkThresholds()
         └─ vote.ts › tallyVotes(prevotes, quorum=3)
               │ ĐỦ 3/4 phiếu cho cùng một block
               └─ castVote('precommit', blockHash)   → ký & phát tiếp phiếu vòng 2

━━━ ④ PHA CHỐT ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
engine.ts › checkThresholds()
   └─ vote.ts › tallyVotes(precommits, quorum=3)
         │ ĐỦ 3/4
         └─ commit()
               ├─ gắn tập phiếu precommit vào block.commitVotes  ← BẰNG CHỨNG ĐỒNG THUẬN
               ├─ core/blockchain.ts › addBlock(block)
               │     ├─ validateCandidate(block, true)  ← lần này BẮT BUỘC có phiếu
               │     │     └─ vote.ts › verifyCommitProof()  → đủ 3 chữ ký hợp lệ?
               │     └─ wallet/state.ts › applyBlock()  → CHUYỂN TIỀN THẬT
               │           ├─ trừ tiền người gửi, tăng nonce
               │           ├─ cộng tiền người nhận
               │           └─ cộng phí cho ví của leader
               ├─ mempool.remove(txs)          → giao dịch rời phòng chờ ✔
               └─ setTimeout 200ms → startHeight(chiều cao + 1)  → LẶP LẠI TỪ ĐẦU
```

---

## LUỒNG 3 — Leader chết, mạng tự đổi người (view change)

```
enterRound(round) → armRoundTimer()  → bấm giờ 5000ms
   │
   │  ... không ai đề xuất block vì leader đã tắt ...
   │
   ▼ hết giờ
engine.ts › onRoundTimeout(height, round)
   ├─ stats.viewChanges++
   ├─ in log: "⏰ ĐỔI LEADER  Hết 5000ms... chuyển quyền đề xuất sang v4"
   └─ enterRound(round + 1)
         └─ validatorSet.ts › leaderFor(height, round+1)  ← (h + r + 1) % 4 → LEADER MỚI
               └─ leader mới chạy tryPropose() → quay lại pha ① như bình thường
```

Ba node còn lại vẫn đủ 3/4 = quorum ⇒ block vẫn được chốt, chỉ chậm hơn một nhịp.
Nếu tắt tiếp một node nữa (còn 2 < 3) thì `tallyVotes` không bao giờ đủ ngưỡng ⇒
mạng **dừng lại chờ**, tuyệt đối không tạo ra block chưa được đồng thuận.

---

## LUỒNG 4 — Node khởi động lại và bắt kịp mạng (đồng bộ)

```
node.ts › setInterval(syncWithPeers, 4000)
   │
   └─ syncWithPeers()
         ├─ p2p.ts › fetchStatus(peer)   → "bạn đang ở chiều cao nào?"
         │     └─ peer cao hơn mình?
         ├─ p2p.ts › fetchBlocks(peer, từ chiều cao của mình)  → GET /p2p/blocks
         └─ với TỪNG block tải về:
               blockchain.ts › addBlock(block)
                     ├─ validateBlockStructure()      → hash có khớp không
                     ├─ prevHash có nối đúng không
                     ├─ vote.ts › verifyCommitProof() → ⭐ có đủ 3 chữ ký thật không
                     └─ state.applyBlock()            → cập nhật số dư
         └─ engine.notifyChainAdvanced()  → bộ máy đồng thuận nhảy tới chiều cao mới
```

⭐ **Điểm cần nhấn khi vấn đáp:** node tải block về **không tin peer**. Nó đi qua đúng
cửa kiểm tra như block mới, phải có đủ ≥ 2/3 chữ ký validator hợp lệ mới nhận.

---

## LUỒNG 5 — Kẻ xấu sửa trộm block cũ, lệnh verify phát hiện (màn demo của TV1)

```
Bạn gõ:  npm run cli -- tamper 1
   │
   └─ cli/index.ts › tamper()                       ← TV2
         └─ POST /demo/tamper/1  ──HTTP──►  api.ts   ← TV4
               └─ blockchain.ts › tamperForDemo(1)   ← TV1
                     └─ đổi amount của giao dịch đầu tiên thành 999999
                        (giữ nguyên hash và chữ ký cũ — đúng kiểu kẻ xấu sửa dữ liệu)

Bạn gõ:  npm run cli -- verify
   │
   └─ cli/index.ts › verify()
         └─ GET /verify  ──HTTP──►  api.ts
               └─ blockchain.ts › verifyChain()     duyệt từng block từ #1:
                     ├─ block.ts › validateBlockStructure()   → Merkle root, block hash
                     ├─ prevHash có nối đúng block trước không
                     ├─ transaction.ts › validateTransaction() → ✘ "Hash giao dịch không khớp nội dung"
                     └─ vote.ts › verifyCommitProof()          → đủ 3 chữ ký validator
```

⭐ **Điểm cần nhấn:** chỉ node v1 bị sửa. Chạy `verify --node http://127.0.0.1:4002` thì node v2
vẫn hợp lệ — mỗi node giữ bản sao riêng, sửa một bản không lừa được ai.

---

## Bảng tra cứu nhanh: "Chuyện này xảy ra ở file nào?"

| Câu hỏi | File | Hàm |
|---|---|---|
| Giao dịch được ký ở đâu? | `wallet/transaction.ts` | `createTransaction()` |
| Chữ ký được kiểm tra ở đâu? | `wallet/keys.ts` | `verifySignature()` |
| Ai là leader lúc này? | `consensus/validatorSet.ts` | `leaderFor()` |
| Block được tạo ở đâu? | `core/block.ts` | `createBlock()` |
| Bỏ phiếu ở đâu? | `consensus/engine.ts` | `castVote()` |
| Đếm phiếu ở đâu? | `consensus/vote.ts` | `tallyVotes()` |
| Quyết định "đã đủ 2/3 chưa"? | `consensus/engine.ts` | `checkThresholds()` |
| Block vào chuỗi ở đâu? | `core/blockchain.ts` | `addBlock()` |
| Tiền được chuyển ở đâu? | `wallet/state.ts` | `applyTransaction()` |
| Leader chết thì xử lý ở đâu? | `consensus/engine.ts` | `onRoundTimeout()` |
| Node tụt hậu bắt kịp ở đâu? | `network/node.ts` | `syncWithPeers()` |
| Kiểm tra cả chuỗi ở đâu? | `core/blockchain.ts` | `verifyChain()` |
| Demo sửa trộm block ở đâu? | `core/blockchain.ts` | `tamperForDemo()` |
| Node khởi động ở đâu? | `src/main.ts` | (5 bước từ trên xuống) |
