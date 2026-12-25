// 建築限界。車両の通る所に柱・壁・建物などを置かないよう、すべての線路の位置を覚えておいて調べる。
const CELL = 4; // 探す区画の大きさ (m)。これより遠い線路は見つけない
const BOTTOM = 0.3, TOP = 4.3; // 空けておく高さの範囲（レール面から）

/** 線路 route の、距離程 s・横位置 d の点。 */
export function beside(route, s, d) {
  const { x, z, h } = route.at(s), a = route.angle(s);
  return { x: x + Math.cos(a) * d, z: z - Math.sin(a) * d, h };
}

export class Clearance {
  /** tracks は、ほかの路線の [x, y, z, x, y, z, …]。 */
  constructor(route, lines, tracks) {
    this.cells = new Map();
    this.route = route;
    for (const t of tracks) {
      for (let i = 3; i < t.length; i += 3) {
        const [ax, ay, az, bx, by, bz] = t.slice(i - 3, i + 3), l = Math.hypot(bx - ax, bz - az);
        for (let d = 0; d < l; d++) this.#add(ax + ((bx - ax) * d) / l, ay + ((by - ay) * d) / l, az + ((bz - az) * d) / l, (bx - ax) / l, (bz - az) / l);
      }
    }
    // ホームや、低い高架橋の下に入り込む側線は、その区間だけ敷かない
    lines.settle((s, d) => {
      const { x, z, h } = this.at(s, d);
      return this.#find(x, z).some((p) => p.y - h > 1 && p.y - h < 1.6 + TOP && Math.hypot(p.x - x, p.z - z) < 3.6);
    });
    for (let s = 0; s <= route.end; s++) {
      const a = route.angle(s);
      const { deck } = route.at(s);
      for (const [d, y] of [[0, deck], [lines.downAt(s), deck], ...lines.sidings.map((e) => [lines.extraAt(e, s), lines.deckAt(e, s, deck)])]) {
        if (d === null) continue;
        const { x, z, h } = this.at(s, d);
        this.#add(x, h - deck + y, z, Math.sin(a), Math.cos(a));
      }
    }
  }

  /** 距離程 s・横位置 d の点。 */
  at(s, d) { return beside(this.route, s, d); }

  #add(x, y, z, ux, uz) {
    const p = { x, y, z, ux, uz };
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) {
      const key = `${Math.floor(x / CELL) + i},${Math.floor(z / CELL) + k}`;
      if (!this.cells.has(key)) this.cells.set(key, []);
      this.cells.get(key).push(p);
    }
  }
  #find(x, z) { return this.cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []; }

  /** 高さ low〜high の物を (x, z) に置くと、半径 radius (m) 以内を通る車両に当たるか。 */
  hit(x, z, low, high, radius) {
    return this.#find(x, z).some((p) => p.y + BOTTOM < high && p.y + TOP > low && Math.hypot(p.x - x, p.z - z) < radius);
  }

  /** (x, z) が線路の中心から gap (m) 以内なら、そこまで横へ離した点を返す。 */
  push(x, z, low, high, gap) {
    let best = null;
    for (const p of this.#find(x, z)) {
      if (p.y + BOTTOM >= high || p.y + TOP <= low) continue;
      const dx = x - p.x, dz = z - p.z, side = dx * p.uz - dz * p.ux;
      if (Math.abs(dx * p.ux + dz * p.uz) <= 0.6 && Math.abs(side) < gap && (!best || Math.abs(side) < Math.abs(best.side))) best = { side, p };
    }
    if (!best) return [x, z];
    const move = (best.side < 0 ? -gap : gap) - best.side;
    return [x + best.p.uz * move, z - best.p.ux * move];
  }
}
