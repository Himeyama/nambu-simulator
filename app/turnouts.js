// 分岐と、線路どうしの交差。線路の位置関係から、トングレール・レールのすき間（クロッシング）・ガードレールの形を求める。
// 横位置はどれも、自分の線路の中心から測る。g は、相手の線路の中心の横位置。
export const RAIL = 0.565; // 線路の中心から、レールの頭の中心まで (m)
const HEAD = 0.033; // レールの頭の幅の半分
const FLANGE = 0.06; // 車輪のつばが通るすき間
const THROW = 0.1; // 開いている側のトングレールと、外側のレールの間隔
const BLADE = 8; // トングレールの長さ
const GUARD = RAIL - HEAD * 2 - FLANGE; // ガードレールの中心の横位置
const CROSS = RAIL * 2; // 相手とこれだけ離れた所で、内側のレールどうしが交わる
export const REACH = 1.35; // 相手の線路がこれより近い所では、レールの形が変わる
const EASY = 1.3; // 分かれ始めの曲線が終わる所での、本線との間隔
export const FULL = [-1, 1].map((side) => [side * RAIL - HEAD, side * RAIL + HEAD]);
export const BROAD = RAIL + 0.184; // 新幹線と京急線の、線路の中心からレールまで (軌間 1.435 m)

/** 分かれ始めの曲線。本線との間隔 gap(x)（x は、線路の端から内側への距離）から、曲線が終わる位置 x と間隔・傾き・先端までの長さを決める。room は、端より先へ延ばせる長さ、least は傾きの下限。 */
export function lead(gap, room, reach = 90, least = 0.045) {
  for (let G = EASY; G > 0.25; G -= 0.1) {
    let x = 0;
    while (x < reach && Math.abs(gap(x) ?? 0) < G) x += 0.5;
    const near = gap(x), far = gap(x + 6);
    if (x >= reach || near === null || far === null) return null;
    const slope = Math.max(least, (Math.abs(far) - Math.abs(near)) / 6), length = (2 * Math.abs(near)) / slope;
    if (length - x <= room || G < 0.36) return { x, gap: near, length: Math.min(length, x + Math.max(0, room)) };
  }
  return null;
}

/** 区間 [lo, hi] から [a, b] を除いた残りの、広いほう。 */
function without([lo, hi], a, b) {
  if (b <= lo || a >= hi) return [lo, hi];
  return a - lo > hi - b ? [lo, a] : [b, hi];
}

/** レールの頭の、左右の端の横位置。レールの無い所なら null。side は 1 が左。near は、近くの線路 { g, x, branch }。x は分岐の先端からの距離（分岐の間柄でなければ null）、branch は自分が分かれる側か。rail は、線路の中心からレールまで。 */
export function head(side, near, rail = RAIL) {
  let span = [side * rail - HEAD, side * rail + HEAD];
  for (const { g, x, branch } of near) {
    const facing = x !== null;
    if (facing && side * g > 0) { // 相手のレールの内側を通る、先の細いトングレール
      const wide = Math.min(HEAD * 2, Math.abs(g) + (branch ? 0.01 : 0));
      if (wide < 0.012) return null;
      const inner = side * (rail - HEAD - (branch ? THROW * Math.max(0, 1 - x / BLADE) : 0)), outer = inner + side * wide;
      span = [Math.min(inner, outer), Math.max(inner, outer)];
    }
    for (const other of facing ? [-side] : [-side, side]) {
      const a = g + other * (rail - HEAD - FLANGE), b = g + other * (rail - HEAD);
      span = without(span, Math.min(a, b), Math.max(a, b));
    }
    if (span[1] - span[0] < 0.008) return null;
  }
  return span;
}

/** 自分の線路に付くガードレール [始まり, 終わり, 横位置を返す関数]。list は、相手の線路の近くを細かく区切った { at, g }。 */
export function guards(list) {
  const out = [];
  const add = (from, to, d, flareFrom, flareTo) => out.push([from, to, (at) => Math.sign(d) * (Math.abs(d) - 0.07 * Math.max(flareFrom ? 1 - (at - from) / 0.45 : 0, flareTo ? 1 - (to - at) / 0.45 : 0, 0))]);
  for (let i = 1; i < list.length; i++) {
    const p = list[i - 1], q = list[i], a = Math.abs(p.g), b = Math.abs(q.g);
    if ((a < CROSS) === (b < CROSS) || Math.sign(p.g) !== Math.sign(q.g)) continue;
    const side = Math.sign(q.g), way = b > a ? 1 : -1, at = p.at + ((CROSS - a) / (b - a)) * (q.at - p.at); // way は、線路が離れていく向き
    const slope = Math.max(0.03, Math.abs(b - a) / (q.at - p.at)), throat = at - (way * 0.126) / slope, tip = at + way * 1.8;
    add(Math.min(throat, tip), Math.max(throat, tip), side * GUARD, way < 0, way > 0); // 交点の先まで沿うウイングレール
    add(at - 1.8, at + 1.8, -side * GUARD, true, true); // 向かい側のガードレール
  }
  return out;
}

/** 南武線の線路と側線の分岐。位置は、距離程 s と横位置 d で表す。 */
export class Turnouts {
  constructor(lines) {
    this.lines = lines;
    const all = { s: [-Infinity, Infinity], low: null };
    this.tracks = [{ ...all, d: () => 0 }, { ...all, d: (s) => lines.downAt(s) }, ...lines.sidings.map((e) => ({ s: [e.s[0], e.s.at(-1)], low: e.low, e, d: (s) => lines.extraAt(e, s) }))];
    this.toes = []; // 分岐の先端 { s, way（分かれていく向き）, host, branch, side }
    this.spans = new Map(this.tracks.map((t) => [t, []])); // 線路ごとの、相手の線路に近い区間
    this.guards = new Map(this.tracks.map((t) => [t, []]));
    for (const t of this.tracks) if (t.e) for (const way of [1, -1]) {
      const s = way > 0 ? t.s[0] : t.s[1], d = t.d(s), host = this.tracks.find((o) => o !== t && o.s[0] <= s && o.s[1] >= s && Math.abs(o.d(s) - d) < 0.03 && this.level(t, o, s) && !this.toes.some((p) => p.host === t && p.branch === o));
      if (host) this.toes.push({ s, way, host, branch: t, side: Math.sign(t.d(s + way * 6) - host.d(s + way * 6)) });
    }
    this.tracks.forEach((a, i) => this.tracks.slice(i + 1).forEach((b) => this.#pair(a, b)));
  }

  /** 線路 a と b の高さが同じか。 */
  level(a, b, s) { return Math.abs(this.lines.deckAt(a, s, 1) - this.lines.deckAt(b, s, 1)) < 0.03; }

  #pair(a, b) {
    const from = Math.max(a.s[0], b.s[0]), to = Math.min(a.s[1], b.s[1]);
    if (!(to - from > 1) || !Number.isFinite(to - from)) return;
    let run = [];
    const close = () => {
      if (run.length > 1) {
        const span = { from: run[0].at, to: run.at(-1).at }, toe = this.toes.find((t) => ((t.host === a && t.branch === b) || (t.host === b && t.branch === a)) && Math.abs((t.way > 0 ? span.from : span.to) - t.s) < 1.5) ?? null;
        this.spans.get(a).push({ ...span, other: b, toe });
        this.spans.get(b).push({ ...span, other: a, toe });
        this.guards.get(a).push(...guards(run));
        this.guards.get(b).push(...guards(run.map(({ at, g }) => ({ at, g: -g }))));
      }
      run = [];
    };
    for (let i = 0, n = Math.ceil((to - from) / 0.5); i <= n; i++) {
      const s = Math.min(to, from + i * 0.5), g = b.d(s) - a.d(s);
      if (Math.abs(g) < REACH && this.level(a, b, s)) run.push({ at: s, g });
      else close();
    }
    close();
  }

  /** 線路 t の、距離程 s でのレールの頭の端。 */
  head(t, side, s) {
    const own = t.d(s);
    return head(side, this.spans.get(t).filter((p) => s >= p.from - 1e-6 && s <= p.to + 1e-6).map(({ other, toe }) => ({ g: other.d(s) - own, x: toe && Math.abs(s - toe.s), branch: toe?.branch === t })));
  }

  /** from〜to を、レールの形が変わる区間と、変わらない区間に分ける。 */
  cut(t, from, to) {
    const marks = this.spans.get(t).map((p) => [Math.max(from, p.from), Math.min(to, p.to)]).filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0]), out = [];
    let at = from;
    for (const [a, b] of marks) {
      if (a > at) out.push([at, a, false]);
      if (b > Math.max(at, a)) out.push([Math.max(at, a), b, true]);
      at = Math.max(at, b);
    }
    if (to > at) out.push([at, to, false]);
    return out;
  }

  /** 距離程 s の枕木 [左端, 右端, 分岐か, 坂の線だけか]。近い線路どうしは、1本の長い枕木にまとめる。 */
  sleepers(s) {
    const LONG = 1.05, list = this.tracks.filter((t) => s >= t.s[0] && s <= t.s[1]).map((t) => ({ t, d: t.d(s) })).sort((a, b) => a.d - b.d), groups = [];
    for (const p of list) {
      const own = groups.find((q) => p.d - q.at(-1).d < LONG * 2 + 0.25 && this.level(p.t, q.at(-1).t, s));
      if (own) own.push(p);
      else groups.push([p]);
    }
    return groups.map((q) => [q.at(-1).d + LONG, q[0].d - LONG, q.length > 1, q.every((p) => p.t.low)]);
  }
}

/** 南武線のほかの路線の分岐。線路は [x, y, z, x, y, z, …] の折れ線で、位置は、線路の始まりからの長さ t で表す。 */
export class Junctions {
  constructor(tracks) {
    this.tracks = tracks.map((flat) => this.#measure(Array.from({ length: flat.length / 3 }, (_, i) => flat.slice(i * 3, i * 3 + 3))));
    this.toes = [];
    this.#join();
    this.#index();
    this.#single();
    this.#index();
    this.tracks.forEach((t, i) => { for (const end of [0, 1]) this.#attach(i, end); });
    this.#even();
    this.#level();
    this.#index();
  }

  #measure(pts) {
    const t = [0];
    for (let i = 1; i < pts.length; i++) t.push(t[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]));
    return { pts, t, length: pts.length ? t.at(-1) : -1 }; // 空の線路の長さは -1
  }
  /** 近くの線路を探すための索引を作る。 */
  #index() {
    this.cells = new Map();
    this.keys = [];
    for (const n of this.tracks.keys()) this.#file(n);
  }
  /** 線路 n の形を変えたら、その分だけ索引を作り直す。 */
  #file(n) {
    for (const key of this.keys[n] ?? []) this.cells.set(key, this.cells.get(key).filter(([m]) => m !== n));
    const { pts } = this.tracks[n], keys = (this.keys[n] = new Set());
    for (let i = 1; i < pts.length; i++) {
      const [p, q] = [pts[i - 1], pts[i]], parts = Math.ceil(Math.hypot(q[0] - p[0], q[2] - p[2]) / 4) || 1, seen = new Set();
      for (let k = 0; k <= parts; k++) for (const dx of [-2, 2]) for (const dz of [-2, 2]) seen.add(`${Math.floor((p[0] + ((q[0] - p[0]) * k) / parts + dx) / 8)},${Math.floor((p[2] + ((q[2] - p[2]) * k) / parts + dz) / 8)}`);
      for (const key of seen) { if (!this.cells.has(key)) this.cells.set(key, []); this.cells.get(key).push([n, i]); keys.add(key); }
    }
  }

  /** 区切られた線路を、まっすぐ続くものどうしでつなぐ。まとめられた側の番号には、空の線路を残す。 */
  #join() {
    const { tracks } = this, pairs = [], used = new Set();
    /** 線路 n の端の点と、外へ出る向き。 */
    const tip = (n, end) => {
      const list = end ? tracks[n].pts.toReversed() : tracks[n].pts, p = list[0], q = list.find((v) => Math.hypot(v[0] - p[0], v[2] - p[2]) > 2) ?? list.at(-1), l = Math.hypot(p[0] - q[0], p[2] - q[2]) || 1;
      return { p, u: [(p[0] - q[0]) / l, (p[2] - q[2]) / l] };
    };
    const tips = tracks.flatMap((_, n) => [0, 1].map((end) => ({ n, end, ...tip(n, end) })));
    tips.forEach((a, i) => tips.slice(i + 1).forEach((b) => {
      if (a.n === b.n || Math.hypot(a.p[0] - b.p[0], a.p[2] - b.p[2]) > 0.3 || Math.abs(a.p[1] - b.p[1]) > 0.5) return;
      const straight = -(a.u[0] * b.u[0] + a.u[1] * b.u[1]);
      if (straight > 0.985) pairs.push({ a, b, straight });
    }));
    const links = new Map(), key = (t) => `${t.n} ${t.end}`;
    for (const { a, b } of pairs.sort((p, q) => q.straight - p.straight)) if (!links.has(key(a)) && !links.has(key(b))) { links.set(key(a), b); links.set(key(b), a); }
    for (const first of tracks.keys()) for (const start of [0, 1]) {
      if (used.has(first) || links.has(`${first} ${start}`) || !links.has(`${first} ${1 - start}`)) continue;
      const pts = [], chain = [];
      for (let n = first, from = start; ;) {
        const list = from ? tracks[n].pts.toReversed() : tracks[n].pts;
        pts.push(...(pts.length ? list.slice(1) : list));
        used.add(n);
        chain.push(n);
        const next = links.get(`${n} ${1 - from}`);
        if (!next || used.has(next.n)) break;
        [n, from] = [next.n, next.end];
      }
      const keep = Math.min(...chain); // 長い線路の番号ではなく、いつも同じ番号に残す
      for (const n of chain) tracks[n] = this.#measure(n === keep ? pts : []);
    }
  }
  /** 同じ線路が二重に入っている区間を、片方から除く。残した端は、もう片方に付く分岐になる。 */
  #single() {
    const SAME = 0.6, LONG = 30, size = this.tracks.length;
    for (let n = 0; n < size; n++) {
      const track = this.tracks[n], cuts = [];
      let run = null;
      for (let t = 0; track.pts.length > 1 && t <= track.length; t += 2) {
        const { p, u } = this.at(n, t), twin = this.near(n, p, u, SAME, 2.5).find((q) => { const o = this.at(q.n, q.t); return Math.abs(o.u[0] * u[0] + o.u[1] * u[1]) > 0.998 && (this.tracks[q.n].length > track.length || (this.tracks[q.n].length === track.length && q.n > n)); });
        if (twin) { run ??= { from: t }; run.to = t; }
        if (run && (!twin || t + 2 > track.length)) { if (run.to - run.from > LONG) cuts.push([run.from < 6 ? 0 : run.from, run.to > track.length - 6 ? track.length : run.to]); run = null; }
      }
      if (!cuts.length) continue;
      const pieces = [];
      let at = 0;
      for (const [from, to] of [...cuts, [track.length, track.length]]) { if (from - at > 10) pieces.push([at, from]); at = to; }
      const made = pieces.map(([from, to]) => this.#measure([this.at(n, from).p, ...track.pts.filter((_, i) => track.t[i] > from + 0.05 && track.t[i] < to - 0.05), this.at(n, to).p]));
      this.tracks[n] = made.shift() ?? this.#measure([]);
      this.#file(n);
      for (const t of made) this.#file(this.tracks.push(t) - 1);
    }
  }

  /** 渡り線が交わる所（両渡り）の、並んだ2本の線路の高さを、中ほどの高さにそろえる。前後 EASE (m) で元の高さへ戻す。 */
  #even() {
    const EASE = 80, spans = new Map();
    for (const [n, track] of this.tracks.entries()) {
      const ends = this.toes.filter((q) => q.branch === n);
      if (ends.length !== 2 || track.length > 200 || ends[0].host === ends[1].host) continue;
      const key = ends.map((q) => q.host).sort((a, b) => a - b).join(" ");
      if (!spans.has(key)) spans.set(key, []);
      spans.get(key).push(...ends.map((q) => [q.host, q.t]));
    }
    this.shifts = []; // 高さを変える線路 { n, from, to, list }。list は、5 m ごとの変える量
    for (const [key, marks] of spans) if (marks.length === 4) {
      const pair = key.split(" ").map(Number);
      for (const n of pair) {
        const ts = marks.filter(([m]) => m === n).map(([, t]) => t), [low, high] = [Math.min(...ts), Math.max(...ts)], from = Math.max(0, low - EASE), to = Math.min(this.tracks[n].length, high + EASE);
        const list = Array.from({ length: Math.ceil((to - from) / 5) + 1 }, (_, i) => {
          const t = Math.min(to, from + i * 5), { p, u } = this.at(n, t), other = this.near(n, p, u, 6, 3).find((q) => pair.includes(q.n)), k = Math.min(1, Math.max(0, 1 - Math.max(low - t, t - high) / EASE));
          return other ? ((this.at(other.n, other.t).p[1] - p[1]) / 2) * k * k * (3 - 2 * k) : 0;
        });
        this.shifts.push({ n, from, to, list });
      }
    }
    for (const key of spans.keys()) { // 長い線路に渡り線でつながる短い側線は、全体を長いほうの高さに合わせる
      const [n, long] = key.split(" ").map(Number).sort((a, b) => this.tracks[a].length - this.tracks[b].length), { length } = this.tracks[n];
      if (length > 400 || this.tracks[long].length < 1000 || this.shifts.some((s) => s.n === n)) continue;
      let last = 0;
      const list = Array.from({ length: Math.ceil(length / 5) + 1 }, (_, i) => {
        const { p, u } = this.at(n, Math.min(length, i * 5)), other = this.near(n, p, u, 6, 4).find((q) => q.n === long);
        return (last = other ? this.at(long, other.t).p[1] - p[1] : last);
      });
      this.shifts.push({ n, from: 0, to: length, list });
    }
    for (const { n, from, to } of this.shifts) {
      const { t } = this.tracks[n], marks = [...t, ...Array.from({ length: Math.ceil((to - from) / 5) + 1 }, (_, i) => Math.min(to, from + i * 5)).filter((v) => !t.some((w) => Math.abs(w - v) < 0.3))].sort((a, b) => a - b); // もとの点は、曲線の形なので残す
      this.tracks[n] = this.#measure(marks.map((v) => { const { p } = this.at(n, v); return [p[0], p[1] + this.#shift(n, v), p[2]]; }));
    }
  }
  #shift(n, t) {
    const s = this.shifts.find((q) => q.n === n && t >= q.from && t <= q.to), k = s && (t - s.from) / 5, i = Math.floor(k);
    return s ? s.list[i] + ((s.list[i + 1] ?? s.list[i]) - s.list[i]) * (k - i) : 0;
  }
  /** 高さをそろえた線路の上の点 p なら、変えた量を返す。reach は、線路の中心から離れてよい距離。 */
  shift(p, reach = 1) {
    return this.shifts.length ? this.#shift(...(([q]) => (q ? [q.n, q.t] : [-1, 0]))(this.near(-1, p, [0, 1], reach, 2).filter((q) => this.shifts.some((s) => s.n === q.n)).sort((a, b) => a.far - b.far))) : 0;
  }

  /** 2本の線路をつなぐ渡り線の高さを、両側の線路に合わせる。ずれていると、渡り線の床が、隣の線路や、交わる渡り線を覆ってしまう。 */
  #level() {
    const SHORT = 200;
    for (const [n, track] of this.tracks.entries()) {
      const [first, last] = [0, 1].map((end) => this.toes.find((q) => q.branch === n && q.end === end));
      if (!first || !last || track.length > SHORT) continue;
      const high = (toe, x) => this.at(toe.host, Math.min(this.tracks[toe.host].length, Math.max(0, toe.t + toe.way * x))).p[1], steps = Math.ceil(track.length / 2);
      this.tracks[n] = this.#measure(Array.from({ length: steps + 1 }, (_, i) => {
        const k = i / steps, s = track.length * k, [x, , z] = this.at(n, s).p;
        return [x, high(first, s) + (high(last, track.length - s) - high(first, s)) * k * k * (3 - 2 * k), z];
      }));
    }
  }

  /** 線路 n の、始まりから t の点と向き。 */
  at(n, t) {
    const track = this.tracks[n];
    let a = 0, b = track.t.length - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (track.t[m] <= t) a = m; else b = m; }
    const [p, q] = [track.pts[a], track.pts[b]], l = track.t[b] - track.t[a] || 1, k = (t - track.t[a]) / l;
    return { p: p.map((v, i) => v + (q[i] - v) * k), u: [(q[0] - p[0]) / l, (q[2] - p[2]) / l] };
  }

  /** 点 p の近くを通る、線路 n 以外の線路 { n, t, g }。g は、向き u から見て左が正。 */
  near(n, p, u, reach = REACH, rise = 0.5) {
    const best = new Map();
    for (const [m, i] of this.cells.get(`${Math.floor(p[0] / 8)},${Math.floor(p[2] / 8)}`) ?? []) {
      if (m === n) continue;
      const track = this.tracks[m], [a, b] = [track.pts[i - 1], track.pts[i]], dx = b[0] - a[0], dz = b[2] - a[2], l = dx * dx + dz * dz;
      if (l < 1e-6) continue;
      const k = ((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / l, c = Math.min(1, Math.max(0, k)), x = a[0] + dx * c - p[0], z = a[2] + dz * c - p[2], far = Math.hypot(x, z);
      if ((i === 1 && k < -1e-3) || (i === track.pts.length - 1 && k > 1.001) || far > reach || Math.abs(a[1] + (b[1] - a[1]) * c - p[1]) > rise) continue;
      if (!best.has(m) || far < best.get(m).far) best.set(m, { n: m, t: track.t[i - 1] + (track.t[i] - track.t[i - 1]) * c, g: x * u[1] - z * u[0], far });
    }
    return [...best.values()];
  }

  /** 線路 n の端が、ほかの線路の途中に付いていれば、接するように延ばす。 */
  #attach(n, end) {
    const track = this.tracks[n], inner = (x) => (end ? track.length - x : x);
    if (track.length < 12) return;
    const start = this.at(n, inner(0)), host = this.near(n, start.p, start.u, 1).filter(({ n: m, t }) => t > 3 && t < this.tracks[m].length - 3 && !this.toes.some((q) => q.host === n && q.branch === m)).sort((a, b) => a.far - b.far)[0];
    if (!host) return;
    /** 端から x だけ内側の点の、相手の線路での位置と間隔。 */
    const place = (x) => {
      if (x > track.length) return null;
      const { p } = this.at(n, inner(x)), around = Array.from({ length: 60 }, (_, i) => host.t + (i / 59 - 0.5) * 2 * (x + 3)).filter((t) => t >= 0 && t <= this.tracks[host.n].length);
      let t = around.reduce((b, v) => { const q = this.at(host.n, v).p, d = Math.hypot(q[0] - p[0], q[2] - p[2]); return d < b[1] ? [v, d] : b; }, [0, Infinity])[0], g = 0;
      for (let i = 0; i < 3; i++) { const { p: q, u } = this.at(host.n, t), dx = p[0] - q[0], dz = p[2] - q[2]; t += dx * u[0] + dz * u[1]; g = dx * u[1] - dz * u[0]; }
      return { t, g };
    };
    const inside = place(Math.min(12, track.length)), out = Math.sign(host.t - inside.t), room = out > 0 ? this.tracks[host.n].length - host.t : host.t;
    const gap = (x) => place(x)?.g ?? null, curve = lead(gap, Math.min(40, room - 1), Math.min(90, track.length - 7)) ?? (track.length > 250 ? lead(gap, 0, 200, 0.02) : null); // ごく浅い角度で寄る線路は、長くとる
    if (!curve || !out) return;
    const from = place(curve.x), toe = from.t + out * curve.length, bend = [], steps = Math.ceil(curve.length);
    for (let i = 0; i <= steps; i++) {
      const k = i / steps, { p, u } = this.at(host.n, toe + (from.t - toe) * k), g = from.g * k * k;
      bend.push([p[0] + u[1] * g, p[1], p[2] - u[0] * g]);
    }
    const rest = track.pts.filter((_, i) => (end ? track.length - track.t[i] : track.t[i]) > curve.x + 1);
    this.tracks[n] = this.#measure(end ? [...rest, ...bend.toReversed()] : [...bend, ...rest]);
    this.#file(n);
    for (const q of this.toes) if (q.host === n && !end) q.t += this.tracks[n].length - track.length; // 始まりの側を延ばすと、そこから数えた位置もずれる
    this.toes.push({ host: host.n, branch: n, t: toe, end, way: -out, side: Math.sign(from.g) });
  }

  /** 線路 n の点を並べ、点ごとのレールの頭の端と、ガードレールを返す。ほかの線路に近い所は 0.5 m ごと、ほかは 24 m ごとに区切る。 */
  lay(n, rail = RAIL) {
    const track = this.tracks[n], marks = new Set(track.t);
    if (track.pts.length < 2) return { points: [], guards: [] };
    const close = (t) => { const { p, u } = this.at(n, t); return this.near(n, p, u, 1.8).length > 0; };
    for (let i = 1; i < track.t.length; i++) { const l = track.t[i] - track.t[i - 1], k = Math.ceil(l / 24); for (let j = 1; j < k; j++) marks.add(track.t[i - 1] + (l * j) / k); }
    for (let t = 0; t < track.length; t += 2) if (close(t)) for (let k = -4; k <= 4; k++) if (t + k * 0.5 > 0 && t + k * 0.5 < track.length) marks.add(t + k * 0.5);
    const ts = [...marks].sort((a, b) => a - b).filter((t, i, list) => !i || t - list[i - 1] > 0.05), runs = new Map(), points = [];
    for (const t of ts) {
      const { p, u } = this.at(n, t), near = this.near(n, p, u).map((q) => {
        const toe = this.toes.find((v) => (v.host === n && v.branch === q.n) || (v.host === q.n && v.branch === n)), x = !toe ? null : toe.branch === n ? (toe.end ? track.length - t : t) : Math.abs(t - toe.t);
        if (!runs.has(q.n)) runs.set(q.n, []);
        runs.get(q.n).push({ at: t, g: q.g });
        return { g: q.g, x: x !== null && x < 80 ? x : null, branch: toe?.branch === n };
      });
      points.push({ t, p, heads: near.length ? [-1, 1].map((side) => head(side, near, rail)) : rail === RAIL ? FULL : FULL.map((span, i) => span.map((v) => v + (i * 2 - 1) * (rail - RAIL))) });
    }
    const rails = [...runs.values()].flatMap((list) => {
      const parts = [[]];
      for (const v of list) { if (parts.at(-1).length && v.at - parts.at(-1).at(-1).at > 1.5) parts.push([]); parts.at(-1).push(v); }
      return parts.flatMap(guards);
    }).filter(([a, b]) => a > 0 && b < track.length);
    return { points, guards: rails };
  }
}
