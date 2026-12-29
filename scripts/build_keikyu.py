"""京急本線（京急川崎〜京急鶴見と、その前後）を運転できるように、app/data/lines.json へ線路を足す。

使い方: build_odakyu.py まで済ませた lines.json（git show 1f362d9:app/data/lines.json）と、OpenStreetMap の線路 keikyu.json を用意して
        uv run --no-project --with numpy python -I -X utf8 scripts/build_keikyu.py 元のlines.json keikyu.json app/data/lines.json
keikyu.json は、Overpass API (https://overpass-api.de/api/interpreter) に次を送って取る。
        [out:json][timeout:60];way["railway"~"^(rail|platform)$"](35.4950,139.6680,35.5440,139.7120);out body geom;

- 運転する2本は rides.keikyu の up（京急鶴見へ向かう下り線）と down（京急川崎へ向かう上り線）、待避線は sides に、線路の番号を書く。
- 上下線の間隔は、OpenStreetMap では駅で狭すぎるので、GAP より狭い所を広げる。
- 高さは、平らな地面から測ったレールの高さ。駅の高架と、踏切のある地上を、30‰ より緩い坂でつなぐ。
"""

import json
import math
import sys

import numpy as np

STEP = 5  # 点の間隔 (m)
GAP = 3.6  # 上下線の間隔の最小 (m)
CARS = 6
# OpenStreetMap の way の番号。DOWN は六郷土手 → 花月総持寺、UP はその逆に並べてある
DOWN = [24302043, 24302008, 1255513009, 1285762116, 1285762115, 1554348798, 167066777, 170898212, 170876448, 1283069174, 1283069173, 1252185496, 169203923, 1252185471, 1285762114]
UP = [169203925, 1554348795, 1252185470, 1554348794, 24302070, 24302023, 1252185495, 1283069176, 1283069175, 24302115, 24302014, 170891841, 170898214, 167066750, 1554348797, 1255513010, 1554348796, 1255513008, 234765267]
SIDES = [(167066746, "down"), (24302112, "up"), (248280848, "up")]  # 京急川崎の4番線と7番線、京急鶴見の3番線。どちらの本線から分かれるか
KAGETSU = (690294642, 690294643)  # 花月総持寺のホーム
HEIGHTS = [(0, 6.5), (3310, 6.5), (3535, 0), (4500, 0), (4745, 7.2), (6035, 7.2), (6290, 0), (9999, 0)]  # 下り線の始まりからの長さと、レールの高さ (m)
STATIONS = {"京急川崎": 2244, "八丁畷": 3653, "鶴見市場": 4383, "京急鶴見": 5765}  # 停まる位置の中心。app/rides.js と同じ
CROSSINGS = [3566, 4004.5, 4294.5, 6617.5]
OWN_PLATFORMS = (1, 2)  # 駅ごと作り直すホーム（京急川崎の高架）
POLES = 45  # 架線柱の間隔 (m)

A, E2, LAT0, LON0 = 6378137, 6.69437999014e-3, math.radians(35.555), math.radians(139.67)
W = math.sqrt(1 - E2 * math.sin(LAT0) ** 2)
EAST, NORTH = A / W * math.cos(LAT0), A * (1 - E2) / W**3


def length(p):
    return np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])


def resample(p, step=STEP):
    s = length(p)
    t = np.linspace(0, s[-1], max(2, round(s[-1] / step) + 1))
    return np.stack([np.interp(t, s, p[:, k]) for k in range(p.shape[1])], 1)


def blur(v, width):
    """端の値を保ったまま、STEP おきの値をならす。"""
    r = min(round(width * 3 / STEP), len(v) - 1)
    w = np.exp(-0.5 * (np.arange(-r, r + 1) * STEP / width) ** 2)
    return np.convolve(np.concatenate([2 * v[0] - v[r:0:-1], v, 2 * v[-1] - v[-2 : -r - 2 : -1]]), w / w.sum(), "valid")


def join(ways, order):
    out = []
    for k, i in enumerate(order):
        g, near = ways[i], ways[order[1]][[0, -1]] if k == 0 else out[-1][None]
        if np.hypot(*(near - g[0]).T).min() < np.hypot(*(near - g[-1]).T).min() if k == 0 else np.hypot(*(near[0] - g[-1])) < np.hypot(*(near[0] - g[0])):
            g = g[::-1]
        out += list(g if k == 0 else g[1:])
    return np.array(out)


class Frame:
    """線の始まりからの長さ s と、左への横位置 d。"""

    def __init__(self, p):
        self.p, self.step = p, length(p)[-1] / (len(p) - 1)
        u = np.gradient(p, axis=0)
        self.u = u / np.hypot(*u.T)[:, None]

    def find(self, q):
        i = np.hypot(q[:, None, 0] - self.p[None, :, 0], q[:, None, 1] - self.p[None, :, 1]).argmin(1)
        v, u = q - self.p[i], self.u[i]
        return i * self.step + (v * u).sum(1), v[:, 0] * u[:, 1] - v[:, 1] * u[:, 0]

    def at(self, s, d):
        k = np.asarray(s) / self.step
        i = np.arange(len(self.p))
        p, u = (np.stack([np.interp(k, i, v[:, n]) for n in (0, 1)], -1) for v in (self.p, self.u))
        return p + np.stack([u[..., 1], -u[..., 0]], -1) * np.asarray(d)[..., None]


def main(source, osm, target):
    with open(source, encoding="utf-8") as f:
        lines = json.load(f)
    with open(osm, encoding="utf-8") as f:
        ways = {e["id"]: np.array([((math.radians(p["lon"]) - LON0) * EAST, (LAT0 - math.radians(p["lat"])) * NORTH) for p in e["geometry"]]) for e in json.load(f)["elements"] if e["type"] == "way"}
    raw = {"down": resample(join(ways, DOWN)), "up": resample(join(ways, UP)[::-1])}  # どちらも、六郷土手の側を始まりにする
    own = resample(np.stack([blur(raw["down"][:, k], 10) for k in (0, 1)], 1))
    frame, total = Frame(own), length(own)[-1]
    grid = np.arange(0, total, STEP)

    def across(p):
        """線 p の、grid の各点での横位置。"""
        s, d = frame.find(resample(p, 2))
        order = np.argsort(s)
        return np.interp(grid, s[order], d[order])

    plain = across(raw["up"])
    other = blur(np.minimum(plain, -GAP), 25)
    rise = blur(np.interp(grid, *np.array(HEIGHTS, float).T), 30)
    level = lambda p, s: np.concatenate([p[:, :1], np.interp(s, grid, rise)[:, None], p[:, 1:]], 1)
    up_line = frame.at(grid, other)
    sides = []
    for number, host in SIDES:
        g = resample(ways[number] if ways[number][0, 1] < ways[number][-1, 1] else ways[number][::-1])
        s, d = frame.find(g)
        rel = blur(d - (0 if host == "down" else np.interp(s, grid, plain)), 9)
        rel[0] = rel[-1] = 0
        sides.append(level(frame.at(s, rel + (0 if host == "down" else np.interp(s, grid, other))), s))
        print("待避線", number, f"{s[0]:.0f}〜{s[-1]:.0f} m、横へ最大 {np.abs(rel).max():.1f} m")

    # もとの線路のうち、作り直した線路と重なる所を除く
    done = np.concatenate([resample(p, 0.5) for p in (raw["down"], raw["up"], *(ways[n] for n, _ in SIDES))])
    kept, place = [], {}
    fixed = {n for r in lines["rides"].values() for n in (r["up"], r["down"], *r.get("sides", []))}
    for n, flat in enumerate(lines["tracks"]):
        p = np.array(flat, float).reshape(-1, 3)
        place[n] = len(kept)
        near = np.zeros(len(p), bool) if n in fixed else np.array([np.hypot(done[:, 0] - x, done[:, 1] - z).min() < 0.5 for x, _, z in p])
        if not near.any():
            kept.append(flat)
            continue
        fine = resample(p[:, [0, 2, 1]], 3)
        far = np.array([np.hypot(done[:, 0] - x, done[:, 1] - z).min() > 0.35 for x, z, _ in fine])
        edges = np.flatnonzero(np.diff(np.concatenate([[False], far, [False]]).astype(int)))
        for a, b in edges.reshape(-1, 2):
            a, b = max(0, a - 1), min(len(fine), b + 1)
            if (b - a) * 3 > 25:
                kept.append(np.round(fine[a:b][:, [0, 2, 1]], 2).ravel().tolist())
                print("残した線路", n, fine[a].round().tolist(), fine[b - 1].round().tolist())
    number = {}
    for name, p in (("up", level(own, length(own))), ("down", level(up_line, grid)[::-1])):
        number[name] = len(kept)
        kept.append(np.round(p, 2).ravel().tolist())
    number["sides"] = list(range(len(kept), len(kept) + len(sides)))
    kept += [np.round(p, 2).ravel().tolist() for p in sides]
    print("線路", len(lines["tracks"]), "→", len(kept), f"運転する線路 {total:.0f} m、最急 {np.abs(np.diff(rise) / STEP * 1000).max():.0f}‰")

    lines["tracks"] = kept
    for r in lines["rides"].values():
        r.update({k: [place[n] for n in v] if k == "sides" else place[v] for k, v in r.items() if k in ("up", "down", "sides")})
    lines["level"] = [place[n] for n in lines["level"]]
    for p in lines["paths"]:
        if "track" in p:
            p["track"] = place[p["track"]]
    lines["rides"]["keikyu"] = {**number, "crossings": CROSSINGS}
    back = Frame(up_line[::-1])
    stops = {"up": list(STATIONS.values()), "down": [round(float(s), 1) for s in sorted(back.find(frame.at(np.array(list(STATIONS.values()), float), np.interp(list(STATIONS.values()), grid, other)))[0])]}
    crimson = [p for p in lines["paths"] if p["kind"] == "crimson"]
    for p, way in zip(crimson, ("down", "up")):  # 前のほうが川崎へ向かう列車
        p.pop("pts")
        p.update(cars=CARS, kmh=90, stops=stops[way], track=number[way])
    lines["platforms"] = [p for n, p in enumerate(lines["platforms"]) if n not in OWN_PLATFORMS] + [[0, *np.round(ways[n][:-1], 1).ravel().tolist()] for n in KAGETSU]

    # 架線柱。線路の外側に、上下線を交互に立てる
    tracks = np.concatenate([own, up_line, *(p[:, [0, 2]] for p in sides)])
    poles = [p for p in lines["poles"] if np.hypot(tracks[:, 0] - p[0], tracks[:, 1] - p[2]).min() > 4.2 or not 0 < frame.find(np.array([[p[0], p[2]]]))[0][0] < total - 5]
    gone, outer = len(lines["poles"]) - len(poles), {1: np.zeros(len(grid)), -1: other.copy()}
    for p in sides:
        s, d = frame.find(p[:, [0, 2]])
        inside = (grid > s.min()) & (grid < s.max())
        for way, pick in ((1, np.maximum), (-1, np.minimum)):
            outer[way][inside] = pick(outer[way], np.interp(grid, s, d))[inside]
    halts = [(2130, 2358), (3593, 3713), (4303, 4462), (5653, 5859)]
    for way in (1, -1):
        for s in np.arange(20, total - 10, POLES):
            if any(a < s < b for a, b in halts[1:3]) or any(abs(s - c) < 8 for c in CROSSINGS):
                continue  # 相対式ホームの上と、踏切の道
            if halts[3][0] < s < halts[3][1] and way > 0:
                continue  # 京急鶴見の1番線のホーム
            q, a = frame.at(s, np.interp(s, grid, outer[way]) + way * 3.05), frame.u[round(s / frame.step)]
            poles.append([round(float(q[0]), 1), round(float(np.interp(s, grid, rise)), 2), round(float(q[1]), 1), round(math.atan2(*a) * 1000), way])
    print("架線柱", gone, "→", len(poles) - len(lines["poles"]) + gone)
    lines["poles"] = poles
    with open(target, "w", encoding="utf-8", newline="\n") as f:
        json.dump(lines, f, ensure_ascii=False, separators=(",", ":"))


main(*sys.argv[1:4])
