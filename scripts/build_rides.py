"""京浜東北線（川崎〜鶴見）と横須賀線（新川崎〜武蔵小杉）を運転できるように、app/data/lines.json の線路を整える。

使い方: git show 0def588:app/data/lines.json > 元.json のように整える前のデータを取り出してから
        uv run --no-project --with numpy python -I scripts/build_rides.py 元.json app/data/lines.json

- 運転する4本の線路を、区切りのない1本ずつの滑らかな線にして tracks の後ろに足し、もとの区切られた線路は除く。
- 高さを、交わる道路や線路の上を越えられるまま、なだらかにする。近くを並んで走る線路も同じだけ上げ下げする。
- 走る列車の経路 paths を鶴見の先まで延ばす。運転する線路を走る経路は、pts の代わりに線路の番号 track を持つ。
- rides に、路線ごとの線路の番号（up = 距離程が増える向き）を書く。駅は app/rides.js で決める。
"""

import json
import sys

import numpy as np

STEP = 5  # 点の間隔 (m)
SMOOTH = 12  # 折れ目をならす幅 (m)
EASE = 30  # 勾配の変わり目をならす幅 (m)
BESIDE = (6, 30)  # 運転する線路からこの距離 (m) までの線路は同じだけ上下させ、次の距離までに弱めていく
OWN_PLATFORMS = (0, 1, 3, 8)  # 駅ごと作り直すホーム（武蔵小杉の2つ・川崎の京浜東北線・新川崎）
# 停まる位置の中心の、up の線路の始まりからの距離 [up, down] (m)。app/rides.js の駅と同じ
STOPS = {"keihin": [(1307, 1307), (4531, 4531)], "yokosuka": [(3230, 3230), (5920, 5870)]}


def points(flat):
    return np.array(flat, float).reshape(-1, 3)


def length(p):
    return np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p[:, [0, 2]], axis=0).T))])


def resample(p, step=STEP):
    s = length(p)
    keep = np.concatenate([[True], np.diff(s) > 1e-6])
    p, s = p[keep], s[keep]
    t = np.linspace(0, s[-1], max(2, round(s[-1] / step) + 1))
    return np.stack([np.interp(t, s, p[:, k]) for k in range(3)], 1)


def blur(v, width):
    """端の値を保ったまま、点の並びをならす。"""
    r = round(width * 3 / STEP)
    w = np.exp(-0.5 * (np.arange(-r, r + 1) * STEP / width) ** 2)
    padded = np.concatenate([2 * v[0] - v[r:0:-1], v, 2 * v[-1] - v[-2:-r - 2:-1]])
    return np.convolve(padded, w / w.sum(), "valid")


def away(p, chain):
    """点ごとの、折れ線 chain までの距離と、いちばん近い所の chain の番号。"""
    d = np.hypot(p[:, None, 0] - chain[None, :, 0], p[:, None, 2] - chain[None, :, 2])
    return d.min(1), d.argmin(1)


def extend(path, track):
    """path の端のうち track に付いているほうを、track の遠い端まで延ばす。"""
    p, t = points(path), points(track)
    if np.hypot(*(p[0] - t[np.hypot(*(t - p[0])[:, [0, 2]].T).argmin()])[[0, 2]]) < np.hypot(*(p[-1] - t[np.hypot(*(t - p[-1])[:, [0, 2]].T).argmin()])[[0, 2]]):
        return extend(p[::-1].ravel(), track)[::-1]
    t = t if t[0, 2] < t[-1, 2] else t[::-1]
    return np.concatenate([p, t[t[:, 2] > p[-1, 2] + 3]])


def heights(chain, marks):
    """z が marks の範囲にある所の高さを、(z, 高さ) を結ぶ線で置き換える。"""
    marks = np.array(sorted(marks), float)
    z = chain[:, 2]
    inside = (z >= marks[0, 0]) & (z <= marks[-1, 0])
    chain[inside, 1] = np.interp(z[inside], marks[:, 0], marks[:, 1])


def main(source, target):
    with open(source, encoding="utf-8") as f:
        data = json.load(f)
    tracks, paths = data["tracks"], data["paths"]
    raw = {
        "keihin up": extend(paths[16]["pts"], tracks[86]), "keihin down": extend(paths[17]["pts"], tracks[87]),
        "yokosuka up": points(paths[12]["pts"]), "yokosuka down": points(paths[13]["pts"]),
    }
    before = {name: resample(p) for name, p in raw.items()}
    chains = {}
    for name, p in before.items():
        q = p.copy()
        if name.startswith("keihin"):
            # 川崎の南は、並んで走る南武線と同じ高さで越える。鶴見川は橋で渡る
            heights(q, [(2640, 0), (2970, 4.5), (3290, 0)])
            heights(q, [(4030, 0), (4330, 3.6), (4510, 3.6), (4810, 0)])
        elif name.endswith("up"):
            heights(q, [(-350, 0), (-710, 3.4), (-800, 3.4), (-1330, 6.5), (-2000, 6.5)])  # 矢上川を渡り、貨物線を越えて武蔵小杉の高架へ
        else:
            heights(q, [(-350, 0), (-710, 3.4), (-1250, 3.4), (-1850, 6.5), (-2000, 6.5)])
        for k, width in ((0, SMOOTH), (1, EASE), (2, SMOOTH)):
            q[:, k] = blur(q[:, k], width)
        chains[name] = q

    def follow(p):
        """運転する線路の上げ下げに合わせて動かした、点の並び。"""
        p = p.copy()
        most, move = np.zeros(len(p)), np.zeros(len(p))
        for name, chain in chains.items():
            old = before[name]
            d, i = away(p, old)
            near = (d < BESIDE[1]) & (np.abs(p[:, 1] - old[i, 1]) < 0.8)
            w = np.clip((BESIDE[1] - d) / (BESIDE[1] - BESIDE[0]), 0, 1) * near
            better = w > most
            move[better] = (w * (chain[i, 1] - old[i, 1]))[better]
            most = np.maximum(most, w)
        p[:, 1] = np.maximum(p[:, 1] + move, 0)
        return p

    kept = []
    for t in tracks:
        p = points(t)
        if any((away(resample(p, 4), c)[0] < 2.7).mean() > 0.999 and (away(p, resample(raw[n], 0.5))[0] < 0.3).all() for n, c in before.items()):
            continue  # 運転する線路そのもの
        fine = resample(p, 10)
        moved = follow(fine)
        kept.append(t if np.abs(moved - fine).max() < 0.01 else np.round(moved, 2).ravel().tolist())
    print("線路", len(tracks), "→", len(kept), "+ 4")
    number = {}
    for name, chain in chains.items():
        number[name] = len(kept)
        kept.append(np.round(chain, 2).ravel().tolist())
        grade = np.diff(chain[:, 1]) / np.diff(length(chain)) * 1000
        print(name, f"{length(chain)[-1]:.0f} m 最急 {np.abs(grade[80:-80]).max():.0f}‰")

    def stop(line, way, at):
        up, own = chains[f"{line} up"], chains[f"{line} {way}"]
        p = up[round(at / (length(up)[-1] / (len(up) - 1)))]
        return round(float(length(own)[np.hypot(own[:, 0] - p[0], own[:, 2] - p[2]).argmin()]), 1)

    for i, line, way in ((12, "yokosuka", "up"), (13, "yokosuka", "down"), (16, "keihin", "up"), (17, "keihin", "down")):
        paths[i].pop("pts")
        paths[i].pop("gates", None)
        stops = [stop(line, way, at[way == "down"]) for at in STOPS[line]]
        paths[i].update(track=number[f"{line} {way}"], stops=sorted(stops))
    for i, near in ((18, 89), (19, 88), (20, 98), (21, 93)):  # 東海道線と京急線
        old = points(paths[i]["pts"])
        new = extend(paths[i]["pts"], tracks[near])
        if len(new) and new[0, 2] > old[0, 2] + 10:  # 手前へ延ばした分だけ、停まる位置がずれる
            shift = length(new)[np.hypot(*(new - old[0])[:, [0, 2]].T).argmin()]
            paths[i]["stops"] = [round(s + shift, 1) for s in paths[i]["stops"]]
        paths[i]["pts"] = np.round(follow(resample(new, 10)), 2).ravel().tolist()

    data["tracks"] = kept
    data["platforms"] = [p for n, p in enumerate(data["platforms"]) if n not in OWN_PLATFORMS]
    poles = np.array(data["poles"], float)
    poles[:, :3] = follow(poles[:, :3])
    in_station = np.zeros(len(poles), bool)
    for line, stations in STOPS.items():
        up, down = chains[f"{line} up"], chains[f"{line} down"]
        for at in stations:
            for place in at:
                near = up[round(place / 5) - 22: round(place / 5) + 23]
                d, i = away(poles, near)
                beside = away(poles, down)[0]
                gap = away(near, down)[0][i]
                in_station |= (d < gap) & (beside < gap) & (i > 0) & (i < len(near) - 1)  # 上下の線路の間、つまりホームの上
    data["poles"] = [[round(p[0], 1), round(p[1], 2), round(p[2], 1), round(p[3]), round(p[4])] for p, skip in zip(poles.tolist(), in_station) if not skip]
    print("架線柱", len(poles), "→", len(data["poles"]))
    data["rides"] = {line: {"up": number[f"{line} up"], "down": number[f"{line} down"]} for line in ("keihin", "yokosuka")}
    with open(target, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))


main(*sys.argv[1:3])
