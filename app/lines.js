// 上り線（横位置 0）に対する、下り線・側線の横位置。左が正。5 m ごとの値を補間する。
import { STATIONS } from "./stations-data.js?v=29";

export const SPREAD = 2.95; // 端の線路の中心から、架線柱や柵まで

export class Lines {
  constructor(data, stations) {
    Object.assign(this, data);
    this.stations = stations.map((t, i) => ({ ...t, i, ...STATIONS[t.name] }));
    this.sidings = this.extras; // 実際に敷く側線。settle で整える
  }

  at(list, s) {
    const k = Math.max(0, Math.min(list.length - 1.001, s / 5)), i = Math.floor(k);
    return list[i] + (list[i + 1] - list[i]) * (k - i);
  }
  downAt(s) { return this.at(this.down, s); }

  /** 側線 e の横位置。区間の外なら null。 */
  extraAt(e, s) {
    if (s < e.s[0] || s > e.s.at(-1)) return null;
    let i = 0;
    while (i < e.s.length - 2 && e.s[i + 1] < s) i++;
    return e.d[i] + ((e.d[i + 1] - e.d[i]) * (s - e.s[i])) / (e.s[i + 1] - e.s[i]);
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

  /** 側線を敷く区間を決める。ホームに少しかかる所は横へずらし、大きくかかる所と blocked(s, d) の所は敷かない。 */
  settle(blocked) {
    const GAP = 1.6, STEP = 5, EASE = 5; // 線路の中心からホームまで、調べる間隔 (m)、ずらし始めるまでの点の数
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
  }

  /** ホームの端の横位置。 */
  edge(spec, s) {
    if (typeof spec === "number") return spec;
    const [kind, a, b] = spec;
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

  /** 橋上駅舎や跨線橋の下か。架線柱は立てない。 */
  covered(s) {
    return this.stations.some((t) => [...(t.halls ?? []), ...(t.bridges ?? [])].some((h) => s > t.middle + h.s[0] - 1.5 && s < t.middle + h.s[1] + 1.5));
  }
}
