// 川崎駅の北改札のまわり。改札の手前の天井の低い前室、駅員のいる窓口、改札の外の北口の通路、改札内の西側の店。
// 並びと見た目は駅の中を歩く動画から。細かい寸法は推定。会社の標章は入れない。座標は kawasaki.js と同じ。
import * as THREE from "three";
import { mat, panel, write } from "./shukugawara.js?v=75";
import { FLOOR, block, board, cells, ribbed, shopfront, ticketing } from "./kawasaki.js?v=75";

const GOTHIC = '"BIZ UDPGothic", "Yu Gothic", sans-serif';
const WHITE = "#f1f2f0", NAVY = "#1b2750", STONE = "#b7b3aa", METAL = "#7a766f", STEEL = "#aeb4b7", DARK = "#2a2d31", PAPER = "#f4f5f3";
const HALL = [-18.5, 4.5], FRONT = 80.4, BACK = 86.85, LID = 9.2, GATE = [-18.2, -8.8], DESK = -8.35; // 前室の横の範囲・手前・奥・天井、改札機の範囲、窓口の壁

/** 店の名前を抜いた、細長い看板。 */
const shopName = (text, back, ink, wide, high, font = GOTHIC) => panel(Math.round((150 * wide) / high), 150, (g, w, h) => { g.fillStyle = back; g.fillRect(0, 0, w, h); write(g, text, w / 2, h / 2 + 5, `bold 104px ${font}`, ink, "center", w * 0.9); });
/** 濃い色の細いれんが。目地は明るい。 */
const brick = (wide, high) => panel(Math.round(wide * 150), Math.round(high * 150), (g, w, h) => {
  g.fillStyle = "#8f8a82"; g.fillRect(0, 0, w, h);
  for (let k = 0; k * 12 < h; k++) for (let i = -1; i * 36 < w; i++) { const n = (i * 7 + k * 13) % 5; g.fillStyle = ["#393330", "#423b37", "#342f2d", "#3d3632", "#463e39"][(n + 5) % 5]; g.fillRect(i * 36 + (k % 2) * 18, k * 12, 34, 10); }
});
/** 光る広告。文字は書かない。 */
const advert = (hue) => panel(640, 400, (g, w, h) => {
  const sky = g.createLinearGradient(0, 0, w, h); sky.addColorStop(0, `hsl(${hue} 55% 82%)`); sky.addColorStop(1, `hsl(${hue + 30} 60% 52%)`); g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = "rgba(255,255,255,.35)"; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(w * ((i * 0.27) % 1), h * (0.35 + (i % 3) * 0.2), h * (0.14 + (i % 3) * 0.07), 0, 7); g.fill(); }
  g.fillStyle = "rgba(255,255,255,.9)"; g.fillRect(36, h - 92, w * 0.5, 22); g.fillRect(36, h - 56, w * 0.32, 14);
});
/** 時刻表の画面が付いた、白い板の台。 */
const timetable = () => panel(900, 640, (g, w, h) => {
  g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
  g.fillStyle = "#17191b"; g.beginPath(); g.arc(150, 62, 34, 0, 7); g.fill(); write(g, "i", 150, 66, "bold 56px Georgia, serif", "#fff");
  write(g, "川崎駅　デジタル時刻表", 200, 50, `bold 46px ${GOTHIC}`, "#17191b", "left", 640); write(g, "Digital Timetable", 200, 96, "bold 28px Arial, sans-serif", "#17191b", "left");
  g.fillStyle = "#101318"; g.fillRect(50, 130, w - 100, h - 170); g.fillStyle = "#dfe8f2"; g.fillRect(62, 142, w - 124, h - 194); g.fillStyle = "#e08a1e"; g.fillRect(62, 142, w - 124, 34);
  for (let i = 0; i < 15; i++) { g.fillStyle = i % 2 ? "#cfdbe8" : "#eef3f8"; g.fillRect(70, 186 + i * 25, w - 250, 23); g.fillStyle = "#3b4b5d"; for (let k = 0; k < 9; k++) if ((i * 5 + k * 3) % 7) g.fillRect(84 + k * 62, 194 + i * 25, 24, 7); }
  g.fillStyle = "#2f8f5a"; for (let i = 0; i < 4; i++) g.fillRect(w - 168, 190 + i * 92, 92, 74);
});

/** 改札の中の、前室・窓口・店。 */
export function* northHall(b, hang, stand) {
  const [x0, x1] = HALL;
  // ---- 床の、長さのそろわない明るい帯と暗い帯 ----
  for (const [x, w, tint, from, on, off] of [[-16.9, 0.34, "#d9d8d2", 5, 9.5, 3.4], [-15.3, 0.3, "#4c4e51", 9, 12, 2.6], [-12.4, 0.3, "#54565a", 4.4, 8.6, 4], [-10.9, 0.34, "#d9d8d2", 12, 10.4, 5], [-9.3, 0.3, "#4c4e51", 6, 13, 3.2], [2.5, 0.34, "#d9d8d2", 8, 7, 4.4], [-1.9, 0.3, "#54565a", 54, 9, 3]])
    for (let z = from; z < 79; z += on + off) for (let p = z; p < Math.min(z + on, 79.6) - 0.1; p += 4) mat(b, x, x + w, p, Math.min(p + 4, z + on, 79.6), FLOOR + 0.0095, "pavers", 2.4, tint);

  // ---- 前室。天井は、金属の板 ----
  for (const [a, c, p, q] of cells([x0, x1], [FRONT, BACK], [])) block(b, a, c, LID, LID + 0.1, p, q, METAL, "brushed");
  for (let x = x0 + 1.5; x < x1; x += 1.5) block(b, x - 0.008, x + 0.008, LID - 0.004, LID, FRONT, BACK, "#4d4a46");
  for (let x = x0; x < x1 - 0.1; x += 23 / 4) block(b, x, x + 23 / 4, LID, 10.9, FRONT - 0.2, FRONT, "#f3f4f2");
  block(b, x0, x1, 10.9, 10.98, FRONT - 0.2, BACK, "#eceeec");
  for (const z of [81.4, 82.9]) for (let x = x0 + 1.4; x < x1; x += 2.6) b.box(x, LID - 0.03, z, 0.26, 0.035, 0.26, "#ffffff", "tube");
  for (let i = 0; i < 5; i++) b.box(-17.3 + i * 1.95, LID - 0.035, 84.7, 1.88, 0.05, 2.2, "#fbfaf4", "glow"); // 改札機の上の、四角い光る天井
  // 前室の口を横切る、長い黄色の案内。通路の側へ向く裏は、白い番線の案内
  const y = LID - 0.36, z = FRONT - 0.34, W = 7.5;
  b.box(-7, y - 0.31, z, W * 3 + 0.1, 0.62, 0.14, DARK);
  for (const x of [-17, -10.8, -3.2, 3]) b.box(x, y + 0.3, z, 0.05, 1.2, 0.05, "#54595b");
  for (const [x, parts] of [[0.5, [["left", "北口西", "North Exit (West)"], [null, "ラゾーナ川崎プラザ", "LAZONA Kawasaki Plaza", 1.1]]], [-7, [["up", "北改札", "North Gate"], [null, "アトレ川崎", "atré Kawasaki", 0.8]]], [-14.5, [[null, "京急川崎駅・川崎大師", "Keikyū Kawasaki Sta.", 1.2], ["right", "北口東", "North Exit (East)"]]]]) hang(board(parts, W, 0.56), W, 0.56, x, y, z - 0.078, [0, -1]);
  yield;

  // ---- 窓口。白い壁の部屋で、改札機の脇に窓がある ----
  const [d0, d1] = [FRONT + 0.4, 86.8], [w0, w1] = [82.1, 85.6], side = (p, q, y0, y1, tint = WHITE) => block(b, DESK - 0.1, DESK + 0.1, y0, y1, p, q, tint);
  side(d0, w0, FLOOR, LID); side(w1, d1, FLOOR, LID); side(w0, w1, FLOOR, FLOOR + 1.05); side(w0, w1, FLOOR + 2.2, LID);
  block(b, DESK - 0.12, DESK + 0.12, FLOOR, FLOOR + 0.14, d0, d1, "#4a4d50");
  block(b, DESK - 0.22, DESK + 0.14, FLOOR + 1.05, FLOOR + 1.09, w0, w1, STEEL, "brushed");
  b.box(DESK, FLOOR + 1.09, (w0 + w1) / 2, 0.02, 1.11, w1 - w0, "#ffffff", "pane");
  for (let i = 0; i <= 4; i++) b.box(DESK, FLOOR + 1.05, w0 + ((w1 - w0) * i) / 4, 0.12, 1.15, 0.05, "#5d6366");
  for (const h of [1.05, 2.18]) b.box(DESK, FLOOR + h, (w0 + w1) / 2, 0.12, 0.05, w1 - w0, "#5d6366");
  block(b, DESK, x1, FLOOR, LID, d0, d0 + 0.2, WHITE);
  block(b, DESK - 0.12, x1, FLOOR, FLOOR + 0.14, d0 - 0.02, d0, "#4a4d50");
  block(b, DESK + 0.6, DESK + 1.4, FLOOR, FLOOR + 0.98, w0 - 0.4, w1 + 0.4, "#8a6f56"); // 中の机と、棚
  block(b, DESK + 3.6, DESK + 4.1, FLOOR, FLOOR + 2, w0 - 0.6, w1 + 0.5, "#c9cdca");
  b.box(DESK + 2.2, LID - 0.04, 84, 2.4, 0.05, 1.2, "#fbfaf4", "glow");
  stand(DESK + 2, 83.2, -Math.PI / 2); stand(DESK + 2.1, 84.7, -Math.PI / 2 + 0.3);
  hang(board([[null, "ご案内", "Information"]], 2.4, 0.4, DARK, "#ffffff"), 2.4, 0.4, DESK - 0.115, FLOOR + 2.46, 83.9, [-1, 0]);
  for (const [p, hue] of [[81.5, 42], [86.2, 205]]) { b.box(DESK - 0.12, FLOOR + 0.85, p, 0.03, 1.2, 0.86, DARK); hang(advert(hue), 0.78, 1.12, DESK - 0.142, FLOOR + 1.45, p, [-1, 0]); }
  // 精算機
  ticketing(b, -2.4, d0 - 0.02, -1, 2);
  b.box(-2.4, FLOOR + 2.3, d0 - 0.05, 3.2, 0.42, 0.08, PAPER);
  hang(board([[null, "精算機", "Fare Adjustment"]], 3.1, 0.36, PAPER, "#1b1b1b"), 3.1, 0.36, -2.4, FLOOR + 2.51, d0 - 0.1, [0, -1]);
  for (const x of [-7.2, -6.2]) { b.box(x, FLOOR, d0 - 0.2, 0.8, 1.35, 0.34, NAVY); for (const h of [0.5, 0.92]) for (const u of [-0.2, 0.2]) b.box(x + u, FLOOR + h, d0 - 0.385, 0.3, 0.36, 0.03, u > 0 === h > 0.6 ? "#e9d9a8" : "#a9c7de"); } // 冊子の棚
  yield;

  // ---- 改札内の西側。成城石井と NewDays が並び、上は縦に溝のある板 ----
  const S = 3.6;
  for (const [p, q, tint, name, ink, font] of [[62.6, 71.4, "#7b1a3a", "成城石井", "#ffffff", GOTHIC], [72.7, 79.6, "#1d7a3a", "NewDays", "#ffffff", "Arial, sans-serif"]]) {
    shopfront(b, "z", S, -1, p, q, { tint, look: 0, light: "#ffffff" });
    for (let h = 0; h < 3; h++) b.box(S - 0.08, FLOOR + 2.78 + h * 0.1, (p + q) / 2, 0.03, 0.03, q - p, tint === "#7b1a3a" ? "#a8385a" : "#43a863");
    hang(shopName(name, tint, ink, 2.6, 0.32, font), 2.6, 0.32, S - 0.11, FLOOR + 2.88, (p + q) / 2, [-1, 0]);
  }
  for (const [p, q] of [[61.6, 62.6], [71.4, 72.7], [79.6, 80.2]]) { block(b, S - 0.12, x1, FLOOR, 9.6, p, q, STONE); for (let h = 0.6; h < 3.1; h += 0.6) block(b, S - 0.125, S - 0.12, FLOOR + h, FLOOR + h + 0.012, p, q, "#8f8b83"); }
  for (const [p, q] of [[62.6, 71.4], [72.7, 79.6]]) { block(b, S, x1, FLOOR + 3.06, FLOOR + 3.12, p, q, "#dfe0dd"); ribbed(b, [S - 0.02, p], [S - 0.02, q], FLOOR + 3.06, 9.6, [-1, 0], "#c3c8c9"); }
  block(b, S - 0.02, x1, 9.55, 9.62, 61.6, 80.2, "#e6e8e6");
  // 冊子の棚と、壁の広告
  for (let i = 0; i < 5; i++) { const m = 27 + i * 1.35; b.box(4.1, FLOOR, m, 0.7, 1.5, 1.24, "#f3f4f1"); for (let h = 0; h < 4; h++) for (let k = 0; k < 4; k++) b.box(3.735, FLOOR + 0.16 + h * 0.33, m - 0.43 + k * 0.29, 0.03, 0.26, 0.23, ["#d9583f", "#3f7fb4", "#e4c14a", "#6aa35a", "#c77fa4"][(i * 3 + h * 2 + k) % 5]); }
  b.box(4.42, FLOOR + 1.7, 29.7, 0.08, 1.5, 6.4, DARK); hang(advert(24), 6.2, 1.36, 4.36, FLOOR + 2.45, 29.7, [-1, 0]);

  // ---- 時刻表の台 ----
  for (const u of [-0.72, 0.72]) b.box(-19.2, FLOOR, 60 + u, 0.16, 1.95, 0.1, "#1f8a4c");
  b.box(-19.2, FLOOR + 0.92, 60, 0.12, 1.02, 1.36, PAPER);
  hang(timetable(), 1.34, 0.96, -19.13, FLOOR + 1.43, 60, [1, 0]);
}

/** 階段の口の黒い柱に付ける、番線の大きな数字。 */
export const platformNumber = ([number, tint, line, to]) => panel(180, 560, (g, w, h) => {
  g.fillStyle = "#24272b"; g.fillRect(0, 0, w, h);
  write(g, number, w / 2, 110, "bold 190px Arial, sans-serif", "#ffffff"); g.fillStyle = tint; g.fillRect(16, 222, w - 32, 22);
  write(g, line, w / 2, 290, `bold 40px ${GOTHIC}`, "#ffffff", "center", w - 20); write(g, to, w / 2, 344, `bold 26px ${GOTHIC}`, "#ffffff", "center", w - 16);
});

/** 東側の駅ナカの、折り上げ天井の光・丸い灯り・店の名前・れんがの腰壁。wells は [距離の範囲, 横位置 x(z), 幅の半分]。 */
export function* ekinaka(b, hang, [e0, e1], [z0, z1], ceil, wells) {
  for (const x of [e0 + 0.35, e1 - 0.5]) for (let z = z0 + 0.4; z < z1 - 0.5; z += 6.9) b.box(x, ceil - 0.1, z + 3.4, 0.5, 0.08, 6.8, "#fff4dc", "glow");
  for (const z of [z0 + 0.5, z1 - 0.5]) for (let x = e0 + 0.4; x < e1 - 0.6; x += 6.6) b.box(x + 3.2, ceil - 0.1, z, 6.4, 0.08, 0.5, "#fff4dc", "glow");
  for (const [x, z] of [[-29, 27], [-29, 34], [-29, 47.2], [-29, 60.5], [-29, 67]]) { // 四つの丸い灯り
    b.tube([x, ceil - 0.55, z], [x, ceil, z], 0.025, "#b08d3c", 8); b.tube([x, ceil - 0.6, z], [x, ceil - 0.5, z], [0.05, 0.09], "#b08d3c", 10);
    for (let i = 0; i < 4; i++) { const a = (i / 2 + 0.25) * Math.PI, [p, q] = [x + Math.cos(a) * 0.3, z + Math.sin(a) * 0.3]; b.tube([x, ceil - 0.56, z], [p, ceil - 0.62, q], 0.018, "#b08d3c", 6); b.box(p, ceil - 0.8, q, 0.2, 0.18, 0.2, "#fff3d8", "glow"); b.tube([p, ceil - 0.64, q], [p, ceil - 0.6, q], [0.1, 0.04], "#b08d3c", 10); }
  }
  yield;
  for (const { span: [p, q], x, half } of wells) for (const u of [-1, 1]) for (let i = 0; i < 4; i++) {
    const [a, c] = [p + ((q - p) * i) / 4, p + ((q - p) * (i + 1)) / 4], [xa, xc] = [a, c].map((z) => x(z) + u * (half + 0.27)), l = Math.hypot(c - a, xc - xa), n = [(c - a) / l, -(xc - xa) / l].map((v) => v * u);
    hang(brick(l, 0.98), l, 0.98, (xa + xc) / 2, FLOOR + 0.55, (a + c) / 2, n);
  }
  for (const [text, x, z, n] of [["DELICA", -29, 37.94, [0, -1]], ["SWEETS", -29, 56.56, [0, 1]], ["SWEETS", -29, 51.44, [0, -1]], ["DELICA", -29, 43.06, [0, 1]]]) hang(shopName(text, "#3a3330", "#ffffff", 2.6, 0.32, "Futura, 'Century Gothic', Arial, sans-serif"), 2.6, 0.32, x, FLOOR + 2.88, z + n[1] * 0.03, n);
}

/** 改札の外の、北口の通路。 */
export function* northPassage(b, hang, stand) {
  // 改札の横のきっぷうりば
  ticketing(b, -4.3, 87.0, 1, 4);
  b.box(-4.3, FLOOR + 2.34, 87.05, 6.6, 0.6, 0.1, "#1f8a4c");
  hang(board([[null, "きっぷうりば", "Tickets"], [null, "指定席券売機", "Reserved Seat Tickets", 1.2]], 6.4, 0.54, "#1f8a4c", "#ffffff"), 6.4, 0.54, -4.3, FLOOR + 2.64, 87.12, [0, 1]);
  for (const [p, q] of [[-19.3, -18.5], [2.6, 3.6]]) block(b, p, q, FLOOR, 10.35, 86.99, 87.35, STONE); // 石の柱
  // 向かいの店。木の色の間口に、暖かい灯り
  const S = 95.95;
  for (const [p, q, tint, look] of [[-33.4, -25.4, "#4a3527", 1], [-24.6, -16.6, "#2f2a27", 1], [-15.8, -7.8, "#4a3527", 0], [-7, 1, "#5a4636", 2]]) shopfront(b, "x", S, -1, p, q, { tint, look, light: "#ffe3b4" });
  for (const x of [-33.8, -25, -16.2, -7.4, 1.4]) block(b, x - 0.4, x + 0.4, FLOOR, 10.35, S - 0.12, 96.9, STONE);
  for (let x = -33.4; x < 0.9; x += 8.6) block(b, x, x + 8.6, FLOOR + 3.06, 10.35, S - 0.04, 96.9, "#ecebe6");
  block(b, -34.2, 1.8, FLOOR, 10.35, 96.84, 96.9, "#55504a");
  // 改札を出た正面の、紺の案内
  const y = FLOOR + 3.46;
  for (const [x, parts] of [[-10.4, [["left", "北口西・ラゾーナ川崎", "North Exit (West) / LAZONA"]]], [-16.8, [["right", "北口東・京浜電鉄線", "North Exit (East)"]]]]) { b.box(x, y - 0.33, S - 0.12, 6.1, 0.66, 0.1, DARK); hang(board(parts, 6, 0.6, NAVY, "#ffffff"), 6, 0.6, x, y, S - 0.19, [0, -1]); }
  /** 通路を横切る案内。 */
  const over = (x, east, west) => { b.box(x, FLOOR + 2.7, 91.6, 0.14, 0.66, 6.1, DARK); for (const z of [89.2, 94]) b.box(x, FLOOR + 3.3, z, 0.05, 0.7, 0.05, "#54595b"); hang(board(east, 6, 0.6, NAVY, "#ffffff"), 6, 0.6, x + 0.078, FLOOR + 3.03, 91.6, [1, 0]); hang(board(west, 6, 0.6, NAVY, "#ffffff"), 6, 0.6, x - 0.078, FLOOR + 3.03, 91.6, [-1, 0]); };
  over(-5.4, [["up", "北口東", "North Exit (East)"], ["right", "北改札", "North Gate", 0.8, "#1f8a4c"]], [["up", "北口西", "North Exit (West)"], [null, "ラゾーナ川崎", "LAZONA", 0.8]]);
  over(-36, [["up", "北口東", "North Exit (East)"], [null, "バスのりば", "Buses", 0.8]], [["up", "北口西", "North Exit (West)"], ["left", "北改札", "North Gate", 0.8, "#1f8a4c"]]);
  yield;
  // 線路の上の長い壁。横に並ぶ光る広告と、二段の手すり
  for (let x = -81; x < -21; x += 6) {
    block(b, x, x + 6, FLOOR, FLOOR + 2.5, 87.05, 87.2, "#e9eae8"); block(b, x, x + 6, FLOOR, FLOOR + 0.14, 87.2, 87.23, "#4a4d50");
    b.box(x + 3, FLOOR + 1.18, 87.22, 2.5, 1.2, 0.05, DARK); hang(advert(205 + ((x + 81) / 6 % 3) * 14), 2.4, 1.1, x + 3, FLOOR + 1.78, 87.26, [0, 1]);
    for (const h of [0.62, 0.84]) b.tube([x, FLOOR + h, 87.31], [x + 6, FLOOR + h, 87.31], 0.02, "#cfd4d6", 8);
    for (const u of [0.6, 3, 5.4]) b.box(x + u, FLOOR + 0.6, 87.27, 0.03, 0.26, 0.1, "#cfd4d6");
  }
  // 誘導ブロック。改札から両側の出口へ
  for (let x = -82; x < 6; x += 6) mat(b, x, Math.min(x + 6, 6), 91.45, 91.75, FLOOR + 0.02, "guideX", 0.3);
  mat(b, -13.95, -13.65, 88, 91.45, FLOOR + 0.02, "guideZ", 0.3);
  for (const [x, z, yaw] of [[-11, 89.6, 0.3], [-16.4, 90, 0.1], [-3.2, 89.4, 3], [-22, 93, 1.6], [-30, 90.4, -1.6], [-44, 92.6, 1.5], [-58, 90.6, -1.5], [-70, 93.4, 1.7], [1.6, 92.8, -1.6]]) stand(x, z, yaw);
}
