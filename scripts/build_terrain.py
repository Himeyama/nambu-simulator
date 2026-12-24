"""国土地理院の標高タイル (DEM5A、欠けた所は DEM10B) と OpenStreetMap の草地・林から、沿線の地形データを作る。

使い方: uv run --no-project --with numpy --with scipy --with pillow python -I scripts/build_terrain.py タイルの置き場 草地.json app/data

app/data/terrain.json  格子の位置と、線路沿いの地面の高さ g（5 m ごと、標高 m）
app/data/terrain.bin   格子の標高（UNIT m 単位、横の差分、int16）に、草の種類（uint8、0 = なし、1 = 緑の地面、2 = 草むら）を続けて gzip したもの
草地.json は、landuse=grass|meadow|village_green|forest と natural=grassland|scrub|wood|heath の way を Overpass API から out tags geom で取ったもの。
座標は x = 東、z = 南 (m)。線路の近くの地面は、線路に合わせて平らにならす。
"""

import gzip
import io
import json
import math
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_dilation, distance_transform_edt, gaussian_filter, gaussian_filter1d, map_coordinates, maximum_filter1d, median_filter
from scipy.spatial import cKDTree

LAT0, LON0 = math.radians(35.555), math.radians(139.67)
A, E2 = 6378137.0, 6.69437999014e-3
W = math.sqrt(1 - E2 * math.sin(LAT0) ** 2)
EAST, NORTH = A / W * math.cos(LAT0), A * (1 - E2) / W**3
ZOOM = 15
CELL = 10  # 格子の間隔 (m)
REACH = 2700  # 線路からこの距離までを正しい標高にする (m)
UNIT = 0.02
SPREAD = 2.95
PLAZAS = {"川崎": 195, "武蔵中原": 60}  # 駅前を作り込んだ駅で、平らにならす幅 (m)
URL = "https://cyberjapandata.gsi.go.jp/xyz/{kind}/{z}/{x}/{y}.png"


def pixel(x, z):
    """街の座標から、ズーム ZOOM の世界の画素の位置へ。"""
    lon, lat = LON0 + np.asarray(x) / EAST, LAT0 - np.asarray(z) / NORTH
    size = 256 * 2**ZOOM
    return (lon / (2 * math.pi) + 0.5) * size, (0.5 - np.arcsinh(np.tan(lat)) / (2 * math.pi)) * size


def download(folder, kind, z, x, y):
    path = folder / f"{kind}-{z}-{x}-{y}.png"
    if not path.exists():
        try:
            with urllib.request.urlopen(URL.format(kind=kind, z=z, x=x, y=y), timeout=30) as r:
                path.write_bytes(r.read())
        except urllib.error.HTTPError as error:
            if error.code != 404:
                raise
            path.write_bytes(b"")
    data = path.read_bytes()
    if not data:
        return np.full((256, 256), np.nan)
    rgb = np.asarray(Image.open(io.BytesIO(data)).convert("RGB")).astype(np.int64)
    v = rgb[..., 0] * 65536 + rgb[..., 1] * 256 + rgb[..., 2]
    return np.where(v == 1 << 23, np.nan, np.where(v < 1 << 23, v, v - (1 << 24)) * 0.01)


def tile(folder, x, y):
    fine = download(folder, "dem5a_png", ZOOM, x, y)
    if np.isnan(fine).mean() < 0.3:
        return fine
    coarse = download(folder, "dem_png", ZOOM - 1, x // 2, y // 2)
    part = coarse[y % 2 * 128 : y % 2 * 128 + 128, x % 2 * 128 : x % 2 * 128 + 128]
    return np.where(np.isnan(fine), part.repeat(2, 0).repeat(2, 1), fine)


def smoothstep(v, a, b):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def plants(source, target, route, x0, z0, height, used):
    """草の種類。地図の草地と、造成されていない急な斜面に生やす。建物のある所には草むらを置かない。"""
    nz, nx = height.shape

    def paint(rings):
        image = Image.new("1", (nx, nz))
        draw = ImageDraw.Draw(image)
        for ring in rings:
            draw.polygon([((x - x0) / CELL, (z - z0) / CELL) for x, z in ring], fill=1)
        return np.asarray(image)

    tall, wood = [], []
    for way in json.loads(source.read_text("utf-8"))["elements"]:
        g = way.get("geometry", [])
        if len(g) < 4 or g[0] != g[-1]:
            continue
        tags = way["tags"]
        ring = [((math.radians(p["lon"]) - LON0) * EAST, -(math.radians(p["lat"]) - LAT0) * NORTH) for p in g]
        (wood if tags.get("natural") == "wood" or tags.get("landuse") == "forest" else tall).append(ring)
    houses, last = [], len(route["x"]) - 1
    for index, chunk in json.loads((target / "buildings.json").read_text("utf-8")).items():
        i = min(last, max(0, int(index) * 50 // route["step"]))
        for _, _, *steps in chunk:
            p = np.cumsum(np.array(steps, float).reshape(-1, 2), axis=0) / 10 + (route["x"][i], route["z"][i])
            houses.append(p.tolist())
    slope = np.hypot(*np.gradient(height, CELL))
    out = np.zeros((nz, nx), np.uint8)
    out[paint(wood) | (slope > 0.13)] = 1
    out[(paint(tall) | (slope > 0.2)) & ~paint(houses)] = 2
    out[~used] = 0
    print(f"草むら {(out == 2).sum() / 1e4:.2f} km2、緑の地面 {(out == 1).sum() / 1e4:.2f} km2")
    return out


def main():
    cache, greens, target = map(Path, sys.argv[1:4])
    cache.mkdir(parents=True, exist_ok=True)
    route, lines, water = (json.loads((target / f"{n}.json").read_text("utf-8")) for n in ("route", "lines", "water"))
    rx, rz, deck = (np.array(route[k], float) for k in ("x", "z", "h"))

    # 格子の範囲と、要るタイル
    x0, z0 = (math.floor((v.min() - REACH) / CELL) * CELL for v in (rx, rz))
    nx, nz = (math.ceil((v.max() + REACH - o) / CELL) + 1 for v, o in ((rx, x0), (rz, z0)))
    gx, gz = np.meshgrid(x0 + np.arange(nx) * CELL, z0 + np.arange(nz) * CELL)
    nodes = np.column_stack([gx.ravel(), gz.ravel()])
    track = cKDTree(np.column_stack([rx, rz]))
    away, near = track.query(nodes, workers=4)
    used = away < REACH
    px, py = pixel(nodes[:, 0], nodes[:, 1])
    tiles = sorted({(int(a), int(b)) for d in (-40, 40) for a, b in np.unique(np.column_stack([(px[used] + d) // 256, (py[used] + d) // 256]), axis=0)})
    print(f"格子 {nx} x {nz}, タイル {len(tiles)} 枚")
    left, top = min(t[0] for t in tiles), min(t[1] for t in tiles)
    dem = np.full(((max(t[1] for t in tiles) - top + 1) * 256, (max(t[0] for t in tiles) - left + 1) * 256), np.nan)
    with ThreadPoolExecutor(6) as pool:
        for (x, y), data in zip(tiles, pool.map(lambda t: tile(cache, *t), tiles)):
            dem[(y - top) * 256 : (y - top + 1) * 256, (x - left) * 256 : (x - left + 1) * 256] = data
    print(f"標高 {np.nanmin(dem):.1f}〜{np.nanmax(dem):.1f} m")

    # 川や池の中は使わず、岸の高さから埋める（水面は地面より一段低く描かれる）
    mask = Image.new("1", dem.shape[::-1])
    draw = ImageDraw.Draw(mask)
    for rings in water["areas"]:
        for i, ring in enumerate(rings):
            p = np.cumsum(np.array(ring, float).reshape(-1, 2), axis=0) / 10
            a, b = pixel(p[:, 0], p[:, 1])
            draw.polygon(list(zip(a - left * 256, b - top * 256)), fill=0 if i else 1)
    dem[binary_dilation(np.asarray(mask), iterations=1)] = np.nan

    valid = (~np.isnan(dem)).astype(np.float32)
    filled = np.nan_to_num(dem).astype(np.float32)
    levels = [(gaussian_filter(filled * valid, s), gaussian_filter(valid, s)) for s in (1.2, 4, 14, 50)]

    def height(x, z):
        a, b = pixel(x, z)
        at = [np.ravel(b) - top * 256 - 0.5, np.ravel(a) - left * 256 - 0.5]
        out = np.zeros(at[0].shape)
        for total, weight in reversed(levels):
            w = map_coordinates(weight, at, order=1, mode="nearest")
            v = map_coordinates(total, at, order=1, mode="nearest") / np.maximum(w, 1e-6)
            k = smoothstep(w, 0.05, 0.6)
            out = out * (1 - k) + v * k
        return out.reshape(np.shape(x))

    ground = height(gx, gz).ravel()
    filled_ = distance_transform_edt(~used.reshape(nz, nx), return_distances=False, return_indices=True)
    ground = ground.reshape(nz, nx)[tuple(filled_)].ravel()

    # 線路沿いの地面。地上では線路のある所、高架や盛土では両脇の標高を使う
    tx, tz = np.gradient(rx), np.gradient(rz)
    size = np.hypot(tx, tz)
    tx, tz = tx / size, tz / size
    across = lambda offsets: np.median([height(rx + tz * d, rz - tx * d) for d in offsets], axis=0)
    beside = smoothstep(gaussian_filter1d(deck, 4), 0.1, 1.5)
    g = across([-5, -3.7, -2, 0, 2]) * (1 - beside) + across([-42, -34, -26, 26, 34, 42]) * beside
    g = gaussian_filter1d(median_filter(g, 21, mode="nearest"), 14, mode="nearest")

    # ほかの路線の、地上を走る所
    points, values = [], []
    for flat in [*lines["tracks"], lines["tail"]]:
        p = np.array(flat, float).reshape(-1, 3)
        s = np.r_[0, np.cumsum(np.hypot(np.diff(p[:, 0]), np.diff(p[:, 2])))]
        if s[-1] < 5:
            continue
        at = np.arange(0, s[-1], 5)
        x, y, z = (np.interp(at, s, p[:, k]) for k in range(3))
        v = gaussian_filter1d(median_filter(height(x, z), 17, mode="nearest"), 10, mode="nearest")
        low = y < 1
        points.append(np.column_stack([x, z])[low])
        values.append(v[low])
    points, values = np.concatenate(points), np.concatenate(values)
    d, i = cKDTree(points).query(nodes, k=10, distance_upper_bound=45, workers=4)
    share = np.where(np.isfinite(d), 1 / (np.minimum(d, 1e6) ** 2 + 4), 0)
    total = share.sum(1)
    mean = (share * np.r_[values, 0][i]).sum(1) / np.maximum(total, 1e-12)
    keep = np.where(np.isfinite(d[:, 0]), 1 - smoothstep(np.minimum(d[:, 0], 1e6), 17, 42), 0)
    ground = ground * (1 - keep) + mean * keep

    # 南武線の近く。隣の線路やホームの外側まで平らにする
    side = (nodes[:, 0] - rx[near]) * tz[near] - (nodes[:, 1] - rz[near]) * tx[near]
    edge = np.where(side > 0, maximum_filter1d(np.array(lines["left"]), 17)[near], maximum_filter1d(-np.array(lines["right"]), 17)[near]) + SPREAD + 15
    for name, middle in route["stations"]:
        far = np.abs(near * route["step"] - middle)
        edge = np.maximum(edge, 38 * (1 - smoothstep(far, 130, 220)))
        if name in PLAZAS:
            edge = np.maximum(edge, PLAZAS[name] * (1 - smoothstep(far, 330, 420)))
    keep = 1 - smoothstep(away, edge, edge + 28)
    ground = ground * (1 - keep) + g[near] * keep

    grid = np.round(ground.reshape(nz, nx) / UNIT).astype(np.int16)
    grass = plants(greens, target, route, x0, z0, grid * UNIT, used.reshape(nz, nx))
    packed = gzip.compress(np.diff(grid, axis=1, prepend=np.int16(0)).astype("<i2").tobytes() + grass.tobytes(), 9, mtime=0)
    (target / "terrain.bin").write_bytes(packed)
    head = {"cell": CELL, "unit": UNIT, "x": x0, "z": z0, "nx": nx, "nz": nz, "g": [round(float(v), 3) for v in g]}
    (target / "terrain.json").write_text(json.dumps(head, separators=(",", ":")), "utf-8")
    print(f"terrain.bin {len(packed) / 1e6:.2f} MB")
    grade = np.diff(g) / route["step"] * 1000
    print(f"線路の地面の勾配 最大 {np.abs(grade).max():.1f} ‰、レールの勾配 最大 {np.abs(np.diff(g + deck)).max() / route['step'] * 1000:.1f} ‰")
    for name, middle in route["stations"]:
        print(f"{name}: 地面 {g[round(middle / 5)]:.1f} m")
    print("250 m ごと:", " ".join(f"{v:.1f}" for v in g[::50]))


main()
