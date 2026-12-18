#!/usr/bin/env python3
# /// script
# requires-python = ">=3.10"
# dependencies = ["python-docx>=1.1", "pyyaml>=6"]
# ///
"""
Chuyển báo cáo Markdown → Word (.docx), tuỳ chọn xuất thêm PDF.

    uv run scripts/md2docx.py                      # report/baocao.md → BaoCao_Blockchain-TLU.docx
    uv run scripts/md2docx.py --pdf                # thêm bản PDF (cần LibreOffice)
    uv run scripts/md2docx.py -i khac.md -o khac.docx

Quy ước trong file Markdown (xem report/baocao.md):
  • Phần đầu file (front matter YAML giữa hai dòng ---) chứa thông tin TRANG BÌA.
  • Tiêu đề `#`, `##`, `###` → Heading 1/2/3 (mục lục tự sinh từ đây).
    Mỗi Heading 1 tự sang trang mới.
  • Hình:   ![Hình 3. Chú thích](images/anh.png)       → ảnh căn giữa, chú thích bên dưới
  • Bảng:   bảng Markdown, dòng `Table: Bảng 2. Chú thích` ngay trên hoặc dưới bảng
            → chú thích bên trên bảng
  • Sơ đồ:  khối ```mermaid, dòng đầu là `%% Hình 4. Chú thích`
            → tự vẽ thành ảnh PNG bằng mermaid-cli (mmdc)

Cần cài sẵn: pandoc (≥ 3), mermaid-cli (`npm i -g @mermaid-js/mermaid-cli`) nếu có sơ đồ,
LibreOffice nếu muốn xuất PDF. Thư viện Python được `uv` tự cài.
"""
from __future__ import annotations

import argparse
import copy
import hashlib
import json
import re
import shutil
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

import yaml
from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK, WD_LINE_SPACING
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

ROOT = Path(__file__).resolve().parent.parent
FONT = "Times New Roman"
MONO = "Consolas"
BODY_PT = 13
PAGE_W, PAGE_H = Cm(21), Cm(29.7)
MARGIN = dict(top=Cm(2), bottom=Cm(2), left=Cm(3), right=Cm(2))
TEXT_WIDTH_CM = 21 - 3 - 2


def log(msg: str) -> None:
    print(f"  {msg}")


def die(msg: str) -> None:
    print(f"✖ {msg}", file=sys.stderr)
    sys.exit(1)


# ═══════════════════════════════════════════════════════════════════════════
# 1. ĐỌC MARKDOWN + FRONT MATTER
# ═══════════════════════════════════════════════════════════════════════════
def split_front_matter(text: str) -> tuple[dict, str]:
    m = re.match(r"^---\s*\n(.*?)\n---\s*\n", text, re.S)
    if not m:
        return {}, text
    return yaml.safe_load(m.group(1)) or {}, text[m.end():]


# ═══════════════════════════════════════════════════════════════════════════
# 2. SƠ ĐỒ MERMAID → PNG
# ═══════════════════════════════════════════════════════════════════════════
MERMAID_RE = re.compile(r"^```mermaid[ \t]*\n(.*?)^```[ \t]*$", re.S | re.M)
DIAGRAM_FONT = "Arial, Liberation Sans, sans-serif"
MERMAID_CONFIG = {
    "theme": "base",
    "themeVariables": {
        "fontFamily": DIAGRAM_FONT,
        "fontSize": "16px",
        "primaryColor": "#eef3fa",
        "primaryBorderColor": "#4a6a96",
        "primaryTextColor": "#1a202c",
        "lineColor": "#4a5568",
        "secondaryColor": "#f6f8fb",
        "tertiaryColor": "#fbfcfd",
        "clusterBkg": "#f7f9fc",
        "clusterBorder": "#a7b4c6",
        "noteBkgColor": "#fff7d6",
        "noteBorderColor": "#c8a43a",
        "noteTextColor": "#1a202c",
        "actorBkg": "#eef3fa",
        "actorBorder": "#4a6a96",
        "signalColor": "#2d3748",
        "signalTextColor": "#1a202c",
    },
    "flowchart": {"useMaxWidth": False, "htmlLabels": True, "curve": "basis", "padding": 10, "wrappingWidth": 260},
    "sequence": {
        "useMaxWidth": False, "mirrorActors": False, "wrap": True, "width": 170, "actorMargin": 50, "noteMargin": 8,
        "actorFontFamily": DIAGRAM_FONT, "noteFontFamily": DIAGRAM_FONT, "messageFontFamily": DIAGRAM_FONT,
        "actorFontSize": 16, "noteFontSize": 15, "messageFontSize": 15,
    },
    "state": {"useMaxWidth": False},
}
SCALE = 3
MAX_IMAGE_HEIGHT_CM = 19


def png_size(path: Path) -> tuple[int, int]:
    with open(path, "rb") as f:
        head = f.read(24)
    return struct.unpack(">II", head[16:24])


def render_mermaid(md: str, build: Path) -> str:
    blocks = list(MERMAID_RE.finditer(md))
    if not blocks:
        return md
    mmdc = shutil.which("mmdc")
    out_dir = build / "diagrams"
    out_dir.mkdir(parents=True, exist_ok=True)
    cfg = build / "mermaid-config.json"
    cfg.write_text(json.dumps(MERMAID_CONFIG))
    pup = build / "puppeteer.json"
    pup.write_text(json.dumps({"args": ["--no-sandbox"]}))

    def replace(m: re.Match) -> str:
        code = m.group(1)
        caption, width_cm = "", None
        for line in code.splitlines():
            s = line.strip()
            if not s.startswith("%%"):
                break
            body = s[2:].strip()
            if body.lower().startswith("width:"):
                width_cm = float(re.sub(r"[^0-9.]", "", body.split(":", 1)[1]))
            elif not caption:
                caption = body
        digest = hashlib.sha256((code + json.dumps(MERMAID_CONFIG)).encode()).hexdigest()[:16]
        png = out_dir / f"{digest}.png"
        if not png.exists():
            if not mmdc:
                die("Báo cáo có sơ đồ mermaid nhưng chưa cài mermaid-cli: npm i -g @mermaid-js/mermaid-cli")
            src = out_dir / f"{digest}.mmd"
            src.write_text(code, encoding="utf-8")
            r = subprocess.run(
                [mmdc, "-q", "-i", str(src), "-o", str(png), "-b", "white", "-s", str(SCALE), "-c", str(cfg), "-p", str(pup)],
                capture_output=True,
                text=True,
            )
            if r.returncode != 0 or not png.exists():
                die(f"Không vẽ được sơ đồ '{caption or digest}':\n{r.stderr or r.stdout}")
            log(f"vẽ sơ đồ: {caption or digest}")
        w_px, h_px = png_size(png)
        natural_cm = w_px / SCALE / 96 * 2.54
        width = min(width_cm or natural_cm, TEXT_WIDTH_CM, MAX_IMAGE_HEIGHT_CM * w_px / h_px)
        return f"![{caption}]({png.as_posix()}){{width={width:.2f}cm}}\n"

    return MERMAID_RE.sub(replace, md)


# ═══════════════════════════════════════════════════════════════════════════
# 3. FILE MẪU ĐỊNH DẠNG (reference.docx) — font, cỡ chữ, lề, kiểu tiêu đề…
# ═══════════════════════════════════════════════════════════════════════════
def set_fonts(style_or_run, name: str = FONT) -> None:
    """Đặt font cho cả chữ Latin lẫn chữ có dấu / Đông Á (Word tách thành nhiều thuộc tính)."""
    style_or_run.font.name = name
    rpr = style_or_run.element.get_or_add_rPr()
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.insert(0, rfonts)
    for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        rfonts.set(qn(attr), name)
    for attr in ("w:asciiTheme", "w:hAnsiTheme", "w:cstheme", "w:eastAsiaTheme"):
        if rfonts.get(qn(attr)) is not None:
            del rfonts.attrib[qn(attr)]


def para_style(doc, name, *, size=None, bold=None, italic=None, align=None, before=None, after=None, line=None, keep_next=None, page_break=None, indent=None, color=RGBColor(0, 0, 0), font=FONT):
    try:
        st = doc.styles[name]
    except KeyError:
        return None
    set_fonts(st, font)
    f = st.font
    if size is not None:
        f.size = Pt(size)
    if bold is not None:
        f.bold = bold
    if italic is not None:
        f.italic = italic
    if color is not None:
        f.color.rgb = color
    pf = getattr(st, "paragraph_format", None)
    if pf is not None:
        if align is not None:
            pf.alignment = align
        if before is not None:
            pf.space_before = Pt(before)
        if after is not None:
            pf.space_after = Pt(after)
        if line is not None:
            pf.line_spacing_rule = WD_LINE_SPACING.MULTIPLE
            pf.line_spacing = line
        if keep_next is not None:
            pf.keep_with_next = keep_next
        if page_break is not None:
            pf.page_break_before = page_break
        if indent is not None:
            pf.first_line_indent = indent
    return st


def build_reference(path: Path) -> None:
    subprocess.run(["pandoc", "-o", str(path), "--print-default-data-file", "reference.docx"], check=True)
    doc = Document(str(path))
    J, C, L = WD_ALIGN_PARAGRAPH.JUSTIFY, WD_ALIGN_PARAGRAPH.CENTER, WD_ALIGN_PARAGRAPH.LEFT
    para_style(doc, "Normal", size=BODY_PT, after=6, line=1.3)
    for name in ("Body Text", "First Paragraph", "Compact"):
        para_style(doc, name, size=BODY_PT, align=J, before=0, after=6, line=1.3)
    para_style(doc, "Compact", after=3)
    para_style(doc, "Block Text", size=BODY_PT, italic=False, align=J)
    para_style(doc, "Heading 1", size=15, bold=True, italic=False, align=L, before=0, after=12, keep_next=True, page_break=True)
    para_style(doc, "Heading 2", size=14, bold=True, italic=False, align=L, before=12, after=6, keep_next=True)
    para_style(doc, "Heading 3", size=13, bold=True, italic=True, align=L, before=10, after=4, keep_next=True)
    para_style(doc, "Heading 4", size=13, bold=False, italic=True, align=L, before=8, after=4, keep_next=True)
    para_style(doc, "Title", size=18, bold=True, align=C)
    para_style(doc, "Image Caption", size=12, italic=True, bold=False, align=C, before=2, after=12)
    para_style(doc, "Table Caption", size=12, italic=True, bold=False, align=C, before=10, after=4, keep_next=True)
    para_style(doc, "Captioned Figure", align=C, before=6, after=0, keep_next=True)
    para_style(doc, "Figure", align=C, before=6, after=0, keep_next=True)
    para_style(doc, "Source Code", size=10, align=L, line=1.0, after=0, font=MONO, color=None)
    try:
        vc = doc.styles["Verbatim Char"]
        set_fonts(vc, MONO)
        vc.font.size = Pt(11)
    except KeyError:
        pass
    try:  # Bảng: viền mảnh màu xám
        tbl = doc.styles["Table"]
        tblpr = tbl.element.find(qn("w:tblPr"))
        if tblpr is None:
            tblpr = OxmlElement("w:tblPr")
            tbl.element.append(tblpr)
        borders = OxmlElement("w:tblBorders")
        for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
            e = OxmlElement(f"w:{edge}")
            e.set(qn("w:val"), "single")
            e.set(qn("w:sz"), "4")
            e.set(qn("w:color"), "8C8C8C")
            borders.append(e)
        old = tblpr.find(qn("w:tblBorders"))
        if old is not None:
            tblpr.remove(old)
        tblpr.append(borders)
    except KeyError:
        pass
    sec = doc.sections[0]
    sec.page_width, sec.page_height = PAGE_W, PAGE_H
    for k, v in MARGIN.items():
        setattr(sec, f"{k}_margin", v)
    doc.save(str(path))


# ═══════════════════════════════════════════════════════════════════════════
# 4. HẬU XỬ LÝ: trang bìa, mục lục, số trang, bảng, ảnh
# ═══════════════════════════════════════════════════════════════════════════
def add_field(paragraph, instr: str, placeholder: str = "") -> None:
    def r(child):
        run = OxmlElement("w:r")
        run.append(child)
        paragraph._p.append(run)

    b = OxmlElement("w:fldChar")
    b.set(qn("w:fldCharType"), "begin")
    b.set(qn("w:dirty"), "true")
    r(b)
    it = OxmlElement("w:instrText")
    it.set(qn("xml:space"), "preserve")
    it.text = f" {instr} "
    r(it)
    s = OxmlElement("w:fldChar")
    s.set(qn("w:fldCharType"), "separate")
    r(s)
    if placeholder:
        t = OxmlElement("w:t")
        t.text = placeholder
        r(t)
    e = OxmlElement("w:fldChar")
    e.set(qn("w:fldCharType"), "end")
    r(e)


def no_borders(table) -> None:
    tblpr = table._tbl.tblPr
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        e = OxmlElement(f"w:{edge}")
        e.set(qn("w:val"), "nil")
        borders.append(e)
    tblpr.append(borders)


def styled_run(p, text, size=BODY_PT, bold=False, italic=False):
    run = p.add_run(text)
    set_fonts(run)
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.italic = italic
    run.font.color.rgb = RGBColor(0, 0, 0)
    return run


def body_len(body) -> int:
    """Số phần tử nội dung (không tính sectPr cuối) — python-docx luôn chèn trước sectPr."""
    n = len(body)
    return n - 1 if n and body[-1].tag == qn("w:sectPr") else n


def new_elements(body, start: int) -> list:
    return list(body)[start:body_len(body)]


def build_cover(doc, cover: dict, base: Path) -> list:
    """Dựng trang bìa vào CUỐI tài liệu rồi trả về danh sách phần tử để chuyển lên đầu."""
    body = doc.element.body
    start = body_len(body)
    C = WD_ALIGN_PARAGRAPH.CENTER

    def line(text, size=BODY_PT, bold=True, italic=False, before=0, after=0):
        p = doc.add_paragraph()
        p.alignment = C
        p.paragraph_format.space_before = Pt(before)
        p.paragraph_format.space_after = Pt(after)
        p.paragraph_format.first_line_indent = Cm(0)
        styled_run(p, text, size, bold, italic)
        return p

    top = cover.get("top", [])
    if len(top) == 2:
        t = doc.add_table(rows=1, cols=2)
        no_borders(t)
        t.alignment = WD_TABLE_ALIGNMENT.CENTER
        for cell, text in zip(t.rows[0].cells, top):
            p = cell.paragraphs[0]
            p.alignment = C
            styled_run(p, text, 12, True)
    else:
        for text in top:
            line(text, 12)
    line(cover.get("school", ""), 14, before=4)
    line(cover.get("faculty", ""), 13)
    line("―――――――――――", 11, bold=False)
    logo = cover.get("logo")
    if logo:
        p = doc.add_paragraph()
        p.alignment = C
        p.paragraph_format.space_before = Pt(30)
        p.paragraph_format.space_after = Pt(30)
        p.add_run().add_picture(str((base / logo).resolve()), height=Cm(4.2))
    if cover.get("kind"):
        line(cover["kind"], 16, before=6)
    if cover.get("course"):
        line(cover["course"], 14, before=6, after=18)
    line(cover.get("title", ""), 18, before=6, after=6)
    if cover.get("subtitle"):
        line(cover["subtitle"], 14, bold=False, italic=True, after=24)
    if cover.get("group"):
        line(cover["group"], 15, before=6, after=12)
    members = cover.get("members") or []
    if members:
        p = doc.add_paragraph()
        p.paragraph_format.left_indent = Cm(3)
        p.paragraph_format.space_after = Pt(4)
        styled_run(p, cover.get("members_label", "Thành viên nhóm:"), BODY_PT, True)
        t = doc.add_table(rows=0, cols=2)
        no_borders(t)
        t.alignment = WD_TABLE_ALIGNMENT.CENTER
        for i, (name, sid) in enumerate(members, 1):
            row = t.add_row().cells
            styled_run(row[0].paragraphs[0], f"{i}. {name}")
            styled_run(row[1].paragraphs[0], str(sid))
            row[1].paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.RIGHT
            row[0].width, row[1].width = Cm(9.5), Cm(3.5)
    if cover.get("supervisor"):
        line(cover["supervisor"], BODY_PT, bold=False, before=12)
    p = line(cover.get("place_date", ""), BODY_PT, bold=False, italic=True, before=60)
    p.add_run().add_break(WD_BREAK.PAGE)
    return new_elements(body, start)


def build_toc(doc, title: str) -> list:
    body = doc.element.body
    start = body_len(body)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_after = Pt(12)
    styled_run(p, title, 15, True)
    p = doc.add_paragraph()
    add_field(p, r'TOC \o "1-3" \h \z \u', "Mở bằng Word và chọn Yes khi được hỏi cập nhật trường để hiện mục lục (hoặc chuột phải → Update Field).")
    return new_elements(body, start)


CAPTION_LISTS = {
    "[[DANH_MUC_HINH]]": r'TOC \h \z \t "Image Caption,1"',
    "[[DANH_MUC_BANG]]": r'TOC \h \z \t "Table Caption,1"',
}


def build_caption_lists(doc) -> None:
    """Đoạn văn chỉ gồm [[DANH_MUC_HINH]] / [[DANH_MUC_BANG]] → danh mục hình / bảng tự sinh từ chú thích."""
    for p in doc.paragraphs:
        instr = CAPTION_LISTS.get(p.text.strip())
        if not instr:
            continue
        for r in list(p._p):
            if r.tag != qn("w:pPr"):
                p._p.remove(r)
        p.paragraph_format.first_line_indent = Cm(0)
        add_field(p, instr, "Mở bằng Word và chọn Yes khi được hỏi cập nhật trường để hiện danh mục.")


def move_to_front(doc, elements: list) -> None:
    body = doc.element.body
    for i, el in enumerate(elements):
        body.remove(el)
        body.insert(i, el)


def format_tables(doc) -> None:
    for t in doc.tables:
        style = t.style.name if t.style is not None else ""
        if style != "Table":
            continue
        t.alignment = WD_TABLE_ALIGNMENT.CENTER
        tblpr = t._tbl.tblPr
        w = tblpr.find(qn("w:tblW"))
        if w is None:
            w = OxmlElement("w:tblW")
            tblpr.append(w)
        w.set(qn("w:type"), "pct")
        w.set(qn("w:w"), "5000")
        for ri, row in enumerate(t.rows):
            header = ri == 0 and row._tr.trPr is not None and row._tr.trPr.find(qn("w:tblHeader")) is not None
            trpr = row._tr.get_or_add_trPr()
            if trpr.find(qn("w:cantSplit")) is None:
                trpr.insert(0, OxmlElement("w:cantSplit"))  # không cắt một dòng sang hai trang
            for cell in row.cells:
                if header:
                    tcpr = cell._tc.get_or_add_tcPr()
                    shd = OxmlElement("w:shd")
                    shd.set(qn("w:val"), "clear")
                    shd.set(qn("w:color"), "auto")
                    shd.set(qn("w:fill"), "E3E8EF")
                    tcpr.append(shd)
                for p in cell.paragraphs:
                    p.paragraph_format.space_before = Pt(2)
                    p.paragraph_format.space_after = Pt(2)
                    p.paragraph_format.line_spacing = 1.1
                    p.paragraph_format.first_line_indent = Cm(0)
                    if p.alignment == WD_ALIGN_PARAGRAPH.JUSTIFY or p.alignment is None:
                        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
                    for run in p.runs:
                        run.font.size = Pt(11.5)
                        if header:
                            run.font.bold = True


def space_after_tables(doc) -> None:
    """Thêm khoảng trống giữa bảng và đoạn văn ngay sau nó."""
    for tbl in doc.element.body.iter(qn("w:tbl")):
        nxt = tbl.getnext()
        if nxt is not None and nxt.tag == qn("w:p"):
            ppr = nxt.get_or_add_pPr()
            spacing = ppr.find(qn("w:spacing"))
            if spacing is None:
                spacing = OxmlElement("w:spacing")
                ppr.append(spacing)
            spacing.set(qn("w:before"), "160")


def fit_images(doc) -> None:
    """Thu nhỏ ảnh quá rộng (vượt lề) hoặc quá cao (không vừa một trang cùng chú thích)."""
    max_w, max_h = Cm(TEXT_WIDTH_CM), Cm(MAX_IMAGE_HEIGHT_CM)
    for shape in doc.inline_shapes:
        ratio = min(1.0, max_w / shape.width, max_h / shape.height)
        if ratio < 1.0:
            shape.width = int(shape.width * ratio)
            shape.height = int(shape.height * ratio)


def page_setup_and_numbers(doc) -> None:
    for sec in doc.sections:
        sec.page_width, sec.page_height = PAGE_W, PAGE_H
        for k, v in MARGIN.items():
            setattr(sec, f"{k}_margin", v)
        sec.different_first_page_header_footer = True  # trang bìa không đánh số
        footer = sec.footer
        p = footer.paragraphs[0] if footer.paragraphs else footer.add_paragraph()
        p.text = ""
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        add_field(p, "PAGE", "1")
        for r in p._p.iter(qn("w:r")):
            rpr = OxmlElement("w:rPr")
            fonts = OxmlElement("w:rFonts")
            for a in ("w:ascii", "w:hAnsi", "w:cs"):
                fonts.set(qn(a), FONT)
            sz = OxmlElement("w:sz")
            sz.set(qn("w:val"), "24")
            rpr.append(fonts)
            rpr.append(sz)
            r.insert(0, rpr)


def mark_update_fields(doc) -> None:
    settings = doc.settings.element
    el = settings.find(qn("w:updateFields"))
    if el is None:
        el = OxmlElement("w:updateFields")
        settings.append(el)
    el.set(qn("w:val"), "true")
    lang = OxmlElement("w:themeFontLang")
    lang.set(qn("w:val"), "vi-VN")
    settings.append(lang)


def postprocess(docx_path: Path, meta: dict, base: Path) -> None:
    doc = Document(str(docx_path))
    toc = build_toc(doc, meta.get("toc_title", "MỤC LỤC"))
    cover = build_cover(doc, meta.get("cover", {}), base) if meta.get("cover") else []
    move_to_front(doc, cover + toc)
    build_caption_lists(doc)
    format_tables(doc)
    space_after_tables(doc)
    fit_images(doc)
    page_setup_and_numbers(doc)
    mark_update_fields(doc)
    doc.save(str(docx_path))


# ═══════════════════════════════════════════════════════════════════════════
# 5. XUẤT PDF BẰNG LIBREOFFICE (cập nhật mục lục trước khi xuất)
# ═══════════════════════════════════════════════════════════════════════════
UNO_SCRIPT = r"""
import sys, uno
from com.sun.star.beans import PropertyValue
def prop(n, v):
    p = PropertyValue(); p.Name = n; p.Value = v; return p
src, dst, port = sys.argv[1], sys.argv[2], sys.argv[3]
ctx = uno.getComponentContext()
resolver = ctx.ServiceManager.createInstanceWithContext("com.sun.star.bridge.UnoUrlResolver", ctx)
import time
for _ in range(60):
    try:
        remote = resolver.resolve(f"uno:socket,host=127.0.0.1,port={port};urp;StarOffice.ComponentContext"); break
    except Exception:
        time.sleep(0.5)
desktop = remote.ServiceManager.createInstanceWithContext("com.sun.star.frame.Desktop", remote)
doc = desktop.loadComponentFromURL(uno.systemPathToFileUrl(src), "_blank", 0, (prop("Hidden", True),))
for _ in range(2):
    idx = doc.getDocumentIndexes()
    for i in range(idx.getCount()):
        idx.getByIndex(i).update()
    doc.refresh()
doc.storeToURL(uno.systemPathToFileUrl(dst), (prop("FilterName", "writer_pdf_Export"),))
doc.close(True)
try:
    desktop.terminate()
except Exception:
    pass
"""


WORD_PS = r"""
$ErrorActionPreference = 'Stop'
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
try {
  $doc = $word.Documents.Open($args[0], $false, $false)
  for ($i = 0; $i -lt 2; $i++) {
    foreach ($t in $doc.TablesOfContents) { $t.Update() }
    $doc.Fields.Update() | Out-Null
  }
  $doc.Save()
  $doc.ExportAsFixedFormat($args[1], 17)
  $doc.Close($false)
} finally {
  $word.Quit()
}
"""


def export_pdf_word(docx: Path, pdf: Path) -> bool:
    """Windows có Microsoft Word: cập nhật mục lục/danh mục ngay trong file .docx rồi xuất PDF."""
    ps = shutil.which("pwsh") or shutil.which("powershell")
    if sys.platform != "win32" or not ps:
        return False
    with tempfile.TemporaryDirectory() as tmp:
        script = Path(tmp) / "export.ps1"
        script.write_text(WORD_PS, encoding="utf-8-sig")
        r = subprocess.run([ps, "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(script), str(docx.resolve()), str(pdf.resolve())],
                           capture_output=True, text=True, timeout=600)
    if r.returncode != 0:
        log(f"⚠ Word không xuất được PDF: {r.stderr.strip()[:300]}")
        return False
    return True


def export_pdf(docx: Path, pdf: Path) -> None:
    if export_pdf_word(docx, pdf):
        return
    soffice = shutil.which("soffice") or shutil.which("libreoffice")
    if not soffice:
        die("Không tìm thấy Microsoft Word (Windows) hay LibreOffice (soffice) để xuất PDF")
    sys_python = shutil.which("python3", path="/usr/bin:/usr/local/bin") or "python3"
    has_uno = subprocess.run([sys_python, "-c", "import uno"], capture_output=True).returncode == 0
    with tempfile.TemporaryDirectory() as tmp:
        if has_uno:
            port = "2083"
            profile = Path(tmp) / "profile"
            proc = subprocess.Popen(
                [soffice, "--headless", "--invisible", "--nologo", "--norestore", f"-env:UserInstallation=file://{profile}", f"--accept=socket,host=127.0.0.1,port={port};urp;"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            try:
                script = Path(tmp) / "export.py"
                script.write_text(UNO_SCRIPT)
                r = subprocess.run([sys_python, str(script), str(docx.resolve()), str(pdf.resolve()), port], capture_output=True, text=True, timeout=300)
                if r.returncode != 0:
                    die(f"LibreOffice lỗi khi xuất PDF:\n{r.stderr}")
            finally:
                try:
                    proc.wait(timeout=20)
                except subprocess.TimeoutExpired:
                    proc.kill()
        else:
            log("⚠ Không có module 'uno' của LibreOffice cho Python hệ thống → mục lục trong PDF có thể trống")
            subprocess.run([soffice, "--headless", "--convert-to", "pdf", "--outdir", tmp, str(docx)], check=True, capture_output=True)
            shutil.move(str(Path(tmp) / (docx.stem + ".pdf")), pdf)


# ═══════════════════════════════════════════════════════════════════════════
def main() -> None:
    ap = argparse.ArgumentParser(description="Chuyển báo cáo Markdown sang DOCX (và PDF)")
    ap.add_argument("-i", "--input", default=str(ROOT / "report" / "baocao.md"))
    ap.add_argument("-o", "--output", default=None, help="mặc định: tên trong front matter (output) hoặc BaoCao.docx ở thư mục gốc")
    ap.add_argument("--pdf", action="store_true", help="xuất thêm file PDF cùng tên (cần LibreOffice)")
    args = ap.parse_args()

    if not shutil.which("pandoc"):
        die("Chưa cài pandoc: https://pandoc.org/installing.html")
    src = Path(args.input).resolve()
    base = src.parent
    build = base / "build"
    build.mkdir(exist_ok=True)
    meta, body = split_front_matter(src.read_text(encoding="utf-8"))
    out = Path(args.output) if args.output else ROOT / meta.get("output", "BaoCao.docx")
    out = out.resolve()

    print(f"→ {src.relative_to(ROOT) if src.is_relative_to(ROOT) else src}")
    body = render_mermaid(body, build)
    processed = build / "processed.md"
    processed.write_text(body, encoding="utf-8")

    ref = build / "reference.docx"
    build_reference(ref)
    tmp_docx = build / "pandoc.docx"
    cmd = [
        "pandoc", str(processed), "-f", "markdown+pipe_tables+grid_tables+table_captions+implicit_figures-auto_identifiers+auto_identifiers",
        "-t", "docx", "--reference-doc", str(ref), "--resource-path", str(base), "--no-highlight", "-o", str(tmp_docx),
    ]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        die(f"pandoc lỗi:\n{r.stderr}")
    if r.stderr.strip():
        for line in r.stderr.strip().splitlines():
            log(f"pandoc: {line}")
    postprocess(tmp_docx, meta, base)
    shutil.copyfile(tmp_docx, out)
    print(f"✔ {out}")
    if args.pdf:
        pdf = out.with_suffix(".pdf")
        export_pdf(out, pdf)
        print(f"✔ {pdf}")


if __name__ == "__main__":
    main()
