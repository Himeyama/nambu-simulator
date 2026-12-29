"""川崎市と横浜市鶴見区のうち、沿線の外側の道路を、国土地理院の最適化ベクトルタイルから作る。

使い方: uv run --no-project --with numpy --with scipy --with shapely --with mapbox-vector-tile python -I -X utf8 scripts/build_streets.py 置き場 app/data
置き場は fetch_city.py で取ったもの。read_city.py と build_city.py の後に走らせる。app/data の roads.json・overpasses.json・lines.json・city/terrain.bin を読み、app/data/city/roads.bin を書く。

- 道路の中心線 (RdCL) のうち、いまの roads.json と高架道に無いものを取る。トンネルは描かない。
- 幅は、地図の5段階の区分の範囲で、両側の建物までの距離から決める。
- 橋と高架は、地面につながる端から 5 % で上がる高さを点ごとに付ける。
- roads.bin は gzip。中身の並びは pack() を見ること。
"""

import gzip
import heapq
import json
import math
import pickle
import sys
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import mapbox_vector_tile
import numpy as np
import shapely
import shapely.ops
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
from shapely.geometry import LineString, box, shape

LAT0, LON0 = math.radians(35.555), math.radians(139.67)
A, E2 = 6378137.0, 6.69437999014e-3
W = math.sqrt(1 - E2 * math.sin(LAT0) ** 2)
EAST, NORTH = A / W * math.cos(LAT0), A * (1 - E2) / W**3
TILE = 1024
FOOT, ROAD, TUNNEL, BRIDGE = {2711, 2713, 2721, 2731, 2732}, {2701, 2702, 2703}, {2704, 2714}, {2703, 2713}
RANK = {"3m未満": (2.4, 3), "3m-5.5m未満": (3.4, 5.4), "5.5m-13m未満": (5.6, 12.6), "13m-19.5m未満": (13, 19.4), "19.5m以上": (19.6, 30)}
SAME = 7.0  # いまの道路の中心線からこの距離までは、同じ道とみなす (m)
OWN = 180  # 南武線の線路からこの距離までは、手で直した沿線の街だけにする (m)
GRADE, HIGH, LOW = 0.05, 9.0, 5.4  # 橋へ上がる坂、高速道路の高さ、道や線路をまたぐ高さ (m)


def world(lon, lat):
    return (np.radians(lon) - LON0) * EAST, -(np.radians(lat) - LAT0) * NORTH


def unpack(flat):
    return np.cumsum(np.array(flat, float).reshape(-1, 2), axis=0) / 10


def read(path):
    z, x, y = map(int, path.stem.split("-"))
    data = path.read_bytes()
    if not data:
        return []
    layers = mapbox_vector_tile.decode(gzip.decompress(data) if data[:2] == b"\x1f\x8b" else data, default_options={"y_coord_down": True})
    n = 2**z

    def place(extent):
        def move(p):
            lat = np.degrees(np.arctan(np.sinh(math.pi * (1 - 2 * (y + p[:, 1] / extent) / n))))
            return np.column_stack(world((x + p[:, 0] / extent) / n * 360 - 180, lat))
        return move

    out = []
    for name in ("RdCL", "RailCL"):
        layer = layers.get(name)
        for f in layer["features"] if layer else []:
            q, extent = f["properties"], layer["extent"]
            for part in shapely.get_parts(shapely.transform(shape(f["geometry"]).intersection(box(0, 0, extent, extent)), place(extent))):
                if part.geom_type == "LineString" and part.length > 0.5:
                    out.append((int(q["vt_code"]) if name == "RdCL" else -1, q.get("vt_rdctg", ""), q.get("vt_rnkwidth", ""), shapely.get_coordinates(part)))
    return out


def near_sets(points, reach):
    """reach より近い点を、同じ節点としてまとめた番号。"""
    parent = np.arange(len(points))

    def root(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for a, b in cKDTree(points).query_pairs(reach):
        parent[root(a)] = root(b)
    return np.array([root(i) for i in range(len(points))])


def densify(p, step):
    out = [p[:1]]
    for a, b in zip(p, p[1:]):
        n = max(1, math.ceil(math.hypot(*(b - a)) / step))
        out.append(a + (b - a) * np.linspace(0, 1, n + 1)[1:, None])
    return np.concatenate(out)


def merge(items, most=600):
    """同じ種類の線をつなぐ。長すぎる線は分ける。"""
    groups = defaultdict(list)
    for key, p in items:
        groups[key].append(LineString(p))
    for key, lines in groups.items():
        for line in shapely.get_parts(shapely.line_merge(shapely.union_all(lines))):
            n = max(1, math.ceil(line.length / most))
            for i in range(n):
                part = shapely.ops.substring(line, i / n, (i + 1) / n, normalized=True) if n > 1 else line
                p = shapely.get_coordinates(part.simplify(0.15))
                if len(p) > 1 and part.length > 1:
                    yield key, p


def ground(target):
    head = json.loads((target / "city" / "tiles.json").read_text("utf-8"))["terrain"]
    raw = gzip.decompress((target / "city" / "terrain.bin").read_bytes())
    n = head["nx"] * head["nz"]
    low, high = (np.frombuffer(raw, np.uint8, n, n * i).astype(np.int32) for i in (0, 1))
    steps = (low | high << 8).astype(np.uint16).astype(np.int16).reshape(head["nz"], head["nx"])
    land = np.cumsum(steps.astype(np.int32), axis=1).astype(np.int16) * head["unit"]
    return lambda p: map_coordinates(land, [(p[:, 1] - head["z"]) / head["cell"], (p[:, 0] - head["x"]) / head["cell"]], order=1, mode="nearest") - 0.6


def decks(bridges, streets, rails, floor):
    """橋の点ごとの標高。bridges は [(種類, 点)]。"""
    lines = [densify(p, 12) for _, p in bridges]
    if not lines:
        return []
    every = np.concatenate(lines)
    starts = np.cumsum([0, *map(len, lines)])
    ends = np.concatenate([[starts[i], starts[i + 1] - 1] for i in range(len(lines))])
    joint = np.arange(len(every))
    groups = near_sets(every[ends], 1.6)
    joint[ends] = ends[groups]
    ties = defaultdict(list)
    for i in range(len(lines)):
        for a in range(starts[i], starts[i + 1] - 1):
            d = math.hypot(*(every[a + 1] - every[a]))
            ties[joint[a]].append((joint[a + 1], d))
            ties[joint[a + 1]].append((joint[a], d))
    land = floor(every)
    feet = cKDTree(np.concatenate([p[[0, -1]] for p in streets]))
    fixed = {joint[e] for e in ends if feet.query(every[e])[0] < 1.6}
    away = dict.fromkeys(fixed, 0.0)
    queue = [(0.0, int(n)) for n in fixed]
    while queue:
        d, n = heapq.heappop(queue)
        if d > away[n]:
            continue
        for m, l in ties[n]:
            if d + l < away.get(m, 1e9):
                away[m] = d + l
                heapq.heappush(queue, (d + l, int(m)))
    under = shapely.STRtree([LineString(p) for p in [*streets, *rails]])
    top = np.zeros(len(every))
    for i, ((kind, p), q) in enumerate(zip(bridges, lines)):
        line = LineString(p)
        inner = shapely.ops.substring(line, 4, line.length - 4) if line.length > 12 else None
        across = inner is not None and len(under.query(inner, predicate="intersects"))
        top[starts[i] : starts[i + 1]] = HIGH if kind[0] == "高速" else LOW if across else 0.9
    want = defaultdict(float)
    for i, n in enumerate(joint):
        want[n] = max(want[n], top[i])
    y = {n: land[n] + min(want[n], GRADE * away.get(n, 1e9)) for n in ties}
    for _ in range(40):  # 坂の折れ目と、地面のでこぼこをならす
        y = {n: v if n in fixed else 0.5 * v + 0.5 * sum(y[m] for m, _ in ties[n]) / len(ties[n]) for n, v in y.items()}
    return [(q, np.array([y[joint[k]] for k in range(starts[i], starts[i + 1])])) for i, q in enumerate(lines)]


def pack(rows):
    """先頭は int32 が3つ: 道の数・点の数・橋の点の数。続いて、道ごとの 区画 a・c i8、種類 u8（0 = 歩行者の道、1 = 車道、2 = 歩道の付いた車道。8 を足すと橋）、
    車道の幅 u8 (0.1 m)、車線の数 u8、一方通行 u8、両端の線を引かない長さ u8 (0.1 m) が2つ、点の数 u16。点は x と z i16 (0.1 m。道の最初の点は区画の中心から、次からは前の点から)。
    橋の点の標高 i16 (0.01 m)。2 バイト以上の値は、下位のバイトを全部、次に上位のバイトを全部、の順に並べる。道は区画の順。"""
    split = lambda values, kind: np.asarray(values, kind).view(np.uint8).reshape(-1, 2).T.tobytes()
    rows.sort(key=lambda r: r[0])
    dx, dz, high = [], [], []
    for (a, c), _, p, y in rows:
        d = np.diff(np.round((p - ((a + 0.5) * TILE, (c + 0.5) * TILE)) * 10).astype(int), axis=0, prepend=0)
        dx.append(d[:, 0]), dz.append(d[:, 1])
        if y is not None:
            high.append(np.round(y * 100).astype(int))
    high = np.concatenate(high) if high else np.zeros(0, int)
    head = np.array([len(rows), sum(map(len, dx)), len(high)], "<i4").tobytes()
    body = [np.array([r[0][i] for r in rows], np.int8).tobytes() for i in (0, 1)] + [bytes(r[1][i] for r in rows) for i in range(6)]
    body += [split([len(r[2]) for r in rows], "<u2"), split(np.concatenate(dx), "<i2"), split(np.concatenate(dz), "<i2"), split(high, "<i2")]
    return gzip.compress(head + b"".join(body), 9, mtime=0)


def main():
    folder, target = Path(sys.argv[1]), Path(sys.argv[2])
    with ProcessPoolExecutor(12) as pool:
        raw = [r for part in pool.map(read, sorted((folder / "map").glob("*.pbf")), chunksize=8) for r in part]
    rings = [r[3] for p in sorted((folder / "rings").glob("*.pkl")) for r in pickle.loads(p.read_bytes())]
    town = cKDTree(np.array([r.mean(0) for r in rings]))
    rails = [r[3] for r in raw if r[0] < 0]
    raw = [r for r in raw if r[0] in FOOT | ROAD and town.query(r[3][[0, len(r[3]) // 2, -1]])[0].min() < 220]
    print(f"川崎市と鶴見区の道路 {len(raw)} 本、{sum(LineString(r[3]).length for r in raw) / 1000:.0f} km", flush=True)

    files = {n: json.loads((target / f"{n}.json").read_text("utf-8")) for n in ("roads", "overpasses", "route")}
    old = shapely.STRtree([LineString(unpack(r[6:])) for r in files["roads"]["roads"]])
    chains = shapely.STRtree([LineString(np.array(c["pts"], float).reshape(-1, 3)[:, [0, 2]]) for c in files["overpasses"]["chains"]])
    track = cKDTree(np.column_stack([files["route"]["x"], files["route"]["z"]]))
    fresh, gone = [], 0
    for r in raw:
        q = densify(r[3], 6)
        points = shapely.points(q)
        have = np.zeros(len(q), bool)
        i, d = old.query_nearest(points, return_distance=True, all_matches=False)
        have[i[0]] = d < SAME
        i, d = chains.query_nearest(points, return_distance=True, all_matches=False)
        have[i[0]] |= d < (16 if "高速" in r[1] else 9)
        have |= track.query(q)[0] < OWN
        if have.mean() > 0.5:
            gone += 1
            continue
        fresh.append(r)
    print(f"いまの道路と重なる {gone} 本を除く。足す道 {len(fresh)} 本", flush=True)

    key = lambda r: ("高速" if "高速" in r[1] else "幹線" if r[1] in ("国道", "都道府県道") else "", "歩" if r[0] in FOOT else "", r[2])
    flat = list(merge([(key(r), r[3]) for r in fresh if r[0] not in BRIDGE]))
    high = list(merge([(key(r), r[3]) for r in fresh if r[0] in BRIDGE]))
    every = [*flat, *high]
    # 幅。両側の建物までの距離から
    houses = shapely.STRtree(shapely.polygons([shapely.linearrings(r) for r in rings]))
    spots, owner = [], []
    for n, (_, p) in enumerate(every):
        q = densify(p, 8)
        q = (q[1:] + q[:-1]) / 2
        spots.append(q), owner.append(np.full(len(q), n))
    spots, owner = np.concatenate(spots), np.concatenate(owner)
    gap = np.full(len(spots), 16.0)
    i, d = houses.query_nearest(shapely.points(spots), max_distance=16, return_distance=True, all_matches=False)
    gap[i[0]] = d
    first = np.searchsorted(owner, np.arange(len(every) + 1))
    rows = []
    for n, ((road, foot, rank), p) in enumerate(every):
        least, most = RANK.get(rank, (3, 5))
        space = np.percentile(gap[first[n] : first[n + 1]], 25) * 2 - 0.8
        wide = min(max(space, least), most)
        if n >= len(flat):
            wide = min(wide, (least + most) / 2)
        if foot:
            rows.append([0, min(wide, 2.4), 0, 0])
        elif road == "高速":
            rows.append([1, min(max(wide, 9), 17), 2 if wide < 13 else 4, 1])
        elif wide >= 9.6:
            car = min(wide - 4.8, 22)
            rows.append([2, car, 4 if car > 12.5 else 2, 0])
        else:
            rows.append([1, wide, 2 if wide >= 6.8 and road else 1, 0])
    # 交差点の中には、白線を引かない
    lines = [LineString(p) for _, p in every]
    tree, half = shapely.STRtree(lines), np.array([r[1] / 2 for r in rows])
    ends = shapely.points(np.concatenate([p[[0, -1]] for _, p in every]))
    i, j = tree.query(ends, predicate="dwithin", distance=1.2)
    trim = np.zeros(len(ends))
    ok = (j != i // 2) & (half[j] > 2.2)
    np.maximum.at(trim, i[ok], half[j[ok]] + 0.6)
    trim = np.minimum(trim, 25).reshape(-1, 2)
    floor = ground(target)
    raised = decks(high, [p for _, p in flat] + [unpack(r[6:]) for r in files["roads"]["roads"]], rails, floor)
    out = []
    for n, (_, p) in enumerate(every):
        kind, wide, count, one = rows[n]
        y = None
        if n >= len(flat):
            p, y = raised[n - len(flat)]
            kind += 8
        cell = tuple(np.floor(p[0] / TILE).astype(int).tolist())
        out.append((cell, (kind, min(255, round(wide * 10)), count, one, *(min(255, round(v * 10)) for v in trim[n])), p, y))
    data = pack(out)
    (target / "city" / "roads.bin").write_bytes(data)
    print(f"道 {len(flat)} 本、橋と高架 {len(high)} 本、{sum(l.length for l in lines) / 1000:.0f} km。roads.bin {len(data) / 1e6:.2f} MB", flush=True)
    print(Counter((r[1][0], r[1][2]) for r in out))


if __name__ == "__main__":
    main()
