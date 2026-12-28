"""slim_cars.py の出力を実物の寸法に直し、絵を塗り分けて、app/data/cars.bin と app/textures/cars*.jpg にまとめる。

  uv run --no-project --with numpy --with scipy --with pillow python -I -X utf8 scripts/pack_cars.py 軽くした車のフォルダー app

- 車体の色の所は、明るさだけを残して白くする。色は、描くときに1台ずつ付ける。
- 窓は、暗く、つやのあるガラスにする。
- 後ろの窓や尾灯のない車に足し、全車にナンバープレートを付ける。
"""
import gzip
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter

CELL, STRIP = 1024, 256  # 1台の絵の大きさと、下に足す共通の絵の高さ

# scale は (幅, 高さ, 長さ) の倍率、long は仕上がりの長さ (m)。足りない分は、前後の車輪の間だけを伸ばす。
# wheel は元の大きさでの車輪の半径、paint は車体の色の見分け方、glass は窓の見分け方 (高さの割合, 明るさの上限, 粗さの上限)
CARS = {
    "japanese-kei-car": dict(scale=(1.32, 1.23, 1.3), long=3.39, wheel=0.215, paint="green", glass=(0.5, 0.95, 0.56), plate="kei", lamps=(0.8, 0.3, 0.1, 0.2), rear=(0.62, 0.6, 0.86)),
    "japanese-kei-truck": dict(scale=(1.78, 1.8, 1.8), long=3.39, wheel=0.145, paint="white", glass=(0.5, 0.35, 0.36), plate="kei"),
    "hybrid-hatchback-car": dict(scale=(1.56, 1.75, 1.78), long=3.9, wheel=0.19, paint="green", glass=(0.5, 0.5, 0.42), plate="own", lamps=(0.74, 0.5, 0.2, 0.1)),
    "compact-cargo-van": dict(scale=(1.8, 1.9, 1.9), long=4.2, wheel=0.17, paint="white", glass=(0.5, 0.6, 0.62), plate="own"),
    "minivan": dict(scale=(2.35, 2.5, 2.5), long=4.75, wheel=0.153, paint="white", glass=(0.55, 0.78, 0.4), plate="own"),
    "compact-suv": dict(scale=(2.2, 2.25, 2.35), long=4.5, wheel=0.165, paint="blue", glass=(0.6, 0.6, 0.62), plate="own"),
    "white-taxi-sedan": dict(scale=(2.25, 2.35, 2.4), long=4.6, wheel=0.155, paint="white", glass=(0.5, 0.66, 0.42), plate="work"),
    "white-box-truck": dict(scale=(2.75, 2.95, 2.95), long=5.6, wheel=0.13, paint="white", glass=(0.3, 0.66, 0.62), plate="work", back=True, cab=0.52),
}
PLATES = {"own": ("#eceee9", "#17503a"), "kei": ("#efc21a", "#17181a"), "work": ("#17503a", "#eceee9")}
TILES = {"own": 0, "kei": 1, "work": 2, "lamp": 3, "glass": 4, "paint": 5, "black": 6}  # 下の段の絵。1つは 512 x 256


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def turned(corners, back):
    """Blender の座標から、x = 左右、y = 上、z = 前 へ。"""
    c, s = corners.copy(), -1 if back else 1
    for k in (0, 3):
        c[:, k], c[:, k + 1], c[:, k + 2] = s * corners[:, k], corners[:, k + 2], -s * corners[:, k + 1]
    return c


def places(corners, size):
    """絵の画素ごとの、車の上での位置。"""
    out = np.full((size, size, 3), np.nan)
    for a, b, c in corners.reshape(-1, 3, corners.shape[1]):
        p = np.array([[q[6] * size, (1 - q[7]) * size] for q in (a, b, c)])
        lo, hi = np.floor(p.min(0) - 1).astype(int).clip(0, size), np.ceil(p.max(0) + 1).astype(int).clip(0, size)
        d = (p[1, 0] - p[0, 0]) * (p[2, 1] - p[0, 1]) - (p[2, 0] - p[0, 0]) * (p[1, 1] - p[0, 1])
        if abs(d) < 1e-9 or (hi <= lo).any():
            continue
        x, y = np.meshgrid(np.arange(lo[0], hi[0]) + 0.5, np.arange(lo[1], hi[1]) + 0.5)
        u = ((x - p[0, 0]) * (p[2, 1] - p[0, 1]) - (p[2, 0] - p[0, 0]) * (y - p[0, 1])) / d
        v = ((p[1, 0] - p[0, 0]) * (y - p[0, 1]) - (x - p[0, 0]) * (p[1, 1] - p[0, 1])) / d
        inside = (u > -0.05) & (v > -0.05) & (u + v < 1.05)
        out[lo[1]:hi[1], lo[0]:hi[0]][inside] = (a[:3] + u[..., None] * (b[:3] - a[:3]) + v[..., None] * (c[:3] - a[:3]))[inside]
    return out


def paint(car, full, folder, name):
    """色の絵と、質感の絵（赤 = 車体の色を付ける割合、緑 = 粗さ、青 = 金属らしさ）。"""
    def read(kind):
        return np.asarray(Image.open(folder / f"{name}-{kind}.png").convert("RGB").resize((CELL, CELL), Image.LANCZOS), float) / 255
    color, orm, at = read("diffuse"), read("orm"), places(full, CELL)
    low, high = full[:, :3].min(0), full[:, :3].max(0)
    tall = np.nan_to_num((at[..., 1] - low[1]) / (high[1] - low[1]))
    r, g, b = np.moveaxis(color, -1, 0)
    bright, rough = color.max(-1), orm[..., 1]
    tinge = (color.max(-1) - color.min(-1)) / np.maximum(bright, 0.04)
    gray = color @ [0.3, 0.59, 0.11]
    above, light, shiny = car["glass"]
    glass = (tall > above) * smooth(-rough, -shiny, -shiny + 0.06) * smooth(-bright, -light, -light + 0.05) * smooth(-tinge, -0.32, -0.2)
    if car["paint"] == "white":
        body = smooth(bright, 0.45, 0.56) * smooth(-tinge, -0.16, -0.09)
        tone = np.median(gray[body > 0.9])
    else:
        own = (g - r if car["paint"] == "green" else b - r) / np.maximum(bright, 0.04)
        body = smooth(own, 0.1, 0.17) * smooth(bright, 0.12, 0.2)
        tone = np.percentile(gray[body > 0.9], 60)
        near = smooth(own, 0.0, 0.08)[..., None]
        color = color * (1 - near) + gray[..., None] * near  # 塗り残しに元の色が見えないようにする
    body *= 1 - glass
    # ホイールと、荷台の箱には色を付けない
    for z in car["axles"]:
        body[np.hypot(at[..., 2] - z, at[..., 1] - low[1] - car["wheel"]) < car["wheel"] * 0.95] = 0
    if "cab" in car:
        body[np.nan_to_num(at[..., 2]) < car["cab"]] = 0
    body, glass = gaussian_filter(body, 0.6)[..., None], gaussian_filter(glass, 0.6)[..., None]
    shade = np.clip(gray / tone, 0.35, 1.06)[..., None] * 0.94
    color = color * (1 - body) + shade * body
    color = color * (1 - glass) + (np.array([0.075, 0.09, 0.095]) + 0.05 * gray[..., None]) * glass
    look = np.concatenate([body, np.clip(orm[..., 1:2], 0.3, 1) * (1 - body - glass) + 0.3 * body + 0.05 * glass, orm[..., 2:3] * (1 - np.maximum(body, glass))], -1)
    return color, look


def strip(width):
    """共通の絵。ナンバープレート・尾灯・ガラス・車体の色・黒。"""
    color, look = Image.new("RGB", (width, STRIP), "#111"), Image.new("RGB", (width, STRIP), (0, 128, 0))
    g, h = ImageDraw.Draw(color), ImageDraw.Draw(look)
    small, big, kana = (ImageFont.truetype(f"C:/Windows/Fonts/{f}", s) for f, s in (("BIZ-UDGothicB.ttc", 62), ("bahnschrift.ttf", 150), ("BIZ-UDGothicB.ttc", 54)))
    for name, (ground, ink) in PLATES.items():
        x = TILES[name] * 512
        g.rectangle((x, 0, x + 511, 255), fill=ground)
        g.text((x + 256, 46), "川崎 3 0 0" if name == "own" else "川崎 5 8 0" if name == "kei" else "川崎 1 0 0", ink, small, anchor="mm")
        g.text((x + 48, 158), "さ", ink, kana, anchor="mm")
        g.text((x + 285, 160), "12-34", ink, big, anchor="mm")
    x = TILES["lamp"] * 512
    g.rectangle((x, 0, x + 511, 255), fill="#8e1210")
    for y in range(0, 256, 32):
        g.line((x, y, x + 511, y), fill="#6d0c0c", width=5)
    g.rectangle((x, 176, x + 511, 255), fill="#c9c4bd")
    h.rectangle((x, 0, x + 511, 255), fill=(0, 45, 0))
    for name, fill, feel in (("glass", "#13171a", (0, 13, 0)), ("paint", "#f0f0f0", (255, 76, 0)), ("black", "#141517", (0, 150, 0))):
        x = TILES[name] * 512
        g.rectangle((x, 0, x + 511, 255), fill=fill)
        h.rectangle((x, 0, x + 511, 255), fill=feel)
    return np.asarray(color, float) / 255, np.asarray(look, float) / 255


def tile(name, u, v):
    """下の段の絵 name の、左から u・下から v の点。"""
    return ((TILES[name] * 512 + 6 + 500 * u) / (CELL * 4), (CELL * 2 + 6 + 244 * (1 - v)) / (CELL * 2 + STRIP))


def reach(full, x, y, way):
    """(x, y) を通る前後の線が、車体のいちばん外 (way = 1 が前) に当たる z。"""
    t = full[:, :3].reshape(-1, 3, 3)
    a, b, c = t[:, 0], t[:, 1], t[:, 2]
    d = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1])
    with np.errstate(all="ignore"):
        u = ((x - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (y - a[:, 1])) / d
        v = ((b[:, 0] - a[:, 0]) * (y - a[:, 1]) - (x - a[:, 0]) * (b[:, 1] - a[:, 1])) / d
        z = (a[:, 2] + u * (b[:, 2] - a[:, 2]) + v * (c[:, 2] - a[:, 2]))[(u >= 0) & (v >= 0) & (u + v <= 1)]
    return way * (way * z).max() if len(z) else None


def panel(full, name, x, y, w, h, way, out=0.012):
    """前か後ろの面に沿わせて貼る、幅 w・高さ h (m) の板。四隅を車体の面に合わせ、縁にも厚みを付ける。"""
    corners = []
    for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        z = reach(full, x + sx * w / 2, y + sy * h / 2, way)
        corners.append([x + sx * w / 2, y + sy * h / 2, z])
    zs = [c[2] for c in corners if c[2] is not None]
    if not zs:
        return np.empty((0, 8))
    if name in PLATES:  # 平らな板。いちばん出た所に合わせる
        inside = [reach(full, x + a * w, y + b * h, way) for a in (-0.35, -0.18, 0, 0.18, 0.35) for b in (-0.35, 0, 0.35)]
        zs = [way * max(way * z for z in [*zs, *inside] if z is not None)] * 4
    front = np.array([[c[0], c[1], (c[2] if c[2] is not None else zs[0]) + way * out] for c in corners])
    if name in PLATES:
        front[:, 2] = zs[0] + way * out
    uv = [tile(name, u if way > 0 else 1 - u, v) for u, v in ((0, 0), (1, 0), (1, 1), (0, 1))]
    rows = []

    def quad(p, t):
        order = (0, 1, 2, 0, 2, 3)
        n = np.cross(p[1] - p[0], p[2] - p[0])
        n /= np.linalg.norm(n) + 1e-9
        rows.extend([*p[i], *n, *t[i]] for i in order)
    if way > 0:
        quad(front, uv)
    else:
        quad(front[[1, 0, 3, 2]], [uv[i] for i in (1, 0, 3, 2)])
    edge = [tile("black", 0.5, 0.5)] * 4
    back = front - [0, 0, way * 0.05]
    for i in range(4):
        k = (i + 1) % 4
        p = np.array([front[i], back[i], back[k], front[k]])
        quad(p if way > 0 else p[::-1], edge)
    return np.array(rows)


def main():
    folder, app = map(Path, sys.argv[1:])
    color, look = np.zeros((CELL * 2 + STRIP, CELL * 4, 3)), np.zeros((CELL * 2 + STRIP, CELL * 4, 3))
    color[CELL * 2:], look[CELL * 2:] = strip(CELL * 4)
    kinds, blob = [], []
    for i, (name, car) in enumerate(CARS.items()):
        meshes = {k: turned(v.astype(float), car.get("back")) for k, v in np.load(folder / f"{name}.npz").items()}
        full = meshes["full"]
        low, high = full[:, :3].min(0), full[:, :3].max(0)
        feet = full[full[:, 1] < low[1] + 0.02, 2]  # 地面に着く所から、車軸の位置を求める
        middle = (feet.min() + feet.max()) / 2
        car["axles"] = [np.median(feet[feet < middle]), np.median(feet[feet > middle])]
        x0, y0 = i % 4 * CELL, i // 4 * CELL
        color[y0:y0 + CELL, x0:x0 + CELL], look[y0:y0 + CELL, x0:x0 + CELL] = paint(car, full, folder, name)

        scale = np.array(car["scale"])
        a, b = car["axles"][0] + car["wheel"] * 1.12, car["axles"][1] - car["wheel"] * 1.12
        more = car["long"] - (high[2] - low[2]) * scale[2]

        def sized(corners):
            c = corners.copy()
            z = c[:, 2]
            slope = scale[2] + np.where((z > a) & (z < b), more / (b - a), 0)
            c[:, 2] = z * scale[2] + more * (np.clip((z - a) / (b - a), 0, 1))
            c[:, 0] = (c[:, 0] - (low[0] + high[0]) / 2) * scale[0]
            c[:, 1] = (c[:, 1] - low[1]) * scale[1]
            c[:, 3] /= scale[0]; c[:, 4] /= scale[1]; c[:, 5] /= slope
            c[:, 3:6] /= np.linalg.norm(c[:, 3:6], axis=1, keepdims=True) + 1e-9
            c[:, 6] = (x0 + c[:, 6] * CELL) / (CELL * 4)
            c[:, 7] = (y0 + (1 - c[:, 7]) * CELL) / (CELL * 2 + STRIP)
            return c
        real = sized(full)
        center = (real[:, 2].min() + real[:, 2].max()) / 2
        real[:, 2] -= center
        size = real[:, :3].max(0) - real[:, :3].min(0)
        width = np.percentile(np.abs(real[:, 0]), 90)
        extras = [panel(real, car["plate"], 0, y, 0.33, 0.165, way) for y, way in ((0.42 if i != 7 else 0.55, 1), (0.52 if i != 7 else 0.62, -1))]
        if "lamps" in car:
            x, y, w, h = car["lamps"]
            extras += [panel(real, "lamp", side * x * width, y * size[1], w, h, -1, 0.02) for side in (-1, 1)]
        if "rear" in car:
            w, bottom, top = car["rear"]
            extras.append(panel(real, "glass", 0, (bottom + top) / 2 * size[1], w * width * 2, (top - bottom) * size[1], -1, 0.01))

        def add(title, change=None):
            entry = {"name": title, "size": [round(float(v), 3) for v in size], "levels": []}
            for level in range(3):
                c = sized(meshes[f"level{level}"])
                c[:, 2] -= center
                if change:
                    c = change(c)
                c = np.vstack([c, *extras])
                q = np.zeros(len(c), dtype=[("p", "<i2", 4), ("n", "i1", 4), ("t", "<u2", 2)])
                q["p"][:, :3] = np.round(c[:, :3] * 1e4).clip(-32767, 32767)
                q["n"][:, :3] = np.round(c[:, 3:6] * 127)
                q["t"] = np.round(np.clip(c[:, 6:8], 0, 1) * 65535)
                points, index = np.unique(q, return_inverse=True)
                index = index.reshape(-1, 3)
                index = index[(index[:, 0] != index[:, 1]) & (index[:, 1] != index[:, 2]) & (index[:, 0] != index[:, 2])]
                entry["levels"].append([len(points), index.size])
                blob.extend([points.tobytes(), index.astype("<u2").tobytes()])
            kinds.append(entry)
            print(title, entry["size"], [n[1] // 3 for n in entry["levels"]])
        add(name)
        if name == "white-taxi-sedan":  # 屋根の行灯をつぶして車体の色にし、ふつうのセダンも作る
            def plain(c):
                t = c.reshape(-1, 3, 8).copy()
                ids = np.round(t[:, :, 6:8].mean(1) * [CELL * 4, CELL * 2 + STRIP]).astype(int)
                rgb = color[ids[:, 1].clip(0, CELL * 2), ids[:, 0].clip(0, CELL * 4 - 1)]
                lamp = (t[:, :, 1].max(1) > size[1] * 0.86) & (np.abs(t[:, :, 0]).max(1) < 0.55) & ((rgb[:, 0] - rgb[:, 2] > 0.2) | (t[:, :, 1].max(1) > size[1] * 0.925))
                roof = np.percentile(t[~lamp][:, :, 1], 99.5)
                t[lamp, :, 1] = np.minimum(t[lamp, :, 1], roof)
                t[lamp, :, 3:6] = [0, 1, 0]
                t[lamp, :, 6:8] = tile("paint", 0.5, 0.5)
                return t.reshape(-1, 8)
            extras[:2] = [panel(real, "own", 0, y, 0.33, 0.165, way) for y, way in ((0.42, 1), (0.52, -1))]
            add("sedan", plain)
    head = json.dumps(kinds).encode()
    head += b" " * (-(len(head) + 4) % 4)
    # 2 バイト単位の並びがずれないように、三角形の番号は形ごとに 4 バイトへそろえる
    data = b"".join(b + b"\0" * (-len(b) % 4) for b in blob)
    (app / "data/cars.bin").write_bytes(gzip.compress(len(head).to_bytes(4, "little") + head + data, 9, mtime=0))
    Image.fromarray((color.clip(0, 1) * 255).round().astype("u1")).save(app / "textures/cars.jpg", quality=86, subsampling=0, optimize=True)
    small = Image.fromarray((look.clip(0, 1) * 255).round().astype("u1"))
    small.resize((small.width // 2, small.height // 2), Image.BOX).save(app / "textures/cars-look.jpg", quality=88, subsampling=0, optimize=True)
    for f in ("data/cars.bin", "textures/cars.jpg", "textures/cars-look.jpg"):
        print(f, round((app / f).stat().st_size / 1e6, 2), "MB")


main()
