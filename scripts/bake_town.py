"""街の明るさを Blender (Cycles) で計算し、512 m 四方の区画ごとに、2 m 間隔の点の値として焼き込む。

使い方: blender -b --factory-startup -P scripts/bake_town.py -- 街の形のフォルダー 出力のフォルダー [区画の番号 "a,c" ... か、同時に動かすときの分担 "0/4"]
続けて: python scripts/pack_town.py 出力のフォルダー app/light

街の形は scripts/export_town.py で書き出す。座標は地図と同じ（x = 東、y = 上、z = 南）で、Blender へは (x, -z, y) で渡す。
点は、床（地面か高架の床）から LAYERS の高さと、いちばん高い面のすぐ上に置く。

出力 a_c.npz
  sky     空の見える割合に、周りの壁や地面からの照り返しを足したもの（床から 1.9 m・7 m・18 m、いちばん上の面）
  bounce  日なたからの照り返し（1.9 m で上向きの面、7 m で下向きの面）
  sun     日の当たる割合（1.9 m、いちばん上の面）
  inside  建物の中の点の割合（1.9 m・7 m・18 m、下向きの 7 m）
  deck    床の、地面からの高さ (m)
"""

import gzip
import json
import sys
from pathlib import Path

import bpy
import numpy as np

SOURCE, OUT, *ONLY = sys.argv[sys.argv.index("--") + 1 :]
SOURCE, OUT = Path(SOURCE), Path(OUT)
TILE, PIXELS = 512, 256
CELL = TILE / PIXELS
AWAY = 900  # 線路からこれより遠い区画は、外側の街 (city_*.bin) の建物があるときだけ焼く (m)
REACH = 260  # 区画の外側で、影や照り返しを考える範囲 (m)
LAYERS = (1.9, 7.0, 18.0)
GROUND = -0.6
SUN = np.array([-0.74, 0.56, 0.44])  # app/light.js の SUN と同じ
TERRAIN = json.loads((Path(__file__).resolve().parent.parent / "app/data/terrain.json").read_text("utf-8"))
SLOTS = 5  # 1.9 m・7 m・18 m・いちばん上・下向きの 7 m


def load(name):
    return np.fromfile(SOURCE / name, dtype=np.float32)


heights = load("terrain.bin").reshape(TERRAIN["nz"], TERRAIN["nx"])


def outskirts():
    """外側の街の、粗い地形 (app/data/city/terrain.bin)。"""
    folder = Path(__file__).resolve().parent.parent / "app/data/city"
    head = json.loads((folder / "tiles.json").read_text("utf-8"))["terrain"]
    count, shape = head["nx"] * head["nz"], (head["nz"], head["nx"])
    raw = np.frombuffer(gzip.decompress((folder / "terrain.bin").read_bytes()), np.uint8)
    steps = (raw[:count].astype(np.uint16) | raw[count : count * 2].astype(np.uint16) << 8).astype(np.int16).reshape(shape)
    return head, np.cumsum(steps.astype(np.int64), 1) * head["unit"], raw[count * 2 : count * 3].reshape(shape)


FAR, far_heights, far_marks = outskirts()


def node(i, k):
    """格子の点の高さ。app/terrain.js の node と同じ。"""
    step = FAR["cell"] / TERRAIN["cell"]
    u, v = (i - (FAR["x"] - TERRAIN["x"]) / TERRAIN["cell"]) / step, (k - (FAR["z"] - TERRAIN["z"]) / TERRAIN["cell"]) / step
    a, c = np.clip(np.floor(u).astype(int), 0, FAR["nx"] - 2), np.clip(np.floor(v).astype(int), 0, FAR["nz"] - 2)
    s, t, h = np.clip(u - a, 0, 1), np.clip(v - c, 0, 1), far_heights
    p, q = h[c, a + 1], h[c + 1, a]
    rough = np.where(s + t <= 1, h[c, a] + (p - h[c, a]) * s + (q - h[c, a]) * t, h[c + 1, a + 1] * (s + t - 1) + q * (1 - s) + p * (1 - t))
    inside = (i >= 0) & (k >= 0) & (i < TERRAIN["nx"]) & (k < TERRAIN["nz"]) & ((far_marks[c, a] & 2) > 0)
    return np.where(inside, heights[np.clip(k, 0, TERRAIN["nz"] - 1), np.clip(i, 0, TERRAIN["nx"] - 1)], rough)


def ground_at(x, z):
    """地面の高さ。app/terrain.js の at と同じ補間。"""
    u, v = (x - TERRAIN["x"]) / TERRAIN["cell"], (z - TERRAIN["z"]) / TERRAIN["cell"]
    i, k = np.floor(u).astype(int), np.floor(v).astype(int)
    s, t = u - i, v - k
    a, b, c, d = node(i, k), node(i + 1, k), node(i, k + 1), node(i + 1, k + 1)
    return np.where(s + t <= 1, a + (b - a) * s + (c - a) * t, d + (c - d) * (1 - s) + (b - d) * (1 - t)) + GROUND


def blender(p):
    return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)


def mesh_of(name, vertices, material):
    """3点ずつの三角形の並びから、物体を作る。"""
    count = len(vertices) // 3
    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(count * 3)
    mesh.vertices.foreach_set("co", vertices.astype(np.float32).ravel())
    mesh.loops.add(count * 3)
    mesh.loops.foreach_set("vertex_index", np.arange(count * 3, dtype=np.int32))
    mesh.polygons.add(count)
    mesh.polygons.foreach_set("loop_start", np.arange(count, dtype=np.int32) * 3)
    mesh.materials.append(material)
    mesh.update(calc_edges=True)
    o = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(o)
    return o


def diffuse(name, albedo):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    nodes.clear()
    out, face = nodes.new("ShaderNodeOutputMaterial"), nodes.new("ShaderNodeBsdfDiffuse")
    face.inputs["Color"].default_value = (*albedo, 1)
    links.new(face.outputs[0], out.inputs["Surface"])
    return m


def backside():
    """裏だけが光る材質。閉じた形の中にある点を見分けるために使う。"""
    m = bpy.data.materials.new("backside")
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    nodes.clear()
    out, glow, side = nodes.new("ShaderNodeOutputMaterial"), nodes.new("ShaderNodeEmission"), nodes.new("ShaderNodeNewGeometry")
    links.new(side.outputs["Backfacing"], glow.inputs["Strength"])
    links.new(glow.outputs[0], out.inputs["Surface"])
    return m


def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = scene.cycles.diffuse_bounces = 4
    scene.cycles.sample_clamp_indirect = 8
    preferences = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "HIP", "CUDA", "METAL", "ONEAPI"):
        try:
            preferences.compute_device_type = kind
        except TypeError:
            continue
        preferences.get_devices()
        cards = [d for d in preferences.devices if d.type == kind]
        if cards:
            for d in preferences.devices:
                d.use = d.type == kind
            scene.cycles.device = "GPU"
            break
    world = scene.world = bpy.data.worlds.new("sky")
    world.use_nodes = True
    light = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    light.data.angle = 0.02
    light.rotation_mode = "QUATERNION"
    from mathutils import Vector

    light.rotation_quaternion = Vector(blender(SUN)).to_track_quat("Z", "Y")
    bpy.context.collection.objects.link(light)
    return scene, world.node_tree.nodes["Background"], light


def solids():
    """街の三角形を、中心の区画ごとに分けておく。"""
    files = sorted(p for p in SOURCE.glob("*_*.bin"))
    soup = np.concatenate([np.fromfile(p, dtype=np.float32).reshape(-1, 3, 3) for p in files])
    soup = soup[np.isfinite(soup).all((1, 2))]
    middle = soup.mean(1)
    return soup, middle


def leaves(x, z, rng):
    """樹冠。葉のすき間から光が漏れるように、面を半分だけ残す。"""
    trees = load("trees.bin").reshape(-1, 5)
    trees = trees[(np.abs(trees[:, 0] - x) < TILE / 2 + 60) & (np.abs(trees[:, 2] - z) < TILE / 2 + 60)]
    if not len(trees):
        return np.zeros((0, 3))
    a = (1 + 5**0.5) / 2
    points = np.array([(-1, a, 0), (1, a, 0), (-1, -a, 0), (1, -a, 0), (0, -1, a), (0, 1, a), (0, -1, -a), (0, 1, -a), (a, 0, -1), (a, 0, 1), (-a, 0, -1), (-a, 0, 1)]) / np.hypot(1, a)
    faces = np.array([(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)])
    ball = points[faces]  # 20 × 3 × 3
    # 1枚を4つに割り、細かいすき間にする
    p, q, r = ball[:, 0], ball[:, 1], ball[:, 2]
    pq, qr, rp = ((m / np.linalg.norm(m, axis=1, keepdims=True)) for m in ((p + q), (q + r), (r + p)))
    ball = np.concatenate([np.stack(t, 1) for t in ((p, pq, rp), (pq, q, qr), (rp, qr, r), (pq, qr, rp))])
    all_ = ball[None] * np.stack([trees[:, 3], trees[:, 4] * 0.37, trees[:, 3]], -1)[:, None, None]
    all_ = all_ + (trees[:, :3] + np.stack([trees[:, 3] * 0, trees[:, 4] * 0.63, trees[:, 3] * 0], -1))[:, None, None]
    return all_[rng.random(all_.shape[:2]) < 0.5].reshape(-1, 3)


def land(x, z):
    n = int((TILE / 2 + REACH) / TERRAIN["cell"]) + 1
    axis = np.arange(-n, n + 1) * TERRAIN["cell"]
    cx, cz = round(x / 10) * 10, round(z / 10) * 10
    gx, gz = np.meshgrid(cx + axis, cz + axis)
    p = np.stack([gx, ground_at(gx, gz), gz], -1)
    a, b, c, d = p[:-1, :-1], p[:-1, 1:], p[1:, :-1], p[1:, 1:]
    return np.concatenate([np.stack([a, c, b], 2).reshape(-1, 3), np.stack([b, c, d], 2).reshape(-1, 3)])


def wanted(middle):
    """焼く区画。線路の近くか、外側の街の、建物のある所。"""
    line = load("line.bin").reshape(-1, 2)
    key, count = np.unique(np.floor(middle[:, [0, 2]] / TILE).astype(int), axis=0, return_counts=True)
    outside = {tuple(map(int, p.stem.split("_")[1:])) for p in SOURCE.glob("city_*.bin")}  # 1024 m の区画
    want = []
    for (a, c), n in zip(key.tolist(), count, strict=True):
        corner = np.array([a, c]) * TILE
        gap = np.hypot(*(line - np.clip(line, corner, corner + TILE)).T).min()
        if n > (200 if gap < AWAY else 20) and (gap < AWAY or (a // 2, c // 2) in outside):
            want.append((a, c))
    return want


def main():
    scene, sky, light = setup()
    OUT.mkdir(parents=True, exist_ok=True)
    soup, middle = solids()
    decks = load("deck.bin").reshape(-1, 3)
    want = wanted(middle)
    print("tiles", len(want), flush=True)
    share, only = next((s for s in ONLY if "/" in s), None), [s for s in ONLY if "/" not in s]
    if only:
        want = [t for t in want if f"{t[0]},{t[1]}" in only]
    if share:  # 何番目/いくつに分けるか。焼き終えた区画は飛ばす
        part, parts = map(int, share.split("/"))
        want = want[part::parts]

    wall, floor, leaf, back = diffuse("wall", (0.42, 0.4, 0.37)), diffuse("floor", (0.2, 0.19, 0.17)), diffuse("leaf", (0.08, 0.1, 0.04)), backside()
    black = diffuse("black", (0, 0, 0))
    probe = diffuse("probe", (0.8, 0.8, 0.8))
    node = probe.node_tree.nodes.new("ShaderNodeTexImage")
    probe.node_tree.nodes.active = node
    image = bpy.data.images.new("probe", PIXELS * SLOTS, PIXELS, float_buffer=True)
    image.colorspace_settings.name = "Non-Color"
    node.image = image

    for number, (a, c) in enumerate(want):
        target = OUT / f"{a}_{c}.npz"
        if target.exists() and (share or not ONLY):
            continue
        rng = np.random.default_rng(1)
        x, z = (a + 0.5) * TILE, (c + 0.5) * TILE
        near = (np.abs(middle[:, 0] - x) < TILE / 2 + REACH) & (np.abs(middle[:, 2] - z) < TILE / 2 + REACH)
        shift = np.array([x, 0, z])
        town = mesh_of("town", blender(soup[near].reshape(-1, 3) - shift), wall)
        ground = mesh_of("ground", blender(land(x, z) - shift), floor)
        trees = mesh_of("trees", blender(leaves(x, z, rng) - shift), leaf)

        # 点を置く高さ。床は、高架があればその上
        axis = (np.arange(PIXELS) + 0.5) * CELL
        gx, gz = np.meshgrid(a * TILE + axis, c * TILE + axis)
        base = ground_at(gx, gz)
        i, k = np.floor((decks[:, 0] - a * TILE) / CELL).astype(int), np.floor((decks[:, 1] - c * TILE) / CELL).astype(int)
        inside = (i >= 0) & (k >= 0) & (i < PIXELS) & (k < PIXELS)
        level = base.copy()
        level[k[inside], i[inside]] = decks[inside, 2]  # 後に並ぶ線路ほど優先する
        level = np.where(level > base + 0.4, level, base)
        depsgraph = bpy.context.evaluated_depsgraph_get()
        top = np.empty_like(base)
        trees.hide_viewport = True
        depsgraph = bpy.context.evaluated_depsgraph_get()
        for n in np.ndindex(top.shape):
            hit, at, *_ = scene.ray_cast(depsgraph, (gx[n] - x, z - gz[n], 600), (0, 0, -1))
            top[n] = at.z if hit else base[n]
        trees.hide_viewport = False

        spots = [level + h for h in LAYERS] + [top + 0.35, level + LAYERS[1]]
        half = CELL * 0.4
        corners, uvs = [], []
        for slot, y in enumerate(spots):
            order = [(-1, 1), (1, 1), (1, -1), (-1, -1)]  # 上から見て反時計回り（z は南）
            order = order[::-1] if slot == SLOTS - 1 else order
            corners.append(np.stack([np.stack([gx - x + dx * half, y, gz - z + dz * half], -1) for dx, dz in order], 2))
            u, v = (np.arange(PIXELS) + slot * PIXELS) / (PIXELS * SLOTS), np.arange(PIXELS) / PIXELS
            gu, gv = np.meshgrid(u, v)
            e, f = 1 / (PIXELS * SLOTS), 1 / PIXELS
            uvs.append(np.stack([np.stack([gu + (dx + 1) / 2 * e, gv + (dz + 1) / 2 * f], -1) for dx, dz in order], 2))
        points, uv = blender(np.stack(corners)).reshape(-1, 3), np.stack(uvs).reshape(-1, 2)
        count = len(points) // 4
        mesh = bpy.data.meshes.new("probes")
        mesh.vertices.add(count * 4)
        mesh.vertices.foreach_set("co", points.astype(np.float32).ravel())
        mesh.loops.add(count * 4)
        mesh.loops.foreach_set("vertex_index", np.arange(count * 4, dtype=np.int32))
        mesh.polygons.add(count)
        mesh.polygons.foreach_set("loop_start", np.arange(count, dtype=np.int32) * 4)
        mesh.uv_layers.new(name="uv").data.foreach_set("uv", uv.astype(np.float32).ravel())
        mesh.materials.append(probe)
        mesh.update(calc_edges=True)
        probes = bpy.data.objects.new("probes", mesh)
        bpy.context.collection.objects.link(probes)
        # 点の板どうしは、光をさえぎらない
        for name in ("diffuse", "glossy", "transmission", "volume_scatter", "shadow"):
            setattr(probes, f"visible_{name}", False)
        bpy.ops.object.select_all(action="DESELECT")
        probes.select_set(True)
        bpy.context.view_layer.objects.active = probes

        def bake(passes, samples, world, sun):
            sky.inputs["Color"].default_value = (1, 1, 1, 1)
            sky.inputs["Strength"].default_value = world
            light.data.energy = sun * np.pi
            light.hide_render = not sun
            scene.cycles.samples = samples
            bpy.ops.object.bake(type="DIFFUSE", pass_filter=passes, margin=0, use_clear=True)
            flat = np.empty(PIXELS * SLOTS * PIXELS * 4, np.float32)
            image.pixels.foreach_get(flat)
            grid = flat.reshape(PIXELS, PIXELS * SLOTS, 4)[..., :3].mean(-1)
            return [grid[:, s * PIXELS : (s + 1) * PIXELS] for s in range(SLOTS)]

        open_ = bake({"DIRECT", "INDIRECT"}, 192, 1, 0)
        glow = bake({"INDIRECT"}, 192, 0, 1)
        lit = bake({"DIRECT"}, 32, 0, 1)
        for o in (town, ground):
            o.data.materials[0] = back if o is town else black
        trees.hide_render = True
        shut = bake({"DIRECT", "INDIRECT"}, 32, 0, 0)
        up = SUN[1] / np.linalg.norm(SUN)
        np.savez_compressed(target, sky=np.stack(open_[:4]), bounce=np.stack([glow[0], glow[4]]), sun=np.stack([lit[0], lit[3]]) / up, inside=np.stack([shut[0], shut[1], shut[2], shut[4]]), deck=level - base)
        for o in (town, ground, trees, probes):
            data = o.data
            bpy.data.objects.remove(o)
            bpy.data.meshes.remove(data)
        print("baked", number + 1, "/", len(want), a, c, flush=True)


if __name__ == "__main__":
    main()
