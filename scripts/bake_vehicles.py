"""自動車・スクーター・自動販売機・踏切・信号機・ホームドア・駅名標の、すき間や足元の暗さを Blender (Cycles) で計算して焼き込む。

使い方: blender -b --factory-startup -P scripts/bake_vehicles.py -- 書き出しのフォルダー app [crossing = 踏切だけ、signal = 信号機だけ、fixture = ホームドアと駅名標だけ、shops = 店と神社だけ]
書き出しのフォルダーは、scripts/export_scooter.py の出力 (scooter.bin・crossing.bin・signal.bin・shops.bin・gate.bin・fixtures.json)。自動車の形は app/data/cars.bin を使う。

- textures/cars-shade.jpg     自動車。textures/cars.jpg と同じ並びで、明るいほど開けた所
- textures/vending-shade.jpg  自動販売機。左から、JR の駅の正面、ほかの正面、側面
- textures/contact.jpg        地面に落ちる陰り。横4 x 縦3 の升に、自動車9種・スクーター・自動販売機。明るいほど暗い
- textures/crossing-shade.jpg 踏切。左半分は、レールの脇の溝と敷板の継ぎ目 (横 2 m x 縦 1.2 m)、右半分は、警報機と遮断機の足元。明るいほど暗い
- data/crossing-shade.bin     警報機と遮断機。app/crossings.js の gear の順に、頂点ごとに1バイト
- textures/signal-foot.jpg    信号機の柱の足元。1.2 m 四方
- data/signal-shade.bin       信号機。app/lamps.js の signalGear の順に、頂点ごとに1バイト
- textures/fixture-shade.jpg  ホームドアの箱と柱。升の並びは app/fixtures.js の SHEETS
- textures/fixture-dim.jpg    ホームドアの足元と、駅名標の枠の際・吊り具の根元・上の天井。明るいほど暗い
- data/gate-shade.bin         ホームドアの扉。app/gates.js の leaves の順に、頂点ごとに1バイト
- data/shops-shade.bin        店・郵便ポスト・神社。app/shops.js の shopGear の順に、頂点ごとに1バイト
- data/scooter-shade.bin      スクーター。app/scooter.js の部品の順に、頂点ごとに1バイト
"""

import gzip
import json
import sys
from pathlib import Path

import bpy
import numpy as np

SOURCE, APP = (Path(p).resolve() for p in sys.argv[sys.argv.index("--") + 1 :][:2])
ONLY = sys.argv[sys.argv.index("--") + 3 :]
SAMPLES = 256
CELL, STRIP = 512, 128  # 自動車1台の絵の大きさと、下の段（ナンバープレートなど）の高さ
MARK, MARKS, ROOM = (128, 256), (4, 3), 1.0  # 地面の升の画素、升の数、物の大きさに足す幅 (m)。app/shade.js とそろえる
SCOOTER = (0.8, 1.64, 0.233)  # 幅・長さ・中心の前後の位置 (m)。app/shade.js とそろえる
VENDING, FACE, FLANK = (1.05, 1.75, 0.75), (512, 892), (256, 597)  # app/drinks.js の SIZE と、正面・側面の絵の大きさ


def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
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
    return scene


def clear():
    for o in list(bpy.data.objects):
        mesh = o.data
        bpy.data.objects.remove(o)
        bpy.data.meshes.remove(mesh)


def solid(points, faces, uv=None, normals=None):
    """アプリの座標 (x = 左右、y = 上、z = 前) の形を置く。uv は頂点ごとで、縦は上が 0。"""
    points, faces = np.asarray(points, np.float32).reshape(-1, 3), np.asarray(faces, np.int32)
    mesh = bpy.data.meshes.new("shape")
    mesh.vertices.add(len(points))
    mesh.vertices.foreach_set("co", np.stack([points[:, 0], -points[:, 2], points[:, 1]], -1).ravel())
    n, side = faces.shape
    mesh.loops.add(n * side)
    mesh.loops.foreach_set("vertex_index", faces.ravel())
    mesh.polygons.add(n)
    mesh.polygons.foreach_set("loop_start", np.arange(n) * side)
    mesh.update(calc_edges=True)
    if uv is not None:
        at = np.asarray(uv, np.float32)[faces.ravel()].copy()
        at[:, 1] = 1 - at[:, 1]
        mesh.uv_layers.new(name="uv").data.foreach_set("uv", at.ravel())
    if normals is not None:
        mesh.shade_smooth()
        way = np.asarray(normals, np.float32)
        mesh.normals_split_custom_set_from_vertices(np.stack([way[:, 0], -way[:, 2], way[:, 1]], -1))
    o = bpy.data.objects.new("shape", mesh)
    bpy.context.collection.objects.link(o)
    return o


def cuboid(x0, x1, y0, y1, z0, z1):
    points = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    return solid(points, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])


def ground():
    return solid([(-9, 0, -9), (-9, 0, 9), (9, 0, 9), (9, 0, -9)], [(0, 1, 2, 3)])


def bake(target, wide, high, reach, margin=0):
    """target の絵に、開けている割合を焼く。上の行が先。reach は、さえぎる物を探す距離 (m)。"""
    bpy.context.scene.world.light_settings.distance = reach
    m = bpy.data.materials.new("target")
    m.use_nodes = True
    target.data.materials.clear()
    target.data.materials.append(m)
    node = m.node_tree.nodes.new("ShaderNodeTexImage")
    m.node_tree.nodes.active = node
    image = bpy.data.images.new("target", wide, high, float_buffer=True)
    image.colorspace_settings.name = "Non-Color"
    image.generated_color = (1, 1, 1, 1)
    node.image = image
    bpy.ops.object.select_all(action="DESELECT")
    target.select_set(True)
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.bake(type="AO", margin=margin, margin_type="EXTEND", use_clear=False)
    flat = np.empty(wide * high * 4, np.float32)
    image.pixels.foreach_get(flat)
    bpy.data.images.remove(image)
    return flat.reshape(high, wide, 4)[::-1, :, 0].copy()


def bake_points(target, reach):
    """頂点ごとの、開けている割合。面の表裏がそろっていない形なので、両側で測って明るい方を採る。"""
    bpy.context.scene.world.light_settings.distance = reach
    m = bpy.data.materials.new("target")
    m.use_nodes = True
    target.data.materials.append(m)
    out = 0
    for _ in range(2):
        layer = target.data.color_attributes.new("shade", "FLOAT_COLOR", "POINT")
        target.data.color_attributes.active_color = layer
        bpy.ops.object.select_all(action="DESELECT")
        target.select_set(True)
        bpy.context.view_layer.objects.active = target
        bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
        flat = np.empty(len(target.data.vertices) * 4, np.float32)
        target.data.color_attributes["shade"].data.foreach_get("color", flat)
        out = np.maximum(out, flat.reshape(-1, 4)[:, 0])
        target.data.color_attributes.remove(target.data.color_attributes["shade"])
        target.data.flip_normals()
    return out


def mark(sheet, i, size, middle=0):
    """いま置いてある物の下の地面を、升 i に焼く。size は物の幅と長さ、middle は中心の前後の位置。"""
    w, l = size[0] / 2 + ROOM / 2, size[1] / 2 + ROOM / 2
    floor = solid([(-w, 0, middle - l), (-w, 0, middle + l), (w, 0, middle + l), (w, 0, middle - l)], [(0, 1, 2, 3)], [(0, 0), (0, 1), (1, 1), (1, 0)])
    dark = 1 - bake(floor, *MARK, 0.9)
    x, y = (np.minimum(np.arange(n) + 0.5, n - np.arange(n) - 0.5) / n * s for n, s in zip(MARK, (w * 2, l * 2), strict=True))
    edge = np.clip(np.minimum(x[None], y[:, None]) / 0.3, 0, 1)  # 升の端で消えるようにする
    a, b = i % MARKS[0] * MARK[0], i // MARKS[0] * MARK[1]
    sheet[b : b + MARK[1], a : a + MARK[0]] = dark * edge * edge * (3 - 2 * edge)
    mesh = floor.data
    bpy.data.objects.remove(floor)
    bpy.data.meshes.remove(mesh)


def save(name, sheet, quality=90):
    image = bpy.data.images.new(name, sheet.shape[1], sheet.shape[0])
    image.colorspace_settings.name = "Non-Color"
    gray = np.repeat(np.clip(sheet[::-1], 0, 1)[..., None], 4, -1).astype(np.float32)
    gray[..., 3] = 1
    image.pixels.foreach_set(gray.ravel())
    image.file_format = "JPEG"
    image.save(filepath=str(APP / "textures" / f"{name}.jpg"), quality=quality)
    print("書いた", name, sheet.shape, "平均", round(float(sheet.mean()), 3), flush=True)


def cars(marks):
    data = gzip.decompress((APP / "data/cars.bin").read_bytes())
    head = int.from_bytes(data[:4], "little")
    kinds, at = json.loads(data[4 : 4 + head]), 4 + head
    sheet = np.ones((CELL * 2 + STRIP, CELL * 4), np.float32)
    for i, kind in enumerate(kinds):
        for level, (points, corners) in enumerate(kind["levels"]):
            raw, way = np.frombuffer(data, "<i2", points * 8, at).reshape(-1, 8), np.frombuffer(data, "i1", points * 16, at).reshape(-1, 16)[:, 8:11]
            uv = np.frombuffer(data, "<u2", points * 8, at).reshape(-1, 8)[:, 6:8] / 65535
            at += points * 16
            faces = np.frombuffer(data, "<u2", corners, at).reshape(-1, 3)
            at += -(-corners // 2) * 4
            if level:
                continue
            clear()
            body = solid(raw[:, :3] / 1e4, faces, uv, way / 127)
            mark(marks, i, (kind["size"][0], kind["size"][2]))
            if kind["name"] == "sedan":  # 絵は、タクシーと同じ所を使う
                continue
            ground()
            shade = bake(body, CELL * 4, CELL * 2 + STRIP, 1.0, 5)
            cell = i - (i > 7)  # 並びは CARS の順で、sedan のぶんだけずれる
            a, b = cell % 4 * CELL, cell // 4 * CELL
            sheet[b : b + CELL, a : a + CELL] = shade[b : b + CELL, a : a + CELL]
            print("焼いた", kind["name"], flush=True)
    save("cars-shade", sheet)


def scooter(marks):
    data = (SOURCE / "scooter.bin").read_bytes()
    head = int.from_bytes(data[:4], "little")
    parts, at, body, wheels, order = json.loads(data[4 : 4 + head]), 4 + head, [[], []], [[], []], []
    for part in parts:
        points = np.frombuffer(data, "<f4", part["points"] * 3, at).reshape(-1, 3)
        at += points.nbytes
        faces = np.frombuffer(data, "<u4", part["corners"], at).reshape(-1, 3)
        at += faces.nbytes
        for group, use in ((body, not part["wheel"]), (wheels, part["wheel"] == 1)):
            if use:
                base = sum(map(len, group[0]))
                if part["wheel"] != 2:
                    order.append((group is wheels, base, len(points)))
                group[0].append(points)
                group[1].append(faces + base)
        if part["wheel"] == 2:  # 前と後ろの車輪は同じ形
            order.append(None)
    clear()
    shape = solid(np.concatenate(body[0]), np.concatenate(body[1]))
    shape.data.shade_smooth()
    tires = []
    for z, y in ((0.848, 0.2016), (-0.332, 0.2016)):  # 前後の車輪の中心
        tires.append(solid(np.concatenate(wheels[0]) + [0, y, z], np.concatenate(wheels[1])))
    mark(marks, 9, SCOOTER[:2], SCOOTER[2])
    ground()
    frame = bake_points(shape, 0.45)
    clear()
    wheel = solid(np.concatenate(wheels[0]), np.concatenate(wheels[1]))  # 回るので、車輪だけで測る
    wheel.data.shade_smooth()
    round_ = bake_points(wheel, 0.12)
    out, seen = [], []
    for entry in order:
        if entry is None:
            out.append(seen.pop(0))
            continue
        turning, base, count = entry
        shade = (round_ if turning else frame)[base : base + count]
        if turning:
            seen.append(shade)
        out.append(shade)
    flat = np.concatenate(out)
    assert len(flat) == sum(p["points"] for p in parts)
    (APP / "data/scooter-shade.bin").write_bytes((np.clip(flat, 0, 1) * 255).round().astype("u1").tobytes())
    print("スクーター", len(flat), "点 平均", round(float(flat.mean()), 3), flush=True)


def relief(kind):
    """自動販売機の正面の凹凸 (m)。へこみが正。位置は app/drinks.js の絵と同じ画素。"""
    deep = np.zeros((FACE[1], FACE[0]), np.float32)

    def put(x, y, w, h, d):
        deep[round(y) : round(y + h), round(x) : round(x + w)] = d / 1000

    if kind == "station":
        for box in ((5, 5, 502, 2), (5, 885, 502, 2), (5, 5, 2, 882), (505, 5, 2, 882)):
            put(*box, 8)
        put(10, 20, 436, 432, 75)
        for r in range(3):
            y = 28 + r * 142
            for i in range(13):
                h, x = 62 if r == 2 else 64 if i > 8 else 86, 26 + i * 31.4
                put(x + 2, y + 110 - h, 22, h, 35)
            put(14, y + 112, 428, 24, 8)
            for i in range(13):
                put(28 + i * 31.4, y + 116, 22, 15, 3)
        for box in ((16, 474, 176, 126, -3), (268, 482, 40, 38, -6), (274, 498, 28, 6, 25), (326, 470, 54, 72, -8), (392, 472, 34, 36, -4), (434, 454, 62, 38, -6), (440, 500, 48, 40, 4), (472, 58, 28, 72, -2), (472, 138, 28, 78, -2), (478, 392, 18, 40, 6)):
            put(*box)
        put(82, 634, 336, 88, 12); put(90, 642, 320, 74, 80); put(90, 642, 320, 44, 45)
        put(452, 640, 40, 46, -5); put(458, 646, 28, 24, 40)
        for i in range(26):
            for y in (852, 861):
                put(176 + i * 10, y - i * 0.7, 5, 6, 10)
    else:
        put(340, 440, 2, 250, 6)
        put(18, 36, 470, 394, -4); put(24, 42, 458, 382, 75)
        for r in range(3):
            y = 46 + r * 126
            for i in range(14):
                h = 94 if (i < 10 if r == 1 else r == 0 and i < 7) else 60
                put(34 + i * 31.4 + 2, y + 98 - h, 21, h, 35)
            put(26, y + 98, 452, 24, 8)
            for i in range(14):
                put(37 + i * 31.4, y + 112, 20, 7, 3)
        for box in ((28, 452, 172, 126, -3), (280, 500, 38, 40, -6), (286, 516, 26, 6, 25), (350, 498, 42, 44, -6), (354, 528, 34, 5, 25), (402, 458, 34, 34, -8), (442, 458, 15, 15, -5), (474, 452, 20, 52, 6)):
            put(*box)
        put(68, 676, 346, 98, 12); put(78, 686, 326, 81, 80); put(78, 686, 326, 48, 45)
        put(450, 702, 36, 44, -5); put(455, 710, 26, 22, 40)
        put(126, 850, 268, 14, 25)
    return deep


def vending(marks):
    wide, tall, thick = VENDING
    sheet = np.ones((FACE[1], FACE[0] * 2 + FLANK[0]), np.float32)
    foot, back = 0.08, -thick / 2
    for k, kind in enumerate(("station", "plain")):
        clear()
        deep, (w, h) = relief(kind), FACE
        pad = np.pad(deep, 1, mode="edge")
        corner = np.maximum(np.maximum(pad[:-1, :-1], pad[1:, :-1]), np.maximum(pad[:-1, 1:], pad[1:, 1:]))
        v, u = np.mgrid[0 : h + 1, 0 : w + 1]
        points = np.stack([(u / w - 0.5) * wide, foot + (1 - v / h) * tall, thick / 2 - corner], -1).reshape(-1, 3)
        n = (np.arange(h)[:, None] * (w + 1) + np.arange(w)[None]).ravel()
        front = solid(points, np.stack([n, n + w + 1, n + w + 2, n + 1], -1), np.stack([u / w, v / h], -1).reshape(-1, 2))
        # 正面のほかの5面。正面の凹凸にさわらないように、板で囲む
        z = thick / 2
        cuboid(-wide / 2, -wide / 2 + 0.001, foot, foot + tall, back, z); cuboid(wide / 2 - 0.001, wide / 2, foot, foot + tall, back, z)
        cuboid(-wide / 2, wide / 2, foot, foot + 0.001, back, z); cuboid(-wide / 2, wide / 2, foot + tall - 0.001, foot + tall, back, z)
        cuboid(-wide / 2, wide / 2, foot, foot + tall, back, back + 0.001)
        ground()
        shade = bake(front, w, h, 0.6)
        lit = (10, 20, 436, 432) if kind == "station" else (24, 42, 458, 382)  # 棚は中の灯りが照らすので、暗さを弱める
        area = shade[lit[1] : lit[1] + lit[3], lit[0] : lit[0] + lit[2]]
        area[:] = 1 - (1 - area) * 0.6
        sheet[:, k * w : (k + 1) * w] = shade
    clear()
    cuboid(-thick / 2, thick / 2, foot, foot + tall, -wide / 2, wide / 2 - 0.002)
    for x in (-0.3, 0.3):
        for z in (-0.45, 0.45):
            cuboid(x - 0.03, x + 0.03, 0, foot, z - 0.03, z + 0.03)
    z = wide / 2
    side = solid([(-thick / 2, foot, z), (thick / 2, foot, z), (thick / 2, foot + tall, z), (-thick / 2, foot + tall, z)], [(0, 1, 2, 3)], [(0, 1), (1, 1), (1, 0), (0, 0)])
    mark(marks, 10, (thick, wide))
    ground()
    sheet[: FLANK[1], FACE[0] * 2 :] = bake(side, *FLANK, 0.8)
    save("vending-shade", sheet)


def parts_of(name):
    """書き出した部品の [頂点の位置, 三角形の番号] の並び。"""
    data = (SOURCE / name).read_bytes()
    head = int.from_bytes(data[:4], "little")
    at, out = 4 + head, []
    for part in json.loads(data[4 : 4 + head]):
        points = np.frombuffer(data, "<f4", part["points"] * 3, at).reshape(-1, 3)
        faces = np.frombuffer(data, "<u4", part["corners"], at + points.nbytes).reshape(-1, 3)
        at += points.nbytes + faces.nbytes
        out.append((points, faces))
    return out


def crossing():
    wide, high = 256, 512
    sheet = np.ones((high, wide * 2), np.float32)
    (still, still_faces), (bar, bar_faces) = parts_of("crossing.bin")
    # 警報機と遮断機。地面は、レール面から 0.6 m 下
    clear()
    shape = solid(still + [0, 0.6, 0], still_faces)
    x0, x1, z0, z1 = 4.6, 6.6, -4.9, -2.5  # app/crossings.js の FOOT
    foot = solid([(x0, 0.002, z0), (x0, 0.002, z1), (x1, 0.002, z1), (x1, 0.002, z0)], [(0, 1, 2, 3)], [(0, 0), (0, 1), (1, 1), (1, 0)])
    dark = 1 - bake(foot, wide, high, 0.9)
    x, y = (np.minimum(np.arange(n) + 0.5, n - np.arange(n) - 0.5) / n * s for n, s in ((wide, x1 - x0), (high, z1 - z0)))
    edge = np.clip(np.minimum(x[None], y[:, None]) / 0.3, 0, 1)
    sheet[:, wide:] = dark * edge * edge * (3 - 2 * edge)
    bpy.data.objects.remove(foot)
    ground()
    out = [bake_points(shape, 0.5)]
    clear()
    out.append(bake_points(solid(bar, bar_faces), 0.15))
    (APP / "data/crossing-shade.bin").write_bytes((np.clip(np.concatenate(out), 0, 1) * 255).round().astype("u1").tobytes())
    # レールの脇の溝。横 2 m を線路の中心から左右に、縦 1.2 m に敷板1枚。前後に同じ物が続くので、3枚分を焼いて、まん中を使う
    clear()
    across = np.abs((np.arange(wide) + 0.5) / wide * 2 - 1)
    deep = np.zeros((high * 3, wide), np.float32)
    deep[:, (across > 0.46) & (across < 0.535)] = 0.06  # 車輪の通る溝
    deep[:, (across > 0.598) & (across < 0.618)] = 0.05  # 外側のすき間
    deep[:, (across >= 0.535) & (across <= 0.598)] = -0.02  # レールの頭
    joint = np.arange(high * 3) % high
    deep[np.ix_((joint < 4) | (joint >= high - 4), across <= 0.46)] = 0.03  # 敷板の継ぎ目
    pad = np.pad(deep, 1, mode="edge")
    corner = np.maximum(np.maximum(pad[:-1, :-1], pad[1:, :-1]), np.maximum(pad[:-1, 1:], pad[1:, 1:]))
    v, u = np.mgrid[0 : high * 3 + 1, 0 : wide + 1]
    points = np.stack([(u / wide - 0.5) * 2, -corner, (v / high - 1.5) * 1.2], -1).reshape(-1, 3)
    n = (np.arange(high * 3)[:, None] * (wide + 1) + np.arange(wide)[None]).ravel()
    panel = solid(points, np.stack([n, n + wide + 1, n + wide + 2, n + 1], -1), np.stack([u / wide, v / (high * 3)], -1).reshape(-1, 2))
    groove = (1 - bake(panel, wide, high * 3, 0.25))[high : high * 2]
    groove[:, (across >= 0.535) & (across <= 0.598)] = 0
    sheet[:, :wide] = np.clip(groove, 0, 1) ** 0.7 * np.clip((1 - across) / 0.1, 0, 1)
    save("crossing-shade", sheet, 92)


def signal():
    out = []
    for points, faces in parts_of("signal.bin"):
        clear()
        shape = solid(points, faces)
        ground()
        out.append(bake_points(shape, 0.35))
    (APP / "data/signal-shade.bin").write_bytes((np.clip(np.concatenate(out), 0, 1) * 255).round().astype("u1").tobytes())
    size = 128
    clear()
    solid(points, faces)
    foot = solid([(-0.6, 0.002, -0.6), (-0.6, 0.002, 0.6), (0.6, 0.002, 0.6), (0.6, 0.002, -0.6)], [(0, 1, 2, 3)], [(0, 0), (0, 1), (1, 1), (1, 0)])
    away = np.minimum(np.arange(size) + 0.5, size - np.arange(size) - 0.5) / size * 1.2
    edge = np.clip(np.minimum(away[None], away[:, None]) / 0.3, 0, 1)
    save("signal-foot", (1 - bake(foot, size, size, 0.9)) * edge * edge * (3 - 2 * edge), 92)


def shops():
    """店の構えは、穴の開いた壁と地面の所に置いて焼く。看板柱・ポスト・神社は、地面の上だけ。"""
    data = (SOURCE / "shops.bin").read_bytes()
    walls = [part["wheel"] for part in json.loads(data[4 : 4 + int.from_bytes(data[:4], "little")])]
    out = []
    for (points, faces), wall in zip(parts_of("shops.bin"), walls, strict=True):
        clear()
        shape = solid(points, faces)
        ground()
        if wall:
            for x0, x1, y0, y1 in ((-9, -wall, -1, 9), (wall, 9, -1, 9), (-wall, wall, 2.75, 9)):  # 穴の上端は、看板の裏に隠れる
                solid([(x0, y0, -0.02), (x1, y0, -0.02), (x1, y1, -0.02), (x0, y1, -0.02)], [(0, 1, 2, 3)])
        out.append(bake_points(shape, 0.9 if wall else 0.7))
    flat = np.concatenate(out)
    (APP / "data/shops-shade.bin").write_bytes((np.clip(flat, 0, 1) * 255).round().astype("u1").tobytes())
    print("店と神社", len(walls), "種", len(flat), "点 平均", round(float(flat.mean()), 3), flush=True)


def fixture():
    """ホームドアと駅名標。長さの違う物にも使えるように、端からの距離で引く絵にする。"""
    data = json.loads((SOURCE / "fixtures.json").read_text("utf-8"))
    sheets = {k: np.full(v["size"][::-1], float(k == "shade"), np.float32) for k, v in data["sheets"].items()}
    # 升ごとの、さえぎる物を探す距離 (m) と、陰りを消す側（左・右・上・下）
    reach = {"signFace": (0.08, ""), "signTop": (0.12, ""), "signCeil": (1.0, "左上下"), **{f"{k}Floor": (0.7, "下") for k in ("wall", "bar", "panel")}}
    for sample in data["samples"]:
        def place(part):
            points = np.array(part["position"], np.float32).reshape(-1, 3) - (0, sample["base"] or 0, 0)
            return solid(points, np.arange(len(points)).reshape(-1, 3), np.array(part["uv"]).reshape(-1, 2) if part.get("uv") else None)

        for kind, sheet in sheets.items():
            if not sample[kind]["position"]:
                continue
            high, wide = sheet.shape
            for name, (x, y, w, h) in data["sheets"][kind]["cells"].items():
                if not name.startswith(sample["name"]):
                    continue
                clear()
                place({"position": sample["block"]})
                if kind == "dim" and sample["shade"]["position"]:
                    place(sample["shade"])
                target = place(sample[kind])
                if kind == "shade":
                    ground()
                far, sides = reach.get(name, (0.5, ""))
                cell = bake(target, wide, high, far, 3)[y : y + h, x : x + w]
                if kind == "dim":
                    u, v = np.meshgrid((np.arange(w) + 0.5) / w, (np.arange(h) + 0.5) / h)
                    away = np.min([np.ones_like(u), *({"左": u, "右": 1 - u, "上": v, "下": 1 - v}[s] / 0.35 for s in sides)], 0)
                    cell = (1 - cell) ** (0.65 if name.endswith("Floor") else 1) * away * away * (3 - 2 * away)  # ホームの床は明るいので、薄い陰りを強める
                sheet[y : y + h, x : x + w] = cell
                print(name, "平均", round(float(cell.mean()), 3), "最小", round(float(cell.min()), 3), "最大", round(float(cell.max()), 3), flush=True)
    for kind, sheet in sheets.items():
        save(f"fixture-{kind}", sheet, 92)
    out = []
    for points, faces in parts_of("gate.bin"):
        clear()
        shape = solid(points, faces)
        ground()
        out.append(bake_points(shape, 0.2))
    flat = np.concatenate(out)
    (APP / "data/gate-shade.bin").write_bytes((np.clip(flat, 0, 1) * 255).round().astype("u1").tobytes())
    print("扉", len(flat), "点 平均", round(float(flat.mean()), 3), flush=True)


setup()
for name, work in (("crossing", crossing), ("signal", signal), ("fixture", fixture), ("shops", shops)):
    if not ONLY or name in ONLY:
        work()
if ONLY:
    sys.exit()
marks = np.zeros((MARK[1] * MARKS[1], MARK[0] * MARKS[0]), np.float32)
cars(marks)
scooter(marks)
vending(marks)
save("contact", marks, 92)
