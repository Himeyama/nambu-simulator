"""川崎駅・京急川崎駅・登戸駅の中の明るさを Blender (Cycles) で計算し、app/textures/room.webp・room2.webp・room3.webp・room4.webp に焼き込む。

使い方: blender -b --factory-startup -P scripts/bake_room.py -- 形のフォルダー app/textures [keikyu = 京急川崎駅 | noborito = 登戸駅の南武線の側 | odakyu = 登戸駅の小田急の側] [again = 前に計算した値 (room.npz) から、絵だけを作り直す]

形は scripts/export_room.py で書き出す。天井の灯り・光る天井・天窓・店の明かりが壁や床で照り返した明るさに、
3 m 以内のすき間の暗さを掛けて、面ごとに 1 m あたり約6画素で持つ。値 204 が明るさ 1（天井の灯りだけのとき）。
"""

import sys
from pathlib import Path

import bpy
import numpy as np

SOURCE, OUT = (Path(p).resolve() for p in sys.argv[sys.argv.index("--") + 1 :][:2])
OFF, RIM = 0.004, 0.03  # 点を面から浮かせる長さと、面の端から内側へ寄せる長さ (m)
GLOW, LAMP, SKY = 3.0, 22.0, 0.35  # 光る天井・灯り・開いた所から入る空の強さ
NEAR = 3.0  # すき間の暗さを調べる範囲 (m)
ONE = 204  # 明るさ 1 の値
NAME, FLOORS = next((v for k, v in {"keikyu": ("room2", (-0.36, 1.9)), "noborito": ("room3", (6.4,)), "odakyu": ("room4", (5.0,))}.items() if k in sys.argv), ("room", (6.42,)))  # 絵の名前と、明るさの基準にする床の高さ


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
    return scene, world.node_tree.nodes["Background"]


def diffuse(name, albedo):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    nodes.clear()
    out, face = nodes.new("ShaderNodeOutputMaterial"), nodes.new("ShaderNodeBsdfDiffuse")
    face.inputs["Color"].default_value = (*albedo, 1)
    links.new(face.outputs[0], out.inputs["Surface"])
    return m


def load(name):
    return np.fromfile(SOURCE / f"{name}.bin", np.float32)


def emitter(name, strength):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    tree = m.node_tree
    tree.nodes.clear()
    light, out = tree.nodes.new("ShaderNodeEmission"), tree.nodes.new("ShaderNodeOutputMaterial")
    light.inputs["Strength"].default_value = strength
    tree.links.new(light.outputs[0], out.inputs["Surface"])
    return m


def shape(points, sides, material, uv=None, colors=None):
    points = points.reshape(-1, 3)
    count = len(points) // sides
    mesh = bpy.data.meshes.new("shape")
    mesh.vertices.add(len(points))
    mesh.vertices.foreach_set("co", np.stack([points[:, 0], -points[:, 2], points[:, 1]], -1).astype(np.float32).ravel())
    mesh.loops.add(len(points))
    mesh.loops.foreach_set("vertex_index", np.arange(len(points), dtype=np.int32))
    mesh.polygons.add(count)
    mesh.polygons.foreach_set("loop_start", np.arange(count, dtype=np.int32) * sides)
    if uv is not None:
        mesh.uv_layers.new(name="uv").data.foreach_set("uv", uv.astype(np.float32).ravel())
    if colors is not None:
        full = np.repeat(np.concatenate([colors, np.ones((count, 1), np.float32)], 1), sides, 0)
        mesh.color_attributes.new("tint", "FLOAT_COLOR", "CORNER").data.foreach_set("color", full.astype(np.float32).ravel())
    mesh.materials.append(material)
    mesh.update(calc_edges=True)
    o = bpy.data.objects.new("shape", mesh)
    bpy.context.collection.objects.link(o)
    return o


def smooth(light, tight, c):
    """計算の粒を、面ごとにならす。埋まっている点は使わない。細かい陰りは tight が持つので、ぼけない。"""
    out = light.copy()
    kernel = np.exp(-(np.arange(-5, 6) ** 2) / (2 * 2.2**2))
    for x, y, nx, ny in c[:, 14:].astype(int):
        if nx < 3:
            continue
        cut = np.s_[y : y + ny, x : x + nx]
        weight = np.where(tight[cut] > 0.04, 1.0, 1e-4)
        value = np.minimum(light[cut], 6 * np.median(light[cut]) + 0.02) * weight
        for axis in (0, 1):
            if weight.shape[axis] > 1:
                value, weight = (sum(k * np.take(v, np.clip(np.arange(v.shape[axis]) + d, 0, v.shape[axis] - 1), axis) for d, k in zip(range(-5, 6), kernel, strict=True)) for v in (value, weight))
        out[cut] = value / weight
    return out


def main():
    if "again" in sys.argv:
        old = np.load(SOURCE / "room.npz")
        return save(old["light"], old["tight"], old["charts"])
    scene, sky = setup()
    sky.inputs["Strength"].default_value = SKY
    scene.cycles.sample_clamp_indirect = 4
    wide, high = (int(v) for v in load("size"))

    wall = diffuse("wall", (0.5, 0.5, 0.5))
    tint = wall.node_tree.nodes.new("ShaderNodeVertexColor")
    tint.layer_name = "tint"
    shader = next(n for n in wall.node_tree.nodes if n.type.startswith("BSDF"))
    wall.node_tree.links.new(tint.outputs["Color"], shader.inputs[0])
    shape(load("solid"), 3, wall, colors=np.clip(load("solid-color").reshape(-1, 3), 0, 0.85))
    lamps = [shape(load("glow"), 3, emitter("glow", GLOW)), shape(load("tube"), 3, emitter("lamp", LAMP))]

    c = load("charts").reshape(-1, 18)
    corner, a, b, n = (c[:, k : k + 3] for k in (0, 3, 6, 9))
    w, h, x, y, nx, ny = c[:, 12:].T

    def ends(length, pixels):
        """最初と最後の画素の外側の縁の位置。"""
        rim = np.minimum(RIM, length / 4)
        step = np.where(pixels > 1, (length - 2 * rim) / np.maximum(1, pixels - 1), length - 2 * rim)
        low = np.where(pixels > 1, rim - step / 2, rim)
        return low, low + step * pixels

    (u0, u1), (v0, v1) = ends(w, nx), ends(h, ny)
    points, uvs = [], []
    for u, v, s, t in ((u0, v0, x, y), (u1, v0, x + nx, y), (u1, v1, x + nx, y + ny), (u0, v1, x, y + ny)):
        points.append(corner + a * u[:, None] + b * v[:, None] + n * OFF)
        uvs.append(np.stack([s / wide, t / high], -1))
    points, uvs = np.stack(points, 1), np.stack(uvs, 1)
    flip = np.einsum("ij,ij->i", np.cross(a, b), n) < 0
    points[flip], uvs[flip] = points[flip][:, ::-1], uvs[flip][:, ::-1]

    probe = diffuse("probe", (0.8, 0.8, 0.8))
    node = probe.node_tree.nodes.new("ShaderNodeTexImage")
    probe.node_tree.nodes.active = node
    image = node.image = bpy.data.images.new("room", wide, high, float_buffer=True)
    image.colorspace_settings.name = "Non-Color"
    target = shape(points, 4, probe, uv=uvs)
    for name in ("diffuse", "glossy", "transmission", "volume_scatter", "shadow"):
        setattr(target, f"visible_{name}", False)

    def bake(kind, samples):
        scene.cycles.samples = samples
        bpy.ops.object.select_all(action="DESELECT")
        target.select_set(True)
        bpy.context.view_layer.objects.active = target
        more = {"pass_filter": {"DIRECT", "INDIRECT"}} if kind == "DIFFUSE" else {}
        bpy.ops.object.bake(type=kind, margin=0, use_clear=True, **more)
        flat = np.empty(wide * high * 4, np.float32)
        image.pixels.foreach_get(flat)
        print("baked", kind, flush=True)
        return flat.reshape(high, wide, 4)[..., :3].mean(-1)

    light = bake("DIFFUSE", 384)
    for o in lamps:
        o.visible_diffuse = False  # 灯りの板そのものは、陰にならない
    scene.world.light_settings.distance = NEAR
    tight = bake("AO", 192)
    np.savez_compressed(SOURCE / "room.npz", light=light, tight=tight, charts=c)
    save(light, tight, c)


def save(light, tight, c):
    light = smooth(light, tight, c)
    x, y, nx, ny = c[:, 14:].T.astype(int)
    used = np.zeros(light.shape, bool)
    floor = np.zeros(light.shape, bool)
    for i in range(len(c)):
        cut = np.s_[y[i] : y[i] + ny[i], x[i] : x[i] + nx[i]]
        used[cut] = True
        floor[cut] = c[i, 10] > 0.9 and min(abs(c[i, 1] - f) for f in FLOORS) < 0.05 and min(nx[i], ny[i]) > 8
    middle = np.median(light[floor & (tight > 0.8)])
    print("charts", len(c), "used", used.mean().round(3), "floor", middle, "percentiles", np.percentile(light[used], [2, 10, 50, 90, 98]).round(3), flush=True)
    value = np.clip((np.maximum(light, 1e-4) / middle) ** 0.42, 0.42, 1.12) * np.clip(tight * 1.12, 0, 1) ** 0.8
    value = np.where(used, np.maximum(value, 0.2), 1)
    sheet = np.ones((*value.shape, 4), np.float32)
    sheet[..., :3] = np.clip(value * ONE / 255, 0, 1)[::-1, :, None]  # 絵は上の行が 0
    done = bpy.data.images.new("done", value.shape[1], value.shape[0], float_buffer=False)
    done.colorspace_settings.name = "Non-Color"
    done.pixels.foreach_set(sheet.ravel())
    done.file_format = "WEBP"
    done.save(filepath=str(OUT / f"{NAME}.webp"), quality=88)


main()
