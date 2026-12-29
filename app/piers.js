// 高架の柱の並び。線路や道に沿って一定の間隔で置き、並んで走るものどうしは、同じ列にそろえる。長さの単位は m。
const CELL = 40, SAME = 0.96; // 近くの列を探す升の大きさ、向きが同じとみなす内積

/** 線ごとに柱の列を決める。span は列の間隔、beside は、隣の列にそろえる横の距離、level は、同じ高架とみなす高さの差。 */
export class Rows {
  constructor(span, beside, level = 3) { Object.assign(this, { span, beside, level, cells: new Map() }); }

  #near(x, z) {
    const a = Math.floor(x / CELL), c = Math.floor(z / CELL), list = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) list.push(...(this.cells.get(`${a + i},${c + j}`) ?? []));
    return list;
  }

  /** pts は [x, y, z] の列。戻り値は、列ごとの { at: [x, y, z], u: 進む向き [x, z], i: 前の点の番号, t: 始まりからの長さ }。 */
  along(pts) {
    const { span, beside, level } = this, legs = [], others = [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      const [p, q] = [pts[i - 1], pts[i]], l = Math.hypot(q[0] - p[0], q[2] - p[2]);
      if (l < 1e-6) continue;
      legs.push({ i: i - 1, p, q, l, t: total, u: [(q[0] - p[0]) / l, (q[2] - p[2]) / l] });
      total += l;
    }
    if (!legs.length) return [];
    for (const { p, q, l, t, u } of legs) for (const r of this.#near((p[0] + q[0]) / 2, (p[2] + q[2]) / 2)) {
      const dx = r.at[0] - p[0], dz = r.at[2] - p[2], k = dx * u[0] + dz * u[1];
      if (k < (t ? 0 : -span) || k >= l + (t + l > total - 1e-6 ? span : 0)) continue; // 端では、その先の列も見て、つながる線と間隔を合わせる
      const side = Math.abs(dx * u[1] - dz * u[0]), past = k < 0 || k > l;
      if (side < (past ? 1.5 : beside) && Math.abs(r.at[1] - p[1]) < level && Math.abs(r.u[0] * u[0] + r.u[1] * u[1]) > SAME) others.push(t + k);
    }
    others.sort((a, b) => a - b);
    const rows = [], first = others.find((t) => t > -span);
    let t = first === undefined ? Math.min(span, total) / 2 : first - Math.floor((first - 1e-6) / span) * span;
    for (let n = 0; t < total && n < 1e5; n++) {
      if (t >= 0) {
        const { i, p, q, l, u, t: from } = legs.findLast((leg) => leg.t <= t), k = (t - from) / l;
        rows.push({ at: p.map((v, c) => v + (q[c] - v) * k), u, i, t });
      }
      let next = t + span;
      for (const o of others) if (o > t + span * 0.6 && o < t + span * 1.4 && (next === t + span || Math.abs(o - t - span) < Math.abs(next - t - span))) next = o;
      t = next;
    }
    for (const r of rows) {
      const key = `${Math.floor(r.at[0] / CELL)},${Math.floor(r.at[2] / CELL)}`;
      if (!this.cells.has(key)) this.cells.set(key, []);
      this.cells.get(key).push(r);
    }
    return rows;
  }
}

/** 向き u にそろえた角材。across は横の幅、deep は u に沿う幅、d は中心からの横のずれ。 */
export function block(b, [x, , z], u, d, across, deep, y0, y1, tint) {
  const at = (s, k, y) => [x + u[1] * (d + (s * across) / 2) + (u[0] * k * deep) / 2, y, z - u[0] * (d + (s * across) / 2) + (u[1] * k * deep) / 2];
  const quad = (p, q, r, s, n) => b.face("plain", [p, q, r, p, r, s], n, null, tint);
  for (const s of [1, -1]) {
    quad(at(s, s, y0), at(s, -s, y0), at(s, -s, y1), at(s, s, y1), [s * u[1], 0, -s * u[0]]);
    quad(at(-s, s, y0), at(s, s, y0), at(s, s, y1), at(-s, s, y1), [s * u[0], 0, s * u[1]]);
  }
  quad(at(1, 1, y0), at(-1, 1, y0), at(-1, -1, y0), at(1, -1, y0), [0, -1, 0]);
}
