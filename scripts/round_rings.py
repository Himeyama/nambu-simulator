"""車両のモデルの、つり革の輪を滑らかにする。

使い方: uv run --no-project --with numpy --with scipy python -I -X utf8 scripts/round_rings.py e233-nambu-6cars.glb e235-yokosuka.glb odakyu-4000.glb

元のモデルの輪は、1周8分割・断面4分割で角ばっている。中心・大きさ・色は変えずに、分割だけを増やして書き直す。
直した車両をもう一度渡しても、変わらない。形の番号・ほかの部品・材質も変えない。
"""

import json
import struct
import sys
from pathlib import Path

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

ROUND, TUBE = 24, 6  # 1周と断面の分割数
RADIUS, THICK = 0.055, 0.008  # 輪の中心線の半径と、断面の半径 (m)。元のモデルから測った値
FACES = 68  # 元の輪の三角形の数（革とつながる所の4枚を含む）
KINDS = {5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDE = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def ring():
    """x 軸を向いた輪の、頂点・法線・三角形。"""
    a, b = (g.ravel() for g in np.meshgrid(np.arange(ROUND) * 2 * np.pi / ROUND, np.arange(TUBE) * 2 * np.pi / TUBE, indexing="ij"))
    normal = np.stack([np.sin(b), np.cos(b) * np.cos(a), np.cos(b) * np.sin(a)], 1)
    point = np.stack([np.zeros_like(a), RADIUS * np.cos(a), RADIUS * np.sin(a)], 1) + THICK * normal
    i, j = (g.ravel() for g in np.meshgrid(np.arange(ROUND), np.arange(TUBE), indexing="ij"))
    at = lambda u, v: (u % ROUND) * TUBE + v % TUBE
    faces = np.concatenate([np.stack([at(i, j), at(i + 1, j), at(i + 1, j + 1)], 1), np.stack([at(i, j), at(i + 1, j + 1), at(i, j + 1)], 1)])
    p = point[faces]
    outward = np.einsum("ij,ij->i", np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), normal[faces].sum(1)) > 0
    faces[~outward] = faces[~outward][:, ::-1]
    return point, normal, faces


def smooth(index, data):
    """つながった三角形のかたまりから輪を見つけ、滑らかな輪に替える。"""
    _, same = np.unique(np.round(data["POSITION"], 4), axis=0, return_inverse=True)
    tri = same.ravel()[index]
    pair = np.concatenate([tri[:, :2], tri[:, 1:]])
    _, label = connected_components(coo_matrix((np.ones(len(pair)), pair.T), shape=(same.max() + 1,) * 2), directed=False)
    group, count = label[tri[:, 0]], np.bincount(label[tri[:, 0]])
    point, normal, faces = ring()
    keep, new, more, base = np.ones(len(index), bool), {k: [v] for k, v in data.items()}, [], len(data["POSITION"])
    for g in np.flatnonzero(count == FACES):
        used = index[group == g].ravel()
        low, high = data["POSITION"][used].min(0), data["POSITION"][used].max(0)
        if not np.allclose(high - low, [2 * THICK, 0.1254, 0.126], atol=0.002):
            continue
        keep[group == g] = False
        centre = np.array([(low[0] + high[0]) / 2, low[1] + RADIUS + THICK, (low[2] + high[2]) / 2])
        new["POSITION"].append(centre + point)
        new["NORMAL"].append(normal)
        for k in data.keys() - {"POSITION", "NORMAL"}:
            new[k].append(np.repeat(data[k][used[:1]], len(point), 0))
        more.append(faces + base)
        base += len(point)
    index = np.concatenate([index[keep], *more])
    data = {k: np.concatenate(v) for k, v in new.items()}
    live, index = np.unique(index, return_inverse=True)  # 使わなくなった頂点を除く
    return index.reshape(-1, 3), {k: v[live] for k, v in data.items()}, len(more)


def rewrite(path):
    raw = path.read_bytes()
    size = struct.unpack_from("<I", raw, 12)[0]
    doc, blob = json.loads(raw[20 : 20 + size]), raw[28 + size :]
    views, accessors = doc["bufferViews"], doc["accessors"]

    def read(i):
        a = accessors[i]
        v, kind, wide = views[a["bufferView"]], KINDS[a["componentType"]], WIDE[a["type"]]
        return np.frombuffer(blob, kind, a["count"] * wide, v.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, wide)

    chunks = [blob[v.get("byteOffset", 0) : v.get("byteOffset", 0) + v["byteLength"]] for v in views]
    names, known, total = [m["name"] for m in doc["materials"]], {}, 0

    def add(values, like, kind):
        a = {k: v for k, v in accessors[like].items() if k not in ("byteOffset", "min", "max")}
        values = values.astype(KINDS[kind])
        if "min" in accessors[like]:
            a |= {"min": values.min(0).tolist(), "max": values.max(0).tolist()}
        view = {k: v for k, v in views[accessors[like]["bufferView"]].items() if k not in ("byteOffset", "byteLength")}
        views.append(view)
        chunks.append(values.tobytes())
        accessors.append(a | {"bufferView": len(views) - 1, "componentType": kind, "count": len(values)})
        return len(accessors) - 1

    for p in (p for m in doc["meshes"] for p in m["primitives"] if names[p["material"]] == "interior"):
        key = (p["indices"], *sorted(p["attributes"].items()))
        if key not in known:
            index, data, found = smooth(read(p["indices"]).reshape(-1, 3), {k: read(v) for k, v in p["attributes"].items()})
            known[key] = found and (add(index.reshape(-1, 1), p["indices"], 5125), {k: add(v, p["attributes"][k], accessors[p["attributes"][k]]["componentType"]) for k, v in data.items()})
            total += found
        if known[key]:
            p["indices"], p["attributes"] = known[key]
    if not total:
        return print(path.name, "直す輪はありません")

    # 使わなくなった値を除いて、番号を詰める
    used = sorted({i for m in doc["meshes"] for p in m["primitives"] for i in (p["indices"], *p["attributes"].values())})
    number = {old: new for new, old in enumerate(used)}
    for prim in {id(p): p for m in doc["meshes"] for p in m["primitives"]}.values():
        prim["indices"], prim["attributes"] = number[prim["indices"]], {k: number[v] for k, v in prim["attributes"].items()}
    doc["accessors"] = accessors = [accessors[i] for i in used]
    holders = accessors + [i for i in doc.get("images", []) if "bufferView" in i]
    order = sorted({h["bufferView"] for h in holders})
    place = {old: new for new, old in enumerate(order)}
    for h in holders:
        h["bufferView"] = place[h["bufferView"]]
    out, kept = bytearray(), []
    for i in order:
        out.extend(b"\0" * (-len(out) % 4))
        kept.append(views[i] | {"byteOffset": len(out), "byteLength": len(chunks[i])})
        out.extend(chunks[i])
    out.extend(b"\0" * (-len(out) % 4))
    doc["bufferViews"], doc["buffers"] = kept, [{"byteLength": len(out)}]
    text = json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    path.write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(out)) + struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(out), b"BIN\0") + out)
    print(path.name, "直した輪", total, "/", len(raw), "→", path.stat().st_size, "バイト")


for name in sys.argv[1:]:
    rewrite(Path(name))
