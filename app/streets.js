// 沿線の外側の道路。川崎市の全域と横浜市鶴見区の、道・歩道・橋・高架を、1024 m の区画ごとに、近づいたときだけ形にする。
// データは scripts/build_streets.py で作る。地上の道は、地面 (ground.js) と同じ材質で、地形に沿わせて塗る。
import * as THREE from "three";
import { Reader } from "./city.js?v=90";
import { Ribbons, surface, through } from "./ground.js?v=90";

const TILE = 1024, GROUND = -0.6;
const WIDE = 5.5; // これより広い道は、遠くでも描く (m)
const FAR = 9000, NEAR = 3200; // 広い道と、すべての道を描く距離 (m)
const SPAN = 30, DEPTH = 1.1; // 橋脚の間隔と、けたの厚み (m)
const STONE = new THREE.Color("#b5b7b2"), SHADE = new THREE.Color("#8f928e"), RIM = new THREE.Color("#c9cbc6"), PIER = new THREE.Color("#adaea8");

export class Streets {
  /** land は沿線の地面、bank は橋の側面に使う材質 (water.js)、wet(x, z) は水面の上か。 */
  constructor(world, terrain, land, bank, wet) {
    Object.assign(this, { world, terrain, land, bank, wet, tiles: new Map(), roads: [] });
    this.deck = surface("road");
    this.deck.depthWrite = true;
    this.deck.defines = { ...this.deck.defines, DECK: 1 };
    this.materials = [this.deck];
  }

  async load() {
    try {
      const response = await fetch(new URL("data/city/roads.bin?v=1", import.meta.url));
      if (!response.ok) throw new Error(`roads.bin: ${response.status}`);
      this.#read(await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
    } catch (error) { console.error(error); } // 読めなくても、沿線はそのまま走れる
  }

  #read(data) {
    const [n, points, decks] = new Int32Array(data, 0, 3), r = new Reader(data);
    r.at = 12;
    const [a, c] = [0, 1].map(() => new Int8Array(r.raw(n).slice().buffer)), [kinds, widths, lanes, oneway, t0, t1] = Array.from({ length: 6 }, () => r.raw(n)), counts = r.short(n), dx = r.short(points), dz = r.short(points), high = r.short(decks);
    for (let i = 0, at = 0, up = 0; i < n; i++) {
      const key = `${a[i]},${c[i]}`, list = [], raised = kinds[i] > 7, y = raised ? [] : null, box = [Infinity, Infinity, -Infinity, -Infinity];
      for (let k = 0, x = (a[i] + 0.5) * TILE, z = (c[i] + 0.5) * TILE; k < counts[i]; k++, at++) {
        list.push([(x += dx[at] / 10), (z += dz[at] / 10)]);
        if (raised) y.push(high[up++] / 100);
        box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], z); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], z);
      }
      const road = { kind: kinds[i] & 7, width: widths[i] / 10, lanes: lanes[i], oneway: oneway[i], trim: [t0[i] / 10, t1[i] / 10], points: list, y, box };
      this.roads.push(road);
      if (!this.tiles.has(key)) this.tiles.set(key, { x: (a[i] + 0.5) * TILE, z: (c[i] + 0.5) * TILE, roads: [], parts: [null, null] });
      this.tiles.get(key).roads.push(road);
    }
    through(this.roads.filter((r) => r.kind)); // 続く道の端では、白線を消さない
  }

  /** 区画の、広い道 (0) か狭い道 (1) を形にする。 */
  #build(tile, part) {
    const { terrain, land } = this, walks = new Ribbons(terrain, Infinity), lanes = new Ribbons(terrain, Infinity), decks = new Ribbons(terrain, Infinity), group = new THREE.Group(), high = [];
    for (const road of tile.roads) {
      const { kind, width, points, y, trim } = road, inset = kind === 2 ? 0.45 : width >= 4.5 ? 0.7 : 0;
      if ((width < WIDE && !y) !== Boolean(part)) continue;
      const paint = [width / 2, road.lanes, inset, road.oneway];
      if (y) { high.push(road); decks.add(points, width, kind ? paint : [width / 2, 0, 0, 0], trim, y); continue; }
      land.pave(points, width / 2 + (kind === 2 ? 2.4 : 0));
      if (kind === 0) { walks.add(points, width, [0, 0, 0, 0]); continue; }
      if (kind === 2) walks.add(points, width + 4.8, [width / 2, 0, 0, 0]);
      lanes.add(points, width, paint, trim);
    }
    for (const mesh of [...walks.build("walk", -0.6, land.looks.walk), ...lanes.build("road", -0.5, land.looks.road), ...decks.build("road", 0, this.deck)]) group.add(mesh);
    if (high.length) group.add(this.#bridges(high));
    this.world.add(group);
    tile.parts[part] = group;
  }

  /** 橋と高架の、歩道・高欄・けた・橋脚。 */
  #bridges(roads) {
    const position = [], normal = [], color = [], { terrain, land } = this, floor = (x, z) => terrain.at(x, z) + GROUND;
    const quad = (p, n, tint) => {
      const e = p[1].map((v, i) => v - p[0][i]), f = p[2].map((v, i) => v - p[0][i]), out = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2] > 0;
      for (const i of out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { position.push(...p[i]); normal.push(...n); color.push(tint.r, tint.g, tint.b); }
    };
    for (const { kind, width, points, y } of roads) {
      const half = width / 2, reach = half + (kind === 2 ? 2.4 : 0) + 0.25, last = points.length - 1;
      const dir = points.map((_, i) => { const [p, q] = [points[Math.max(0, i - 1)], points[Math.min(last, i + 1)]], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; });
      const at = (i, d, h) => [points[i][0] + dir[i][1] * d, y[i] + h, points[i][1] - dir[i][0] * d];
      let run = SPAN / 2;
      for (let i = 1; i <= last; i++) {
        const p = points[i - 1], q = points[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], side = [u[1], 0, -u[0]];
        const strip = (d0, d1, h0, h1, tint, below = tint) => { // 道に沿う角材
          for (const [d, s] of [[Math.max(d0, d1), 1], [Math.min(d0, d1), -1]]) quad([at(i - 1, d, h0), at(i, d, h0), at(i, d, h1), at(i - 1, d, h1)], side.map((v) => v * s), tint);
          quad([at(i - 1, d0, h1), at(i, d0, h1), at(i, d1, h1), at(i - 1, d1, h1)], [0, 1, 0], tint);
          quad([at(i - 1, d0, h0), at(i, d0, h0), at(i, d1, h0), at(i - 1, d1, h0)], [0, -1, 0], below);
        };
        const lift = Math.min(y[i - 1] - floor(...p), y[i] - floor(...q)), deep = Math.min(DEPTH, 0.35 + width * 0.08);
        for (const s of [1, -1]) {
          if (kind === 2) strip(s * half, s * (reach - 0.25), -0.3, 0.15, RIM);
          if (lift > 0.35) strip(s * (reach - 0.25), s * reach, -0.4, width < 4 ? 1.1 : 0.9, RIM);
          if (lift < 3) for (const d of [s * reach]) { const [e, f] = [at(i - 1, d, -0.05), at(i, d, -0.05)]; if (!this.wet(e[0], e[2]) && lift < 2.2) quad([e, f, [f[0], Math.min(f[1], floor(f[0], f[2]) - 0.3), f[2]], [e[0], Math.min(e[1], floor(e[0], e[2]) - 0.3), e[2]]], side.map((v) => v * s), STONE); } // 取り付けの盛土
        }
        strip(-reach + 0.02, reach - 0.02, -deep, -0.06, STONE, SHADE);
        for (run += l; run >= SPAN; run -= SPAN) {
          const t = 1 - (run - SPAN) / l, x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t, top = y[i - 1] + (y[i] - y[i - 1]) * t - deep, foot = floor(x, z);
          if (t < 0 || t > 1 || top - foot < 2 || land.onRoad(x, z, 0.5)) continue;
          const post = (w, long, h0, h1) => { for (const [n, a, c] of [[side, w, long], [side.map((v) => -v), -w, long], [[u[0], 0, u[1]], long, w], [[-u[0], 0, -u[1]], -long, w]]) {
            const flank = n === side || Math.abs(a) === w && c === long, spot = (e, h) => (flank ? [x + u[1] * a + u[0] * e, h, z - u[0] * a + u[1] * e] : [x + u[0] * a + u[1] * e, h, z + u[1] * a - u[0] * e]);
            quad([spot(-c, h0), spot(c, h0), spot(c, h1), spot(-c, h1)], n, PIER);
          } };
          post(Math.min(1.6, half * 0.45), 0.8, foot - 3, top - 0.9);
          post(half * 0.92, 0.81, top - 0.9, top);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    for (const [name, list] of [["position", position], ["normal", normal], ["color", color]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
    const mesh = new THREE.Mesh(geometry, this.bank);
    mesh.receiveShadow = true;
    return mesh;
  }

  /** eye（カメラの、地図の上の点）から見える区画をそろえる。1回に1つだけ、近い順に作る。 */
  update(eye, sight) {
    let next = null, least = Infinity;
    for (const tile of this.tiles.values()) {
      const d = Math.hypot(tile.x - eye.x, tile.z - eye.z) - TILE * 0.7;
      for (const part of [0, 1]) {
        const reach = Math.min(sight, part ? NEAR : FAR), group = tile.parts[part];
        if (group) {
          group.visible = d < reach;
          if (d > reach + 4000) { group.traverse((o) => o.geometry?.dispose()); group.removeFromParent(); tile.parts[part] = null; }
        } else if (d < reach && d + part * 300 < least) { least = d + part * 300; next = [tile, part]; }
      }
    }
    if (next) this.#build(...next);
  }
}
