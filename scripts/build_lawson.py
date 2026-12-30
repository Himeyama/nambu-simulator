"""ローソンの看板の絵 app/logos/lawson-can.svg を作る。くびれた青い板に、白い縁・LAWSON・STATION・牛乳缶。

使い方: uv run --no-project --with svgpathtools python -I -X utf8 scripts/build_lawson.py app/logos/lawson.svg app/logos/lawson-can.svg
割合は、看板を写した写真 https://commons.wikimedia.org/wiki/File:Lawson_Station_sign_(3067315503).jpg から、傾きを直して測った。
S・A・O・N・L・W は lawson.svg の字形、T と I は同じ太さの線で作る。
"""

import math
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

from svgpathtools import parse_path
from svgpathtools.path import transform
from svgpathtools.parser import parse_transform

BLUE, WHITE = "#0b5fc0", "#ffffff"
RADIUS = 1530  # 上下の縁の丸み
WIDE = 1.2  # 字を横に広げる割合
STROKE = 0.2  # 字の線の太さの、高さに対する割合


def letters(path):
    """lawson.svg の字を、左から順に、高さ 1・下端 0・左端 0 にそろえた [形, 幅]。"""
    found = []

    def walk(node, matrix):
        own = matrix @ parse_transform(node.get("transform", ""))
        if node.tag.endswith("}path") and not node.get("id", "").startswith("clip"):
            shape = transform(parse_path(node.get("d")), own)
            found.append(shape)
        for child in node:
            if not child.tag.endswith(("}defs", "}clipPath", "}metadata")):
                walk(child, own)

    walk(ET.parse(path).getroot(), parse_transform(""))
    out = []
    for shape in sorted(found, key=lambda s: s.bbox()[0]):
        x0, x1, y0, y1 = shape.bbox()
        k = 1 / (y1 - y0)
        out.append((shape.translated(complex(-x0, -y1)).scaled(k, k, 0j), (x1 - x0) * k))
    return out


def block(*boxes):
    return parse_path(" ".join(f"M{a},{b} H{c} V{d} H{a} Z" for a, b, c, d in boxes))


def main():
    L, A, W, S, O, N = letters(sys.argv[1])
    s = STROKE
    t = (block((0, -1, 1.24, -1 + s), (0, -1, s * 0.8, -0.58), (1.24 - s * 0.8, -1, 1.24, -0.58), (0.62 - s * 0.6, -1, 0.62 + s * 0.6, 0), (0.3, -s * 0.85, 0.94, 0)), 1.24)
    i = (block((0, -1, 0.62, -1 + s * 0.85), (0.31 - s * 0.6, -1, 0.31 + s * 0.6, 0), (0, -s * 0.85, 0.62, 0)), 0.62)

    def word(glyphs, half, high, top):
        """字を、縁の丸みに沿って並べる。half は半分の幅、high は字の高さ、top は中央の字の下端の y（下の段では向きが逆）。"""
        total = sum(w for _, w in glyphs)
        gap = (2 * half / high - total * WIDE) / (len(glyphs) - 1)
        x, out = -half, []
        for shape, w in glyphs:
            wide = w * high * WIDE
            middle = x + wide / 2
            angle = math.degrees(middle / RADIUS) * (1 if top < 0 else -1)
            y = top + (1 if top < 0 else -1) * middle**2 / (2 * RADIUS)
            out.append(shape.scaled(high * WIDE, high, 0j).translated(complex(-wide / 2, 0)).rotated(angle, 0j).translated(complex(middle, y)).d())
            x += wide + gap * high
        return " ".join(out)

    def plate(inset):
        # 角の座標。inset だけ内側
        a, b, w = 390 - inset * 1.25, 245 - inset * 0.9, 297 - inset * 1.08
        r = RADIUS
        return f"M{-a},{-b} A{r},{r} 0 0 1 {a},{-b} L{w},0 L{a},{b} A{r},{r} 0 0 1 {-a},{b} L{-w},0 Z"

    can = (
        "M-47,-121 C-30,-126 30,-126 47,-121 C49,-112 41,-108 41,-98 C41,-90 49,-86 51,-76 L-51,-76 C-49,-86 -41,-90 -41,-98 C-41,-108 -49,-112 -47,-121 Z "
        "M-51,-71 L51,-71 C88,-55 109,-22 109,22 L109,138 C109,150 103,154 92,155 C40,161 -40,161 -92,155 C-103,154 -109,150 -109,138 L-109,22 C-109,-22 -88,-55 -51,-71 Z"
    )
    # 取っ手と、その根元の留め具
    handle = "M-61,-82 L-83,-139 C-84,-144 -80,-147 -74,-148 C-30,-154 30,-154 74,-148 C80,-147 84,-144 83,-139 L61,-82"
    clip = " ".join(f"M{k * 50},-74 L{k * 78},-65 L{k * 86},-86 L{k * 66},-93 Z" for k in (-1, 1))
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-392 -297 784 594">\n<path fill="{BLUE}" d="{plate(0)}"/>\n'
        f'<path fill="{WHITE}" fill-rule="evenodd" d="{plate(11)} {plate(34)}"/>\n'
        f'<path fill="{WHITE}" d="{word([L, A, W, S, O, N], 290, 62, -172)}"/>\n<path fill="{WHITE}" d="{word([S, t, A, t, i, O, N], 300, 62, 236)}"/>\n'
        f'<path fill="{WHITE}" d="{can} {clip}"/>\n<path fill="none" stroke="{WHITE}" stroke-width="11" stroke-linejoin="round" d="{handle}"/>\n</svg>\n'
    )
    svg = re.sub(r"-?\d+\.\d{3,}(?:e-?\d+)?", lambda m: f"{float(m[0]):.2f}", svg)
    Path(sys.argv[2]).write_text(svg, "utf-8")
    print(len(svg), "バイト")


main()
