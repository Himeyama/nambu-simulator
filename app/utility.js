// 街の電柱と電線。幅の狭い道の端に約 30 m おきに立て、たるんだ電線でつなぐ。
// 形は x = 道に沿う向き、y = 上、z = 車道の側。足元が原点。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { seeded, swept } from "./site.js?v=90";

const GROUND = -0.6;
const SPAN = 30; // 電柱の間隔 (m)
const SLIDES = [0, 2.5, -2.5, 5, -5, 7.5, -7.5]; // 立てられない所では、道に沿ってずらす (m)
const REACH = [17, 43]; // 電線を張る長さの範囲 (m)
const CELL = 200, SHOWN = 520, WIRED = 330, NEAR = 130; // 場所を決める区画、電柱・電線・細かい形を描く距離 (m)
const SAG = 0.42; // 電線のたるみ (m)
const WIRES = [[9.86, -0.12, 0.013], [9.86, 0.45, 0.013], [9.86, 1, 0.013], [8.3, 0.24, 0.015], [8.05, 0.24, 0.015], [7.8, 0.24, 0.015], [6.25, 0.22, 0.032], [5.95, 0.22, 0.022]]; // [高さ, 車道の側への離れ, 太さ]
const LOWEST = 5.4; // 電線のいちばん低い所
const EMPTY = 120; // 駅前の、電線を地中に埋めた範囲（駅の中心から、m）。駅前まで作り込んだ駅では広げる
const WIDE = { 登戸: 190, 宿河原: 150, 武蔵中原: 260, 川崎: 420 };

/** 形の全体に色を付ける。 */
export function tint(g, value) {
  const f = g.index ? g.toNonIndexed() : g, c = new THREE.Color(value);
  f.deleteAttribute("uv");
  f.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: f.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
  return f;
}
const box = (w, h, d, x, y, z, value) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), value);
const pipe = (r0, r1, from, to, x, z, value, sides = 10) => tint(new THREE.CylinderGeometry(r1, r0, to - from, sides).translate(x, (from + to) / 2, z), value);

/** 電柱。fine は細かい形か、loaded は変圧器が付くか。 */
function pole(fine, loaded) {
  const CONCRETE = "#a5a39c", STEEL = "#8f9696", parts = [pipe(0.165, 0.1, -0.3, 10.4, 0, 0, CONCRETE, fine ? 12 : 5)];
  parts.push(box(0.09, 0.09, 1.5, 0.12, 9.66, 0.42, STEEL)); // 腕金
  if (loaded) parts.push(pipe(0.26, 0.26, 7.9, 8.75, 0.47, 0, "#b4b8b6", fine ? 14 : 6));
  if (!fine) return mergeGeometries(parts);
  parts.push(box(0.05, 0.75, 0.1, 0, 8.05, 0.17, STEEL)); // 低圧の線の支え
  for (const [y, z] of WIRES.slice(0, 3)) parts.push(pipe(0.05, 0.035, y - 0.15, y, 0.12, z, "#e9e9e4", 8), pipe(0.03, 0.03, y - 0.1, y + 0.02, 0, z, "#e9e9e4", 6));
  for (const [y, z] of WIRES.slice(3, 6)) parts.push(pipe(0.04, 0.04, y - 0.06, y + 0.06, 0, z, "#e9e9e4", 8));
  parts.push(box(0.16, 0.34, 0.2, -0.3, 5.75, 0.24, "#3c4244"), box(0.3, 0.05, 0.05, -0.15, 6, 0.2, STEEL)); // 通信線の接続箱
  parts.push(pipe(0.172, 0.166, 0.5, 2, 0, 0, "#2c2d2c", 12)); // 足元の保護板。黄色と黒
  for (const y of [0.65, 1.05, 1.45]) parts.push(pipe(0.176, 0.174, y, y + 0.2, 0, 0, "#dcb420", 12));
  for (let i = 0; i < 12; i++) parts.push(box(0.03, 0.025, 0.42, 0, 2.6 + i * 0.45, 0, STEEL)); // 足場ボルト
  if (loaded) parts.push(pipe(0.27, 0.27, 8.7, 8.78, 0.47, 0, "#9ba09e", 14), box(0.5, 0.08, 0.1, 0.25, 7.86, 0, STEEL), pipe(0.03, 0.025, 8.75, 9.02, 0.4, 0.1, "#e9e9e4", 6), pipe(0.03, 0.025, 8.75, 9.02, 0.54, -0.1, "#e9e9e4", 6));
  return mergeGeometries(parts);
}

/** 1間分の電線。x は 0〜1 で、置くときに長さへ伸ばす。 */
function wires() {
  const position = [], normal = [], index = [], PARTS = 8, SIDES = 3;
  for (const [y, z, r] of WIRES) {
    const base = position.length / 3;
    for (let i = 0; i <= PARTS; i++) for (let k = 0; k < SIDES; k++) {
      const t = i / PARTS, a = (k / SIDES) * Math.PI * 2;
      position.push(t, y - SAG * 4 * t * (1 - t) + Math.sin(a) * r, z + Math.cos(a) * r);
      normal.push(0, Math.sin(a), Math.cos(a));
      if (i) { const p = base + (i - 1) * SIDES, q = p + SIDES, n = (k + 1) % SIDES; index.push(p + k, q + k, q + n, p + k, q + n, p + n); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  return g;
}

/** 交差点で切れている細い道を、まっすぐ続くものどうしつないで長い折れ線にする。 */
function chains(roads) {
  const ends = new Map(), out = [], used = new Set();
  const narrow = roads.filter(({ kind, half, pts }) => kind === 1 && half >= 1.5 && pts.length > 1);
  const heading = (pts, end) => { const [p, q] = end ? [pts.at(-1), pts.at(-2)] : [pts[0], pts[1]], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; };
  const spot = (road, end) => (end ? road.pts.at(-1) : road.pts[0]).map((v) => Math.round(v * 10)).join();
  for (const road of narrow) for (const end of [0, 1]) {
    const key = spot(road, end);
    if (!ends.has(key)) ends.set(key, []);
    ends.get(key).push({ road, end, way: heading(road.pts, end), next: null });
  }
  const links = new Map(narrow.map((road) => [road, [null, null]]));
  for (const list of ends.values()) {
    for (const a of list) for (const b of list) {
      if (a === b || a.next || b.next || a.road === b.road || a.way[0] * b.way[0] + a.way[1] * b.way[1] > -0.93) continue;
      a.next = b;
      b.next = a;
      links.get(a.road)[a.end] = b;
      links.get(b.road)[b.end] = a;
    }
  }
  for (const start of narrow) {
    if (used.has(start)) continue;
    let road = start, from = 0; // from は、入ってきた端
    for (let k = 0; k < 500 && links.get(road)[from]; k++) { // 始まりまで戻る
      const link = links.get(road)[from];
      if (link.road === start) break;
      road = link.road;
      from = 1 - link.end;
    }
    const line = [];
    while (road && !used.has(road)) {
      used.add(road);
      const pts = from ? [...road.pts].reverse() : road.pts;
      for (const p of line.length ? pts.slice(1) : pts) line.push([...p, road.half]);
      const link = links.get(road)[1 - from];
      road = link?.road;
      from = link?.end;
    }
    out.push(line);
  }
  return out;
}

export class Utility {
  constructor(world, site) {
    Object.assign(this, { site, cells: new Map(), last: null, looked: null });
    this.centers = site.lines.stations.map((t) => ({ ...site.route.at(t.middle), reach: WIDE[t.name] ?? EMPTY }));
    // 電柱を立てる予定の場所を、道の始まりから 30 m おきに区画へ割り振る
    chains(site.roads).forEach((line, id) => {
      const at = [0];
      for (let i = 1; i < line.length; i++) at.push(at[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
      const rng = seeded(400 + id), length = at.at(-1), side = rng() < 0.5 ? -1 : 1, count = Math.floor((length - 6) / SPAN) + 1;
      if (length < SPAN) return;
      const chain = { line, at, length, side, first: (length - (count - 1) * SPAN) / 2, slots: new Array(count), loads: rng() };
      for (let k = 0; k < count; k++) {
        const [x, z] = this.#spot(chain, chain.first + k * SPAN), key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
        if (!this.cells.has(key)) this.cells.set(key, { x: (Math.floor(x / CELL) + 0.5) * CELL, z: (Math.floor(z / CELL) + 0.5) * CELL, plan: [], poles: null, spans: null });
        this.cells.get(key).plan.push([chain, k]);
      }
    });

    const body = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), cable = new THREE.MeshStandardMaterial({ color: "#1d1f20", roughness: 0.7, side: THREE.DoubleSide });
    this.materials = [body, cable];
    const add = (geometry, material, most, shadow) => {
      const mesh = new THREE.InstancedMesh(geometry, material, most);
      mesh.count = 0;
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false; // まわりの分だけを入れてある
      world.add(mesh);
      return mesh;
    };
    this.poles = [false, true].map((loaded) => [add(pole(true, loaded), body, 200, true), add(pole(false, loaded), body, 900, false)]);
    this.wires = add(wires(), cable, 700, false);
    this.matrix = new THREE.Matrix4();
  }

  /** 道の始まりから s (m) の点と、向き・道幅の半分。 */
  #spot({ line, at }, s) {
    let i = 1;
    while (i < at.length - 1 && at[i] < s) i++;
    const p = line[i - 1], q = line[i], l = at[i] - at[i - 1] || 1, t = (s - at[i - 1]) / l;
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, (q[0] - p[0]) / l, (q[1] - p[1]) / l, q[2]];
  }

  /** k 本目の電柱。立てられる所がなければ null。 */
  #pole(chain, k) {
    if (k < 0 || k >= chain.slots.length) return null;
    if (chain.slots[k] !== undefined) return chain.slots[k];
    const { site } = this;
    let found = null;
    for (const slide of SLIDES) {
      const s = chain.first + k * SPAN + slide;
      if (s < 1 || s > chain.length - 1) continue;
      const [cx, cz, ux, uz, half] = this.#spot(chain, s), off = Math.max(half - 0.07, swept(half) + 0.2) * chain.side, x = cx + uz * off, z = cz - ux * off;
      if (this.centers.some((c) => Math.hypot(c.x - x, c.z - z) < c.reach) || !site.free(x, z, { cars: 0.19, wall: 0.3, porch: 0.2, fence: 0.465, line: 2 })) continue;
      found = { x, y: site.terrain.at(x, z) + GROUND, z, ux: ux * chain.side, uz: uz * chain.side, loaded: ((k * 0.37 + chain.loads) % 1) < 0.3 }; // (ux, uz) は形の x の向き
      break;
    }
    return (chain.slots[k] = found);
  }

  /** 電柱 a から b へ、電線を張れるか。a → b は形の x の向き。 */
  #clear(a, b) {
    const { site } = this, dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
    if (l < REACH[0] || l > REACH[1] || Math.min(ux * a.ux + uz * a.uz, ux * b.ux + uz * b.uz) < 0.86) return false;
    for (let s = 0; s <= l; s++) for (const w of [0, 1]) {
      const x = a.x + ux * s - uz * w, z = a.z + uz * s + ux * w, rise = site.terrain.at(x, z) + GROUND - a.y - ((b.y - a.y) * s) / l; // 坂で地面が線に近づく分
      if (site.indoors(x, z, 0.35, LOWEST - 1 - Math.max(0, rise)) || site.overpasses.over(x, z, 1.5) || (w < 1 && (site.onLine(x, z, 1) || site.things.at(x, z).some((t) => t.r === 0.8 && Math.hypot(t.x - x, t.z - z) < 1.2)))) return false;
    }
    return true;
  }

  /** 区画の電柱と電線の場所を決める。 */
  #settle(cell) {
    cell.poles = [];
    cell.spans = [];
    for (const [chain, k] of cell.plan) {
      const p = this.#pole(chain, k), q = this.#pole(chain, k + 1);
      if (!p) continue;
      const [a, b] = chain.side > 0 ? [p, q] : [q, p], joined = q && this.#clear(a, b);
      if (joined) cell.spans.push([a, b]);
      // どこともつながらない電柱は立てない
      const o = joined ? null : this.#pole(chain, k - 1);
      if (joined || (o && this.#clear(...(chain.side > 0 ? [o, p] : [p, o])))) cell.poles.push(p);
    }
  }

  /** (x, z) は自分の位置。近づいた区画を1つずつ整え、見える範囲だけを描く。 */
  update({ x, z }) {
    const jumped = !this.looked || Math.hypot(this.looked.x - x, this.looked.z - z) > 150; // 駅へ移ったときは、一度に整える
    this.looked = { x, z };
    for (const cell of this.cells.values()) {
      if (cell.poles || Math.hypot(cell.x - x, cell.z - z) > SHOWN + CELL * 0.8) continue;
      this.#settle(cell);
      this.last = null;
      if (!jumped) break;
    }
    if (this.last && Math.hypot(this.last.x - x, this.last.z - z) < 15) return;
    this.last = { x, z };
    const { matrix } = this, counts = [[0, 0], [0, 0]];
    let spans = 0;
    const put = (mesh, i, ax, ay, az, p) => { mesh.setMatrixAt(i, matrix.set(ax, 0, -p.uz, p.x, ay, 1, 0, p.y, az, 0, p.ux, p.z, 0, 0, 0, 1)); };
    for (const cell of this.cells.values()) {
      if (!cell.poles || Math.hypot(cell.x - x, cell.z - z) > SHOWN + CELL) continue;
      for (const p of cell.poles) {
        const away = Math.hypot(p.x - x, p.z - z), level = away < NEAR ? 0 : 1, mesh = this.poles[+p.loaded][level];
        if (away > SHOWN || counts[+p.loaded][level] >= mesh.instanceMatrix.count) continue;
        put(mesh, counts[+p.loaded][level]++, p.ux, 0, p.uz, p);
      }
      for (const [a, b] of cell.spans) {
        if (spans >= this.wires.instanceMatrix.count || Math.hypot((a.x + b.x) / 2 - x, (a.z + b.z) / 2 - z) > WIRED) continue;
        put(this.wires, spans++, b.x - a.x, b.y - a.y, b.z - a.z, a);
      }
    }
    this.poles.forEach((pair, i) => pair.forEach((mesh, k) => { mesh.count = counts[i][k]; }));
    this.wires.count = spans;
    for (const mesh of [...this.poles.flat(), this.wires]) { mesh.visible = mesh.count > 0; mesh.instanceMatrix.needsUpdate = true; }
  }
}
