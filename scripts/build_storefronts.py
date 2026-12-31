"""宿河原駅の周りの店の建物を app/data/storefronts.json に書き、文字の看板を app/signs/ に描く。

使い方: uv run --no-project --with pillow --with numpy --with shapely --with resvg-py --with scikit-image python -I -X utf8 scripts/build_storefronts.py app
店の建物と重なる街の建物 (PLATEAU) は切り取って app/data/storefronts-cut.json に書き、替える店構え (shops.json) もそこに並べる。
作った後に scripts/bake_storefronts.py で1棟ずつ陰影を焼き、app/storefronts.js の VERSION を上げる。

建物は、壁の面の上の座標で書く。s は客から見て右への寄り、y は店の前の地面からの高さ、d は壁から手前への出 (m)。
色と作りはストリートビューの昼の写真、並びは撮った動画から。寸法は写真から目で測った推定。
曲がった面や斜めの面は、段差の箱で近似せず、face・wall・rounded（4隅を渡す面）で作る。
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
from skimage import measure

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
        text(g, (400, 45), "川崎信用金庫", 62, "#efece6", weight=800, serif=True)
        text(g, (400, 118), "宿河原支店", 56, "#efece6", weight=800, serif=True)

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

    # クリエイトのロゴ。撮った看板から描き起こした絵 (create_sign) から、地の色を抜く
    im = Image.open(APP / "signs/create_sign.webp").convert("RGB")
    a = np.asarray(im, float)
    far = np.abs(a - a[4, 4]).sum(-1)
    Image.fromarray(np.dstack([a, np.clip((far - 60) * 3, 0, 255)]).astype("u1"), "RGBA").save(APP / "signs/create_letters.webp", quality=95)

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
    letters = mybasket_logo()
    letters.save(APP / "signs" / "mybasket_letters.webp", quality=95)
    # ローソンの帯。左から、青、LAWSON の白い所、青。角の先は wall で青を続ける
    im = Image.new("RGBA", (2080, 150), "#f3f4f2")
    g = ImageDraw.Draw(im)
    for x0, x1 in ((0, 1370), (1935, 2080)):
        g.rectangle([x0, 26, x1 - 1, 123], fill="#1c4fa8")
    for x in range(0, 2081, 260):
        g.rectangle([x, 0, x + 1, 149], fill="#c9cccb")
    word = logo("lawson")
    word.thumbnail((500, 96))
    im.paste(word, (1652 - word.width // 2, 75 - word.height // 2), word)
    im.save(APP / "signs" / "lawson_band.webp", quality=92)
    # 郵便局の扉の橙の帯。左に JP のロゴ、右に局の名前
    im = Image.new("RGBA", (640, 170), "#e8762c")
    jp = logo("post", 520)
    im.paste("#ffffff", (320 - jp.width // 2, 85 - jp.height // 2), jp.getchannel("A"))
    im.save(APP / "signs" / "post_door.webp", quality=92)
    board("post_side", 160, 560, "#f6f6f3", lambda g: [g.rectangle([0, 430, 160, 560], fill="#e8762c")] + [text(g, (80, 60 + i * 96), c, 84, "#c8102e", weight=800) for i, c in enumerate("郵便局")])


def mybasket_logo():
    """公式のロゴ (app/logos/mybasket.png) の字だけを、4倍に広げて切り出す。"""
    im = Image.open(APP / "logos/mybasket.png").convert("RGBA")
    im = im.crop((150, 0, im.width, im.height)).resize(((im.width - 150) * 4, im.height * 4), Image.LANCZOS)
    return im.crop(im.getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox())


def outline(im):
    """透明でない所の輪郭を、幅を 1 とした座標の折れ線で返す。中を左に見て回る。"""
    a = np.pad(np.asarray(im.getchannel("A"), float), 2)
    lines = [measure.approximate_polygon(c, 1.6) for c in measure.find_contours(a, 128)]
    lines = [np.stack([(c[:, 1] - 2) / im.width, (im.height + 2 - c[:, 0]) / im.width], -1) for c in lines if len(c) > 3]
    area = lambda c: float(np.sum(c[:-1, 0] * c[1:, 1] - c[1:, 0] * c[:-1, 1]))
    return lines if area(max(lines, key=lambda c: abs(area(c)))) > 0 else [c[::-1] for c in lines]


def goods():
    """店先の棚の絵。菓子の袋と、紙の箱と、花。"""
    rng = np.random.default_rng(5)
    pick = lambda c: c[int(rng.integers(len(c)))]

    def rack(name, kinds):
        im = Image.new("RGB", (600, 840), "#3b3a38")
        g = ImageDraw.Draw(im)
        for r, kind in enumerate(kinds):
            y0, y1 = r * 280, (r + 1) * 280
            if kind == "bag":
                for k in range(3):
                    for i in range(6):
                        x, y = i * 100 + rng.uniform(-8, 8), y0 + 30 + k * 78 + rng.uniform(-6, 6)
                        base = pick(["#d8301f", "#e8a51c", "#f0c93a", "#2f8a3c", "#c8281c", "#e88a1c"])
                        g.rounded_rectangle([x + 3, y, x + 100, y + 96], 16, fill=base)
                        g.ellipse([x + 22, y + 44, x + 80, y + 82], fill=pick(["#f3d488", "#f7e0a0", "#e0a83a"]))
                        g.rectangle([x + 18, y + 14, x + 84, y + 32], fill="#fdf6e6")
                        g.line([(x + 14, y + 4), (x + 22, y + 90)], fill="#ffffff", width=3)
            else:
                for k in range(2):
                    for i in range(4):
                        x, y = i * 150 + 4, y0 + 24 + k * 120
                        base, ink = pick([("#f4f6f8", "#1f5a9a"), ("#e8762c", "#ffffff"), ("#dfeaf4", "#c8102e"), ("#f2efe6", "#2f8a5a")])
                        g.rectangle([x, y, x + 140, y + 114], fill=base)
                        g.rectangle([x, y + 36, x + 140, y + 72], fill=ink)
                        g.ellipse([x + 46, y + 28, x + 94, y + 80], fill=base)
                        g.line([(x + 140, y), (x + 140, y + 114)], fill="#8b8f92", width=3)
            g.rectangle([0, y1 - 16, 600, y1], fill="#c9cdce")
            for i in range(4):
                g.rectangle([i * 150 + 30, y1 - 38, i * 150 + 120, y1 - 6], fill="#ffe24a")
                text(g, (i * 150 + 75, y1 - 22), f"{int(rng.integers(8, 40)) * 10 - 2}円", 24, "#c8102e")
        im.save(APP / f"signs/{name}.webp", quality=88)

    rack("rack_snacks", ["bag", "bag", "bag"])
    rack("rack_paper", ["box", "box", "box"])

    def flowers(g):
        for _ in range(70):
            x, y = rng.uniform(60, 340), rng.uniform(150, 330)
            g.ellipse([x - 26, y - 9, x + 26, y + 9], fill=pick(["#3f7a34", "#5c9a3a", "#2f5f2a"]))
        for x0, x1 in ((40, 190), (205, 360)):
            g.polygon([(x0 + 14, 330), (x1 - 14, 330), (x1 - 32, 508), (x0 + 32, 508)], fill="#2c2d2f")
        for _ in range(46):
            x, y, r = rng.uniform(46, 354), rng.uniform(30, 250), rng.uniform(16, 27)
            c = pick(["#f7d23a", "#fdfaf0", "#e86a90", "#f0a53a", "#c83a5a"])
            for k in range(7):
                a_ = k * math.tau / 7
                g.ellipse([x + math.cos(a_) * r * 0.6 - r * 0.45, y + math.sin(a_) * r * 0.6 - r * 0.45, x + math.cos(a_) * r * 0.6 + r * 0.45, y + math.sin(a_) * r * 0.6 + r * 0.45], fill=c)
            g.ellipse([x - r * 0.3, y - r * 0.3, x + r * 0.3, y + r * 0.3], fill="#a86a1c")

    board("flower_buckets", 400, 512, (0, 0, 0, 0), flowers)

    def notice(g):
        for i, (base, ink, big, small) in enumerate([("#fff3d0", "#c8102e", "お買い得", "今週のおすすめ"), ("#f4f6f8", "#1c4fa8", "ポイント", "カードが使えます"), ("#fbe3dc", "#a03a1c", "あったか", "からあげ・コロッケ"), ("#e6f2e2", "#2f7a3c", "新商品", "お弁当・おにぎり")]):
            x = i * 256
            g.rectangle([x + 6, 6, x + 249, 335], fill=base, outline="#b9bcbb", width=2)
            g.rectangle([x + 6, 6, x + 249, 92], fill=ink)
            text(g, (x + 128, 48), big, 52, "#ffffff", 220, 900)
            for k in range(26):
                cx_, cy_ = x + 128 + rng.normal(0, 40), 186 + rng.normal(0, 24)
                g.ellipse([cx_ - 20, cy_ - 13, cx_ + 20, cy_ + 13], fill=pick(["#c8782c", "#e0a04a", "#a85a1c", "#7aa84a", "#f2d27a"]))
            text(g, (x + 128, 292), small, 28, ink, 220, 800)

    board("shop_posters", 1024, 342, "#ffffff", notice)

    def pub(g):
        g.rectangle([0, 0, 640, 236], fill="#0f8a45")
        text(g, (320, 62), "JAPANESE DINING", 42, "#ffffff", 420, 600, True)
        text(g, (320, 150), "POTOS", 124, "#ffffff", 480, 800, True)
        g.rectangle([0, 236, 640, 440], fill="#d8573c")
        text(g, (330, 338), "Pub Mekeni", 92, "#fbe9b8", 520, 700, True)

    board("potos_sign", 640, 440, "#0f8a45", pub)


def guide_signs():
    """広場の角の、緑の案内板。多摩川・緑化センター・藤子・F・不二雄ミュージアム。"""
    boards = [("guide_tama", "Tama River", "多摩川", "570m", "타마가와   多摩川", False),
              ("guide_green", "Green Center", "緑化センター", "600m", "녹화센터   绿化中心", True),
              ("guide_fujiko", "Fujiko-F-Fujio Museum", "藤子・F・不二雄ミュージアム", "1.3km", "후지코・F・후지오 뮤지엄   藤子・F・不二雄博物馆", True)]
    boards += [(f"{name}_back", *rest, not right) for name, *rest, right in boards]  # 裏から見ると、矢印の向きが逆になる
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

    # 庄やの大看板。字と丸い印は、撮った看板から描き起こした絵 (shoya_sign・shoya_entrance_board) から切り出して並べる
    lantern = Image.open(APP / "signs/shoya_sign.webp").convert("RGB")
    entrance = Image.open(APP / "signs/shoya_entrance_board.webp").convert("RGB")

    def ink(src, wide, box, floor):
        """絵の中の範囲 (幅 wide に直した座標) から、明るい字だけを抜いて、字の形に切り詰める。"""
        k = src.width / wide
        m = src.crop(tuple(round(v * k) for v in box)).convert("L").point(lambda v: max(0, min(255, (v - floor) * 3)))
        return m.crop(m.point(lambda v: 255 if v > 128 else 0).getbbox())

    im = Image.new("RGB", (1840, 270), "#1f55ad")
    g = ImageDraw.Draw(im)

    def put(m, x, y, high, tint="#fbf6e2"):
        m = m.resize((round(m.width * high / m.height), high), Image.LANCZOS)
        im.paste(tint, (round(x - m.width / 2), round(y - high / 2)), m)

    k = lantern.width / 418
    disc = lantern.crop(tuple(round(v * k) for v in (120, 0, 314, 234)))
    disc = disc.resize((round(disc.width * 220 / disc.height), 220), Image.LANCZOS)
    round_ = Image.new("L", disc.size, 0)
    ImageDraw.Draw(round_).ellipse([3, 3, disc.width - 4, disc.height - 4], fill=255)
    im.paste(disc, (50, 25), round_)
    put(ink(entrance, 512, (150, 20, 420, 90), 90), 455, 150, 86)
    put(ink(lantern, 418, (60, 316, 340, 646), 120), 860, 135, 222)
    put(ink(lantern, 418, (60, 648, 340, 962), 120), 1115, 135, 222)
    text(g, (1540, 74), "宿河原店", 84, "#fbf6e2", 500, 800)
    text(g, (1540, 160), "☎044-900-2591", 62, "#fbf6e2", 520, 700)
    text(g, (1540, 226), "御宴会承ります", 44, "#f2d84a", 420, 700)
    im.save(APP / "signs/shoya_big.webp", quality=92)

    board("parking_ban", 96, 420, "#f4f4ef", lambda g: [text(g, (48, 58 + i * 100), c, 76, "#1b1b1b", weight=800) for i, c in enumerate("駐車禁止")])


def metal(tint):
    """枠の色が明るい灰色なら、アルミのサッシ。ほかは塗った枠。"""
    c = [int(tint[i : i + 2], 16) for i in (1, 3, 5)]
    return "alumi" if max(c) - min(c) < 26 and min(c) > 120 else None


class Shop:
    """kind は資材の名前（app/storefronts.js の MATERIALS）。無ければ、塗った面。"""

    def __init__(self, at, n, wide):
        self.d = {"at": at, "n": n, "wide": wide, "boxes": [], "faces": [], "panes": [], "boards": [], "open": []}
        self.half = wide / 2

    def box(self, s0, s1, y0, y1, d0, d1, tint, kind=None):
        self.d["boxes"].append([round(v, 3) for v in (s0, s1, y0, y1, d0, d1)] + [tint] + ([kind] if kind else []))

    def face(self, corners, tint, kind=None, uv=None, bend=None):
        """4隅 (s, y, d) の面。表から見て反時計回りに並べる。uv は絵の中の [左, 下, 右, 上] (m)。bend は、丸い面の左右の端の向き。"""
        if uv is None:
            uv = [0, 0, math.dist(corners[0], corners[1]), math.dist(corners[0], corners[3])]
        self.d["faces"].append([[[round(v, 3) for v in p] for p in corners], tint, kind, [round(v, 3) for v in uv], bend and [[round(v, 3) for v in n] for n in bend]])

    @staticmethod
    def ways(path):
        """上から見た折れ線 [(s, d), ...] の、辺ごとの外 (左から右へ進むときの手前) の向き。"""
        return [(-(b[1] - a[1]) / math.dist(a, b), (b[0] - a[0]) / math.dist(a, b)) for a, b in zip(path, path[1:])]

    @classmethod
    def bends(cls, path):
        """辺ごとの、左右の端の向き。ゆるく曲がる所は隣の辺とつなぎ、角では分ける。まっすぐな辺は None。"""
        ways, out = cls.ways(path), []
        for i, n in enumerate(ways):
            ends = []
            for k in (i - 1, i + 1):
                m = ways[k] if 0 <= k < len(ways) else n
                smooth = m[0] * n[0] + m[1] * n[1] > 0.9
                v = (n[0] + m[0], n[1] + m[1]) if smooth else n
                size = math.hypot(*v)
                ends.append((v[0] / size, v[1] / size))
            out.append(ends if any(math.dist(e, n) > 1e-4 for e in ends) else None)
        return out

    @classmethod
    def shift(cls, path, off):
        """折れ線を、外へ off だけずらす。"""
        ways, out = cls.ways(path), []
        for i, (s, d) in enumerate(path):
            near = [ways[k] for k in (i - 1, i) if 0 <= k < len(ways)]
            ns, nd = sum(w[0] for w in near), sum(w[1] for w in near)
            size = math.hypot(ns, nd)
            ns, nd = ns / size, nd / size
            stretch = off / max(0.4, ns * near[0][0] + nd * near[0][1])
            out.append((s + ns * stretch, d + nd * stretch))
        return out

    def wall(self, path, y0, y1, tint, kind=None, off=0.0, start=0.0):
        """折れ線に沿って立つ壁。左から右へ並べる。"""
        path, u = self.shift(path, off) if off else path, start
        for a, b, bend in zip(path, path[1:], self.bends(path)):
            long = math.dist(a, b)
            self.face([(a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1])], tint, kind, [u, y0, u + long, y1], bend)
            u += long

    def ledge(self, path, y, off0, off1, tint, up=True, kind=None):
        """折れ線に沿う、水平な縁。off0 (奥) から off1 (手前) まで。"""
        back, front = self.shift(path, off0) if off0 else path, self.shift(path, off1)
        for (a, b), (e, f) in zip(zip(back, back[1:]), zip(front, front[1:])):
            quad = [(e[0], y, e[1]), (f[0], y, f[1]), (b[0], y, b[1]), (a[0], y, a[1])]
            self.face(quad if up else quad[::-1], tint, kind)

    def band(self, path, y0, y1, off, tint, kind=None, under=None, back=0.0):
        """折れ線に沿って、壁から off だけ張り出す帯。両端もふさぐ。"""
        self.wall(path, y0, y1, tint, kind, off)
        self.ledge(path, y1, back, off, tint, True, kind)
        self.ledge(path, y0, back, off, under or tint, False)
        rear, front = self.shift(path, back) if back else path, self.shift(path, off)
        for p, q in ((rear[0], front[0]), (front[-1], rear[-1])):
            self.face([(p[0], y0, p[1]), (q[0], y0, q[1]), (q[0], y1, q[1]), (p[0], y1, p[1])], tint, kind)

    @staticmethod
    def arc(cs, cd, r, a0, a1, n=16):
        """中心 (cs, cd) の円弧。角度は、手前が 0 で、右が 90 度。"""
        return [(cs + r * math.sin(math.radians(a0 + (a1 - a0) * i / n)), cd + r * math.cos(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]

    def rounded(self, s0, s1, y0, y1, back, front, tint, left=0, right=0, kind=None, under=None):
        """上から見て前の角が丸い立体。left・right は角の半径。under は底の色。"""
        line = [(s0, back)] + self.arc(s0 + left, front - left, left, -90, 0) + self.arc(s1 - right, front - right, right, 0, 90) + [(s1, back)]
        line = [p for i, p in enumerate(line) if not i or math.dist(p, line[i - 1]) > 1e-6]
        self.wall(line, y0, y1, tint, kind)
        for (a, da), (b, db) in zip(line, line[1:]):
            if b - a > 1e-6:
                self.face([(a, y1, back), (a, y1, da), (b, y1, db), (b, y1, back)], tint, kind)
                if y0 > 0:
                    self.face([(a, y0, back), (b, y0, back), (b, y0, db), (a, y0, da)], under or tint)

    def tube(self, s, d, y0, y1, r, tint, kind=None, n=12):
        """立てた丸い棒。"""
        ring = self.arc(s, d, r, 0, 360, n)[::1]
        bend = lambda p: ((p[0] - s) / r, (p[1] - d) / r)
        for a, b in zip(ring, ring[1:]):
            self.face([(a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1])], tint, kind, None, [bend(a), bend(b)])
            self.face([(a[0], y1, a[1]), (b[0], y1, b[1]), (s, y1, d), (s, y1, d)], tint, kind)

    def rod(self, p, q, r, tint, kind=None, n=8):
        """p から q への丸い棒。鎖や手すりに使う。"""
        way = [(b - a) / math.dist(p, q) for a, b in zip(p, q)]
        side = (way[2], 0, -way[0]) if abs(way[1]) < 0.9 else (1, 0, 0)
        size = math.hypot(*side)
        side = [v / size for v in side]
        up = (way[1] * side[2] - way[2] * side[1], way[2] * side[0] - way[0] * side[2], way[0] * side[1] - way[1] * side[0])
        at = lambda c, i: tuple(c[k] + r * (side[k] * math.cos(i * math.tau / n) + up[k] * math.sin(i * math.tau / n)) for k in range(3))
        for i in range(n):
            self.face([at(p, i), at(p, i + 1), at(q, i + 1), at(q, i)], tint, kind)

    def disc(self, s, y, d, r, tint, up=False, n=16):
        """水平な円板。天井の丸い灯りに使う。"""
        ring = self.arc(s, d, r, 0, 360, n)
        for a, b in zip(ring, ring[1:]):
            tri = [(a[0], y, a[1]), (b[0], y, b[1]), (s, y, d), (s, y, d)]
            self.face(tri if up else [tri[1], tri[0], tri[2], tri[3]], tint)

    def board(self, img, w, h, s, y, d):
        self.d["boards"].append([img, w, h, round(s, 3), y, d])

    def letters(self, name, im, w, s, y, d, deep, tint):
        """切り文字。表は絵、側面は字の輪郭に沿って付ける。s は中央。"""
        for line in outline(im):
            line = [(s + (u - 0.5) * w, y + v * w) for u, v in line * 1.0]
            for a, b in zip(line, line[1:]):
                if math.dist(a, b) > 1e-4:
                    self.face([(a[0], a[1], d), (b[0], b[1], d), (b[0], b[1], d + deep), (a[0], a[1], d + deep)], tint)
        self.board(name, round(w, 3), round(w * im.height / im.width, 3), s, y, round(d + deep, 3))

    def shutter(self, s0, s1, top, tint="#b9bcbc", bar="#8d9192", d=0.24, y=0):
        """巻き上げのシャッター。板1枚ごとに、上から下へふくらむ。"""
        n = max(1, round((top - y) / 0.075))
        high = (top - y) / n
        for i in range(n):
            y0 = y + i * high
            line = [(y0, d + 0.012), (y0 + high * 0.12, d + 0.028), (y0 + high * 0.8, d + 0.03), (y0 + high, d + 0.012)]
            for (a, da), (b, db) in zip(line, line[1:]):
                self.face([(s0, a, da), (s1, a, da), (s1, b, db), (s0, b, db)], tint)
        for s in (s0, s1):
            self.box(s - 0.05, s + 0.05, y, top, d, d + 0.07, bar, "alumi")

    def pane(self, path, y0, y1, off=0.0):
        """枠の無いガラス。折れ線に沿う。"""
        path, u = self.shift(path, off) if off else path, 0
        for a, b, bend in zip(path, path[1:], self.bends(path)):
            self.d["panes"].append([round(v, 3) for v in (*a, *b, y0, y1, a[0] if len(path) == 2 else u)] + [bend and [[round(v, 3) for v in n] for n in bend]])
            u += math.dist(a, b)

    def glass(self, s0, s1, top, frame, d=0.24, y=0, every=1.1, inside=False, cross=(), thick=0.05):
        """枠の付いたガラス。inside なら、奥に部屋 (rooms.js) が見える。cross は横の桟の高さ。"""
        kind = metal(frame)
        if inside and top > 2.5:  # 部屋の天井 (2.5 m) より上は、幕板でふさぐ
            self.box(s0, s1, 2.5, top + 0.05, d, d + 0.07, frame, kind)
            top = 2.5
        self.pane([(s0, d + 0.05), (s1, d + 0.05)], round(y + 0.04, 3), round(top - 0.04, 3))
        if inside:
            self.d["open"].append([round(v, 3) for v in (s0, s1, y + 0.03, top - 0.03, d + 0.055)])
        count = max(1, round((s1 - s0) / every))
        w = thick / 2
        for i in range(count + 1):
            s = min(s1 - w, max(s0 + w, s0 + (s1 - s0) * i / count))
            self.box(s - w, s + w, y, top, d, d + 0.1, frame, kind)
        for y0, y1 in [(top - thick, top), (y, y + thick), *((c - 0.02, c + 0.02) for c in cross)]:
            self.box(s0, s1, y0, y1, d, d + 0.105, frame, kind)

    def curved(self, path, y0, y1, frame, every=3):
        """曲がった壁に沿う窓。"""
        self.pane(path, y0, y1, 0.02)
        for a, b in ((y0 - 0.06, y0), (y1, y1 + 0.06)):
            self.band(path, a, b, 0.07, frame, metal(frame))
        for s, d in self.shift(path, 0.03)[::every]:
            self.tube(s, d, y0, y1, 0.03, frame, metal(frame), 8)

    def window(self, s, y, w, h, frame="#4a4c50", d=0.24):
        self.glass(s - w / 2, s + w / 2, y + h, frame, d, y, 0.9)
        self.box(s - w / 2 - 0.04, s + w / 2 + 0.04, y - 0.05, y, d, d + 0.14, frame, metal(frame))  # 水切り

    def rail(self, s0, s1, y, d, tint="#5c5e62"):
        self.rod((s0, y + 0.93, d + 0.02), (s1, y + 0.93, d + 0.02), 0.025, tint, metal(tint))
        self.box(s0, s1, y + 0.05, y + 0.08, d, d + 0.03, tint, metal(tint))
        k = s0
        while k <= s1:
            self.box(k, k + 0.018, y, y + 0.92, d + 0.01, d + 0.028, tint, metal(tint))
            k += 0.12

    def chain(self, s0, s1, d, high=0.62, sag=0.14):
        """鎖の付いた、背の低い車止め。"""
        for s in (s0, s1):
            self.tube(s, d, 0, high, 0.045, "#d9dcdc", "alumi")
        at = lambda k: (s0 + (s1 - s0) * k, high - 0.08 - sag * (1 - (2 * k - 1) ** 2), d)
        for k in range(12):
            self.rod(at(k / 12), at((k + 1) / 12), 0.012, "#c4c8c8", "alumi", 5)


def shops():
    out = {}

    # 川崎信用金庫 宿河原支店。白いタイルの3階、屋上の大看板、こげ茶のひさし
    s = out["kawashin"] = Shop([-29.4, -2.7], [-0.952, 0.307], 6.5)
    h = s.half
    s.box(-h, h, 0, 8.45, 0, 0.24, "#e2e1dc", "mosaic")
    for x, w in [(-1.25, 2.5), (1.68, 2.05)]:
        s.window(x, 4.85, w, 1.8)
    s.board("kawashin_window", 2.3, 1.17, -1.25, 5.2, 0.33)
    s.box(-1.6, h, 3.0, 4.1, 0.24, 1.0, "#7d6a64")
    s.box(-h, -1.35, 0, 1.4, 0.24, 0.244, "#a9b4c2", "mosaic")  # 腰から下は青みの灰色のタイル
    s.board("kawashin_canopy", 3.6, 0.72, 0.9, 3.19, 1.01)
    s.box(-2.95, -2.1, 0.75, 1.9, 0.244, 0.27, "#6c5d52")  # 銘板
    s.glass(-1.3, 0.35, 3.0, "#8e9193", 0.24, 0.75)
    s.box(-1.3, 0.35, 0, 0.75, 0.24, 0.3, "#c9c8c2", "stone")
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
    s.box(-h, 0, 0, 6.6, 0, 0.24, "#e6e3da", "mortar")
    s.box(0, h, 0, 7.2, 0, 0.24, "#d8d2c4", "mortar")
    s.box(-h, 0, 2.7, 3.0, 0.24, 0.6, "#c9c4b8")
    s.window(-2.2, 3.8, 2.6, 1.5)
    s.rail(-3.7, -0.7, 3.6, 0.5)
    s.glass(-4.1, -2.3, 2.3, "#d9cfae", 0.24, 0, 0.6)
    s.box(-4.05, -2.35, 0.05, 2.25, 0.3, 0.325, "#d9d3c2", "wood")  # 桟の裏の、白く曇ったガラス
    x = -4.1
    while x < -2.3:  # 格子戸の桟
        s.box(x, x + 0.03, 0.1, 2.2, 0.34, 0.37, "#e6dcc0", "wood")
        x += 0.075
    s.glass(-2.0, -0.3, 2.3, "#3f4246", 0.24, 0.9, 0.5)
    x = -2.0
    while x < -0.3:
        s.box(x, x + 0.03, 0.95, 2.25, 0.34, 0.37, "#8d9092")
        x += 0.11
    s.box(-2.1, -0.2, 0, 0.9, 0.24, 0.3, "#4b4e50", "slate")
    s.box(0, h, 2.75, 3.75, 0.24, 0.36, "#d6d3ca")
    s.board("toyo_takkensha_sign", 4.0, 0.64, 2.2, 2.93, 0.37)
    s.box(0, h, 3.8, 3.9, 0.24, 0.55, "#b5ada0")
    s.window(2.2, 4.3, 2.8, 1.7)
    s.rail(0.6, 3.8, 4.1, 0.5)
    s.box(0, 0.6, 0, 2.7, 0.24, 0.28, "#5a5140", "mosaic")
    s.box(3.8, h, 0, 2.7, 0.24, 0.28, "#5a5140", "mosaic")
    s.shutter(0.6, 3.8, 2.6, "#8f9294", "#c3c5c5")
    for x in (1.6, 2.8):
        s.box(x - 0.04, x + 0.04, 0, 2.6, 0.31, 0.35, "#cfd1d0")

    # クリーニング。上いっぱいの看板、緑の枠の入口、右は石張り
    s = out["cleaning"] = Shop([-37.72, -21.01], [0.433, 0.901], 7)
    h = s.half
    s.box(-h, h, 0, 6.9, 0, 0.24, "#7d786e", "mortar")
    s.box(1.9, h, 0, 6.9, 0.24, 0.3, "#b3a999", "stone")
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
    s.box(-h, h, 0, 11.5, 0, 0.24, "#b7929c", "mosaic")
    s.box(-h + 0.25, h - 1.1, 3.9, 10.6, 0.24, 0.26, "#38383c")
    s.pane([(-h + 0.25, 0.265), (h - 1.1, 0.265)], 3.9, 10.6)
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
    s.box(-h, h, 0, 6.8, 0, 0.24, "#d9ccb9", "mortar")
    s.shutter(-h + 0.5, h - 0.5, 2.35, "#dcddda", "#aeb0ae")
    s.board("taishin_sign", 2.8, 1.5, 0, 2.45, 0.27)
    s.board("culture_center_window", 5.0, 2.03, 0, 4.4, 0.27)

    # まいばすけっと。赤茶のタイルのビル。1階は白い石張りの幕板が前へ出て、赤い枠のガラスが奥まる。右の端は上の店への階段
    s = out["mybasket"] = Shop([-26.8, -27.0], [0.108, 0.994], 9.2)
    h, RED_, TILE = s.half, "#b8262c", "#8c4a40"
    pier = 3.05  # 店の右の端の白い柱
    s.d["room"] = ["mybasket", 0]
    s.box(-h, h, 0, 7.3, 0, 0.24, TILE, "mosaic")
    s.box(-h, h, 7.3, 7.42, 0, 0.8, "#c9c5bb", "concrete")
    # 1階のガラス。左の窓、赤い箱のひさしが付く自動ドア、右の3列の窓
    s.glass(-h + 0.35, -1.75, 2.7, RED_, every=1.25, inside=True, y=0.12)
    s.glass(-1.55, 0.35, 2.7, RED_, every=0.95, inside=True, cross=(2.18,))
    s.glass(0.55, pier - 0.1, 2.7, RED_, every=0.8, inside=True, y=0.12, cross=(1.95,))
    s.box(-1.7, 0.5, 2.2, 2.6, 0.24, 0.85, RED_)
    for x in (-1.65, 0.45):
        s.box(x - 0.1, x + 0.1, 0, 2.2, 0.24, 0.42, RED_)
    s.box(-h, -h + 0.35, 0, 2.75, 0.24, 1.5, "#e6e4dd", "stone")
    s.box(pier, pier + 0.4, 0, 2.75, 0.24, 1.5, "#e6e4dd", "stone")
    s.box(-h, pier + 0.4, 0, 0.05, 0.24, 1.55, "#b9b6ae", "stone")
    s.box(-h, pier + 0.4, 2.75, 3.98, 0.24, 1.55, "#eceae4", "stone")
    s.box(-h, pier + 0.45, 3.98, 4.06, 0.24, 1.62, "#c9cbca", "alumi")
    for x in (-3.6, -2.2, -0.6, 0.9, 2.3):
        s.disc(x, 2.745, 1.0, 0.09, "#fffbe8")
    word = Image.open(APP / "signs/mybasket_letters.webp").convert("RGBA")
    s.letters("mybasket_letters", word, 3.3, -2.0, 3.2, 1.551, 0.07, "#8e1418")
    s.box(-h + 0.36, pier - 0.01, 2.62, 2.74, 1.36, 1.5, "#2f8f55")  # 細い日よけの箱
    s.box(-h + 0.36, pier - 0.01, 2.58, 2.62, 1.36, 1.5, "#f2f2ee")
    # 店先。花、買い物かご、菓子と紙製品の台車
    s.board("shop_posters", 2.4, 0.8, -3.0, 0.16, 0.36)
    s.box(-4.1, -3.2, 0.05, 0.42, 0.7, 1.15, "#a9743f", "wood")
    s.board("flower_buckets", 0.62, 0.79, -3.85, 0.42, 1.08)
    s.board("flower_buckets", 0.62, 0.79, -3.45, 0.42, 0.92)
    for k in range(9):
        s.box(-2.55, -2.05, 0.1 + k * 0.075, 0.145 + k * 0.075, 0.75, 1.1, "#2f9a55")
        s.box(-2.58, -2.02, 0.145 + k * 0.075, 0.165 + k * 0.075, 0.72, 1.13, "#237a42")
    for x, img in ((1.15, "rack_snacks"), (2.3, "rack_paper")):
        s.box(x - 0.48, x + 0.48, 0.18, 1.5, 0.85, 1.2, "#d9dbd8")
        s.board(img, 0.92, 1.288, x, 0.2, 1.21)
        for a in (-0.5, 0.5):
            s.rod((x + a, 0.1, 1.24), (x + a, 1.62, 1.24), 0.014, "#c9cdce", "alumi")
        s.rod((x - 0.5, 1.62, 1.24), (x + 0.5, 1.62, 1.24), 0.014, "#c9cdce", "alumi")
    # 右の端の階段。黒い壁の間を上がる
    s.box(pier + 0.4, h, 0, 2.9, 0.24, 0.27, "#1f1c1b", "mortar")
    s.box(h - 0.12, h, 0, 2.9, 0.24, 1.5, "#2a2624", "mortar")
    for k in range(4):
        s.box(pier + 0.4, h - 0.12, k * 0.19, k * 0.19 + 0.19, 0.24, 1.35 - k * 0.27, "#8f8c86", "concrete")
    s.box(pier + 0.4, h, 2.9, 3.98, 0.24, 1.3, "#1f1c1b")
    s.board("potos_sign", 1.08, 0.7425, (pier + 0.4 + h) / 2, 3.05, 1.31)
    # 2階。タイルの柱の間に、奥まった大きな窓。その下は腰壁
    for a, b in ((-h, -h + 0.4), (-0.35, 0.15), (h - 0.95, h)):
        s.box(a, b, 4.06, 7.3, 0.24, 0.8, TILE, "mosaic")
    s.box(-h, h, 4.06, 4.95, 0.24, 0.78, TILE, "mosaic")
    s.box(-h, h, 6.85, 7.3, 0.24, 0.78, TILE, "mosaic")
    s.glass(-h + 0.4, -0.35, 6.85, "#c9cbc9", y=5.0, every=1.0)
    s.glass(0.15, h - 0.95, 6.85, "#c9cbc9", y=5.0, every=1.0)
    s.rail(-h + 0.1, h - 0.1, 7.42, 0.6, "#b9bcba")
    # 3階。引っ込んだクリーム色の壁
    s.box(-h, h, 7.42, 10.4, -9, -1.7, "#ddd3bd", "mortar")
    s.box(-h - 0.05, h + 0.05, 10.4, 10.55, -9, -1.6, "#b9b2a2", "concrete")
    for x in (-2.8, 0.2, 3.0):
        s.window(x, 8.3, 1.9, 1.3, "#c9cbc9", -1.7)
    s.box(h - 0.62, h - 0.12, 4.9, 7.9, 0.8, 0.98, "#1d8a4c")  # 緑の縦看板

    # 宿河原薬局。ベージュの小さなタイルのビルの1階。2階は引っ込んだバルコニー、右の角に緑の看板と吊り看板
    s = out["pharmacy"] = Shop([-100.8, 0.0], [0.134, 0.99], 7.5)
    h = s.half
    s.box(-h, h, 0, 2.75, 0, 0.24, "#c9bfae", "mosaic")
    s.box(-h, h, 2.75, 3.95, 0, 0.24, "#cfc5b4", "mosaic")
    s.box(-h, -h + 0.5, 3.95, 6.3, 0, 0.24, "#cfc5b4", "mosaic")  # バルコニーの両脇の壁
    s.box(h - 1.6, h, 3.95, 6.3, 0, 0.24, "#cfc5b4", "mosaic")
    s.box(-h, h, 6.3, 10.9, 0, 0.24, "#cfc5b4", "mosaic")
    s.box(-h + 0.5, h - 1.6, 3.95, 6.3, -0.4, 0.02, "#6f685e")  # 奥まった所の影
    s.glass(-h + 0.9, h - 2.4, 6.0, "#4a4844", 0.02, 3.95, 1.3)
    s.box(-h + 0.4, h - 1.5, 4.0, 4.95, 0.24, 0.34, "#8f8a82", "concrete")
    s.box(-h + 0.4, h - 1.5, 4.95, 5.02, 0.24, 0.4, "#b9bab8")
    for x in (-2.1, 0.0, 2.1):
        s.window(x, 7.4, 1.5, 1.5, "#4d4c4a")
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
    door = -0.7  # 庄やの入口とローソンの棟の境
    s.box(-h, door, 0, 10.2, 0, 0.24, "#a9a49a", "mosaic")
    s.box(-h, door, 10.2, 10.35, 0, 0.3, "#8f8b84", "concrete")
    for x in (-10.2, -7.6, -5.0, -2.2):
        s.window(x, 4.4, 1.7, 1.4)
        s.window(x, 7.4, 1.7, 1.4)
    s.board("funai_dental_sign", 3.4, 1.04, -7.6, 5.95, 0.28)
    # 三井住友銀行
    s.box(-10.9, -4.4, 2.5, 3.15, 0.24, 0.42, "#9a9d98", "alumi")
    s.board("smbc_front", 4.8, 0.61, -7.4, 2.52, 0.43)
    s.glass(-10.7, -4.6, 2.45, "#8d9491", 0.24, 0, 1.0)
    s.box(-10.7, -4.6, 0.05, 0.6, 0.3, 0.32, "#2f6a4c")
    # 庄やの入口。橙色の壁の通路と、瓦のひさし、手前の立て看板
    s.box(-3.3, -1.7, 0, 2.6, 0.24, 0.26, "#2b2521", "wood")
    s.box(-3.3, -2.9, 0.9, 2.6, 0.26, 0.3, "#c88f4e", "mortar")
    s.box(-3.3, -2.9, 0, 0.9, 0.26, 0.32, "#8a5a34", "wood")
    a, b = -3.7, -0.9  # 斜めの屋根
    s.face([(a, 2.66, 0.98), (b, 2.66, 0.98), (b, 3.12, 0.24), (a, 3.12, 0.24)], "#687076", "tin")
    s.face([(a, 2.6, 0.24), (b, 2.6, 0.24), (b, 2.6, 0.98), (a, 2.6, 0.98)], "#7a5a3c", "wood")
    s.face([(a, 2.6, 0.98), (b, 2.6, 0.98), (b, 2.66, 0.98), (a, 2.66, 0.98)], "#565d62")
    s.face([(a, 2.6, 0.24), (a, 2.6, 0.98), (a, 2.66, 0.98), (a, 3.12, 0.24)], "#565d62")
    s.face([(b, 2.6, 0.98), (b, 2.6, 0.24), (b, 3.12, 0.24), (b, 2.66, 0.98)], "#565d62")
    s.box(-1.62, -0.78, 0, 1.75, 0.3, 0.55, "#26242a")
    s.board("shoya_sign", 0.66, 1.62, -1.2, 0.08, 0.56)
    s.board("shoya_entrance_board", 0.55, 0.38, -3.0, 1.35, 0.33)
    # ローソンの棟。2階建てで、商店街の側の角が大きく丸い。下は赤れんが、2階の下半分は濃い赤のタイル、上は白い壁
    R, BACK_ = 2.5, -14
    corner = s.arc(h - R, 0.24 - R, R, 0, 90)
    line = [(door, 0.24)] + corner + [(h, BACK_)]
    part = lambda a0, a1, n=12: s.arc(h - R, 0.24 - R, R, a0, a1, n)
    s.d["room"] = ["lawson", 4.6]
    for y0, y1, tint, kind in ((0, 2.77, "#a06050", "brick"), (2.77, 5.7, "#73303a", "mosaic"), (5.7, 8.5, "#e4e1d8", "mortar")):
        s.wall(line, y0, y1, tint, kind)
    for (a, da), (b, db) in zip(line, line[1:]):  # 屋上
        if b - a > 1e-6:
            s.face([(a, 8.5, BACK_), (a, 8.5, da), (b, 8.5, db), (b, 8.5, BACK_)], "#a9a8a2", "concrete")
    s.band(line, 8.5, 8.72, 0.1, "#cfccc2", "concrete", back=-0.2)
    s.band(line, 5.62, 5.76, 0.12, "#d9d5ca", "concrete")
    s.band(line, 0, 0.14, 0.1, "#8d8983", "concrete")
    # 1階。れんがの柱の間のガラスと、丸い角の窓
    BROWN_ = "#46342d"
    for a, b in ((0.1, 4.55), (5.05, h - R - 0.15)):
        s.glass(a, b, 2.72, BROWN_, 0.24, 0.14, 1.45, True, (1.0,))
        s.box(a, b, 1.1, 1.24, 0.335, 0.337, "#1c4fa8")
        s.box(a, b, 1.24, 1.27, 0.335, 0.337, "#e4588f")
    for a, b in ((door, 0.1), (4.55, 5.05), (h - R - 0.15, h - R)):
        s.box(a, b, 0, 2.77, 0.24, 0.42, "#a06050", "brick")
    s.curved(part(10, 80), 0.95, 2.6, BROWN_, 4)
    s.curved([(h, -4.2), (h, -6.4)], 0.95, 2.4, BROWN_, 1)
    # 青と白の帯。角を回って側面まで続く
    s.band(line[:-1] + [(h, -7.5)], 2.77, 3.5, 0.48, "#f3f4f2", None, "#d9dad6")
    s.wall(corner + [(h, -7.5)], 2.9, 3.373, "#1c4fa8", None, 0.484)
    s.board("lawson_band", h - R - door, (h - R - door) * 150 / 2080, (door + h - R) / 2, 2.77, 0.725)
    # 2階。笠木付きの柱型と窓、丸い角の縦長の窓、側面の窓
    for x in (door + 0.25, 1.95, 4.35, 6.75, 9.15):
        s.box(x - 0.22, x + 0.22, 3.5, 5.45, 0.24, 0.5, "#73303a", "mosaic")
        s.box(x - 0.27, x + 0.27, 5.45, 5.62, 0.24, 0.56, "#d9d5ca", "concrete")
    for x in (0.75, 3.15, 5.55, 7.95):
        s.window(x, 4.0, 1.8, 1.45, "#4a3a36")
    s.curved(part(22, 68), 3.95, 7.7, "#4a3a36", 4)
    for z in (-4.4, -8.2):
        s.curved([(h, z), (h, z - 1.7)], 6.0, 7.3, "#4a3a36", 1)
    # 庄やの大看板と、側面の小さな突き出し看板
    s.box(0.2, 8.6, 5.95, 7.25, 0.24, 0.46, "#1d56b0")
    s.board("shoya_big", 8.3, 1.218, 4.4, 5.99, 0.465)
    s.box(h, h + 0.62, 4.0, 5.55, -3.0, -2.82, "#2a1a5e")
    s.board("shoya_sign", 0.58, 1.42, h + 0.31, 4.06, -2.815)

    # 郵便局。青灰の四角いタイル。左に、壁から 1.3 m 出た玄関（角の丸い銀の柱と帯、黒茶のひさし）、右に窓と局名
    s = out["post"] = Shop([-63.35, -10.5], [0.22, 0.975], 9.1)
    h = s.half
    s.d["room"] = ["shukupost", 0]
    WALL_, SILVER, DARK = "#99a4af", "#b4b8bb", "#332c2b"
    s.box(-h, h, 0, 6.6, 0, 0.24, WALL_, "slate")
    s.box(-h - 0.03, h + 0.03, 6.6, 6.74, 0, 0.3, "#c4c8ca", "alumi")
    s.glass(-h + 0.35, h - 1.0, 5.75, "#e4e6e4", y=4.35, every=1.25)
    # 玄関
    line = [(-h, 0.24)] + s.arc(-h + 0.6, 1.45 - 0.6, 0.6, -90, 0) + s.arc(-3.35 - 0.55, 1.45 - 0.55, 0.55, 0, 90) + [(-3.35, 0.24)]
    s.wall(line, 0, 2.55, SILVER, "panel")
    eave = [(-h - 0.05, 0.24)] + s.arc(-h - 0.05 + 0.75, 1.55 - 0.75, 0.75, -90, 0) + s.arc(-0.85 - 0.6, 1.55 - 0.6, 0.6, 0, 90) + [(-0.85, 0.24)]
    split = 18  # ここまでが銀の帯、先は黒茶のひさし
    s.wall(eave[:split] + [(-3.7, 1.55)], 2.55, 3.65, SILVER, "panel")
    s.wall([(-3.7, 1.55)] + eave[split:], 2.55, 3.65, DARK)
    for (a, da), (b, db) in zip(eave, eave[1:]):
        if b - a > 1e-6:
            s.face([(a, 3.65, 0.24), (a, 3.65, da), (b, 3.65, db), (b, 3.65, 0.24)], "#7d7f80", "concrete")
            s.face([(a, 2.55, 0.24), (b, 2.55, 0.24), (b, 2.55, db), (a, 2.55, da)], "#eeece4")
    s.band(eave, 3.65, 3.7, 0.025, "#8d9091", "alumi", back=-0.05)
    for x in (-2.9, -1.7):
        s.disc(x, 2.545, 0.95, 0.09, "#fffbe8")
    s.box(-1.25, -0.9, 0, 2.55, 0.24, 1.35, WALL_, "slate")
    s.box(-3.35, -1.25, 0, 0.03, 0.24, 1.6, "#a9aaa6", "concrete")
    s.glass(-3.35, -1.25, 2.55, "#c4c8ca", every=1.05, inside=True, cross=(2.15,))
    for x in (-2.83, -1.77):
        s.board("post_door", 0.94, 0.25, x, 1.02, 0.31)
    # 窓。細い・広い・細い
    for a, b, n in ((0.02, 0.6, 1), (0.8, 3.1, 1.15), (3.3, 3.88, 1)):
        s.glass(a, b, 2.55, "#c9ccce", y=0.4, every=n, inside=True)
        s.box(a - 0.05, b + 0.05, 0.34, 0.4, 0.24, 0.4, "#c9ccce", "alumi")
    s.board("post_name", 3.8, 0.742, 1.95, 2.82, 0.26)
    s.box(3.92, 4.4, 3.42, 5.12, 0.24, 0.5, "#f6f6f3")
    s.board("post_side", 0.46, 1.61, 4.16, 3.46, 0.505)
    s.box(3.92, 4.52, 2.66, 3.28, 0.24, 0.42, "#e9ebe8")
    s.board("yucho_hanging_sign", 0.6, 0.578, 4.22, 2.68, 0.425)
    # 前の車止め。玄関の先と、窓の前
    s.chain(-3.5, -2.75, 2.35)
    s.chain(-1.5, -0.4, 2.35)
    s.chain(0.6, 2.0, 2.35)
    s.chain(2.6, 4.0, 2.35)
    s.d["mail"] = [-0.42, 0.62]  # 赤いポスト (shops.js の box:0) の位置 [s, d]

    # クリエイト。ベージュの幕板に紺の帯、照明の腕、柱の奥にガラスの入口
    s = out["create"] = Shop([-78.56, -5.61], [0.3, 0.954], 11)
    h = s.half
    s.box(-h, h, 0, 3.0, 0, 0.12, "#d6ccbb", "mortar")
    s.glass(-h + 0.3, -1.6, 2.4, "#b9bcbb", 0.12, 0.6)
    s.glass(-0.9, 2.9, 2.6, "#c4c7c7", 0.12)
    s.box(-h, h, 2.85, 4.75, 0, 1.15, "#d9cbb4", "mortar")
    s.box(-h, h, 4.75, 4.95, 0, 1.18, "#232d4e")
    s.board("create_letters", 4.4, 1.482, 0.6, 3.05, 1.16)
    for x in (-1.6, 3.5):
        s.box(x - 0.17, x + 0.17, 0, 2.85, 0.8, 1.12, "#ddd3c2", "mortar")
    for x in (-0.4, 1.0, 2.4, 3.8):
        s.box(x - 0.02, x + 0.02, 4.95, 5.3, 1.0, 1.04, "#c9cbca")
        s.box(x - 0.12, x + 0.12, 5.26, 5.36, 1.0, 1.5, "#c9cbca")
    for x, col in [(-4.6, "#d2a72c"), (-3.55, "#b8332e"), (-2.5, "#e6e4de")]:
        s.box(x - 0.45, x + 0.45, 0.15, 1.6, 0.5, 0.7, "#2c2c2e")
        s.box(x - 0.38, x + 0.38, 0.45, 1.5, 0.7, 0.71, col)

    # 松電社。波板の壁の TOSHIBA、青いひさし、左は文字入りのシャッター
    s = out["matsudensha"] = Shop([-75.55, 2.66], [-0.261, -0.965], 6)
    h = s.half
    s.box(-h, h, 0, 6.2, 0, 0.24, "#d4d3cd", "tin")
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
    s.box(-h, h, 0, 4.6, 0, 0.24, "#454246", "mortar")
    s.glass(-1.2, 1.2, 2.3, "#8a8d90")
    s.board("maple_house_sign", 2.6, 1.63, 0, 2.55, 0.27)

    # キッチンオリジン。灰色のタイルの2階建て、赤い幕板、格子の付いた窓
    s = out["origin"] = Shop([-109.44, 1.45], [0.071, 0.997], 7)
    h = s.half
    s.box(-h, h, 0, 6.3, 0, 0.24, "#9d9b97", "mosaic")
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
        front_ = [b for b in shop["boxes"] if b[4] == 0]
        top, kind = max(b[3] for b in front_), (front_[0] + [None])[7]
        shade = "#" + "".join(f"{int(int(front_[0][6][i : i + 2], 16) * 0.88):02x}" for i in (1, 3, 5))
        shop["boxes"].append([-h, -0.7 if name == "row" else h, 0, top, -deep, 0, shade] + ([kind] if kind else []))  # row の右の棟は、奥まで作ってある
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
    drop, add = [], []
    for shop in shops_.values():
        if "mail" in shop:  # 店構えの前の郵便ポスト
            s, d = shop.pop("mail")
            (x, z), (nx, nz) = shop["at"], shop["n"]
            at, ahead = world(x + nz * s + nx * d, z - nx * s + nz * d), world(x + nz * s + nx * (d + 1), z - nx * s + nz * (d + 1))
            add.append(["box:0", round(at[0] * 10, 1), round(at[1] * 10, 1), round(math.atan2(ahead[0] - at[0], ahead[1] - at[1]) * 1000), 100, 100, 0])
    for kind, x, z, *_ in json.loads((APP / "data/shops.json").read_text("utf-8"))["items"]:
        if kind.split(":")[0] in ("post", "atm", "lawson", "box") and gone.buffer(2.5).contains(shapely.Point(x / 10, z / 10)):
            drop.append([x, z])
    return {"cut": cut, "drop": drop, "add": add}


signs()
row_signs()
goods()
guide_signs()
made = shops()
removed = carve(made)
(APP / "data/storefronts.json").write_text(json.dumps(made, ensure_ascii=False, separators=(",", ":")), "utf-8")
(APP / "data/storefronts-cut.json").write_text(json.dumps(removed, separators=(",", ":")), "utf-8")
print("ok", len(removed["cut"]), "棟を切り取り", len(removed["drop"]), "軒の店構えを除く")
