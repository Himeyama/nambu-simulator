// ラゾーナ川崎プラザ。2階の高さの丸い広場を、三日月形の棟と、大屋根の載った長い棟が囲む。その両端に赤い箱、裏に立体駐車場。
// 座標は plaza.js と同じ（x = 線路からの横位置、左が正、z = 駅の中心からの距離）。輪郭は航空写真から、高さと色は現地の見た目からの推定。
import * as THREE from "three";
import { STEEL, bar, gap, glazing, inside, lerp, logo, prism, signboard, write } from "./plaza.js?v=90";

const GROUND = -0.6, FLOOR = 6.42, FOOT = GROUND - 1.5; // FLOOR は広場（2階）の床。FOOT は、敷地の低い所でも壁の下が浮かない深さ
const F3 = 11.6, F4 = 16.8; // 3階と4階の床
// 日陰になる北向きの壁が黒く沈まないように、色を持ち上げる
const lift = (tint, k) => new THREE.Color(tint).multiplyScalar(k);
const WHITE = "#f2f2ee", YELLOW = lift("#e6c078", 1.25), RED = lift("#c04b52", 1.35), BLUE = lift("#8593a6", 1.35), SAGE = lift("#b4c2ae", 1.3), ROOF = "#8f8a82";
const C = [111, -18], INNER = 31, OUTER = 50, EAVE = 54; // 三日月の棟の中心と、店の壁・外の壁・ひさしの半径
const LOW = 186, HIGH = 292, NORTH = 105; // 外の壁の始まりと終わり、内側の回廊の北の端 (度)

const on = (r, a) => [C[0] + Math.cos((a * Math.PI) / 180) * r, C[1] + Math.sin((a * Math.PI) / 180) * r];
const arc = (r, a0, a1) => { const n = Math.ceil(Math.abs(a1 - a0) / 4); return Array.from({ length: n + 1 }, (_, i) => on(r, a0 + ((a1 - a0) * i) / n)); };
const ring = (r0, r1, a0, a1) => [...arc(r1, a0, a1), ...arc(r0, a1, a0)];

/** 折れ線に沿った壁。絵は端から続けて貼る。side = 1 なら、進む向きの (dz, -dx) の側が表。 */
function skin(b, points, y0, y1, tint, kind = "plain", cell = [4, 4], side = 1, from = 0) {
  let u = from;
  const rows = Math.max(1, Math.round((y1 - y0) / cell[1]));
  points.slice(1).forEach((q, i) => {
    const p = points[i], l = gap(p, q), v = u + l / cell[0];
    if (l > 7) { // 長い壁は、線路のカーブに合わせて少しずつ曲がるので、短く区切る
      const n = Math.ceil(l / 6), cut = Array.from({ length: n + 1 }, (_, k) => lerp(p, q, k / n));
      u = skin(b, cut, y0, y1, tint, kind, cell, side, u);
      return;
    }
    if (l < 0.01) return;
    const f = [[p, y0, u, 0], [q, y0, v, 0], [q, y1, v, rows], [p, y0, u, 0], [q, y1, v, rows], [p, y1, u, rows]], o = side > 0 ? [f[1], f[0], f[2], f[4], f[3], f[5]] : f;
    b.face(kind, o.map(([[x, z], y]) => [x, y, z]), [(side * (q[1] - p[1])) / l, 0, (-side * (q[0] - p[0])) / l], kind === "plain" ? null : o.map((n) => [n[2], n[3]]), tint);
    u = v;
  });
  return u;
}
const closed = (points) => [...points, points[0]];
const turn = (points) => Math.sign(points.reduce((n, a, i) => { const q = points[(i + 1) % points.length]; return n + a[0] * q[1] - q[0] * a[1]; }, 0));
/** 折れ線に沿った、ガラスの手すり。 */
function rail(b, points, y, step = 3) {
  points.slice(1).forEach((q, i) => {
    const p = points[i];
    glazing(b, p, q, y, y + 1.05, step);
  });
}
/** 高さ y の床に植えた木。 */
function plant(b, x, z, size, y, tint = "#5c7f3c") {
  const part = b.part("plain"), begin = part.position.length;
  b.tree(x, z, size, tint);
  for (let i = begin + 1; i < part.position.length; i += 3) part.position[i] += y;
}
/** 葉の塊をいくつか重ねた、街路樹。 */
function bush(b, x, z, size, y, tint) {
  plant(b, x, z, size, y, tint);
  for (const [dx, dz, k] of [[0.32, 0.16, 0.86], [-0.34, -0.1, 0.82], [0.06, -0.32, 0.92], [-0.08, 0.3, 0.76]]) {
    const { position } = b.part("plain"), begin = position.length;
    plant(b, x + dx * size, z + dz * size, size * k, y, tint);
    for (let i = begin; i < begin + 108; i += 3) { position[i] = x; position[i + 1] = y; position[i + 2] = z; } // 幹は1本だけ残す
  }
}
const column = (b, [x, z], r, y0, y1, tint = WHITE) => prism(b, Array.from({ length: 10 }, (_, i) => [x + Math.cos((i / 5) * Math.PI) * r, z + Math.sin((i / 5) * Math.PI) * r]), y0, y1, tint, { under: false });
/** 外の壁に付く、店の名前の板。 */
const board = (text, back, ink, size = 120) => logo(null, 512, 256, (g) => {
  g.fillStyle = back; g.fillRect(0, 0, 512, 256);
  g.textAlign = "center";
  write(g, text, 256, 134, `900 ${size}px Arial,`, ink, 470);
});
const LETTERS = (tint) => logo(null, 1024, 256, (g) => {
  g.textAlign = "center";
  write(g, "LAZONA", 512, 100, "500 176px Futura, 'Century Gothic', Arial,", tint, 1000);
  write(g, "K A W A S A K I   P L A Z A", 512, 220, "400 44px 'Century Gothic', Arial,", tint, 900);
});

/** 大屋根の座標。s は北の端から南へ、d は裏から広場へ向かう距離。 */
const K = (s, d) => [118 + 0.729 * s - 0.685 * d, 82 - 0.685 * s - 0.729 * d];
const LONG = 138, FACE = [-0.685, -0.729];
/** 大屋根の、広場側の縁。まん中がふくらむ。 */
const brim = (s) => 35.5 + 9.5 * Math.sin((Math.PI * s) / LONG);

export function* lazona(b, hang, onRoad) {
  const sign = (...place) => hang(...place, true);
  // ---- 1階と、広場の床 ----
  const south = [[168, -36], [194, -37], [219, -13]], north = [[118, 82], [91, 57], [95, 45], [57, 16]];
  const podium = [...arc(EAVE, LOW, HIGH), ...south, ...north, [49.5, 1], [55, -23]];
  const base = [...arc(OUTER - 1.5, LOW, HIGH), ...south, ...north, [58, 6], [61, -20]];
  prism(b, podium, FLOOR - 1, FLOOR, "#b8b3aa", { side: "#e9e8e3" });
  const way = turn(base), front = arc(OUTER - 1.5, LOW, HIGH);
  skin(b, closed(base), FOOT, FLOOR - 1, YELLOW, "board", [3, 5.4], way);
  skin(b, arc(OUTER - 1.4, LOW, HIGH), FOOT, 1.6, BLUE, "board", [3, 5.4], way);
  for (let a = LOW + 6; a < HIGH - 6; a += 12) skin(b, arc(OUTER - 1.35, a, a + 7), GROUND + 0.2, 3.4, "#8d989d", "glass", [2.6, 3.6], way); // 1階の店
  for (let a = LOW + 3; a < HIGH; a += 9) { const p = on(EAVE - 1.2, a); if (!onRoad(...p)) column(b, p, 0.4, GROUND, FLOOR - 1); }
  // 道に沿った植え込み
  for (let a = LOW + 24; a < HIGH - 4; a += 7) { const p = on(EAVE + 5, a); if (!onRoad(...p) && !onRoad(...on(EAVE + 8, a))) bush(b, ...p, 2.7 + (a % 3) * 0.3, GROUND, a % 2 ? "#5c8a3a" : "#547d36"); }
  yield;

  // ---- 三日月形の棟 ----
  const body = [...arc(OUTER, LOW, HIGH), ...arc(INNER, HIGH, NORTH), [103, 36], [95, 45], [57, 16], [60, 6], [61, -20]];
  for (const y of [F3, F4]) {
    prism(b, body, y - 0.6, y, "#a7a59f", { side: WHITE });
    // 広場を巡る回廊。床の縁が厚い白い帯になる
    prism(b, ring(INNER - 5, INNER, NORTH, HIGH), y - 0.5, y - 0.02, "#b5b1a8", { side: WHITE });
    skin(b, arc(INNER - 5.05, NORTH, HIGH), y - 1.3, y + 0.05, "#efece4", "panel", [2.4, 1.4], -1);
    rail(b, arc(INNER - 4.9, NORTH, HIGH).filter((_, i) => i % 2 === 0), y);
  }
  // 広場の側の店。駅へ抜ける通路の口だけ空ける
  const MOUTH = [152, 183];
  for (const [y0, y1, spans] of [[FLOOR, F3 - 0.6, [[NORTH, MOUTH[0]], [MOUTH[1], HIGH]]], [F3, F4 - 0.6, [[NORTH, HIGH]]]]) for (const [a0, a1] of spans) skin(b, arc(INNER, a0, a1), y0, y1, "#ffffff", "shops", [6, 5], -1);
  for (let a = NORTH + 4; a < HIGH; a += 15) if (a < MOUTH[0] - 1 || a > MOUTH[1] + 1) column(b, on(INNER - 4, a), 0.45, FLOOR, F3 - 0.6);
  const [m0, m1] = MOUTH.map((a) => on(INNER, a));
  for (const [p, q, side] of [[m0, [60, -3], -1], [m1, [61, -20], 1]]) skin(b, [p, q], FLOOR, F3 - 0.6, "#ffffff", "shops", [6, 5], side);
  yield;

  // 通りの側。2階は引っ込んだガラスとテラスの緑、その上に白い板の壁
  skin(b, arc(OUTER - 3, LOW, HIGH), FLOOR, F3 - 0.9, "#dfe6e6", "glass", [3, 4.4], way);
  prism(b, ring(OUTER - 4, OUTER, LOW, HIGH), F3 - 1, F3 - 0.6, WHITE, { top: false });
  skin(b, arc(OUTER, LOW, HIGH), F3 - 1, F4 + 1.8, "#ffffff", "panel", [5, 4.2], way);
  skin(b, arc(OUTER - 0.4, LOW, HIGH), F4, F4 + 1.8, WHITE, "plain", undefined, -way);
  prism(b, ring(OUTER - 0.4, OUTER, LOW, HIGH), F4 + 1.7, F4 + 1.8, WHITE);
  rail(b, arc(EAVE - 0.3, LOW, HIGH).filter((_, i) => i % 2 === 0), FLOOR);
  for (let a = LOW + 2; a < HIGH; a += 2.5) plant(b, ...on(EAVE - 1.4, a), 0.9 + ((a * 7) % 5) * 0.16, FLOOR, ["#6d8f45", "#7f8f3f", "#557a38"][Math.round(a) % 3]);
  // 縦長の窓と、ずらして付いた四角い板
  for (let a = LOW + 8; a < HIGH - 3; a += 11) {
    skin(b, arc(OUTER + 0.05, a, a + 1.9), F3 + 0.7, F4 - 0.2, "#c2d3d6", "glass", [1.7, 2.2], way);
    const [r0, r1, y0, y1] = [OUTER, OUTER + 0.5, F3 + 0.4, F3 + 4.2];
    prism(b, ring(r0, r1, a + 4, a + 8), y0, y1, "#ddd8c9");
  }
  const shop = (material, a, w, h, y, r = OUTER + 0.7) => { const [x, z] = on(r, a), t = (a * Math.PI) / 180; sign(material, w, h, x, y, z, [Math.cos(t), Math.sin(t)]); };
  shop(signboard("gu.svg", 340, 360, "#12298a", 0.02), 222, 3.4, 3.6, F3 + 2.3);
  shop(signboard("zara.svg", 512, 332, "#f4f4f0"), 233, 3.4, 2.2, F3 + 2.3);
  shop(signboard("hm.svg", 512, 361, "#f4f4f0"), 255, 3.4, 2.4, F3 + 2.3);
  yield;

  // 駅に向いた端：低いテラスと、広場へ抜ける通路の口
  for (const [p, q] of [[[60.3, -23.2], [61, -20]], [[60, 0], [57, 16]]]) skin(b, [p, q], FLOOR, F4 + 0.9, WHITE, "panel", [4, 4.2], -way);
  skin(b, [[61, -20], [60, 0]], F3 - 0.8, F4 + 0.9, WHITE, "panel", [4, 4.2], -way);
  for (const [x, z] of [[62.5, -17], [62.6, -12], [62.4, -6], [62, 1], [60.5, 9]]) plant(b, x, z, 1.7, F4);
  // 4階：3枚の扇形の屋根が、それぞれ店の上に反り上がる
  for (const [a0, a1] of [[114, 148], [159, 197], [208, 248]]) {
    skin(b, arc(INNER, a0, a1), F4, 22, "#ffffff", "shops", [6, 5], -1);
    skin(b, arc(45, a0, a1), F4, 22.4, "#cfdcde", "glass", [2.6, 2.8], 1);
    for (const [a, s] of [[a0, -1], [a1, 1]]) skin(b, [on(INNER, a), on(45, a)], F4, 21.9, WHITE, "plain", undefined, s);
    const rows = [[INNER - 2.5, 23.4], [INNER + 3, 22.4], [40, 22], [45, 22.7], [OUTER - 1, 24]], n = 9, a = (i) => a0 - 1 + ((a1 - a0 + 2) * i) / n;
    for (let i = 0; i < n; i++) for (let k = 0; k < rows.length - 1; k++) {
      const [[r0, h0], [r1, h1]] = [rows[k], rows[k + 1]], quad = (drop) => [[r0, h0, i], [r1, h1, i], [r1, h1, i + 1], [r0, h0, i + 1]].map(([r, h, j]) => { const [x, z] = on(r, a(j)); return [x, h - drop, z]; });
      const l = Math.hypot(r1 - r0, h1 - h0), mid = ((a(i) + a(i + 1)) / 2) * (Math.PI / 180), lean = -(h1 - h0) / l, up = (r1 - r0) / l, normal = [Math.cos(mid) * lean, up, Math.sin(mid) * lean];
      const [p, q, r, s] = quad(0), [e, f, g, h] = quad(0.45);
      b.face("plain", [p, r, q, p, s, r], normal, null, ROOF);
      b.face("plain", [e, f, g, e, g, h], normal.map((v) => -v), null, "#e6e3da");
    }
    for (const [r, h, s] of [[INNER - 2.5, 23.4, -1], [OUTER - 1, 24, 1]]) skin(b, arc(r, a0 - 1, a1 + 1), h - 0.75, h + 0.15, "#f7f7f4", "plain", undefined, s);
    for (const [e, s] of [[a0 - 1, -1], [a1 + 1, 1]]) for (let k = 0; k < rows.length - 1; k++) { // 扇の両端の小口
      const [p, q] = [on(rows[k][0], e), on(rows[k + 1][0], e)], t = ((e + s * 90) * Math.PI) / 180, f = [[p, rows[k][1] - 0.6], [q, rows[k + 1][1] - 0.6], [q, rows[k + 1][1] + 0.1], [p, rows[k][1] + 0.1]].map(([[x, z], y]) => [x, y, z]), o = s > 0 ? [f[1], f[0], f[3], f[2]] : f;
      b.face("plain", [o[0], o[1], o[2], o[0], o[2], o[3]], [Math.cos(t), 0, Math.sin(t)], null, "#f7f7f4");
    }
  }
  yield;

  // ---- 北の端の、黄色い壁。LAZONA の文字と、店の名前の板が並ぶ ----
  const w0 = [57, 16], w1 = [95, 45], wl = gap(w0, w1), wn = [-(w1[1] - w0[1]) / wl, (w1[0] - w0[0]) / wl], wall = (t, out = 0) => { const p = lerp(w0, w1, t); return [p[0] + wn[0] * out, p[1] + wn[1] * out]; };
  skin(b, [wall(0, 0.1), wall(1, 0.1)], FOOT, 9.4, BLUE, "board", [3, 4], -1);
  skin(b, [wall(0, 0.1), wall(1, 0.1)], 9.4, 20.2, YELLOW, "board", [4, 4], -1);
  skin(b, [wall(0, -0.4), wall(1, -0.4)], F4, 20.2, YELLOW, "plain", undefined, 1);
  bar(b, wall(0, -0.15), wall(1, -0.15), 0.6, 20.2, 20.4, "#d6d3c8");
  bar(b, wall(0.2, 0.15), wall(1, 0.15), 0.1, 13, 13.7, "#59626a"); // 細い換気の帯
  prism(b, [wall(0, 1.6), wall(0.04, 1.6), wall(0.04, -5), wall(0, -5)], FOOT, 25, WHITE); // 端の高い白い壁
  for (const [t0, t1] of [[0.16, 0.34], [0.46, 0.64]]) { // 1階の入口と、ガラスの庇
    skin(b, [wall(t0, 0.18), wall(t1, 0.18)], GROUND, 3.8, "#a9b4b8", "glass", [2.4, 4.4], -1);
    prism(b, [wall(t0 - 0.02, 0), wall(t1 + 0.02, 0), wall(t1 + 0.02, 2.6), wall(t0 - 0.02, 2.6)], 4.2, 4.4, "#dfe3e2");
  }
  const banner = (material, t, w, h, y) => { const [x, z] = wall(t, 0.25); sign(material, w, h, x, y, z, wn); };
  banner(LETTERS("#2f2c2a"), 0.86, 12, 3, 17);
  banner(LETTERS("#e8ecee"), 0.55, 7, 1.75, 6.6);
  for (const [k, text, back, ink] of [[0, "エースコンタクト", "#f2f2f0", "#c3323c"], [1, "無印良品", "#7a1f2b", "#ffffff"], [2, "ABC-MART", "#f0bf3a", "#c22f2a"], [3, "DAISO", "#f4eef1", "#d7457d"], [4, "sanwa", "#d8336f", "#ffffff"]]) banner(board(text, back, ink, 118), 0.13 + k * 0.125, 5.3, 2.5, 16.4 + k * 0.05);
  yield;

  // ---- 大屋根の棟 ----
  const deep = [K(0, -20), K(LONG, -20), K(LONG, 20), K(0, 20)], top = 24.5;
  skin(b, closed(deep), FLOOR, top, "#d9d8d2", "panel", [5, 4.5], turn(deep));
  prism(b, deep, top - 0.2, top, "#8d8f8c", { walls: false, under: false });
  const steps = Array.from({ length: 13 }, (_, i) => (i * LONG) / 12), edge = (s, back) => K(s, Math.max(21, brim(s) - back));
  for (const [y, back] of [[F3, 9], [F4, 10.5], [22, 12]]) { // 3階から5階の回廊
    prism(b, [...steps.map((s) => edge(s, back)), K(LONG, 20), K(0, 20)], y - 0.6, y, "#b5b1a8", { side: WHITE });
    skin(b, steps.map((s) => edge(s, back - 0.05)), y - 1.3, y + 0.05, "#f1efe8", "panel", [2.4, 1.4]);
    rail(b, steps.map((s) => edge(s, back + 0.1)), y, 3.2);
  }
  for (const [y0, y1] of [[FLOOR, F3 - 0.6], [F3, F4 - 0.6], [F4, 21.4]]) skin(b, [K(0, 20.1), K(LONG, 20.1)], y0, y1, "#ffffff", "shops", [6, 5]);
  const under = 29, over = 30.8, SLOT = [16, 121, 12, 26];
  // 屋根の板。細長い口が空いていて、梁だけが渡る
  const sheet = (points) => prism(b, points, under, over, "#aaa69e", { side: "#f3f3f0", walls: false }), curve = Array.from({ length: 25 }, (_, i) => (i * LONG) / 24);
  sheet([K(0, 0), K(LONG, 0), K(LONG, SLOT[2]), K(0, SLOT[2])]);
  sheet([K(0, SLOT[2]), K(SLOT[0], SLOT[2]), K(SLOT[0], SLOT[3]), K(0, SLOT[3])]);
  sheet([K(SLOT[1], SLOT[2]), K(LONG, SLOT[2]), K(LONG, SLOT[3]), K(SLOT[1], SLOT[3])]);
  sheet([K(0, SLOT[3]), K(LONG, SLOT[3]), ...curve.toReversed().map((s) => K(s, brim(s)))]);
  const outline = [K(0, 0), K(LONG, 0), ...curve.toReversed().map((s) => K(s, brim(s)))], hole = [K(SLOT[0], SLOT[2]), K(SLOT[1], SLOT[2]), K(SLOT[1], SLOT[3]), K(SLOT[0], SLOT[3])];
  skin(b, closed(outline), under, over, "#f5f5f2", "plain", undefined, turn(outline));
  skin(b, closed(hole), under, over, "#e9e7e0", "plain", undefined, -turn(hole));
  for (let s = SLOT[0] + 7.5; s < SLOT[1]; s += 7.5) bar(b, K(s, SLOT[2]), K(s, SLOT[3]), 0.7, under + 0.2, over - 0.1, "#efeee8");
  for (let s = 10; s < LONG; s += 19.6) {
    column(b, K(s, brim(s) - 5), 0.75, FLOOR, under, "#f3f1ea");
    column(b, K(s, 21), 0.5, 22, under, "#f3f1ea");
  }
  yield;

  // ---- 両端の赤い箱。青灰の下の階、淡い帯、赤い壁、外へ開いた軒 ----
  /** faces は、赤ではなく淡い緑にする辺の番号。 */
  function* chest(points, pale) {
    const side = turn(points), n = points.length, normal = (i) => { const p = points[i], q = points[(i + 1) % n], l = gap(p, q); return [(side * (q[1] - p[1])) / l, (-side * (q[0] - p[0])) / l]; };
    points.forEach((p, i) => {
      const e = [p, points[(i + 1) % n]], green = pale.includes(i);
      skin(b, e, FOOT, 9, BLUE, "board", [4, 4], side);
      skin(b, e, 9, 11.8, green ? SAGE : "#dfe3df", green ? "board" : "milk", [2.6, 2.8], side);
      skin(b, e, 11.8, 25.2, green ? SAGE : RED, green ? "board" : "panel", [6, 6.7], side);
    });
    // 軒：上へ行くほど外へ出る
    const lip = points.map((p, i) => { const a = normal((i + n - 1) % n), c = normal(i), k = 1 / (1 + a[0] * c[0] + a[1] * c[1]); return [p[0] + (a[0] + c[0]) * k * 2.2, p[1] + (a[1] + c[1]) * k * 2.2]; });
    points.forEach((p, i) => {
      const j = (i + 1) % n, q = points[j], [x, z] = normal(i), f = [[p[0], 25.2, p[1]], [q[0], 25.2, q[1]], [lip[j][0], 29, lip[j][1]], [lip[i][0], 29, lip[i][1]]], o = side > 0 ? [f[1], f[0], f[3], f[2]] : f;
      b.face("plain", [o[0], o[1], o[2], o[0], o[2], o[3]], [x * 0.87, -0.5, z * 0.87], null, "#d3d6ca");
    });
    prism(b, lip, 29, 29.35, "#f2f2ee", { under: false });
    prism(b, points, 29.36, 29.4, ROOF, { walls: false, under: false });
    yield;
  }
  const bic = [[108, 147], [68, 112], [70, 87], [91, 63], [118, 81], [147, 105]], toy = [[244, 9], [219, -13], [199, -34], [239, -66], [286, -23]];
  yield* chest(bic, [5, 4]);
  yield* chest(toy, [0, 1]);
  /** 箱の面 p→q の、割合 t の所に付く看板。 */
  const onFace = (material, p, q, t, w, h, y, out = 0.25) => { const l = gap(p, q), c = lerp(p, q, t), nx = -(q[1] - p[1]) / l, nz = (q[0] - p[0]) / l, s = (c[0] + nx - 190) ** 2 + (c[1] + nz - 45) ** 2 > (c[0] - 190) ** 2 + (c[1] - 45) ** 2 ? 1 : -1; sign(material, w, h, c[0] + nx * s * out, y, c[1] + nz * s * out, [nx * s, nz * s]); };
  onFace(LETTERS("#efe7e2"), bic[1], bic[2], 0.5, 18, 4.5, 20.5);
  onFace(board("BIC CAMERA", "#c22a30", "#ffffff", 84), bic[0], bic[1], 0.72, 8, 1.8, 5.2);
  onFace(LETTERS("#efe7e2"), bic[0], bic[1], 0.8, 14, 3.5, 21);
  for (const [t, text, back, ink] of [[0.16, "BIC CAMERA", "#f3f3f1", "#c22a30"], [0.36, "UNIQLO", "#c8242c", "#ffffff"], [0.54, "LOFT", "#f2c62e", "#26282a"]]) onFace(board(text, back, ink, 84), bic[0], bic[1], t, 7, 3.5, 18.6);
  for (const [p, q, t0, t1] of [[bic[0], bic[1], 0.5, 0.95], [bic[1], bic[2], 0.1, 0.9], [bic[2], bic[3], 0.1, 0.7]]) { // 1階の店
    const l = gap(p, q), o = [-(p[1] - q[1]) / l * 0.1, (p[0] - q[0]) / l * 0.1], [a, c] = [lerp(p, q, t0), lerp(p, q, t1)].map(([x, z]) => [x + o[0], z + o[1]]);
    skin(b, [a, c], GROUND, 3.9, "#a9b4b8", "glass", [2.6, 4.5], turn(bic));
  }
  // デッキの北の端のエレベーターと、上の屋根
  b.box(70, GROUND, 71.6, 2.2, 11.4, 2.6, "#f4f5f2", "panel", [3, 3]);
  b.box(70, GROUND + 11.4, 71.6, 2.7, 0.3, 3.1, "#c9cdcb");
  // 赤い壁の細い窓と、角に重なるバルコニー
  for (const [[p, q], ts] of [[[bic[0], bic[1]], [0.06, 0.26, 0.45, 0.64, 0.93]], [[toy[2], toy[3]], [0.3, 0.7]], [[toy[3], toy[4]], [0.28, 0.62]]]) for (const t of ts) for (const y of [13.6, 17.6, 21.6]) {
    const l = gap(p, q), m = lerp(p, q, t), d = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], nx = -d[1], nz = d[0], s = (m[0] + nx - 190) ** 2 + (m[1] + nz - 45) ** 2 > (m[0] - 190) ** 2 + (m[1] - 45) ** 2 ? 0.06 : -0.06, a = [m[0] - d[0] + nx * s, m[1] - d[1] + nz * s], c = [m[0] + d[0] + nx * s, m[1] + d[1] + nz * s];
    skin(b, [a, c], y, y + 2.1, "#59454a", "glass", [2, 2.1], s > 0 ? -1 : 1);
  }
  for (const [p, q] of [[bic[0], bic[5]], [toy[4], toy[0]]]) for (const y of [12.2, 16.4, 20.6]) {
    const l = gap(p, q), u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], v = p === bic[0] ? [-u[1], u[0]] : [u[1], -u[0]], s = (p[0] + v[0] - 190) ** 2 + (p[1] + v[1] - 45) ** 2 > (p[0] - 190) ** 2 + (p[1] - 45) ** 2 ? 1 : -1, at = (a, o) => [p[0] + u[0] * a + v[0] * o * s, p[1] + u[1] * a + v[1] * o * s];
    prism(b, [at(0.2, 0), at(9, 0), at(9, 2), at(0.2, 2)], y, y + 1.4, "#93a596");
  }

  // ---- 裏の低い棟と、立体駐車場 ----
  const rear = [[118, 82], [147, 105], [165, 112], [265, 8], [244, 9], [219, -13]];
  skin(b, closed(rear), FOOT, 24, "#d8d8d3", "panel", [5, 4.5], turn(rear));
  prism(b, rear, 23.8, 24, "#98958c", { walls: false, under: false });
  for (let s = 10; s < 128; s += 12) for (const d of [-14, -26]) { const [x, z] = K(s, d); b.box(x, 24, z, 5 + (s % 5), 1.6 + ((s + d) % 3) * 0.5, 4.5, ["#b9bdbb", "#a9aeac", "#c9c6bd"][Math.abs(s + d) % 3]); }
  for (let s = 14; s < 124; s += 7.5) prism(b, [K(s, -3), K(s + 6.9, -3), K(s + 6.9, -9), K(s, -9)], 24.6, 24.9, "#6f8d90"); // 天窓
  yield;
  const parking = [[306, 25], [246, 81], [230, 100], [173, 162], [155, 173], [127, 147], [140, 133], [165, 112], [265, 8], [287, -12]], level = 21;
  skin(b, closed(parking), FOOT, 3.2, "#e6e5e0", "panel", [5, 4], turn(parking));
  skin(b, closed(parking), 3.2, level, "#f0efea", "storeys", [8, 3.55], turn(parking));
  prism(b, parking, level - 1.1, level - 1, "#a29f97", { walls: false, under: false });
  skin(b, closed(parking), level - 1, level, "#dcdbd5", "plain", undefined, -turn(parking));
  // 屋上に止まっている車
  for (let k = 0; k < 90; k++) {
    const t = ((k * 37) % 90) / 90, row = [6, 14, 30, 38][k % 4], c = lerp([293, 0], [150, 150], 0.04 + t * 0.88), v = [0.724, 0.69], p = [c[0] + v[0] * (row - 8), c[1] + v[1] * (row - 8)], q = [p[0] + v[0] * 4.4, p[1] + v[1] * 4.4];
    if (row > 20 && (t < 0.12 || t > 0.8)) continue;
    if (![p, q].every((c) => [[2, 0], [-2, 0], [0, 2], [0, -2]].every(([x, z]) => inside([c[0] + x, c[1] + z], parking)))) continue;
    const tint = ["#e8e9e8", "#2f3336", "#a9aeb1", "#5b6f86", "#7e2f33"][k % 5];
    bar(b, p, q, 1.75, level - 0.75, level - 0.05, tint);
    bar(b, lerp(p, q, 0.22), lerp(p, q, 0.82), 1.5, level - 0.05, level + 0.5, "#39444a");
  }
  yield;

  // ---- 広場。人工芝の円、石の床の帯、舞台と大きな画面、日よけ ----
  const disc = (r, n = 40) => Array.from({ length: n }, (_, i) => on(r, (i * 360) / n));
  prism(b, disc(25.5), FLOOR, FLOOR + 0.03, "#9b8677", { walls: false, under: false });
  prism(b, disc(17), FLOOR + 0.03, FLOOR + 0.06, "#86b06a", { walls: false, under: false });
  for (const d of [-7, 0, 7]) bar(b, on(26, 181 + d), on(17.5, 181 + d * 1.4), 0.5, FLOOR + 0.03, FLOOR + 0.05, "#5b5650", { under: false, walls: false });
  const MID = 78, near = brim(MID);
  for (const [d, h, w] of [[3.4, 0.35, 19], [2.2, 0.7, 16]]) prism(b, [K(MID - w / 2, near - 8), K(MID + w / 2, near - 8), K(MID + w / 2 - 2, near + d), K(MID - w / 2 + 2, near + d)], FLOOR, FLOOR + h, "#e4e0d6", { under: false });
  for (const s of [-6.4, 6.4]) column(b, K(MID + s, near - 3), 0.35, FLOOR, FLOOR + 12, STEEL);
  bar(b, K(MID - 6, near - 3), K(MID + 6, near - 3), 0.7, FLOOR + 4.2, FLOOR + 11.4, "#25292c");
  const screen = logo(null, 512, 320, (g) => {
    const sky = g.createLinearGradient(0, 0, 512, 320);
    for (const [at, tint] of [[0, "#2c7fb8"], [0.55, "#e9a6bf"], [1, "#f3d27a"]]) sky.addColorStop(at, tint);
    g.fillStyle = sky; g.fillRect(0, 0, 512, 320);
    g.textAlign = "center";
    write(g, "LAZONA", 256, 150, "bold 104px Arial,", "#ffffff", 480);
    write(g, "Rufa Plaza", 256, 236, "40px Arial,", "#ffffff", 480);
  });
  const [sx, sz] = K(MID, near - 2.6);
  sign(screen, 11.2, 6.6, sx, FLOOR + 7.8, sz, FACE);
  for (const [r, a] of [[23, 205], [23.5, 216], [22.5, 227], [23, 240], [22.5, 138], [23, 149]]) { // 日よけの傘とテーブル
    const [x, z] = on(r, a), y = FLOOR + 2.3;
    for (let i = 0; i < 8; i++) {
      const [p, q] = [i, i + 1].map((k) => [x + Math.cos((k / 4) * Math.PI) * 1.7, y, z + Math.sin((k / 4) * Math.PI) * 1.7]), t = ((i + 0.5) / 4) * Math.PI, n = [Math.cos(t) * 0.35, 0.94, Math.sin(t) * 0.35];
      b.face("plain", [p, [x, y + 0.7, z], q], n, null, "#f3f1ea");
      b.face("plain", [p, q, [x, y + 0.7, z]], n.map((v) => -v), null, "#c9c6bd");
    }
    b.box(x, FLOOR, z, 0.07, 2.9, 0.07, STEEL);
    b.box(x, FLOOR + 0.7, z, 1.1, 0.05, 1.1, "#eceae4");
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) b.box(x + dx, FLOOR, z + dz, 0.4, 0.45, 0.4, "#d9d6ce");
  }
  for (const [r, a] of [[24, 211], [24, 233], [24, 247], [24, 143], [24, 156]]) bush(b, ...on(r, a), 2.6, FLOOR, "#56793a");
  // 広場の南の縁の手すり
  glazing(b, on(EAVE, HIGH), [168, -36], FLOOR, FLOOR + 1.05, 3);
  glazing(b, [168, -36], [194, -37], FLOOR, FLOOR + 1.05, 3);
}

/** 広場の床の輪郭。plaza.js が、デッキの手すりを開ける所と、下に木を立てない所の判定に使う。 */
export const PLAZA = [...arc(EAVE, LOW, HIGH), [168, -36], [194, -37], [219, -13], [118, 82], [91, 57], [95, 45], [57, 16], [49.5, 1], [55, -23]];
