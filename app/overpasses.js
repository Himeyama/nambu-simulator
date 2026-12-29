// 線路をまたぐ、高架の大きな道路。東名高速・第三京浜・厚木街道・府中街道バイパス。
// 形は data/overpasses.json（scripts の外で OpenStreetMap から作った、路面の中心線と標高）による。車は cars.js が走らせる。
import { Rows } from "./piers.js?v=75";
import * as THREE from "three";
import { SIGHT } from "./light.js?v=75";
import { MATERIALS, Builder } from "./scenery.js?v=75";
import { DEEP } from "./water.js?v=75";

const GROUND = -0.6;
const CELL = 24; // 路面を探す区画の大きさ (m)
const BLOCK = 500; // まとめて描く区画の大きさ (m)
const DEPTH = 1.1; // 路面から、けたの下の面まで (m)
const SPAN = 30; // 橋脚の間隔 (m)
const DASH = 20; // 白線の絵1枚分の長さ (m)

/** 車道の絵。横いっぱいが道幅、縦が DASH メートル。 */
function lanes({ width, lanes: count, oneway }) {
  const canvas = document.createElement("canvas"), W = (canvas.width = 1024), H = (canvas.height = 512), g = canvas.getContext("2d"), m = W / width;
  g.fillStyle = "#46484a";
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 9000; i++) { // 舗装のむら
    g.fillStyle = i % 2 ? "rgba(0,0,0,.09)" : "rgba(255,255,255,.05)";
    g.fillRect((i * 397.13) % W, (i * 211.7) % H, 3, 3);
  }
  g.fillStyle = "#c9cac7";
  const edge = width / 2 - (count * 3.5 + 1 < width ? (width - count * 3.5) / 2 : 0.5), lane = (edge * 2) / count, line = (x, w, dash) => g.fillRect((width / 2 + x - w / 2) * m, 0, w * m, dash ? (H * dash) / DASH : H);
  line(-edge, 0.18); line(edge, 0.18);
  for (let k = 1; k < count; k++) {
    if (!oneway && k * 2 === count) line(-edge + k * lane, 0.18); // 対面通行の中央線
    else line(-edge + k * lane, 0.15, 8);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 16;
  return new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.93, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
}

export class Overpasses {
  constructor(world, { chains, edges, gates = [] }, { terrain, water, clear, land }) {
    Object.assign(this, { terrain, cells: new Map(), blocks: new Map(), materials: [], piers: [], rows: new Rows(SPAN, 24, 4) });
    /** 車の道の番号 → [道の番号, 速さ (m/s)。0 なら地上と同じ]。 */
    this.edges = new Map(Object.entries(edges).map(([id, link]) => [Number(id), link]));
    this.chains = chains.map(({ pts: flat, ...chain }, id) => {
      const pts = [];
      for (let i = 0; i < flat.length; i += 3) pts.push([flat[i], flat[i + 1] - (chain.lanes === 1 ? 0.05 : 0), flat[i + 2]]); // 出入口は、本線と重なる所で下になる
      return { ...chain, id, pts, half: chain.width / 2, reach: chain.width / 2 + chain.walk };
    });
    for (const c of this.chains) if (!c.far) this.#settle(c);
    for (const c of this.chains) for (let i = 1; i < c.pts.length; i++) {
      const [p, q] = [c.pts[i - 1], c.pts[i]], far = c.reach + 8, piece = { c, p, q };
      for (let a = Math.floor((Math.min(p[0], q[0]) - far) / CELL); a <= Math.floor((Math.max(p[0], q[0]) + far) / CELL); a++) for (let b = Math.floor((Math.min(p[2], q[2]) - far) / CELL); b <= Math.floor((Math.max(p[2], q[2]) + far) / CELL); b++) {
        const key = `${a},${b}`;
        if (!this.cells.has(key)) this.cells.set(key, []);
        this.cells.get(key).push(piece);
      }
    }
    /** 道を描く形にする。far は、外側の街へ続く道のほうか。 */
    this.raise = (far) => {
      for (const c of this.chains) {
        const key = `deck-${c.width}-${c.lanes}-${c.oneway}`;
        if (Boolean(c.far) !== far) continue;
        if (!MATERIALS[key]) this.materials.push((MATERIALS[key] = lanes(c)));
        this.#build(c, key, water, clear, land);
      }
    };
    this.raise(false);
    for (const gate of gates) this.#gate(gate);
    this.#finish(world);
    /** 外側の地形が届いてから呼ぶ。足元の高さが決まるので、続きの道を描ける。 */
    this.extend = () => { const near = this.blocks; this.blocks = new Map(); this.raise(true); this.#finish(world); for (const [key, block] of near) this.blocks.set(`near ${key}`, block); };
  }

  /** 地上の道につながる端を、地面の高さまで下ろし、段差をなくす。 */
  #settle(c) {
    const { pts, solid } = c, floor = ([x, , z]) => this.terrain.at(x, z) + GROUND;
    for (const [end, step] of [[0, 1], [pts.length - 1, -1]]) {
      const p = pts[end], gap = p[1] - floor(p);
      if (!solid[step > 0 ? 0 : solid.length - 1] || gap < 0.04 || gap > 1.6) continue;
      if (this.chains.some((o) => o !== c && [o.pts[0], o.pts.at(-1)].some((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) < 4 && q[1] - floor(q) > 0.3 && Math.abs(q[1] - p[1]) < 0.6))) continue; // ほかの高架へ続く端
      for (let i = end, s = 0; i >= 0 && i < pts.length && s < 45; i += step) {
        const q = pts[i], next = pts[i + step];
        q[1] = Math.max(floor(q) + 0.03, q[1] - (gap - 0.03) * (1 - THREE.MathUtils.smoothstep(s, 0, 45)));
        if (next) s += Math.hypot(next[0] - q[0], next[2] - q[2]);
      }
    }
  }

  #finish(world) {
    for (const block of this.blocks.values()) {
      block.group = block.b.build();
      block.b = null;
      world.add(block.group);
    }
  }

  /** (x, z) を通る道の、道の中心からの距離と路面の高さ。 */
  * #near(x, z) {
    for (const { c, p, q } of this.cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []) {
      const dx = q[0] - p[0], dz = q[2] - p[2], t = Math.min(1, Math.max(0, ((x - p[0]) * dx + (z - p[2]) * dz) / (dx * dx + dz * dz)));
      yield { c, away: Math.hypot(p[0] + dx * t - x, p[2] + dz * t - z), y: p[1] + (q[1] - p[1]) * t };
    }
  }

  /** (x, z) で、高さ top より下を、ほかの高架の道が通るか。柱を立てない。 */
  #crossed(c, x, z, top) {
    for (const n of this.#near(x, z)) if (n.c !== c && n.y < top - 1 && n.away < n.c.reach + 1.5) return true;
    return false;
  }

  /** (x, z) の真上か、radius 以内に、高架の道路があるか。 */
  over(x, z, radius = 0) {
    for (const { c, away } of this.#near(x, z)) if (away < c.reach + radius) return true;
    return false;
  }

  /** 道 id の、(x, z) での路面の高さ。道から外れていれば null。 */
  height(id, x, z) {
    let best = null;
    for (const n of this.#near(x, z)) if (n.c.id === id && (!best || n.away < best.away)) best = n;
    return best && best.away < best.c.reach + 3 ? best.y : null;
  }

  #block(x, z) {
    const a = Math.floor(x / BLOCK), c = Math.floor(z / BLOCK), key = `${a},${c}`;
    if (!this.blocks.has(key)) this.blocks.set(key, { x: (a + 0.5) * BLOCK, z: (c + 0.5) * BLOCK, b: new Builder() });
    return this.blocks.get(key).b;
  }

  #build(c, skin, water, clear, land) {
    const { pts, half, reach, solid, walk } = c, { terrain } = this, gray = "#b5b7b2", steel = c.walk || c.lanes === 2 ? "#a9b7b4" : "#b9bdb9";
    const dir = pts.map((_, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]); return [(b[0] - a[0]) / l, (b[2] - a[2]) / l]; });
    const off = (i, d) => [pts[i][0] + dir[i][1] * d, pts[i][1], pts[i][2] - dir[i][0] * d], floor = (x, z) => terrain.at(x, z) + GROUND;
    /** 端の点が、合流する出入口の道の上か。高欄を立てない。 */
    const joined = (x, y, z) => { for (const n of this.#near(x, z)) if (n.c !== c && (n.c.lanes === 1 || c.lanes === 1) && n.away < n.c.half - 0.25 && Math.abs(n.y - y) < 1.2) return true; return false; };
    let run = 0;
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1], q = pts[i], l = Math.hypot(q[0] - p[0], q[2] - p[2]), b = this.#block(p[0], p[2]);
      const quad = (kind, a, e, f, g, n, uv, tint) => b.face(kind, [a, e, f, a, f, g], n, uv && [uv[0], uv[1], uv[2], uv[0], uv[2], uv[3]], tint);
      const lift = (v, y) => [v[0], v[1] + y, v[2]], u = [(q[0] - p[0]) / l, (q[2] - p[2]) / l];
      quad(skin, off(i - 1, half), off(i - 1, -half), off(i, -half), off(i, half), [0, 1, 0], [[0, run / DASH], [1, run / DASH], [1, (run + l) / DASH], [0, (run + l) / DASH]], "#ffffff");
      const strip = (left, right, y0, y1, tint, under = false) => { // 道に沿う角材
        const [a, e, f, g] = [off(i - 1, left), off(i, left), off(i, right), off(i - 1, right)], side = [u[1], 0, -u[0]];
        quad("plain", lift(a, y1), lift(g, y1), lift(f, y1), lift(e, y1), [0, 1, 0], null, tint);
        quad("plain", lift(a, y0), lift(a, y1), lift(e, y1), lift(e, y0), side, null, tint);
        quad("plain", lift(g, y0), lift(f, y0), lift(f, y1), lift(g, y1), side.map((v) => -v), null, tint);
        if (under) quad("plain", lift(a, y0), lift(e, y0), lift(f, y0), lift(g, y0), [0, -1, 0], null, tint);
      };
      const high = Math.max(p[1] - floor(p[0], p[2]), q[1] - floor(q[0], q[2]));
      if (walk) for (const s of [1, -1]) strip(s > 0 ? reach : -half, s > 0 ? half : -reach, solid[i - 1] ? -0.1 : -0.4, 0.18, "#aaa79f", !solid[i - 1]);
      for (const s of [1, -1]) {
        const e = off(i - 1, s * (reach + 0.1)), f = off(i, s * (reach + 0.1));
        if (solid[i - 1] && high > 0.25) { // 盛土の擁壁
          const [a, d] = [e, f].map((v) => [v[0], Math.min(v[1], floor(v[0], v[2])) - 0.4, v[2]]), n = [s * u[1], 0, -s * u[0]];
          s > 0 ? quad("plain", a, e, f, d, n, null, "#a9aaa4") : quad("plain", a, d, f, e, n, null, "#a9aaa4");
        }
        if (high < 0.8 || joined((e[0] + f[0]) / 2, (e[1] + f[1]) / 2, (e[2] + f[2]) / 2)) continue;
        strip(s > 0 ? reach + 0.25 : -reach, s > 0 ? reach : -reach - 0.25, -0.45, 0.85, "#c6c8c3", true);
        strip(s > 0 ? reach + 0.16 : -reach - 0.08, s > 0 ? reach + 0.08 : -reach - 0.16, 1.05, 1.13, "#dfe2e1", true); // 手すり
        for (const v of [e, f]) b.box(v[0], v[1] + 0.85, v[2], 0.07, 0.2, 0.07, "#dfe2e1");
      }
      if (!solid[i - 1]) {
        strip(reach, -reach, -0.42, -0.04, gray, true);
        strip(reach - 1.1, -reach + 1.1, -DEPTH, -0.42, steel, true);
      }
      run += l;
    }
    // 橋脚。一定の間隔で並べ、線路と地上の車道に当たる列は飛ばす。並んで走る道とは列をそろえる
    for (const { at: q, u, i: k0 } of this.rows.along(pts)) {
      if (solid[k0]) continue;
      const b = this.#block(q[0], q[2]), off = (_, d) => [q[0] + u[1] * d, q[1], q[2] - u[0] * d], i = 0;
      const quad = (kind, a, e, f, g, n, uv, tint) => b.face(kind, [a, e, f, a, f, g], n, null, tint);
      const foot = floor(q[0], q[2]), wide = reach - 1.3, spots = [-1, -0.5, 0, 0.5, 1].map((k) => k * wide);
      const free = spots.map((d) => { const [x, , z] = off(i, d); return [-1.6, 0, 1.6].every((k) => !clear.hit(x + u[0] * k, z + u[1] * k, foot, q[1] - DEPTH, 3.2)) && !land.hasRoad(x, z) && !this.#crossed(c, x, z, q[1] - DEPTH); });
      // まん中に1本、だめなら両側に2本
      const legs = free[2] ? [[0, Math.min(2.2, wide * 0.42)]] : free[0] && free[4] ? [[spots[0], 0.8], [spots[4], 0.8]] : free[1] && free[3] && reach > 6 ? [[spots[1], 0.8], [spots[3], 0.8]] : null;
      if (!legs) continue;
      for (const [d] of legs) this.piers.push(off(i, d));
      const column = (d, w, y0, y1) => {
        const [x, , z] = off(i, d), at = (a, k, y) => [x + u[1] * a + u[0] * k, y, z - u[0] * a + u[1] * k], T = 0.9;
        for (const s of [1, -1]) {
          const n = [s * u[1], 0, -s * u[0]], m = [s * u[0], 0, s * u[1]];
          quad("plain", at(s * w, s * T, y0), at(s * w, -s * T, y0), at(s * w, -s * T, y1), at(s * w, s * T, y1), n, null, "#adaea8");
          quad("plain", at(-s * w, s * T, y0), at(s * w, s * T, y0), at(s * w, s * T, y1), at(-s * w, s * T, y1), m, null, "#adaea8");
        }
        quad("plain", at(w, T, y0), at(-w, T, y0), at(-w, -T, y0), at(w, -T, y0), [0, -1, 0], null, "#8d8f8a");
      };
      const beam = q[1] - DEPTH;
      for (const [d, w] of legs) { const [x, , z] = off(i, d); column(d, w, floor(x, z) - (water.at(x, z) ? DEEP + 0.3 : 0.4), beam - 1.1); }
      if (![-1, 0, 1].some((k) => clear.hit(off(i, k * wide)[0], off(i, k * wide)[2], beam - 1.1, beam, 2))) column(0, wide, beam - 1.1, beam);
      else for (const [d, w] of legs) column(d, w, beam - 1.1, beam);
    }
    // 道の切れ目をふさぐ
    for (const [i, s, wall] of [[0, -1, solid[0]], [pts.length - 1, 1, solid.at(-1)]]) {
      const [e, f] = [off(i, reach), off(i, -reach)], u = dir[i], low = (v) => (wall ? floor(v[0], v[2]) - 0.4 : v[1] - DEPTH), a = [e[0], low(e), e[2]], d = [f[0], low(f), f[2]], n = [s * u[0], 0, s * u[1]];
      if (wall && pts[i][1] - floor(pts[i][0], pts[i][2]) < 0.5) { // 地上の道へ、横の位置ごとの地面の高さに合わせてすりつける
        const LONG = 7, N = 10, b = this.#block(pts[i][0], pts[i][2]), edge = (k) => { const [x, y, z] = off(i, reach - (2 * reach * k) / N); return [[x, y - 0.004, z], [x + u[0] * s * LONG, floor(x + u[0] * s * LONG, z + u[1] * s * LONG) - 0.03, z + u[1] * s * LONG]]; };
        for (let k = 0; k < N; k++) {
          const [[p, q], [r, t]] = [edge(k), edge(k + 1)];
          if (Math.max(p[1] - q[1], r[1] - t[1]) < 0.05) continue;
          b.face("plain", s > 0 ? [p, r, t, p, t, q] : [p, t, r, p, q, t], [0, 1, 0], null, "#46484a");
        }
        continue;
      }
      if (pts[i][1] - floor(pts[i][0], pts[i][2]) < 0.2) continue;
      this.#block(pts[i][0], pts[i][2]).face("plain", s > 0 ? [d, a, e, d, e, f] : [a, d, f, a, f, e], n, null, gray);
    }
  }

  /** 出入口の道をまたぐ料金所。left と right は、道の中心から屋根の端まで（左が正）。 */
  #gate({ chain, x, z, length, left, right }) {
    const { pts, half } = this.chains[chain], b = this.#block(x, z);
    left = Math.max(left, half + 0.1); // 柱が車道に立たないように、道幅は必ず覆う
    right = Math.min(right, -half - 0.1);
    const i = pts.reduce((best, p, k) => (Math.hypot(p[0] - x, p[2] - z) < Math.hypot(pts[best][0] - x, pts[best][2] - z) ? k : best), 1), [p, q] = [pts[i - 1], pts[Math.min(pts.length - 1, i + 1)]];
    const l = Math.hypot(q[0] - p[0], q[2] - p[2]), u = [(q[0] - p[0]) / l, (q[2] - p[2]) / l], road = (k) => this.height(chain, x + u[0] * k, z + u[1] * k);
    /** 道の向きにそろえた箱。a は道の中心からの横位置、k は道に沿う位置。 */
    const box = (a, k, w, d, y0, y1, tint) => {
      const at = (s, t, y) => [x + u[1] * (a + s * w / 2) + u[0] * (k + t * d / 2), y, z - u[0] * (a + s * w / 2) + u[1] * (k + t * d / 2)];
      const quad = (A, B, C, D, n) => b.face("plain", [A, B, C, A, C, D], n, null, tint);
      for (const s of [1, -1]) {
        quad(at(s, s, y0), at(s, -s, y0), at(s, -s, y1), at(s, s, y1), [s * u[1], 0, -s * u[0]]);
        quad(at(-s, s, y0), at(s, s, y0), at(s, s, y1), at(-s, s, y1), [s * u[0], 0, s * u[1]]);
      }
      quad(at(1, -1, y1), at(-1, -1, y1), at(-1, 1, y1), at(1, 1, y1), [0, 1, 0]);
      quad(at(1, 1, y0), at(-1, 1, y0), at(-1, -1, y0), at(1, -1, y0), [0, -1, 0]);
    };
    const end = length / 2, eaves = Math.max(road(-end), road(end)) + 4.4, middle = (left + right) / 2;
    box(middle, 0, left - right, length, eaves, eaves + 0.4, "#e4e7e6");
    box(middle, 0, left - right - 0.3, length - 0.3, eaves + 0.4, eaves + 0.5, "#6fa9d6"); // 空色の屋根
    for (const a of [Math.min(left - 0.3, half - 0.2), Math.max(right + 0.3, 0.2 - half)]) for (const k of [-end + 0.8, end - 0.8]) box(a, k, 0.24, 0.24, road(k) - 0.1, eaves, "#d4d8d7");
    // 運転席の側（右）の島と、係員のいる小屋
    const booth = 0.95 - half, floor = Math.max(road(-1.2), road(1.2)) + 0.18;
    box(booth, 0, 1.3, length - 2.4, Math.min(road(-end), road(end)) - 0.1, floor, "#b9bab4");
    box(booth, 0, 1.1, 2.2, floor, floor + 0.95, "#dfe3e2");
    box(booth, 0, 1.04, 2.14, floor + 0.95, floor + 1.95, "#4c5f69");
    box(booth, 0, 1.2, 2.4, floor + 1.95, floor + 2.2, "#dfe3e2");
  }

  /** (x, z) から見える区画だけを描く。 */
  update({ x, z }, sight = SIGHT) {
    for (const { x: a, z: c, group } of this.blocks.values()) group.visible = Math.hypot(a - x, c - z) < sight + 350;
  }
}
