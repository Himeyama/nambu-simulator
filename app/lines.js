// 上り線（横位置 0）に対する、下り線・側線の横位置。左が正。5 m ごとの値を補間する。
import { STATIONS } from "./stations-data.js?v=3";

export const SPREAD = 2.95; // 端の線路の中心から、架線柱や柵まで

export class Lines {
  constructor(data, stations) {
    Object.assign(this, data);
    this.stations = stations.map((t, i) => ({ ...t, i, ...STATIONS[t.name] }));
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
  nearest(s, d) {
    let best = null;
    for (const e of this.extras) {
      const v = this.extraAt(e, s);
      if (v !== null && Math.abs(v - d) < 4.2 && (best === null || Math.abs(v - d) < Math.abs(best - d))) best = v;
    }
    return best ?? d;
  }

  /** ホームの端の横位置。 */
  edge(spec, s) {
    if (typeof spec === "number") return spec;
    const [kind, a, b] = spec;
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
