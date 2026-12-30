#!/usr/bin/env python3
# /// script
# requires-python = ">=3.10"
# dependencies = ["python-docx>=1.1", "pyyaml>=6", "pillow>=10"]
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
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK, WD_LINE_SPACING
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Cm, Emu, Pt, RGBColor
from PIL import Image, ImageDraw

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
    "look": "classic",
    "themeVariables": {
        "fontFamily": DIAGRAM_FONT,
        "fontSize": "16px",
        "background": "#ffffff",
        "primaryColor": "#ffffff",
        "primaryBorderColor": "#000000",
        "primaryTextColor": "#000000",
        "lineColor": "#000000",
        "secondaryColor": "#f2f2f2",
        "secondaryBorderColor": "#000000",
        "secondaryTextColor": "#000000",
        "tertiaryColor": "#ffffff",
        "tertiaryBorderColor": "#000000",
        "tertiaryTextColor": "#000000",
        "clusterBkg": "#ffffff",
        "clusterBorder": "#000000",
        "edgeLabelBackground": "#ffffff",
        "noteBkgColor": "#f2f2f2",
        "noteBorderColor": "#000000",
        "noteTextColor": "#000000",
        "actorBkg": "#ffffff",
        "actorBorder": "#000000",
        "actorTextColor": "#000000",
        "signalColor": "#000000",
        "signalTextColor": "#000000",
        "labelBoxBkgColor": "#ffffff",
        "labelBoxBorderColor": "#000000",
        "labelTextColor": "#000000",
        "loopTextColor": "#000000",
        "activationBorderColor": "#000000",
        "activationBkgColor": "#e6e6e6",
        "sequenceNumberColor": "#ffffff",
    },
    "themeCSS": (
        "* { filter: none !important; box-shadow: none !important; text-shadow: none !important; } "
        ".node rect, .node circle, .node ellipse, .node polygon, .node path, "
        ".basic.label-container, .label-container, .cluster rect, rect.outer, rect.inner, "
        ".actor, .note, .labelBox, .loopLine, .statediagram-state rect, g.stateGroup rect { "
        "stroke: #000000 !important; stroke-width: 1.5px !important; filter: none !important; box-shadow: none !important; } "
        ".cluster rect { stroke: #000000 !important; stroke-width: 1.5px !important; fill: #ffffff !important; } "
        ".edgeLabel, .edgeLabel span, .edgeLabel p, .edgeLabel rect, .labelBkg { "
        "background-color: #ffffff !important; fill: #ffffff !important; border: none !important; } "
        "path.flowchart-link, .edgePath path, .messageLine0, .messageLine1, .transition { "
        "stroke: #000000 !important; stroke-width: 1.5px !important; } "
        ".marker, marker path { fill: #000000 !important; stroke: #000000 !important; }"
    ),
    "flowchart": {"useMaxWidth": False, "htmlLabels": True, "curve": "basis", "padding": 14, "wrappingWidth": 260},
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
            # Chuyển chắc chắn sang thang xám (đen trắng)
            with Image.open(png) as im:
                im.convert("L").save(png)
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
    para_style(doc, "Heading 4", size=13, bold=True, italic=False, align=L, before=8, after=4, keep_next=True)
    # Mẫu của pandoc không có sẵn kiểu mục lục → phải tạo, nếu không Word dùng kiểu mặc định giãn dòng rộng
    for level in (1, 2, 3):
        toc_name = f"toc {level}"
        if toc_name not in [st.name for st in doc.styles]:
            new = doc.styles.add_style(toc_name, WD_STYLE_TYPE.PARAGRAPH, builtin=True)
            new.base_style = doc.styles["Normal"]
            new.element.set(qn("w:styleId"), f"TOC{level}")  # đúng mã Word dùng, nếu khác Word sẽ tạo kiểu mới
        st = para_style(doc, toc_name, size=12, after=2, line=1.1, align=L)
        st.paragraph_format.left_indent = Cm(0.45 * (level - 1))
    para_style(doc, "Title", size=18, bold=True, align=C)
    para_style(doc, "Image Caption", size=12, italic=True, bold=False, align=C, before=2, after=12)
    para_style(doc, "Table Caption", size=12, italic=True, bold=False, align=C, before=10, after=4, keep_next=True)
    para_style(doc, "Captioned Figure", align=C, before=6, after=0, keep_next=True)
    para_style(doc, "Figure", align=C, before=6, after=0, keep_next=True)
    para_style(doc, "Source Code", size=8.5, align=L, line=1.15, after=0, font=MONO, color=None)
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


def styled_run(p, text, size=BODY_PT, bold=False, italic=False, color=RGBColor(0, 0, 0)):
    run = p.add_run(text)
    set_fonts(run)
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.italic = italic
    run.font.color.rgb = color
    return run


def body_len(body) -> int:
    """Số phần tử nội dung (không tính sectPr cuối) — python-docx luôn chèn trước sectPr."""
    n = len(body)
    return n - 1 if n and body[-1].tag == qn("w:sectPr") else n


def new_elements(body, start: int) -> list:
    return list(body)[start:body_len(body)]


def generate_cover_border(path: Path) -> Path:
    """Vẽ khung bìa A4 (300 DPI) giống mẫu Nhom11-65KTPM-EducationCertificate.pdf:
    viền đôi xanh navy (#000080) dày + nét đen mảnh bên ngoài với nút vuông đan nhau ở 4 góc."""
    W, H = 2480, 3508  # A4 @ 300 DPI
    im = Image.new("RGBA", (W, H), (255, 255, 255, 0))
    draw = ImageDraw.Draw(im)

    navy = (0, 0, 128, 255)
    black = (0, 0, 0, 255)

    # Vị trí tương ứng đo từ trang 1 Nhom11 (nhân 2 từ 150 DPI → 300 DPI)
    x_outer = 100
    y_outer = 100
    bar_gap = 12       # khoảng trắng giữa nét đen mảnh và thanh xanh navy
    bar_w = 22         # độ dày thanh xanh navy
    line_w = 5         # độ dày nét đen mảnh

    # 1. Khung chữ nhật xanh navy dày
    bx0, by0 = x_outer + bar_gap, y_outer + bar_gap
    bx1, by1 = W - bx0, H - by0
    draw.rectangle([bx0, by0, bx1, by1], outline=navy, width=bar_w)

    # 2. Nét đen mảnh chạy dọc 4 cạnh + nút góc vuông đan nhau (vẽ cho từng góc đối xứng)
    # Tọa độ góc trên-trái (tính từ (x_outer, y_outer))
    k_in = 48    # độ dài cạnh ô vuông góc
    k_gap = 14   # khe hở trước nút góc
    # Đường thẳng dọc 4 cạnh (chừa vùng nút góc)
    draw.line([(x_outer + k_in + k_gap, y_outer), (W - (x_outer + k_in + k_gap), y_outer)], fill=black, width=line_w)
    draw.line([(x_outer + k_in + k_gap, H - y_outer), (W - (x_outer + k_in + k_gap), H - y_outer)], fill=black, width=line_w)
    draw.line([(x_outer, y_outer + k_in + k_gap), (x_outer, H - (y_outer + k_in + k_gap))], fill=black, width=line_w)
    draw.line([(W - x_outer, y_outer + k_in + k_gap), (W - x_outer, H - (y_outer + k_in + k_gap))], fill=black, width=line_w)

    def draw_corner(sx: int, sy: int) -> None:
        # Biến đổi từ tọa độ cục bộ (0..k_in+k_gap) sang tọa độ trang tại góc (sx, sy) ∈ {-1, +1}
        def pt(dx: float, dy: float) -> tuple[float, float]:
            px = x_outer + dx if sx == 1 else W - x_outer - dx
            py = y_outer + dy if sy == 1 else H - y_outer - dy
            return (px, py)

        # Ô vuông ngoài chồng lên thanh navy
        sq = k_in
        draw.line([pt(0, 0), pt(sq, 0)], fill=black, width=line_w)
        draw.line([pt(0, 0), pt(0, sq)], fill=black, width=line_w)
        draw.line([pt(sq, 0), pt(sq, sq + k_gap)], fill=black, width=line_w)
        draw.line([pt(0, sq), pt(sq + k_gap, sq)], fill=black, width=line_w)
        # Nối đường ngang trên và đường dọc trái vào ô góc
        draw.line([pt(sq + k_gap, 0), pt(sq + k_gap, sq)], fill=black, width=line_w)
        draw.line([pt(0, sq + k_gap), pt(sq, sq + k_gap)], fill=black, width=line_w)

    for sx in (1, -1):
        for sy in (1, -1):
            draw_corner(sx, sy)

    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(str(path), "PNG")
    return path


def attach_cover_border_to_header(section, border_png: Path) -> None:
    """Đặt ảnh khung bìa toàn trang (behindDoc=1) vào header của riêng section trang bìa."""
    header = section.header
    header.is_linked_to_previous = False
    p = header.paragraphs[0] if header.paragraphs else header.add_paragraph()
    p.text = ""
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    run = p.add_run()
    inline_shape = run.add_picture(str(border_png), width=Cm(21.0), height=Cm(29.7))
    # Chuyển từ wp:inline → wp:anchor (cố định theo trang, nằm sau chữ)
    inline = inline_shape._inline
    extent = inline.extent
    graphic = inline.graphic
    cx, cy = extent.get("cx"), extent.get("cy")
    anchor = parse_xml(
        f'<wp:anchor {nsdecls("wp", "a")} distT="0" distB="0" distL="0" distR="0" '
        f'simplePos="0" relativeHeight="0" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1">'
        f'<wp:simplePos x="0" y="0"/>'
        f'<wp:positionH relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionH>'
        f'<wp:positionV relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionV>'
        f'<wp:extent cx="{cx}" cy="{cy}"/>'
        f'<wp:effectExtent l="0" t="0" r="0" b="0"/>'
        f'<wp:wrapNone/>'
        f'<wp:docPr id="9001" name="CoverBorder"/>'
        f'<wp:cNvGraphicFramePr/>'
        f'</wp:anchor>'
    )
    anchor.append(graphic)
    parent = inline.getparent()
    parent.replace(inline, anchor)


def set_cell_widths(cell, width_cm: float) -> None:
    tcpr = cell._tc.get_or_add_tcPr()
    tcw = tcpr.find(qn("w:tcW"))
    if tcw is None:
        tcw = OxmlElement("w:tcW")
        tcpr.append(tcw)
    tcw.set(qn("w:w"), str(int(width_cm / 2.54 * 1440)))
    tcw.set(qn("w:type"), "dxa")


def build_cover(doc, cover: dict, base: Path, border_png: Path) -> list:
    """Dựng trang bìa theo đúng bố cục mẫu Nhom11-65KTPM-EducationCertificate.pdf.
    Tạo một section riêng ở đầu để khung bìa chỉ hiện trên trang 1 và không đánh số trang."""
    body = doc.element.body
    start = body_len(body)
    C = WD_ALIGN_PARAGRAPH.CENTER
    L = WD_ALIGN_PARAGRAPH.LEFT
    RED = RGBColor(0xFF, 0x00, 0x00)

    def line(text, size=16, bold=True, italic=False, before=0, after=0, line_sp=1.15, color=RGBColor(0, 0, 0)):
        p = doc.add_paragraph()
        p.alignment = C
        p.paragraph_format.space_before = Pt(before)
        p.paragraph_format.space_after = Pt(after)
        p.paragraph_format.first_line_indent = Cm(0)
        p.paragraph_format.line_spacing = line_sp
        styled_run(p, text, size, bold, italic, color=color)
        return p

    # Header: Trường + Khoa (căn giữa, in đậm, đen, không có tên Bộ phía trên)
    line(cover.get("school", ""), 16, bold=True, before=12, after=8)
    line(cover.get("faculty", ""), 16, bold=True, before=0, after=18)

    # Logo TLU ở giữa
    logo = cover.get("logo")
    if logo:
        p = doc.add_paragraph()
        p.alignment = C
        p.paragraph_format.space_before = Pt(4)
        p.paragraph_format.space_after = Pt(20)
        p.paragraph_format.first_line_indent = Cm(0)
        p.add_run().add_picture(str((base / logo).resolve()), height=Cm(4.8))

    # Loại báo cáo + Tên môn
    if cover.get("kind"):
        line(cover["kind"], 16, bold=True, before=4, after=8)
    if cover.get("course"):
        line(cover["course"], 16, bold=True, before=0, after=36)

    # Tên đề tài (in hoa, đậm, màu đỏ #FF0000)
    if cover.get("title"):
        line(cover["title"], 16, bold=True, before=0, after=8, line_sp=1.35, color=RED)

    # Phụ đề ứng dụng (nhỏ gọn, nghiêng, đen) nếu có
    if cover.get("subtitle"):
        line(cover["subtitle"], 13, bold=False, italic=True, before=2, after=0, line_sp=1.2)

    # Khối thông tin Giảng viên / Nhóm / Thành viên (bảng 2 cột không viền)
    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_before = Pt(0)
    spacer.paragraph_format.space_after = Pt(48)

    t = doc.add_table(rows=0, cols=2)
    no_borders(t)
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False

    # Đặt tổng độ rộng bảng & cố định layout để LibreOffice / Word canh thẳng (2 cột sát nhau)
    c0_cm, c1_cm = 5.8, 11.0
    total_cm = c0_cm + c1_cm
    tblpr = t._tbl.tblPr
    tblw = tblpr.find(qn("w:tblW"))
    if tblw is None:
        tblw = OxmlElement("w:tblW")
        tblpr.append(tblw)
    tblw.set(qn("w:type"), "dxa")
    tblw.set(qn("w:w"), str(int(total_cm / 2.54 * 1440)))
    tbl_layout = tblpr.find(qn("w:tblLayout"))
    if tbl_layout is None:
        tbl_layout = OxmlElement("w:tblLayout")
        tblpr.append(tbl_layout)
    tbl_layout.set(qn("w:type"), "fixed")

    # Tạo tblGrid chuẩn 2 cột sát nhau (5.5cm + 10.0cm)
    old_grid = t._tbl.find(qn("w:tblGrid"))
    if old_grid is not None:
        t._tbl.remove(old_grid)
    grid = OxmlElement("w:tblGrid")
    for w_cm in (c0_cm, c1_cm):
        gc = OxmlElement("w:gridCol")
        gc.set(qn("w:w"), str(int(w_cm / 2.54 * 1440)))
        grid.append(gc)
    t._tbl.insert(1, grid)

    def add_meta_row(label: str, value: str, after_pt: float = 8) -> None:
        row = t.add_row().cells
        set_cell_widths(row[0], c0_cm)
        set_cell_widths(row[1], c1_cm)
        p0 = row[0].paragraphs[0]
        p0.alignment = L
        p0.paragraph_format.first_line_indent = Cm(0)
        p0.paragraph_format.space_before = Pt(0)
        p0.paragraph_format.space_after = Pt(after_pt)
        p0.paragraph_format.line_spacing = 1.25
        if label:
            styled_run(p0, label, 14.5, bold=True)
        p1 = row[1].paragraphs[0]
        p1.alignment = L
        p1.paragraph_format.first_line_indent = Cm(0)
        p1.paragraph_format.space_before = Pt(0)
        p1.paragraph_format.space_after = Pt(after_pt)
        p1.paragraph_format.line_spacing = 1.25
        styled_run(p1, value, 14.5, bold=False)

    if cover.get("supervisor"):
        add_meta_row(cover.get("supervisor_label", "Giảng viên phụ trách:"), cover["supervisor"], after_pt=10)
    if cover.get("group"):
        add_meta_row(cover.get("group_label", "Nhóm thực hiện:"), cover["group"], after_pt=10)
    members = cover.get("members") or []
    for idx, (name, sid) in enumerate(members):
        lbl = cover.get("members_label", "Thành viên nhóm gồm:") if idx == 0 else ""
        add_meta_row(lbl, f"{name} - {sid}", after_pt=6)

    # Đẩy "Hà Nội, 2026" xuống gần đáy khung bìa
    p_place = doc.add_paragraph()
    p_place.alignment = C
    p_place.paragraph_format.space_before = Pt(165)
    p_place.paragraph_format.space_after = Pt(0)
    p_place.paragraph_format.first_line_indent = Cm(0)
    styled_run(p_place, cover.get("place_date", "Hà Nội, 2026"), 14, bold=True)

    return new_elements(body, start)


def build_toc(doc, title: str) -> list:
    body = doc.element.body
    start = body_len(body)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_after = Pt(4)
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
        tblpr = t._tbl.tblPr
        # Bỏ qua bảng không viền (bảng thông tin trên trang bìa) để giữ nguyên cỡ chữ và độ rộng cột
        bdrs = tblpr.find(qn("w:tblBorders"))
        if bdrs is not None and any(e.get(qn("w:val")) == "nil" for e in bdrs):
            continue
        t.alignment = WD_TABLE_ALIGNMENT.CENTER
        w = tblpr.find(qn("w:tblW"))
        if w is None:
            w = OxmlElement("w:tblW")
            tblpr.append(w)
        w.set(qn("w:type"), "pct")
        w.set(qn("w:w"), "5000")

        # Nếu là Bảng phân công nhiệm vụ (STT | Họ và tên | Mã sinh viên | Nhiệm vụ | Mức độ hoàn thành)
        # thì đặt độ rộng cố định: thu nhỏ cột STT và đảm bảo MSSV nằm gọn 1 dòng
        hdr_texts = [c.text.strip().lower() for c in t.rows[0].cells] if t.rows else []
        if len(hdr_texts) == 5 and hdr_texts[0] == "stt" and "mã sinh viên" in hdr_texts[2]:
            col_widths_cm = (1.3, 2.7, 2.5, 7.8, 1.7)  # tổng = 16.0 cm (TEXT_WIDTH_CM)
            total_dxa = int(sum(col_widths_cm) / 2.54 * 1440)
            w.set(qn("w:type"), "dxa")
            w.set(qn("w:w"), str(total_dxa))
            old_layout = tblpr.find(qn("w:tblLayout"))
            if old_layout is not None:
                tblpr.remove(old_layout)
            tbl_layout = OxmlElement("w:tblLayout")
            tbl_layout.set(qn("w:type"), "fixed")
            tblpr.append(tbl_layout)
            old_grid = t._tbl.find(qn("w:tblGrid"))
            if old_grid is not None:
                t._tbl.remove(old_grid)
            grid = OxmlElement("w:tblGrid")
            for w_cm in col_widths_cm:
                gc = OxmlElement("w:gridCol")
                gc.set(qn("w:w"), str(int(w_cm / 2.54 * 1440)))
                grid.append(gc)
            t._tbl.insert(1, grid)
            for row in t.rows:
                for cell, w_cm in zip(row.cells, col_widths_cm):
                    set_cell_widths(cell, w_cm)

        n_rows = len(t.rows)
        for ri, row in enumerate(t.rows):
            # Bảng ngắn nằm trọn một trang; bảng dài thì dòng tiêu đề luôn đi cùng ít nhất hai dòng dữ liệu
            keep_next = ri < n_rows - 1 and (n_rows <= 6 or ri < 2)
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
                    if keep_next:
                        p.paragraph_format.keep_with_next = True
                    p.paragraph_format.space_before = Pt(1.5)
                    p.paragraph_format.space_after = Pt(1.5)
                    p.paragraph_format.line_spacing = 1.08
                    p.paragraph_format.first_line_indent = Cm(0)
                    if p.alignment == WD_ALIGN_PARAGRAPH.JUSTIFY or p.alignment is None:
                        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
                    for run in p.runs:
                        mono = run.style is not None and run.style.name == "Verbatim Char"
                        run.font.size = Pt(9.5 if mono else 11)  # mã nhỏ hơn để tên tệp, tên hàm không bị cắt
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


def page_setup_and_numbers(doc, has_cover: bool = False, border_png: Path | None = None) -> None:
    if has_cover:
        # Section 0: trang bìa (khung viền riêng, không số trang, lề cân đối 2 bên)
        sec0 = doc.sections[0]
        sec0.page_width, sec0.page_height = PAGE_W, PAGE_H
        sec0.top_margin = Cm(2.2)
        sec0.bottom_margin = Cm(2.0)
        sec0.left_margin = Cm(2.0)
        sec0.right_margin = Cm(2.0)
        sec0.header_distance = Cm(0.5)
        sec0.footer_distance = Cm(0.5)
        sec0.different_first_page_header_footer = False
        sec0.footer.is_linked_to_previous = False
        if sec0.footer.paragraphs:
            sec0.footer.paragraphs[0].text = ""
        if border_png and border_png.exists():
            attach_cover_border_to_header(sec0, border_png)

        # Section 1+: nội dung chính (không khung viền, đánh số trang ở giữa chân trang)
        for sec in doc.sections[1:]:
            sec.page_width, sec.page_height = PAGE_W, PAGE_H
            for k, v in MARGIN.items():
                setattr(sec, f"{k}_margin", v)
            sec.different_first_page_header_footer = False
            sec.header.is_linked_to_previous = False
            if sec.header.paragraphs:
                sec.header.paragraphs[0].text = ""
            sec.footer.is_linked_to_previous = False
            footer = sec.footer
            p = footer.paragraphs[0] if footer.paragraphs else footer.add_paragraph()
            p.text = ""
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            add_field(p, "PAGE", "2")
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
        return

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


def format_code_blocks(doc) -> None:
    """Định dạng khối mã nguồn: nền xám nhẹ, viền mảnh, font monospace Consolas và giữ màu highlight."""
    for p in doc.paragraphs:
        st_name = p.style.name if p.style is not None else ""
        if st_name != "Source Code":
            continue
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        p.paragraph_format.first_line_indent = Cm(0)
        p.paragraph_format.left_indent = Cm(0.2)
        p.paragraph_format.right_indent = Cm(0.2)
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.line_spacing = 1.15
        p.paragraph_format.keep_together = True

        ppr = p._p.get_or_add_pPr()
        old_shd = ppr.find(qn("w:shd"))
        if old_shd is not None:
            ppr.remove(old_shd)
        shd = OxmlElement("w:shd")
        shd.set(qn("w:val"), "clear")
        shd.set(qn("w:color"), "auto")
        shd.set(qn("w:fill"), "F3F4F6")
        ppr.append(shd)

        old_bdr = ppr.find(qn("w:pBdr"))
        if old_bdr is not None:
            ppr.remove(old_bdr)
        pbdr = OxmlElement("w:pBdr")
        for edge in ("top", "left", "bottom", "right"):
            e = OxmlElement(f"w:{edge}")
            e.set(qn("w:val"), "single")
            e.set(qn("w:sz"), "4")
            e.set(qn("w:space"), "5")
            e.set(qn("w:color"), "D0D7DE")
            pbdr.append(e)
        ppr.append(pbdr)

        for run in p.runs:
            set_fonts(run, MONO)
            run.font.size = Pt(8.5)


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


def postprocess(docx_path: Path, meta: dict, base: Path, build: Path) -> None:
    doc = Document(str(docx_path))
    has_cover = bool(meta.get("cover"))
    border_png = None
    toc = build_toc(doc, meta.get("toc_title", "MỤC LỤC"))
    cover = []
    if has_cover:
        border_png = generate_cover_border(build / "cover-border.png")
        cover = build_cover(doc, meta.get("cover", {}), base, border_png)
        # Chèn ngắt section (sang trang mới) ngay sau phần tử cuối cùng của trang bìa
        sec_p = doc.add_paragraph()
        sec_p.paragraph_format.space_before = Pt(0)
        sec_p.paragraph_format.space_after = Pt(0)
        ppr = sec_p._p.get_or_add_pPr()
        sect_pr = OxmlElement("w:sectPr")
        stype = OxmlElement("w:type")
        stype.set(qn("w:val"), "nextPage")
        sect_pr.append(stype)
        ppr.append(sect_pr)
        cover.append(sec_p._p)
    move_to_front(doc, cover + toc)
    build_caption_lists(doc)
    format_tables(doc)
    space_after_tables(doc)
    format_code_blocks(doc)
    fit_images(doc)
    page_setup_and_numbers(doc, has_cover=has_cover, border_png=border_png)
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
        "-t", "docx", "--reference-doc", str(ref), "--resource-path", str(base), "--highlight-style=pygments", "-o", str(tmp_docx),
    ]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        die(f"pandoc lỗi:\n{r.stderr}")
    if r.stderr.strip():
        for line in r.stderr.strip().splitlines():
            log(f"pandoc: {line}")
    postprocess(tmp_docx, meta, base, build)
    shutil.copyfile(tmp_docx, out)
    print(f"✔ {out}")
    if args.pdf:
        pdf = out.with_suffix(".pdf")
        export_pdf(out, pdf)
        print(f"✔ {pdf}")


if __name__ == "__main__":
    main()
