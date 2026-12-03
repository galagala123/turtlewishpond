"""从图标主图生成网站图标：assets/source/icon/icon_master.png -> public/。

主图是满铺池水青绿底的方形头像，整张缩小即可；裁得更紧会丢掉外圈青绿底，
标签栏上反而认不出轮廓。

输出：
- favicon.ico：16 / 32 / 48，浏览器标签页，圆形
- icon-192.png：Android Chrome 高清图标，圆形
- apple-touch-icon.png：180，iOS 主屏；iOS 会把透明区域填黑并自己切圆角，所以保留方形不透明底

用法：python tools/make_favicon.py
依赖：pillow
"""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets/source/icon/icon_master.png"
OUT = ROOT / "public"
SIZE = 1024


def main() -> None:
    square = Image.open(SRC).convert("RGB").resize((SIZE, SIZE), Image.LANCZOS)

    round_icon = square.convert("RGBA")
    mask = Image.new("L", (SIZE, SIZE), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, SIZE - 1, SIZE - 1), fill=255)
    round_icon.putalpha(mask)

    round_icon.save(OUT / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    round_icon.resize((192, 192), Image.LANCZOS).save(OUT / "icon-192.png", optimize=True)
    square.resize((180, 180), Image.LANCZOS).save(OUT / "apple-touch-icon.png", optimize=True)
    print("已生成 public/favicon.ico、icon-192.png、apple-touch-icon.png")


if __name__ == "__main__":
    main()
