// 上り線（横位置 0）に対する、下り線・側線の横位置。左が正。5 m ごとの値を補間する。
import { hermite } from "./curve.js?v=90";
import { STATIONS } from "./stations-data.js?v=90";
import { JR } from "./stock.js?v=90";
import { lead, REACH } from "./turnouts.js?v=90";

export const SPREAD = 2.95; // 端の線路の中心から、架線柱や柵まで

export class Lines {
  /** stations は [{ name, middle, at }]。ほかの路線の駅は、寸法 spec を持つ。cars は停まる電車の両数、stock は1両の寸法 (stock.js)。 */
  constructor(data, stations, cars = 6, stock = JR) {
    Object.assign(this, data, { cars, stock });
    this.stations = stations.map((t, i) => ({ ...t, i, ...(t.spec ?? STATIONS[t.name]) }));
    this.extras = this.#tidy(data.extras);
    this.sidings = this.extras; // 実際に敷く側線。settle で整える
  }

  at(list, s) {
    const k = Math.max(0, Math.min(list.length - 1.001, s / 5)), i = Math.floor(k);
    return list[i] + (list[i + 1] - list[i]) * (k - i);
  }
  downAt(s) {
    const { down } = this, k = Math.max(0, Math.min(down.length - 1.001, s / 5)), i = Math.floor(k), [a, b] = [down[i], down[i + 1]];
    return hermite(a, b, (b - (down[i - 1] ?? 2 * a - b)) / 2, ((down[i + 2] ?? 2 * b - a) - a) / 2, k - i);
  }
  /** 下り線のレールの高さの、上り線との差。 */
  riseAt(s) { return this.rise ? this.at(this.rise, s) : 0; }

  /** 側線 e の横位置。区間の外なら null。 */
  extraAt(e, s) {
    if (s < e.s[0] || s > e.s.at(-1)) return null;
    let i = 0, end = e.s.length - 1;
    while (end - i > 1) { const m = (i + end) >> 1; if (e.s[m] <= s) i = m; else end = m; }
    const l = e.s[i + 1] - e.s[i], slope = (n) => (e.d[n + 1] - e.d[n]) / (e.s[n + 1] - e.s[n] || 1);
    /** 点 n での傾き。前後の区間の傾きを、短いほうに寄せて混ぜる。 */
    const lean = (n) => { if (!n || n === e.s.length - 1) return slope(Math.min(n, e.s.length - 2)); const [a, b] = [e.s[n] - e.s[n - 1], e.s[n + 1] - e.s[n]]; return (slope(n - 1) * b + slope(n) * a) / (a + b); };
    return hermite(e.d[i], e.d[i + 1], lean(i) * l, lean(i + 1) * l, (s - e.s[i]) / l);
  }
  /** 側線 e のレールの、地面からの高さ。deck は本線の高さ。low = [坂の下, 坂の上] のある線は、高架の本線と分かれて地上に降りる。 */
  deckAt(e, s, deck) { return e.low ? deck * Math.min(1, Math.max(0, (s - e.low[0]) / (e.low[1] - e.low[0]))) : deck; }
  /** 地上に降りた側線の、左右の端の線路の中心。無ければ null。 */
  yard(s) {
    let left = -Infinity, right = Infinity;
    for (const e of this.sidings) {
      const d = e.low && s < e.low[0] ? this.extraAt(e, s) : null;
      if (d !== null) { left = Math.max(left, d); right = Math.min(right, d); }
    }
    return right < Infinity ? { left, right } : null;
  }
  /** 高架の上り線と下り線の間を坂が通る所の、それぞれの橋げたの内側の端。1枚の橋げたでよければ null。 */
  split(s) {
    const e = this.sidings.find((e) => e.low && e.low[0] < 9e4 && s > e.low[0] - 60 && s < e.low[1]);
    if (!e) return null;
    const beside = this.sidings.map((v) => (v.low ? null : this.extraAt(v, s))).filter((d) => d !== null), down = this.downAt(s);
    return down < -7 ? [Math.min(0, ...beside.filter((d) => d > down / 2)) - 2.4, down + 2.4] : null;
  }
  nearest(s, d) {
    let best = null;
    for (const e of this.extras) {
      const v = this.extraAt(e, s);
      if (v !== null && Math.abs(v - d) < 4.2 && (best === null || Math.abs(v - d) < Math.abs(best - d))) best = v;
    }
    return best ?? d;
  }

  /** データの側線を、つながった滑らかな線に整える。本線と重なり続ける線は除き、分かれる所は本線に接するように延ばす。 */
  #tidy(extras) {
    const slope = (e, end) => { const [a, b] = end ? [e.s.length - 2, e.s.length - 1] : [0, 1]; return (e.d[b] - e.d[a]) / (e.s[b] - e.s[a]); };
    const doubled = (e) => { // 同じ線路が、別の線としても入っているもの
      const near = e.s.filter((s, i) => Math.min(Math.abs(e.d[i]), Math.abs(e.d[i] - this.downAt(s))) < 1.6);
      return e.s.at(-1) - e.s[0] > 150 && near.length > e.s.length * 0.8; // 短いものは、上り線と下り線をつなぐ渡り線
    };
    let list = extras.filter((e) => !doubled(e)).map((e) => ({ ...e, s: [...e.s], d: [...e.d] }));
    // 途中で区切られた線をつなぐ。3本が集まる所では、まっすぐに近い2本をつなぐ
    const joints = list.flatMap((a) => list.filter((b) => a !== b && Math.abs(b.s[0] - a.s.at(-1)) < 1 && Math.abs(b.d[0] - a.d.at(-1)) < 0.3 && `${a.low}` === `${b.low}`).map((b) => ({ a, b, bend: Math.abs(slope(a, true) - slope(b, false)) })));
    const next = new Map(), taken = new Set();
    for (const { a, b, bend } of joints.sort((p, q) => p.bend - q.bend)) if (bend < 0.15 && !next.has(a) && !taken.has(b)) { next.set(a, b); taken.add(b); }
    list = list.filter((e) => !taken.has(e)).map((e) => {
      const s = [...e.s], d = [...e.d];
      for (let q = next.get(e); q; q = next.get(q)) q.s.forEach((v, i) => { if (v > s.at(-1) + 0.5) { s.push(v); d.push(q.d[i]); } });
      return { ...e, s, d };
    });
    // 折れ目をならす
    list = list.map((e) => {
      const n = Math.max(2, Math.round((e.s.at(-1) - e.s[0]) / 5)), s = Array.from({ length: n + 1 }, (_, i) => e.s[0] + ((e.s.at(-1) - e.s[0]) * i) / n);
      let d = s.map((v) => this.extraAt(e, v));
      for (let k = 0; k < 6; k++) d = d.map((v, i) => (i && i < n ? (d[i - 1] + 2 * v + d[i + 1]) / 4 : v));
      return { ...e, s, d };
    });
    return this.#attach(list);
  }

  /** 側線の端を、付いている線路に接するように曲げる。 */
  #attach(list) {
    // 端が、ほかの線路に付いているもの。out は、端より先の向き
    const hosts = [{ s: [-Infinity, Infinity], d: () => 0 }, { s: [-Infinity, Infinity], d: (s) => this.downAt(s) }, ...list.map((e) => ({ e, low: e.low, get s() { return [e.s[0], e.s.at(-1)]; }, d: (s) => this.extraAt(e, s) }))];
    const ends = [];
    for (const e of list) for (const out of [-1, 1]) {
      const s = out < 0 ? e.s[0] : e.s.at(-1), d = out < 0 ? e.d[0] : e.d.at(-1);
      const near = hosts.filter((h) => h.e !== e && h.s[0] <= s && h.s[1] >= s && Math.abs(this.deckAt(h, s, 1) - this.deckAt(e, s, 1)) < 0.03 && Math.abs(h.d(s) - d) < 1).sort((p, q) => Math.abs(p.d(s) - d) - Math.abs(q.d(s) - d))[0];
      if (near && !ends.some((p) => p.host.e === e && p.e === near.e)) ends.push({ e, out, s, host: near });
    }
    // 相手の線路の端を先に曲げる。後から曲げると、付けた所がずれて、本線を横切ってしまう
    const order = [], state = new Map(), visit = (e) => {
      if (state.has(e)) return;
      state.set(e, true);
      for (const p of ends) if (p.e === e && p.host.e) visit(p.host.e);
      order.push(...ends.filter((p) => p.e === e));
    };
    for (const e of list) visit(e);
    /** 相手の線路の横位置。端より先は、まっすぐ延ばす。 */
    const beyond = (host, s) => {
      const d = host.d(s);
      if (d !== null) return d;
      const [a, b] = host.s, end = s < a ? a : b, inner = s < a ? Math.min(b, a + 5) : Math.max(a, b - 5);
      return host.d(end) + ((host.d(inner) - host.d(end)) * (s - end)) / (inner - end || 1);
    };
    for (const [k, { e, out, s, host }] of order.entries()) {
      const facing = ends.filter((p) => p.host === host && p.out === -out && (p.s - s) * out > 0).map((p) => ((p.s - s) * out) / 2 - 1); // 向かい合う分岐とは、間を分け合う
      const curve = lead((x) => { const at = s - out * x, d = this.extraAt(e, at); return d === null ? null : d - beyond(host, at); }, Math.min(40, out > 0 ? host.s[1] - s : s - host.s[0], ...facing), Math.min(90, e.s.at(-1) - e.s[0] - 7));
      if (!curve) { if (order[k + 1]?.e !== e) this.#ease(e); continue; }
      const from = s - out * curve.x, length = this.#before(list, e, host, from, out, curve.length), toe = from + out * length, steps = Math.ceil(length), bend = [];
      for (let i = 0; i <= steps; i++) { const at = toe + ((from - toe) * i) / steps; bend.push([at, beyond(host, at) + curve.gap * (i / steps) ** 2]); }
      const rest = e.s.map((v, i) => [v, e.d[i]]).filter(([v]) => (from - v) * out > 1), all = [...rest, ...bend].sort((p, q) => p[0] - q[0]);
      e.s = all.map((p) => p[0]);
      e.d = all.map((p) => p[1]);
      if (order[k + 1]?.e !== e) this.#ease(e); // 両端を付け終えたら、つなぎ目をならす。この線に付く線は、このあとで曲げる
    }
    return list;
  }

  /** 側線を約1 mごとの点に取り直し、折れ目を前後数mに広げてならす。両端は動かさない。 */
  #ease(e) {
    const [a, b] = [e.s[0], e.s.at(-1)], n = Math.max(2, Math.round(b - a)), s = Array.from({ length: n + 1 }, (_, i) => (i === n ? b : a + ((b - a) * i) / n));
    let d = s.map((v) => this.extraAt(e, v));
    for (let k = 0; k < 36; k++) d = d.map((v, i) => (i && i < n ? (d[i - 1] + 2 * v + d[i + 1]) / 4 : v));
    Object.assign(e, { s, d });
  }

  /** 側線 e を host に付ける曲線の長さ。host が、その先でさらに別の線路に寄る所の手前で付け終え、3本のレールが重なるのを避ける。 */
  #before(list, e, host, from, out, length) {
    const others = [{ d: () => 0 }, { d: (s) => this.downAt(s) }, ...list.filter((o) => o !== e).map((o) => ({ e: o, d: (s) => (Math.abs(this.deckAt(o, s, 1) - this.deckAt(host, s, 1)) < 0.03 ? this.extraAt(o, s) : null) }))].filter((o) => (host.e ? o.e !== host.e : o.e || Math.abs(o.d(from) - host.d(from)) > 0.01));
    for (let x = 0; x < length; x += 0.5) {
      const own = host.d(from + out * x);
      if (own === null || others.some((o) => { const d = o.d(from + out * x); return d !== null && Math.abs(d - own) < REACH; })) return x > length * 0.55 ? x : length;
    }
    return length;
  }

  /** 側線を敷く区間を決める。ホームに少しかかる所は横へずらし、大きくかかる所と blocked(s, d) の所は敷かない。 */
  settle(blocked) {
    const GAP = 1.6, STEP = 1, EASE = 25; // 線路の中心からホームまで、調べる間隔 (m)、ずらし始めるまでの点の数
    this.sidings = this.extras.flatMap((e) => {
      const list = [];
      for (let s = e.s[0]; s < e.s.at(-1); s += STEP) list.push(s);
      list.push(e.s.at(-1));
      const moves = list.map((s) => {
        const d = this.extraAt(e, s);
        for (const t of this.stations) for (const p of t.platforms) {
          if (s < t.middle + p.from - 2 || s > t.middle + p.to + 2) continue;
          const left = this.edge(p.left, s), right = this.edge(p.right, s);
          if (d > left + GAP - 0.05 || d < right - GAP + 0.05) continue;
          const to = d > left ? left + GAP : d < right ? right - GAP : null;
          if (to === null || [0, this.downAt(s)].some((v) => Math.abs(v - to) < 3)) return null;
          return to - d;
        }
        return 0;
      });
      const pieces = [];
      let piece = null;
      list.forEach((s, i) => {
        let move = 0;
        for (let k = -EASE; k <= EASE; k++) {
          const near = (moves[i + k] ?? 0) * (1 - Math.abs(k) / EASE);
          if (Math.abs(near) > Math.abs(move)) move = near;
        }
        const d = this.extraAt(e, s) + move;
        if ([-1, 0, 1].some((k) => moves[i + k] === null) || blocked(s, d)) piece = null;
        else {
          if (!piece) pieces.push((piece = { s: [], d: [], low: e.low }));
          piece.s.push(s);
          piece.d.push(d);
        }
      });
      return pieces.filter((q) => q.s.length > 1);
    });
    this.#attach(this.sidings); // 線路を横へずらすと、分岐の付け根が外れるので、付け直す
    // 線路敷の幅は、実際に敷いた線路に合わせる。データの幅には、敷かない線路の分も入っていて、脇を走る低い線路を砕石で埋めてしまう
    for (const [key, pick] of [["left", Math.max], ["right", Math.min]]) this[key] = this[key].map((_, i) => pick(0, this.downAt(i * 5),
      ...this.sidings.flatMap((e) => [-5, 0, 5].map((k) => (e.low && i * 5 + k < e.low[1] ? null : this.extraAt(e, i * 5 + k)))).filter((d) => d !== null)));
  }

  /** ホームの端の横位置。 */
  edge(spec, s) {
    if (typeof spec === "number") return spec;
    const [kind, a, b] = spec;
    if (kind === "side") { const e = this.extras[a]; return this.extraAt(e, Math.min(e.s.at(-1), Math.max(e.s[0], s))) + b; } // a 番目の側線から b 離れた所
    if (kind === "within" && a === "down") return this.downAt(s) + b;
    if (kind === "within") return this.extras.reduce((n, e) => { const v = this.extraAt(e, s); return v !== null && Math.abs(v - a) < 2 ? Math.max(n, v + b) : n; }, a);
    return kind === "up" ? a : kind === "down" ? this.downAt(s) + a : this.nearest(s, a) + b;
  }

  /** 線路敷の左右の端。ホームがあれば、その外側まで。 */
  bounds(s) {
    let left = this.at(this.left, s) + SPREAD, right = this.at(this.right, s) - SPREAD, station = null;
    for (const t of this.stations) {
      for (const p of t.platforms) {
        if (s < t.middle + p.from - 2 || s > t.middle + p.to + 2) continue;
        station = t;
        left = Math.max(left, this.edge(p.left, s) + 0.35);
        right = Math.min(right, this.edge(p.right, s) - 0.35);
      }
    }
    return { left, right, station };
  }

  /** 駅 t のホーム p の階段の、幅の半分と、位置 z での中心の横位置。foot は階段のホームの側の端。z は駅の中心からの距離。 */
  stairway({ middle }, p, foot) {
    const track = (e) => typeof e !== "number" && e[0] !== "within", l = (z) => this.edge(p.left, middle + z), r = (z) => this.edge(p.right, middle + z), island = track(p.left) && track(p.right), wide = Math.abs(l(foot) - r(foot));
    const half = Math.max(0.7, Math.min(3, island ? wide - 5 : wide - 3.1) / 2);
    return { half, at: (z) => (island ? (l(z) + r(z)) / 2 : track(p.left) ? r(z) + half + 0.25 : l(z) - half - 0.25) };
  }
  /** 高架下の改札 (ways.js の lowHall) へ下りる階段の、床と橋げたの穴 [z0, z1, 中心の横位置, 幅の半分]。 */
  wells(t) {
    if (!t?.below) return [];
    return (t.holes ??= t.platforms.flatMap((p) => (p.stairs ?? []).filter(([, , way]) => way < 0).map(([foot, head]) => { const { at, half } = this.stairway(t, p, foot); return [Math.min(foot, head), Math.max(foot, head), at, half + 0.06]; })));
  }
  /** 駅 t の高架下の改札で、柱を立てられない所か。 */
  kept(t, z, x) {
    if (!t?.below || z < t.below.span[0] - 1 || z > t.below.span[1] + 1) return false;
    const { pass, door } = t.below;
    if ((pass && z > pass[0] - 2.8 && z < pass[1] + 2.8) || (door && z > door[0] - 1 && z < door[1] + 1)) return true; // 通り抜ける通路と改札機
    return this.wells(t).some(([a, c, at, half]) => z > a - 3 && z < c + 3 && Math.abs(at(z) - x) < half + 1);
  }

  /** 距離程 s・横位置 d が、ホームの階段の中か。階段の前後の端 [始まり, 終わり] の距離程を返す。中でなければ null。 */
  onStairs(s, d, gap = 0.3) {
    const track = (e) => typeof e !== "number" && e[0] !== "within";
    for (const t of this.stations) {
      if (Math.abs(s - t.middle) > 170) continue;
      for (const p of t.platforms) for (const [foot, head] of p.stairs ?? []) {
        const from = t.middle + Math.min(foot, head) - 1, to = t.middle + Math.max(foot, head) + 1;
        if (s < from - gap || s > to + gap) continue;
        const island = track(p.left) && track(p.right), at = t.middle + foot, wide = this.edge(p.left, at) - this.edge(p.right, at), half = Math.max(0.7, Math.min(3, island ? wide - 5 : wide - 3.1) / 2);
        const l = this.edge(p.left, s), r = this.edge(p.right, s), middle = island ? (l + r) / 2 : track(p.left) ? r + half + 0.25 : l - half - 0.25;
        if (Math.abs(d - middle) < half + 0.1 + gap) return [from, to];
      }
    }
    return null;
  }

  /** 距離程 s で線路をまたぐ架線の梁が、橋上へ上がる階段の上のほうに当たるか。 */
  stairTop(s) {
    return this.stations.some((t) => t.platforms.some((p) => (p.stairs ?? []).some(([foot, head, way = 1]) => {
      const k = (s - t.middle - foot) / (head - foot);
      return way > 0 && k > 0.35 && k < 1.25;
    })));
  }

  /** 橋上駅舎や跨線橋の下か。架線柱は立てない。 */
  covered(s) {
    return this.stations.some((t) => [...(t.halls ?? []), ...(t.bridges ?? [])].some((h) => s > t.middle + h.s[0] - 1.5 && s < t.middle + h.s[1] + 1.5));
  }
}
