"""samples/street が使う Poly Haven (CC0) の材質写真を、Blender でレンダリングするために取る。

使い方: python -I scripts/fetch_street_photos.py 出力のフォルダー
samples/street/assets.js の loadMaterials と同じ素材・同じ解像度。
"""

import sys
import urllib.request
from pathlib import Path

BASE = "https://dl.polyhaven.org/file/ph-assets/Textures/jpg"
SETS = {
    "asphalt_02": "2k", "white_stucco": "1k", "beige_wall_002": "2k", "exterior_wall_cladding_03": "1k",
    "rectangular_facade_tiles": "2k", "concrete_wall_008": "1k", "corrugated_iron_02": "1k", "granular_concrete": "1k",
    "grey_roof_tiles_02": "1k", "painted_metal_shutter": "1k", "concrete_floor_worn_001": "2k", "gravel_concrete_03": "1k",
}
out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
for name, res in SETS.items():
    for kind in ("diff", "nor_gl", "arm"):
        dest = out / f"{name}_{kind}.jpg"
        if dest.exists():
            continue
        with urllib.request.urlopen(f"{BASE}/{res}/{name}/{name}_{kind}_{res}.jpg", timeout=60) as r:
            dest.write_bytes(r.read())
        print(dest.name, dest.stat().st_size, flush=True)
