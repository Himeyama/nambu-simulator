"""mint.gg の車のモデル（CC0）を、近く・中ほど・遠く用の3段階に軽くする。続きは pack_cars.py。

  blender -b --factory-startup -P scripts/slim_cars.py -- 元のGLBのフォルダー 出力先

元のファイルは https://mint.gg/free-3d-models/download/名前.glb から取る。名前は pack_cars.py の CARS にある。
"""
import math
import sys
from pathlib import Path

import bpy
import numpy as np

LEVELS = [9000, 3800, 1500]  # 三角形の数


def dump(mesh):
    """三角形の角ごとの位置・面の向き・絵の座標。"""
    mesh.calc_loop_triangles()
    loops = np.empty(len(mesh.loop_triangles) * 3, int)
    mesh.loop_triangles.foreach_get("loops", loops)
    of = np.empty(len(mesh.loops), int)
    mesh.loops.foreach_get("vertex_index", of)
    position = np.empty(len(mesh.vertices) * 3)
    mesh.vertices.foreach_get("co", position)
    normal = np.empty(len(mesh.loops) * 3)
    mesh.corner_normals.foreach_get("vector", normal)
    uv = np.empty(len(mesh.loops) * 2)
    mesh.uv_layers[0].uv.foreach_get("vector", uv)
    return np.hstack([position.reshape(-1, 3)[of[loops]], normal.reshape(-1, 3)[loops], uv.reshape(-1, 2)[loops]]).astype("f4")


source, target = map(Path, sys.argv[sys.argv.index("--") + 1:])
target.mkdir(exist_ok=True)
for file in sorted(source.rglob("*.glb")):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(file), merge_vertices=True)
    body = next(o for o in bpy.context.scene.objects if o.type == "MESH")
    bpy.context.view_layer.objects.active = body
    body.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    count, levels = len(body.data.polygons), {"full": dump(body.data)}
    for i, goal in enumerate(LEVELS):
        thin = body.modifiers.new("thin", "DECIMATE")
        thin.ratio = goal / count
        mesh = bpy.data.meshes.new_from_object(body.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        body.modifiers.remove(thin)
        if "custom_normal" in mesh.attributes:
            mesh.attributes.remove(mesh.attributes["custom_normal"])
        mesh.shade_smooth()
        mesh.set_sharp_from_angle(angle=math.radians(38))
        levels[f"level{i}"] = dump(mesh)
    for image in bpy.data.images:
        if image.size[0] and image.name in ("diffuse", "orm"):
            image.file_format = "PNG"
            image.save(filepath=str(target / f"{file.stem}-{image.name}.png"))
    np.savez(target / f"{file.stem}.npz", **levels)
    print("車", file.stem, [len(v) // 3 for v in levels.values()])
