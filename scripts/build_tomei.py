"""東名高速道路（E1）を、南武線の周りの約1.5 km から、東京インターと、川崎市の西の端まで延ばす。

使い方: uv run --no-project --with numpy --with scipy python -I -X utf8 scripts/build_tomei.py motorway.json app/data
motorway.json は、OpenStreetMap の Overpass API の答え（way["highway"="motorway"](35.535,139.515,35.635,139.635);out tags geom;）。

app/data/overpasses.json の最初の2本（下り・上り）は範囲を変えずに作り直し、両端に続きの道を足す。足した道には far を付ける。
高さは app/data の地形から決める。橋の所は前後の路面を結び、ほかは地面に沿わせて、どこでも地面に埋もれないようにならす。
何度走らせても同じ結果になる（前に足した道は、除いてから足し直す）。
"""

import gzip
import json
import math
import sys
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d, map_coordinates, maximum_filter1d

LAT0, LON0 = math.radians(35.555), math.radians(139.67)
A, E2 = 6378137.0, 6.69437999014e-3
W = math.sqrt(1 - E2 * math.sin(LAT0) ** 2)
EAST, NORTH = A / W * math.cos(LAT0), A * (1 - E2) / W**3
GROUND = -0.6  # 描く地面の、標高からの差
WEST = -11100  # 西の端 (m)。川崎市と横浜市の境のあたりで、これより先は標高のデータが無い
STEP = 4  # 高さを決める間隔 (m)
RAILS = 29.05  # 南武線と小田原線をまたぐ所の、路面の高さ (m)
CLEAR = 5.8  # 橋の下に空ける高さ (m)
FIRST_FAR = 15  # 足した道の、overpasses.json での最初の番号
EASE = 45  # 勾配をならす幅 (m)
GRADE = 0.035  # 勾配の上限の目安


def ground(folder):
    """(x, z) の、描く地面の高さを返す関数。細かい地形と粗い地形の高いほう。"""
    head = json.loads((folder / "city/tiles.json").read_text("utf-8"))["terrain"]
    n = head["nx"] * head["nz"]
    raw = np.frombuffer(gzip.decompress((folder / "city/terrain.bin").read_bytes()), np.uint8)
    steps = (raw[:n].astype(np.uint16) | raw[n : n * 2].astype(np.uint16) << 8).astype(np.int16)
    far = np.cumsum(steps.reshape(head["nz"], head["nx"]).astype(np.int32), axis=1) * head["unit"]
    return lambda x, z: map_coordinates(far, [(z - head["z"]) / head["cell"], (x - head["x"]) / head["cell"]], order=1, mode="nearest") + GROUND


def chains(path):
    """名前が東名高速道路の線を、進む向きにつないだもの。点は (x, z, 橋か)。"""
    ways = [w for w in json.loads(path.read_text("utf-8"))["elements"] if w["tags"].get("name") == "東名高速道路"]
    key = lambda p: (round(p["lon"], 6), round(p["lat"], 6))
    after, tails = {key(w["geometry"][0]): w for w in ways}, {key(w["geometry"][-1]) for w in ways}
    lines = []
    for w in ways:
        if key(w["geometry"][0]) in tails:
            continue
        out = []
        while w:
            for p in w["geometry"][1 if out else 0 :]:
                out.append(((math.radians(p["lon"]) - LON0) * EAST, -(math.radians(p["lat"]) - LAT0) * NORTH, bool(w["tags"].get("bridge"))))
            w = after.get(key(w["geometry"][-1]))
        lines.append(np.array(out))
    # 名前の抜けた所で切れている線は、向きがそろっていればまっすぐつなぐ
    for a in lines:
        for b in [b for b in lines if b is not a and np.hypot(*(b[0] - a[-1])[:2]) < 500 and (b[1] - b[0])[:2] @ (a[-1] - a[-2])[:2] > 0]:
            print("抜けた所をつなぐ", round(float(np.hypot(*(b[0] - a[-1])[:2]))), "m")
            return [np.vstack([a, b]), *[c for c in lines if c is not a and c is not b]]
    return lines


def resample(line, step):
    """step ごとの点。角を丸めるため、前後をならす。"""
    at = np.insert(np.cumsum(np.hypot(*np.diff(line[:, :2], axis=0).T)), 0, 0)
    s = np.linspace(0, at[-1], max(2, round(at[-1] / step)) + 1)
    x, z = (np.interp(s, at, line[:, i]) for i in (0, 1))
    ease = lambda v: v[0] + (v[-1] - v[0]) * s / s[-1] + gaussian_filter1d(v - v[0] - (v[-1] - v[0]) * s / s[-1], 14 / step, mode="constant")
    bridge = np.interp(s, at, line[:, 2]) > 0.5
    return s, ease(x), ease(z), bridge


def profile(s, x, z, bridge, land, half, own):
    """路面の高さと地面の高さ。own は、線路をまたぐために守る、いまの路面の高さ（無い所は -inf）。"""
    dx, dz = np.gradient(x), np.gradient(z)
    size = np.hypot(dx, dz)
    floor = np.max([land(x + dz / size * d, z - dx / size * d) for d in np.linspace(-half - 1.5, half + 1.5, 7)], axis=0)
    solid = np.append(np.flatnonzero(~bridge), len(s) - 1)
    k = np.searchsorted(solid, np.arange(len(s))).clip(0, len(solid) - 1)
    inner = np.where(bridge, np.minimum(np.abs(s[solid[k]] - s), np.abs(s - s[solid[np.maximum(0, k - 1)]])), 0)
    # 橋の中ほどは、下を道が通れる高さにする
    least = np.maximum(maximum_filter1d(floor, 5) + 0.35 + np.clip((inner - 20) / 15, 0, CLEAR), own)
    y = np.max(least[None] - GRADE * np.abs(s[:, None] - s[None]), axis=1)  # 勾配の上限で、必要な高さどうしを結ぶ
    y = gaussian_filter1d(y, EASE / STEP, mode="nearest")
    for _ in range(12):
        y += gaussian_filter1d(maximum_filter1d(np.maximum(0, least - y), 21), 40 / STEP, mode="nearest")
    return y, floor


def thin(s, x, y, z):
    """まっすぐで勾配の変わらない所の点を減らす。残す点の番号。"""
    keep, i = [0], 0
    while i < len(s) - 1:
        j = i + 1
        while j < len(s) - 1 and s[j + 1] - s[i] <= 24:
            t = (s[i : j + 2] - s[i]) / (s[j + 1] - s[i])
            if max(np.abs(v[i : j + 2] - v[i] - (v[j + 1] - v[i]) * t).max() for v in (x, y, z)) > 0.035:
                break
            j += 1
        keep.append(j)
        i = j
    return np.array(keep)


def drive(target, data):
    """車の道 (traffic.json) を、道に合わせて作り直す。長い道は約1.5 km ごとに分け、見ている所の近くだけに車を出せるようにする。"""
    traffic = json.loads((target / "traffic.json").read_text("utf-8"))
    nodes, edges, link = traffic["nodes"], traffic["edges"], data["edges"]
    old = [int(k) for k, v in link.items() if v[0] >= FIRST_FAR]  # 前に足した分
    if old:
        kept = {n for e in edges[: min(old)] for n in e[:2]}
        del nodes[max(kept) + 1 :], edges[min(old) :]
        for k in old:
            del link[str(k)]
    far = {c["name"]: [] for c in data["chains"][:2]}
    for k, c in enumerate(data["chains"]):
        if c.get("far"):
            far[c["name"]].append(k)
    for main_id, chain in enumerate(data["chains"][:2]):
        middle = next(int(k) for k, v in link.items() if v[0] == main_id)
        a, b = edges[middle][:2]
        points = lambda k: np.round(np.array(data["chains"][k]["pts"]).reshape(-1, 3)[:, [0, 2]] * 10).astype(int)
        edge = lambda i, j, p: [i, j, *edges[middle][2:7], *np.diff(p, axis=0, prepend=0).ravel().tolist()]
        for k, (start, end) in zip(far[chain["name"]], ((None, a), (b, None))):
            p = points(k)
            at = np.insert(np.cumsum(np.hypot(*np.diff(p, axis=0).T)), 0, 0) / 10
            cuts = [int(np.abs(at - v).argmin()) for v in np.linspace(0, at[-1], round(at[-1] / 1500) + 1)]
            ids = []
            for n, c in enumerate(cuts):
                own = start if n == 0 else end if n == len(cuts) - 1 else None
                if own is None:
                    own = len(nodes)
                    nodes.append([*p[c].tolist(), -1])
                ids.append(own)
            for i, j, m, n in zip(ids, ids[1:], cuts, cuts[1:]):
                link[str(len(edges))] = [k, link[str(middle)][1]]
                edges.append(edge(i, j, p[m : n + 1]))
        p = points(main_id)
        nodes[a], nodes[b] = [*p[0].tolist(), -1], [*p[-1].tolist(), -1]
        edges[middle] = edge(a, b, p)
    (target / "traffic.json").write_text(json.dumps(traffic, ensure_ascii=False, separators=(",", ":")), "utf-8")


def main():
    source, target = Path(sys.argv[1]), Path(sys.argv[2])
    data = json.loads((target / "overpasses.json").read_text("utf-8"))
    data["chains"] = [c for c in data["chains"] if not c.get("far")]
    assert len(data["chains"]) == FIRST_FAR
    land, lines = ground(target), list(chains(source))
    for near in data["chains"][:2]:
        own = np.array(near["pts"]).reshape(-1, 3)
        a, b = own[0, [0, 2]], own[-1, [0, 2]]
        line = next(l for l in lines if (l[-1] - l[0])[0] * (b - a)[0] > 0)  # 同じ向きに進む線
        line = line[line[:, 0] > WEST]
        s, x, z, bridge = resample(line, STEP)
        i, j = (int(np.hypot(x - p[0], z - p[1]).argmin()) for p in (a, b))
        print(near["name"], f"元の両端とのずれ {np.hypot(x[i] - a[0], z[i] - a[1]):.1f} m、{np.hypot(x[j] - b[0], z[j] - b[1]):.1f} m")
        y, floor = profile(s, x, z, bridge, land, near["width"] / 2, np.where((np.arange(len(s)) >= i) & (np.arange(len(s)) <= j), RAILS, -np.inf))
        flags = np.array([int(not bridge[k] and y[k] - floor[k] < 9) for k in range(len(s))])
        for start, end, far in ((0, i, 1), (i, j, 0), (j, len(s) - 1, 1)):
            k = start + thin(*(v[start : end + 1] for v in (s, x, y, z)))
            solid = [int(flags[p : q + 1].all()) for p, q in zip(k, [*k[1:], k[-1]])]
            part = {"pts": np.round(np.column_stack([x, y, z])[k], 2).ravel().tolist(), "solid": solid}
            if far:
                data["chains"].append({**{n: near[n] for n in ("name", "width", "lanes", "oneway", "walk")}, "far": 1, **part})
            else:
                near.update(part)
        slope = np.abs(np.gradient(y, s))
        print(f"  {s[-1]:.0f} m、勾配 {slope.max() * 100:.1f}%、地面から {np.percentile(y - floor, [0, 50, 100]).round(1)} m、盛土と切土 {flags.mean() * 100:.0f}%、({x[0]:.0f}, {z[0]:.0f}) → ({x[-1]:.0f}, {z[-1]:.0f})")
    drive(target, data)
    (target / "overpasses.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), "utf-8")


if __name__ == "__main__":
    main()
