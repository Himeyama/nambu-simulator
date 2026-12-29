"""小田原線（登戸〜新百合ヶ丘）を運転できるように、app/data の線路・地形・道路・高架橋を作る。

使い方: 先に、小田原線を入れる前の lines.json・roads.json・overpasses.json・terrain.json・terrain.bin を、1つのフォルダーに取り出しておく。
        uv run --no-project --with numpy --with scipy --with pillow --with shapely --with mapbox-vector-tile --with mapbox-earcut python -I -X utf8 scripts/build_odakyu.py 取り出したフォルダー 元データ app/data
元データは、fetch_city.py で取った国土地理院のベクトルタイル (map) と標高タイル (dem)。走らせた後で build_city.py も走らせる。

- 線路は、登戸〜向ヶ丘遊園の先は OpenStreetMap、その西は国土地理院の中心線に、航空写真で測った駅の線路の横位置を加えたもの。
- 運転する2本は rides.odakyu の up（新百合ヶ丘へ向かう線）と down（登戸へ向かう線）、ほかの線は sides に、線路の番号を書く。
- これらの線路の高さは標高そのもので、lines.json の level に番号を書いて、平らな地面からの高さで書いたほかの線路と区別する。
- 地形の格子を西へ広げ、小田原線の周りの地面を線路に合わせてならす。いままでの範囲の値は、線路の周りのほかは変えない。
"""

import gzip
import importlib.util
import json
import math
import sys
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import mapbox_vector_tile
import numpy as np
import shapely
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates, median_filter
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree

spec = importlib.util.spec_from_file_location("build_city", Path(__file__).with_name("build_city.py"))
city = importlib.util.module_from_spec(spec)
sys.modules["build_city"] = city
spec.loader.exec_module(city)
smoothstep = city.smoothstep

STEP = 5  # 線路の点の間隔 (m)
WEST = -16680  # 広げた格子の西の端
FINE = 340  # 小田原線からこの距離まで、細かい地形を作る (m)。build_city.py の FINE_ODAKYU と同じ
ROADS = 260  # この距離までの道路を足す (m)
NAMBU = 650  # 南武線からこの距離までは、もとの道路がある (m)
GRADE = 0.028  # いちばん急な勾配
OLD = [6, 7, 8, *range(42, 54)]  # 作り直すもとの線路。向ヶ丘遊園の先〜登戸〜多摩川の先
END = (-15560, -3990)  # 線路を敷く端。柿生の手前
TAMA_END = -15620  # 多摩線を敷く端の x

# 航空写真で測った、線路の横位置。(中心 x, z, 進む向き) を原点とする、進む向き (m) と右向き (m)
SHIN = (-14730, -5408, -136.8)  # 新百合ヶ丘のホームの中心
YURI = {
    "down": [(-273, -3.4), (-173, -3.6), (-104, -5.9), (-70, -6.4), (0, -7.5), (50, -8.5), (80, -9.1), (181, -9.5), (330, -9.1)],
    "up": [(-273, 9.6), (-173, 8.9), (-104, 9.9), (-70, 11.3), (0, 10.1), (50, 8.7), (80, 6.3), (181, 6.3), (330, 5.9)],
    1: [(-170, -8.6), (-104, -13.6), (-70, -19), (0, -21.5), (50, -22.5), (80, -18.8), (118, -16.4), (181, -13.6)],
    3: [(-273, 0.4), (-173, 0.2), (-104, -2.1), (-70, -2.6), (0, -3.7), (50, -4.7), (80, -5.3), (181, -4.9), (330, -4.1)],
    4: [(-273, 5.8), (-173, 5.1), (-104, 6.1), (-70, 7.5), (0, 6.3), (50, 4.9), (80, 2.5), (181, 1.6), (330, 0.7)],
    6: [(-170, 13), (-104, 18.5), (-70, 21.8), (0, 21.8), (50, 21.3), (80, 16.2), (118, 14.4), (181, 11.6)],
}
QUAD = (-500, -400)  # この間で、複線から4線へ広がる（新百合ヶ丘の中心からの距離）
MUKO = (-9455, -6958, -152.2)
MUKO1 = [(-38, 0), (-8, 2.6), (20, 7.4), (60, 9.6), (110, 12.3), (150, 10.8), (178, 8.7), (211, 5), (240, 1.6), (256, 0)]  # 向ヶ丘遊園の1番線。下り線からの、左への距離
STATIONS = {"登戸": (-9108.9, -7344.2), "向ヶ丘遊園": (-9554, -6905.8), "生田": (-11617, -6655), "読売ランド前": (-12887, -6632), "百合ヶ丘": (-13951, -5995), "新百合ヶ丘": (-14730, -5408)}


def points(flat):
    return np.array(flat, float).reshape(-1, 3)


def length(p):
    return np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p[:, [0, -1]], axis=0).T))])


def resample(p, step=STEP):
    s = length(p)
    keep = np.concatenate([[True], np.diff(s) > 1e-6])
    p, s = p[keep], s[keep]
    t = np.linspace(0, s[-1], max(2, round(s[-1] / step) + 1))
    return np.stack([np.interp(t, s, p[:, k]) for k in range(p.shape[1])], 1)


def blur(v, width, step=STEP):
    r = round(width * 3 / step)
    w = np.exp(-0.5 * (np.arange(-r, r + 1) * step / width) ** 2)
    padded = np.concatenate([2 * v[0] - v[r:0:-1], v, 2 * v[-1] - v[-2:-r - 2:-1]])
    return np.convolve(padded, w / w.sum(), "valid")


def smooth(p, width):
    return np.stack([blur(p[:, k], width) for k in range(p.shape[1])], 1)


def frame(at):
    a = math.radians(at[2])
    u = np.array([math.cos(a), -math.sin(a)])
    return np.array(at[:2], float), u, np.array([-u[1], u[0]])


def place(at, x, y):
    o, u, v = frame(at)
    return o + u * x + v * y


class Line:
    """折れ線。長さ s と、右向きの横位置 y で、近くの点を表す。"""

    def __init__(self, p):
        self.p, self.s = p, length(p)
        self.shape = shapely.linestrings(p[:, [0, -1]])

    def at(self, s):
        return np.stack([np.interp(s, self.s, self.p[:, k]) for k in range(self.p.shape[1])], -1)

    def turn(self, s):
        a, b = self.at(np.asarray(s) - 3.0), self.at(np.asarray(s) + 3.0)
        d = (b - a)[..., [0, -1]]
        return d / np.hypot(d[..., 0], d[..., 1])[..., None]

    def find(self, q):
        q = np.asarray(q, float).reshape(-1, 2)
        s = shapely.line_locate_point(self.shape, shapely.points(q))
        d, u = q - self.at(s)[:, [0, -1]], self.turn(s)
        return s, -d[:, 0] * u[:, 1] + d[:, 1] * u[:, 0]

    def beside(self, s, y):
        u = self.turn(s)
        return self.at(s)[..., [0, -1]] + np.stack([-u[..., 1], u[..., 0]], -1) * np.asarray(y)[..., None]


# ---------- 元データ ----------
def features(path):
    """ベクトルタイル1枚の、線路・道路・水面。街の座標。"""
    z, x, y = map(int, path.stem.split("-"))
    data, n, out = path.read_bytes(), 2**z, []
    if not data:
        return out
    layers = mapbox_vector_tile.decode(gzip.decompress(data) if data[:2] == b"\x1f\x8b" else data, default_options={"y_coord_down": True})

    def move(p):
        lon = (x + p[:, 0] / extent) / n * 360 - 180
        lat = np.degrees(np.arctan(np.sinh(math.pi * (1 - 2 * (y + p[:, 1] / extent) / n))))
        return np.column_stack(city.world(lon, lat))

    for name in ("RailCL", "RdCL", "WA"):
        if name in layers:
            extent = layers[name]["extent"]
            for f in layers[name]["features"]:
                for g in shapely.get_parts(shapely.transform(shapely.geometry.shape(f["geometry"]), move)):
                    out.append((name, f["properties"], g))
    return out


def chain(parts, start, end):
    """線の集まりを、start の近くから end の近くまで、最短の道筋でつなぐ。タイルの境で重なっている線も、近い点どうしでつながる。"""
    lists = [resample(shapely.get_coordinates(g), 3) for g in parts]
    nodes = np.concatenate(lists)
    first = np.cumsum([0, *map(len, lists)])
    inside = np.concatenate([np.arange(a, b - 1) for a, b in zip(first, first[1:])])
    pairs = np.concatenate([np.column_stack([inside, inside + 1]), cKDTree(nodes).query_pairs(2.2, output_type="ndarray")])
    size = np.hypot(*(nodes[pairs[:, 0]] - nodes[pairs[:, 1]]).T) + 0.01
    graph = csr_matrix((size, pairs.T), shape=(len(nodes),) * 2)
    a, b = (int(np.hypot(*(nodes - p).T).argmin()) for p in (start, end))
    far, back = dijkstra(graph, directed=False, indices=a, return_predecessors=True)
    assert np.isfinite(far[b]), "線路がつながっていない"
    out = [b]
    while out[-1] != a:
        out.append(back[out[-1]])
    return nodes[out[::-1]]

class Dem:
    """標高タイルから、水の中を除いてならした標高。"""

    def __init__(self, folder, water, x0, x1, z0, z1):
        px, py = city.pixel(np.array([x0, x1]), np.array([z0, z1]))
        left, top = int(px[0] // 256), int(py[0] // 256)
        wide, tall = int(px[1] // 256) - left + 1, int(py[1] // 256) - top + 1
        dem = np.full((tall * 256, wide * 256), np.nan, np.float32)
        for i in range(wide):
            for k in range(tall):
                x, y = left + i, top + k
                fine = city.dem_tile(folder / "dem" / f"dem5a_png-15-{x}-{y}.png")
                if np.isnan(fine).mean() > 0.3:
                    part = city.dem_tile(folder / "dem" / f"dem_png-14-{x // 2}-{y // 2}.png")[y % 2 * 128 : y % 2 * 128 + 128, x % 2 * 128 : x % 2 * 128 + 128]
                    fine = np.where(np.isnan(fine), part.repeat(2, 0).repeat(2, 1), fine)
                dem[k * 256 : (k + 1) * 256, i * 256 : (i + 1) * 256] = fine
        kk, ii = np.mgrid[0 : tall * 256, 0 : wide * 256]
        lon = ((ii + 0.5 + left * 256) / (256 * 2**15) - 0.5) * 360
        lat = np.degrees(np.arctan(np.sinh(math.pi * (1 - 2 * (kk + 0.5 + top * 256) / (256 * 2**15)))))
        x, z = city.world(lon, lat)
        dem[shapely.contains_xy(water, x, z)] = np.nan
        ok = (~np.isnan(dem)).astype(np.float32)
        filled = np.nan_to_num(dem)
        self.levels = [(gaussian_filter(filled * ok, s), gaussian_filter(ok, s)) for s in (1, 4, 14, 50)]
        self.left, self.top = left, top

    def at(self, x, z):
        px, py = city.pixel(x, z)
        at = [np.ravel(py) - self.top * 256 - 0.5, np.ravel(px) - self.left * 256 - 0.5]
        out = np.zeros(at[0].shape)
        for total, weight in reversed(self.levels):
            w, v = (map_coordinates(f, at, order=1, mode="nearest") for f in (weight, total))
            k = smoothstep(w, 0.05, 0.6)
            out = out * (1 - k) + v / np.maximum(w, 1e-6) * k
        return out.reshape(np.shape(x))


class Terrain:
    """いままでの細かい地形。app/terrain.js の at と lift と同じ計算。"""

    def __init__(self, folder):
        self.head = json.loads((folder / "terrain.json").read_text("utf-8"))
        raw = gzip.decompress((folder / "terrain.bin").read_bytes())
        nx, nz = self.head["nx"], self.head["nz"]
        self.steps = np.cumsum(np.frombuffer(raw, "<i2", nx * nz).reshape(nz, nx).astype(np.int32), axis=1)
        self.heights = self.steps * self.head["unit"]
        self.plants = np.frombuffer(raw, np.uint8, nx * nz, nx * nz * 2).reshape(nz, nx)
        w, h = math.ceil(nx / 5) + 1, math.ceil(nz / 5) + 1
        g = self.heights[np.minimum(np.arange(h) * 5, nz - 1)][:, np.minimum(np.arange(w) * 5, nx - 1)]
        for _ in range(2):
            for axis in (1, 0):
                e = np.pad(g, [(1, 1) if a == axis else (0, 0) for a in (0, 1)], mode="edge")
                g = sum(np.take(e, np.arange(d, d + g.shape[axis]), axis) for d in range(3)) / 3
        self.trend = g

    def at(self, x, z):
        u, v = (x - self.head["x"]) / 10, (z - self.head["z"]) / 10
        i, k = np.floor(u).astype(int), np.floor(v).astype(int)
        s, t, h = u - i, v - k, self.heights
        low = h[k, i] + (h[k, i + 1] - h[k, i]) * s + (h[k + 1, i] - h[k, i]) * t
        d = h[k + 1, i + 1]
        return np.where(s + t <= 1, low, d + (h[k + 1, i] - d) * (1 - s) + (h[k, i + 1] - d) * (1 - t))

    def lift(self, x, y, z):
        t = np.clip(y / 4, 0, 1)
        k, own = t * t * (3 - 2 * t), self.at(x, z)
        trend = map_coordinates(self.trend, [(z - self.head["z"]) / 50, (x - self.head["x"]) / 50], order=1, mode="nearest")
        return np.maximum(y + own + (trend - own) * k, own + np.minimum(y, 0.5))


# ---------- 線路 ----------
def tracks(lines, rail):
    """線路の平面の形。名前 → 点の並び [x, z]。"""
    old = {i: points(lines["tracks"][i])[:, [0, 2]] for i in OLD}
    join = lambda *names: np.concatenate([old[n] for n in names])
    center = Line(smooth(resample(chain([g for _, g in rail], (-11337.5, -6689.6), END)), 10))  # 国土地理院の、複線の中心
    tama = Line(smooth(resample(chain([g for _, g in rail], (-15125.4, -5026.5), (TAMA_END, -4880))), 8))
    zero = center.find([SHIN[:2]])[0][0]  # 新百合ヶ丘の中心
    spots = {name: center.find([place(SHIN, *p) for p in list_]) for name, list_ in YURI.items()}

    def side(name, before, after):
        s, y = spots[name]
        return PchipInterpolator([zero + v for v, _ in before] + s.tolist() + [zero + v for v, _ in after], [y_ for _, y_ in before] + y.tolist() + [y_ for _, y_ in after])

    last, far = center.s[-1], center.s[-1] - zero
    offsets = {"down": side("down", [(-zero, -1.9), (QUAD[0], -1.9), (QUAD[1], -5.6)], [(460, -1.9 - 2.5), (560, -1.9), (far, -1.9)]), "up": side("up", [(-zero, 1.9), (QUAD[0], 1.9), (QUAD[1], 5.6)], [(460, 6.5), (620, 1.9), (far, 1.9)])}
    s = np.arange(0, last, STEP)
    west = {name: center.beside(s, f(s)) for name, f in offsets.items()}
    out = {}
    out["down"] = smooth(resample(np.concatenate([(lambda p: p[p[:, 0] > -11285])(join(52, 46, 43, 42, 8)), west["down"][2:]])), 12)
    out["up"] = smooth(resample(np.concatenate([(lambda p: p[p[:, 0] > -11285])(np.concatenate([old[51][::-1], old[47][::-1], old[45][::-1], old[6][::-1]])), west["up"][2:]])), 12)
    d, u = Line(out["down"]), Line(out["up"])
    out["n2"] = resample(np.concatenate([old[53], old[48]]))
    n3 = np.concatenate([old[50][::-1], old[49][::-1], old[44][::-1], old[7][::-1]])
    n3 = resample(n3)
    apart = np.abs(u.find(n3)[1])
    n3 = n3[: np.flatnonzero((apart < 0.35) & (n3[:, 0] < -9680))[0] + 1]
    out["n3"] = np.concatenate([n3[:-1], u.at(u.find(n3[-1:])[0])])
    m = d.find([place(MUKO, x, -3) for x, _ in MUKO1])[0]
    t = np.arange(m[0], m[-1], STEP)
    out["m1"] = d.beside(t, -PchipInterpolator(m, [v for _, v in MUKO1])(t))
    out["m1"][[0, -1]] = d.at(t[[0, -1]])

    def branch(name, host, toes):
        """両端が host に付く線路。toes は、付く所の新百合ヶ丘の中心からの距離。"""
        s, y = spots[name]
        hs = host.find(center.at(s))[0]
        hy = host.find(center.beside(s, y))[1]
        ends = host.find(center.at(np.array([zero + v for v in toes])))[0]
        f = PchipInterpolator([ends[0], *hs, ends[1]], [0, *hy, 0])
        t = np.arange(ends[0], ends[1], STEP)
        p = host.beside(t, f(t))
        p[[0, -1]] = host.at(t[[0, -1]])
        return p

    out["s1"], out["s6"] = branch(1, d, (-222, 262)), branch(6, u, (-222, 262))
    for name, host, toe, base in ((3, d, -520, 1.9), (4, u, -520, -1.9)):  # 多摩線。複線から分かれ、駅の先で小田原線をまたぐ
        s, y = spots[name]
        f = PchipInterpolator([zero + QUAD[1], *s], [offsets["down" if name == 3 else "up"](zero + QUAD[1]) + 2 * base, *y])
        t = np.arange(zero + QUAD[1], s[-1], STEP)
        p = center.beside(t, f(t))
        a = host.find(center.at(np.array([zero + toe])))[0][0]
        b = host.find(p[:1])[0][0]
        k = np.linspace(0, 1, 24)[:-1]
        lead = host.beside(a + (b - a) * k, base * 2 * k * k * (3 - 2 * k))
        lead[0] = host.at(a)
        ts, _ = tama.find(center.at(np.array([zero + 420.0])))
        tail = tama.beside(np.arange(ts[0], tama.s[-1], STEP), np.full(len(np.arange(ts[0], tama.s[-1], STEP)), -1.9 if name == 3 else 1.9))
        q = smooth(resample(np.concatenate([lead, p, tail])), 10)
        q[0] = lead[0]
        out[f"s{name}"] = q
    return out, center, zero


def limit(h, s, grade):
    """勾配が grade を超えないように、山を削り谷を埋めて、その中間をとる。"""
    d = np.abs(s[:, None] - s[None, :]) * grade
    return ((h[None, :] + d).min(1) + (h[None, :] - d).max(1)) / 2


def main():
    before, source, target = map(Path, sys.argv[1:4])
    lines, roads, overpasses = (json.loads((before / f"{n}.json").read_text("utf-8")) for n in ("lines", "roads", "overpasses"))
    route = json.loads((target / "route.json").read_text("utf-8"))
    terrain = Terrain(before)
    files = [p for p in (source / "map").glob("14-*.pbf") if 14537 <= int(p.stem.split("-")[1]) <= 14545 and 6451 <= int(p.stem.split("-")[2]) <= 6459]
    with ProcessPoolExecutor(8) as pool:
        found = [f for part in pool.map(features, files) for f in part]
    rail = [(p, g) for name, p, g in found if name == "RailCL" and p.get("vt_rtcode") != "JR" and p.get("vt_railstate") != "トンネル" and g.length > 0]
    water = shapely.union_all([shapely.make_valid(g) for name, _, g in found if name == "WA"])
    shapely.prepare(water)
    plan, center, zero = tracks(lines, rail)
    line = {name: Line(p) for name, p in plan.items()}
    down, up = line["down"], line["up"]
    print({name: round(v.s[-1]) for name, v in line.items()})

    # ---------- 高さ ----------
    dem = Dem(source, water, -16900, -8900, -8000, -3600)
    bridges = shapely.union_all([g for p, g in rail if p.get("vt_railstate") == "橋・高架" and g.bounds[0] < -9400])  # 道や川を越える所
    # もとの線路の高さ。登戸の高架は、いままでと同じ標高にする
    keys = np.concatenate([resample(points(lines["tracks"][i]), 4) for i in OLD])
    tree = cKDTree(keys[:, [0, 2]])

    def lifted(p):
        return terrain.lift(p[:, 0], keys[tree.query(p)[1], 1], p[:, 1])

    ways = shapely.linestrings(down.p)
    middle = down.p  # 高さは、下り線に沿って決める
    s = down.s
    ground = np.median([dem.at(*down.beside(s, np.full(len(s), y)).T) for y in (-1.5, 0, 2, 4, 5.5)], axis=0)
    off = shapely.dwithin(bridges, shapely.points(middle), 12)
    good = ~off
    ground = np.interp(s, s[good], ground[good])
    ground = median_filter(ground, 25, mode="nearest")
    top, foot = down.find([(-9215, -7142), (-9490, -6938)])[0]  # 高架から地上へ降りる区間
    h = np.where(s < top, lifted(middle), ground)
    for _ in range(3):
        h[s >= foot] = limit(blur(ground, 45)[s >= foot], s[s >= foot], GRADE)
    between = (s >= top) & (s < foot)
    a, b = h[s < top][-1], h[s >= foot][0]
    h[between] = np.interp(s[between], [top, foot], [a, b])
    h = blur(np.where(s < top, median_filter(h, 9), h), 28)
    grade = np.abs(np.diff(h) / np.diff(s))
    print(f"勾配 地上 {grade[s[1:] > foot].max() * 1000:.0f}‰、高架から {grade[between[1:]].max() * 1000:.0f}‰。地面との差 {np.percentile((h - ground)[s > foot], [0, 5, 50, 95, 100]).round(1)}")

    def level(p):
        return np.interp(down.find(p)[0], s, h)

    heights = {name: level(p) for name, p in plan.items()}
    for name in ("s3", "s4"):  # 小田原線をまたぐ上り坂
        t, _ = center.find(plan[name])
        own = length(plan[name])
        start = np.interp(zero + 300, t[: np.argmax(t)], own[: np.argmax(t)])
        rise = np.clip(own - start, 0, None) * 0.033
        heights[name] = blur(heights[name] + np.minimum(rise, 8.4), 15)
        heights[name][own < start - 60] = level(plan[name])[own < start - 60]
    order = ["down", "up", "n2", "n3", "m1", "s1", "s3", "s4", "s6"]
    made = {name: np.column_stack([plan[name][:, 0], heights[name], plan[name][:, 1]]) for name in order}
    made["up"] = made["up"][::-1]  # 登戸へ向かう向き

    kept = [t for i, t in enumerate(lines["tracks"]) if i not in OLD]
    number = {n: i for i, n in enumerate(i for i in range(len(lines["tracks"])) if i not in OLD)}
    for ride in lines["rides"].values():
        for way in ride:
            ride[way] = number[ride[way]]
    for p in lines["paths"]:
        if "track" in p:
            p["track"] = number[p["track"]]
    first = len(kept)
    new = {name: first + i for i, name in enumerate(order)}
    lines["tracks"] = kept + [np.round(made[name], 2).ravel().tolist() for name in order]
    lines["level"] = list(new.values())
    lines["rides"]["odakyu"] = {"up": new["down"], "down": new["up"], "sides": [new[n] for n in order[2:]]}
    for i, name in ((0, "down"), (1, "up")):
        own = Line(made[name])
        stops = sorted(own.find(list(STATIONS.values()))[0].round(1).tolist())
        lines["paths"][i] = {"kind": "blueband", "cars": 10, "every": 170, "kmh": 80, "stops": stops, "track": new[name]}
    at = down.find(list(STATIONS.values()))[0]
    print("駅の距離程", dict(zip(STATIONS, at.round(1).tolist())))

    # ---------- 地形 ----------
    head, shift = terrain.head, (terrain.head["x"] - WEST) // 10
    nx, nz = head["nx"] + shift, head["nz"]
    grid = np.concatenate([terrain.steps[:, :1].repeat(shift, 1), terrain.steps], axis=1) * head["unit"]
    plants = np.concatenate([np.zeros((nz, shift), np.uint8), terrain.plants], axis=1)
    k, i = np.mgrid[0:nz, 0:nx]
    x, z = WEST + i * 10.0, head["z"] + k * 10.0
    rows = np.concatenate([made[n] for n in order])
    fine = cKDTree(rows[:, [0, 2]])
    box = (x < -8800) & (z > -8000) & (z < -3500)
    away = np.full(x.shape, 1e9)
    away[box] = fine.query(np.column_stack([x[box], z[box]]), workers=8)[0]
    nambu = cKDTree(np.column_stack([route["x"], route["z"]]))
    far = np.full(x.shape, 0.0)
    far[box] = nambu.query(np.column_stack([x[box], z[box]]), workers=8)[0]
    fresh = (away < FINE + 60) & (far > 2600)  # いままで粗い地形だった所
    natural = dem.at(x[fresh], z[fresh])
    k_ = smoothstep(far[fresh], 2600, 2700)
    grid[fresh] = np.where(x[fresh] < head["x"], natural, grid[fresh] * (1 - k_) + natural * k_)
    old_city = json.loads((target / "city/tiles.json").read_text("utf-8"))["terrain"]
    marks = np.frombuffer(gzip.decompress((target / "city/terrain.bin").read_bytes()), np.uint8)[old_city["nx"] * old_city["nz"] * 2 :].reshape(old_city["nz"], old_city["nx"])
    plants[fresh] = marks[np.round((z[fresh] - old_city["z"]) / 20).astype(int), np.round((x[fresh] - old_city["x"]) / 20).astype(int)] & 1
    nature = grid.copy()
    # 線路の周りをならす
    ways_ = [made[n] for n in order]
    near = np.flatnonzero((away < 48).ravel())
    nodes = np.column_stack([x.ravel()[near], z.ravel()[near]])
    dense = np.concatenate([resample(p, 5) for p in ways_])
    d, j = cKDTree(dense[:, [0, 2]]).query(nodes, k=12, workers=8)
    w = 1 / (d**2 + 6)
    rail_y = (w * dense[j, 1]).sum(1) / w.sum(1)
    low = dense[j, 1].copy()
    low[d > 11] = np.inf
    own = grid.ravel()[near]
    lift = rail_y - own
    keep = 1 - smoothstep(d[:, 0], 14, 40)
    keep *= 1 - smoothstep(lift, 1.2, 2.4)  # 高い所は、盛土の擁壁か高架にする
    over = shapely.distance(shapely.points(nodes), bridges)
    keep *= smoothstep(over, 6, 16)
    keep[nodes[:, 0] > -9300] *= 0
    # 線路をまたぐ道の橋のたもとは、もとの高さを残す
    ends = np.concatenate([shapely.get_coordinates(g)[[0, -1]] for name, p, g in found if name == "RdCL" and p.get("vt_code") in (2703, 2713) and g.distance(shapely.linestrings(down.p)) < 30])
    e = cKDTree(ends).query(nodes)[0]
    keep *= np.where(own > rail_y + 2, smoothstep(e, 14, 26), 1)
    value = np.minimum(own * (1 - keep) + rail_y * keep, np.where(nodes[:, 0] > -9300, np.inf, low.min(1)))
    grid.ravel()[near] = value
    flat_ = plants.ravel()
    flat_[near[(d[:, 0] < 9) & (nodes[:, 0] < -9300)]] = 0
    slope = np.hypot(*np.gradient(grid, 10))
    plants[fresh & (slope > 0.2) & (away > 12)] = 2
    steps = np.round(grid / head["unit"]).astype(np.int16)
    packed = gzip.compress(np.diff(steps, axis=1, prepend=np.int16(0)).astype("<i2").tobytes() + plants.tobytes(), 9, mtime=0)
    (target / "terrain.bin").write_bytes(packed)
    (target / "terrain.json").write_text(json.dumps({**head, "x": WEST, "nx": nx}, separators=(",", ":")), "utf-8")
    print(f"terrain.bin {len(packed) / 1e6:.2f} MB")

    def floor(q):
        q = np.atleast_2d(q)
        return map_coordinates(grid, [(q[:, 1] - head["z"]) / 10, (q[:, 0] - WEST) / 10], order=1, mode="nearest")

    # ---------- 道路 ----------
    corridor = shapely.linestrings(center.p).union(shapely.linestrings(down.p[down.p[:, 0] < -9300])).buffer(ROADS)
    known = shapely.linestrings(np.column_stack([route["x"], route["z"]])).buffer(NAMBU)
    area = corridor.difference(known)
    shapely.prepare(area)
    KIND = {"3m-5.5m未満": (1, 40, 1), "5.5m-13m未満": (1, 62, 2), "13m-19.5m未満": (2, 105, 2), "19.5m以上": (2, 136, 4), "3m未満": (0, 25, 0)}
    surface, raised = defaultdict(list), []
    for name, p, g in found:
        if name != "RdCL" or not area.intersects(g):
            continue
        code, kind = p.get("vt_code"), KIND.get(p.get("vt_rnkwidth"), KIND["3m-5.5m未満"])
        if kind == KIND["5.5m-13m未満"] and p.get("vt_rdctg") != "市区町村道等":
            kind = (2, 74, 2)
        if code in (2711, 2713):
            kind = (0, 30, 0)
        if code in (2703, 2713):
            raised.append((kind, g))
        elif code in (2701, 2711):
            surface[kind].append(g)
    # 線路をまたぐ橋。ほかの橋は、地面の道として描く
    both = shapely.linestrings(down.p)
    decks = []
    for kind in {k for k, _ in raised}:
        merged = shapely.line_merge(shapely.union_all([g for k, g in raised if k == kind]))
        for g in shapely.get_parts(merged):
            (decks if g.intersects(both.buffer(8)) and g.bounds[0] < -9500 else surface[kind]).append((kind, g) if g.intersects(both.buffer(8)) and g.bounds[0] < -9500 else g)
    links = defaultdict(int)
    whole = {}
    for kind, list_ in surface.items():
        whole[kind] = [g for g in shapely.get_parts(shapely.line_merge(shapely.intersection(shapely.union_all(list_), area))) if g.geom_type == "LineString" and g.length > 3]
        for g in whole[kind]:
            for q in shapely.get_coordinates(g)[[0, -1]]:
                links[tuple(np.round(q).astype(int))] += 1
    wide = defaultdict(float)
    for kind, list_ in whole.items():
        for g in list_:
            for q in shapely.get_coordinates(g)[[0, -1]]:
                key = tuple(np.round(q).astype(int))
                wide[key] = max(wide[key], kind[1] / 2 + (24 if kind[0] == 2 else 0))
    # 交差点。端が、ほかの道の途中に付くこともある
    every = [g for list_ in whole.values() for g in list_]
    index = shapely.STRtree(every)
    added, meets = [], []
    for kind, list_ in whole.items():
        for g in list_:
            c = shapely.get_coordinates(g.simplify(0.15))
            trims = []
            for q in (c[0], c[-1]):
                others = [every[i] for i in index.query(shapely.points(q).buffer(1.5), predicate="intersects")]
                trims.append(round(wide[tuple(np.round(q).astype(int))] + 10) if len(others) > 2 else 0)
            flat = np.diff(np.round(c * 10).astype(int), axis=0, prepend=0)
            added.append([*kind, 0, *trims, *flat.ravel().tolist()])
            if kind[0] and g.bounds[0] < -9500:
                for hit in shapely.get_parts(g.intersection(both)):
                    if hit.geom_type == "Point" and not shapely.dwithin(bridges, hit, 7):
                        meets.append((kind, down.find([(hit.x, hit.y)])[0][0]))
    roads["roads"] += added
    print(f"道路 {len(added)} 本、{sum(g.length for g in every) / 1000:.1f} km")
    gates = []
    for kind, v in sorted(meets, key=lambda m: m[1]):
        if not gates or v - gates[-1] > 14:
            gates.append(round(float(v), 1))
    lines["rides"]["odakyu"]["crossings"] = gates
    print("踏切", len(gates), gates)
    # またぐ橋
    for kind, g in decks:
        c = shapely.get_coordinates(g)
        if g.length < 60:  # 短い橋は、両端を土手の上まで延ばす
            c = np.array([c[0] + (c[0] - c[-1]) / g.length * 9, *c, c[-1] + (c[-1] - c[0]) / g.length * 9])
        c = resample(c, 6)
        t = length(c)
        y = np.interp(t, [0, t[-1]], floor(c[[0, -1]]))
        q = up.find(c)[0]
        rails = np.max([np.where(np.abs(ln.find(c)[1]) < 4, np.interp(ln.find(c)[0], ln.s, heights[n]), -99) for n, ln in line.items()], axis=0)
        need = np.where(rails > -50, rails + 6.7 - y, 0).max()
        on = t[rails > -50]
        climb = np.minimum(t / max(1, on.min() - 4), (t[-1] - t) / max(1, t[-1] - on.max() - 4))
        y = y + max(0, need) * smoothstep(climb, 0, 1)
        half = {0: 3.0, 1: kind[1] / 10, 2: kind[1] / 10}[kind[0]]
        print(f"橋 {kind} 長さ {t[-1]:.0f} m 足す高さ {need:.1f} m たもと {floor(c[[0, -1]]).round(1)} もと {map_coordinates(nature, [(c[[0, -1], 1] - head["z"]) / 10, (c[[0, -1], 0] - WEST) / 10], order=1).round(1)} レール {rails.max():.1f} 位置 {c[len(c) // 2].round().tolist()}")
        overpasses["chains"].append({"name": "", "width": half, "lanes": max(1, kind[2]), "oneway": 0, "walk": 2 if kind[0] == 2 else 0, "pts": np.round(np.column_stack([c[:, 0], y - 0.55, c[:, 1]]), 2).ravel().tolist(), "solid": [0] * len(c)})

    # ---------- 架線柱 ----------
    poles = np.array(lines["poles"], float)
    gone = (poles[:, 0] < -9290) & (shapely.distance(shapely.points(poles[:, [0, 2]]), both) < 25)
    lines["poles"] = [p for p, skip in zip(lines["poles"], gone) if not skip]
    begin = down.find([(-9300, -7050)])[0][0]
    halls = [(at[1] + 8, 6), (at[2] - 46, 20), (at[3] - 7, 5), (at[4] - 5, 20), (at[5] - 5, 52)]  # 駅舎と跨線橋の下
    added = 0
    for v in np.arange(begin, s[-1] - 10, 42):
        if any(abs(v - m) < r for m, r in halls) or any(abs(v - g) < 7 for g in gates):
            v += 14
        o, turn = down.at(np.array([v]))[0], down.turn(np.array([v]))[0]
        right = np.array([-turn[1], turn[0]])
        ys = []
        for n, ln in line.items():
            t, _ = ln.find([o])
            q = ln.at(t)[0]
            if abs((q - o) @ turn) < 3 and abs((q - o) @ right) < 40 and not (n in ("s3", "s4") and np.interp(t[0], ln.s, heights[n]) - np.interp(v, s, h) > 1):
                ys.append((q - o) @ right)
        platform = min(abs(v - m) for m in at) < 112
        for side_, y in ((1, min(ys) - 2.9), (-1, max(ys) + 2.9)):  # 左と右
            if platform:
                y += -side_ * 5.2
            q = o + right * y
            lines["poles"].append([round(q[0], 1), round(float(np.interp(v, s, h)), 2), round(q[1], 1), round(math.atan2(*turn) * 1000), side_, 1])
            added += 1
    print("架線柱", gone.sum(), "→", added)
    for name, data in (("lines", lines), ("roads", roads), ("overpasses", overpasses)):
        (target / f"{name}.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), "utf-8")


if __name__ == "__main__":
    main()
