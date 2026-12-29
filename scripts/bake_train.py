"""車両のすき間の暗さと汚れを Blender (Cycles) で計算し、側面・屋根・正面から見た1枚の絵に焼き込む。

使い方: blender -b --factory-startup -P scripts/bake_train.py -- e233-nambu-6cars.glb app/textures
3つ目に e235・odakyu・keikyu・n700s・green を付けると、その車両の絵を train-e235.jpg のような名前で書く。green は東海道線のグリーン車で、scripts/export_scooter.py が書き出す green.bin を渡す。

train.jpg (2048 × 2688)。上から、運転台の付く車両 (1024 画素)、中間車 (1024 画素)、正面 (410 画素。横 -1.8〜1.8 m を左の 360 画素に)、パンタグラフのある車両の屋根 (204 画素)。
車両は、上から +x の側面・-x の側面（高さ 0〜4.1 m、各 410 画素）、屋根（横 -BROAD〜BROAD m、204 画素）。横は前後 -LONG/2〜LONG/2 m。
赤 = すき間の暗さ（1 で開けた所）、緑 = 汚れ（1 で汚れた所）、青 = 磨きのむら（中間が 0.5）
"""

import json
import sys
from pathlib import Path

import bpy
import numpy as np

MODEL, OUT = (Path(p).resolve() for p in sys.argv[sys.argv.index("--") + 1 :][:2])
NAME = "-".join(["train", *sys.argv[sys.argv.index("--") + 3 :]])
WIDE, SIDE, TOP, FRONT, TALL = 2048, 410, 204, 360, 2688
BULLET, GREEN = NAME.endswith("n700s"), NAME.endswith("green")
LONG, HIGH, BROAD = 30.72 if BULLET else 20.48, 4.1, 1.8 if BULLET else 1.6  # app/bake.js の SPAN とそろえる
SAMPLES = 256
INNER = {"interior", "cab", "lamp"}  # 外からは見えない材質


def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    if GREEN:
        data = MODEL.read_bytes()
        head = int.from_bytes(data[:4], "little")
        part = json.loads(data[4 : 4 + head])[0]
        points = np.frombuffer(data, "<f4", part["points"] * 3, 4 + head).reshape(-1, 3)[:, [0, 2, 1]] * (1, -1, 1)
        mesh = bpy.data.meshes.new("Car1")
        mesh.from_pydata(points.tolist(), [], np.arange(len(points)).reshape(-1, 3).tolist())
        mesh.materials.append(bpy.data.materials.new("green"))
        bpy.context.collection.objects.link(bpy.data.objects.new("Car1", mesh))
    else:
        bpy.ops.import_scene.gltf(filepath=str(MODEL))
    if BULLET:  # 4両とも原点にあるので、つないで並べる。最後尾は後ろ向き
        for name, at in (("Car1", 37.5), ("Car2", 12.5), ("Car3", -12.5), ("Car6", -37.5)):
            bpy.data.objects[name].location.y = -at
        bpy.data.objects["Car6"].rotation_mode = "XYZ"
        bpy.data.objects["Car6"].rotation_euler.z += np.pi
        bpy.context.view_layer.update()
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


def view(scene, body, middle, axes, size, long=LONG, reach=2.6):
    """axes = [中心, 絵の横の向き, 縦（上）の向き, 外向き]。middle は車両の中心の前後の位置。"""
    center, across, up, out = (np.array(v, float) for v in axes)
    wide, high = size
    center = center + (0, middle, 0)
    points = [center - across * long / 2, center + across * long / 2, center + across * long / 2 + up, center - across * long / 2 + up]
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
    bpy.ops.object.bake(type="AO", use_selected_to_active=True, cage_extrusion=0.6, max_ray_distance=reach, margin=0)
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
    names = ("Car1",) if GREEN else ("Car1", "Car3", "Car2")  # 運転台つき・中間車・パンタグラフのある車両
    middles = [bpy.data.objects[name].matrix_world.translation.y for name in names]  # まとめる前に測る
    lead = [o for o in bpy.data.objects if o.type == "MESH" and (o.name == "Car1" or o.parent and o.parent.name == "Car1")]
    nose = min((o.matrix_world @ v.co).y for o in lead for v in o.data.vertices)
    body = join()

    # glTF の (x, y, z) は、Blender では (x, -z, y)。絵の横は、どの側面も glTF の +z が右
    def roof(middle):
        shade = view(scene, body, middle, [(-BROAD, 0, 4.4), (0, -1, 0), (2 * BROAD, 0, 0), (0, 0, 1)], (WIDE, TOP), reach=5 if BULLET else 2.6)
        shade = np.where(shade <= 0.001, 0.25, shade)
        return np.stack([shade, np.clip(0.75 * cloud(shade.shape, (6, 50), rng) + (1 - shade) * 0.5, 0, 1), cloud(shade.shape, (8, 34), rng)], -1)[::-1]

    rows = []
    for middle in middles[:2]:
        for s in (1, -1):
            shade = view(scene, body, middle, [(s * 1.5, 0, 0), (0, -1, 0), (0, 0, HIGH), (s, 0, 0)], (WIDE, SIDE))
            shade = np.where(shade <= 0.001, 0.25, shade)
            rows.append(np.stack([shade, side_grime(shade, rng), cloud(shade.shape, (8, 34), rng)], -1)[::-1])
        rows.append(roof(middle))
        print("baked car", middle, flush=True)
    if GREEN:
        rows += rows[:3]
    front = np.full((SIDE, WIDE, 3), (0.9, 0.2, 0.5))
    if not GREEN:
        shade = view(scene, body, 0, [(0, nose + 0.3, 0), (1, 0, 0), (0, 0, HIGH), (0, -1, 0)], (FRONT, SIDE), 3.6, 13 if BULLET else 2.6)
        shade = np.where(shade <= 0.001, 0.6, shade)
        front[:, :FRONT] = np.stack([shade, np.clip(0.25 * cloud(shade.shape, (6, 6), rng) + (1 - shade) * 0.4, 0, 1), cloud(shade.shape, (8, 8), rng)], -1)[::-1]
    rows += [front, rows[2] if GREEN else roof(middles[2])]
    sheets = [*rows, np.full((TALL - sum(map(len, rows)), WIDE, 3), 0.5)]
    sheet = np.concatenate(sheets)
    image = bpy.data.images.new("train", WIDE, TALL)
    image.colorspace_settings.name = "Non-Color"
    image.pixels.foreach_set(np.concatenate([sheet[::-1], np.ones((*sheet.shape[:2], 1))], -1).astype(np.float32).ravel())
    image.file_format = "JPEG"
    image.save(filepath=str(OUT / f"{NAME}.jpg"), quality=88)


main()
