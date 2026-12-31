"""app/data/storefronts.json の建物を、1棟ずつ Blender で陰影を焼いてレンダリングする。

使い方: blender -b --factory-startup -P scripts/bake_storefronts.py -- app レンダリングの出力フォルダー [建物の名前 ...]
焼いた値は app/data/storefronts/名前.bin（面の升ごとに1バイト）。升の分け方と順番は app/storefronts.js と合わせる。
"""

import json
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

CELL, REACH, RAYS = 0.25, 2.5, 64
APP, OUT, *ONLY = sys.argv[sys.argv.index("--") + 1 :]
APP, OUT = Path(APP).resolve(), Path(OUT).resolve()
(APP / "data/storefronts").mkdir(exist_ok=True)
OUT.mkdir(parents=True, exist_ok=True)
SHOPS = json.loads((APP / "data/storefronts.json").read_text("utf-8"))


def cells(box):
    """箱の見える面を升に分ける。(4隅 (s, y, d), 面の向き) を順に返す。"""
    s0, s1, y0, y1, d0, d1 = box[:6]
    faces = [
        ((s0, s1), (y0, y1), lambda u, v: (u, v, d1), (0, 0, 1)),
        ((d0, d1), (y0, y1), lambda u, v: (s0, v, u), (-1, 0, 0)),
        ((d0, d1), (y0, y1), lambda u, v: (s1, v, u), (1, 0, 0)),
        ((s0, s1), (d0, d1), lambda u, v: (u, y1, v), (0, 1, 0)),
    ]
    if d0 < 0:  # 本体の裏
        faces.append(((s0, s1), (y0, y1), lambda u, v: (u, v, d0), (0, 0, -1)))
    if y0 > 0:
        faces.append(((s0, s1), (d0, d1), lambda u, v: (u, y0, v), (0, -1, 0)))
    for (a, b), (c, e), at, n in faces:
        nu, nv = max(1, math.ceil((b - a) / CELL - 1e-6)), max(1, math.ceil((e - c) / CELL - 1e-6))
        for i in range(nu):
            for k in range(nv):
                u0, u1, v0, v1 = a + (b - a) * i / nu, a + (b - a) * (i + 1) / nu, c + (e - c) * k / nv, c + (e - c) * (k + 1) / nv
                yield [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)], n


def place(p):
    """(s, y, d) を Blender の座標にする。"""
    return Vector((p[0], -p[2], p[1]))


def bake(shop):
    verts, polys = [], []

    def add(q):
        polys.append([len(verts) + i for i in range(len(q))])
        verts.extend(place(p) for p in q)

    for box in shop["boxes"]:
        for q, _ in cells(box):
            add(q)
    add([(-30, 0, 0), (30, 0, 0), (30, 0, 30), (-30, 0, 30)])  # 地面
    add([(-shop["wide"] / 2, 0, 0), (shop["wide"] / 2, 0, 0), (shop["wide"] / 2, 9, 0), (-shop["wide"] / 2, 9, 0)])  # 後ろの壁
    tree = BVHTree.FromPolygons(verts, polys)
    random.seed(1)
    around = [(math.sqrt(random.random()), random.random() * math.tau) for _ in range(RAYS)]
    values = bytearray()
    for box in shop["boxes"]:
        for q, n in cells(box):
            normal = place(n)
            side = normal.orthogonal().normalized()
            other = normal.cross(side)
            start = sum((place(p) for p in q), Vector()) / 4 + normal * 0.006
            open_rays = 0
            for r, a in around:
                way = side * (r * math.cos(a)) + other * (r * math.sin(a)) + normal * math.sqrt(1 - r * r)
                open_rays += tree.ray_cast(start, way, REACH)[0] is None
            values.append(round(255 * (0.45 + 0.55 * open_rays / RAYS)))
    return values


def linear(c):
    return tuple((int(c[i : i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5))


def material(name, image=None, color=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    tree = m.node_tree
    bsdf = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = 0.8
    if image:
        tex = tree.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(str(image))
        tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        tree.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
    elif color:
        bsdf.inputs["Base Color"].default_value = (*color, 1)
    else:
        tint = tree.nodes.new("ShaderNodeVertexColor")
        tint.layer_name = "c"
        tree.links.new(tint.outputs["Color"], bsdf.inputs["Base Color"])
    return m


def mesh(name, verts, polys, mat, colors=None, uvs=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], polys)
    data.materials.append(mat)
    if colors:
        layer = data.color_attributes.new("c", "FLOAT_COLOR", "CORNER")
        for i, c in enumerate(colors):
            layer.data[i].color = (*c, 1)
    if uvs:
        layer = data.uv_layers.new()
        for i, uv in enumerate(uvs):
            layer.data[i].uv = uv
    bpy.context.scene.collection.objects.link(bpy.data.objects.new(name, data))


def render(name, shop, values):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    verts, polys, colors, at = [], [], [], 0
    for box in shop["boxes"]:
        tint = linear(box[6])
        for q, n in cells(box):
            order = [place(p) for p in q]
            if (order[1] - order[0]).cross(order[2] - order[0]).dot(place(n)) < 0:
                order.reverse()
            polys.append([len(verts) + i for i in range(4)])
            verts.extend(order)
            colors.extend([tuple(c * values[at] / 255 for c in tint)] * 4)
            at += 1
    mesh("shop", verts, polys, material("paint"), colors)
    for i, (img, w, h, s, y, d) in enumerate(shop["boards"]):
        corners = [(s - w / 2, y, d), (s + w / 2, y, d), (s + w / 2, y + h, d), (s - w / 2, y + h, d)]
        mesh(f"board{i}", [place(p) for p in corners], [[0, 1, 2, 3]], material(img, APP / "signs" / f"{img}.webp"), uvs=[(0, 0), (1, 0), (1, 1), (0, 1)])
    for i, (s0, s1, y0, y1, d) in enumerate(shop["panes"]):
        glass = material(f"glass{i}", color=(0.12, 0.17, 0.2))
        next(n for n in glass.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Roughness"].default_value = 0.08
        mesh(f"pane{i}", [place(p) for p in [(s0, y0, d), (s1, y0, d), (s1, y1, d), (s0, y1, d)]], [[0, 1, 2, 3]], glass)
    mesh("ground", [place(p) for p in [(-30, 0, -1), (30, 0, -1), (30, 0, 30), (-30, 0, 30)]], [[0, 3, 2, 1]], material("road", color=(0.09, 0.09, 0.09)))
    scene = bpy.context.scene
    sun = bpy.data.lights.new("sun", "SUN")
    sun.energy, sun.angle = 2.6, 0.02
    lamp = bpy.data.objects.new("sun", sun)
    lamp.rotation_euler = Vector((-0.45, -0.6, 0.66)).to_track_quat("Z", "Y").to_euler()
    scene.collection.objects.link(lamp)
    world = bpy.data.worlds.new("sky")
    world.use_nodes = True
    back = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    back.inputs["Color"].default_value, back.inputs["Strength"].default_value = (0.55, 0.68, 0.9, 1), 0.85
    scene.world = world
    cam = bpy.data.cameras.new("cam")
    camera = bpy.data.objects.new("cam", cam)
    scene.collection.objects.link(camera)
    scene.camera = camera
    high = max(b[3] for b in shop["boxes"])
    far = max(shop["wide"], high) * 1.45
    eye, aim = Vector((-far * 0.22, -far, 2.2)), Vector((0, 0, high * 0.46))
    camera.location, cam.lens = eye, 40
    camera.rotation_euler = (aim - eye).to_track_quat("-Z", "Y").to_euler()
    scene.render.engine = "CYCLES"
    scene.cycles.samples, scene.cycles.use_denoising = 64, True
    scene.render.resolution_x, scene.render.resolution_y = 900, 900
    scene.view_settings.view_transform = "Standard"
    scene.render.filepath = str(OUT / f"storefront_{name}.png")
    bpy.ops.render.render(write_still=True)


for name, shop in SHOPS.items():
    if ONLY and name not in ONLY:
        continue
    values = bake(shop)
    (APP / "data/storefronts" / f"{name}.bin").write_bytes(values)
    render(name, shop, values)
    print("baked", name, len(values), flush=True)
