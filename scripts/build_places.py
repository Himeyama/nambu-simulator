"""OpenStreetMap の行政の境界から、地図の上の点がどの町にあるかを引くデータを作る。

使い方: uv run --no-project --with numpy --with scipy python -I scripts/build_places.py 境界.json app/data

app/data/places.json  CELL m の格子。names が町の名前、rows が「名前の番号, 続く数」を西から東、北から南へ並べたもの（0 = 範囲の外）
境界.json は、boundary=administrative で admin_level が 7〜10 の relation を Overpass API から out geom で取ったもの。
座標は x = 東、z = 南 (m)。
"""

import json
import math
import sys
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

LAT0, LON0 = math.radians(35.555), math.radians(139.67)
A, E2 = 6378137.0, 6.69437999014e-3
W = math.sqrt(1 - E2 * math.sin(LAT0) ** 2)
EAST, NORTH = A / W * math.cos(LAT0), A * (1 - E2) / W**3
CELL = 20  # 格子の間隔 (m)
REACH = 2500  # 線路からこの距離までの町を入れる (m)


def paint(relation, value, grid, x0, z0):
    """relation の内側のマス目を value にする。境界の線と交わる回数で、内と外を分ける。"""
    crossings = {}
    for member in relation["members"]:
        if member["type"] != "way" or not member.get("geometry"):
            continue
        ring = [((math.radians(p["lon"]) - LON0) * EAST, -(math.radians(p["lat"]) - LAT0) * NORTH) for p in member["geometry"] if p]
        for (ax, az), (bx, bz) in zip(ring, ring[1:]):
            if az == bz:
                continue
            (ax, az), (bx, bz) = sorted([(ax, az), (bx, bz)], key=lambda p: p[1])
            first, last = math.ceil((az - z0) / CELL - 0.5), math.ceil((bz - z0) / CELL - 0.5)
            for row in range(max(first, 0), min(last, grid.shape[0])):
                z = z0 + (row + 0.5) * CELL
                crossings.setdefault(row, []).append(ax + (bx - ax) * (z - az) / (bz - az))
    for row, xs in crossings.items():
        xs.sort()
        if len(xs) % 2:
            continue  # 範囲の端で境界が切れている
        for left, right in zip(xs[::2], xs[1::2]):
            a, b = (max(0, math.ceil((x - x0) / CELL - 0.5)) for x in (left, right))
            grid[row, a:b] = value


def main():
    source, folder = Path(sys.argv[1]), Path(sys.argv[2])
    relations = json.loads(source.read_text(encoding="utf-8"))["elements"]
    route = json.loads((folder / "route.json").read_text(encoding="utf-8"))
    track = np.column_stack([route["x"], route["z"]])
    x0, z0 = (np.floor((track.min(0) - REACH) / CELL) * CELL).astype(int).tolist()
    nx, nz = np.ceil((track.max(0) + REACH - [x0, z0]) / CELL).astype(int).tolist()
    layers = {level: np.zeros((nz, nx), int) for level in "7 8 9 10".split()}
    for i, r in enumerate(relations, 1):
        if r["tags"].get("name"):
            paint(r, i, layers[r["tags"]["admin_level"]], x0, z0)
    zs, xs = np.mgrid[0:nz, 0:nx]
    near = cKDTree(track).query(np.column_stack([xs.ravel(), zs.ravel()]) * CELL + [x0 + CELL / 2, z0 + CELL / 2])[0].reshape(nz, nx) <= REACH
    name = lambda i: relations[i - 1]["tags"]["name"] if i else ""
    names, known, rows = [""], {}, []
    for row in range(nz):
        last, count = None, 0
        for key in zip(*(layers[k][row].tolist() for k in ("7", "8", "9", "10")), near[row].tolist()):
            if key not in known:
                city, ward, town, block, inside = key
                text = name(city) + name(ward) + (name(block) or name(town)) if inside else ""
                known[key] = names.index(text) if text in names else len(names)
                if known[key] == len(names):
                    names.append(text)
            if known[key] == last:
                count += 1
                continue
            if last is not None:
                rows += [last, count]
            last, count = known[key], 1
        rows += [last, count]
    out = folder / "places.json"
    out.write_text(json.dumps({"cell": CELL, "x": x0, "z": z0, "nx": nx, "names": names, "rows": rows}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(out.stat().st_size, "bytes", len(names), "names")
    for station, middle in route["stations"]:
        i = round(middle / route["step"])
        a, b = int((route["x"][i] - x0) // CELL), int((route["z"][i] - z0) // CELL)
        print(station, name(layers["7"][b, a]) + name(layers["8"][b, a]) + (name(layers["10"][b, a]) or name(layers["9"][b, a])))


main()
