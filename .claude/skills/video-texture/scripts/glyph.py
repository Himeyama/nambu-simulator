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


def unit(v: np.ndarray) -> np.ndarray:
    return v / max(float(np.linalg.norm(v)), 1e-9)


def bezier(P: np.ndarray, t: np.ndarray) -> np.ndarray:
    t = t[:, None]
    return (1 - t) ** 3 * P[0] + 3 * t * (1 - t) ** 2 * P[1] + 3 * t**2 * (1 - t) * P[2] + t**3 * P[3]


def curve(pts: np.ndarray, t0: np.ndarray, t1: np.ndarray, tol: float) -> list[np.ndarray]:
    """両端の接線を決めた3次 Bezier を当てはめる(Schneider)。合わなければ分けて、接線をそろえてつなぐ。"""
    a, b = pts[0], pts[-1]
    chord = np.linalg.norm(b - a)
    if len(pts) < 4:
        return [b[None]]
    step = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    t = step / step[-1]
    A = np.stack([3 * t * (1 - t) ** 2, 3 * t**2 * (1 - t)], 1)[:, :, None] * np.array([t0, t1])
    rest = pts - bezier(np.array([a, a, b, b]), t)
    alpha = np.linalg.lstsq(np.einsum("nik,njk->ij", A, A), np.einsum("nik,nk->i", A, rest), rcond=None)[0]
    if not all(0 < x < step[-1] for x in alpha):
        alpha = np.array([chord / 3, chord / 3])
    fitted = bezier(np.array([a, a + alpha[0] * t0, b + alpha[1] * t1, b]), t)
    error = np.linalg.norm(fitted - pts, axis=1)
    if error.max() <= tol or len(pts) < 8:
        n = max(2, int(step[-1] / 2))
        return [bezier(np.array([a, a + alpha[0] * t0, b + alpha[1] * t1, b]), np.linspace(0, 1, n)[1:])]
    k = int(np.clip(error.argmax(), 3, len(pts) - 4))
    mid = unit(pts[k + 3] - pts[k - 3])
    return curve(pts[: k + 1], t0, -mid, tol) + curve(pts[k:], mid, t1, tol)


def smooth(contour: np.ndarray, tol: float) -> np.ndarray:
    """輪郭を、直線の部分は真っすぐに、曲がる部分は滑らかな曲線にする。角は残す。"""
    closed = np.vstack([contour, contour[:1]]).astype(float)
    step = np.r_[0, np.cumsum(np.linalg.norm(np.diff(closed, axis=0), axis=1))]
    n = max(16, int(step[-1]))
    at = np.linspace(0, step[-1], n, endpoint=False)
    p = np.stack([np.interp(at, step, closed[:, i]) for i in (0, 1)], 1)
    # 急な曲がりは無いものとみなし、許容差の2倍の幅でならす(利用者の指示)
    sigma = max(2.0, tol * 2)
    half = int(sigma * 3)
    g = np.exp(-0.5 * (np.arange(-half, half + 1) / sigma) ** 2)
    p = np.stack([np.convolve(np.pad(p[:, i], half, mode="wrap"), g / g.sum(), "valid") for i in (0, 1)], 1)

    # 角: 前後の向きが大きく変わる所
    k = int(max(6, tol * 4))
    before, after = p - np.roll(p, k, 0), np.roll(p, -k, 0) - p
    cos = (before * after).sum(1) / np.maximum(np.linalg.norm(before, axis=1) * np.linalg.norm(after, axis=1), 1e-9)
    turn = np.arccos(np.clip(cos, -1, 1))
    corners = []
    for i in np.argsort(-turn):
        if turn[i] < np.radians(40):
            break
        if all(min(abs(i - j), n - abs(i - j)) > k for j in corners):
            corners.append(int(i))
    # 直線の区間: 前後 w の弦から外れない点が長く続く所。両端を区切りにする
    w = int(max(10, tol * 6))
    flat = np.ones(n, bool)
    a, b = np.roll(p, w, 0), np.roll(p, -w, 0)
    d = b - a
    length = np.maximum(np.linalg.norm(d, axis=1), 1e-9)
    for o in range(-w, w + 1, 2):
        q = np.roll(p, -o, 0) - a
        flat &= np.abs(d[:, 0] * q[:, 1] - d[:, 1] * q[:, 0]) / length < tol * 0.6
    lines = []
    doubled = np.r_[flat, flat]
    i = int(np.argmin(flat))
    end = i + n
    while i < end:
        if not doubled[i]:
            i += 1
            continue
        j = i
        while j < end and doubled[j]:
            j += 1
        if j - i > w * 2:
            lines.append((i % n, (j - 1) % n))
        i = j

    inside = lambda i, s, e: 0 < (i - s) % n < (e - s) % n
    cuts = {c for c in corners if not any(inside(c, s, e) for s, e in lines)}
    for s, e in lines:
        for end_ in (s, e):
            near = [c for c in cuts if min(abs(c - end_), n - abs(c - end_)) <= w]
            if not near:
                cuts.add(end_)
    cuts = sorted(cuts)
    if len(cuts) < 2:  # 丸など。4つに分けて曲線にする
        cuts = [0, n // 4, n // 2, 3 * n // 4]

    def tangent(i: int, sign: int) -> np.ndarray:
        sharp = any(min(abs(i - c), n - abs(i - c)) <= 2 for c in corners)
        r = 8
        return unit(p[(i + sign * r) % n] - p[i]) if sharp else sign * unit(p[(i + r) % n] - p[(i - r) % n])

    out = []
    for s, e in zip(cuts, cuts[1:] + cuts[:1]):
        seg = p[np.arange(s, s + (e - s) % n + 1) % n]
        d = seg[-1] - seg[0]
        off = np.abs(d[0] * (seg[:, 1] - seg[0, 1]) - d[1] * (seg[:, 0] - seg[0, 0])) / max(float(np.linalg.norm(d)), 1e-9)
        if off.max() <= tol:
            out.append(seg[-1][None])
        else:
            out += curve(seg, tangent(s, 1), tangent(e, -1), tol)
    q = np.vstack(out)
    # ほぼ水平・垂直の直線はそろえる
    for i in range(len(q)):
        d = q[i] - q[i - 1]
        if np.linalg.norm(d) > w * 2:
            for axis in (0, 1):
                if abs(d[axis]) < abs(d[1 - axis]) * 0.035:
                    q[i, axis] = q[i - 1, axis] = (q[i, axis] + q[i - 1, axis]) / 2
    return q


def straighten_spec(src: Path, out: Path, tol: float | None) -> None:
    """spec の path 要素すべての輪郭を整える。"""
    spec = json.loads(src.read_text("utf-8"))
    for e in spec["elements"]:
        if e["type"] != "path":
            continue
        rings = []
        for ring in e["rings"]:
            c = np.array(ring, float)
            if len(c) < 3:
                continue
            size = float(np.ptp(c, axis=0).min())
            t = tol or float(np.clip(size * 0.02, 1.5, 7.0))
            rings.append(np.round(smooth(c, t), 1).tolist())
        e["rings"] = rings
    out.write_text(json.dumps(spec, ensure_ascii=False, indent=1), encoding="utf-8")


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("image", type=Path, help="写し取る画像。--spec のときは元の spec.json")
    p.add_argument("out", type=Path, help="path 要素を書き出す JSON")
    p.add_argument("--box", type=int, nargs=4, help="字を囲む箱(原寸画素)。周りは地の色にする")
    p.add_argument("--spec", action="store_true", help="画像ではなく spec を読み、path の輪郭を整えて out に書く")
    p.add_argument("--tol", type=float, help="直線と曲線を当てはめる許容差(画素)。省くと字の大きさから決める")
    p.add_argument("--min-area", type=float, default=40)
    p.add_argument("--preview", type=Path, help="取れた形を白黒で保存する")
    a = p.parse_args()
    if a.spec:
        straighten_spec(a.image, a.out, a.tol)
        return
    if not a.box:
        p.error("--box が要ります")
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
        q = c[:, 0] / up + [x0, y0]
        tol = a.tol or float(np.clip(np.ptp(q, axis=0).min() * 0.02, 1.5, 7.0))
        rings.append(np.round(smooth(q, tol), 1).tolist())
    a.out.write_text(json.dumps({"type": "path", "rings": rings}), encoding="utf-8")
    if a.preview:
        cv2.imencode(".png", mask)[1].tofile(a.preview)
    print(f"{len(rings)} rings -> {a.out}")


if __name__ == "__main__":
    main()
