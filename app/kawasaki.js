// 川崎駅の中。3階の中央通路・中央南改札・中央北改札・北改札・アトレ改札と、3つのホームへ下りる階段・エスカレーター・エレベーター、東口の大階段。
// 部屋と階段の並びは JR 東日本の構内図、壁・天井・案内の見た目は駅の中を歩く動画と写真から。高さと細かい寸法は推定。
// 座標は plaza.js と同じで、x = 線路からの横位置（左が正）、y = 高さ、z = 駅の中心からの距離（＋が東京寄り）。
import * as THREE from "three";
import { Builder, MATERIALS } from "./scenery.js?v=75";
import { wickets } from "./wickets.js?v=75";
import { escalator } from "./escalators.js?v=75";
import { sellers } from "./sellers.js?v=75";
import { mat, panel, write } from "./shukugawara.js?v=75";
import { underside } from "./plaza.js?v=75";
import { MAIN } from "./underground.js?v=75";
import { ekinaka, northHall, northPassage, platformNumber } from "./kawasaki-north.js?v=75";
import { clockTower, fingerpost, gateBand, stationBand, westHall } from "./concourse.js?v=75";

const GROUND = -0.6;
export const FLOOR = 6.42, SLAB = 5.5; // 改札階の床と、その下の面
const CEIL = 9.55; // 低い天井
const GOTHIC = '"BIZ UDPGothic", "Yu Gothic", sans-serif';
const WHITE = "#eceded", STEEL = "#aeb4b7", DARK = "#2a2d31", YELLOW = "#ffd21c", GREY = "#8f9598";

MATERIALS.glow = new THREE.MeshBasicMaterial({ vertexColors: true }); // 光る天井・天窓・広告の板

MATERIALS.smooth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }); // 中の壁・天井・柱。コンクリートの肌を付けない
/** 灯りの下に置く材質。元の材質を写し、外の陰の代わりに天井の灯りで照らす（bake.js の LAMPLIT）。 */
const LAMPLIT = ["smooth", "plain", "pavers", "ribs", "wicket", "seller", "brushed", "enamel", "guideZ", "guideX", "tactile", "comb", "notice", "flap", "tread", "marble", "lattice", "chrome"];
const charted = (tail) => LAMPLIT.filter((kind) => kind !== "flap" && kind !== "tread").map((kind) => kind + tail);
const TAILS = ["Lit", "Kk", "Nb", "Od"]; // 部屋の番号 (roomlight.js) の順。Lit は川崎駅、Kk は京急川崎駅、Nb と Od は登戸駅の南武線と小田急の側
export const [CHARTED, CHARTED2, CHARTED3, CHARTED4] = TAILS.map(charted); // 明るさを焼いた絵を持つ材質
/** main.js が、材質に影を渡す前に呼ぶ。 */
export function lampMaterials() {
  for (const [room, tail] of TAILS.entries()) for (const kind of LAMPLIT) {
    const from = MATERIALS[kind], own = from.clone();
    if (Object.hasOwn(from, "onBeforeCompile")) Object.assign(own, { onBeforeCompile: from.onBeforeCompile, customProgramCacheKey: from.customProgramCacheKey });
    own.defines = { ...from.defines, LAMPLIT: "", ...(kind === "flap" || kind === "tread" ? {} : { CHARTED: "" }), ROOM: room };
    own.userData = { ...from.userData };
    MATERIALS[kind + tail] = own;
  }
}
/** 同じ所へ積むが、灯りの下の材質を使う Builder。 */
export const lamplit = (b, tail = "Lit") => Object.assign(Object.create(b), { part: (kind) => { const own = kind === "plain" ? "smooth" : kind; return b.part(MATERIALS[own + tail] ? own + tail : kind); } });

// ---------- 階段の並び ----------
/** ホームごとの、中心の横位置 [距離, 横位置]、床の高さ [距離, 高さ]、階段の幅の半分、線路の側で見せる案内。値は、線路とホームのデータから測った。 */
const ISLANDS = {
  nambu: { at: [[-133, -5.4], [-115, -5.5], [-90, -5.85], [-67, -6], [-43, -6.06], [30, -6.02], [52, -5.5]], top: [[-133, 1.1], [60, 1.1]], half: 2.1, end: 1.5 },
  keihin: { at: [[-133, -19.96], [-115, -20.23], [-90, -21.01], [-67, -21.38], [-43, -21.75], [-22, -21.88], [11, -21.41], [35, -20.38], [59, -18.88], [73, -17.93]], top: [[-133, 1.82], [-115, 1.73], [-90, 1.51], [-67, 1.34], [-43, 1.22], [-10, 1.15], [35, 1.2], [59, 1.27], [73, 1.34]], half: 1.75, end: 1.05 },
  tokaido: { at: [[-133, -35.1], [-115, -36.5], [-90, -38.1], [-67, -39], [-43, -39.5], [-10, -39.5], [11, -39.05], [35, -38.05], [59, -36.6], [73, -35.6]], top: [[-133, 1.62], [-90, 1.49], [-54, 1.38], [-22, 1.3], [24, 1.22], [73, 1.18]], half: 2.1, end: 1.5 },
};
/** 階段 [ホーム, 足元, 上端, 形]。形は lift = エスカレーターが並ぶ、only = エスカレーターだけ、wing = 駅舎の外を上がる。 */
const STAIRS = [
  ["nambu", -113, -127, { wing: true, narrow: true }], ["nambu", -82, -66, { wing: true, lift: true }], ["nambu", -67, -54, {}], ["nambu", -29, -43, {}], ["nambu", 11, 24, { only: true }], ["nambu", 38, 52, {}],
  ["keihin", -113, -127, { wing: true, narrow: true }], ["keihin", -82, -66, { wing: true, lift: true }], ["keihin", -67, -54, {}], ["keihin", -22, -36, {}], ["keihin", 21, 35, { lift: true }], ["keihin", 73, 59, { lift: true }],
  ["tokaido", -113, -127, { wing: true, narrow: true }], ["tokaido", -82, -66, { wing: true, lift: true }], ["tokaido", -67, -54, {}], ["tokaido", -22, -36, {}], ["tokaido", 21, 35, { lift: true }], ["tokaido", 73, 59, { lift: true }],
];
const LIFTS = [["nambu", -49], ["nambu", 31], ["keihin", -45], ["keihin", 47], ["tokaido", -45], ["tokaido", 47]];
const read = (table, z) => {
  const i = Math.max(1, Math.min(table.length - 1, table.findIndex(([at]) => at >= z))), [a, c] = [table[i - 1], table[i]], t = Math.max(0, Math.min(1, (z - a[0]) / (c[0] - a[0])));
  return a[1] + (c[1] - a[1]) * t;
};
const plan = STAIRS.map(([name, foot, head, look]) => {
  const { at, top, half, end } = ISLANDS[name], y0 = read(top, foot), t = (SLAB - 2.45 - y0) / (FLOOR - y0), open = foot + (head - foot) * t; // open から上では、頭の上を開ける
  return { name, foot, head, y0, dir: Math.sign(head - foot), half: look.narrow ? end : half, x: (z) => read(at, z), open, ...look };
});
/** 駅舎の床にあける穴 [z0, z1, x0, x1]。 */
const HOLES = plan.filter((s) => !s.wing).map((s) => {
  const [z0, z1] = [s.open, s.head].sort((p, q) => p - q), a = s.x(z0), c = s.x(z1);
  return [z0, z1, Math.min(a, c) - s.half - 0.14, Math.max(a, c) + s.half + 0.14];
});
/** 東海道線のホームの屋根を開ける所 [z0, z1]。 */
export const TOKAIDO = plan.filter((s) => s.name === "tokaido").map((s) => [Math.min(s.foot, s.head), Math.max(s.foot, s.head)]);

// ---------- 案内の絵 ----------
/** 矢印。way は left・right・up・down。 */
function pointer(g, x, y, size, way, tint) {
  g.save(); g.translate(x, y); g.rotate({ up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[way]);
  Object.assign(g, { strokeStyle: tint, lineWidth: size * 0.17, lineJoin: "miter" });
  g.beginPath(); g.moveTo(0, size / 2); g.lineTo(0, -size * 0.38); g.moveTo(-size * 0.38, 0); g.lineTo(0, -size * 0.38); g.lineTo(size * 0.38, 0); g.stroke();
  g.restore();
}
/** 横長の案内板。parts は [矢印 か null, 日本語, 英語, 幅の割合, 地の色] で、左から並べる。 */
export const board = (parts, wide, high, base = YELLOW, ink = "#1b1b1b") => panel(Math.min(2048, Math.round((160 * wide) / high)), 160, (g, w, h) => {
  const total = parts.reduce((n, p) => n + (p[3] ?? 1), 0);
  let x = 0;
  for (const [way, text, latin, share = 1, back = base] of parts) {
    const room = (w * share) / total, pad = way ? 118 : 22;
    g.fillStyle = back; g.fillRect(x, 0, room, h);
    if (x) { g.fillStyle = ink; g.fillRect(x - 1, 14, 3, h - 28); }
    if (way) pointer(g, x + 64, h / 2, 86, way, ink);
    write(g, text, x + pad, latin ? 62 : h / 2, `bold 66px ${GOTHIC}`, ink, "left", room - pad - 14);
    if (latin) write(g, latin, x + pad, 122, "bold 32px Arial, sans-serif", ink, "left", room - pad - 14);
    x += room;
  }
});
/** 番線の案内。left・right は [番号, 路線の色, 路線名, 行き先, 英語]。間に下向きの矢印が入る。 */
const tracks = (left, right) => panel(1280, 200, (g, w, h) => {
  g.fillStyle = YELLOW; g.fillRect(0, 0, w, h);
  pointer(g, w / 2, h / 2, 120, "down", "#1b1b1b");
  for (const [[number, tint, line, to, latin], from, flip] of [[left, 0, false], [right, w / 2 + 70, true]]) {
    const room = w / 2 - 70, at = flip ? from + room - 62 : from + 62, text = flip ? from + 10 : from + 142;
    write(g, number, at, h / 2 + 6, "bold 150px Arial, sans-serif", "#1b1b1b");
    g.fillStyle = tint; g.fillRect(flip ? at - 74 : at + 54, 24, 16, h - 48);
    write(g, line, text, 48, `bold 44px ${GOTHIC}`, "#1b1b1b", "left", room - 160);
    write(g, to, text, 104, `bold 44px ${GOTHIC}`, "#1b1b1b", "left", room - 160);
    write(g, latin, text, 158, "bold 27px Arial, sans-serif", "#1b1b1b", "left", room - 160);
  }
});
const LINES = {
  nambu: [["5", "#ffd400", "南武線", "登戸・立川方面", "for Noborito & Tachikawa"], ["6", "#ffd400", "南武線", "登戸・立川方面", "for Noborito & Tachikawa"]],
  keihin: [["3", "#00a7e3", "京浜東北線", "横浜・大船方面", "for Yokohama & Ōfuna"], ["4", "#00a7e3", "京浜東北線", "東京・大宮方面", "for Tōkyō & Ōmiya"]],
  tokaido: [["1", "#f68b1e", "東海道線", "横浜・熱海方面", "for Yokohama & Atami"], ["2", "#f68b1e", "上野東京ライン", "東京・上野方面", "for Tōkyō & Ueno"]],
};

// ---------- 部品 ----------
/** x が動く向きの板や棒。za では [xa0, xa1]・[ya0, ya1]、zb では [xb0, xb1]・[yb0, yb1] の断面になる。 */
export function incline(b, za, [xa0, xa1], [ya0, ya1], zb, [xb0, xb1], [yb0, yb1], tint, kind = "plain") {
  const up = Math.sign(zb - za), a = [[xa0, ya0, za], [xa1, ya0, za], [xa1, ya1, za], [xa0, ya1, za]], c = [[xb0, yb0, zb], [xb1, yb0, zb], [xb1, yb1, zb], [xb0, yb1, zb]], tilt = Math.hypot(yb1 - ya1, zb - za), run = Math.abs(zb - za);
  const quad = (p, q, r, s, n) => {
    const e = q.map((v, i) => v - p[i]), f = r.map((v, i) => v - p[i]), out = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2] > 0;
    b.face(kind, out ? [p, q, r, p, r, s] : [p, r, q, p, s, r], n, null, tint);
  };
  const slope = ((yb1 - ya1) / tilt) * up;
  quad(a[3], a[2], c[2], c[3], [0, run / tilt, -slope]);
  quad(a[0], a[1], c[1], c[0], [0, -run / tilt, slope]);
  quad(a[0], a[3], c[3], c[0], [-1, 0, 0]);
  quad(a[1], a[2], c[2], c[1], [1, 0, 0]);
  quad(a[0], a[1], a[2], a[3], [0, 0, -up]);
  quad(c[0], c[1], c[2], c[3], [0, 0, up]);
}
/** z の向きに長い箱。線路の曲がりに沿うように、6 m ごとに分ける。 */
export const long = (b, x0, x1, y0, y1, z0, z1, tint, kind) => { const n = Math.max(1, Math.round((z1 - z0) / 6)), l = (z1 - z0) / n; for (let i = 0; i < n; i++) b.box((x0 + x1) / 2, y0, z0 + (i + 0.5) * l, x1 - x0, y1 - y0, l, tint, kind); };
export const block = (b, x0, x1, y0, y1, z0, z1, tint, kind, bay) => b.box((x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, tint, kind, bay);
/** 四角い範囲を、穴を避けて小さな四角に分ける。 */
export function* cells([x0, x1], [z0, z1], holes) {
  const cuts = [...new Set([z0, z1, ...holes.flatMap(([a, c]) => [a, c]).filter((z) => z > z0 && z < z1)])].sort((p, q) => p - q);
  for (let i = 1; i < cuts.length; i++) {
    const n = Math.max(1, Math.round((cuts[i] - cuts[i - 1]) / 6)), l = (cuts[i] - cuts[i - 1]) / n;
    for (let k = 0; k < n; k++) {
      const a = cuts[i - 1] + k * l, c = a + l, m = (a + c) / 2;
      let x = x0;
      for (const [h0, h1] of [...holes.filter((h) => m > h[0] && m < h[1]).map((h) => [h[2], h[3]]).sort((p, q) => p[0] - q[0]), [x1, x1]]) {
        if (Math.min(h0, x1) - x > 0.03) yield [x, Math.min(h0, x1), a, c];
        x = Math.max(x, h1);
      }
    }
  }
}
/** 床。石の床を敷く。 */
function deck(b, xs, zs, tint, holes = [], size = 2.4) {
  for (const [x0, x1, z0, z1] of cells(xs, zs, holes)) {
    block(b, x0, x1, SLAB, FLOOR, z0, z1, "#a9aaa6");
    if (tint) mat(b, x0, x1, z0, z1, FLOOR + 0.006, "pavers", size, tint);
  }
}
/** z の向きの線状ブロック（x を指定）と、x の向きの線状ブロック。 */
const guideZ = (b, x, z0, z1, y = FLOOR) => { for (let z = z0, n = Math.max(1, Math.round((z1 - z0) / 6)), i = 0; i < n; i++, z += (z1 - z0) / n) mat(b, x - 0.15, x + 0.15, z, z + (z1 - z0) / n, y + 0.014, "guideZ", 0.3); };
const guideX = (b, z, x0, x1, y = FLOOR) => mat(b, x0, x1, z - 0.15, z + 0.15, y + 0.014, "guideX", 0.3);
/** 縦の溝が並ぶ板の壁。p から q へ、表は n の側。 */
export function ribbed(b, [px, pz], [qx, qz], y0, y1, n, tint) {
  const l = Math.hypot(qx - px, qz - pz) / 0.4, f = [[px, y0, pz], [qx, y0, qz], [qx, y1, qz], [px, y1, pz]], uv = [[0, 0], [0, l], [1, l], [1, 0]], out = (qx - px) * n[1] - (qz - pz) * n[0] > 0;
  const order = out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
  b.face("ribs", order.map((i) => f[i]), [n[0], 0, n[1]], order.map((i) => uv[i]), tint);
}
/** 奥へ out の向きに開いた店の正面。along は壁の伸びる向き、at は壁の面、from〜to はその範囲。中が明るい。 */
export function shopfront(b, along, at, out, from, to, { y = FLOOR, high = 2.7, tint = "#4a3d33", light = "#fff1d6", look = Math.abs(Math.round(from / 3)) % 3, goods = ["#a4683f", "#d9b36a", "#8c9a5b", "#c95a4a", "#e8dcc2", "#6d8fa8"] } = {}) {
  const box = (s0, s1, y0, y1, d0, d1, color, kind) => (along === "x" ? block(b, s0, s1, y + y0, y + y1, Math.min(at + out * d0, at + out * d1), Math.max(at + out * d0, at + out * d1), color, kind) : block(b, Math.min(at + out * d0, at + out * d1), Math.max(at + out * d0, at + out * d1), y + y0, y + y1, s0, s1, color, kind));
  const n = Math.max(1, Math.round((to - from) / 2.4)), w = (to - from) / n;
  box(from, to, 0.1, high, -0.9, -0.86, light, "glow"); // 奥の明るい壁
  box(from, to, high - 0.03, high, -0.9, 0, "#ffffff", "glow");
  box(from, to, high, high + 0.36, -0.9, 0.06, tint);
  box(from, to, 0, 0.12, -0.9, 0, tint);
  for (let i = 0; i < n; i++) {
    const s = from + i * w, m = s + w / 2, hue = (k) => goods[(k * 5 + i * 3) % goods.length];
    if (look === 1) { // カウンターと献立の板、下げた灯り
      box(s, s + w, 0.12, 1, -0.5, -0.3, i % 2 ? "#7a5a40" : "#83624a"); box(s, s + w, 1, 1.05, -0.56, -0.2, "#d9cdb8");
      box(s + 0.2, s + w - 0.2, 1.75, 2.35, -0.86, -0.82, "#2b2622");
      for (let k = 0; k < 4; k++) { const u = s + 0.32 + ((w - 0.86) * k) / 3; box(u, u + 0.3, 1.98, 2.25, -0.82, -0.81, hue(k)); box(u, u + 0.24, 1.84, 1.88, -0.82, -0.81, "#eee6d4"); }
      box(m - 0.01, m + 0.01, 2.1, high, -0.36, -0.34, "#22201e"); box(m - 0.13, m + 0.13, 1.95, 2.1, -0.48, -0.22, "#ffe7b0", "glow");
      for (const k of [0.25, 0.7]) { box(s + w * k - 0.02, s + w * k + 0.02, 0.12, 0.7, -0.14, -0.1, "#3a3d3f"); box(s + w * k - 0.15, s + w * k + 0.15, 0.7, 0.76, -0.27, 0, "#5a4433"); }
    } else if (look === 2) { // 服を掛けた棹と、人台
      box(s + 0.2, s + w - 0.2, 1.62, 1.65, -0.62, -0.59, "#9ea3a5"); for (const u of [s + 0.2, s + w - 0.23]) box(u, u + 0.03, 0.12, 1.65, -0.62, -0.59, "#9ea3a5");
      for (let k = 0; k < 12; k++) { const u = s + 0.3 + ((w - 1.35) * k) / 12; box(u, u + 0.06, 0.75 + (k % 3) * 0.12, 1.58, -0.8, -0.42, hue(k >> 1)); }
      const u = s + w - 0.65; box(u - 0.02, u + 0.02, 0.12, 0.9, -0.32, -0.28, "#6c6f71"); box(u - 0.16, u + 0.16, 0.12, 0.15, -0.44, -0.16, "#6c6f71");
      box(u - 0.17, u + 0.17, 0.62, 1.1, -0.4, -0.2, hue(i + 4)); box(u - 0.2, u + 0.2, 1.08, 1.55, -0.41, -0.2, hue(i + 1)); box(u - 0.05, u + 0.05, 1.55, 1.68, -0.35, -0.25, "#e8dfd2"); box(u - 0.09, u + 0.09, 1.66, 1.9, -0.4, -0.2, "#efe7da");
    } else for (const h of [0.72, 1.26, 1.8]) {
      box(s + 0.12, s + w - 0.12, h - 0.03, h, -0.84, -0.4, "#7a6248");
      for (let k = 0; k < 7; k++) { const u = s + 0.2 + ((w - 0.55) * k) / 6, t = 0.16 + ((k * 7 + i * 3 + h * 10) % 5) * 0.05; box(u, u + 0.2, h, h + t, -0.78, -0.55, goods[Math.floor(k * 5 + i * 2 + h * 7) % goods.length]); }
    }
    box(s, s + 0.07, 0, high, -0.06, 0.03, tint);
  }
  box(to - 0.07, to, 0, high, -0.06, 0.03, tint);
  if (along === "x") b.face("pane", [[from, y + 0.12, at], [to, y + 0.12, at], [to, y + high, at], [from, y + 0.12, at], [to, y + high, at], [from, y + high, at]], [0, 0, out], null, "#ffffff");
  else b.face("pane", [[at, y + 0.12, from], [at, y + 0.12, to], [at, y + high, to], [at, y + 0.12, from], [at, y + high, to], [at, y + high, from]], [out, 0, 0], null, "#ffffff");
}
/** コインロッカーの列。x に沿って並び、out が表の z の向き。 */
export function lockers(b, x0, x1, z, out, tint, y = FLOOR) {
  const w = 0.62, n = Math.floor((x1 - x0) / w), face = z + out * 0.5;
  block(b, x0, x0 + n * w, y, y + 2, Math.min(z, face), Math.max(z, face), "#3b4543");
  for (let i = 0; i < n; i++) {
    const x = x0 + i * w, pay = i === n >> 1;
    for (const [h0, h1] of pay ? [[0.06, 1.96]] : i % 4 ? [[0.06, 0.68], [0.7, 1.32], [1.34, 1.96]] : [[0.06, 0.98], [1, 1.96]]) {
      b.box(x + w / 2, y + h0, face + out * 0.012, w - 0.03, h1 - h0, 0.024, pay ? "#1d2326" : tint);
      b.box(x + w - 0.09, y + (h0 + h1) / 2 - 0.06, face + out * 0.03, 0.05, 0.12, 0.02, pay ? "#4f9dd0" : "#dfe3e2");
    }
  }
}
/** 券売機。もとの形は x の向きを向いているので、z の向き out に回して置く。 */
export function ticketing(b, x, z, out, count, y = FLOOR) {
  const own = new Builder();
  sellers(own, { x: 0, out: 1, y, z: 0, count });
  for (const [kind, part] of Object.entries(own.parts)) {
    const to = b.part(kind), turn = (list, dx, dz) => { for (let i = 0; i < list.length; i += 3) [list[i], list[i + 2]] = [dx - out * list[i + 2], dz + out * list[i]]; };
    turn(part.position, x, z); turn(part.normal, 0, 0);
    for (const name of ["position", "normal", "uv", "color"]) for (const v of part[name]) to[name].push(v);
  }
}

// ---------- 階段 ----------
/** 踊り場が1つある階段の、段の内側の角を結ぶ線。underside に渡す。 */
export const stepLine = (steps, mid, rest, place, y0, rise) => [[0, y0], [place(mid) - rest, y0 + (rise * mid) / steps], [place(mid), y0 + (rise * mid) / steps], [1, y0 + rise]];
function stair(b, hang, s) {
  const { foot, head, y0, dir, half, x, name } = s, run = head - foot, rise = FLOOR - y0, at = (t) => foot + run * t, high = (t) => y0 + rise * t;
  const WAY = half > 2 ? 1.6 : 1.24, left = s.only ? half : s.lift ? half - WAY : -half; // left より＋の側がエスカレーター
  const steps = s.only ? 0 : Math.round(rise / 0.165), e0 = s.only ? -half : left;
  // 階段。途中に踊り場を一つ置く
  const REST = steps ? 1.3 / Math.abs(run) : 0, w0 = -half, w1 = s.lift ? left : half, mid = steps >> 1;
  const place = (i) => (i / steps) * (1 - REST) + (i >= mid ? REST : 0); // i 段目の奥の位置
  for (let i = 0; i < steps; i++) {
    const [a, c] = [i === mid ? place(i) - REST : place(i), i + 1 === mid ? place(i + 1) - REST : place(i + 1)].map(at), m = (a + c) / 2, y = y0 + (rise * (i + 1)) / steps, cx = x(m) + (w0 + w1) / 2;
    b.box(cx, y - rise / steps, m, w1 - w0, rise / steps, Math.abs(c - a) + 0.01, i % 2 ? "#a9aaa8" : "#a3a4a2");
    b.box(cx, y, a + dir * 0.03, w1 - w0, 0.006, 0.06, i ? "#4c4f51" : "#e3b51f"); // 段の先の滑り止め
  }
  if (steps) underside(b, stepLine(steps, mid, REST, place, y0, rise), (t) => { const z = at(t); return [x(z) + (w0 + w1) / 2, z]; }, w1 - w0, () => y0, "#a6a7a5");
  /** 坂に沿って伸びる棒や板。u0〜u1 は中心からの横、h0〜h1 は段からの高さ。 */
  const beam = (u0, u1, h0, h1, tint, kind, t0 = 0, t1 = 1) => {
    for (let k = 0, n = Math.max(1, Math.round(Math.abs(run) * (t1 - t0) / 4)); k < n; k++) {
      const [p, q] = [k, k + 1].map((j) => t0 + ((t1 - t0) * j) / n), [za, zb] = [at(p), at(q)];
      incline(b, za, [x(za) + u0, x(za) + u1], [high(p) + h0, high(p) + h1], zb, [x(zb) + u0, x(zb) + u1], [high(q) + h0, high(q) + h1], tint, kind);
    }
  };
  if (s.only || s.lift) { // エスカレーター
    const size = Math.min(Math.abs(run), rise * Math.sqrt(3) + 4.28), start = head - dir * size, low = read(ISLANDS[name].top, start); // 上の端を階段とそろえる。幅の狭いホームは、1人乗りの細い形
    for (const [c, up] of s.only ? [[e0 + 0.96, true], [half - 0.96, false]] : [[left + WAY / 2, true]]) escalator(b, { at: (d) => { const z = start + dir * d; return [x(z) + c, z]; }, out: [1, 0], long: size, y0: low, y1: FLOOR, wide: WAY > 1.5 || s.only ? 1 : 0.604, body: WAY > 1.5 || s.only ? 1.52 : 1.16, up });
  }
  // 両側の壁と手すり
  for (const u of [-1, 1]) {
    beam(u * (half + 0.05) - 0.05, u * (half + 0.05) + 0.05, -0.62, 1.06, GREY);
    if (!s.only) for (const h of [0.62, 0.84]) beam(u * (half - 0.09) - 0.02, u * (half - 0.09) + 0.02, h, h + 0.04, "#cfd4d6", "brushed");
  }
  if (s.lift) beam(left - 0.1, left - 0.04, 0.8, 0.84, "#cfd4d6", "brushed");
  // 下の口。案内板を頭の上に吊るす
  const sf = foot + dir * 0.15, fx = x(foot), gates = foot < -100 ? "のりかえ専用通路" : foot < 0 ? "中央南改札" : "中央北改札・北改札", latin = foot < -100 ? "Transfer Passage" : foot < 0 ? "Central Gate (South)" : "Central Gate (North) / North Gate", wide = Math.min(3.6, half * 2 + 0.2), under = s.wing ? y0 + 2.95 : SLAB;
  b.box(fx, y0 + 2.5, sf, wide + 0.06, 0.46, 0.14, DARK);
  for (const u of [-1, 1]) if (!s.wing) b.box(fx + u * wide * 0.4, y0 + 2.94, sf, 0.05, under - y0 - 2.94, 0.05, "#54595b");
  hang(board([["up", `出口　${gates}`, latin]], wide, 0.42), wide, 0.42, fx, y0 + 2.73, sf - dir * 0.08, [0, -dir]);

  // 上の口。黒い柱と梁の門に、番線の案内
  const hx = x(head), gate = head + dir * 0.22, sign = LINES[name], w = half * 2 + 0.7;
  if (!s.narrow) {
    for (const u of [-1, 1]) {
      b.box(hx + u * (half + 0.24), FLOOR, gate, 0.4, 3.13, 0.44, DARK);
      b.box(hx + u * (half + 0.24), FLOOR + 1.2, gate, 0.42, 0.1, 0.46, YELLOW);
    }
    b.box(hx, FLOOR + 2.42, gate, w, 0.72, 0.44, DARK);
    const across = Math.min(w - 0.5, 4), order = dir > 0 ? sign : sign.toReversed(); // 線路と案内の左右をそろえる
    hang(tracks(order[1], order[0]), across, across * 0.156, hx, FLOOR + 2.78, gate + dir * 0.235, [0, dir]);
    for (const u of [-1, 1]) hang(platformNumber(order[u === -dir ? 1 : 0]), 0.36, 1.08, hx + u * (half + 0.24), FLOOR + 1.88, gate + dir * 0.235, [0, dir]);
  }
  mat(b, hx - half, hx + half, Math.min(head + dir * 0.6, head + dir * 0.9), Math.max(head + dir * 0.6, head + dir * 0.9), FLOOR + 0.016, "tactile", 0.3);
  if (!s.wing) {
    // 穴のまわりの腰壁
    const [z0, z1] = [s.open, head].sort((p, q) => p - q);
    for (const u of [-1, 1]) for (let i = 0; i < 2; i++) {
      const [a, c] = [z0 + ((z1 - z0) * i) / 2, z0 + ((z1 - z0) * (i + 1)) / 2];
      incline(b, a, [x(a) + u * (half + 0.17) - 0.07, x(a) + u * (half + 0.17) + 0.07], [SLAB, FLOOR + 1.1], c, [x(c) + u * (half + 0.17) - 0.07, x(c) + u * (half + 0.17) + 0.07], [SLAB, FLOOR + 1.1], WHITE);
      incline(b, a, [x(a) + u * (half + 0.17) - 0.09, x(a) + u * (half + 0.17) + 0.09], [FLOOR + 1.1, FLOOR + 1.15], c, [x(c) + u * (half + 0.17) - 0.09, x(c) + u * (half + 0.17) + 0.09], [FLOOR + 1.1, FLOOR + 1.15], STEEL, "brushed");
    }
    b.box(x(s.open), SLAB, s.open, half * 2 + 0.48, FLOOR + 1.1 - SLAB, 0.14, WHITE);
    b.box(x(s.open), FLOOR + 1.1, s.open, half * 2 + 0.52, 0.05, 0.18, STEEL, "brushed");
    return;
  }
  // 駅舎の外を上がる階段。壁と屋根で囲う
  for (const u of [-1, 1]) {
    const side = u * (half + 0.05);
    beam(side - 0.05, side + 0.05, 1.06, 1.3, "#d5d8d7");
    beam(side - 0.02, side + 0.02, 1.3, 2.3, "#ffffff", "pane");
    beam(side - 0.05, side + 0.05, 2.3, 2.75, "#d5d8d7");
    for (let k = 0; k <= 6; k++) { const z = at(k / 6); b.box(x(z) + side, high(k / 6) + (k ? 1 : 0), z, 0.12, k ? 1.7 : 2.7, 0.12, "#d5d8d7"); }
  }
  beam(-half - 0.3, half + 0.3, 2.78, 2.9, "#8d9594");
  beam(-half, half, 2.72, 2.78, "#dcc7a0"); // 裏は、写真のとおり黄みのある板
  for (let k = 1; k < 6; k++) { const z = at(k / 6); b.box(x(z), high(k / 6) + 2.62, z, 0.12, 0.05, 1.3, "#ffffff", "tube"); }
}

/** エレベーター。ホームの箱と、改札階の箱。face は、扉の z の向き。 */
function lift(b, hang, name, z, face) {
  const { at, top } = ISLANDS[name], x = read(at, z), y0 = read(top, z), W = 2.1, L = 2.2;
  for (const [y, high] of [[y0, SLAB - y0], [FLOOR, 2.9]]) {
    b.box(x, y, z, W, high, L, "#c9cdcf");
    for (const u of [-1, 1]) { b.box(x + u * (W / 2 + 0.005), y + 0.9, z, 0.02, 1.35, L - 0.5, "#51626c"); b.box(x + u * 0.225, y + 0.03, z + face * (L / 2 + 0.01), 0.44, 2.08, 0.03, "#d5dadc", "brushed"); }
    b.box(x, y, z + face * (L / 2 + 0.005), 1.14, 2.2, 0.02, "#7f878b");
    b.box(x + 0.8, y + 0.95, z + face * (L / 2 + 0.02), 0.16, 0.3, 0.04, "#33383b");
    hang(board([[null, "エレベーター", "Elevator"]], 1.7, 0.36, "#1d2b52", "#ffffff"), 1.7, 0.36, x, y + 2.45, z + face * (L / 2 + 0.02), [0, face]);
  }
}

// ---------- 境目 ----------
const flat = (b, points, n, tint, kind = "plain") => { // 凸な多角形の板。表は n の側
  const [p, q, r] = points, e = q.map((v, i) => v - p[i]), f = r.map((v, i) => v - p[i]), out = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2] > 0;
  for (let i = 2; i < points.length; i++) b.face(kind, out ? [p, points[i - 1], points[i]] : [p, points[i], points[i - 1]], n, null, tint);
};
/** 丸い天井の通路と、ラゾーナ寄りの板張りの天井との境。天井が一段下がる、白い垂れ壁。 */
function portal(b, x, arch) {
  const X0 = x - 0.35, X1 = x + 0.3, HEM = [[-23.3, 9.42], [-22.2, 9.7], [-20.4, 10.35], [-18, 11.2], [-15.2, 12.1], [-11, 12.1]], TOP = arch.at(-1)[1] + 0.3, white = "#f1f0eb";
  for (const flip of [false, true]) for (let i = 1; i < HEM.length; i++) {
    const [[za, ya], [zb, yb]] = [HEM[i - 1], HEM[i]].map(([z, y]) => [flip ? -22 - z : z, y]);
    for (const [at, n] of [[X0, -1], [X1, 1]]) flat(b, [[at, ya, za], [at, yb, zb], [at, TOP, zb], [at, TOP, za]], [n, 0, 0], white);
    const l = Math.hypot(zb - za, yb - ya); flat(b, [[X0, ya, za], [X1, ya, za], [X1, yb, zb], [X0, yb, zb]], [0, -Math.abs(zb - za) / l, ((yb - ya) / l) * Math.sign(zb - za)], "#dcdad3");
  }
}
/** 中央東口の外。大屋根の下の、濃い灰色の舗装と、地下街アゼリアの降り口へまっすぐ向かう誘導ブロック。 */
function forecourt(b, y0, onRoad) {
  const { x0, x1, z0, z1 } = MAIN, y = y0 - 0.012;
  for (const [xs, zs] of [[[x1 + 0.02, -129.9], [-32, 15.5]], [[-161, x1 + 0.02], [-32, z0 - 0.22]], [[-161, x1 + 0.02], [z1 + 0.22, 15.5]], [[-161, x0 - 0.22], [z0 - 0.22, z1 + 0.22]]]) for (const [a, c, p, q] of cells(xs, zs, [])) if (!onRoad((a + c) / 2, (p + q) / 2)) mat(b, a, c, p, q, y, "marble", 0.9, "#7d7f80");
  block(b, -130.02, -129.84, y0 - 0.02, y0 + 0.006, -24, 2, STEEL, "brushed"); // 床の境目の金物
  mat(b, x1 + 0.35, x1 + 0.95, z0 + 0.6, z1 - 0.6, y0 + 0.004, "tactile", 0.3, "#ffffff"); // 降り口の前の点状ブロック
  mat(b, x1 + 1.5, x1 + 3.1, -9.9, -7.9, y0 + 0.003, "smooth", 1, "#4f9fc4"); mat(b, x1 + 1.6, x1 + 3, -9.8, -7.98, y0 + 0.006, "smooth", 1, "#eef4f6"); // 床の案内
}
/** ガラスの扉の外から、ラゾーナの広場へ抜ける通路。駅の床が途切れずに続き、低い天井の両側に店が並ぶ。 */
function* lazonaGate(b, onRoad) {
  const EDGE = (z) => 54.2 - (5.5 * (z + 23)) / 24, [N, S] = [0.9, -22.9], [A, C] = [-3.15, -19.75], X = 61, END = 81.5, LID = 10.78, y = FLOOR + 0.035, slab = (points, h, tint, kind) => flat(b, points.map(([u, z]) => [u, h, z]), [0, 1, 0], tint, kind);
  for (let i = 0; i < 6; i++) { // 扉の前。床の石は、扉の線で切る
    const [p, q] = [S + ((N - S) * i) / 6, S + ((N - S) * (i + 1)) / 6], x0 = Math.max(EDGE(p), EDGE(q)) + 0.36; // 端は、茶色い帯の下に隠れる
    mat(b, x0, X, p, q, FLOOR + 0.03, "pavers", 2.4, "#dcd7cc");
    slab([[EDGE(p) + 0.35, p], [EDGE(p) + 1.75, p], [EDGE(q) + 1.75, q], [EDGE(q) + 0.35, q]], y, "#8d6a50"); // 茶色い石の帯
    slab([[EDGE(p) - 0.3, p], [EDGE(p) + 0.36, p], [EDGE(q) + 0.36, q], [EDGE(q) - 0.3, q]], y - 0.003, "#d6d2c8"); // 扉の下の石
    slab([[EDGE(p) + 0.12, p], [EDGE(p) + 0.3, p], [EDGE(q) + 0.3, q], [EDGE(q) + 0.12, q]], y + 0.004, STEEL, "brushed"); // 金属の敷居
    flat(b, [[EDGE(p) - 0.05, LID, p], [X, LID, p], [X, LID, q], [EDGE(q) - 0.05, LID, q]], [0, -1, 0], "#f1f0eb");
    flat(b, [[EDGE(p) - 0.05, LID + 0.12, p], [X, LID + 0.12, p], [X, LID + 0.12, q], [EDGE(q) - 0.05, LID + 0.12, q]], [0, 1, 0], "#b9b6ae");
  }
  for (const [z, x0, x1] of [[N, 49, 60.2], [S, 54.6, 60.6]]) block(b, x0, x1, LID - 0.75, LID + 0.14, z - 0.1, z + 0.1, "#ebe9e3"); // 屋根の縁
  for (const [x0, x1, z0, z1] of cells([X, END], [C, A], [])) { mat(b, x0, x1, z0, z1, FLOOR + 0.03, "pavers", 2.4, "#dcd7cc"); block(b, x0, x1, LID, LID + 0.08, z0, z1, "#f1f0eb"); }
  block(b, END, END + 0.2, 9.6, LID + 0.1, C, A, "#ebe9e3");
  yield;
  // 天井の明るい筋と、丸い灯りの代わりの小さな灯り
  for (let x = 63; x < END - 1; x += 4.4) b.box(x + 1.4, LID - 0.04, -11.45, 2.9, 0.05, 3.2, "#fbfaf4", "glow");
  for (let x = 57; x < END; x += 3.2) for (const z of [-17.4, -5.5]) b.box(x, LID - 0.03, z, 0.3, 0.04, 0.3, "#ffffff", "tube");
  // 両側の店。上は白い壁
  for (const [z, out] of [[C + 0.95, 1], [A - 0.95, -1]]) {
    for (const [x0, x1, look, tint] of [[61.4, 67.6, 2, "#e7e5de"], [68.2, 74.4, 0, "#33413a"], [75, 81.2, 2, "#5b3a2c"]]) shopfront(b, "x", z, out, x0, x1, { look, tint, high: 2.9 });
    block(b, 61, END, 9.66, LID, Math.min(z, z - out * 0.9), Math.max(z, z - out * 0.9), "#f1f0eb");
    for (const x of [61.2, 67.9, 74.7, 81.35]) block(b, x - 0.18, x + 0.18, FLOOR, LID, Math.min(z + out * 0.1, z - out * 0.9), Math.max(z + out * 0.1, z - out * 0.9), "#f1f0eb");
  }
  for (const z of [-17.8, -4.2]) guideX(b, z + (z < -11 ? 1 : -1.6), 49.6, 60.5, FLOOR + 0.03);
  void onRoad;
}

// ---------- 組み立て ----------
export const SOUTH = [-65.7, -23], NORTH = [3, 87]; // 改札内の、南と北の範囲
const EAST = -46; // 改札内の東の壁
const GATES = { south: [-17.6, -3.2], central: [-18.3, -9.2], north: [-18.2, -8.8] }; // 改札機を並べる範囲

/** 駅の中を b に積む。区切りごとに yield する。 */
export function* interior(town, hang, onRoad) {
  const b = lamplit(town);
  const crowd = (town.crowd ??= []), stand = (x, z, yaw, y = FLOOR) => crowd.push([x, y, z, yaw]);
  // ---- 床と、下で支える柱 ----
  deck(b, [EAST, 4.8], SOUTH, "#8d8c8a", HOLES);
  deck(b, [-91.8, EAST], SOUTH, null);
  deck(b, [EAST, 4.8], NORTH, "#85868a", HOLES);
  deck(b, [-91.8, EAST], [NORTH[0], 76], null); deck(b, [-90.4, EAST], [76, 80.32], null); deck(b, [-91.8, EAST], [80.32, NORTH[1]], null); // 北口東のエスカレーターの上がり口は、あけておく
  for (let x = -92; x < 49; x += 12) mat(b, x, Math.min(49, x + 12), -23, 1, FLOOR + 0.006, "pavers", 2.4, "#dcd7cc");
  deck(b, [-91.8, 4.8], [1, 3], "#c9c4b9");
  for (let z = -62; z < 86; z += 8.4) if (z < -24 || z > 4) for (const x of [4.3, -47.4]) if (!onRoad(x, z)) b.box(x, GROUND, z, 0.7, SLAB - GROUND, 0.7, "#b4b8b6");
  block(b, -91.8, 4.8, SLAB - 0.07, SLAB - 0.01, -22.9, 0.9, "#c4c6c3"); // 中央通路の裏。下のホームから見える
  yield;
  for (const s of plan) { stair(b, hang, s); yield; }
  for (const s of plan) if (s.wing && !s.narrow) b.box(s.x(s.head), FLOOR - 0.4, s.head + 0.1, s.half * 2 + 0.4, 0.396, 0.6, "#a9aaa6"); // 外を上がる階段の上端と、床の縁の間
  for (const [name, z] of LIFTS) lift(b, hang, name, z, z > 0 ? -1 : 1);
  yield;

  // ---- 中央通路。両側から丸く立ち上がる天井の真ん中に、天窓が続く ----
  const [WEST, FAR] = [4.8, -91.8], arch = [[-23, 10.2], [-22.2, 11.2], [-20.4, 12.1], [-18, 12.7], [-15, 12.92]], CREAM = "#e2dfd6";
  for (let x = FAR; x < WEST - 0.1; x += (WEST - FAR) / 10) {
    const e = x + (WEST - FAR) / 10;
    for (const flip of [false, true]) for (let i = 1; i < arch.length; i++) {
      const [p, q] = [arch[i - 1], arch[i]].map(([z, y]) => [flip ? -22 - z : z, y]), l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [0, -Math.abs(q[0] - p[0]) / l, (flip ? -1 : 1) * ((q[1] - p[1]) / l)];
      const f = [[x, p[1], p[0]], [e, p[1], p[0]], [e, q[1], q[0]], [x, q[1], q[0]]];
      b.face("plain", (flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]).map((k) => f[k]), n, null, i % 2 ? CREAM : "#dbd8cf");
    }
    b.box((x + e) / 2, 12.93, -11, e - x, 0.04, 8, "#e9f2f7", "glow");
    for (const z of [-15, -7]) b.box((x + e) / 2, 12.72, z, e - x, 0.24, 0.3, "#f1f0ea");
    b.box(x + 0.2, 12.66, -11, 0.4, 0.3, 8, "#f1f0ea");
    for (const k of [1, 2, 3]) b.box(x + ((e - x) * k) / 4, 12.82, -11, 0.07, 0.12, 8, "#c9cccb");
    for (const z of [-20, -2]) b.box((x + e) / 2, 12.12, z, 0.32, 0.05, 0.32, "#ffffff", "tube");
  }
  westHall(b, hang, WEST, FLOOR);
  portal(b, WEST, arch);
  yield* lazonaGate(b, onRoad);
  // 通路と改札・店のあいだの、低い天井
  for (const [a, c, p, q] of cells([FAR, WEST], [1.3, 3.04], [])) block(b, a, c, 9.14, 9.22, p, q, "#e9e6df");
  for (const x of [-20.6, -16.6, -12.6, -8.6, -4, 1]) b.box(x, 9.11, 1.9, 0.3, 0.04, 0.3, "#ffffff", "tube");
  guideX(b, -10.6, -96, 5);
  guideZ(b, 5.15, -17.65, -4.35);
  for (const z of [-17.8, -4.2]) guideX(b, z, 5, 49.5);
  for (let x = 5.6; x < 48; x += 6) mat(b, x, Math.min(x + 6, 48), -11.5, -10.5, FLOOR + 0.01, "pavers", 2.4, "#a88c74"); // 真ん中の茶色の帯
  guideZ(b, -10.4, -23.4, -10.8);
  guideZ(b, -13.8, -10.4, 2.4);
  yield;
  // 壁の上の帯と、店の並ぶ壁
  const frieze = (x0, x1, z, out) => { block(b, x0, x1, 9.1, 10.25, Math.min(z, z - out * 0.3), Math.max(z, z - out * 0.3), "#ebe9e3"); b.box((x0 + x1) / 2, 9.02, z + out * 0.02, x1 - x0, 0.06, 0.1, "#fff3dc", "glow"); };
  frieze(FAR, 4.8, -23, 1);
  frieze(FAR, 4.8, 1.02, -1);
  for (const [z, out] of [[-23, 1], [1.02, -1]]) for (let x = -88; x < 4; x += 9.2) if (Math.abs(x + 11) > 9) b.box(x, FLOOR, z + out * 0.25, 0.62, 2.75, 0.5, "#e7e5de"); // 壁の柱
  for (const [x0, x1] of [[-87.6, -79.2], [-78.4, -70], [-69.2, -60.8], [-60, -51.6], [-50.8, -42.4]]) { shopfront(b, "x", -22.97, 1, x0, x1, { tint: "#33413a" }); shopfront(b, "x", 0.99, -1, x0, x1, { tint: "#5b3a2c" }); }
  for (const [x0, x1] of [[-41.6, -33.2], [-32.4, -24]]) shopfront(b, "x", 0.99, -1, x0, x1, { tint: "#5b3a2c", light: "#ffe9c2" });
  for (const [z, d] of [[-23.98, -1], [2.02, 1]]) block(b, FAR, -24, FLOOR, 9.1, Math.min(z, z + d * 0.06), Math.max(z, z + d * 0.06), "#cfccc4"); // 店の裏
  // 南側のきっぷうりば
  block(b, -41.8, -18.4, FLOOR, 9.1, -24, -23.6, "#dfe0dd");
  for (const x of [-36.6, -29.8, -23]) ticketing(b, x, -23.55, 1, 3);
  hang(board([[null, "きっぷうりば", "Tickets"], [null, "指定席券売機", "Reserved Seat Tickets", 1.4]], 10, 0.62, "#1f8a4c", "#ffffff"), 10, 0.62, -30, 8.72, -23.02 + 0.06, [0, 1]);
  b.box(-30, 8.38, -23.1, 10.1, 0.68, 0.1, "#1f8a4c");
  for (const x of [-34, -26]) stand(x, -21.6, Math.PI);
  // 北側の、券売機
  block(b, -8.9, 4.8, FLOOR, 9.1, 2.6, 3, "#dfe0dd");
  for (const x of [-5.6, 1.2]) ticketing(b, x, 2.55, -1, 3);
  hang(board([[null, "きっぷうりば", "Tickets"]], 6, 0.6, "#1f8a4c", "#ffffff"), 6, 0.6, -2.2, 8.7, 0.98, [0, -1]);
  block(b, -23.9, -18.4, FLOOR, 9.1, 2, 3, "#dfe0dd");
  yield;
  clockTower(b, hang, 12, -11, FLOOR);
  for (const [x, z, yaw] of [[14.2, -9.7, 2], [14.4, -12.4, 1.2], [9.7, -12.6, -1], [9.8, -9.4, -2]]) stand(x, z, yaw);
  // 西寄りの、窓の下のロッカーと低い壁
  for (const [z, out, e] of [[-22.95, 1, 54.6], [0.95, -1, 49.4]]) {
    block(b, 7, out > 0 ? 22.8 : 40.8, FLOOR, FLOOR + 1.12, Math.min(z, z + out * 0.1), Math.max(z, z + out * 0.1), "#d8d5cc");
    if (out > 0) block(b, 31.2, 46.8, FLOOR, FLOOR + 1.12, z, z + 0.1, "#d8d5cc");
    for (const [a, c, tint] of [[8, 14.2, "#2f8f4c"], [15.5, 21.8, "#2f8f4c"], ...(out < 0 ? [[23.2, 29.4, "#d9dcd8"], [30.8, 37, "#d9dcd8"]] : [])]) lockers(b, a, c, z + out * 0.1, out, tint); // 斜めの柱の間に置く
    for (const [a, c] of [[4.8, 7]]) block(b, a, c, SLAB, 13, Math.min(z, z - out * 0.2), Math.max(z, z - out * 0.2), "#dedbd2"); // 駅舎との継ぎ目
  }
  // 柱から行き先の向きへ板が伸びる案内
  fingerpost(b, hang, 3, -12.6, FLOOR, ["east", "west", "south", "north"]);
  fingerpost(b, hang, 38, -13, FLOOR, ["east", "west"]);
  fingerpost(b, hang, -44, -12.6, FLOOR, ["east", "west"]);
  // 東の端の大きな画面
  block(b, -92.6, -92.2, 9.6, 12.9, -22.9, 0.9, "#dedbd2");
  b.box(-92.1, 9.75, -11, 0.2, 2.9, 5.4, "#101316");
  hang(panel(1024, 540, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, "#1b5fae"); sky.addColorStop(1, "#7fc3e6"); g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.fillStyle = "rgba(255,255,255,.16)"; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(90 + i * 120, 470 - (i % 3) * 60, 90, 0, 7); g.fill(); }
    write(g, "ようこそ川崎へ", w / 2, 220, `bold 120px ${GOTHIC}`, "#ffffff", "center", 920); write(g, "Welcome to Kawasaki", w / 2, 350, "bold 64px Arial, sans-serif", "#ffffff", "center", 920);
  }), 5.1, 2.7, -91.98, 11.2, -11, [1, 0]);
  yield;

  /** 改札。x の範囲に改札機を並べ、上に光る案内の帯を付ける。z は通路の側の面、out は通路の側の向き。 */
  const turnstiles = (xs, z, out, name, words, inner, top, lit = false, wall = z) => { // wall は、看板を付ける壁の面
    const m = (xs[0] + xs[1]) / 2, wide = xs[1] - xs[0];
    wickets(b, { along: "z", from: z - out * 0.5, dir: -out, across: xs, y: FLOOR + 0.006, guide: m, lanes: 18, cards: true });
    block(b, xs[0] - 0.4, xs[1] + 0.4, FLOOR + 2.58, top, Math.min(z, z - out * 0.5), Math.max(z, z - out * 0.5), "#d3d1ca");
    // 通路の側は、緑の帯の看板。その上に、白く光る駅名の板が張り出す
    b.box(m, FLOOR + 2.6, wall + out * 0.1, wide + 0.8, 0.54, 0.4, "#14743a");
    hang(gateBand(wide + 0.8, 0.54, name, words), wide + 0.8, 0.54, m, FLOOR + 2.87, wall + out * 0.31, [0, out]);
    if (lit) {
      b.box(m, FLOOR + 3.24, wall + out * 0.18, wide + 1.6, 0.8, 0.6, "#cfd4d1");
      hang(stationBand(wide + 1.5, 0.72), wide + 1.5, 0.72, m, FLOOR + 3.64, wall + out * 0.49, [0, out]);
    }
    if (inner) hang(board(inner, wide, 0.66), wide, 0.66, m, FLOOR + 2.95, z - out * 0.53, [0, -out]);
    for (const x of xs) b.box(x + (x === xs[0] ? -0.2 : 0.2), FLOOR, z - out * 0.25, 0.4, 2.6, 0.5, "#8d9092");
    mat(b, m - 0.45, m + 0.45, z - out * 0.45 - 0.15, z - out * 0.45 + 0.15, FLOOR + 0.016, "tactile", 0.3);
  };
  /** 改札の横の、駅員のいるガラス張りの窓口。 */
  const office = (x0, x1, z, out) => {
    block(b, x0, x1, FLOOR, FLOOR + 1.02, Math.min(z, z - out * 2.4), Math.max(z, z - out * 2.4), "#c7c9c7");
    block(b, x0, x1, FLOOR + 1.02, FLOOR + 1.07, Math.min(z + out * 0.1, z - out * 2.4), Math.max(z + out * 0.1, z - out * 2.4), "#3c4246");
    for (const [p, q] of [[[x0, z], [x1, z]], [[x0, z - out * 2.4], [x1, z - out * 2.4]]]) b.box((p[0] + q[0]) / 2, FLOOR + 1.07, p[1], q[0] - p[0], 1.5, 0.03, "#ffffff", "pane");
    for (const x of [x0, x1]) for (const d of [0, 2.4]) b.box(x, FLOOR + 1.07, z - out * d, 0.07, 1.5, 0.07, "#c9cdcf");
    block(b, x0, x1, FLOOR + 2.57, 9.3, Math.min(z, z - out * 2.4), Math.max(z, z - out * 2.4), DARK);
    hang(board([[null, "ご案内", "Information"]], x1 - x0 - 0.3, 0.4, "#2a2d31", "#ffffff"), x1 - x0 - 0.3, 0.4, (x0 + x1) / 2, FLOOR + 2.82, z + out * 0.02, [0, out]);
  };
  turnstiles(GATES.south, -23.1, 1, "中央南改札", ["Central Gate (South)", "中央南检票口", "중앙 남쪽 개찰구"], [["left", "中央西口", "Central West Exit"], [null, "中央南改札", "Central Gate (South)", 1.1], ["right", "中央東口", "Central East Exit"]], 10.2, true);
  office(-2.9, 1.2, -23.3, 1);
  block(b, 1.2, 4.8, FLOOR, 9.3, -23.5, -23.2, "#dfe0dd");
  turnstiles(GATES.central, 2.6, -1, "中央北改札", ["Central Gate (North)", "中央北检票口", "중앙 북쪽 개찰구"], [["left", "中央東口", "Central East Exit"], ["up", "中央北改札", "Central Gate (North)", 1.2], ["right", "中央西口", "Central West Exit"]], 10.2, true, 1.02);
  turnstiles(GATES.north, 87, 1, "北改札", ["North Gate", "北检票口", "북쪽 개찰구"], null, CEIL);
  yield* northPassage(b, hang, stand);
  yield* northHall(b, hang, stand);
  yield* ekinaka(b, hang, [EAST, -18.6], [16.4, 72.6], CEIL, plan.filter((s) => s.foot > 0 && s.name !== "nambu").map((s) => ({ span: [s.open, s.head].sort((p, q) => p - q), x: s.x, half: s.half })));
  yield;

  // ---- 南の改札内。天井の低い広間 ----
  const tidy = (z0, z1, x0, x1) => {
    for (const [a, c, p, q] of cells([x0, x1], [z0, z1], [])) block(b, a, c, CEIL, CEIL + 0.08, p, q, "#c4beb1");
    for (let x = x0 + 2; x < x1 - 1; x += 4.2) for (let z = z0 + 2; z < z1 - 1; z += 4.2) b.box(x, CEIL - 0.03, z, 0.3, 0.04, 0.3, "#ffffff", "tube");
  };
  tidy(-65.6, -29.4, EAST, 4.7);
  tidy(-29.4, -23.6, EAST, -18.4);
  for (let x = -18.2; x < 4; x += 2.4) b.box(x + 1.15, CEIL, -26.5, 2.3, 0.06, 5.8, "#fbfaf4", "glow"); // 改札の上の光る天井
  long(b, EAST - 0.15, EAST, FLOOR, CEIL, -65.6, -23.9, "#e3e2dd");
  long(b, 4.5, 4.64, FLOOR, CEIL, -65.6, -23.2, "#e3e2dd");
  { // 南の壁。3つの階段の口をあける
    const doors = plan.filter((s) => s.wing && !s.narrow).map((s) => [s.x(-66) - s.half - 0.1, s.x(-66) + s.half + 0.1]).sort((p, q) => p[0] - q[0]);
    let x = EAST;
    for (const [a, c] of [...doors, [4.75, 4.75]]) { if (a - x > 0.05) block(b, x, a, FLOOR, CEIL, -65.75, -65.55, "#e3e2dd"); if (c > a) block(b, a, c, FLOOR + 3.1, CEIL, -65.75, -65.55, "#e3e2dd"); x = c; }
  }
  for (const x of [-13.6, -30.4]) for (const z of [-60, -50, -40, -30]) { b.box(x, FLOOR, z, 0.9, CEIL - FLOOR, 0.9, "#8d9092"); b.box(x, FLOOR + 1.2, z, 0.92, 0.1, 0.92, YELLOW); }
  for (const [z0, z1] of [[-61, -53.8], [-53, -45.8], [-45, -37.8]]) shopfront(b, "z", EAST + 0.93, 1, z0, z1, { tint: "#2f4a3c" });
  shopfront(b, "z", 1.2, -1, -52, -44, { tint: "#3a4450" });
  // お手洗い
  long(b, 1.1, 1.3, FLOOR, CEIL, -43.6, -30, "#dcdedb");
  for (const [z, tint, text] of [[-40.5, "#2d62a8", "男"], [-37, "#c8374a", "女"]]) { b.box(1.08, FLOOR, z, 0.06, 2.25, 1.3, "#4d565b"); hang(panel(200, 200, (g) => { g.fillStyle = tint; g.fillRect(0, 0, 200, 200); write(g, text, 100, 108, `bold 140px ${GOTHIC}`, "#ffffff"); }), 0.6, 0.6, 1.03, FLOOR + 2.62, z, [-1, 0]); }
  hang(board([[null, "お手洗い", "Toilets"]], 3, 0.5, "#1b2750", "#ffffff"), 3, 0.5, 1.06, FLOOR + 2.65, -33.6, [-1, 0]);
  /** 天井から吊る黄色い案内。x の向きに長い。 */
  const overhead = (x, z, wide, front, back, top = CEIL) => {
    b.box(x, FLOOR + 2.3, z, wide + 0.06, 0.62, 0.14, DARK);
    for (const u of [-1, 1]) b.box(x + u * wide * 0.42, FLOOR + 2.9, z, 0.05, top - FLOOR - 2.9, 0.05, "#54595b");
    for (const [parts, out] of [[front, 1], [back, -1]]) hang(board(parts, wide, 0.56), wide, 0.56, x, FLOOR + 2.61, z + out * 0.078, [0, out]);
  };
  const ways = [["up", "5・6　南武線", "Nambu Line", 1, "#f4f5f3"], ["up", "3・4　京浜東北線", "Keihin-Tōhoku Line", 1.2, "#f4f5f3"], ["up", "1・2　東海道線", "Tōkaidō Line", 1.1, "#f4f5f3"]]; // 番線の案内は白地、出口は黄色
  overhead(-10.4, -31.4, 9, ways, [["up", "中央南改札", "Central Gate (South)"], ["up", "出口", "Exit", 0.6]]);
  overhead(-30, -50, 9, ways, [["up", "中央南改札", "Central Gate (South)"], ["up", "出口", "Exit", 0.6]]);
  guideZ(b, -10.4, -51.5, -24.9);
  guideX(b, -51.6, -38, -10.2);
  for (const [x, z, yaw] of [[-11, -28, 0.2], [-14.6, -33, 3], [-9.2, -36, 0.1], [-15.4, -42, 0.4], [-27, -52, 1.4], [-33, -48, 1.8], [-12.2, -46.5, 3.1], [-1.2, -47, 1.6], [-2, -39, 1.4], [-17, -53, -1.6], [-44.2, -55, -1.5], [-29, -40, 0], [-32.6, -33, 3.1]]) stand(x, z, yaw);
  yield;

  // ---- 北の改札内。片側は丸い大屋根の下の吹き抜け、東側は天井の低い駅ナカ ----
  const HIGH = -18.6, LID = 16.35, RIB = "#a9b8bf";
  long(b, 4.5, 4.64, FLOOR, 9.6, 3, 87, "#eef0ef");
  long(b, 4.5, 4.64, 9.6, 9.75, 3, 87, "#f6f7f6");
  long(b, 4.56, 4.6, 9.75, 11.7, 3.2, 86.8, "#e6f1f7", "glow"); // 横に続く窓
  for (let z = 4; z < 87; z += 2.7) b.box(4.52, 9.75, z, 0.1, 1.95, 0.1, "#f1f3f3");
  long(b, 4.5, 4.64, 11.7, LID, 3, 87, "#eef0ef");
  for (const [z0, z1, out] of [[3.02, 3.12, 1], [86.88, 86.98, -1]]) { // 両端の、縦に溝のある壁
    ribbed(b, [HIGH, out > 0 ? z1 : z0], [4.6, out > 0 ? z1 : z0], 10.2, LID, [0, out], RIB);
    block(b, HIGH, 4.7, CEIL, 10.2, z0 - 0.02, z1 + 0.02, "#f3f4f3");
  }
  for (let z = 3.2; z < 86.5; z += 6.4) ribbed(b, [HIGH, z], [HIGH, Math.min(86.8, z + 6.4)], 10.9, LID, [1, 0], RIB);
  long(b, HIGH - 0.5, HIGH + 0.12, CEIL - 0.25, 10.9, 3.2, 86.8, "#f6f7f6"); // 駅ナカの上の、白い縁
  for (const [x0, x1] of [[1, 4.6], [HIGH, -18]]) long(b, x0, x1, LID, LID + 0.05, 3.2, 86.8, "#f0f1f0");
  for (const z of [14, 24.5, 39.2, 54.5, 71.6, 81.5]) { // 白い梁と、黒い柱
    b.box((HIGH + 4.6) / 2, 11.2, z, 4.6 - HIGH, 0.95, 0.5, "#f7f8f7");
    b.box(1.3, FLOOR, z, 0.5, LID - FLOOR, 0.62, "#24272b");
    b.box(1.3, FLOOR + 1.2, z, 0.52, 0.1, 0.64, YELLOW);
    if (z !== 24.5) b.box(HIGH + 0.35, FLOOR, z, 0.5, 11.2 - FLOOR, 0.62, "#24272b");
    for (const x of [-14, -4]) b.box(x, 11.06, z, 1.6, 0.12, 0.3, "#ffffff", "tube");
  }
  for (const x of [0.96, -17.96]) long(b, x - 0.05, x + 0.05, LID, 16.72, 3.2, 86.8, "#f0f1f0");
  block(b, GATES.north[1] + 0.4, 4.7, FLOOR, CEIL, 86.8, 86.98, "#e6e7e5"); // 北改札の横の壁
  // 丸い大屋根の内張りと、両端の半円の窓
  const dome = (t, r = 1) => [-8.5 - Math.cos(t * Math.PI) * 9.4 * r, 16.62 + Math.sin(t * Math.PI) * 3.28 * r];
  for (let z = 17.2; z < 84.7; z += 6.76) for (let i = 0; i < 14; i++) {
    const [p, q] = [dome(i / 14), dome((i + 1) / 14)], l = Math.hypot(q[0] - p[0], q[1] - p[1]), e = z + 6.76, f = [[p[0], p[1], z], [q[0], q[1], z], [q[0], q[1], e], [p[0], p[1], e]];
    b.face("plain", [0, 1, 2, 0, 2, 3].map((k) => f[k]), [(q[1] - p[1]) / l, -(q[0] - p[0]) / l, 0], null, i % 2 ? "#eceeed" : "#e5e8e8");
    const [m, n] = [dome(i / 14, 0.985), dome((i + 1) / 14, 0.985)];
    b.tube([m[0], m[1], z], [n[0], n[1], z], 0.09, "#ffffff", 6);
  }
  for (const [z, out] of [[17.1, 1], [84.9, -1]]) for (let i = 0; i < 14; i++) {
    const [p, q] = [dome(i / 14), dome((i + 1) / 14)], c = [-8.5, 16.62];
    for (const way of [out, -out]) b.face("glow", (way > 0 ? [c, q, p] : [c, p, q]).map(([x, y]) => [x, y, z + way * 0.02]), [0, 0, way], null, "#dfebf2");
    if (i % 2) b.tube([...c, z + out * 0.06], [...p, z + out * 0.06], 0.05, "#f1f3f3", 6);
  }
  yield;
  // 東側の駅ナカ
  const [E0, E1] = [16.4, 72.6];
  for (const [a, c, p, q] of cells([EAST, HIGH], [E0, E1], [])) block(b, a, c, CEIL, CEIL + 0.08, p, q, "#e9e6df");
  for (let x = -43.5; x < -20; x += 3.9) for (let z = 19; z < 71; z += 4) b.box(x, CEIL - 0.03, z, 0.3, 0.04, 0.3, "#ffffff", "tube");
  block(b, EAST, HIGH, FLOOR, CEIL, E0 - 0.2, E0, "#d8d2c6");
  block(b, EAST, HIGH, FLOOR, CEIL, E1, E1 + 0.2, "#d8d2c6");
  for (const [z0, z1] of [[3.1, E0], [E1, 86.9]]) long(b, HIGH - 0.1, HIGH + 0.1, FLOOR, CEIL, z0, z1, "#e6e7e5");
  long(b, EAST - 0.15, EAST, FLOOR, CEIL, E0, 47, "#d8d2c6");
  long(b, EAST - 0.15, EAST, FLOOR, CEIL, 51, E1, "#d8d2c6");
  const BRICK = "#6a5549";
  for (const [z0, z1] of [[18, 26.6], [27.4, 36], [36.8, 45.6], [52.4, 61], [61.8, 71]]) shopfront(b, "z", EAST + 0.93, 1, z0, z1, { tint: BRICK });
  shopfront(b, "z", HIGH + 0.14, 1, 5, 12.6, { tint: "#26282b" });
  for (const [z0, z1] of [[38, 43], [51.5, 56.5]]) { // 真ん中の店。四方がガラスの陳列台
    const [x0, x1] = [-33.6, -24.4];
    block(b, x0 + 1, x1 - 1, FLOOR, CEIL, z0 + 1, z1 - 1, BRICK);
    shopfront(b, "x", z0, -1, x0 + 1, x1 - 1, { tint: BRICK });
    shopfront(b, "x", z1, 1, x0 + 1, x1 - 1, { tint: BRICK });
    shopfront(b, "z", x1, 1, z0 + 1, z1 - 1, { tint: BRICK });
    shopfront(b, "z", x0, -1, z0 + 1, z1 - 1, { tint: BRICK });
  }
  // アトレ改札。れんがの通路の奥に改札機がある
  const TILE = "#c9a988";
  for (const z of [46.9, 51.1]) for (let i = 0; i < 24; i++) block(b, -58, EAST, FLOOR + i * 0.13, FLOOR + i * 0.13 + 0.118, z - 0.1, z + 0.1, i % 4 === 3 ? "#b08a6c" : i % 2 ? TILE : "#d3b698");
  mat(b, -58, EAST, 47, 51, FLOOR + 0.008, "pavers", 2.4, "#c9c2b6");
  block(b, -58, EAST, CEIL, CEIL + 0.08, 47, 51, "#efe7d8");
  for (let x = -56; x < EAST; x += 3) b.box(x, CEIL - 0.03, 49, 0.3, 0.04, 0.3, "#ffffff", "tube");
  wickets(b, { along: "x", from: -50.4, dir: -1, across: [47.05, 50.95], y: FLOOR + 0.008, guide: 49, lanes: 4, cards: true });
  block(b, -58.1, -58, FLOOR, CEIL, 47, 51, "#ded6c6");
  for (const u of [-1, 1]) b.box(-57.96, FLOOR, 49 + u * 0.8, 0.06, 2.4, 1.55, "#55646b");
  hang(board([[null, "アトレ改札（交通系ICカード専用）", "atré Gate (IC cards only)"]], 3.9, 0.46, "#3b3532", "#ffffff"), 3.9, 0.46, EAST + 0.04, FLOOR + 2.75, 49, [1, 0]);
  b.box(EAST - 0.05, FLOOR + 2.5, 49, 0.16, CEIL - FLOOR - 2.5, 4, "#3b3532");
  yield;
  // ロッカー・案内
  long(b, 3.6, 4.6, FLOOR, FLOOR + 2, 36, 48, "#e7e9e6");
  for (let i = 0; i < 20; i++) for (const h of [0.06, 0.7, 1.34]) b.box(3.58, FLOOR + h, 36.3 + i * 0.6, 0.04, 0.6, 0.55, i === 9 ? "#1d2326" : "#f3f4f1");
  overhead(-13.6, 8.4, 8.6, [["up", "中央北改札", "Central Gate (North)", 1.2], ["right", "中央西口", "Central West Exit"]].toReversed(), ways, 11.2);
  overhead(-13.4, 56, 8.6, [["up", "中央北改札", "Central Gate (North)"], ["up", "5・6　南武線", "Nambu Line"]], [["up", "北改札", "North Gate"], ["left", "アトレ改札", "atré Gate"]], 11.2);
  overhead(-13.4, 71.6, 8.6, ways, [["up", "北改札", "North Gate"], ["up", "北口", "North Exit", 0.8]], 11.2);
  guideZ(b, -13.8, 4.4, 84.6);
  for (const [x, z, yaw] of [[-12, 7, 0.1], [-15.6, 11, 3], [-11, 18, 0.2], [-14.8, 28, 3.1], [-1.4, 27, 1.5], [-12.4, 34, -0.2], [-15.8, 47, -1.6], [-24, 47.6, -1.4], [-29, 36.4, 0.1], [-29.6, 58, 3], [-43.6, 23, -1.6], [-43.4, 41, -1.5], [-11.4, 62, 0.1], [-14.9, 70, 3.1], [-10.6, 77, 0], [-1, 62, 1.5], [-22.6, 40.4, -1.5], [-36, 48.4, 1.5], [-15, 82, 0.1]]) stand(x, z, yaw);
  for (let i = 0; i < 34; i++) { const x = -84 + ((i * 37) % 128), z = -20 + ((i * 53) % 19); if (Math.hypot(x - 12, z + 11) > 2.4) stand(x, z, i % 2 ? Math.PI / 2 : -Math.PI / 2); }
  yield;

  // ---- 南の端の、のりかえ専用通路 ----
  const [L0, L1, M0, M1] = [-37.6, -2.6, -132.6, -127];
  block(b, L0, L1, FLOOR - 0.5, FLOOR, M0, M1, "#a9aaa6");
  mat(b, L0, L1, M0, M1, FLOOR + 0.006, "pavers", 2.4, "#a7a6a2");
  const skirt = (x0, x1, z) => { block(b, x0, x1, FLOOR, FLOOR + 1.1, z - 0.06, z + 0.06, "#d5d8d7"); b.box((x0 + x1) / 2, FLOOR + 1.1, z, x1 - x0, 1.1, 0.03, "#ffffff", "pane"); block(b, x0, x1, FLOOR + 2.2, FLOOR + 2.9, z - 0.06, z + 0.06, "#d5d8d7"); for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / Math.max(1, Math.round((x1 - x0) / 2.4))) b.box(x, FLOOR + 1.1, z, 0.1, 1.1, 0.1, "#d5d8d7"); };
  skirt(L0, L1, M0);
  { let x = L0; for (const s of plan.filter((s) => s.narrow).sort((p, q) => p.x(-127) - q.x(-127))) { const c = s.x(-127), w = s.half + 0.1; if (c - w - x > 0.2) skirt(x, c - w, M1); x = c + w; } if (L1 - x > 0.2) skirt(x, L1, M1); }
  for (const x of [L0, L1]) block(b, x - 0.06, x + 0.06, FLOOR, FLOOR + 2.9, M0, M1, "#d5d8d7");
  block(b, L0 - 0.3, L1 + 0.3, FLOOR + 2.9, FLOOR + 3.05, M0 - 0.3, M1 + 0.3, "#8d9594");
  for (let x = L0 + 2; x < L1; x += 4) b.box(x, FLOOR + 2.82, -129.8, 2.2, 0.06, 0.14, "#ffffff", "tube");
  for (const [name, { at, top }] of Object.entries(ISLANDS)) { b.box(read(at, -130), GROUND, -130.6, 0.8, FLOOR - 0.5 - GROUND, 0.8, "#b4b8b6"); void top; hang(tracks(...LINES[name].toReversed()), 2.8, 0.44, read(at, -127), FLOOR + 2.55, M1 - 0.1, [0, -1]); }
  yield;

  // ---- 中央東口。地上の広間から、大階段とエスカレーターで中央通路へ上がる ----
  const [Z0, Z1, SIDE] = [-24, 2, -5.2], FOOT = -117.4, HEAD = -104.4, y0 = GROUND + 0.04, PALE = "#e6e4de";
  for (const [x0, x1, z0, z1] of cells([-129.9, -103], [Z0, Z1], [])) mat(b, x0, x1, z0, z1, y0, "marble", 1.8, "#d9c9b0"); // 大判の、ベージュの石
  forecourt(town, y0, onRoad);
  block(b, HEAD, -92, FLOOR - 0.4, FLOOR, -23, 1, "#c9c5bb");
  mat(b, HEAD, -92, -23, 1, FLOOR + 0.006, "pavers", 2.4, "#dcd7cc");
  const flightX = (z0, z1, tint, moving) => { // x の向きに上がる段
    const n = moving ? 34 : 42, rest = moving ? 0 : 1.6, run = HEAD - FOOT - rest;
    for (let i = 0; i < n; i++) {
      const a = FOOT + (run * i) / n + (i >= n / 2 ? rest : 0), c = FOOT + (run * (i + 1)) / n + (i + 1 > n / 2 ? rest : 0) + (i + 1 === n / 2 ? rest : 0), y = y0 + ((FLOOR - y0) * (i + 1)) / n;
      block(b, a, c, y - (FLOOR - y0) / n, y, z0, z1, i % 2 ? tint : new THREE.Color(tint).multiplyScalar(0.95));
      block(b, a, a + 0.05, y, y + 0.005, z0, z1, moving ? "#e3b51f" : "#55585a");
    }
    const half = FOOT + run / 2, mid = (y0 + FLOOR) / 2;
    underside(b, [[FOOT, y0], [half, mid], [half + rest, mid], [HEAD, FLOOR]], (x) => [x, (z0 + z1) / 2], z1 - z0, () => y0, tint);
  };
  /** 階段の脇の、斜めの板。 */
  const rail = (z, h0, h1, w, tint, kind = "plain") => { const f = [[FOOT, y0 + h0], [HEAD, FLOOR + h0], [HEAD, FLOOR + h1], [FOOT, y0 + h1]]; for (const s of [-1, 1]) { const p = f.map(([x, y]) => [x, y, z + (s * w) / 2]); b.face(kind, (s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((k) => p[k]), [0, 0, s], null, tint); } const [p, q] = [f[3], f[2]], l = Math.hypot(q[0] - p[0], q[1] - p[1]); b.face(kind, [[p[0], p[1], z - w / 2], [p[0], p[1], z + w / 2], [q[0], q[1], z + w / 2], [p[0], p[1], z - w / 2], [q[0], q[1], z + w / 2], [q[0], q[1], z - w / 2]], [-(q[1] - p[1]) / l, (q[0] - p[0]) / l, 0], null, tint); };
  flightX(-23, -15.2, "#bdbab2");
  flightX(-9, SIDE - 0.2, "#bdbab2");
  { const long = (FLOOR - y0) * Math.sqrt(3) + 4.28; for (const [k, z] of [-14.4, -12.9, -11.4, -9.9].entries()) escalator(b, { at: (d) => [HEAD + 0.6 - long + d, z], out: [0, 1], long, y0, y1: FLOOR, body: 1.5, up: k > 1, glass: true }); }
  for (const z of [-22.9, -19.1, -15.3, -8.9, SIDE - 0.3]) for (const h of [0.6, 0.84]) rail(z, h, h + 0.045, 0.045, "#cfd4d6", "brushed");
  // 両側の壁と、上の広間の壁・天井
  block(b, -129.9, -92, y0, 12.9, Z0 + 0.6, Z0 + 0.8, PALE);
  block(b, FOOT - 0.4, HEAD, y0, FLOOR, SIDE, SIDE + 0.2, PALE);
  block(b, FOOT - 0.4, FOOT - 0.2, y0, 12.9, SIDE, Z1, PALE);
  block(b, -129.9, FOOT, y0, 4.6, Z1 - 0.2, Z1, PALE);
  block(b, FOOT, HEAD, FLOOR - 0.4, FLOOR, SIDE, Z1, "#c9c5bb");
  mat(b, FOOT, HEAD, SIDE, 1, FLOOR + 0.006, "pavers", 2.4, "#dcd7cc");
  block(b, FOOT, HEAD, FLOOR, FLOOR + 1.1, SIDE, SIDE + 0.12, "#eceded");
  block(b, FOOT, HEAD, FLOOR + 1.1, FLOOR + 1.16, SIDE - 0.02, SIDE + 0.14, STEEL, "brushed");
  block(b, FOOT, -92, FLOOR, 12.9, 1, 1.2, PALE);
  block(b, FOOT - 0.4, -92, 12.85, 12.95, Z0 + 0.6, 1.2, "#dedbd2");
  for (let x = FOOT + 2; x < -93; x += 4) for (const z of [-19.5, -11, -2.5]) b.box(x, 12.8, z, 2.2, 0.05, 3.4, "#fbfaf4", "glow");
  block(b, -129.9, FOOT - 0.4, 4.4, 4.5, Z0 + 0.6, Z1, "#cbc6bb"); // 手前の低い天井
  for (let x = -128; x < FOOT - 1; x += 3.2) for (let z = -21; z < 1; z += 4.4) b.box(x, 4.36, z, 1.8, 0.05, 1.8, "#fbfaf4", "glow");
  block(b, FOOT - 0.5, FOOT - 0.3, 4.4, 12.9, Z0 + 0.6, Z1, PALE);
  hang(board([["up", "JR線　改札", "JR Lines Ticket Gates"], ["up", "中央西口・ラゾーナ川崎", "Central West Exit / LAZONA", 1.3]], 10, 0.6, "#1b2750", "#ffffff"), 10, 0.6, FOOT - 0.55, 4.02, -14, [-1, 0]);
  b.box(FOOT - 0.42, 3.7, -14, 0.2, 0.66, 10.1, "#121b38");
  hang(board([["up", "中央東口・京浜電鉄線", "Central East Exit"], ["up", "バスのりば", "Buses", 0.7]], 9, 0.7, "#1b2750", "#ffffff"), 9, 0.7, FOOT - 0.27, 9.4, -14, [1, 0]);
  for (const x of [-126.2, -121.6]) for (const z of [-20.6, -12, -3.4]) b.box(x, y0, z, 0.9, 4.4 - y0, 0.9, "#b9a58c"); // 石張りの柱
  { // エレベーターと案内図
    const x = FOOT - 0.42;
    b.box(x, y0, -1.6, 0.06, 2.3, 1.3, "#7f878b");
    for (const u of [-0.29, 0.29]) b.box(x - 0.02, y0 + 0.03, -1.6 + u, 0.05, 2.1, 0.56, "#d5dadc", "brushed");
    hang(board([[null, "エレベーター", "Elevator"]], 1.7, 0.36, "#1d2b52", "#ffffff"), 1.7, 0.36, x - 0.05, y0 + 2.6, -1.6, [-1, 0]);
  }
  guideX(b, -5.5, -133.2, FOOT - 0.5, y0 + 0.004);
  guideX(b, -7, HEAD + 1, -96, FLOOR);
  for (const [x, z, yaw] of [[-124, -14, 1.6], [-119.6, -8, -1.5], [-123.6, -2, 1.4], [-127.6, -9, 1.5], [-120.2, -19.4, -1.6]]) stand(x, z, yaw, y0);
}
