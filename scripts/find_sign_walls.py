"""宿河原駅の周りの店の看板を付ける壁を選んで、駅の座標（x = 線路からの横位置、z = 駅の中心からの距離）で出す。

使い方: uv run --no-project --with numpy --with scipy --with shapely python -I -X utf8 scripts/find_sign_walls.py app/data
出た値は、app/shukugawara.js の SHOPS に写す。店の場所は OpenStreetMap の緯度と経度。
"""

import json
import math
import sys
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_shops import WIDTHS, streets, town, world  # noqa: E402

# [画像, 緯度, 経度, 看板の幅 (m), 下の高さ (m)]
SIGNS = [
    ("kawasaki_shinkin_sign", 35.61534, 139.57931, 4.8, 3.0),
    ("funai_dental_sign", 35.61510, 139.57938, 4.4, 4.3),
    ("shoya_sign", 35.61510, 139.57933, 0.8, 2.6),
    ("shoya_entrance_board", 35.61510, 139.57933, 1.5, 1.6),
    ("kawashin_atm_front", 35.61522, 139.57932, 3.6, 3.0),
    ("yucho_hanging_sign", 35.61501, 139.57898, 1.4, 2.7),
    ("create_sign", 35.61490, 139.57892, 4.2, 3.0),
    ("shukugawara_pharmacy_sign_wall", 35.61469, 139.57893, 0.7, 2.6),
    ("shukugawara_pharmacy_sign", 35.61469, 139.57893, 1.3, 0.9),
    ("kitchen_origin_sign", 35.61462, 139.57887, 4.6, 2.9),
    ("koban_wall", 35.61405, 139.57884, 1.2, 0.6),
]


def main():
    data = Path(sys.argv[1])
    from PIL import Image  # 縦横の比

    houses = [(r, h) for r, h in town(data) if len(r) > 2]
    shapes = shapely.make_valid(shapely.polygons([shapely.linearrings(r) for r, _ in houses]))
    tree = shapely.STRtree(shapes)
    ways = list(streets(data))
    lines = np.array([LineString(p) for p, _ in ways if len(p) > 1])
    half = np.array([w / 2 for p, w in ways if len(p) > 1])
    roads = shapely.STRtree(lines)
    route = json.loads((data / "route.json").read_text("utf-8"))
    middle = next(s for name, s in route["stations"] if name == "宿河原")
    rx, rz, step = np.array(route["x"]), np.array(route["z"]), route["step"]
    along = np.arange(len(rx)) * step

    def local(p):
        """駅の座標にする。"""
        near = np.arange(middle - 250, middle + 250, 0.5)
        cx, cz = np.interp(near, along, rx), np.interp(near, along, rz)
        i = int(np.argmin((cx - p[0]) ** 2 + (cz - p[1]) ** 2))
        dx, dz = (cx[i + 8] - cx[i - 8]), (cz[i + 8] - cz[i - 8])
        a = math.atan2(dx, dz)  # route.angle と同じ向き
        x = (p[0] - cx[i]) * math.cos(a) - (p[1] - cz[i]) * math.sin(a)
        return float(x), float(near[i] - middle), a

    def away(p):
        point = Point(p)
        i = roads.query(point.buffer(45))
        if not len(i):
            return 999.0, None
        k = int(np.argmin(shapely.distance(lines[i], point) - half[i]))
        q = shapely.get_coordinates(shapely.line_interpolate_point(lines[i[k]], shapely.line_locate_point(lines[i[k]], point)))[0]
        way = q - p
        return float(shapely.distance(lines[i[k]], point) - half[i[k]]), way / (np.hypot(*way) or 1)

    shops = json.loads((data / "shops.json").read_text("utf-8"))["items"]
    taken = []  # [範囲, 下, 上]
    for kind, x, z, angle, wide, *_ in shops:
        base = kind.split(":")[0]
        if base in WIDTHS:  # もとからある店の構え
            p, n = np.array([x, z]) / 10, np.array([math.sin(angle / 1000), math.cos(angle / 1000)])
            t = np.array([n[1], -n[0]])
            w = wide / 100
            taken.append((Polygon([p - t * w / 2 - n * 0.3, p + t * w / 2 - n * 0.3, p + t * w / 2 + n * 0.6, p - t * w / 2 + n * 0.6]), 0.0, 3.8))
    for name, lat, lon, width, bottom in SIGNS:
        image = next(data.parent.glob(f"signs/{name}.webp"))
        w, h = Image.open(image).size
        high = width * h / w
        p = world([(lon, lat)])[0]
        best = None
        for j in tree.query(Point(p).buffer(25), predicate="intersects"):
            ring = shapely.get_coordinates(Polygon(houses[j][0]).simplify(0.25).exterior)[:-1]
            solid = Polygon(ring)
            for a, b in zip(ring, np.roll(ring, -1, 0)):
                l = math.hypot(*(b - a))
                if l < width + 0.1 or houses[j][1] < min(bottom + high * 0.6, 3.0):
                    continue
                n = np.array([-(b - a)[1], (b - a)[0]]) / l
                if solid.contains(Point((a + b) / 2 + n * 0.2)):
                    n = -n
                t = (b - a) / l
                for s in np.arange(width / 2, l - width / 2 + 0.01, 0.4):
                    m = a + t * s
                    front = Polygon([m - t * width / 2 + n * 0.05, m + t * width / 2 + n * 0.05, m + t * width / 2 + n * 0.6, m - t * width / 2 + n * 0.6])
                    if any(int(k) != j and shapely.area(shapely.intersection(shapes[k], front)) > 0.05 for k in tree.query(front, predicate="intersects")):
                        continue
                    if any(shapely.intersects(r, front) and bottom < top and bottom + high > low for r, low, top in taken):
                        continue
                    d, way = away(m + n * 0.2)
                    if way is None or d > 30:
                        continue
                    score = math.hypot(*(m - p)) + d * 0.4 + (1 - float(way @ n)) * 12
                    if best is None or score < best[0]:
                        best = (score, m, n, t, front)
        if best is None:
            print("壁が無い:", name)
            continue
        _, m, n, t, front = best
        taken.append((front, bottom, bottom + high))
        at = m + n * 0.06
        x, z, a = local(at)
        nx = n[0] * math.cos(a) - n[1] * math.sin(a)
        nz = n[0] * math.sin(a) + n[1] * math.cos(a)
        print(f'  ["{name}", {width}, {high:.2f}, {x:.2f}, {bottom}, {z:.2f}, [{nx:.3f}, {nz:.3f}]], // 店から {math.hypot(*(m - p)):.0f} m')


if __name__ == "__main__":
    main()
