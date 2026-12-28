// 人や電柱を立ててよい所かを調べる。建物・車道・線路・川・高架・木・止めてある車・踏切・信号機をよける。
const ANY = [-1e9, 1e9]; // 高さを問わないとき
const SIZE = 40; // 建物と道を探す区画の大きさ (m)
const PORCH = 1.2; // ひさしの出幅 (m)。fronts.js と同じ
const SWEPT = 1.95; // 細い道でも、すれ違う車は道の中心からここまで通る (m)
export const swept = (half) => Math.max(SWEPT, half / 2 + 0.95); // 幅の狭い道で、車が通る幅の半分 (m)

export function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 四角い範囲を持つ物を、区画ごとに覚える。 */
class Grid {
  cells = new Map();
  constructor(size) { this.size = size; }
  add(x0, z0, x1, z1, item) {
    const { size, cells } = this;
    for (let i = Math.floor(x0 / size); i <= Math.floor(x1 / size); i++) for (let k = Math.floor(z0 / size); k <= Math.floor(z1 / size); k++) {
      const key = i * 65536 + k, list = cells.get(key);
      if (list) list.push(item);
      else cells.set(key, [item]);
    }
  }
  at(x, z) { return this.cells.get(Math.floor(x / this.size) * 65536 + Math.floor(z / this.size)) ?? []; }
}

/** 点 (x, z) から線分 a-b までの距離。 */
export function apart(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(ax + dx * t - x, az + dz * t - z);
}

export class Site {
  constructor({ route, lines, buildings, roads, zebras, props, streets, layout, clear, water, overpasses, lots, crossings, terrain, streetcars, land }) {
    Object.assign(this, { route, lines, clear, water, overpasses, lots, terrain, streetcars, land, zebras, crossings: crossings.list });
    this.blocks = new Grid(SIZE);
    this.fences = new Grid(SIZE);
    for (const [index, list] of Object.entries(buildings)) {
      const { x: ox, z: oz } = route.at(Math.max(0, index * 50)), rng = seeded(index * 7919 + 17), track = [0, 25, 50].map((d) => route.at(index * 50 + d));
      for (const [type, height, ...steps] of list) {
        const ring = [];
        let x = 0, z = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
        for (let i = 0; i < steps.length; i += 2) {
          const px = ox + (x += steps[i]) / 10, pz = oz + (z += steps[i + 1]) / 10;
          ring.push(px, pz);
          x0 = Math.min(x0, px); x1 = Math.max(x1, px); z0 = Math.min(z0, pz); z1 = Math.max(z1, pz);
        }
        const near = ring.some((px, i) => i % 2 === 0 && track.some((q) => Math.hypot(px - q.x, ring[i + 1] - q.z) < 60)); // 1階を作り込んだ建物（scenery.js）
        this.blocks.add(x0 - 2, z0 - 2, x1 + 2, z1 + 2, { ring, height: height / 10, porch: near && (type % 100 < 2 ? "door" : "wall") });
        const luck = rng(), wide = rng();
        if (type === 0 && luck < 0.8) this.#fence(ring, 1 + wide * 1.1);
      }
    }
    // 道。kind は 0 が歩道、1 が細い道、2 が歩道の付いた広い道
    this.lanes = new Grid(SIZE);
    this.roads = roads.map(([kind, w, , , , , ...steps]) => {
      const pts = [], half = w / 20;
      let x = 0, z = 0;
      for (let i = 0; i < steps.length; i += 2) {
        pts.push([(x += steps[i]) / 10, (z += steps[i + 1]) / 10]);
        if (!i || !kind) continue;
        const [a, b] = pts.slice(-2), pad = half + 3;
        this.lanes.add(Math.min(a[0], b[0]) - pad, Math.min(a[1], b[1]) - pad, Math.max(a[0], b[0]) + pad, Math.max(a[1], b[1]) + pad, { a, b, half: Math.max(half, SWEPT), swept: kind === 2 ? half : swept(half) });
      }
      return { kind, half, pts };
    });
    // 木・止めてある車・信号機と、近づいてはいけない距離
    this.things = new Grid(10);
    const thing = (x, z, r) => this.things.add(x - r, z - r, x + r, z + r, { x, z, r });
    for (const [x, z] of props.trees) thing(x / 10, z / 10, 0.7);
    for (const [x, z] of props.cars) thing(x / 10, z / 10, 2.9);
    for (const q of streets.signals) for (const [x, z] of q?.[4] ?? []) thing(x / 10, z / 10, 0.8);
    // 車が曲がる交差点と、そこへ来る車線
    this.corners = new Grid(SIZE);
    const corners = streetcars.nodes.map(({ x, z, out }) => ({ x, z, out, into: [], paths: null }));
    for (const lane of streetcars.lanes) if (!lane.dead && lane.deck === null) corners[lane.to].into.push(lane);
    for (const c of corners) if (c.into.length) this.corners.add(c.x - 10, c.z - 10, c.x + 10, c.z + 10, c);
    this.posts = new Grid(100);
    for (let s = 0; s <= route.end + 60; s += 10) { const { x, z } = route.at(s); this.posts.add(x - 100, z - 100, x + 100, z + 100, { s, x, z }); }
    this.gaps = new Set(route.gaps.map(([index, side]) => `${index},${side}`));
    this.halls = layout.platforms.map(([, ...flat]) => ({ ring: flat })); // ほかの路線のホーム
  }

  /** 家を囲む塀が立ちうる線。敷地の決め方は yards.js と同じで、いちばん長い壁にそろえた長方形を pad だけ広げる。 */
  #fence(ring, pad) {
    let long = 0, ux = 1, uz = 0;
    for (let i = 0; i < ring.length; i += 2) {
      const k = (i + 2) % ring.length, dx = ring[k] - ring[i], dz = ring[k + 1] - ring[i + 1], l = Math.hypot(dx, dz);
      if (l > long) [long, ux, uz] = [l, dx / l, dz / l];
    }
    let a0 = 1e9, a1 = -1e9, c0 = 1e9, c1 = -1e9;
    for (let i = 0; i < ring.length; i += 2) {
      const a = ring[i] * ux + ring[i + 1] * uz, c = ring[i + 1] * ux - ring[i] * uz;
      a0 = Math.min(a0, a - pad); a1 = Math.max(a1, a + pad); c0 = Math.min(c0, c - pad); c1 = Math.max(c1, c + pad);
    }
    const corners = [[a0, c0], [a1, c0], [a1, c1], [a0, c1]].map(([a, c]) => [a * ux - c * uz, a * uz + c * ux]);
    corners.forEach((p, i) => { const q = corners[(i + 1) % 4]; this.fences.add(Math.min(p[0], q[0]) - 1, Math.min(p[1], q[1]) - 1, Math.max(p[0], q[0]) + 1, Math.max(p[1], q[1]) + 1, [p, q]); });
  }

  /** 塀が立ちうる線から r (m) 以内か。道路にかかる所には、塀は立たない。 */
  fenced(x, z, r) {
    return this.fences.at(x, z).some(([p, q]) => {
      if (apart(x, z, ...p, ...q) >= r) return false;
      const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.2);
      for (let k = 0; k <= n; k++) {
        const px = p[0] + ((q[0] - p[0]) * k) / n, pz = p[1] + ((q[1] - p[1]) * k) / n;
        if (Math.hypot(px - x, pz - z) < r + 0.05 && !this.land.onRoad(px, pz, 0.38)) return true;
      }
      return false;
    });
  }

  /** 南武線から見た位置。s は距離程、d は横位置。100 m より遠ければ null。 */
  beside(x, z) {
    let best = null, least = Infinity;
    for (const p of this.posts.at(x, z)) { const l = (p.x - x) ** 2 + (p.z - z) ** 2; if (l < least) { least = l; best = p; } }
    if (!best) return null;
    let { s } = best, d = 0;
    for (let i = 0; i < 2; i++) {
      const p = this.route.at(s), a = this.route.angle(s), dx = x - p.x, dz = z - p.z;
      d = dx * Math.cos(a) - dz * Math.sin(a);
      s += dx * Math.sin(a) + dz * Math.cos(a);
    }
    return { s, d };
  }

  /** 線路の敷地（高架ならその真下も）から pad (m) 以内か。 */
  onLine(x, z, pad) {
    if (this.clear.hit(x, z, ...ANY, Math.min(4, pad + 2.2)) || this.halls.some(({ ring }) => within(ring, x, z, pad))) return true;
    if (this.crossings.some((c) => Math.hypot(x - c.x - Math.cos(c.angle) * c.middle, z - c.z + Math.sin(c.angle) * c.middle) < c.half + 5 + pad)) return true;
    const p = this.beside(x, z);
    if (!p) return false;
    const { left, right } = this.lines.bounds(p.s), yard = this.lines.yard(p.s);
    if (p.d < Math.max(left, yard?.left ?? left) + pad && p.d > Math.min(right, (yard?.right ?? right) - 3.6) - pad) return true;
    const side = Math.sign(p.d), index = Math.floor(p.s / 50); // 自動生成の建物が並ぶ所は、毎回変わるので避ける
    return Math.abs(p.d) < 70 && [-1, 0, 1].some((k) => this.gaps.has(`${index + k},${side}`));
  }

  /** 高さが tall (m) を超える建物の中か、壁から pad (m) 以内か。 */
  indoors(x, z, pad, tall = 0) { return this.blocks.at(x, z).some(({ ring, height }) => height > tall && within(ring, x, z, pad)); }

  /** 1階のひさしから r (m) 以内か。家は玄関のある壁の中ほど、店や事務所は壁のどこにでも付くとみなす。 */
  porched(x, z, r) {
    return this.blocks.at(x, z).some(({ ring, porch }) => porch && ring.some((ax, i) => {
      if (i % 2) return false;
      const az = ring[i + 1], bx = ring[(i + 2) % ring.length], bz = ring[(i + 3) % ring.length];
      return apart(x, z, ax, az, bx, bz) < PORCH + r && (porch === "wall" || Math.hypot(x - (ax + bx) / 2, z - (az + bz) / 2) < 5.5);
    }));
  }

  /** 車道の端からの距離。車道の中では負。道が近くになければ 3。of を "swept" にすると、車の通る幅の端から測る。 */
  offRoad(x, z, of = "half") { return this.lanes.at(x, z).reduce((n, lane) => Math.min(n, apart(x, z, ...lane.a, ...lane.b) - lane[of]), 3); }

  /** 交差点で曲がる車の通り道から r (m) 以内か。 */
  turning(x, z, r) {
    const { streetcars } = this;
    return this.corners.at(x, z).some((c) => {
      c.paths ??= c.into.flatMap((lane) => c.out.map((id) => streetcars.lanes[id]).filter((next) => next !== lane.twin && !next.dead).map((next) => {
        const R = Math.min(7, lane.length * 0.45, next.length * 0.45);
        return Array.from({ length: 9 }, (_, i) => streetcars.arc(lane, next, R, i / 8));
      }));
      return c.paths.some((path) => path.some((p, i) => i && apart(x, z, ...path[i - 1], ...p) < r));
    });
  }

  crowded(x, z, r) { return this.things.at(x, z).some((t) => Math.hypot(t.x - x, t.z - z) < Math.min(t.r, t.r - 0.3 + r)); }

  /** 地面の (x, z) に立てるか。road は車道から、cars は車の通る幅から、wall は建物から、porch は1階のひさしから、fence は塀の線から、line は線路の敷地から離す距離 (m)。 */
  free(x, z, { road = -9, cars = 0, wall, porch, fence, line }) {
    return this.offRoad(x, z) >= road && this.offRoad(x, z, "swept") >= cars && !this.fenced(x, z, fence) && !this.crowded(x, z, 0.3) && !this.indoors(x, z, wall) && !(porch && this.porched(x, z, porch)) && !this.water.at(x, z) && !this.overpasses.over(x, z, 1.5) && !this.lots.has(x, z) && !this.turning(x, z, 1.35) && !this.onLine(x, z, line);
  }
}

/** 点が輪郭 [x, z, x, z, …] の中か、縁から pad (m) 以内か。 */
function within(ring, x, z, pad) {
  let inside = false;
  for (let i = 0, k = ring.length - 2; i < ring.length; k = i, i += 2) {
    const ax = ring[i], az = ring[i + 1], bx = ring[k], bz = ring[k + 1];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
    if (pad > 0 && apart(x, z, ax, az, bx, bz) < pad) return true;
  }
  return inside;
}
