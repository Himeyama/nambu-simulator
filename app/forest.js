// 山の森。周りとの高低差が大きい所のうち、緑の地面と急な斜面を、木で埋め尽くす。
// 見える範囲の区画だけを、近い順に作る。近くは葉のある木、中ほどは丸い木、遠くは大きな丸い木を少なく並べる。
import * as THREE from "three";
import { SIGHT } from "./light.js?v=43";
import { GREENS, lump } from "./props.js?v=43";

const GROUND = -0.6;
const SECTION = 200; // まとめて描く区画の大きさ (m)
const GAP = 4.7; // 木の間隔 (m)
const RELIEF = 12; // 周り 100 m の高低差がこれより大きければ、山とみなす (m)
const STEEP = 0.24; // 緑のデータが無くても森にする、斜面の傾き
const CLOSE = 260, MIDDLE = 700; // 葉のある木と、丸い木を描く距離 (m)
const WAY = 5; // 建物の場所を覚えるマス目の大きさ (m)
const TOWN = 25; // 建物からこの距離 (m) までは街とみなし、緑の地面か急な斜面だけに植える
const BLOCK = 5; // 高低差を調べる格子の粗さ（地形の格子の何倍か）
const THIN = 4; // 遠くでは、この本数ごとに1本の大きな木にする

function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Forest {
  /** props は、木の形と材質を持つ Props。free(x, z) は、道路・線路・川などを避けて木を植えられる所か。 */
  constructor(world, { terrain, route, buildings, cars }, props, free) {
    Object.assign(this, { world, terrain, props, free, cells: new Map() });
    [this.bark, this.leaf, this.round] = props.materials;
    this.dot = lump(3, 0);
    this.#measure();
    this.#occupy(route, buildings, cars);
    // 森の地面は緑にする
    const { nx, nz, x, z, cell, plants } = terrain;
    this.given = plants.slice(); // 森として緑にする前の、もとの草の種類
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) if (!plants[k * nx + i] && this.#hilly(x + i * cell, z + k * cell) && this.#wild(x + i * cell, z + k * cell)) plants[k * nx + i] = 1;
  }

  /** 粗い格子ごとの、周り 100 m の高低差。 */
  #measure() {
    const { terrain } = this, w = Math.ceil(terrain.nx / BLOCK), h = Math.ceil(terrain.nz / BLOCK), low = new Float32Array(w * h).fill(1e9), high = new Float32Array(w * h).fill(-1e9);
    for (let k = 0; k < terrain.nz; k++) for (let i = 0; i < terrain.nx; i++) {
      const n = Math.floor(k / BLOCK) * w + Math.floor(i / BLOCK), v = terrain.heights[k * terrain.nx + i];
      if (v < low[n]) low[n] = v;
      if (v > high[n]) high[n] = v;
    }
    this.relief = { w, h, list: new Float32Array(w * h) };
    for (let k = 0; k < h; k++) for (let i = 0; i < w; i++) {
      let a = 1e9, b = -1e9;
      for (let c = Math.max(0, k - 2); c <= Math.min(h - 1, k + 2); c++) for (let d = Math.max(0, i - 2); d <= Math.min(w - 1, i + 2); d++) { a = Math.min(a, low[c * w + d]); b = Math.max(b, high[c * w + d]); }
      this.relief.list[k * w + i] = b - a;
    }
  }
  #hilly(x, z) {
    const { terrain, relief } = this, size = terrain.cell * BLOCK, i = Math.floor((x - terrain.x) / size), k = Math.floor((z - terrain.z) / size);
    return i >= 0 && k >= 0 && i < relief.w && k < relief.h && relief.list[k * relief.w + i] >= RELIEF;
  }

  /** 山にある建物の場所を覚える。 */
  #occupy(route, buildings, cars) {
    this.built = new Set();
    this.town = new Set(); // 街とみなすマス目
    const settle = (x, z) => { for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) this.town.add((Math.floor(x / TOWN) + a) * 65536 + Math.floor(z / TOWN) + c); };
    for (const [x, z] of cars) { this.built.add(Math.floor(x / 10 / WAY) * 65536 + Math.floor(z / 10 / WAY)); settle(x / 10, z / 10); }
    Object.entries(buildings).forEach(([index, list]) => {
      const origin = route.at(Math.max(0, index * 50));
      for (const [, , ...steps] of list ?? []) {
        const ring = [];
        for (let i = 0, x = origin.x, z = origin.z; i < steps.length; i += 2) ring.push([(x += steps[i] / 10), (z += steps[i + 1] / 10)]);
        if (!this.#hilly(...ring[0])) continue;
        for (const p of ring) settle(...p);
        const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
        for (let a = Math.floor((Math.min(...xs) - 3) / WAY); a <= Math.floor((Math.max(...xs) + 3) / WAY); a++) for (let c = Math.floor((Math.min(...zs) - 3) / WAY); c <= Math.floor((Math.max(...zs) + 3) / WAY); c++) this.built.add(a * 65536 + c);
      }
    });
  }

  /** 外側の街 (city.js) が届いたとき、その建物の所の森をやめる。緑でなくなった地面の点を返す。 */
  yield() {
    const { terrain, given } = this, { nx, nz, x, z, cell, plants } = terrain, changed = [];
    for (let k = 0, n = 0; k < nz; k++) for (let i = 0; i < nx; i++, n++) if (plants[n] && !given[n]) {
      const px = x + i * cell, pz = z + k * cell;
      if (this.#settled(px, pz)) { plants[n] = 0; changed.push([px, pz]); }
    }
    for (const [key, cell] of this.cells) if (cell.trees.some(([px, , pz]) => this.#settled(px, pz))) { this.#strip(cell); this.cells.delete(key); }
    return changed;
  }
  /** 外側の街の中で、木を植えない所か。 */
  #settled(x, z) {
    const mark = this.terrain.town(x, z);
    if (!mark || mark & 4) return mark > 0;
    const { terrain } = this, i = Math.round((x - terrain.x) / terrain.cell), k = Math.round((z - terrain.z) / terrain.cell);
    return !this.given[k * terrain.nx + i] && terrain.normal(x, z)[1] >= 1 / Math.hypot(1, STEEP);
  }

  /** 緑の地面か急な斜面、または街から離れた所か。 */
  #wild(x, z) {
    if (this.built.has(Math.floor(x / WAY) * 65536 + Math.floor(z / WAY)) || this.#settled(x, z)) return false;
    return !this.town.has(Math.floor(x / TOWN) * 65536 + Math.floor(z / TOWN)) || this.terrain.plant(x, z) > 0 || this.terrain.normal(x, z)[1] < 1 / Math.hypot(1, STEEP);
  }

  /** 区画 (i, k) に植える木 [x, 高さ, z, 半径, 背の高さ, 向き, 色, 明るさ]。 */
  #plant(i, k) {
    const rng = seeded(Math.imul(i, 73856093) ^ Math.imul(k, 19349663) ^ 77), trees = [];
    for (let a = 0; a < SECTION; a += GAP) for (let b = 0; b < SECTION; b += GAP) {
      const x = i * SECTION + a + rng() * GAP, z = k * SECTION + b + rng() * GAP, r = 3 + rng() * 1.8, tall = 7.5 + rng() * 5.5, turn = rng() * 6.28, tint = rng(), light = 0.8 + rng() * 0.4;
      if (this.#hilly(x, z) && this.#wild(x, z) && this.free(x, z)) trees.push([x, GROUND + this.terrain.at(x, z) - 0.2, z, r, tall, turn, tint, light]);
    }
    return trees;
  }

  #mesh(shape, material, trees, grow = 1, shadow = false, dark = 1) {
    const mesh = new THREE.InstancedMesh(shape, material, trees.length), spot = new THREE.Object3D(), color = new THREE.Color();
    trees.forEach(([x, y, z, r, tall, turn, tint, light], n) => {
      spot.position.set(x, y, z);
      spot.rotation.set(0, turn, 0);
      spot.scale.set(r * grow, tall * (grow > 1 ? 1.1 : 1), r * grow);
      spot.updateMatrix();
      mesh.setMatrixAt(n, spot.matrix);
      if (material !== this.bark) mesh.setColorAt(n, color.set(GREENS[Math.floor(tint * GREENS.length)]).multiplyScalar(light * dark));
    });
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    return mesh;
  }

  /** 区画の木を、距離に合った細かさ (0 = 近く、1 = 中ほど、2 = 遠く) で作る。 */
  #dress(cell, level) {
    this.#strip(cell);
    cell.level = level;
    if (!cell.trees.length) return;
    const { leaves, trunk, lump: shape } = this.props.shapes;
    if (level === 0) cell.meshes = [this.#mesh(trunk, this.bark, cell.trees, 1, true), ...leaves.map((leaf, n) => cell.trees.filter((_, i) => i % 3 === n)).map((list, n) => (list.length ? this.#mesh(leaves[n], this.leaf, list, 1, true) : null)).filter(Boolean)];
    else if (level === 1) cell.meshes = [this.#mesh(shape, this.round, cell.trees, 1.1)];
    else cell.meshes = [this.#mesh(this.dot, this.round, cell.trees.filter((_, i) => i % THIN === 0 || cell.trees.length < THIN), 2)];
    for (const mesh of cell.meshes) this.world.add(mesh);
  }
  #strip(cell) {
    for (const mesh of cell.meshes) { mesh.removeFromParent(); mesh.dispose(); }
    cell.meshes = [];
  }

  /** (x, z) から見える区画をそろえる。budget は、1回に作る区画の数。 */
  update({ x, z }, budget = 1) {
    const reach = SIGHT, ci = Math.floor(x / SECTION), ck = Math.floor(z / SECTION), n = Math.ceil(reach / SECTION), wanted = [];
    const away = (i, k) => Math.hypot((i + 0.5) * SECTION - x, (k + 0.5) * SECTION - z);
    for (const [key, cell] of this.cells) if (away(cell.i, cell.k) > reach + SECTION * 2) { this.#strip(cell); this.cells.delete(key); }
    for (let i = ci - n; i <= ci + n; i++) for (let k = ck - n; k <= ck + n; k++) {
      const d = away(i, k);
      if (d > reach) continue;
      const cell = this.cells.get(`${i},${k}`), old = cell?.level ?? 9, ease = (limit, at) => d < limit + (old <= at ? 40 : 0), level = ease(CLOSE, 0) ? 0 : ease(MIDDLE, 1) ? 1 : 2; // 境目で作り直しを繰り返さない
      if (old !== level) wanted.push([d, i, k, level]);
    }
    wanted.sort((a, b) => a[0] - b[0]);
    for (const [, i, k, level] of wanted.slice(0, budget)) {
      const key = `${i},${k}`;
      if (!this.cells.has(key)) this.cells.set(key, { i, k, trees: this.#plant(i, k), meshes: [], level: 9 });
      this.#dress(this.cells.get(key), level);
    }
  }
}
