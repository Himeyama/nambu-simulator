"""車内の明るさを Blender (Cycles) で計算し、点と向きごとの値として1枚の絵に焼き込む。

使い方: blender -b --factory-startup -P scripts/bake_cabin.py -- e233-nambu-6cars.glb app/textures

3つ目に e235・odakyu・keikyu・green・n700s を付けると、その車両の絵を cabin-e235.webp のような名前で書く。
green（東海道線のグリーン車）と n700s は、外側のファイルの隣にある、車内だけのファイル（-cabin.glb）も読む。green は、運転台つきの車両の代わりに4号車、中間車の代わりに5号車を焼く。
範囲と点の数は、app/bake.js の CABIN・CABINS とそろえる。

cabin.webp（灰色。値は明るさの平方根）。車両の座標（x = 横、y = 高さ、z = 前後）で BOX の中を NX × NY × NZ の点に分け、
点ごとに +x -x +y -y +z -z を向いた面の明るさを持つ。横に4つ並ぶ列は、運転台つきの車両の灯り・窓の明るさ、中間車の灯り・窓の明るさ。
列の中は、横が z、縦が x で、それを y、向きの順に積む。app/bake.js の cabinLight が読む。
灯り = 天井の灯りが、照り返しも含めて当たる量。窓 = 窓から入る空の明るさ（外では 1）。
"""

import sys
from pathlib import Path

import bpy
import numpy as np

MODEL, OUT = (Path(p).resolve() for p in sys.argv[sys.argv.index("--") + 1 :][:2])
NAME = "-".join(["cabin", *sys.argv[sys.argv.index("--") + 3 :]])
WALL, END, CAB = (1.32, 8.6, 6.95) if "keikyu" in NAME else (1.29 if "odakyu" in NAME else 1.38, 9.6, 7.45)  # 車内の横・車端・運転台との仕切りの位置 (m)
NX, NY, NZ = 32, 24, 208
LOW, HIGH = np.array([-1.5, 1.08, -9.8]), np.array([1.5, 3.24, 9.8])  # BOX
PAIR, LAMP, BOTTOM, TOP = ("Car_Lead", "Car_Middle"), 2.9, 1.13, 3.15  # 焼く2両、天井の灯りを探す高さ、使える点の下と上の端
APART = "green" in NAME or "n700s" in NAME  # 車内が別のファイルか
if "green" in NAME:
    NY, LOW[1], HIGH[1] = 48, 0.2, 4.04
    PAIR, LAMP, BOTTOM, TOP, WALL, CAB = ("Car4", "Car5"), 1.95, 0.32, 3.95, 1.4, 9.6
elif "n700s" in NAME:
    NZ, LOW, HIGH = 256, np.array([-1.7, 1.08, -12.5]), np.array([1.7, 3.48, 12.5])
    PAIR, LAMP, TOP, WALL, END, CAB = ("Car1", "Car3"), 3.05, 3.3, 1.6, 10.5, 4.25
SAMPLES = 1024
CLEAR = {"window", "clear_glass", "front_glass", "display", "lamp", "n700_pane", "cabin_screen"}  # 光を通す所
FACES = np.array([(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)], float)
WIDE, TALL = NZ * 6, NX * NY  # 焼く絵の大きさ


def blender(p):
    return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)


def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=str(MODEL))
    if APART:
        bpy.ops.import_scene.gltf(filepath=str(MODEL.with_name(f"{MODEL.stem}-cabin.glb")))
    scene.render.engine = "CYCLES"
    scene.cycles.samples = SAMPLES
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = scene.cycles.diffuse_bounces = 6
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
    world = scene.world = bpy.data.worlds.new("sky")
    world.use_nodes = True
    nodes, links = world.node_tree.nodes, world.node_tree.links  # 空は 1、地面のほうは 0.3
    at, split, step = nodes.new("ShaderNodeTexCoord"), nodes.new("ShaderNodeSeparateXYZ"), nodes.new("ShaderNodeMapRange")
    step.inputs["From Min"].default_value, step.inputs["From Max"].default_value = -0.05, 0.05
    step.inputs["To Min"].default_value, step.inputs["To Max"].default_value = 0.3, 1
    links.new(at.outputs["Generated"], split.inputs[0])
    links.new(split.outputs["Z"], step.inputs["Value"])
    links.new(step.outputs[0], nodes["Background"].inputs["Color"])
    return scene, nodes["Background"]


def material(name, kind):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    face = nodes.new({"clear": "ShaderNodeBsdfTransparent", "back": "ShaderNodeEmission", "glow": "ShaderNodeEmission"}.get(kind, "ShaderNodeBsdfDiffuse"))
    links.new(face.outputs[0], out.inputs["Surface"])
    if kind == "back":  # 裏だけが光る。壁の中や車体の外の点を見分ける
        links.new(nodes.new("ShaderNodeNewGeometry").outputs["Backfacing"], face.inputs["Strength"])
    if kind == "paint":
        color = nodes.new("ShaderNodeVertexColor")
        links.new(color.outputs["Color"], face.inputs["Color"])
    if kind == "gray":
        face.inputs["Color"].default_value = (0.5, 0.5, 0.5, 1)
    if kind == "black":
        face.inputs["Color"].default_value = (0, 0, 0, 1)
    return m


def cars():
    """[(名前, 物体の並び)]。運転台つきと中間車を、原点に置く。"""
    if APART:  # 外側と車内を、1つの物体にまとめる
        out = []
        for name in PAIR:
            pair = [o for o in bpy.context.scene.objects if o.type == "MESH" and o.name.split(".")[0] == name]
            assert len(pair) == 2, name
            body = next(o for o in pair if not o.data.color_attributes)
            body.data.color_attributes.new(pair[1 - pair.index(body)].data.color_attributes[0].name, "FLOAT_COLOR", "CORNER")
            bpy.ops.object.select_all(action="DESELECT")
            for o in pair:
                o.parent = None
                o.matrix_world = __import__("mathutils").Matrix()
                o.select_set(True)
            bpy.context.view_layer.objects.active = body
            bpy.ops.object.join()
            out.append((name, body))
        for o in list(bpy.context.scene.objects):
            if o not in [x for _, x in out]:
                bpy.data.objects.remove(o)
        return out
    found = {}
    for o in bpy.context.scene.objects:
        if o.type != "MESH":
            continue
        for name in ("Car_Lead", "Car_Middle"):
            if o.data.name.split(".")[0] == name and name not in found:
                found[name] = o
    assert len(found) == 2, [o.data.name for o in bpy.context.scene.objects if o.type == "MESH"]
    out = []
    for name in ("Car_Lead", "Car_Middle"):
        o = found[name].copy()
        o.data = found[name].data.copy()
        o.parent = None
        o.matrix_world = __import__("mathutils").Matrix()
        bpy.context.collection.objects.link(o)
        out.append((name, o))
    for o in list(bpy.context.scene.objects):
        if o not in [x for _, x in out]:
            bpy.data.objects.remove(o)
    return out


def lights(o):
    """天井の灯り。下を向いた天井の面のうち、いちばん白い所を光らせる。"""
    mesh = o.data
    inner = next(i for i, s in enumerate(o.material_slots) if s.material.name.split(".")[0] == "interior")
    colors = mesh.color_attributes[0]
    found = []
    for p in mesh.polygons:
        if p.material_index != inner or p.normal.z > -0.7 or p.center.z < LAMP:
            continue
        i = p.loop_indices[0] if colors.domain == "CORNER" else p.vertices[0]
        c = colors.data[i].color
        found.append((min(c[:3]), p.index, p.area))
    top = max(c for c, *_ in found)
    chosen = [i for c, i, _ in found if c > top - 0.02]
    middles = np.array([mesh.polygons[i].center for i in chosen])
    print(o.name, "ceiling", len(found), "lamps", len(chosen), "area", round(sum(a for c, i, a in found if c > top - 0.02), 2), "white", round(top, 3), "x", middles[:, 0].min().round(2), middles[:, 0].max().round(2), "z", middles[:, 2].min().round(2), middles[:, 2].max().round(2), flush=True)
    return inner, chosen


def probes():
    """点ごとに6枚の小さい四角。1枚が絵の1画素に当たる。"""
    axis = [LOW[k] + (np.arange(n) + 0.5) / n * (HIGH[k] - LOW[k]) for k, n in enumerate((NX, NY, NZ))]
    gy, gx, gd, gz = np.meshgrid(axis[1], axis[0], np.arange(6), axis[2], indexing="ij")
    center, n = np.stack([gx, gy, gz], -1).reshape(-1, 3), FACES[gd.ravel()]
    a = np.where(np.abs(n[:, :1]) > 0.5, [[0.0, 1, 0]], [[1.0, 0, 0]])
    c = np.cross(n, a)
    size = 0.004
    points = np.stack([center - a * size - c * size, center + a * size - c * size, center + a * size + c * size, center - a * size + c * size], 1)
    count = len(center)
    mesh = bpy.data.meshes.new("probes")
    mesh.vertices.add(count * 4)
    mesh.vertices.foreach_set("co", blender(points).astype(np.float32).ravel())
    mesh.loops.add(count * 4)
    mesh.loops.foreach_set("vertex_index", np.arange(count * 4, dtype=np.int32))
    mesh.polygons.add(count)
    mesh.polygons.foreach_set("loop_start", np.arange(count, dtype=np.int32) * 4)
    mesh.update(calc_edges=True)
    row, col = np.divmod(np.arange(count), WIDE)
    uv = np.stack([np.stack([(col + u) / WIDE, (row + v) / TALL], -1) for u, v in ((0, 0), (1, 0), (1, 1), (0, 1))], 1)
    mesh.uv_layers.new(name="uv").data.foreach_set("uv", uv.astype(np.float32).ravel())
    o = bpy.data.objects.new("probes", mesh)
    bpy.context.collection.objects.link(o)
    for ray in ("diffuse", "glossy", "transmission", "shadow", "volume_scatter"):  # 点どうしは影にならない
        setattr(o, f"visible_{ray}", False)
    return o


def main():
    scene, sky = setup()
    names = {k: material(k, k) for k in ("clear", "back", "glow", "paint", "gray", "black")}
    probe = material("probe", "gray")
    node = probe.node_tree.nodes.new("ShaderNodeTexImage")
    probe.node_tree.nodes.active = node
    image = node.image = bpy.data.images.new("probe", WIDE, TALL, float_buffer=True)
    image.colorspace_settings.name = "Non-Color"
    trains = cars()  # ほかの物を片付けてから、点を置く
    points = probes()
    points.data.materials.append(probe)

    def bake(kind):
        bpy.ops.object.select_all(action="DESELECT")
        points.select_set(True)
        bpy.context.view_layer.objects.active = points
        if kind == "EMIT":
            bpy.ops.object.bake(type="EMIT", margin=0)
        else:
            bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, margin=0)
        flat = np.empty(WIDE * TALL * 4, np.float32)
        image.pixels.foreach_get(flat)
        return flat.reshape(NY, NX, 6, NZ, 4)[..., :3].mean(-1).transpose(2, 0, 1, 3)  # 向き、y、x、z

    columns = []
    axis = [LOW[k] + (np.arange(n) + 0.5) / n * (HIGH[k] - LOW[k]) for k, n in enumerate((NX, NY, NZ))]
    gy, gx, gz = np.meshgrid(axis[1], axis[0], axis[2], indexing="ij")
    for name, car in trains:
        for _, other in trains:
            other.hide_render = other is not car
        old = [s.material.name.split(".")[0] for s in car.material_slots]
        inner, chosen = lights(car)
        plain = [names["clear"] if n in CLEAR else names["paint"] if i == inner else names["gray"] for i, n in enumerate(old)]
        car.data.materials.append(names["glow"])
        lamp = len(old)
        for i in chosen:
            car.data.polygons[i].material_index = lamp
        glow = names["glow"].node_tree.nodes["Emission"].inputs["Strength"]

        def dress(list_, last):
            for i, m in enumerate([*list_, last]):
                car.material_slots[i].material = m

        dress(plain, names["glow"])
        glow.default_value, sky.inputs["Strength"].default_value = 1, 0
        lit = bake("DIFFUSE")
        glow.default_value, sky.inputs["Strength"].default_value = 0, 1
        seen = bake("DIFFUSE")
        # 内装の裏側ばかりが見える点は、座席などの中。車体の外の点と合わせて、まわりの使える点の値で埋める
        dress([names["back"] if i == inner else names["clear"] for i in range(len(old))], names["back"])
        sky.inputs["Strength"].default_value = 0
        hidden = bake("DIFFUSE").mean(0) > 0.45
        hidden |= (np.abs(gx) > WALL) | (gy < BOTTOM) | (gy > TOP) | (gz < -END) | (gz > (CAB if name == PAIR[0] else END))
        print(name, "hidden", round(float(hidden.mean()), 3), "lit", np.percentile(lit[:, ~hidden], [1, 50, 99]).round(3), "sky", np.percentile(seen[:, ~hidden], [1, 50, 99]).round(3), flush=True)
        good = np.broadcast_to(~hidden, lit.shape)
        for value in (lit, seen):
            v, w = np.where(good, value, 0), good.astype(float)
            for _ in range(10):
                sums, weights = np.zeros_like(v), np.zeros_like(w)
                for axis in (1, 2, 3):
                    for step in (1, -1):
                        a, b = np.roll(v, step, axis), np.roll(w, step, axis)
                        edge = [slice(None)] * 4
                        edge[axis] = 0 if step > 0 else -1
                        a[tuple(edge)] = b[tuple(edge)] = 0
                        sums += a * b
                        weights += b
                fill = (w == 0) & (weights > 0)
                v = np.where(fill, sums / np.maximum(weights, 1), v)
                w = np.where(fill, 1, w)
            # 残った粒を、前後に少しならす
            taps = np.exp(-0.5 * (np.arange(-3, 4) / 1.3) ** 2)
            wide = np.pad(v, ((0, 0), (0, 0), (0, 0), (3, 3)), "edge")
            columns.append(sum(t * wide[..., k : k + NZ] for k, t in enumerate(taps / taps.sum())))
    # 灯りは、ひざの高さより上の、上を向いた面の平均を 1 にそろえる
    level = np.mean([columns[k][2, 8:14, 12:20].mean() for k in (0, 2)])
    print("level", level)
    for k in (0, 2):
        columns[k] = columns[k] / level / 2  # 2 まで表せるようにする
    sheet = np.concatenate([np.sqrt(np.clip(c, 0, 1)).reshape(6 * NY * NX, NZ) for c in columns], 1)
    high, wide = sheet.shape
    done = bpy.data.images.new("cabin", wide, high)
    done.colorspace_settings.name = "Non-Color"
    done.pixels.foreach_set(np.concatenate([np.repeat(sheet[::-1, :, None], 3, 2), np.ones((high, wide, 1))], 2).astype(np.float32).ravel())
    done.file_format = "WEBP"
    done.save(filepath=str(OUT / f"{NAME}.webp"), quality=92)
    print("saved", wide, high, flush=True)


main()
