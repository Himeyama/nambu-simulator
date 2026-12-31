# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "opencv-python-headless"]
# ///
"""独自書体の字やマークの輪郭を写し取り、trace の spec に入れる path 要素を書き出す。

明らかな独自書体だけに使う。普通の書体は text 要素とフォントで描く。
"""

import argparse
import json
from pathlib import Path

import cv2
import numpy as np


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("image", type=Path)
    p.add_argument("out", type=Path, help="path 要素を書き出す JSON")
    p.add_argument("--box", type=int, nargs=4, required=True, help="字を囲む箱(原寸画素)。周りは地の色にする")
    p.add_argument("--epsilon", type=float, default=1.2, help="輪郭を間引く許容差(画素)")
    p.add_argument("--min-area", type=float, default=40)
    p.add_argument("--preview", type=Path, help="取れた形を白黒で保存する")
    a = p.parse_args()
    img = cv2.imdecode(np.fromfile(a.image, np.uint8), cv2.IMREAD_COLOR)
    x0, y0, x1, y1 = a.box
    part = img[y0:y1, x0:x1].astype(np.float32)
    ground = np.median(np.concatenate([part[0], part[-1], part[:, 0], part[:, -1]]), axis=0)
    dist = np.linalg.norm(part - ground, axis=2)
    dist = np.uint8(dist * 255 / max(float(dist.max()), 1))
    up = 3  # 拡大してから二値化すると、輪郭が画素より細かくなる
    big = cv2.GaussianBlur(cv2.resize(dist, None, fx=up, fy=up, interpolation=cv2.INTER_CUBIC), (0, 0), 1.5)
    mask = cv2.threshold(big, 0, 255, cv2.THRESH_BINARY | cv2.THRESH_OTSU)[1]
    found = cv2.findContours(mask, cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)[0]
    rings = []
    for c in found:
        if cv2.contourArea(c) < a.min_area * up * up:
            continue
        q = cv2.approxPolyDP(c, a.epsilon * up, True)[:, 0] / up + [x0, y0]
        rings.append([[round(float(x), 1), round(float(y), 1)] for x, y in q])
    a.out.write_text(json.dumps({"type": "path", "rings": rings}), encoding="utf-8")
    if a.preview:
        cv2.imencode(".png", mask)[1].tofile(a.preview)
    print(f"{len(rings)} rings -> {a.out}")


if __name__ == "__main__":
    main()
