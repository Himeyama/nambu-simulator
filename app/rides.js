// 南武線のほかに運転できる路線。京浜東北線（川崎〜鶴見）と横須賀線（新川崎〜武蔵小杉）。
// 線路は scripts/build_rides.py が lines.json に入れたもの。up（距離程が増える向き、way = 1）を基準に、下り線は横位置と高さの差で持つ。
import { Gates } from "./gates.js?v=52";
import { Lines } from "./lines.js?v=52";
import { Route } from "./route.js?v=52";
import { Signals } from "./signals.js?v=52";
import { Signs } from "./signs.js?v=52";

const G = 1.6; // 線路の中心からホームの端まで
const up = (n) => ["up", n], down = (n) => ["down", n], fence = (n) => ["within", "down", n]; // fence は、線路に面していない側の、下り線からの横位置
const SHOWN = 1300; // 駅を組み立てる距離 (m)
const STEP = 5;

/**
 * middle は、駅の中心の距離程 (m)。駅の寸法の書き方は stations-data.js と同じ。
 * model は、南武線と形の違う車両のモデル。bands は、南武線のモデルを使うときの、車両の [窓の下の帯と窓の上の帯, その下の帯, いちばん下の細い線] の色。bound は、行先表示器に出す行き先。
 */
const SPECS = {
  keihin: {
    name: "京浜東北線", cars: 10, limit: 90, code: "京浜", paths: { 1: 16, [-1]: 17 },
    kind: "各停", bound: { 1: "大船", [-1]: "大宮" }, bands: ["#16a4da", "#16a4da", "#0f86bd"],
    motors: [3, 4, 5, 7, 8, 9], pantographs: [4, 8],
    look: {
      name: "京浜東北線", roman: "Keihin-Tōhoku Line", color: "#00a7e3", mark: "JK",
      ways: { 1: ["横浜・大船方面", "for Yokohama & Ōfuna"], [-1]: ["東京・大宮方面", "for Tōkyō & Ōmiya"] }, ends: ["蒲田", "新子安"],
      names: {
        蒲田: ["17", "かまた", "Kamata", "蒲田", "가마타"], 川崎: ["16", "かわさき", "Kawasaki", "川崎", "가와사키"],
        鶴見: ["15", "つるみ", "Tsurumi", "鹤见", "쓰루미"], 新子安: ["14", "しんこやす", "Shin-Koyasu", "新子安", "신코야스"],
      },
    },
    stations: [
      ["川崎", 1307, {
        open: "right", down: 0, doors: "wall", crowd: 70,
        platforms: [{ from: -111, to: 111, left: up(-G), right: down(G), number: ["3", "4"], roofs: [[-111, 111, "wing"]], stairs: [[-62, -48], [22, 8], [46, 32]] }],
        halls: [{ s: [-104, 57], d: [-34, 60], y: [6.8, 18], elsewhere: true }], // 南武線の川崎駅と一緒に作る
      }],
      ["鶴見", 4531, {
        open: "right", down: 0, doors: "wall", crowd: 48,
        platforms: [{ from: -105, to: 105, left: up(-G), right: down(G), number: ["1", "2"], roofs: [[-96, 98, "wing"]], stairs: [[-38, -24], [38, 24]] }],
        halls: [{ s: [-22, 22], d: [-19, 7.4], y: [6.6, 12.4], wall: "#e4e0d6", roof: "#a9aeac", name: true, bare: true, posts: [-18.4, 2.65] }],
      }],
    ],
  },
  yokosuka: {
    name: "横須賀線", model: "e235-yokosuka.glb?v=2", cars: 11, limit: 110, code: "横須", paths: { 1: 12, [-1]: 13 },
    kind: "普通", bound: { 1: "千葉", [-1]: "逗子" }, bands: ["#1f4e9c", "#efe3bd", "#1f4e9c"],
    motors: [2, 3, 6, 7, 9, 10], pantographs: [3, 7, 10],
    look: {
      name: "横須賀線", roman: "Yokosuka Line", color: "#1f5aa8", mark: "JO",
      ways: { 1: ["品川・東京・千葉方面", "for Shinagawa, Tōkyō & Chiba"], [-1]: ["横浜・大船・逗子方面", "for Yokohama, Ōfuna & Zushi"] }, ends: ["横浜", "西大井"],
      names: {
        横浜: ["13", "よこはま", "Yokohama", "横滨", "요코하마"], 新川崎: ["14", "しんかわさき", "Shin-Kawasaki", "新川崎", "신카와사키"],
        武蔵小杉: ["15", "むさしこすぎ", "Musashi-Kosugi", "武藏小杉", "무사시코스기"], 西大井: ["16", "にしおおい", "Nishi-Ōi", "西大井", "니시오이"],
      },
    },
    stations: [
      ["新川崎", 3230, {
        open: "right", down: 0, doors: null, crowd: 40,
        platforms: [{ from: -158, to: 158, left: up(-G), right: down(G), number: ["2", "1"], roofs: [[-120, 125, "wing"]], stairs: [[-54, -40], [10, -4]] }],
        halls: [{ s: [-38, -6], d: [-19, 3.6], y: [6.6, 11.8], wall: "#dcdfdd", roof: "#8f9a9c", name: true, bare: true, posts: [-18.4, 2.9] }],
      }],
      ["武蔵小杉", 5920, {
        open: "right", down: -50, doors: null, crowd: 64,
        platforms: [
          { from: -157, to: 157, left: up(-G), right: fence(2.3), number: ["3"], roofs: [[-150, 150, "slope"]], stairs: [[-52, -38, -1], [38, 24, -1]] },
          { from: -200, to: 104, left: down(-G), right: fence(-9), number: ["4"], roofs: [[-196, 100, "slope"]], stairs: [[-90, -76, -1], [-6, -20, -1]] },
        ],
      }],
    ],
  },
};
export const READINGS = { 鶴見: "つるみ", 新川崎: "しんかわさき" };

/** [x, y, z, …] の折れ線を、始まりからの長さが STEP おきの点の並びにする。 */
function even(flat) {
  const p = [], t = [];
  for (let i = 0; i < flat.length; i += 3) {
    const q = flat.slice(i, i + 3), l = p.length ? Math.hypot(q[0] - p.at(-1)[0], q[2] - p.at(-1)[2]) : 1;
    if (l > 1e-6) { t.push(p.length ? t.at(-1) + l : 0); p.push(q); }
  }
  const out = [];
  for (let s = 0, i = 1; s <= t.at(-1); s += STEP) {
    while (t[i] < s) i++;
    const k = (s - t[i - 1]) / (t[i] - t[i - 1]);
    out.push(p[i].map((v, n) => p[i - 1][n] + (v - p[i - 1][n]) * k));
  }
  return out;
}
/** xs（増える順）の点の値 ys を、x で補間する。範囲の外は端の値。 */
function mix(xs, ys, x) {
  if (x <= xs[0]) return ys[0];
  if (x >= xs.at(-1)) return ys.at(-1);
  let a = 0, b = xs.length - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (xs[m] <= x) a = m; else b = m; }
  return ys[a] + ((ys[b] - ys[a]) * (x - xs[a])) / (xs[b] - xs[a]);
}

export class Ride {
  constructor(id, layout, terrain) {
    const spec = SPECS[id], main = even(layout.tracks[layout.rides[id].up]), other = even(layout.tracks[layout.rides[id].down]), g = main.map(([x, , z]) => terrain.at(x, z));
    Object.assign(this, spec, { id });
    const route = (this.route = new Route({ step: STEP, end: (main.length - 1) * STEP, x: main.map((p) => p[0]), z: main.map((p) => p[2]), h: main.map((p, i) => p[1] - g[i]), g, crossings: [], gaps: [] }));
    // 下り線の点を、上り線から見た距離程・横位置・高さの差に直す
    const seen = other.map(([x, y, z], i) => {
      let s = route.nearest(x, z), d = 0;
      for (let k = 0; k < 3; k++) { const p = route.at(s), a = route.angle(s), dx = x - p.x, dz = z - p.z; d = dx * Math.cos(a) - dz * Math.sin(a); s += dx * Math.sin(a) + dz * Math.cos(a); }
      return { s, d, rise: y - route.at(s).h, run: i * STEP };
    }).filter(({ d }) => Math.abs(d) < 40);
    this.run = [seen.map((p) => p.run), seen.map((p) => p.s)]; // 下り線の始まりからの長さと、距離程
    const rows = [...seen].sort((a, b) => a.s - b.s), xs = rows.map((p) => p.s), list = (key) => main.map((_, i) => mix(xs, rows.map((p) => p[key]), i * STEP)), offset = list("d");
    this.edges = { 1: route.end - 20, [-1]: -(Math.max(0, xs[0]) + 20) }; // ここより先へは走れない（進む向きに増える位置）
    this.lines = new Lines({ down: offset, rise: list("rise"), left: main.map(() => 0), right: offset, extras: [], timetable: [], ups: [] },
      spec.stations.map(([name, middle, shape]) => ({ name, middle, at: middle + spec.cars * 10, spec: shape })), spec.cars);
    Object.assign(this.lines, { look: spec.look, coming: (station, way, minutes) => this.#coming(station, way, minutes) });
  }

  /** 信号機・標識・ホームドアを置く。rails は、並走する線路と列車 (rails.js)。 */
  build(world, clear, rails) {
    this.rails = rails;
    this.gates = new Gates(world, this.route, this.lines);
    this.signs = new Signs(world, this.route, this.lines, clear, this.limit);
    this.signals = new Signals(world, this.route, this.lines, clear);
    this.materials = [this.gates, this.signs, this.signals].flatMap((o) => o.materials);
  }

  /** (x, z) が、この路線の線路か駅の近くか。 */
  passes(x, z) {
    this.cells ??= new Set(this.route.x.flatMap((px, i) => [-1, 0, 1].flatMap((a) => [-1, 0, 1].map((c) => `${Math.floor(px / 64) + a},${Math.floor(this.route.z[i] / 64) + c}`))));
    return this.cells.has(`${Math.floor(x / 64)},${Math.floor(z / 64)}`);
  }
  path(way) { return this.rails.paths[this.paths[way]]; }

  /** 駅 station から、分単位の時刻 minutes の後に出る2本。rails.js の列車と同じ時刻になる。 */
  #coming(station, way, minutes) {
    const { journey, shift, every } = this.path(way), leg = way > 0 ? station.i : this.lines.stations.length - 1 - station.i, leave = journey.legs[leg].next - shift, first = leave + Math.ceil((minutes * 60 - leave) / every) * every;
    return [first, first + every].map((time) => { const m = Math.floor(time / 60); return [this.kind, `${Math.floor(m / 60) % 24}:${String(m % 60).padStart(2, "0")}`, this.bound[way]]; });
  }

  /** way の向きに走っている列車。center は編成の中心の距離程。 */
  trains(way, clock) {
    const { journey, shift, every, cars } = this.path(way), out = [];
    for (let t = (clock + shift) % every; t < journey.end; t += every) {
      const now = journey.at(t), at = now.s - cars * 10;
      if (at > 0 && (way > 0 ? at < this.route.end : at < this.run[0].at(-1))) out.push({ center: way > 0 ? at : mix(...this.run, at), way, speed: now.v, half: cars * 10 });
    }
    return out;
  }

  /** here は見ている所。own は、自分がこの路線を走っているときの { center, way }。wanted(station, track) は、ホームドアが開いているべきか。 */
  update(here, dt, clock, own, wanted) {
    const s = this.route.nearest(here.x, here.z), p = this.route.at(s), near = Math.hypot(p.x - here.x, p.z - here.z) < 1500, at = near ? s : -1e6;
    this.gates.update(at, dt, wanted);
    this.signs.update(at);
    this.oncoming = [1, -1].filter((way) => way !== own?.way).flatMap((way) => this.trains(way, clock));
    this.signals.update(at, own ? [...this.oncoming, own] : this.oncoming);
  }
}

/** 見ている所に近い駅を組み立て、遠い駅を片付ける。組み立てた駅は、南武線の駅と一緒に town.platforms に入れる。 */
export class Halts {
  constructor(world, rides, town, build, dispose) {
    this.list = rides.flatMap((ride) => ride.lines.stations.map((station) => ({ ride, station, key: `${ride.id} ${station.i}`, ...ride.route.at(station.middle) })));
    Object.assign(this, { world, town, build, dispose });
  }
  /** 足りない駅を1つ作ったら true。 */
  update({ x, z }) {
    const { platforms, land, minutes } = this.town;
    for (const { ride, station, key, x: sx, z: sz } of this.list) {
      const near = Math.hypot(sx - x, sz - z) < SHOWN, group = platforms.get(key), { stations, look } = ride.lines;
      if (!near && group) { this.dispose(group); platforms.delete(key); }
      if (!near || group) continue;
      const made = this.build(ride.route, ride.lines, minutes, station, stations[station.i - 1]?.name ?? look.ends[0], stations[station.i + 1]?.name ?? look.ends[1], land);
      made.userData.halt = { ride, station };
      platforms.set(key, made);
      this.world.add(made);
      return true;
    }
    return false;
  }
  /** (x, z) が、駅のホームか駅舎にかかるか。 */
  covers(x, z) {
    return this.list.some(({ ride, station, x: sx, z: sz }) => {
      if (Math.hypot(sx - x, sz - z) > 240) return false;
      const { route, lines } = ride, s = route.nearest(x, z), p = route.at(s), a = route.angle(s), d = (x - p.x) * Math.cos(a) - (z - p.z) * Math.sin(a), k = s - station.middle;
      return station.platforms.some((q) => k > q.from - 3 && k < q.to + 3 && d < lines.edge(q.left, s) + 2 && d > lines.edge(q.right, s) - 2)
        || (station.halls ?? []).some((h) => !h.elsewhere && k > h.s[0] - 2 && k < h.s[1] + 2 && d > h.d[0] - 2 && d < h.d[1] + 2);
    });
  }
}
