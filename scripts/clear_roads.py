"""車道の中心線に重なる建物を一覧にし、建物か道のどちらかを直す。

使い方: uv run --no-project --with shapely python scripts/clear_roads.py app/data [--write]

--write を付けると buildings.json・roads.json・roofs.json を書き換える。何度実行しても結果は変わらない。
どちらが正しいかは、国土地理院の航空写真と OpenStreetMap で1棟ずつ見て決めた。
- 道をまたぐもの（デッキ、アーケード、渡り廊下、通り抜け）は PLACES に書き、下を空ける
- 登戸の区画整理の区域は、建物の方が古いので省く
- 敷地の中の道が大きな建物に入る所は、建物の中の道を省く
- ほかは、道が角にかかるだけなら建物の角を落とし、そうでなければ建物を省く
建物の種類の百の位から上は、下を空ける高さ（0.1 m 単位）。1203 なら、種類3の建物を 1.2 m 浮かせる。
"""

import json
import math
import sys
from collections import Counter
from pathlib import Path

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

CHUNK = 50  # scenery.js の1区画の長さ (m)
LEAST = 2  # これより短い重なりは、角がかするだけとみなす (m)
SMALL = 180  # 敷地の中の道と重なるとき、これより小さい建物は建物の方を直す (m2)
CLEAR = 4.7  # 通り抜けの高さ (m)
REPLOTTED = range(10, 22)  # 登戸の区画整理の区域（区画の番号）

# 位置 (x, z) の建物の直し方。deck は宙に浮いた床や屋根の、下と上の高さの組 (m)。pass は道の所だけ下を空け、drop は省く
PLACES = {
    (-5323, -4938): ("deck", 5.0, 6.2, 10.7, 11.1),  # 武蔵溝ノ口駅の駅前デッキと、その屋根
    (-951, -2369): ("deck", 5.0, 6.2, 9.3, 9.7),  # 武蔵小杉駅のデッキと、その屋根
    (-1135, -2469): ("deck", 4.9, 6.3),  # 武蔵小杉の交差点を斜めに渡るデッキ
    (-3562, -3403): ("deck", 8.3, 9.0),  # 武蔵新城のアーケード
    (1712, 2800): ("deck", 5.0, 9.9),  # 倉庫どうしをつなぐ渡り廊下。高さの無い1つは、隣に合わせる
    (1711, 2877): ("deck", 5.0, 9.9),
    (1709, 2959): ("deck", 5.0, 10.4),
    (3044, 2726): ("pass",),  # 川崎駅東口のビルの、屋根のある通り抜け
    (-1078, -2836): ("pass",),  # 病院の渡り廊下
    (-1300, -2503): ("pass",),  # 武蔵小杉のマンションから出る渡り廊下
    (1223, 2750): ("drop",),  # 尻手。建て替わって、まん中に道ができた
}
TYPES = {(-348, -1859): 11}  # 向河原の NEC玉川ソリューションセンター。形は towers.js で作る


def path(steps, origin=(0, 0)):
    """0.1 m 単位の差分から、点の並びへ。"""
    x = z = 0
    out = []
    for dx, dz in zip(steps[::2], steps[1::2]):
        x, z = x + dx, z + dz
        out.append((origin[0] + x / 10, origin[1] + z / 10))
    return out


def steps(points, origin=(0, 0)):
    """点の並びから、0.1 m 単位の差分へ。"""
    out, last = [], (0, 0)
    for p in points:
        q = tuple(round((v - o) * 10) for v, o in zip(p, origin))
        if out and q == last:
            continue
        out += [q[0] - last[0], q[1] - last[1]]
        last = q
    return out


def origin_of(route, chunk):
    """区画の原点。線路の端の先は、まっすぐ延ばす（route.js の at と同じ）。"""
    s = max(0, chunk * CHUNK) / route["step"]
    i = min(len(route["x"]) - 2, int(s))
    return tuple(route[k][i] + (route[k][i + 1] - route[k][i]) * (s - i) for k in ("x", "z"))


class City:
    def __init__(self, folder):
        read = lambda name: json.loads((folder / f"{name}.json").read_text("utf-8"))
        self.folder, self.route = folder, read("route")
        self.buildings, self.roads, self.roofs = read("buildings"), read("roads"), read("roofs")
        # 車が走る道。1 m ごとの点を 10 m のマス目に分けておく
        self.driven = {}
        for _, _, _, _, _, _, _, *rest in read("traffic")["edges"]:
            self.scatter(self.driven, path(rest), None)
        self.index()

    @staticmethod
    def scatter(cells, points, name):
        for p, q in zip(points, points[1:]):
            n = math.ceil(math.dist(p, q))
            for k in range(n):
                x, z = (a + (b - a) * k / n for a, b in zip(p, q))
                cells.setdefault((x // 10, z // 10), []).append((x, z, name))

    def index(self):
        self.lanes, self.lines = {}, {}
        for i, (kind, *_) in enumerate(self.roads["roads"]):
            if kind:
                points = path(self.roads["roads"][i][6:])
                self.lines[i] = LineString(points)
                self.scatter(self.lanes, points, i)

    @staticmethod
    def inside(cells, shape):
        """輪郭の中にある点を、道ごとに数える。1点が 1 m。"""
        a, b, c, d = shape.bounds
        found = Counter()
        for i in range(int(a // 10), int(c // 10) + 1):
            for k in range(int(b // 10), int(d // 10) + 1):
                for x, z, name in cells.get((i, k), ()):
                    if shape.contains(Point(x, z)):
                        found[name] += 1
        return found

    def overlaps(self):
        """車道に重なる建物。道の下を空けた建物は除く。"""
        for chunk, items in self.buildings.items():
            origin = origin_of(self.route, int(chunk))
            for i, (kind, height, *rest) in enumerate(items):
                if kind >= 100:
                    continue
                shape = Polygon(path(rest, origin))
                shape = shape if shape.is_valid else shape.buffer(0)
                hit = self.inside(self.lanes, shape)
                if hit:
                    yield chunk, i, kind, height / 10, shape, hit

    def report(self, title):
        totals = [hit.total() for *_, hit in self.overlaps()]
        print(f"{title}: 6点以上 {sum(n >= 6 for n in totals)} 棟、{LEAST}点以上 {sum(n >= LEAST for n in totals)} 棟、1点以上 {len(totals)} 棟、合わせて {sum(totals)} 点")

    def cut_roads(self, holes):
        """建物の中に入る所だけ、道を省く。ほかの道の番号は変えない。"""
        roads, extra, empty = self.roads["roads"], [], []
        for i, shapes in sorted(holes.items()):
            road, line = roads[i], self.lines[i]
            rest = line.difference(unary_union(shapes).buffer(0.3))
            pieces = []
            for part in getattr(rest, "geoms", [rest]):
                if part.length < 4:
                    continue
                p = list(part.coords)
                trim = [road[4] if p[0] == line.coords[0] else 0, road[5] if p[-1] == line.coords[-1] else 0]
                pieces.append([*road[:4], *trim, *steps(p)])
            print(f"  道 {i}: 長さ {line.length:.0f} m → {', '.join(f'{LineString(path(p[6:])).length:.0f}' for p in pieces) or 'なし'}")
            if pieces:
                roads[i] = pieces[0]
                extra += pieces[1:]
            else:
                empty.append(i)
        # 余りは末尾に足し、空いた番号には末尾の道を移す
        roads += extra
        for i in reversed(empty):
            last = roads.pop()
            if i < len(roads):
                roads[i] = last

    def place(self, x, z, table):
        return next((v for (a, b), v in table.items() if math.dist((a, b), (x, z)) < 3), None)

    def fix(self):
        change, holes, done = {}, {}, Counter()
        for chunk, items in self.buildings.items():
            origin = origin_of(self.route, int(chunk))
            for i, (kind, height, *rest) in enumerate(items):
                p = path(rest, origin)
                as_ = self.place(sum(v[0] for v in p) / len(p), sum(v[1] for v in p) / len(p), TYPES)
                if as_ and kind != as_:
                    change[chunk, i] = [[as_, height, *rest]]
        for chunk, i, kind, height, shape, hit in self.overlaps():
            origin, item = origin_of(self.route, int(chunk)), self.buildings[chunk][i]
            points = path(item[2:], origin)
            x, z = (sum(p[k] for p in points) / len(points) for k in (0, 1))
            driven = self.inside(self.driven, shape).total()
            how, *size = self.place(x, z, PLACES) or [None]
            entry = lambda part, low=0, top=height: [kind + round(low * 10) * 100, round(top * 10), *steps(list(part.exterior.coords)[:-1], origin)]
            under = lambda: unary_union([self.lines[n].buffer(self.roads["roads"][n][1] / 20 + 0.6, cap_style="square") for n in hit])
            parts = lambda s: [g for g in getattr(s, "geoms", [s]) if g.area > 20]
            if how is None and hit.total() < LEAST:
                continue
            if how == "deck":
                change[chunk, i] = [[kind + round(low * 10) * 100, round(top * 10), *item[2:]] for low, top in zip(size[::2], size[1::2])]
            elif how == "pass":
                rest = parts(shape.difference(under()))
                change[chunk, i] = [*map(entry, rest), *(entry(p, CLEAR) for p in parts(shape.difference(unary_union(rest))))]
            elif how == "drop" or int(chunk) in REPLOTTED:
                how, change[chunk, i] = "drop", []
            elif not driven and shape.area >= SMALL:
                how = "road"
                for n in hit:
                    holes.setdefault(n, []).append(shape)
            else:
                rest = max(parts(shape.difference(under())) or [Polygon()], key=lambda g: g.area)
                keep = rest.area > shape.area * 0.6
                how, change[chunk, i] = ("corner", [entry(rest)]) if keep else ("drop", [])
            done[how] += 1
            print(f"  {how:6} 区画{chunk} ({x:.0f}, {z:.0f}) 種類{kind} 高さ{height} m 底面{shape.area:.0f} m2 重なり{hit.total()} 車道{driven}")
        for chunk in {c for c, _ in change}:
            tops = self.roofs.get(chunk)
            pairs = [(new, tops[i] if tops else 0) for i, old in enumerate(self.buildings[chunk]) for new in change.get((chunk, i), [old])]
            self.buildings[chunk] = [new for new, _ in pairs]
            if tops:
                self.roofs[chunk] = [top for _, top in pairs]
        self.cut_roads(holes)
        self.index()
        print("直し方", dict(done))

    def write(self):
        for name in ("buildings", "roads", "roofs"):
            (self.folder / f"{name}.json").write_text(json.dumps(getattr(self, name), separators=(",", ":"), ensure_ascii=False), "utf-8", newline="")


def main():
    city = City(Path(sys.argv[1]))
    city.report("直す前")
    city.fix()
    city.report("直した後")
    if "--write" in sys.argv:
        city.write()


main()
