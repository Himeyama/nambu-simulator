"""座席の並ぶ客室（東海道線のグリーン車と N700S）を作る道具。build_green.py と build_n700s.py が使う。

座標は glTF の車両ごとの向き（x = 横、y = レールからの高さ、z = 前後）。Shape は build_e235.py のもの。
車内の面は、材質 interior の1つにまとめ、色を頂点に持たせる。明るさは bake_cabin.py で焼く。真っ白な下向きの面だけが、灯りとして光る。
"""

import numpy as np
from build_e235 import Shape, linear, put


def rounded(z, y, wide, high, r, sides=4):
    """角の丸い四角の周りの点 (z, y)。右上の角から左回り。"""
    out = []
    for sz, sy, start in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)):
        for t in (start + np.linspace(0, 1, sides)) * np.pi / 2:
            out.append((z + sz * (wide / 2 - r) + r * np.cos(t), y + sy * (high / 2 - r) + r * np.sin(t)))
    return np.array(out)


def around(loop, z0, z1, y0, y1, sides=4):
    """角の丸い四角 loop の点ごとに、外側の四角 (z0〜z1, y0〜y1) の上の相手の点。"""
    out = []
    for k, (z, y) in enumerate(loop):
        corner, t = divmod(k, sides)
        side_z, side_y = (z1, z0, z0, z1)[corner], (y1, y1, y0, y0)[corner]
        flat = (t / (sides - 1)) < 0.5  # 角の前半か後半か
        middle = abs(t / (sides - 1) - 0.5) < 1e-9 or (sides % 2 == 0 and t in (sides // 2 - 1, sides // 2))
        across = corner % 2 == 0  # 前半が左右の辺にあるか
        if middle:
            out.append((side_z, side_y))
        else:
            out.append((side_z, y) if flat == across else (z, side_y))
    return np.array(out)


class Flank:
    """左右の側面。curve(y) は、高さ y での横位置。depth だけ内側へずらした面も扱う。"""

    def __init__(self, curve):
        self.curve = curve

    def at(self, s, points, depth=0.0):
        points = np.asarray(points, float)
        return np.column_stack([s * (self.curve(points[:, 1]) - depth), points[:, 1], points[:, 0]])

    def normal(self, s, y, way=1):
        y = np.asarray(y, float)
        slope = (self.curve(y + 0.03) - self.curve(y - 0.03)) / 0.06
        n = np.stack([np.full_like(y, s), -slope, 0 * y], -1)
        return way * n / np.linalg.norm(n, axis=-1, keepdims=True)

    def ring(self, shape, name, s, a, b, depth=0.0, depth_b=None, way=1):
        """周りの点 a と b の間をつなぐ面。"""
        depth_b = depth if depth_b is None else depth_b
        a, b = (np.concatenate([p, p[:1]]) for p in (a, b))
        pa, pb = self.at(s, a, depth), self.at(s, b, depth_b)
        na, nb = self.normal(s, a[:, 1], way), self.normal(s, b[:, 1], way)
        tri, nor = [], []
        for i in range(len(a) - 1):
            for p, n in (((pa[i], pa[i + 1], pb[i + 1]), (na[i], na[i + 1], nb[i + 1])), ((pa[i], pb[i + 1], pb[i]), (na[i], nb[i + 1], nb[i]))):
                face = np.cross(p[1] - p[0], p[2] - p[0])
                if np.linalg.norm(face) < 1e-9:
                    continue
                back = face @ (n[0] + n[1] + n[2]) < 0
                tri.append(p[::-1] if back else p)
                nor.append(n[::-1] if back else n)
        shape.add(name, np.array(tri), np.array(nor))

    def reveal(self, shape, name, s, loop, depth0, depth1):
        """穴の縁の、奥行きの面。穴の中心を向く。"""
        ring = np.concatenate([loop, loop[:1]])
        a, b = self.at(s, ring, depth0), self.at(s, ring, depth1)
        middle = np.array([0, loop[:, 1].mean(), loop[:, 0].mean()])
        shape.grid(name, [a, b], lambda p: (middle - p) * (0, 1, 1), None)

    def fill(self, shape, name, s, loop, depth, way=1):
        """周りの点 loop の中をふさぐ面。"""
        middle = loop.mean(0)
        half = middle + (loop - middle) * 0.6
        self.ring(shape, name, s, loop, half, depth, None, way)
        self.ring(shape, name, s, half, np.repeat(middle[None], len(loop), 0), depth, None, way)

    def sheet(self, shape, name, s, z0, z1, ys, depth=0.0, way=1):
        """前後に続く面。ys は高さの並び。"""
        ys = np.asarray(ys, float)
        pts = [self.at(s, np.column_stack([np.full(len(ys), z), ys]), depth) for z in (z0, z1)]
        n = self.normal(s, ys, way)
        tri, nor = [], []
        for i in range(len(ys) - 1):
            for p, m in (((pts[0][i], pts[1][i], pts[1][i + 1]), (n[i], n[i], n[i + 1])), ((pts[0][i], pts[1][i + 1], pts[0][i + 1]), (n[i], n[i + 1], n[i + 1]))):
                back = np.cross(p[1] - p[0], p[2] - p[0]) @ (m[0] + m[2]) < 0
                tri.append(p[::-1] if back else p)
                nor.append(m[::-1] if back else m)
        shape.add(name, np.array(tri), np.array(nor))


# ---------- 車内 ----------
class Room:
    """色ごとに面を足していく、車内の形。"""

    def __init__(self, shape):
        self.shape = shape

    def paint(self, color, draw):
        """draw(shape, 名前) が作った面を、色 color で車内に足す。"""
        temp = Shape()
        draw(temp, "interior")
        self.take(temp.parts["interior"], color)

    def take(self, part, color):
        part = {k: part[k] for k in ("POSITION", "NORMAL")}
        tone = np.array(linear(color)[:3]) if isinstance(color, str) else np.asarray(color)
        part["COLOR_0"] = np.broadcast_to(tone, part["POSITION"].shape).copy()
        put(self.shape.parts, "interior", part)

    def box(self, color, low, high):
        self.paint(color, lambda t, n: t.box(n, low, high))

    def rod(self, color, a, b, r, sides=6):
        self.paint(color, lambda t, n: t.rod(n, a, b, r, sides))

    def quad(self, color, *corners):
        self.paint(color, lambda t, n: t.quad(n, *corners))

    def wall(self, color, x0, x1, y0, y1, z, way):
        """z で客室を区切る、way を向いた面。"""
        a, b, c, d = (x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)
        self.quad(color, *((a, b, c, d) if way > 0 else (d, c, b, a)))

    def profile(self, color, points, z0, z1, smooth=False):
        """断面 points [(x, y)] を前後に伸ばした面。左右の両方に作り、客室の中を向ける。points は、床・壁・天井を x の正の側で、下から上へたどる順。"""
        for s in (1, -1):
            pts = [(s * x, y) for x, y in points]
            runs = [pts] if smooth else [pts[i : i + 2] for i in range(len(pts) - 1)]
            for run in runs:
                (xa, ya), (xb, yb) = run[0], run[-1]
                toward = np.array([-(yb - ya) * s, (xb - xa) * s, 0.0])
                self.paint(color, lambda t, n, run=run, toward=toward: t.grid(n, [[(x, y, z) for x, y in run] for z in (z0, z1)], lambda p: toward + 0 * p))

    def stamp(self, model, x, y, z, turn=1):
        """座席の形 model を置く。turn = -1 なら後ろ向き。"""
        k = np.array([turn, 1, turn])
        put(self.shape.parts, "interior", {"POSITION": model["POSITION"] * k + (x, y, z), "NORMAL": model["NORMAL"] * k, "COLOR_0": model["COLOR_0"].copy()})


def loop(wide, deep, r=0.35, bulge=0.0, sides=3):
    """角の丸い四角の周り (x, z)。bulge は、前の面の両端が前へ出る量。"""
    p = rounded(0, 0, wide, deep, min(wide, deep) * r, sides)
    x, z = p[:, 0], p[:, 1]
    return np.column_stack([x, z + np.where(z > 0, bulge * (np.abs(x) / (wide / 2)) ** 3, 0)])


def loft(room, color, rings, cap=(True, True), speck=None):
    """輪 rings（点の並び）をつないだ立体。speck は、織物の色むらに使う色の並び。"""
    rings = np.asarray(rings, float)
    middle = rings.mean((0, 1))
    temp = Shape()
    # 向きは、それぞれの輪の中心から外へ
    centers = np.repeat(rings.mean(1)[:, None], rings.shape[1] + 1, 1)
    temp.grid("a", rings, lambda p: p - centers, loop=True)
    for end, use in zip((0, -1), cap):
        if use:
            ring, c = rings[end], rings[end].mean(0)
            closed = np.concatenate([ring, ring[:1]])
            temp.grid("a", [closed, np.repeat(c[None], len(closed), 0)], lambda p, c=c: (c - middle) + 0 * p)
    part = temp.parts["a"]
    if speck is None:
        room.take(part, color)
        return
    tones, rng = np.array([linear(c)[:3] for c in speck]), np.random.default_rng(len(rings) * 7 + 1)
    pick = tones[rng.integers(0, len(tones), len(part["POSITION"]))]
    room.take(part, np.repeat(pick[:, None], 3, 1))


def seat(look, wide=0.44, high=1.16):
    """リクライニング座席1つの形。原点は床の上で、+z を向く。look は色。"""
    shape = Shape()
    room = Room(shape)
    ring = lambda y, z, w, d, bulge=0.0: np.array([(x, y, z + dz) for x, dz in loop(w, d, bulge=bulge)])  # noqa: E731
    # 座面。前後に輪を並べる
    slab = lambda z, w, low, top: np.array([(x, (low + top) / 2 + dy, z) for x, dy in loop(w, top - low)])  # noqa: E731
    loft(room, look["seat"], [slab(z, wide - 0.012 - a, 0.29 + b, 0.435 + c) for z, a, b, c in ((-0.24, 0.02, 0.02, -0.02), (-0.1, 0, 0, -0.012), (0.12, 0, 0, 0.004), (0.22, 0.004, 0.012, 0), (0.262, 0.03, 0.04, -0.03))], speck=look.get("speck"))
    # 背もたれ。下から上へ
    lean = lambda y: -0.20 - 0.24 * (y - 0.4)  # noqa: E731
    split = look.get("split", 0.4)
    back = [(0.36, 0.0, 0.10, 0), (0.44, 0.0, 0.125, 0.008), (0.6, 0.0, 0.115, 0.014), (0.76, 0.004, 0.105, 0.02), (0.9, 0.01, 0.10, 0.034), (1.02, 0.016, 0.105, 0.04), (high - 0.04, 0.03, 0.09, 0.03), (high, 0.07, 0.045, 0.01)]
    make = lambda rows, grow=0.0: [ring(y, lean(y), wide - 0.012 - a + grow, d + grow, b) for y, a, d, b in rows]  # noqa: E731
    if split > 0.4:  # 下の方だけ、座面と同じ織物
        at = next(i for i, r in enumerate(back) if r[0] >= split)
        loft(room, look["seat"], make(back[: at + 1]), (True, False), look.get("speck"))
        loft(room, look["back"], make(back[at:]), (False, True), look.get("weave"))
    else:
        loft(room, look["back"], make(back), speck=look.get("weave"))
    # 頭の当たる所の、白いカバー
    loft(room, look["cover"], make([(0.93, 0.011, 0.10, 0.036), (0.98, 0.014, 0.103, 0.039), (1.04, 0.017, 0.104, 0.04), (high - 0.04, 0.03, 0.09, 0.03), (high + 0.004, 0.07, 0.045, 0.01)], 0.012), (False, True))
    # 背の裏の、たたんだテーブルと網袋
    for color, y0, y1, w in ((look["table"], 0.62, 0.86, 0.36), (look["net"], 0.36, 0.56, 0.34)):
        z0, z1 = lean(y0) - 0.062, lean(y1) - 0.062
        room.quad(color, (-w / 2, y0, z0), (-w / 2, y1, z1), (w / 2, y1, z1), (w / 2, y0, z0))
        room.quad(color, (-w / 2, y1, z1), (-w / 2, y1, z1 + 0.02), (w / 2, y1, z1 + 0.02), (w / 2, y1, z1))
    return shape.parts["interior"]


def bench(look, count, wide=0.44, arm=0.05, high=1.16, aisle=1, grip="ball"):
    """count 人掛けの座席。原点は、幅の中央の床の上。aisle は通路のある側（x の向き）。"""
    shape = Shape()
    room = Room(shape)
    one = seat(look, wide, high)
    total = count * wide + (count + 1) * arm
    for k in range(count):
        room.stamp(one, -total / 2 + arm + wide / 2 + k * (wide + arm), 0, 0)
    for k in range(count + 1):  # 肘掛け。両端は、床までの板が付く
        x = -total / 2 + arm / 2 + k * (wide + arm)
        room.box(look["arm"], (x - arm * 0.42, 0.575, -0.2), (x + arm * 0.42, 0.62, 0.17))
        if k in (0, count):
            room.box(look["panel"], (x - 0.016, 0.12, -0.24), (x + 0.016, 0.575, 0.08))
        else:
            room.box(look["panel"], (x - 0.012, 0.42, -0.18), (x + 0.012, 0.575, -0.08))
    room.box(look["foot"], (-total / 2 + 0.06, 0.0, -0.1), (total / 2 - 0.06, 0.07, 0.1))
    room.box(look["foot"], (-total / 2 + 0.08, 0.07, -0.05), (total / 2 - 0.08, 0.3, 0.05))
    # 通路側の肩の取っ手
    x, y = aisle * (total / 2 - arm - 0.035), high - 0.03
    z = -0.20 - 0.24 * (y - 0.4) - 0.02
    if grip == "ball":
        room.box(look["grip"], (x - 0.02, y - 0.035, z - 0.03), (x + 0.045, y + 0.045, z + 0.03))
    else:
        room.rod(look["grip"], (x, y, z), (x, y + 0.085, z - 0.012), 0.021, 8)
    return shape.parts["interior"], total
