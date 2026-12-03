"""把霞鹜文楷子集化为网页字体，输出到 public/fonts/pond-kai/。

- 字符集：GB2312 一级汉字、ASCII、常用中文标点，以及 src/ 里出现的所有字符
- 子集文件改名为 "Pond Kai"，不沿用原字体的保留名称（LXGW / 霞鹜），见 docs/fonts-and-images.md
- 许可证 OFL.txt 一并复制

用法：python tools/subset_font.py path/to/LXGWWenKai-Regular.ttf path/to/OFL.txt
依赖：fonttools brotli
"""

from __future__ import annotations

import shutil
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public/fonts/pond-kai"
FAMILY = "Pond Kai"


def gb2312_level1_chars() -> set[str]:
    chars = set()
    # 只取一级常用字（0xB0–0xD7），控制体积；生僻字回退到系统字体
    for hi in range(0xB0, 0xD8):
        for lo in range(0xA1, 0xFF):
            try:
                chars.add(bytes([hi, lo]).decode("gb2312"))
            except UnicodeDecodeError:
                pass
    return chars


def source_chars() -> set[str]:
    chars = set()
    for p in list((ROOT / "src").rglob("*")) + [ROOT / "index.html"]:
        if p.is_file() and p.suffix in {".ts", ".html", ".css"}:
            chars.update(p.read_text(encoding="utf-8"))
    return chars


def main() -> None:
    ttf, ofl = Path(sys.argv[1]), Path(sys.argv[2])
    chars = gb2312_level1_chars() | source_chars()
    chars |= {chr(c) for c in range(0x20, 0x7F)}
    chars |= set("，。、；：？！…—·「」『』（）《》〈〉【】“”‘’～￥％＋－×÷")
    chars = {c for c in chars if c.isprintable() or c == " "}

    font = TTFont(ttf)
    opts = subset.Options()
    opts.flavor = "woff2"
    opts.layout_features = ["*"]
    opts.name_IDs = ["*"]
    opts.notdef_outline = True
    sub = subset.Subsetter(opts)
    sub.populate(text="".join(sorted(chars)))
    sub.subset(font)

    # 改名：family / full name / postscript name / unique id
    name = font["name"]
    for rec in list(name.names):
        if rec.nameID in (1, 16):
            rec.string = FAMILY
        elif rec.nameID in (2, 17):
            rec.string = "Regular"
        elif rec.nameID == 3:
            rec.string = f"{FAMILY} Regular; subset of LXGW WenKai"
        elif rec.nameID == 4:
            rec.string = f"{FAMILY} Regular"
        elif rec.nameID == 6:
            rec.string = "PondKai-Regular"
    if "CFF " in font:
        font["CFF "].cff.fontNames = ["PondKai-Regular"]

    OUT.mkdir(parents=True, exist_ok=True)
    dst = OUT / "PondKai-Regular.woff2"
    font.save(dst)
    shutil.copy(ofl, OUT / "OFL.txt")
    (OUT / "README.md").write_text(
        "# Pond Kai\n\n"
        "由 [LXGW WenKai 霞鹜文楷](https://github.com/lxgw/LxgwWenKai) Regular 子集化并改名而来，"
        "以 SIL Open Font License 1.1 授权，许可证见 `OFL.txt`。\n\n"
        "改名原因：原字体声明了保留字体名称（LXGW、霞鹜），修改版不沿用原名。\n\n"
        "生成方式：`python tools/subset_font.py LXGWWenKai-Regular.ttf OFL.txt`\n",
        encoding="utf-8",
    )
    print(f"{len(chars)} 个字符 -> {dst.relative_to(ROOT)}（{dst.stat().st_size // 1024} KB）")


if __name__ == "__main__":
    main()
