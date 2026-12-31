// 矢向・鹿島田・尻手の駅舎と駅前。形と色は駅前と空からの写真に合わせ、寸法は写真の人や柱から見積もったもの。
// 座標は x = 線路からの横位置（左が正）、y = 足元の地面からの高さ、z = 駅の中心からの距離。会社の標章は入れない。
import * as THREE from "three";
import { STEEL, bar, flight, glazing, lerp, logo, prism, rectangle, upright, write } from "./plaza.js?v=90";
import { drinks } from "./drinks.js?v=90";
import { sellers } from "./sellers.js?v=90";
import { mat } from "./shukugawara.js?v=90";
import { wickets } from "./wickets.js?v=90";

const GROUND = -0.6, TOP = 1.1, FLOOR = GROUND + 0.08;
const DARK = "#3c4a52";

/** 範囲で指定する箱。 */
const boxes = (b) => (x0, x1, y0, y1, z0, z1, tint, kind, bay) => b.box((x0 + x1) / 2, y0, (z0 + z1) / 2, Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0), tint, kind, bay);
/** 丸い柱。 */
const column = (b, x, z, r, y0, y1, tint = "#eceeec") => prism(b, Array.from({ length: 12 }, (_, i) => [x + Math.cos((i / 6) * Math.PI) * r, z + Math.sin((i / 6) * Math.PI) * r]), y0, y1, tint, { under: false, top: false });
/** 文字だけの看板。lines は [文字, x, y, 大きさ, 色, 幅]。 */
const board = (w, h, back, lines, extra) => logo(null, w, h, (g) => {
  g.fillStyle = back; g.fillRect(0, 0, w, h);
  extra?.(g);
  for (const [text, x, y, size, ink, width] of lines) write(g, text, x, y, `bold ${size}px`, ink, width);
});
const bank = () => board(512, 128, "#20386f", [["ATM", 150, 68, 92, "#ffffff", 220]]);

/** 片流れの屋根の棟。高さは z0 で h0、z1 で h1。low は壁の下の端で、back は x1 の側、ends は [z0, z1] の側の壁だけを、別の高さから始める。 */
function shed(b, x0, x1, z0, z1, h0, h1, wall, trim, low = GROUND, { back = low, ends = [low, low] } = {}) {
  const roof = [[x0, h0, z0], [x1, h0, z0], [x1, h1, z1], [x0, h1, z1]], n = Math.hypot(z1 - z0, h1 - h0), uv = (z, y) => [z / 3, y / 2.8];
  for (const [x, s] of [[x0, -1], [x1, 1]]) {
    const y = s > 0 ? back : low, f = [[x, y, z0], [x, y, z1], [x, h1, z1], [x, h0, z0]], o = s < 0 ? f : [f[1], f[0], f[3], f[2]];
    b.face("board", [o[0], o[1], o[2], o[0], o[2], o[3]], [s, 0, 0], [0, 1, 2, 0, 2, 3].map((i) => uv(o[i][2], o[i][1])), wall);
  }
  upright(b, [x0, z0], [x1, z0], ends[0], h0, [0, -1], wall, "board", [(x1 - x0) / 3, (h0 - ends[0]) / 2.8]);
  upright(b, [x0, z1], [x1, z1], ends[1], h1, [0, 1], wall, "board", [(x1 - x0) / 3, (h1 - ends[1]) / 2.8]);
  b.face("plain", [roof[0], roof[2], roof[1], roof[0], roof[3], roof[2]], [0, (z1 - z0) / n, -(h1 - h0) / n], null, "#b9c0be");
  // 屋根の縁の、緑の笠木
  const steps = 6;
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps, z = z0 + (z1 - z0) * t, y = h0 + (h1 - h0) * t;
    for (const x of [x0, x1]) b.box(x, y - 0.1, z, 0.16, 0.2 + Math.abs(h1 - h0) / steps, (z1 - z0) / steps + 0.02, trim);
  }
  for (const [z, h] of [[z0, h0], [z1, h1]]) b.box((x0 + x1) / 2, h - 0.08, z, x1 - x0 + 0.16, 0.2, 0.16, trim);
}

// ---------- 矢向 ----------
/** 駅前広場に向いた白い駅舎。左に窓の無い棟、中央に互い違いの片流れ屋根と庇、右に長い板張りの壁と店が並ぶ。 */
export function* yako(b, sign) {
  const box = boxes(b), WHITE = "#f4f4f0", POST = "#efe9da", TRIM = "#5f9a83", BACK = -10.2, F = -18.6, CEIL = GROUND + 3, HEAD = 4, STAIR = -13.6;
  box(-22.4, BACK, GROUND, FLOOR, 55.5, 86, "#8d9092");
  // 左の棟
  shed(b, -20, BACK, 55.8, 63, 4.6, 4.9, WHITE, "#cfd3cf");
  for (const [z, w] of [[62.3, 0.16], [61.9, 0.12]]) box(-20.2, -20.04, GROUND, 5.6, z - w / 2, z + w / 2, "#dfe0da"); // 雨どい
  // 中央の、互い違いに傾いた2つの棟。右の棟の側面が見えるように高さを変える
  shed(b, F + 1.2, BACK, 63, 69.4, 7.4, 6, WHITE, TRIM, CEIL, { back: HEAD, ends: [CEIL, HEAD] });
  shed(b, F + 0.5, BACK, 69.4, 75.2, 6, 7, "#f1f0ea", TRIM, CEIL, { back: HEAD, ends: [HEAD, CEIL] });
  for (const [z0, z1] of [[63, 66.4], [72.2, 75.2]]) box(BACK - 0.06, BACK, CEIL, HEAD, z0, z1, WHITE); // ホームへ上がる階段の上は、天井を高くする
  for (const z of [66.4, 72.2]) box(STAIR, BACK, CEIL - 0.04, HEAD, z - 0.05, z + 0.05, WHITE);
  box(STAIR - 0.05, STAIR + 0.05, CEIL - 0.04, HEAD, 66.4, 72.2, WHITE);
  box(STAIR, BACK, HEAD, HEAD + 0.05, 66.4, 72.2, "#e4e3dc");
  box(BACK - 0.2, -9.7, GROUND, TOP, 66.4, 72.2, "#c9c7c0");
  for (const [x, z, y] of [[F + 1.2, 66.4, 4.3], [F + 0.5, 72.4, 4.2]]) { // 緑のがらり
    box(x - 0.08, x, y, y + 0.55, z - 0.85, z + 0.85, "#4f8f78");
    for (let k = 0; k < 4; k++) box(x - 0.11, x, y + 0.07 + k * 0.13, y + 0.11 + k * 0.13, z - 0.8, z + 0.8, "#9cc4b3");
  }
  // 右へ長く続く板張りの壁
  shed(b, -20, F + 0.6, 68, 75.2, 4.3, 4.4, "#efeee8", TRIM, CEIL);
  shed(b, -20, BACK, 75.2, 86, 4.4, 4.55, "#efeee8", TRIM, CEIL);
  for (const [x0, x1, z0, z1] of [[-20, STAIR, 63, 86], [STAIR, BACK, 63, 66.4], [STAIR, BACK, 72.2, 86]]) box(x0, x1, CEIL - 0.04, CEIL, z0, z1, "#e4e3dc");
  // 庇と看板
  box(-23, -19.9, CEIL, CEIL + 0.12, 61.6, 69.2, "#dedfd9");
  box(-23.25, -19.9, CEIL + 0.95, CEIL + 1.1, 61.4, 69.4, "#4b5457");
  for (let z = 61.6; z < 69.4; z += 0.32) box(-23.35, -23.2, CEIL + 0.93, CEIL + 1.12, z, z + 0.16, "#59646a"); // 波板の縁
  box(-23, -22.8, CEIL + 0.1, CEIL + 0.95, 61.6, 69.2, "#f7f8f5");
  for (const z of [61.6, 69.1]) box(-23, -20, CEIL + 0.1, CEIL + 0.95, z, z + 0.1, "#f7f8f5");
  sign(board(2048, 230, "#f7f8f5", [["矢向駅", 90, 88, 122, "#1b1f20", 470], ["Yakō Station", 96, 184, 56, "#1b1f20", 470]], (g) => { g.fillStyle = "#e08a2e"; g.fillRect(760, 196, 1288, 12); }), 7.5, 0.84, -23.03, CEIL + 0.52, 65.4, [-1, 0]);
  for (const [x, z] of [[-22.7, 61.9], [-22.7, 65.4], [-22.7, 69], [-19.8, 73.2], [-19.8, 77.4], [-19.8, 81.6], [-19.8, 85.7]]) box(x - 0.13, x + 0.13, GROUND, CEIL, z - 0.13, z + 0.13, POST);
  yield;
  // 銀行の窓口と、奥の壁
  for (const [z, i] of [[63.9, 0], [65.5, 1]]) {
    box(-18.4, -16, FLOOR, CEIL, z - 0.7, z + 0.7, i ? "#2d4684" : "#e8ebea");
    box(-18.46, -18.4, FLOOR + 0.1, FLOOR + 2.1, z - 0.5, z + 0.5, "#86a4ae");
    sign(bank(), 1.3, 0.36, -18.48, FLOOR + 2.45, z, [-1, 0]);
  }
  box(-16, BACK, GROUND, CEIL, 63, 66.4, WHITE);
  // 改札口。開口の奥に改札機が並び、階段でホームへ上がる
  const LINE = -13.6;
  wickets(b, { along: "x", from: LINE - 1.4, dir: 1, across: [66.5, 72.1], y: FLOOR, guide: 69.5 });
  flight(b, [-13.3, 69.5], [-10.3, 69.5], 4.6, FLOOR, TOP);
  for (const z of [65, 69.5, 74, 79, 84]) box(-17, -15, CEIL - 0.12, CEIL - 0.05, z - 0.07, z + 0.07, "#ffffff", "tube");
  mat(b, -21.7, -15.2, 69.35, 69.65, FLOOR + 0.012, "guideX", 0.3);
  mat(b, -22, -21.7, 57, 86, FLOOR + 0.012, "guideZ", 0.3);
  mat(b, -22, -21.7, 69.35, 69.65, FLOOR + 0.015, "tactile", 0.3);
  box(-13.7, BACK, GROUND, CEIL, 72.2, 86, "#e9e7df");
  sellers(b, { x: -13.7, out: -1, y: FLOOR, z: 73.9, count: 3 }); // 券売機
  // 店。暗い開口とガラス戸、棚の明かり
  box(-17.4, -13.7, GROUND, CEIL, 75.8, 86, "#d9cdb9");
  glazing(b, [-17.5, 82], [-17.5, 76.2], FLOOR, FLOOR + 2.5, 1.5);
  box(-17.46, -17.4, FLOOR + 0.2, FLOOR + 2.3, 76.4, 81.8, "#2c3335");
  for (let y = 0; y < 4; y++) for (let k = 0; k < 9; k++) box(-17.49, -17.46, FLOOR + 0.35 + y * 0.48, FLOOR + 0.6 + y * 0.48, 76.6 + k * 0.58, 77.05 + k * 0.58, ["#c8553f", "#e2c04c", "#5c9b68", "#e8e6de", "#4f7fae"][(k * 3 + y * 2) % 5]);
  box(-17.6, -17.4, FLOOR + 2.5, CEIL, 76, 82, "#f1f1ec");
  for (const [z, tint] of [[83, "#b84a3e"], [84.4, "#dfe3e6"]]) { box(-17.46, -17.4, FLOOR + 0.9, FLOOR + 2.1, z - 0.5, z + 0.5, "#4e5456"); box(-17.48, -17.4, FLOOR + 0.96, FLOOR + 2.04, z - 0.44, z + 0.44, tint); }
  // 郵便ポストと自動販売機
  box(-23.4, -22.4, GROUND + 0.7, GROUND + 1.75, 58.6, 59.7, "#cf2a23");
  box(-23.1, -22.7, GROUND, GROUND + 0.7, 58.95, 59.35, "#2b2e30");
  box(-23.42, -23.4, GROUND + 1.42, GROUND + 1.5, 58.8, 59.5, "#2b2e30");
  drinks(b, (face, w, h, x, y, z, facing) => sign(face, w, h, x, y, z, { "x-": [-1, 0], "z+": [0, 1], "z-": [0, -1] }[facing]), -20.55, GROUND, 57.15, "x-", "red");
  for (let k = 0; k < 12; k++) box(-21.05, -21.03, GROUND + 0.95 + (k % 3) * 0.27, GROUND + 1.12 + (k % 3) * 0.27, 56.76 + Math.floor(k / 3) * 0.21, 56.88 + Math.floor(k / 3) * 0.21, ["#c8382f", "#2f6fb0", "#e0a526", "#2f8a57"][k % 4]);
}

// ---------- 鹿島田 ----------
/** 膜の屋根。p から q へ、布を張ったように波打つ。 */
function membrane(b, p, q, w, y, bay = 4.6) {
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(l / bay)) * 6, v = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l], M = 6, up = new THREE.Vector3(), side = new THREE.Vector3();
  const at = (i, j) => { const c = lerp(p, q, i / n), t = (j / M) * 2 - 1, h = 1.15 * (1 - t * t) + 0.5 * Math.abs(Math.sin((i / 6) * Math.PI)) * (0.35 + Math.abs(t)); return [c[0] + v[0] * t * (w / 2), y + h, c[1] + v[1] * t * (w / 2)]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < M; j++) {
    const f = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
    up.set(...f[2]).sub(side.set(...f[0]));
    const m = side.set(...f[1]).sub(new THREE.Vector3(...f[3])).cross(up).normalize();
    const flip = m.y < 0, o = flip ? [f[0], f[1], f[2], f[0], f[2], f[3]] : [f[0], f[2], f[1], f[0], f[3], f[2]];
    if (flip) m.negate();
    b.face("plain", o, m.toArray(), null, "#f4f6f5");
    b.face("plain", [o[0], o[2], o[1], o[3], o[5], o[4]], m.clone().negate().toArray(), null, "#dfe4e3");
  }
  for (let i = 0; i <= n; i += 6) for (const s of [-1, 1]) { const c = lerp(p, q, i / n); b.box(c[0] + v[0] * s * (w / 2 - 0.15), y - 3, c[1] + v[1] * s * (w / 2 - 0.15), 0.14, 3.05, 0.14, STEEL); }
}

/** 線路をまたぐ箱形の駅舎。階段の上に段々の屋根が下り、川崎寄りに白い膜屋根の通路と、東西の出入口が付く。 */
export function* kashimada(b, sign, plate, onRoad) {
  const box = boxes(b), WALL = "#dfe1e0", TRIM = "#eff0ee", ROOF = "#8f908e", LOW = 7.1, HIGH = 12.3, Z0 = 43, Z1 = 71, DECK = 6.75;
  // 駅舎の壁。横長の窓が、格子に区切られて並ぶ
  for (const s of [-1, 1]) {
    const x = s * 12, n = [s, 0], wall = (z0, z1, y0, y1, kind = "panel", tint = WALL) => upright(b, [x, z0], [x, z1], y0, y1, n, tint, kind, [Math.max(1, Math.round((z1 - z0) / 3)), Math.max(1, Math.round((y1 - y0) / 2.4))]);
    wall(Z0, Z1, 6.3, 8.2);
    wall(Z0, Z1, 10.9, HIGH);
    wall(Z0, 45.5, 8.2, 10.9);
    wall(61.5, 65.5, 8.2, 10.9);
    for (const [z0, z1] of [[45.5, 61.5], [65.5, Z1]]) {
      box(x - s * 0.1, x - s * 0.08, 8.2, 10.9, z0, z1, "#ffffff", "pane");
      for (let z = z0; z <= z1 + 0.01; z += 1.6) box(x - s * 0.1, x + s * 0.04, 8.2, 10.9, z - 0.05, z + 0.05, TRIM);
      for (const y of [8.2, 9.1, 10, 10.82]) box(x - s * 0.1, x + s * 0.04, y, y + 0.08, z0, z1, TRIM);
    }
  }
  for (const [x0, x1, y0, y1] of [[-12, -3.9, 6.3, HIGH], [3.9, 12, 6.3, HIGH], [-3.9, 3.9, 6.3, DECK], [-3.9, 3.9, DECK + 3, HIGH]]) upright(b, [x0, Z1], [x1, Z1], y0, y1, [0, 1], WALL, "panel", [Math.round((x1 - x0) / 3), Math.max(1, Math.round((y1 - y0) / 3))]); // 改札の開口をあける
  for (const [z, s] of [[Z0, -1]]) {
    for (const [x0, x1, y0] of [[-12, -10.2, 6.3], [-10.2, -8.1, 9.3], [-8.1, 4.4, 6.3], [4.4, 6.4, 9.3], [6.4, 12, 6.3]]) upright(b, [x0, z], [x1, z], y0, HIGH, [0, s], WALL, "panel", [Math.max(1, Math.round((x1 - x0) / 3)), y0 > 9 ? 1 : 2]); // ホームの階段が着く所をあける
    for (const [x0, x1] of [[-3.6, 1.2]]) box(x0, x1, 8.4, 10.6, z - 0.03, z + 0.03, "#3d4a51");
  }
  prism(b, rectangle(-12, 12, Z0, Z1), HIGH - 0.5, HIGH - 0.4, ROOF, { walls: false, under: false });
  for (const [x0, x1, z0, z1] of [[-12.25, 12.25, Z0 - 0.25, Z0 + 0.15], [-12.25, 12.25, Z1 - 0.15, Z1 + 0.25], [-12.25, -11.85, Z0, Z1], [11.85, 12.25, Z0, Z1]]) box(x0, x1, HIGH - 0.55, HIGH + 0.12, z0, z1, TRIM);
  box(-12, 12, HIGH - 0.4, HIGH - 0.25, 56.9, 57.1, "#a6a7a5");
  yield;
  // ホームへ下りる階段の上の、段々の屋根
  for (const [x0, x1] of [[2.2, 7], [-10.8, -5.8]]) for (const [z0, z1, y] of [[35.6, 43, 10.1], [28, 36, 7.9]]) {
    box(x0, x1, y, y + 1, z0, z1, TRIM);
    box(x0 + 0.3, x1 - 0.3, y + 1, y + 1.03, z0 + 0.3, z1 - 0.3, "#6f7070");
    for (const x of [x0 + 0.08, x1 - 0.08]) {
      box(x - 0.05, x + 0.05, y - 2.2, y - 0.75, z0, z1, WALL);
      box(x - 0.03, x + 0.03, y - 0.75, y, z0, z1, DARK);
      for (let z = z0 + 0.1; z < z1; z += 1.5) box(x - 0.06, x + 0.06, y - 0.75, y, z - 0.05, z + 0.05, TRIM);
    }
  }
  yield;
  // 東西の通路と、膜の屋根
  const passage = rectangle(-16.4, 13, Z1, 77.6), walk = [[4.7, 77.6], [4.7, 125], [8.9, 125], [8.9, 101], [11, 100], [12.6, 98.2], [13.1, 96], [12.6, 93.8], [11, 92], [8.9, 91], [8.9, 77.6]];
  for (const deck of [passage, walk]) prism(b, deck, DECK - 0.85, DECK, "#c7c8c3", { side: "#e4e6e4" });
  membrane(b, [-16.4, 74.3], [13, 74.3], 6.8, DECK + 3);
  membrane(b, [6.8, 78], [6.8, 125], 4.6, DECK + 3);
  const rail = (p, q) => { glazing(b, p, q, DECK, DECK + 1.1, 1.6); bar(b, p, q, 0.08, DECK + 1.1, DECK + 1.18, STEEL); };
  rail([-13, 77.5], [4.7, 77.5]);
  rail([4.8, 77.6], [4.8, 125]);
  rail([8.8, 77.6], [8.8, 91]);
  for (let i = 3; i < 10; i++) rail(walk[i], walk[i + 1] ?? walk[0]);
  for (const s of [-1, 1]) glazing(b, [s * 4.4, Z1 + 0.1], [s * 11.6, Z1 + 0.1], DECK, DECK + 3, 1.8);
  for (let z = 82; z < 125; z += 10.5) if (!onRoad(6.8, z)) column(b, 6.8, z, 0.62, GROUND, DECK - 0.85);
  if (!onRoad(11, 96)) column(b, 10.6, 96, 0.62, GROUND, DECK - 0.85);
  for (const x of [-15.6, 12.2]) for (const z of [72, 76.8]) if (!onRoad(x, z)) column(b, x, z, 0.4, GROUND, DECK - 0.85);
  yield;
  // 東口。広い階段と、白い板に付いた駅名
  flight(b, [11, 89], [11, 77.4], 3.5, GROUND, DECK, "#cdc6b4");
  for (const x of [9, 13]) {
    box(x - 0.14, x + 0.14, GROUND, 5, 87.6, 89.4, WALL);
    const f = [[x, GROUND, 87.6], [x, GROUND, 77.6], [x, DECK + 1.2, 77.6], [x, 2.2, 87.6]];
    for (const s of [-1, 1]) { const o = s < 0 ? f.toReversed() : f; b.face("plain", [o[0], o[1], o[2], o[0], o[2], o[3]], [s, 0, 0], null, "#d9d6cb"); }
  }
  box(8.86, 13.14, 2.7, 5, 88.5, 89.5, "#e6e8e8");
  box(9.4, 12.6, 3.25, 4.25, 89.5, 89.62, "#25292b");
  sign(board(1024, 256, "#f7f8f5", [["鹿島田駅", 40, 134, 150, "#17191a", 560], ["Kashimada", 640, 88, 66, "#17191a", 350], ["Station", 640, 170, 66, "#17191a", 350]]), 3.04, 0.8, 11, 3.75, 89.64, [0, 1]);
  // 無人の窓口と、エレベーターの塔
  if (!onRoad(6.9, 91)) {
    box(5.5, 8.3, GROUND, GROUND + 2.5, 86.6, 90.2, "#c3cacc");
    box(5.45, 8.35, GROUND + 0.3, GROUND + 2.1, 86.9, 90.26, "#88a0a8");
    box(5.4, 8.4, GROUND + 2.2, GROUND + 2.8, 86.5, 90.34, "#263f86");
    sign(bank(), 1.6, 0.45, 6.9, GROUND + 2.5, 90.36, [0, 1]);
  }
  const tower = (x, z, out) => {
    box(x - 1.5, x + 1.5, GROUND, DECK + 4.2, z - 1.5, z + 1.5, "#e6e9e9", "panel", [1.5, 1.6]);
    box(x - 1.6, x + 1.6, DECK + 4.2, DECK + 4.4, z - 1.6, z + 1.6, TRIM);
    b.box(x + out * 1.5, GROUND + 2.6, z, 0.06, DECK + 0.8, 0.8, "#2f3b42");
    b.box(x + out * 1.5, GROUND, z, 0.08, 2.2, 1.3, "#6f777a");
  };
  if (!onRoad(10.6, 103.6)) tower(10.6, 103.6, 1);
  tower(-14.8, 72.6, -1);
  // 西口。丸い屋根の付いた階段が、通路から川崎寄りへ下りる
  flight(b, [-14.7, 90.5], [-14.7, 77.4], 2.8, GROUND, DECK, "#c4c3bc");
  for (let i = 0; i < 9; i++) for (let j = 0; j < 6; j++) {
    const at = (t, a) => { const u = (a / 6) * Math.PI; return [-14.7 - Math.cos(u) * 1.75, GROUND + 2.5 + (DECK + 0.6 - GROUND) * (1 - t / 9) + Math.sin(u) * 0.8, 77.4 + (13.6 * t) / 9]; };
    const m = ((j + 0.5) / 6) * Math.PI, f = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], n = new THREE.Vector3(-Math.cos(m) * 0.5, Math.sin(m), 0.45).normalize();
    b.face("plain", [f[0], f[1], f[2], f[0], f[2], f[3]], n.toArray(), null, "#f1f3f2");
    b.face("plain", [f[0], f[2], f[1], f[0], f[3], f[2]], n.negate().toArray(), null, "#d6dad9");
  }
  sign(board(1024, 200, "#f7f8f5", [["鹿島田駅", 60, 104, 136, "#17191a", 520], ["Kashimada Station", 610, 106, 46, "#17191a", 380]]), 5.6, 1.1, -12.06, 11.6, 57, [-1, 0]);
}

// ---------- 尻手 ----------
/** 切妻の駅舎（entrances.js の groundHouse）に、緑の縁取り・窓口・塀を足し、盛土の上のホームへ上がる建屋と石積みを作る。 */
export function* shitte(b, sign, plate, onRoad) {
  const box = boxes(b), GREEN = "#2f7a59", NAVY = "#36465c", EAVES = GROUND + 3.9, [X0, X1, Z0, Z1] = [10.4, 18, 44, 62];
  // 軒の緑の縁取りと、雨どい
  for (const x of [X0 - 0.66, X1 + 0.66]) box(x - 0.06, x + 0.06, EAVES - 0.16, EAVES + 0.04, Z0 - 0.6, Z1 + 0.6, GREEN);
  box(X0 - 0.7, X1 + 0.7, EAVES - 0.16, EAVES + 0.02, Z0 - 0.68, Z0 - 0.56, GREEN);
  box(X0 - 0.6, X1 + 0.6, EAVES - 0.5, EAVES - 0.16, Z0 - 0.5, Z0, "#f3ecd8");
  for (const [x, z] of [[X1 + 0.5, Z0 - 0.3], [X0 + 0.1, Z0 - 0.3]]) box(x - 0.06, x + 0.06, GROUND, EAVES - 0.2, z - 0.06, z + 0.06, "#f1ead6");
  for (const x of [X1 - 0.4, X1 + 1.42]) for (let z = 45.2; z < 57; z += 3.86) box(x - 0.17, x + 0.17, GROUND, GROUND + 0.4, z - 0.17, z + 0.17, GREEN); // 柱の足元
  // 妻の壁の駅名
  sign(board(1024, 256, "#f7f8f5", [["尻手駅", 170, 92, 124, "#17191a", 470], ["Shitte Station", 176, 192, 56, "#17191a", 470]], (g) => {
    g.fillStyle = "#e7b43a"; g.beginPath(); g.moveTo(790, 256); g.lineTo(930, 90); g.lineTo(1024, 70); g.lineTo(1024, 256); g.fill();
    g.strokeStyle = "#55605f"; g.lineWidth = 14; g.strokeRect(0, 0, 1024, 256);
  }), 4, 1, (X0 + X1) / 2 + 0.1, EAVES + 0.82, Z0 - 0.7, [0, -1]);
  // 青いひさしの下の、銀行の窓口
  box(11, 17.4, GROUND + 2.55, GROUND + 2.72, Z0 - 1.5, Z0, "#4f7fae");
  for (let x = 11.1; x < 17.4; x += 0.3) box(x, x + 0.14, GROUND + 2.7, GROUND + 2.76, Z0 - 1.52, Z0, "#6d99c4");
  box(13, 16.8, GROUND, GROUND + 2.1, Z0 - 0.7, Z0, "#e9eceb");
  for (const x of [13.2, 14.4, 15.6]) box(x, x + 1.04, GROUND + 0.1, GROUND + 2, Z0 - 0.74, Z0 - 0.7, "#d5dada");
  box(12.9, 16.9, GROUND + 2.1, GROUND + 2.55, Z0 - 0.8, Z0, "#1f3468");
  for (const x of [13.9, 15.9]) sign(bank(), 1.4, 0.38, x, GROUND + 2.32, Z0 - 0.82, [0, -1]);
  yield;
  // 線路ぎわへ続く紺色の塀と、石の基礎
  const line = [[X0 + 0.2, Z0 - 0.3], [7.5, Z0 - 2.4]];
  bar(b, ...line, 0.3, GROUND, GROUND + 0.55, "#a9a79c");
  bar(b, ...line, 0.09, GROUND + 0.55, GROUND + 2.2, NAVY);
  for (let i = 0; i <= 3; i++) { const [x, z] = lerp(...line, i / 3); b.box(x, GROUND, z, 0.14, 2.3, 0.14, "#2c394b"); }
  // ホームへ上がる建屋。鉄骨の脚の上に、窓の並ぶ箱と暗い屋根が載り、駅舎の裏へ階段が下りる
  const WALL = "#d3d3cd", FRAME = "#4a4644", UP = 5.4, z0 = 45.5, z1 = 51.5, x0 = 6.5, x1 = 10.3;
  box(x0, x1, UP - 0.5, UP, z0, z1, FRAME);
  box(x0, x1, UP, UP + 1.9, z0, z1, WALL, "panel", [1.6, 1.9]);
  box(x0 + 0.05, x1 - 0.05, UP + 1.9, UP + 2.7, z0 + 0.05, z1 - 0.05, DARK);
  for (let z = z0 + 0.06; z <= z1; z += 1.18) box(x1 - 0.08, x1 + 0.02, UP + 1.9, UP + 2.7, z - 0.05, z + 0.05, FRAME);
  for (let x = x0 + 0.06; x <= x1; x += 0.94) box(x - 0.05, x + 0.05, UP + 1.9, UP + 2.7, z0 - 0.02, z0 + 0.08, FRAME);
  b.gable((x0 + x1) / 2, UP + 2.7, (z0 + z1) / 2, x1 - x0 + 1, 0.75, z1 - z0 + 1, "#55504c");
  for (const [x, z] of [[x1 - 0.3, z0 + 0.4], [x1 - 0.3, z1 - 0.3], [x0 + 0.9, z0 + 0.4]]) box(x - 0.2, x + 0.2, GROUND, UP - 0.5, z - 0.2, z + 0.2, FRAME);
  const N = 14, [low, end] = [GROUND + 0.6, 61.5]; // 斜めに下りる部分
  for (let i = 0; i < N; i++) {
    const a = z1 + ((end - z1) * i) / N, c = z1 + ((end - z1) * (i + 1)) / N, y = UP + ((low - UP) * (i + 0.5)) / N;
    box(x1 - 2.9, x1, y - 0.6, y - 0.2, a, c, FRAME);
    box(x1 - 0.12, x1, y - 0.2, y + 1.5, a, c, WALL);
    box(x1 - 0.09, x1 - 0.03, y + 1.5, y + 2.2, a, c, DARK);
    box(x1 - 3.2, x1 + 0.3, y + 2.2, y + 2.4, a, c, "#55504c");
  }
  yield;
  // 盛土の石積み
  const TINTS = ["#8f867a", "#7d766c", "#9a9184", "#857b70"];
  for (let row = 0; row < 7; row++) for (let z = 34 + (row % 2) * 0.45, i = 0; z < 45; z += 0.9, i++) {
    if (onRoad(7, z)) continue;
    const d = row * 0.05;
    box(6.6, 7.35 - d, GROUND + row * 0.56, GROUND + row * 0.56 + 0.52, z, z + 0.85, TINTS[(row * 7 + i * 3 + (i >> 2)) % 4]);
  }
}
