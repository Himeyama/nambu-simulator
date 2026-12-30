"""店の中 (app/rooms.js) の明るさを Blender (Cycles) で計算し、頂点ごとに焼く。

使い方: blender -b --factory-startup -P scripts/bake_rooms.py -- 書き出しのフォルダー app/data/rooms [部屋の名前 ...]
書き出しのフォルダーは scripts/export_rooms.py の出力。部屋の名前を付けると、その部屋だけを焼く。
天井の灯りや光る看板の光と、壁・床・商品どうしの照り返しを、白い面が受ける明るさ (RGB) で持つ。窓からは空の光が入る。
値は sqrt(明るさ / 4) の 8 bit。app/rooms.js の BRIGHT とそろえる。
"""

import sys
from pathlib import Path

import bpy
import numpy as np

SOURCE, OUT, *ONLY = sys.argv[sys.argv.index("--") + 1 :]
SAMPLES, BRIGHT, SKY = 384, 4.0, 0.9


def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = SAMPLES
    scene.cycles.max_bounces = scene.cycles.diffuse_bounces = 5
    scene.cycles.sample_clamp_indirect = 6
    preferences = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("CUDA", "HIP", "METAL", "ONEAPI"):
        try:
            preferences.compute_device_type = kind
        except TypeError:
            continue
        preferences.get_devices()
        if any(d.type == kind for d in preferences.devices):
            for d in preferences.devices:
                d.use = d.type == kind
            scene.cycles.device = "GPU"
            break
    world = scene.world = bpy.data.worlds.new("sky")
    world.use_nodes = True
    back = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    back.inputs["Color"].default_value = (0.86, 0.93, 1, 1)
    back.inputs["Strength"].default_value = SKY
    return scene


def paint():
    """頂点の色で塗り、glow の分だけ光る材質。"""
    m = bpy.data.materials.new("room")
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    nodes.clear()
    out, add, diffuse, light = (nodes.new(f"ShaderNode{n}") for n in ("OutputMaterial", "AddShader", "BsdfDiffuse", "Emission"))
    tint, glow = nodes.new("ShaderNodeAttribute"), nodes.new("ShaderNodeAttribute")
    tint.attribute_name, glow.attribute_name = "tint", "glow"
    links.new(tint.outputs["Color"], diffuse.inputs["Color"])
    links.new(tint.outputs["Color"], light.inputs["Color"])
    links.new(glow.outputs["Fac"], light.inputs["Strength"])
    links.new(diffuse.outputs[0], add.inputs[0])
    links.new(light.outputs[0], add.inputs[1])
    links.new(add.outputs[0], out.inputs["Surface"])
    return m


def bake(path):
    raw = path.read_bytes()
    n, corners = np.frombuffer(raw, "<u4", 2)
    n, corners = int(n), int(corners)
    points = np.frombuffer(raw, "<f4", n * 3, 8).reshape(-1, 3)
    tint = np.frombuffer(raw, "<f4", n * 3, 8 + n * 12).reshape(-1, 3)
    glow = np.frombuffer(raw, "<f4", n, 8 + n * 24)
    faces = np.frombuffer(raw, "<u4", corners, 8 + n * 28).astype(np.int32)
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    mesh = bpy.data.meshes.new("room")
    mesh.vertices.add(n)
    mesh.vertices.foreach_set("co", np.stack([points[:, 0], -points[:, 2], points[:, 1]], -1).ravel())
    mesh.loops.add(corners)
    mesh.loops.foreach_set("vertex_index", faces)
    mesh.polygons.add(corners // 3)
    mesh.polygons.foreach_set("loop_start", np.arange(corners // 3) * 3)
    mesh.update(calc_edges=True)
    mesh.attributes.new("tint", "FLOAT_COLOR", "POINT").data.foreach_set("color", np.column_stack([tint, np.ones(n)]).astype(np.float32).ravel())
    mesh.attributes.new("glow", "FLOAT", "POINT").data.foreach_set("value", glow.astype(np.float32))
    room = bpy.data.objects.new("room", mesh)
    bpy.context.collection.objects.link(room)
    mesh.materials.append(paint())
    # 部屋の外を黒い箱で囲う。無いと、壁の裏に当たる空の光を拾う。窓の側だけを開ける
    (x0, _, z0), (x1, y1, z1) = points.min(0) - 0.05, points.max(0) + 0.05
    y0, z1 = -0.05, 0.13
    corners8 = [(x, -z, y) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    hood = bpy.data.meshes.new("hood")
    hood.from_pydata(corners8, [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4)])
    black = bpy.data.materials.new("black")
    black.use_nodes = True
    next(n for n in black.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].default_value = (0, 0, 0, 1)
    hood.materials.append(black)
    bpy.context.collection.objects.link(bpy.data.objects.new("hood", hood))
    bpy.ops.object.select_all(action="DESELECT")
    room.select_set(True)
    bpy.context.view_layer.objects.active = room
    best = np.zeros((n, 3), np.float32)
    for _ in range(2):  # 面の表裏がそろっていないので、両側で測って明るい方を採る
        layer = mesh.color_attributes.new("lit", "FLOAT_COLOR", "POINT")
        mesh.color_attributes.active_color = layer
        bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, target="VERTEX_COLORS")
        flat = np.empty(n * 4, np.float32)
        mesh.color_attributes["lit"].data.foreach_get("color", flat)
        best = np.maximum(best, flat.reshape(-1, 4)[:, :3])
        mesh.color_attributes.remove(mesh.color_attributes["lit"])
        mesh.flip_normals()
    best = np.where(glow[:, None] > 0, np.minimum(best * (glow[:, None] < 1.2), 1.0) * 0.6 + glow[:, None], best)  # 光る面は、光の強さをそのまま見せる
    (Path(OUT) / path.name).write_bytes((np.sqrt(np.clip(best / BRIGHT, 0, 1)) * 255).round().astype("u1").tobytes())
    dull = best[glow == 0]
    print("部屋", path.stem, n, "点 平均", dull.mean(0).round(3), "10%", np.percentile(dull, 10).round(3), "90%", np.percentile(dull, 90).round(3), flush=True)


setup()
Path(OUT).mkdir(parents=True, exist_ok=True)
for file in sorted(Path(SOURCE).glob("*.bin")):
    if not ONLY or file.stem in ONLY:
        bake(file)
