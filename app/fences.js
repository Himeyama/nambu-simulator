// 地上の線路の両側に立てる、金網の柵。南武線と、ほかのすべての路線に付ける。
// 高架と盛土には壁があるので、立てるのは地面の高さの所だけ。隣の線路との間・踏切と道・ホームと駅舎・川の上は空ける。
import * as THREE from "three";
import { Builder, MATERIALS } from "./scenery.js?v=90";

const GROUND = -0.6;
const STEP = 1.25, PANEL = 2; // 調べる間隔 (m) と、柱から柱までの、その数
const HIGH = 1.5; // 柵の高さ (m)
const OUT = [2.95, 2.65, 2.4]; // 線路の中心からの距離。道にかかるときは、線路に寄せる (m)
const CELL = 200, SHOWN = 800; // 区画の大きさと、描く距離 (m)
const METAL = "#c3c8c6";

/** 溶接金網。縦の線は 5 cm、横の線は 20 cm おきで、上と下に補強の線が入る。 */
function net() {
  const W = 512, H = 384, canvas = Object.assign(document.createElement("canvas"), { width: W, height: H }), g = canvas.getContext("2d");
  g.fillStyle = "#000";
  g.fillRect(0, 0, W, H);
  g.fillStyle = "#fff";
  const wide = W / 50; // 絵1枚で 2.5 m
  for (let i = 0; i < 50; i++) g.fillRect(i * wide + 4, 0, 1.6, H);
  for (const y of [0.02, 0.05, 0.18, 0.31, 0.44, 0.47, 0.6, 0.73, 0.86, 0.95, 0.98]) g.fillRect(0, y * H - 0.8, W, 1.6);
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = 8;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, alphaMap: map, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.2 });
  material.userData.flat = true; // 影を落とさない
  return material;
}
MATERIALS.net = net();

/** 折れ線 [[x, y, z], …] を、およそ STEP おきの点にする。点は { p, u }（u は進む向き）。 */
function walk(pts) {
  const out = [];
  let rest = 0;
  for (let i = 1; i < pts.length; i++) {
    const [p, q] = [pts[i - 1], pts[i]], l = Math.hypot(q[0] - p[0], q[2] - p[2]);
    if (l < 0.01) continue;
    const u = [(q[0] - p[0]) / l, (q[2] - p[2]) / l];
    for (; rest < l; rest += STEP) out.push({ p: p.map((v, k) => v + ((q[k] - v) * rest) / l), u });
    rest -= l;
  }
  return out;
}

export class Fences {
  /** tracks は、ほかの路線の [x, y, z, x, y, z, …]。 */
  constructor(world, { route, lines, tracks, platforms, clear, terrain, land, water, site, ramps, halts }) {
    const floor = (x, z) => terrain.at(x, z) + GROUND, runs = [], used = new Map(); // used は、立てた点の、1 m のマス目
    const rings = platforms.map(([, ...flat]) => Array.from({ length: flat.length / 2 }, (_, i) => flat.slice(i * 2, i * 2 + 2))).map((ring) => ({ ring, x: [Math.min(...ring.map((p) => p[0])) - 1, Math.max(...ring.map((p) => p[0])) + 1], z: [Math.min(...ring.map((p) => p[1])) - 1, Math.max(...ring.map((p) => p[1])) + 1] }));
    /** ホームの縁から 0.6 m 以内か、その上か。 */
    const onPlatform = (px, pz) => rings.some(({ ring, x, z }) => {
      if (px < x[0] || px > x[1] || pz < z[0] || pz > z[1]) return false;
      let inside = false;
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz || 1)));
        if (Math.hypot(a[0] + dx * t - px, a[1] + dz * t - pz) < 0.6) return true;
        if (a[1] > pz !== b[1] > pz && px < a[0] + (dx * (pz - a[1])) / dz) inside = !inside;
      }
      return inside;
    });
    /** 南武線の駅のホームか駅舎にかかるか。 */
    const home = lines.stations.map((t) => ({ t, ...route.at(t.middle) }));
    const inStation = (x, z) => home.some(({ t, x: sx, z: sz }) => {
      if (Math.hypot(sx - x, sz - z) > 170) return false;
      const near = route.nearest(x, z), q = route.at(near), a = route.angle(near), d = (x - q.x) * Math.cos(a) - (z - q.z) * Math.sin(a), k = near - t.middle;
      return t.platforms.some((p) => k > p.from - 2 && k < p.to + 2 && d < lines.edge(p.left, near) + 0.2 && d > lines.edge(p.right, near) - 0.2)
        || [...(t.houses ?? []), ...(t.halls ?? [])].some((h) => h.s && h.d && k > h.s[0] - 0.5 && k < h.s[1] + 0.5 && d > Math.min(...h.d) - 0.4 && d < Math.max(...h.d) + 0.4);
    });
    this.why = {}; // 立てなかった理由ごとの数
    /** (x, z) に立てられない理由。立てられれば null。y はレールの高さ、way は線路から外へ向かう向き。 */
    const bar = (x, y, z, way) => {
      const g = floor(x, z);
      if (g - y > 1.4 || y - g > 1.6) return "高さ";
      if (clear.hit(x, z, g, g + HIGH, 1.6)) return "線路";
      for (const d of [1.7, 3.7, 5.7]) if (clear.hit(x + way[0] * d, z + way[1] * d, y - 0.6, y + 1.5, 1.3)) return "隣の線路";
      if (water.at(x, z)) return "川";
      if (ramps.at(x, z) !== null || land.onRoad(x, z, 0.05)) return "道";
      if (onPlatform(x, z) || halts.covers(x, z) || inStation(x, z)) return "駅";
      if (site.indoors(x, z, 0.05)) return "建物";
      return null;
    };
    const taken = (x, z, name) => { for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) for (const o of used.get(`${Math.floor(x) + i},${Math.floor(z) + k}`) ?? []) if (o.name !== name && Math.hypot(o.x - x, o.z - z) < 1) return true; return false; };
    /** 並んだ点 { x, y, z, way } の列を調べ、続けて立てられる所をまとめる。options は、点ごとの位置の候補。 */
    const line = (name, spots) => {
      let run = null;
      for (const options of spots) {
        let found = null, reason = null;
        for (const q of options) {
          const no = bar(q.x, q.y, q.z, q.way) ?? (taken(q.x, q.z, name) ? "重なり" : null);
          if (!no) { found = q; break; }
          reason ??= no;
          if (no !== "道" && no !== "建物") break; // 線路に寄せても変わらない
        }
        if (!found) { if (options.length) this.why[reason] = (this.why[reason] ?? 0) + 1; run = null; continue; }
        if (!run) runs.push((run = { name, pts: [] }));
        run.pts.push(found);
        const key = `${Math.floor(found.x)},${Math.floor(found.z)}`;
        if (!used.has(key)) used.set(key, []);
        used.get(key).push({ name, x: found.x, z: found.z });
      }
    };
    // 南武線と、その電車区。横位置で決める
    const sweep = (name, side, edge) => line(name, Array.from({ length: Math.floor(route.end / STEP) }, (_, i) => {
      const s = i * STEP, d = edge(s);
      if (d === null) return [];
      const a = route.angle(s), way = [Math.cos(a) * side, -Math.sin(a) * side], { deck } = route.at(s);
      return [0, 0.3, 0.55].map((k) => { const p = clear.at(s, d - side * k); return { x: p.x, y: p.h - (name.startsWith("yard") ? deck : 0), z: p.z, way }; });
    }));
    for (const [side, key] of [[1, "left"], [-1, "right"]]) sweep(`main ${key}`, side, (s) => (route.at(s).deck > 0.3 ? null : lines.bounds(s)[key]));
    for (const [side, key] of [[1, "left"], [-1, "right"]]) sweep(`yard ${key}`, side, (s) => { const y = lines.yard(s); return y ? y[key] + side * 3.4 : null; });
    // ほかの路線
    tracks.forEach((flat, n) => {
      const spots = walk(Array.from({ length: flat.length / 3 }, (_, i) => flat.slice(i * 3, i * 3 + 3)));
      for (const side of [1, -1]) line(`${n} ${side}`, spots.map(({ p, u }) => {
        const way = [u[1] * side, -u[0] * side];
        return OUT.map((d) => ({ x: p[0] + way[0] * d, y: p[1], z: p[2] + way[1] * d, way }));
      }));
    });
    this.length = 0;
    this.cells = new Map();
    for (const { pts } of runs) {
      if (pts.length < 4) continue;
      this.length += (pts.length - 1) * STEP;
      for (let i = 0; i < pts.length - 1; i += PANEL) this.#panel(pts.slice(i, i + PANEL + 1), floor, i + PANEL >= pts.length - 1);
    }
    for (const cell of this.cells.values()) {
      cell.group = cell.b.build();
      cell.group.position.set(cell.x, 0, cell.z);
      cell.group.visible = false;
      world.add(cell.group);
      delete cell.b;
    }
    this.runs = runs;
  }

  /** 柱1本と、次の柱までの金網。last なら、終わりの柱も立てる。 */
  #panel(pts, floor, last) {
    const { x, z } = pts[0], key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
    if (!this.cells.has(key)) this.cells.set(key, { x: (Math.floor(x / CELL) + 0.5) * CELL, z: (Math.floor(z / CELL) + 0.5) * CELL, b: new Builder() });
    const cell = this.cells.get(key), { b } = cell, at = (p, h) => [p.x - cell.x, floor(p.x, p.z) + h, p.z - cell.z], end = pts.at(-1);
    const post = (p) => { const [px, py, pz] = at(p, -0.15); b.box(px, py, pz, 0.06, HIGH + 0.2, 0.06, METAL); };
    post(pts[0]);
    if (last) post(end);
    const run = Math.hypot(end.x - x, end.z - z), nx = (end.z - z) / (run || 1), nz = -(end.x - x) / (run || 1), u = run / 2.5;
    const [p, q, r, s] = [at(pts[0], 0.05), at(end, 0.05), at(end, HIGH - 0.02), at(pts[0], HIGH - 0.02)];
    b.face("net", [p, q, r, p, r, s], [nx, 0, nz], [[0, 0], [u, 0], [u, 1], [0, 0], [u, 1], [0, 1]], METAL);
    // 上の縁
    const T = 0.02, top = HIGH;
    for (const [from, to, n] of [[[T, top - 0.04], [T, top], [nx, 0, nz]], [[-T, top], [-T, top - 0.04], [-nx, 0, -nz]], [[T, top], [-T, top], [0, 1, 0]]]) {
      const c = ([d, h], e) => [e[0] + nx * d, e[1] - 0.05 + h, e[2] + nz * d], f = [c(from, p), c(from, q), c(to, q), c(to, p)], v = [1, 2].map((i) => f[i].map((w, k) => w - f[0][k]));
      const turn = (v[0][1] * v[1][2] - v[0][2] * v[1][1]) * n[0] + (v[0][2] * v[1][0] - v[0][0] * v[1][2]) * n[1] + (v[0][0] * v[1][1] - v[0][1] * v[1][0]) * n[2];
      b.face("plain", turn > 0 ? [f[0], f[1], f[2], f[0], f[2], f[3]] : [f[0], f[2], f[1], f[0], f[3], f[2]], n, null, METAL);
    }
  }

  update({ x, z }) { for (const c of this.cells.values()) c.group.visible = Math.hypot(c.x - x, c.z - z) < SHOWN; }
}
