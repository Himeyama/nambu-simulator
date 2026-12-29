// 京急川崎駅の中。1階の改札と大師線のホーム、中2階、本線の2つのホームへ上がる階段とエスカレーター。
// 部屋の並びと見た目は駅の中を歩く動画から。高さと細かい寸法は推定。会社の標章は入れない。
// 座標は x = 線路からの横位置（左が正）、y = 足元の地面からの高さ、z = 駅の中心からの距離。
import * as THREE from "three";
import { MATERIALS } from "./scenery.js?v=73";
import { wickets } from "./wickets.js?v=73";
import { escalator } from "./escalators.js?v=73";
import { drinks } from "./drinks.js?v=73";
import { mat, panel, write } from "./shukugawara.js?v=73";
import { glazing } from "./plaza.js?v=73";
import { canopy } from "./entrances.js?v=73";
import { keikyuSign, keikyuTrack } from "./keikyu.js?v=73";
import { CHARTED2, block, board, cells, incline, lamplit, lockers, long, shopfront, ticketing } from "./kawasaki.js?v=73";
import { Charts } from "./roomlight.js?v=73";

const GROUND = -0.6;
export const LOW = -0.36, MID = 1.9, LID = 4.72; // 1階の床、中2階の床、天井
const R = -17.4, L = 14.4, S = -30, STEP0 = 5.1, STEP1 = 9.5, N = 30, END = 45.2; // 右と左の壁、南の壁、大階段の足元と上端、中2階の北の壁、エスカレーターの奥
const GATE = -10.6; // 改札機の入る側の端
const BIG = [-6.8, 3.2]; // 大階段の横の範囲
const HALL = [9, 13.9], OUT = 25; // 大師線へ下りずに続く坂の横の範囲と、ホームに出る所
const MIDX = [-16.6, 8.7]; // 中2階の横の範囲
export const FLIGHTS = [[10, -4], [30, 44.45]]; // ホームへの階段とエスカレーター [足元, 上端]。rides.js の stairs と同じ
const HALF = 1.5;
const TILE = "#f0efec", PALE = "#e9e7e1", NAVY = "#1b1e5e", WHITE = "#f4f4f1", DARK = "#2a2d33", TEAL = "#2f8f93", STEEL = "#b9bec1", YELLOW = "#ffd21c";
const DAISHI = ["小島新田方面", "for Kojimashinden", "小岛新田方向", "고지마신덴 방면"];
const NAMES = { mark: "KK", names: { 京急川崎: ["20", "けいきゅうかわさき", "Keikyū Kawasaki", "京急川崎", "게이큐 가와사키"], 港町: ["21", "みなとちょう", "Minatochō", "港町", "미나토초"] } };

/** 光る広告。文字は書かない。 */
const advert = (wide, high, hue) => panel(Math.min(1400, Math.round(220 * wide)), Math.round(220 * high), (g, w, h) => {
  const sky = g.createLinearGradient(0, 0, w, h); sky.addColorStop(0, `hsl(${hue} 62% 74%)`); sky.addColorStop(1, `hsl(${hue + 34} 58% 48%)`);
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = "rgba(255,255,255,.3)"; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(w * ((i * 0.23) % 1), h * (0.3 + (i % 3) * 0.25), h * (0.16 + (i % 4) * 0.06), 0, 7); g.fill(); }
  g.fillStyle = "rgba(255,255,255,.88)"; g.fillRect(w * 0.06, h * 0.72, w * 0.5, h * 0.06); g.fillRect(w * 0.06, h * 0.82, w * 0.34, h * 0.04);
});
/** 駅の周りの地図。 */
const chart = () => panel(900, 620, (g, w, h) => {
  g.fillStyle = "#f3efe2"; g.fillRect(0, 0, w, h);
  g.strokeStyle = "#ffffff"; g.lineWidth = 20; for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(-20, 40 + i * 104); g.lineTo(w + 20, 10 + i * 96); g.moveTo(30 + i * 150, -20); g.lineTo(60 + i * 146, h + 20); g.stroke(); }
  g.fillStyle = "#b9d8a5"; g.fillRect(180, 130, 110, 70); g.fillRect(620, 420, 130, 80);
  g.strokeStyle = "#3a62b0"; g.lineWidth = 13; g.beginPath(); g.moveTo(0, h * 0.52); g.lineTo(w, h * 0.44); g.stroke();
  g.fillStyle = NAVY; g.fillRect(0, 0, w, 62); write(g, "駅周辺案内図　Station Area Map", 24, 34, "bold 32px sans-serif", "#fff", "left", w - 40);
});
/** 階段の蹴上げに貼る、行き先の帯。 */
const tread = () => panel(1400, 74, (g, w, h) => { g.fillStyle = NAVY; g.fillRect(0, 0, w, h); write(g, "羽田空港方面　for Haneda Airport　　横浜方面　for Yokohama", w / 2, h / 2 + 2, "bold 44px sans-serif", "#fff", "center", w - 60); });

/** 丸い柱。黒い帯の間に、広告か無地の筒を巻く。 */
function pillar(b, x, z, r, y0, y1, wrap = null) {
  b.tube([x, y0, z], [x, y1, z], r, WHITE, 18);
  for (const [y, h] of [[y0, 0.16], [y0 + 0.62, 0.06], [y0 + 2.3, 0.06]]) b.tube([x, y, z], [x, y + h, z], r + 0.012, DARK, 18);
  if (wrap) b.tube([x, y0 + 0.7, z], [x, y0 + 2.28, z], r + 0.01, wrap, 18);
}
/** z に沿って傾いた、縁のそろった壁。下の端は y0→y1、上の端は top0→top1。 */
const wedge = (b, x0, x1, za, zb, [y0, y1], [top0, top1], tint, kind) => incline(b, za, [x0, x1], [y0, top0], zb, [x0, x1], [y1, top1], tint, kind);

/** 天井。白い板を並べ、丸い灯りを埋める。holes は [z0, z1, x0, x1]。 */
function ceiling(b, xs, zs, holes, { every = 3.4, tint = WHITE, lamp = true } = {}) {
  for (const [x0, x1, z0, z1] of cells(xs, zs, holes)) block(b, x0, x1, LID, LID + 0.1, z0, z1, tint);
  if (!lamp) return;
  for (let x = xs[0] + 1.6; x < xs[1] - 0.8; x += every) for (let z = zs[0] + 1.6; z < zs[1] - 0.6; z += every) {
    if (holes.some(([z0, z1, x0, x1]) => x > x0 - 0.3 && x < x1 + 0.3 && z > z0 - 0.3 && z < z1 + 0.3)) continue;
    b.tube([x, LID - 0.02, z], [x, LID, z], 0.17, "#d5d6d3", 12);
    b.box(x, LID - 0.035, z, 0.2, 0.02, 0.2, "#ffffff", "tube");
  }
}

/** 駅を b に積む。center(ホームの番号, z) はホームの中心の横位置、deck(z) はホームの床の高さ。 */
export function* keikyuKawasaki(town, hang, plate, onRoad, bounds, { center, deck }) {
  town.charts = new Charts(CHARTED2, 1);
  const b = lamplit(town, "Kk"), crowd = (town.crowd ??= []), stand = (x, y, z, yaw) => crowd.push([x, y, z, yaw]);
  const put = (material, w, h, x, y, z, facing) => hang(material, w, h, x, y, z, { "z+": [0, 1], "z-": [0, -1], "x+": [1, 0], "x-": [-1, 0] }[facing]);
  const navy = (parts, wide, high, x, y, z, n) => { b.box(x - n[0] * 0.05, y - high / 2 - 0.03, z - n[1] * 0.05, n[0] ? 0.08 : wide + 0.06, high + 0.06, n[0] ? wide + 0.06 : 0.08, DARK); hang(board(parts, wide, high, NAVY, "#ffffff"), wide, high, x, y, z, n); };
  const cx = [0, 1].map((i) => center(i, 0)); // 階段のおよその中心
  const wells = [0, 1].flatMap((i) => FLIGHTS.map(([p, q]) => [Math.min(p, q), Math.max(p, q), i]));

  // ---- 1階の床と壁 ----
  long(b, R, L, GROUND - 0.5, LOW, S, STEP0, "#a9aaa6");
  for (const [x0, x1, z0, z1] of cells([R, GATE + 0.8], [S, STEP0], [])) mat(b, x0, x1, z0, z1, LOW + 0.006, "pavers", 2.4, "#cfccc6");
  for (const [x0, x1, z0, z1] of cells([GATE + 0.8, L], [S, STEP0], [])) mat(b, x0, x1, z0, z1, LOW + 0.006, "pavers", 3.6, "#d2c6ba"); // 改札の中は、茶灰の大きめのタイル
  const DOOR = [-14.6, -5.4], TOP = GROUND + 3.2; // 通りからの入口
  /** 外の壁。x が一定の面。 */
  const side = (x, d, z0, z1, y0, y1, tint = TILE) => { long(b, Math.min(x, x + d), Math.max(x, x + d), y0, y1, z0, z1, tint); };
  for (const [z0, z1, y0] of [[S, DOOR[0], GROUND - 0.5], [DOOR[0], DOOR[1], TOP], [DOOR[1], STEP0, GROUND - 0.5]]) side(R, 0.16, z0, z1, y0, LID, TILE);
  side(L, -0.16, S, 2.4, GROUND - 0.5, LID);
  for (const [z, s] of [[S, 1]]) block(b, R, L, GROUND - 0.5, LID, z, z + s * 0.16, TILE);
  // 大階段の両脇の壁
  for (const [x0, x1] of [[R, BIG[0]], [BIG[1], HALL[0]], [HALL[1], L]]) { // ホームへの階段が上を通る所は、低くする
    const c = cx.find((x) => x > x0 && x < x1), wall = (p, q, top) => block(b, p, q, LOW, top, STEP0, STEP0 + 0.14, TILE);
    if (c === undefined) { wall(x0, x1, LID); continue; }
    wall(x0, c - HALF - 0.12, LID); wall(c - HALF - 0.12, c + HALF + 0.12, 3.3); wall(c + HALF + 0.12, x1, LID);
  }
  ceiling(b, [R, L], [S, STEP1], [[-18.5, -9.5, -4.4, 4.6], ...cx.map((x) => [2.6, STEP1, x - HALF - 0.1, x + HALF + 0.1])]);
  yield;
  // 改札の中の、大きな四角い光る天井
  { const [x0, x1, z0, z1] = [-4.4, 4.6, -18.5, -9.5], up = LID + 0.16;
    block(b, x0, x1, up + 0.02, up + 0.07, z0, z1, "#fbfaf4", "glow");
    for (let i = 0; i <= 6; i++) { const t = i / 6; b.box(x0 + (x1 - x0) * t, LID - 0.02, (z0 + z1) / 2, i % 6 ? 0.07 : 0.26, up - LID + 0.05, z1 - z0, WHITE); b.box((x0 + x1) / 2, LID - 0.02, z0 + (z1 - z0) * t, x1 - x0, up - LID + 0.05, i % 6 ? 0.07 : 0.26, WHITE); } }
  for (const [x, z, wrap] of [[-13.6, -20, "#d98fa8"], [-13.6, 1.4, "#d98fa8"], [-6.4, -23, null], [-6.4, -5, "#7fb0d8"], [6.6, -23, "#d9b36a"], [6.6, -5, null], [12, -14, null]]) if (!onRoad(x, z)) pillar(b, x, z, 0.46, LOW, LID, wrap);

  // ---- 改札 ----
  const lanes = [-15.85, -2.85];
  wickets(b, { along: "x", from: GATE, dir: 1, across: lanes, y: LOW + 0.006, guide: -8.9, lanes: 14, cards: true });
  const g0 = GATE + 0.25, g1 = GATE + 0.75;
  block(b, g0, g1, LOW + 2.62, LID, lanes[0] - 0.3, lanes[1] + 0.3, "#e4e3de");
  for (const z of lanes) b.box((g0 + g1) / 2, LOW, z + Math.sign(z + 9) * 0.16, 0.5, 2.7, 0.3, STEEL, "brushed");
  { const m = (lanes[0] + lanes[1]) / 2, wide = lanes[1] - lanes[0];
    navy([["up", "本線　羽田空港・品川・横浜方面", "Main Line for Haneda Airport, Shinagawa & Yokohama", 1.5], ["up", "大師線　小島新田方面", "Daishi Line for Kojimashinden", 1]], wide, 0.72, g0 - 0.06, LOW + 3.06, m, [-1, 0]);
    navy([["up", "出口　Exit", "JR線・川崎アゼリア", 1], [null, "のりかえ　JR線", "Transfer to JR Lines", 1]], wide, 0.72, g1 + 0.06, LOW + 3.06, m, [1, 0]); }
  // 窓口。ガラスの向こうに駅員の机がある
  { const [z0, z1] = [-22.4, lanes[0] - 0.32];
    block(b, g0, g1 + 1.4, LOW, LOW + 1.02, z0, z1, "#d5d4ce"); block(b, g0 - 0.12, g1 + 1.5, LOW + 1.02, LOW + 1.07, z0, z1, DARK);
    for (const x of [g0, g1 + 1.4]) { block(b, x - 0.015, x + 0.015, LOW + 1.07, LOW + 2.6, z0, z1, "#ffffff", "pane"); for (let z = z0; z <= z1 + 0.01; z += (z1 - z0) / 4) b.box(x, LOW + 1.07, z, 0.06, 1.55, 0.06, STEEL); }
    block(b, g0, g1 + 1.4, LOW + 2.6, LID, z0, z1, "#e4e3de");
    navy([[null, "駅事務室　きっぷ・精算", "Station Office", 1]], z1 - z0 - 0.4, 0.5, g0 - 0.06, LOW + 2.98, (z0 + z1) / 2, [-1, 0]); }
  block(b, g0, g1, LOW, LID, S, -22.4, TILE);
  block(b, g0, g1, LOW, LID, lanes[1] + 0.3, STEP0, TILE);
  hang(advert(5.4, 1.5, 200), 5.4, 1.5, g0 - 0.03, LOW + 1.75, 1.6, [-1, 0]);
  yield;
  // 改札の外。券売機と、地図
  ticketing(b, -14.2, STEP0 - 0.02, -1, 4, LOW);
  b.box(-14.2, LOW + 2.32, STEP0 - 0.06, 5.6, 0.62, 0.1, NAVY);
  hang(board([[null, "きっぷうりば", "Tickets"], [null, "チャージ", "IC Card Charge", 0.7]], 5.4, 0.54, NAVY, "#ffffff"), 5.4, 0.54, -14.2, LOW + 2.63, STEP0 - 0.13, [0, -1]);
  hang(chart(), 2.6, 1.79, R + 0.19, LOW + 1.75, -18.6, [1, 0]);
  for (const [z, hue] of [[-24.6, 12], [-1.6, 330]]) { b.box(R + 0.19, LOW + 0.78, z, 0.08, 1.72, 3.2, DARK); hang(advert(3, 1.56, hue), 3, 1.56, R + 0.24, LOW + 1.64, z, [1, 0]); }
  shopfront(b, "z", g0 - 0.94, -1, S + 0.4, -23, { y: LOW, tint: "#b3262e", look: 1 });
  // 誘導ブロック。入口から改札の広い通路を抜け、階段と大師線へ分かれる
  const gx = (z, x0, x1, y) => mat(b, x0, x1, z - 0.15, z + 0.15, y + 0.014, "guideX", 0.3), gz = (x, z0, z1, y) => { for (let z = z0, n = Math.max(1, Math.round((z1 - z0) / 6)), i = 0; i < n; i++, z += (z1 - z0) / n) mat(b, x - 0.15, x + 0.15, z, z + (z1 - z0) / n, y + 0.014, "guideZ", 0.3); };
  const dots = (x0, x1, z0, z1, y) => mat(b, x0, x1, z0, z1, y + 0.016, "tactile", 0.3);
  gx(-8.9, R + 0.3, GATE - 0.6, LOW); gx(-8.9, GATE + 2.2, -1.65, LOW); dots(-1.65, -1.35, -9.05, -8.75, LOW); gz(-1.5, -8.75, STEP0 - 0.6, LOW); gx(-8.9, -1.35, 11.3, LOW); dots(11.3, 11.6, -9.05, -8.75, LOW); gz(11.45, -8.75, STEP0, LOW);
  dots(BIG[0] + 0.1, BIG[1] - 0.1, STEP0 - 0.6, STEP0 - 0.3, LOW);

  // ---- 改札の中の、店と広告 ----
  shopfront(b, "z", L - 1.1, -1, -27.6, -17.4, { y: LOW, tint: "#c3322f", look: 0 });
  shopfront(b, "x", S + 1.1, 1, -7.6, 3.4, { y: LOW, tint: "#f0eee8", look: 0, light: "#ffffff" });
  b.box(-2.1, LOW + 3.12, S + 1.16, 11, 0.34, 0.1, "#fbfaf4", "glow");
  shopfront(b, "x", S + 1.1, 1, 4.4, 13.4, { y: LOW, tint: "#b3262e", look: 1 });
  for (const [z, hue] of [[-14, 205], [-9.6, 36], [-5.2, 150]]) { b.box(L - 0.2, LOW + 0.78, z, 0.08, 1.92, 3.9, DARK); hang(advert(3.7, 1.76, hue), 3.7, 1.76, L - 0.25, LOW + 1.74, z, [-1, 0]); }
  b.box(6.1, LOW + 0.9, STEP0 - 0.04, 5, 1.7, 0.08, DARK); hang(chart(), 2.3, 1.58, 4.9, LOW + 1.75, STEP0 - 0.09, [0, -1]); hang(advert(2.2, 1.58, 280), 2.2, 1.58, 7.4, LOW + 1.75, STEP0 - 0.09, [0, -1]);
  navy([["up", "4-7　本線", "Main Line", 1.1], ["right", "1-3　大師線", "Daishi Line", 1]], 7.4, 0.6, 0.4, LOW + 3.3, STEP0 - 3, [0, -1]);
  for (const x of [-2.6, 3.4]) b.box(x, LOW + 3.6, STEP0 - 2.95, 0.05, LID - LOW - 3.6, 0.05, STEEL);
  navy([["up", "1-3　大師線　小島新田方面", "Daishi Line for Kojimashinden"]], 4.6, 0.56, (HALL[0] + HALL[1]) / 2, LOW + 3.3, STEP0 - 0.4, [0, -1]);
  yield;

  // ---- 大階段。両側と中央に手すりがあり、蹴上げに行き先の帯が並ぶ ----
  const steps = 14, tall = (MID - LOW) / steps, deep = (STEP1 - STEP0) / steps, mid = (BIG[0] + BIG[1]) / 2, broad = BIG[1] - BIG[0], label = tread();
  for (let i = 0; i < steps; i++) {
    const z = STEP0 + deep * i, y = LOW + tall * (i + 1);
    block(b, BIG[0], BIG[1], Math.max(LOW - 0.1, y - 0.5), y, z, z + deep + 0.01, i % 2 ? "#cfcbc4" : "#c8c4bd");
    block(b, BIG[0], BIG[1], y, y + 0.006, z, z + 0.05, "#55585a");
    if (i % 4 === 2) for (const s of [-1, 1]) hang(label, broad / 2 - 0.5, tall - 0.03, mid + (s * broad) / 4, y - tall / 2, z - 0.012, [0, -1]);
  }
  for (const x of [BIG[0], BIG[1]]) long(b, x - 0.07, x + 0.07, LOW, LID, STEP0, STEP1 + 0.02, TILE);
  for (const x of [BIG[0] + 0.17, mid - 0.06, mid + 0.06, BIG[1] - 0.17]) for (const h of [0.62, 0.84]) wedge(b, x - 0.02, x + 0.02, STEP0, STEP1, [LOW + h, MID + h], [LOW + h + 0.04, MID + h + 0.04], "#d9dcdd", "brushed");
  for (let i = 0; i <= 3; i++) { const t = i / 3; b.box(mid, LOW + (MID - LOW) * t, STEP0 + (STEP1 - STEP0) * t, 0.05, 0.86, 0.05, "#d9dcdd", "brushed"); }
  { const t = chart(); hang(t, 2.2, 1.52, BIG[1] - 0.09, MID + 0.9, STEP1 - 1.6, [-1, 0]); hang(advert(2.6, 1.3, 20), 2.6, 1.3, BIG[0] + 0.09, MID + 0.9, STEP1 - 1.8, [1, 0]); }

  // ---- 中2階 ----
  long(b, ...MIDX, MID - 0.35, MID, STEP1, N + 0.3, "#b4b2ac");
  for (const [x0, x1, z0, z1] of cells(MIDX, [STEP1, N + 0.3], [])) mat(b, x0, x1, z0, z1, MID + 0.006, "pavers", 1.2, "#f0ede6");
  long(b, MIDX[0] - 0.14, MIDX[0], MID - 0.35, LID, STEP1, N, TILE);
  long(b, MIDX[1], MIDX[1] + 0.14, MID - 0.35, LID, STEP1, N, TILE);
  // 南と北の壁。階段とエスカレーターの口だけ空ける
  const mouths = cx.map((x) => [x - HALF - 0.12, x + HALF + 0.12]).sort((p, q) => p[0] - q[0]);
  for (const [z, holes] of [[STEP1, [...mouths, BIG].sort((p, q) => p[0] - q[0])], [N, mouths]]) {
    let x = MIDX[0];
    for (const [a, c] of [...holes, [MIDX[1], MIDX[1]]]) { if (a - x > 0.05) block(b, x, a, MID, LID, z - (z === N ? 0 : 0.14), z + (z === N ? 0.14 : 0), PALE); x = c; }
  }
  ceiling(b, MIDX, [STEP1, N], [...cx.map((x) => [STEP1, 10.2, x - HALF - 0.1, x + HALF + 0.1])], { every: 3 });
  for (let x = MIDX[0] + 0.6; x < MIDX[1]; x += 1.2) block(b, x - 0.012, x + 0.012, LID - 0.006, LID, 10.3, N, "#c9c9c4"); // 白い板張りの目地
  for (const [x, z] of [[-1.8, 16], [-1.8, 25], [-14.4, 25.6]]) { b.box(x, MID, z, 1.15, LID - MID, 1.15, "#a3968a"); for (let y = MID + 0.3; y < LID; y += 0.3) b.box(x, y, z, 1.16, 0.012, 1.16, "#8b7f74"); }
  hang(advert(0.9, 1.5, 340), 0.9, 1.5, -1.8, MID + 1.5, 16 - 0.6, [0, -1]);
  shopfront(b, "z", MIDX[0] + 0.94, 1, 12.4, 20.6, { y: MID, high: 2.4, tint: "#b3262e", look: 0 });
  lockers(b, -6.6, -2.6, N - 0.02, -1, "#d9dcd8", MID);
  for (const x of [-0.4]) for (const k of [0, 1.15]) drinks(b, put, MIDX[1] - 0.45, MID, 16.2 + k, "x-", k ? "blue" : "red"), void x;
  b.box(1.6, MID + 0.8, N - 0.03, 3, 1.6, 0.06, DARK); hang(chart(), 2.1, 1.45, 1.6, MID + 1.6, N - 0.07, [0, -1]);
  gz(-1.5, STEP1 + 0.6, 12.6, MID); dots(BIG[0] + 0.1, BIG[1] - 0.1, STEP1 + 0.3, STEP1 + 0.6, MID); dots(-1.65, -1.35, 12.6, 12.9, MID); gx(12.75, cx[1], -1.65, MID); gx(12.75, -1.35, cx[0], MID);
  yield;

  // ---- 本線のホームへの階段（南へ上がる）と、2本並びのエスカレーター（北へ上がる） ----
  const WORDS = [["4・5", "品川・羽田空港方面", "for Shinagawa & Haneda Airport"], ["6・7", "横浜・三崎口方面", "for Yokohama & Misakiguchi"]];
  for (const [i] of cx.entries()) {
    for (const [k, [foot, head]] of FLIGHTS.entries()) {
      const dir = Math.sign(head - foot), y1 = deck(head), rise = y1 - MID, run = head - foot, at = (t) => foot + run * t, high = (t) => MID + rise * t, x = (z) => center(i, z);
      if (!k) {
        const count = Math.round(rise / 0.165), REST = 1.3 / Math.abs(run), half = count >> 1, place = (n) => (n / count) * (1 - REST) + (n >= half ? REST : 0);
        for (let n = 0; n < count; n++) {
          const [a, c] = [n === half ? place(n) - REST : place(n), n + 1 === half ? place(n + 1) - REST : place(n + 1)].map(at), m = (a + c) / 2, y = MID + (rise * (n + 1)) / count;
          b.box(x(m), y - 0.42, m, HALF * 2, 0.42, Math.abs(c - a) + 0.01, n % 2 ? "#c3c0b9" : "#bcb9b2"); b.box(x(m), y, a + dir * 0.03, HALF * 2, 0.006, 0.06, n ? "#4c4f51" : "#e3b51f");
        }
        for (const u of [-1, 1]) for (const h of [0.62, 0.84]) for (let n = 0; n < 4; n++) { const [p, q] = [n / 4, (n + 1) / 4], o = u * (HALF - 0.1); incline(b, at(p), [x(at(p)) + o - 0.02, x(at(p)) + o + 0.02], [high(p) + h, high(p) + h + 0.04], at(q), [x(at(q)) + o - 0.02, x(at(q)) + o + 0.02], [high(q) + h, high(q) + h + 0.04], "#d9dcdd", "brushed"); }
      } else for (const [c, up] of [[-0.755, false], [0.755, true]]) escalator(b, { at: (d) => { const z = foot + dir * d; return [x(z) + c, z]; }, out: [1, 0], long: Math.abs(run), y0: MID, y1, wide: 1, body: 1.48, up });
      // 両側の壁。下は段に沿い、上はホームの床より腰の高さまで
      const rail = deck(foot) + 1.02;
      for (const u of [-1, 1]) for (let n = 0; n < 5; n++) { const [p, q] = [at(n / 5), at((n + 1) / 5)], o = u * (HALF + 0.07); incline(b, p, [x(p) + o - 0.06, x(p) + o + 0.06], [high(n / 5) - 0.6, rail], q, [x(q) + o - 0.06, x(q) + o + 0.06], [high((n + 1) / 5) - 0.6, rail], TILE); }
      if (!k) for (let n = 0; n < 5; n++) { const [p, q] = [at(n / 5), at((n + 1) / 5)]; incline(b, p, [x(p) - HALF, x(p) + HALF], [high(n / 5) - 0.6, high(n / 5) - 0.5], q, [x(q) - HALF, x(q) + HALF], [high((n + 1) / 5) - 0.6, high((n + 1) / 5) - 0.5], "#d5d3cd"); } // 階段の裏
      block(b, x(foot) - HALF - 0.13, x(foot) + HALF + 0.13, LID, rail, Math.min(foot, foot - dir * 0.14), Math.max(foot, foot - dir * 0.14), TILE);
      // ホームの上の囲い。青緑の鉄骨のトラスとガラス
      const top = deck(foot) + 2.5, [z0, z1] = [foot, head - dir * 0.25];
      for (const u of [-1, 1]) for (let n = 0; n < 6; n++) {
        const [p, q] = [z0 + ((z1 - z0) * n) / 6, z0 + ((z1 - z0) * (n + 1)) / 6], o = u * (HALF + 0.07), [xa, xc] = [x(p) + o, x(q) + o];
        town.face("pane", [[xa, rail, p], [xc, rail, q], [xc, top - 0.36, q], [xa, rail, p], [xc, top - 0.36, q], [xa, top - 0.36, p]], [u, 0, 0], null, "#ffffff");
        for (const y of [rail + 0.03, top - 0.36, top]) town.tube([xa, y, p], [xc, y, q], 0.045, TEAL, 8);
        town.tube([xa, n % 2 ? top : top - 0.36, p], [xc, n % 2 ? top - 0.36 : top, q], 0.03, TEAL, 6);
        town.tube([xa, rail, p], [xa, top, p], 0.05, TEAL, 8);
        if (n === 5) town.tube([xc, deck(head), q], [xc, top, q], 0.06, TEAL, 8);
      }
      for (let n = 0; n <= 6; n++) { const z = z0 + ((z1 - z0) * n) / 6; town.tube([x(z) - HALF - 0.07, top, z], [x(z) + HALF + 0.07, top, z], 0.045, TEAL, 8); }
      town.box(x(foot), rail, foot, HALF * 2 + 0.2, 1.1, 0.03, "#ffffff", "pane");
      // 案内。下の口には番線、上の口には出口
      const [number, to, latin] = WORDS[i], low = foot - dir * 0.2;
      navy([["up", `${number}　${to}`, latin]], 3, 0.42, x(foot), LID - 0.28, low, [0, -dir]);
      town.box(x(head), top - 0.44, head - dir * 0.3, HALF * 2 + 0.1, 0.46, 0.1, DARK);
      hang(board([["down", "出口・大師線", "Exit / Daishi Line"]], 2.9, 0.4, "#17191c", YELLOW), 2.9, 0.4, x(head), top - 0.21, head - dir * 0.24, [0, dir]);
      mat(b, x(foot) - HALF, x(foot) + HALF, Math.min(foot - dir * 0.3, foot - dir * 0.6), Math.max(foot - dir * 0.3, foot - dir * 0.6), MID + 0.016, "tactile", 0.3);
      town.box(x(head), deck(head), head + dir * 0.45, HALF * 2, 0.016, 0.3, "#f0c419");
    }
    yield;
  }

  // ---- 外の壁。高架の下をふさぐ ----
  const skin = (x0, x1, z0, z1, y0 = GROUND - 0.5) => { if (x0 === x1) long(town, x0 - 0.06, x0 + 0.06, y0, 4.9, z0, z1, "#d9dad6"); else block(town, x0, x1, y0, 4.9, z0 - 0.06, z0 + 0.06, "#d9dad6"); };
  for (const [z0, z1, y0] of [[S, DOOR[0]], [DOOR[0], DOOR[1], TOP], [DOOR[1], END]]) skin(R - 0.07, R - 0.07, z0, z1, y0);
  for (const [x0, x1, z] of [[R - 0.1, L + 0.1, S - 0.07], [R - 0.1, MIDX[1] + 0.2, END]]) skin(x0, x1, z, z);
  skin(L + 0.07, L + 0.07, S, OUT);
  skin(MIDX[1] + 0.22, MIDX[1] + 0.22, OUT, END);
  for (let z = S + 3; z < END - 2; z += 5.4) if (z < DOOR[0] - 1 || z > DOOR[1] + 2) { town.box(R - 0.15, GROUND + 1.1, z, 0.06, 1.7, 2.6, DARK); hang(advert(2.4, 1.5, (z * 47 + 1500) % 360), 2.4, 1.5, R - 0.2, GROUND + 1.95, z, [-1, 0]); }
  // 入口の縁とひさし。上がり口は、わずかに坂にする
  for (const z of DOOR) b.box(R + 0.04, LOW - 0.2, z, 0.3, TOP - LOW + 0.2, 0.2, STEEL, "brushed");
  { const [z0, z1] = [DOOR[0] - 0.4, DOOR[1] + 0.4], [xa, xb, ya, yb] = [R - 2.2, R + 0.02, GROUND - 0.02, LOW + 0.004], l = Math.hypot(xb - xa, yb - ya);
    town.face("plain", [[xa, ya, z0], [xa, ya, z1], [xb, yb, z1], [xa, ya, z0], [xb, yb, z1], [xb, yb, z0]], [-(yb - ya) / l, (xb - xa) / l, 0], null, "#c3c1ba");
    for (const [z, s] of [[z0, -1], [z1, 1]]) { const f = [[xa, ya, z], [xb, yb, z], [xb, ya, z]]; town.face("plain", s < 0 ? f : f.toReversed(), [0, 0, s], null, "#b9b7b0"); } }
  canopy(town, hang, "京急川崎", R - 0.1, (DOOR[0] + DOOR[1]) / 2, -1, DOOR[1] - DOOR[0]);

  yield* daishi(town, b, hang, { stand, dots, gz, navy });

  // ---- 人 ----
  for (const [x, z, yaw] of [[-15.6, -11, 1.5], [-13.4, -7.6, 1.7], [-12.8, 3.2, 0.1], [-15.4, 3.1, 0], [-3.8, -7, 1.4], [-2.6, -21, 0.3], [2.2, -19.6, 3], [3.8, -2, 0.1], [-4.6, 2.4, 0], [8.6, -11, -1.5], [11.8, -22, 1.6], [12.6, -2, 0.1], [0.6, -12, -1.6], [-7.8, -13.4, -1.5]]) stand(x, LOW, z, yaw);
  for (const [x, z, yaw] of [[-4, 13.4, 0.2], [1.8, 19.6, 1.5], [-12.4, 15.6, -1.5], [-6, 28.6, 0], [4.6, 24, 0.1], [-9.8, 22.4, 0.1], [6.8, 13.8, 3.1]]) stand(x, MID, z, yaw);
  void bounds; void plate; void wells;
}

/** 大師線のホーム。1階から坂を上がった所の3番線と、頭端を回った先の1番線。 */
function* daishi(town, b, hang, { stand, dots, gz, navy }) {
  const H = 1.1, [x0, x1] = HALL, Z1 = 81, far = (z) => 27.85 + ((z - 30) / 44) * 2.4 - 1.5; // 1番線の側のホームの縁
  // 坂の通路
  for (let i = 0; i < 4; i++) { const [p, q] = [i, i + 1].map((k) => STEP0 + ((OUT - STEP0) * k) / 4), [a, c] = [p, q].map((z) => LOW + ((H - LOW) * (z - STEP0)) / (OUT - STEP0)); incline(b, p, [x0, x1], [a - 0.4, a], q, [x0, x1], [c - 0.4, c], i % 2 ? "#c9c4bb" : "#c2bdb4"); for (const s of [x0 + 0.1, x1 - 0.1]) incline(b, p, [s - 0.02, s + 0.02], [a + 0.8, a + 0.84], q, [s - 0.02, s + 0.02], [c + 0.8, c + 0.84], "#d9dcdd", "brushed"); }
  long(b, x0 - 0.14, x0, LOW - 0.3, LID, STEP0, OUT, TILE);
  long(b, x1, x1 + 0.14, LOW - 0.3, LID, STEP0, OUT, TILE);
  for (const [a, c, p, q] of cells([x0, x1], [STEP1, OUT], [])) block(b, a, c, LID, LID + 0.1, p, q, WHITE);
  for (let z = STEP0 + 1.6; z < OUT; z += 3.2) b.box((x0 + x1) / 2, LID - 0.03, z, 1.2, 0.04, 0.18, "#ffffff", "tube");
  for (const [z, hue] of [[9.6, 48], [15.4, 210]]) { const y = LOW + ((H - LOW) * (z - STEP0)) / (OUT - STEP0); b.box(x1 - 0.03, y + 0.9, z, 0.06, 1.5, 3.4, DARK); hang(advert(3.2, 1.36, hue), 3.2, 1.36, x1 - 0.07, y + 1.65, z, [-1, 0]); }
  yield;
  // ホームの床。上は濃い灰、縁は白い笠石と点状ブロック
  const W = MIDX[1] + 0.3, EDGE = 16.05, IN = 19.15;
  const deck = (left, right, z0, z1) => { town.ribbon(GROUND - 0.5, H - GROUND + 0.5, z0, z1, left, right, "#b9b7b1", { skin: "floor", size: 2.4, side: "#93938e", caps: true, step: 6 }); };
  deck(() => EDGE, () => W, OUT, 74); deck(far, () => IN, 31, 74); deck((z) => far(74) + 0 * z, () => W, 74, Z1);
  const lip = (edge, inward, z0, z1) => { // 線路の側の縁
    const strip = (a, c, h, tint, options) => town.ribbon(H, h, z0, z1, (z) => Math.max(edge(z) + inward * a, edge(z) + inward * c), (z) => Math.min(edge(z) + inward * a, edge(z) + inward * c), tint, options);
    strip(0, 0.12, 0.012, "#efeee9"); strip(0.8, 1.2, 0.016, "#ffffff", { skin: inward < 0 ? "edgeLeft" : "edgeRight", size: [0.4, 0.3], side: "#b98f14" });
  };
  lip(() => EDGE, -1, OUT + 1, 74); lip(far, -1, 32, 74);
  town.ribbon(H, 0.012, 74, 74.3, () => far(74), () => W, "#efeee9");
  dots(x0 + 0.2, x1 - 0.2, OUT + 0.3, OUT + 0.6, H); gz(11.45, STEP0 + 0.6, STEP0 + 0.7, LOW);
  // 手すりと柵
  const fence = (p, q) => glazing(town, p, q, H, H + 1.15, 2);
  fence([IN + 0.1, 31.2], [IN + 0.1, 73.8]); fence([IN + 0.1, 31.2], [far(31) - 0.1, 31.2]); fence([W + 0.1, END], [W + 0.1, 74]); fence([far(74) - 0.1, 74.2], [far(74) - 0.1, Z1]);
  yield;
  // 頭端。奥は縦に細い木目の壁
  block(town, W, far(74), GROUND - 0.5, H + 3.6, Z1, Z1 + 0.2, "#8a6a4c");
  for (let x = W + 0.1; x < far(74); x += 0.24) town.box(x, H, Z1 - 0.03, 0.1, 3.4, 0.05, Math.round(x * 4.17) % 3 ? "#a9825c" : "#96714d");
  for (const x of [17.6, 30.3]) if (x < far(74) + 4) { // 車止め
    town.box(x, -0.05, 73, 2.4, 0.2, 0.3, "#d8b32a"); for (const u of [-0.75, 0.75]) { town.box(x + u, -0.1, 73, 0.18, 1.1, 0.18, "#4a4f52"); town.tube([x + u, 0.9, 73], [x + u, 0, 71.6], 0.07, "#4a4f52", 8); }
    town.box(x, 0.7, 72.86, 2, 0.34, 0.2, "#d8402a"); }
  // 島の上の鉄骨の屋根。3番線の側は、本線の高架が屋根の代わりになる
  const roof = H + 3.5;
  for (let z = 32; z < 80; z += 6) {
    const e = Math.min(81, z + 6), f = (v) => far(Math.min(74, v));
    town.ribbon(roof, 0.12, z, e, (v) => f(v) + 0.2, () => IN - 0.6, "#dfe3e1", { under: true, step: 6 });
    const x = (IN + f(z + 3)) / 2; town.tube([x, H, z + 3], [x, roof, z + 3], 0.13, "#8fa3a0", 12); town.box(x, roof - 0.24, z + 3, f(z + 3) - IN + 0.5, 0.24, 0.14, "#8fa3a0");
    town.box(x + 2, roof - 0.09, z + 3, 0.14, 0.06, 2.4, "#ffffff", "tube"); town.box(x - 2, roof - 0.09, z + 3, 0.14, 0.06, 2.4, "#ffffff", "tube");
  }
  block(town, W, IN - 0.6, roof, roof + 0.12, 74, 81, "#dfe3e1");
  for (const x of [11.5, 16.5]) { town.tube([x, H, 80], [x, roof, 80], 0.13, "#8fa3a0", 12); town.box(x, roof - 0.09, 77.4, 2.4, 0.06, 0.14, "#ffffff", "tube"); }
  for (let z = 28; z < 74; z += 6) town.box(12.6, 4.7, z, 0.14, 0.06, 2.4, "#ffffff", "tube");
  yield;
  // 案内。番線・駅名標・ベンチ・自動販売機
  const sign = (n, x, y, z, w = 2.4) => { const m = keikyuTrack(n, DAISHI), h = w / 4; for (const [d, way] of [[0.04, 1], [-0.04, -1]]) hang(m, w, h, x, y, z + d, [0, way]); town.box(x, y - h / 2 - 0.02, z, w + 0.04, h + 0.04, 0.07, DARK); for (const u of [-0.9, 0.9]) town.box(x + u, y + h / 2, z, 0.04, Math.max(0.1, (x > 18 ? roof : 4.7) - y - h / 2), 0.04, STEEL); };
  sign("3", 13, 3.9, 34); sign("3", 13, 3.9, 60); sign("1", 23.6, 3.9, 41); sign("1", 23.6, 3.9, 65);
  const name = keikyuSign("京急川崎", "港町", null, "left", NAMES), back = keikyuSign("京急川崎", null, "港町", "right", NAMES);
  for (const [x, z] of [[9.3, 48], [9.3, 66]]) { town.box(x, H + 1.1, z, 0.08, 0.82, 2.76, DARK); hang(back, 2.7, 0.752, x + 0.05, H + 1.52, z, [1, 0]); }
  for (const z of [47, 59]) { const x = 22.6; town.box(x, H + 1.1, z, 0.08, 0.82, 2.76, DARK); for (const u of [-1.2, 1.2]) town.box(x, H, z + u, 0.07, 1.1, 0.07, STEEL); hang(back, 2.7, 0.752, x + 0.05, H + 1.52, z, [1, 0]); hang(name, 2.7, 0.752, x - 0.05, H + 1.52, z, [-1, 0]); }
  for (const [x, z] of [[9.6, 54], [9.6, 60], [22.6, 53], [22.6, 35.5]]) for (let k = 0; k < 4; k++) { town.box(x, H + 0.4, z - 0.9 + k * 0.6, 0.45, 0.06, 0.5, "#c3322f"); town.box(x - 0.22, H + 0.46, z - 0.9 + k * 0.6, 0.05, 0.4, 0.5, "#c3322f"); town.box(x, H, z - 0.9 + k * 0.6, 0.06, 0.4, 0.06, STEEL); }
  navy([["left", "出口・本線", "Exit / Main Line"], ["up", "1　大師線", "Daishi Line", 0.8]], 5, 0.56, 14, 4, 74.6, [0, -1]);
  for (const x of [12, 16]) town.box(x, 4.3, 74.65, 0.05, roof - 4.3, 0.05, STEEL);
  for (const [x, z, yaw] of [[14.2, 36, 1.5], [14.3, 44.4, 1.6], [14.1, 57, 1.4], [13.8, 69, 1.7], [12, 77, 1.5], [21, 76.6, -1.4], [25.4, 45, 1.5], [25.8, 58, 1.5], [26, 66, 1.6], [24.8, 37, 1.4]]) stand(x, H, z, yaw);
}
