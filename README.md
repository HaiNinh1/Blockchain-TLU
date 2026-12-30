# Blockchain-TLU — Mạng thanh toán liên ngân hàng xuyên biên giới

Bài tập lớn môn **Chuỗi khối và công nghệ sổ cái phân tán** — Nhóm 8, Trường Đại học Thủy Lợi.
Đề tài: **Viết chương trình tạo blockchain mini có cơ chế voting đồng thuận.**

Một blockchain **liên minh (permissioned)** viết bằng TypeScript, đủ để một nhóm tổ chức triển khai và dùng thật:
mỗi ngân hàng trung ương (NHTW) chạy một node validator, các ngân hàng thương mại (NHTM) chuyển tiền và đổi
ngoại tệ với nhau trên **một sổ cái chung**. Không quốc gia nào giữ sổ một mình: block chỉ được ghi khi
**trên 2/3 validator ký xác nhận** theo thuật toán **Tendermint** (propose → prevote → precommit, có khoá block).

> Tên các tổ chức trong mạng mẫu (NHTW/NHTM Việt Nam, Thái Lan, Singapore, Malaysia) đều là **giả lập**.

| | |
|---|---|
| Đồng thuận | Tendermint đầy đủ: khoá block, đề xuất lại, thời gian chờ tăng dần, nhảy vòng, chốt ở bất kỳ vòng nào |
| Chịu lỗi | N = 4 validator chịu được f = 1 node hỏng hoặc gian lận; quorum = ⌊2N/3⌋ + 1 = 3 |
| Nghiệp vụ | Phát hành/thu hồi token, chuyển tiền có `paymentId` chống ghi trùng, hoán đổi ngoại tệ **PvP** có ký quỹ, quản trị liên minh bằng biểu quyết trên chuỗi |
| Bền vững | SQLite (WAL), bộ ký chống ký đôi, nhật ký khoá; tắt máy bật lại vẫn đúng |
| Vận hành | Mỗi node một tiến trình hoặc container; REST API, CLI, giao diện web có ví ký trong trình duyệt |
| Kiểm thử | 66 kiểm thử tự động, gồm kịch bản phân nhánh và mạng HTTP thật 5 node |

---

## 1. Chạy thử trong 2 phút

Cần **Node.js ≥ 22.13** (khuyến nghị 24). Docker là tuỳ chọn.

```bash
npm install
npm test               # 66 kiểm thử
npm run demo           # demo tường thuật 8 màn, chạy trong một tiến trình, không cần cấu hình
```

## 2. Chạy mạng thật 5 node trên một máy

```bash
npm run testnet        # sinh testnet/: khoá ngẫu nhiên, genesis.json, cấu hình từng node, ví mã hoá
npm run start:all      # 5 tiến trình: vn:4001 · th:4002 · sg:4003 · my:4004 · auditor:4005 (quan sát)
npm run cli -- network # trạng thái cả mạng
npm run cli -- scenario  # chạy trọn kịch bản: phát hành → chuyển tiền → PvP → PvP thất bại → kiểm toán
npm run cli -- watch   # theo dõi đồng thuận theo thời gian thực
npm run stop:all
```

Giao diện web: mở <http://127.0.0.1:4001/ui/> → tab **Ví** → chọn file `testnet/wallets/bank-vn.json`,
mật khẩu mặc định `demo-password`.

Một số lệnh giao dịch (ký ngay trên máy người dùng, khoá không bao giờ rời máy):

```bash
export WALLET_PASSWORD=demo-password
npm run cli -- mint        --from cb-vn   --to bank-vn --amount 1000000000
npm run cli -- transfer    --from bank-vn --to bank-th --currency VND --amount 250000000 --payment-id INV-001
npm run cli -- swap-offer  --from bank-vn --to bank-th --give 100000000:VND --receive 130000:THB
npm run cli -- swap-accept --from bank-th --offer <mã lệnh chào>
npm run cli -- gov-propose --from node-vn --action freeze --member bank-th --reason "AML"
npm run cli -- gov-approve --from node-th --proposal <mã đề xuất>
npm run cli -- help        # toàn bộ lệnh
```

Thử khả năng chịu lỗi:

```bash
kill $(cat testnet/logs/th.pid)   # tắt node th: mạng vẫn chốt block với 3/4 chữ ký
npm run start:all                 # bật lại: node th nạp dữ liệu từ SQLite rồi tự đồng bộ phần thiếu
npm run cli -- tamper 1 --node http://127.0.0.1:4005   # sửa trộm block #1 trên node kiểm toán
npm run cli -- verify   --node http://127.0.0.1:4005   # → phát hiện dữ liệu bị sửa
```

## 3. Chạy bằng Docker

```bash
npm run testnet
docker compose -f testnet/docker-compose.yml up -d --build   # 5 container, có healthcheck
docker compose -f testnet/docker-compose.yml down
```

Triển khai trên nhiều máy: chép `genesis.json` và thư mục `testnet/nodes/<id>/` sang máy tương ứng,
sửa `listen.host` thành `0.0.0.0` và địa chỉ các peer trong `peers` của `config.json`, rồi chạy `npm run build && npm start -- <đường dẫn config.json>`.

> `testnet/` chứa **khoá bí mật** và đã nằm trong `.gitignore`. Không commit thư mục này.

---

## 4. Kiến trúc

```
   Hệ thống lõi NHTM ──REST API──▶ Node validator (một node / một NHTW)
                                      │
   ┌──────────────────────────────────▼──────────────────────────────────┐
   │ GIAO DIỆN    web/ · cli/                                            │  ← TV4
   │ VẬN HÀNH     api · main · config · testnet · demo · Docker          │  ← TV4
   │ NODE & P2P   network/: node · p2p · auth · local                    │  ← TV4
   │ ĐỒNG THUẬN   consensus/: engine · vote · proposal · signer          │  ← TV1
   │ CHUỖI KHỐI   core/: blockchain · storage                            │  ← TV1
   │ SỔ CÁI       ledger/: state · mempool · transaction · keys · ...    │  ← TV2
   │ NỀN TẢNG     types · core/hash · merkle · block · validatorSet      │  ← TV3
   └─────────────────────────────────────────────────────────────────────┘
         ▲ P2P HTTP có chữ ký giữa các validator · node quan sát đồng bộ block để kiểm toán
```

Hai phần cốt lõi (đồng thuận và sổ cái nghiệp vụ) do nhóm trưởng và Ninh phụ trách. Hữu Quân làm
phần nền tảng; Hồng Quân làm node, mạng P2P, vận hành và giao diện.

| Thành viên | Phụ trách | Kiểm thử |
|---|---|---|
| **TV1 — Nguyễn Hồng Phúc** (nhóm trưởng) | **Đồng thuận và chuỗi khối:** `consensus/engine.ts`, `vote.ts`, `proposal.ts`, `signer.ts`; `core/blockchain.ts`, `storage.ts` | `consensus.test.ts` (12), `core.test.ts` (12) |
| **TV2 — Nguyễn Hải Ninh** | **Sổ cái nghiệp vụ:** `ledger/*` (khoá, ví mã hoá, số tiền, giao dịch, sổ cái, mempool), `config/genesis.ts` | `ledger.test.ts` (30) |
| **TV3 — Nguyễn Hữu Quân** | **Cấu trúc dữ liệu nền:** `types.ts`, `core/hash.ts`, `merkle.ts`, `block.ts`, `consensus/validatorSet.ts` | `structures.test.ts` (4) |
| **TV4 — Trần Văn Hồng Quân** | **Node, P2P, vận hành và giao diện:** `network/*` (node, P2P, xác thực, mạng giả lập, API), `config/config.ts`, `testnet.ts`, `main.ts`, `demo.ts`, `cli/index.ts`, `web/*`, Docker, `scripts/` | `network.test.ts` (8) |

Mỗi file mã nguồn mở đầu bằng khối chú thích **[THÀNH VIÊN n]** trả lời ba câu: *file này làm gì · ai gọi nó · nó gọi ai*.

## 5. Tài liệu

| Tài liệu | Nội dung |
|---|---|
| [`report/baocao.md`](report/baocao.md) | **Báo cáo** (nguồn Markdown). `npm run report` → `BaoCao_Blockchain-TLU.docx`. Xem [`report/README.md`](report/README.md) |
| [`docs/HUONG-DAN-DOC-CODE.md`](docs/HUONG-DAN-DOC-CODE.md) | Người mới: thuật ngữ, thứ tự đọc file, tự kiểm tra |
| [`docs/KIEN-TRUC-HE-THONG.md`](docs/KIEN-TRUC-HE-THONG.md) | Kiến trúc, mô hình dữ liệu, máy trạng thái đồng thuận, API |
| [`docs/LUONG-CHAY-CODE.md`](docs/LUONG-CHAY-CODE.md) | Truy vết: một lệnh đi qua những file và hàm nào |
| [`docs/PHAN-CONG-4-NGUOI.md`](docs/PHAN-CONG-4-NGUOI.md) | Ai làm gì, phần chung ai cũng phải nắm |
| [`docs/KICH-BAN-DEMO.md`](docs/KICH-BAN-DEMO.md) | Kịch bản trình bày ~20 phút |
| [`docs/CAU-HOI-VAN-DAP.md`](docs/CAU-HOI-VAN-DAP.md) | Câu hỏi vấn đáp và gợi ý trả lời |

## 6. Các lệnh npm

| Lệnh | Tác dụng |
|---|---|
| `npm run demo` | Demo tường thuật 8 màn trong một tiến trình |
| `npm test` · `npm run typecheck` | Kiểm thử · kiểm tra kiểu |
| `npm run testnet` | Sinh mạng mới trong `testnet/` (thêm `-- --force` để ghi đè) |
| `npm run start:all` · `npm run stop:all` | Bật/tắt 5 node chạy nền, log ở `testnet/logs/` |
| `npm run reset` | Dừng các node, xoá dữ liệu chuỗi để chạy lại từ block 0 (giữ khoá, genesis, cấu hình) |
| `npm run node -- testnet/nodes/vn/config.json` | Chạy một node ở cửa sổ riêng (dễ xem log khi thuyết trình) |
| `npm run cli -- <lệnh>` | CLI: giao dịch, tra cứu, `watch`, `verify`, `scenario` |
| `npm run build` · `npm start -- <config>` | Biên dịch ra `dist/` và chạy bản build |
| `npm run report` | Tạo file Word từ `report/baocao.md` (cần `uv`, `pandoc`, `mmdc`) |

## 7. REST API chính (mỗi node)

| Đường dẫn | Chức năng |
|---|---|
| `POST /tx` | Gửi giao dịch đã ký |
| `GET /txs/:hash` | Trạng thái giao dịch: đã chốt (kèm bằng chứng Merkle) / đang chờ / bị loại |
| `GET /payments/:from/:paymentId` | Tra lệnh thanh toán theo mã nghiệp vụ |
| `GET /accounts/:address` | Số dư mọi đồng tiền, nonce, nonce kế tiếp |
| `GET /members` · `/currencies` · `/offers` · `/proposals` | Thành viên, đồng tiền, lệnh chào PvP, đề xuất quản trị |
| `GET /blocks` · `/blocks/:height` | Danh sách block, chi tiết block kèm phiếu precommit |
| `GET /status` · `/network` · `/consensus` · `/validators` · `/mempool` | Trạng thái node và đồng thuận |
| `GET /verify` | Phát lại và kiểm chứng toàn chuỗi |
| `GET /events` | Luồng sự kiện thời gian thực (SSE) |
| `/p2p/*` | Kênh nội bộ giữa các node, bắt buộc chữ ký node |
| `/ui/` | Giao diện web |

Nếu cấu hình `api.tokens`, các yêu cầu cần header `Authorization: Bearer <token>`.
`POST /demo/tamper/:height` chỉ tồn tại khi bật `api.enableDemo`.
