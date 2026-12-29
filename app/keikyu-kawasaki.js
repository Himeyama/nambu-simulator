// 京急川崎駅の中。1階の改札と大師線のホーム、中2階、本線の2つのホームへ上がる階段とエスカレーター。
// 中央口は南西の端の1階、西口は北東寄りの中2階。並びは構内図から、見た目は駅の中を歩く動画と写真から。高さと細かい寸法は推定。会社の標章は入れない。
// 座標は x = 線路からの横位置（左が正）、y = 足元の地面からの高さ、z = 駅の中心からの距離。
import * as THREE from "three";
import { MATERIALS } from "./scenery.js?v=74";
import { wickets } from "./wickets.js?v=74";
import { escalator } from "./escalators.js?v=74";
import { drinks } from "./drinks.js?v=74";
import { mat, panel, write } from "./shukugawara.js?v=74";
import { glazing, underside } from "./plaza.js?v=74";
import { nameSign } from "./entrances.js?v=74";
import { keikyuSign, keikyuTrack } from "./keikyu.js?v=74";
import { CHARTED2, block, board, cells, incline, lamplit, lockers, long, shopfront, stepLine, ticketing } from "./kawasaki.js?v=74";
import { Charts } from "./roomlight.js?v=74";

const GROUND = -0.6;
export const LOW = -0.36, MID = 1.9, LID = 4.72; // 1階の床、中2階の床、天井
const R = -17.4, STEP0 = 14.9, STEP1 = 10.5, N = -10, END = -25.2; // 西の壁、大階段の足元と上端、中2階の北東の壁、エスカレーターの奥。z は南西（JR 川崎駅の側）が正
const BIG = [-6.8, 3.2]; // 大階段の横の範囲
const MIDX = [-16.6, 8.7]; // 中2階の横の範囲
const E = MIDX[1], SHOP = -8.9, WIDE = 80, GATE = 86, OPEN = 88, FAR = 116; // 1階の東の壁、店の並びの面、改札の前後で西の壁まで広がる所、改札機の入る側の端、壁の無い広場の範囲
const RAMP = { x: 4.7, low: 80, high: 62, end: 56 }; // 大師線のホームへ上がる坂。西の縁、足元、上端、踊り場の端
export const FLIGHTS = [[10, 24], [-10, -24.45]]; // ホームへの階段とエスカレーター [足元, 上端]。rides.js の stairs と同じ
const HALF = 1.5, DECK = 1.1; // DECK は大師線のホームの高さ
const WEST = { z: [-6.9, -1.9], foot: -17.3, head: -12.8, top: GROUND + 3.6 }; // 西口。JR の側の小さな広場から、広い階段で中2階の改札へ上がる。z の範囲、階段の足元と上端の x、口の高さ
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
  const gx = (z, x0, x1, y) => mat(b, x0, x1, z - 0.15, z + 0.15, y + 0.014, "guideX", 0.3), gz = (x, z0, z1, y) => { for (let z = z0, n = Math.max(1, Math.round((z1 - z0) / 6)), i = 0; i < n; i++, z += (z1 - z0) / n) mat(b, x - 0.15, x + 0.15, z, z + (z1 - z0) / n, y + 0.014, "guideZ", 0.3); };
  const dots = (x0, x1, z0, z1, y) => mat(b, x0, x1, z0, z1, y + 0.016, "tactile", 0.3);
  const NOOK = 18, SIDE = -11.2; // 6・7番線の階段の下は、店の並びより奥まで広い
  long(b, R, E, GROUND - 0.5, LOW, STEP0, OPEN, "#a9aaa6");
  for (const [xs, zs] of [[[SIDE, E], [STEP0, NOOK]], [[SHOP, E], [NOOK, WIDE]], [[R, E], [WIDE, GATE - 0.8]]]) for (const [x0, x1, z0, z1] of cells(xs, zs, [])) mat(b, x0, x1, z0, z1, LOW + 0.006, "pavers", 3.6, "#d2c6ba"); // 改札の中は、茶灰の大きめのタイル
  for (const [x0, x1, z0, z1] of cells([R, E], [GATE - 0.8, OPEN], [])) mat(b, x0, x1, z0, z1, LOW + 0.006, "pavers", 2.4, "#cfccc6");
  long(b, R, R + 0.16, GROUND - 0.5, LID, WIDE, OPEN, TILE);
  long(b, SIDE - 0.14, SIDE, LOW, LID, STEP0, NOOK, TILE); block(b, SIDE - 0.14, SHOP, LOW, LID, NOOK, NOOK + 0.14, TILE);
  // 大階段の両脇の壁
  for (const [x0, x1] of [[SIDE, BIG[0]], [BIG[1], E]]) { // ホームへの階段が上を通る所は、低くする
    const c = cx.find((x) => x > x0 && x < x1), wall = (p, q, top) => { if (q - p > 0.02) block(b, p, q, LOW, top, STEP0 - 0.14, STEP0, TILE); };
    if (c === undefined) { wall(x0, x1, LID); continue; }
    wall(x0, c - HALF - 0.12, LID); wall(Math.max(x0, c - HALF - 0.12), Math.min(x1, c + HALF + 0.12), 3.3); wall(c + HALF + 0.12, x1, LID);
  }
  // 大師線のホームとの間の壁。改札の近くは窓で、停まっている電車が見える
  const wall = (z0, z1, y0, y1) => long(b, E, E + 0.14, y0, y1, z0, z1, TILE), glass = [70, 84];
  wall(STEP0, RAMP.end, GROUND - 0.5, LID); wall(RAMP.end, RAMP.high, DECK + 2.7, LID); wall(RAMP.high, glass[0], GROUND - 0.5, LID); wall(...glass, GROUND - 0.5, 1.7); wall(...glass, 4.1, LID); wall(glass[1], OPEN, GROUND - 0.5, LID);
  long(b, E + 0.05, E + 0.08, 1.7, 4.1, ...glass, "#ffffff", "pane");
  for (let z = glass[0]; z <= glass[1]; z += 2) block(b, E + 0.02, E + 0.12, 1.7, 4.1, z - 0.04, z + 0.04, STEEL, "brushed");
  const SKY = [66, 77, -4.4, 4.4];
  ceiling(b, [SIDE, E], [STEP1, NOOK], cx.map((x) => [STEP1, 17.4, x - HALF - 0.1, x + HALF + 0.1]));
  ceiling(b, [SHOP, E], [NOOK, WIDE], [SKY]);
  ceiling(b, [R, E], [WIDE, OPEN], []);
  yield;
  // 改札の中の、大きな四角い光る天井
  { const [z0, z1, x0, x1] = SKY, up = LID + 0.16;
    block(b, x0, x1, up + 0.02, up + 0.07, z0, z1, "#fbfaf4", "glow");
    for (let i = 0; i <= 6; i++) { const t = i / 6; b.box(x0 + (x1 - x0) * t, LID - 0.02, (z0 + z1) / 2, i % 6 ? 0.07 : 0.26, up - LID + 0.05, z1 - z0, WHITE); b.box((x0 + x1) / 2, LID - 0.02, z0 + (z1 - z0) * t, x1 - x0, up - LID + 0.05, i % 6 ? 0.07 : 0.26, WHITE); } }
  for (const [x, z, wrap] of [[-5.2, 24, null], [-5.2, 40, "#7fb0d8"], [-5.2, 56, "#d9b36a"], [-5.2, 72, null], [2.6, 32, null], [2.6, 48, "#7fb0d8"]]) pillar(b, x, z, 0.46, LOW, LID, wrap);

  // ---- 中央口の改札。写真のとおり、広場から見て奥に大師線の電車が見える ----
  const gates = [-12.5, 6.9], g0 = GATE - 0.75, g1 = GATE - 0.25, across = (gates[0] + gates[1]) / 2, wide = gates[1] - gates[0];
  wickets(b, { along: "z", from: GATE, dir: -1, across: gates, y: LOW + 0.006, guide: -1.5, lanes: 18, steel: true });
  block(b, gates[0] - 0.3, E, LOW + 2.62, LID, g0, g1, "#e4e3de");
  for (const x of gates) b.box(x + Math.sign(x) * 0.16, LOW, (g0 + g1) / 2, 0.3, 2.7, 0.5, STEEL, "brushed");
  block(b, gates[1] + 0.3, E, LOW, LOW + 2.62, g0, g1, TILE);
  navy([[null, "中央口", "Central Exit", 0.55], ["up", "本線　羽田空港・品川・横浜方面", "Main Line for Haneda Airport, Shinagawa & Yokohama", 1.6], ["up", "大師線　小島新田方面", "Daishi Line for Kojimashinden", 1.1]], wide - 1, 0.82, across, LOW + 3.14, g1 + 0.06, [0, 1]);
  navy([["up", "出口　中央口", "Central Exit", 1], ["up", "のりかえ　JR線", "Transfer to JR Lines", 1], ["up", "川崎アゼリア・川崎ダイス", "Azalea / Kawasaki DICE", 1.2]], wide - 1, 0.82, across, LOW + 3.14, g0 - 0.06, [0, -1]);
  // 駅事務室。広場の側に券売機、改札の側に窓口
  { const [x0, x1] = [R + 0.16, gates[0] - 0.32];
    block(b, x0, x1, LOW, LID, GATE - 0.1, GATE, TILE);
    block(b, x1 - 0.12, x1, LOW, LOW + 1.05, WIDE, GATE - 0.1, "#d5d4ce"); block(b, x1 - 0.12, x1, LOW + 2.6, LID, WIDE, GATE - 0.1, "#e4e3de"); block(b, x1 - 0.075, x1 - 0.045, LOW + 1.05, LOW + 2.6, WIDE, GATE - 0.1, "#ffffff", "pane");
    for (let z = WIDE; z <= GATE; z += 1.475) b.box(x1 - 0.06, LOW + 1.05, Math.min(z, GATE - 0.13), 0.07, 1.55, 0.06, STEEL);
    block(b, x1 - 1.1, x1 - 0.3, LOW, LOW + 0.74, 81, 84.6, "#c9cbc7"); block(b, x0, x0 + 0.5, LOW, LOW + 1.9, 80.6, 85, "#b9beba");
    ticketing(b, (x0 + x1) / 2, GATE + 0.01, 1, 3, LOW);
    b.box((x0 + x1) / 2, LOW + 2.32, GATE + 0.05, 4.2, 0.62, 0.1, NAVY);
    hang(board([[null, "きっぷうりば", "Tickets"], [null, "チャージ", "IC Card Charge", 0.7]], 4, 0.54, NAVY, "#ffffff"), 4, 0.54, (x0 + x1) / 2, LOW + 2.63, GATE + 0.12, [0, 1]);
    navy([[null, "駅事務室　きっぷ・精算", "Station Office", 1]], 4.4, 0.5, x1 + 0.06, LOW + 2.98, 82.6, [1, 0]); }
  hang(chart(), 1.5, 1.03, 7.95, LOW + 1.6, g1 + 0.02, [0, 1]);
  yield;

  // ---- 改札の中。西側に店が並ぶ ----
  { const shops = [[19, 27.4, "#c3322f", 0], [29.2, 37.6, "#f0eee8", 1], [39.4, 47.8, "#b3262e", 0], [61, 69.4, "#2f6f58", 1], [71.2, 79.2, "#c3322f", 0]];
    let z = NOOK + 0.14;
    for (const [z0, z1, tint, look] of [...shops, [WIDE, WIDE, "", 0]]) { if (z0 - z > 0.02) long(b, SHOP - 0.9, SHOP, LOW, LID, z, z0, PALE); if (z1 > z0) { shopfront(b, "z", SHOP, 1, z0, z1, { y: LOW, tint, look }); long(b, SHOP - 0.9, SHOP, LOW + 3.06, LID, z0, z1, PALE); } z = z1; }
    block(b, R, SHOP, LOW, LID, WIDE - 0.12, WIDE, TILE);
    b.box(-13.2, LOW + 0.78, WIDE + 0.04, 3.4, 1.72, 0.08, DARK); hang(advert(3.2, 1.56, 205), 3.2, 1.56, -13.2, LOW + 1.64, WIDE + 0.09, [0, 1]);
    // お手洗い
    for (const [z0, tint] of [[50.2, "#23508e"], [53.4, "#b23a4a"]]) { b.box(SHOP - 0.02, LOW, z0 + 0.7, 0.1, 2.3, 1.4, "#3a3f43"); b.box(SHOP + 0.03, LOW + 1.5, z0 + 1.9, 0.03, 0.42, 0.42, tint); }
    navy([[null, "お手洗い", "Toilets"]], 2.6, 0.42, SHOP + 0.06, LOW + 2.9, 52.4, [1, 0]);
    for (const [zz, hue] of [[21, 36], [27, 150], [33, 205], [39, 330], [45, 12], [51, 280]]) { b.box(E - 0.05, LOW + 0.78, zz, 0.08, 1.92, 3.9, DARK); hang(advert(3.7, 1.76, hue), 3.7, 1.76, E - 0.1, LOW + 1.74, zz, [-1, 0]); } }
  // 大師線のホームへ上がる坂
  { const { x, low, high, end } = RAMP, tint = "#c9c4bb";
    incline(b, high, [x, E], [GROUND, DECK], low, [x, E], [GROUND, LOW + 0.008], tint); block(b, x, E + 0.4, GROUND, DECK, end, high, tint);
    incline(b, high, [x - 0.03, x + 0.03], [DECK + 0.06, DECK + 1.02], low, [x - 0.03, x + 0.03], [LOW + 0.06, LOW + 1.02], "#ffffff", "pane");
    long(b, x - 0.03, x + 0.03, DECK + 0.06, DECK + 1.02, end, high, "#ffffff", "pane"); block(b, x, E, DECK + 0.06, DECK + 1.02, end - 0.03, end + 0.03, "#ffffff", "pane");
    for (const s of [x, E - 0.12]) { incline(b, high, [s - 0.025, s + 0.025], [DECK + 1.02, DECK + 1.07], low, [s - 0.025, s + 0.025], [LOW + 1.02, LOW + 1.07], "#d9dcdd", "brushed"); if (s === x) long(b, s - 0.025, s + 0.025, DECK + 1.02, DECK + 1.07, end, high, "#d9dcdd", "brushed"); }
    for (let i = 0; i <= 9; i++) { const t = i / 9; b.box(x, DECK + (LOW - DECK) * t, high + (low - high) * t, 0.05, 1.04, 0.05, STEEL, "brushed"); }
    dots(x + 0.1, E - 0.1, low + 0.3, low + 0.6, LOW); dots(x + 0.1, E - 0.1, high - 0.6, high - 0.3, DECK);
    navy([["up", "1-3　大師線　小島新田方面", "Daishi Line for Kojimashinden"]], 3.7, 0.5, (x + E) / 2, LOW + 3.4, low + 0.3, [0, 1]);
    navy([["left", "1-3　大師線", "Daishi Line"]], 3.7, 0.5, (x + E) / 2, DECK + 2.95, end + 0.1, [0, 1]); }
  navy([["up", "4-7　本線", "Main Line", 1.1], ["right", "1-3　大師線", "Daishi Line", 1]], 7.4, 0.6, -1.5, LOW + 3.3, 78.6, [0, 1]);
  navy([["up", "4-7　本線", "Main Line", 1], ["up", "西口", "West Exit", 0.8]], 7.4, 0.6, -1.8, LOW + 3.3, STEP0 + 3, [0, 1]);
  navy([["up", "中央口・JR線", "Central Exit / JR Lines", 1.2], ["left", "1-3　大師線", "Daishi Line", 1]], 7.4, 0.6, -1.8, LOW + 3.3, 44, [0, -1]);
  for (const [z, x] of [[78.6, -1.5], [STEP0 + 3, -1.8], [44, -1.8]]) for (const u of [-3, 3]) b.box(x + u, LOW + 3.6, z, 0.05, LID - LOW - 3.6, 0.05, STEEL);
  // 誘導ブロック。広場から改札の広い通路を抜け、大階段と大師線へ分かれる
  gz(-1.5, STEP0 + 0.6, 81.85, LOW); dots(-1.65, -1.35, 81.85, 82.15, LOW); gz(-1.5, 82.15, GATE - 2, LOW); gx(82, -1.35, 6.55, LOW); dots(6.55, 6.85, 81.85, 82.15, LOW); gz(6.7, WIDE + 0.6, 81.85, LOW);
  dots(BIG[0] + 0.1, BIG[1] - 0.1, STEP0 + 0.3, STEP0 + 0.6, LOW);
  yield;

  // ---- 中央口の前。高架の下で、JR の側と川崎ダイスの側の両方に開いている ----
  { const W0 = R - 1.4, E1 = 9.4, y = LOW;
    long(b, W0, E1, GROUND - 0.5, y, OPEN, FAR, "#a9aaa6");
    for (const [x0, x1, z0, z1] of cells([W0, E1], [OPEN, FAR], [])) mat(b, x0, x1, z0, z1, y + 0.006, "pavers", 2.4, "#cfccc6");
    incline(town, FAR, [W0, E1], [GROUND - 0.4, y], FAR + 2, [W0, E1], [GROUND - 0.4, GROUND + 0.01], "#b9b7b0");
    for (let z = OPEN; z < FAR; z += 7) town.face("plain", [[W0, y, z], [W0, y, z + 7], [W0 - 1.4, GROUND + 0.05, z + 7], [W0, y, z], [W0 - 1.4, GROUND + 0.05, z + 7], [W0 - 1.4, GROUND + 0.05, z]], [-0.17, 0.985, 0], null, "#b9b7b0");
    ceiling(b, [W0, E1], [OPEN, FAR], [], { every: 4.2 });
    long(b, E1 - 0.14, E1, GROUND - 0.5, LID, OPEN, FAR - 6, TILE); // 東の隣はビル
    for (const [z, hue] of [[93, 205], [99, 340]]) { b.box(E1 - 0.18, y + 0.78, z, 0.08, 1.92, 3.9, DARK); hang(advert(3.7, 1.76, hue), 3.7, 1.76, E1 - 0.23, y + 1.74, z, [-1, 0]); }
    shopfront(b, "z", E1 - 0.2, -1, 103, 109, { y, tint: "#b3262e", look: 1 });
    for (const [x, z, wrap] of [[-13.4, 95, "#d98fa8"], [-6.2, 95, "#d98fa8"], [4.6, 95, "#d98fa8"], [-13.4, 107, null], [-6.2, 107, "#7fb0d8"], [4.6, 107, null]]) pillar(b, x, z, 0.56, y, LID, wrap);
    // 広場の縁。白い幕板と、細い柱
    long(town, W0 - 0.3, W0 + 0.1, 3.7, LID + 0.25, OPEN - 0.2, FAR + 0.3, "#eceeec"); block(town, W0 - 0.3, E1 + 0.1, 3.7, LID + 0.25, FAR, FAR + 0.3, "#eceeec");
    for (const z of [90, 97, 104, 111, FAR - 0.4]) town.tube([W0 + 0.1, y, z], [W0 + 0.1, 3.7, z], 0.17, "#e3e5e3", 14);
    for (const x of [-10, -4, 7.6]) town.tube([x, y, FAR - 0.4], [x, 3.7, FAR - 0.4], 0.17, "#e3e5e3", 14);
    // 東側のガラスのひさしと、両側の駅名
    town.box(4, 3.82, FAR + 1.7, 10.8, 0.03, 2.9, "#ffffff", "jade"); for (let x = -1.4; x <= 9.5; x += 1.8) town.box(x, 3.7, FAR + 1.7, 0.08, 0.12, 2.9, "#c3c8ca");
    { const w = 6, h = w / 4.76, sign = nameSign("京急川崎", w / h, 288);
      town.box(W0 - 0.42, LID + 0.1, 100, 0.16, h + 0.08, w + 0.1, "#2b2d33"); hang(sign, w, h, W0 - 0.52, LID + 0.14 + h / 2, 100, [-1, 0]);
      town.box(4, 4.0, FAR + 0.46, w + 0.1, h + 0.08, 0.16, "#2b2d33"); hang(sign, w, h, 4, 4.04 + h / 2, FAR + 0.56, [0, 1]); }
    for (const [x, z, n] of [[W0 - 0.36, 100, [-1, 0]], [-6, FAR + 0.36, [0, 1]]]) hang(board([[null, "中央口", "Central Exit"], [null, "大師線・本線", "Daishi Line / Main Line", 1.2]], 5.4, 0.6, NAVY, "#ffffff"), 5.4, 0.6, x, 4.12, z, n);
    b.box(-10, y + 0.7, 88.6, 2.2, 1.6, 0.12, DARK); for (const u of [-1, 1]) b.box(-10 + u, y, 88.6, 0.07, 0.7, 0.07, STEEL); for (const s of [1, -1]) hang(chart(), 2, 1.38, -10, y + 1.5, 88.6 + s * 0.07, [0, s]);
    navy([["left", "JR 川崎駅・川崎アゼリア", "JR Kawasaki Station / Azalea", 1.3], ["right", "川崎ダイス", "Kawasaki DICE", 0.8]].reverse(), 9, 0.6, -2, 3.9, 98, [0, 1]);
    navy([["right", "JR 川崎駅・川崎アゼリア", "JR Kawasaki Station / Azalea", 1.3], ["up", "川崎ダイス", "Kawasaki DICE", 0.8]], 9, 0.6, -2, 3.9, 97.9, [0, -1]);
    for (const u of [-4, 4]) b.box(-2 + u, 4.2, 97.95, 0.05, LID - 4.2, 0.05, STEEL);
    gz(-1.5, GATE + 0.6, 99.85, y); dots(-1.65, -1.35, 99.85, 100.15, y); gz(-1.5, 100.15, FAR - 0.6, y); gx(100, W0 + 0.6, -1.65, y); dots(-1.8, -1.2, FAR - 0.6, FAR - 0.3, y); dots(W0 + 0.3, W0 + 0.6, 99.7, 100.3, y); }
  yield;

  // ---- 大階段。両側と中央に手すりがあり、蹴上げに行き先の帯が並ぶ ----
  const steps = 14, tall = (MID - LOW) / steps, deep = (STEP0 - STEP1) / steps, mid = (BIG[0] + BIG[1]) / 2, broad = BIG[1] - BIG[0], label = tread();
  for (let i = 0; i < steps; i++) {
    const z = STEP0 - deep * i, y = LOW + tall * (i + 1);
    block(b, BIG[0], BIG[1], Math.max(LOW - 0.1, y - 0.5), y, z - deep - 0.01, z, i % 2 ? "#cfcbc4" : "#c8c4bd");
    block(b, BIG[0], BIG[1], y, y + 0.006, z - 0.05, z, "#55585a");
    if (i % 4 === 2) for (const s of [-1, 1]) hang(label, broad / 2 - 0.5, tall - 0.03, mid + (s * broad) / 4, y - tall / 2, z + 0.012, [0, 1]);
  }
  for (const x of [BIG[0], BIG[1]]) long(b, x - 0.07, x + 0.07, LOW, LID, STEP1 - 0.02, STEP0, TILE);
  for (const x of [BIG[0] + 0.17, mid - 0.06, mid + 0.06, BIG[1] - 0.17]) for (const h of [0.62, 0.84]) wedge(b, x - 0.02, x + 0.02, STEP0, STEP1, [LOW + h, MID + h], [LOW + h + 0.04, MID + h + 0.04], "#d9dcdd", "brushed");
  for (let i = 0; i <= 3; i++) { const t = i / 3; b.box(mid, LOW + (MID - LOW) * t, STEP0 + (STEP1 - STEP0) * t, 0.05, 0.86, 0.05, "#d9dcdd", "brushed"); }
  { const t = chart(); hang(t, 2.2, 1.52, BIG[1] - 0.09, MID + 0.9, STEP1 + 1.6, [-1, 0]); hang(advert(2.6, 1.3, 20), 2.6, 1.3, BIG[0] + 0.09, MID + 0.9, STEP1 + 1.8, [1, 0]); }

  // ---- 中2階 ----
  const [W0, W1] = WEST.z, pit = [[W0, W1, MIDX[0], WEST.head]]; // 西口の階段の穴
  for (const [x0, x1, z0, z1] of cells(MIDX, [N - 0.3, STEP1], pit)) block(b, x0, x1, MID - 0.35, MID, z0, z1, "#b4b2ac");
  for (const [x0, x1, z0, z1] of cells(MIDX, [N - 0.3, STEP1], pit)) mat(b, x0, x1, z0, z1, MID + 0.006, "pavers", 1.2, "#f0ede6");
  for (const [z0, z1, y0] of [[N, W0, MID - 0.35], [W0, W1, WEST.top], [W1, STEP1, MID - 0.35]]) long(b, MIDX[0] - 0.14, MIDX[0], y0, LID, z0, z1, TILE);
  long(b, MIDX[1], MIDX[1] + 0.14, MID - 0.35, LID, N, STEP1, TILE);
  // 南と北の壁。階段とエスカレーターの口だけ空ける
  const mouths = cx.map((x) => [x - HALF - 0.12, x + HALF + 0.12]).sort((p, q) => p[0] - q[0]);
  for (const [z, holes] of [[STEP1, [...mouths, BIG].sort((p, q) => p[0] - q[0])], [N, mouths]]) {
    let x = MIDX[0];
    for (const [a, c] of [...holes, [MIDX[1], MIDX[1]]]) { if (a - x > 0.05) block(b, x, a, MID, LID, z - (z === N ? 0.14 : 0), z + (z === N ? 0 : 0.14), PALE); x = c; }
  }
  ceiling(b, MIDX, [N, STEP1], [...cx.map((x) => [9.8, STEP1, x - HALF - 0.1, x + HALF + 0.1])], { every: 3 });
  for (let x = MIDX[0] + 0.6; x < MIDX[1]; x += 1.2) block(b, x - 0.012, x + 0.012, LID - 0.006, LID, N, 9.7, "#c9c9c4"); // 白い板張りの目地
  for (const [x, z] of [[-1.8, 4], [-1.8, -5]]) { b.box(x, MID, z, 1.15, LID - MID, 1.15, "#a3968a"); for (let y = MID + 0.3; y < LID; y += 0.3) b.box(x, y, z, 1.16, 0.012, 1.16, "#8b7f74"); }
  hang(advert(0.9, 1.5, 340), 0.9, 1.5, -1.8, MID + 1.5, 4 + 0.6, [0, 1]);
  shopfront(b, "z", MIDX[0] + 0.94, 1, -0.6, 7.6, { y: MID, high: 2.4, tint: "#b3262e", look: 0 });
  lockers(b, -6.6, -2.6, N + 0.02, 1, "#d9dcd8", MID);
  for (const x of [-0.4]) for (const k of [0, 1.15]) drinks(b, put, MIDX[1] - 0.45, MID, 3.8 - k, "x-", k ? "blue" : "red"), void x;
  b.box(1.6, MID + 0.8, N + 0.03, 3, 1.6, 0.06, DARK); hang(chart(), 2.1, 1.45, 1.6, MID + 1.6, N + 0.07, [0, 1]);
  gz(-1.5, 7.4, STEP1 - 0.6, MID); dots(BIG[0] + 0.1, BIG[1] - 0.1, STEP1 - 0.6, STEP1 - 0.3, MID); dots(-1.65, -1.35, 7.1, 7.4, MID); gx(7.25, cx[1], -1.65, MID); gx(7.25, -1.35, cx[0], MID);
  yield;

  yield* west(town, b, hang, { stand, dots, gx, gz, navy, c: cx[1] });

  // ---- 本線のホームへの階段（南へ上がる）と、2本並びのエスカレーター（北へ上がる） ----
  const WORDS = [["4・5", "品川・羽田空港方面", "for Shinagawa & Haneda Airport"], ["6・7", "横浜・三崎口方面", "for Yokohama & Misakiguchi"]];
  for (const [i] of cx.entries()) {
    for (const [k, [foot, head]] of FLIGHTS.entries()) {
      const dir = Math.sign(head - foot), y1 = deck(head), rise = y1 - MID, run = head - foot, at = (t) => foot + run * t, high = (t) => MID + rise * t, x = (z) => center(i, z);
      if (!k) {
        const count = Math.round(rise / 0.165), REST = 1.3 / Math.abs(run), half = count >> 1, place = (n) => (n / count) * (1 - REST) + (n >= half ? REST : 0);
        for (let n = 0; n < count; n++) {
          const [a, c] = [n === half ? place(n) - REST : place(n), n + 1 === half ? place(n + 1) - REST : place(n + 1)].map(at), m = (a + c) / 2, y = MID + (rise * (n + 1)) / count;
          b.box(x(m), y - rise / count, m, HALF * 2, rise / count, Math.abs(c - a) + 0.01, n % 2 ? "#c3c0b9" : "#bcb9b2"); b.box(x(m), y, a + dir * 0.03, HALF * 2, 0.006, 0.06, n ? "#4c4f51" : "#e3b51f");
        }
        underside(b, stepLine(count, half, REST, place, MID, rise), (t) => [x(at(t)), at(t)], HALF * 2, () => MID, "#d5d3cd");
        for (const u of [-1, 1]) for (const h of [0.62, 0.84]) for (let n = 0; n < 4; n++) { const [p, q] = [n / 4, (n + 1) / 4], o = u * (HALF - 0.1); incline(b, at(p), [x(at(p)) + o - 0.02, x(at(p)) + o + 0.02], [high(p) + h, high(p) + h + 0.04], at(q), [x(at(q)) + o - 0.02, x(at(q)) + o + 0.02], [high(q) + h, high(q) + h + 0.04], "#d9dcdd", "brushed"); }
      } else for (const [c, up] of [[-0.755, false], [0.755, true]]) escalator(b, { at: (d) => { const z = foot + dir * d; return [x(z) + c, z]; }, out: [1, 0], long: Math.abs(run), y0: MID, y1, wide: 1, body: 1.48, up });
      // 両側の壁。下は段に沿い、上はホームの床より腰の高さまで
      const rail = deck(foot) + 1.02;
      for (const u of [-1, 1]) for (let n = 0; n < 5; n++) { const [p, q] = [at(n / 5), at((n + 1) / 5)], o = u * (HALF + 0.07); incline(b, p, [x(p) + o - 0.06, x(p) + o + 0.06], [high(n / 5) - 0.6, rail], q, [x(q) + o - 0.06, x(q) + o + 0.06], [high((n + 1) / 5) - 0.6, rail], TILE); }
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
      hang(board([["down", k ? "西口・中央口" : "中央口・大師線", k ? "West / Central Exit" : "Central Exit / Daishi Line"]], 2.9, 0.4, "#17191c", YELLOW), 2.9, 0.4, x(head), top - 0.21, head - dir * 0.24, [0, dir]);
      mat(b, x(foot) - HALF, x(foot) + HALF, Math.min(foot - dir * 0.3, foot - dir * 0.6), Math.max(foot - dir * 0.3, foot - dir * 0.6), MID + 0.016, "tactile", 0.3);
      town.box(x(head), deck(head), head + dir * 0.45, HALF * 2, 0.016, 0.3, "#f0c419");
    }
    yield;
  }

  // ---- 外の壁。高架の下をふさぐ ----
  const skin = (x0, x1, z0, z1, y0 = GROUND - 0.5) => { if (x0 === x1) long(town, x0 - 0.06, x0 + 0.06, y0, 4.9, z0, z1, "#d9dad6"); else block(town, x0, x1, y0, 4.9, z0 - 0.06, z0 + 0.06, "#d9dad6"); };
  for (const [z0, z1, y0] of [[END, WEST.z[0]], [...WEST.z, WEST.top], [WEST.z[1], OPEN]]) skin(R - 0.07, R - 0.07, z0, z1, y0);
  skin(R - 0.1, E + 0.2, END, END);
  skin(E + 0.22, E + 0.22, END, STEP0);
  for (const [z0, z1, y0, y1] of [[STEP0, RAMP.end, GROUND - 0.5, 4.9], [RAMP.end, RAMP.high, DECK + 2.7, 4.9], [RAMP.high, 70, GROUND - 0.5, 4.9], [70, 84, GROUND - 0.5, 1.7], [70, 84, 4.1, 4.9], [84, OPEN, GROUND - 0.5, 4.9]]) long(town, E + 0.15, E + 0.19, y0, y1, z0, z1, "#d9dad6"); // 大師線のホームから見える側
  for (let z = END + 3; z < OPEN - 2; z += 5.4) if (z < WEST.z[0] - 1.6 || z > WEST.z[1] + 1.6) { town.box(R - 0.15, GROUND + 1.1, z, 0.06, 1.7, 2.6, DARK); hang(advert(2.4, 1.5, (((z * 47) % 360) + 360) % 360), 2.4, 1.5, R - 0.2, GROUND + 1.95, z, [-1, 0]); }

  yield* daishi(town, b, hang, { stand, dots, gz, navy });

  // ---- 人 ----
  for (const [x, z, yaw] of [[-15.2, 88.4, 3.1], [-14, 88.6, 3.1], [-9, 91, 0.4], [-3.4, 90, 3], [1.8, 93.6, 3.2], [-10.6, 101, -1.5], [2.4, 104, 0.2], [-4, 111, 0.1], [6.8, 113, 0.6], [-2.8, 81, 3], [0.8, 75, 0.2], [-7.6, 66, -1.5], [3.6, 60, 3.1], [-3.2, 51, 0], [-7.4, 35, -1.5], [1.2, 27, 3.1], [6.4, 24, 0.4]]) stand(x, LOW, z, yaw);
  for (const [x, z, yaw] of [[-4, 6.6, 3.1], [1.8, 0.4, 1.5], [-12.4, 4.4, -1.5], [-6, -8.6, 3.1], [4.6, -4, 3], [-9.8, -2.4, 3], [6.8, 6.2, 0.1]]) stand(x, MID, z, yaw);
  void bounds; void plate; void wells;
}

/** 西口。高架の下の壁に開いた口から、幅の広い階段で中2階へ上がると、すぐ改札がある。 */
function* west(town, b, hang, { stand, dots, gx, gz, navy, c }) {
  const [W0, W1] = WEST.z, mid = (W0 + W1) / 2, wide = W1 - W0, { foot, head, top } = WEST, n = 15, tall = (MID - GROUND) / n, deep = (head - foot) / n, GX = -12.3;
  for (let i = 0; i < n; i++) {
    const x = foot + deep * i, y = GROUND + tall * (i + 1);
    block(b, x, x + deep + 0.01, GROUND - 0.4, y, W0, W1, i % 2 ? "#cfcbc4" : "#c8c4bd");
    block(b, x, x + 0.05, y, y + 0.006, W0, W1, i ? "#55585a" : "#e3b51f");
  }
  block(b, R - 0.13, foot, GROUND - 0.4, GROUND + 0.004, W0, W1, "#b9b7b0");
  for (const [p, q, s] of [[W0 - 0.14, W0, 1], [W1, W1 + 0.14, -1]]) { // 両側の壁と、二段の手すり
    block(b, R - 0.02, GX + 2, GROUND - 0.4, LID, p, q, TILE);
    const z = s > 0 ? W0 + 0.12 : W1 - 0.12;
    for (const h of [0.62, 0.84]) { b.tube([foot, GROUND + h, z], [head, MID + h, z], 0.022, "#d9dcdd", 8); b.tube([head, MID + h, z], [head + 0.35, MID + h, z], 0.022, "#d9dcdd", 8); }
    for (let i = 0; i <= 3; i++) { const t = i / 3, y = GROUND + (MID - GROUND) * t; for (const h of [0.62, 0.84]) b.box(foot + (head - foot) * t, y + h - 0.02, (z + (s > 0 ? W0 : W1)) / 2, 0.03, 0.03, 0.12, "#d9dcdd"); }
  }
  for (const h of [0.62, 0.84]) for (const u of [-0.05, 0.05]) b.tube([foot, GROUND + h, mid + u], [head, MID + h, mid + u], 0.02, "#d9dcdd", 8);
  for (let i = 0; i <= 3; i++) { const t = i / 3; b.box(foot + (head - foot) * t, GROUND + (MID - GROUND) * t, mid, 0.05, 0.86, 0.05, "#d9dcdd", "brushed"); }
  block(b, R - 0.02, MIDX[0], LID, LID + 0.1, W0, W1, WHITE);
  // 改札
  wickets(b, { along: "x", from: GX, dir: 1, across: [W0 + 0.05, W1 - 0.05], y: MID + 0.006, guide: mid, lanes: 4, steel: true });
  block(b, GX + 0.3, GX + 0.7, MID + 2.3, LID, W0, W1, "#e4e3de");
  navy([["up", "大師線・本線", "Daishi Line / Main Line", 1.1], [null, "西口改札", "West Gate", 0.8]], wide - 0.2, 0.44, GX + 0.24, MID + 2.55, mid, [-1, 0]);
  { const x = GX + 0.76; b.box(x - 0.05, MID + 2.3, mid, 0.08, 0.5, wide - 0.14, DARK); hang(board([["up", "西口・JR線", "West Exit / JR Lines"]], wide - 0.2, 0.44, "#17191c", YELLOW), wide - 0.2, 0.44, x, MID + 2.55, mid, [1, 0]); }
  hang(chart(), 1.7, 1.17, -11.3, MID + 1.55, W1 - 0.006, [0, -1]);
  yield;
  // 誘導ブロック。改札から、6・7番線の階段とエスカレーターの間の線へ
  dots(head + 0.05, head + 0.35, W0 + 0.1, W1 - 0.1, MID); gx(mid, GX + 1.95, c - 0.15, MID); dots(c - 0.15, c + 0.15, mid - 0.15, mid + 0.15, MID); gz(c, N + 0.7, mid - 0.15, MID); gz(c, mid + 0.15, 7.1, MID);
  mat(town, foot - 0.6, foot - 0.3, W0 + 0.1, W1 - 0.1, GROUND + 0.02, "tactile", 0.3);
  // 外の縁と、駅の名前
  for (const z of WEST.z) town.box(R - 0.1, GROUND - 0.2, z, 0.34, top - GROUND + 0.2, 0.22, STEEL, "brushed");
  town.box(R - 0.1, top, mid, 0.34, 0.2, wide + 0.22, STEEL, "brushed");
  { const x = R - 0.42, high = 0.92, y = top + 0.72; town.box(x + 0.12, y - high / 2 - 0.05, mid, 0.22, high + 0.1, 7.1, DARK); hang(board([[null, "京急川崎駅", "Keikyū Kawasaki Station", 1.2], [null, "西口", "West Exit", 0.6]], 7, high, NAVY, "#ffffff"), 7, high, x, y, mid, [-1, 0]); }
  for (const [x, z, yaw] of [[-14.6, -5.7, 1.5], [-15.8, -3, -1.5]]) { const i = Math.min(n, Math.floor((x - foot) / deep) + 1); stand(x, GROUND + tall * i, z, yaw); }
  stand(-10.2, MID, -8.2, 0.2);
}

/** 大師線のホーム。1階から坂を上がった所の3番線と、頭端を回った先の1番線。 */
function* daishi(town, b, hang, { stand, dots, gz, navy }) {
  const H = DECK, OUT = 25, Z1 = 81, far = (z) => 27.85 + ((z - 30) / 44) * 2.4 - 1.5; // OUT はホームの北東の端、far は1番線の側のホームの縁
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
  mat(b, E + 0.05, W + 0.9, 58.85, 59.15, H + 0.014, "guideX", 0.3);
  // 手すりと柵
  const fence = (p, q) => glazing(town, p, q, H, H + 1.15, 2);
  fence([IN + 0.1, 31.2], [IN + 0.1, 73.8]); fence([IN + 0.1, 31.2], [far(31) - 0.1, 31.2]); fence([W + 0.1, OUT], [W + 0.1, RAMP.end]); fence([W + 0.1, RAMP.high], [W + 0.1, 74]); fence([W + 0.1, OUT + 0.1], [EDGE - 0.2, OUT + 0.1]); fence([far(74) - 0.1, 74.2], [far(74) - 0.1, Z1]);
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
  for (const [x, z] of [[9.6, 53.4], [9.6, 71], [22.6, 53], [22.6, 35.5]]) for (let k = 0; k < 4; k++) { town.box(x, H + 0.4, z - 0.9 + k * 0.6, 0.45, 0.06, 0.5, "#c3322f"); town.box(x - 0.22, H + 0.46, z - 0.9 + k * 0.6, 0.05, 0.4, 0.5, "#c3322f"); town.box(x, H, z - 0.9 + k * 0.6, 0.06, 0.4, 0.06, STEEL); }
  navy([["left", "出口・本線", "Exit / Main Line"], ["up", "1　大師線", "Daishi Line", 0.8]], 5, 0.56, 14, 4, 74.6, [0, -1]);
  for (const x of [12, 16]) town.box(x, 4.3, 74.65, 0.05, roof - 4.3, 0.05, STEEL);
  for (const [x, z, yaw] of [[14.2, 36, 1.5], [14.3, 44.4, 1.6], [14.1, 57, 1.4], [13.8, 69, 1.7], [12, 77, 1.5], [21, 76.6, -1.4], [25.4, 45, 1.5], [25.8, 58, 1.5], [26, 66, 1.6], [24.8, 37, 1.4]]) stand(x, H, z, yaw);
}
