"""bake_town.py で焼いた区画を、ブラウザーで読む小さな絵にまとめる。

使い方: python scripts/pack_town.py bake_town の出力のフォルダー app/light   （numpy・scipy・pillow が要る）

a_c.webp (768 × 768、灰色) は、256 画素の絵を 3 × 3 に並べたもの。
  空 1.9 m・空 7 m・空 18 m / 空 いちばん上・照り返し 1.9 m・照り返し 7 m / 日なた 1.9 m・日なた いちばん上・床の高さ（1 = 0.1 m）
照り返しは、暗い所を細かく残すため平方根にする。並べ方は app/bake.js と合わせる。
"""

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter

SOURCE, OUT = Path(sys.argv[1]), Path(sys.argv[2])
SIZE, PAD = 256, 24
tiles = {tuple(map(int, p.stem.split("_"))): {k: v.astype(np.float32) for k, v in np.load(p).items()} for p in SOURCE.glob("*.npz")}


def around(a, c, name, layer):
    """隣の区画の縁まで付けた絵。隣が無ければ、縁の値を延ばす。"""
    get = lambda t: t[name] if layer is None else t[name][layer]  # noqa: E731
    wide = np.pad(get(tiles[a, c]), PAD, mode="edge")
    for i in (-1, 0, 1):
        for k in (-1, 0, 1):
            if (i, k) == (0, 0) or (a + i, c + k) not in tiles:
                continue
            rows, cols = ({-1: slice(0, PAD), 0: slice(PAD, PAD + SIZE), 1: slice(PAD + SIZE, None)}[n] for n in (k, i))
            theirs = ({-1: slice(SIZE - PAD, None), 0: slice(None), 1: slice(0, PAD)}[n] for n in (k, i))
            wide[rows, cols] = get(tiles[a + i, c + k])[tuple(theirs)]
    return wide


def plane(a, c, name, layer, inside):
    grid = around(a, c, name, layer)
    if inside is not None:  # 建物の中の点は、いちばん近い外の点の値にする
        shut = around(a, c, "inside", inside) > 0.35
        if shut.any() and not shut.all():
            grid = grid[tuple(distance_transform_edt(shut, return_distances=False, return_indices=True))]
    return np.clip(gaussian_filter(grid, 0.6), 0, 1)[PAD:-PAD, PAD:-PAD]


OUT.mkdir(parents=True, exist_ok=True)
for a, c in sorted(tiles):
    parts = [plane(a, c, "sky", 0, 0), plane(a, c, "sky", 1, 1), plane(a, c, "sky", 2, 2), plane(a, c, "sky", 3, None)]
    parts += [np.sqrt(plane(a, c, "bounce", 0, 0)), np.sqrt(plane(a, c, "bounce", 1, 3))]
    parts += [plane(a, c, "sun", 0, 0), plane(a, c, "sun", 1, None), np.clip(tiles[a, c]["deck"] / 25.5, 0, 1)]
    sheet = np.block([parts[i : i + 3] for i in (0, 3, 6)])
    Image.fromarray(np.round(sheet * 255).astype(np.uint8)).save(OUT / f"{a}_{c}.webp", quality=80, method=6)
(OUT / "tiles.json").write_text(json.dumps([f"{a}_{c}" for a, c in sorted(tiles)], separators=(",", ":")))
print(len(tiles), "tiles", sum(p.stat().st_size for p in OUT.glob("*.webp")) // 1024, "KB")
