"""川崎市と横浜市鶴見区の建物・標高・水面の元データを、公開元から取る。

使い方: python -I scripts/fetch_city.py 置き場 [--list]

--list を付けると、中身は取らずに、ファイルの数と大きさだけを表示する。
置き場/bldg/区の番号/*.b3dm   Project PLATEAU の3D都市モデル（3D Tiles、LOD1）。川崎市 2022 年度、横浜市 2024 年度
置き場/dem/*.png              国土地理院の標高タイル（DEM5A、欠けた所は DEM10B）
置き場/map/*.pbf              国土地理院の最適化ベクトルタイル（水面と海岸線）
すでにあるファイルは取り直さない。
"""

import json
import math
import sys
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

PLATEAU = "https://assets.cms.plateau.reearth.io/assets/"
KAWASAKI = "14130_kawasaki-shi_city_2022_citygml_4_op_bldg_3dtiles_"
WARDS = {  # 区の番号: 目次の場所
    14101: "eb/368b4e-eb03-45dd-8fd4-f59b5faeb44b/14100_yokohama-shi_city_2024_citygml_2_op_bldg_3dtiles_14101_tsurumi-ku_lod1",
    14131: f"ee/696401-0a95-44b8-ba7b-61dfe68e07aa/{KAWASAKI}14131_kawasaki-ku_lod1",
    14132: f"a2/f76be3-baff-42e6-8a77-a82dfeab6b16/{KAWASAKI}14132_saiwai-ku_lod1",
    14133: f"60/ec803d-7bbd-4574-b6f2-809ffc580419/{KAWASAKI}14133_nakahara-ku_lod1",
    14134: f"16/003fe8-d709-469d-bf2f-d0233cfad231/{KAWASAKI}14134_takatsu-ku_lod1",
    14135: f"91/53db04-831f-4d05-a906-4d0419201285/{KAWASAKI}14135_tama-ku_lod1",
    14136: f"60/33ccc8-8727-475e-946e-88c6020cc2f6/{KAWASAKI}14136_miyamae-ku_lod1",
    14137: f"de/d9ebc6-0fe4-4cb1-94b0-1affded44d42/{KAWASAKI}14137_asao-ku_lod1",
}
GSI = "https://cyberjapandata.gsi.go.jp/xyz/"
MARGIN = 0.012  # 建物の範囲の外側も、これだけ標高と水面を取る (度)
BAY = (139.66, 35.40, 139.90, 35.56)  # 東京湾の水面を取る範囲 (西, 南, 東, 北)


def read(url, method="GET"):
    for left in (2, 1, 0):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, method=method), timeout=30) as r:
                return int(r.headers.get("Content-Length") or 0) if method == "HEAD" else r.read()
        except urllib.error.HTTPError as error:
            if error.code == 404:
                return 0 if method == "HEAD" else b""
            if not left:
                raise
        except OSError:
            if not left:
                raise


def contents(node):
    """目次の中の、建物の入ったファイルと、その経度・緯度の範囲。"""
    at = node.get("content") or {}
    name = at.get("uri") or at.get("url")
    if name:
        yield name, [math.degrees(v) for v in node["boundingVolume"]["region"][:4]]
    for child in node.get("children", []):
        yield from contents(child)


def tiles(boxes, zoom):
    size, out = 2**zoom, set()
    at = lambda lon, lat: (int((lon + 180) / 360 * size), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * size))
    for west, south, east, north in boxes:
        (x0, y0), (x1, y1) = at(west, north), at(east, south)
        out |= {(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)}
    return sorted(out)


def main():
    folder, only = Path(sys.argv[1]), "--list" in sys.argv
    jobs, land = [], []
    with ThreadPoolExecutor(16) as pool:
        for ward, text in zip(WARDS, pool.map(lambda p: read(f"{PLATEAU}{p}/tileset.json"), WARDS.values())):
            found = [(n, b) for n, b in contents(json.loads(text)["root"]) if n.endswith(".b3dm")]
            for name, box in found:
                jobs.append(("建物", f"{PLATEAU}{WARDS[ward]}/{urllib.parse.quote(name)}", folder / "bldg" / str(ward) / name.replace("/", "_")))
            land += [b for _, b in found if b[2] - b[0] < 0.05]
        wide = [(w - MARGIN, s - MARGIN, e + MARGIN, n + MARGIN) for w, s, e, n in land]
        for x, y in tiles(wide, 15):
            jobs.append(("標高", f"{GSI}dem5a_png/15/{x}/{y}.png", folder / "dem" / f"dem5a_png-15-{x}-{y}.png"))
        for x, y in tiles(wide, 14):
            jobs.append(("標高", f"{GSI}dem_png/14/{x}/{y}.png", folder / "dem" / f"dem_png-14-{x}-{y}.png"))
        for x, y in tiles([*wide, BAY], 14):
            jobs.append(("水面", f"{GSI}optimal_bvmap-v1/14/{x}/{y}.pbf", folder / "map" / f"14-{x}-{y}.pbf"))

        def take(job):
            kind, url, path = job
            if only:
                return kind, read(url, "HEAD")
            if not path.exists():
                path.parent.mkdir(parents=True, exist_ok=True)
                part = path.with_suffix(".part")
                part.write_bytes(read(url))
                part.replace(path)
            return kind, path.stat().st_size

        total = {}
        for kind, size in pool.map(take, jobs):
            n, sum_ = total.get(kind, (0, 0))
            total[kind] = n + 1, sum_ + size
    for kind, (n, size) in total.items():
        print(f"{kind}: {n} 個、{size / 1e6:.1f} MB")
    print("建物の範囲:", [round(f(b[i] for b in land), 4) for i, f in enumerate((min, min, max, max))])


main()
