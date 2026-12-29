// 歩く人のための当たり判定。描いてある街の三角形をそのまま使い、近くの分だけを 2 m のマス目に分けて覚えておく。
// 座標は、地図の座標（街を入れるグループ world の中の座標）。
import * as THREE from "three";

const CELL = 2, RADIUS = 48; // マス目の大きさと、覚えておく範囲 (m)
const MOVED = 16; // 覚えた範囲の中心からこれだけ離れたら、集め直す (m)
const SLICE = 3; // 1フレームに集める時間 (ms)
const key = (i, k) => i * 1048576 + k;
const sphere = new THREE.Sphere(), matrix = new THREE.Matrix4(), v = new THREE.Vector3();

export class Solid {
  /** skip(物) が true の物と、その中の物には当たらない。 */
  constructor(world, skip) { Object.assign(this, { world, skip, grid: null, job: null, checked: 0, mark: 0 }); }

  /** 範囲 radius にかかる形と、地図の座標への変換。 */
  #meshes(x, z, radius) {
    const list = [];
    const visit = (o, parent) => {
      if (this.skip(o) || o.isInstancedMesh || o.isSkinnedMesh || o.isSprite || o.isPoints) return;
      if (o.matrixAutoUpdate) o.updateMatrix();
      const own = parent ? parent.clone().multiply(o.matrix) : o.matrix.clone();
      if (o.isMesh && o.geometry.attributes.position) {
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        sphere.copy(o.geometry.boundingSphere).applyMatrix4(own);
        if (Math.hypot(sphere.center.x - x, sphere.center.z - z) < sphere.radius + radius) list.push([o.geometry, own]);
      }
      for (const c of o.children) visit(c, own);
    };
    for (const c of this.world.children) visit(c, null);
    return list;
  }

  /** (x, z) の周りの三角形を集める。途中で中断できる。 */
  *#collect(x, z, radius) {
    const list = this.#meshes(x, z, radius), grid = { x, z, radius, tris: [], cells: new Map(), stamps: null, sign: list.reduce((n, [g]) => n + g.id, 0) };
    const { tris, cells } = grid, [x0, x1, z0, z1] = [x - radius, x + radius, z - radius, z + radius];
    let work = 0;
    for (const [geometry, own] of list) {
      const { index, attributes: { position } } = geometry, count = index ? index.count : position.count, p = new Float32Array(9);
      matrix.copy(own);
      const e = matrix.elements.slice();
      for (let i = 0; i < count; i += 3) {
        if (++work % 4000 === 0) yield;
        for (let c = 0; c < 3; c++) {
          const n = index ? index.getX(i + c) : i + c, a = position.getX(n), b = position.getY(n), d = position.getZ(n);
          p[c * 3] = e[0] * a + e[4] * b + e[8] * d + e[12];
          p[c * 3 + 1] = e[1] * a + e[5] * b + e[9] * d + e[13];
          p[c * 3 + 2] = e[2] * a + e[6] * b + e[10] * d + e[14];
        }
        const low = Math.min(p[0], p[3], p[6]), high = Math.max(p[0], p[3], p[6]), near = Math.min(p[2], p[5], p[8]), far = Math.max(p[2], p[5], p[8]);
        if (high < x0 || low > x1 || far < z0 || near > z1) continue;
        const ux = p[3] - p[0], uy = p[4] - p[1], uz = p[5] - p[2], wx = p[6] - p[0], wy = p[7] - p[1], wz = p[8] - p[2];
        if (Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) < 1e-7) continue; // つぶれた三角形は、近い点が求まらない
        const id = tris.length / 9;
        tris.push(...p);
        for (let q = Math.floor(Math.max(low, x0) / CELL); q <= Math.floor(Math.min(high, x1) / CELL); q++) for (let r = Math.floor(Math.max(near, z0) / CELL); r <= Math.floor(Math.min(far, z1) / CELL); r++) {
          const at = key(q, r), cell = cells.get(at);
          if (cell) cell.push(id);
          else cells.set(at, [id]);
        }
      }
    }
    grid.stamps = new Uint32Array(tris.length / 9);
    return grid;
  }

  /** (x, z) の周りを、すぐに集める。 */
  build(x, z, radius = RADIUS) {
    const job = this.#collect(x, z, radius);
    let step = job.next();
    while (!step.done) step = job.next();
    this.grid = step.value;
    this.job = null;
  }

  /** 毎フレーム呼ぶ。動いたときや、周りの街が作り足されたときに、少しずつ集め直す。 */
  update(x, z, now) {
    const { grid } = this;
    if (!grid || Math.hypot(grid.x - x, grid.z - z) > grid.radius - 8) return this.build(x, z);
    if (!this.job) {
      const moved = Math.hypot(grid.x - x, grid.z - z) > MOVED;
      if (!moved && now - this.checked < 1000) return;
      this.checked = now;
      if (!moved && this.#meshes(grid.x, grid.z, grid.radius).reduce((n, [g]) => n + g.id, 0) === grid.sign) return;
      this.job = this.#collect(x, z, RADIUS);
    }
    for (const start = performance.now(); performance.now() - start < SLICE; ) {
      const step = this.job.next();
      if (step.done) { this.grid = step.value; this.job = null; return; }
    }
  }

  /** (x, z) の真上と真下にある、上に乗れる面（walk）か、すべての面の高さを visit に渡す。 */
  #column(x, z, walk, visit) {
    const { tris, cells } = this.grid;
    for (const id of cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) {
      const n = id * 9, ax = tris[n], ay = tris[n + 1], az = tris[n + 2], bx = tris[n + 3] - ax, by = tris[n + 4] - ay, bz = tris[n + 5] - az, cx = tris[n + 6] - ax, cy = tris[n + 7] - ay, cz = tris[n + 8] - az;
      const flat = bx * cz - bz * cx;
      if (Math.abs(flat) < 1e-7) continue;
      const s = ((x - ax) * cz - (z - az) * cx) / flat, t = (bx * (z - az) - bz * (x - ax)) / flat;
      if (s < -1e-4 || t < -1e-4 || s + t > 1.0001) continue;
      if (walk && Math.abs(flat) < 0.5 * Math.hypot(by * cz - bz * cy, flat, bx * cy - by * cx)) continue; // 60°より急な面には立てない
      visit(ay + by * s + cy * t);
    }
  }
  /** top 以下でいちばん高い床。なければ -Infinity。 */
  floor(x, z, top) {
    let best = -Infinity;
    this.#column(x, z, true, (y) => { if (y <= top && y > best) best = y; });
    return best;
  }
  /** from より上で、いちばん低い面。なければ Infinity。 */
  ceiling(x, z, from) {
    let best = Infinity;
    this.#column(x, z, false, (y) => { if (y > from && y < best) best = y; });
    return best;
  }

  /** 中心 p、半径 r の球が壁にめり込んでいれば、水平に押し戻す。動かした距離を返す。 */
  push(p, r) {
    const { tris, cells, stamps } = this.grid, mark = ++this.mark;
    let moved = 0;
    for (let i = Math.floor((p.x - r) / CELL); i <= Math.floor((p.x + r) / CELL); i++) for (let k = Math.floor((p.z - r) / CELL); k <= Math.floor((p.z + r) / CELL); k++) for (const id of cells.get(key(i, k)) ?? []) {
      if (stamps[id] === mark) continue;
      stamps[id] = mark;
      const n = id * 9;
      if (Math.max(tris[n + 1], tris[n + 4], tris[n + 7]) < p.y - r || Math.min(tris[n + 1], tris[n + 4], tris[n + 7]) > p.y + r) continue;
      closest(tris, n, p);
      const dx = p.x - v.x, dy = p.y - v.y, dz = p.z - v.z, d = Math.hypot(dx, dy, dz), flat = Math.hypot(dx, dz);
      if (d >= r || flat < 0.35 * d || flat < 1e-6) continue; // 真上や真下の面は、床と天井として扱う
      const out = Math.sqrt(Math.max(0, r * r - dy * dy)) - flat;
      p.x += (dx / flat) * out;
      p.z += (dz / flat) * out;
      moved += out;
    }
    return moved;
  }

  /** from から向き (dx, dy, dz) へ、何にも当たらずに進める距離。reach より先は調べない。 */
  clear(from, dx, dy, dz, reach) {
    const { tris, cells, stamps } = this.grid, mark = ++this.mark;
    let best = reach;
    for (let d = 0; d <= reach + 0.5; d += 0.5) for (const id of cells.get(key(Math.floor((from.x + dx * d) / CELL), Math.floor((from.z + dz * d) / CELL))) ?? []) {
      if (stamps[id] === mark) continue;
      stamps[id] = mark;
      const n = id * 9, bx = tris[n + 3] - tris[n], by = tris[n + 4] - tris[n + 1], bz = tris[n + 5] - tris[n + 2], cx = tris[n + 6] - tris[n], cy = tris[n + 7] - tris[n + 1], cz = tris[n + 8] - tris[n + 2];
      const px = dy * cz - dz * cy, py = dz * cx - dx * cz, pz = dx * cy - dy * cx, det = bx * px + by * py + bz * pz;
      if (Math.abs(det) < 1e-9) continue;
      const sx = from.x - tris[n], sy = from.y - tris[n + 1], sz = from.z - tris[n + 2], s = (sx * px + sy * py + sz * pz) / det;
      if (s < 0 || s > 1) continue;
      const qx = sy * bz - sz * by, qy = sz * bx - sx * bz, qz = sx * by - sy * bx, t = (dx * qx + dy * qy + dz * qz) / det, far = (cx * qx + cy * qy + cz * qz) / det;
      if (t >= 0 && s + t <= 1 && far > 0 && far < best) best = far;
    }
    return best;
  }
}

const tri = new THREE.Triangle();
/** 三角形の中で、p にいちばん近い点を v に入れる。 */
function closest(tris, n, p) {
  tri.a.fromArray(tris, n);
  tri.b.fromArray(tris, n + 3);
  tri.c.fromArray(tris, n + 6);
  tri.closestPointToPoint(p, v);
}
