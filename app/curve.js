// 折れ線の線路を、点の上を通る滑らかな曲線にする。点は [x, y, z]。
const REACH = 50, RATIO = 2; // 長い直線の途中から曲がり始める所の、点からの距離の上限 (m) と、隣の区間の長さとの比
const CORNER = 0.44; // これより急に折れる所 (rad) は、角のまま残す

const flat = (p, q) => Math.hypot(q[0] - p[0], q[2] - p[2]);
const turn = (u, v) => Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]);
const spin = ([x, z], a) => [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)];
/** 両端の値 a, b と傾き m, n（区間の長さを掛けたもの）から、k の所の値を求める。 */
export const hermite = (a, b, m, n, k) => { const c = k * k, d = c * k; return a * (2 * d - 3 * c + 1) + m * (d - 2 * c + k) + b * (3 * c - 2 * d) + n * (d - c); };

/**
 * 点の並び points を曲線にし、1区間が long (m) より短く、曲がりが bend (rad) より小さくなるように区切った点を返す。
 * before と after は、端で続く別の線路の、隣の点。つなぎ目でも向きがそろう。返す点の4・5番目の値は、もとの折れ線の上で当たる点の x と z。
 */
export function curve(points, { long, bend, before = null, after = null }) {
  const pts = points.filter((p, i) => !i || flat(points[i - 1], p) > 0.05);
  if (pts.length < 2) return points.map((p) => [...p, p[0], p[2]]);
  const all = [...(before ? [before] : []), ...pts, ...(after ? [after] : [])], first = before ? 1 : 0;
  const parts = all.slice(1).map((q, i) => { const p = all[i], l = flat(p, q) || 1e-6; return { l, u: [(q[0] - p[0]) / l, (q[2] - p[2]) / l], slope: (q[1] - p[1]) / l }; });
  // 点ごとの、手前側と先の側の向き。3点を通る円の接線をもとにし、長い直線は点の近くだけを曲げる
  const joints = all.map((_, i) => {
    const a = parts[i - 1], b = parts[i];
    if (!a || !b) { const v = a ?? b; return { into: v.u, out: v.u, slope: v.slope, back: 0, ahead: 0 }; }
    const back = Math.min(a.l, b.l * RATIO, REACH), ahead = Math.min(b.l, a.l * RATIO, REACH), angle = turn(a.u, b.u), slope = (a.slope * ahead + b.slope * back) / (back + ahead);
    if (Math.abs(angle) > CORNER) return { into: a.u, out: b.u, slope, back: 0, ahead: 0 };
    const u = spin(a.u, (angle * back) / (back + ahead));
    return { into: u, out: u, slope, back, ahead };
  });
  const out = [];
  for (let i = first; i < first + pts.length - 1; i++) {
    const { l, u, slope } = parts[i], p = all[i], q = all[i + 1], a = joints[i], b = joints[i + 1], on = (d) => [p[0] + u[0] * d, p[1] + slope * d, p[2] + u[1] * d];
    const knots = [{ d: 0, p, u: a.out, s: a.slope }];
    if (a.ahead + b.back < l - 1) { // 間は、まっすぐのまま
      if (a.ahead > 0.5) knots.push({ d: a.ahead, p: on(a.ahead), u, s: slope });
      if (b.back > 0.5) knots.push({ d: l - b.back, p: on(l - b.back), u, s: slope });
    }
    knots.push({ d: l, p: q, u: b.into, s: b.slope });
    for (let j = 1; j < knots.length; j++) {
      const v = knots[j - 1], w = knots[j], h = w.d - v.d, n = Math.max(1, Math.ceil(h / long), Math.min(Math.ceil(h), Math.ceil((Math.abs(turn(v.u, u)) + Math.abs(turn(u, w.u))) / bend)));
      for (let k = 0; k < n; k++) {
        const t = k / n, c = on(v.d + h * t);
        out.push([hermite(v.p[0], w.p[0], v.u[0] * h, w.u[0] * h, t), hermite(v.p[1], w.p[1], v.s * h, w.s * h, t), hermite(v.p[2], w.p[2], v.u[1] * h, w.u[1] * h, t), c[0], c[2]]);
      }
    }
  }
  const end = pts.at(-1);
  out.push([...end, end[0], end[2]]);
  return out;
}

/** 線路 lines（点の並びの並び）の両端に、まっすぐ続く別の線路の隣の点を探す。[手前, 先] の並びを返す。 */
export function neighbors(lines) {
  const tips = lines.flatMap((pts, n) => (pts.length < 2 ? [] : [0, 1].map((end) => {
    const list = end ? pts.toReversed() : pts, p = list[0], q = list.find((v) => flat(p, v) > 0.5) ?? list.at(-1), l = flat(p, q) || 1;
    return { n, end, p, q, u: [(p[0] - q[0]) / l, (p[2] - q[2]) / l] };
  }))), out = lines.map(() => [null, null]), pairs = [], used = new Set();
  tips.forEach((a, i) => tips.slice(i + 1).forEach((b) => {
    if (a.n === b.n || flat(a.p, b.p) > 0.3 || Math.abs(a.p[1] - b.p[1]) > 0.5) return;
    const straight = -(a.u[0] * b.u[0] + a.u[1] * b.u[1]);
    if (straight > 0.985) pairs.push({ a, b, straight });
  }));
  for (const { a, b } of pairs.sort((p, q) => q.straight - p.straight)) if (!used.has(a) && !used.has(b)) { used.add(a).add(b); out[a.n][a.end] = b.q; out[b.n][b.end] = a.q; }
  return out;
}

/** 線路を曲線にして動いた分だけ、近くの物を動かす関数を返す。curves は curve が返した点の並びの並び。 */
export function follower(curves) {
  const SIZE = 10, NEAR = 7, cells = new Map(), key = (x, z) => `${Math.floor(x / SIZE)},${Math.floor(z / SIZE)}`;
  for (const pts of curves) for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i], n = Math.ceil(Math.hypot(q[3] - p[3], q[4] - p[4]) / 3) || 1;
    for (let k = 0; k < n; k++) {
      const [x, , z, ox, oz] = p.map((v, j) => v + ((q[j] - v) * k) / n), at = key(ox, oz);
      if (!cells.has(at)) cells.set(at, []);
      cells.get(at).push([ox, oz, x - ox, z - oz]);
    }
  }
  return (x, z) => {
    let best = null, far = NEAR;
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) for (const c of cells.get(key(x + i * SIZE, z + k * SIZE)) ?? []) { const d = Math.hypot(c[0] - x, c[1] - z); if (d < far) { far = d; best = c; } }
    return best ? [x + best[2], z + best[3]] : [x, z];
  };
}
