"""切分小金龟序列帧草稿。

原图帧位置不规则，不能按固定网格切。做法：
1. 用 alpha 通道阈值得到前景掩码（原图边缘有大量低 alpha 噪点，需过滤）；
2. 连通区域检测，得到每个角色的外接框，丢弃面积过小的碎片（如画在帧间的飞行硬币）；
3. 按中心 y 聚类成行，行内按 x 排序；
4. 每帧以脚底中心为锚点，放到统一尺寸的画布上，输出 PNG 和 frames.json。

原图不做任何修改。

用法：python tools/slice_sprites.py
依赖：pillow numpy scipy
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets/reference/turtle_spritesheet_draft.png"
OUT = ROOT / "assets/generated/turtle"

# 行顺序与每行帧数，见 CLAUDE.md
ROWS = [("idle", 6), ("walk", 8), ("toss", 7), ("wish", 5), ("sit", 5)]

ALPHA_SOLID = 128  # 判定为角色主体的阈值
ALPHA_KEEP = 48  # 输出时保留的最低 alpha，低于此值视为噪点清零
MIN_AREA = 4000  # 小于此面积的连通区域视为碎片
PAD = 6


def main() -> None:
    img = np.array(Image.open(SRC).convert("RGBA"))
    alpha = img[:, :, 3]

    solid = alpha >= ALPHA_SOLID
    # 闭运算把角色身上的细缝连起来，避免一只龟被切成两块
    solid = ndimage.binary_closing(solid, structure=np.ones((5, 5)), iterations=2)
    labels, n = ndimage.label(solid)
    objs = ndimage.find_objects(labels)

    comps = []
    for i, sl in enumerate(objs, start=1):
        area = int((labels[sl] == i).sum())
        if area < MIN_AREA:
            continue
        ys, xs = sl
        comps.append({"id": i, "x0": xs.start, "x1": xs.stop, "y0": ys.start, "y1": ys.stop, "area": area})

    # 按行聚类：中心 y 相差小于平均帧高一半视为同一行
    comps.sort(key=lambda c: (c["y0"] + c["y1"]) / 2)
    avg_h = np.mean([c["y1"] - c["y0"] for c in comps])
    rows: list[list[dict]] = []
    for c in comps:
        cy = (c["y0"] + c["y1"]) / 2
        if rows and abs(cy - np.mean([(r["y0"] + r["y1"]) / 2 for r in rows[-1]])) < avg_h / 2:
            rows[-1].append(c)
        else:
            rows.append([c])

    counts = [len(r) for r in rows]
    expected = [n for _, n in ROWS]
    if counts != expected:
        raise SystemExit(f"检测到的行帧数 {counts} 与预期 {expected} 不符，请调整阈值")

    # 每个连通区域只保留自身像素（膨胀一圈以保留柔边），避免相邻帧的噪点混入
    frames = []
    for (name, _), row in zip(ROWS, rows):
        row.sort(key=lambda c: c["x0"])
        for idx, c in enumerate(row):
            x0, x1 = max(c["x0"] - PAD, 0), min(c["x1"] + PAD, img.shape[1])
            y0, y1 = max(c["y0"] - PAD, 0), min(c["y1"] + PAD, img.shape[0])
            own = ndimage.binary_dilation(labels[y0:y1, x0:x1] == c["id"], iterations=PAD)
            crop = img[y0:y1, x0:x1].copy()
            a = crop[:, :, 3]
            a[(~own) | (a < ALPHA_KEEP)] = 0
            # 脚底中心：最底部若干行实心像素的 x 中点
            mask = a >= ALPHA_SOLID
            ys = np.where(mask.any(axis=1))[0]
            bottom = ys.max()
            band = mask[max(bottom - 12, 0) : bottom + 1]
            fx = float(np.where(band.any(axis=0))[0].mean())
            frames.append({"anim": name, "index": idx, "crop": crop, "foot": (fx, float(bottom))})

    # 统一画布：锚点放在画布底部中心
    left = max(f["foot"][0] for f in frames)
    right = max(f["crop"].shape[1] - f["foot"][0] for f in frames)
    top = max(f["foot"][1] for f in frames)
    below = max(f["crop"].shape[0] - f["foot"][1] for f in frames)
    half_w = int(np.ceil(max(left, right))) + 2
    anchor_y = int(np.ceil(top)) + 2
    cw, ch = half_w * 2, anchor_y + int(np.ceil(below)) + 2
    anchor = (half_w, anchor_y)

    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.png"):
        old.unlink()
    meta = {"source": str(SRC.relative_to(ROOT)), "frameSize": [cw, ch], "anchor": list(anchor), "animations": {}}
    for f in frames:
        canvas = np.zeros((ch, cw, 4), dtype=np.uint8)
        ox = int(round(anchor[0] - f["foot"][0]))
        oy = int(round(anchor[1] - f["foot"][1]))
        h, w = f["crop"].shape[:2]
        canvas[oy : oy + h, ox : ox + w] = f["crop"]
        fname = f"C-01_{f['anim']}_{f['index'] + 1:02d}.png"
        Image.fromarray(canvas).save(OUT / fname, optimize=True)
        meta["animations"].setdefault(f["anim"], []).append(fname)

    (OUT / "frames.json").write_text(json.dumps(meta, indent=2, ensure_ascii=False) + "\n")
    print(f"输出 {len(frames)} 帧，画布 {cw}x{ch}，锚点 {anchor} -> {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
