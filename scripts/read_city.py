"""PLATEAU の 3D Tiles (b3dm) から、建物の輪郭と高さを取り出す。build_city.py の前に、区ごとに走らせる。

使い方: uv run --no-project --with numpy --with shapely --with DracoPy python -I scripts/read_city.py 置き場 区の番号

置き場/rings/区の番号.pkl  [(高さ m, 種類, 高さの出どころ, 輪郭)]。輪郭は街の座標 (x = 東、z = 南、m) の点の並び
高さは、測った高さ (measuredHeight)、無ければ階数 × 3 m、それも無ければ立体の箱の高さを使う。
"""

import json
import math
import pickle
import struct
import sys
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import DracoPy
import numpy as np
import shapely
from shapely.geometry import MultiPolygon, Polygon

LAT0, LON0 = math.radians(35.555), math.radians(139.67)
A, E2 = 6378137.0, 6.69437999014e-3
W = math.sqrt(1 - E2 * math.sin(LAT0) ** 2)
EAST, NORTH = A / W * math.cos(LAT0), A * (1 - E2) / W**3
STOREY = 3.0  # 階数から高さを求めるときの、1階分 (m)
SIZES = {"DOUBLE": "<f8", "FLOAT": "<f4", "BYTE": "i1", "UNSIGNED_BYTE": "u1", "SHORT": "<i2", "UNSIGNED_SHORT": "<u2", "INT": "<i4", "UNSIGNED_INT": "<u4"}


def town(points):
    """地心直交座標から、街の座標 (x, 高さ, z) へ。"""
    x, y, z = points.T
    p = np.hypot(x, y)
    lat = np.arctan2(z, p * (1 - E2))
    for _ in range(4):
        n = A / np.sqrt(1 - E2 * np.sin(lat) ** 2)
        high = p / np.cos(lat) - n
        lat = np.arctan2(z, p * (1 - E2 * n / (n + high)))
    return np.column_stack([(np.arctan2(y, x) - LON0) * EAST, high, -(lat - LAT0) * NORTH])


def kind(usage, height, area):
    """用途から見た目の種類へ。0 = 住宅、1 = 共同住宅、2 = 事務所や店、3 = 工場や倉庫、4 = 学校や役所。"""
    usage = usage or ""
    if "共同" in usage:
        return 1
    if "住宅" in usage:
        return 0
    if any(w in usage for w in ("工場", "運輸", "倉庫", "供給", "農林")):
        return 3
    if any(w in usage for w in ("文教", "官公庁", "厚生")):
        return 4
    if any(w in usage for w in ("業務", "商業", "宿泊")):
        return 2
    return 0 if area < 160 and height < 11 else 1 if height > 14 and area < 900 else 3 if area > 700 else 2


def read(path):
    data = path.read_bytes()
    if len(data) < 28:
        return []
    _, _, _, fj, fb, bj, bb = struct.unpack("<4s6I", data[:28])
    count = json.loads(data[28 : 28 + fj])["BATCH_LENGTH"]
    at = 28 + fj + fb
    table, binary = json.loads(data[at : at + bj]), data[at + bj : at + bj + bb]

    def column(name):
        v = table.get(name)
        if v is None:
            return [None] * count
        return v if isinstance(v, list) else np.frombuffer(binary, SIZES[v["componentType"]], count, v["byteOffset"]).tolist()

    ids, heights, floors, usages = (column(n) for n in ("gml_id", "bldg:measuredHeight", "bldg:storeysAboveGround", "bldg:usage"))
    g = data[at + bj + bb :]
    size = struct.unpack("<I", g[12:16])[0]
    head, body = json.loads(g[20 : 20 + size]), g[28 + size :]
    center = np.array(head["extensions"]["CESIUM_RTC"]["center"])
    out = []
    for mesh in head["meshes"]:
        for part in mesh["primitives"]:
            draco = part["extensions"]["KHR_draco_mesh_compression"]
            view = head["bufferViews"][draco["bufferView"]]
            got = DracoPy.decode(body[view.get("byteOffset", 0) : view.get("byteOffset", 0) + view["byteLength"]])
            batch = next(a["data"] for a in got.attributes if a["unique_id"] == draco["attributes"]["_BATCHID"]).ravel().astype(int)
            p = np.asarray(got.points, float)
            p = town(np.column_stack([p[:, 0], -p[:, 2], p[:, 1]]) + center)  # glTF は y が上
            faces = np.asarray(got.faces)
            order = np.argsort(batch[faces[:, 0]], kind="stable")
            faces, owner = faces[order], batch[faces[order, 0]]
            for start, stop in zip(*(lambda c: (c, np.r_[c[1:], len(owner)]))(np.flatnonzero(np.r_[True, np.diff(owner) != 0]))):
                i, tri = owner[start], p[faces[start:stop]]
                low, high = tri[..., 1].min(), tri[..., 1].max()
                flat = tri[(np.ptp(tri[..., 1], axis=1) < 0.05) & (tri[..., 1].mean(1) < low + 0.05)][..., [0, 2]]  # 底の面
                if not len(flat):
                    continue
                shape = shapely.union_all(shapely.set_precision([Polygon(t) for t in flat], 0.02))
                h, source = heights[i], "測定"
                if not h or h <= 0:
                    h, source = (floors[i] * STOREY, "階数") if floors[i] and 0 < floors[i] < 200 else (high - low, "箱")
                for poly in shape.geoms if isinstance(shape, MultiPolygon) else [shape]:
                    if poly.geom_type == "Polygon" and poly.area >= 6:
                        out.append((ids[i], float(h), kind(usages[i], h, poly.area), source, poly))
    return out


def tidy(item):
    """細かい凹凸を省き、上から見て反時計回り（z が南なので、面積の符号は負）にそろえる。"""
    name, h, k, source, poly = item
    small = poly.simplify(0.4)
    ring = np.array((small if small.geom_type == "Polygon" and small.area > poly.area * 0.8 else poly).exterior.coords)[:-1]
    x, z = ring.T
    if (x * np.roll(z, -1) - np.roll(x, -1) * z).sum() > 0:
        ring = ring[::-1]
    return h, k, source, ring


def load(path):
    try:
        return [(item[0], tidy(item)) for item in read(path)]
    except Exception as error:
        raise RuntimeError(f"{path}: {error}") from error


def main():
    folder, ward = Path(sys.argv[1]), sys.argv[2]
    files = sorted((folder / "bldg" / ward).glob("*.b3dm"), key=lambda p: -p.stat().st_size)
    seen, out = {}, []
    with ProcessPoolExecutor(6) as pool:
        for items in pool.map(load, files):
            for name, item in items:
                center = tuple(np.round(item[3].mean(0) / 0.5).astype(int))
                if center not in seen.setdefault(name, set()):  # 粗い段と細かい段の両方に入っている建物を、1度だけ数える
                    seen[name].add(center)
                    out.append(item)
    target = folder / "rings"
    target.mkdir(exist_ok=True)
    (target / f"{ward}.pkl").write_bytes(pickle.dumps(out))
    print(ward, len(files), "ファイル", len(seen), "棟", len(out), "輪郭、高さの出どころ", dict(Counter(i[2] for i in out)), "種類", sorted(Counter(i[1] for i in out).items()), f"最高 {max(i[0] for i in out):.0f} m")


if __name__ == "__main__":
    main()
