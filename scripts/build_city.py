"""川崎市と横浜市鶴見区の建物・外側の地形・海と川を、1024 m の区画に分けたデータにする。

使い方: uv run --no-project --with numpy --with scipy --with pillow --with shapely --with mapbox-vector-tile --with mapbox-earcut python -I scripts/build_city.py 置き場 app/data
先に fetch_city.py で元データを取り、read_city.py を8つの区ごとに走らせておく。

app/data/city/tiles.json   区画の一覧。tiles = データのある区画、open = すべて海の区画、terrain = 地形の格子の位置
app/data/city/a_c.bin      区画 (a, c) の建物と水面。中身の並びは pack() を見ること
app/data/city/terrain.bin  20 m 間隔の標高（UNIT m 単位、横の差分、int16）に、印（uint8、1 = 緑、2 = 細かい地形 terrain.bin を使う所、4 = 建物のあるマス、8 = 建物の周り）を続けたもの
座標は x = 東、z = 南 (m)。bin はどれも gzip。沿線の細かい建物 (buildings.json) と重なる建物は除く。
"""

import gzip
import json
import math
import pickle
import sys
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from pathlib import Path

import mapbox_earcut
import mapbox_vector_tile
import numpy as np
import shapely
from PIL import Image, ImageDraw
from scipy.ndimage import binary_dilation, distance_transform_edt, gaussian_filter, map_coordinates
from scipy.spatial import cKDTree
from shapely.geometry import LineString, MultiPolygon, Polygon, box, shape

LAT0, LON0 = math.radians(35.555), math.radians(139.67)
A, E2 = 6378137.0, 6.69437999014e-3
W = math.sqrt(1 - E2 * math.sin(LAT0) ** 2)
EAST, NORTH = A / W * math.cos(LAT0), A * (1 - E2) / W**3
TILE = 1024  # 区画の大きさ (m)
CELL, UNIT = 20, 0.05  # 外側の地形の間隔 (m) と、標高の単位 (m)
TILES = (-20, -10, 20, 17)  # 区画の番号の範囲 (西, 北, 東, 南)。東と南の端は含まない
FINE = 2640  # 線路からこの距離までは、いまの細かい地形を使う (m)
FINE_ODAKYU = 340  # 小田急線からこの距離までも、同じように使う (m)。build_odakyu.py の FINE と同じ
GROUND, DEEP = -0.6, 1.7  # 地面と水面の、標高からの差。app/water.js と同じ
SEA, SHORE = 0.0, 2.0  # 海面の高さと、沖の海の上に仮に置く地面の標高 (m)
OWN = 250  # 線路からこの距離までは、手で直した沿線の街だけにする (m)
OWN_TSURUMI = 60  # 沿線のデータに鶴見区の建物が抜けているので、鶴見区だけは近くまで足す (m)
LAP = 0.3  # 水面を区切るとき、隣と重ねる幅 (m)。区切り目に筋が見えるのを防ぐ
HEM = 4.5  # 沿線の水面の岸に沿った帯とみなす、いちばん広い幅 (m)
ZOOM = 15


def world(lon, lat):
    return (np.radians(lon) - LON0) * EAST, -(np.radians(lat) - LAT0) * NORTH


def pixel(x, z, zoom=ZOOM):
    lon, lat = LON0 + np.asarray(x) / EAST, LAT0 - np.asarray(z) / NORTH
    size = 256 * 2**zoom
    return (lon / (2 * math.pi) + 0.5) * size, (0.5 - np.arcsinh(np.tan(lat)) / (2 * math.pi)) * size


def smoothstep(v, a, b):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def unpack(flat):
    return np.cumsum(np.array(flat, float).reshape(-1, 2), axis=0) / 10


# ---------- 水面 ----------
def map_tile(path):
    """ベクトルタイル1枚の水面。街の座標。"""
    z, x, y = map(int, path.stem.split("-"))
    data = path.read_bytes()
    if not data:
        return []
    layer = mapbox_vector_tile.decode(gzip.decompress(data) if data[:2] == b"\x1f\x8b" else data, default_options={"y_coord_down": True}).get("WA")
    n, extent = 2**z, layer["extent"] if layer else 4096

    def place(p):
        lon = (x + p[:, 0] / extent) / n * 360 - 180
        lat = np.degrees(np.arctan(np.sinh(math.pi * (1 - 2 * (y + p[:, 1] / extent) / n))))
        return np.column_stack(world(lon, lat))

    out = []
    for f in layer["features"] if layer else []:
        out.append(shapely.make_valid(shapely.transform(shape(f["geometry"]), place)))
    return out


def polygons(area):
    return [p for p in shapely.get_parts(shapely.get_parts(area)) if p.geom_type == "Polygon" and p.area > 0.01]


def waters(folder, old, bounds):
    """区画の範囲の水面から、いまの水面 old を除いたもの。もう1つは、タイルの無い沖。"""
    files = sorted((folder / "map").glob("*.pbf"))
    with ProcessPoolExecutor(12) as pool:
        parts = [g for list_ in pool.map(map_tile, files, chunksize=8) for g in list_]
    have = shapely.union_all([box(*(lambda a, b: (min(a[0], b[0]), min(a[1], b[1]), max(a[0], b[0]), max(a[1], b[1])))(*[world(k[0] / 2**14 * 360 - 180, np.degrees(np.arctan(np.sinh(math.pi * (1 - 2 * k[1] / 2**14))))) for k in ((x, y), (x + 1, y + 1))])) for x, y in (map(int, p.stem.split("-")[1:]) for p in files)])
    offing = box(16000, -7168, bounds[2], bounds[3]).union(box(-1024, 15000, bounds[2], bounds[3])).difference(have)
    seen = shapely.union_all([shapely.buffer(shapely.union_all(parts), 0.4, join_style="mitre"), offing.buffer(0.4, join_style="mitre")]).buffer(-0.4, join_style="mitre")
    seen = shapely.union_all([p for p in polygons(seen) if p.area > 150]).intersection(box(*bounds))
    seen = seen.simplify(0.25)
    # 沿線の水面は、実際の岸より2 mほど内側にある。その岸に沿った細い帯と、並んだ池の間の仕切りは、水面にしない。広い水面に沿う切れ端は残す
    sea = seen.difference(old.buffer(0.05))
    wide = sea.buffer(-HEM / 2, join_style="mitre").buffer(HEM / 2 + 0.01, join_style="mitre")
    thin = polygons(sea.difference(wide).intersection(old.buffer(HEM + 1)))
    touch, open_ = (shapely.length(shapely.intersection(shapely.buffer(thin, 0.2), edge)) for edge in (old.boundary, wide.boundary))
    hem = shapely.union_all([p for p, n, m in zip(thin, touch, open_) if m <= n / 2 and (n > 6 or p.area < 4)]).buffer(0.02, join_style="mitre")
    sea = sea.difference(hem)
    lap = old.boundary.intersection(sea.buffer(0.2)).buffer(LAP * 2, cap_style="flat").intersection(seen.difference(hem))  # 沿線の水面とも重ねる
    return seen.difference(hem), shapely.union_all([sea, lap])


def join_banks(target, flat_water, every):
    """いまの水面の端にあった護岸のうち、新しい水面とつながって川の途中になったものを、water.json から除く。"""
    middle = every.buffer(-0.5)
    shapely.prepare(middle)
    walls, gone = [], 0
    for flat_ in flat_water["walls"]:
        p = unpack(flat_)
        line = LineString(p) if len(p) > 1 else None
        if line is None or not middle.intersects(line):
            walls.append(p)
            continue
        rest = [g for g in shapely.get_parts(line.difference(middle)) if g.length > 1]
        gone += line.length - sum(g.length for g in rest)
        walls += [shapely.get_coordinates(g) for g in rest]
    if gone:
        flat_water["walls"] = [np.diff(np.round(np.array(w) * 10).astype(int), axis=0, prepend=0).ravel().tolist() for w in walls]
        (target / "water.json").write_text(json.dumps(flat_water, separators=(",", ":")), "utf-8")
    print(f"川の途中になった護岸 {gone:.0f} m を除く", flush=True)


# ---------- 地形 ----------
def dem_tile(path):
    data = path.read_bytes() if path.exists() else b""
    if not data:
        return np.full((256, 256), np.nan, np.float32)
    rgb = np.asarray(Image.open(path).convert("RGB")).astype(np.int64)
    v = rgb[..., 0] * 65536 + rgb[..., 1] * 256 + rgb[..., 2]
    return np.where(v == 1 << 23, np.nan, np.where(v < 1 << 23, v, v - (1 << 24)) * 0.01).astype(np.float32)


def raster(areas, nx, nz, x0, z0, cell):
    """多角形の内側の格子の点を True にする。"""
    image = Image.new("1", (nx, nz))
    draw = ImageDraw.Draw(image)
    for p in polygons(areas):
        for i, ring in enumerate([p.exterior, *p.interiors]):
            draw.polygon([tuple(q) for q in (shapely.get_coordinates(ring) - (x0, z0)) / cell], fill=0 if i else 1)
    return np.asarray(image)


def ground(folder, target, sea, route, own, x0, z0, nx, nz):
    """外側の地形。沿線は、いまの細かい地形と同じ高さにする。"""
    gx, gz = np.meshgrid(x0 + np.arange(nx) * CELL, z0 + np.arange(nz) * CELL)
    keys = sorted({tuple(map(int, p.stem.split("-")[2:])) for p in (folder / "dem").glob("dem5a_png-*.png")})
    left, top = min(k[0] for k in keys), min(k[1] for k in keys)
    wide, tall = max(k[0] for k in keys) - left + 1, max(k[1] for k in keys) - top + 1
    dem = np.full((tall * 256, wide * 256), np.nan, np.float32)

    def load(key):
        x, y = key
        fine = dem_tile(folder / "dem" / f"dem5a_png-15-{x}-{y}.png")
        if np.isnan(fine).mean() > 0.3:
            part = dem_tile(folder / "dem" / f"dem_png-14-{x // 2}-{y // 2}.png")[y % 2 * 128 : y % 2 * 128 + 128, x % 2 * 128 : x % 2 * 128 + 128]
            fine = np.where(np.isnan(fine), part.repeat(2, 0).repeat(2, 1), fine)
        dem[(y - top) * 256 : (y - top + 1) * 256, (x - left) * 256 : (x - left + 1) * 256] = fine

    with ThreadPoolExecutor(12) as pool:
        list(pool.map(load, keys))
    wet = raster(sea, nx * 4, nz * 4, x0, z0, CELL / 4)  # 水の中の標高は使わず、岸から延ばす
    px, py = pixel(gx, gz)
    at = np.array([py - top * 256 - 0.5, px - left * 256 - 0.5])
    # 1点の周り 20 m の平均。細かい格子で読んでから、まとめる
    total, weight = np.zeros((nz, nx), np.float32), np.zeros((nz, nx), np.float32)
    for dz in range(-2, 2):
        for dx in range(-2, 2):
            i, k = np.round(at[1] + (dx + 0.5) * 1.3).astype(int), np.round(at[0] + (dz + 0.5) * 1.3).astype(int)
            inside = (i >= 0) & (k >= 0) & (i < dem.shape[1]) & (k < dem.shape[0])
            v = np.where(inside, dem[np.clip(k, 0, dem.shape[0] - 1), np.clip(i, 0, dem.shape[1] - 1)], np.nan)
            v[wet[np.clip(np.arange(nz) * 4 + dz, 0, nz * 4 - 1)][:, np.clip(np.arange(nx) * 4 + dx, 0, nx * 4 - 1)]] = np.nan
            ok = ~np.isnan(v)
            total[ok] += v[ok]
            weight += ok
    out = np.zeros((nz, nx), np.float32)
    levels = [(total, weight / 16)] + [(gaussian_filter(total, s), gaussian_filter(weight / 16, s)) for s in (1.5, 5, 18, 60)]
    for t, w in reversed(levels):
        k = smoothstep(w, 0.05, 0.6)
        out = out * (1 - k) + t / 16 / np.maximum(w, 1e-6) * k

    # 沖は、平らにして大きな面で描けるようにする
    water = raster(sea, nx, nz, x0, z0, CELL)
    off = distance_transform_edt(water) * CELL
    k = smoothstep(off, 30, 110)
    out = out * (1 - k) + SHORE * k

    # 沿線は、いまの地形の値をそのまま写す
    head = json.loads((target / "terrain.json").read_text("utf-8"))
    raw = gzip.decompress((target / "terrain.bin").read_bytes())
    count = head["nx"] * head["nz"]
    inner = np.cumsum(np.frombuffer(raw, "<i2", count).reshape(head["nz"], head["nx"]).astype(np.int32), axis=1) * head["unit"]
    plants = np.frombuffer(raw, np.uint8, count, count * 2).reshape(head["nz"], head["nx"])
    track = cKDTree(np.column_stack([route["x"], route["z"]]))
    near = track.query(np.column_stack([gx.ravel(), gz.ravel()]), distance_upper_bound=FINE + 1, workers=8)[0].reshape(nz, nx) < FINE
    near |= cKDTree(own).query(np.column_stack([gx.ravel(), gz.ravel()]), distance_upper_bound=FINE_ODAKYU + 1, workers=8)[0].reshape(nz, nx) < FINE_ODAKYU
    i, k = ((gx - head["x"]) / head["cell"]).round().astype(int), ((gz - head["z"]) / head["cell"]).round().astype(int)
    inside = near & (i >= 0) & (k >= 0) & (i < head["nx"]) & (k < head["nz"])
    out[inside] = inner[k[inside], i[inside]]
    green = np.zeros((nz, nx), bool)
    green[inside] = plants[k[inside], i[inside]] > 0
    return np.round(out / UNIT) * UNIT, inside, green, water


# ---------- 区画 ----------
def triangles(poly):
    rings = [shapely.get_coordinates(r)[:-1] for r in [poly.exterior, *poly.interiors]]
    points = np.concatenate(rings)
    return points, mapbox_earcut.triangulate_float64(points, np.cumsum([len(r) for r in rings]).astype(np.uint32)).astype(int)


def level_at(field, x0, z0, x, z):
    return map_coordinates(field, [(np.asarray(z) - z0) / CELL, (np.asarray(x) - x0) / CELL], order=1, mode="nearest")


def flat(field, i, k, n, slack):
    """格子 (i, k) から n マス四方が、四隅を結んだ面から slack より離れないか。"""
    part = field[k : k + n + 1, i : i + n + 1]
    if part.shape != (n + 1, n + 1):
        return True
    t = np.linspace(0, 1, n + 1)
    a = part[0, 0] * (1 - t) + part[0, -1] * t
    b = part[-1, 0] * (1 - t) + part[-1, -1] * t
    return np.abs(part - (a[None] * (1 - t[:, None]) + b[None] * t[:, None])).max() <= slack


def pieces(area, x, z, size, fields, x0, z0):
    """水面を、地面の起伏に沿うように分ける。平らな所は大きいまま残す。"""
    if area.is_empty:
        return
    i, k, n = round((x - x0) / CELL), round((z - z0) / CELL), round(size / CELL)
    if size <= CELL * 1.7 or all(flat(f, i, k, max(1, n), s) for f, s in fields):
        yield area
        return
    h = size / 2
    for a in (0, 1):
        half = shapely.clip_by_rect(area, x + a * h - LAP, z - LAP, x + (a + 1) * h + LAP, z + size + LAP)
        for b in (0, 1):
            yield from pieces(shapely.clip_by_rect(half, x + a * h - LAP, z + b * h - LAP, x + (a + 1) * h + LAP, z + (b + 1) * h + LAP), x + a * h, z + b * h, h, fields, x0, z0)


SHARED = {}


def share(*values):
    SHARED["it"] = values


def tile(job):
    """1区画分。区画の中心から 0.1 m 単位で数える。"""
    a, c, houses, area, coast = job
    land, level, x0, z0 = SHARED["it"]
    cx, cz = (a + 0.5) * TILE, (c + 0.5) * TILE
    xs, zs, ys, index, seen = [], [], [], [], {}
    for part in pieces(area, a * TILE, c * TILE, TILE, [(land, 0.12), (level, 0.05)], x0, z0):
        for poly in polygons(part):
            points, order = triangles(poly)
            quant = np.round((points - (cx, cz)) * 10).astype(int)
            high = np.round(level_at(level, x0, z0, points[:, 0], points[:, 1]) * 100).astype(int)
            ids = []
            for (x, z), y in zip(quant.tolist(), high.tolist()):
                if (x, z) not in seen:
                    seen[x, z] = len(xs)
                    xs.append(x), zs.append(z), ys.append(y)
                ids.append(seen[x, z])
            index += [ids[i] for i in order]
    return a, c, len(houses), pack(houses, cx, cz, xs, zs, ys, index, coast), len(index) // 3


def split(values, kind):
    """差分にした整数を、下位と上位のバイトに分ける。gzip がよく効く。"""
    raw = np.asarray(values, kind).view(np.uint8).reshape(-1, np.dtype(kind).itemsize)
    return raw.T.tobytes()


def pack(houses, cx, cz, xs, zs, ys, index, coast):
    """先頭は int32 が5つ: 建物・輪郭の点・水面の点・水面の三角形の頂点・岸の線の数。続いて、
    建物ごとの 種類 u8・点の数 u8・足元までの深さ u8 (0.1 m)、高さ u16 (0.1 m)、床の標高 i16 (0.1 m)、
    輪郭の x と z i16 (0.1 m。各建物の最初の点は中心から、次からは前の点から)、
    水面の x・z i16 (0.1 m)・高さ i16 (0.01 m)、三角形 u32 の差分、岸の線の x1 z1 x2 z2 i16 (0.1 m) と水面の高さ2つ i16 (0.01 m)。
    2 バイト以上の値は、下位のバイトを全部、次に上位のバイトを全部、の順に並べる。建物は、大きい順。"""
    dx, dz = [], []
    for h in houses:
        q = np.round((h[4] - (cx, cz)) * 10).astype(int)
        d = np.diff(q, axis=0, prepend=0)
        dx.append(d[:, 0]), dz.append(d[:, 1])
    join = lambda v: np.concatenate(v) if v else np.zeros(0, int)
    head = np.array([len(houses), sum(map(len, dx)), len(xs), len(index), len(coast)], "<i4").tobytes()
    body = [bytes(h[0] for h in houses), bytes(len(h[4]) for h in houses), bytes(h[3] for h in houses), split([h[1] for h in houses], "<u2"), split([h[2] for h in houses], "<i2"), split(join(dx), "<i2"), split(join(dz), "<i2")]
    body += [split(v, "<i2") for v in (xs, zs, ys)] + [split(np.diff(np.array(index, np.int32), prepend=0), "<i4")]
    lines = np.array(coast, int).reshape(-1, 6)
    body += [split(lines[:, i], "<i2") for i in range(6)]
    return gzip.compress(head + b"".join(body), 9, mtime=0)


def coasts(sea, old, bounds, level, x0, z0):
    """岸の線を区画ごとに。いまの水面とつながる所と、範囲の端には護岸を作らない。"""
    seam = old.buffer(0.6)
    lines = shapely.line_merge(sea.boundary.difference(seam).intersection(box(*bounds).buffer(-2)))
    out, parts = {}, []
    for line in shapely.get_parts(lines):
        p = shapely.get_coordinates(line)
        for (ax, az), (bx, bz) in zip(p, p[1:]):
            n = max(1, math.ceil(math.hypot(bx - ax, bz - az) / CELL))
            t = np.linspace(0, 1, n + 1)
            q = np.column_stack([ax + (bx - ax) * t, az + (bz - az) * t])
            parts.append(np.column_stack([q[:-1], q[1:]]))
    parts = np.concatenate(parts)
    y = np.column_stack([level_at(level, x0, z0, parts[:, i], parts[:, i + 1]) for i in (0, 2)]) * 100
    keys = np.floor((parts[:, :2] + parts[:, 2:]) / 2 / TILE).astype(int)
    rows = np.round(np.column_stack([(parts - np.tile((keys + 0.5) * TILE, 2)) * 10, y])).astype(int).tolist()
    for (a, c), row in zip(keys.tolist(), rows):
        out.setdefault((a, c), []).append(row)
    return out


def main():
    folder, target = Path(sys.argv[1]), Path(sys.argv[2])
    route, before, lines, flat_water = (json.loads((target / f"{n}.json").read_text("utf-8")) for n in ("route", "buildings", "lines", "water"))
    ways = json.loads((target / "roads.json").read_text("utf-8"))["roads"]
    bounds = tuple(v * TILE for v in TILES)
    x0, z0 = -20480 - CELL * 6, -10240 - CELL * 6  # いまの地形の格子と、点の位置がそろう
    nx, nz = (math.ceil((b + CELL * 6 - o) / CELL) + 1 for b, o in ((bounds[2], x0), (bounds[3], z0)))

    old = shapely.union_all([Polygon(unpack(r[0]), [unpack(h) for h in r[1:]]).buffer(0) for r in flat_water["areas"]])
    odakyu = np.concatenate([np.array(lines["tracks"][n], float).reshape(-1, 3)[:, [0, 2]] for n in lines["level"]])
    every, sea = waters(folder, old, bounds)
    print(f"水面 {every.area / 1e6:.1f} km2、うち新しい所 {sea.area / 1e6:.1f} km2", flush=True)
    join_banks(target, flat_water, every)
    land, fine, green, water = ground(folder, target, every, route, odakyu, x0, z0, nx, nz)

    # 水面の高さ。沿線の川の続きは同じ高さから始め、河口へ向けて海面まで下げる
    own = land + GROUND - DEEP
    tidal = SEA + np.clip((land - 3.2) / 2.8, 0, 1) * np.maximum(own - SEA, 0)
    tidal = np.minimum(tidal, land + GROUND - 0.8)
    here = raster(old, nx, nz, x0, z0, CELL) | binary_dilation(raster(old.boundary.buffer(12), nx, nz, x0, z0, CELL))
    k = smoothstep(distance_transform_edt(~here) * CELL, 30, 1500)
    level = (own * (1 - k) + tidal * k).astype(np.float32)

    # 沿線の建物と重なるものを除く
    last, known = len(route["x"]) - 1, []
    for key, chunk in before.items():
        i = min(last, max(0, int(key) * 50 // route["step"]))
        known += [unpack(s) + (route["x"][i], route["z"][i]) for _, _, *s in chunk]
    known = shapely.make_valid(shapely.polygons([shapely.linearrings(p) for p in known]))
    found = [(p.stem == "14101", *item) for p in sorted((folder / "rings").glob("*.pkl")) for item in pickle.loads(p.read_bytes())]
    shapes = shapely.make_valid(shapely.polygons([shapely.linearrings(f[4]) for f in found]))
    centers, areas = shapely.get_coordinates(shapely.centroid(shapes)), shapely.area(shapes)
    away = cKDTree(np.column_stack([route["x"], route["z"]])).query(centers, workers=8)[0]
    keep = away > np.where([f[0] for f in found], OWN_TSURUMI, OWN)
    i, j = shapely.STRtree(known).query(shapes, predicate="intersects")
    share_ = np.zeros(len(shapes))
    np.add.at(share_, i, shapely.area(shapely.intersection(shapes[i], known[j])))
    clash = share_ > np.maximum(1.0, areas * 0.03)
    rails = shapely.union_all([shapely.linestrings(np.array(t, float).reshape(-1, 3)[:, [0, 2]]) for t in lines["tracks"] if len(t) >= 6])
    shapely.prepare(rails)
    beside = cKDTree(odakyu).query(centers, workers=8)[0]
    on = np.array([(a < 900 or b < 120) and shapely.dwithin(rails, s, 3) for a, b, s in zip(away, beside, shapes)])
    # 道路のデータがある範囲で、車道をふさぐ建物
    ways = [r for r in ways if r[0] and len(r) > 8]
    paved = shapely.buffer([LineString(unpack(r[6:])) for r in ways], [r[1] / 20 for r in ways], cap_style="flat")
    i, j = shapely.STRtree(paved).query(shapes, predicate="intersects")
    cover = np.zeros(len(shapes))
    np.maximum.at(cover, i, shapely.area(shapely.intersection(shapes[i], paved[j])))
    road = cover > np.maximum(4, areas * 0.12)
    print(f"建物 {len(found)} 輪郭。車道をふさぐ {(road & keep & ~clash).sum()}、沿線と重なる {clash.sum()}、線路の近く {(~keep & ~clash).sum()}、線路の上 {(on & keep & ~clash).sum()} を除く", flush=True)
    keep &= ~clash & ~on & ~road

    houses, near_house = {}, np.zeros((nz, nx), bool)
    stops = np.cumsum([0, *(len(f[4]) for f in found)])
    corners = np.concatenate([f[4] for f in found])
    floor = level_at(land, x0, z0, corners[:, 0], corners[:, 1])
    bases, lows = np.add.reduceat(floor, stops[:-1]) / np.diff(stops), np.minimum.reduceat(floor, stops[:-1])
    for f, (x, z), size, ok, base, low in zip(found, centers, areas, keep, bases, lows):
        near_house[min(nz - 1, max(0, round((z - z0) / CELL))), min(nx - 1, max(0, round((x - x0) / CELL)))] = True
        if not ok:
            continue
        _, high, kind, _, ring = f
        if len(ring) > 250:
            ring = shapely.get_coordinates(Polygon(ring).simplify(2).exterior)[:-1][:250]
        houses.setdefault((math.floor(x / TILE), math.floor(z / TILE)), []).append((kind, round(high * 10), round(base * 10), min(255, round((base - low) * 10) + 12), ring, high * math.sqrt(size)))
    for list_ in houses.values():
        list_.sort(key=lambda h: -h[5])
    # 建物の無い斜面と丘は緑にする
    slope = np.hypot(*np.gradient(land, CELL))
    empty = ~binary_dilation(near_house, iterations=2)
    built = raster(MultiPolygon([p for s in shapes[keep] for p in polygons(s)]), nx * 4, nz * 4, x0 - CELL / 2, z0 - CELL / 2, CELL / 4).reshape(nz, 4, nx, 4).any(axis=(1, 3))
    around = binary_dilation(built, iterations=2)
    green = np.where(fine, green, (slope > 0.2) | (empty & ((slope > 0.05) | (land > 25))) & ~water)

    coast = coasts(every, old, bounds, level, x0, z0)
    jobs, open_ = [], []
    for a in range(TILES[0], TILES[2]):
        for c in range(TILES[1], TILES[3]):
            square = box(a * TILE, c * TILE, (a + 1) * TILE, (c + 1) * TILE)
            part = shapely.clip_by_rect(sea, *square.buffer(LAP).bounds)
            list_, edge = houses.get((a, c), []), coast.get((a, c), [])
            i, k = round((a * TILE - x0) / CELL), round((c * TILE - z0) / CELL)
            if not list_ and not edge and part.area > TILE**2 * 0.9999 and np.abs(land[k : k + 53, i : i + 53] - SHORE).max() < 0.01 and np.abs(level[k : k + 53, i : i + 53]).max() < 0.02:
                open_.append(f"{a},{c}")
            elif list_ or edge or part.area > 1:
                jobs.append((a, c, list_, part, edge))
    out = target / "city"
    out.mkdir(exist_ok=True)
    for p in out.glob("*.bin"):
        p.unlink()
    names, total, faces = [], 0, 0
    with ProcessPoolExecutor(12, initializer=share, initargs=(land, level, x0, z0)) as pool:
        for a, c, count, data, n in pool.map(tile, sorted(jobs, key=lambda j: -len(j[2]) - j[3].length / 10)):
            (out / f"{a}_{c}.bin").write_bytes(data)
            names.append(f"{a},{c}")
            total, faces = total + count, faces + n
    grid = np.round(land / UNIT).astype(np.int16)
    packed = gzip.compress(split(np.diff(grid, axis=1, prepend=np.int16(0)).ravel(), "<i2") + (green | fine * 2 | built * 4 | around * 8).astype(np.uint8).tobytes(), 9, mtime=0)
    (out / "terrain.bin").write_bytes(packed)
    head = {"tile": TILE, "buildings": total, "tiles": sorted(names), "open": open_, "terrain": {"cell": CELL, "unit": UNIT, "x": x0, "z": z0, "nx": nx, "nz": nz}, "offing": [[bounds[2], -7168, 64000, 64000], [-1024, bounds[3], bounds[2], 64000]], "shore": SHORE}
    (out / "tiles.json").write_text(json.dumps(head, separators=(",", ":")), "utf-8")
    sizes = [p.stat().st_size for p in out.glob("*_*.bin")]
    print(f"建物 {total} 棟、水面の三角形 {faces}、岸の線 {sum(map(len, coast.values()))}、区画 {len(names)}、海だけの区画 {len(open_)}")
    print(f"区画 計 {sum(sizes) / 1e6:.2f} MB（最大 {max(sizes) / 1e3:.0f} kB）、地形 {len(packed) / 1e6:.2f} MB、標高 {land.min():.1f}〜{land.max():.1f} m")


if __name__ == "__main__":
    main()
