"""南武線の E233系のモデルから、横須賀線の E235系1000番台のモデルを作る。

使い方: blender -b --factory-startup -P scripts/build_e235.py -- e233-nambu-6cars.glb e235-yokosuka.glb

変えるのは、前面・スカート・側面の帯・乗務員室の窓・行先表示器の絵・座席の色だけ。
ノード名・向き・原点・扉・床・車内の形は元のままなので、アプリは E233系と同じ扱いで読める。
寸法 (m) は、公表されている車体の幅 2.95・高さ 3.62 と、公開されている写真の比率から決めた。
座標は glTF の車両ごとの向き（x = 横、y = レールからの高さ、z = 前後。運転台は +z の端）。
"""

import json
import struct
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np
from mathutils.geometry import tessellate_polygon

SOURCE, OUT = (Path(p).resolve() for p in sys.argv[sys.argv.index("--") + 1 :][:2])
BLUE, CREAM = "#1d3bb0", "#f3e2c0"
FACE = 9.3  # ここから前が、前面の部品
CREW = 7.2  # 窓の下の帯の前の端。乗務員室の扉の手前で終わる
BROW = 8.1  # 窓の上の帯の前の端
SEAT = (0.62, 0.23, 0.035), (0.035, 0.085, 0.31)  # 座席の色（頂点の色、線形）。南武線の橙から、横須賀線の青へ。優先席の赤は残す
TYPES = {5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def linear(color):
    c = np.array([int(color[i : i + 2], 16) for i in (1, 3, 5)]) / 255
    return [*np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).tolist(), 1]


# ---------- glb の読み書き ----------
# 形は、材質ごとに {属性の名前: (三角形の数, 3, 要素の数)} で持つ
def load(path):
    data = path.read_bytes()
    size = struct.unpack("<I", data[12:16])[0]
    doc, blob = json.loads(data[20 : 20 + size]), data[28 + size :]

    def read(i):
        a = doc["accessors"][i]
        view, kind, wide = doc["bufferViews"][a["bufferView"]], TYPES[a["componentType"]], WIDTH[a["type"]]
        return np.frombuffer(blob, kind, a["count"] * wide, view.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, wide)

    meshes = []
    for mesh in doc["meshes"]:
        parts = {}
        for p in mesh["primitives"]:
            index = read(p["indices"]).ravel().reshape(-1, 3)
            parts[doc["materials"][p["material"]]["name"]] = {k: read(v)[index].astype(np.float64) for k, v in p["attributes"].items()}
        meshes.append(parts)
    return doc, meshes


def save(path, doc, meshes, images):
    blob, views, accessors, known = bytearray(), [], [], {}  # 1号車と6号車で同じ形は、1つだけ書く

    def store(raw, **more):
        blob.extend(b"\0" * (-len(blob) % 4))
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(raw), **more})
        blob.extend(raw)
        return len(views) - 1

    def add(list_, kind, target, **more):
        wide = {1: "SCALAR", 2: "VEC2", 3: "VEC3", 4: "VEC4"}[list_.shape[1]]
        raw = list_.tobytes()
        if (raw, kind, wide) not in known:
            known[raw, kind, wide] = len(accessors)
            accessors.append({"bufferView": store(raw, target=target), "componentType": kind, "count": len(list_), "type": wide, **more})
        return known[raw, kind, wide]

    used = [m for m in doc["materials"] if any(m["name"] in parts for parts in meshes)]
    names = [m["name"] for m in used]
    for mesh, parts in zip(doc["meshes"], meshes, strict=True):
        mesh["primitives"] = []
        for name in sorted(parts, key=names.index):
            part, keys = parts[name], list(parts[name])
            rows = np.concatenate([part[k].reshape(-1, part[k].shape[2]) for k in keys], 1).astype(np.float32).round(5) + 0.0
            whole, index = np.unique(rows, axis=0, return_inverse=True)
            attributes, at = {}, 0
            for k in keys:
                wide = part[k].shape[2]
                list_ = np.ascontiguousarray(whole[:, at : at + wide])
                more = {"min": list_.min(0).tolist(), "max": list_.max(0).tolist()} if k == "POSITION" else {}
                attributes[k] = add(list_, 5126, 34962, **more)
                at += wide
            kind = 5123 if len(whole) < 65535 else 5125
            mesh["primitives"].append({"attributes": attributes, "indices": add(index.reshape(-1, 1).astype(TYPES[kind]), kind, 34963), "material": names.index(name)})
    if images:
        doc["images"] = [{"bufferView": store(raw), "mimeType": "image/png"} for raw in images]
        doc["textures"] = [{"source": i, "sampler": 0} for i in range(len(images))]
    blob.extend(b"\0" * (-len(blob) % 4))
    doc.update(materials=used, bufferViews=views, accessors=accessors, buffers=[{"byteLength": len(blob)}])
    text = json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    path.write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(blob)) + struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(blob), b"BIN\0") + blob)


# ---------- 三角形の仕分け ----------
def take(parts, name, chosen):
    """材質 name の三角形のうち、chosen のものを抜き出して返す。"""
    part = parts[name]
    out = {k: v[chosen] for k, v in part.items()}
    parts[name] = {k: v[~chosen] for k, v in part.items()}
    if not (~chosen).any():
        del parts[name]
    return out


def put(parts, name, part):
    if len(part["POSITION"]):
        parts[name] = {k: np.concatenate([parts[name][k], v]) for k, v in part.items()} if name in parts else part


def cut(part, axis, value):
    """平面をまたぐ三角形を、平面の所で切り分ける。"""
    side = part["POSITION"][:, :, axis] - value
    cross = (side.min(1) < -1e-4) & (side.max(1) > 1e-4)
    made = {k: [] for k in part}
    for t in np.flatnonzero(cross):
        for sign in (1, -1):
            d, shape = side[t] * sign, []
            for a in range(3):
                b = (a + 1) % 3
                if d[a] >= 0:
                    shape.append({k: v[t, a] for k, v in part.items()})
                if d[a] * d[b] < 0:
                    s = d[a] / (d[a] - d[b])
                    shape.append({k: v[t, a] * (1 - s) + v[t, b] * s for k, v in part.items()})
            for n in range(2, len(shape)):
                for k in part:
                    made[k].append([shape[0][k], shape[n - 1][k], shape[n][k]])
    return {k: np.concatenate([v[~cross], np.array(made[k])]) if made[k] else v for k, v in part.items()}


def dye(parts, lead):
    """側面の帯を塗り替える。窓の下は上がクリーム・下が青、窓の上は上が青・下がクリーム。扉には帯がない。"""
    center = lambda part: part["POSITION"].mean(1)  # noqa: E731
    put(parts, "band_orange", take(parts, "band_brown", np.ones(len(parts["band_brown"]["POSITION"]), bool)))
    brow = parts["band_yellow"]["POSITION"]
    brow = brow[brow[:, :, 1].min(1) > 2.5]
    spans = []  # 窓の上の帯がある範囲。継ぎ目で途切れている
    for a, b in sorted((t[:, 2].min(), t[:, 2].max()) for t in brow):
        if spans and a < spans[-1][1] + 0.01:
            spans[-1][1] = max(spans[-1][1], b)
        else:
            spans.append([a, b])
    ends = [z for span in spans for z in span if abs(z) < FACE]
    if lead:
        for name in ("band_yellow", "band_orange"):
            parts[name] = cut(cut(parts[name], 2, CREW), 2, BROW)
    # 帯の上の細いすき間と、屋根の肩は、帯と一緒に塗る
    y, x = parts["stainless"]["POSITION"][:, :, 1], np.abs(parts["stainless"]["POSITION"][:, :, 0])
    edge = take(parts, "stainless", (y.min(1) > 3.214) & (y.max(1) < 3.412) & (x.min(1) > 1.37))
    for z in [*ends, *([BROW] if lead else [])]:
        edge = cut(edge, 2, z)
    c = center(edge)
    front = lead & (c[:, 2] > BROW)
    low = c[:, 1] < 3.2401
    painted = np.array([any(a < z < b for a, b in spans) for z in c[:, 2]])
    put(parts, "band_yellow", {k: v[low & painted & ~front] for k, v in edge.items()})
    put(parts, "band_orange", {k: v[~low & ~front] for k, v in edge.items()})
    put(parts, "stainless", {k: v[front | (low & ~painted)] for k, v in edge.items()})
    for name in ("band_yellow", "band_orange"):
        c = center(parts[name])
        wide, high, z = np.abs(c[:, 0]), c[:, 1] > 2.5, c[:, 2]
        bare = ~high & (wide < 1.445)  # 扉
        if lead:
            bare |= np.where(high, z > BROW, z > CREW) & (z < FACE)
        put(parts, "stainless", take(parts, name, bare))


# ---------- 形を作る道具 ----------
class Shape:
    def __init__(self):
        self.parts = {}

    def add(self, name, corners, normals=None, uv=None):
        corners = np.asarray(corners, float).reshape(-1, 3, 3)
        if normals is None:
            n = np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0])
            normals = np.repeat((n / np.linalg.norm(n, axis=1, keepdims=True))[:, None], 3, 1)
        part = {"POSITION": corners, "NORMAL": np.asarray(normals, float).reshape(-1, 3, 3)}
        if uv is not None:
            part["TEXCOORD_0"] = np.asarray(uv, float).reshape(-1, 3, 2)
        put(self.parts, name, part)

    def grid(self, name, points, toward, uv=None, loop=False):
        """points[行][列] をつないだ、なめらかな面。toward(点) は、面が向くおおよその方向。"""
        p = np.asarray(points, float)
        if loop:
            p = np.concatenate([p, p[:, :1]], 1)
        du = np.gradient(p, axis=1)
        if loop:
            du[:, 0] = du[:, -1] = (p[:, 1] - p[:, -2]) / 2
        n = np.cross(du, np.gradient(p, axis=0))
        length = np.linalg.norm(n, axis=2, keepdims=True)
        n = n / np.where(length > 1e-12, length, 1)
        flip = (n * toward(p)).sum(2).mean() < 0
        n = -n if flip else n
        lost = length[..., 0] <= 1e-12  # 点が重なって向きの決まらない所。長さ 0 のままだと、描いたときに黒く抜ける
        if lost.any():
            around = np.broadcast_to(toward(p), p.shape)
            n[lost] = (around / np.linalg.norm(around, axis=2, keepdims=True))[lost]
        rows, cols = p.shape[:2]
        i, j = (g.ravel() for g in np.mgrid[: rows - 1, : cols - 1])
        a, b, c, d = i * cols + j, i * cols + j + 1, (i + 1) * cols + j + 1, (i + 1) * cols + j
        index = np.stack([a, b, c, a, c, d], 1).reshape(-1, 3)
        index = index[:, ::-1] if flip else index
        flat = p.reshape(-1, 3)[index]
        real = np.linalg.norm(np.cross(flat[:, 1] - flat[:, 0], flat[:, 2] - flat[:, 0]), axis=1) > 1e-9
        self.add(name, flat[real], n.reshape(-1, 3)[index][real], None if uv is None else np.asarray(uv, float).reshape(-1, 2)[index][real])

    def quad(self, name, a, b, c, d, uv=None):
        self.add(name, [a, b, c, a, c, d], None, uv and [uv[i] for i in (0, 1, 2, 0, 2, 3)])

    def box(self, name, low, high):
        low, high = np.array(low, float), np.array(high, float)
        for k in range(3):
            u, v = (k + 1) % 3, (k + 2) % 3
            for side, at in ((1, high), (-1, low)):
                corner = []
                for s, t in ((0, 0), (1, 0), (1, 1), (0, 1))[::side]:
                    q = np.empty(3)
                    q[k], q[u], q[v] = at[k], (low, high)[s][u], (low, high)[t][v]
                    corner.append(q)
                self.quad(name, *corner)

    def rod(self, name, a, b, r, sides=6):
        a, b = np.array(a, float), np.array(b, float)
        way = (b - a) / np.linalg.norm(b - a)
        u = np.cross(way, (0, 0, 1.0))
        u /= np.linalg.norm(u)
        turn = np.linspace(0, 2 * np.pi, sides, endpoint=False)[:, None]
        around = np.cos(turn) * u + np.sin(turn) * np.cross(way, u)
        self.grid(name, [a + around * r, b + around * r], lambda p: p - (a + b) / 2, loop=True)


# ---------- 前面 ----------
# 真横から撮った写真（Commons の Series E235-1000 F-01+J-01 in Tsudanuma Station 04）で測った、横から見た前面の線 (高さ, z)。
# ほぼ垂直で、裾の 0.3 m だけが内側へ絞られる
LEAN = np.array([(0.9, 9.63), (0.965, 9.66), (1.25, 9.79), (1.3, 9.80), (3.7, 9.79)])
SIDE = 9.41  # 側面の青が始まる所。前の縁まで約 0.39 m


def nose(x, y):
    """額縁の、いちばん前の面の z。横から見るとほぼ垂直で、左右はごくゆるく丸い。"""
    y = np.asarray(y, float)
    fine = np.linspace(0.9, 3.7, 113)
    z = np.interp(fine, *LEAN.T)
    z = np.convolve(np.pad(z, 2, "edge"), np.ones(5) / 5, "valid")
    return np.interp(y, fine, z) - 0.035 * (np.asarray(x, float) / 1.4) ** 2


def outline(half, top, bottom, upper, lower, notch=0.0):
    """角の丸い四角の周り。half は幅の半分、upper・lower は上下の角の半径。点の数と順はどれも同じ。"""
    turn = np.linspace(0, np.pi / 2, 9)
    ease = np.linspace(0, 1, 7)[:-1]
    flat = half - lower
    under = np.array([1, 0.85, 0.7, 0.56, 0.42, 0.33, 0.16, 0])[1:] * flat
    right = [(x, top) for x in ease * (half - upper)]
    right += [(half - upper + upper * np.sin(t), top - upper + upper * np.cos(t)) for t in turn]
    right += [(half, y) for y in np.linspace(top - upper, bottom + lower, 10)[1:-1]]
    right += [(half - lower + lower * np.cos(t), bottom + lower - lower * np.sin(t)) for t in turn]
    right += [(x, bottom) for x in under]
    x, y = np.array(right).T
    y = y + notch * np.clip((0.52 - x) / 0.1, 0, 1) * (np.abs(y - bottom) < 1e-9)  # 連結器の上は、裾を持ち上げる
    x = x * (1 - 0.022 * np.clip((y - 1.9) / 1.5, 0, None) ** 2 - 0.045 * np.clip((1.9 - y) / 0.9, 0, None) ** 2)
    y = y - 0.05 * (x / 1.3) ** 2 * np.clip((y - 2.6) / 0.8, 0, 1)
    return np.concatenate([np.stack([x, y], 1), np.stack([-x, y], 1)[1:-1][::-1]])


OPENING = (1.345, 3.565, 1.355, 0.27, 0.27)  # 額縁の内側


def inner(y):
    """額縁の内側の、高さ y での幅の半分。"""
    ring = outline(*OPENING)
    right = ring[: len(ring) // 2 + 1]
    return np.interp(-np.asarray(y, float), -right[:, 1], right[:, 0])


def face(shape):
    outward = lambda p: p - np.array([0, 2.3, 9.0])  # noqa: E731

    def ring(size, back, notch=0.0):
        p = outline(*size, notch)
        return np.column_stack([p, nose(*p.T) - back])

    # 額縁：側面から直角に折れて前を向き、内側へ落ち込む。角の丸みは 2 cm だけ
    sizes = np.array([(1.478, 3.655, 0.965, 0.36, 0.25), (1.458, 3.637, 0.98, 0.345, 0.24)])
    first = outline(1.478, 3.655, 0.965, 0.36, 0.1, 0.1)  # 車体につながる所は、裾の角が立っている
    rings = [np.column_stack([first, np.full(len(first), z)]) for z in (SIDE, SIDE + 0.12)]
    for t in np.linspace(0, np.pi / 2, 7):
        rings.append(ring(sizes[0] + (sizes[1] - sizes[0]) * (1 - np.cos(t)), 0.02 * (1 - np.sin(t)), 0.1 * (1 - 0.08 * (1 - np.cos(t)))))
    rim = (1.356, 3.574, 1.215, 0.285, 0.27)
    rings.append(ring(rim, 0))
    shape.grid("front_frame", rings, outward, loop=True)
    shape.grid("front_frame", [ring(rim, 0), ring(OPENING, 0.04)], lambda p: np.array([0, 0, 1.0]) + 0 * p, loop=True)
    shape.grid("front_frame", [ring(OPENING, 0.04), ring(OPENING, 0.047)], lambda p: np.array([0, 2.3, 9.7]) - p, loop=True)
    shape.grid("stainless", [np.column_stack([first, np.full(len(first), z)]) for z in (FACE - 0.002, SIDE)], outward, loop=True)  # 青の手前は、車体の地の色
    small = outline(1.33, 3.5, 1.1, 0.3, 0.2)
    shape.grid("front_frame", [np.column_stack([first, np.full(len(first), FACE - 0.002)]), np.column_stack([small, np.full(len(small), FACE)])], lambda p: np.array([0, 0, -1.0]) + 0 * p, loop=True)

    hood = outline(1.32, 3.49, 1.3, 0.28, 0.2)  # 窓から額縁の裏の青が見えないように、内側を運転室の色で覆う
    shape.grid("cab", [np.column_stack([hood, np.full(len(hood), FACE - 0.01)]), ring(OPENING, 0.0465)], lambda p: np.array([0, 2.3, 9.5]) - p, loop=True)

    ahead = lambda p: np.array([0, 0, 1.0]) + 0 * p  # noqa: E731

    def panel(name, rows, left, right, back, cols, uv=None):
        """高さ rows、横は left(y)〜right(y) の、前面に沿った面。"""
        rows = np.asarray(rows, float)
        y = np.repeat(rows[:, None], cols + 1, 1)
        x = np.linspace(left(rows), right(rows), cols + 1, axis=1)
        shape.grid(name, np.stack([x, y, nose(x, y) - back], 2), ahead, uv and uv(x, y))

    wide = lambda y: inner(y) + 0.008  # noqa: E731
    depth, base, sill, lintel = 0.045, 2.0, 2.2, 3.215
    low = [1.35, 1.365, 1.39, 1.42, 1.46, 1.52, 1.6, 1.7, 1.85, base]
    panel("front_dots", low, lambda y: -wide(y), wide, depth, 12, lambda x, y: np.stack([x / DOTS["wide"] + 0.5, (base - y) / DOTS["high"]], 2))
    # 黒い部分：窓の下、窓の左右、窓の上
    pane = lambda y: inner(y) - 0.085  # noqa: E731
    black = "front_panel"
    panel(black, [base, 2.1, sill], lambda y: -wide(y), wide, depth, 12)
    middle = np.linspace(sill, lintel, 7)
    for s in (1, -1):
        panel(black, middle, lambda y, s=s: s * pane(y), lambda y, s=s: s * wide(y), depth, 1)
    top = [lintel, 3.27, 3.32, 3.37, 3.42, 3.46, 3.5, 3.53, 3.55, 3.562, 3.5645]
    panel(black, top, lambda y: -wide(y), wide, depth - 0.012, 12)
    shelf = np.linspace(-1, 1, 13) * wide(lintel)
    line = np.column_stack([shelf, np.full(13, lintel), nose(shelf, lintel)])
    shape.grid(black, [line - (0, 0, depth - 0.012), line - (0, 0, depth + 0.012)], lambda p: np.array([0, -1.0, 0]) + 0 * p)
    panel("front_glass", middle, lambda y: -pane(y) - 0.004, lambda y: pane(y) + 0.004, depth + 0.012, 12)

    def plate(name, x0, x1, y0, y1, back, uv=False, cols=1):
        x = np.linspace(x0, x1, cols + 1)
        points = [[(a, y, nose(a, y) - back) for a in x] for y in (y1, y0)]
        shape.grid(name, points, ahead, [[((a - x0) / (x1 - x0), v) for a in x] for v in (0, 1)] if uv else None)

    # 行先表示器・前照灯（四角い LED）・尾灯。黒い板のすぐ手前に置く
    front = depth - 0.012
    plate("display", -0.48, 0.48, 3.305, 3.525, front - 0.004, True, 6)
    for s in (1, -1):
        plate("equipment", s * 0.93 - 0.068, s * 0.93 + 0.068, 3.352, 3.472, front - 0.002)
        for a in (-0.029, 0.029):
            for b in (-0.027, 0.027):
                plate("headlight", s * 0.93 + a - 0.026, s * 0.93 + a + 0.026, 3.412 + b - 0.0245, 3.412 + b + 0.0245, front - 0.006)
        plate("taillight", s * 0.565 - 0.05, s * 0.565 + 0.05, 3.305, 3.525, front - 0.004)
    # ワイパー
    for tip, root in (((-0.62, 2.235), (0.12, 2.09)), ((-0.05, 2.235), (0.62, 2.075)), ((0.98, 2.47), (0.7, 2.075))):
        a, b = (np.array([*q, nose(*q) - depth + 0.014]) for q in (tip, root))
        shape.rod("underfloor", a, b, 0.009, 5)
        shape.rod("underfloor", b - (0, 0, 0.02), b + (0, 0.0001, 0.012), 0.022, 8)


def skirt(shape):
    """角張った、黒に近い灰色のスカート。連結器の前が大きく開く。"""
    # (x, z, 下の高さ, 上の高さ)
    line = [(1.27, 8.98, 0.34, 0.80), (1.27, 9.62, 0.24, 0.80), (1.02, 9.88, 0.2, 0.78), (0.86, 9.91, 0.2, 0.77), (0.55, 9.94, 0.2, 0.41)]
    line += [(-x, z, a, b) for x, z, a, b in line[::-1]]
    for (x0, z0, a0, b0), (x1, z1, a1, b1) in zip(line, line[1:], strict=False):
        across = np.array([z0 - z1, 0, x1 - x0])
        across = across / np.linalg.norm(across) * 0.03
        across = across if across @ (x0 + x1, 0, z0 + z1 - 18) < 0 else -across
        low, high = [np.array(p) for p in ((x0, a0, z0), (x1, a1, z1))], [np.array(p) for p in ((x0, b0, z0), (x1, b1, z1))]
        shape.quad("skirt", low[0], low[1], high[1], high[0])
        shape.quad("skirt", high[0], high[1], high[1] + across, high[0] + across)
        shape.quad("skirt", low[0] + across, low[1] + across, high[1] + across, high[0] + across)
    # 電気連結器
    shape.box("equipment", (-0.25, 0.43, 9.72), (0.25, 0.63, 9.99))
    shape.box("underfloor", (-0.22, 0.46, 9.99), (0.22, 0.60, 10.0))


def crew_window(shape):
    """乗務員室の2枚の側窓を、黒い縁でつないで1枚の大きな窓に見せる。"""
    skin = np.array([(1.97, 1.47), (2.5, 1.458), (2.91, 1.448), (3.09, 1.444)])
    z0, z1, y0, y1, r = 8.49, 9.29, 2.39, 3.03, 0.1
    outer = [(cz + r * np.cos(t), cy + r * np.sin(t)) for cz, cy, at in ((z1 - r, y1 - r, 0), (z0 + r, y1 - r, 1), (z0 + r, y0 + r, 2), (z1 - r, y0 + r, 3)) for t in (at + np.linspace(0, 1, 5)) * np.pi / 2]
    holes = [[(a, 2.507), (b, 2.507), (b, 2.932), (a, 2.932)] for a, b in ((8.588, 8.874), (8.926, 9.212))]
    loops = [outer, *holes]
    flat = [p for loop in loops for p in loop]
    index = tessellate_polygon([[(*p, 0) for p in loop] for loop in loops])
    for s in (1, -1):
        points = np.array([(s * (np.interp(y, *skin.T) + 0.004), y, z) for z, y in flat])[np.array(index)]
        turned = np.cross(points[:, 1] - points[:, 0], points[:, 2] - points[:, 0])[:, 0] * s < 0
        points[turned] = points[turned][:, ::-1]
        shape.add("cab", points)  # つやのない黒。front_panel は、アプリでは鏡のように光る


def rebuild(parts, lit):
    """先頭車の前面を作り替える。lit は、前照灯が点いている車両（1号車）なら True。"""
    for name in ("front_pillar", "front_lower", "front_glass", "headlight", "headlight_off", "taillight", "taillight_on"):
        parts.pop(name, None)
    for name in ("front_panel", "clear_glass", "display", "band_yellow", "band_orange"):
        take(parts, name, parts[name]["POSITION"][:, :, 2].min(1) > 9.29)
    p = parts["equipment"]["POSITION"]
    take(parts, "equipment", ((p[:, :, 2].min(1) > 8.94) & (p[:, :, 1].max(1) < 0.75)) | ((p[:, :, 2].min(1) > 9.6) & (p[:, :, 1].min(1) > 1.9)))  # スカートとワイパー
    p = parts["underfloor"]["POSITION"]
    take(parts, "underfloor", (p[:, :, 2].min(1) > 9.8) & (np.abs(p[:, :, 0]).min(1) > 0.75))  # スカートの穴
    shape = Shape()
    face(shape)
    skirt(shape)
    crew_window(shape)
    swap = {} if lit else {"headlight": "headlight_off", "taillight": "taillight_on"}
    for name, part in shape.parts.items():
        put(parts, swap.get(name, name), part)


# ---------- 絵 ----------
DOTS = {"wide": 2.72, "high": 0.66, "columns": 48, "from": 1.86, "to": 1.385}


def png(pixels):
    """0〜1 の sRGB の値（上の行から）を PNG にする。"""
    high, wide = pixels.shape[:2]
    image = bpy.data.images.new("sheet", wide, high, alpha=False)
    image.colorspace_settings.name = "sRGB"
    image.pixels.foreach_set(np.concatenate([pixels[::-1], np.ones((high, wide, 1))], 2).astype(np.float32).ravel())
    image.file_format = "PNG"
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / "sheet.png"
        image.save(filepath=str(path))
        return path.read_bytes()


def dots():
    """前面の帯。互い違いに並ぶ青い四角が、下ほど大きくなって、クリームから青へ移る。"""
    fine, step = 4, 24
    pitch = DOTS["wide"] / DOTS["columns"]  # 横に並ぶ四角の間隔。縦は、その半分ずつずらして並べる
    wide = DOTS["columns"] * step * fine
    high = round(DOTS["high"] / pitch * step) * fine
    x, y = (np.arange(wide) + 0.5) / wide * DOTS["columns"], (np.arange(high) + 0.5) / high * DOTS["high"] / pitch * 2
    blue = np.zeros((high, wide), bool)
    first = (2.0 - DOTS["from"]) / pitch * 2
    count = int((DOTS["from"] - DOTS["to"]) / pitch * 2)
    for n in range(count + 1):
        half = 0.09 + 0.36 * (n / count) ** 0.9  # 四角の大きさの半分（間隔を1とする）
        across = np.abs((x - 0.25 - 0.5 * (n % 2)) % 1 - 0.5) > 0.5 - half
        blue |= (np.abs(y - first - n) < half * 2)[:, None] & across[None]
    blue |= (y > first + count + 0.3)[:, None]
    soft = blue.reshape(high // fine, fine, wide // fine, fine).mean((1, 3))[..., None]
    pair = [np.array([int(c[i : i + 2], 16) for i in (1, 3, 5)]) / 255 for c in (CREAM, BLUE)]
    return png(pair[0] * (1 - soft) + pair[1] * soft)


def board(kind, to):
    """行先表示器。割り付けは app/trains.js の destination と同じ (1024 × 256)。"""
    return letters([(kind, 100, 143, "#ffd400"), (to[0], 190, 500, "#ffffff"), (to[1], 190, 784, "#ffffff")])


def letters(texts, wide=1024, high=256, back="#0a0a0a", lean=0.0, stripes=0, tall=0):
    """[文字, 大きさ, 中心の x, 色] を横に並べた絵の PNG。lean は斜体の傾き、stripes は文字に重ねる細い横線の数、tall は文字の高さ（省くと、横と同じ割合）。"""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    fonts = Path("C:/Windows/Fonts")
    found = next((p for p in (fonts / "BIZ-UDGothicB.ttc", fonts / "YuGothB.ttc", fonts / "meiryob.ttc") if p.exists()), None)
    if found is None:
        raise SystemExit("日本語の太字の書体が見つかりません")
    font = bpy.data.fonts.load(str(found))
    for text, size, x, color in texts:
        curve = bpy.data.curves.new(text, "FONT")
        curve.body, curve.font, curve.size = text, font, size
        curve.shear = lean
        o = bpy.data.objects.new(text, curve)
        scene.collection.objects.link(o)
        bpy.context.view_layer.update()
        box = np.array(o.bound_box)
        o.scale = (size * len(text) * 0.94 / (box[:, 0].max() - box[:, 0].min()),) * 2 + (1,)
        if tall:
            o.scale[1] = tall / (box[:, 1].max() - box[:, 1].min())
        middle = (box.min(0) + box.max(0)) / 2 * np.array(o.scale)
        o.location = (x - middle[0], high / 2 - middle[1], 0)
        m = bpy.data.materials.new(text)
        m.use_nodes = True
        m.node_tree.nodes.clear()
        glow, out = m.node_tree.nodes.new("ShaderNodeEmission"), m.node_tree.nodes.new("ShaderNodeOutputMaterial")
        glow.inputs[0].default_value = linear(color)
        m.node_tree.links.new(glow.outputs[0], out.inputs[0])
        curve.materials.append(m)
    for i in range(stripes):
        bpy.ops.mesh.primitive_plane_add(size=1, location=(wide / 2, high * (0.5 + 0.62 * ((i + 0.5) / stripes - 0.5)), 1))
        o = bpy.context.object
        o.scale = (wide, high * 0.035, 1)
        m = bpy.data.materials.new("stripe")
        m.use_nodes = True
        m.node_tree.nodes.clear()
        glow, out = m.node_tree.nodes.new("ShaderNodeEmission"), m.node_tree.nodes.new("ShaderNodeOutputMaterial")
        glow.inputs[0].default_value = linear(back)
        m.node_tree.links.new(glow.outputs[0], out.inputs[0])
        o.data.materials.append(m)
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    camera.data.type, camera.data.ortho_scale, camera.data.clip_end = "ORTHO", max(wide, high), 100
    camera.location = (wide / 2, high / 2, 50)
    scene.collection.objects.link(camera)
    scene.camera = camera
    scene.world = bpy.data.worlds.new("dark")
    scene.world.use_nodes = True
    next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND").inputs[0].default_value = linear(back)
    scene.render.engine, scene.cycles.samples = "CYCLES", 16
    scene.render.resolution_x, scene.render.resolution_y = wide, high
    scene.view_settings.view_transform = "Standard"
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    with tempfile.TemporaryDirectory() as folder:
        scene.render.filepath = str(Path(folder) / "board.png")
        bpy.ops.render.render(write_still=True)
        return Path(scene.render.filepath).read_bytes()


def main():
    doc, meshes = load(SOURCE)
    before = sum(len(p["POSITION"]) for m in meshes for p in m.values())
    for parts in meshes:
        if "band_yellow" not in parts:
            continue  # 台車とパンタグラフ
        lead = "front_glass" in parts
        lit = "headlight" in parts
        dye(parts, lead)
        color = parts["interior"]["COLOR_0"]
        color[np.abs(color - SEAT[0]).max(2) < 0.01] = SEAT[1]
        if lead:
            rebuild(parts, lit)
    looks = {m["name"]: m for m in doc["materials"]}
    looks["band_yellow"]["pbrMetallicRoughness"]["baseColorFactor"] = linear(CREAM)
    looks["band_orange"]["pbrMetallicRoughness"]["baseColorFactor"] = linear(BLUE)
    looks["taillight"]["pbrMetallicRoughness"]["baseColorFactor"] = linear("#2a0a0a")  # 消えているときは、ほとんど黒い
    paint = {"doubleSided": True, "pbrMetallicRoughness": {"baseColorFactor": linear(BLUE), "metallicFactor": 0, "roughnessFactor": 0.28}}
    doc["materials"].append({"name": "front_frame", **paint})
    doc["materials"].append({"name": "front_dots", "doubleSided": True, "pbrMetallicRoughness": {"baseColorTexture": {"index": 1}, "metallicFactor": 0, "roughnessFactor": 0.28}})
    doc["materials"].append({"name": "skirt", "doubleSided": True, "pbrMetallicRoughness": {"baseColorFactor": linear("#33383d"), "metallicFactor": 0, "roughnessFactor": 0.5}})
    doc["asset"]["generator"] = "e235-yokosuka build_e235.py"
    for node in doc["nodes"]:
        if node["name"].startswith("E233"):
            node["name"] = "E235_Yokosuka_6cars"
    save(OUT, doc, meshes, [board("普通", "千葉"), dots()])
    after = sum(len(p["POSITION"]) for m in meshes for p in m.values())
    print(f"{OUT.name}: {OUT.stat().st_size / 1e6:.2f} MB, triangles {before} -> {after}", flush=True)


if __name__ == "__main__":
    main()
