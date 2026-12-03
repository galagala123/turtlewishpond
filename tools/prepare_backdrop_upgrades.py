"""Compress versioned backdrop paintings without rebuilding unrelated scene assets."""
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent

for theme in ("garden", "fountain", "tropical"):
    source = ROOT / "assets/source/themes" / theme / "background-v2.png"
    output = ROOT / "assets/generated/themes" / theme
    image = Image.open(source).convert("RGB")
    image.thumbnail((2560, 1280), Image.LANCZOS)
    target = output / "background-v2.jpg"
    image.save(target, quality=90, optimize=True, progressive=True)
    meta_path = output / "meta.json"
    meta = json.loads(meta_path.read_text())
    meta["background"] = {"file": target.name, "aspect": image.width / image.height}
    meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False) + "\n")
    print(f"{theme}: {image.width}x{image.height}, {target.stat().st_size // 1024} KB")
