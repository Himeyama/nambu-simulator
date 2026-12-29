"""信号機に、交差点の名前を付ける。

使い方: python -I -X utf8 scripts/build_signal_names.py names.json app/data
names.json は、OpenStreetMap の Overpass API の答え（name のある highway=traffic_signals と junction を、範囲 (35.5221,139.5550,35.6299,139.7054) から out tags center で取ったもの）。

app/data/traffic.json の signals の、6番目の値に [日本語, 英語（無ければ空）] を入れる。近くに名前の無い信号には付けない。何度走らせても同じ結果になる。
"""

import json
import math
import sys
from pathlib import Path

LAT0, LON0 = math.radians(35.555), math.radians(139.67)
A, E2 = 6378137.0, 6.69437999014e-3
W = math.sqrt(1 - E2 * math.sin(LAT0) ** 2)
EAST, NORTH = A / W * math.cos(LAT0), A * (1 - E2) / W**3
NEAR = 35  # 信号から、名前の点までの距離の上限 (m)

points = []
for e in json.loads(Path(sys.argv[1]).read_text("utf-8"))["elements"]:
    at, tags = e.get("center", e), e["tags"]
    english = next((tags[k] for k in ("name:en", "name:ja-Latn", "name:ja_rm") if tags.get(k)), "")
    points.append(((math.radians(at["lon"]) - LON0) * EAST, (LAT0 - math.radians(at["lat"])) * NORTH, tags["name"], english))

path = Path(sys.argv[2]) / "traffic.json"
traffic = json.loads(path.read_text("utf-8"))
named = 0
for signal in filter(None, traffic["signals"]):
    del signal[5:]
    x, z = signal[0] / 10, signal[1] / 10
    near = [(math.hypot(px - x, pz - z), name, english) for px, pz, name, english in points]
    away, name, english = min(near)
    if away < NEAR:
        signal.append([name, english or next((e for d, n, e in sorted(near) if n == name and e and d < 200), "")])
        named += 1
path.write_text(json.dumps(traffic, ensure_ascii=False, separators=(",", ":")), "utf-8")
print(named, "/", sum(map(bool, traffic["signals"])), "か所", len({s[5][0] for s in traffic["signals"] if s and len(s) > 5}), "種類")
