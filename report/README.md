# Báo cáo — sửa trên Markdown, sinh ra Word bằng script

**Chỉ sửa `report/baocao.md`.** File `BaoCao_Blockchain-TLU.docx` ở thư mục gốc được sinh lại hoàn toàn
mỗi lần chạy script; sửa thẳng trong Word sẽ bị ghi đè.

```bash
npm run report                       # = uv run scripts/md2docx.py  → BaoCao_Blockchain-TLU.docx
uv run scripts/md2docx.py --pdf      # thêm bản PDF (Word trên Windows hoặc LibreOffice), mục lục được cập nhật sẵn
```

Yêu cầu: [`uv`](https://docs.astral.sh/uv/) (tự cài `python-docx`, `pyyaml`), `pandoc` ≥ 3,
`mmdc` (Mermaid CLI: `npm i -g @mermaid-js/mermaid-cli`). Muốn xuất PDF thì cần thêm LibreOffice.

Mở file `.docx` bằng Word, chọn **Yes** khi được hỏi cập nhật trường để hiện mục lục và số trang.
Bản `--pdf` đã cập nhật sẵn.

## Cấu trúc thư mục

| Đường dẫn | Nội dung |
|---|---|
| `baocao.md` | Toàn bộ nội dung báo cáo |
| `images/` | Logo, ảnh chụp giao diện |
| `use-case.puml` | Nguồn PlantUML của sơ đồ ca sử dụng (Hình 4). Sửa xong chạy `java -jar plantuml.jar -charset UTF-8 -tpng -o images report/use-case.puml` (cần Java + Graphviz) |
| `build/` | File trung gian: sơ đồ đã vẽ, `reference.docx` (kiểu chữ). Không commit, xoá thoải mái |

## Viết nội dung

**Trang bìa** nằm trong phần đầu file (YAML giữa hai dòng `---`): tên trường, khoa, môn, đề tài,
nhóm, danh sách thành viên, nơi và ngày. Sửa ở đó, không cần đụng tới script.

**Chương và mục.** `# I. TÊN CHƯƠNG` (mỗi chương tự sang trang mới), `## 1. Mục`, `### 1.1. Tiểu mục`.
Mục lục sinh tự động từ ba cấp này.

**Bảng.** Bảng Markdown thường. Chú thích đặt ngay **trên** bảng, theo dạng:

```markdown
Table: Bảng 5. Yêu cầu chức năng

| Mã | Yêu cầu | Đáp ứng bởi |
|---|---|---|
| F1 | ... | ... |
```

**Sơ đồ** viết bằng Mermaid. Dòng đầu là chú thích hình; dòng `width` (tuỳ chọn) đặt chiều rộng:

````markdown
```mermaid
%% Hình 6. Trình tự hoán đổi VND ⇄ THB
%% width: 14cm
sequenceDiagram
  A->>B: ...
```
````

Sơ đồ được vẽ thành PNG và lưu đệm theo nội dung trong `build/diagrams/`, nên chỉ sơ đồ nào thay đổi
mới bị vẽ lại. Ảnh quá rộng hoặc quá cao được tự thu nhỏ cho vừa trang.

**Ảnh thường:**

```markdown
![Hình 11. Trang tổng quan](images/ui-tong-quan.png){width=16cm}
```

**Danh mục hình / bảng** tự sinh từ chú thích: đặt một đoạn văn chỉ gồm `[[DANH_MUC_HINH]]` hoặc
`[[DANH_MUC_BANG]]` ở chỗ muốn chèn (xem phần đầu `baocao.md`).

**Đánh số hình và bảng bằng tay**, theo thứ tự xuất hiện. Thêm hoặc bớt một hình thì nhớ đánh lại số
các hình sau nó, và các chỗ nhắc tới chúng (`Hình 9`, `Bảng 10`).

**Chữ đậm, nghiêng, mã:** `**đậm**`, `*nghiêng*`, `` `mã` ``. Khối mã dùng ba dấu backtick.

## Định dạng do script áp dụng

Kiểu trang và chữ được đặt trong hàm `build_reference()` của `scripts/md2docx.py`:

- A4, lề trái 3 cm, phải 2 cm, trên và dưới 2 cm.
- Times New Roman 13, giãn dòng 1,3, căn đều hai bên.
- Chú thích hình và bảng: nghiêng, căn giữa.
- Mã: Consolas.
- Bảng: kẻ khung, dòng tiêu đề tô nền và lặp lại khi bảng sang trang.
- Số trang ở chân trang, trang bìa không đánh số.

Muốn đổi kiểu chữ hoặc lề thì sửa ở hàm đó, không sửa trong Word.
