# Kiến trúc hệ thống Blockchain-TLU

Mạng thanh toán liên ngân hàng xuyên biên giới trên một blockchain liên minh: mỗi NHTW vận hành một
validator, các NHTM giao dịch trên sổ cái chung, mọi block cần chữ ký của trên 2/3 validator.
Báo cáo đầy đủ ở [`report/baocao.md`](../report/baocao.md). Tài liệu này là bản tra cứu cho lập trình viên.

---

## 1. Mô hình triển khai

```mermaid
flowchart TB
  bvn["Hệ thống lõi<br/>NHTM Việt Nam"] -->|"REST API"| nvn["Validator vn<br/>NHTW Việt Nam :4001"]
  bth["Hệ thống lõi<br/>NHTM Thái Lan"] -->|"REST API"| nth["Validator th<br/>NHTW Thái Lan :4002"]
  bsg["Hệ thống lõi<br/>NHTM Singapore"] -->|"REST API"| nsg["Validator sg<br/>NHTW Singapore :4003"]
  bmy["Hệ thống lõi<br/>NHTM Malaysia"] -->|"REST API"| nmy["Validator my<br/>NHTW Malaysia :4004"]
  nvn <--> p2p(["P2P HTTP — đề xuất, phiếu, giao dịch đều có chữ ký node"])
  nth <--> p2p
  nsg <--> p2p
  nmy <--> p2p
  p2p -.->|"đồng bộ block"| aud["auditor :4005<br/>node quan sát (kiểm toán)"]
```

| Vai trò | Ví / khoá | Quyền trên chuỗi |
|---|---|---|
| NHTW (`cb-vn`, `cb-th`, `cb-sg`, `cb-my`) | `testnet/wallets/cb-*.json` | Phát hành (`mint`), thu hồi (`burn`) **đồng tiền của nước mình**; chuyển tiền |
| NHTM (`bank-vn`, `bank-th`, …) | `testnet/wallets/bank-*.json` | Chuyển tiền, chào/chấp nhận/huỷ hoán đổi PvP. Muốn rút dự trữ thì chuyển token về NHTW để NHTW thu hồi |
| Validator (`vn`, `th`, `sg`, `my`) | `testnet/nodes/<id>/node-key.json` | Đề xuất block, bỏ phiếu; đề xuất và biểu quyết quản trị |
| Node quan sát (`auditor`) | `testnet/nodes/auditor/node-key.json` | Không bỏ phiếu. Đồng bộ và tự kiểm chứng toàn chuỗi |

Đồng tiền mẫu: VND (0 chữ số thập phân), THB, SGD, MYR (2 chữ số). Mỗi đồng tiền có đúng một bên phát hành.

---

## 2. Kiến trúc phân tầng

Tầng trên chỉ gọi tầng dưới. Hai phần cốt lõi (đồng thuận + chuỗi khối, sổ cái) thuộc TV1 và TV2;
TV3 làm cấu trúc dữ liệu nền, TV4 làm node, mạng P2P, vận hành và giao diện.

```mermaid
flowchart TB
  subgraph UI["Giao diện — TV4"]
    cli["cli/index.ts"]
    web["web/ app.js · index.html"]
  end
  subgraph OPS["Vận hành — TV4"]
    main["main.ts · config/config.ts · config/testnet.ts"]
    api["network/api.ts"]
  end
  subgraph NODE["Node và P2P — TV4"]
    node["network/node.ts"]
    p2p["network/p2p.ts · auth.ts · local.ts"]
  end
  subgraph CONS["Đồng thuận — TV1"]
    eng["consensus/engine.ts"]
    vp["vote.ts · proposal.ts"]
    sig["signer.ts"]
  end
  subgraph CHAIN["Chuỗi khối — TV1"]
    bc["core/blockchain.ts"]
    st["storage.ts"]
  end
  subgraph BASE["Cấu trúc dữ liệu nền — TV3"]
    blk["core/block.ts · merkle.ts · hash.ts"]
    vs["consensus/validatorSet.ts"]
  end
  subgraph LED["Sổ cái — TV2"]
    ws["ledger/state.ts"]
    mp["ledger/mempool.ts"]
    tx["transaction.ts · keys.ts · amount.ts · keystore.ts"]
    gen["config/genesis.ts"]
  end
  cli --> api
  web --> api
  main --> node
  api --> node
  node --> eng
  node --> p2p
  node --> mp
  eng --> bc
  eng --> vp
  eng --> sig
  bc --> blk
  bc --> st
  bc --> vs
  bc --> ws
  mp --> ws
  ws --> tx
```

`network/node.ts` là chỗ duy nhất lắp ráp mọi thứ. `ConsensusEngine` không biết gì về HTTP: nó nhận
hàm `broadcast` từ node. Nhờ vậy cùng một bộ máy chạy được trên `HttpTransport` (thật) và `LocalNetwork`
(mô phỏng trong bộ nhớ, dùng cho demo và kiểm thử, có thể làm rơi bản tin hoặc tắt node theo ý muốn).

---

## 3. Mô hình dữ liệu

```mermaid
classDiagram
  class Block {
    header: BlockHeader
    hash = SHA256(header)
    proposerSignature
    transactions: Transaction[]
    commitVotes: Vote[]  trên 2/3 precommit
  }
  class BlockHeader {
    chainId
    height, round
    prevHash
    timestamp
    proposer
    txRoot  Merkle root
    stateRoot  băm sổ cái SAU block
    validatorsHash
  }
  class Transaction {
    chainId, type, from
    nonce, timestamp
    payload
    publicKey, signature
    hash = SHA256(canonical body)
  }
  class Vote {
    chainId, type: prevote|precommit
    height, round
    blockHash | NIL
    validatorId, signature
  }
  class Proposal {
    chainId, height, round
    polRound  -1 hoặc vòng có polka
    blockHash, proposer, signature
    block
  }
  class WorldState {
    accounts: nonce + số dư từng đồng tiền
    members, currencies
    validators, observers
    offers  lệnh chào PvP + ký quỹ
    proposals  đề xuất quản trị
    payments  from:paymentId → tx
    stateRoot()
  }
  Block *-- BlockHeader
  Block *-- Transaction
  Block *-- Vote
  Proposal --> Block
  BlockHeader ..> WorldState : stateRoot
```

Hai quyết định thiết kế cần nói được khi vấn đáp:

- **Mã băm block chỉ tính từ header**, không gồm `commitVotes`. Validator ký lên mã băm block, nên phiếu
  không thể nằm trong dữ liệu được băm. Dù vậy, phiếu vẫn được bảo vệ: mỗi phiếu tự có chữ ký trên `blockHash`.
- **`stateRoot` nằm trong header.** Leader khai sai kết quả (ví dụ tự cộng tiền cho mình) thì `stateRoot`
  không khớp với kết quả các validator tự tính, nên họ bầu NIL. Khi khởi động lại, node so `stateRoot`
  để phát hiện dữ liệu hỏng.

Mọi chữ ký đều ký trên **JSON chuẩn hoá** (khoá sắp xếp, bỏ trường `undefined`) và đều có `chainId`,
nên chữ ký của mạng này không dùng lại được ở mạng khác.

### Tám loại giao dịch

| Loại | Người gửi | Điều kiện chính | Tác động |
|---|---|---|---|
| `mint` | Bên phát hành của đồng tiền | Người nhận là thành viên | Cộng số dư, tăng tổng cung |
| `burn` | Bên phát hành của đồng tiền | Bên phát hành giữ đủ số token đó | Trừ số dư, giảm tổng cung |
| `transfer` | Thành viên chưa bị đóng băng | Người nhận là thành viên hoạt động; đủ số dư; `paymentId` chưa dùng | Trừ người gửi, cộng người nhận, ghi chỉ mục `paymentId` |
| `swap_offer` | Thành viên | Hai đồng tiền khác nhau; đối tác là thành viên; hạn trong tương lai; đủ số dư | Chuyển vế `give` vào ký quỹ; mã lệnh chào = mã băm giao dịch |
| `swap_accept` | Đúng đối tác | Lệnh còn mở, còn hạn; đủ vế `receive` | Chuyển **đồng thời** hai vế, đóng lệnh |
| `swap_cancel` | Một trong hai bên | Lệnh còn mở | Hoàn ký quỹ cho người chào |
| `gov_propose` | Validator | Hành động hợp lệ với trạng thái hiện tại | Tạo đề xuất với 1 phiếu |
| `gov_approve` | Validator khác, chưa đồng ý | Đề xuất còn mở | Thêm phiếu. Đủ quorum thì kiểm tra lại và thực thi |

Hành động quản trị: `add_member`, `set_frozen`, `add_currency`, `add_validator`, `remove_validator`,
`add_observer`, `remove_observer`.

**Bất biến được kiểm thử:** với mỗi đồng tiền, *tổng cung = tổng số dư mọi tài khoản + phần đang ký quỹ*.

---

## 4. Đồng thuận Tendermint

### 4.1. Máy trạng thái của một validator ở một chiều cao

```mermaid
stateDiagram-v2
  [*] --> Propose: bắt đầu vòng r
  Propose --> Prevote: nhận đề xuất hợp lệ → prevote block
  Propose --> Prevote: đề xuất sai / bị khoá vào block khác → prevote NIL
  Propose --> Prevote: hết giờ (3 s + r·0,5 s) → prevote NIL
  Prevote --> Precommit: trên 2/3 prevote cho block → KHOÁ + precommit block
  Prevote --> Precommit: trên 2/3 prevote NIL hoặc hết giờ → precommit NIL
  Precommit --> Commit: trên 2/3 precommit cho block
  Precommit --> Propose: hết giờ → vòng r+1, đổi leader
  Commit --> [*]: lưu block, sang chiều cao kế tiếp
```

### 4.2. Bảng quy tắc (`ConsensusEngine.applyRules`)

Mỗi khi có bản tin mới hoặc hết giờ, bộ máy duyệt các quy tắc theo thứ tự. Quy tắc đầu tiên thoả mãn
được áp dụng, rồi lặp lại cho tới khi không còn quy tắc nào. Mỗi quy tắc chỉ kích hoạt một lần mỗi vòng.

| # | Điều kiện | Hành động | Hàm trong `engine.ts` |
|---|---|---|---|
| 1 | Trên 2/3 precommit cho block B ở **bất kỳ** vòng nào | Chốt B kèm các phiếu đó làm bằng chứng | `tryCommitBlock` |
| 2 | ≥ f + 1 validator đã ở vòng r' > r | Nhảy sang vòng r' | `trySkipRound` |
| 3 | Đang chờ đề xuất, nhận đề xuất mới (`polRound = −1`) | Prevote B nếu hợp lệ **và** (chưa khoá hoặc đang khoá chính B); ngược lại NIL | `tryPrevoteNewBlock` |
| 4 | Đang chờ đề xuất, nhận đề xuất lại kèm `polRound` đã có 2/3 prevote | Prevote B nếu hợp lệ **và** khoá của mình không mới hơn `polRound` (hoặc khoá chính B) | `tryPrevoteReproposedBlock` |
| 5 | Thấy trên 2/3 prevote bất kỳ ở vòng này | Bấm giờ chờ prevote | `armPrevoteTimer` |
| 6 | Trên 2/3 prevote cho block của đề xuất vòng này | **Khoá** B (nếu đang ở bước prevote), precommit B; ghi `validBlock`; lưu khoá xuống đĩa | `tryLockAndPrecommit` |
| 7 | Trên 2/3 prevote NIL | Precommit NIL | `tryPrecommitNil` |
| 8 | Thấy trên 2/3 precommit bất kỳ ở vòng này | Bấm giờ chờ precommit; hết giờ thì sang vòng mới | `armPrecommitTimer` |

Leader của vòng mới **bắt buộc đề xuất lại `validBlock`** nếu có (kèm `polRound`), thay vì dựng block mới.

### 4.3. Vì sao khoá block ngăn phân nhánh

Kịch bản (kiểm thử `KỊCH BẢN PHÂN NHÁNH CỦA BẢN CŨ` trong `tests/consensus.test.ts`):

```mermaid
sequenceDiagram
  participant SG as sg (leader vòng 0)
  participant TH as th (leader vòng 1)
  participant VN as vn
  participant MY as my
  SG->>TH: Đề xuất X
  SG->>VN: Đề xuất X
  Note over MY: Không nhận được đề xuất → prevote NIL
  Note over SG,VN: sg, th, vn prevote X → thấy 3 prevote → KHOÁ X, precommit X
  Note over SG: Nhận precommit của th, vn → đủ 3 → CHỐT X
  Note over TH,MY: Precommit của sg bị mất → chỉ thấy X, X, NIL → hết giờ, sang vòng 1
  Note over TH: Đang khoá X → ĐỀ XUẤT LẠI X (polRound = 0)
  TH->>VN: Đề xuất lại X
  TH->>MY: Đề xuất lại X
  Note over TH,MY: th, vn, my prevote X → precommit X → CHỐT X
```

Không có khoá, `th` sẽ đề xuất block Y mới ở vòng 1, và `th`, `vn`, `my` có thể chốt Y trong khi `sg`
đã chốt X: chuỗi phân nhánh. Kiểm thử đột biến (tạm tắt các dòng khoá trong `engine.ts`) làm kiểm thử
này thất bại với hai mã băm khác nhau, chứng tỏ kiểm thử bắt đúng lỗi.

**Lý do toán học:** hai tập trên 2/3 trong N = 3f + 1 validator giao nhau ở ít nhất f + 1 validator, tức là có
ít nhất một validator trung thực. Validator trung thực đã khoá X thì không prevote block khác, trừ khi
thấy 2/3 prevote cho block khác ở vòng mới hơn. Điều này không thể xảy ra khi X đã được chốt.

### 4.4. Chống ký đôi và khôi phục sau sự cố

| Cơ chế | File trên đĩa | Tác dụng |
|---|---|---|
| `PrivValidator` | `data/signer-state.json` | Nhớ (chiều cao, vòng, bước) và dữ liệu đã ký gần nhất. Ký lại đúng dữ liệu cũ thì trả chữ ký cũ; dữ liệu khác ở cùng vị trí hoặc lùi bước thì **từ chối**. Ghi file tạm, `fsync`, rồi đổi tên |
| Nhật ký khoá | `data/consensus-lock.json` | `lockedRound`, `lockedBlock`, `validRound`, `validBlock`. Khởi động lại giữa chừng vẫn giữ cam kết |

### 4.5. Tham số

| Tham số | Mặc định | Ý nghĩa |
|---|---|---|
| `timeoutProposeMs` | 3000 | Chờ đề xuất trước khi bầu NIL |
| `timeoutPrevoteMs` / `timeoutPrecommitMs` | 1000 / 1000 | Chờ thêm phiếu khi đã có 2/3 phiếu lẫn lộn |
| `timeoutDeltaMs` | 500 | Mỗi vòng sau cộng thêm vào các thời gian chờ |
| `proposeDelayMs` | 300 | Leader chờ gom giao dịch |
| `commitDelayMs` | 300 | Nghỉ giữa hai chiều cao |
| `rebroadcastMs` | 2000 | Gửi lại đề xuất và phiếu của mình ở vòng hiện tại |
| `maxClockDriftMs` | 15000 | Block có giờ vượt đồng hồ người bầu quá mức này bị bầu NIL |
| `createEmptyBlocks` | `false` | Mạng rảnh thì không tạo block rỗng |
| `params.maxTxPerBlock` (genesis) | 200 | Giao dịch tối đa mỗi block, là luật chung của mọi node |

---

## 5. Sáu cửa kiểm tra block (`core/blockchain.ts`)

| Cửa | Kiểm tra | Dùng khi |
|---|---|---|
| ① Cấu trúc | `chainId`, kiểu dữ liệu, giao dịch không trùng, `txRoot` = Merkle root, `hash` = SHA-256(header) | Bỏ phiếu, chốt, đồng bộ, kiểm toán |
| ② Vị trí | `height` = chiều cao kế tiếp, `prevHash` = mã băm block cuối | Bỏ phiếu, chốt, đồng bộ |
| ③ Thời gian | Lớn hơn block trước; khi bỏ phiếu thì không vượt đồng hồ quá 15 giây | Bỏ phiếu (đủ), chốt (chỉ tăng dần) |
| ④ Validator | `validatorsHash` đúng; người tạo là validator và đúng leader của (height, round); chữ ký đúng; ≤ `maxTxPerBlock` | Bỏ phiếu, chốt, đồng bộ |
| ⑤ Sổ cái | Áp dụng từng giao dịch lên **bản sao** sổ cái; `stateRoot` khớp header | Bỏ phiếu, chốt, đồng bộ, kiểm toán |
| ⑥ Bằng chứng | Trên 2/3 precommit hợp lệ, cùng vòng, cho đúng block, không trùng người | Chốt, đồng bộ, kiểm toán |

Đồng bộ từ peer đi qua đúng `commitBlock`, nên một peer gian lận không thể đưa block giả vào.

---

## 6. Hàng đợi, mạng và lưu trữ

**Mempool** (`ledger/mempool.ts`) giữ một *trạng thái chờ* = sổ cái đã chốt + các giao dịch đang chờ.
Giao dịch mới chỉ được nhận nếu áp dụng được lên trạng thái đó, nên nonce luôn liền mạch và không chi vượt
số dư khi cộng dồn. Leader lấy giao dịch theo thứ tự đến. Giới hạn: 5.000 giao dịch, 200 mỗi người gửi,
quá 10 phút thì bỏ.

**P2P** (`network/p2p.ts`, `auth.ts`):

- Mọi yêu cầu `/p2p/*` mang header `x-node-id`, `x-node-time`, `x-node-sig`.
- Chữ ký Ed25519 phủ phương thức, đường dẫn, thời điểm và SHA-256 của thân yêu cầu.
- Lệch giờ quá 60 giây thì bị từ chối, để chặn phát lại yêu cầu cũ.
- Đề xuất và phiếu được gửi song song.
- Giao dịch đi qua **hàng đợi tuần tự cho từng peer**, để peer nhận đúng thứ tự nonce. Lỗi này từng được
  phát hiện khi đo hiệu năng: 200 giao dịch mất 7,2 giây; sau khi sửa còn 1,2 giây.

**Lưu trữ** (`core/storage.ts`): mỗi node có một file `data/chain.db` (SQLite, WAL, `synchronous = FULL`).

| Bảng | Nội dung |
|---|---|
| `meta` | `chainId`, mã băm genesis (phát hiện thư mục dữ liệu của mạng khác) |
| `blocks` | Chiều cao, mã băm, block (JSON) |
| `txs` | Mã băm giao dịch → (chiều cao, vị trí, loại) |
| `tx_parties` | Địa chỉ liên quan → giao dịch, để tra lịch sử |
| `state` | Ảnh chụp sổ cái sau block mới nhất |

Block, chỉ mục và ảnh chụp sổ cái được ghi trong **một** giao dịch SQLite. Mất điện giữa chừng thì hoặc
có đủ cả ba, hoặc không có gì.

---

## 7. An toàn

| Tình huống | Cơ chế chặn | Ở đâu |
|---|---|---|
| Giả mạo người gửi | Chữ ký Ed25519; khoá công khai phải khớp địa chỉ | `ledger/transaction.ts` |
| Phát lại giao dịch cũ | Nonce tăng dần theo tài khoản | `ledger/state.ts` |
| Dùng chữ ký sang mạng khác | `chainId` nằm trong mọi dữ liệu ký | `transaction.ts`, `vote.ts`, `proposal.ts` |
| Hệ thống lõi gửi trùng lệnh | `paymentId` duy nhất theo người gửi | `ledger/state.ts` |
| NHTM tự "in tiền" | Chỉ bên phát hành của đồng tiền được `mint` | `ledger/state.ts` |
| Một bên PvP không giao tiền | Ký quỹ trước; hai vế trong cùng một giao dịch | `ledger/state.ts` |
| Leader khai sai kết quả | Validator tự tính `stateRoot` và so | `core/blockchain.ts` |
| Leader đề xuất hai block | Chỉ giữ đề xuất đầu, ghi nhận gian lận | `consensus/engine.ts` |
| Validator bỏ hai phiếu | Chỉ tính phiếu đầu; bằng chứng chốt không nhận trùng người | `engine.ts`, `vote.ts` |
| Validator ký đôi sau khi khởi động lại | Bộ ký có trạng thái + nhật ký khoá | `consensus/signer.ts` |
| Hai block khác nhau cùng chiều cao | Khoá block của Tendermint | `consensus/engine.ts` |
| Người ngoài giả node | Kênh `/p2p` bắt buộc chữ ký node có trong danh sách | `network/auth.ts` |
| Sửa trộm dữ liệu trên đĩa | Kiểm toán phát lại toàn chuỗi | `core/blockchain.ts › verifyChain` |
| Lộ file ví | PBKDF2-SHA256 600.000 vòng + AES-256-GCM; quyền file 0600 | `ledger/keystore.ts` |
| Gửi ồ ạt giao dịch | Giới hạn tần suất theo IP, giới hạn hàng đợi | `network/api.ts`, `ledger/mempool.ts` |
| Truy cập API trái phép | Token Bearer (tuỳ chọn) | `network/api.ts` |
| Hai node hỏng (2/4 < quorum) | Mạng dừng an toàn, không tạo block | `consensus/engine.ts` |

**Giới hạn đã biết:** kênh truyền chưa mã hoá TLS, mọi thành viên thấy mọi giao dịch, khoá node nằm trong
file (chưa dùng HSM). Chi tiết ở chương VIII của báo cáo.

---

## 8. REST API

| Đường dẫn | Chức năng |
|---|---|
| `POST /tx` | Gửi giao dịch đã ký → `{ ok, hash, status: 'pending' }` hoặc 400 kèm lý do |
| `GET /txs/:hash` | `committed` (kèm chiều cao, bằng chứng Merkle, `proofValid`) / `pending` / `rejected` (kèm lý do) / 404 |
| `GET /txs?address=` | Lịch sử giao dịch của một địa chỉ |
| `GET /payments/:from/:paymentId` | Tra lệnh thanh toán theo mã nghiệp vụ |
| `GET /accounts/:address` | Số dư, nonce, `nextNonce` |
| `GET /members` · `/currencies` · `/offers` · `/proposals` | Thành viên kèm số dư · đồng tiền kèm tổng cung và phần ký quỹ · lệnh chào · đề xuất |
| `GET /blocks?limit&before` · `/blocks/:height` · `/blocks/latest` | Danh sách và chi tiết block |
| `GET /status` · `/network` · `/consensus` · `/validators` · `/mempool` | Trạng thái node, mạng, vòng đồng thuận |
| `GET /verify` | Kiểm toán toàn chuỗi |
| `GET /events` | SSE: `hello`, `block`, `ping` mỗi 15 giây |
| `GET /health` | Kiểm tra sống (dùng cho healthcheck của Docker) |
| `POST /p2p/message` · `GET /p2p/status` · `GET /p2p/blocks` | Kênh nội bộ, bắt buộc chữ ký node |
| `POST /demo/tamper/:height` | Chỉ khi `api.enableDemo = true` |
| `/ui/` | Giao diện web |
