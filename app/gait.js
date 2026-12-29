// 歩く・走るときの、体の動き。関節の角度は、歩行と走行の動作分析で知られる標準的な曲線に合わせ、体の上下は力学から決める。
// 走りは、片足の接地（1周期の 22%）と、両足とも浮く時間を繰り返す。浮いている間の腰は放物線を描き、接地すると、その速さを受け止めて沈む。
// 接地した足は、かかと→足の裏→つま先の順に転がり、その間は地面に対して動かない。
// 位相 p は 0 が接地で、1 で同じ足の次の接地。角度は度で、曲げる向き（もも：前、ひざ：後ろ、足先：上）を正とする。
const FAST = 25 / 3.6, STROLL = 6 / 3.6; // 走る・歩く速さ (m/s)。walker.js と同じ
const RAD = Math.PI / 180, GRAVITY = 9.80665;
const { max, min, sin, cos, sqrt, acos, atan2, PI } = Math;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => min(b, max(a, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const WALK = {
  duty: 0.61, // 足が地面に付いている割合
  hip: [[0, 27], [0.1, 22], [0.2, 13], [0.3, 4], [0.4, -6], [0.5, -14], [0.56, -14], [0.61, -9], [0.7, 9], [0.8, 24], [0.88, 30], [0.95, 29]],
  knee: [[0, 5], [0.07, 13], [0.14, 18], [0.22, 15], [0.32, 8], [0.42, 6], [0.5, 12], [0.56, 25], [0.61, 38], [0.68, 57], [0.73, 61], [0.8, 50], [0.88, 24], [0.95, 5]],
  foot: [[0, 20], [0.05, 8], [0.1, 0], [0.2, 0], [0.32, 0], [0.4, -7], [0.5, -26], [0.56, -42], [0.61, -57], [0.68, -58], [0.76, -36], [0.85, 0], [0.93, 19]],
};
/** 接地の割合を duty に変え、曲線の時刻も合わせて動かす。速く走るほど、足の付いている時間は短い。 */
const quicken = (form, duty) => {
  const at = (p) => (p <= form.duty ? (p * duty) / form.duty : duty + ((p - form.duty) * (1 - duty)) / (1 - form.duty)), move = (list) => list.map(([p, v]) => [at(p), v]);
  return { duty, hip: move(form.hip), knee: move(form.knee), foot: move(form.foot) };
};
const RUN = quicken({
  duty: 0.25, // 曲線を測った速さでの割合。quicken で、25 km/h の割合に縮める
  hip: [[0, 34], [0.12, 14], [0.25, -24], [0.33, -22], [0.42, -6], [0.52, 17], [0.62, 40], [0.72, 55], [0.8, 58], [0.88, 51], [0.95, 40]],
  knee: [[0, 18], [0.06, 36], [0.12, 45], [0.18, 36], [0.25, 18], [0.32, 30], [0.42, 70], [0.52, 102], [0.6, 113], [0.68, 108], [0.77, 82], [0.86, 44], [0.94, 19]],
  foot: [[0, 9], [0.03, 2], [0.06, 0], [0.12, 0], [0.16, -8], [0.21, -32], [0.25, -56], [0.33, -73], [0.44, -80], [0.55, -82], [0.65, -66], [0.75, -32], [0.84, 0], [0.92, 14]],
}, 0.22);
/** 1周する曲線。点の間は、なめらかな3次の式でつなぐ（行き過ぎないように、傾きを抑える）。 */
function curve(points) {
  const n = points.length, at = (i) => { const k = ((i % n) + n) % n; return [points[k][0] + (i - k) / n, points[k][1]]; };
  const slope = (i) => { const [[x0, y0], [x1, y1], [x2, y2]] = [at(i - 1), at(i), at(i + 1)], a = (y1 - y0) / (x1 - x0), c = (y2 - y1) / (x2 - x1); return a * c <= 0 ? 0 : (2 * a * c) / (a + c); };
  const slopes = points.map((_, i) => slope(i));
  return (p) => {
    p -= Math.floor(p);
    let i = n - 1;
    while (i > 0 && points[i][0] > p) i--;
    const [x0, y0] = at(i), [x1, y1] = at(i + 1), h = x1 - x0, t = (p - x0) / h, u = 1 - t;
    return (y0 * (1 + 2 * t) + h * slopes[i] * t) * u * u + (y1 * (3 - 2 * t) - h * slopes[(i + 1) % n] * u) * t * t;
  };
}

/** 脚の寸法 { thigh, shin, ankle（足首の高さ）, ball（足首から母指球まで）, heel（足首からかかとまで） } に合わせた動き。 */
export class Gait {
  constructor(leg) {
    Object.assign(this, leg);
    this.long = leg.thigh + leg.shin;
    this.walk = this.#prepare(WALK, false);
    this.run = this.#prepare(RUN, true);
  }
  /** 足首から見た、足の裏の地面に付く所 [前への距離, 足首の高さ]。pitch は足先の上がり。母指球かかかとの、低いほうで立つ。 */
  #roll(pitch) {
    const pivot = pitch > 0 ? -this.heel : this.ball, s = sin(pitch), c = cos(pitch);
    return [pivot - (pivot * c + this.ankle * s), this.ankle * c - pivot * s]; // 足の裏全体で立つ所からの、足首のずれと高さ
  }
  /** 足首を、腰から前へ x・下へ y の所に置く、ももとひざの角度。 */
  #solve(x, y) {
    const { thigh: a, shin: b } = this, d = clamp(Math.hypot(x, y), 0.3 * this.long, 0.9985 * this.long);
    return [atan2(x, y) + acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)), PI - acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1))];
  }
  #prepare(form, running) {
    const g = { duty: form.duty, running, hip: curve(form.hip), knee: curve(form.knee), foot: curve(form.foot) }, { long, ankle, thigh, shin } = this;
    const flex = (deg) => sqrt(thigh * thigh + shin * shin + 2 * thigh * shin * cos(deg * RAD)); // ひざを deg 曲げた脚の長さ
    // 腰の高さ。走りは、足の真上でひざを 48 度曲げた所をいちばん低くする。歩きは逆に、足の真上でいちばん高い
    const reach = (h, p, deg) => { const [off, up] = this.#roll(g.foot(p) * RAD), y = h - up, l = flex(deg); return [sqrt(max(0, l * l - y * y)), off]; };
    if (running) {
      g.low = flex(48) + ankle;
      g.base = g.low + 0.04 * long; // 接地の瞬間の高さ。下で、浮く時間に合わせて決め直す
    } else { g.base = 0.966 * long + ankle; g.sway = 0.025 * long; }
    for (let i = 0; i < 6; i++) {
      const [h0, h1] = running ? [g.base, g.base] : [this.#height(g, 0), this.#height(g, form.duty)];
      const [x0, o0] = reach(h0, 0, running ? 18 : 4), [x1, o1] = reach(h1, form.duty, running ? 16 : 36);
      g.front = x0 - o0;
      g.stride = (g.front + x1 + o1) / form.duty; // 2歩で進む距離
      if (running) {
        const time = g.stride / FAST, fall = (0.5 - form.duty) * time;
        g.dip = (GRAVITY * fall * form.duty * time) / (2 * PI); // 落ちてきた速さを、接地の間に受け止めて沈む深さ
        g.hop = (GRAVITY * fall * fall) / 8; // 浮いている間に上がる高さ
        g.base = g.low + g.dip;
      }
    }
    // 接地と離地の瞬間の、曲線とのずれ。浮いている間に、なめらかに消す
    g.gap = [form.duty, 1].map((p) => { const [hip, knee] = this.#stand(g, p === 1 ? 0 : p); return [hip - g.hip(p) * RAD, knee - g.knee(p) * RAD]; });
    return g;
  }
  /** 腰の高さ。 */
  #height(g, p) {
    const q = (p * 2 - Math.floor(p * 2)) / 2;
    if (!g.running) return g.base - g.sway * cos(4 * PI * (q - 0.055));
    if (q < g.duty) return g.base - g.dip * sin((PI * q) / g.duty);
    const t = (q - g.duty) / (0.5 - g.duty);
    return g.base + g.hop * 4 * t * (1 - t);
  }
  /** 地面に付いている足の、ももとひざの角度。 */
  #stand(g, p) {
    const [off, up] = this.#roll(g.foot(p) * RAD);
    return this.#solve(g.front - g.stride * p + off, this.#height(g, p) - up);
  }
  #leg(g, p) {
    p -= Math.floor(p);
    const foot = g.foot(p) * RAD;
    if (p <= g.duty) return [...this.#stand(g, p), foot];
    const t = (p - g.duty) / (1 - g.duty), a = 1 - smooth(0, 0.45, t), c = smooth(0.55, 1, t);
    return [g.hip(p) * RAD + g.gap[0][0] * a + g.gap[1][0] * c, max(0.03, g.knee(p) * RAD + g.gap[0][1] * a + g.gap[1][1] * c), foot];
  }
  /** 速さ pace (m/s) のときの、歩きと走りの割合・歩幅の割合・2歩で進む距離。人は 2 m/s あたりで走りに変わる。 */
  at(pace) {
    const run = smooth(1.9, 2.7, pace), size = lerp(sqrt(clamp(pace / STROLL, 0.12, 1)), lerp(0.62, 1, clamp((pace - 2) / (FAST - 2), 0, 1)), run);
    return { run, size, stride: lerp(this.walk.stride, this.run.stride, run) * size };
  }
  /** 片脚の角度 [もも, ひざ, 足先の上がり] (rad)。 */
  leg(p, { run, size }) {
    const mix = (i, a, c) => lerp(a[i], c[i], run) * size, a = run < 1 ? this.#leg(this.walk, p) : [0, 0, 0], c = run > 0 ? this.#leg(this.run, p) : [0, 0, 0];
    return [0, 1, 2].map((i) => mix(i, a, c));
  }
  /** 腰の高さの、まっすぐ立ったときとの差 (m)。 */
  rise(p, { run, size }) {
    const stand = this.long + this.ankle;
    return lerp(this.#height(this.walk, p) - stand, this.#height(this.run, p) - stand, run) * size * size;
  }
}
