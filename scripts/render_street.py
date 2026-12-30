"""samples/street の路地を Blender (Cycles) でレンダリングする。

使い方:
  blender -b --factory-startup -P scripts/render_street.py -- 書き出しのフォルダー 写真のフォルダー 出力のフォルダー [s0 s1 コマ数 幅 高さ サンプル数 yaw度 pitch度 高さm]
書き出しは scripts/export_street.py、写真は scripts/fetch_street_photos.py で用意する。
s0 は道に沿った位置（m）。s1 と違えば、s0 から s1 へ歩く動画の連番 png（frame_0001.png…）、同じなら静止画 1 枚。
"""

import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Euler, Vector

args = sys.argv[sys.argv.index("--") + 1:]
SRC, PHOTOS, OUT = Path(args[0]), Path(args[1]), Path(args[2])
s0, s1 = float(args[3]) if len(args) > 3 else -7, float(args[4]) if len(args) > 4 else -7
FRAMES = int(args[5]) if len(args) > 5 else 1
W, H = (int(args[6]), int(args[7])) if len(args) > 7 else (1280, 720)
SAMPLES = int(args[8]) if len(args) > 8 else 64
YAW, PITCH = (math.radians(float(args[9])), math.radians(float(args[10]))) if len(args) > 10 else (0.0, 2.0 * math.pi / 180)
EYE = float(args[11]) if len(args) > 11 else 1.5
OUT.mkdir(parents=True, exist_ok=True)

meta = json.loads((SRC / "meta.json").read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(SRC / "street.glb"))

# three.js (x, y, z) -> Blender (x, -z, y)
tb = lambda v: Vector((v[0], -v[2], v[1]))


def image(name, srgb):
    img = bpy.data.images.load(str(PHOTOS / name))
    img.colorspace_settings.name = "sRGB" if srgb else "Non-Color"
    return img


def mean_of(img):
    px = np.empty(len(img.pixels), dtype=np.float32)
    img.pixels.foreach_get(px)
    rgb = px.reshape(-1, 4)[:, :3]
    return (np.mean(rgb ** 2.2, axis=0) + 1e-4).clip(0.01)  # assets.js の mean と同じ


# 材質名 -> (写真, 1枚の大きさ m, 法線の強さ, 粗さの係数, 金属)
PHOTO = {
    "stucco": ("white_stucco", 2, .8, 1, 0), "spray": ("beige_wall_002", 3, 1.6, 1, 0), "siding": ("exterior_wall_cladding_03", 1.96, 1, 1, 0),
    "tile": ("rectangular_facade_tiles", 1.5, 1, .7, 0), "rc": ("concrete_wall_008", 2.71, 1, 1, 0), "tin": ("corrugated_iron_02", 2.7, 1, .8, 0),
    "block": ("granular_concrete", 2.4, 1, 1, 0), "roof": ("grey_roof_tiles_02", 1.8, 1, 1, 0), "shutter": ("painted_metal_shutter", 2, 1, .9, 0),
    "slab": ("concrete_floor_worn_001", 3, 1, 1, 0), "gutter": ("granular_concrete", 2.4, 1, 1, 0), "gravel": ("gravel_concrete_03", 2.1, 1.4, 1, 0),
    "asphalt": ("asphalt_02", 3, 1, 1, 0),
}
SOLID = {"paint": (.38, 0), "matte": (.8, 0), "alu": (.42, .75), "galv": (.5, .85), "mirror": (.06, 1), "cable": (.75, 0), "land": (.93, 0)}


def nodes_of(mat):
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out, bsdf = nt.nodes.new("ShaderNodeOutputMaterial"), nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs[0], out.inputs[0])
    tint = nt.nodes.new("ShaderNodeVertexColor")
    return nt, bsdf, tint


def tex(nt, img, size, scale_xy=None):
    t, m, uv = nt.nodes.new("ShaderNodeTexImage"), nt.nodes.new("ShaderNodeMapping"), nt.nodes.new("ShaderNodeUVMap")
    t.image = img
    m.inputs["Scale"].default_value = (1 / size, 1 / size, 1) if scale_xy is None else scale_xy
    nt.links.new(uv.outputs[0], m.inputs[0])
    nt.links.new(m.outputs[0], t.inputs[0])
    return t


def mul(nt, a, b, fac=1.0):
    n = nt.nodes.new("ShaderNodeMix")
    n.data_type, n.blend_type = "RGBA", "MULTIPLY"
    n.inputs["Factor"].default_value = fac
    nt.links.new(a, n.inputs["A"])
    if isinstance(b, tuple):
        n.inputs["B"].default_value = b
    else:
        nt.links.new(b, n.inputs["B"])
    return n.outputs["Result"]


def build(mat):
    key = mat.name.split(".")[0]
    nt, bsdf, tint = nodes_of(mat)
    if key in PHOTO:
        name, size, normal, rough, metal = PHOTO[key]
        d, n, a = tex(nt, image(f"{name}_diff.jpg", True), size), tex(nt, image(f"{name}_nor_gl.jpg", False), size), tex(nt, image(f"{name}_arm.jpg", False), size)
        mean = mean_of(d.image)
        k = nt.nodes.new("ShaderNodeVectorMath")
        k.operation = "DIVIDE"
        nt.links.new(d.outputs[0], k.inputs[0])
        k.inputs[1].default_value = tuple(mean)
        col = mul(nt, k.outputs[0], tint.outputs[0])
        nt.links.new(col, bsdf.inputs["Base Color"])
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(a.outputs[0], sep.inputs[0])
        r = nt.nodes.new("ShaderNodeMath")
        r.operation, r.inputs[1].default_value = "MULTIPLY", rough
        nt.links.new(sep.outputs[1], r.inputs[0])
        nt.links.new(r.outputs[0], bsdf.inputs["Roughness"])
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = normal
        nt.links.new(n.outputs[0], nm.inputs["Color"])
        nt.links.new(nm.outputs[0], bsdf.inputs["Normal"])
        bsdf.inputs["Metallic"].default_value = metal
    elif key == "road":
        d, n, a = (tex(nt, image(f"asphalt_02_{m}.jpg", s), 3) for m, s in (("diff", True), ("nor_gl", False), ("arm", False)))
        mean = mean_of(d.image)
        k = nt.nodes.new("ShaderNodeVectorMath")
        k.operation = "DIVIDE"
        nt.links.new(d.outputs[0], k.inputs[0])
        k.inputs[1].default_value = tuple(mean)
        class base:  # 写真 ÷ 平均 × 路面の暗い色
            outputs = {"Result": mul(nt, k.outputs[0], (.14, .137, .13, 1))}
        # 道の絵: u = t / 6.2 + .5、v = (s - START) / 長さ
        span = meta["end"] - meta["start"]
        pimg = bpy.data.images.load(str(SRC / "paint.png"))
        pimg.colorspace_settings.name = "Non-Color"
        paint = tex(nt, pimg, 1, scale_xy=(1 / 6.2, 1 / span, 1))
        paint.inputs[0].links[0].from_node.inputs["Location"].default_value = (.5, -meta["start"] / span, 0)
        paint.extension = "EXTEND"
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(paint.outputs[0], sep.inputs[0])
        paved = base.outputs["Result"]
        line = nt.nodes.new("ShaderNodeMix")
        line.data_type = "RGBA"
        nt.links.new(sep.outputs[0], line.inputs["Factor"])
        nt.links.new(paved, line.inputs["A"])
        line.inputs["B"].default_value = (.56, .55, .51, 1)
        nt.links.new(line.outputs["Result"], bsdf.inputs["Base Color"])
        sp = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(a.outputs[0], sp.inputs[0])
        nt.links.new(sp.outputs[1], bsdf.inputs["Roughness"])
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nt.links.new(n.outputs[0], nm.inputs["Color"])
        nt.links.new(nm.outputs[0], bsdf.inputs["Normal"])
    elif key == "glass":
        bsdf.inputs["Base Color"].default_value = (.04, .05, .06, 1)
        bsdf.inputs["Roughness"].default_value = .03
        bsdf.inputs["Metallic"].default_value = .0
        bsdf.inputs["Alpha"].default_value = 1
    elif key == "glow":
        nt.links.new(tint.outputs[0], bsdf.inputs["Base Color"])
        nt.links.new(tint.outputs[0], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = .35
    elif key in SOLID:
        rough, metal = SOLID[key]
        nt.links.new(tint.outputs[0], bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value, bsdf.inputs["Metallic"].default_value = rough, metal
    elif key == "leaf":
        bsdf.inputs["Base Color"].default_value = (.08, .16, .04, 1)
        bsdf.inputs["Roughness"].default_value = .55


for mat in list(bpy.data.materials):
    if mat.name.split(".")[0] in PHOTO or mat.name.split(".")[0] in SOLID or mat.name.split(".")[0] in ("road", "glass", "glow", "leaf"):
        build(mat)

# 空と太陽
sun_v = tb(meta["sun"]).normalized()
world = bpy.data.worlds.new("sky")
bpy.context.scene.world = world
world.use_nodes = True
sky = world.node_tree.nodes.new("ShaderNodeTexSky")
sky.sky_type = "MULTIPLE_SCATTERING"
sky.sun_disc = False
sky.sun_elevation = math.asin(sun_v.z)
sky.sun_rotation = math.atan2(sun_v.x, sun_v.y)
world.node_tree.links.new(sky.outputs[0], world.node_tree.nodes["Background"].inputs[0])
lamp = bpy.data.lights.new("sun", "SUN")
lamp.energy, lamp.angle = 6.0, math.radians(0.53)
sun = bpy.data.objects.new("sun", lamp)
sun.rotation_euler = (-sun_v).to_track_quat("-Z", "Y").to_euler()
bpy.context.scene.collection.objects.link(sun)

# カメラ。道に沿って歩く
cam_d = bpy.data.cameras.new("cam")
cam_d.lens_unit, cam_d.angle_y = "FOV", math.radians(43)
cam = bpy.data.objects.new("cam", cam_d)
bpy.context.scene.collection.objects.link(cam)
bpy.context.scene.camera = cam
path = meta["path"]


def at(s):
    s = max(path[0][0], min(path[-1][0] - 1.001, s))
    i = int(s - path[0][0])
    a, b = path[i], path[i + 1]
    f = s - a[0]
    return (a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f), (b[1] - a[1], b[2] - a[2])


scn = bpy.context.scene
scn.render.engine = "CYCLES"
scn.cycles.samples = SAMPLES
scn.cycles.use_denoising = True
scn.render.resolution_x, scn.render.resolution_y = W, H
scn.render.image_settings.file_format = "PNG"
scn.view_settings.view_transform = "AgX"
try:
    scn.view_settings.look = "AgX - Medium High Contrast"
except TypeError:
    pass
try:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
            if any(d.type != "CPU" for d in prefs.devices):
                for d in prefs.devices:
                    d.use = d.type != "CPU"
                scn.cycles.device = "GPU"
                break
        except TypeError:
            continue
except Exception as e:
    print("GPU を使えません:", e)
print("device:", scn.cycles.device)

for f in range(FRAMES):
    s = s0 + (s1 - s0) * (f / max(1, FRAMES - 1))
    (x, z), (dx, dz) = at(s)
    heading = math.atan2(-dz, dx)  # Blender の平面での向き (x, -z)
    cam.location = (x, -z, EYE)
    # カメラは -Z を見る。向きを (pitch, 0, 進行方向) に
    cam.rotation_euler = Euler((math.pi / 2 + PITCH, 0, heading - math.pi / 2 + YAW), "XYZ")
    scn.render.filepath = str(OUT / f"frame_{f + 1:04d}.png")
    bpy.ops.render.render(write_still=True)
    print("rendered", scn.render.filepath, flush=True)
