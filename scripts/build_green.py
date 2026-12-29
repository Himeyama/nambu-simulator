"""東海道線の E233系3000番台の4・5号車につながる、2階建てのグリーン車（サロE232・サロE233）を作る。

使い方: blender -b --factory-startup -P scripts/build_green.py -- e233-nambu-6cars.glb e233-green.glb

2つのファイルを書く。e233-green.glb は外側、e233-green-cabin.glb は車内（車両モデル一覧だけが読む）。どちらも Car4・Car5 の2両で、台車は入れない（e233-nambu-6cars.glb の台車を使う）。
材質は、隣につながる E233系と同じ名前と値にしてあるので、アプリでは同じ見え方になる。
寸法 (m) は、公表値（長さ 20、幅 2.95、高さ 4.07）と、写真（Commons の「E233系3000番台宇都宮線グリーン車」と「Saro E233-3005」）の画素の位置で測った。1 m = 65.1 画素。
車内は、同じ写真の窓から見える座席の色（2階は紺、1階は赤紫、白いカバー、黒い取っ手）と、「JRE Saro-E233-15 Inside 2F」（灯り・天井・荷物掛け）に合わせた。座席の数と、階段の段の寸法は推定。
グリーン車のマークは、写真を拡大して測った形。会社の標章は入れない。
"""

import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_e235 import OUT, SOURCE, Shape, linear, load, save  # noqa: E402
from coach import Flank, Room, around, bench, rounded  # noqa: E402

END, DECK = 9.75, 5.1  # 車体の端と、2階建ての部分の端
# 側面の断面 (高さ, 横位置)。平屋の部分は E233系の断面と同じ
SKIN = np.array([(0.2, 1.29), (0.35, 1.345), (0.6, 1.372), (0.95, 1.39), (1.0, 1.392), (1.13, 1.41), (1.3, 1.44), (1.48, 1.46), (1.64, 1.47), (1.75, 1.476), (1.97, 1.471), (2.5, 1.459), (2.91, 1.45), (3.09, 1.444), (3.22, 1.436), (3.36, 1.405), (3.5, 1.35), (3.62, 1.275), (3.72, 1.17)])
CROWN = [(1.17, 3.72), (0.98, 3.84), (0.72, 3.94), (0.4, 4.01), (0, 4.04)]  # 2階建ての部分の屋根
LOW_CROWN = [(1.17, 3.72), (1.0, 3.755), (0, 3.78)]  # 平屋の部分の屋根。上に冷房装置が載る
ROOFLINE = 3.72
BANDS = {"green": (1.48, 1.75), "orange": (1.75, 1.84), "top": (3.09, 3.22), "deck_green": (2.02, 2.45), "deck_orange": (2.45, 2.65)}
DOOR = 5.65
UPPER, LOWER, FLAT = 2.12, 0.3, 1.13  # 床の高さ。2階・1階・平屋
WALLS = 4.27  # 2階建ての客室と、階段の境
LOOKS = {  # 足す材質 [色, 金属らしさ, 粗さ]
    "green_skirt": ("#565b5d", 0.35, 0.45), "green_mark": ("#43a93c", 0, 0.35), "green_plate": ("#3b4044", 0, 0.5), "green_text": ("#f2f4f4", 0, 0.5), "green_small": ("#7d9a83", 0, 0.5),
    "green_rubber": ("#15181a", 0, 0.6),
}
flank = Flank(lambda y: np.interp(y, SKIN[:, 0], SKIN[:, 1]))


def span(low, high):
    """low〜high の、断面の折れる高さ。"""
    return [low, *[y for y in SKIN[:, 0] if low + 1e-6 < y < high - 1e-6], high]


def letters(text, high):
    """文字の形。三角形ごとの (x, y)。左下が原点で、high は大文字の高さ。"""
    curve = bpy.data.curves.new(text, "FONT")
    curve.body, curve.size = text, 1
    path = Path("C:/Windows/Fonts/arialbd.ttf")
    if path.exists():
        curve.font = bpy.data.fonts.load(str(path), check_existing=True)
    curve.resolution_u = 3
    o = bpy.data.objects.new(text, curve)
    bpy.context.scene.collection.objects.link(o)
    mesh = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    mesh.calc_loop_triangles()
    at = np.array([v.co[:2] for v in mesh.vertices])
    tri = at[np.array([t.vertices for t in mesh.loop_triangles])]
    low, top = tri.min((0, 1)), tri.max((0, 1))
    return (tri - low) * high / (top[1] - low[1])


def stick(shape, name, s, tri, z, y, lift):
    """側面に貼る平らな絵。tri は三角形ごとの (右へ, 上へ)。どちらの側面でも正しく読める向きにする。"""
    tri = np.asarray(tri, float)
    points = np.column_stack([(z - s * tri[..., 0]).ravel(), (y + tri[..., 1]).ravel()])
    p = flank.at(s, points, -lift).reshape(-1, 3, 3)
    n = flank.normal(s, points[:, 1]).reshape(-1, 3, 3)
    back = (np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]) * n[:, 0]).sum(1) < 0
    p[back], n[back] = p[back][:, ::-1], n[back][:, ::-1]
    shape.add(name, p, n)


def fan(loop):
    middle = loop.mean(0)
    return np.array([(middle, a, b) for a, b in zip(loop, np.roll(loop, -1, 0))])


def badge(shape, s, z, y):
    """グリーン車のマーク。上下左右の4枚の葉を、斜めの白い筋が分ける。大きさ 0.36 m。"""
    # 上の葉。写真での比: 上の辺の半分 0.62、いちばん広い所の半分 0.68 が上から 0.2 の所
    leaf = [(0.045, 0.0), (0.665, 0.745), (0.685, 0.80), (0.68, 0.86), (0.655, 0.925), (0.61, 0.97), (0.55, 0.995), (0.0, 1.0)]
    whole = np.array([(0, 0.045), *leaf[1:-1], *[(-a, b) for a, b in leaf[1:-1][::-1]]])
    whole[1] = (0.655, 0.70)
    whole[-1] = (-0.655, 0.70)
    tri = np.array([(whole[0], a, b) for a, b in zip(whole[1:-1], whole[2:])]) * 0.18
    for k in range(4):
        c, d = np.cos(k * np.pi / 2), np.sin(k * np.pi / 2)
        stick(shape, "green_mark", s, tri @ np.array([[c, d], [-d, c]]), z, y, 0.004)
    word = letters("GREEN CAR", 0.032)
    word[..., 0] -= word[..., 0].max() / 2
    stick(shape, "green_small", s, word, z, y - 0.235, 0.004)


def window(shape, s, z0, z1, y0, y1, cell, r=0.09, split=False):
    """窓の穴の開いた外板と、黒いゴムの縁と、少し奥のガラス。"""
    hole = rounded((z0 + z1) / 2, (y0 + y1) / 2, z1 - z0, y1 - y0, r)
    rim = rounded((z0 + z1) / 2, (y0 + y1) / 2, z1 - z0 + 0.05, y1 - y0 + 0.05, r + 0.025)
    flank.ring(shape, "stainless", s, around(rim, *cell), rim)
    flank.ring(shape, "green_rubber", s, rim, hole, 0, 0.006)
    flank.reveal(shape, "green_rubber", s, hole, 0.006, 0.022)
    flank.fill(shape, "window", s, hole, 0.02)
    if split:
        middle = (z0 + z1) / 2
        flank.sheet(shape, "green_rubber", s, middle - 0.02, middle + 0.02, np.linspace(y0, y1, 5), 0.012)


def row(shape, s, list_, z0, z1, low, high):
    """横に並ぶ窓。list_ は [(前後の端, 端, 2枚に分かれるか)]。間の外板もふさぐ。low・high は外板の帯の高さ。"""
    y0, y1 = list_[0][3:5]
    cuts = [z0, *[(a[1] + b[0]) / 2 for a, b in zip(list_, list_[1:])], z1]
    for (a, b, split, _, _), c0, c1 in zip(list_, cuts, cuts[1:]):
        window(shape, s, a, b, y0, y1, (c0, c1, low, high), 0.09, split)


def layout(number):
    """窓の位置。5号車は、2階の小さな窓が反対の端にある。"""
    big = [(z, z + 1.62) for z in (-3.04, -1.17, 0.70, 2.57)]
    if number == 5:
        big = [(-b, -a) for a, b in big[::-1]]
    small = (-4.02, -3.29) if number == 4 else (3.29, 4.02)
    up = sorted([*[(*w, True) for w in big], (*small, False)])
    down = up if number == 4 else [(*w, True) for w in big]
    rooms = {1: [(6.42, 7.24, False), (7.40, 8.22, False), (8.38, 9.20, False)], -1: [(-9.42, -8.92, False), (-8.30, -7.48, False), (-7.32, -6.50, False)]}
    return [(*w, 2.76, 3.50) for w in up], [(*w, 1.115, 1.90) for w in down], rooms


def body(number):
    shape = Shape()
    up, down, rooms = layout(number)
    for s in (1, -1):
        # 2階建ての部分
        flank.sheet(shape, "stainless", s, -DECK, DECK, span(0.95, 1.04))
        row(shape, s, down, -DECK, DECK, 1.04, 1.975)
        flank.sheet(shape, "stainless", s, -DECK, DECK, [1.975, 2.02])
        for name, key in (("band_orange", "deck_green"), ("band_yellow", "deck_orange")):
            flank.sheet(shape, "stainless", s, -DECK, -DECK + 0.05, span(*BANDS[key]))
            flank.sheet(shape, "stainless", s, DECK - 0.05, DECK, span(*BANDS[key]))
            flank.sheet(shape, name, s, -DECK + 0.05, DECK - 0.05, span(*BANDS[key]))
        row(shape, s, up, -DECK, DECK, 2.65, 3.56)
        flank.sheet(shape, "stainless", s, -DECK, DECK, span(3.56, ROOFLINE))
        flank.sheet(shape, "equipment", s, -DECK, DECK, [1.985, 2.0], -0.006)  # 帯の下の細い筋
        # 裾。両端は斜めに上がる
        ys = np.array(span(0.2, 0.95))
        shape.grid("green_skirt", [flank.at(s, np.column_stack([np.interp(ys, (0.2, 0.95), (k * 4.62, k * DECK)), ys])) for k in (-1, 1)], lambda p, s=s: np.array([s, 0, 0.0]) + 0 * p)
        flank.sheet(shape, "equipment", s, -DECK, DECK, [0.94, 0.965], -0.008)
        for k in (1, -1):
            a, b = sorted((k * DECK, k * END))
            door(shape, s, k)
            start = k * (DOOR + 0.52)
            c0, c1 = sorted((start, k * END))
            flank.sheet(shape, "stainless", s, c0, c1, span(1.0, 1.48))
            flank.sheet(shape, "band_orange", s, c0, c1, span(*BANDS["green"]))
            flank.sheet(shape, "band_yellow", s, c0, c1, span(*BANDS["orange"]))
            list_ = [(*w, 2.01, 2.95) if w[0] > -8.9 else (*w, 2.27, 2.93) for w in rooms[k]]
            if k > 0:
                row(shape, s, list_, c0, c1, 1.84, 3.09)
            else:  # 端の小さな窓は、高さが違う
                row(shape, s, list_[1:], -8.6, c1, 1.84, 3.09)
                row(shape, s, list_[:1], c0, -8.6, 1.84, 3.09)
            flank.sheet(shape, "band_orange", s, a, b, span(*BANDS["top"]))
            flank.sheet(shape, "stainless", s, a, b, span(3.22, ROOFLINE))
            flank.sheet(shape, "equipment", s, a, b, [3.066, 3.082], -0.006)
            # 行先表示器・スピーカー・車側灯
            z = k * (DOOR + 1.62)
            panel(shape, "green_plate", s, z, 3.155, 0.66, 0.17, 0.005)
            panel(shape, "display", s, z, 3.155, 0.5, 0.125, 0.009)
            shape.box("equipment", *box(s, k * (DOOR + 0.62), 3.16, 0.2, 0.2, 0.02))
            shape.box("lamp", *box(s, k * (DOOR + 0.92), 3.155, 0.06, 0.1, 0.022))
            shape.box("equipment", *box(s, k * (DOOR + 0.6), 2.16, 0.07, 0.17, 0.012))  # ドアの横の操作器
        badge(shape, s, 4.62, 2.95)
        badge(shape, s, -4.62, 2.95)
        for z in (4.93, -4.93):  # 号車の札
            stick(shape, "green_plate", s, fan(rounded(0, 0, 0.16, 0.16, 0.02)), z, 3.05, 0.004)
            digit = letters(str(number), 0.105)
            stick(shape, "green_text", s, digit - (digit[..., 0].max() / 2, 0.0525), z, 3.05, 0.006)
        # 裾の点検ぶた
        for z in (4.72, -4.72):
            panel(shape, "equipment", s, z, 1.24, 0.24, 0.26, 0.003)
            panel(shape, "stainless", s, z, 1.24, 0.225, 0.245, 0.005)
    roof(shape)
    under(shape)
    for k in (1, -1):
        cap(shape, k)
    return shape


def box(s, z, y, wide, high, thick):
    x = float(flank.curve(y))
    a, b = sorted((s * (x - 0.02), s * (x + thick)))
    return (a, y - high / 2, z - wide / 2), (b, y + high / 2, z + wide / 2)


def panel(shape, name, s, z, y, wide, high, lift):
    """側面に沿った四角。絵の付く材質（行先表示器）なら、絵の位置も付ける。"""
    p = flank.at(s, [(z + s * wide / 2, y - high / 2), (z - s * wide / 2, y - high / 2), (z - s * wide / 2, y + high / 2), (z + s * wide / 2, y + high / 2)], -lift)
    shape.quad(name, *p, uv=[(0, 1), (1, 1), (1, 0), (0, 0)] if name == "display" else None)


def door(shape, s, k):
    """片開きの扉。外板より 5 cm 奥にある。"""
    z = k * DOOR
    c0, c1 = sorted((k * DECK, k * (DOOR + 0.52)))
    hole = rounded(z, 2.07, 0.88, 1.96, 0.05)
    cell = around(hole, c0, c1, 1.0, 3.09)
    flank.ring(shape, "stainless", s, cell, hole)
    frame = rounded(z, 2.07, 0.95, 2.03, 0.07)
    flank.ring(shape, "equipment", s, frame, hole, -0.012, 0)
    flank.reveal(shape, "stainless", s, hole, 0, 0.05)
    # 扉の板。窓の穴を開け、帯は板に重ねる
    leaf = rounded(z, 2.07, 0.88, 1.96, 0.05)
    glass = rounded(z, 2.43, 0.40, 0.98, 0.12)
    rim = rounded(z, 2.43, 0.45, 1.03, 0.145)
    flank.ring(shape, "stainless", s, leaf, rim, 0.05)
    flank.ring(shape, "green_rubber", s, rim, glass, 0.05, 0.056)
    flank.reveal(shape, "green_rubber", s, glass, 0.056, 0.07)
    flank.fill(shape, "window", s, glass, 0.068)
    for name, key in (("band_orange", "green"), ("band_yellow", "orange")):
        flank.sheet(shape, name, s, z - 0.435, z + 0.435, span(*BANDS[key]), 0.046)
    x = float(flank.curve(1.05))  # 扉の下の踏み板
    a, b = sorted((s * (x - 0.06), s * (x + 0.05)))
    shape.box("stainless", (a, 1.0, z - 0.5), (b, 1.085, z + 0.5))


def roof(shape):
    up = lambda p: np.array([0, 1.0, 0]) + p * (1, 0, 0)  # noqa: E731
    whole = lambda line: np.array([*[(x, y) for x, y in line], *[(-x, y) for x, y in line[:-1][::-1]]])  # noqa: E731
    high, low = whole(CROWN), whole(LOW_CROWN)
    edge = DECK + 0.35
    shape.grid("roof", [[(x, y, z) for x, y in high] for z in (-edge, edge)], up)
    for k in (1, -1):
        shape.grid("roof", [[(x, y, z) for x, y in low] for z in (k * edge, k * END)], up)
        # 2階建ての屋根の端。斜めに下がる
        lower = np.column_stack([high[:, 0], np.interp(np.abs(high[:, 0]), *np.array(LOW_CROWN[::-1]).T)])
        shape.grid("roof", [[(x, y, k * edge) for x, y in high], [(x, y - 0.002, k * (edge + 0.3)) for x, y in lower]], lambda p, k=k: np.array([0, 0.6, k * 1.0]) + 0 * p)
        # 冷房装置。両側に吸い込み口の格子
        a, b = sorted((k * 6.05, k * 9.35))
        line = [(0.98, 3.74), (0.97, 3.9), (0.9, 3.99), (0.7, 4.04), (0, 4.06)]
        cover = whole(line)
        rows = [[(x * f, 3.74 + (y - 3.74) * g, z) for x, y in cover] for z, f, g in ((a, 0.97, 0.3), (a + 0.12, 1, 1), (b - 0.12, 1, 1), (b, 0.97, 0.3))]
        shape.grid("equipment", rows, lambda p: (p - np.array([0, 3.4, 0])) * (1, 1, 0) + np.array([0, 0.01, 0]))
        for z, way in ((a, -1), (b, 1)):
            shape.grid("equipment", [[(x * 0.97, 3.74 + (y - 3.74) * 0.3, z) for x, y in cover], [(x * 0.97, 3.72, z) for x, y in cover]], lambda p, way=way: np.array([0, 0, way * 1.0]) + 0 * p)
        for s in (1, -1):
            for i in range(9):  # 格子
                z = a + 0.35 + i * 0.13
                shape.quad("underfloor", *[(s * x, y, zz) for x, y, zz in ((0.981, 3.77, z), (0.981, 3.77, z + 0.07), (0.975, 3.89, z + 0.07), (0.975, 3.89, z))][:: s])
        for i in range(2):  # 上の送風口
            z = k * (6.9 + i * 1.6)
            ring = lambda r, y, z=z: [(r * np.cos(t), y, z + r * np.sin(t)) for t in np.linspace(0, 2 * np.pi, 24, endpoint=False)]  # noqa: E731
            shape.grid("underfloor", [ring(0.40, 4.068), ring(0.02, 4.068)], up, loop=True)
            shape.grid("equipment", [ring(0.45, 4.05), ring(0.44, 4.085), ring(0.40, 4.085), ring(0.395, 4.062)], up, loop=True)
            for r in (0.13, 0.26):
                shape.grid("equipment", [ring(r - 0.012, 4.076), ring(r + 0.012, 4.076)], up, loop=True)
    for x in np.linspace(-0.98, 0.98, 9):  # 補強の筋
        y = float(np.interp(abs(x), *np.array(CROWN[::-1]).T))
        shape.box("roof", (x - 0.02, y - 0.03, -edge + 0.1), (x + 0.02, y + 0.022, edge - 0.1))


def under(shape):
    down = lambda p: np.array([0, -1.0, 0]) + 0 * p  # noqa: E731
    x = float(flank.curve(0.2))
    shape.grid("green_skirt", [[(-x, 0.2, z), (0, 0.19, z), (x, 0.2, z)] for z in (-4.62, 4.62)], down)
    ys = np.array(span(0.2, 1.0))
    for k in (1, -1):
        z = np.interp(ys, (0.2, 0.95), (4.62, DECK))
        shape.grid("green_skirt", [np.column_stack([s * flank.curve(ys), ys, k * z]) for s in (1, 0, -1)], lambda p, k=k: np.array([0, 0, k * 1.0]) + 0 * p)
        half = float(flank.curve(1.0))
        shape.grid("underfloor", [[(-half, 0.99, z), (half, 0.99, z)] for z in (k * DECK, k * END)], down)
        for s in (1, -1):  # 床下の機器
            a, b = sorted((s * 0.55, s * 1.24))
            shape.box("underfloor", (a, 0.42, min(k * 8.72, k * 9.55)), (b, 0.98, max(k * 8.72, k * 9.55)))
            shape.box("equipment", (min(s * 1.24, s * 1.25), 0.55, min(k * 8.85, k * 9.4)), (max(s * 1.24, s * 1.25), 0.86, max(k * 8.85, k * 9.4)))


def cap(shape, k):
    """車端の板と、縁の丸み。貫通路の扉は E233系と同じ所。"""
    ys = np.array(span(1.0, ROOFLINE))
    right = np.concatenate([np.column_stack([flank.curve(ys), ys]), np.array(LOW_CROWN[1:])])
    ring = np.concatenate([right, (right * (-1, 1))[:-1][::-1]])
    at = lambda f, d: np.column_stack([ring[:, 0] * f, 2.3 + (ring[:, 1] - 2.3) * f, np.full(len(ring), k * (END + d))])  # noqa: E731
    toward = lambda p: np.array([0, 0, k * 1.0]) + 0 * p  # noqa: E731
    shape.grid("stainless", [at(1, 0), at(0.985, 0.05)], lambda p: (p - np.array([0, 2.3, 0])) * (1, 1, 0) + np.array([0, 0, k * 0.4]))
    shape.grid("stainless", [at(0.985, 0.05), at(0.96, 0.05)], toward)
    shape.grid("stainless", [at(0.96, 0.05), at(0.95, 0.0)], lambda p: np.array([0, 2.3, 0]) * (1, 1, 0) - p * (1, 1, 0))
    shape.grid("stainless", [at(0.95, 0), at(0.01, 0)], toward)
    # 貫通路の扉
    corners = [(-0.4, 1.15), (0.4, 1.15), (0.4, 3.05), (-0.4, 3.05)][:: k]
    shape.quad("front_panel", *[(x, y, k * (END + 0.008)) for x, y in corners])


# ---------- 車内 ----------
WHITE, CREAM, GRAY, DARK, STONE = "#d9dad6", "#cfcdc6", "#8f9596", "#2b2e31", "#b9b6ae"
SEATS = {
    "up": {"seat": "#2b3f6d", "speck": ["#2a3d6a", "#2d4272", "#283a66", "#304676"], "back": "#2b3f6d", "weave": ["#2a3e6b", "#2c4070", "#293c69"]},
    "down": {"seat": "#6b2f63", "speck": ["#66305f", "#6c335f", "#602e60", "#70375f"], "back": "#5d2d5e", "weave": ["#5d2d5e", "#602e5f", "#5a2c5d"]},
}
for look in SEATS.values():
    look.update(cover="#d3d4cf", arm="#4a4d50", panel="#bfc1c0", foot="#3a3c3e", grip="#17191b", table="#8d9091", net="#303235")


def inner_wall(room, holes, z0, z1, low, high, depth, color, sill):
    """窓の穴の開いた内側の壁。holes は外の窓と同じ所。"""
    for s in (1, -1):
        cuts = [z0, *[(a[1] + b[0]) / 2 for a, b in zip(holes, holes[1:])], z1]
        for (a, b, split, y0, y1), c0, c1 in zip(holes, cuts, cuts[1:]):
            hole = rounded((a + b) / 2, (y0 + y1) / 2, b - a + 0.03, y1 - y0 + 0.03, 0.1)
            rim = rounded((a + b) / 2, (y0 + y1) / 2, b - a + 0.15, y1 - y0 + 0.13, 0.14)
            room.paint(color, lambda t, n: flank.ring(t, n, s, around(rim, c0, c1, low, high), rim, depth, None, -1))  # noqa: B023
            room.paint(sill, lambda t, n: flank.ring(t, n, s, rim, hole, depth, depth - 0.012, -1))  # noqa: B023
            room.paint(sill, lambda t, n: flank.reveal(t, n, s, hole, depth - 0.012, 0.026))  # noqa: B023
            if split:
                m = (a + b) / 2
                room.paint(GRAY, lambda t, n: flank.sheet(t, n, s, m - 0.025, m + 0.025, np.linspace(y0, y1, 5), 0.03, -1))  # noqa: B023


def hooks(room, z, y, depth):
    """壁の上の、吹き出し口と荷物掛け。"""
    for s in (1, -1):
        x = float(flank.curve(y)) - depth
        a, b = sorted((s * (x - 0.012), s * (x + 0.02)))
        room.box("#c4c6c4", (a, y - 0.05, z - 0.09), (b, y + 0.05, z + 0.09))
        for i in range(4):
            c, d = sorted((s * (x - 0.014), s * (x - 0.012)))
            room.box("#3f4346", (c, y - 0.037 + i * 0.021, z - 0.075), (d, y - 0.027 + i * 0.021, z + 0.075))
        for dz in (-0.2, 0.2):
            room.rod("#a9adae", (s * x, y + 0.02, z + dz), (s * (x - 0.035), y - 0.005, z + dz + 0.001), 0.008, 5)


def chamber(room, z0, z1, floor, side, ceiling, carpet, lamp):
    """床と、窓の下の壁と、天井。side は床から窓の壁までの断面、ceiling は [(x, y, 色)] の折れ線。"""
    x = side[0][0]
    room.quad(carpet, (-x, floor, z0), (-x, floor, z1), (x, floor, z1), (x, floor, z0))
    room.profile("#3a4048", side, z0, z1)  # 窓の下の、濃い色の腰壁
    room.profile("#8a8d8d", [(x - 0.004, floor + 0.002), (x - 0.004, floor + 0.07)], z0, z1)
    for a, b in zip(ceiling, ceiling[1:]):
        room.profile(b[2], [a[:2], b[:2]], z0, z1)
    lx, ly, lw = lamp  # 2本の灯り。前後に続く白い帯を、短い継ぎ目が区切る
    for s in (1, -1):
        a, b = sorted((s * (lx - lw / 2), s * (lx + lw / 2)))
        steps = np.arange(z0 + 0.05, z1 - 0.3, 1.22)
        for z in steps:
            end = min(z + 1.2, z1 - 0.05)
            room.quad((1.0, 1.0, 1.0), (a, ly, z), (b, ly, z), (b, ly, end), (a, ly, end))
        for e, way in ((a, -1), (b, 1)):
            room.box("#c9cbc9", (min(e, e + way * 0.02), ly - 0.012, z0), (max(e, e + way * 0.02), ly + 0.05, z1))


def partition(room, z, way, width, y0, y1, floor, screen=None):
    """客室の端の黒い壁と、まんなかの扉。width は、高さごとの横幅を返す。"""
    ys = np.linspace(y0, y1, 12)
    for s in (1, -1):
        for a, b in zip(ys, ys[1:]):
            corners = [(s * 0.37, a), (s * float(width(a)), a), (s * float(width(b)), b), (s * 0.37, b)]
            corners = corners if s * way > 0 else corners[::-1]
            room.quad(DARK, *[(x, y, z) for x, y in corners])
    room.wall("#1f2224", -0.37, 0.37, y0, y1, z - way * 0.05, way)  # 扉
    for s in (1, -1):
        room.box("#55595c", (min(s * 0.36, s * 0.385), floor, z - 0.05), (max(s * 0.36, s * 0.385), y1, z + 0.012))
    # 黄色い手すり
    rail = [(-0.24, floor + 1.22), (-0.2, floor + 1.0), (0.16, floor + 0.9)]
    for a, b in zip(rail, rail[1:]):
        room.rod("#f2c318", (*a, z + way * 0.05), (*b, z + way * 0.0501), 0.014, 7)
    if screen:
        room.box("#141618", (screen[0] - 0.2, screen[1] - 0.12, min(z, z + way * 0.04)), (screen[0] + 0.2, screen[1] + 0.12, max(z, z + way * 0.04)))


def screens(shape, z, way, x, y, wide=0.36, high=0.2):
    corners = [(x - way * wide / 2, y - high / 2), (x + way * wide / 2, y - high / 2), (x + way * wide / 2, y + high / 2), (x - way * wide / 2, y + high / 2)]
    corners = [(way * (a - x) * way + x, b) for a, b in corners]
    shape.quad("cabin_screen", *[(a, b, z) for a, b in corners], uv=[(0, 1), (1, 1), (1, 0), (0, 0)])


def stairs(room, k):
    """デッキから、2階（x の正の側）と1階（負の側）へ続く階段。"""
    z0, z1 = WALLS + 0.05, DECK + 0.18
    for s, goal in ((1, UPPER), (-1, LOWER)):
        n = 5
        for i in range(n):
            a, b = z1 - (i + 1) * (z1 - z0) / n, z1 - i * (z1 - z0) / n
            y = FLAT + (goal - FLAT) * (i + 1) / n
            low, high = sorted((k * a, k * b))
            x0, x1 = sorted((k * s * 0.04, k * s * 0.98))
            room.box("#6d5a46", (x0, y - 0.22, low), (x1, y, high))
            room.box("#e8bd1c", (x0, y - 0.02, min(k * b, k * b + k * 0.004)), (x1, y + 0.003, max(k * b, k * b + k * 0.004)))
        room.rod("#f2c318", (k * s * 0.95, FLAT + 0.85, k * z1), (k * s * 0.95, goal + 0.85, k * z0), 0.016, 7)
    room.box(DARK, (-0.03, LOWER, min(k * z0, k * z1)), (0.03, 3.6, max(k * z0, k * z1)))


def cabin(number):
    shape = Shape()
    room = Room(shape)
    up, down, rooms = layout(number)
    inside = lambda depth: (lambda y: flank.curve(y) - depth)  # noqa: E731
    # 2階
    skin = 0.075
    wall = lambda y, d=skin: float(flank.curve(y)) - d  # noqa: E731
    roof_line = [(wall(3.55), 3.55, WHITE), (wall(3.68), 3.68, WHITE), (0.96, 3.80, "#c2c5c5"), (0.56, 3.86, "#9fa4a6"), (0.555, 3.80, "#c9cbc9"), (0.535, 3.80, "#c9cbc9"), (0.385, 3.86, "#c9cbc9"), (0.28, 3.93, "#cfd0cc"), (0, 3.96, "#cfd0cc")]
    chamber(room, -WALLS, WALLS, UPPER, [(wall(UPPER), UPPER), (wall(2.66), 2.66)], roof_line, "#8d4038", (0.46, 3.835, 0.13))
    inner_wall(room, up, -WALLS, WALLS, 2.66, 3.55, skin, WHITE, CREAM)
    # 1階
    ceiling = 2.045
    chamber(room, -WALLS, WALLS, LOWER, [(wall(LOWER + 0.001), LOWER), (wall(0.7), 0.7), (wall(1.05), 1.05)], [(wall(1.96), 1.96, WHITE), (wall(2.0) - 0.03, 2.0, WHITE), (1.0, ceiling, "#c2c5c5"), (0.5, ceiling, "#c9cbc9"), (0, ceiling, "#cfd0cc")], "#8a6a4a", (0.52, ceiling - 0.012, 0.13))
    inner_wall(room, down, -WALLS, WALLS, 1.05, 1.96, skin, WHITE, CREAM)
    for s in (1, -1):  # 1階の通路の、黄色い縁
        room.box("#e2b81f", (min(s * 0.23, s * 0.25), LOWER, -WALLS), (max(s * 0.23, s * 0.25), LOWER + 0.006, WALLS))
    for z in np.arange(-3.6, 3.7, 1.8):
        hooks(room, z, 3.6, skin)
    # 座席
    for look, floor in (("up", UPPER), ("down", LOWER)):
        for s in (1, -1):
            model, total = bench(SEATS[look], 2, *((0.445, 0.05) if look == "up" else (0.43, 0.045)), 1.13, -s, "rod")
            for i in range(8):
                room.stamp(model, s * ((0.3 if look == "up" else 0.255) + total / 2), floor, (i - 3.5) * 0.98 - 0.02)
    for way in (1, -1):
        partition(room, way * WALLS, -way, lambda y: flank.curve(y) - 0.02 if y < 3.7 else np.interp(y, (3.7, 3.96), (1.17, 0.4)), UPPER, 3.96, UPPER, (-0.62, 3.52))
        screens(shape, way * WALLS - way * 0.045, -way, -0.62, 3.52)
        partition(room, way * WALLS, -way, inside(0.03), LOWER, ceiling, LOWER, (-0.62, 1.78))
        screens(shape, way * WALLS - way * 0.045, -way, -0.62, 1.78)
        stairs(room, way)
    # 両端の平屋
    for k in (1, -1):
        near, far = 6.18, 9.62 if k > 0 else 8.62
        z0, z1 = sorted((k * near, k * far))
        line = [(wall(3.12), 3.12, WHITE), (1.24, 3.33, WHITE), (0.62, 3.40, "#c2c5c5"), (0.36, 3.40, "#c9cbc9"), (0, 3.42, "#cfd0cc")]
        chamber(room, z0, z1, FLAT, [(wall(FLAT), FLAT), (wall(1.5), 1.5), (wall(1.86), 1.86)], line, "#8a6a4a", (0.5, 3.385, 0.13))
        list_ = [(*w, 2.01, 2.95) for w in rooms[k] if w[0] > -8.9]
        inner_wall(room, list_, z0, z1, 1.86, 3.12, skin, STONE, CREAM)
        for i in range(3 if k > 0 else 2):
            for s in (1, -1):
                model, total = bench(SEATS["up"], 2, 0.445, 0.05, 1.13, -s, "rod")
                room.stamp(model, s * (0.3 + total / 2), FLAT, k * (6.95 + i * 0.98) - 0.05)
        for z, way in ((z0, 1), (z1, -1)):
            partition(room, z, way, lambda y: flank.curve(y) - 0.03, FLAT, 3.42, FLAT, (-0.7, 2.98) if abs(z) < 7 else None)
            if abs(z) < 7:
                screens(shape, z + way * 0.045, way, -0.7, 2.98)
        # デッキ
        a, b = sorted((k * (DECK + 0.18), k * near))
        x = wall(FLAT)
        room.quad("#6b6d6e", (-x, FLAT, a), (-x, FLAT, b), (x, FLAT, b), (x, FLAT, a))
        room.quad("#cfd0cc", (-1.3, 3.36, a), (1.3, 3.36, a), (1.3, 3.36, b), (-1.3, 3.36, b))
        room.quad((1.0, 1.0, 1.0), (-0.3, 3.345, k * 5.72 - 0.08), (0.3, 3.345, k * 5.72 - 0.08), (0.3, 3.345, k * 5.72 + 0.08), (-0.3, 3.345, k * 5.72 + 0.08))
        for s in (1, -1):  # 扉の両脇の壁
            for c0, c1 in ((a, k * DOOR - 0.44), (k * DOOR + 0.44, b)):
                room.paint(STONE, lambda t, n: flank.sheet(t, n, s, c0, c1, span(FLAT, 3.3), 0.09, -1))  # noqa: B023
            room.paint(STONE, lambda t, n: flank.sheet(t, n, s, a, b, span(3.05, 3.36), 0.09, -1))  # noqa: B023
        room.wall(DARK, -1.36, 1.36, FLAT, 3.4, k * (near - 0.03), -k)
        # 階段の側の壁。上がり口と下り口のまわり
        room.wall("#3a3e42", -1.36, 1.36, 3.1, 3.4, k * (DECK + 0.19), k)
        for s in (1, -1):
            room.wall("#3a3e42", min(s * 1.0, s * 1.36), max(s * 1.0, s * 1.36), FLAT, 3.1, k * (DECK + 0.19), k)
    return shape


def screen_image():
    """デッキ寄りの壁の画面。次の駅の案内。"""
    from build_e235 import letters as picture

    return picture([("つぎは", 44, 90, "#ffd84a"), ("川 崎", 108, 340, "#ffffff")], 512, 288, "#12325a")


def main():
    doc, _ = load(SOURCE)
    known = {m["name"]: m for m in doc["materials"]}
    data = SOURCE.read_bytes()
    head = int.from_bytes(data[12:16], "little")
    view = doc["bufferViews"][doc["images"][0]["bufferView"]]
    first = 28 + head + view.get("byteOffset", 0)
    board = data[first : first + view["byteLength"]]  # 行先表示器の絵。アプリが、列車の行先に差し替える
    picture = screen_image()
    names = ("Car4", "Car5")
    outside = {n: body(int(n[-1])).parts for n in names}
    inside = {n: cabin(int(n[-1])).parts for n in names}
    looks = [m for m in doc["materials"]]
    looks += [{"name": n, "doubleSided": True, "pbrMetallicRoughness": {"baseColorFactor": linear(c), "metallicFactor": m, "roughnessFactor": r}} for n, (c, m, r) in LOOKS.items()]
    known["band_yellow"]["pbrMetallicRoughness"]["baseColorFactor"] = linear("#ee7d1c")
    known["band_orange"]["pbrMetallicRoughness"]["baseColorFactor"] = linear("#2c8a4b")
    looks.append({"name": "cabin_screen", "doubleSided": True, "pbrMetallicRoughness": {"baseColorFactor": [0, 0, 0, 1], "metallicFactor": 0, "roughnessFactor": 0.4}, "emissiveFactor": [1, 1, 1], "emissiveTexture": {"index": 0}})
    for path, cars, images in ((OUT, outside, [board]), (OUT.with_name(f"{OUT.stem}-cabin.glb"), inside, [picture])):
        made = {
            "asset": {"version": "2.0", "generator": "e233-green build_green.py"}, "scene": 0, "scenes": [{"nodes": [0]}],
            "nodes": [{"name": "E233_Green", "children": [1, 2]}, *[{"name": n, "mesh": i} for i, n in enumerate(names)]],
            "meshes": [{"name": f"{n}_{path.stem}"} for n in names], "materials": looks, "samplers": [{}],
        }
        for parts in cars.values():
            for name, part in parts.items():
                if name not in ("display", "cabin_screen"):
                    part.pop("TEXCOORD_0", None)
        save(path, made, list(cars.values()), images)
        print(f"{path.name}: {path.stat().st_size / 1e6:.2f} MB, triangles", {k: sum(len(p["POSITION"]) for p in v.values()) for k, v in cars.items()}, flush=True)


main()
