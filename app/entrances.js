// 駅の入口。地上の駅舎の開口と改札、橋上駅舎や高架駅の出入口、駅名の看板。
// 座標は x = 線路からの横位置（左が正）、y = 足元の地面からの高さ、z = 駅の中心からの距離。形は駅前から見た姿をもとにし、寸法は推定。
import * as THREE from "three";
import { STEEL, flight } from "./plaza.js?v=63";
import { wickets } from "./wickets.js?v=63";
import { WIDTH, sellers } from "./sellers.js?v=63";
import { machine, mat, panel, routeMap, write } from "./shukugawara.js?v=63";

const GROUND = -0.6, TOP = 1.1, FLOOR = GROUND + 0.08, CEIL = GROUND + 3.1;
const GOTHIC = '"BIZ UDPGothic", "Yu Gothic", sans-serif', GLASS = "#4c5d67", LIGHT = "#f3f1ea";

const nameSign = (name, wide) => panel(Math.round(160 * wide), 160, (g, w, h) => {
  g.fillStyle = "#f7f8f5"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#f0c400"; g.fillRect(0, h - 14, w, 14); // 南武線の色の帯
  write(g, `${name}駅`, w / 2, 74, `bold 96px ${GOTHIC}`, "#1f2524", "center", w - 40);
});

/** 入口の奥に見える、明るいコンコースの絵。改札機が並ぶ。 */
export const concourse = (ratio) => panel(Math.round(384 * ratio), 384, (g, w, h) => {
  const x0 = w * 0.16, x1 = w * 0.84, y0 = h * 0.24, y1 = h * 0.72;
  const quad = (fill, ...p) => { g.fillStyle = fill; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
  quad("#d9d8d0", [0, 0], [w, 0], [x1, y0], [x0, y0]);
  quad("#85847e", [0, h], [w, h], [x1, y1], [x0, y1]);
  quad("#b9b5a9", [0, 0], [x0, y0], [x0, y1], [0, h]);
  quad("#b9b5a9", [w, 0], [x1, y0], [x1, y1], [w, h]);
  g.fillStyle = "#cbc7ba"; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  for (const t of [0.3, 0.7]) quad("#fffdf0", [w * (t - 0.03), 0], [w * (t + 0.03), 0], [x0 + (x1 - x0) * (t + 0.015), y0], [x0 + (x1 - x0) * (t - 0.015), y0]);
  quad("#d9ab1e", [w * 0.485, h], [w * 0.515, h], [w * 0.505, y1], [w * 0.495, y1]);
  g.fillStyle = "#2c3032"; g.fillRect(w * 0.3, y0 + 8, w * 0.4, 38);
  write(g, "改札口　Ticket gates", w / 2, y0 + 28, `bold 24px ${GOTHIC}`, "#fff", "center", w * 0.38);
  const n = Math.max(3, Math.round(ratio * 2.4));
  for (let i = 0; i <= n; i++) {
    const x = w * 0.27 + (w * 0.46 * i) / n;
    g.fillStyle = "#a9adae"; g.fillRect(x - 9, y1 - 46, 18, 60);
    g.fillStyle = "#26282b"; g.fillRect(x - 7, y1 - 42, 14, 56);
    g.fillStyle = "#2147e8"; g.fillRect(x - 5, y1 - 41, 10, 5);
    g.fillStyle = "#e2c43a"; g.fillRect(x - 5, y1 - 33, 10, 4);
    g.fillStyle = i % 3 === 1 ? "#e0321f" : "#7fe02a"; g.fillRect(x - 4, y1 - 23, 8, 8);
    if (i < n) { g.fillStyle = "#1f9a55"; g.fillRect(x + 9, y1 - 26, 5, 15); }
  }
  for (const x of [x0 + 6, x1 - 44]) { g.fillStyle = "#2f8a57"; g.fillRect(x, y0 + 50, 38, 80); g.fillStyle = "#cfe1e8"; g.fillRect(x + 6, y0 + 60, 26, 30); }
});

/** 壁に付ける入口。x は壁の面、out は表の向き（＋1 か −1）、y は床。両脇の柱と庇、前に敷く点字ブロックも作る。 */
export function portal(b, hang, { x, z, out, y = GROUND, w, h, depth = 1.8, trim = "#d9dcda" }) {
  hang(concourse(w / h), w, h, x + out * 0.05, y + h / 2 + 0.02, z, [out, 0]);
  for (const s of [-1, 1]) b.box(x + out * 0.18, y, z + s * (w / 2 + 0.15), 0.36, h, 0.3, trim);
  b.box(x + (out * depth) / 2, y + h, z, depth, 0.22, w + 1.2, trim);
  b.box(x + (out * depth) / 2, y + h - 0.04, z, depth - 0.2, 0.04, w + 0.8, LIGHT);
  if (y > GROUND) return;
  mat(b, Math.min(x, x + out * depth), Math.max(x, x + out * depth), z - 0.15, z + 0.15, y + 0.06, "guideX", 0.3);
}

/** 外壁の駅名。 */
export function nameplate(hang, name, x, y, z, out, width = 6) {
  hang(nameSign(name, width / 1.1), width, 1.1, x + out * 0.06, y, z, [out, 0]);
}

/**
 * 地上の駅舎。open は入口の開口の範囲、gate はホームへ上がる階段の範囲（どちらも駅の中心からの距離）。
 * way が flat なら、改札の奥に階段を作らない（跨線橋でホームへ渡る駅）。h.jr が false なら、券売機は JR のものにしない。end があれば、改札を抜けて進む向き（＋z）へ上がり、ホームの端に着く。wall なら、奥の壁の入口から盛土の上のホームへ向かう。
 */
export function groundHouse(b, hang, name, h) {
  const [a, c] = h.s, [d0, d1] = h.d, out = Math.sign(d0 + d1), front = out > 0 ? d1 : d0, D = d1 - d0, roof = GROUND + h.h, [o0, o1] = h.open;
  /** 表から奥へ t0〜t1、高さ y0〜y1、z0〜z1 の箱。 */
  const box = (t0, t1, y0, y1, z0, z1, tint, kind) => b.box(front - (out * (t0 + t1)) / 2, y0, (z0 + z1) / 2, t1 - t0, y1 - y0, z1 - z0, tint, kind);
  const at = (t) => front - out * t, wall = h.wall, band = h.band ?? "#f4f4ef";

  box(-0.1, D, GROUND, FLOOR, a, c, "#b5b4ae");
  // 事務室などの閉じた部屋
  for (const [z0, z1] of [[a, o0], [o1, c]]) {
    if (z1 - z0 < 0.2) continue;
    box(0, D, GROUND, CEIL, z0, z1, wall);
    for (let z = z0 + 1.6; z < z1 - 1.2; z += 3.4) {
      box(-0.04, 0, GROUND + 1.1, GROUND + 2.3, z - 0.85, z + 0.85, "#dfe2df");
      box(-0.06, 0, GROUND + 1.18, GROUND + 2.22, z - 0.77, z - 0.03, GLASS);
      box(-0.06, 0, GROUND + 1.18, GROUND + 2.22, z + 0.03, z + 0.77, GLASS);
    }
  }
  // 天井から上
  // ホームへ上がる階段の上は、頭がつかえないように、屋根のすぐ下まで開ける
  const up = h.way === "flat" || h.way === "wall" ? null : h.way === "end" ? [D - Math.min(4, D / 2), Math.max(a, h.gate[0] - 0.4), c] : [D - 3.4, ...h.gate], HIGH = Math.max(CEIL, roof - 0.3);
  if (up) {
    box(0, up[0], CEIL, roof, a, c, band);
    box(up[0], D, CEIL, roof, a, up[1], band);
    if (c - up[2] > 0.05) box(up[0], D, CEIL, roof, up[2], c, band);
    box(up[0], D, HIGH, roof, up[1], up[2], band);
    box(0.1, up[0], CEIL - 0.03, CEIL, o0, o1, LIGHT);
    box(up[0], D - 0.1, HIGH - 0.03, HIGH, up[1], up[2], LIGHT);
  } else {
    box(0, D, CEIL, roof, a, c, band);
    box(0.1, D - 0.1, CEIL - 0.03, CEIL, o0, o1, LIGHT);
  }
  for (let z = o0 + 1.5; z < o1 - 0.6; z += 3) box(D * 0.2, D * 0.2 + 2, CEIL - 0.11, CEIL - 0.04, z - 0.07, z + 0.07, "#ffffff", "tube");
  if (h.gable) {
    const x = (d0 + d1) / 2, w = D + 1.4;
    b.gable(x, roof, (a + c) / 2, w, h.gable, c - a + 1.2, h.roof);
    for (const [z, n] of [[a - 0.62, -1], [c + 0.62, 1]]) { // 妻の壁
      const p = [[x - w / 2 + 0.5, roof + 0.02, z], [x + w / 2 - 0.5, roof + 0.02, z], [x, roof + h.gable - 0.24, z]];
      b.face("plain", n > 0 ? p : [p[0], p[2], p[1]], [0, 0, n], null, wall);
    }
  } else b.box((d0 + d1) / 2, roof, (a + c) / 2, D + 0.8, 0.22, c - a + 0.8, h.roof);
  for (const [z0, z1, high] of h.tall ?? []) box(0.6, D - 0.4, roof, GROUND + high, z0, z1, wall); // 背の高い建屋

  // 庇と柱
  const deep = h.canopy ?? 1.6, posts = Math.max(1, Math.round((o1 - o0) / 4));
  box(-deep, 0, CEIL, CEIL + 0.28, o0 - 0.3, o1 + 0.3, band);
  box(-deep + 0.05, 0, CEIL - 0.03, CEIL, o0, o1, LIGHT);
  for (let i = 0; i <= posts; i++) { const z = o0 + 0.2 + ((o1 - o0 - 0.4) * i) / posts; box(-deep + 0.1, -deep + 0.34, GROUND, CEIL, z - 0.12, z + 0.12, "#efe8d6"); }
  const wide = Math.min(o1 - o0 - 0.4, 5.6), middle = (o0 + o1) / 2;
  if (h.gable && !h.sign) hang(nameSign(name, 4.2), 4.4, 0.8, (d0 + d1) / 2, roof + 0.55, a - 0.66, [0, -1]); // 三角の壁に付ける
  else if (!h.gable) nameplate(hang, name, at(-0.02), Math.max(CEIL + 0.9, Math.min(roof - 0.6, CEIL + 1.2)), middle, out, wide);

  // 改札口。改札機の列は開口の奥
  const [g0, g1] = h.gate;
  let sell = [1.7, o0 + 0.4, g0 - 0.3]; // 券売機を並べる壁 [奥行き, 始まり, 終わり]
  if (h.way === "end") {
    const inner = Math.min(4, D / 2), line = o1 - 5.4;
    wickets(b, { along: "z", from: line - 0.8, dir: 1, across: [at(D - inner), at(D - 0.15)].sort((p, q) => p - q), y: FLOOR, guide: at(D - inner / 2) });
    box(D - inner - 0.1, D - inner, GROUND, CEIL, line, o1, wall);
    box(0, D - inner, GROUND, CEIL, o1 - 0.15, o1, wall);
    flight(b, [at(D - inner / 2), g0], [at(D - inner / 2), g1], inner - 0.3, FLOOR, TOP);
    box(D - inner, D, GROUND, TOP, g1, Math.max(g1 + 0.3, o1), "#c9c7c0");
    box(D - 0.15, D, GROUND, HIGH, o0, Math.max(o1, c), wall);
    mat(b, Math.min(at(-deep), at(D - inner / 2)), Math.max(at(-deep), at(D - inner / 2)), line - 2.2, line - 1.9, FLOOR + 0.012, "guideX", 0.3);
    mat(b, at(D - inner / 2) - 0.15, at(D - inner / 2) + 0.15, line - 1.9, line - 1, FLOOR + 0.014, "tactile", 0.3);
    sell = [D - 0.15, o0 + 0.4, line - 1.2];
  } else {
    const line = h.way === "wall" ? D : D - 3.6, m = (g0 + g1) / 2;
    if (h.way === "wall") portal(b, hang, { x: at(D - 0.2), z: m, out, y: FLOOR, w: g1 - g0, h: 2.5, depth: 0.5 });
    else {
      wickets(b, { along: "x", from: at(line - 1.4), dir: -out, across: [g0, g1], y: FLOOR, guide: m });
      if (h.way !== "flat") flight(b, [at(D - 3.1), m], [at(D - 0.1), m], g1 - g0 - 0.2, FLOOR, TOP);
    }
    // 改札の脇の壁
    const back = h.way === "wall" ? D - 0.15 : line;
    for (const [z0, z1] of [[o0, g0], [g1, o1]]) if (z1 - z0 > 0.1) box(back, D, GROUND, CEIL, z0, z1, wall);
    if (h.way === "wall") box(back, D, GROUND, CEIL, g0, g1, wall);
    mat(b, Math.min(at(-deep), at(line - 1.3)), Math.max(at(-deep), at(line - 1.3)), m - 0.15, m + 0.15, FLOOR + 0.012, "guideX", 0.3);
    if (g0 - o0 < o1 - g1) sell = [back, g1 + 0.3, o1 - 0.4];
    else sell = [back, o0 + 0.4, g0 - 0.3];
  }
  // 券売機と運賃表
  const [t, z0, z1] = sell, jr = h.jr !== false, pitch = jr ? 0.92 : 1.45, count = Math.min(3, Math.floor((z1 - z0) / (jr ? WIDTH + 0.12 : pitch)));
  if (count > 0 && jr) {
    const m = (z0 + z1) / 2, wide = Math.min(z1 - z0, count * 1.3);
    sellers(b, { x: at(t), out, y: FLOOR, z: m, count, pitch: Math.min(pitch, (z1 - z0 - 0.1) / count) });
    if (count > 1) hang(routeMap(name), wide, wide * 0.17, at(t - 0.04), FLOOR + 2.4, m, [out, 0]);
  } else if (count > 0) {
    const face = machine(), m = (z0 + z1) / 2;
    box(t - 0.1, t, FLOOR + 0.5, FLOOR + 2.25, m - count * 0.75, m + count * 0.75, "#2f8a57");
    for (let i = 0; i < count; i++) hang(face, 1.25, 1.55, at(t - 0.13), FLOOR + 1.38, m + (i - (count - 1) / 2) * 1.45, [out, 0]);
    if (count > 1) hang(routeMap(name), count * 1.4, count * 0.24, at(t - 0.12), FLOOR + 2.62, m, [out, 0]);
  }
}

/** 地上へ降りる棟。1階に入口、片側の角にガラスの階段室がある。 */
export function stairBlock(b, hang, name, { x0, x1, z, len, height, wall, open }) {
  const out = Math.sign(x0 + x1), face = out > 0 ? x1 : x0, cx = (x0 + x1) / 2, w = x1 - x0, pane = Math.min(3.6, len * 0.35);
  b.box(cx, GROUND, z - pane / 2, w, height, len - pane, wall);
  b.box(cx, GROUND, z + (len - pane) / 2, w - 0.2, height, pane, "#ffffff", "glass", [1.8, 2.4]);
  if (!open) return;
  portal(b, hang, { x: face, z: z - pane / 2, out, w: Math.min(5.4, len - pane - 1), h: 2.8 });
}

/** 高架下の改札口。両側に入口と駅名がある。low は橋げたの下面の高さ。 */
export function underpass(b, hang, name, { left, right, z0, z1, low, wall }) {
  const z = (z0 + z1) / 2;
  b.box((left + right) / 2, GROUND, z, left - right, low - GROUND, z1 - z0, wall);
  for (const [x, out] of [[left, 1], [right, -1]]) {
    portal(b, hang, { x, z, out, w: Math.min(10, z1 - z0 - 4), h: 3, depth: 0.9 });
    nameplate(hang, name, x, low - 1.1, z, out);
    for (const s of [-1, 1]) b.box(x + out * 0.03, GROUND + 1, z + s * ((z1 - z0) / 2 - 1), 0.06, 1.5, 1.1, "#e8e2d0"); // 掲示板
  }
}

/** 地上から屋根まで続く駅ビルの正面。中央に広い入口、その上に張り出したバルコニーと窓。 */
export function frontage(b, hang, name, { x, inner, z0, z1, top, wall }) {
  const z = (z0 + z1) / 2, len = z1 - z0, w = 10.6;
  b.box((x + inner) / 2, GROUND, z, x - inner, top - GROUND, len, wall);
  portal(b, hang, { x, z, out: 1, w, h: 5, depth: 2.6, trim: "#8f9899" });
  b.box(x + 1.1, GROUND + 5.7, z, 2.2, 3.4, w + 0.6, "#c6cccc"); // バルコニー
  b.box(x + 0.04, GROUND + 9.3, z, 0.08, 3, w, GLASS);
  for (let i = 0; i <= 6; i++) b.box(x + 0.08, GROUND + 9.3, z - w / 2 + (w * i) / 6, 0.12, 3, 0.12, "#cfd5d4");
  nameplate(hang, name, x, top - 1.5, z, 1, 7);
  for (const s of [-1, 1]) {
    const m = z + s * (w / 2 + (len - w) / 4), wide = (len - w) / 2 - 1;
    b.box(x + 1.1, GROUND + 4, m, 2.2, 0.25, wide, "#6f7b7e"); // 1階の店のひさし
    b.box(x + 0.04, GROUND + 0.3, m, 0.08, 2.9, wide - 1, GLASS);
    for (let i = 0; i <= 5; i++) b.box(x + 0.09, GROUND, m - (wide - 1) / 2 + ((wide - 1) * i) / 5, 0.14, 3.3, 0.14, "#d9dddb");
    b.box(x + 0.04, GROUND + 7.6, m - s * 1.5, 0.08, 1.2, 3, GLASS);
    for (const y of [5.2, 9.6, 13]) b.box(x + 0.02, GROUND + y, z + s * (w / 2 + (len - w) / 4 + 0.3), 0.04, 0.06, (len - w) / 2 - 0.6, "#8d9797"); // 壁の目地
  }
}
