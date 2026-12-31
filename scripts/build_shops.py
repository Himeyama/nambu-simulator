"""コンビニ・成城石井・銀行の ATM・飲食店・郵便局・郵便ポスト・神社の場所を決めて、app/data/shops.json に書く。

使い方: uv run --no-project --with numpy --with scipy --with shapely python -I -X utf8 scripts/build_shops.py pois.json app/data
pois.json は、OpenStreetMap の Overpass API の答え。範囲 (35.46,139.45,35.65,139.81) から、次を out geom で取ったもの。
  shop=convenience、名前が「セブン・ローソン・ファミリーマート・成城石井・吉野家・すき家・ガスト・マクドナルド」のどれかを含む物、
  amenity=atm・bank・post_office・post_box、religion=shinto の amenity=place_of_worship、building=shrine、man_made=torii
建物と道路は、画面に出している app/data の buildings.json・city/*.bin・roads.json・city/roads.bin を読む。どれかを変えたら、走らせ直す。

shops.json
  items  [種類, x, z, 向き, 間口, 奥行きの割合, 名前の番号]。x と z は 0.1 m（店は小数第1位まで）、向きは表の向きの角度 (0.001 rad)、間口と、鳥居などの大きさの割合は 0.01 単位
  belts  平屋の店の、ほかの壁に回す帯 [種類, x0, z0, x1, z1, 高さ (0.1 m)]
  names  名前の並び
  gone   社殿に置き換える建物の、輪郭の最初の点 [x, z] (0.1 m)
"""

import gzip
import json
import math
import re
import sys
from collections import Counter
from pathlib import Path

import numpy as np
import shapely
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Point, Polygon

LAT0, LON0 = math.radians(35.555), math.radians(139.67)
A, E2 = 6378137.0, 6.69437999014e-3
W = math.sqrt(1 - E2 * math.sin(LAT0) ** 2)
EAST, NORTH = A / W * math.cos(LAT0), A * (1 - E2) / W**3
TILE = 1024
WIDTHS = {"seven": (11, 8, 5), "lawson": (11, 8, 5), "famima": (11, 8, 5), "seijo": (11, 8, 5), "yoshinoya": (11, 8, 5), "sukiya": (11, 8, 5), "gusto": (11, 8, 5), "mcd": (11, 8, 5), "post": (11, 8, 5), "atm": (5, 3)}
BANKS = [("mizuho", "みずほ"), ("smbc", "三井住友銀行"), ("mufg", "三菱UFJ銀行"), ("hamagin", "横浜銀行"), ("yucho", "ゆうちょ"), ("sevenbank", "セブン銀行"), ("resona", "りそな"), ("kiraboshi", "きらぼし"), ("aeonbank", "イオン銀行")]

# 駅の高架下に作った店 [種類, x, z (0.1 m), 表の向き (0.001 rad), 名前]。登戸駅の2店の棟は app/noborito-inside.js の STALLS
FIXED = [("yoshinoya", -91462.1, -72810.2, 958, "吉野家"), ("starbucks", -91406.5, -72771.0, -2184, "スターバックス")]


def world(p):
    p = np.asarray(p, float).reshape(-1, 2)
    return np.column_stack([(np.radians(p[:, 0]) - LON0) * EAST, (LAT0 - np.radians(p[:, 1])) * NORTH])


def unpack(flat):
    return np.cumsum(np.array(flat, float).reshape(-1, 2), axis=0) / 10


def shorts(raw, at, n):
    low, high = (np.frombuffer(raw, np.uint8, n, at + n * i).astype(np.uint16) for i in (0, 1))
    return (low | high << 8).astype(np.int16).astype(int), at + n * 2


def town(data):
    """画面に出している建物の [輪郭, 高さ, 最初の点 (0.1 m)] の並び。"""
    route = json.loads((data / "route.json").read_text("utf-8"))
    last = len(route["x"]) - 1
    for key, chunk in json.loads((data / "buildings.json").read_text("utf-8")).items():
        i = min(last, max(0, int(key) * 50 // route["step"]))
        for code, size, *steps in chunk:
            if code < 100:
                ring = unpack(steps) + (route["x"][i], route["z"][i])
                yield ring, size / 10
    for path in (data / "city").glob("*_*.bin"):
        a, c = map(int, path.stem.split("_"))
        raw = gzip.decompress(path.read_bytes())
        n, points, *_ = np.frombuffer(raw, "<i4", 5)
        sides = np.frombuffer(raw, np.uint8, n, 20 + n).astype(int)
        heights, at = shorts(raw, 20 + 3 * n, n)
        _, at = shorts(raw, at, n)
        dx, at = shorts(raw, at, points)
        dz, at = shorts(raw, at, points)
        begin = 0
        for count, high in zip(sides, heights):
            part = np.column_stack([np.cumsum(dx[begin : begin + count]), np.cumsum(dz[begin : begin + count])]) / 10
            begin += count
            yield part + ((a + 0.5) * TILE, (c + 0.5) * TILE), high / 10


def streets(data):
    """車道の [中心線, 幅]。"""
    for r in json.loads((data / "roads.json").read_text("utf-8"))["roads"]:
        if r[0] and len(r) > 8:
            yield unpack(r[6:]), r[1] / 10
    raw = gzip.decompress((data / "city/roads.bin").read_bytes())
    n, points, _ = np.frombuffer(raw, "<i4", 3)
    a, c = (np.frombuffer(raw, np.int8, n, 12 + n * i).astype(int) for i in (0, 1))
    kind, wide = (np.frombuffer(raw, np.uint8, n, 12 + n * i) for i in (2, 3))
    counts, at = shorts(raw, 12 + n * 8, n)
    dx, at = shorts(raw, at, points)
    dz, at = shorts(raw, at, points)
    begin = 0
    for i in range(n):
        p = np.column_stack([np.cumsum(dx[begin : begin + counts[i]]), np.cumsum(dz[begin : begin + counts[i]])]) / 10 + ((a[i] + 0.5) * TILE, (c[i] + 0.5) * TILE)
        begin += counts[i]
        if kind[i] % 8:
            yield p, wide[i] / 10


def sort(tags):
    """[種類, 名前]。ここで扱わない物は None。"""
    name, brand, what = tags.get("name", ""), tags.get("brand", ""), tags.get("amenity") or tags.get("shop") or ""
    text = f"{name} {brand}"
    if tags.get("disused") or tags.get("abandoned"):
        return None
    if what == "convenience":
        if re.search(r"STORE ?1|ストア100|NATURAL|ナチュラル", text, re.I):
            return None
        for kind, word in (("seven", r"セブン|7-ELEVEN"), ("lawson", r"ローソン|LAWSON"), ("famima", r"ファミリーマート|FamilyMart|ファミマ")):
            if re.search(word, text, re.I):
                return kind, name
        return None
    if what == "post_office":
        return "post", name
    if what in ("atm", "bank"):
        for bank, word in BANKS:
            if word in text + tags.get("operator", ""):
                return f"atm:{bank}", name
        label = re.sub(r"[ 　].*|ATM.*", "", brand or tags.get("operator", "") or name)
        return ("atm", label) if re.search("銀行|金庫|組合|JA", label) else None
    for kind, word in (("seijo", "成城石井"), ("yoshinoya", "吉野家"), ("sukiya", "すき家"), ("gusto", "ガスト"), ("mcd", "マクドナルド")):
        if word in text and what in ("supermarket", "fast_food", "restaurant", "deli", "food"):
            return kind, name
    return None


def main():
    pois, data = json.loads(Path(sys.argv[1]).read_text("utf-8"))["elements"], Path(sys.argv[2])
    houses = [(r, h) for r, h in town(data) if len(r) > 2]
    shapes = shapely.make_valid(shapely.polygons([shapely.linearrings(r) for r, _ in houses]))
    tree = shapely.STRtree(shapes)
    ways = list(streets(data))
    lines = np.array([LineString(p) for p, _ in ways if len(p) > 1])
    half = np.array([w / 2 for p, w in ways if len(p) > 1])
    roads = shapely.STRtree(lines)
    route = json.loads((data / "route.json").read_text("utf-8"))
    track = cKDTree(np.concatenate([np.column_stack([route["x"], route["z"]]), *(np.array(t, float).reshape(-1, 3)[:, [0, 2]] for t in json.loads((data / "lines.json").read_text("utf-8"))["tracks"] if len(t) >= 6)]))
    print(f"建物 {len(houses)}、車道 {len(lines)}", flush=True)

    def away(p, reach=60):
        """点から、いちばん近い車道の縁までの距離と、その向き。"""
        point = Point(p)
        i = roads.query(point.buffer(reach))
        if not len(i):
            return 999.0, None
        d = shapely.distance(lines[i], point) - half[i]
        k = int(np.argmin(d))
        q = shapely.get_coordinates(shapely.line_interpolate_point(lines[i[k]], shapely.line_locate_point(lines[i[k]], point)))[0]
        way = q - p
        return float(d[k]), way / (np.hypot(*way) or 1)

    def free(shape, skip=()):
        return all(int(j) in skip or shapely.area(shapely.intersection(shapes[j], shape)) < 0.05 for j in tree.query(shape, predicate="intersects"))

    names, items, belts, gone, taken, bumps, left = [""], [], [], [], [], [], Counter()

    def name_of(text):
        if text not in names:
            names.append(text)
        return names.index(text)

    def put(kind, p, angle, wide=1.0, deep=1.0, name=""):
        fine = 1 if kind.split(":")[0] in WIDTHS else None  # 壁に埋め込む店は、壁とずれないように 1 cm まで書く
        items.append([kind, round(float(p[0]) * 10, fine), round(float(p[1]) * 10, fine), round(angle * 1000), round(wide * 100), round(deep * 100), name_of(name)])

    def rect(p, n, wide, d0, d1):
        t = np.array([n[1], -n[0]])
        return Polygon([p - t * wide / 2 + n * d0, p + t * wide / 2 + n * d0, p + t * wide / 2 + n * d1, p - t * wide / 2 + n * d1])

    def edges(i):
        """建物の壁の [両端, 長さ, 外向き]。まっすぐに続く壁はつなぐ。"""
        ring = shapely.get_coordinates(Polygon(houses[i][0]).simplify(0.25).exterior)[:-1]
        solid = Polygon(ring)
        for p, q in zip(ring, np.roll(ring, -1, 0)):
            l = math.hypot(*(q - p))
            if l < 2.6:
                continue
            n = np.array([-(q - p)[1], (q - p)[0]]) / l
            if solid.contains(Point((p + q) / 2 + n * 0.2)):
                n = -n
            yield p, q, l, n

    # ---- 店・銀行・郵便局 ----
    order = {"atm": 2}
    shops = []
    for e in pois:
        found = sort(e.get("tags", {}))
        if not found:
            continue
        tags = e["tags"]
        if any(re.fullmatch(r"-?\d+", v) and int(v) not in (0, 1) for v in tags.get("level", "").split(";")) or tags.get("location") == "underground":
            left["ほかの階"] += 1
            continue
        geometry = [(g["lon"], g["lat"]) for g in e.get("geometry", [])] if e["type"] == "way" else [(e["lon"], e["lat"])] if e["type"] == "node" else [((e["bounds"]["minlon"] + e["bounds"]["maxlon"]) / 2, (e["bounds"]["minlat"] + e["bounds"]["maxlat"]) / 2)]
        p = world(geometry)
        middle = np.array(Polygon(p).centroid.coords[0]) if len(p) > 3 else p.mean(0)
        shops.append((order.get(found[0].split(":")[0], 0 if e["type"] == "way" else 1), *found, middle))
    shops.sort(key=lambda s: s[0])
    placed = []
    for _, kind, name, p in shops:
        base = kind.split(":")[0]
        if any(k == kind and math.hypot(*(q - p)) < 28 for k, q in placed):
            left["同じ店"] += 1
            continue
        if base == "atm" and any(k == "seven" and math.hypot(*(q - p)) < 18 for k, q in placed):
            left["店の中の ATM"] += 1
            continue
        near = tree.query(Point(p).buffer(14), predicate="intersects")
        if not len(near):
            left["建物が無い"] += 1
            continue
        near = sorted(near, key=lambda j: shapely.distance(shapes[j], Point(p)))[:3]
        best = None
        for j in near:
            gap = shapely.distance(shapes[j], Point(p))
            for a, b, l, n in edges(j):
                wide = next((w for w in WIDTHS[base] if w <= l + 0.05), None)
                if wide is None:
                    continue
                t = (b - a) / l
                s = min(l - wide / 2, max(wide / 2, float((p - a) @ t)))
                m = a + t * s
                off = float((p - m) @ n)
                if off < -16 or not free(rect(m, n, wide - 0.2, 0.1, 1.8), (int(j),)):
                    continue
                if any(shapely.intersects(r, rect(m, n, wide, 0, 1)) for r in taken):
                    continue
                d, way = away(m + n * 0.2)
                if d > 45 or way is None:
                    continue
                facing = float(way @ n)
                hidden = not free(rect(m, n, wide * 0.7, 0.3, min(max(d, 3), 12)), (int(j),))  # 通りとの間に、ほかの建物がある
                score = hidden * 16 + d * 0.5 + abs(off) * 0.5 + gap * 1.5 + (1 - facing) * 14 - wide * 0.7 + abs(float((p - m) @ t)) * 0.3
                if best is None or score < best[0]:
                    best = (score, j, m, n, wide, d, a, b, t)
        if best is None:
            left["通りに面した壁が無い"] += 1
            continue
        _, j, m, n, wide, d, a, b, t = best
        room = min(away(m + n * 0.1 + t * k * wide)[0] for k in (-0.45, 0, 0.45))
        ring = houses[j][0] - m  # 壁の線は 0.25 m まで単純にしてあるので、その間でいちばん出ている所に合わせる
        along, out = ring @ t, ring @ n
        bulge = [v for v, s in zip(out, along) if abs(s) < wide / 2 + 0.1 and abs(v) < 0.3]
        for k in (-wide / 2, wide / 2):
            for g, h, u, v in zip(along, np.roll(along, -1), out, np.roll(out, -1)):
                if min(g, h) <= k <= max(g, h) and abs(h - g) > 0.01 and abs(at := u + (v - u) * (k - g) / (h - g)) < 0.3:
                    bulge.append(at)
        stand = max(0.0, max(bulge, default=0.0))
        bumps.append(stand)
        put(kind, m + n * stand, math.atan2(n[0], n[1]), wide, 1, name)
        taken.append(rect(m, n, wide, 0, 1))
        placed.append((kind, p))
        high = houses[j][1]
        if base in ("atm",):
            continue
        alone = high < 6.6 and 60 < shapely.area(shapes[j])
        if alone:  # 平屋は、ほかの壁にも帯を回す
            for c, e, l, k in edges(j):
                if l > 3 and free(rect((c + e) / 2, k, min(l, 6), 0.1, 1.4), (int(j),)):
                    if abs(k @ n) > 0.99 and abs((c - m) @ n) < 0.6:  # 店の構えと同じ壁では、その両脇だけ
                        for g, h in ((c, m - t * wide / 2), (m + t * wide / 2, e)) if (e - c) @ t > 0 else ((e, m - t * wide / 2), (m + t * wide / 2, c)):
                            if (h - g) @ t > 0.4:
                                belts.append([base, *(round(v * 10) for v in (*g, *h)), 0])
                    else:
                        belts.append([base, *(round(v * 10) for v in (*(c, e)[0], *(c, e)[1])), 0])
        if base != "post" and room > 3 and alone and shapely.area(shapes[j]) < 700:  # 道路ぎわに立てる看板。ビルに入っている店には立てない
            for side in (1, -1):
                q = m + t * side * (wide / 2 + 0.6) + n * min(room - 1.1, 7)
                if away(q)[0] > 0.8 and free(Point(q).buffer(1.3)) and track.query(q)[0] > 5:
                    put(f"pole:{base}", q, math.atan2(n[0], n[1]))
                    break

    # ---- ポスト ----
    for e in pois:
        if e.get("tags", {}).get("amenity") != "post_box" or e["type"] != "node":
            continue
        p = world([(e["lon"], e["lat"])])[0]
        if not len(tree.query(Point(p).buffer(70))):
            left["ポスト（街の外）"] += 1
            continue
        for _ in range(6):  # 車道と建物から出す
            d, way = away(p)
            if way is None:
                break
            if d < 0.55:
                p = p - way * (0.62 - d)
            hit = [j for j in tree.query(Point(p).buffer(0.42), predicate="intersects")]
            if d >= 0.5 and not hit:
                break
            for j in hit[:1]:
                edge = shapes[j].boundary
                q = np.array(edge.interpolate(edge.project(Point(p))).coords[0])
                v = q - p if shapes[j].contains(Point(p)) else p - q
                p = q + v / (np.hypot(*v) or 1) * 0.5
        d, way = away(p)
        if way is None or d > 40 or not free(Point(p).buffer(0.3)) or track.query(p)[0] < 4:
            left["ポスト（置けない）"] += 1
            continue
        hit = tree.query_nearest(Point(p), max_distance=3)
        if len(hit):  # 壁ぎわでは、壁と平行にする
            near = [(shapely.distance(LineString([a, b]), Point(p)), n) for a, b, _, n in edges(int(hit[0]))]
            if near:
                _, n = min(near, key=lambda v: v[0])
                way = n if n @ way > 0.3 else way
        put("box", p, math.atan2(way[0], way[1]), 1, 1, e["tags"].get("post_box:type", ""))

    # ---- 神社 ----
    holy = []
    for e in pois:
        tags = e.get("tags", {})
        if tags.get("religion") == "shinto" and tags.get("amenity") == "place_of_worship" or tags.get("building") == "shrine" and tags.get("religion", "shinto") == "shinto":
            p = world([(g["lon"], g["lat"]) for g in e.get("geometry", [])] or [(e.get("lon", 0), e.get("lat", 0))])
            if e["type"] == "relation":
                continue
            ground = Polygon(p).buffer(0) if len(p) > 3 else None
            holy.append((0 if ground and "building" not in tags else 1 if ground else 2, tags.get("name", ""), ground, np.array(ground.centroid.coords[0]) if ground and not ground.is_empty else p.mean(0)))
    holy.sort(key=lambda h: (h[0], -(h[2].area if h[2] else 0)))
    done = []
    for rank, name, ground, p in holy:
        if re.search("寺|院$|地蔵|不動|観音|会館|教会", name) or any(math.hypot(*(q - p)) < r for q, r in done):
            left["神社（重なり）"] += 1
            continue
        zone = ground if rank == 0 else ground.buffer(12) if ground is not None else Point(p).buffer(11)
        i = [int(j) for j in tree.query(zone, predicate="intersects") if shapely.area(shapely.intersection(shapes[j], zone)) > 0.55 * shapely.area(shapes[j])]
        if not len(tree.query(Point(p).buffer(120))):
            left["神社（街の外）"] += 1
            continue
        i = [j for j in i if 6 < shapely.area(shapes[j]) < 420 and houses[j][1] < 13]
        # 社殿にする建物。建物の輪郭が分かっている物、無ければ、点に近くて四角に近い物
        def fit(j):
            box = shapes[j].minimum_rotated_rectangle
            return shapely.distance(shapely.centroid(shapes[j]), Point(p)) - min(shapely.area(shapes[j]), 160) * (0.12 if rank == 0 else 0.03) + 25 * (1 - shapely.area(shapes[j]) / max(box.area, 1))
        i.sort(key=fit)
        body = i[0] if i else None
        if body is not None:
            box = shapely.get_coordinates(shapes[body].minimum_rotated_rectangle)[:4]
            center, sides = box.mean(0), [np.hypot(*(box[1] - box[0])), np.hypot(*(box[2] - box[1]))]
            size, axis = min(max(min(sides), 1.2), 13), (box[1] - box[0]) / max(sides[0], 0.01)
        else:
            center, size, axis = p, 2.2 if rank == 2 else 4, np.array([1.0, 0.0])
        skip = tuple([] if body is None else [body])
        if body is None and (not free(Point(center).buffer(1.6)) or away(center)[0] < 1.8):
            left["神社（置けない）"] += 1
            continue
        best = None
        for n in (axis, -axis, np.array([-axis[1], axis[0]]), np.array([axis[1], -axis[0]])):  # 開けた向き。同じなら南
            reach = 0.0
            for d in np.arange(size / 2 + 1, 46, 1.0):
                q = center + n * d
                if not free(Point(q).buffer(1.1), skip) or away(q)[0] < 0.8 or track.query(q)[0] < 4:
                    break
                reach = d
                if rank == 0 and not ground.buffer(1).contains(Point(q)):
                    break
            score = min(reach, 26) + n[1] * 5
            if best is None or score > best[0]:
                best = (score, n, reach)
        _, n, reach = best
        angle, kind = math.atan2(n[0], n[1]), "hall" if size > 5.6 else "shrine" if size > 2.6 else "hokora"
        full = {"hall": 9.0, "shrine": 4.4, "hokora": 1.9}[kind]  # 作った形の、屋根の下の奥行き
        scale = size / full
        put(kind, center, angle, scale, scale, name)
        if body is not None:
            gone.append([round(v * 10) for v in houses[body][0][0]])
        front = size / 2 + {"hall": 3.6, "shrine": 1.6, "hokora": 0.5}[kind] * scale
        side = np.array([n[1], -n[0]])
        if reach > front + 2.2:
            tall = 1.0 if reach > front + 9 and kind != "hokora" else 0.62 if kind != "hokora" else 0.42
            at = min(reach - 0.6, front + (14 if kind == "hall" else 7 if kind == "shrine" else 3))
            put("torii" if kind == "hall" or len(name) % 2 else "stone", center + n * at, angle, tall, tall, name)
            if reach - at > 9:
                put("stone", center + n * min(reach - 0.6, at + 14), angle, 1, 1, name)
            for d, what, wide in ((front + 1.4, "lion", 2.4), (front + 3.6, "lantern", 2.3)):
                if d < at - 1.4 and kind != "hokora":
                    for k in (1, -1):
                        q = center + n * d + side * k * wide * max(scale, 0.8)
                        if free(Point(q).buffer(0.5), skip) and away(q)[0] > 0.6:
                            put(what + ("L" if k > 0 else "R") if what == "lion" else what, q, angle, 1, 1)
            if at - front > 3 and kind != "hokora":  # 参道の敷石
                put("path", center + n * (front + at) / 2, angle, 1, (at - front) / 10)
        done.append((center, max(14, size * 1.6) if rank else max(25, math.sqrt(ground.area) * 0.5)))

    items.extend([kind, x, z, angle, 1100, 100, name_of(name)] for kind, x, z, angle, name in FIXED)
    # 区画の小さい順に並べ、近い所だけを探しやすくする
    items.sort(key=lambda r: (r[1] // 5120, r[2] // 5120, r[0]))
    text = json.dumps({"names": names, "items": items, "belts": belts, "gone": gone}, ensure_ascii=False, separators=(",", ":"))
    (data / "shops.json").write_text(text, "utf-8")
    print(dict(Counter(r[0] for r in items).most_common()))
    print("壁の出っ張り 最大", round(max(bumps), 2), "5 cm 超", sum(b > 0.05 for b in bumps))
    print("帯", len(belts), "社殿に替える建物", len(gone), "置かなかった物", dict(left), f"{len(text) / 1e3:.0f} kB")


if __name__ == "__main__":
    main()
