// 自動改札機。長さの単位は m。
// 長さ 1.6・幅 0.175・本体の高さ 0.87・上の枠の高さ 1.0・台座 0.05 は、メーカーが公表している寸法（日本信号 GX-7）。通路の幅は 0.55、車いすなどが通る広い通路は 0.9。
// 扉・表示・きっぷの入口の位置と、形・色は、矢川駅の改札機の写真から、公表寸法を基準に測った値。会社の標章は入れない。
import * as THREE from "three";
import { MATERIALS } from "./scenery.js?v=69";
import { extrude } from "./blocks.js?v=69";

const LENGTH = 1.6, WIDTH = 0.175, LANE = 0.55, BROAD = 0.9, BODY = 0.87, TALL = 1;
export const LEAVES = new Set(), LEAF = 51; // できたばかりの扉の形と、扉1枚の頂点の数。動かすのは passage.js
const BLACK = "#26282b", SILVER = "#b9bcbd", GREEN = "#1f9a55", BASE = "#4b525c";
const GOTHIC = '"BIZ UDPGothic", "Yu Gothic", sans-serif';

// ---------- 絵 ----------
// 端の面は、高さ 0.07〜0.87 を 800 画素に描く。1〜6 番の通路の、入れる向きと入れない向きの 12 枚。下の段に、上面と扉の絵
const ATLAS = [2048, 1024], CELL = 160, FACE = [0.07, 0.87];
const PLACES = { card: [0, 810, 200, 200], stop: [210, 810, 200, 200], mark: [420, 810, 200, 200], tape: [630, 810, 320, 50], number: [960, 810, 200, 200] }, PLATE = [1180, 820]; // PLATE は、右を指す番号の札の並び
function draw(g, lit) {
  const fill = (color, ...r) => { g.fillStyle = color; g.fillRect(...r); };
  const text = (value, x, y, size, color, width) => { Object.assign(g, { fillStyle: color, font: `bold ${size}px ${GOTHIC}`, textAlign: "center", textBaseline: "middle" }); g.fillText(value, x, y, width); };
  const y = (height) => (FACE[1] - height) * 1000;
  fill(lit ? "#000" : BLACK, 0, 0, ...ATLAS);
  for (let n = 0; n < 6; n++) for (const [k, open] of [[0, true], [1, false]]) {
    const x = (n * 2 + k) * CELL, m = x + CELL / 2;
    if (!lit) {
      fill("#26282b", x, 0, CELL, 800);
      for (const seam of [0.669, 0.411]) fill("#0c0d0e", x, y(seam) - 1, CELL, 3);
      // きっぷの入口。黄色い枠の中の、斜めに引っ込んだ口
      g.strokeStyle = "#f0d21c"; g.lineWidth = 9; g.fillStyle = "#101113";
      g.beginPath(); g.roundRect(x + 20, y(0.83), CELL - 40, 62, 14); g.fill(); g.stroke();
      fill(open ? "#e2c43a" : "#c22a22", x + 46, y(0.8), CELL - 92, 22);
      g.fillStyle = "#eef0ee"; g.beginPath(); g.roundRect(x + 30, y(0.76), 30, 36, 4); g.fill();
      text("きっぷ", x + 100, y(0.75), 20, "#eef0ee", 74);
      text("TICKET", x + 100, y(0.731), 14, "#eef0ee", 70);
      fill("#15120d", x + 22, y(0.64), CELL - 44, 122); // 表示器
      // 「扉にご注意」の札
      fill("#f2b61b", x + 26, y(0.401), CELL - 52, 97);
      g.strokeStyle = "#17181a"; g.lineWidth = 9; g.lineCap = "round";
      g.beginPath(); g.moveTo(m + 14, y(0.374)); g.lineTo(m - 6, y(0.352)); g.lineTo(m + 16, y(0.336)); g.moveTo(m - 6, y(0.352)); g.lineTo(m - 26, y(0.34)); g.moveTo(m + 10, y(0.366)); g.lineTo(m + 30, y(0.358)); g.stroke();
      g.fillStyle = "#17181a"; g.beginPath(); g.arc(m + 24, y(0.386), 8, 0, 7); g.fill();
      fill("#17181a", x + 26, y(0.327), CELL - 52, 23);
      text("扉にご注意", m, y(0.315), 18, "#fff", CELL - 58);
      // 通路の番号
      g.fillStyle = "#e9ecee"; g.beginPath(); g.moveTo(x + 46, y(0.231)); g.lineTo(x + 62, y(0.258)); g.lineTo(x + 108, y(0.258)); g.lineTo(x + 108, y(0.204)); g.lineTo(x + 62, y(0.204)); g.fill();
      text(String(n + 1), x + 84, y(0.229), 44, "#17181a");
      const [q, t] = [PLATE[0] + n * 90, PLATE[1]]; // 出てくる人の側の、右を指す札
      g.fillStyle = "#e9ecee"; g.beginPath(); g.moveTo(q + 64, t + 27); g.lineTo(q + 48, t); g.lineTo(q + 2, t); g.lineTo(q + 2, t + 54); g.lineTo(q + 48, t + 54); g.fill();
      text(String(n + 1), q + 26, t + 29, 44, "#17181a");
    }
    // 光の粒で描く、進入の可否
    const glow = lit ? 1 : 0.85, color = open ? `rgb(${120 * glow},${235 * glow},${30 * glow})` : `rgb(${255 * glow},${40 * glow},${24 * glow})`;
    g.fillStyle = color;
    for (let r = 0; r < 19; r++) for (let c = 0; c < 19; c++) {
      const u = (c - 9) / 9, v = (r - 9) / 9, on = open ? Math.abs(u) < 0.24 && v > -0.7 || (v < 0.12 && Math.abs(Math.abs(u) - (v + 1)) < 0.3 && Math.abs(u) < 0.95) : u * u + v * v < 0.96 && !(Math.abs(v) < 0.13 && Math.abs(u) < 0.62);
      if (on) { g.beginPath(); g.arc(m + (c - 9) * 5.4, y(0.579) + (r - 9) * 5.4, 2.3, 0, 7); g.fill(); }
    }
  }
  const at = (name) => PLACES[name];
  { // IC カードを当てる所
    const [x, t, w, h] = at("card");
    fill(lit ? "#000" : "#1d1f22", x, t, w, h);
    const shine = g.createRadialGradient(x + w / 2, t + h * 0.55, 10, x + w / 2, t + h * 0.55, 72);
    shine.addColorStop(0, "#5a86ff"); shine.addColorStop(0.75, "#2147e8"); shine.addColorStop(1, "#1230a8");
    g.fillStyle = shine; g.beginPath(); g.ellipse(x + w / 2, t + h * 0.52, 74, 62, 0, 0, 7); g.fill();
    text("タッチ", x + w / 2, t + h * 0.52, 30, "#dfe8ff");
    if (!lit) fill("#9aa0a4", x + 50, t + 172, 100, 12);
  }
  { // 入れない向きの、当てる所
    const [x, t, w, h] = at("stop");
    fill(lit ? "#000" : "#1b2c47", x, t, w, h);
    if (!lit) {
      text("STOP!", x + w / 2, t + 34, 40, "#f3f4f4", 180);
      g.strokeStyle = "#d8332a"; g.lineWidth = 16; g.beginPath(); g.moveTo(x + 50, t + 62); g.lineTo(x + 150, t + 116); g.moveTo(x + 150, t + 62); g.lineTo(x + 50, t + 116); g.stroke();
      text("出口専用", x + w / 2, t + 146, 40, "#e8913a", 180);
      text("入場できません", x + w / 2, t + 180, 22, "#f3f4f4", 180);
    }
  }
  if (!lit) {
    { // 扉の、進入禁止の印
      const [x, t, w, h] = at("mark");
      fill(GREEN, x, t, w, h);
      g.fillStyle = "#d8261c"; g.beginPath(); g.arc(x + w / 2, t + h / 2, 92, 0, 7); g.fill();
      fill("#f4f5f4", x + 32, t + h / 2 - 20, w - 64, 40);
    }
    { // 枠に貼った黄色い帯
      const [x, t, w, h] = at("tape");
      fill("#f0c21a", x, t, w, h);
      text("かけこみ禁止　⚠扉にご注意", x + w / 2, t + h / 2 + 2, 25, "#1b1b1b", w - 16);
    }
    { const [x, t, w, h] = at("number"); fill(BLACK, x, t, w, h); }
  }
}
const sheet = (lit) => {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = ATLAS;
  draw(canvas.getContext("2d"), lit);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
};
MATERIALS.wicket = new THREE.MeshStandardMaterial({ map: sheet(false), emissiveMap: sheet(true), emissive: "#ffffff", emissiveIntensity: 1.6, vertexColors: true, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
MATERIALS.flap = MATERIALS.wicket.clone(); // 扉。動くので、ほかと分ける
MATERIALS.flap.userData = { made: (mesh) => LEAVES.add(mesh) };

// ---------- 形 ----------
/** 横から見た輪郭の、手前半分 [奥へ, 高さ]。下は台座へ絞られ、上は IC カードを当てる斜めの面が盛り上がる。 */
const HALF = [[0.2, 0.05], [0.09, 0.085], [0.03, 0.15], [0, 0.26], [0, 0.72], [0.02, 0.79], [0.07, 0.838], [0.34, 0.9], [0.42, BODY]];
const PROFILE = [...HALF, ...HALF.toReversed().map(([l, y]) => [LENGTH - l, y])];
/** 中央の枠。端の面から上へ回り込み、上の枠になる。 */
const arc = (r) => Array.from({ length: 7 }, (_, i) => { const a = (i / 6) * (Math.PI / 2); return [0.3 - Math.cos(a) * (0.3 - r), 0.72 + Math.sin(a) * (TALL - 0.72 - r)]; });
const outer = [[-0.006, 0.26], ...arc(-0.006).map(([l, y]) => [l, Math.min(TALL, y)])], inner = [[0.02, 0.26], ...arc(0.026)];
const HOOP = [...outer, ...outer.toReversed().map(([l, y]) => [LENGTH - l, y]), ...inner.map(([l, y]) => [LENGTH - l, y]), ...inner.toReversed()];

/**
 * 改札機の列。通る向きは along（"x" か "z"）で、from が入る側の端、dir がその奥の向き（＋1 か −1）。
 * across は並びの範囲、guide は広い通路の中心を合わせたい位置（点字ブロックの線）。lanes は通路の数の上限。余った幅は柵でふさぐ。
 */
export function wickets(b, { along, from, dir, across: [w0, w1], y, guide = (w0 + w1) / 2, lanes = 6 }) {
  const total = (n) => WIDTH * 2 * n + BROAD + (n - 1) * LANE;
  let n = 1;
  while (n < lanes && total(n + 1) <= w1 - w0) n++;
  // 広い通路を何番目に置けば、点字ブロックの線に合い、列が端に寄らないか
  const starts = Array.from({ length: n }, (_, k) => guide - (WIDTH + k * (LANE + WIDTH * 2) + BROAD / 2)), fits = starts.map((s, k) => [Math.abs(s + total(n) / 2 - (w0 + w1) / 2), k, s]).filter(([, , s]) => s >= w0 - 0.01 && s + total(n) <= w1 + 0.01).sort((p, q) => p[0] - q[0]);
  const [, wide, start] = fits[0] ?? [0, n >> 1, (w0 + w1 - total(n)) / 2];
  const turn = along === "x"; // extrude は z に沿う形が基本
  const spot = (l, h, w) => (turn ? [from + dir * l, y + h, w] : [w, y + h, from + dir * l]), across = (s) => (turn ? [0, 0, s] : [s, 0, 0]), forward = (s) => (turn ? [s * dir, 0, 0] : [0, 0, s * dir]);
  const solid = (shape, a, c, sides, rim) => extrude(b, shape.map(([l, h]) => [from + dir * l, y + h]), a, c, sides, rim, { turn });
  const box = (l0, l1, h0, h1, a, c, tint, kind = "enamel") => solid([[l0, h0], [l1, h0], [l1, h1], [l0, h1]], a, c, [kind, tint], [kind, tint]);
  /** 絵の一部を貼る四角。corners は、絵の左下・右下・右上・左上。 */
  const decal = (corners, normal, [x, t, w, h], tint = "#ffffff") => {
    const [u0, u1, v0, v1] = [x / ATLAS[0], (x + w) / ATLAS[0], 1 - (t + h) / ATLAS[1], 1 - t / ATLAS[1]], uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], p = corners.map((q) => spot(...q));
    const e = p[1].map((v, k) => v - p[0][k]), f = p[2].map((v, k) => v - p[0][k]), up = (e[1] * f[2] - e[2] * f[1]) * normal[0] + (e[2] * f[0] - e[0] * f[2]) * normal[1] + (e[0] * f[1] - e[1] * f[0]) * normal[2] > 0;
    const order = up ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    b.face("wicket", order.map((i) => p[i]), normal, order.map((i) => uv[i]), tint);
  };

  /** 閉じた扉。hinge は軸の [奥行き, 横]、reach は横へ伸びる長さ、end は手前の端の向き。初めの三角形は、軸・通路の手前の端・奥の端の位置を passage.js へ伝える。 */
  const leaf = ([l, side], reach, end, middle, pass) => {
    const near = end > 0 ? 0 : LENGTH, corner = PLACES.mark, green = [corner[0] + 4, corner[1] + 4], plain = [green[0] / ATLAS[0], 1 - green[1] / ATLAS[1]];
    b.face("flap", [spot(l, 0, side), spot(near, 0, middle), spot(LENGTH - near, 0, middle)], [0, 1, 0], [plain, plain, plain], pass ? "#ffffff" : "#000000");
    const put = (corners, normal, uv) => { // 表が normal を向く四角
      const p = corners.map((q) => spot(...q)), e = p[1].map((v, k) => v - p[0][k]), f = p[2].map((v, k) => v - p[0][k]), up = (e[1] * f[2] - e[2] * f[1]) * normal[0] + (e[2] * f[0] - e[0] * f[2]) * normal[1] + (e[0] * f[1] - e[1] * f[0]) * normal[2] > 0, order = up ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
      b.face("flap", order.map((i) => p[i]), normal, order.map((i) => uv?.[i] ?? plain), "#ffffff");
    };
    const [l0, l1, w0, w1, h0, h1] = [l - 0.012, l + 0.012, side, side + reach, 0.449, 0.674], s = Math.sign(reach);
    for (const [at, way] of [[l0, -1], [l1, 1]]) put([[at, h0, w0], [at, h0, w1], [at, h1, w1], [at, h1, w0]], forward(way));
    for (const [at, way] of [[w0, -s], [w1, s]]) put([[l0, h0, at], [l1, h0, at], [l1, h1, at], [l0, h1, at]], across(way));
    for (const [at, way] of [[h0, -1], [h1, 1]]) put([[l0, at, w0], [l1, at, w0], [l1, at, w1], [l0, at, w1]], [0, way, 0]);
    const o = side + reach * 0.72, r = 0.045, [x, t, w, h] = corner, [u0, u1, v0, v1] = [x / ATLAS[0], (x + w) / ATLAS[0], 1 - (t + h) / ATLAS[1], 1 - t / ATLAS[1]];
    for (const [at, way] of [[l0 - 0.002, -1], [l1 + 0.002, 1]]) put([[at, 0.516, o - r], [at, 0.516, o + r], [at, 0.606, o + r], [at, 0.606, o - r]], forward(way), [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
  };

  // 通路ごとの、入れる向き。広い通路は両方、ほかは入口と出口が交互
  const ways = Array.from({ length: n }, (_, k) => (k === wide ? 0 : (k + (k > wide ? 1 : 0)) % 2 ? -1 : 1)), width = (k) => (k === wide ? BROAD : LANE);
  const face = (k, end) => [((k % 6) * 2 + (ways[k] === 0 || ways[k] === end ? 0 : 1)) * CELL, 0, CELL, 800];
  let w = start;
  for (let i = 0; i <= n; i++) {
    const halves = (i > 0) + (i < n), a = w, c = w + WIDTH * halves, m = halves === 2 ? (a + c) / 2 : i ? c - 0.02 : a + 0.02, rib = halves === 2 ? 0.032 : 0.02;
    solid([[0.185, 0], [LENGTH - 0.185, 0], [LENGTH - 0.185, 0.07], [0.185, 0.07]], a + 0.012, c - 0.012, ["enamel", BASE], ["enamel", BASE]);
    solid(PROFILE, a, c, ["brushed", SILVER], ["enamel", BLACK]);
    solid(HOOP, m - rib, m + rib, ["brushed", SILVER], ["brushed", "#cfd2d3"]);
    solid([[0.1, BODY], [0.13, 0.93], [0.25, TALL - 0.022], [LENGTH - 0.25, TALL - 0.022], [LENGTH - 0.13, 0.93], [LENGTH - 0.1, BODY]], m - 0.006, m + 0.006, ["enamel", "#202428"], [null]); // 枠の中の、黒い樹脂の板
    // 通路に面した両側。s は通路の向き
    for (const [s, k, side] of [[-1, i - 1, a], [1, i, c]]) {
      if (k < 0 || k >= n) continue;
      const skin = side + s * 0.0015, line = (l0, l1, h0, h1, tint = "#6c7174") => decal([[l0, h0, skin], [l1, h0, skin], [l1, h1, skin], [l0, h1, skin]], across(s), [PLACES.number[0] + 40, PLACES.number[1] + 40, 20, 20], tint);
      for (const h of [0.44, 0.685]) line(0.02, LENGTH - 0.02, h, h + 0.003); // 板の継ぎ目
      for (const l of [0.4, 0.8, 1.2]) line(l, l + 0.003, l === 0.8 ? 0.09 : 0.44, l === 0.8 ? 0.44 : 0.685);
      const long = width(k) / 2 - 0.03; // 扉の長さ
      for (const [end, l] of [[1, 0], [-1, LENGTH]]) { // 入る側の端と、奥の端
        const q = (d) => l + end * d, hinge = Math.max(0.35, long + 0.02), shut = ways[k] !== 0 && ways[k] !== end;
        line(Math.min(q(0.06), q(hinge + 0.03)), Math.max(q(0.06), q(hinge + 0.03)), 0.447, 0.682, "#8b9093"); // 扉をしまう、へこんだ所
        box(Math.min(q(hinge), q(hinge + 0.022)), Math.max(q(hinge), q(hinge + 0.022)), 0.445, 0.68, side - s * 0.002, side + s * 0.014, "#d3d6d6", "brushed");
        leaf([q(hinge), side + s * 0.013], s * (long - 0.004), end, side + s * (width(k) / 2), !shut);
        // 端の面。通路の右側の機械に、その通路の表示がある（左右は、端に向かって立つ人から見る）
        const right = turn ? end * dir : -end * dir, mine = s === -right; // 前へ進む人から見て、通路の右にある面か
        const [near, far] = [side, halves === 2 ? m - (m - side > 0 ? 1 : -1) * 0.034 : m + (side > m ? 1 : -1) * 0.022], out = l - end * 0.0015;
        const low = Math.min(near, far), high = Math.max(near, far), [p, r] = right > 0 ? [low, high] : [high, low]; // 絵の左右の端

        if (mine) {
          const [x, t, cw] = face(k, end), cut = (h0, h1) => [x, (FACE[1] - h1) * 1000, cw, (h1 - h0) * 1000], bulge = k === wide ? 0.07 : 0;
          decal([[out, 0.26, p], [out, 0.26, r], [out, 0.72, r], [out, 0.72, p]], forward(-end), cut(0.26, 0.72));
          decal([[l + end * 0.0285, 0.15, p], [l + end * 0.0285, 0.15, r], [out, 0.26, r], [out, 0.26, p]], forward(-end), cut(0.15, 0.26));
          decal([[out, 0.72, p], [out, 0.72, r], [l + end * 0.0185, 0.79, r], [l + end * 0.0185, 0.79, p]], forward(-end), cut(0.72, 0.765));
          decal([[l + end * 0.0185, 0.7915, p], [l + end * 0.0185, 0.7915, r], [l + end * 0.0685, 0.8395, r], [l + end * 0.0685, 0.8395, p]], [forward(-end)[0] * 0.69, 0.72, forward(-end)[2] * 0.69], cut(0.765, 0.84));
          const slope = Math.hypot(0.27, 0.062), tilt = [forward(-end)[0] * (0.062 / slope), 0.27 / slope, forward(-end)[2] * (0.062 / slope)], on = (d) => [l + end * d, 0.8395 + ((d - 0.07) / 0.27) * 0.062];
          const [q0, q1] = [on(0.13), on(0.29)];
          decal([[...q0, p], [...q0, r], [...q1, r], [...q1, p]], tilt, ways[k] === 0 || ways[k] === end ? PLACES.card : PLACES.stop);
          if (bulge) { // 広い通路は扉が長いので、端が張り出す
            box(l - end * bulge, l + end * 0.02, 0.415, 0.69, low, high, BLACK);
            decal([[out - end * bulge, 0.42, p], [out - end * bulge, 0.42, r], [out - end * bulge, 0.66, r], [out - end * bulge, 0.66, p]], forward(-end), cut(0.42, 0.66));
          }
        } else {
          for (const h of [0.411, 0.669]) decal([[out, h, p], [out, h, r], [out, h + 0.003, r], [out, h + 0.003, p]], forward(-end), [PLACES.number[0] + 40, PLACES.number[1] + 40, 20, 20], "#0a0a0b");
          const mid = (p + r) / 2, half = ((r - p) / 2) * 0.42;
          decal([[out, 0.204 + 0.06, mid - half], [out, 0.204 + 0.06, mid + half], [out, 0.258 + 0.06, mid + half], [out, 0.258 + 0.06, mid - half]], forward(-end), [PLATE[0] + (k % 6) * 90, PLATE[1], 66, 54]);
        }
      }
    }
    // 枠の黄色い帯。上の丸みの手前に、縦に貼る
    for (const [end, l] of [[1, 0], [-1, LENGTH]]) {
      const rise = arc(-0.008), f = forward(-end), [x, t, tw, th] = PLACES.tape;
      for (let j = 0; j < 4; j++) {
        const [p, q] = [rise[j], rise[j + 1]], tilt = Math.hypot(q[0] - p[0], q[1] - p[1]), up = (q[0] - p[0]) / tilt, front = (q[1] - p[1]) / tilt;
        decal([[l + end * p[0], p[1], m - 0.014], [l + end * q[0], q[1], m - 0.014], [l + end * q[0], q[1], m + 0.014], [l + end * p[0], p[1], m + 0.014]], [f[0] * front, up, f[2] * front], [x + (tw * j) / 4, t, tw / 4, th]);
      }
    }
    w = c + (i < n ? width(i) : 0);
  }
  // 余った幅をふさぐ、ステンレスの柵
  for (const [a, c] of [[w0, start], [start + total(n), w1]]) {
    if (c - a < 0.12) continue;
    const l = LENGTH / 2;
    for (const h of [0.12, 0.95]) box(l - 0.02, l + 0.02, h, h + 0.04, a, c, "#c4c8c9", "brushed");
    for (let k = 0, count = Math.max(1, Math.round((c - a) / 0.12)); k <= count; k++) { const at = a + 0.02 + ((c - a - 0.04) * k) / count; box(l - 0.012, l + 0.012, k % count ? 0.14 : 0, 0.97, at - 0.012, at + 0.012, "#c4c8c9", "brushed"); }
  }
}
