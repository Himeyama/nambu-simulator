"""宿河原駅の周りの店の建物を app/data/storefronts.json に書き、文字の看板を app/signs/ に描く。

使い方: uv run --no-project --with pillow --with numpy --with shapely --with resvg-py python -I -X utf8 scripts/build_storefronts.py app
店の建物と重なる街の建物 (PLATEAU) は切り取って app/data/storefronts-cut.json に書き、替える店構え (shops.json) もそこに並べる。
作った後に scripts/bake_storefronts.py で1棟ずつ陰影を焼き、app/storefronts.js の VERSION を上げる。

建物は、壁の面の上の座標で書く。s は客から見て右への寄り、y は店の前の地面からの高さ、d は壁から手前への出 (m)。
色と作りはストリートビューの昼の写真、並びは撮った動画から。寸法は写真から目で測った推定。
"""

import io
import json
import math
import sys
from pathlib import Path

import numpy as np
import resvg_py
import shapely
from PIL import Image, ImageDraw, ImageFont

APP = Path(sys.argv[1])
FONTS = Path("C:/Windows/Fonts")


def font(size, weight=700, serif=False):
    f = ImageFont.truetype(str(FONTS / ("NotoSerifJP-VF.ttf" if serif else "NotoSansJP-VF.ttf")), size)
    f.set_variation_by_axes([weight])
    return f


def board(name, w, h, fill, draw):
    im = Image.new("RGBA", (w, h), fill)
    draw(ImageDraw.Draw(im))
    im.save(APP / "signs" / f"{name}.webp", quality=92)


def text(g, xy, t, size, fill, width=None, weight=700, serif=False, anchor="mm"):
    f = font(size, weight, serif)
    if width and g.textlength(t, f) > width:
        f = font(int(size * width / g.textlength(t, f)), weight, serif)
    g.text(xy, t, font=f, fill=fill, anchor=anchor)


def mark(g, cx, cy, r, fill):
    """川崎信用金庫の、花びらを放射状に並べた印。"""
    import math

    for i in range(8):
        a = i * math.pi / 4
        g.line([(cx + math.cos(a) * r * 0.22, cy + math.sin(a) * r * 0.22), (cx + math.cos(a) * r * 0.9, cy + math.sin(a) * r * 0.9)], fill=fill, width=int(r * 0.2))
        x, y = cx + math.cos(a) * r * 0.86, cy + math.sin(a) * r * 0.86
        g.ellipse([x - r * 0.15, y - r * 0.15, x + r * 0.15, y + r * 0.15], fill=fill)


BLUE, RED = "#3a4f9e", "#c8343c"


def signs():
    def roof(g):
        g.rectangle([0, 0, 239, 319], fill="#f2f1ec")
        mark(g, 120, 160, 96, RED)
        text(g, (745, 165), "川崎信用金庫", 190, "#ffffff", 950, 800, True)

    board("kawashin_roof", 1280, 320, BLUE, roof)

    def side(g):
        g.rectangle([0, 0, 127, 150], fill="#f2f1ec")
        mark(g, 64, 76, 52, RED)
        for i, c in enumerate("川崎信用金庫"):
            text(g, (64, 215 + i * 104), c, 92, "#ffffff", weight=800, serif=True)

    board("kawashin_side", 128, 840, BLUE, side)

    def canopy(g):
        text(g, (400, 45), "川崎信用金庫", 62, "#d9d6d0", weight=800, serif=True)
        text(g, (400, 118), "宿河原支店", 56, "#d9d6d0", weight=800, serif=True)

    board("kawashin_canopy", 800, 160, (0, 0, 0, 0), canopy)

    def window(g):
        for i, (c, col) in enumerate(zip("給与年金かわしんへ"[:8], ["#3a4f9e", "#c8343c", "#3d8a55", "#3d8a55", "#3a4f9e", "#3a4f9e", "#3a4f9e", "#3a4f9e"])):
            x, y = 8 + (i % 4) * 124, 8 + (i // 4) * 124
            g.rectangle([x, y, x + 112, y + 112], fill="#eeeee8")
            text(g, (x + 56, y + 56), c, 82, col, weight=800)

    board("kawashin_window", 504, 256, (0, 0, 0, 0), window)

    def toyo(g):
        for i, c in enumerate("東洋宅建社"):
            text(g, (200 + i * 156, 82), c, 104, "#2b211d", weight=900, serif=True)

    board("toyo_takkensha_sign", 1024, 164, "#d6d3ca", toyo)

    def itoudo(g):
        for i, c in enumerate("伊東堂"):
            text(g, (150 + i * 215, 90), c, 140, "#f1ede6", weight=900, serif=True)

    board("itoudo_sign", 730, 180, "#3c3232", itoudo)

    def create(g):
        text(g, (110, 108), "薬", 170, "#c92531", weight=900)
        text(g, (505, 112), "CREATE", 170, "#1d2f66", 580, 900)

    board("create_letters", 800, 220, (0, 0, 0, 0), create)

    def toshiba(g):
        for y in (70, 205):
            g.rectangle([0, y, 1024, y + 30], fill="#bf3b41")
        g.rectangle([130, 20, 700, 140], fill="#d8d9d8")
        text(g, (415, 80), "TOSHIBA", 128, "#c42c33", 540, 900)
        g.rectangle([0, 190, 430, 250], fill="#a8333a")
        text(g, (215, 220), "TEL 933-7898", 52, "#f3f1ec", 400, 700)

    board("toshiba_wall", 1024, 256, "#d8d9d8", toshiba)

    def shutter(g):
        text(g, (256, 120), "TOSHIBA", 110, "#c42c33", 470, 900)
        g.rectangle([0, 300, 512, 345], fill="#c42c33")

    board("toshiba_shutter", 512, 384, (0, 0, 0, 0), shutter)

    def vertical(g):
        for i, c in enumerate("㈱松電社"):
            text(g, (48, 62 + i * 112), c, 76, "#1d55a8", weight=800)

    board("matsudensha_vertical", 96, 480, "#f4f4f0", vertical)

    def flag(g):
        for i, c in enumerate("補聴器"):
            text(g, (80, 80 + i * 130), c, 112, "#1d55a8", weight=900)
        text(g, (80, 460), "取り扱い店", 30, "#1d55a8", weight=700)

    board("hearing_aid_flag", 160, 500, "#f0d75a", flag)


def logo(name, width=1200):
    return Image.open(io.BytesIO(bytes(resvg_py.svg_to_bytes(svg_path=str(APP / "logos" / f"{name}.svg"), width=width)))).convert("RGBA")


def row_signs():
    """ローソン・三井住友銀行・郵便局・まいばすけっとの看板。"""
    blue = "#1a74c6"
    im = Image.new("RGBA", (1984, 120), blue)
    g = ImageDraw.Draw(im)
    g.rectangle([1230, 0, 1790, 119], fill="#f4f5f2")  # LAWSON の白い所は、西の端寄り
    word = logo("lawson")
    word.thumbnail((500, 84))
    im.paste(word, (1510 - word.width // 2, 60 - word.height // 2), word)
    for y in (0, 108):
        g.rectangle([0, y, 1984, y + 11], fill="#f4f5f2")
    text(g, (1887, 60), "LAWSON", 40, "#f4f5f2", 160, 900, True)
    im.save(APP / "signs" / "lawson_band.webp", quality=92)

    mark_ = logo("smbc")
    panel = mark_.crop((0, 0, mark_.width, mark_.height * 135 // 256))
    name = mark_.crop((0, mark_.height * 165 // 256, mark_.width, mark_.height))
    im = Image.new("RGBA", (1100, 140), "#f2f3ef")
    ImageDraw.Draw(im).rectangle([0, 0, 459, 139], fill="#004831")
    panel.thumbnail((430, 120))
    im.paste(panel, (230 - panel.width // 2, 70 - panel.height // 2), panel)
    name.thumbnail((590, 100))
    im.paste(name, (780 - name.width // 2, 70 - name.height // 2), name)
    im.save(APP / "signs" / "smbc_front.webp", quality=92)

    def post(g):
        text(g, (512, 70), "川崎宿河原郵便局", 110, "#23252b", 1000, 800)
        text(g, (512, 168), "POST OFFICE", 46, "#23252b", weight=800)

    board("post_name", 1024, 200, (0, 0, 0, 0), post)
    im = logo("post", 600)
    back = Image.new("RGBA", (660, 200), "#f4f4f1")
    back.paste(im, (30, (200 - im.height) // 2), im)
    back.save(APP / "signs" / "post_logo.webp", quality=92)
    board("mybasket_letters", 900, 130, (0, 0, 0, 0), lambda g: text(g, (450, 65), "まいばすけっと", 124, "#c62b2f", 880, 900))


def guide_signs():
    """広場の角の、緑の案内板。多摩川・緑化センター・藤子・F・不二雄ミュージアム。"""
    boards = [("guide_tama", "Tama River", "多摩川", "570m", "타마가와   多摩川", False),
              ("guide_green", "Green Center", "緑化センター", "600m", "녹화센터   绿化中心", True),
              ("guide_fujiko", "Fujiko-F-Fujio Museum", "藤子・F・不二雄ミュージアム", "1.3km", "후지코・F・후지오 뮤지엄   藤子・F・不二雄博物馆", True)]
    for name, english, japanese, far, small, right in boards:
        im = Image.new("RGBA", (1100, 300), "#4a5a46")
        g = ImageDraw.Draw(im)
        g.rectangle([6, 6, 1093, 293], outline="#c9cfc4", width=4)
        ax, x0 = (990, 30) if right else (110, 220)
        g.ellipse([ax - 85, 62, ax + 85, 232], fill="#eef0ea")
        d = 1 if right else -1
        g.line([(ax - 55 * d, 147), (ax + 40 * d, 147)], fill="#2f5f9e", width=22)
        g.line([(ax + 5 * d, 105), (ax + 52 * d, 147), (ax + 5 * d, 189)], fill="#2f5f9e", width=22, joint="curve")
        middle = x0 + 430 if right else 640
        text(g, (middle, 55), english, 52, "#f0f2ec", 780, 500)
        text(g, (middle, 140), japanese, 112, "#ffffff", 820, 800)
        f = ImageFont.truetype(str(FONTS / "malgun.ttf"), 34)
        g.text((middle + 80, 232), small, font=f, fill="#e4e7e0", anchor="mm")
        bx = 40 if right else 900
        g.rounded_rectangle([bx, 205, bx + 165, 268], radius=30, fill="#f2f3ee")
        text(g, (bx + 82, 236), far, 48, "#20241f", 150, 700)
        im.save(APP / "signs" / f"{name}.webp", quality=92)

    def big(g):
        text(g, (170, 62), "こころの宿", 46, "#ffffff", 300, 700)
        text(g, (480, 112), "庄や", 190, "#ffffff", 420, 900, True)
        text(g, (990, 75), "宿河原店", 70, "#ffffff", 440, 800)
        text(g, (990, 165), "3F 御宴会承ります", 46, "#f2d84a", 440, 700)

    board("shoya_big", 1280, 220, "#1d56b0", big)
    board("parking_ban", 96, 420, "#f4f4ef", lambda g: [text(g, (48, 58 + i * 100), c, 76, "#1b1b1b", weight=800) for i, c in enumerate("駐車禁止")])


class Shop:
    def __init__(self, at, n, wide):
        self.d = {"at": at, "n": n, "wide": wide, "boxes": [], "panes": [], "boards": []}
        self.half = wide / 2

    def box(self, s0, s1, y0, y1, d0, d1, tint):
        self.d["boxes"].append([round(v, 3) for v in (s0, s1, y0, y1, d0, d1)] + [tint])

    def board(self, img, w, h, s, y, d):
        self.d["boards"].append([img, w, h, round(s, 3), y, d])

    def shutter(self, s0, s1, top, tint="#b9bcbc", bar="#8d9192", d=0.24, y=0):
        self.box(s0, s1, y, top, d, d + 0.05, tint)
        k = y + 0.15
        while k < top - 0.03:
            self.box(s0, s1, k, k + 0.022, d + 0.05, d + 0.07, bar)
            k += 0.14

    def glass(self, s0, s1, top, frame, d=0.24, y=0, every=1.1):
        self.box(s0, s1, y, top, d, d + 0.02, "#46535a")
        self.d["panes"].append([round(s0, 3), round(s1, 3), y + 0.08, top - 0.08, d + 0.05])
        count = max(1, round((s1 - s0) / every))
        for i in range(count + 1):
            s = s0 + (s1 - s0) * i / count
            self.box(s - 0.035, s + 0.035, y, top, d, d + 0.1, frame)
        self.box(s0, s1, top - 0.09, top, d, d + 0.11, frame)
        self.box(s0, s1, y, y + 0.09, d, d + 0.11, frame)

    def window(self, s, y, w, h, frame="#4a4c50", d=0.24):
        self.glass(s - w / 2, s + w / 2, y + h, frame, d, y, 0.8)

    def rail(self, s0, s1, y, d, tint="#5c5e62"):
        self.box(s0, s1, y + 0.9, y + 0.96, d, d + 0.05, tint)
        k = s0
        while k <= s1:
            self.box(k, k + 0.03, y, y + 0.9, d, d + 0.03, tint)
            k += 0.18


def shops():
    out = {}

    # 川崎信用金庫 宿河原支店。白いタイルの3階、屋上の大看板、こげ茶のひさし
    s = out["kawashin"] = Shop([-29.4, -2.7], [-0.952, 0.307], 6.5)
    h = s.half
    s.box(-h, h, 0, 8.45, 0, 0.24, "#dcdbd6")
    k = 0.5
    while k < 8.4:  # タイルの目地
        s.box(-h, h, k, k + 0.012, 0.24, 0.245, "#bcbbb6")
        k += 0.45
    for x, w in [(-1.25, 2.5), (1.68, 2.05)]:
        s.window(x, 4.85, w, 1.8)
    s.board("kawashin_window", 2.3, 1.17, -1.25, 5.2, 0.33)
    s.box(-1.6, h, 3.0, 4.1, 0.24, 1.0, "#3e3534")
    s.board("kawashin_canopy", 3.6, 0.72, 0.9, 3.19, 1.01)
    s.box(-2.95, -2.1, 0.75, 1.9, 0.24, 0.27, "#6c5d52")  # 銘板
    s.glass(-1.3, 0.35, 3.0, "#8e9193", 0.24, 0.75)
    s.box(-1.3, 0.35, 0, 0.75, 0.24, 0.3, "#c9c8c2")
    s.box(0.55, 2.95, 2.35, 3.0, 0.24, 0.34, "#2f3f8c")
    s.board("kawashin_atm_front", 2.35, 0.48, 1.75, 2.43, 0.35)
    s.glass(0.55, 2.95, 2.35, "#8e9193", every=0.6)
    s.box(-h, h, 8.45, 8.55, 0, 0.35, "#b9b8b2")
    for x in (-2.4, 0, 2.4):
        s.box(x - 0.05, x + 0.05, 8.55, 8.75, 0.15, 0.25, "#777a7c")
    s.box(-2.95, 2.95, 8.7, 10.2, 0.1, 0.3, "#e8e8e4")
    s.board("kawashin_roof", 5.8, 1.45, 0, 8.73, 0.31)
    s.box(2.85, 3.3, 3.95, 7.0, 0.24, 0.75, "#e8e8e4")
    s.board("kawashin_side", 0.44, 2.9, 3.075, 4.02, 0.76)

    # 東洋宅建社（右）と、左隣の白い2階建て。格子戸とベランダ、2階の窓
    s = out["toyo"] = Shop([-31.95, -11.15], [-0.946, 0.323], 8.8)
    h = s.half
    s.box(-h, 0, 0, 6.6, 0, 0.24, "#e6e3da")
    s.box(0, h, 0, 7.2, 0, 0.24, "#d8d2c4")
    s.box(-h, 0, 2.7, 3.0, 0.24, 0.6, "#c9c4b8")
    s.window(-2.2, 3.8, 2.6, 1.5)
    s.rail(-3.7, -0.7, 3.6, 0.5)
    s.glass(-4.1, -2.3, 2.3, "#d9cfae", 0.24, 0, 0.6)
    x = -4.1
    while x < -2.3:  # 格子戸の桟
        s.box(x, x + 0.03, 0.1, 2.2, 0.34, 0.37, "#e8e0c4")
        x += 0.14
    s.glass(-2.0, -0.3, 2.3, "#3f4246", 0.24, 0.9, 0.5)
    x = -2.0
    while x < -0.3:
        s.box(x, x + 0.03, 0.95, 2.25, 0.34, 0.37, "#8d9092")
        x += 0.11
    s.box(-2.1, -0.2, 0, 0.9, 0.24, 0.3, "#4b4e50")
    s.box(0, h, 2.75, 3.75, 0.24, 0.36, "#d6d3ca")
    s.board("toyo_takkensha_sign", 4.0, 0.64, 2.2, 2.93, 0.37)
    s.box(0, h, 3.8, 3.9, 0.24, 0.55, "#b5ada0")
    s.window(2.2, 4.3, 2.8, 1.7)
    s.rail(0.6, 3.8, 4.1, 0.5)
    s.box(0, 0.6, 0, 2.7, 0.24, 0.28, "#4a4238")
    s.box(3.8, h, 0, 2.7, 0.24, 0.28, "#4a4238")
    s.shutter(0.6, 3.8, 2.6, "#8f9294", "#c3c5c5")
    for x in (1.6, 2.8):
        s.box(x - 0.04, x + 0.04, 0, 2.6, 0.31, 0.35, "#cfd1d0")

    # クリーニング。上いっぱいの看板、緑の枠の入口、右は石張り
    s = out["cleaning"] = Shop([-37.72, -21.01], [0.433, 0.901], 7)
    h = s.half
    s.box(-h, h, 0, 6.9, 0, 0.24, "#7d786e")
    s.box(1.9, h, 0, 6.9, 0.24, 0.3, "#b3a999")
    for i in range(22):
        y = 0.2 + i * 0.3
        s.box(1.9, h, y, y + 0.02, 0.3, 0.31, "#857c6e")
    s.window(2.7, 4.2, 0.9, 1.3, "#d8d8d4", 0.31)
    s.board("cleaning_facade", 5.2, 4.1, -0.85, 2.65, 0.28)
    s.glass(-3.2, 1.6, 2.55, "#4fae3a")
    s.box(-h, 1.9, 2.55, 2.68, 0.24, 0.55, "#3f9a35")
    s.glass(2.2, 3.2, 2.4, "#d8d8d4")
    s.board("cleaning_banners", 0.6, 2.0, -3.0, 0.3, 0.4)
    s.box(0.95, 1.75, 0, 1.75, 0.36, 0.55, "#2f8f3c")
    s.board("cleaning_vertical", 0.75, 1.3, 1.35, 0.35, 0.56)

    # 伊東堂。薄紫の枠に茶色のルーバーと窓が並ぶ4階建て
    s = out["itoudo"] = Shop([-45.52, -17.84], [0.229, 0.973], 6)
    h = s.half
    s.box(-h, h, 0, 11.5, 0, 0.24, "#b7929c")
    s.box(-h + 0.25, h - 1.1, 3.9, 10.6, 0.24, 0.26, "#38383c")
    for y0 in (3.9, 6.15, 8.4):
        for i in range(6):
            y = y0 + 1.3 + i * 0.16
            s.box(-h + 0.25, h - 1.1, y, y + 0.07, 0.26, 0.42, "#8a7566")
        for i in range(5):
            x = -h + 0.25 + i * (6 - 1.35) / 4
            s.box(x - 0.03, x + 0.03, y0, y0 + 2.25, 0.26, 0.45, "#6d5c52")
    s.box(-h, h - 1.0, 2.75, 3.75, 0.24, 0.45, "#3c3232")
    s.board("itoudo_sign", 3.65, 0.9, -0.5, 2.8, 0.46)
    s.glass(-h + 0.2, h - 1.2, 2.65, "#54504c")
    s.box(h - 0.85, h - 0.15, 0, 2.3, 0.24, 0.3, "#8f929a")

    # タイシンとカルチャーセンター（昼の写真で確かめていない）
    s = out["taishin"] = Shop([-51.62, -14.31], [0.414, 0.91], 5.4)
    h = s.half
    s.box(-h, h, 0, 6.8, 0, 0.24, "#d9ccb9")
    s.shutter(-h + 0.5, h - 0.5, 2.35, "#dcddda", "#aeb0ae")
    s.board("taishin_sign", 2.8, 1.5, 0, 2.45, 0.27)
    s.board("culture_center_window", 5.0, 2.03, 0, 4.4, 0.27)

    # まいばすけっと。赤れんがのビルの1階。白い幕板に赤い字、赤い枠の入口、右に階段
    s = out["mybasket"] = Shop([-26.8, -27.0], [0.108, 0.994], 9.2)
    h = s.half
    s.box(-h, h, 0, 9.8, 0, 0.24, "#7d3d3b")
    for x in (-2.9, 0.1, 3.0):
        s.window(x, 4.6, 2.4, 1.5, "#d5d6d2")
        s.window(x, 7.3, 2.4, 1.3, "#d5d6d2")
    s.box(-h, h - 0.9, 2.55, 4.0, 0.24, 0.75, "#e9e7e0")
    s.box(-h, h - 0.9, 2.72, 2.8, 0.75, 0.76, "#4f9a74")
    s.board("mybasket_letters", 4.4, 0.64, -1.3, 3.02, 0.77)
    s.glass(-3.1, 2.2, 2.45, "#b92d2f", 0.24, 0, 0.9)
    s.box(-3.1, 2.2, 2.0, 2.45, 0.34, 0.4, "#b92d2f")
    s.box(2.4, 3.5, 0, 2.55, 0.24, 0.7, "#e2e0da")
    s.box(3.65, h - 0.1, 0, 2.6, 0.24, 0.26, "#2a2624")
    for i in range(3):
        x = 0.1 + i * 0.75
        for k, col in enumerate(("#c8483c", "#d6b23e", "#e3e1da")):
            s.box(x, x + 0.62, 0.25 + k * 0.38, 0.5 + k * 0.38, 0.85, 1.15, col)
        for k in (x, x + 0.6):
            s.box(k, k + 0.02, 0, 1.55, 1.12, 1.15, "#b9bbbb")

    # 宿河原薬局。ベージュの小さなタイルのビルの1階。2階は引っ込んだバルコニー、右の角に緑の看板と吊り看板
    s = out["pharmacy"] = Shop([-100.8, 0.0], [0.134, 0.99], 7.5)
    h = s.half
    s.box(-h, h, 0, 2.75, 0, 0.24, "#c9bfae")
    s.box(-h, h, 2.75, 3.95, 0, 0.24, "#cfc5b4")
    s.box(-h, -h + 0.5, 3.95, 6.3, 0, 0.24, "#cfc5b4")  # バルコニーの両脇の壁
    s.box(h - 1.6, h, 3.95, 6.3, 0, 0.24, "#cfc5b4")
    s.box(-h, h, 6.3, 10.9, 0, 0.24, "#cfc5b4")
    s.box(-h + 0.5, h - 1.6, 3.95, 6.3, -0.4, 0.02, "#6f685e")  # 奥まった所の影
    s.glass(-h + 0.9, h - 2.4, 6.0, "#4a4844", 0.02, 3.95, 1.3)
    s.box(-h + 0.4, h - 1.5, 4.0, 4.95, 0.24, 0.34, "#8f8a82")
    s.box(-h + 0.4, h - 1.5, 4.95, 5.02, 0.24, 0.4, "#b9bab8")
    for x in (-2.1, 0.0, 2.1):
        s.window(x, 7.4, 1.5, 1.5, "#4d4c4a")
    y = 0.15
    while y < 10.9:  # タイルの目地
        if y < 3.95 or y > 6.3:
            s.box(-h, h, y, y + 0.008, 0.24, 0.244, "#aaa091")
        y += 0.15
    s.glass(-h + 1.0, h - 1.4, 2.6, "#8d9092", 0.24, 0, 1.2)
    s.box(-h + 0.25, -h + 0.9, 0.3, 2.1, 0.24, 0.5, "#1e6f5c")
    s.board("shukugawara_pharmacy_sign_wall", 0.55, 1.26, -h + 0.575, 0.5, 0.51)
    s.box(h - 1.25, h - 0.25, 0, 2.45, 0.24, 0.6, "#1e6f5c")
    s.board("shukugawara_pharmacy_sign_wall", 0.85, 1.94, h - 0.75, 0.3, 0.61)
    s.box(h - 0.75, h + 0.05, 4.1, 5.2, 0.24, 0.9, "#e9e9e4")
    s.board("shukugawara_pharmacy_sign", 0.78, 1.0, h - 0.35, 4.15, 0.91)

    # ローソン・庄や・三井住友銀行。通り沿いの1棟。客から見て左（東）から、銀行、庄やの入口、ローソン
    s = out["row"] = Shop([-42.2, 2.75], [0.945, -0.328], 23.8)
    h = s.half
    bank, door = -3.6, -0.7  # 銀行と庄やの境、庄やとローソンの境
    s.box(-h, door, 0, 10.2, 0, 0.24, "#b7b0a3")
    y = 0.3
    while y < 10.2:  # タイルの目地
        s.box(-h, door, y, y + 0.012, 0.24, 0.245, "#958e83")
        y += 0.3
    for x in (-10.2, -7.6, -5.0, -2.2):
        s.window(x, 4.4, 1.7, 1.4)
        s.window(x, 7.4, 1.7, 1.4)
    s.board("funai_dental_sign", 3.4, 1.04, -7.6, 5.95, 0.28)
    # 三井住友銀行
    s.box(-10.9, -4.4, 2.5, 3.15, 0.24, 0.42, "#9a9d98")
    s.board("smbc_front", 4.8, 0.61, -7.4, 2.52, 0.43)
    s.glass(-10.7, -4.6, 2.45, "#8d9491", 0.24, 0, 1.0)
    s.box(-10.7, -4.6, 0, 0.55, 0.34, 0.36, "#2f6a4c")
    # 庄やの入口。橙色の壁の通路と、瓦のひさし、手前の立て看板
    s.box(-3.3, -1.7, 0, 2.6, 0.24, 0.26, "#2b2521")
    s.box(-3.3, -2.9, 0, 2.6, 0.26, 0.3, "#c88f4e")
    s.box(-3.3, -2.9, 0, 0.9, 0.3, 0.32, "#8a5a34")
    for k, d in enumerate((0.9, 0.65, 0.4)):
        s.box(-3.7, -0.9, 2.62 + k * 0.14, 2.76 + k * 0.14, 0.24, 0.24 + d, "#687076")
    s.box(-1.62, -0.78, 0, 1.75, 0.3, 0.55, "#26242a")
    s.board("shoya_sign", 0.66, 1.62, -1.2, 0.08, 0.56)
    s.board("shoya_entrance_board", 0.55, 0.38, -3.0, 1.35, 0.33)
    # ローソン。赤れんがの柱と腰壁、こげ茶の枠のガラス、青と白の帯。上の階は濃い赤のタイル
    s.box(door, h, 0, 10.4, 0, 0.24, "#713038")
    for x in (0.4, 3.4, 6.4, 9.4):
        s.window(x + 0.6, 4.7, 2.0, 1.7, "#4a3a36")
        s.window(x + 0.6, 7.6, 2.0, 1.6, "#4a3a36")
        s.box(x - 0.85, x - 0.45, 3.55, 10.4, 0.24, 0.5, "#80343c")
    for x0, x1 in ((door, 0.3), (4.5, 5.2), (8.3, 9.0), (h - 0.5, h)):
        s.box(x0, x1, 0, 2.75, 0.24, 0.42, "#8e4c3c")
        y = 0.08
        while y < 2.7:
            s.box(x0, x1, y, y + 0.012, 0.42, 0.425, "#c3a89a")
            y += 0.085
    for x0, x1 in ((0.3, 4.5), (5.2, 8.3), (9.0, h - 0.5)):
        s.glass(x0, x1, 2.72, "#4b3b34", 0.24, 0.12, 1.4)
        s.box(x0, x1, 1.02, 1.1, 0.34, 0.36, "#b4363a")
    s.box(door, h, 0, 0.12, 0.24, 0.9, "#b9775a")
    s.box(door, h, 2.75, 3.5, 0.24, 0.72, "#e9ebe8")
    s.box(0.2, 8.6, 5.55, 6.95, 0.5, 0.62, "#1d56b0")
    s.board("shoya_big", 8.0, 1.38, 4.4, 5.56, 0.63)
    s.box(door, h, 10.4, 10.9, 0, 0.3, "#d9d6cd")
    s.board("lawson_band", h - door, (h - door) * 120 / 1984, (door + h) / 2, 2.75, 0.73)

    # 郵便局。灰色の四角いタイル。左に角の丸いひさしの入口、右に窓と局名
    s = out["post"] = Shop([-63.35, -10.5], [0.22, 0.975], 9.1)
    h = s.half
    s.box(-h, h, 0, 7.4, 0, 0.24, "#939aa2")
    for k in range(1, 17):
        s.box(-h, h, k * 0.45, k * 0.45 + 0.012, 0.24, 0.245, "#70767e")
    k = -h + 0.6
    while k < h:
        s.box(k, k + 0.012, 0, 7.4, 0.24, 0.246, "#70767e")
        k += 0.6
    for x in (-3.3, -1.1, 1.1, 3.3):
        s.window(x, 4.3, 1.9, 1.6, "#c9ccce")
    for x0, x1, d in ((-h, -1.5, 0.75), (-4.25, -1.75, 1.05), (-3.9, -2.1, 1.3)):
        s.box(x0, x1, 2.55, 3.55, 0.24, d, "#34363d")
    s.glass(-3.9, -1.9, 2.5, "#aeb2b5", 0.24, 0, 0.95)
    s.box(-h, -3.95, 0, 2.55, 0.24, 0.6, "#8b9199")
    s.box(-1.85, -1.45, 0, 2.55, 0.24, 0.55, "#8b9199")
    s.glass(-1.0, 3.9, 2.55, "#b4b8bb", 0.24, 0.85, 0.8)
    s.board("post_name", 4.0, 0.78, 1.45, 2.8, 0.26)
    s.board("post_logo", 1.3, 0.39, -2.9, 2.85, 1.32)
    s.board("yucho_hanging_sign", 0.62, 0.6, 4.15, 2.6, 0.26)
    # クリエイト。ベージュの幕板に紺の帯、照明の腕、柱の奥にガラスの入口
    s = out["create"] = Shop([-78.56, -5.61], [0.3, 0.954], 11)
    h = s.half
    s.box(-h, h, 0, 3.0, 0, 0.12, "#d6ccbb")
    s.glass(-h + 0.3, -1.6, 2.4, "#b9bcbb", 0.12, 0.6)
    s.glass(-0.9, 2.9, 2.6, "#c4c7c7", 0.12)
    s.box(-h, h, 2.85, 4.75, 0, 1.15, "#d9cbb4")
    s.box(-h, h, 4.75, 4.95, 0, 1.18, "#232d4e")
    s.board("create_letters", 5.6, 1.54, 0.6, 3.0, 1.16)
    for x in (-1.6, 3.5):
        s.box(x - 0.17, x + 0.17, 0, 2.85, 0.8, 1.12, "#ddd3c2")
    for x in (-0.4, 1.0, 2.4, 3.8):
        s.box(x - 0.02, x + 0.02, 4.95, 5.3, 1.0, 1.04, "#c9cbca")
        s.box(x - 0.12, x + 0.12, 5.26, 5.36, 1.0, 1.5, "#c9cbca")
    for x, col in [(-4.6, "#d2a72c"), (-3.55, "#b8332e"), (-2.5, "#e6e4de")]:
        s.box(x - 0.45, x + 0.45, 0.15, 1.6, 0.5, 0.7, "#2c2c2e")
        s.box(x - 0.38, x + 0.38, 0.45, 1.5, 0.7, 0.71, col)

    # 松電社。波板の壁の TOSHIBA、青いひさし、左は文字入りのシャッター
    s = out["matsudensha"] = Shop([-75.55, 2.66], [-0.261, -0.965], 6)
    h = s.half
    s.box(-h, h, 0, 6.2, 0, 0.24, "#d4d3cd")
    s.window(0, 4.85, 5.4, 1.0, "#b9bcbc")
    s.board("toshiba_wall", 5.6, 1.4, -0.1, 3.3, 0.27)
    s.shutter(-h + 0.2, -0.5, 2.3, "#dddcd6", "#c2c1bb")
    s.board("toshiba_shutter", 2.0, 1.5, -1.35, 0.45, 0.32)
    s.glass(-0.3, h - 0.3, 2.3, "#dfe1e1")
    s.box(-0.45, -0.3, 0, 2.3, 0.24, 0.38, "#2456a8")
    s.box(-h, h, 2.45, 2.72, 0.24, 1.05, "#2f6fb4")
    s.board("shodensha_sign", 3.9, 0.59, 0.85, 2.76, 0.4)
    s.box(h - 0.3, h + 0.1, 3.4, 5.4, 0.24, 0.8, "#f0f0ec")
    s.board("matsudensha_vertical", 0.36, 1.8, h - 0.1, 3.5, 0.81)
    for x, img in [(-2.85, "hearing_aid_flag")]:
        s.box(x - 0.34, x - 0.31, 0, 2.2, 1.3, 1.33, "#d5d7d6")
        s.board(img, 0.6, 1.88, x, 0.3, 1.34)

    # メイプルハウス（昼の写真で確かめていない）
    s = out["maple"] = Shop([-105.0, 8.45], [-0.217, -0.976], 6)
    h = s.half
    s.box(-h, h, 0, 4.6, 0, 0.24, "#454246")
    s.glass(-1.2, 1.2, 2.3, "#8a8d90")
    s.board("maple_house_sign", 2.6, 1.63, 0, 2.55, 0.27)

    # キッチンオリジン。灰色のタイルの2階建て、赤い幕板、格子の付いた窓
    s = out["origin"] = Shop([-109.44, 1.45], [0.071, 0.997], 7)
    h = s.half
    s.box(-h, h, 0, 6.3, 0, 0.24, "#9d9b97")
    s.box(-h, h, 2.45, 3.3, 0.24, 0.4, "#c01f55")
    s.board("kitchen_origin_sign", 4.9, 0.82, 0.3, 2.47, 0.41)
    s.box(-h, h, 3.65, 3.75, 0.24, 0.55, "#55504c")
    for x in (-2.2, 0.2, 2.3):
        s.window(x, 4.0, 0.95, 1.1, "#4b3f36")
    s.rail(-h, h, 3.75, 0.5, "#55504c")
    s.glass(-h + 0.2, h - 0.4, 2.3, "#d2d4d3")
    s.board("kitchen_origin_front", 2.6, 0.5, -1.6, 1.75, 0.36)

    return {name: shop.d for name, shop in out.items()}


def carve(shops_):
    """店ごとに奥行きのある本体を足し、重なる街の建物 (buildings.json) を切り取る。替える店構え (shops.json) の位置も返す。"""
    route = json.loads((APP / "data/route.json").read_text("utf-8"))
    middle = next(at for name, at in route["stations"] if name == "宿河原")
    along = np.arange(len(route["x"])) * route["step"]
    xs, zs = (lambda s: np.interp(s, along, route["x"])), (lambda s: np.interp(s, along, route["z"]))

    def world(x, z):
        s = middle + z
        a = math.atan2(xs(s + 4) - xs(s - 4), zs(s + 4) - zs(s - 4))
        return (float(xs(s) + math.cos(a) * x), float(zs(s) - math.sin(a) * x))

    def area(shop, s0, s1, d0, d1):
        (x, z), (nx, nz) = shop["at"], shop["n"]
        return shapely.Polygon([world(x + nz * s + nx * d, z - nx * s + nz * d) for s, d in ((s0, d0), (s1, d0), (s1, d1), (s0, d1))])

    houses = []  # [鍵, code, size, 輪郭(世界), 区画の原点]
    for key, chunk in json.loads((APP / "data/buildings.json").read_text("utf-8")).items():
        at = int(key) * 50
        if abs(at - middle) > 400:
            continue
        origin = np.array([xs(at), zs(at)])
        for code, size, *steps in chunk:
            if code < 100:
                ring = np.cumsum(np.array(steps).reshape(-1, 2), axis=0) / 10
                houses.append([",".join(map(str, [code, size, *steps[:6]])), code, size, shapely.Polygon(ring + origin), origin])
    cuts = []
    for name, shop in shops_.items():
        h = shop["wide"] / 2
        search = area(shop, -h + 0.5, h - 0.5, -14, -0.3)
        deep = 4.0
        (x, z), (nx, nz) = shop["at"], shop["n"]
        front, back = np.array(world(x, z)), np.array(world(x - nx * 10, z - nz * 10))
        way = (back - front) / 10
        for house in houses:
            common = house[3].intersection(search)
            if common.area > 3:
                deep = max(deep, float(((shapely.get_coordinates(common) - front) @ way).max()))
        deep = round(min(deep, 14.0), 2)
        top, tint = max(b[3] for b in shop["boxes"] if b[4] == 0), next(b[6] for b in shop["boxes"] if b[4] == 0)
        shade = "#" + "".join(f"{int(int(tint[i : i + 2], 16) * 0.88):02x}" for i in (1, 3, 5))
        if name == "row":  # 東と西で壁の色が違う
            shop["boxes"] += [[-h, -0.7, 0, 10.2, -deep, 0, "#a29c91"], [-0.7, h, 0, 10.4, -deep, 0, "#652c33"]]
        else:
            shop["boxes"].append([-h, h, 0, top, -deep, 0, shade])
        cuts.append(area(shop, -h - 0.2, h + 0.2, -deep - 0.2, 1.5))
    gone = shapely.union_all(cuts)
    cut = {}
    for key, code, size, ring, origin in houses:
        if ring.intersection(gone).area < 1:
            continue
        rest = ring.difference(gone)
        parts = [p for p in getattr(rest, "geoms", [rest]) if p.area > 12 and not p.buffer(-0.8).is_empty]
        out = []
        for p in parts:
            p = shapely.geometry.polygon.orient(p.simplify(0.2), 1 if ring.exterior.is_ccw else -1)
            q = np.round((shapely.get_coordinates(p.exterior)[:-1] - origin) * 10).astype(int)
            out.append([code, size, *np.diff(q, axis=0, prepend=[[0, 0]]).ravel().tolist()])
        cut[key] = out
    drop = []
    for kind, x, z, *_ in json.loads((APP / "data/shops.json").read_text("utf-8"))["items"]:
        if kind.split(":")[0] in ("post", "atm", "lawson") and gone.buffer(2.5).contains(shapely.Point(x / 10, z / 10)):
            drop.append([x, z])
    return {"cut": cut, "drop": drop}


signs()
row_signs()
guide_signs()
made = shops()
removed = carve(made)
(APP / "data/storefronts.json").write_text(json.dumps(made, ensure_ascii=False, separators=(",", ":")), "utf-8")
(APP / "data/storefronts-cut.json").write_text(json.dumps(removed, separators=(",", ":")), "utf-8")
print("ok", len(removed["cut"]), "棟を切り取り", len(removed["drop"]), "軒の店構えを除く")
