// JR の駅の券売機。長さの単位は m。
// 形・色・部品の割合は、正面から撮った写真で測った値。大きさは、幅を 0.72 と見積もって決めた。会社や IC カードの標章は入れない。
// 正面の絵は写真と同じ並びの1枚で、面ごとに、写真での位置（px）に当たる所を貼る。
import * as THREE from "three";
import { extrude } from "./blocks.js?v=90";
import { MATERIALS } from "./scenery.js?v=90";

const LEFT = 85, RIGHT = 665, TOP = 28, BOTTOM = 1070; // 写真の中の、機械の範囲 (px)
export const WIDTH = 0.72;
const UNIT = WIDTH / (RIGHT - LEFT);
/** 正面の輪郭 [写真の y, 床からの高さ, 壁からの出]。上から、看板・画面・操作盤・投入口。 */
const PROFILE = [[TOP, 1.87, 0.25], [293, 1.55, 0.13], [640, 1.13, 0.2], [745, 1, 0.345], [BOTTOM, 0.6, 0.36]];
const CREAM = "#d6d5c9", GRAY = "#8d8e8c", BLACK = "#1d1e20";
const GOTHIC = '"BIZ UDPGothic", "Yu Gothic", sans-serif', LATIN = 'Arial, "Helvetica Neue", sans-serif';
/** 引っ込んだ所 [x0, y0, x1, y1, 深さ, 中の色]。 */
const HOLES = [[176, 796, 270, 842, 0.05, BLACK], [313, 770, 415, 852, 0.07, BLACK], [471, 767, 648, 838, 0.07, "#8e8163"], [112, 886, 438, 1038, 0.15, GRAY]];

// ---------- 絵 ----------
const SCALE = 1.6;
function draw(g, lit) {
  const fill = (color, x0, y0, x1, y1, r = 0) => { g.fillStyle = color; g.beginPath(); g.roundRect(x0, y0, x1 - x0, y1 - y0, r); g.fill(); };
  const text = (value, x, y, size, color, align = "left", font = GOTHIC, width = 400) => { Object.assign(g, { font: `bold ${size}px ${font}`, fillStyle: color, textAlign: align, textBaseline: "middle" }); g.fillText(value, x, y, width); };
  const dark = (color) => (lit ? "#000" : color); // 光らない所
  g.scale(SCALE, SCALE);
  g.translate(-LEFT, -TOP);
  fill(dark(CREAM), LEFT, TOP, RIGHT, BOTTOM);

  // 看板。左は灰色、右は黒
  fill(dark("#e4e3db"), LEFT, TOP, RIGHT, 293);
  fill(dark("#5b585b"), 97, 38, 262, 291);
  fill(dark("#262425"), 262, 38, 653, 291);
  const ink = lit ? "#77787a" : "#f1f1ef";
  text("定期券・Suica", 280, 82, 47, ink, "left", GOTHIC, 352);
  text("きっぷ・チャージ", 280, 143, 43, ink, "left", GOTHIC, 310);
  fill(lit ? "#8a6f86" : "#e7c4de", 270, 184, 640, 194);
  ["Commuter Pass", "Suica", "Tickets, Charge"].forEach((v, i) => text(v, 288, 217 + i * 29, 23, lit ? "#5a5b5d" : "#d8d8d6", "left", LATIN, 164));
  if (!lit) {
    for (let r = 0; r < 7; r++) for (let c = 0; c < 13; c++) fill("#1e1d1f", 142 + c * 7.6, 224 + r * 8.4, 145.4 + c * 7.6, 227.4 + r * 8.4, 2); // 声の出る穴
    text("防犯カメラ作動中", 456, 206, 9, "#cfcfcd");
    fill("#0f1011", 456, 218, 514, 277);
    const mirror = g.createLinearGradient(0, 219, 0, 277); // 後ろが見える鏡
    for (const [t, c] of [[0, "#d9d8c9"], [0.45, "#8f948d"], [0.55, "#5c6262"], [1, "#a9aaa2"]]) mirror.addColorStop(t, c);
    fill("#e9e8e0", 520, 217, 611, 279, 5); fill(mirror, 524, 221, 607, 275, 4);
  }

  // 画面
  fill(dark("#aeb0a9"), 203, 332, 586, 633, 6);
  fill(dark("#101214"), 210, 337, 579, 627);
  fill("#dfe4e6", 217, 346, 571, 620);
  fill("#eef1f0", 217, 346, 571, 372);
  fill("#d3d9dc", 217, 372, 271, 620);
  fill("#79b04b", 217, 384, 273, 413); text("きっぷ", 222, 399, 13, "#fff");
  text("グリーン券", 221, 444, 10, "#3a4044"); text("購入", 221, 550, 10, "#3a4044"); text("チャージ", 221, 562, 10, "#3a4044"); text("定期券", 221, 581, 10, "#3a4044");
  fill("#f0b72c", 217, 596, 271, 620); text("払いもどし", 220, 608, 10, "#3a3020");
  text("ご希望のボタンを押してください。", 284, 400, 11, "#7e8890");
  fill("#f0bd3c", 507, 395, 555, 420, 2); text("駅名検索", 531, 408, 10, "#5a4210", "center");
  [150, 190, 200, 240, 330, 420, 510, 590, 680, 770, 860, 990, 1170, 1340, 1520, 1690].forEach((v, i) => {
    const x = 283 + (i % 6) * 46, y = 428 + Math.floor(i / 6) * 31.5;
    fill("#23272a", x, y, x + 44, y + 25, 1); text(String(v), x + 22, y + 11, 14, "#fff", "center", LATIN);
  });
  [["東京山手線内", 1980], ["大井町・川崎方面", 2310], ["東神奈川・横浜方面", 2640], ["大船・鎌倉方面", 3080], ["新木場・舞浜方面", 2310], ["赤羽・十条方面", 1980]].forEach(([to, fare], i) => {
    const x = 281 + (i % 3) * 93, y = 523 + Math.floor(i / 3) * 33;
    fill("#23272a", x, y, x + 91, y + 26, 1); text(to, x + 45, y + 9, 9.5, "#fff", "center", GOTHIC, 86); text(String(fare), x + 45, y + 20, 9, "#fff", "center", LATIN);
  });
  fill("#23272a", 517, 589, 562, 614, 1); text("入場券", 539, 597, 9, "#fff", "center"); text("150", 539, 608, 10, "#fff", "center", LATIN);
  // 画面の左の、枚数のボタン
  fill(lit ? "#8a4c18" : "#e9a052", 146, 480, 168, 510, 2); fill(lit ? "#6a2a22" : "#e6b7a8", 142, 536, 167, 566, 2); fill(dark("#c5c6c0"), 139, 594, 162, 624, 2);
  if (!lit) {
    for (const [x, y, c] of [[157, 488, "#fff"], [154, 544, "#c2382c"]]) { fill(c, x - 3, y - 4, x + 3, y + 2, 3); fill(c, x - 4, y + 3, x + 4, y + 14, 1); }
    text("領収書", 150, 609, 7, "#4a4c4d", "center");
  }

  // 操作盤
  fill(dark("#c6c5bb"), 100, 652, 440, 738, 10);
  fill(dark("#cfcec4"), 527, 652, 655, 738, 8);
  if (!lit) {
    text("よびだし", 112, 676, 10, "#333"); text("Call", 112, 687, 8, "#333", "left", LATIN); text("とりけし", 186, 676, 10, "#333"); text("Cancel", 186, 687, 8, "#333", "left", LATIN);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) fill("#b9b8ae", 548 + c * 10, 676 + r * 11, 551 + c * 10, 679 + r * 11, 2); // 点字
  }
  fill(dark("#3b3d3f"), 258, 671, 435, 705, 2);
  text("投入金額", 266, 679, 9, lit ? "#444" : "#e6e6e2"); text("Total Amount", 266, 690, 8, lit ? "#444" : "#d0d0cc", "left", LATIN); text("円", 405, 696, 10, lit ? "#444" : "#e6e6e2");
  fill(dark("#a7a9a6"), 452, 668, 520, 736, 4);
  [1, 2, 3, 4, 5, 6, 7, 8, 9, "＊", 0, "#"].forEach((v, i) => { const x = 467 + (i % 3) * 19, y = 681 + Math.floor(i / 3) * 14; fill(dark("#53585a"), x - 7, y - 5, x + 7, y + 5, 5); if (!lit) text(String(v), x, y, 9, "#fff", "center", LATIN); });

  // 投入口の黄色い灯と、中の札。引っ込んだ所の絵は、その奥の面に貼る
  for (const [x0, x1] of [[164, 271], [311, 414], [471, 580]]) fill("#e6f21c", x0, 749, x1, 760, 3);
  if (!lit) {
    g.strokeStyle = "#b3b2a7"; g.lineWidth = 2;
    for (const r of [[166, 786, 114, 66], [304, 764, 120, 98]]) { g.beginPath(); g.roundRect(...r, 5); g.stroke(); }
    fill("#1b1c1e", 176, 796, 270, 842); fill("#eceae0", 190, 812, 256, 836, 2); text("↑", 223, 818, 12, "#1b1b1b", "center"); text("カード・定期", 223, 829, 10, "#1b1b1b", "center");
    fill("#1b1c1e", 313, 770, 415, 852); fill("#eceae0", 326, 800, 402, 842, 2); text("↑ 紙幣", 364, 815, 15, "#1b1b1b", "center"); text("まとめて挿入できます", 364, 833, 7.5, "#1b1b1b", "center");
    const well = g.createLinearGradient(471, 0, 648, 0); // 硬貨の入口
    for (const [t, c] of [[0, "#7d7053"], [0.3, "#a99a76"], [0.5, "#6e6248"], [1, "#b5a887"]]) well.addColorStop(t, c);
    fill(well, 471, 767, 648, 838); fill("#0c0c0c", 508, 796, 523, 832);
    fill("#e9e8df", 580, 772, 634, 830, 2); text("Coin", 600, 780, 9, "#222", "center", LATIN); text("← ¥", 607, 797, 18, "#222", "center"); text("硬貨はまとめて", 607, 814, 7, "#222", "center"); text("投入できます", 607, 823, 7, "#222", "center");
    for (const x of [222, 364]) { fill("#e4e3da", x - 26, 862, x + 26, 881, 2); text("▽", x, 872, 13, "#333", "center"); }
    // 受け取り口
    fill("#85868a", 112, 886, 438, 1038);
    for (const [x0, x1] of [[196, 286], [306, 428]]) { fill("#dcdcd4", x0 - 8, 902, x1, 910, 2); fill("#0e0f10", x0, 914, x1 - 4, 950, 2); }
    fill("#141517", 116, 916, 162, 966, 6);
    fill("#6c6d70", 298, 962, 432, 1030, 14); fill("#96979a", 190, 966, 284, 1030, 4);
    g.strokeStyle = "#a9a89d"; g.lineWidth = 1.5; g.beginPath(); g.roundRect(540, 892, 103, 124, 6); g.stroke();
    g.beginPath(); g.arc(615, 1035, 10, 0, 7); g.stroke(); fill("#6c6d6b", 613, 1030, 617, 1040);
    fill("#2a2a2b", LEFT, 1047, RIGHT, BOTTOM);
  }
}
const sheet = (lit) => {
  const canvas = document.createElement("canvas");
  canvas.width = (RIGHT - LEFT) * SCALE;
  canvas.height = (BOTTOM - TOP) * SCALE;
  draw(canvas.getContext("2d"), lit);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
};
MATERIALS.seller = new THREE.MeshStandardMaterial({ map: sheet(false), emissiveMap: sheet(true), emissive: "#ffffff", emissiveIntensity: 0.9, vertexColors: true, roughness: 0.45 });

// ---------- 形 ----------
/** 券売機を count 台、壁 x の前に pitch おきに並べる。out は表の向き（x の ＋1 か −1）、y は床、z は並びの中心。back は後ろの板の色で、null なら板を作らない。 */
export function sellers(b, { x, out, y, z, count, pitch = 0.92, back = "#4b4a4f" }) {
  if (back) b.box(x + out * 0.03, y, z, 0.06, 2.15, count * pitch + 0.1, back, "enamel");
  for (let i = 0; i < count; i++) one(b, x, out, y, z + (i - (count - 1) / 2) * pitch);
}
function one(b, x, out, y, z) {
  /** 写真の (px, py) に当たる、正面の上の点。inward は、面から奥へ引っ込める量。 */
  const spot = (px, py, inward = 0) => {
    const i = Math.min(PROFILE.length - 1, Math.max(1, PROFILE.findIndex(([v]) => v >= py))), [v0, h0, d0] = PROFILE[i - 1], [v1, h1, d1] = PROFILE[i], t = (py - v0) / (v1 - v0);
    return [x + out * (d0 + (d1 - d0) * t - inward), y + h0 + (h1 - h0) * t, z - out * (px - (LEFT + RIGHT) / 2) * UNIT];
  };
  const put = (kind, points, hint, uvs, tint) => {
    const [p, q, r] = points, e = q.map((v, k) => v - p[k]), f = r.map((v, k) => v - p[k]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n), s = n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0 ? -1 : 1, order = s < 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
    b.face(kind, order.map((k) => points[k]), n.map((v) => (v * s) / l), uvs && order.map((k) => uvs[k]), tint);
  };
  /** 正面の四角。絵の同じ所を貼る。 */
  const patch = (x0, y0, x1, y1, inward = 0) => {
    const list = [[x0, y1], [x1, y1], [x1, y0], [x0, y0]];
    put("seller", list.map(([px, py]) => spot(px, py, inward)), [out, 0, 0], list.map(([px, py]) => [(px - LEFT) / (RIGHT - LEFT), 1 - (py - TOP) / (BOTTOM - TOP)]), "#ffffff");
  };
  const side = PROFILE.map(([, h, d]) => [x + out * d, y + h]);
  extrude(b, [[x, y + PROFILE[0][1]], ...side, [x, y + PROFILE.at(-1)[1]]], z - WIDTH / 2, z + WIDTH / 2, ["enamel", CREAM], (i) => (i === 0 || i === side.length ? ["enamel", CREAM] : [null]), { turn: true });
  b.box(x + out * 0.15, y, z, 0.3, 0.6, WIDTH - 0.04, "#7b7c7e", "enamel"); // 下の台
  for (let i = 1; i < PROFILE.length - 1; i++) patch(LEFT, PROFILE[i - 1][0], RIGHT, PROFILE[i][0]);
  // 投入口の面。引っ込んだ所を空けて張る
  const cuts = (k, from, to) => [...new Set([from, to, ...HOLES.flatMap((h) => [h[k], h[k + 2]])])].sort((p, q) => p - q), xs = cuts(0, LEFT, RIGHT), ys = cuts(1, 745, BOTTOM);
  for (let j = 1; j < ys.length; j++) for (let i = 1, from = 0; i < xs.length; i++) {
    const open = (k) => HOLES.some(([x0, y0, x1, y1]) => xs[k - 1] >= x0 && xs[k] <= x1 && ys[j - 1] >= y0 && ys[j] <= y1);
    if (open(i)) { from = i; continue; }
    if (i === xs.length - 1 || open(i + 1)) patch(xs[from], ys[j - 1], xs[i], ys[j]);
  }
  for (const [x0, y0, x1, y1, deep, tint] of HOLES) {
    patch(x0, y0, x1, y1, deep);
    const ring = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    [[0, -1, 0], [0, 0, out], [0, 1, 0], [0, 0, -out]].forEach((n, i) => { const [p, q] = [ring[i], ring[(i + 1) % 4]]; put("enamel", [spot(...p), spot(...q), spot(...q, deep), spot(...p, deep)], n, null, tint); });
  }
  // 操作盤から出ているボタン
  const [, h0, d0] = PROFILE[2], [, h1, d1] = PROFILE[3], l = Math.hypot(h0 - h1, d1 - d0), n = [(out * (h0 - h1)) / l, (d1 - d0) / l, 0];
  for (const [px, py, r, high, tint] of [[162, 695, 10, 0.012, "#c9231d"], [221, 694, 10, 0.012, "#c9231d"], [171, 666, 19, 0.006, "#eceae2"]]) {
    const p = spot(px, py), at = (k) => p.map((v, j) => v + n[j] * k), radius = r * UNIT;
    b.tube(at(0), at(high), radius, tint, 14);
    b.tube(at(high), at(high + 0.001), [radius, 0.0005], tint, 14);
  }
  // 受け取り口の縁
  const lip = spot(275, 1038);
  b.box(lip[0] + out * 0.004, lip[1], lip[2], 0.02, 0.03, 326 * UNIT, "#77787b", "enamel");
}
