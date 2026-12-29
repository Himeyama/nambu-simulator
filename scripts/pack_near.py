"""bake_near.py で焼いた区画を、ブラウザーで読む小さな絵にまとめる。

使い方: python scripts/pack_near.py bake_near の出力のフォルダー app/near   （numpy・scipy・pillow が要る）

a_c.webp (1024 × 2560、灰色) は、上から順に
  低い所 1024 × 1024   地面と、壁の足元
  高い所 1024 × 1024   地面から 6 m の壁。建物の中は屋上、高架の下は高架の裏の値
  高架の下 512 × 512    空の見え方（左）と、高架の下か（右）
並べ方は app/bake.js・app/near-worker.js と合わせる。
"""

import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation, distance_transform_edt, gaussian_filter

SOURCE, OUT = Path(sys.argv[1]), Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)


def spread(grid, shut):
    """shut の点を、いちばん近い、そうでない点の値にする。"""
    if not shut.any():
        return grid
    if shut.all():
        return np.full_like(grid, 255)
    return grid[tuple(distance_transform_edt(shut, return_distances=False, return_indices=True))]


def double(grid):
    return np.repeat(np.repeat(grid, 2, 0), 2, 1)


def pack(path):
    d = {k: v if v.dtype == bool else v.astype(np.float32) for k, v in np.load(path).items()}
    # 真っ黒な点は、薄い板や閉じていない形の中にある
    low = gaussian_filter(spread(d["low"], d["shut"][0] | (d["low"] < 12)), 0.7)
    deck, house = double(d["deck"]), double(d["house"])
    high = spread(d["high"], d["shut"][1] | (d["high"] < 12) | deck)
    under = spread(d["under"], ~d["deck"] | (d["under"] < 12))
    roof = spread(d["roof"], ~d["house"] | (d["roof"] < 12))
    high = np.where(deck, double(gaussian_filter(under, 0.6)), np.where(house, double(roof), high))
    high = gaussian_filter(high, 0.7)
    sky = gaussian_filter(np.where(d["deck"], spread(d["sky"], ~d["deck"] | (d["sky"] < 2)), 255), 0.8)
    last = np.hstack([sky, binary_dilation(d["deck"]) * 255.0])
    sheet = np.vstack([low, high, last])
    Image.fromarray(np.round(np.clip(sheet, 0, 255)).astype(np.uint8)).save(OUT / path.with_suffix(".webp").name, quality=72, method=6)
    return path.stem


if __name__ == "__main__":
    with ProcessPoolExecutor(6) as pool:
        names = list(pool.map(pack, sorted(SOURCE.glob("*.npz"))))
    (OUT / "tiles.json").write_text(json.dumps(names, separators=(",", ":")))
    print(len(names), "tiles", sum(p.stat().st_size for p in OUT.glob("*.webp")) // 1024, "KB")
