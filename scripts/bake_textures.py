"""砕石・枕木のある線路・コンクリートの見本を Blender で立体に作り、色とすき間の暗さ・面の向きを、繰り返し使える絵に焼き込む。

使い方: blender -b --factory-startup -P scripts/bake_textures.py -- app/textures

ballast.jpg / ballast-normal.jpg    砕石 2.5 m 四方
track.jpg / track-normal.jpg        枕木4本ぶんの線路。横 2.7 m、長さ 2.5 m（長さの向きだけ、つながる）
concrete.jpg / concrete-normal.jpg  コンクリートの面 2.5 m 四方
"""

import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Vector, noise

OUT = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
SIZE = 2.5  # 繰り返しの長さ (m)
PIXELS = 1024
SAMPLES = 48


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = SAMPLES
    scene.cycles.use_denoising = False
    scene.world = bpy.data.worlds.new("sky")
    scene.world.light_settings.distance = 0.12  # すき間の暗さを調べる距離 (m)
    return scene


def material(name, build):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    surface = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    build(nodes, links, surface)
    return m


def stone_look(nodes, links, surface):
    """石ごとに違う灰色や茶色。細かいざらつきを足す。"""
    info, ramp = nodes.new("ShaderNodeNewGeometry"), nodes.new("ShaderNodeValToRGB")
    stops = [(0, (0.10, 0.095, 0.09)), (0.3, (0.20, 0.185, 0.165)), (0.55, (0.27, 0.25, 0.225)), (0.8, (0.21, 0.165, 0.125)), (1, (0.36, 0.34, 0.315))]
    ramp.color_ramp.elements[0].color = (*stops[0][1], 1)
    ramp.color_ramp.elements[1].color = (*stops[-1][1], 1)
    for at, color in stops[1:-1]:
        ramp.color_ramp.elements.new(at).color = (*color, 1)
    links.new(info.outputs["Random Per Island"], ramp.inputs[0])
    grain, mix = nodes.new("ShaderNodeTexNoise"), nodes.new("ShaderNodeMixRGB")
    grain.inputs["Scale"].default_value = 90
    grain.inputs["Detail"].default_value = 5
    mix.blend_type = "OVERLAY"
    mix.inputs[0].default_value = 0.7
    links.new(ramp.outputs[0], mix.inputs[1])
    links.new(grain.outputs["Fac"], mix.inputs[2])
    links.new(mix.outputs[0], surface.inputs["Base Color"])


def rock(seed, look):
    """角ばった石。"""
    rng = random.Random(seed)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1)
    o = bpy.context.object
    cuts = [(Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))).normalized(), rng.uniform(0.55, 0.85)) for _ in range(13)]
    for v in o.data.vertices:
        p = v.co.copy()
        for way, far in cuts:  # 平らな面で削る
            over = p.dot(way) - far
            if over > 0:
                p -= way * over
        v.co = p * (1 + 0.05 * noise.noise(p * 4 + Vector((seed, 0, 0))))
    o.data.materials.append(look)
    mesh = o.data
    bpy.data.objects.remove(o)
    return mesh


def scatter(meshes, rng, count, top, free=lambda x, y: True, wrap=(True, True), width=SIZE):
    """石をばらまく。端にかかる石は、反対側にも置いて、つながるようにする。"""
    made = []
    for _ in range(count):
        x, y, r = rng.uniform(0, width), rng.uniform(0, SIZE), rng.uniform(0.018, 0.036)
        z = top(x, y) - r * rng.uniform(0.3, 1.1)
        if not free(x, y):
            continue
        turn, scale, mesh = Euler([rng.uniform(0, 6.3) for _ in range(3)]), (r, r * rng.uniform(0.75, 1.2), r * rng.uniform(0.7, 1)), rng.choice(meshes)
        for dx in ([0, -width, width] if wrap[0] else [0]):
            for dy in [0, -SIZE, SIZE] if wrap[1] else [0]:
                if not (-0.1 < x + dx < width + 0.1 and -0.1 < y + dy < SIZE + 0.1):
                    continue
                o = bpy.data.objects.new("stone", mesh)
                o.location, o.rotation_euler, o.scale = (x + dx, y + dy, z), turn, scale
                bpy.context.collection.objects.link(o)
                made.append(o)
    return made


def plate(width, depth, z, look):
    bpy.ops.mesh.primitive_plane_add(size=1, location=(width / 2, depth / 2, z))
    o = bpy.context.object
    o.scale = (width, depth, 1)
    o.data.materials.append(look)
    return o


def bake(name, sources, width, height=PIXELS, reach=0.25):
    """sources の見た目を、上から見た1枚の絵に焼く。"""
    scene, wide = bpy.context.scene, PIXELS
    target = plate(width, SIZE, 0, bpy.data.materials.new("target"))
    m = target.data.materials[0]
    m.use_nodes = True
    node = m.node_tree.nodes.new("ShaderNodeTexImage")
    m.node_tree.nodes.active = node
    # 物体が多いと1画素ごとに全部を調べて遅いので、1つにまとめる
    bpy.ops.object.select_all(action="DESELECT")
    for o in sources:
        o.select_set(True)
    bpy.context.view_layer.objects.active = sources[0]
    if len(sources) > 1:
        bpy.ops.object.convert(target="MESH")
        bpy.ops.object.join()
    target.select_set(True)
    bpy.context.view_layer.objects.active = target
    layers = {}
    for kind in ("DIFFUSE", "AO", "NORMAL"):
        image = bpy.data.images.new(f"{name}-{kind}", wide, height, float_buffer=True)
        image.colorspace_settings.name = "Non-Color"
        node.image = image
        scene.cycles.samples = SAMPLES if kind == "AO" else 4
        extra = {"pass_filter": {"COLOR"}} if kind == "DIFFUSE" else {}
        bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=reach, max_ray_distance=reach * 3, margin=0, **extra)
        layers[kind] = list(image.pixels)
    print(name, "rays done", flush=True)
    color, shade = layers["DIFFUSE"], layers["AO"]
    encode = lambda v: 12.92 * v if v < 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055  # noqa: E731
    out = [1.0] * len(color)
    for i in range(0, len(color), 4):
        dark = 0.12 + 0.88 * shade[i]
        for k in range(3):
            out[i + k] = encode(min(1.0, max(0.0, color[i + k] * dark)))
    for suffix, pixels in (("", out), ("-normal", layers["NORMAL"])):
        image = bpy.data.images.new(f"{name}{suffix}-out", wide, height)
        image.colorspace_settings.name = "Non-Color"
        image.pixels = pixels
        image.file_format = "JPEG"
        image.save(filepath=str(OUT / f"{name}{suffix}.jpg"), quality=86)
    print("baked", name, flush=True)


def bed(meshes, rng, base, top, width, **options):
    ground = plate(width + 0.4, SIZE + 0.4, -0.13, base)
    ground.location.x, ground.location.y = width / 2, SIZE / 2
    return [ground, *scatter(meshes, rng, int(width * SIZE * 2300), top, width=width, **options)]


def ballast():
    reset()
    look, rng = material("stone", stone_look), random.Random(4)
    dark = material("soil", lambda n, k, s: setattr(s.inputs["Base Color"], "default_value", (0.05, 0.045, 0.04, 1)))
    meshes = [rock(i, look) for i in range(12)]
    bake("ballast", bed(meshes, rng, dark, lambda x, y: -0.03, SIZE), SIZE)


def concrete_look(nodes, links, surface):
    """雨のしみと、細かい気泡のあるコンクリート。"""
    where, wide, fine, ramp, mix = nodes.new("ShaderNodeTexCoord"), nodes.new("ShaderNodeTexNoise"), nodes.new("ShaderNodeTexNoise"), nodes.new("ShaderNodeValToRGB"), nodes.new("ShaderNodeMixRGB")
    wide.inputs["Scale"].default_value, wide.inputs["Detail"].default_value = 3, 8
    fine.inputs["Scale"].default_value, fine.inputs["Detail"].default_value = 140, 4
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = 0.25, (0.25, 0.24, 0.225, 1)
    ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = 0.75, (0.45, 0.44, 0.42, 1)
    mix.blend_type = "OVERLAY"
    mix.inputs[0].default_value = 0.5
    links.new(where.outputs["Object"], wide.inputs["Vector"])
    links.new(where.outputs["Object"], fine.inputs["Vector"])
    links.new(wide.outputs["Fac"], ramp.inputs[0])
    links.new(ramp.outputs[0], mix.inputs[1])
    links.new(fine.outputs["Fac"], mix.inputs[2])
    links.new(mix.outputs[0], surface.inputs["Base Color"])


def track():
    """枕木は 0.625 m おき。両端は細く、レールの下に金具がある。"""
    reset()
    width, rng = 2.7, random.Random(8)
    look, gray = material("stone", stone_look), material("concrete", concrete_look)
    dark = material("soil", lambda n, k, s: setattr(s.inputs["Base Color"], "default_value", (0.05, 0.045, 0.04, 1)))
    rust = material("rust", lambda n, k, s: setattr(s.inputs["Base Color"], "default_value", (0.11, 0.065, 0.04, 1)))
    meshes, made = [rock(i, look) for i in range(12)], []
    on_tie = lambda x, y: abs((y % 0.625) - 0.3125) < 0.12 and abs(x - width / 2) < 1.03  # noqa: E731
    for i in range(-1, 5):
        y = 0.3125 + i * 0.625
        for x, wide, deep, high, look_ in [(0, 2.1, 0.24, 0.16, gray), *[(s * d, w, 0.13, 0.19, rust) for s in (-1, 1) for d, w in ((0.565, 0.34),)]]:
            bpy.ops.mesh.primitive_cube_add(size=1, location=(width / 2 + x, y, high / 2 - 0.15))
            o = bpy.context.object
            o.scale = (wide, deep, high)
            bpy.ops.object.transform_apply(location=False, rotation=False)
            edge = o.modifiers.new("edge", "BEVEL")
            edge.width, edge.segments = 0.018, 3
            o.data.materials.append(look_)
            made.append(o)
    made += bed(meshes, rng, dark, lambda x, y: -0.035, width, free=lambda x, y: not on_tie(x, y) or rng.random() < 0.02, wrap=(False, True))
    bake("track", made, width)


def concrete():
    """つながる絵にするため、輪になった4次元の座標でむらを作る。"""
    reset()

    def look(nodes, links, surface):
        where, split, join, sines = nodes.new("ShaderNodeTexCoord"), nodes.new("ShaderNodeSeparateXYZ"), nodes.new("ShaderNodeCombineXYZ"), []
        links.new(where.outputs["Object"], split.inputs[0])
        for axis in ("X", "Y"):
            turn = nodes.new("ShaderNodeMath")
            turn.operation = "MULTIPLY"
            turn.inputs[1].default_value = 2 * math.pi
            links.new(split.outputs[axis], turn.inputs[0])
            for kind in ("SINE", "COSINE"):
                wave = nodes.new("ShaderNodeMath")
                wave.operation = kind
                links.new(turn.outputs[0], wave.inputs[0])
                sines.append(wave)
        for i in range(3):
            links.new(sines[i].outputs[0], join.inputs[i])

        def cloud(scale, detail):
            n = nodes.new("ShaderNodeTexNoise")
            n.noise_dimensions = "4D"
            links.new(join.outputs[0], n.inputs["Vector"])
            links.new(sines[3].outputs[0], n.inputs["W"])
            n.inputs["Scale"].default_value, n.inputs["Detail"].default_value = scale, detail
            return n

        wide, fine, ramp, mix, bump = cloud(1.3, 7), cloud(26, 6), nodes.new("ShaderNodeValToRGB"), nodes.new("ShaderNodeMixRGB"), nodes.new("ShaderNodeBump")
        ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = 0.25, (0.33, 0.325, 0.31, 1)
        ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = 0.75, (0.52, 0.515, 0.5, 1)
        mix.blend_type = "OVERLAY"
        mix.inputs[0].default_value = 0.55
        links.new(wide.outputs["Fac"], ramp.inputs[0])
        links.new(ramp.outputs[0], mix.inputs[1])
        links.new(fine.outputs["Fac"], mix.inputs[2])
        links.new(mix.outputs[0], surface.inputs["Base Color"])
        bump.inputs["Strength"].default_value, bump.inputs["Distance"].default_value = 0.5, 0.01
        links.new(fine.outputs["Fac"], bump.inputs["Height"])
        links.new(bump.outputs[0], surface.inputs["Normal"])

    bake("concrete", [plate(SIZE, SIZE, -0.02, material("wall", look))], SIZE)


OUT.mkdir(parents=True, exist_ok=True)
for make in (ballast, track, concrete):
    make()
