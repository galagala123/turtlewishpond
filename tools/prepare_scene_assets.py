"""处理各主题的生图素材：assets/source/themes/<主题>/ -> assets/generated/themes/<主题>/。

每个主题文件夹里的文件按"用途"命名（见下方 TRANSPARENT / OPAQUE），布局代码对所有主题通用。
某个主题缺哪张图，游戏里就用 garden 主题的同名图代替，所以新主题可以一张一张补。

透明素材（远景以外的物件）：
1. 内部 alpha 接近 255 的统一拉到 255，去掉生图工具留下的轻微半透明；
2. 裁到内容外接框；
3. 透明像素的 RGB 用最近的不透明像素颜色填充（"出血"）。原图透明区域里残留着黄、红色，
   不处理的话贴图缩小采样时会在边缘渗出彩色描边；
4. 限制最长边，输出带透明通道的 WebP。

不透明素材（远景、T- 贴图）：缩放后输出 JPEG，体积小很多。

涟漪（ripple）单独处理：去掉大片光晕，只保留几圈亮线，见 process_ripple。

每个主题生成一份 meta.json，记录每张图的宽高比；栏杆额外记录左侧望柱占整段的宽度比例，
程序用它在栏杆最右端补一根望柱。原图不做任何修改。

用法：python tools/prepare_scene_assets.py [主题 ...]   不带参数时处理全部主题
依赖：pillow numpy scipy
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
SRC_ROOT = ROOT / "assets/source/themes"
OUT_ROOT = ROOT / "assets/generated/themes"

# 文件名 -> 最长边上限
TRANSPARENT = {
    "centerpiece": 1280,
    "railing": 1280,
    "tree": 1024,
    "tall_plant": 1024,
    "bush": 1024,
    "ground_light": 768,
    "hanging_light": 512,
    "water_flower": 768,
    "floating_leaf": 768,
}
OPAQUE = {
    "background": 2048,
    "T-paving": 1024,
    "T-stone": 1024,
    "T-grass": 1024,
    "T-water": 1024,
    "T-caustics": 1024,
}
RIPPLE = "ripple"


def process_transparent(src: Path, out: Path, name: str, max_side: int) -> dict:
    img = np.array(Image.open(src).convert("RGBA")).astype(np.float32)
    a = img[:, :, 3]
    # 240 以上视为完全不透明，8 以下视为完全透明，中间线性拉伸保留柔边
    a = np.clip((a - 8) / (240 - 8), 0, 1) * 255
    img[:, :, 3] = a

    ys, xs = np.where(a > 0)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    img = img[y0:y1, x0:x1]
    a = img[:, :, 3]

    # 出血：透明像素取最近不透明像素的颜色
    solid = a >= 128
    _, (iy, ix) = ndimage.distance_transform_edt(~solid, return_indices=True)
    rgb = img[:, :, :3]
    bleed = rgb[iy, ix]
    rgb[~solid] = bleed[~solid]
    img[:, :, :3] = rgb

    im = Image.fromarray(img.clip(0, 255).astype(np.uint8), "RGBA")
    im.thumbnail((max_side, max_side), Image.LANCZOS)
    # WebP 支持透明通道，体积约为 PNG 的五分之一
    im.save(out / f"{name}.webp", quality=88, method=6)
    meta = {"file": f"{name}.webp", "aspect": im.width / im.height}

    if name == "railing":
        # 望柱比栏板高：每列最上面一个实心像素的行号，比中位数明显靠上的列就是望柱；
        # 取从左边开始连续的那一段
        solid_cols = a > 128
        has = solid_cols.any(axis=0)
        top = np.where(has, solid_cols.argmax(axis=0), a.shape[0])
        median = np.median(top[has])
        tall = np.where(top < median - 0.06 * a.shape[0])[0]
        # 取从左边起第一段连续的"高"列（左缘可能有几列底座斜边不算高，直接跳过）
        end = tall[0] if len(tall) else 0
        for c in tall:
            if c > end + 2:
                break
            end = c
        meta["postRatio"] = float((end + 1) / a.shape[1]) if len(tall) else 0.0
    return meta


def process_ripple(src: Path, out: Path, size: int = 512) -> dict:
    """涟漪原图是一团光晕上叠着几圈亮线。只保留亮线：亮度减去大半径模糊后的低频部分，
    结果作为透明度，颜色统一为浅青白，程序用加色混合叠到水面上。"""
    img = np.array(Image.open(src).convert("RGBA")).astype(np.float32)
    lum = (img[:, :, :3] @ np.array([0.3, 0.55, 0.15])) * (img[:, :, 3] / 255)
    rings = np.clip(lum - ndimage.gaussian_filter(lum, 18), 0, None)
    rings = np.clip(rings / np.percentile(rings, 99.7), 0, 1)
    # 裁成以圆心为中心的正方形
    h, w = rings.shape
    side = min(h, w)
    y0, x0 = (h - side) // 2, (w - side) // 2
    rings = rings[y0 : y0 + side, x0 : x0 + side]
    px = np.zeros((side, side, 4), np.uint8)
    px[:, :, 0], px[:, :, 1], px[:, :, 2] = 225, 250, 255
    px[:, :, 3] = (rings * 255).astype(np.uint8)
    Image.fromarray(px, "RGBA").resize((size, size), Image.LANCZOS).save(out / f"{RIPPLE}.webp", quality=90, method=6)
    return {"file": f"{RIPPLE}.webp", "aspect": 1.0}


def process_opaque(src: Path, out: Path, name: str, max_side: int) -> dict:
    img = Image.open(src).convert("RGB")
    img.thumbnail((max_side, max_side), Image.LANCZOS)
    img.save(out / f"{name}.jpg", quality=86, optimize=True, progressive=True)
    return {"file": f"{name}.jpg", "aspect": img.width / img.height}


def process_theme(theme: str) -> None:
    src_dir = SRC_ROOT / theme
    out = OUT_ROOT / theme
    out.mkdir(parents=True, exist_ok=True)
    for old in out.iterdir():
        old.unlink()
    meta = {}
    for name, size in TRANSPARENT.items():
        if (src_dir / f"{name}.png").exists():
            meta[name] = process_transparent(src_dir / f"{name}.png", out, name, size)
    for name, size in OPAQUE.items():
        upgraded = src_dir / "background-v2.png"
        if name == "background" and upgraded.exists():
            meta[name] = process_opaque(upgraded, out, "background-v2", 2560)
        elif (src_dir / f"{name}.png").exists():
            meta[name] = process_opaque(src_dir / f"{name}.png", out, name, size)
    if (src_dir / f"{RIPPLE}.png").exists():
        meta[RIPPLE] = process_ripple(src_dir / f"{RIPPLE}.png", out)
    (out / "meta.json").write_text(json.dumps(meta, indent=2, ensure_ascii=False) + "\n")
    total = sum(p.stat().st_size for p in out.iterdir())
    missing = [n for n in [*TRANSPARENT, *OPAQUE, RIPPLE] if n not in meta]
    note = f"，缺 {len(missing)} 张（用 garden 代替）：{', '.join(missing)}" if missing and theme != "garden" else ""
    print(f"{theme}: {len(meta)} 张，{total // 1024} KB{note}")


def main() -> None:
    themes = sys.argv[1:] or sorted(p.name for p in SRC_ROOT.iterdir() if p.is_dir())
    for t in themes:
        process_theme(t)


if __name__ == "__main__":
    main()
