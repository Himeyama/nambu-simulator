// 地形。国土地理院の標高 (DEM5A) から作った 10 m 間隔の格子で、どこでも地面の高さが分かる。
// データは scripts/build_terrain.py で作る。高さは標高 (m) で、地面そのものはこれより GROUND だけ低い所に描く。
import { curve, follower, neighbors } from "./curve.js?v=90";

const COARSE = 5; // なだらかな高さを求める格子の粗さ（元の格子の何倍か）
const ELEVATED = 4; // これより高い高架橋は、地面の細かい起伏に合わせない (m)

/** 運転する線路は、地面の細かい起伏で揺れないように、前後 25 m ほどで高さをならす。 */
function even(flat) {
  const REACH = 5, last = flat.length / 3 - 1;
  for (let round = 0; round < 2; round++) {
    const y = Array.from({ length: last + 1 }, (_, i) => flat[i * 3 + 1]);
    y.forEach((_, i) => {
      const r = Math.min(REACH, i, last - i);
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += y[i + k];
      flat[i * 3 + 1] = sum / (2 * r + 1);
    });
  }
}

const split2 = (flat) => Array.from({ length: flat.length / 2 }, (_, i) => flat.slice(i * 2, i * 2 + 2));

export class Terrain {
  constructor(head, bytes) {
    const { nx, nz, unit } = head, count = nx * nz, steps = new Int16Array(bytes, 0, count);
    Object.assign(this, head);
    this.heights = new Float32Array(count);
    for (let k = 0, n = 0; k < nz; k++) for (let i = 0, v = 0; i < nx; i++, n++) this.heights[n] = (v += steps[n]) * unit;
    this.plants = new Uint8Array(bytes, count * 2, count); // 0 = なし、1 = 緑の地面、2 = 草むら
    this.smooth = this.#blur();
  }

  /** 格子の点 (i, k) の高さ。 */
  node(i, k) {
    const { far } = this;
    if (far) {
      const u = (i - far.i) / far.step, v = (k - far.k) / far.step, a = Math.min(far.nx - 2, Math.max(0, Math.floor(u))), c = Math.min(far.nz - 2, Math.max(0, Math.floor(v))), n = c * far.nx + a;
      if (!(far.marks[n] & 2) || i < 0 || k < 0 || i >= this.nx || k >= this.nz) {
        const s = Math.min(1, Math.max(0, u - a)), t = Math.min(1, Math.max(0, v - c)), h = far.heights, p = h[n + 1], q = h[n + far.nx];
        return s + t <= 1 ? h[n] + (p - h[n]) * s + (q - h[n]) * t : h[n + far.nx + 1] * (s + t - 1) + q * (1 - s) + p * (1 - t);
      }
    }
    return this.heights[Math.min(this.nz - 1, Math.max(0, k)) * this.nx + Math.min(this.nx - 1, Math.max(0, i))];
  }

  /** 沿線の外側の、粗い地形 (city.js) をつなぐ。 */
  extend(head, bytes) {
    const count = head.nx * head.nz, all = new Uint8Array(bytes), heights = new Float32Array(count);
    for (let k = 0, n = 0; k < head.nz; k++) for (let i = 0, v = 0; i < head.nx; i++, n++) heights[n] = (v += ((all[n] | (all[n + count] << 8)) << 16) >> 16) * head.unit;
    this.far = { nx: head.nx, nz: head.nz, step: head.cell / this.cell, i: (head.x - this.x) / this.cell, k: (head.z - this.z) / this.cell, heights, marks: all.slice(count * 2) };
  }

  /** (x, z) のマスの、外側の街の印。4 = 建物がある、8 = 建物の周り。 */
  town(x, z) {
    const { far } = this;
    if (!far) return 0;
    const a = Math.round(((x - this.x) / this.cell - far.i) / far.step), c = Math.round(((z - this.z) / this.cell - far.k) / far.step);
    return a < 0 || c < 0 || a >= far.nx || c >= far.nz ? 0 : far.marks[c * far.nx + a] & 12;
  }

  /** (x, z) が、沿線の細かい地形の中か。 */
  fine(x, z) {
    const { far } = this;
    if (!far) return true;
    const a = Math.floor(((x - this.x) / this.cell - far.i) / far.step), c = Math.floor(((z - this.z) / this.cell - far.k) / far.step);
    return a >= 0 && c >= 0 && a < far.nx && c < far.nz && (far.marks[c * far.nx + a] & 2) > 0;
  }

  /** (x, z) の地面の高さ。描く三角形と同じ分け方で補間するので、地面にぴったり合う。 */
  at(x, z) {
    const u = (x - this.x) / this.cell, v = (z - this.z) / this.cell, i = Math.floor(u), k = Math.floor(v), s = u - i, t = v - k;
    const b = this.node(i + 1, k), c = this.node(i, k + 1);
    if (s + t <= 1) { const a = this.node(i, k); return a + (b - a) * s + (c - a) * t; }
    const d = this.node(i + 1, k + 1);
    return d + (c - d) * (1 - s) + (b - d) * (1 - t);
  }

  /** (x, z) の地面の向き。 */
  normal(x, z) {
    const r = this.cell, dx = (this.at(x + r, z) - this.at(x - r, z)) / (2 * r), dz = (this.at(x, z + r) - this.at(x, z - r)) / (2 * r), l = Math.hypot(dx, 1, dz);
    return [-dx / l, 1 / l, -dz / l];
  }

  /** (x, z) にいちばん近い点の、草の種類。 */
  plant(x, z) {
    const i = Math.round((x - this.x) / this.cell), k = Math.round((z - this.z) / this.cell);
    const { far } = this;
    if (far && !this.fine(x, z)) {
      const a = Math.round((i - far.i) / far.step), c = Math.round((k - far.k) / far.step);
      return a < 0 || c < 0 || a >= far.nx || c >= far.nz ? 0 : far.marks[c * far.nx + a] & 1;
    }
    return i < 0 || k < 0 || i >= this.nx || k >= this.nz ? 0 : this.plants[k * this.nx + i];
  }

  /** 地面から y の高さの線路の、起伏をならした高さ。 */
  lift(x, y, z) {
    const t = Math.min(1, Math.max(0, y / ELEVATED)), k = t * t * (3 - 2 * t), own = this.at(x, z);
    return Math.max(y + own + (k ? (this.#trend(x, z) - own) * k : 0), own + Math.min(y, 0.5)); // 丘にかかる所でも、地面に埋もれさせない
  }

  /** ほかの路線の線路・駅・柱などの高さを、平らな地面からの高さから標高に直す。 */
  raise(layout) {
    const LONG = 20, ROUGH = 0.05, FINE = 0.007; // 線路の点の間隔 (m) と、点ごとの曲がり (rad)。長い直線も地形に沿うように区切る
    const split = (flat) => Array.from({ length: flat.length / 3 }, (_, i) => flat.slice(i * 3, i * 3 + 3)), join = (pts) => pts.flatMap((p) => p.slice(0, 3));
    const level = new Set(layout.level); // 高さが、はじめから標高で書いてある線路（小田原線）
    const ridden = new Set(Object.values(layout.rides).flatMap(({ up, down }) => [up, down]));
    /** 折れ線を曲線にし、高さを地形に合わせる。 */
    const rough = (pts, [before, after] = []) => curve(pts, { long: LONG, bend: ROUGH, before, after }), lifted = (pts) => pts.map(([x, y, z, ...rest]) => [x, this.lift(x, y, z), z, ...rest]);
    const smooth = (list, ends = list.map(() => [])) => list.map((pts, n) => curve(pts, { long: Infinity, bend: FINE, before: ends[n][0], after: ends[n][1] }));
    const raw = [...layout.tracks, layout.tail].map(split), ends = neighbors(raw);
    const curves = raw.map((pts, n) => (level.has(n) || ridden.has(n) ? pts.map((p) => [...p, p[0], p[2]]) : rough(pts, ends[n]))), move = follower(curves);
    const high = curves.map((pts, n) => (level.has(n) ? pts : lifted(pts)));
    for (const n of ridden) if (!level.has(n)) { const flat = join(high[n]); even(flat); high[n] = split(flat); }
    const tracks = smooth(high.map((pts) => pts.map((p) => p.slice(0, 3))), neighbors(high)).map(join), tail = tracks.pop();
    const path = (flat) => join(smooth([lifted(rough(split(flat))).map((p) => p.slice(0, 3))])[0]);
    const spot = ([x, y, z, ...rest]) => { const [mx, mz] = move(x, z); return [mx, rest[2] === 1 ? y : this.lift(x, y, z), mz, ...rest]; }; // 架線柱の6番目の値が 1 なら、高さは標高
    return {
      ...layout, tracks, tail, paths: layout.paths.map((p) => ({ ...p, pts: p.track === undefined ? path(p.pts) : tracks[p.track] })), // 運転できる線路を走る列車は、その線路の番号を持つ
      platforms: layout.platforms.map(([y, ...ring]) => {
        let x = 0, z = 0;
        for (let i = 0; i < ring.length; i += 2) { x += (ring[i] * 2) / ring.length; z += (ring[i + 1] * 2) / ring.length; }
        return [this.lift(x, y, z), ...split2(ring).flatMap(([a, c]) => move(a, c))];
      }),
      poles: layout.poles.map(spot), portals: layout.portals.map(spot), stops: layout.stops.map(spot),
    };
  }

  /** 250 m ほどの範囲でならした、粗い格子。 */
  #blur() {
    const w = Math.ceil(this.nx / COARSE) + 1, h = Math.ceil(this.nz / COARSE) + 1;
    let list = new Float32Array(w * h);
    for (let k = 0; k < h; k++) for (let i = 0; i < w; i++) list[k * w + i] = this.node(i * COARSE, k * COARSE);
    for (let round = 0; round < 2; round++) for (const [du, dv] of [[1, 0], [0, 1]]) {
      const out = new Float32Array(w * h);
      for (let k = 0; k < h; k++) for (let i = 0; i < w; i++) {
        let sum = 0;
        for (let d = -1; d <= 1; d++) sum += list[Math.min(h - 1, Math.max(0, k + d * dv)) * w + Math.min(w - 1, Math.max(0, i + d * du))];
        out[k * w + i] = sum / 3;
      }
      list = out;
    }
    return { list, w, h };
  }
  #trend(x, z) {
    const { list, w, h } = this.smooth, size = this.cell * COARSE;
    const u = Math.min(w - 1.001, Math.max(0, (x - this.x) / size)), v = Math.min(h - 1.001, Math.max(0, (z - this.z) / size)), i = Math.floor(u), k = Math.floor(v), s = u - i, t = v - k;
    const at = (a, b) => list[(k + b) * w + i + a];
    return (at(0, 0) * (1 - s) + at(1, 0) * s) * (1 - t) + (at(0, 1) * (1 - s) + at(1, 1) * s) * t;
  }
}
