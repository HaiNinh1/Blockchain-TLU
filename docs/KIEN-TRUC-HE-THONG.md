# Kiến trúc hệ thống Blockchain-TLU

Tài liệu này mô tả toàn bộ kiến trúc hiện tại của mã nguồn **Blockchain-TLU** thông qua các sơ đồ trực quan (Mermaid) bám sát từng module, lớp, hàm và luồng dữ liệu đang chạy trong code.

---

## 1. Kiến trúc tổng thể: Mạng 4 node & 4 tầng chức năng

Hệ thống gồm **4 node validator độc lập** (`v1`–`v4`, chạy tại `127.0.0.1:4001`–`4004`), không có máy chủ trung tâm. Mỗi node tự chứa đầy đủ 4 tầng phần mềm và giao tiếp với nhau qua HTTP/JSON (`POST /p2p/message`, `GET /status`, `GET /p2p/blocks`).

```mermaid
flowchart TB
    User["Người dùng / CLI (src/cli/index.ts)"]
    User -->|"Ký tx tại máy bằng Ed25519 -> POST /tx, GET /chain, /verify..."| API

    subgraph Node1["Node v1 (127.0.0.1:4001)"]
        API["REST API (src/network/api.ts)"]
        NodeCore["BlockchainNode (src/network/node.ts)"]
        P2P["P2PNetwork (src/network/p2p.ts)"]

        subgraph LayerWallet["Tầng Ví & Trạng thái (TV2)"]
            Tx["Transaction & Keys (keys.ts, transaction.ts)"]
            Mempool["Mempool (mempool.ts)"]
            State["WorldState (state.ts)"]
        end

        subgraph LayerConsensus["Tầng Đồng thuận (TV3 + TV1)"]
            Engine["ConsensusEngine (engine.ts)"]
            Vote["Vote & Tally (vote.ts)"]
            VSet["ValidatorSet (validatorSet.ts)"]
        end

        subgraph LayerCore["Tầng Core Chuỗi khối (TV1)"]
            Chain["Blockchain (blockchain.ts)"]
            Block["Block & Merkle & Hash (block.ts, merkle.ts, hash.ts)"]
        end

        API --> NodeCore
        NodeCore --> Mempool
        NodeCore --> Engine
        NodeCore --> Chain
        NodeCore --> P2P
        Engine --> Vote
        Engine --> VSet
        Engine --> Mempool
        Engine --> Chain
        Mempool --> State
        Mempool --> Tx
        Chain --> Block
        Chain --> State
        Chain --> VSet
        Chain --> Vote
    end

    Node2["Node v2 (127.0.0.1:4002)"]
    Node3["Node v3 (127.0.0.1:4003)"]
    Node4["Node v4 (127.0.0.1:4004)"]

    P2P <-->|"HTTP POST /p2p/message & GET /p2p/blocks"| Node2
    P2P <-->|"HTTP POST /p2p/message & GET /p2p/blocks"| Node3
    P2P <-->|"HTTP POST /p2p/message & GET /p2p/blocks"| Node4
```

### Phân chia trách nhiệm theo 4 thành viên

| Tầng | Phụ trách | Các file chính |
|---|---|---|
| **Core & ValidatorSet** | TV1 — Nguyễn Hồng Phúc | `src/types.ts`, `src/core/hash.ts`, `src/core/merkle.ts`, `src/core/block.ts`, `src/core/blockchain.ts`, `src/consensus/validatorSet.ts` |
| **Ví, Giao dịch & CLI** | TV2 — Nguyễn Hải Ninh | `src/wallet/keys.ts`, `src/wallet/transaction.ts`, `src/wallet/state.ts`, `src/wallet/mempool.ts`, `src/config/genesis.ts`, `src/cli/index.ts` |
| **Đồng thuận bỏ phiếu** | TV3 — Nguyễn Hữu Quân | `src/consensus/vote.ts`, `src/consensus/engine.ts` |
| **Mạng P2P & Vận hành** | TV4 — Trần Văn Hồng Quân | `src/network/p2p.ts`, `src/network/node.ts`, `src/network/api.ts`, `src/main.ts`, `src/demo.ts`, `scripts/*.sh` |

---

## 2. Sơ đồ phụ thuộc giữa các file mã nguồn

Sơ đồ dưới đây cho thấy file nào gọi file nào, giúp xác định điểm khởi chạy (`main.ts`, `demo.ts`, `cli/index.ts`) và tầng dùng chung (`types.ts`, `hash.ts`, `genesis.ts`).

```mermaid
flowchart LR
    Main["src/main.ts"] --> Node["network/node.ts"]
    Main --> API["network/api.ts"]
    Main --> Genesis["config/genesis.ts"]

    Demo["src/demo.ts"] --> Chain["core/blockchain.ts"]
    Demo --> Engine["consensus/engine.ts"]
    Demo --> VSet["consensus/validatorSet.ts"]
    Demo --> Mempool["wallet/mempool.ts"]
    Demo --> State["wallet/state.ts"]
    Demo --> Tx["wallet/transaction.ts"]
    Demo --> Genesis

    CLI["cli/index.ts"] --> Tx
    CLI --> Genesis

    API --> Node
    Node --> P2P["network/p2p.ts"]
    Node --> Engine
    Node --> Chain
    Node --> Mempool
    Node --> State
    Node --> VSet
    Node --> Genesis

    P2P --> Genesis

    Engine --> Block["core/block.ts"]
    Engine --> Chain
    Engine --> Mempool
    Engine --> Vote["consensus/vote.ts"]
    Engine --> VSet

    Vote --> Keys["wallet/keys.ts"]
    Vote --> Hash["core/hash.ts"]
    Vote --> VSet

    Chain --> Block
    Chain --> State
    Chain --> VSet
    Chain --> Vote
    Chain --> Tx

    Block --> Merkle["core/merkle.ts"]
    Block --> Hash
    Merkle --> Hash

    Mempool --> Tx
    Mempool --> State
    State --> Tx
    Tx --> Keys
    Tx --> Hash
    Keys --> Hash
    Genesis --> Keys

    Types["src/types.ts (dùng chung toàn hệ thống)"]
```

> [!NOTE]
> `src/consensus/engine.ts` không import trực tiếp `network/p2p.ts` hay `express`. Nó chỉ nhận callback `broadcast(message)` và `log(...)` từ `BlockchainNode` (hoặc từ mạng giả lập trong `src/demo.ts`), nhờ vậy cùng một logic đồng thuận chạy được cả trên HTTP thật lẫn trong bộ nhớ khi demo/test.

---

## 3. Sơ đồ lớp & mô hình dữ liệu cốt lõi

### 3.1. Các lớp điều phối bên trong một `BlockchainNode`

```mermaid
classDiagram
    class BlockchainNode {
        +ValidatorSet validators
        +WorldState state
        +Blockchain chain
        +Mempool mempool
        +ConsensusEngine engine
        +P2PNetwork network
        +start() void
        +stop() void
        +submitTransaction(tx, gossip) string|null
        +handleMessage(message) void
        +syncWithPeers() Promise~void~
    }

    class ValidatorSet {
        +ValidatorInfo[] validators
        +size number
        +faultTolerance number
        +quorum number
        +leaderFor(height, round) ValidatorInfo
        +isLeader(id, height, round) boolean
        +peersOf(id) ValidatorInfo[]
    }

    class Blockchain {
        -Block[] blocks
        +height number
        +nextHeight number
        +latestBlock Block
        +latestHash string
        +validateCandidate(block, requireCommitProof) string|null
        +addBlock(block) string|null
        +verifyChain() VerifyResult
        +tamperForDemo(height) string|null
    }

    class WorldState {
        -Map~string, Account~ accounts
        +getAccount(address) Account
        +getBalance(address) number
        +getNextNonce(address) number
        +clone() WorldState
        +applyTransaction(tx, feeRecipient) string|null
        +applyBlock(block, feeRecipient) string|null
    }

    class Mempool {
        -Map~string, Transaction~ pool
        +add(tx) string|null
        +take(limit) Transaction[]
        +remove(txs) void
        +prune() void
    }

    class ConsensusEngine {
        +number height
        +number round
        +ConsensusPhase phase
        -Block proposal
        -Vote[] votes
        -Vote[] futureVotes
        -Block[] futureProposals
        +start() void
        +handleProposal(block) void
        +handleVote(vote) void
        +notifyNewTransaction() void
        +notifyChainAdvanced() void
    }

    class P2PNetwork {
        +Set~string~ unreachable
        +broadcast(message) void
        +fetchStatus(peer) Promise
        +fetchBlocks(peer, from) Promise~Block[]~
    }

    BlockchainNode *-- ValidatorSet
    BlockchainNode *-- WorldState
    BlockchainNode *-- Blockchain
    BlockchainNode *-- Mempool
    BlockchainNode *-- ConsensusEngine
    BlockchainNode *-- P2PNetwork

    Blockchain --> WorldState : "cập nhật số dư"
    Blockchain --> ValidatorSet : "kiểm tra leader & quorum"
    Mempool --> WorldState : "đối chiếu balance & nonce"
    ConsensusEngine --> Blockchain : "đề xuất & addBlock"
    ConsensusEngine --> Mempool : "take & remove tx"
    ConsensusEngine --> ValidatorSet : "tính leader & quorum"
```

### 3.2. Cấu trúc dữ liệu & cơ chế toàn vẹn (Block — Merkle — Transaction — Vote)

```mermaid
erDiagram
    BLOCK ||--|| BLOCK_HEADER : "chứa 1 header"
    BLOCK ||--o{ TRANSACTION : "chứa N giao dịch"
    BLOCK ||--o{ VOTE : "đính kèm commitVotes (precommit)"
    BLOCK_HEADER ||--|| MERKLE_TREE : "merkleRoot"
    MERKLE_TREE ||--o{ TRANSACTION : "lá là tx.hash"

    BLOCK {
        string hash "SHA-256(canonicalize(header))"
    }
    BLOCK_HEADER {
        number height "0, 1, 2..."
        string prevHash "hash của block trước"
        string merkleRoot "gốc cây Merkle"
        number timestamp
        string proposer "v1..v4 hoặc genesis"
        number round "0, 1, 2..."
    }
    TRANSACTION {
        string from "0x + 20 byte đầu SHA-256(publicKey)"
        string to
        number amount
        number fee
        number nonce "chống replay"
        string publicKey "Ed25519 hex"
        string signature "ký trên canonical payload"
        string hash "SHA-256(canonical payload)"
    }
    VOTE {
        string type "prevote | precommit"
        number height
        number round
        string blockHash "block.hash hoặc NIL"
        string validatorId "v1..v4"
        string signature "Ed25519 trên nội dung phiếu"
    }
```

> [!IMPORTANT]
> `commitVotes` nằm trên `Block` nhưng **không** nằm trong `BlockHeader` nên không ảnh hưởng tới `block.hash`. Vì các validator phải ký `Vote` lên chính `block.hash`; nếu đưa phiếu vào phần băm của header sẽ tạo ra phụ thuộc vòng tròn.

---

## 4. Luồng chạy một giao dịch & đồng thuận 4 pha

Sơ đồ tuần tự dưới đây mô tả hành trình từ lúc người dùng gõ lệnh trên CLI đến khi giao dịch được 4 node bỏ phiếu qua 2 vòng (`prevote` → `precommit`) và chốt vào chuỗi.

```mermaid
sequenceDiagram
    autonumber
    participant CLI as CLI (Máy người dùng)
    participant API as REST API (Node nhận)
    participant Mem as Mempool & State
    participant P2P as P2P Network (3 peers)
    participant Leader as ConsensusEngine (Leader)
    participant Val as ConsensusEngine (Các Validator)
    participant Chain as Blockchain (Cả 4 node)

    CLI->>CLI: Tạo & ký tx bằng privateKey (createTransaction)
    CLI->>API: POST /tx (giao dịch đã ký)
    API->>Mem: mempool.add(tx) - kiểm tra 5 cửa (chữ ký, nonce, số dư)
    Mem-->>API: Hợp lệ (null)
    API->>P2P: broadcast({ type: "tx", payload: tx })
    API->>Leader: engine.notifyNewTransaction()

    Note over Leader: Pha 1 - PROPOSE
    Leader->>Mem: mempool.take(maxTxPerBlock)
    Leader->>Leader: createBlock() & validateCandidate(block, false)
    Leader->>P2P: broadcast({ type: "proposal", payload: block })
    Leader->>Leader: handleProposal(block)

    Note over Leader,Val: Pha 2 - PREVOTE (Vòng 1)
    Val->>Chain: validateCandidate(block, false)
    alt Block & Leader hợp lệ
        Val->>P2P: broadcast(Vote: prevote cho block.hash)
    else Block lỗi hoặc sai leader
        Val->>P2P: broadcast(Vote: prevote NIL)
    end

    Note over Leader,Val: Pha 3 - PRECOMMIT (Vòng 2)
    Leader->>Leader: tallyVotes(prevotes, quorum=3)
    Val->>Val: tallyVotes(prevotes, quorum=3)
    Leader->>P2P: broadcast(Vote: precommit cho block.hash)
    Val->>P2P: broadcast(Vote: precommit cho block.hash)

    Note over Leader,Chain: Pha 4 - COMMIT (Chốt sổ)
    Val->>Val: tallyVotes(precommits, quorum=3)
    Val->>Chain: addBlock(block + commitVotes)
    Chain->>Chain: validateCandidate(block, true) + state.applyBlock()
    Val->>Mem: mempool.remove(block.transactions) & prune()
    Val->>Val: startHeight(nextHeight)
```

---

## 5. Máy trạng thái của `ConsensusEngine` (bao gồm View Change)

Trong `src/consensus/engine.ts`, mỗi node chạy một máy trạng thái theo `(height, round, phase)`:

```mermaid
stateDiagram-v2
    [*] --> Propose : "startHeight(h) -> enterRound(0)"

    Propose --> Prevote : "Nhận proposal hợp lệ -> castVote(prevote, block.hash)"
    Propose --> Prevote : "Nhận proposal lỗi -> castVote(prevote, NIL)"

    Prevote --> Precommit : "tallyVotes(prevotes, quorum) đạt >= 3/4 cho proposal -> castVote(precommit, hash)"

    Precommit --> Commit : "tallyVotes(precommits, quorum) đạt >= 3/4 -> chain.addBlock(block)"
    Precommit --> Propose : "addBlock() thất bại -> enterRound(round + 1)"

    Propose --> Propose : "Hết roundTimeoutMs -> View Change: enterRound(round + 1)"
    Prevote --> Propose : "Hết roundTimeoutMs -> View Change: enterRound(round + 1)"
    Precommit --> Propose : "Hết roundTimeoutMs -> View Change: enterRound(round + 1)"

    Commit --> Propose : "Sau 200ms -> startHeight(chain.nextHeight)"
```

### Quy tắc bổ sung trong `ConsensusEngine`
- **Bản tin đến sớm (`futureProposals`, `futureVotes`):** nếu nhận được proposal hoặc phiếu của `height` lớn hơn hiện tại, engine lưu vào bộ đệm và chạy lại qua `replayBuffered()` khi bước vào đúng chiều cao đó.
- **Chống bỏ phiếu 2 lần:** mỗi `(type, round, validatorId)` chỉ được chấp nhận 1 phiếu đầu tiên; nếu cùng validator gửi phiếu thứ hai khác `blockHash` trong cùng vòng sẽ ghi cảnh báo gian lận và bỏ qua.
- **Đổi leader (`ValidatorSet.leaderFor`):** `validators[(height + round) % N]`, nên cả khi sang block mới (`height + 1`) lẫn khi timeout (`round + 1`) đều tự động xoay vòng leader.

---

## 6. Cơ chế kiểm duyệt block, đồng bộ node & demo `tamper` / `verify`

### 6.1. Sáu cửa kiểm tra trong `Blockchain.validateCandidate` & đồng bộ `syncWithPeers`

```mermaid
flowchart TD
    Start["Block cần kiểm tra (từ Engine hoặc tải từ Peer)"] --> C1["1. validateBlockStructure: merkleRoot & block.hash khớp?"]
    C1 -->|Sai| Reject["Từ chối block"]
    C1 -->|Đúng| C2["2. height === chain.nextHeight?"]
    C2 -->|Sai| Reject
    C2 -->|Đúng| C3["3. prevHash === chain.latestHash?"]
    C3 -->|Sai| Reject
    C3 -->|Đúng| C4["4. proposer là leader của (height, round)?"]
    C4 -->|Sai| Reject
    C4 -->|Đúng| C5["5. state.clone().applyBlock() hợp lệ toàn bộ tx?"]
    C5 -->|Sai| Reject
    C5 -->|Đúng| CheckMode{"requireCommitProof?"}

    CheckMode -->|"false (pha đề xuất)"| AcceptProposal["Hợp lệ để bỏ phiếu prevote"]
    CheckMode -->|"true (addBlock / syncWithPeers)"| C6["6. verifyCommitProof: đủ >= 3/4 phiếu precommit hợp lệ?"]
    C6 -->|Sai| Reject
    C6 -->|Đúng| Commit["state.applyBlock() thật & push vào blocks[]"]
```

### 6.2. Luồng phát hiện sửa trộm lịch sử (`tamper` → `verify`)

```mermaid
sequenceDiagram
    participant CLI as CLI
    participant V1 as Node v1 (bị sửa bộ nhớ)
    participant V2 as Node v2 (bản gốc)

    CLI->>V1: POST /demo/tamper/1
    V1->>V1: block[1].transactions[0].amount = 999999 (giữ nguyên hash & signature)
    CLI->>V1: GET /verify -> chain.verifyChain()
    V1->>V1: Duyệt block #1 -> validateTransaction(tx)
    V1-->>CLI: valid=false ("Hash giao dịch không khớp nội dung")
    CLI->>V2: GET /verify (cổng 4002)
    V2-->>CLI: valid=true (chuỗi trên v2 vẫn nguyên vẹn)
```

---

## 7. Danh mục REST API của mỗi node (`src/network/api.ts`)

| Nhóm | Method & Path | Chức năng |
|---|---|---|
| **Người dùng / CLI** | `GET /` | Thông tin định danh node và danh sách endpoint |
| **Người dùng / CLI** | `GET /status` | Chiều cao chuỗi, `latestHash`, kích thước mempool, pha đồng thuận, peer mất kết nối |
| **Người dùng / CLI** | `GET /chain` | Tóm tắt toàn bộ các block từ `#0` đến mới nhất |
| **Người dùng / CLI** | `GET /blocks/:height` | Chi tiết đầy đủ 1 block (giao dịch + `commitVotes`) |
| **Người dùng / CLI** | `GET /mempool` | Các giao dịch đang chờ xác nhận |
| **Người dùng / CLI** | `GET /consensus` | Trạng thái hiện tại của `ConsensusEngine` và `history` 25 sự kiện gần nhất |
| **Người dùng / CLI** | `GET /validators` | Danh sách 4 validator, `quorum`, `faultTolerance`, leader hiện tại |
| **Người dùng / CLI** | `GET /balances` | Toàn bộ bảng số dư `WorldState` |
| **Người dùng / CLI** | `GET /balance/:address` | Số dư và `nonce` của một địa chỉ |
| **Người dùng / CLI** | `GET /verify` | Chạy `chain.verifyChain()` kiểm tra toàn vẹn toàn bộ chuỗi |
| **Người dùng / CLI** | `GET /tx/:hash` | Tra cứu giao dịch đã nằm trong chuỗi |
| **Người dùng / CLI** | `POST /tx` | Gửi giao dịch đã ký lên node (`node.submitTransaction`) |
| **Demo** | `POST /demo/tamper/:height` | Sửa `amount` giao dịch đầu tiên trong block `#height` thành `999999` để test `verify` |
| **P2P (Nội bộ node)** | `POST /p2p/message` | Nhận bản tin `proposal`, `vote`, `tx` từ node khác (`node.handleMessage`) |
| **P2P (Nội bộ node)** | `GET /p2p/blocks?from=n` | Trả mảng block từ chiều cao `n` cho peer đang đồng bộ |
