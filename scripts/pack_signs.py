"""video-texture で作った画像を、宿河原駅の周りで使う app/signs/ の WebP にする。

使い方: uv run --no-project --with pillow --with numpy python -I -X utf8 scripts/pack_signs.py 素材のフォルダー app/signs

素材のフォルダーには tex・tex2・tex3 があり、同じ名前があれば、後のものを使う。
抜く色（マゼンタ）は透明にする。大きさ (px, 長い辺) は、画面で見える寸法に合わせる。
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image

SIZES = {
    2048: ["shukugawara_map_panel", "tama_area_guide_map", "station_braille_map"],
    1024: ["shukugawara_map_header", "tama_area_guide_directory", "station_clinic_board", "exit_sign_traced", "funai_dental_sign", "shoya_sign", "kawashin_atm_front",
           "kawasaki_shinkin_sign", "yucho_hanging_sign", "create_sign", "shukugawara_pharmacy_sign", "kitchen_origin_sign", "koban_wall", "station_front_tile"],
    512: ["shoya_entrance_board", "shukugawara_pharmacy_sign_wall", "fare_adjust_sign", "no_smoking_paper", "no_smoking_footbridge", "emergency_stop_sign",
          "pigeon_caution_poster", "elevator_priority_poster", "elevator_sign_footbridge", "elevator_to_platform_sign", "lost_item_sign", "ticket_notice_posters",
          "manhole_covers", "manhole_grid_round"],
}


def main():
    source, out = Path(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    for size, names in SIZES.items():
        for name in names:
            found = [p for p in (source / d / f"{name}.png" for d in ("tex", "tex2", "tex3")) if p.exists()]
            if not found:
                print("無い:", name)
                continue
            rgba = np.array(Image.open(found[-1]).convert("RGBA"))
            r, g, b = (rgba[..., i].astype(int) for i in range(3))
            rgba[(r > 230) & (g < 40) & (b > 230)] = 0
            image = Image.fromarray(rgba)
            image.thumbnail((size, size), Image.LANCZOS)
            image.save(out / f"{name}.webp", quality=88, method=6)
            print(name, image.size, found[-1].parent.name)


if __name__ == "__main__":
    main()
