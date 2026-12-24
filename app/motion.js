// 時刻や停車駅から、列車がいつどこを走っているかを求める。
/**
 * stops: [{ s, dep?, dwell? }]。s は進むにつれて増える位置 (m)、dep は発車時刻 (秒)、dwell は停車秒数。
 * 時刻表は分単位なので、無理な速さになる区間だけ、停車時間を削って間に合わせる。
 */
export class Journey {
  constructor(stops, { start = 0, top = 25, rate = 0.8 }) {
    this.legs = [];
    let leave = stops[0].dep ?? start;
    this.begin = leave - (stops[0].dwell ?? 0);
    this.stops = stops;
    this.first = leave;
    for (let i = 1; i < stops.length; i++) {
      const { dep, dwell = 30 } = stops[i], from = stops[i - 1].s, length = stops[i].s - from;
      const quickest = length < (top * top) / rate ? 2 * Math.sqrt(length / rate) : length / top + top / rate;
      const time = Math.max(quickest, dep === undefined ? 0 : dep - dwell - leave);
      // 台形の速度：加速 → 一定 → 減速。所要時間に合う速さを解く
      const pace = Math.min(top, (rate * time - Math.sqrt(Math.max(0, (rate * time) ** 2 - 4 * rate * length))) / 2);
      const arrive = leave + time;
      this.legs.push({ from, length, leave, arrive, pace, rise: pace / rate, rate, index: i });
      leave = Math.max(dep ?? 0, arrive + (dep === undefined ? dwell : 18));
      this.legs.at(-1).next = leave;
    }
    this.end = this.legs.at(-1).next;
  }

  /** 時刻 t の位置、速さ (m/s)、停まっている駅の番号（走っていれば -1）。 */
  at(t) {
    if (t < this.first) return { s: this.stops[0].s, v: 0, stop: 0, left: this.first - t };
    for (const leg of this.legs) {
      if (t >= leg.next) continue;
      if (t >= leg.arrive) return { s: leg.from + leg.length, v: 0, stop: leg.index, left: leg.next - t, since: t - leg.arrive };
      const go = t - leg.leave, rest = leg.arrive - t;
      if (go < leg.rise) return { s: leg.from + (leg.rate * go * go) / 2, v: leg.rate * go, stop: -1 };
      if (rest < leg.rise) return { s: leg.from + leg.length - (leg.rate * rest * rest) / 2, v: leg.rate * rest, stop: -1 };
      return { s: leg.from + (leg.pace * leg.rise) / 2 + leg.pace * (go - leg.rise), v: leg.pace, stop: -1 };
    }
    const last = this.legs.at(-1);
    return { s: last.from + last.length, v: 0, stop: last.index, left: 0 };
  }
}
