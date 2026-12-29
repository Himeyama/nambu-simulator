"""建物と高架の細かい陰影を Blender (Cycles) で計算し、512 m 四方の区画ごとに、0.5 m 間隔の値として焼き込む。

使い方: blender -b --factory-startup -P scripts/bake_near.py -- 街の形のフォルダー 出力のフォルダー [区画の番号 "a,c" ... か、同時に動かすときの分担 "0/3"]
続けて: python scripts/pack_near.py 出力のフォルダー app/near

街の形は scripts/export_town.py で書き出す。焼く区画は app/light/tiles.json と同じ。bake_town.py の値（2 m 間隔）では出ない、壁の際や柱の足元を受け持つ。

出力 a_c.npz（どれも 1024 × 1024 の 0〜255。明るいほど開けている）
  low   地面の、6 m 以内の開け方
  high  地面から 6 m の高さでの、8 m 以内の開け方
  shut  建物の中の点か（low・high）
  roof  屋上の、4 m 以内の開け方。1 m 間隔
  under 高架の裏の、6 m 以内の開け方。1 m 間隔
  sky   高架の下の、60 m 以内の開け方。1 m 間隔
  deck  高架の下か。1 m 間隔
"""

import json
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import bake_town as town  # noqa: E402

TILE, SIZE = town.TILE, 1024
HALF = SIZE // 2  # 1 m 間隔の絵の画素
REACH = 70  # 区画の外側で、さえぎる物を考える範囲 (m)
LOW, HIGH = 0.15, 6.0  # 点を置く高さ (m)
UNDER = 1.2  # 高架の床 (deck.bin) から、裏のすぐ下まで (m)
HEADROOM = 3.0  # これより低い高架は、下を持たない (m)


def quads(points, uvs, material, smooth=False):
    """4点ずつの面の並びから、焼く相手の板を作る。ほかの面への光はさえぎらない。"""
    count = len(points) // 4
    mesh = bpy.data.meshes.new("probes")
    mesh.vertices.add(count * 4)
    mesh.vertices.foreach_set("co", points.astype(np.float32).ravel())
    mesh.loops.add(count * 4)
    mesh.loops.foreach_set("vertex_index", np.arange(count * 4, dtype=np.int32))
    mesh.polygons.add(count)
    mesh.polygons.foreach_set("loop_start", np.arange(count, dtype=np.int32) * 4)
    mesh.uv_layers.new(name="uv").data.foreach_set("uv", uvs.astype(np.float32).ravel())
    mesh.materials.append(material)
    mesh.update(calc_edges=True)
    o = bpy.data.objects.new("probes", mesh)
    bpy.context.collection.objects.link(o)
    for name in ("diffuse", "glossy", "transmission", "volume_scatter", "shadow"):
        setattr(o, f"visible_{name}", False)
    return o


def sheet(height, material, down=False, mask=None):
    """n × n の升ごとに、height の高さの板を置く。height は升の角 (n+1) か、升 (n) の高さ。座標は区画の中心から。"""
    corner = mask is None
    n = len(height) - 1 if corner else len(height)
    k, i = np.mgrid[0:n, 0:n] if corner else np.nonzero(mask)
    k, i = k.ravel(), i.ravel()
    order = [(0, 1), (1, 1), (1, 0), (0, 0)]  # 上から見て反時計回り（z は南）
    order = order[::-1] if down else order
    points, uvs = [], []
    for dx, dz in order:
        x, z = (i + dx) / n, (k + dz) / n
        y = height[k + dz, i + dx] if corner else height[k, i]
        points.append(np.stack([(x - 0.5) * TILE, y, (z - 0.5) * TILE], -1))
        uvs.append(np.stack([x, z], -1))
    return quads(town.blender(np.stack(points, 1)).reshape(-1, 3), np.stack(uvs, 1).reshape(-1, 2), material)


def drop(*objects):
    for o in objects:
        data = o.data
        bpy.data.objects.remove(o)
        bpy.data.meshes.remove(data)


def main():
    scene, sky, light = town.setup()
    light.hide_render = True
    town.OUT.mkdir(parents=True, exist_ok=True)
    soup, middle = town.solids()
    decks = town.load("deck.bin").reshape(-1, 3)
    names = json.loads((Path(__file__).resolve().parent.parent / "app/light/tiles.json").read_text("utf-8"))
    want = [tuple(map(int, n.split("_"))) for n in names]
    share = next((s for s in town.ONLY if "/" in s), None)
    if share:
        part, parts = map(int, share.split("/"))
        want = want[part::parts]
    elif town.ONLY:
        want = [t for t in want if f"{t[0]},{t[1]}" in town.ONLY]

    wall, back, black = town.diffuse("wall", (0.4, 0.4, 0.4)), town.backside(), town.diffuse("black", (0, 0, 0))
    probe = town.diffuse("probe", (0.8, 0.8, 0.8))
    node = probe.node_tree.nodes.new("ShaderNodeTexImage")
    probe.node_tree.nodes.active = node
    images = {}
    for size in (SIZE, HALF):
        images[size] = bpy.data.images.new(f"probe{size}", size, size, float_buffer=True)
        images[size].colorspace_settings.name = "Non-Color"

    def bake(target, size, kind, samples, reach=1.0):
        node.image = images[size]
        scene.world.light_settings.distance = reach
        scene.cycles.samples = samples
        bpy.ops.object.select_all(action="DESELECT")
        target.select_set(True)
        bpy.context.view_layer.objects.active = target
        more = {"pass_filter": {"DIRECT", "INDIRECT"}} if kind == "DIFFUSE" else {}
        bpy.ops.object.bake(type=kind, margin=0, use_clear=True, **more)
        flat = np.empty(size * size * 4, np.float32)
        images[size].pixels.foreach_get(flat)
        return np.round(np.clip(flat.reshape(size, size, 4)[..., 0], 0, 1) * 255).astype(np.uint8)

    for number, (a, c) in enumerate(want):
        target = town.OUT / f"{a}_{c}.npz"
        if target.exists() and (share or not town.ONLY):
            continue
        x, z = (a + 0.5) * TILE, (c + 0.5) * TILE
        near = (np.abs(middle[:, 0] - x) < TILE / 2 + REACH) & (np.abs(middle[:, 2] - z) < TILE / 2 + REACH)
        shift = np.array([x, 0, z])
        solid = town.mesh_of("town", town.blender(soup[near].reshape(-1, 3) - shift), wall)
        ground = town.mesh_of("ground", town.blender(town.land(x, z) - shift), wall)

        axis = np.linspace(0, TILE, 257)
        gx, gz = np.meshgrid(a * TILE + axis, c * TILE + axis)
        base = town.ground_at(gx, gz)
        floor = sheet(base + LOW, probe)
        air = sheet(base + HIGH, probe)
        out = {"low": bake(floor, SIZE, "AO", 128, 6), "high": bake(air, SIZE, "AO", 96, 8)}

        # 屋上と高架は、1 m の升ごとに置く
        axis = np.arange(HALF) + 0.5
        gx, gz = np.meshgrid(a * TILE + axis, c * TILE + axis)
        base = town.ground_at(gx, gz)
        i, k = np.floor(decks[:, 0] - a * TILE).astype(int), np.floor(decks[:, 1] - c * TILE).astype(int)
        inside = (i >= 0) & (k >= 0) & (i < HALF) & (k < HALF)
        level = np.full_like(base, -1e3)
        level[k[inside], i[inside]] = decks[inside, 2]  # 後に並ぶ線路ほど優先する
        for _ in range(2):  # 点の間の、抜けた升を埋める
            wide = np.pad(level, 1, constant_values=-1e3)
            beside = np.max([wide[1:-1, :-2], wide[1:-1, 2:], wide[:-2, 1:-1], wide[2:, 1:-1]], 0)
            level = np.where(level > -999, level, beside)
        deck = level > base + HEADROOM

        for o, m in ((solid, back), (ground, black)):
            o.data.materials[0] = m
        sky.inputs["Strength"].default_value = 0
        shut = [bake(o, SIZE, "DIFFUSE", 16) > 90 for o in (floor, air)]
        for o in (solid, ground):
            o.data.materials[0] = wall

        top, house = np.zeros_like(base), shut[0].reshape(HALF, 2, HALF, 2).any((1, 3)) & ~deck
        depsgraph = bpy.context.evaluated_depsgraph_get()
        for o in (floor, air):
            o.hide_viewport = True
        depsgraph.update()
        for n in zip(*np.nonzero(house), strict=True):
            hit, at, *_ = scene.ray_cast(depsgraph, (gx[n] - x, z - gz[n], 600), (0, 0, -1))
            top[n] = at.z + 0.08 if hit else base[n]
        blank = np.full((HALF, HALF), 255, np.uint8)
        extra = []
        for name, on, y, down, reach in (("roof", house, top, False, 4), ("under", deck, level - UNDER, True, 6), ("sky", deck, base + 1.5, False, 60)):
            out[name] = blank
            if on.any():
                extra.append(sheet(y, probe, down, on))
                out[name] = bake(extra[-1], HALF, "AO", 128, reach)
        np.savez_compressed(target, **out, shut=np.stack(shut), house=house, deck=deck)
        drop(solid, ground, floor, air, *extra)
        print("baked", number + 1, "/", len(want), a, c, flush=True)


main()
