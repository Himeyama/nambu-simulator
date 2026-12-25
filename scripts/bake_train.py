"""車両のすき間の暗さと汚れを Blender (Cycles) で計算し、側面と屋根から見た1枚の絵に焼き込む。

使い方: blender -b --factory-startup -P scripts/bake_train.py -- e233-nambu-6cars.glb app/textures

train.jpg (2048 × 2048)。上半分が運転台の付く車両、下半分が中間車。どちらも上から、
+x の側面・-x の側面（高さ 0〜4.1 m、各 410 画素）、屋根（横 -1.6〜1.6 m、204 画素）。横は前後 -10.24〜10.24 m。
赤 = すき間の暗さ（1 で開けた所）、緑 = 汚れ（1 で汚れた所）、青 = 磨きのむら（中間が 0.5）
"""

import sys
from pathlib import Path

import bpy
import numpy as np

MODEL, OUT = (Path(p).resolve() for p in sys.argv[sys.argv.index("--") + 1 :][:2])
WIDE, SIDE, TOP = 2048, 410, 204
LONG, HIGH, BROAD = 20.48, 4.1, 1.6
SAMPLES = 256
INNER = {"interior", "cab", "lamp"}  # 外からは見えない材質


def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=str(MODEL))
    scene.render.engine = "CYCLES"
    scene.cycles.samples = SAMPLES
    preferences = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "HIP", "CUDA", "METAL", "ONEAPI"):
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
    scene.world = bpy.data.worlds.new("sky")
    scene.world.light_settings.distance = 1.6
    return scene


def join():
    """外から見える面を1つの物体にまとめ、線路の面を足す。"""
    bpy.ops.object.select_all(action="DESELECT")
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    for o in meshes:
        o.select_set(True)
        o.data = o.data.copy()
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    body = bpy.context.object
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    inner = {i for i, slot in enumerate(body.material_slots) if slot.material.name.split(".")[0] in INNER}
    import bmesh

    shape = bmesh.new()
    shape.from_mesh(body.data)
    bmesh.ops.delete(shape, geom=[f for f in shape.faces if f.material_index in inner], context="FACES")
    shape.to_mesh(body.data)
    shape.free()
    plain = bpy.data.materials.new("plain")  # 透ける窓も、ふさがった面として扱う
    body.data.materials.clear()
    body.data.materials.append(plain)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, -0.15))
    bed = bpy.context.object
    bed.scale = (12, 160, 1)
    return body


def view(scene, body, middle, axes, size):
    """axes = [中心, 絵の横の向き, 縦（上）の向き, 外向き]。middle は車両の中心の前後の位置。"""
    center, across, up, out = (np.array(v, float) for v in axes)
    wide, high = size
    center = center + (0, middle, 0)
    points = [center - across * LONG / 2 - up * 0, center + across * LONG / 2, center + across * LONG / 2 + up, center - across * LONG / 2 + up]
    if np.dot(np.cross(across, up), out) < 0:
        order, uv = [3, 2, 1, 0], [(0, 1), (1, 1), (1, 0), (0, 0)]
    else:
        order, uv = [0, 1, 2, 3], [(0, 0), (1, 0), (1, 1), (0, 1)]
    mesh = bpy.data.meshes.new("target")
    mesh.from_pydata([tuple(points[i]) for i in order], [], [(0, 1, 2, 3)])
    mesh.uv_layers.new(name="uv").data.foreach_set("uv", np.array(uv, np.float32).ravel())
    target = bpy.data.objects.new("target", mesh)
    bpy.context.collection.objects.link(target)
    m = bpy.data.materials.new("target")
    m.use_nodes = True
    mesh.materials.append(m)
    node = m.node_tree.nodes.new("ShaderNodeTexImage")
    m.node_tree.nodes.active = node
    image = bpy.data.images.new("target", wide, high, float_buffer=True)
    image.colorspace_settings.name = "Non-Color"
    node.image = image
    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    target.select_set(True)
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.bake(type="AO", use_selected_to_active=True, cage_extrusion=0.6, max_ray_distance=2.6, margin=0)
    flat = np.empty(wide * high * 4, np.float32)
    image.pixels.foreach_get(flat)
    bpy.data.objects.remove(target)
    return flat.reshape(high, wide, 4)[..., 0]  # 0 行目が下


def cloud(shape, cells, rng):
    """つながりの滑らかなむら。0〜1。"""
    out, weight = np.zeros(shape), 0
    for k in range(4):
        rows, cols = (max(2, int(c * 2**k)) + 1 for c in cells)
        grid = rng.random((rows, cols))
        v, u = np.linspace(0, rows - 1.001, shape[0]), np.linspace(0, cols - 1.001, shape[1])
        i, j = v.astype(int), u.astype(int)
        s, t = (v - i)[:, None], (u - j)[None]
        s, t = s * s * (3 - 2 * s), t * t * (3 - 2 * t)
        g = lambda a, b: grid[np.ix_(i + a, j + b)]  # noqa: E731
        out += ((g(0, 0) * (1 - s) + g(1, 0) * s) * (1 - t) + (g(0, 1) * (1 - s) + g(1, 1) * s) * t) / 2**k
        weight += 1 / 2**k
    return out / weight


def side_grime(shade, rng):
    """くぼみに溜まった汚れが、雨で下へ流れた跡。裾ほど、巻き上げた砂や鉄粉で汚れる。"""
    rows, cols = shade.shape
    height = (np.arange(rows) + 0.5) / rows * HIGH
    kernel = np.ones(9) / 9
    soft = np.apply_along_axis(lambda r: np.convolve(r, kernel, "same"), 0, shade)
    crease = np.clip((soft - shade) * 4, 0, 1)
    strength = 0.25 + 1.3 * cloud((1, cols), (1, 260), rng)[0] ** 3
    run, flow = np.zeros(cols), np.zeros_like(shade)
    for r in range(rows - 1, -1, -1):  # 上から下へ
        run = np.maximum(run * 0.985, crease[r])
        flow[r] = run * strength
    skirt = np.clip((1.75 - height) / 1.1, 0, 1)[:, None] ** 1.5
    return np.clip(0.55 * flow + skirt * (0.35 + 0.5 * cloud(shade.shape, (5, 60), rng)) + 0.12 * cloud(shade.shape, (6, 30), rng), 0, 1)


def main():
    scene, rng = setup(), np.random.default_rng(3)
    body, sheets = join(), []
    # glTF の (x, y, z) は、Blender では (x, -z, y)。絵の横は、どの面も glTF の +z が右
    for middle in (-50, 10):  # 1号車（運転台つき）と4号車
        rows = []
        for s in (1, -1):
            shade = view(scene, body, middle, [(s * 1.5, 0, 0), (0, -1, 0), (0, 0, HIGH), (s, 0, 0)], (WIDE, SIDE))
            shade = np.where(shade <= 0.001, 0.25, shade)
            rows.append(np.stack([shade, side_grime(shade, rng), cloud(shade.shape, (8, 34), rng)], -1)[::-1])
        roof = view(scene, body, middle, [(-BROAD, 0, 4.4), (0, -1, 0), (2 * BROAD, 0, 0), (0, 0, 1)], (WIDE, TOP))
        roof = np.where(roof <= 0.001, 0.25, roof)
        rows.append(np.stack([roof, np.clip(0.75 * cloud(roof.shape, (6, 50), rng) + (1 - roof) * 0.5, 0, 1), cloud(roof.shape, (8, 34), rng)], -1)[::-1])
        sheets.append(np.concatenate(rows))
        print("baked car", middle, flush=True)
    sheet = np.concatenate(sheets)
    image = bpy.data.images.new("train", WIDE, WIDE)
    image.colorspace_settings.name = "Non-Color"
    image.pixels.foreach_set(np.concatenate([sheet[::-1], np.ones((*sheet.shape[:2], 1))], -1).astype(np.float32).ravel())
    image.file_format = "JPEG"
    image.save(filepath=str(OUT / "train.jpg"), quality=88)


main()
