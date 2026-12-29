// 宿河原駅の駅舎と、駅の周り。改札口の上屋、線路をまたぐ自由通路、駅前の店。
// 座標は x = 線路からの横位置（左が正）、y = 高さ、z = 駅の中心からの距離。形は航空写真と駅正面の写真から、奥行きと高さは推定。
import * as THREE from "three";
import { MATERIALS } from "./scenery.js?v=72";
import { sellers } from "./sellers.js?v=72";
import { wickets } from "./wickets.js?v=72";
import { STEEL, bar, flight, prism, rectangle, signboard, upright } from "./plaza.js?v=72";

const GROUND = -0.6, TOP = 1.1, DECK = 6.4;
const CREAM = "#e9e0c8", BROWN = "#6b4a4a", BRICK = "#80574f", SLATE = "#7f8c97";
const GOTHIC = '"BIZ UDPGothic", "Yu Gothic", sans-serif';

function picture(width, height, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d"), width, height);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}
export const panel = (width, height, draw, options) => new THREE.MeshBasicMaterial({ map: picture(width, height, draw), color: new THREE.Color().setScalar(0.8), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, ...options }); // 遠くでも、裏の板に埋もれない
export const write = (g, text, x, y, font, fill, align = "center", width) => { Object.assign(g, { font, fillStyle: fill, textAlign: align, textBaseline: "middle" }); g.fillText(text, x, y, width); };

// 灰色のタイルに、濃い色のタイルを散らした床。1枚が 2.4 m 角
const tiles = picture(256, 256, (g) => {
  for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) {
    g.fillStyle = (i * 5 + k * 3) % 11 === 0 ? "#6d7073" : ["#b5b5b1", "#adaeab", "#bbbab5"][(i * 7 + k * 5) % 3];
    g.fillRect(i * 32, k * 32, 31, 31);
  }
});
tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping;
MATERIALS.pavers = new THREE.MeshStandardMaterial({ map: tiles, vertexColors: true, roughness: 0.75 });

/** 下の4点と上の4点（同じ順）で囲んだ立体。斜めの屋根や筋かいに使う。 */
function block(b, low, high, tint, kind = "plain") {
  const all = [...low, ...high], center = [0, 1, 2].map((k) => all.reduce((n, p) => n + p[k], 0) / 8);
  const faces = [low, high, ...low.map((p, i) => [p, low[(i + 1) % 4], high[(i + 1) % 4], high[i]])];
  for (const [p, q, r, s] of faces) {
    const n = new THREE.Vector3(...q).sub(new THREE.Vector3(...p)).cross(new THREE.Vector3(...r).sub(new THREE.Vector3(...p))).normalize();
    const out = n.x * (p[0] - center[0]) + n.y * (p[1] - center[1]) + n.z * (p[2] - center[2]) > 0;
    if (!out) n.negate();
    b.face(kind, out ? [p, q, r, p, r, s] : [p, r, q, p, s, r], n.toArray(), null, tint);
  }
}
/** p から q へ傾いて伸びる、幅 w・厚さ h の板。下面の高さは p で y0、q で y1。 */
function ramp(b, p, q, w, y0, y1, h, tint, shift = 0, kind = "plain") {
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]), u = (q[1] - p[1]) / l, v = -(q[0] - p[0]) / l;
  const at = (y) => [[p, w / 2, y0], [q, w / 2, y1], [q, -w / 2, y1], [p, -w / 2, y0]].map(([c, s, base]) => [c[0] + u * (s + shift), base + y, c[1] + v * (s + shift)]);
  block(b, at(0), at(h), tint, kind);
}
/** 床に敷く四角。絵1枚が size m。点字ブロック（0.3 m 角）は、敷く範囲の角から並べる。 */
export function mat(b, x0, x1, z0, z1, y, kind, size, tint = "#ffffff") {
  const p = [[x0, z0], [x0, z1], [x1, z1], [x1, z0]], order = [0, 1, 2, 0, 2, 3];
  b.face(kind, order.map((i) => [p[i][0], y, p[i][1]]), [0, 1, 0], order.map((i) => (size === 0.3 ? [(p[i][0] - x0) / size, (p[i][1] - z0) / size] : [p[i][0] / size, p[i][1] / size])), tint);
}

// ---------- 絵 ----------
/** 切妻の形の駅名看板。白地に駅名、両脇は桜。 */
const nameBoard = () => panel(1360, 440, (g, w, h) => {
  g.beginPath(); g.moveTo(0, h); g.lineTo(0, 190); g.lineTo(w / 2, 0); g.lineTo(w, 190); g.lineTo(w, h); g.closePath(); g.clip();
  g.fillStyle = "#fbfbf8"; g.fillRect(0, 0, w, h);
  for (const side of [0, 1]) {
    const x = side ? w : 0, fade = g.createLinearGradient(x, 0, side ? w - 330 : 330, 0);
    for (const [t, c] of [[0, "#b9d36a"], [0.45, "#e6dfa4"], [0.75, "#f6c3d0"], [1, "rgba(251,251,248,0)"]]) fade.addColorStop(t, c);
    g.fillStyle = fade; g.fillRect(side ? w - 330 : 0, 0, 330, h);
    for (let i = 0; i < 17; i++) { // 桜の花
      const d = (i * 71) % 300, cx = side ? w - d : d, cy = 120 + ((i * 97) % 310), r = 13 + ((i * 5) % 12);
      g.fillStyle = i % 3 ? "#f29ab4" : "#fff0f4";
      for (let k = 0; k < 5; k++) { const a = i + (k * Math.PI * 2) / 5; g.beginPath(); g.ellipse(cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62, r * 0.55, r * 0.36, a, 0, 7); g.fill(); }
      g.fillStyle = "#d9567d"; g.beginPath(); g.arc(cx, cy, r * 0.2, 0, 7); g.fill();
    }
  }
  write(g, "宿河原駅", w / 2, 252, `bold 104px ${GOTHIC}`, "#1f2524");
  write(g, "Shukugawara Station", w / 2, 344, "bold 42px Arial, sans-serif", "#1f2524");
}, { transparent: true, alphaTest: 0.5 });
const STOPS = ["川崎", "尻手", "矢向", "鹿島田", "平間", "向河原", "武蔵小杉", "武蔵中原", "武蔵新城", "武蔵溝ノ口", "津田山", "久地", "宿河原", "登戸", "中野島", "稲田堤", "矢野口", "稲城長沼", "南多摩", "府中本町", "分倍河原", "西府", "谷保", "矢川", "西国立", "立川"];
/** 券売機の上の路線図。 */
export const routeMap = (station) => panel(1400, 300, (g, w, h) => {
  g.fillStyle = "#f7f8f5"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#2f8a57"; g.fillRect(0, 0, w, 44);
  write(g, "きっぷ運賃表　南武線", w / 2, 23, `bold 30px ${GOTHIC}`, "#fff");
  g.fillStyle = "#e0b21c"; g.fillRect(40, 104, w - 80, 12);
  STOPS.forEach((name, i) => {
    const x = 56 + (i * (w - 112)) / 25, here = name === station;
    g.fillStyle = here ? "#d0342c" : "#fff"; g.strokeStyle = "#444"; g.lineWidth = 3;
    g.beginPath(); g.arc(x, 110, here ? 14 : 10, 0, 7); g.fill(); g.stroke();
    [...name].forEach((c, k) => write(g, c, x, 146 + k * 25, `bold 23px ${GOTHIC}`, here ? "#d0342c" : "#222"));
  });
});
/** 小田原線の駅の券売機。JR の駅のものは sellers.js。 */
export const machine = () => panel(256, 384, (g, w, h) => {
  g.fillStyle = "#c9cdcb"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#26333b"; g.fillRect(28, 40, 150, 120);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 3 ? "#9ed0e6" : "#f3d36b"; g.fillRect(36 + x * 35, 48 + y * 27, 29, 21); }
  g.fillStyle = "#3b4246"; g.fillRect(194, 46, 40, 20); g.fillRect(194, 88, 40, 12); g.fillRect(194, 120, 40, 34);
  g.fillStyle = "#1c2225"; g.fillRect(36, 190, 184, 50);
  g.fillStyle = "#e9ecea"; g.fillRect(60, 206, 120, 16);
  g.fillStyle = "#aab0ae"; g.fillRect(0, 280, w, 8);
});
/** 駅の周りの地図。 */
const areaMap = () => panel(640, 460, (g, w, h) => {
  g.fillStyle = "#2f8a57"; g.fillRect(0, 0, w, h);
  write(g, "宿河原駅周辺案内図", w / 2, 36, `bold 42px ${GOTHIC}`, "#fff");
  g.fillStyle = "#f4f1e4"; g.fillRect(20, 70, w - 40, h - 90);
  g.fillStyle = "#cfe3bd"; for (const r of [[60, 100, 110, 60], [450, 330, 130, 80]]) g.fillRect(...r);
  g.strokeStyle = "#fff"; g.lineWidth = 16;
  for (const p of [[20, 330, 620, 270], [200, 70, 260, 440], [430, 70, 400, 440], [20, 180, 620, 130]]) { g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[2], p[3]); g.stroke(); }
  g.strokeStyle = "#8ec7e0"; g.lineWidth = 12; g.beginPath(); g.moveTo(20, 400); g.quadraticCurveTo(320, 350, 620, 410); g.stroke();
  g.strokeStyle = "#444"; g.lineWidth = 8; g.beginPath(); g.moveTo(20, 235); g.lineTo(620, 215); g.stroke();
  g.fillStyle = "#d0342c"; g.fillRect(280, 206, 90, 40);
  write(g, "宿河原駅", 325, 227, `bold 20px ${GOTHIC}`, "#fff");
});
const clock = () => panel(256, 256, (g) => {
  g.fillStyle = "#e8822a"; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
  g.fillStyle = "#fdfdfa"; g.beginPath(); g.arc(128, 128, 104, 0, 7); g.fill();
  g.strokeStyle = "#222"; g.lineCap = "round";
  const hand = (a, from, to, width) => { g.lineWidth = width; g.beginPath(); g.moveTo(128 + Math.sin(a) * from, 128 - Math.cos(a) * from); g.lineTo(128 + Math.sin(a) * to, 128 - Math.cos(a) * to); g.stroke(); };
  for (let i = 0; i < 12; i++) hand((i * Math.PI) / 6, 86, 96, i % 3 ? 4 : 9);
  hand((10.15 * Math.PI) / 6, 0, 52, 12); hand((9 * Math.PI) / 30, 0, 80, 7);
}, { transparent: true, alphaTest: 0.5 });
/** 駅の周りを b に積む。sign(材質, 幅, 高さ, x, y, z, 表の向き [x, z]) で看板を付ける。区切りごとに yield して数フレームに分ける。 */
export function* shukugawara(b, sign, plate, onRoad) {
  const FRONT = -25, BACK = -9.15, Z0 = 1.6, ZM = 10.8, Z1 = 18.5, CEIL = 3.1, ROOF = 3.95, FLOOR = GROUND + 0.1;

  // ---- 駅舎：床・壁・陸屋根 ----
  b.box((FRONT + BACK) / 2, GROUND - 0.6, (Z0 + Z1) / 2, BACK - FRONT, 0.69, Z1 - Z0, "#a9a9a4");
  mat(b, FRONT, -12.4, Z0, Z1, FLOOR, "pavers", 2.4);
  for (const z of [Z0 + 0.1, Z1 - 0.1]) b.box((FRONT + BACK) / 2, GROUND, z, BACK - FRONT, CEIL - GROUND, 0.2, CREAM);
  b.box(BACK, GROUND, (Z0 + 3.2) / 2, 0.16, CEIL - GROUND, 3.2 - Z0, CREAM);
  b.box(BACK, GROUND, (9.7 + Z1) / 2, 0.16, CEIL - GROUND, Z1 - 9.7, CREAM);
  b.box((FRONT + BACK) / 2 - 0.45, CEIL, (Z0 + Z1) / 2, BACK - FRONT + 0.9, ROOF - CEIL, Z1 - Z0 + 0.3, BROWN); // 茶色の幕板
  b.box((FRONT + BACK) / 2 - 0.45, ROOF, (Z0 + Z1) / 2, BACK - FRONT + 0.6, 0.06, Z1 - Z0, "#cdd3d1");
  b.box((FRONT + BACK) / 2, CEIL - 0.03, (Z0 + Z1) / 2, BACK - FRONT - 0.3, 0.03, Z1 - Z0 - 0.4, "#f3f1ea"); // 天井
  for (const x of [-23, -19.5, -16, -12.6]) for (const z of [4, 8.6]) b.box(x, CEIL - 0.1, z, 0.16, 0.07, 2.4, "#ffffff", "tube");
  for (const z of [13, 16.4]) b.box(-23, CEIL - 0.1, z, 0.16, 0.07, 2, "#ffffff", "tube");
  // 柱と、下に青灰の帯がある台座
  for (const z of [Z0 + 0.35, ZM, Z1 - 0.35]) {
    b.box(FRONT, GROUND, z, 0.62, 3.75, 0.62, CREAM);
    b.box(FRONT, GROUND, z, 0.84, 1, 0.84, "#ded4ba");
    b.box(FRONT, GROUND, z, 0.88, 0.34, 0.88, SLATE);
  }
  // 幕板の下の白いトラス
  const white = "#f4f5f2", x = FRONT - 0.05;
  for (const y of [CEIL - 0.08, CEIL - 0.6]) b.box(x, y, (Z0 + Z1) / 2, 0.08, 0.08, Z1 - Z0 - 0.6, white);
  for (let z = Z0 + 0.4, up = true; z < Z1 - 0.9; z += 0.62, up = !up) {
    const [p, q] = up ? [CEIL - 0.56, CEIL - 0.06] : [CEIL - 0.06, CEIL - 0.56], e = z + 0.62;
    const at = (t) => [[x - 0.025, p + t, z], [x + 0.025, p + t, z], [x + 0.025, q + t, e], [x - 0.025, q + t, e]];
    block(b, at(-0.03), at(0.03), white);
  }
  // 切妻形の駅名看板と、その裏板
  const mid = 6.3, W = 8.4, H = 2.72, low = 2.75;
  sign(nameBoard(), W, H, FRONT - 1.02, low + H / 2, mid, [-1, 0]);
  const gable = (d) => [[low, -W / 2], [low, W / 2], [low + H * 0.565, W / 2], [low + H, 0], [low + H * 0.565, -W / 2]].map(([y, z]) => [d, y, mid + z]);
  const back = gable(FRONT - 0.85), face = gable(FRONT - 1);
  for (const [i, j, k] of [[0, 1, 2], [0, 2, 3], [0, 3, 4]]) b.face("plain", [back[i], back[k], back[j]], [1, 0, 0], null, "#a5a9a6");
  back.forEach((p, i) => { const j = (i + 1) % 5, n = [[0, -1, 0], [0, 0, 1], [0, 0.96, 0.27], [0, 0.96, -0.27], [0, 0, -1]][i]; b.face("plain", [p, back[j], face[j], p, face[j], face[i]], n, null, "#e6e8e4"); });
  for (const z of [mid - 3, mid + 3]) b.box(FRONT - 0.5, ROOF - 0.2, z, 0.9, 0.12, 0.12, "#8d9391");
  yield;

  // ---- 改札口 ----
  wickets(b, { along: "x", from: -17.8, dir: 1, across: [1.8, 10.65], y: FLOOR, guide: 5.5, lanes: 4 });
  sign(plate("改札口　Ticket gates", { back: "#f4f5f3", ink: "#26302c", size: 46 }), 3.6, 0.5, -17.6, CEIL - 0.45, 6.3, [-1, 0]);
  for (const z of [4.7, 7.9]) b.box(-17.57, CEIL - 0.25, z, 0.05, 0.25, 0.05, "#54595b");
  sign(clock(), 0.62, 0.62, -17.6, CEIL - 0.5, 9.2, [-1, 0]);
  b.box(-17.55, CEIL - 0.6, 9.2, 0.06, 0.6, 0.08, "#54595b");
  // ホームへ上がる階段と手すり
  b.box((-12.4 + BACK) / 2, GROUND, 2.4, BACK + 12.4, TOP - GROUND, 1.4, CREAM);
  flight(b, [-12.4, 6.4], [-9.5, 6.4], 6.6, FLOOR, TOP);
  b.box(-9.2, GROUND, 6.4, 0.7, TOP - GROUND, 6.6, "#c9c7c0");
  mat(b, -12.8, -12.5, 3.1, 9.7, FLOOR + 0.015, "tactile", 0.3);
  mat(b, -9.5, -9.2, 3.1, 9.7, TOP + 0.015, "tactile", 0.3);
  // 点字ブロック
  mat(b, -31, -12.8, 5.35, 5.65, FLOOR + 0.012, "guideX", 0.3);
  for (const [x, z] of [[-22.4, 5.35], [-19.4, 5.35], [-22.4, 14.6]]) mat(b, x, x + 0.3, z, z + 0.3, FLOOR + 0.015, "tactile", 0.3); // 曲がる所と、改札の手前
  mat(b, -22.4, -22.1, 5.65, 14.6, FLOOR + 0.012, "guideZ", 0.3);
  // 駅務室と有人の窓口
  b.box((-20.6 + BACK) / 2, GROUND, ZM, BACK + 20.6, CEIL - GROUND, 0.16, CREAM);
  b.box(-16.6, FLOOR + 1, ZM - 0.1, 2.2, 1.2, 0.04, "#5f7a84");
  b.box(-16.6, FLOOR + 0.94, ZM - 0.2, 2.3, 0.06, 0.4, "#d9dddb");
  // 券売機。緑の枠の中に3台
  b.box(-20.6, GROUND, (ZM + Z1) / 2, 0.2, CEIL - GROUND, Z1 - ZM, CREAM);
  b.box(-20.76, FLOOR + 0.55, 14.4, 0.12, 1.75, 5.1, "#2f8a57");
  sellers(b, { x: -20.82, out: -1, y: FLOOR, z: 14.4, count: 3, pitch: 1.65, back: null });
  sign(plate("きっぷ　Tickets", { back: "#2f8a57", size: 60, height: 100 }), 2.2, 0.3, -20.85, FLOOR + 2.4, 14.4, [-1, 0]);
  sign(routeMap("宿河原"), 4.6, 0.72, -20.72, FLOOR + 2.98 - 0.02, 14.4, [-1, 0]);
  // 置き看板・案内図・屋根の上の物
  b.box(-25.8, FLOOR, 11.1, 0.36, 1.25, 0.8, "#2a62a8");
  sign(panel(256, 320, (g, w, h) => { g.fillStyle = "#2a62a8"; g.fillRect(0, 0, w, h); ["北口・自由通路", "エレベーター", "→"].forEach((t, i) => write(g, t, w / 2, 70 + i * 85, `bold ${i < 2 ? 36 : 80}px ${GOTHIC}`, "#fff")); }), 0.72, 0.9, -25.99, FLOOR + 0.74, 11.1, [-1, 0]);
  for (const z of [17.1, 19.1]) b.box(-26.4, GROUND, z, 0.1, 2.5, 0.1, "#2f7a4d");
  b.box(-26.4, 0.35, 18.1, 0.08, 1.5, 2.1, "#2f7a4d");
  sign(areaMap(), 2, 1.44, -26.45, 1.1, 18.1, [-1, 0]);
  for (const z of [11.6, 17.4]) { b.box(FRONT + 0.2, ROOF, z, 0.07, 0.8, 0.07, "#7d8482"); b.box(FRONT, ROOF + 0.75, z, 0.4, 0.34, 0.5, "#4b5254"); }
  b.box(-14, ROOF, 15, 0.06, 3.4, 0.06, "#8d9391"); // アンテナ
  for (let i = 0; i < 6; i++) b.box(-14 + i * 0.28 - 0.7, ROOF + 3.1, 15, 0.03, 0.03, 0.9 - i * 0.08, "#8d9391");
  b.box(-14, ROOF + 3.1, 15, 1.7, 0.04, 0.04, "#8d9391");
  for (const [px, z] of [[-18, 4], [-13, 8]]) b.box(px, ROOF, z, 1.6, 0.9, 1.2, "#c4c9c8");
  yield;

  // ---- 駅前と北口の舗装。edge は道に沿う縁で、縁石を付ける。残りの角は rest ----
  const pave = (edge, rest, size, tint) => {
    prism(b, [...edge, ...rest], GROUND, GROUND + 0.05, tint, { kind: "pavers", size, walls: false, under: false });
    edge.slice(1).forEach((q, i) => bar(b, edge[i], q, 0.18, GROUND, GROUND + 0.1, "#c9cac5", { under: false }));
  };
  pave([[-37.5, 1.2], [-33.2, 14.3], [-30.4, 23], [-30, 25.1], [-28.6, 32.6], [-27.9, 36.4], [-26.7, 38.9]], [[-23.5, 38.9], [-23.5, 33], [-25, 33], [-25, 1.2]], 2.4, "#ffffff");
  pave([], rectangle(-25, -10, 19, 33), 2.4, "#d9d9d4");
  pave([[16.2, 8], [16.7, 11.9], [21.8, 21.3], [24.3, 25], [22.9, 29.3], [20.1, 37.9]], [[14, 37.9], [14, 8]], 1.2, "#c98a7f");
  for (let z = 2; z < 21; z += 2.6) if (!onRoad(-31, z) && Math.abs(z - 5.5) > 1.6) { b.box(-30.6, GROUND, z, 0.14, 0.85, 0.14, "#5c6668"); b.box(-30.6, GROUND + 0.68, z, 0.16, 0.08, 0.16, "#e8e8e2"); }
  yield;

  // ---- 自由通路 ----
  /** 壁とガラスと屋根で囲った渡り廊下。open は壁を付けない所 [[側, 始まり, 終わり]]（0〜1）。 */
  const gallery = (p, q, w, y, roof, wall, open = []) => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(l / 2.4)), u = (q[1] - p[1]) / l, v = -(q[0] - p[0]) / l;
    bar(b, p, q, w, y - 0.35, y, "#8d8782", { side: "#a39c96" });
    bar(b, p, q, w + 0.5, y + 2.75, y + 2.9, roof);
    bar(b, p, q, w * 0.5, y + 2.9, y + 3.02, roof);
    bar(b, p, q, w - 0.3, y + 2.7, y + 2.75, "#e9e7e0"); // 天井と蛍光灯
    for (let i = 0; i < n; i += 2) { const t = (i + 0.5) / n; b.box(p[0] + (q[0] - p[0]) * t, y + 2.63, p[1] + (q[1] - p[1]) * t, u ? 0.14 : 1.5, 0.06, u ? 1.5 : 0.14, "#ffffff", "tube"); }
    for (const s of [1, -1]) for (let i = 0; i <= n; i++) {
      const at = (t) => [p[0] + (q[0] - p[0]) * t + u * s * (w / 2 - 0.05), p[1] + (q[1] - p[1]) * t + v * s * (w / 2 - 0.05)], [c, e] = [at(i / n), at((i + 1) / n)], m = (i + 0.5) / n;
      b.box(c[0], y, c[1], 0.12, 2.75, 0.12, wall);
      if (i === n || open.some(([side, a, z]) => side === s && m > a && m < z)) continue;
      bar(b, c, e, 0.1, y - 0.35, y + 1.05, wall);
      upright(b, c, e, y + 1.05, y + 2.4, [u * s, v * s], "#ffffff", "pane");
      bar(b, c, e, 0.1, y + 2.4, y + 2.75, wall);
    }
  };
  /** 屋根と腰壁の付いた階段。p が下。 */
  const steps = (p, q, w, roof, wall) => {
    flight(b, p, q, w, GROUND, DECK);
    ramp(b, p, q, w + 0.5, GROUND + 2.6, DECK + 2.7, 0.14, roof);
    for (const s of [-1, 1]) {
      ramp(b, p, q, 0.1, GROUND - 0.2, DECK - 0.4, 1.5, wall, s * (w / 2 + 0.06));
      for (let i = 0; i <= 6; i++) {
        const t = i / 6, l = Math.hypot(q[0] - p[0], q[1] - p[1]), y = GROUND + (DECK - GROUND) * t, u = ((q[1] - p[1]) / l) * s * (w / 2 + 0.06), v = (-(q[0] - p[0]) / l) * s * (w / 2 + 0.06);
        b.box(p[0] + (q[0] - p[0]) * t + u, y + 0.8, p[1] + (q[1] - p[1]) * t + v, 0.1, 1.85, 0.1, wall);
      }
    }
    const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    b.box(m[0], GROUND, m[1], 0.6, (DECK - GROUND) / 2 - 0.5, 0.6, "#a9aaa5");
  };
  /** エレベーターの塔。入口は下と、通路の床の高さ。 */
  const lift = (cx, cz, w, d, tint, [nx, nz], [ux, uz]) => {
    b.box(cx, GROUND, cz, w, 10.4, d, tint);
    b.box(cx, GROUND + 10.4, cz, w + 0.4, 0.25, d + 0.4, "#8d9391");
    for (const [ax, az, y] of [[nx, nz, GROUND + 0.05], [ux, uz, DECK]]) {
      const c = [cx + ax * (w / 2 + 0.02), cz + az * (d / 2 + 0.02)];
      b.box(c[0], y, c[1], ax ? 0.06 : 1.5, 2.25, az ? 0.06 : 1.5, "#59666c");
      b.box(c[0] + ax * 0.02, y, c[1] + az * 0.02, ax ? 0.06 : 1.1, 2.1, az ? 0.06 : 1.1, "#a8b4b8");
    }
    for (const s of [-1, 1]) upright(b, [cx - w * 0.28, cz + s * (d / 2 + 0.03)], [cx + w * 0.28, cz + s * (d / 2 + 0.03)], 3, 9, [0, s], "#ffffff", "pane");
  };
  const RED = "#87574f", PALE = "#dcdad2";
  gallery([-12.8, 36], [20.6, 36], 4, DECK, RED, BRICK, [[1, 0.92, 1], [1, 0, 0.07]]);
  for (const px of [-12.3, -7.7, 4.4, 16.6]) for (const z of [34.7, 37.3]) if (!onRoad(px, z)) b.box(px, GROUND, z, 0.5, DECK - 0.35 - GROUND, 0.5, "#a9aaa5");
  for (const px of [-12.3, -7.7, 4.4, 16.6]) b.box(px, DECK - 0.75, 36, 0.5, 0.4, 3.4, "#a9aaa5");
  // 南口：西へ降りる階段と、エレベーターへの廊下
  steps([-25.2, 36.4], [-12.8, 36.4], 2.9, PALE, "#d3cdc2");
  gallery([-23, 32.7], [-10.8, 32.7], 2.2, DECK, RED, BRICK, [[-1, 0.8, 1]]);
  for (const px of [-19.5, -13]) b.box(px, GROUND, 32.7, 0.5, DECK - 0.35 - GROUND, 0.5, "#a9aaa5");
  lift(-25, 32, 4, 3.6, "#e2dfd6", [0, -1], [1, 0]);
  sign(plate("宿河原駅　北口方面 →", { back: "#f4f5f3", ink: "#26302c", size: 44 }), 3, 0.55, -25.6, GROUND + 2.95, 36.4, [-1, 0]);
  // 北口：線路に沿って降りる階段とエレベーター
  steps([19.3, 21], [19.3, 34], 2.5, RED, BRICK);
  gallery([21.9, 29.6], [21.9, 34.1], 2, DECK, RED, BRICK);
  b.box(21.75, DECK - 0.35, 35.2, 2.3, 0.35, 2.4, "#8d8782");
  b.box(21.75, DECK + 2.75, 35.2, 2.5, 0.15, 2.6, RED);
  b.box(22.86, DECK, 35.2, 0.1, 2.75, 2.4, BRICK);
  b.box(21.75, DECK, 36.4, 2.3, 2.75, 0.1, BRICK);
  b.box(21.9, GROUND, 35, 0.5, DECK - 0.35 - GROUND, 0.5, "#a9aaa5");
  lift(22.3, 28.1, 2.6, 2.8, "#e2dfd6", [0, -1], [0, 1]);
  sign(plate("宿河原駅　南口方面 →", { back: "#f4f5f3", ink: "#26302c", size: 44 }), 2.4, 0.46, 19.3, GROUND + 2.9, 20.9, [0, -1]);
  yield;

  // ---- 建物データに無い建物 ----
  const house = (ring, h, wall, roof, kind = "apartment", bay = [3.2, 3]) => {
    const turn = ring.reduce((n, p, i) => { const q = ring[(i + 1) % ring.length]; return n + p[0] * q[1] - q[0] * p[1]; }, 0);
    b.building(turn > 0 ? [...ring].reverse() : ring, h, { wall, roof, kind, bay });
  };
  house([[-11.8, 45.5], [-9.6, 56], [-19, 58.5], [-22.4, 48.5]], 9.4, "#e8e4da", "#dfe2df", "office", [3.4, 3.1]);
  house(rectangle(-20.5, -14.3, 19.4, 29.6), 3.4, "#dedbd0", "#d8dbd8", "house", [3.6, 3.4]);
  for (const [z0, z1, depth, h, wall, roof] of [[60, 73.4, 16.4, 6.6, "#e9e6de", "#d2d6d4"], [74, 83, 17, 6.2, "#efede6", "#6fc3c4"], [83.6, 91, 16.4, 6.8, "#dcd3c6", "#c5c9c8"], [102.4, 109.6, 17, 6.4, "#e4e6e4", "#b9bdbb"]]) house(rectangle(-depth, -9.7, z0, z1), h, wall, roof, "house", [3.4, 3.1]);
  // ---- 店の看板。ロゴは Wikimedia Commons の公有のもの ----
  sign(signboard("johnan.svg", 960, 160, "#f7f7f3"), 4.8, 0.8, -29.55, 3.4, -2.75, [-0.956, 0.294]);
  sign(signboard("kumon.svg", 960, 161, "#8fd0ea", 0.1), 5, 0.84, -20.8, 3, 53.5, [-0.947, 0.322]);
  sign(signboard("lawson.svg", 960, 160, "#ffffff", 0, (g, image) => {
    g.fillStyle = "#0071bc"; g.fillRect(0, 0, 960, 26); g.fillRect(0, 134, 960, 26);
    g.fillStyle = "#e4007f"; g.fillRect(0, 128, 960, 6);
    g.drawImage(image, 217, 37, 526, 80);
  }), 6, 1, -43.75, 2.75, -1.6, [0.954, -0.3]);
  sign(signboard("smbc.svg", 960, 160, "#004831", 0, (g, image) => { // 左に標章、右に白く抜いた行名
    const k = image.naturalHeight / 218, name = Object.assign(document.createElement("canvas"), { width: 1024, height: 160 }), n = name.getContext("2d");
    n.drawImage(image, 0, 139 * k, 512 * k, 79 * k, 0, 0, 1024, 158);
    n.globalCompositeOperation = "source-in"; n.fillStyle = "#ffffff"; n.fillRect(0, 0, 1024, 160);
    g.drawImage(image, 105 * k, 2 * k, 300 * k, 110 * k, 24, 14, 360, 132);
    g.drawImage(name, 400, 40, 520, 81);
  }), 5.4, 0.9, -39.7, 3.4, 9.5, [0.949, -0.316]);
  sign(signboard("familymart.svg", 960, 160, "#ffffff", 0.2), 6.4, 1.07, -37.95, 2.8, 32.2, [0.94, -0.342]);
}