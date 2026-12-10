# Blockchain Mini với Cơ chế Đồng thuận Bỏ phiếu (Đề Z)

Một blockchain thu nhỏ viết bằng **TypeScript thuần**, gồm 4 node validator chạy độc lập,
sử dụng cơ chế đồng thuận **bỏ phiếu kiểu PBFT rút gọn** (Propose → Prevote → Precommit → Commit)
với ngưỡng **2/3 số phiếu**.

> Không đào (mining), không Proof-of-Work. Block chỉ được vào chuỗi khi **được đa số validator bỏ phiếu thông qua**,
> và mỗi block mang theo **bằng chứng đồng thuận** là tập chữ ký của các validator đã đồng ý.

---

## 1. Cài đặt & chạy trong 60 giây

```bash
npm install          # cài phụ thuộc (chỉ express + công cụ dev)
npm run demo         # ⭐ XEM TRƯỚC CÁI NÀY: tường thuật toàn bộ luồng chạy bằng tiếng Việt
npm test             # chạy 55 unit test
npm run start:all    # khởi động mạng thật: 4 node, 4 tiến trình (cổng 4001-4004)

npm run cli -- wallets     # xem 4 ví demo
npm run cli -- spam 3      # gửi 3 giao dịch → xem chúng được bỏ phiếu vào block
npm run cli -- chain       # xem chuỗi khối
npm run cli -- balances    # xem số dư
npm run cli -- verify      # kiểm tra toàn vẹn chuỗi
npm run cli -- tamper 1    # [demo] giả làm kẻ xấu sửa block #1 → chạy verify để thấy bị phát hiện

npm run stop:all     # dừng tất cả
```

Hoặc chạy từng node ở 4 cửa sổ terminal khác nhau (dễ quan sát log khi thuyết trình):

```bash
npm run node1   # terminal 1
npm run node2   # terminal 2
npm run node3   # terminal 3
npm run node4   # terminal 4
```

---

## 2. Kiến trúc — 4 tầng cho 4 thành viên

```
                     Người dùng gõ lệnh CLI (ký giao dịch tại máy)
                                     │
        ┌────────────────────────────▼───────────────────────────────┐
        │  VÍ: CLI, khoá Ed25519, giao dịch, mempool, số dư          │  ← Thành viên 2
        └────────────────────────────┬───────────────────────────────┘
                                     │  giao dịch chờ xác nhận
        ┌────────────────────────────▼───────────────────────────────┐
        │  ĐỒNG THUẬN: đề xuất, 2 vòng bỏ phiếu, đổi leader          │  ← Thành viên 3
        └────────────────────────────┬───────────────────────────────┘
                                     │  block đã được ≥ 2/3 bỏ phiếu
        ┌────────────────────────────▼───────────────────────────────┐
        │  CORE: block, hash, Merkle, chuỗi khối, tập validator      │  ← Thành viên 1
        └────────────────────────────────────────────────────────────┘
          ▲  Mạng P2P + REST API: nối 4 node, lắp ghép, đồng bộ  ▲      ← Thành viên 4
```

### Cây thư mục

| Thư mục | Thành viên | Nội dung |
|---|---|---|
| Thành viên | File phụ trách | Test | Trình bày |
|---|---|---|---|
| **TV1 — Cấu trúc dữ liệu** | `src/types.ts`, `src/core/` (`hash`, `merkle`, `block`, `blockchain`), `src/consensus/validatorSet.ts` | `core.test.ts` | Mở đầu giới thiệu đề tài + màn sửa trộm block |
| **TV2 — Ví & giao dịch** | `src/wallet/` (`keys`, `transaction`, `state`, `mempool`), `src/config/genesis.ts`, `src/cli/` | `wallet.test.ts` | Màn gửi giao dịch |
| **TV3 — Đồng thuận bỏ phiếu** | `src/consensus/vote.ts`, `src/consensus/engine.ts` | `consensus.test.ts` | Màn bỏ phiếu + tắt leader |
| **TV4 — Mạng & vận hành** | `src/network/` (`p2p`, `node`, `api`), `src/main.ts`, `src/demo.ts`, `scripts/` | `network.test.ts` | Khởi động, đồng bộ, dừng an toàn, kết luận |

Mỗi người ~620–710 dòng code. Chi tiết và lý do chia: [`docs/PHAN-CONG-4-NGUOI.md`](docs/PHAN-CONG-4-NGUOI.md).

### 📚 Tài liệu — đọc theo thứ tự này

| Thứ tự | Tài liệu | Dành cho |
|---|---|---|
| 1 | [`docs/HUONG-DAN-DOC-CODE.md`](docs/HUONG-DAN-DOC-CODE.md) | **Người mới**: thuật ngữ, thứ tự đọc file, mẹo đọc TypeScript |
| 2 | [`docs/LUONG-CHAY-CODE.md`](docs/LUONG-CHAY-CODE.md) | Truy vết: gõ lệnh này thì code chạy qua file nào, hàm nào |
| 3 | [`docs/PHAN-CONG-4-NGUOI.md`](docs/PHAN-CONG-4-NGUOI.md) | Ai làm gì, ai trình bày phần nào, **phần chung ai cũng phải nắm** |
| 4 | [`docs/KICH-BAN-DEMO.md`](docs/KICH-BAN-DEMO.md) | Kịch bản trình diễn ~20 phút, mỗi người 4–6 phút |
| 5 | [`docs/CAU-HOI-VAN-DAP.md`](docs/CAU-HOI-VAN-DAP.md) | 35 câu hỏi thầy hay hỏi + đáp án |

> Mọi file mã nguồn đều mở đầu bằng khối chú thích trả lời 3 câu:
> **file này làm gì · ai gọi nó · nó gọi ai**. Đọc khối đó trước là định hướng được ngay.

---

## 3. Cơ chế đồng thuận hoạt động thế nào

Với **N = 4** validator, hệ chịu được **f = 1** node hỏng (công thức `N = 3f + 1`),
ngưỡng thông qua **quorum = ⌊2N/3⌋ + 1 = 3 phiếu**.

```
   Leader (luân phiên: (height + round) % 4)
        │
        │ ① PROPOSE — gom giao dịch từ mempool, tạo block, phát cho cả mạng
        ▼
   ┌────────────────── mọi validator kiểm tra block ──────────────────┐
   │  ② PREVOTE   — hợp lệ → bỏ phiếu cho block hash                  │
   │                 không hợp lệ → bỏ phiếu NIL (phiếu trắng)        │
   │  ③ PRECOMMIT — ai thấy ≥ 3/4 phiếu prevote cùng một block        │
   │                 thì cam kết bằng phiếu precommit                 │
   │  ④ COMMIT    — gom ≥ 3/4 phiếu precommit → đính kèm block        │
   │                 làm BẰNG CHỨNG ĐỒNG THUẬN → nối vào chuỗi        │
   └──────────────────────────────────────────────────────────────────┘
        │
        │ hết thời gian chờ mà chưa commit?
        ▼
   VIEW CHANGE — round + 1 → leader mới thay thế → mạng tự phục hồi
```

**Vì sao cần 2 vòng bỏ phiếu chứ không phải 1?**
Với 1 vòng, một node có thể thấy đủ phiếu và commit, trong khi node khác chưa thấy đủ và
lại commit block khác ở round sau → **chuỗi bị phân nhánh**. Vòng precommit buộc mỗi validator
tuyên bố công khai "tôi đã thấy 2/3 mạng đồng ý", nên hai block khác nhau không thể cùng đạt
2/3 ở cùng chiều cao — vì bất kỳ hai tập 2/3 nào cũng luôn giao nhau ở ít nhất một validator
trung thực, mà validator trung thực không bỏ phiếu hai lần.

---

## 4. Các lớp bảo vệ trong hệ thống

| Tấn công | Bị chặn bởi | Ở đâu |
|---|---|---|
| Giả mạo người gửi tiền | Chữ ký số Ed25519 + địa chỉ dẫn xuất từ public key | `wallet/transaction.ts` |
| Sửa nội dung giao dịch trong block | Hash + chữ ký giao dịch → Merkle root → block hash → chữ ký validator | `wallet/transaction.ts`, `core/merkle.ts` |
| Sửa block cũ trong lịch sử | `prevHash` liên kết + kiểm tra lại chữ ký giao dịch + bằng chứng phiếu | `core/blockchain.ts › verifyChain` |
| Gửi lại giao dịch cũ (replay) | `nonce` tăng dần theo từng tài khoản | `wallet/state.ts` |
| Tiêu quá số dư | Kiểm tra ở mempool và khi áp dụng block | `wallet/state.ts` |
| Người ngoài bỏ phiếu | Kiểm tra tư cách validator + public key khớp | `consensus/vote.ts` |
| Validator bỏ phiếu 2 lần | Đếm theo `validatorId` duy nhất, phát hiện equivocation | `consensus/vote.ts`, `engine.ts` |
| Leader tự tạo block ma | Block không kèm ≥ 2/3 phiếu thì không node nào nhận | `core/blockchain.ts` |
| Leader chết / im lặng | Timeout → view change → leader mới | `consensus/engine.ts` |

---

## 5. REST API của mỗi node

| Endpoint | Mô tả |
|---|---|
| `GET /status` | Chiều cao, mempool, pha đồng thuận, leader hiện tại |
| `GET /chain` | Tóm tắt toàn bộ chuỗi khối |
| `GET /blocks/:height` | Chi tiết một block, **bao gồm toàn bộ phiếu commit** |
| `GET /consensus` | Diễn biến bỏ phiếu vòng hiện tại + nhật ký |
| `GET /validators` | Danh sách validator, quorum, số node lỗi chịu được |
| `GET /balances`, `/balance/:address` | Số dư |
| `GET /mempool` | Giao dịch đang chờ |
| `GET /verify` | Duyệt lại toàn chuỗi từ đầu |
| `POST /tx` | Gửi giao dịch đã ký |
| `POST /demo/tamper/:height` | **Chỉ để demo**: sửa trộm block cũ trên node này |
| `POST /p2p/message`, `GET /p2p/blocks` | Kênh nội bộ giữa các node |

## 6. Các lệnh có sẵn

| Lệnh | Tác dụng |
|---|---|
| `npm run demo` | Demo tường thuật 4 màn trong 1 tiến trình — hiểu hệ thống nhanh nhất |
| `npm test` | 55 unit test của cả 4 thành viên |
| `npm run start:all` / `stop:all` | Bật/tắt cả 4 node chạy nền, log vào `logs/` |
| `npm run node1` … `node4` | Chạy từng node ở một cửa sổ terminal riêng |
| `npm run cli -- help` | Danh sách lệnh CLI |
| `npm run cli -- watch` | Bảng theo dõi 4 node theo thời gian thực |
| `npm run cli -- consensus` | Nhật ký bỏ phiếu từng bước bằng tiếng Việt |
| `npm run cli -- tamper 1` | Demo sửa trộm block #1, sau đó chạy `verify` để thấy bị phát hiện |
| `npm run typecheck` | Kiểm tra kiểu TypeScript |

## 7. Tuỳ chỉnh khi demo

```bash
ROUND_TIMEOUT_MS=3000 npm run node1    # rút ngắn thời gian chờ view change
ALLOW_EMPTY_BLOCKS=1  npm run node1    # tạo block liên tục kể cả khi không có giao dịch
MAX_TX_PER_BLOCK=3    npm run node1    # mỗi block tối đa 3 giao dịch
```
# Blockchain-TLU
