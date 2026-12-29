"""南武線の E233系のモデルから、京急 1000形（2代）1600番台のモデルを作る。18 m・片側3扉・標準軌。

使い方: blender -b --factory-startup -P scripts/build_keikyu_train.py -- e233-nambu-6cars.glb keikyu-1000.glb

窓・扉・座席・つり革・床下は元の部品を使い、前後の位置を並べ替えて3扉にする。元の4つの扉のうち、内側の2つを
中央でつないで1つにする。前面・スカート・塗り分けは新しく作る。
前面の寸法は、公開されている写真（Commons の KEIKYU N1000 SERIES 1631- 20181218 ほか）の画素を測って決めた。
座標とノード名の決まりは build_e235.py と同じ。
"""

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_e235 import OUT, SEAT, SOURCE, Shape, cut, letters, linear, load, put, save, take  # noqa: E402

RED, CREAM, WHITE = "#b5102a", "#efe6d2", "#f4f1ea"
MOQUETTE = (0.36, 0.022, 0.05)  # 座席の色（頂点の色、線形）
# 前後の位置の対応 (元, 先)。扉の前後 0.9 m は形を変えない。app/stock.js の stretch と同じ値
SPAN = np.array([(2.47, 0), (3.37, 0.9), (6.51, 4.755), (8.31, 6.555), (9.75, 8.75), (10.75, 9.75)])
LONG = 8.75 / 9.75  # 屋根と床下の縮め方
JOIN = 6.555  # 先頭車で、客室（中間車の部品）と運転台をつなぐ所
CAB = np.array([(6.9, JOIN), (9.3, 8.5), (10.5, 9.7)])  # 運転台の前後の位置の対応
FACE = 8.5  # ここから前が、前面の部品
CREAM_Y = 1.83, 3.02  # クリーム色の下と上の高さ
POST = 8.45  # 車端の赤い柱の始まり
CREW = 7.02  # 先頭車のクリーム色の前の端。乗務員室の扉の手前
SKIN = np.array([(1.0, 1.40), (1.12, 1.409), (1.2, 1.424), (1.4, 1.454), (1.6, 1.471), (1.75, 1.475), (1.97, 1.47), (2.4, 1.46), (2.9, 1.448), (3.09, 1.444), (3.32, 1.434)])  # E233系の側面 (高さ, 幅の半分)
HALF = 1.405


def side(y):
    """京急の車体の、高さ y での幅の半分。"""
    return HALF - 0.0138 * np.clip(np.asarray(y, float) - 1.2, 0, None)


# ---------- 前後の並べ替え ----------
def blobs(part):
    """つながった三角形の組の番号と、組ごとの三角形の範囲。"""
    p = part["POSITION"]
    _, index = np.unique(p.reshape(-1, 3).round(3), axis=0, return_inverse=True)
    index = index.reshape(-1, 3)
    root = np.arange(index.max() + 1)
    while True:
        low = root[index].min(1)
        new = root.copy()
        np.minimum.at(new, index.ravel(), np.repeat(low, 3))
        new = new[new]
        if (new == root).all():
            break
        root = new
    _, group = np.unique(root[index[:, 0]], return_inverse=True)
    low, high = np.full((group.max() + 1, 3), np.inf), np.full((group.max() + 1, 3), -np.inf)
    np.minimum.at(low, group, p.min(1))
    np.maximum.at(high, group, p.max(1))
    return group, low, high


def pick(part, chosen):
    return {k: v[chosen] for k, v in part.items()}


def join(*list_):
    return {k: np.concatenate([p[k] for p in list_]) for k in list_[0]}


def spread(z):
    return np.sign(z) * np.interp(np.abs(z), *SPAN.T)


def saloon(name, part):
    """中間車の部品を、3扉の並びに直す。"""
    part = {k: v.copy() for k, v in part.items()}
    group, low, high = blobs(part)
    p = part["POSITION"]
    if name in ("roof", "underfloor"):
        flat = np.ones(len(p), bool)
    else:
        flat = ((low[:, 1] > 3.4) | (high[:, 1] < 1.08))[group]
    p[flat, :, 2] = squeeze(p[flat, :, 2])
    board = (~flat) & (name in ("display", "clear_glass", "lamp", "front_panel")) & ((np.abs(low[:, 2]) < 1.1) & (np.abs(high[:, 2]) < 1.1))[group]
    p[board, :, 2] += 2.83  # 側面の行先表示器は、扉と扉の間の窓の上へ
    small = (~flat) & (~board) & (name == "interior") & (high[:, 2] - low[:, 2] < 0.3)[group]  # つり革などは形を保つ
    center = ((low[:, 2] + high[:, 2]) / 2)[group]
    keep = small & (np.abs(center) > 2.47)
    p[keep, :, 2] += (spread(center) - center)[keep, None]
    rest = pick(part, ~flat & ~board & ~small)
    made = [pick(part, flat | board | keep)]
    for s in (1, -1):  # 中央の扉は、2つの扉の外側の半分どうしをつなぐ
        half = cut(rest, 2, s * 2.47)
        half = pick(half, s * half["POSITION"][:, :, 2].mean(1) > 2.47)
        z = half["POSITION"][:, :, 2]
        half["POSITION"][:, :, 2] = s * np.maximum(np.interp(np.abs(z), *SPAN.T), 0.0005)
        made.append(half)
    return join(*made)


def squeeze(z):
    return np.where(np.abs(z) < 9.75, z * LONG, z - np.sign(z))


def lead(middle, front):
    """先頭車。客室は中間車から、運転台・床下・屋根は元の先頭車から取る。"""
    out = {}
    for name, part in middle.items():
        if name in ("roof", "underfloor", "equipment"):
            continue
        part = cut(part, 2, JOIN)
        put(out, name, pick(part, part["POSITION"][:, :, 2].mean(1) < JOIN))
    for name, part in front.items():
        part = {k: v.copy() for k, v in part.items()}
        p = part["POSITION"]
        group, low, high = blobs(part)
        flat = np.ones(len(p), bool) if name in ("roof", "underfloor") else ((low[:, 1] > 3.4) | (high[:, 1] < 1.08))[group]
        flat |= (name == "equipment") & (p[:, :, 2].max(1) < 6.9)
        z = p[:, :, 2]
        body = cut(pick(part, ~flat), 2, 6.9)
        body = pick(body, body["POSITION"][:, :, 2].mean(1) > 6.9)
        body["POSITION"][:, :, 2] = np.maximum(np.interp(body["POSITION"][:, :, 2], *CAB.T), JOIN + 0.0005)
        z[flat] = np.where(z[flat] > 0, np.where(z[flat] < 9.3, z[flat] * (FACE / 9.3), z[flat] - 0.8), squeeze(z[flat]))
        for piece in (pick(part, flat), body):
            if len(piece["POSITION"]):
                put(out, name, {k: piece[k] for k in out[name]} if name in out else piece)
    return out


def slim(parts):
    for part in parts.values():
        p = part["POSITION"]
        p[:, :, 0] *= side(p[:, :, 1]) / np.interp(p[:, :, 1], *SKIN.T)


def dye(parts, front):
    """側面を、赤とクリーム色に塗り分ける。"""
    skin = [take(parts, name, np.ones(len(parts[name]["POSITION"]), bool)) for name in ("band_brown", "band_orange", "band_yellow") if name in parts]
    p = parts["stainless"]["POSITION"]
    outer = (np.abs(p[:, :, 0]).min(1) > 1.2) & (p[:, :, 1].min(1) > 0.94) & (p[:, :, 1].max(1) < 3.42)
    sill = (p[:, :, 1].max(1) < 1.16) & (np.abs(p[:, :, 0]).max(1) > 1.42)  # 扉の下の踏み板は、銀色のまま
    skin = join(*skin, take(parts, "stainless", outer & ~sill))
    ends = (-POST, CREW if front else POST)
    for axis, value in ((1, CREAM_Y[0]), (1, CREAM_Y[1]), (2, ends[0]), (2, ends[1])):
        skin = cut(skin, axis, value)
    c = skin["POSITION"].mean(1)
    cream = (c[:, 1] > CREAM_Y[0]) & (c[:, 1] < CREAM_Y[1]) & (c[:, 2] > ends[0]) & (c[:, 2] < ends[1])
    put(parts, "band_yellow", pick(skin, cream))
    put(parts, "band_orange", pick(skin, ~cream))


# ---------- 前面 ----------
ROUND = 0.1  # 側面と屋根から前面へ回る丸みの半径
SECTION = [(0, 3.656), (0.2, 3.654), (0.4, 3.648), (0.6, 3.638), (0.8, 3.618), (0.98, 3.585), (1.1, 3.545), (1.19, 3.49), (1.25, 3.44), (1.3, 3.385), (1.34, 3.32), (1.364, 3.25), (1.372, 3.17), (1.3815, 2.9), (1.39, 2.3), (1.4, 1.6), (HALF, 1.2), (HALF, 0.97), (1.395, 0.95), (0.7, 0.95), (0, 0.95)]


def nose(x, y):
    """前面のいちばん前の面の z。窓から上が後ろへ傾き、左右は丸い。"""
    x, y = np.asarray(x, float), np.asarray(y, float)
    return 8.95 - 0.13 * (np.clip(y - 1.9, 0, None) / 1.75) ** 1.4 - 0.1 * (np.abs(x) / 1.3) ** 2.4


def inset(points, d):
    x, y = np.asarray(points, float).T
    return np.column_stack([x * (1 - d / HALF), np.where(y > 2.3, 2.3 + (y - 2.3) * (1 - d / 1.35), y)])


INNER = inset(SECTION, ROUND)
RIM = INNER[: len(INNER) - 3]


def half(y):
    """丸みの内側の、高さ y での幅の半分。"""
    return np.interp(-np.asarray(y, float), -RIM[:, 1], RIM[:, 0])


def black(y):
    """黒い面の、高さ y での幅の半分。上の角だけ丸い。"""
    y = np.asarray(y, float)
    up = np.clip(y - 3.13, 0, 0.32)
    return np.minimum(1.285 - 0.32 + np.sqrt(np.clip(0.32**2 - up**2, 0, None)), half(y) - 0.004)


def white(y):
    """白い帯の幅の半分。下の角だけ丸い。"""
    down = np.clip(1.89 - np.asarray(y, float), 0, 0.3)
    return 1.26 - 0.3 + np.sqrt(np.clip(0.3**2 - down**2, 0, None))


def ahead(p):
    return np.array([0, 0, 1.0]) + 0 * p


def face(shape):
    outward = lambda p: p - np.array([0, 2.3, 7.9])  # noqa: E731

    def ring(points, back, t=None):
        if t is None:
            return np.column_stack([points, np.full(len(points), back)])
        p = inset(points, ROUND * (1 - np.cos(t)))
        return np.column_stack([p, nose(*p.T) - ROUND * (1 - np.sin(t))])

    whole = [(-x, y) for x, y in SECTION[1:-1][::-1]] + SECTION
    shape.grid("front_red", [ring(whole, FACE - 0.002), ring(whole, FACE + 0.12), *[ring(whole, 0, t) for t in np.linspace(0, np.pi / 2, 9)]], outward)
    small = inset(whole, ROUND * 0.9)
    shape.grid("cab", [np.column_stack([small, np.full(len(small), FACE - 0.01)]), np.column_stack([small, nose(*small.T) - 0.02])], lambda p: np.array([0, 2.3, 8.7]) - p)
    shape.grid("front_red", [ring(whole, FACE - 0.002), np.column_stack([small, np.full(len(small), FACE)])], lambda p: -ahead(p))

    def panel(name, rows, x0, x1, lift=0.0):
        rows = np.asarray(rows, float)
        a, b = (np.asarray(x(rows) if callable(x) else np.full(len(rows), x), float) for x in (x0, x1))
        cols = max(1, round(float((b - a).max()) / 0.12))
        x = np.linspace(a, b, cols + 1, axis=1)
        y = np.repeat(rows[:, None], cols + 1, 1)
        shape.grid(name, np.stack([x, y, nose(x, y) + lift], 2), ahead)

    minus = lambda f: lambda y: -f(y)  # noqa: E731
    # 裾の赤、白い帯、黒い面、額の赤
    panel("front_red", [0.95, 1.1, 1.25, 1.4, 1.59], minus(half), half)
    arc = 1.89 - 0.3 * np.cos(np.linspace(0, np.pi / 2, 9))
    band = [*arc, 1.95, 1.995]
    panel("front_white", band, minus(white), white)
    panel("front_red", band, minus(half), minus(white))
    panel("front_red", band, white, half)
    turn = 3.13 + 0.32 * np.sin(np.linspace(0, np.pi / 2, 10))
    rows = np.array([1.995, 2.2, 2.4, 2.6, 2.8, 3.0, *turn])
    panel("front_red", rows, minus(half), minus(black))
    panel("front_red", rows, black, half)
    x = np.linspace(-1, 1, 25) * half(3.45)
    roof = np.interp(np.abs(x), *INNER[: int(np.argmin(INNER[:, 1] > 3.3)) + 1].T)
    shape.grid("front_red", [np.column_stack([x, y, nose(x, y)]) for y in 3.45 + (np.maximum(roof, 3.45) - 3.45) * np.linspace(0, 1, 3)[:, None]], ahead)
    door, wide = (-1.187, -0.436), (-0.32, 1.262)
    base, top = 1.995, 3.03
    panel("front_panel", [base, 2.035], minus(black), black)
    middle = np.linspace(2.035, top, 7)
    panel("front_panel", middle, minus(black), door[0])
    panel("front_panel", middle, door[1], wide[0])
    panel("front_panel", middle, wide[1], black)
    panel("front_panel", [2.955, top], door[0], door[1])
    panel("front_panel", [2.035, 2.07], wide[0], wide[1])
    panel("front_panel", [top, 3.08, *turn], minus(black), black)
    panel("front_glass", np.linspace(2.035, 2.955, 7), door[0] - 0.004, door[1] + 0.004, -0.014)
    panel("front_glass", np.linspace(2.07, top, 7), wide[0] - 0.004, wide[1] + 0.004, -0.014)
    # 窓のゴムの縁
    for (x0, x1), (y0, y1) in ((door, (2.035, 2.955)), (wide, (2.07, top))):
        for a, b, c, d in ((x0 - 0.014, x1 + 0.014, y0 - 0.014, y0), (x0 - 0.014, x1 + 0.014, y1, y1 + 0.014), (x0 - 0.014, x0, y0, y1), (x1, x1 + 0.014, y0, y1)):
            panel("cab_dark", np.linspace(c, d, 2 if d - c < 0.1 else 7), a, b, 0.004)
    # 貫通扉の継ぎ目
    for s, low in ((-0.384, 1.09), (-1.205, 1.09)):
        panel("cab_dark", np.linspace(low, 3.03, 12), s - 0.005, s + 0.005, 0.003)
    for y in (1.09, 3.03):
        panel("cab_dark", [y - 0.005, y + 0.005], -1.205, -0.384, 0.003)

    def plate(name, x0, x1, y0, y1, lift, cols=1, crop=0.0):
        x = np.linspace(x0, x1, cols + 1)
        points = [[(a, y, float(nose(a, y)) + lift) for a in x] for y in (y1, y0)]
        shape.grid(name, points, ahead, [[((a - x0) / (x1 - x0), v) for a in x] for v in (crop, 1 - crop)])

    plate("display", -0.62, 0.89, 3.075, 3.355, 0.004, 10, 0.13)
    plate("front_number", -0.83, -0.42, 1.70, 1.86, 0.004, 3)
    plate("front_type", 0.33, 1.15, 1.685, 1.925, 0.004, 6)

    def fan(name, points, lift):
        ring = np.array([*points, points[0]])
        shape.grid(name, [np.column_stack([p, nose(*p.T) + lift]) for p in (np.repeat(np.mean(points, 0)[None], len(ring), 0), ring)], ahead)

    def hoop(name, points, grow, lift):
        c = np.mean(points, 0)
        big, inner = c + (points - c) * grow, points
        shape.grid(name, [np.column_stack([q, nose(*q.T) + lift]) for q in (big, inner)], ahead, loop=True)

    def oval(cx, cy, a, b, power=2.0, n=28):
        t = np.linspace(0, 2 * np.pi, n, endpoint=False)
        c, d = np.cos(t), np.sin(t)
        return np.column_stack([cx + a * np.sign(c) * np.abs(c) ** (2 / power), cy + b * np.sign(d) * np.abs(d) ** (2 / power)])

    for s in (1, -1):
        # 額の前照灯。四角い枠の中に、丸い灯
        case = oval(s * 1.09, 3.165, 0.115, 0.095, 7)
        fan("cab_dark", case, 0.004)
        hoop("equipment", case, 1.06, 0.006)
        fan("headlight", oval(s * 1.09, 3.165, 0.07, 0.07), 0.008)
        # 裾の灯。横長の楕円の中で、内側が尾灯、外側が補助の前照灯
        case = oval(s * 0.91, 1.317, 0.215, 0.1, 3.2)
        fan("cab_dark", case, 0.004)
        hoop("equipment", case, 1.05, 0.006)
        fan("headlight", oval(s * 1.02, 1.317, 0.058, 0.06, 4), 0.008)
        fan("taillight", oval(s * 0.85, 1.317, 0.085, 0.062, 4), 0.008)
    # ワイパー
    for root, tip, blade in (((-0.8, 2.012), (-1.0, 2.33), ((-1.12, 2.43), (-0.8, 2.05))), ((0.72, 2.04), (0.95, 2.13), ((0.4, 2.075), (1.2, 2.14)))):
        a, b, c, d = (np.array([*q, float(nose(*q)) + 0.03]) for q in (root, tip, *blade))
        shape.rod("underfloor", a, b, 0.009, 5)
        shape.rod("underfloor", c - (0, 0, 0.014), d - (0, 0, 0.014), 0.008, 5)
        shape.rod("underfloor", a - (0, 0, 0.03), a + (0, 0.0001, 0.012), 0.022, 8)


def skirt(shape):
    """明るい灰色のスカート。連結器の前が大きく開き、下に横桟が渡る。"""
    outer = lambda y: 1.29 - 0.22 * np.clip((0.5 - y) / 0.33, 0, 1)  # noqa: E731
    inner = lambda y: 0.63 - 0.06 * np.clip((0.40 - y) / 0.06, 0, 1) ** 2  # noqa: E731
    front = lambda x, y: 8.86 - 0.13 * (np.abs(x) / 1.3) ** 3 - 0.05 * np.clip((0.5 - y) / 0.33, 0, 1) ** 2  # noqa: E731

    def sheet(rows, x0, x1, cols):
        y = np.repeat(np.asarray(rows, float)[:, None], cols + 1, 1)
        x = np.linspace(x0(y[:, 0]), x1(y[:, 0]), cols + 1, axis=1)
        shape.grid("skirt", np.stack([x, y, front(x, y)], 2), ahead)

    rows = [0.34, 0.37, 0.40, 0.5, 0.66, 0.8, 0.945]
    for s in (1, -1):
        sheet(rows, lambda y, s=s: s * inner(y), lambda y, s=s: s * outer(y), 6)
        y = np.array([0.17, 0.25, *rows])
        x = s * outer(y)
        shape.grid("skirt", [np.column_stack([x, y, front(x, y)]), np.column_stack([x, y, np.full(len(y), 8.2)])], lambda p, s=s: np.array([s, 0, 0.0]) + 0 * p)
        tall = np.array(rows)
        x = s * inner(tall)
        shape.grid("skirt", [np.column_stack([x, tall, front(x, tall)]), np.column_stack([x, tall, front(x, tall) - 0.05])], lambda p, s=s: np.array([-s, 0, 0.0]) + 0 * p)
        for cx, cy in ((1.12, 0.84), (1.05, 0.33), (0.72, 0.84)):  # 取り付けのボルト
            z = float(front(cx, cy))
            shape.rod("underfloor", (s * cx, cy, z - 0.01), (s * cx, cy + 0.0001, z + 0.012), 0.018, 8)
        shape.box("skirt", (s * 0.46 - 0.05, 0.68, 8.7), (s * 0.46 + 0.05, 0.9, 8.78))  # 電気連結器の横の栓受け
        shape.box("underfloor", (s * 0.46 - 0.028, 0.72, 8.78), (s * 0.46 + 0.028, 0.86, 8.785))
    sheet([0.17, 0.25, 0.34], lambda y: -outer(y), outer, 14)
    shape.box("skirt", (-0.6, 0.62, 8.62), (0.6, 0.66, 8.70))


def rebuild(parts, lit):
    """先頭車の前面を作り替える。lit は、前照灯が点いている車両（1号車）なら True。"""
    for name in ("front_pillar", "front_lower", "front_glass", "headlight", "headlight_off", "taillight", "taillight_on"):
        parts.pop(name, None)
    limit = FACE - 0.01
    for name in ("front_panel", "clear_glass", "display", "band_orange", "band_yellow", "band_brown"):
        if name in parts:
            take(parts, name, parts[name]["POSITION"][:, :, 2].min(1) > limit)
    p = parts["equipment"]["POSITION"]
    take(parts, "equipment", ((p[:, :, 2].min(1) > 8.14) & (p[:, :, 1].max(1) < 0.75)) | ((p[:, :, 2].min(1) > 8.8) & (p[:, :, 1].min(1) > 1.9)))
    p = parts["underfloor"]["POSITION"]
    take(parts, "underfloor", (p[:, :, 2].min(1) > 9.0) & (np.abs(p[:, :, 0]).min(1) > 0.75))
    for name in ("underfloor", "equipment"):
        p = parts[name]["POSITION"]
        take(parts, name, (p[:, :, 2].max(1) > 8.7) & (p[:, :, 1].min(1) < 0.6))
    p = parts["cab"]["POSITION"]
    p[:, :, 2] = np.minimum(p[:, :, 2], nose(p[:, :, 0], p[:, :, 1]) - 0.06)


def finish(parts, lit):
    shape = Shape()
    face(shape)
    skirt(shape)
    swap = {} if lit else {"headlight": "headlight_off", "taillight": "taillight_on"}
    for name, part in shape.parts.items():
        name = swap.get(name, name)
        if name not in ("display", "front_number", "front_type"):
            part.pop("TEXCOORD_0", None)
        put(parts, name, part)


def widen(parts):
    """台車を標準軌にする。車輪を外へ寄せ、台車の枠はわずかに広げる。"""
    for part in parts.values():
        x = part["POSITION"][:, :, 0]
        part["POSITION"][:, :, 0] = np.sign(x) * np.interp(np.abs(x), (0, 0.42, 0.66, 1.23), (0, 0.604, 0.844, 1.3))


def main():
    doc, meshes = load(SOURCE)
    names = [m["name"] for m in doc["meshes"]]
    at = {n: names.index(n) for n in ("Car_Lead", "Car_Lead_Tail", "Car_Middle", "Bogie")}
    middle = {name: saloon(name, part) for name, part in meshes[at["Car_Middle"]].items()}
    made = {}
    for name in ("Car_Lead", "Car_Lead_Tail"):
        made[name] = lead(middle, meshes[at[name]])
        rebuild(made[name], name == "Car_Lead")
    made["Car_Middle"] = {k: {a: b.copy() for a, b in v.items()} for k, v in middle.items()}
    for name, parts in made.items():
        slim(parts)
        dye(parts, name != "Car_Middle")
        color = parts["interior"]["COLOR_0"]
        color[np.abs(color - SEAT[0]).max(2) < 0.01] = MOQUETTE
        if name != "Car_Middle":
            finish(parts, name == "Car_Lead")
        meshes[at[name]] = parts
    widen(meshes[at["Bogie"]])
    looks = {m["name"]: m for m in doc["materials"]}
    looks["band_yellow"]["pbrMetallicRoughness"].update(baseColorFactor=linear(CREAM), metallicFactor=0, roughnessFactor=0.35)
    looks["band_orange"]["pbrMetallicRoughness"].update(baseColorFactor=linear(RED), metallicFactor=0, roughnessFactor=0.3)
    looks["taillight"]["pbrMetallicRoughness"]["baseColorFactor"] = linear("#3a0c0c")
    for name, color, rough in (("front_red", RED, 0.28), ("front_white", WHITE, 0.3), ("skirt", "#c3c6c8", 0.45), ("cab_dark", "#0b0c0d", 0.5)):
        doc["materials"].append({"name": name, "doubleSided": True, "pbrMetallicRoughness": {"baseColorFactor": linear(color), "metallicFactor": 0, "roughnessFactor": rough}})
    for i, name in enumerate(("front_number", "front_type"), 1):
        doc["materials"].append({"name": name, "doubleSided": True, "pbrMetallicRoughness": {"baseColorTexture": {"index": i}, "metallicFactor": 0, "roughnessFactor": 0.3}})
    doc["asset"]["generator"] = "keikyu-1000 build_keikyu_train.py"
    for node in doc["nodes"]:
        x, y, z = node.get("translation", (0, 0, 0))
        if "Bogie" in node["name"]:
            node["translation"] = [x, y, np.sign(z) * 6.0]
        elif "Pantograph" in node["name"]:
            node["translation"] = [x, y, z * LONG]
        elif node["name"].startswith("Car"):
            node["translation"] = [x, y, z * 0.9]
        elif node["name"].startswith("E233"):
            node["name"] = "Keikyu_1000_6cars"
    ink = "#2a2b2e"
    images = [letters([("普通", 100, 143, "#ffffff"), ("浦賀", 180, 640, "#ffffff")]), letters([("601", 78, 128, ink)], 256, 100, WHITE, 0.25, 0, 70), letters([("1000", 122, 256, ink)], 512, 150, WHITE, 0.3, 5, 128)]
    save(OUT, doc, meshes, images)
    print(f"{OUT.name}: {OUT.stat().st_size / 1e6:.2f} MB, triangles {sum(len(p['POSITION']) for m in meshes for p in m.values())}", flush=True)


main()
