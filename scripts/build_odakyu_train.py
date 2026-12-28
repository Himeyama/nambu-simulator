"""南武線の E233系のモデルから、小田急 4000形（2代）のモデルを作る。4000形は E233系をもとに作られた車両なので、床下・台車・車内は元のまま使う。

使い方: blender -b --factory-startup -P scripts/build_odakyu_train.py -- e233-nambu-6cars.glb odakyu-4000.glb

変えるのは、車体の幅（2.95 m の裾を絞った形から、2.77 m のまっすぐな側面へ）、前面、スカート、側面の帯、行先表示器の絵、座席の色。
前面の割り付けは、真正面から撮った写真（Commons の Odakyu 4000 Zushi 20070522）の画素を測って決めた。
座標とノード名の決まりは build_e235.py と同じ。
"""

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_e235 import FACE, OUT, SEAT, SOURCE, Shape, letters, linear, load, put, save, take  # noqa: E402

BLUE, BAND, SILVER, GRAY = "#2b86dc", "#2f66b8", "#a4a8aa", "#7d7c78"  # 前面の青、側面の帯、前面の角、前面の裾
HALF = 1.385  # 車体の幅の半分
SKIN = np.array([(1.0, 1.40), (1.12, 1.409), (1.2, 1.424), (1.4, 1.454), (1.6, 1.471), (1.75, 1.475), (1.97, 1.47), (2.4, 1.46), (2.9, 1.448), (3.09, 1.444), (3.32, 1.434)])  # E233系の側面 (高さ, 幅の半分)
PX, MID, LOW, HIGH = 0.0036, 685, 1481, 0.00353  # 写真の1画素の幅 (m)、中心の列、スカートの下端の行、1画素の高さ (m)


def at(px, py):
    """写真の画素から (x, y) へ。"""
    return (px - MID) * PX, 0.195 + (LOW - py) * HIGH


def slim(parts):
    """側面をまっすぐにして、幅を 2.77 m にする。"""
    for part in parts.values():
        p = part["POSITION"]
        p[:, :, 0] *= HALF / np.interp(p[:, :, 1], *SKIN.T)


def dye(parts):
    """帯は窓の下の1本だけ。窓の上の帯は、車体の地の色に戻す。"""
    put(parts, "stainless", take(parts, "band_yellow", parts["band_yellow"]["POSITION"][:, :, 1].min(1) > 2.5))
    for name in ("band_yellow", "band_brown"):
        put(parts, "band_orange", take(parts, name, np.ones(len(parts[name]["POSITION"]), bool)))


# ---------- 前面 ----------
ROUND = 0.12  # 側面と屋根から前面へ回る丸みの半径
CORNER = (1.336, 3.41)  # 屋根の青と、角の銀の境目
SECTION = [(0, 3.656), (0.2, 3.654), (0.4, 3.648), (0.6, 3.638), (0.8, 3.618), (0.98, 3.585), (1.12, 3.54), (1.22, 3.49), (1.29, 3.45), CORNER, (1.367, 3.37), (1.385, 3.31), (1.385, 3.0), (1.385, 2.3), (1.385, 1.7), (1.385, 1.2), (1.385, 0.96), (1.375, 0.945), (0.7, 0.945), (0, 0.945)]


def nose(x, y):
    """前面のいちばん前の面の z。上のほうがわずかに後ろへ傾き、左右はゆるく丸い。"""
    x, y = np.asarray(x, float), np.asarray(y, float)
    return 9.8 - 0.06 * (np.clip(y - 1.6, 0, None) / 1.9) ** 2 - 0.05 * (x / 1.265) ** 2


def inset(points, d):
    x, y = np.asarray(points, float).T
    return np.column_stack([x * (1 - d / HALF), np.where(y > 2.3, 2.3 + (y - 2.3) * (1 - d / 1.35), y)])


INNER = inset(SECTION, ROUND)
SIDE = INNER[SECTION.index(CORNER) : SECTION.index((1.375, 0.945))]
TOP = INNER[: SECTION.index(CORNER) + 1]
EDGE = TOP[-1]  # 黒い面の上の角


def half(y):
    """平らな面の、高さ y での幅の半分。"""
    return np.interp(-np.asarray(y, float), -SIDE[:, 1], SIDE[:, 0])


def brow(x):
    """黒い面の上の縁。中央が高い。"""
    return 3.39 - (3.39 - EDGE[1]) * (np.asarray(x, float) / EDGE[0]) ** 2


def ahead(p):
    return np.array([0, 0, 1.0]) + 0 * p


def face(shape):
    outward = lambda p: p - np.array([0, 2.3, 8.6])  # noqa: E731
    split = SECTION.index(CORNER)
    turns = np.linspace(0, np.pi / 2, 8)

    def ring(points, back, t=None):
        if t is None:
            return np.column_stack([points, np.full(len(points), back)])
        p = inset(points, ROUND * (1 - np.cos(t)))
        return np.column_stack([p, nose(*p.T) - ROUND * (1 - np.sin(t))])

    mirror = lambda points: [(-x, y) for x, y in points[::-1]]  # noqa: E731
    top = mirror(SECTION[1 : split + 1]) + SECTION[: split + 1]
    right, left = SECTION[split:], mirror(SECTION[split:])
    for name, points in (("front_blue", top), ("front_frame", right), ("front_frame", left)):
        shape.grid(name, [ring(points, FACE + 0.12), *[ring(points, 0, t) for t in turns]], outward)
        shape.grid("stainless", [ring(points, FACE - 0.002), ring(points, FACE + 0.12)], outward)
    # 窓から車体の裏が見えないように、内側を運転室の色で覆う
    whole = mirror(SECTION[1:-1]) + SECTION
    small = inset(whole, ROUND * 0.9)
    shape.grid("cab", [np.column_stack([small, np.full(len(small), FACE - 0.01)]), np.column_stack([small, nose(*small.T) - 0.02])], lambda p: np.array([0, 2.3, 9.5]) - p)
    shape.grid("front_frame", [ring(whole, FACE - 0.002), np.column_stack([small, np.full(len(small), FACE)])], lambda p: -ahead(p))

    def panel(name, rows, x0, x1, lift=0.0):
        """高さ rows、横 x0(y)〜x1(y) の、前面に沿った面。lift は手前へ浮かせる量。"""
        rows = np.asarray(rows, float)
        a, b = (np.asarray(x(rows) if callable(x) else np.full(len(rows), x), float) for x in (x0, x1))
        cols = max(1, round(float((b - a).max()) / 0.12))
        x = np.linspace(a, b, cols + 1, axis=1)
        y = np.repeat(rows[:, None], cols + 1, 1)
        shape.grid(name, np.stack([x, y, nose(x, y) + lift], 2), ahead)

    left_edge, right_edge = (lambda y: -half(y)), half
    # 青い額と、黒い面のいちばん上
    x = np.linspace(-EDGE[0], EDGE[0], 25)
    roof = np.maximum(np.interp(np.abs(x), *TOP.T), brow(x))
    for name, low, high in (("front_blue", brow(x), roof), ("front_panel", np.full(25, EDGE[1]), brow(x))):
        shape.grid(name, [np.column_stack([x, y, nose(x, y)]) for y in low + (high - low) * np.linspace(0, 1, 3)[:, None]], ahead)
    black, blue, hem = at(0, 1028)[1], at(0, 1168)[1], at(0, 1268)[1]
    sill, door, wide, tall = 2.07, (-1.2, -0.554), (-0.436, 1.215), 3.2
    lintel = 3.03  # 大きな窓の上の縁。ここから上は表示器
    # 黒い面。窓の所は開けて、ガラスを入れる
    panel("front_panel", [black, 1.93, sill], left_edge, right_edge)
    middle = np.linspace(sill, lintel, 7)
    panel("front_panel", middle, left_edge, door[0])
    panel("front_panel", middle, door[1], wide[0])
    panel("front_panel", middle, wide[1], right_edge)
    panel("front_panel", [lintel, 3.11, tall], left_edge, door[0])
    panel("front_panel", [lintel, 3.11, tall], door[1], right_edge)
    panel("front_panel", [tall, 3.23, 3.27, EDGE[1]], left_edge, right_edge)
    panel("front_glass", np.linspace(sill, tall, 8), door[0] - 0.004, door[1] + 0.004, -0.012)
    panel("front_glass", middle, wide[0] - 0.004, wide[1] + 0.004, -0.012)
    for a, b in ((-1.215, -0.54), (-0.445, 1.235)):
        panel("stainless", [sill - 0.017, sill - 0.002], a, b, 0.006)  # 窓の下の銀の線
    # 青い帯と、灰色の裾。裾は連結器の上だけ切り欠く
    panel("front_blue", [blue, (blue + black) / 2, black], left_edge, right_edge)
    notch = at(604, 1238)[1]
    panel("front_hem", [notch, blue], left_edge, right_edge)
    panel("front_hem", [hem, notch], left_edge, at(604, 0)[0])
    panel("front_hem", [hem, notch], at(783, 0)[0], right_edge)
    shape.quad("underfloor", (-0.3, hem, 9.72), (0.36, hem, 9.72), (0.36, notch, 9.72), (-0.3, notch, 9.72))
    # 貫通扉の継ぎ目
    seam, foot = at(547, 0)[0], at(0, 1223)[1]
    panel("equipment_dark", np.linspace(foot, 3.31, 8), seam - 0.006, seam + 0.006, 0.002)
    panel("equipment_dark", [foot - 0.005, foot + 0.005], at(420, 0)[0], seam, 0.002)

    def plate(name, x0, x1, y0, y1, lift, cols=1, crop=0.0):
        x = np.linspace(x0, x1, cols + 1)
        points = [[(a, y, float(nose(a, y)) + lift) for a in x] for y in (y1, y0)]
        shape.grid(name, points, ahead, [[((a - x0) / (x1 - x0), v) for a in x] for v in (crop, 1 - crop)])

    (x0, y1), (x1, y0) = at(589, 599), at(949, 669)
    plate("display", x0, x1, y0, y1, 0.003, 8, 0.115)
    (x0, y1), (x1, y0) = at(391, 994), at(498, 1025)
    plate("front_number", x0, x1, y0, y1, 0.003)

    def fan(name, points, lift):
        center = np.mean(points, 0)
        ring = np.array([*points, points[0]])
        shape.grid(name, [np.column_stack([p, nose(*p.T) + lift]) for p in (np.repeat(center[None], len(ring), 0), ring)], ahead)

    # 前照灯と尾灯。外が前照灯、内が尾灯
    case = [at(*p) for p in ((369, 1166), (369, 1087), (408, 1087), (440, 1092), (470, 1108), (495, 1135), (513, 1166))]
    turn = np.linspace(0, 2 * np.pi, 16, endpoint=False)
    for s in (1, -1):
        fan("front_panel", np.array([(s * x, y) for x, y in case]), 0.004)
        for name, x, r in (("headlight", 1.0, 0.055), ("taillight", 0.86, 0.045)):
            circle = np.column_stack([s * x + np.cos(turn) * r, 1.425 + np.sin(turn) * r])
            shape.grid("equipment", [np.column_stack([s * x + (q[:, 0] - s * x) * k, 1.425 + (q[:, 1] - 1.425) * k, nose(*q.T) + 0.007]) for q, k in ((circle, 1.18), (circle, 0.98))], ahead, loop=True)
            fan(name, circle, 0.009)
    # ワイパー
    for pivot, elbow, blade in ((at(411, 959), at(498, 791), (at(498, 791), at(425, 925))), (at(836, 959), at(693, 906), (at(587, 904), at(744, 910))), (at(984, 959), at(836, 898), (at(734, 894), at(891, 906)))):
        a, b, c, d = (np.array([*q, float(nose(*q)) + 0.03]) for q in (pivot, elbow, *blade))
        shape.rod("underfloor", a, b, 0.009, 5)
        shape.rod("underfloor", c - (0, 0, 0.015), d - (0, 0, 0.015), 0.007, 5)
        shape.rod("underfloor", a - (0, 0, 0.03), a + (0, 0.0001, 0.012), 0.022, 8)


def skirt(shape):
    """左右の下の角を斜めに落とした、明るい灰色のスカート。連結器の前が開く。"""
    outer = lambda y: 1.31 - 0.31 * np.clip((0.54 - y) / 0.345, 0, 1)  # noqa: E731
    inner = lambda y: 0.55 + 0.1 * np.clip((y - 0.56) / 0.375, 0, 1)  # noqa: E731
    front = lambda x, y: 9.74 - 0.12 * (np.abs(x) / 1.3) ** 3 - 0.06 * np.clip((0.56 - y) / 0.36, 0, 1) ** 2  # noqa: E731

    def sheet(rows, x0, x1, cols):
        y = np.repeat(np.asarray(rows, float)[:, None], cols + 1, 1)
        x = np.linspace(x0(y[:, 0]), x1(y[:, 0]), cols + 1, axis=1)
        shape.grid("skirt", np.stack([x, y, front(x, y)], 2), ahead)

    rows = [0.195, 0.28, 0.36, 0.45, 0.54, 0.66, 0.8, 0.94]
    for s in (1, -1):
        sheet(rows, lambda y, s=s: s * inner(y), lambda y, s=s: s * outer(y), 6)
        y = np.array(rows)
        x = s * outer(y)
        shape.grid("skirt", [np.column_stack([x, y, front(x, y)]), np.column_stack([x, y, np.full(len(y), 9.02)])], lambda p, s=s: np.array([s, 0, 0.0]) + 0 * p)
        tall = np.array([0.56, 0.7, 0.94])
        x = s * inner(tall)
        shape.grid("skirt", [np.column_stack([x, tall, front(x, tall)]), np.column_stack([x, tall, front(x, tall) - 0.05])], lambda p, s=s: np.array([-s, 0, 0.0]) + 0 * p)
    sheet([0.195, 0.28, 0.36, 0.45, 0.56], lambda y: -inner(y), inner, 8)
    shape.box("skirt", (-0.55, 0.53, 9.62), (0.55, 0.56, 9.735))


def rebuild(parts, lit):
    """先頭車の前面を作り替える。lit は、前照灯が点いている車両（1号車）なら True。"""
    for name in ("front_pillar", "front_lower", "front_glass", "headlight", "headlight_off", "taillight", "taillight_on"):
        parts.pop(name, None)
    for name in ("front_panel", "clear_glass", "display", "band_orange"):
        take(parts, name, parts[name]["POSITION"][:, :, 2].min(1) > 9.29)
    p = parts["equipment"]["POSITION"]
    take(parts, "equipment", ((p[:, :, 2].min(1) > 8.94) & (p[:, :, 1].max(1) < 0.75)) | ((p[:, :, 2].min(1) > 9.6) & (p[:, :, 1].min(1) > 1.9)))  # スカートとワイパー
    p = parts["underfloor"]["POSITION"]
    take(parts, "underfloor", (p[:, :, 2].min(1) > 9.8) & (np.abs(p[:, :, 0]).min(1) > 0.75))  # スカートの穴
    for name in ("underfloor", "equipment"):
        p = parts[name]["POSITION"]
        take(parts, name, (p[:, :, 2].max(1) > 9.6) & (p[:, :, 1].min(1) < 0.6))  # 新しいスカートから突き出る金具
    slim(parts)
    shape = Shape()
    face(shape)
    skirt(shape)
    swap = {"equipment_dark": "cab"} | ({} if lit else {"headlight": "headlight_off", "taillight": "taillight_on"})
    for name, part in shape.parts.items():
        name = swap.get(name, name)
        if name in parts and "TEXCOORD_0" not in parts[name]:
            part.pop("TEXCOORD_0", None)
        put(parts, name, part)


def main():
    doc, meshes = load(SOURCE)
    for parts in meshes:
        if "band_yellow" not in parts:
            continue  # 台車とパンタグラフ
        lead, lit = "front_glass" in parts, "headlight" in parts
        dye(parts)
        color = parts["interior"]["COLOR_0"]
        color[np.abs(color - SEAT[0]).max(2) < 0.01] = SEAT[1]
        if lead:
            rebuild(parts, lit)
        else:
            slim(parts)
    looks = {m["name"]: m for m in doc["materials"]}
    looks["band_orange"]["pbrMetallicRoughness"]["baseColorFactor"] = linear(BAND)
    looks["taillight"]["pbrMetallicRoughness"]["baseColorFactor"] = linear("#3a0c0c")
    for name, color, rough in (("front_blue", BLUE, 0.3), ("front_frame", SILVER, 0.4), ("front_hem", GRAY, 0.4), ("skirt", "#8d9296", 0.5)):
        doc["materials"].append({"name": name, "doubleSided": True, "pbrMetallicRoughness": {"baseColorFactor": linear(color), "metallicFactor": 0, "roughnessFactor": rough}})
    doc["materials"].append({"name": "front_number", "doubleSided": True, "pbrMetallicRoughness": {"baseColorTexture": {"index": 1}, "metallicFactor": 0, "roughnessFactor": 0.4}})
    doc["asset"]["generator"] = "odakyu-4000 build_odakyu_train.py"
    for node in doc["nodes"]:
        if node["name"].startswith("E233"):
            node["name"] = "Odakyu_4000_6cars"
    images = [letters([("各停", 100, 143, "#ffd400"), ("本厚木", 180, 640, "#ffffff")]), letters([("4051", 62, 128, "#e8eaea")], 256, 104, "#101214")]
    save(OUT, doc, meshes, images)
    print(f"{OUT.name}: {OUT.stat().st_size / 1e6:.2f} MB, triangles {sum(len(p['POSITION']) for m in meshes for p in m.values())}", flush=True)


main()
