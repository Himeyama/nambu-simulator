// 南武線と並んだり交わったりする、ほかの路線。線路・高架橋・ホームと、その上を走る列車。
// 京浜東北線と東海道線は同じ E233系なので、近くでは南武線の車両の形を、帯の色と行先を替えて使う (e233.js)。
// 東海道新幹線は N700S (scripts/build_n700s.py)。ほかの車両は形も色も簡略にした架空のもので、実在の会社の標章や塗装は再現しない。
import { block, Rows } from "./piers.js?v=90";
import * as THREE from "three";
import { mast } from "./catenary.js?v=90";
import { Builder } from "./scenery.js?v=90";
import { E233 } from "./e233.js?v=90";
import { Journey } from "./motion.js?v=90";
import { DEEP } from "./water.js?v=90";
import { SIGHT } from "./light.js?v=90";
import { BROAD, Junctions } from "./turnouts.js?v=90";

const GROUND = -0.6, CELL = 400;
const REACH = 800; // 列車を描く距離 (m)

/** 折れ線に沿う帯。横位置 left〜right、高さ y〜y+h（線路の高さから）。down に地形を渡すと、下の端を地面に付ける。left・right は点ごとの値の並びでもよく、null の所には作らない。run は、絵の始まりの位置。wall は、横の面だけを変えるときの [材質, 色]。 */
function along(b, pts, left, right, y, h, tint, { kind = "plain", skin = null, size = 1, under = false, down = null, run = 0, wall = null } = {}) {
  const side = (d, i) => (typeof d === "number" ? d : d[i]);
  const corner = (i, d, top) => {
    const p = pts[i], a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)], dx = c[0] - a[0], dz = c[2] - a[2], l = Math.hypot(dx, dz) || 1;
    return [p[0] + (dz / l) * d, top === null ? Math.min(p[1] - 0.3, GROUND + down.at(p[0], p[2])) : p[1] + top, p[2] - (dx / l) * d];
  };
  const [flank, shade] = wall ?? [kind, tint];
  for (let i = 1; i < pts.length; i++) {
    const n = i - 1, length = Math.hypot(pts[i][0] - pts[n][0], pts[i][2] - pts[n][2]), low = down ? null : y;
    const [ln, li, rn, ri] = [side(left, n), side(left, i), side(right, n), side(right, i)];
    if (length < 0.01 || ln === null || li === null) { run += length; continue; }
    const [a, c, d, e] = [corner(n, ln, y + h), corner(i, li, y + h), corner(i, ri, y + h), corner(n, rn, y + h)];
    const uv = skin && [[0, run / size], [0, (run + length) / size], [1, (run + length) / size], [1, run / size]];
    b.face(skin ?? kind, [a, d, c, a, e, d], [0, 1, 0], uv && [uv[0], uv[2], uv[1], uv[0], uv[3], uv[2]], tint);
    if (h > 0.001 || down) {
      const [p, q, r, s] = [corner(n, ln, low), corner(i, li, low), corner(i, ri, low), corner(n, rn, low)];
      const nx = (pts[i][2] - pts[n][2]) / length, nz = -(pts[i][0] - pts[n][0]) / length;
      b.face(flank, [p, c, q, p, a, c], [nx, 0, nz], null, shade);
      b.face(flank, [s, r, d, s, d, e], [-nx, 0, -nz], null, shade);
      if (under) b.face(kind, [p, q, r, p, r, s], [0, -1, 0], null, tint);
    }
    run += length;
  }
}

/** 並んで盛土の上を走る線路どうしの間に溝ができないよう、線路ごとの砕石の幅を決める関数を返す。返す関数は、点 p・向き u の [左, 右] の端の横位置を求める。 */
function beds(tracks) {
  const SIZE = 10, HALF = 2.2, FAR = 9, cells = new Map(), key = (x, z) => `${Math.floor(x / SIZE)},${Math.floor(z / SIZE)}`;
  for (const { pts } of tracks) for (let i = 1; i < pts.length; i++) {
    const [p, q] = [pts[i - 1], pts[i]], n = Math.ceil(Math.hypot(q[0] - p[0], q[2] - p[2]) / 1.5) || 1;
    for (let k = 0; k < n; k++) { const at = p.map((v, j) => v + ((q[j] - v) * k) / n), c = key(at[0], at[2]); if (!cells.has(c)) cells.set(c, []); cells.get(c).push(at); }
  }
  return ([x, y, z], u) => {
    let left = Infinity, right = Infinity;
    for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (const q of cells.get(key(x + a * SIZE, z + c * SIZE)) ?? []) {
      const dx = q[0] - x, dz = q[2] - z, g = dx * u[1] - dz * u[0];
      if (Math.abs(dx * u[0] + dz * u[1]) > 1 || Math.abs(q[1] - y) > 0.9 || Math.abs(g) < 1.5) continue;
      if (g > 0) left = Math.min(left, g); else right = Math.min(right, -g);
    }
    const reach = (g) => (g < FAR ? Math.max(HALF, g / 2 + 0.03) : HALF);
    return [reach(left), -reach(right)];
  };
}

/** 砂利のない高架の線路。コンクリートの路盤に、短いまくらぎを直に並べる。start は、まくらぎの間隔をそろえるための、折れ線の始まりの位置。 */
function slabTrack(b, pts, start, under) {
  const PITCH = 0.625;
  along(b, pts, 1.3, -1.3, -0.25, 0.035 - under, "#a3a39d");
  let run = start;
  for (let i = 1; i < pts.length; i++) {
    const [p, q] = [pts[i - 1], pts[i]], l = Math.hypot(q[0] - p[0], q[2] - p[2]), u = [(q[0] - p[0]) / l, (q[2] - p[2]) / l];
    if (l < 0.01) continue;
    for (let s = Math.ceil(run / PITCH) * PITCH; s < run + l; s += PITCH) {
      const at = (d) => [p[0] + u[0] * (s - run) + u[1] * d, p[1] + ((q[1] - p[1]) * (s - run)) / l, p[2] + u[1] * (s - run) - u[0] * d];
      along(b, [at(1), at(-1)], 0.12, -0.12, -0.23, 0.062 - under, "#c1c0b8");
    }
    run += l;
  }
}

/** 折れ線から side だけ横へ離して壁を立てられる区間。隣の線路にかかる所は除く。 */
function besides(clear, pts, side, low, high) {
  const fine = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[2] - p[2]) / 3));
    for (let k = 1; k <= n; k++) fine.push(p.map((v, j) => v + ((q[j] - v) * k) / n));
  }
  const free = fine.map((p, i) => {
    const a = fine[Math.max(0, i - 1)], c = fine[Math.min(fine.length - 1, i + 1)], dx = c[0] - a[0], dz = c[2] - a[2], l = Math.hypot(dx, dz) || 1;
    return !clear.hit(p[0] + (dz / l) * side, p[2] - (dx / l) * side, p[1] + low, p[1] + high, 1.6);
  });
  if (free.every(Boolean)) return [pts];
  const runs = [];
  fine.forEach((p, i) => { if (free[i]) (free[i - 1] ? runs.at(-1) : (runs[runs.length] = [])).push(p); });
  return runs.filter((r) => r.length > 1);
}

/** 高架の床の横に張り出して、架線柱を載せるコンクリートの受け。p は線路の中心、way は柱へ向かう向き、reach は柱までの距離。 */
function corbel(b, [x, y, z], way, reach) {
  const ROOT = 2.05, HALF = 0.3, tip = reach + 0.28, at = (d, h, s) => [x + way[0] * d - way[1] * s, y + h, z + way[1] * d + way[0] * s];
  const outline = [[ROOT, -0.6], [tip, -0.6], [tip, -0.95], [ROOT, -1.5]], [near, far] = [-HALF, HALF].map((s) => outline.map(([d, h]) => at(d, h, s)));
  const put = (p, q, r, t, n) => { // 表が n を向くように並べる
    const [e, f] = [q, r].map((v) => v.map((c, i) => c - p[i])), turn = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2];
    b.face("plain", turn > 0 ? [p, q, r, p, r, t] : [p, r, q, p, t, r], n, null, "#b3b5b3");
  };
  put(...near, [way[1], 0, -way[0]]);
  put(...far, [-way[1], 0, way[0]]);
  const l = Math.hypot(tip - ROOT, 0.55), slope = [0.55 / l, -(tip - ROOT) / l];
  for (const [i, n] of [[0, [0, 1, 0]], [1, [way[0], 0, way[1]]], [2, [way[0] * slope[0], slope[1], way[1] * slope[0]]]]) put(near[i], near[i + 1], far[i + 1], far[i], n);
}

/** 地下へ入る所。暗い口を開けたコンクリートの箱を、線路の先に置く。 */
function portal(b, [x, y, z, turn]) {
  const u = [Math.sin(turn / 1000), Math.cos(turn / 1000)], at = (d) => [x + u[0] * d, y, z + u[1] * d], gray = "#a3a5a0", W = 2.05, T = 0.3, H = 6.1;
  for (const side of [1, -1]) along(b, [at(-3), at(16)], side * (W + T / 2) + T / 2, side * (W + T / 2) - T / 2, -0.6, H + 1.3, gray);
  along(b, [at(0), at(16)], W, -W, H, 0.7, gray, { under: true });
  /** 線路を横切る面。横 -w〜w、高さ low〜high */
  const wall = (d, left, right, low, high, tint, way) => {
    const p = at(d), q = (s, h) => [p[0] + u[1] * s, y + h, p[2] - u[0] * s], f = [q(left, low), q(right, low), q(right, high), q(left, low), q(right, high), q(left, high)];
    b.face("plain", way < 0 ? [f[0], f[2], f[1], f[3], f[5], f[4]] : f, [u[0] * way, 0, u[1] * way], null, tint);
  };
  for (const way of [1, -1]) {
    wall(2.5, W, -W, -0.6, H, "#050606", way);
    wall(0, W, -W, H, H + 0.7, gray, way);
    wall(16, W + T, -W - T, -0.6, H + 0.7, gray, way);
    for (const side of [1, -1]) wall(-3, side > 0 ? W + T : -W, side > 0 ? W : -W - T, -0.6, H + 0.7, gray, way);
  }
}

/** ホームの縁に沿う点字ブロックとホームドア。停まる列車の扉の位置に合わせ、10両分を y の高さのホームに立てる。 */
function gates(b, { pts, stops }, y, inside) {
  /** 線路に沿って s 進み、横へ d 離れた点。 */
  const at = (s, d) => {
    for (let i = 3; ; i += 3) {
      const [ax, , az, bx, , bz] = pts.slice(i - 3, i + 3), l = Math.hypot(bx - ax, bz - az);
      if (s > l && i + 3 < pts.length) { s -= l; continue; }
      const u = [(bx - ax) / l, (bz - az) / l];
      return [ax + u[0] * s + u[1] * d, y, az + u[1] * s - u[0] * d];
    }
  };
  const HALF = 1; // 開口の幅の半分
  for (const stop of stops) for (const side of [1, -1]) {
    /** 縁に平行な帯。s は停止位置の中心から、d は線路の中心からの距離。 */
    const strip = (from, to, d, half, low, h, tint, options) => {
      const line = [at(stop + from, side * d), at(stop + to, side * d)];
      if (line.every(([x, , z]) => inside(x, z))) along(b, line, half, -half, low, h, tint, options);
    };
    const doors = Array.from({ length: 10 }, (_, car) => [-7.3, -2.45, 2.45, 7.3].map((d) => (car - 4.5) * 20 + d)).flat();
    doors.forEach((s, i) => {
      const last = i ? doors[i - 1] + HALF : s - HALF - 1.5;
      strip(last, s + HALF, 2.75, 0.15, 1.1, 0.012, "#ffffff", { skin: "tactile", size: 0.3, wall: ["plain", "#b98f14"] }); // 点字ブロック
      // 南武線の駅の従来型と同じ寸法 (gates.js)。箱は高さ 1.3、扉は 0.15〜1.2
      const coat = { kind: "enamel" };
      strip(last, s - HALF, 1.96, 0.12, 1.1, 1.3, "#dcdedd", coat);
      strip(last + 0.035, s - HALF - 0.035, 1.96, 0.123, 2.2, 0.1, "#e8c60e", coat);
      for (const [low, h, tint] of [[1.25, 0.105, "#dcdedd"], [1.355, 0.042, "#b4b9ba"], [2.148, 0.037, "#b4b9ba"], [2.185, 0.115, "#dcdedd"]]) strip(s - HALF, s + HALF, 1.95, 0.025, low, h, tint, { kind: "enamel", under: true }); // 閉じた扉
      strip(s - HALF, s + HALF, 1.95, 0.006, 1.397, 0.751, "#ffffff", { kind: "pane" });
      strip(s - 0.028, s + 0.028, 1.95, 0.027, 1.25, 1.05, "#1d1f21", coat);
    });
  }
}

// ---------- 車両 ----------
// [車体, 窓の下の帯, 上の帯, 1両の長さ, 扉の数]
const LOOKS = {
  blueband: ["#d5dada", "#4a76b8", "", 20, 4], greenband: ["#e6e9e8", "#3d9a70", "#3d9a70", 20, 4], amber: ["#e6e8e6", "#dd9b3a", "#dd9b3a", 20, 4],
  rose: ["#d9dddd", "#c2566a", "#c2566a", 20, 4], aqua: ["#e8ecee", "#58a9bd", "#58a9bd", 20, 4], express: ["#f2f3f2", "#4a6480", "", 25, 2],
  navy: ["#d5dada", "#35507c", "#d8cfae", 20, 4], sky: ["#d5dada", "#56aecb", "#56aecb", 20, 4], citrus: ["#d5dada", "#dd8f45", "#5d9a5c", 20, 4],
  crimson: ["#b8393b", "#e9e7e0", "", 18, 3], freight: ["#5a7290", "", "", 20, 0],
};
function skin([body, belt, top, , doors], freight) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const g = canvas.getContext("2d"), fill = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  if (freight) {
    // 貨車の荷。色違いの箱を並べる
    ["#a5563f", "#a5563f", "#7d8b8f", "#4f7568", "#a5563f"].forEach((c, i) => { fill(c, i * 160, 0, 154, 190); for (let k = 0; k < 9; k++) fill("rgba(0,0,0,.16)", i * 160 + 8 + k * 16, 8, 5, 176); });
    fill("#3c4042", 0, 190, 800, 66);
  } else {
    fill(body, 0, 0, 800, 256);
    if (belt) fill(belt, 0, 158, 800, 26);
    if (top) fill(top, 0, 14, 800, 13);
    const step = 800 / doors;
    for (let i = 0; i < doors; i++) {
      const x = (i + 0.5) * step;
      if (doors > 2) {
        fill("#27333a", x + 40, 60, step - 80, 84); // 扉の間の窓
        if (!i) fill("#27333a", 14, 60, step / 2 - 54, 84);
        fill("#9fa6a7", x - 28, 44, 56, 200);
        fill(body, x - 26, 46, 52, 196);
        fill("#27333a", x - 21, 58, 18, 78); fill("#27333a", x + 3, 58, 18, 78);
        fill("#7a8284", x - 1, 46, 2, 196);
      } else {
        for (let k = 0; k < 10; k++) fill("#27333a", i * step + 40 + k * 34, 74, 22, 44);
        fill("#9fa6a7", i ? 760 : 16, 50, 24, 170);
      }
    }
  }
  // 前面
  fill(freight ? "#5a7290" : body, 800, 0, 192, 256);
  fill("#161c20", 812, 40, 168, 104);
  if (belt) fill(belt, 800, 170, 192, 26);
  fill("#fff6d8", 818, 206, 26, 16); fill("#fff6d8", 948, 206, 26, 16);
  fill("#8f9698", 992, 0, 32, 128); fill("#34383a", 992, 128, 32, 128); // 屋根と床下
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}
/** 1両。z が進む向き。nose は先頭が細く伸びる車両。 */
function shell(length, nose) {
  const half = length / 2 - 0.25, position = [], normal = [], uv = [];
  const quad = (p, n, t) => { for (const i of [0, 1, 2, 0, 2, 3]) { position.push(...p[i]); normal.push(...n); uv.push(...t[i]); } };
  const W = 1.45, low = 0.95, high = 3.55, top = 3.8, side = [[0, 0], [0.781, 0], [0.781, 1], [0, 1]], flat = (v) => Array(4).fill([0.985, v]);
  quad([[W, low, half], [W, low, -half], [W, high, -half], [W, high, half]], [1, 0, 0], side);
  quad([[-W, low, -half], [-W, low, half], [-W, high, half], [-W, high, -half]], [-1, 0, 0], side);
  quad([[W, high, half], [W, high, -half], [1, top, -half], [1, top, half]], [0.6, 0.8, 0], flat(0.75));
  quad([[-W, high, -half], [-W, high, half], [-1, top, half], [-1, top, -half]], [-0.6, 0.8, 0], flat(0.75));
  quad([[1, top, half], [1, top, -half], [-1, top, -half], [-1, top, half]], [0, 1, 0], flat(0.75));
  for (const s of [1, -1]) {
    const tip = half + (nose ? s * nose : 0), z = s * half, face = [[0.785, 0], [0.965, 0], [0.965, 1], [0.785, 1]];
    if (nose && s > 0) quad([[-0.9, low, tip], [0.9, low, tip], [W * 0.9, high, z], [-W * 0.9, high, z]], [0, 0.7, 0.7], face);
    else quad(s > 0 ? [[-W, low, z], [W, low, z], [W, high, z], [-W, high, z]] : [[W, low, z], [-W, low, z], [-W, high, z], [W, high, z]], [0, 0, s], face);
    quad([[1.2, 0.25, s * half * 0.9], [1.2, 0.25, 0], [1.2, low, 0], [1.2, low, s * half * 0.9]], [1, 0, 0], flat(0.2));
    quad([[-1.2, 0.25, 0], [-1.2, 0.25, s * half * 0.9], [-1.2, low, s * half * 0.9], [-1.2, low, 0]], [-1, 0, 0], flat(0.2));
    // 冷房装置
    const [a, b, c] = [s * half * 0.5 - 1.3, s * half * 0.5 + 1.3, 4.05];
    quad([[0.8, c, b], [0.8, c, a], [-0.8, c, a], [-0.8, c, b]], [0, 1, 0], flat(0.75));
    quad([[0.8, top, b], [0.8, top, a], [0.8, c, a], [0.8, c, b]], [1, 0, 0], flat(0.75));
    quad([[-0.8, top, a], [-0.8, top, b], [-0.8, c, b], [-0.8, c, a]], [-1, 0, 0], flat(0.75));
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, n] of [["position", position, 3], ["normal", normal, 3], ["uv", uv, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
  return g;
}

export class Rails {
  constructor(...parts) { this.steps = this.#build(...parts); }
  /** 作るのに時間がかかるので、区切りごとに中断できるようにする。steps を最後まで進めてから使う。 */
  *#build(world, { tracks, paths, platforms, poles, portals, level, rides }, clear, water, terrain, hasRoad, dodge = (x, z) => [x, z]) {
    const floor = (x, z) => GROUND + terrain.at(x, z);
    this.cells = new Map();
    const cell = (x, z) => {
      const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
      if (!this.cells.has(key)) this.cells.set(key, { x: (Math.floor(x / CELL) + 0.5) * CELL, z: (Math.floor(z / CELL) + 0.5) * CELL, b: new Builder() });
      return this.cells.get(key).b;
    };
    const slabs = new Set(level); // 高架に砂利のない線路（小田原線）。南武線の高架は、武蔵中原駅の写真のとおり砂利を敷く
    const junctions = new Junctions(tracks), bed = beds(junctions.tracks), layouts = [], decks = junctions.tracks.map(() => []); // decks は、線路ごとの高架の区間 [始まり, 終わり]
    const standard = new Set([rides.keikyu].filter(Boolean).flatMap(({ up, down, sides }) => [up, down, ...sides])); // 京急線の、運転する線路
    /** 線路 n の中ほどが、標準軌の新幹線か京急線の経路に重なるか。 */
    const wide = (n) => {
      const { length } = junctions.tracks[n];
      if (standard.has(n)) return true;
      if (length < 50) return false;
      const { p } = junctions.at(n, length / 2);
      return paths.some(({ kind, pts }) => (kind === "express" || kind === "crimson") && pts?.some((_, i) => {
        if (i % 3 || i + 5 >= pts.length) return false;
        const [x, y, z] = pts.slice(i, i + 3), dx = pts[i + 3] - x, dz = pts[i + 5] - z, t = Math.min(1, Math.max(0, ((p[0] - x) * dx + (p[2] - z) * dz) / (dx * dx + dz * dz || 1)));
        return Math.abs(y - p[1]) < 1 && Math.hypot(x + dx * t - p[0], z + dz * t - p[2]) < 0.8;
      }));
    };
    yield;
    for (const n of junctions.tracks.keys()) {
      const layout = junctions.lay(n, wide(n) ? BROAD : undefined);
      layouts.push(layout);
      yield;
    }
    for (const n of junctions.tracks.keys()) {
      const { points, guards } = layouts[n], all = points.map(({ p }) => p), under = junctions.toes.some((q) => q.branch === n) ? 0.006 : 0; // 分かれる側の枕木は、本線のものの下に隠す
      for (let i = 0; i < all.length - 1; i += 6) {
        yield;
        const pts = all.slice(i, i + 7), b = cell(pts[0][0], pts[0][2]), high = Math.max(...pts.map((p) => p[1] - terrain.at(p[0], p[2])));
        if (high > 3 && slabs.has(n)) slabTrack(b, pts, points[i].t, under);
        else along(b, pts, 1.35, -1.35, -0.2 - under, 0, "#ffffff", { skin: "sleepers", size: 2.5, run: points[i].t });
        for (const k of [0, 1]) {
          const [right, left] = [0, 1].map((e) => points.slice(i, i + 7).map(({ heads }) => heads[k]?.[e] ?? null));
          along(b, pts, left, right, -0.17, 0.155, "#5a4438");
          along(b, pts, left, right, -0.015, 0.015, "#c9ccce", { skin: "steel" });
        }
        if (high > 3) {
          decks[n].push([points[i].t, points[Math.min(i + 6, points.length - 1)].t]);
          along(b, pts, 2.15, -2.15, -1.6, 1.35, "#b3b5b3", { under: true });
          for (const x of [-2.1, 2.1]) for (const run of besides(clear, pts, x, -0.4, 0.55)) along(b, run, x + 0.08, x - 0.08, -0.4, 0.95, "#c3c6c5");
        } else {
          const sides = high > 0.3 ? points.slice(i, i + 7).map(({ t, p }) => bed(p, junctions.at(n, t).u)) : null;
          along(b, pts, sides?.map((s) => s[0]) ?? 2.2, sides?.map((s) => s[1]) ?? -2.2, -0.25, 0, "#8b8781", { kind: "ballast", down: terrain, wall: high > 0.9 ? ["plain", "#a9adb0"] : null });
        }
      }
    }
    // 高架の柱と、柱をつなぐ横の梁。長い線路から並びを決め、隣の線路は同じ列にそろえる
    const rows = new Rows(20, 13);
    for (const n of [...junctions.tracks.keys()].sort((p, q) => junctions.tracks[q].length - junctions.tracks[p].length)) {
      yield;
      for (const { at, u } of rows.along(layouts[n].points.map(({ p }) => p))) {
        const [x, y, z] = at, spot = (d) => [x + u[1] * d, z - u[0] * d];
        if (y - terrain.at(x, z) <= 3.2) continue;
        const free = (d) => { const [px, pz] = spot(d); return !clear.hit(px, pz, floor(px, pz), y - 1.6, 2.6) && !hasRoad(px, pz); };
        const legs = [[0], [-2.9, 2.9], [-4.6, 4.6], [-6.4, 6.4]].find((list) => list.every(free)); // 下を線路や車道が通る所では、両側に立ててまたぐ
        if (!legs || !dodge(x, z) || legs.some((d) => !dodge(...spot(d)))) continue; // 駅の中には立てない
        const b = cell(x, z), wide = Math.max(4.2, legs.at(-1) * 2 + 1.4), beam = y - 2.5;
        for (const d of legs) {
          const [px, pz] = spot(d), foot = floor(px, pz) - (water.at(px, pz) ? DEEP : 0.3); // 川の中では水底から立てる
          block(b, at, u, d, 1.4, 1.4, foot, y - 1.6, "#aaaba6");
        }
        if (![-wide / 2, 0, wide / 2].some((d) => clear.hit(...spot(d), beam, y - 1.6, 1.8))) block(b, at, u, 0, wide, 1.1, beam, y - 1.6, "#a4a5a0");
      }
    }
    // ガードレールと転てつ機
    const spot = (n, t, d) => { const { p, u } = junctions.at(n, t); return [p[0] + u[1] * d, p[1], p[2] - u[0] * d]; };
    for (const n of junctions.tracks.keys()) for (const [from, to, d] of layouts[n].guards) {
      const steps = Math.ceil((to - from) / 0.45), line = Array.from({ length: steps + 1 }, (_, i) => { const t = from + ((to - from) * i) / steps; return spot(n, t, d(t)); });
      along(cell(line[0][0], line[0][2]), line, 0.03, -0.03, -0.17, 0.168, "#6d5b4f");
    }
    for (const { host, t, way, side } of junctions.toes) {
      const at = t + way * 0.6, line = (a, c, y, h, wide, tint) => { const p = spot(host, at, a); along(cell(p[0], p[2]), [p, spot(host, at, c)], wide, -wide, y, h, tint); };
      line(side * 0.53, -side * 1.7, -0.14, 0.04, 0.025, "#3c4042");
      line(-side * 1.68, -side * 2.12, -0.2, 0.32, 0.4, "#5f676a");
    }
    for (const hall of platforms) {
      const [y, ...flat] = hall;
      yield;
      const ring = [];
      for (let i = 0; i < flat.length; i += 2) {
        const p = [flat[i], flat[i + 1]], q = [flat[(i + 2) % flat.length], flat[(i + 3) % flat.length]], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 6));
        for (let k = 0; k < n; k++) ring.push(clear.push(p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n, y, y + 4.9, 1.6)); // 線路にかかる縁は引っ込める
      }
      const area = ring.reduce((n, p, i) => n + p[0] * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * p[1], 0);
      if (area > 0) ring.reverse();
      const b = cell(...ring[0]);
      const plate = (low, high, tint) => {
        const flatTris = THREE.ShapeUtils.triangulateShape(ring.map(([x, z]) => new THREE.Vector2(x, z)), []);
        for (const [i, j, k] of flatTris) {
          const at = (n, h) => [ring[n][0], h, ring[n][1]];
          const [p, q, r] = [ring[i], ring[j], ring[k]], cw = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) > 0;
          b.face("plain", cw ? [at(i, high), at(k, high), at(j, high)] : [at(i, high), at(j, high), at(k, high)], [0, 1, 0], null, tint);
          b.face("plain", cw ? [at(i, low), at(j, low), at(k, low)] : [at(i, low), at(k, low), at(j, low)], [0, -1, 0], null, tint);
        }
        ring.forEach((p, i) => {
          const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
          for (const s of [1, -1]) {
            const f = [[p[0], low, p[1]], [q[0], low, q[1]], [q[0], high, q[1]], [p[0], low, p[1]], [q[0], high, q[1]], [p[0], high, p[1]]];
            b.face("plain", s > 0 ? f : [f[0], f[2], f[1], f[3], f[5], f[4]], [(-s * (q[1] - p[1])) / l, 0, (s * (q[0] - p[0])) / l], null, tint);
          }
        });
      };
      plate(y - terrain.at(...ring[0]) > 3 ? y - 0.9 : y - 1.4, y + 1.1, "#c4c2ba");
      if (!hall.open) plate(y + 4.7, y + 4.9, "#dfe3e1");
      // 屋根を支える柱。輪郭の向かい合う点の中ほどに並べる
      const c = ring.reduce((o, p) => [o[0] + p[0] / ring.length, o[1] + p[1] / ring.length], [0, 0]);
      const u = ring.reduce((best, p) => { const l = Math.hypot(p[0] - c[0], p[1] - c[1]); return l > best[2] ? [(p[0] - c[0]) / l, (p[1] - c[1]) / l, l] : best; }, [0, 0, 0]);
      /** 中心から長手に k 進んだ所の、両端の横位置。 */
      const across = (k) => {
        const x = c[0] + u[0] * k, z = c[1] + u[1] * k, cuts = ring.flatMap((p, i) => {
          const q = ring[(i + 1) % ring.length], f = (p[0] - x) * u[0] + (p[1] - z) * u[1], g = (q[0] - x) * u[0] + (q[1] - z) * u[1], t = f / (f - g);
          return f > 0 === g > 0 ? [] : [(p[0] + (q[0] - p[0]) * t - x) * u[1] - (p[1] + (q[1] - p[1]) * t - z) * u[0]];
        });
        return { x, z, d0: Math.min(...cuts), d1: Math.max(...cuts), any: cuts.length > 1 };
      };
      /** 中心から長手に k 進んだ所の、幅の中ほど。 */
      const middle = (k) => { const { x, z, d0, d1, any } = across(k), d = any ? (d0 + d1) / 2 : 0; return [x + u[1] * d, z - u[0] * d]; };
      if (hall.open) for (let k = -u[2]; k < u[2]; k += 2) { // 階段が突き抜ける所を空けて、屋根を短い板で並べる
        const [a, e] = [across(k), across(k + 2)];
        if (!a.any || !e.any || hall.open(...middle(k + 1))) continue;
        const at = ({ x, z }, d, h) => [x + u[1] * d, h, z - u[0] * d];
        for (const [h, n] of [[y + 4.9, 1], [y + 4.75, -1]]) {
          const f = [at(a, a.d0, h), at(a, a.d1, h), at(e, e.d1, h), at(e, e.d0, h)], up = (f[1][2] - f[0][2]) * (f[2][0] - f[0][0]) - (f[1][0] - f[0][0]) * (f[2][2] - f[0][2]) > 0 === n > 0;
          b.face("plain", (up ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((i) => f[i]), [0, n, 0], null, "#dfe3e1");
        }
      }
      const inside = (x, z) => ring.reduce((odd, p, i) => { const q = ring[(i + ring.length - 1) % ring.length]; return (p[1] > z) !== (q[1] > z) && x < ((q[0] - p[0]) * (z - p[1])) / (q[1] - p[1]) + p[0] ? !odd : odd; }, false);
      const gated = paths.filter((p) => p.gates);
      for (const p of gated) gates(b, p, y, inside);
      const legs = gated.some((p) => p.pts.some((v, i) => i % 3 === 0 && Math.hypot(v - c[0], p.pts[i + 2] - c[1]) < 30)); // 高架の駅は、下からも支える
      for (let k = -140; k <= 140; k += 10) {
        const [x, z] = middle(k), foot = floor(x, z) - 0.3;
        if (!inside(x, z)) continue;
        const under = hall.open?.(x, z); // 1 = 階段の中、2 = 駅舎の床の下
        if (under !== 1 && !clear.hit(x, z, y + 1.1, y + 4.7, 1.6)) b.box(x, y + 1.1, z, under ? 0.5 : 0.25, under ? 4.2 : 3.6, under ? 0.5 : 0.25, under ? "#c9ccc9" : "#7f8b8d");
        if (legs && k % 20 === 0 && !clear.hit(x, z, foot, y - 0.9, 4)) b.box(x, foot, z, 1.2, y - 0.9 - foot, 1.2, "#aaaba6");
      }
    }
    this.junctions = junctions;
    this.masts = []; // 架線柱。架線と金具は catenary.js が付ける
    for (const [px, y, pz] of poles) {
      const spot = dodge(px, pz); // 駅の階段の中には立てない
      if (!spot) continue; // 駅舎の床の下
      const [x, z] = spot;
      if (clear.hit(x, z, y - 0.6, y + 6.7, 1.65)) continue;
      const top = y + junctions.shift([x, y, z], 4.5), b = cell(x, z), ground = floor(x, z) - (water.at(x, z) ? DEEP : 0);
      let foot = Math.min(top - 0.6, ground) - 0.3; // 盛土や斜面では、地面まで伸ばす
      if (top - 0.6 - ground > 1.5) {
        const beside = junctions.near(-1, [x, top, z], [0, 1], 4.5, 1.6), deck = beside.filter(({ n, t }) => decks[n].some(([from, to]) => t >= from && t <= to)).sort((p, q) => p.far - q.far)[0];
        if (deck) {
          const { p } = junctions.at(deck.n, deck.t);
          if (deck.far > 1.9) corbel(b, p, [(x - p[0]) / deck.far, (z - p[2]) / deck.far], deck.far);
          foot = p[1] - 0.6;
        } else if (!beside.length && top - 0.6 - ground > 3) continue; // 架線を張る線路が近くに無い
      }
      mast(b, x, foot, z, top + 6.7);
      this.masts.push({ x, y: top, z });
    }
    for (const p of portals) portal(cell(p[0], p[2]), p);
    for (const c of this.cells.values()) {
      yield;
      c.group = c.b.build(false);
      c.b = null;
      world.add(c.group);
    }

    // 走る列車
    this.materials = [];
    this.kinds = new Map();
    for (const [name, look] of Object.entries(LOOKS)) {
      const material = new THREE.MeshStandardMaterial({ map: skin(look, name === "freight"), roughness: 0.45, metalness: 0.15 });
      const mesh = new THREE.InstancedMesh(shell(look[3], name === "express" ? 6 : 0), material, 96);
      mesh.count = 0;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      world.add(mesh);
      this.materials.push(material);
      this.kinds.set(name, { mesh, length: look[3], count: 0 });
    }
    this.paths = paths.map((p, n) => {
      const pts = [];
      let s = 0;
      for (let i = 0; i < p.pts.length; i += 3) {
        const q = [p.pts[i], p.pts[i + 1], p.pts[i + 2]];
        const last = pts.at(-1), l = last ? Math.hypot(q[0] - last[1], q[2] - last[3]) : 0, parts = Math.ceil(l / 5);
        if (parts > 1 && [q, last.slice(1), q.map((v, k) => (v + last[k + 1]) / 2)].some((v) => junctions.shift(v)) || (parts > 1 && p.track === undefined)) for (let k = 1; k < parts; k++) pts.push([s + (l * k) / parts, ...q.map((v, j) => last[j + 1] + ((v - last[j + 1]) * k) / parts)]); // 高さをそろえた所と、線路に合わせる経路は、細かく区切る
        pts.push([(s += l), ...q]);
      }
      for (const v of pts) {
        const [rail] = p.track === undefined ? junctions.near(-1, v.slice(1), [0, 1], 1.5, 1.6).sort((a, b) => a.far - b.far) : []; // 走る所を、敷いた線路の真上に合わせる
        if (rail) [v[1], , v[3]] = junctions.at(rail.n, rail.t).p;
        v[2] += junctions.shift(v.slice(1));
      }
      const stops = [{ s: -700, dwell: 0 }, ...p.stops.map((at) => ({ s: at + (p.cars * LOOKS[p.kind][3]) / 2, dwell: 34 })), { s: s + 700, dwell: 0 }];
      const journey = new Journey(stops, { top: p.kmh / 3.6, rate: 0.8 });
      return { ...p, pts, length: s, journey, shift: (n * 137.5) % p.every };
    });
    this.world = world;
    this.dummy = new THREE.Object3D();
    this.dummy.rotation.order = "YXZ";
  }

  /** 車両のモデル model を読み込んだら呼ぶ。route は、列車がどちらへ向かうかを知るために使う。kind は、モデルの種類 (e233.js の LIVERIES の model)。 */
  dress(model, route, kind) {
    this.e233 ??= new E233(this.world, this.paths, route);
    return this.e233.add(model, kind);
  }
  /** 東海道線の2階建てのグリーン車。dress のあとに呼ぶ。 */
  dressGreen(model) { return this.e233.addGreen(model); }

  /** (x, z) は自分の位置、sight は見える距離 (m)。own は、自分が走っているので列車を出さない経路。 */
  update({ x, z }, clock, sight = SIGHT, own = null) {
    for (const c of this.cells.values()) c.group.visible = Math.hypot(c.x - x, c.z - z) < sight + 300;
    for (const k of this.kinds.values()) k.count = 0;
    this.near = []; // 近くを走る車両 { x, z, v }。歩いている人に聞かせる音に使う
    const { dummy, e233 } = this;
    e233?.begin();
    for (const p of this.paths) {
      if (p === own) continue;
      const kind = this.kinds.get(p.kind), { pts } = p;
      const at = (s) => {
        let a = 0, b = pts.length - 1;
        while (b - a > 1) { const m = (a + b) >> 1; if (pts[m][0] <= s) a = m; else b = m; }
        const t = (s - pts[a][0]) / (pts[b][0] - pts[a][0] || 1);
        return [1, 2, 3].map((i) => pts[a][i] + (pts[b][i] - pts[a][i]) * t);
      };
      const total = p.journey.end;
      for (let t = (clock + p.shift) % p.every; t < total; t += p.every) {
        const { s: head, v } = p.journey.at(t);
        for (let i = 0; i < p.cars; i++) {
          const middle = head - (i + 0.5) * kind.length, reach = kind.length * 0.35;
          if (middle - reach < 0 || middle + reach > p.length) continue;
          const f = at(middle + reach), r = at(middle - reach), cx = (f[0] + r[0]) / 2, cz = (f[2] + r[2]) / 2;
          if (kind.count >= 96 || Math.hypot(cx - x, cz - z) > REACH) continue;
          if (Math.abs(cx - x) < 200 && Math.abs(cz - z) < 200) this.near.push({ x: cx, z: cz, v });
          const flip = i === p.cars - 1 && p.kind === "express"; // 最後尾は後ろ向き
          dummy.position.set(cx, (f[1] + r[1]) / 2, cz);
          const pitch = Math.atan2(f[1] - r[1], Math.hypot(f[0] - r[0], f[2] - r[2]));
          dummy.rotation.set(flip ? pitch : -pitch, Math.atan2(f[0] - r[0], f[2] - r[2]) + (flip ? Math.PI : 0), 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          if (e233?.put(p, i, dummy.matrix, Math.hypot(cx - x, cz - z))) continue;
          kind.mesh.setMatrixAt(kind.count++, dummy.matrix);
        }
      }
    }
    e233?.end();
    for (const k of this.kinds.values()) {
      k.mesh.count = k.count;
      k.mesh.visible = k.count > 0;
      k.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
