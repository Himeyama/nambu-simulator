// 登戸駅の中。南武線の橋上の改札階とホームへの階段、小田急の中央口・改札・ホームへの階段。広場のデッキ・地上への階段と、歩いてつながる。
// 並びと見た目は駅の中を歩く動画から。高さと細かい寸法は推定。会社の標章と、店の名前は入れない。
// noboritoGates は南武線、noboritoOdakyu は小田原線の駅の座標で、どちらも x = 線路からの横位置（左が正）、y = 足元の地面からの高さ、z = 駅の中心からの距離。
import { wickets } from "./wickets.js?v=78";
import { escalator } from "./escalators.js?v=78";
import { drinks } from "./drinks.js?v=78";
import { mat, panel, write } from "./shukugawara.js?v=78";
import { bar, glazing, inside, lerp, prism, underside } from "./plaza.js?v=78";
import { CHARTED4, block, board, cells, incline, lamplit, lockers, long, shopfront, stepLine, ticketing } from "./kawasaki.js?v=78";
import { Charts } from "./roomlight.js?v=78";

const GROUND = -0.6, GOTHIC = '"BIZ UDPGothic", "Yu Gothic", sans-serif';
const WHITE = "#f2f3f1", STEEL = "#b9bec1", RAIL = "#d9dcdd", DARK = "#2a2d31", YELLOW = "#ffd21c", GREEN = "#1f7d4d", BLUE = "#1c4f9f", SKY = "#a9d6e8";
export const FLOOR = 6.4, LOW = 5; // 橋上の床と、小田急の中央口の床
const STREET = -0.34; // 高架下の、店の通路の床
const STALLS = [[-19, -26.6], [-12.2, -4.4]]; // 高架下の店の棟 [表の壁の x, 裏の壁の x]。左が吉野家、右がコーヒーの店。場所は scripts/build_shops.py の FIXED と同じ
const SLAB = 5.95, LID = 11; // 橋上の床の下の面と、天井
const WEST = -17.42, EAST = 16.85, NORTH = -32.82, SOUTH = 17.85, GATE = -16.9; // 内側の壁と、改札機の奥の端
/** 南武線のホームへの階段 [ホーム, 足元, 上端, 形]。stations-data.js の stairs と同じ位置。steps = 階段、pair = 2本のエスカレーター、both = 階段と上りエスカレーター。 */
const NAMBU = [["island", -18, -4.54, "pair"], ["island", 27, 13.5, "steps"], ["side", -18, -5.5, "steps"], ["side", 25, 10.5, "both"]];
/** 小田原線のホームへの階段とエスカレーター [足元, 上端]。rides.js の stairs と同じ。 */
export const ODAKYU_FLIGHTS = [[46.5, 60.5], [27, 11.2]];
const LIFT = 38.4; // 小田急のエレベーターの位置

const facing = (n) => ({ "z+": [0, 1], "z-": [0, -1], "x+": [1, 0], "x-": [-1, 0] })[n];
/** 光る広告。文字は書かない。 */
const advert = (wide, high, hue) => panel(Math.min(1200, Math.round(220 * wide)), Math.round(220 * high), (g, w, h) => {
  const sky = g.createLinearGradient(0, 0, w, h); sky.addColorStop(0, `hsl(${hue} 60% 76%)`); sky.addColorStop(1, `hsl(${hue + 30} 55% 50%)`);
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = "rgba(255,255,255,.32)"; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(w * ((i * 0.27 + 0.1) % 1), h * (0.28 + (i % 3) * 0.24), Math.min(w, h) * (0.14 + (i % 4) * 0.06), 0, 7); g.fill(); }
  g.fillStyle = "rgba(255,255,255,.88)"; g.fillRect(w * 0.07, h * 0.76, w * 0.55, h * 0.05); g.fillRect(w * 0.07, h * 0.85, w * 0.36, h * 0.035);
});
/** 白い壁に描いた、路線図のような黒い線画。 */
const lineart = (wide, high) => panel(Math.min(2048, Math.round(110 * wide)), Math.round(110 * high), (g, w, h) => {
  g.fillStyle = "#f4f4f1"; g.fillRect(0, 0, w, h);
  Object.assign(g, { strokeStyle: "#2c2e30", lineWidth: 5, lineCap: "round", lineJoin: "round" });
  for (let k = 0; k < 3; k++) { g.beginPath(); let y = h * (0.3 + k * 0.2); g.moveTo(-10, y); for (let x = 90 + k * 70; x < w; x += 150) { g.lineTo(x, y); const to = h * (0.24 + (((x * 7 + k * 5) >> 4) % 6) * 0.1); g.lineTo(x + Math.abs(to - y), to); y = to; } g.lineTo(w + 10, y); g.stroke(); }
  g.fillStyle = "#f4f4f1"; g.lineWidth = 4; for (let x = 60; x < w; x += 190) { g.beginPath(); g.arc(x, h * (0.3 + ((x >> 3) % 3) * 0.2), 9, 0, 7); g.fill(); g.stroke(); }
});
/** 番線の案内。大きな数字と、路線の色の帯。 */
const lanes = (list, wide, high, base = "#f7f7f4", ink = "#1b1c1e") => panel(Math.min(1600, Math.round((190 * wide) / high)), 190, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  const room = w / list.length;
  list.forEach(([number, tint, to, latin], i) => {
    const x = i * room;
    if (i) { g.fillStyle = ink; g.fillRect(x - 1, 20, 3, h - 40); }
    write(g, number, x + 78, h / 2 + 6, "bold 150px Arial, sans-serif", ink, "center", 120);
    g.fillStyle = tint; g.fillRect(x + 140, 26, 15, h - 52);
    write(g, to, x + 172, 72, `bold 62px ${GOTHIC}`, ink, "left", room - 186);
    write(g, latin, x + 172, 138, "bold 33px Arial, sans-serif", ink, "left", room - 186);
  });
});
/** 駅の周りの地図。 */
const chart = (tint) => panel(840, 600, (g, w, h) => {
  g.fillStyle = "#f2efe4"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#a9cfe4"; g.beginPath(); g.moveTo(0, 90); g.quadraticCurveTo(w / 2, 170, w, 70); g.lineTo(w, 130); g.quadraticCurveTo(w / 2, 240, 0, 160); g.fill(); // 多摩川
  g.strokeStyle = "#ffffff"; g.lineWidth = 18; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(-20, 230 + i * 74); g.lineTo(w + 20, 210 + i * 70); g.moveTo(60 + i * 150, 200); g.lineTo(20 + i * 160, h + 20); g.stroke(); }
  g.lineWidth = 12; g.strokeStyle = "#e0b21c"; g.beginPath(); g.moveTo(0, 300); g.lineTo(w, 420); g.stroke(); g.strokeStyle = "#2a86d1"; g.beginPath(); g.moveTo(w * 0.62, 0); g.lineTo(w * 0.3, h); g.stroke();
  g.fillStyle = tint; g.fillRect(0, 0, w, 58); write(g, "駅周辺案内図　Area Map", 22, 31, "bold 30px sans-serif", "#fff", "left", w - 40);
});
/** 水色の壁に描いた雲。 */
const clouds = (wide, high, seed) => panel(Math.round(200 * wide), Math.round(200 * high), (g, w, h) => {
  g.fillStyle = "#a9d6e8"; g.fillRect(0, 0, w, h); g.fillStyle = "#f6fbfc";
  for (let i = 0; i < 4; i++) { const x = w * ((seed * 0.31 + i * 0.29) % 1), y = h * (0.16 + ((seed + i * 2) % 5) * 0.17), r = 26 + ((seed + i) % 3) * 10; for (const [dx, dy, s] of [[-1.3, 0.2, 0.75], [0, -0.2, 1], [1.2, 0.25, 0.8]]) { g.beginPath(); g.arc(x + dx * r, y + dy * r, r * s, 0, 7); g.fill(); } g.fillRect(x - r * 1.7, y + r * 0.35, r * 3.4, r * 0.62); }
});

/** 部屋を作る道具。b は灯りの下の材質、town はふつうの材質。 */
function kit(town, b, hang) {
  /** 両面の板に、案内を付ける。n は表の向き。 */
  const sign = (material, wide, high, x, y, z, n, back = DARK) => { b.box(x - n[0] * 0.05, y - high / 2 - 0.03, z - n[1] * 0.05, n[0] ? 0.08 : wide + 0.06, high + 0.06, n[0] ? wide + 0.06 : 0.08, back); hang(material, wide, high, x, y, z, n); };
  const guideX = (z, x0, x1, y) => { for (let x = x0, n = Math.max(1, Math.round((x1 - x0) / 6)), i = 0; i < n; i++, x += (x1 - x0) / n) mat(b, x, x + (x1 - x0) / n, z - 0.15, z + 0.15, y + 0.014, "guideX", 0.3); };
  const guideZ = (x, z0, z1, y) => { for (let z = z0, n = Math.max(1, Math.round((z1 - z0) / 6)), i = 0; i < n; i++, z += (z1 - z0) / n) mat(b, x - 0.15, x + 0.15, z, z + (z1 - z0) / n, y + 0.014, "guideZ", 0.3); };
  const dots = (x0, x1, z0, z1, y) => mat(b, x0, x1, z0, z1, y + 0.016, "tactile", 0.3);
  /** 白い丸柱。黄色と黒の帯は付けず、広告の筒を巻く。 */
  const pillar = (x, z, r, y0, y1, tint = WHITE) => { b.tube([x, y0, z], [x, y1, z], r, tint, 20); b.tube([x, y0, z], [x, y0 + 0.18, z], r + 0.012, "#8f9496", 20); };
  /** 天井。細い目地の入った白い板と、丸い灯り。 */
  const ceiling = (xs, zs, y, { tint = WHITE, rib = 0.6, every = 3.6, skip = () => false } = {}) => {
    for (const [x0, x1, z0, z1] of cells(xs, zs, [])) block(b, x0, x1, y, y + 0.1, z0, z1, tint);
    if (rib) for (let z = zs[0] + rib; z < zs[1] - 0.1; z += rib) for (const [x0, x1] of cells(xs, [0, 1], [])) block(b, x0, x1, y - 0.012, y, z - 0.03, z + 0.03, "#cfd2d0");
    for (let x = xs[0] + 1.7; x < xs[1] - 0.8; x += every) for (let z = zs[0] + 1.5; z < zs[1] - 0.6; z += every) if (!skip(x, z)) b.box(x, y - 0.035, z, 0.24, 0.022, 0.24, "#ffffff", "tube");
  };
  return { sign, guideX, guideZ, dots, pillar, ceiling };
}

/** 階段・エスカレーター1か所。x(z) は中心の横位置、low(z) は下の床、y1 は上の床の高さ、mix は steps・pair・both。 */
function climb(b, { x, foot, head, low, y1, half, mix, wall = WHITE, stone = ["#c3c1bb", "#bab8b2"] }) {
  const dir = Math.sign(head - foot), run = head - foot, y0 = low(foot), rise = y1 - y0, at = (t) => foot + run * t, high = (t) => y0 + rise * t, WAY = 1.48;
  const w1 = mix === "both" ? half - WAY - 0.04 : half; // 階段の右端
  const beam = (u0, u1, h0, h1, tint, kind) => { const n = Math.max(2, Math.round(Math.abs(run) / 3)); for (let i = 0; i < n; i++) { const [p, q] = [i / n, (i + 1) / n], [za, zb] = [at(p), at(q)]; incline(b, za, [x(za) + u0, x(za) + u1], [Math.max(high(p) + h0, low(za)), high(p) + h1], zb, [x(zb) + u0, x(zb) + u1], [Math.max(high(q) + h0, low(zb)), high(q) + h1], tint, kind); } };
  if (mix !== "pair") {
    const count = Math.round(rise / 0.165), REST = 1.3 / Math.abs(run), mid = count >> 1, place = (n) => (n / count) * (1 - REST) + (n >= mid ? REST : 0);
    for (let n = 0; n < count; n++) {
      const [a, c] = [n === mid ? place(n) - REST : place(n), n + 1 === mid ? place(n + 1) - REST : place(n + 1)].map(at), m = (a + c) / 2, y = y0 + (rise * (n + 1)) / count, cx = x(m) + (w1 - half) / 2, wide = w1 + half;
      b.box(cx, y - rise / count, m, wide, rise / count, Math.abs(c - a) + 0.01, stone[n % 2]);
      b.box(cx, y, a + dir * 0.03, wide, 0.006, 0.06, n ? "#4c4f51" : "#e3b51f");
    }
    underside(b, stepLine(count, mid, REST, place, y0, rise), (t) => { const z = at(t); return [x(z) + (w1 - half) / 2, z]; }, w1 + half, (t) => low(at(t)), "#dcdcd8");
    for (const u of [-half + 0.1, w1 - 0.1]) for (const h of [0.62, 0.84]) beam(u - 0.02, u + 0.02, h, h + 0.04, RAIL, "brushed");
  }
  if (mix !== "steps") {
    const long = Math.min(Math.abs(run), rise * Math.sqrt(3) + 4.28), start = head - dir * long;
    for (const [c, up] of mix === "pair" ? [[-0.755, dir < 0], [0.755, dir > 0]] : [[half - WAY / 2, true]]) escalator(b, { at: (d) => { const z = start + dir * d; return [x(z) + c, z]; }, out: [1, 0], long, y0: low(start), y1, wide: 1, body: WAY, up });
  }
  // 両側の壁。足元では床まで下り、裏は板でふさぐ
  for (const u of [-1, 1]) beam(u * (half + 0.06) - 0.06, u * (half + 0.06) + 0.06, -0.62, 1.08, wall);
  return { dir, at, high };
}

/** 南武線の側。デッキから自由通路・改札を通り、2つのホームへ下りる。 */
export function* noboritoGates(town, b, hang, onRoad, center) {
  const { sign, guideX, guideZ, dots, pillar, ceiling } = kit(town, b, hang), stand = (x, y, z, yaw) => (town.crowd ??= []).push([x, y, z, yaw]);
  const PLATFORM = 1.1, low = () => PLATFORM, put = (material, w, h, x, y, z, n) => hang(material, w, h, x, y, z, facing(n));
  const flights = NAMBU.map(([name, foot, head, mix]) => { const half = mix === "both" ? 1.62 : 1.5, x = name === "island" ? (z) => center(0, z) : () => -11.55 + half + 0.12; return { name, foot, head, mix, half, x, low, y1: FLOOR, open: foot + (head - foot) * ((SLAB - 2.45 - PLATFORM) / (FLOOR - PLATFORM)) }; });
  const holes = flights.map(({ open, head, x, half }) => { const [z0, z1] = [open, head].sort((p, q) => p - q), list = [x(z0), x(z1)]; return [z0, Math.min(z1, 18), Math.min(...list) - half - 0.12, Math.max(...list) + half + 0.12]; });

  // ---- 床と天井 ----
  const paved = (xs, zs, tint, size) => { for (const [x0, x1, z0, z1] of cells(xs, zs, holes)) { block(b, x0, x1, SLAB, FLOOR, z0, z1, "#a7a8a4"); mat(b, x0, x1, z0, z1, FLOOR + 0.006, "marble", size, tint); } };
  paved([-17.6, 17], [-33, GATE], "#c9cac8", 0.9); paved([-17.6, 17], [GATE, 18], "#d3d4d2", 0.9);
  for (const [p, q] of [[[-17, -31.6], [-4, -18.6]], [[-4, -18.6], [9, -31.6]], [[-17, -18.6], [-4, -31.6]], [[-4, -31.6], [9, -18.6]], [[9, -31.6], [16, -24.6]], [[9, -18.6], [16, -25.6]]]) bar(b, p, q, 0.55, FLOOR + 0.007, FLOOR + 0.009, "#7d8082", { under: false, walls: false }); // 斜めに交わる濃い帯
  const RING = [6.4, -25.6];
  ceiling([-17.5, 16.95], [-32.95, 17.95], LID, { skip: (x, z) => Math.hypot(x - RING[0], z - RING[1]) < 2.8 });
  yield;
  // 中央の丸柱と、その上の黒い円い天井
  pillar(...RING, 0.5, FLOOR, LID);
  b.tube([RING[0], LID - 0.12, RING[1]], [RING[0], LID, RING[1]], 2.5, "#e4e5e2", 40);
  for (let i = 0; i < 24; i++) { const [p, q] = [i, i + 1].map((k) => { const a = (k / 24) * Math.PI * 2; return [RING[0] + Math.cos(a) * 2.42, LID - 0.02, RING[1] + Math.sin(a) * 2.42]; }); b.face("plain", [[RING[0], LID - 0.02, RING[1]], p, q], [0, -1, 0], null, "#1d1f21"); const m = [(p[0] + q[0]) / 2, (p[2] + q[2]) / 2]; if (i % 2) b.box(m[0], LID - 0.09, m[1], 0.2, 0.05, 0.2, "#ffffff", "tube"); }

  // ---- 壁。下は白い板、上は高窓の列 ----
  const HIGH = [FLOOR + 2.75, LID - 0.35];
  /** along は壁の伸びる向き、at は壁の面、n は表の向き。 */
  const wall = (along, at, n, from, to, y0 = FLOOR, y1 = LID, windows = true) => {
    const box = (s0, s1, h0, h1, d, tint, kind) => { const [p, q] = [at - n * 0.16, at + n * d].sort((a, c) => a - c); if (along === "z") long(b, p, q, h0, h1, s0, s1, tint, kind); else for (const [x0, x1] of cells([s0, s1], [0, 1], [])) block(b, x0, x1, h0, h1, p, q, tint, kind); };
    if (!windows) return box(from, to, y0, y1, 0, WHITE);
    box(from, to, y0, HIGH[0], 0, WHITE); box(from, to, HIGH[1], y1, 0, WHITE); box(from, to, HIGH[0], HIGH[1], -0.1, "#dfeaf0", "glow");
    for (let s = from, k = Math.max(1, Math.round((to - from) / 1.6)), i = 0; i <= k; i++) { const m = s + ((to - from) * i) / k; box(Math.max(from, m - 0.05), Math.min(to, m + 0.05), HIGH[0], HIGH[1], 0.03, "#c9cecf"); }
    box(from, to, HIGH[0] - 0.05, HIGH[0], 0.05, "#c9cecf");
  };
  wall("z", WEST, 1, GATE, SOUTH); wall("z", EAST, -1, GATE, SOUTH);
  wall("z", WEST, 1, -33, GATE, 9.6, LID, false); wall("z", WEST, 1, -33, -32.5, FLOOR, 9.6, false);
  wall("z", EAST, -1, -33, GATE, 9.3, LID, false); wall("z", EAST, -1, -33, -31, FLOOR, 9.3, false); wall("z", EAST, -1, -19, GATE, FLOOR, 9.3, false);
  wall("x", NORTH, 1, -17.6, 17);
  { const c = center(0, 18); wall("x", SOUTH, -1, -17.6, c - 1.62); wall("x", SOUTH, -1, c + 1.62, 17); block(b, c - 1.62, c + 1.62, 8.2, LID, SOUTH, SOUTH + 0.16, WHITE); }
  yield;

  // ---- 改札。両側に窓口と券売機 ----
  const span = [-8.6, 3.6], g0 = GATE - 0.15, g1 = GATE + 0.35;
  wickets(b, { along: "z", from: GATE - 1.6, dir: 1, across: span, y: FLOOR + 0.006, guide: -2.05, lanes: 12, cards: true });
  block(b, span[0] - 0.3, span[1] + 0.3, FLOOR + 2.7, LID, g0, g1, "#e6e7e4");
  for (const [x, s] of [[span[0], -1], [span[1], 1]]) b.box(x + s * 0.16, FLOOR, (g0 + g1) / 2, 0.3, 2.75, 0.5, STEEL, "brushed");
  { const m = (span[0] + span[1]) / 2, w = span[1] - span[0];
    sign(board([["up", "南武線　改札口", "Nambu Line Gate", 1.3], ["up", "川崎・立川方面", "for Kawasaki & Tachikawa", 1]], w - 1.2, 0.74, "#f7f7f4"), w - 1.2, 0.74, m, FLOOR + 3.15, g0 - 0.07, [0, -1]);
    b.box(m, FLOOR + 2.72, g0 - 0.02, w, 0.05, 0.05, "#e0b21c");
    sign(board([["left", "生田緑地口　小田急線", "Ikuta-ryokuchi Exit / Odakyu Line", 1.3], ["right", "多摩川口", "Tamagawa Exit", 0.8]], w - 1.2, 0.74, YELLOW), w - 1.2, 0.74, m, FLOOR + 3.15, g1 + 0.07, [0, 1]); }
  // 窓口。緑の帯のガラス張りの部屋
  { const [x0, x1] = [WEST, span[0] - 0.32];
    block(b, x0, x1, FLOOR, FLOOR + 0.98, g0, g1, "#e3e4e1"); block(b, x0, x1, FLOOR + 0.98, FLOOR + 1.03, g0 - 0.12, g1 + 0.12, DARK); block(b, x0, x1, FLOOR + 1.03, FLOOR + 2.55, (g0 + g1) / 2 - 0.015, (g0 + g1) / 2 + 0.015, "#ffffff", "pane");
    for (let i = 0; i <= 5; i++) b.box(x0 + 0.03 + ((x1 - x0 - 0.06) * i) / 5, FLOOR + 1.03, (g0 + g1) / 2, 0.06, 1.52, 0.08, STEEL);
    block(b, x0, x1, FLOOR + 2.55, FLOOR + 3.2, g0 - 0.03, g1, GREEN); block(b, x0, x1, FLOOR + 3.2, LID, g0, g1, WHITE);
    hang(board([[null, "登戸駅　きっぷ・ご案内", "Tickets & Information"]], 6.4, 0.52, GREEN, "#ffffff"), 6.4, 0.52, (x0 + x1) / 2, FLOOR + 2.88, g0 - 0.045, [0, -1]);
    block(b, x0 + 0.4, x1 - 0.4, FLOOR, FLOOR + 0.74, g1 + 1.1, g1 + 1.75, "#a9adae"); for (const x of [-15, -12.4, -10.2]) b.box(x, FLOOR + 0.76, g1 + 1.4, 0.55, 0.4, 0.06, "#23282b");
    block(b, x0, x1, FLOOR, LID, g1 + 3, g1 + 3.16, WHITE); block(b, x1 - 0.16, x1, FLOOR, LID, g1, g1 + 3.16, WHITE);
    hang(lineart(8.2, 2.3), 8.2, 2.3, (x0 + x1) / 2, FLOOR + 1.45, g1 + 3.18, [0, 1]); }
  // 券売機
  { const [x0, x1] = [span[1] + 0.32, EAST], m = (x0 + x1) / 2;
    block(b, x0, x1, FLOOR, LID, g0 + 0.12, g1, WHITE); b.box(m, FLOOR + 2.34, g0 + 0.06, x1 - x0, 0.66, 0.12, GREEN);
    hang(board([[null, "きっぷ・チャージ", "Tickets & IC Card Charge", 1.2], [null, "定期券", "Commuter Pass", 0.7]], 7.4, 0.52, GREEN, "#ffffff"), 7.4, 0.52, m, FLOOR + 2.67, g0 - 0.015, [0, -1]);
    ticketing(b, m, g0 + 0.1, -1, 6, FLOOR);
    for (let k = 0; k < 5; k++) { const x = x0 + 1 + k * 1.25; for (const h of [0.5, 0.95, 1.4]) for (let i = 0; i < 3; i++) b.box(x + i * 0.3 - 0.3, FLOOR + h, g1 + 0.12, 0.23, 0.32, 0.05, [GREEN, "#d9b36a", "#6d9fc4", "#c96a5a"][(k + i + Math.round(h * 2)) % 4]); b.box(x, FLOOR, g1 + 0.07, 1.02, 1.8, 0.08, "#2f7d55"); } // 緑の冊子棚
    hang(chart(GREEN), 2.3, 1.64, x1 - 2, FLOOR + 1.6, g1 + 0.03, [0, 1]); }
  yield;

  // ---- 自由通路の店と案内 ----
  for (const [x0, x1, look, tint] of [[-16.6, -8.2, 0, "#e9dfcf"], [-7.8, 1.6, 1, "#5b4636"], [2, 11.6, 0, "#eef0ec"]]) {
    shopfront(b, "x", -31.85, 1, x0, x1, { y: FLOOR, tint, look }); block(b, x0, x1, FLOOR + 3.06, FLOOR + 3.5, -32.8, -31.8, tint); block(b, x0 + 0.2, x1 - 0.2, FLOOR + 3.5, FLOOR + 4.3, -32.7, -32.62, "#fff1d6", "glow");
    for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / 6) b.box(x, FLOOR + 3.5, -32.5, 0.08, 0.85, 0.1, "#8a6a4c");
  }
  hang(advert(3.6, 1.9, 262), 3.6, 1.9, 14.4, FLOOR + 1.6, NORTH + 0.02, [0, 1]);
  const banner = (parts, wide, x, z, n, base = YELLOW, ink) => { sign(board(parts, wide, 0.56, base, ink), wide, 0.56, x, FLOOR + 3.1, z, n); for (const u of [-0.4, 0.4]) b.box(x + (n[0] ? 0 : u * wide), FLOOR + 3.4, z + (n[0] ? u * wide : 0), 0.04, LID - FLOOR - 3.4, 0.04, STEEL); };
  banner([["up", "生田緑地口　小田急線", "Ikuta-ryokuchi Exit / Odakyu Line"]], 5.6, -15.6, -25, [1, 0]); banner([["right", "南武線　改札口", "Nambu Line Gate", 1], ["up", "多摩川口", "Tamagawa Exit", 0.7]], 5.6, -15.8, -25, [-1, 0], "#f7f7f4");
  banner([["up", "多摩川口", "Tamagawa Exit"]], 4.4, 14.6, -25, [-1, 0]); banner([["left", "南武線　改札口", "Nambu Line Gate", 1], ["up", "小田急線・生田緑地口", "Odakyu Line / Ikuta-ryokuchi Exit", 1.2]], 6.4, 14.8, -25, [1, 0], "#f7f7f4");
  const lane = -22.2;
  guideX(lane, -17.4, -2.2, FLOOR); guideX(lane, -1.9, 17, FLOOR); dots(-2.2, -1.9, lane - 0.15, lane + 0.15, FLOOR); guideZ(-2.05, lane + 0.15, GATE - 1.8, FLOOR);
  guideZ(-2.05, GATE + 0.5, 9.2, FLOOR);
  yield;

  // ---- 改札の中 ----
  shopfront(b, "z", WEST + 0.95, 1, -12.6, -3.4, { y: FLOOR, tint: "#8a6a4c", look: 0, light: "#ffffff" }); block(b, WEST, WEST + 1, FLOOR + 3.06, FLOOR + 3.4, -12.6, -3.4, GREEN);
  shopfront(b, "z", EAST - 0.95, -1, -14.6, -6.4, { y: FLOOR, tint: "#5b4636", look: 1 });
  lockers(b, 9.2, 15.6, SOUTH - 0.02, -1, "#dfe2de", FLOOR);
  hang(lineart(9, 2.4), 9, 2.4, EAST - 0.02, FLOOR + 1.4, 3, [-1, 0]); hang(chart(GREEN), 2.3, 1.64, EAST - 0.02, FLOOR + 1.5, 11.6, [-1, 0]);
  hang(advert(4.2, 1.7, 205), 4.2, 1.7, -14.8, FLOOR + 1.6, SOUTH - 0.02, [0, -1]); hang(advert(4.2, 1.7, 30), 4.2, 1.7, -4.6, FLOOR + 1.6, SOUTH - 0.02, [0, -1]);
  for (const [x, z] of [[-14.2, 1], [-14.2, 9.6], [11.6, -5.4], [11.6, 6.4]]) pillar(x, z, 0.42, FLOOR, LID);
  for (const k of [0, 1.15]) drinks(b, put, EAST - 0.45, FLOOR, -4.4 + k, "x-", k ? "blue" : "red");
  yield;
  const INFO = { island: [["3", "#e0b21c", "川崎方面", "for Kawasaki"], ["2", "#e0b21c", "立川方面", "for Tachikawa"]], side: [["1", "#e0b21c", "川崎方面", "for Kawasaki"]] };
  for (const s of flights) {
    const { foot, head, x, half, name, open } = s, { dir } = climb(b, s), hx = x(head), wide = half * 2, list = INFO[name];
    // 穴のまわりの腰壁と、下のホームの側をふさぐ裏の壁
    const [z0, z1] = [open, head].sort((p, q) => p - q), end = Math.min(z1, 17.9);
    for (const u of [-1, 1]) for (let i = 0; i < 3; i++) { const [a, c] = [i, i + 1].map((k) => z0 + ((end - z0) * k) / 3), o = u * (half + 0.18); if (x(a) + o < -11.6) continue; incline(b, a, [x(a) + o - 0.06, x(a) + o + 0.06], [SLAB, FLOOR + 1.08], c, [x(c) + o - 0.06, x(c) + o + 0.06], [SLAB, FLOOR + 1.08], WHITE); incline(b, a, [x(a) + o - 0.08, x(a) + o + 0.08], [FLOOR + 1.08, FLOOR + 1.13], c, [x(c) + o - 0.08, x(c) + o + 0.08], [FLOOR + 1.08, FLOOR + 1.13], RAIL, "brushed"); }
    if (open < 17.9) { b.box(x(open), SLAB, open, wide + 0.48, FLOOR + 1.08 - SLAB, 0.12, WHITE); b.box(x(open), FLOOR + 1.08, open, wide + 0.52, 0.05, 0.16, RAIL, "brushed"); }
    // 上の口。門形の枠に、番線の案内
    const gate = head + dir * 0.2;
    for (const u of [-1, 1]) b.box(hx + u * (half + 0.24), FLOOR, gate, 0.3, 3.2, 0.36, WHITE);
    b.box(hx, FLOOR + 2.5, gate, wide + 0.78, 0.72, 0.36, WHITE);
    const across = Math.min(wide + 0.3, list.length > 1 ? 3.3 : 2.6); hang(lanes(dir > 0 ? list : list.toReversed(), across, 0.6), across, 0.6, hx, FLOOR + 2.86, gate + dir * 0.19, [0, dir]);
    dots(hx - half, hx + half, Math.min(head + dir * 0.6, head + dir * 0.9), Math.max(head + dir * 0.6, head + dir * 0.9), FLOOR);
    const turn = head + dir * 1.05; guideZ(hx, Math.min(head + dir * 0.9, turn), Math.max(head + dir * 0.9, turn), FLOOR);
    if (hx > -2) guideX(turn + dir * 0.15, -1.9, hx + 0.15, FLOOR); else guideX(turn + dir * 0.15, hx - 0.15, -2.2, FLOOR);
    // 下の口の案内
    const sf = foot + dir * 0.1; b.box(x(foot), PLATFORM + 2.62, sf, wide + 0.06, 0.48, 0.12, DARK);
    hang(board([["up", "改札・小田急線", "Gates / Odakyu Line"]], wide, 0.44, YELLOW), wide, 0.44, x(foot), PLATFORM + 2.86, sf - dir * 0.07, [0, -dir]);
    if (Math.abs(foot) < 18.2) for (const u of [-1, 1]) b.box(x(foot) + u * half * 0.8, PLATFORM + 3.08, sf, 0.05, SLAB - PLATFORM - 3.08, 0.05, "#54595b");
    b.box(x(foot), PLATFORM, foot - dir * 0.45, wide, 0.016, 0.3, "#f0c419");
    // 白い大判の壁の、ホームの側の掲示
    for (const u of name === "island" ? [-1, 1] : [1]) for (const [k, t] of [0.52, 0.74].entries()) { const z = foot + (head - foot) * t, y = PLATFORM + (FLOOR - PLATFORM) * t + 0.1; b.box(x(z) + u * (half + 0.13), y - 0.42, z, 0.03, 1, 1.5, DARK); hang(advert(1.42, 0.92, 40 + k * 130 + (name === "side" ? 60 : 0)), 1.42, 0.92, x(z) + u * (half + 0.155), y + 0.08, z, [u, 0]); }
    if (foot > 18) { // 駅舎の外を上がる所。ガラスの壁と屋根で囲う
      const cut = (18 - foot) / (head - foot), n = 4, y = (t) => PLATFORM + (FLOOR - PLATFORM) * t;
      if (name === "island") for (let i = 0; i < n; i++) {
        const [p, q] = [(cut * i) / n, (cut * (i + 1)) / n], [za, zb] = [p, q].map((t) => foot + (head - foot) * t);
        for (const u of [-1, 1]) { const o = u * (half + 0.06), [xa, xb] = [x(za) + o, x(zb) + o]; town.face("pane", [[xa, y(p) + 1.08, za], [xb, y(q) + 1.08, zb], [xb, y(q) + 2.62, zb], [xa, y(p) + 1.08, za], [xb, y(q) + 2.62, zb], [xa, y(p) + 2.62, za]], [u, 0, 0], null, "#ffffff"); town.box(xa, y(p) + (i ? 1 : 0), za, 0.1, i ? 1.7 : 2.7, 0.1, "#aeb5b7"); }
        incline(town, za, [x(za) - half - 0.3, x(za) + half + 0.3], [y(p) + 2.62, y(p) + 2.74], zb, [x(zb) - half - 0.3, x(zb) + half + 0.3], [y(q) + 2.62, y(q) + 2.74], "#dfe3e1"); town.box(x((za + zb) / 2), y((p + q) / 2) + 2.52, (za + zb) / 2, 0.12, 0.05, 1.2, "#ffffff", "tube");
      }
    }
    yield;
  }
  // エレベーター
  for (const [x, z, face] of [[center(0, 5), 5, -1], [-10.35, 2.6, -1]]) for (const [y, high] of [[PLATFORM, SLAB - PLATFORM], [FLOOR, 2.7]]) {
    b.box(x, y, z, 2.1, high, 2.2, "#d3d7d8"); for (const u of [-1, 1]) { b.box(x + u * 1.055, y + 0.9, z, 0.02, 1.35, 1.7, "#51626c"); b.box(x + u * 0.225, y + 0.03, z + face * 1.11, 0.44, 2.08, 0.03, "#d5dadc", "brushed"); }
    b.box(x, y, z + face * 1.105, 1.14, 2.2, 0.02, "#7f878b"); b.box(x + 0.8, y + 0.95, z + face * 1.12, 0.16, 0.3, 0.04, "#33383b");
    hang(board([[null, "エレベーター", "Elevator"]], 1.7, 0.34, BLUE, "#ffffff"), 1.7, 0.34, x, y + 2.42, z + face * 1.12, [0, face]);
  }
  yield;

  // ---- ホームの上。床版の梁と、長い蛍光灯の列、赤と白の帯の丸柱 ----
  for (let z = -51; z < 17; z += 3.2) for (const [x0, x1] of [[center(0, z) - 2.9, center(0, z) + 2.9], [-11.3, -5.9]]) {
    const beam = Math.round((z + 51) / 3.2) % 2 === 0; if (beam) town.box((x0 + x1) / 2, SLAB - 0.32, z, x1 - x0, 0.34, 0.34, "#a9aaa6");
    for (const t of x0 > 0 ? [0.08, 0.92] : [0.62, 0.95]) town.box(x0 + (x1 - x0) * t, SLAB - 0.4, z + 1.6, 0.13, 0.06, 2.5, "#ffffff", "tube");
  }
  for (const [x, list] of [[(z) => center(0, z), [-49, -41, -33, -25, 9.4]], [() => -10.8, [-49, -41, -33, -24, 7.2]]]) for (const z of list) { town.tube([x(z), PLATFORM, z], [x(z), SLAB, z], 0.34, "#e9eae7", 18); for (const [k, h] of [0.9, 1.05, 1.2, 1.35].entries()) town.tube([x(z), PLATFORM + h, z], [x(z), PLATFORM + h + 0.15, z], 0.348, k % 2 ? "#f4f4f2" : "#d2473c", 18); }
  for (const [x0, x1, z0, z1] of cells([-23, 12], [-53, -33], [])) block(town, x0, x1, SLAB, FLOOR, z0, z1, "#a7a8a4"); // 小田原線の側の棟の床
  for (let z = -51; z < 18; z += 8.6) for (const x of z < -33 ? [-22.3, 11.4] : [16.4]) if (!onRoad(x, z)) town.box(x, GROUND, z, 0.7, SLAB - GROUND, 0.7, "#b4b8b6");

  // ---- 人 ----
  for (const [x, z, yaw] of [[-12, -26, 1.5], [-6.4, -28.4, 0.2], [-1, -29.6, 3], [8.6, -20.6, 0.1], [11.8, -19.6, 0], [4.4, -28.8, -1.4], [12.6, -26.4, 1.6], [-13.6, -19.4, 0.2], [-14.6, -7, -1.6], [-4.4, -9.4, 0.1], [0.6, -7.8, 3], [-5, 4.6, 0.3], [0.4, 10.8, 2.9], [10.6, 1.4, 1.5], [13.4, 9.6, 1.6], [11, 15.8, 0.1], [-13, 12.6, 3]]) stand(x, FLOOR, z, yaw);
}

/** 広場のデッキの、床・天井・灯り。小田急の中央口の手前で、半階下りる。 */
export function noboritoDeck(town, b, hang, onRoad) {
  const { sign, guideX, guideZ, dots } = kit(town, b, hang), FACE = -17.6, ROOF = 9.6, [Z0, Z1, END] = [-49.2, -51.9, -61], [X0, X1] = [-63, -42];
  const upper = [[FACE, -17], [-30, -17], [-55, -42], [X0, -48], [X0, Z0], [X1, Z0], [X1, -48], [-25, -33], [FACE, -33]], whole = [...upper.slice(0, 4), [X0, END], [X1, END], ...upper.slice(6)];
  prism(b, upper, FLOOR - 0.7, FLOOR, "#c9c8c3", { side: "#d8dbd9", kind: "pavers", size: 2.4, sideKind: "plain" });
  prism(b, [[X0, Z1], [X0, END + 0.8], [X1, END + 0.8], [X1, Z1]], LOW - 0.6, LOW, "#c9c8c3", { side: "#d8dbd9", kind: "pavers", size: 2.4, sideKind: "plain" });
  { const y = [LOW - 0.01, LOW + 0.15], n = 4; for (let i = 0; i < n; i++) { const [p, q] = [i, i + 1].map((k) => k / n), [xa, xb] = [p, q].map((t) => X1 + (X0 - X1) * t), [ya, yb] = [p, q].map((t) => y[0] + (y[1] - y[0]) * t); // 小田急の床の高さへ、わずかにすり付ける
    b.face("pavers", [[xb, LOW, END + 0.8], [xb, yb, END], [xa, ya, END], [xb, LOW, END + 0.8], [xa, ya, END], [xa, LOW, END + 0.8]].toReversed(), [0, 1, 0], [[xb, END + 0.8], [xb, END], [xa, END], [xb, END + 0.8], [xa, END], [xa, END + 0.8]].toReversed().map((p) => p.map((v) => v / 2.4)), "#c9c8c3"); b.box((xa + xb) / 2, LOW - 0.6, END + 0.4, xa - xb, 0.5, 0.8, "#c9c8c3"); } }
  // 半階の階段。手すりで3つに分ける
  const steps = 8, tall = (FLOOR - LOW) / steps, deep = (Z0 - Z1) / steps;
  for (let i = 0; i < steps; i++) { const z = Z1 + deep * i, y = LOW + tall * (i + 1); block(b, X0, X1, y - tall, y, z, z + deep + 0.01, i % 2 ? "#c4c2bc" : "#bcbab4"); block(b, X0, X1, y, y + 0.006, z, z + 0.05, "#4c4f51"); }
  underside(b, [[Z1, LOW], [Z0, FLOOR]], (z) => [(X0 + X1) / 2, z], X1 - X0, () => LOW - 0.6, "#c4c2bc", 0.6);
  for (const x of [X0 + 0.3, X0 + 7, X1 - 7, X1 - 0.3]) { for (const h of [0.62, 0.84]) incline(b, Z1, [x - 0.02, x + 0.02], [LOW + h, LOW + h + 0.04], Z0, [x - 0.02, x + 0.02], [FLOOR + h, FLOOR + h + 0.04], RAIL, "brushed"); for (let i = 0; i <= 2; i++) b.box(x, LOW + ((FLOOR - LOW) * i) / 2, Z1 + ((Z0 - Z1) * i) / 2, 0.05, 0.86, 0.05, RAIL, "brushed"); }
  dots(X0 + 0.4, X1 - 0.4, Z0 + 0.3, Z0 + 0.6, FLOOR); dots(X0 + 0.4, X1 - 0.4, Z1 - 0.6, Z1 - 0.3, LOW);
  // 屋根。裏は濃い灰色で、三角の天窓が並ぶ
  prism(b, whole, ROOF, 9.9, "#eef1f0", { side: "#8a8f91" });
  for (const [x, z, s] of [[-21, -21.6, 1], [-21, -28.4, -1], [-27.4, -24.4, 1], [-33, -29.6, -1], [-39, -34.4, 1], [-44.6, -39.8, -1], [-50, -44.6, 1], [-57, -47, -1], [-46.4, -53, 1], [-52.5, -54.4, -1], [-58.6, -53, 1]]) {
    const f = [[x - 1.5, ROOF - 0.02, z - s], [x + 1.5, ROOF - 0.02, z - s], [x, ROOF - 0.02, z + s * 1.5]]; b.face("glow", s > 0 ? f : f.toReversed(), [0, -1, 0], null, "#f4faff");
    f.forEach((p, i) => { const q = f[(i + 1) % 3]; bar(b, [p[0], p[2]], [q[0], q[2]], 0.12, ROOF - 0.07, ROOF, "#e6e8e7"); });
  }
  for (const [x, z] of [[-24.2, -20], [-24.2, -29.6], [-30.4, -24.4], [-36.4, -31.8], [-42, -36.8], [-47.6, -42], [-53.6, -47.4], [-49.4, -56.6], [-55.8, -56.6], [-61, -50], [-43.6, -50]]) b.box(x, ROOF - 0.04, z, 0.9, 0.03, 0.2, "#ffffff", "tube");
  // 柵と柱
  const edge = (p, q, y) => { glazing(town, p, q, y, y + 1.25, 2.4); bar(town, p, q, 0.09, y + 1.25, y + 1.31, STEEL); };
  for (const [p, q] of [[[-55, -42], [-30, -17]], [[X0, -48], [-55, -42]], [[X0, Z0], [X0, -48]], [[X1, -48], [X1, Z0]], [[-25, -33], [X1, -48]], [[FACE, -33], [-25, -33]]]) edge(p, q, FLOOR);
  edge([X0, END + 2], [X0, Z0], LOW); edge([X1, Z0], [X1, END], LOW);
  roadStairs(town, hang, X0 - 0.06, END); for (const x of [X0, X1]) glazing(town, [x, Z1], [x, Z0], LOW + 1.25, FLOOR + 1.25, 2.4);
  for (const [x, z, y] of [[-30, -17, FLOOR], [-36.4, -23.4, FLOOR], [-42.7, -29.7, FLOOR], [-49, -36, FLOOR], [-55, -42, FLOOR], [X0, -48, FLOOR], [X0, -54.6, LOW], [X1, -48, FLOOR], [X1, -54.6, LOW], [-33.4, -40.4, FLOOR], [-25, -33, FLOOR]]) b.box(x + (x === X0 ? 0.2 : x === X1 ? -0.2 : 0), y, z, 0.26, ROOF - y, 0.26, WHITE);
  for (let x = -60; x < -19; x += 7) for (let z = -58; z < -18; z += 7) { const lowly = z < Z1; if ((x > FACE - 1 || !inside([x, z], whole)) || onRoad(x, z)) continue; town.box(x, GROUND, z, 0.8, (lowly ? LOW - 0.6 : z < Z0 ? LOW : FLOOR - 0.7) - GROUND, 0.8, "#c6c9c6"); }
  // 誘導ブロック。駅舎から斜めに中央口まで
  guideX(-22.2, -21.5, FACE, FLOOR); dots(-21.8, -21.5, -22.35, -22.05, FLOOR);
  { const p = [-21.7, -22.3], q = [-52.5, -46.95], n = 7, reach = Math.hypot(q[0] - p[0], q[1] - p[1]), u = (0.15 * (p[1] - q[1])) / reach, v = (0.15 * (p[0] - q[0])) / reach; for (let i = 0; i < n; i++) { const [a, c] = [lerp(p, q, i / n), lerp(p, q, (i + 1) / n)], l = reach / n / 0.3, f = [[a[0] + u, a[1] - v], [c[0] + u, c[1] - v], [c[0] - u, c[1] + v], [a[0] - u, a[1] + v]].map(([x, z]) => [x, FLOOR + 0.014, z]), uv = [[0, 0], [0, l], [1, l], [1, 0]], o = [0, 1, 2, 0, 2, 3]; b.face("guideZ", o.map((k) => f[k]), [0, 1, 0], o.map((k) => uv[k]), "#ffffff"); } }
  dots(-52.65, -52.35, -47.1, -46.8, FLOOR); guideZ(-52.5, Z0 + 0.6, -47.1, FLOOR); guideZ(-52.5, END + 0.8, Z1 - 0.6, LOW);
  // 緑の案内板
  sign(board([["up", "小田急線　中央口", "Odakyu Line Central Gate", 1.2], ["left", "生田緑地口　バスのりば", "Ikuta-ryokuchi Exit / Buses", 1]], 6.4, 0.54, GREEN, "#ffffff"), 6.4, 0.54, -19.2, 9.1, -25, [1, 0]);
  sign(board([["up", "南武線　多摩川口", "Nambu Line / Tamagawa Exit"]], 5, 0.54, GREEN, "#ffffff"), 5, 0.54, -52.5, 9.1, -49, [0, -1]);
  for (const [x, z, yaw] of [[-23, -26, 1.2], [-37, -33.6, 0.7], [-45, -40, -2.2], [-56, -46, 0.4], [-47, -55.6, 3], [-58, -57, 0.2]]) (town.crowd ??= []).push([x, z < Z1 ? LOW : FLOOR, z, yaw]);
}

/** 中央口の前のデッキから、道路の側へ下りる階段。x1 はデッキの縁、end はデッキの端の z。踊り場から、南武線の改札の側へ下りる。 */
function roadStairs(town, hang, x1, end) {
  const HALF = 1.2, cx = x1 - HALF - 0.14, x0 = cx - HALF - 0.14, head = end + 1.9, foot = head + 11.4, low = GROUND + 0.06, rise = LOW - low, b = town;
  block(b, x0, x1 + 0.1, LOW - 0.5, LOW, end, head + 0.01, "#c9c8c3"); mat(b, x0, x1 + 0.1, end, head, LOW + 0.006, "pavers", 2.4, "#c9c8c3");
  block(b, x0 - 0.12, x0, LOW - 0.5, LOW + 1.1, end, head, "#d8dbd9"); block(b, x0 - 0.12, x1 + 0.06, LOW - 0.5, LOW + 1.1, end - 0.12, end, "#d8dbd9");
  climb(b, { x: () => cx, foot, head, low: () => low, y1: LOW, half: HALF, mix: "steps", wall: "#d8dbd9", stone: ["#bdbbb5", "#b3b1ab"] });
  mat(b, cx - HALF, cx + HALF, head - 0.6, head - 0.3, LOW + 0.02, "tactile", 0.3); mat(b, cx - HALF, cx + HALF, foot + 0.3, foot + 0.6, low + 0.01, "tactile", 0.3); block(b, x0, x1, GROUND - 0.2, low, foot, foot + 1, "#c9c8c3");
  // 屋根と、それを支える柱。踊り場では水平、階段の上では傾く
  const tall = 2.75, N = 5, line = [[end - 0.3, LOW + tall], ...Array.from({ length: N + 1 }, (_, i) => [head + ((foot - head) * i) / N, LOW + tall - (rise * i) / N])];
  for (let i = 1; i < line.length; i++) { const [[za, ya], [zb, yb]] = [line[i - 1], line[i]]; incline(b, za, [x0 - 0.35, x1 + 0.04], [ya, ya + 0.12], zb, [x0 - 0.35, x1 + 0.04], [yb, yb + 0.12], "#e4e8e7"); b.box(cx, (ya + yb) / 2 - 0.09, (za + zb) / 2, 0.14, 0.05, 1.3, "#ffffff", "tube"); }
  for (const [i, [z, y]] of line.entries()) if (i !== 1) { const base = i ? Math.max(low, LOW - (rise * (i - 1)) / N) : LOW; for (const x of [x0 - 0.06, x1 - 0.08]) b.box(x, base, Math.min(foot - 0.1, Math.max(end, z)), 0.1, y - base + 0.04, 0.1, "#8f9698"); }
  for (const z of [end + 0.5, head - 0.2]) b.box(x0 + 0.3, GROUND, z, 0.35, LOW - 0.5 - GROUND, 0.35, "#c6c9c6");
  const face = board([["up", "小田急線　中央口・南武線", "Odakyu Line Central Gate / Nambu Line"]], 2.5, 0.42, GREEN, "#ffffff"); b.box(cx, low + 2.3, foot - 0.05, 2.6, 0.5, 0.1, DARK); hang(face, 2.5, 0.42, cx, low + 2.55, foot + 0.02, [0, 1]);
  hang(board([["down", "道路・バスのりば", "Street / Buses"]], 2.5, 0.42, YELLOW), 2.5, 0.42, cx, LOW + 2.45, head + 0.1, [0, -1]); b.box(cx, LOW + 2.2, head + 0.16, 2.6, 0.5, 0.08, DARK);
}

/**
 * 小田急の側。小田原線の高架の下の中央口と、2つのホームへの階段とエスカレーター。
 * 並びは小田急の構内図 (https://www.odakyu.jp/station/noborito/homeview/) から。改札は2か所で、改札の外の広間を L 字に囲む。券売機は小田原の側の壁。
 * ホームへの階段は小田原の側へ、エスカレーターは新宿の側へ上がる。2つの改札の間からは、高架下の店の並ぶ1階へ、階段と上りエスカレーターで下りる。
 */
export function* noboritoOdakyu(town, hang, _, onRoad, __, { center, deck }) {
  town.charts = new Charts(CHARTED4, 3);
  const b = lamplit(town, "Od"), { sign, guideX, guideZ, dots } = kit(town, b, hang), stand = (x, z, yaw) => (town.crowd ??= []).push([x, LOW, z, yaw]);
  const put = (material, w, h, x, y, z, n) => hang(material, w, h, x, y, z, facing(n));
  const TOP = 8.62, SOLE = 4.6, HALF = 1.5, TILE = "#efe3ca", CREAM = "#f3ead6"; // 天井と、床の下の面
  const G = -0.5, D0 = -27, GX = -17.6, N = 27, [F0, F1] = [56.9, 77.6]; // G から先はデッキとの間の三角の床。F0 は新宿の側の改札の線、GX は奥の改札の線
  const GATE1 = [-12.4, -4.4], GATE2 = [67.6, 75.6]; // 改札の並びの範囲
  const DOWN = { x: () => -15.6, foot: 72.6, head: 58.8, low: () => STREET, y1: LOW, half: 1.62, mix: "both" }, PIT = [DOWN.head, 65.9, -17.42, -13.78]; // 1階へ下りる階段と、その床の穴
  /** 1階。改札の外の広間から下りる階段と上りエスカレーター、高架下の通路。通路の両側の店の中と構えは、shops.js が data/shops.json の場所に描く。 */
  function* street() {
    const { x, foot, head, half } = DOWN, cx = x(), [Z0, Z1] = [66, 81.6], [W0, W1] = STALLS.map((s) => s[0]), WALL = "#dedbd2";
    climb(b, { ...DOWN, wall: CREAM });
    // 穴のまわりの腰壁。下りる口は新宿の側だけ
    const [z0, z1, x0, x1] = PIT, rail = (p, q, r, s) => { block(b, p, q, SOLE, LOW + 1.06, r, s, CREAM); block(b, p - 0.02, q + 0.02, LOW + 1.06, LOW + 1.11, r - 0.02, s + 0.02, RAIL, "brushed"); };
    rail(x1, x1 + 0.12, z0, z1 + 0.12); rail(x0, x1, z1, z1 + 0.12); block(b, x0 - 0.12, x0, SOLE, LOW, z0, z1, CREAM);
    dots(cx - half, cx + half, head - 0.6, head - 0.3, LOW); guideX(head - 0.75, cx, -11.2, LOW);
    for (const u of [-1, 1]) b.box(cx + u * (half + 0.02), LOW + 2.5, head + 0.12, 0.05, TOP - LOW - 2.5, 0.05, STEEL);
    sign(board([["down", "1階　高架下の店・バスのりば", "1F Shops / Bus Stops"]], 3.3, 0.5, YELLOW), 3.3, 0.5, cx, LOW + 2.75, head + 0.12, [0, -1]);
    sign(board([["up", "小田急線　改札・南武線", "Odakyu Line Gates / Nambu Line"]], 3.3, 0.5, BLUE, "#ffffff"), 3.3, 0.5, cx, STREET + 3.0, foot - 0.4, [0, 1]);
    for (const u of [-1, 1]) b.box(cx + u * 1.3, STREET + 3.28, foot - 0.4, 0.04, SOLE - STREET - 3.28, 0.04, STEEL);
    yield;
    // 通路の床。まわりの地面へは、低い段でつながる
    for (const [a, c, p, q] of cells([W0, W1], [Z0, Z1], [])) { block(b, a, c, -0.72, STREET, p, q, "#b3b0a8"); mat(b, a, c, p, q, STREET + 0.006, "marble", 0.6, "#cbc7bd"); }
    dots(cx - half, cx + half, foot + 0.35, foot + 0.65, STREET); guideZ(cx, foot + 0.65, Z1 - 0.4, STREET);
    // 店の入る棟。表の壁は、店の構えに合わせて平らな1枚にする
    for (const [wall, back] of STALLS) { const [p, q] = [wall, back].sort((m, n) => m - n); town.box((p + q) / 2, -0.75, (Z0 + Z1) / 2 + 1.55, q - p, SOLE + 0.75, Z1 - Z0 - 3.5, WALL); town.box((p + q) / 2, SOLE - 0.42, (Z0 + Z1) / 2 + 1.55, q - p + 0.06, 0.3, Z1 - Z0 - 3.44, "#8f9490"); }
    block(town, STALLS[0][1], STALLS[1][1], SOLE + 0.01, LOW, F1 + 0.16, Z1 + 0.5, "#c9cac5"); // 広間より小田原の側へ出た、棟と通路の屋根
    for (const u of [W0 + 0.8, W1 - 0.8]) for (let z = Z0 + 1.6; z < F1; z += 3) b.box(u, SOLE - 0.06, z, 0.16, 0.05, 2.2, "#ffffff", "tube");
    town.box(cx, SOLE - 0.06, Z1 - 1.8, 0.16, 0.05, 2.2, "#ffffff", "tube");
    { const w = W1 - W0 - 0.4; sign(board([["up", "小田急線　登戸駅", "Odakyu Line Noborito Station"]], w, 0.6, BLUE, "#ffffff"), w, 0.6, cx, STREET + 3.5, Z1 + 0.2, [0, 1]); for (const u of [-1, 1]) town.box(cx + u * w * 0.4, STREET + 3.8, Z1 + 0.2, 0.05, SOLE - STREET - 3.8, 0.05, STEEL); }
    (town.crowd ??= []).push([cx - 0.7, STREET, 76.4, 0.2], [-13.4, STREET, 74.6, 1.2], [cx + 1.4, STREET, 79.6, 3], [-18.2, STREET, 71.4, -1.4]);
    yield;
  }
  const seam = (z) => 1.41 + ((z - 57.03) * 3.55) / 20.68; // デッキとの境目
  const cx = [0, 1].map((i) => (z) => center(i, z)), WIDE = HALF + 0.12, [FOOT, HEAD] = ODAKYU_FLIGHTS[0];
  const ROOMS = [[[D0, G], [N, F0]], [[D0, GX], [F0, F1]], [[GX, G], [F0, F1]]];
  const shafts = cx.map((x) => [FOOT, HEAD - 4.4, Math.min(x(FOOT), x(HEAD)) - WIDE, Math.max(x(FOOT), x(HEAD)) + WIDE]); // 階段が天井を抜ける所
  const clear = (x, z, r = 0.3) => !shafts.some(([z0, z1, x0, x1]) => z > z0 - r && z < z1 + r && x > x0 - r && x < x1 + r);
  // ---- 床。改札の外は明るい黄み、中は茶灰のタイル ----
  for (const [i, [xs, zs]] of ROOMS.entries()) for (const [x0, x1, z0, z1] of cells(xs, zs, i === 2 ? [PIT] : [])) { block(b, x0, x1, SOLE, LOW, z0, z1, "#b3b0a8"); mat(b, x0, x1, z0, z1, LOW + 0.006, "marble", 0.9, i < 2 ? "#cfc3b3" : "#eee2c6"); }
  const free = [[G, F0], [seam(F0), F0], [seam(F1), F1], [G, F1]];
  prism(b, free, SOLE, LOW + 0.006, "#eee2c6", { kind: "marble", size: 0.9, side: "#b3b0a8", sideKind: "plain", top: false });
  for (let i = 0, n = 8; i < n; i++) { const [za, zb] = [i, i + 1].map((k) => F0 + ((F1 - F0) * k) / n); prism(b, [[G, za], [seam(za), za], [seam(zb), zb], [G, zb]], SOLE, LOW + 0.006, "#eee2c6", { kind: "marble", size: 0.9, walls: false, under: false }); } // 1枚で張ると、路線の勾配から浮いて、誘導ブロックを隠す
  prism(b, free, TOP, TOP + 0.1, WHITE);
  for (const [xs, zs] of ROOMS) for (const [x0, x1, z0, z1] of cells(xs, zs, shafts.map(([z0, z1, x0, x1]) => [Math.max(z0, zs[0]), Math.min(z1, zs[1]), x0, x1]).filter(([z0, z1]) => z1 > z0))) block(b, x0, x1, TOP, TOP + 0.1, z0, z1, WHITE);
  // 天井の、筋になった灯り
  for (const x of [-25.8, -18.9, -15, -12, -9.6, -3.4]) for (let z = N + 1.6; z < F0 - 1.4; z += 3) if (clear(x, z, 1.3)) b.box(x, TOP - 0.035, z, 0.16, 0.03, 2.4, "#ffffff", "tube");
  for (const x of [-25.8, -20.2]) for (let z = F0 + 1.6; z < F1 - 1; z += 3) b.box(x, TOP - 0.035, z, 0.16, 0.03, 2.4, "#ffffff", "tube");
  for (let z = F0 + 1.6; z < F1 - 1; z += 2.4) for (const [x0, x1] of [[GX + 1, -9.4], [-8.4, seam(z) - 0.6]]) b.box((x0 + x1) / 2, TOP - 0.035, z, x1 - x0, 0.03, 0.16, "#ffffff", "tube");
  yield;
  // ---- 壁。外は明るい板で包む ----
  const side = (x, n, z0, z1) => { long(b, Math.min(x, x + n * 0.1), Math.max(x, x + n * 0.1), LOW, TOP, z0, z1, CREAM); long(town, Math.min(x, x - n * 0.14), Math.max(x, x - n * 0.14), SOLE, 8.9, z0, z1, "#d9dad6"); };
  const face = (z, n, x0, x1) => { if (x1 - x0 < 0.05) return; for (const [a, c] of cells([x0, x1], [0, 1], [])) { block(b, a, c, LOW, TOP, Math.min(z, z + n * 0.1), Math.max(z, z + n * 0.1), CREAM); block(town, a, c, SOLE, 8.9, Math.min(z, z - n * 0.14), Math.max(z, z - n * 0.14), "#d9dad6"); } };
  side(D0, 1, N, F1); side(G, -1, N, F0 + 0.1); face(F0, 1, G, seam(F0)); face(F1, -1, D0, seam(F1));
  { const [a, c] = cx.map((x) => x(N)); face(N, 1, D0, c - WIDE); face(N, 1, c + WIDE, a - WIDE); face(N, 1, a + WIDE, G); } // エスカレーターの口を空けた壁
  // 改札の並ぶ線の、残りの壁
  block(b, GATE1[1] + 0.6, G, LOW, TOP, F0 - 0.15, F0 + 0.15, CREAM); block(b, GX - 0.15, GATE1[0] - 0.3, LOW, TOP, F0 - 0.15, F0 + 0.15, CREAM); block(b, GX - 0.15, GX + 0.15, LOW, TOP, F0 - 1.4, GATE2[0] - 0.6, CREAM); block(b, GX - 0.15, GX + 0.15, LOW, TOP, GATE2[1] + 0.6, F1, CREAM);
  yield;
  // ---- 改札。1つ目は新宿の側、2つ目は奥の、3・4番ホームに近い側 ----
  wickets(b, { along: "z", from: F0 - 0.1, dir: -1, across: GATE1, y: LOW + 0.006, guide: -7.5, lanes: 7, steel: true });
  wickets(b, { along: "x", from: GX - 0.1, dir: -1, across: GATE2, y: LOW + 0.006, lanes: 7, steel: true });
  const OUTER = [[null, "小田急線のりば（中央口改札）", "Odakyu Line　Central Gate", 1.5], ["up", "新宿・小田原方面", "for Shinjuku & Odawara", 1]], INNER = [["up", "生田緑地口　多摩川口", "Ikuta-ryokuchi Exit / Tamagawa Exit", 1.4], ["up", "南武線", "Nambu Line", 0.8]];
  for (const [line, [w0, w1], turn] of [[F0, GATE1, true], [GX, GATE2, false]]) {
    const l0 = line - 1.25, l1 = line - 0.75, m = (w0 + w1) / 2, w = w1 - w0, spot = (l, c) => (turn ? [c, l] : [l, c]), size = (l, c) => (turn ? [c, l] : [l, c]);
    if (turn) block(b, w0 - 0.4, w1 + 0.6, LOW + 2.55, TOP, l0, l1, "#f4f4f1"); else block(b, l0, l1, LOW + 2.55, TOP, w0 - 0.6, w1 + 0.6, "#f4f4f1");
    for (const [parts, l, n, base, ink] of [[OUTER, l1 + 0.07, 1, BLUE, "#ffffff"], [INNER, l0 - 0.07, -1, YELLOW, "#1b1b1b"]]) { const [x, z] = spot(l, m); sign(board(parts, w, 0.72, base, ink), w, 0.72, x, LOW + 3.02, z, turn ? [0, n] : [n, 0]); }
    for (const c of [w0 - 0.15, w1 + 0.35]) { const [x, z] = spot((l0 + l1) / 2, c), [sx, sz] = size(0.5, 0.5); b.box(x, LOW, z, sx, 2.6, sz, TILE); }
    for (let i = 0; i <= 8; i++) { const [x, z] = spot(line - 0.95, w0 + (w * i) / 8), [sx, sz] = size(1.7, 0.12); b.box(x, LOW + 0.004, z, sx, 0.006, sz, i % 3 ? "#6fb4dd" : "#e79ab4"); } // 床の青と桃色の線
  }
  // ---- 改札の外の、小田原の側の壁。窓口・触知図・券売機・特急券と定期券 ----
  { const z = F1 - 0.12, title = (parts, w, x) => { b.box(x, LOW + 2.3, z - 0.04, w + 0.2, 0.6, 0.1, BLUE); hang(board(parts, w, 0.52, BLUE, "#ffffff"), w, 0.52, x, LOW + 2.6, z - 0.1, [0, -1]); };
    block(b, -17.2, -14.2, LOW + 1, LOW + 2.25, z - 0.04, z + 0.02, "#4d6470"); b.box(-15.7, LOW + 0.94, z - 0.2, 3, 0.07, 0.4, STEEL, "brushed"); title([[null, "駅事務室", "Station Office"]], 2.8, -15.7);
    b.box(-13.1, LOW, z - 0.3, 0.9, 0.95, 0.5, STEEL, "brushed"); { const top = LOW + 0.96; b.box(-13.1, top, z - 0.3, 0.84, 0.02, 0.46, "#e9e4d2"); for (let i = 0; i < 5; i++) b.box(-13.4 + i * 0.15, top + 0.02, z - 0.3, 0.03, 0.006, 0.36, ["#1f77c4", "#e0b21c", "#8d9391"][i % 3]); } // 触知図
    ticketing(b, -8.8, z, -1, 4, LOW); title([[null, "きっぷ・チャージ", "Tickets & Charge"]], 4.8, -8.8);
    ticketing(b, -3.6, z, -1, 2, LOW); title([[null, "特急券・定期券", "Limited Express / Commuter Passes"]], 3.2, -3.6);
    hang(chart(BLUE), 2.4, 1.71, 1.2, LOW + 1.62, z - 0.02, [0, -1]);
    ticketing(b, -19.4, z, -1, 1, LOW); title([[null, "チャージ", "Charge"]], 1.8, -19.4); // 改札の中のチャージ機
  }
  shopfront(b, "x", F0 + 1.05, 1, GATE1[1] + 0.8, G - 0.3, { y: LOW, tint: "#f1f2ee", look: 0, light: "#ffffff", high: 2.5 });
  yield;
  // ---- 改札の中 ----
  { const z = F0 - 0.27; ticketing(b, -2.2, z, -1, 2, LOW); b.box(-2.2, LOW + 2.3, z - 0.04, 3, 0.6, 0.1, YELLOW); hang(board([[null, "精算機", "Fare Adjustment"]], 2.8, 0.52), 2.8, 0.52, -2.2, LOW + 2.6, z - 0.1, [0, -1]); }
  for (const k of [0, 1.15]) drinks(b, put, G - 0.52, LOW, 34 + k, "x-", k ? "blue" : "red");
  hang(advert(3.4, 1.7, 200), 3.4, 1.7, D0 + 0.12, LOW + 1.6, 36, [1, 0]); hang(advert(3, 1.6, 340), 3, 1.6, G - 0.12, LOW + 1.6, 44, [-1, 0]); hang(chart(BLUE), 2.4, 1.71, D0 + 0.12, LOW + 1.6, 66, [1, 0]); hang(advert(3, 1.6, 30), 3, 1.6, D0 + 0.12, LOW + 1.6, 71, [1, 0]);
  lockers(b, -4.6, G - 0.3, N + 0.12, 1, "#dfe2de", LOW);
  for (const [x, text, latin] of [[-18.6, "お手洗い（女性）", "Women"], [-14.9, "多機能トイレ", "Accessible"], [-11.2, "お手洗い（男性）", "Men"]]) { b.box(x, LOW, N + 0.13, 1.5, 2.15, 0.06, "#7f878b"); sign(board([[null, text, latin]], 2.6, 0.4, BLUE, "#ffffff"), 2.6, 0.4, x, LOW + 2.5, N + 0.2, [0, 1]); }
  for (const [x, z, hue] of [[-15, 50.4, 28], [-15, 38, 190], [-10.6, 34, 120], [-10.4, 66.4, 60], [-3.2, 66.4, 220]]) { b.box(x, LOW, z, 1, TOP - LOW, 1, TILE); for (let y = LOW + 0.3; y < TOP; y += 0.3) b.box(x, y, z, 1.008, 0.012, 1.008, "#d3c5a6"); for (const s of [-1, 1]) { b.box(x + s * 0.505, LOW + 0.75, z, 0.02, 1.4, 0.86, DARK); hang(advert(0.8, 1.32, hue + s * 40), 0.8, 1.32, x + s * 0.525, LOW + 1.45, z, [s, 0]); } } // タイルの角柱
  // 誘導ブロック。デッキから新宿の側の改札を通り、階段とエスカレーターの前へ
  const line = 62.7, lane = -7.5, turnAt = 44.6, ends = cx.map((x) => x(turnAt));
  guideX(line, lane + 0.15, G, LOW); guideX(line, G, 2.3, LOW); dots(lane - 0.15, lane + 0.15, line - 0.15, line + 0.15, LOW); guideZ(lane, F0 + 0.3, line - 0.15, LOW); guideZ(lane, turnAt + 0.15, F0 - 2.2, LOW); dots(lane - 0.15, lane + 0.15, turnAt - 0.15, turnAt + 0.15, LOW);
  guideX(turnAt, ends[1] + 0.15, lane - 0.15, LOW); guideX(turnAt, lane + 0.15, ends[0] - 0.15, LOW);
  for (const [i, x] of ends.entries()) { dots(x - 0.15, x + 0.15, turnAt - 0.15, turnAt + 0.15, LOW); guideZ(x, turnAt + 0.15, FOOT - 0.6, LOW); const way = x + (i ? 1.7 : -1.7); guideX(turnAt - 0.9, Math.min(x, way), Math.max(x, way), LOW); guideZ(way, 32.4, turnAt - 1.05, LOW); guideX(32.25, Math.min(x, way), Math.max(x, way), LOW); guideZ(x, N + 0.6, 32.1, LOW); } // エレベーターの横を回る
  { // 天井から下げた案内
    const both = [["1・2", "小田原・片瀬江ノ島方面", "for Odawara & Katase-Enoshima"], ["3・4", "新宿・渋谷・我孫子方面", "for Shinjuku, Shibuya & Abiko"]];
    for (const [i, [number, to, latin]] of both.entries()) { sign(board([["up", `${number}　${to}`, latin]], 3.2, 0.48, BLUE, "#ffffff"), 3.2, 0.48, cx[i](FOOT), LOW + 2.86, FOOT - 0.2, [0, -1]); sign(board([["up", `${number}　${to}`, latin]], 3.2, 0.48, BLUE, "#ffffff"), 3.2, 0.48, cx[i](N), LOW + 2.86, N + 0.2, [0, 1]); }
    sign(board([["left", "3・4　新宿方面", "for Shinjuku", 1], ["right", "1・2　小田原方面", "for Odawara", 1]], 5.4, 0.5, BLUE, "#ffffff"), 5.4, 0.5, -12.6, LOW + 2.95, 49, [0, 1]);
  }
  for (const [i, x] of cx.entries()) for (const s of [-1, 1]) { const m = x(N) + s * (WIDE + 0.75); hang(clouds(1.3, 2.2, i * 3 + s + 2), 1.3, 2.2, m, LOW + 1.25, N + 0.115, [0, 1]); } // 雲の絵
  yield;

  yield* street();

  // ---- 2つのホームへの階段（小田原の側へ上がる）と、2本のエスカレーター（新宿の側へ上がる） ----
  const WORDS = [["1・2", "小田原・片瀬江ノ島方面"], ["3・4", "新宿・渋谷・我孫子方面"]];
  for (const i of [0, 1]) {
    for (const [k, [foot, head]] of ODAKYU_FLIGHTS.entries()) {
      const x = (z) => center(i, z), dir = Math.sign(head - foot), y1 = deck(head), rail = deck(foot) + 1.05;
      const { at, high } = climb(b, { x, foot, head, low: () => LOW, y1, half: HALF, mix: k ? "pair" : "steps", wall: SKY });
      if (!k) { // 広間の中に下りる所。階段の下の、頭がつかえる所をふさぐ
        const t = 2.95 / (y1 - LOW), z = at(t), h = high(t) - 0.55;
        for (const u of [-1, 1]) { const o = u * (HALF + 0.06); incline(b, at(0.05), [x(foot) + o - 0.06, x(foot) + o + 0.06], [LOW, high(0.05) - 0.55], z, [x(z) + o - 0.06, x(z) + o + 0.06], [LOW, h], SKY); }
        block(b, x(z) - WIDE, x(z) + WIDE, LOW, h, Math.min(z, z - dir * 0.1), Math.max(z, z - dir * 0.1), SKY); hang(clouds(2.6, 1.9, i + 3), 2.6, 1.9, x(z), LOW + 1.1, z + dir * 0.015, [0, dir]);
      }
      // 口から上の、水色の壁。ホームの上では、腰の高さのタイルの壁になる
      for (const u of [-1, 1]) for (let n = 0; n < 5; n++) { const [p, q] = [at(n / 5), at((n + 1) / 5)], o = u * (HALF + 0.07); incline(b, p, [x(p) + o - 0.06, x(p) + o + 0.06], [high(n / 5) + 1.05, rail], q, [x(q) + o - 0.06, x(q) + o + 0.06], [Math.min(rail - 0.02, high((n + 1) / 5) + 1.05), rail], SKY); incline(b, p, [x(p) + o - 0.09, x(p) + o + 0.09], [rail, rail + 0.05], q, [x(q) + o - 0.09, x(q) + o + 0.09], [rail, rail + 0.05], RAIL, "brushed"); }
      block(b, x(foot) - HALF - 0.13, x(foot) + HALF + 0.13, TOP, rail, Math.min(foot, foot - dir * 0.13), Math.max(foot, foot - dir * 0.13), SKY);
      for (const u of [-1, 1]) for (let z = Math.min(foot, head) + 0.3; z < Math.max(foot, head); z += 0.3) town.box(x(z) + u * (HALF + 0.133), deck(z), z, 0.006, 1.02, 0.012, "#7fb7cb"); // タイルの目地
      for (const h of [0.3, 0.6, 0.9]) for (const u of [-1, 1]) for (let n = 0; n < 5; n++) { const [p, q] = [at(n / 5), at((n + 1) / 5)], o = u * (HALF + 0.133), y = deck(foot) + h; incline(town, p, [x(p) + o - 0.003, x(p) + o + 0.003], [y, y + 0.012], q, [x(q) + o - 0.003, x(q) + o + 0.003], [y, y + 0.012], "#7fb7cb"); }
      // 上の口。青い案内と、床の点状ブロック
      const lid = deck(head) + 2.5, wide = HALF * 2 + 0.24, gate = head - dir * 0.25;
      for (const u of [-1, 1]) town.box(x(gate) + u * (HALF + 0.07), deck(head), gate, 0.12, 3, 0.12, STEEL);
      town.box(x(gate), lid, gate, wide, 0.5, 0.12, DARK);
      hang(board([["down", "中央口・南武線", "Central Gate / Nambu Line"]], 2.9, 0.42, BLUE, "#ffffff"), 2.9, 0.42, x(gate), lid + 0.25, gate + dir * 0.07, [0, dir]);
      hang(board([[null, `${WORDS[i][0]}番ホーム`, WORDS[i][1]]], 2.9, 0.42, BLUE, "#ffffff"), 2.9, 0.42, x(gate), lid + 0.25, gate - dir * 0.07, [0, -dir]);
      dots(x(foot) - HALF, x(foot) + HALF, Math.min(foot - dir * 0.3, foot - dir * 0.6), Math.max(foot - dir * 0.3, foot - dir * 0.6), LOW);
      town.box(x(head), deck(head), head + dir * 0.45, HALF * 2, 0.016, 0.3, "#f0c419");
      yield;
    }
    { // エレベーター。階段とエスカレーターの間にある
      const z = LIFT, x = center(i, z), y = deck(z);
      b.box(x, LOW, z, 1.9, TOP - LOW, 2.3, "#dfe2e0"); town.box(x, TOP, z, 1.9, y + 2.7 - TOP, 2.3, "#dfe2e0");
      for (const [own, h] of [[b, LOW], [town, y]]) { own.box(x, h, z + 1.16, 1.3, 2.25, 0.05, "#59666c"); for (const u of [-0.27, 0.27]) own.box(x + u, h + 0.02, z + 1.19, 0.52, 2.1, 0.04, "#cfd5d8", "brushed"); hang(board([[null, "エレベーター", "Elevator"]], 1.7, 0.3, BLUE, "#ffffff"), 1.7, 0.3, x, h + 2.45, z + 1.17, [0, 1]); }
    }
  }
  // ---- 高架と中央口を支える柱 ----
  for (const x of [-26.4, -18.2, -9, -3.2]) for (let z = 30; z < 78; z += 8) if (!onRoad(x, z) && !(x === -18.2 && z > 64)) town.box(x, GROUND, z, 1, SOLE - GROUND, 1, "#b4b5b0");
  for (let z = 58; z < 78; z += 6) if (!onRoad(1.6, z)) town.box(1.6, GROUND, z, 0.8, SOLE - GROUND, 0.8, "#c6c9c6");
  for (const [x, z, yaw] of [[2, 60, -1.5], [-7.4, 74.6, 0.1], [-9.6, 74.4, 0], [-3.8, 74.8, 0], [-6, 61, -1.4], [-14.4, 71, 1.5], [-20.4, 60, 0.2], [-24.6, 69, 1.4], [-13.4, 42, 3.1], [-17.4, 46.6, -1.4], [-10.2, 38.4, 2.8], [-2.2, 40, 0.1], [-24.4, 31, 3.1], [-3.6, 52, 0.2]]) stand(x, z, yaw);
}
