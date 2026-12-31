// 駅の入口。地上の駅舎の開口と改札、橋上駅舎や高架駅の出入口、駅名の看板。
// 座標は x = 線路からの横位置（左が正）、y = 足元の地面からの高さ、z = 駅の中心からの距離。形は駅前から見た姿をもとにし、寸法は推定。
import * as THREE from "three";
import { STEEL, flight } from "./plaza.js?v=90";
import { wickets } from "./wickets.js?v=90";
import { WIDTH, sellers } from "./sellers.js?v=90";
import { keikyuFront } from "./keikyu.js?v=90";
import { machine, mat, panel, routeMap, write } from "./shukugawara.js?v=90";
import { fareBoard } from "./fares.js?v=90";

const GROUND = -0.6, TOP = 1.1, FLOOR = GROUND + 0.08, CEIL = GROUND + 3.1;
const GOTHIC = '"BIZ UDPGothic", "Yu Gothic", sans-serif', GLASS = "#4c5d67", LIGHT = "#f3f1ea";

export const nameSign = (name, wide, high = 160) => panel(Math.round(high * wide), high, (g, w, h) => {
  if (keikyuFront(g, w, h, name)) return;
  g.fillStyle = "#f7f8f5"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#f0c400"; g.fillRect(0, h - 14, w, 14); // 南武線の色の帯
  write(g, `${name}駅`, w / 2, 74, `bold 96px ${GOTHIC}`, "#1f2524", "center", w - 40);
});

/** x0〜x1・z0〜z1・y0〜y1 の箱に、[o0, o1]・高さ h の開口をあける。holes は [表の向き, 奥行き]。 */
export function hollow(b, [x0, x1], [z0, z1], [y0, y1], [o0, o1], h, holes, tint, kind, bay) {
  const put = (xa, xb, za, zb, ya, yb) => { // 線路のカーブに沿わせるため、長いものは分ける
    if (xb - xa < 0.01 || zb - za < 0.01 || yb - ya < 0.01) return;
    const n = Math.max(1, Math.round((zb - za) / 5)), l = (zb - za) / n;
    for (let i = 0; i < n; i++) b.box((xa + xb) / 2, ya, za + (i + 0.5) * l, xb - xa, yb - ya, l, tint, kind, bay);
  };
  const deep = (out) => holes.find(([side]) => side === out)?.[1] ?? 0;
  put(x0, x1, z0, o0, y0, y1);
  put(x0, x1, o1, z1, y0, y1);
  put(x0, x1, o0, o1, h, y1);
  put(x0 + deep(-1), x1 - deep(1), o0, o1, y0, h);
}

/** 外壁の駅名。 */
export function nameplate(hang, name, x, y, z, out, width = 6) {
  hang(nameSign(name, width / 1.1), width, 1.1, x + out * 0.06, y, z, [out, 0]);
}

/**
 * 地上の駅舎。open は入口の開口の範囲、gate はホームへ上がる階段の範囲（どちらも駅の中心からの距離）。
 * way が flat なら、改札の奥に階段を作らない（跨線橋でホームへ渡る駅）。h.jr が false なら、券売機は JR のものにしない。end があれば、改札を抜けて進む向き（＋z）へ上がり、ホームの端に着く。
 */
export function groundHouse(b, hang, name, h) {
  const [a, c] = h.s, [d0, d1] = h.d, out = Math.sign(d0 + d1), front = out > 0 ? d1 : d0, D = d1 - d0, roof = GROUND + h.h, [o0, o1] = h.open;
  /** 表から奥へ t0〜t1、高さ y0〜y1、z0〜z1 の箱。 */
  const box = (t0, t1, y0, y1, z0, z1, tint, kind) => b.box(front - (out * (t0 + t1)) / 2, y0, (z0 + z1) / 2, t1 - t0, y1 - y0, z1 - z0, tint, kind);
  const at = (t) => front - out * t, wall = h.wall, band = h.band ?? "#f4f4ef";

  box(-0.1, D, GROUND, FLOOR, a, c, "#b5b4ae");
  (b.rooms ??= []).push([Math.min(d0, d1), Math.max(d0, d1), o0, o1, FLOOR - 0.1, CEIL + 0.1]);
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
  const up = h.way === "flat" ? null : h.way === "end" ? [D - Math.min(4, D / 2), Math.max(a, h.gate[0] - 0.4), c] : [D - 3.4, ...h.gate], HIGH = Math.max(CEIL, roof - 0.3);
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
    const line = D - 3.6, m = (g0 + g1) / 2;
    wickets(b, { along: "x", from: at(line - 1.4), dir: -out, across: [g0, g1], y: FLOOR, guide: m });
    if (h.way !== "flat") { flight(b, [at(D - 3.1), m], [at(D - 0.1), m], g1 - g0 - 0.2, FLOOR, TOP); box(D - 0.12, D + 0.45, TOP - 0.12, TOP - 0.004, g0, g1, "#b5b4ae"); } // 階段の上端とホームの縁のすき間に、板を渡す
    // 改札の脇の壁
    const back = line;
    for (const [z0, z1] of [[o0, g0], [g1, o1]]) if (z1 - z0 > 0.1) box(back, D, GROUND, CEIL, z0, z1, wall);
    mat(b, Math.min(at(-deep), at(line - 1.3)), Math.max(at(-deep), at(line - 1.3)), m - 0.15, m + 0.15, FLOOR + 0.012, "guideX", 0.3);
    if (g0 - o0 < o1 - g1) sell = [back, g1 + 0.3, o1 - 0.4];
    else sell = [back, o0 + 0.4, g0 - 0.3];
  }
  // 券売機と運賃表
  const [t, z0, z1] = sell, jr = h.jr !== false, pitch = jr ? 0.92 : 1.45, count = Math.min(3, Math.floor((z1 - z0) / (jr ? WIDTH + 0.12 : pitch)));
  if (count > 0 && jr) {
    const m = (z0 + z1) / 2, wide = Math.min(z1 - z0, count * 1.3);
    sellers(b, { x: at(t), out, y: FLOOR, z: m, count, pitch: Math.min(pitch, (z1 - z0 - 0.1) / count) });
    if (count > 1) { const [w, h, y] = fareBoard(wide); hang(routeMap(name), w, h, at(t - 0.04), FLOOR + y, m, [out, 0]); }
  } else if (count > 0) {
    const face = machine(), m = (z0 + z1) / 2;
    box(t - 0.1, t, FLOOR + 0.5, FLOOR + 2.25, m - count * 0.75, m + count * 0.75, "#2f8a57");
    for (let i = 0; i < count; i++) hang(face, 1.25, 1.55, at(t - 0.13), FLOOR + 1.38, m + (i - (count - 1) / 2) * 1.45, [out, 0]);
    if (count > 1) { const [w, h, y] = fareBoard(count * 1.4); hang(routeMap(name), w, h, at(t - 0.12), FLOOR + y, m, [out, 0]); }
  }
}

/** 入口の前に張り出した、柱で支えるガラスのひさしと、その上に立つ駅名の看板。京急川崎駅の写真に合わせてある。 */
export function canopy(b, hang, name, x, z, out, w) {
  const deep = 3.4, y = GROUND + 3.45, m = x + (out * deep) / 2, far = x + out * deep, pipe = "#c3c8ca", half = w / 2 + 0.9;
  for (const s of [-1, 1]) b.tube([x + out * (deep - 0.7), GROUND, z + s * (half - 0.9)], [x + out * (deep - 0.7), y, z + s * (half - 0.9)], 0.2, "#d3d6d6", 14);
  b.box(x + out * (deep - 0.7), y - 0.22, z, 0.2, 0.22, half * 2, pipe); // 柱の上の梁
  for (let i = 0, n = Math.round(half); i <= n; i++) b.box(m, y, z - half + (half * 2 * i) / n, deep, 0.13, 0.07, pipe);
  b.box(m, y + 0.13, z, deep + 0.3, 0.03, half * 2 + 0.3, "#ffffff", "jade");
  for (const [at, r] of [[far, 0.06], [x + out * 0.1, 0.05]]) b.tube([at, y + 0.2, z - half - 0.15], [at, y + 0.2, z + half + 0.15], r, pipe);
  const wide = Math.min(6.6, half * 2 - 0.6), high = wide / 4.76, foot = y + 0.42, face = far - out * 0.5; // 看板
  b.box(face, foot, z, 0.14, high, wide, "#2b2d33");
  hang(nameSign(name, wide / high, 288), wide, high, face + out * 0.1, foot + high / 2, z, [out, 0]);
  for (const t of [-0.42, -0.14, 0.14, 0.42]) { b.box(face, y + 0.13, z + wide * t, 0.09, 0.32, 0.09, pipe); b.tube([face - out * 1.1, y + 0.16, z + wide * t], [face - out * 0.08, foot + high * 0.6, z + wide * t], 0.035, pipe, 6); }
}

/** 地上から屋根まで続く駅ビルの正面。中央に広い入口、その上に張り出したバルコニーと窓。 */
export function frontage(b, hang, name, { x, inner, z0, z1, floor, top, wall }) {
  const z = (z0 + z1) / 2, len = z1 - z0, w = 10.6;
  const box = (x0, x1, y0, y1, a, c, tint, kind) => b.box((x0 + x1) / 2, y0, (a + c) / 2, x1 - x0, y1 - y0, c - a, tint, kind);
  // 1階は、階段の下りてくる広間。正面の壁に入口をあけ、奥と両脇をふさぐ
  for (const [a, c, y0, y1] of [[z0, z - w / 2, GROUND, top], [z + w / 2, z1, GROUND, top], [z - w / 2, z + w / 2, GROUND + 5, top]]) box(x - 0.4, x, y0, y1, a, c, wall);
  box(inner, inner + 0.2, GROUND, floor, z0, z1, wall);
  for (const [a, c] of [[z0, z0 + 0.2], [z1 - 0.2, z1]]) box(inner, x - 0.4, GROUND, floor, a, c, wall);
  box(inner, x, GROUND - 0.2, FLOOR, z0, z1, "#b5b4ae");
  mat(b, inner + 0.2, x, z0, z1, FLOOR + 0.008, "pavers", 2.4);
  box(inner + 3.8, x - 0.4, GROUND + 5, GROUND + 5.1, z0, z1, LIGHT);
  for (let k = z0 + 3; k < z1 - 1; k += 4) for (const at of [0.3, 0.75]) b.box(inner + 3.8 + (x - inner - 4.2) * at, GROUND + 4.94, k, 0.18, 0.05, 2.2, "#ffffff", "tube");
  mat(b, inner + 5, x + 2.4, z - 0.15, z + 0.15, FLOOR + 0.02, "guideX", 0.3);
  for (const s of [-1, 1]) b.box(x + 0.18, GROUND, z + s * (w / 2 + 0.15), 0.36, 5, 0.3, "#8f9899");
  b.box(x + 1.3, GROUND + 5, z, 2.6, 0.22, w + 1.2, "#8f9899");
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
