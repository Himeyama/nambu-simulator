"""東海道新幹線の N700S のモデルを、形の数式と写真で測った値から作る。

使い方: blender -b --factory-startup -P scripts/build_n700s.py -- e233-nambu-6cars.glb n700s.glb

1つ目の引数は、道具を借りる build_e235.py が求めるもので、形には使わない。
出すのは4両だけ。Car1 = 先頭車（前照灯）、Car2 = パンタグラフのある中間車、Car3 = ない中間車、Car6 = 最後尾（尾灯）。どれも運転台・進む向きは +z で、原点は、25 m ごとに並べるときの真ん中。
公表値: 先頭車 27.35 m、中間車 25 m、幅 3.36 m、高さ 3.6 m（先頭車 3.5 m）、鼻の長さ 10.7 m、軸距 2.5 m、車輪の直径 0.86 m。
写真（Commons の N700S J1 leaving Shinagawa (20230801164859) banner、N700S J39 leaving Shinagawa (20230802060836)、JRC N700S series J1）で測った値: 窓・扉・帯・運転台の窓・前照灯の位置。台車の中心の間隔 17.5 m は推定。
会社の標章と車両の名前の文字は入れない。
"""

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_e235 import OUT, Shape, linear, save  # noqa: E402

HALF, FRONT = 12.5, 14.85  # 中間車の長さの半分、先頭車の鼻の先の z
EDGE = 0.95  # 白い車体と、灰色の裾の境目の高さ
TRUCKS = (8.75, -8.75)
PITCH = 1.03  # 窓の間隔
GAUGE = 0.7175
LOOKS = {  # 色、金属らしさ、粗さ
    "n700_white": ("#f1f2f0", 0, 0.22), "n700_roof": ("#d3cbc0", 0, 0.5), "n700_skirt": ("#8b8f92", 0.1, 0.42), "n700_blue": ("#17387f", 0, 0.25),
    "n700_seam": ("#8f9495", 0, 0.5), "n700_glass": ("#10181c", 0, 0.05), "n700_frame": ("#1b1f22", 0, 0.35), "n700_case": ("#b9c0c4", 0.2, 0.15),
    "n700_bellows": ("#cfcabd", 0, 0.6), "n700_under": ("#26292b", 0, 0.8), "n700_truck": ("#55585a", 0.3, 0.6), "n700_wheel": ("#6d6f70", 0.7, 0.4), "n700_panto": ("#8c9294", 0.5, 0.45),
}
GLOWS = {"n700_head": ("#fff3da", 5.0), "n700_tail": ("#ff1c12", 2.5)}

# ---------- 断面 ----------
# 鼻の先からの距離 (m) ごとの、[幅の半分, 肩の高さ, 中央の高さ, 中央のふくらみの幅の半分, いちばん張り出す高さ, 下の端, 裾の絞り, 丸みの強さ]
NOSE = np.array([
    (0.0, 0.0, 1.12, 1.12, 0.9, 1.10, 1.08, 0.3, 2.2),
    (0.06, 0.60, 1.28, 1.30, 0.9, 1.10, 0.66, 0.3, 2.3),
    (0.25, 1.02, 1.42, 1.47, 0.9, 1.11, 0.48, 0.28, 2.5),
    (0.6, 1.25, 1.55, 1.65, 0.92, 1.13, 0.38, 0.26, 2.7),
    (1.1, 1.375, 1.68, 1.84, 0.95, 1.18, 0.34, 0.23, 2.8),
    (2.0, 1.48, 1.86, 2.04, 1.0, 1.27, 0.31, 0.2, 2.9),
    (3.0, 1.55, 2.02, 2.21, 1.08, 1.37, 0.29, 0.15, 2.9),
    (4.0, 1.60, 2.17, 2.42, 1.2, 1.46, 0.28, 0.12, 2.9),
    (4.8, 1.625, 2.31, 2.73, 1.28, 1.52, 0.28, 0.11, 2.9),
    (5.5, 1.645, 2.47, 2.97, 1.34, 1.57, 0.28, 0.1, 2.9),
    (6.3, 1.66, 2.68, 3.13, 1.4, 1.62, 0.28, 0.1, 3.0),
    (7.3, 1.672, 2.95, 3.26, 1.46, 1.66, 0.28, 0.1, 3.2),
    (8.4, 1.68, 3.2, 3.38, 1.52, 1.69, 0.28, 0.1, 3.5),
    (9.5, 1.68, 3.38, 3.46, 1.58, 1.7, 0.28, 0.1, 3.8),
    (10.7, 1.68, 3.5, 3.5, 1.6, 1.7, 0.28, 0.1, 4.0),
])
SLOPES = None


def smooth(at, table):
    """点を通る、行き過ぎない（単調な）曲線で補う。横軸は距離の平方根なので、鼻の先が丸くなる。"""
    global SLOPES
    x = np.sqrt(table[:, 0])
    y = table[:, 1:]
    h = np.diff(x)[:, None]
    d = np.diff(y, axis=0) / h
    if SLOPES is None:
        same = d[:-1] * d[1:] > 0
        w1, w2 = 2 * h[1:] + h[:-1], h[1:] + 2 * h[:-1]
        inner = np.where(same, (w1 + w2) / np.where(same, w1 / np.where(same, d[:-1], 1) + w2 / np.where(same, d[1:], 1), 1), 0)
        SLOPES = np.concatenate([d[:1], inner, np.zeros_like(d[:1])])
    q = np.clip(np.sqrt(np.maximum(np.asarray(at, float), 0)), 0, x[-1])
    i = np.clip(np.searchsorted(x, q, "right") - 1, 0, len(x) - 2)
    t = ((q - x[i]) / (x[i + 1] - x[i]))[..., None]
    k = h[i]
    return (1 + 2 * t) * (1 - t) ** 2 * y[i] + t * (1 - t) ** 2 * k * SLOPES[i] + t * t * (3 - 2 * t) * y[i + 1] + t * t * (t - 1) * k * SLOPES[i + 1]


class Body:
    """1両の車体の面。lead なら先頭車。位置はすべて z で受け取る。"""

    def __init__(self, lead):
        self.lead = lead

    def size(self, z):
        z = np.asarray(z, float)
        if self.lead:
            return np.moveaxis(smooth(FRONT - z, NOSE), -1, 0)
        flat = np.array([1.68, 3.6, 3.6, 1.6, 1.7, 0.28, 0.1, 4.0])
        return np.broadcast_to(flat.reshape(-1, *[1] * z.ndim), (8, *z.shape))

    def top(self, x, z):
        """上の面の、横位置 x での高さ。"""
        w, shoulder, crown, wide, belly, _, _, n = self.size(z)
        u = np.clip(np.abs(x) / np.maximum(w, 1e-6), 0, 1)
        k = np.clip((np.abs(x) / wide - 0.42) / 0.58, 0, 1)
        return belly + (shoulder - belly) * (1 - u**n) ** (1 / n) + (crown - shoulder) * (1 - k * k * (3 - 2 * k))

    def side(self, y, z):
        """側面の、高さ y での横位置。"""
        w, shoulder, _, _, belly, foot, pinch, n = self.size(z)
        up = np.clip((y - belly) / np.maximum(shoulder - belly, 1e-6), 0, 1)
        down = np.clip((belly - y) / np.maximum(belly - foot, 1e-6), 0, 1)
        return np.where(y > belly, w * (1 - up**n) ** (1 / n), w * (1 - pinch * down**3))


def up(p):
    return np.array([0, 1.0, 0]) + 0 * p


def sheet(shape, name, p, n):
    """格子の点 p と法線 n から、面を張る。"""
    rows, cols = p.shape[:2]
    i, j = (g.ravel() for g in np.mgrid[: rows - 1, : cols - 1])
    a, b, c, d = i * cols + j, i * cols + j + 1, (i + 1) * cols + j + 1, (i + 1) * cols + j
    index = np.stack([a, b, c, a, c, d], 1).reshape(-1, 3)
    flat, turned = p.reshape(-1, 3)[index], n.reshape(-1, 3)[index]
    face = np.cross(flat[:, 1] - flat[:, 0], flat[:, 2] - flat[:, 0])
    back = (face * turned.sum(1)).sum(1) < 0
    flat[back], turned[back] = flat[back][:, ::-1], turned[back][:, ::-1]
    real = np.linalg.norm(face, axis=1) > 1e-9
    shape.add(name, flat[real], turned[real])


def hull(shape, body, zs):
    """白い車体・屋根・灰色の裾。1周をひと続きの面として法線を求め、色ごとに切り分ける。"""
    zs = np.asarray(zs, float)
    turns = np.linspace(-np.pi / 2, np.pi / 2, 41 if body.lead else 29)
    w, _, _, _, belly, foot, _, n = body.size(zs)
    x = w[:, None] * np.sign(np.sin(turns)) * np.abs(np.sin(turns)) ** (2 / n[:, None])
    z = np.repeat(zs[:, None], len(turns), 1)
    whole = np.stack([x, body.top(x, z), z], 2)
    line, floor = np.clip(EDGE, foot, belly), foot.copy()  # 色の境目と、裾の下の端
    for t in TRUCKS:  # 台車の所は、裾を切り上げて車輪を見せる
        floor = np.maximum(floor, foot + (0.66 - foot) * np.clip((2.05 - np.abs(zs - t)) / 0.35, 0, 1))
    y = np.concatenate([belly[:, None] + (line - belly)[:, None] * np.linspace(0, 1, 5)[1:], line[:, None] + (floor - line)[:, None] * np.linspace(0, 1, 8)[1:]], 1)
    z = np.repeat(zs[:, None], 11, 1)
    side = np.stack([body.side(y, z), y, z], 2)
    under = side[:, -1:] * np.stack([np.linspace(1, -1, 9)[1:-1], np.ones(7), np.ones(7)], 1)  # 鼻の下をふさぐ面
    ring = np.concatenate([whole, side, under, (side * (-1, 1, 1))[:, ::-1]], 1)
    around = np.roll(ring, -1, 1) - np.roll(ring, 1, 1)
    normal = np.cross(around, np.gradient(ring, axis=0))
    length = np.linalg.norm(normal, axis=2, keepdims=True)
    normal = normal / np.where(length > 1e-14, length, 1)
    top = len(turns) // 2
    normal *= np.sign(normal[-1, top, 1])
    ring, normal = (np.concatenate([v, v[:, :1]], 1) for v in (ring, normal))
    count = len(turns)
    # 屋根のくすみは、客室の上だけ。鼻と運転台の上は白い
    cut = int(np.argmin(np.abs(zs - (FRONT - 7.6)))) if body.lead else 0
    a, b = np.searchsorted(turns, [-0.88, 0.88])
    chin = int(np.searchsorted(-zs, -(TRUCKS[0] + 2.05))) if body.lead else 0
    tip = int(np.argmax(foot < EDGE + 1e-6)) if body.lead else 0  # ここまでは、鼻の先が色の境目より上で閉じる
    end = len(zs)
    for name, r0, r1, c0, c1 in (
        ("n700_white", 0, cut, 0, count - 1), ("n700_white", cut, end, 0, a), ("n700_roof", cut, end, a, b), ("n700_white", cut, end, b, count - 1),
        ("n700_white", 0, end, count - 1, count + 3), ("n700_skirt", 0, end, count + 3, count + 10), ("n700_white", 0, tip, count + 10, count + 18), ("n700_skirt", tip, chin, count + 10, count + 18),
        ("n700_skirt", 0, end, count + 18, count + 25), ("n700_white", 0, end, count + 25, count + 29),
    ):
        if r1 > r0:
            sheet(shape, name, ring[r0 : r1 + 1, c0 : c1 + 1], normal[r0 : r1 + 1, c0 : c1 + 1])
    # 床下。台車の所は高く、ほかは裾の中に収める
    for z0, z1, y in ((zs.min(), TRUCKS[1] - 2, 0.36), (TRUCKS[1] - 2, TRUCKS[1] + 2, 0.98), (TRUCKS[1] + 2, TRUCKS[0] - 2, 0.36), (TRUCKS[0] - 2, TRUCKS[0] + 2, 0.98), (TRUCKS[0] + 2, min(zs.max(), HALF - 0.25), 0.36)):
        run = np.linspace(z0, z1, 9)
        half = np.maximum(body.side(np.full(9, max(y, 0.4)), run) - 0.05, 0)
        shape.grid("n700_under", [np.column_stack([-half, np.full(9, y), run]), np.column_stack([half, np.full(9, y), run])], lambda p: -up(p))
    for t in TRUCKS:
        for z in (t - 2, t + 2):
            shape.quad("n700_under", (-1.5, 0.36, z), (1.5, 0.36, z), (1.5, 0.98, z), (-1.5, 0.98, z))


def ends(shape, body, z, way):
    """車端の板と、外幌の半分。"""
    y = np.concatenate([np.linspace(0.45, 1.7, 6), 1.7 + (body.size(z)[2] - 1.7) * np.sin(np.linspace(0, np.pi / 2, 14))[1:]])
    x = body.side(y, np.full(len(y), z))
    right = np.column_stack([x, y])
    ring = np.concatenate([right, (right * (-1, 1))[::-1][1:]])
    at = lambda k, d: np.column_stack([ring[:, 0] * k, 2 + (ring[:, 1] - 2) * k, np.full(len(ring), z + way * d)])  # noqa: E731
    middle = np.repeat([[0, 2.0, z]], len(ring), 0)
    shape.grid("n700_under", [middle, at(1, 0)], lambda p: np.array([0, 0, way]) + 0 * p)
    shape.grid("n700_bellows", [at(0.985, 0), at(0.985, 0.25)], lambda p: p - np.array([0, 2, z]))


# ---------- 側面の部品 ----------
def patch(shape, body, name, rows, lift):
    """側面に貼る面。rows は [(y, z0, z1)]。"""
    for s in (1, -1):
        cols = max(2, round(max(abs(b - a) for _, a, b in rows) / 0.5))
        y = np.repeat(np.array([r[0] for r in rows], float)[:, None], cols + 1, 1)
        z = np.array([np.linspace(a, b, cols + 1) for _, a, b in rows])
        shape.grid(name, np.stack([s * (body.side(y, z) + lift), y, z], 2), lambda p, s=s: np.array([s, 0, 0.0]) + 0 * p)


def blade(shape, body, name, points, lift):
    """側面の、前後に長い帯。points は [(z, 下の高さ, 上の高さ)]。"""
    z, low, high = np.array(points, float).T
    fine = np.unique(np.concatenate([np.arange(z.min(), z.max(), 0.5), z]))
    order = np.argsort(z)
    low, high = (np.interp(fine, z[order], v[order]) for v in (low, high))
    for s in (1, -1):
        y = low + (high - low) * np.linspace(0, 1, 4)[:, None]
        zz = np.repeat(fine[None], 4, 0)
        shape.grid(name, np.stack([s * (body.side(y, zz) + lift), y, zz], 2), lambda p, s=s: np.array([s, 0, 0.0]) + 0 * p)


def rounded(wide, high, r, sides=5):
    """角の丸い四角の周りの点 (z, y)。"""
    out = []
    for sz, sy, start in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)):
        for t in (start + np.linspace(0, 1, sides)) * np.pi / 2:
            out.append((sz * (wide / 2 - r) + r * np.cos(t), sy * (high / 2 - r) + r * np.sin(t)))
    return np.array(out)


def pane(shape, body, z, y, wide, high, r, steps=1):
    """側面の窓。黒い縁の中にガラスがある。"""
    for name, grow, lift in (("n700_frame", 0.03, 0.005), ("n700_glass", 0, 0.008)):
        ring = rounded(wide + grow, high + grow, r + grow / 2) + (z, y)
        ring = np.concatenate([ring, ring[:1]])
        ring = np.concatenate([np.linspace(a, b, steps, endpoint=False) for a, b in zip(ring, ring[1:])] + [ring[:1]])  # 長い辺も曲面に沿わせる
        rows = [(ring - (z, y)) * k + (z, y) for k in np.linspace(0, 1, steps + 1)]
        for s in (1, -1):
            shape.grid(name, [np.column_stack([s * (body.side(q[:, 1], q[:, 0]) + lift), q[:, 1], q[:, 0]]) for q in rows], lambda p, s=s: np.array([s, 0, 0.0]) + 0 * p)


def door(shape, body, z, wide, window, high=3.05):
    """扉。継ぎ目の線と、縦に長い窓。"""
    low, t = 1.18, 0.012
    rows = np.linspace(low, high, 8)
    for d in (-wide / 2, wide / 2):
        patch(shape, body, "n700_seam", [(y, z + d - t, z + d + t) for y in rows], 0.0055)
    for y in (low, high):
        patch(shape, body, "n700_seam", [(y - t, z - wide / 2, z + wide / 2), (y + t, z - wide / 2, z + wide / 2)], 0.0055)
    pane(shape, body, z, 2.38, *window, 4 if body.lead else 1)


BANDS = (1.72, 1.985), (1.555, 1.65)  # 太い帯と、その下の細い帯


def flanks(shape, body, windows, first, doors, back):
    """窓・扉・帯。windows は窓の数、first はいちばん前の窓の z。"""
    for k in range(windows):
        pane(shape, body, first - k * PITCH, 2.31, 0.47, 0.56, 0.14)
    for z in doors:
        door(shape, body, z, 0.8, (0.36, 0.62, 0.12))
    for z in (first + 0.05, first - (windows - 1) * PITCH - 0.05):  # 行先表示器
        patch(shape, body, "n700_glass", [(y, z - 0.33, z + 0.33) for y in (2.86, 3.0)], 0.006)
    if not body.lead:
        for low, high in BANDS:
            blade(shape, body, "n700_blue", [(back, low, high), (HALF - 0.25, low, high)], 0.004)
        return
    at = lambda d: FRONT - d  # noqa: E731
    # 帯は乗務員室の扉の所で終わり、少し上から始まる別の帯が、運転台の窓の下へ細く伸びる
    (a, b), (c, e) = BANDS
    blade(shape, body, "n700_blue", [(back, a, b), (at(8.95), a, b), (at(8.05), b - 0.02, b)], 0.004)
    blade(shape, body, "n700_blue", [(back, c, e), (at(9.3), c, e), (at(8.35), a + 0.04, a + 0.05)], 0.004)
    blade(shape, body, "n700_blue", [(at(8.85), b + 0.035, b + 0.04), (at(8.0), b - 0.005, b + 0.125), (at(7.3), b - 0.02, b + 0.12), (at(6.0), b - 0.045, b + 0.045), (at(4.5), b - 0.085, b - 0.08)], 0.004)
    door(shape, body, at(8.55), 0.55, (0.26, 0.58, 0.1), 2.85)


# ---------- 先頭 ----------
def cloth(shape, body, name, rows, lift, cols=10):
    """上から見た形で決める、鼻の上に沿う面。rows は [(先からの距離, 内側の x, 外側の x)]。左右に貼る。"""
    d, a, b = np.array(rows, float).T
    fine = np.linspace(d[0], d[-1], max(len(d), 25))
    a, b = np.interp(fine, d, a), np.interp(fine, d, b)
    for s in (1, -1):
        x = s * (a[:, None] + (b - a)[:, None] * np.linspace(0, 1, cols + 1))
        z = np.repeat((FRONT - fine)[:, None], cols + 1, 1)
        y = body.top(x, z)
        e = 1e-3
        n = np.stack([(body.top(x - e, z) - body.top(x + e, z)) / (2 * e), np.ones_like(x), (body.top(x, z - e) - body.top(x, z + e)) / (2 * e)], 2)
        n /= np.linalg.norm(n, axis=2, keepdims=True)
        shape.grid(name, np.stack([x, y, z], 2) + n * lift, up)


def front(shape, body, lit):
    # 運転台の窓。正面の平らな1枚と、後ろへ回り込む側窓を、黒い縁がつなぐ
    out = [(4.02, 0.60), (4.08, 0.74), (4.25, 0.88), (4.6, 1.02), (5.1, 1.12), (5.6, 1.175), (6.0, 1.17), (6.25, 1.12), (6.36, 1.04)]
    inn = [(4.02, 0), (5.42, 0), (5.44, 0.62), (5.7, 0.78), (6.05, 0.93), (6.36, 1.03)]
    ds = np.unique(np.concatenate([np.linspace(4.02, 6.36, 40), [5.42, 5.44]]))
    inside, outside = np.interp(ds, *np.array(inn).T), np.interp(ds, *np.array(out).T)
    early, late = ds <= 5.42, ds >= 5.44
    for keep in (early, late):
        cloth(shape, body, "n700_frame", np.column_stack([ds, inside, outside])[keep], 0.006)
    glass = np.linspace(4.09, 5.36, 12)
    cloth(shape, body, "n700_glass", np.column_stack([glass, 0 * glass, np.interp(glass, [4.09, 4.2, 5.36], [0.56, 0.62, 0.60])]), 0.012)
    glass = np.linspace(4.3, 6.27, 18)
    low = np.interp(glass, [4.3, 5.4, 5.75, 6.27], [0.70, 0.68, 0.84, 1.04])
    cloth(shape, body, "n700_glass", np.column_stack([glass, low, np.maximum(np.interp(glass, *np.array(out).T) - 0.035, low)]), 0.012, 5)
    # ワイパー
    tip, root = ((x, float(body.top(np.array(x), np.array(FRONT - d))) + 0.035, FRONT - d) for x, d in ((0.42, 4.95), (-0.12, 4.0)))
    shape.rod("n700_frame", root, tip, 0.013, 5)
    # 前照灯。先が内側へとがった、涙の形
    lamp = [(0.50, 0.80, 0.82), (0.62, 0.84, 1.00), (0.8, 0.92, 1.125), (1.0, 1.02, 1.205), (1.2, 1.125, 1.25), (1.36, 1.235, 1.262)]
    cloth(shape, body, "n700_frame", [(0.485, 0.785, 0.80), *[(d, a - 0.015, b + 0.012) for d, a, b in lamp[1:-1]], (1.39, 1.245, 1.265)], 0.004, 6)
    cloth(shape, body, "n700_case", lamp, 0.008, 6)
    for d, x, r in ((0.82, 1.0, 0.07), (1.02, 1.105, 0.062)) if lit else ((0.92, 1.055, 0.075),):
        turn = np.linspace(0, np.pi, 11)
        cloth(shape, body, "n700_head" if lit else "n700_tail", [(d - r * 1.5 * np.cos(t), x - r * np.sin(t) * 0.95, x + r * np.sin(t) * 0.95) for t in turn], 0.013, 4)
    # 連結器のふたの継ぎ目
    for d0, x0, d1 in ((0.98, 0.0, 0.33),):
        x = np.linspace(-0.95, 0.95, 25)
        d = d0 - (d0 - d1) * (np.abs(x) / 0.95) ** 4 + x0
        lines = []
        for k in (-0.006, 0.006):
            z = FRONT - d - k
            lines.append(np.column_stack([x, body.top(x, z) + 0.004, z]))
        shape.grid("n700_seam", lines, up)


# ---------- 床下と屋根 ----------
def truck(shape, z):
    turn = np.linspace(0, 2 * np.pi, 28, endpoint=False)
    for axle in (z - 1.25, z + 1.25):
        circle = lambda x, r, axle=axle: np.column_stack([np.full(28, x), 0.43 + r * np.cos(turn), axle + r * np.sin(turn)])  # noqa: E731
        shape.rod("n700_wheel", (-1.0, 0.43, axle), (1.0, 0.43, axle), 0.09, 8)
        for s in (1, -1):
            inner, outer = GAUGE - 0.07, GAUGE + 0.065
            shape.grid("n700_wheel", [circle(s * inner, 0.455), circle(s * (GAUGE - 0.035), 0.455), circle(s * (GAUGE - 0.03), 0.43), circle(s * outer, 0.43)], lambda p, axle=axle: p - np.array([0, 0.43, axle]), loop=True)
            for x, way in ((outer, 1), (inner, -1)):
                shape.grid("n700_wheel", [circle(s * (x - 0.03 * way), 0.02), circle(s * (x - 0.03 * way), 0.33), circle(s * x, 0.4), circle(s * x, 0.43 if way > 0 else 0.455)], lambda p, w=s * way: np.array([w, 0, 0.0]) + 0 * p, loop=True)
            shape.box("n700_truck", (min(s * 0.92, s * 1.2), 0.28, axle - 0.2), (max(s * 0.92, s * 1.2), 0.6, axle + 0.2))
    for s in (1, -1):
        shape.box("n700_truck", (min(s * 0.95, s * 1.15), 0.42, z - 1.2), (max(s * 0.95, s * 1.15), 0.66, z + 1.2))
        shape.box("n700_under", (min(s * 1.1, s * 1.3), 0.62, z - 0.3), (max(s * 1.1, s * 1.3), 0.95, z + 0.3))
    shape.box("n700_truck", (-0.95, 0.4, z - 0.25), (0.95, 0.68, z + 0.25))


def roof(shape, high, z0, z1, pantograph):
    """屋根の上の、低い配線の覆い。pantograph なら、両側の遮音板と、シングルアームのパンタグラフ。"""
    for x in (0.52, -0.52):
        a, b = (x - 0.13, x + 0.13)
        run = [(z0, high - 0.02), (z0 + 0.5, high + 0.05), (z1 - 0.5, high + 0.05), (z1, high - 0.02)]
        shape.grid("n700_roof", [[(a, y, z), (a + 0.03, y + 0.02, z), (b - 0.03, y + 0.02, z), (b, y, z)] for z, y in run], up)
        for s, at in ((-1, a), (1, b)):
            shape.grid("n700_roof", [[(at, high - 0.04, z), (at, y, z)] for z, y in run], lambda p, s=s: np.array([s, 0, 0.0]) + 0 * p)
    if not pantograph:
        return
    z = -7.4
    # 遮音板。前後がなだらかに下がり、上ほど内側へ傾く
    line = np.array([(-3.4, 0.0), (-2.7, 0.18), (-2.0, 0.72), (-1.6, 0.86), (1.6, 0.86), (2.0, 0.72), (2.7, 0.18), (3.4, 0.0)])
    for s in (1, -1):
        foot = high - 0.14
        for x, way in ((1.29, 1), (1.21, -1)):
            low = np.column_stack([np.full(8, s * x), np.full(8, foot), z + line[:, 0]])
            top = np.column_stack([s * (x - 0.09 * line[:, 1]), foot + 0.1 + line[:, 1], z + line[:, 0]])
            shape.grid("n700_white", [low, top], lambda p, w=s * way: np.array([w, 0, 0.0]) + 0 * p)
        shape.grid("n700_white", [np.column_stack([s * (x - 0.09 * line[:, 1]), foot + 0.1 + line[:, 1], z + line[:, 0]]) for x in (1.21, 1.29)], up)
    # 台座とがいし
    shape.box("n700_roof", (-0.55, high - 0.03, z - 1.5), (0.55, high + 0.12, z + 0.9))
    for dz in (-1.2, 0.4):
        for x in (-0.38, 0.38):
            shape.rod("n700_white", (x, high + 0.1, z + dz), (x, high + 0.36, z + dz + 0.001), 0.075, 10)
    base = high + 0.4
    shape.box("n700_panto", (-0.45, base - 0.05, z - 1.3), (0.45, base + 0.05, z + 0.5))
    # 下枠・上枠と、トロリ線に触れるすり板
    knee, top = np.array([0, base + 0.42, z - 1.45]), np.array([0, 4.93, z + 0.15])
    shape.rod("n700_panto", (0, base, z + 0.2), knee, 0.06, 8)
    shape.rod("n700_panto", (0.12, base, z + 0.0), knee + (0.12, -0.08, 0.05), 0.02, 6)
    shape.rod("n700_panto", knee, top, 0.042, 8)
    shape.box("n700_panto", (-0.55, 4.955, z + 0.03), (0.55, 5.01, z + 0.25))
    for s in (1, -1):  # 両端の下がった角
        shape.rod("n700_panto", (s * 0.55, 4.98, z + 0.14), (s * 0.78, 4.93, z + 0.141), 0.024, 6)
        shape.rod("n700_panto", (s * 0.78, 4.93, z + 0.14), (s * 0.95, 4.78, z + 0.141), 0.02, 6)


# ---------- 組み立て ----------
def car(lead=False, lit=False, pantograph=False):
    shape, body, back = Shape(), Body(lead), 0.25 - HALF
    truck_marks = [t + s * d for t in TRUCKS for s in (1, -1) for d in (1.7, 2.05)]
    if lead:
        near = np.linspace(0, 0.06, 6001)
        close = near[np.argmax(smooth(near, NOSE)[:, 5] < EDGE)]  # 裾の下の端が、色の境目に届く所
        zs = np.concatenate([[FRONT - close], FRONT - 10.7 * np.linspace(1e-5, 1, 64) ** 2, [2.0, 0, -4, back], truck_marks])
    else:
        zs = np.concatenate([[back, -4, 0, 4, -back], truck_marks])
    hull(shape, body, np.unique(zs)[::-1])
    ends(shape, body, back, -1)
    if lead:
        flanks(shape, body, 15, FRONT - 11.1, (FRONT - 9.5, back + 0.62), back)
        front(shape, body, lit)
    else:
        ends(shape, body, -back, 1)
        flanks(shape, body, 20, PITCH * 9.5, (-back - 0.85, back + 0.85), back)
    for z in TRUCKS:
        truck(shape, z)
    roof(shape, 3.5 if lead else 3.6, back + 0.3, (FRONT - 10.9) if lead else -back - 0.3, pantograph)
    for part in shape.parts.values():
        part.pop("TEXCOORD_0", None)
        p, n = part["POSITION"], part["NORMAL"]
        face = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
        face /= np.maximum(np.linalg.norm(face, axis=1, keepdims=True), 1e-12)
        lost = np.linalg.norm(n, axis=2) < 0.5  # 1点に集まる所では向きが決まらないので、面の向きを使う
        n[lost] = np.repeat(face[:, None], 3, 1)[lost]
    return shape.parts


def main():
    cars = {"Car1": car(lead=True, lit=True), "Car2": car(pantograph=True), "Car3": car(), "Car6": car(lead=True)}
    looks = [{"name": name, "doubleSided": False, "pbrMetallicRoughness": {"baseColorFactor": linear(color), "metallicFactor": metal, "roughnessFactor": rough}} for name, (color, metal, rough) in LOOKS.items()]
    for name, (color, power) in GLOWS.items():
        looks.append({"name": name, "pbrMetallicRoughness": {"baseColorFactor": linear(color), "metallicFactor": 0, "roughnessFactor": 0.3}, "emissiveFactor": linear(color)[:3], "extensions": {"KHR_materials_emissive_strength": {"emissiveStrength": power}}})
    doc = {
        "asset": {"version": "2.0", "generator": "n700s build_n700s.py"}, "extensionsUsed": ["KHR_materials_emissive_strength"],
        "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"name": "N700S", "children": [1, 2, 3, 4]}, *[{"name": name, "mesh": i} for i, name in enumerate(cars)]],
        "meshes": [{"name": name} for name in cars], "materials": looks,
    }
    save(OUT, doc, list(cars.values()), [])
    print(f"{OUT.name}: {OUT.stat().st_size / 1e6:.2f} MB, triangles", {k: sum(len(p["POSITION"]) for p in v.values()) for k, v in cars.items()}, flush=True)


main()
