"""歩く人物の VRM から、画面で使うものだけを残した軽いファイルを作る。

使い方: uv run --no-project --with numpy --with pillow python -I scripts/slim_avatar.py models/ningen.vrm models/ningen-web.vrm

外すもの: 表情の変形、揺れもの、凹凸や発光の画像、サムネイル、トゥーン表示の設定（どれも app/avatar.js では使わない）
縮めるもの: 色の画像は長辺 1024 の WebP に、頂点の番号・骨の番号と重み・法線は少ないバイト数に
作者と使用条件（VRMC_vrm の meta）は、そのまま残す。
"""

import io
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image

LONGEST = 1024
TYPES = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def main():
    source, target = Path(sys.argv[1]), Path(sys.argv[2])
    raw = source.read_bytes()
    length = struct.unpack_from("<I", raw, 12)[0]
    doc, data = json.loads(raw[20 : 20 + length]), raw[28 + length :]
    views, accessors, blob, made = [], [], bytearray(), {}

    def store(payload, **extra):
        blob.extend(b"\0" * (-len(blob) % 4))
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(payload), **extra})
        blob.extend(payload)
        return len(views) - 1

    def read(index):
        a = doc["accessors"][index]
        view, kind, width = doc["bufferViews"][a["bufferView"]], np.dtype(TYPES[a["componentType"]]), WIDTH[a["type"]]
        start, stride = view.get("byteOffset", 0) + a.get("byteOffset", 0), view.get("byteStride", kind.itemsize * width)
        rows = np.ndarray((a["count"], width), kind, data, start, (stride, kind.itemsize))
        return a, rows.copy()

    def put(index, use):
        """accessor を写す。同じものは1度だけ書く。"""
        if (index, use) in made:
            return made[index, use]
        a, rows = read(index)
        new, extra = {"count": a["count"], "type": a["type"]}, {}
        if use == "indices":
            rows = rows.astype(np.uint16 if rows.max() < 65535 else np.uint32)
            extra = {"target": 34963}
        elif use == "JOINTS_0":
            assert rows.max() < 256
            rows = rows.astype(np.uint8)
        elif use == "WEIGHTS_0":  # 合計がちょうど 255 になるよう、いちばん大きい重みで調整する
            fine = np.round(rows / rows.sum(1, keepdims=True) * 255).astype(int)
            fine[np.arange(len(fine)), fine.argmax(1)] += 255 - fine.sum(1)
            rows, new["normalized"] = fine.astype(np.uint8), True
        elif use == "NORMAL":  # 4 バイトにそろえるため、1 バイト余らせる
            rows, new["normalized"] = np.pad(np.round(rows * 127).astype(np.int8), ((0, 0), (0, 1))), True
            extra = {"byteStride": 4}
        if use == "POSITION":
            new |= {"min": a["min"], "max": a["max"]}
        if use not in ("indices", "matrices"):
            extra["target"] = 34962
        code = next(k for k, v in TYPES.items() if np.dtype(v) == rows.dtype)
        accessors.append({"bufferView": store(rows.tobytes(), **extra), "componentType": code, **new})
        made[index, use] = len(accessors) - 1
        return made[index, use]

    for mesh in doc["meshes"]:
        mesh.pop("weights", None)
        mesh.pop("extras", None)
        for p in mesh["primitives"]:
            p.pop("targets", None)
            p.pop("extras", None)
            p["indices"] = put(p["indices"], "indices")
            p["attributes"] = {k: put(v, k) for k, v in p["attributes"].items()}
    for skin in doc["skins"]:
        skin["inverseBindMatrices"] = put(skin["inverseBindMatrices"], "matrices")

    images, textures = [], []
    for material in doc["materials"]:
        look = material["pbrMetallicRoughness"]
        old = look["baseColorTexture"]
        texture = doc["textures"][old["index"]]
        view = doc["bufferViews"][doc["images"][texture["source"]]["bufferView"]]
        start = view.get("byteOffset", 0)
        picture = Image.open(io.BytesIO(data[start : start + view["byteLength"]])).convert("RGBA")
        scale = min(1, LONGEST / max(picture.size))
        if scale < 1:
            picture = picture.resize([round(v * scale) for v in picture.size], Image.Resampling.LANCZOS)
        out = io.BytesIO()
        picture.save(out, "WEBP", quality=90, method=6, exact=True)
        images.append({"bufferView": store(out.getvalue()), "mimeType": "image/webp"})
        textures.append({"sampler": texture.get("sampler"), "extensions": {"EXT_texture_webp": {"source": len(images) - 1}}})
        if textures[-1]["sampler"] is None:
            del textures[-1]["sampler"]
        look["baseColorTexture"] = {"index": len(textures) - 1}
        for name in ("normalTexture", "emissiveTexture", "emissiveFactor", "occlusionTexture", "extras"):
            material.pop(name, None)
        material["extensions"] = {"KHR_materials_unlit": {}}

    vrm = doc["extensions"]["VRMC_vrm"]
    vrm["meta"].pop("thumbnailImage", None)
    doc["extensions"] = {"VRMC_vrm": {k: vrm[k] for k in ("specVersion", "meta", "humanoid")}}
    doc["extensionsUsed"] = ["VRMC_vrm", "KHR_materials_unlit", "EXT_texture_webp", "KHR_mesh_quantization"]
    doc["extensionsRequired"] = ["EXT_texture_webp", "KHR_mesh_quantization"]
    blob.extend(b"\0" * (-len(blob) % 4))
    doc |= {"bufferViews": views, "accessors": accessors, "images": images, "textures": textures, "buffers": [{"byteLength": len(blob)}]}
    text = json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    target.write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(blob)) + struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(blob), b"BIN\0") + blob)
    print(f"{len(raw):,} -> {target.stat().st_size:,} bytes（画像 {sum(views[i['bufferView']]['byteLength'] for i in images):,}）")


main()
