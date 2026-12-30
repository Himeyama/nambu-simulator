// 登戸駅の橋上駅舎と駅前広場、上をまたぐ小田原線のホームの大屋根。ホームそのものは rides.js の駅として作る。
// 座標は x = 線路からの横位置（左が正）、y = 高さ、z = 駅の中心からの距離。形は航空写真と写真から、高さは見た目からの推定。
import * as THREE from "three";
import { bar, flight, gap, glazing, inside, lerp, prism, rectangle, upright } from "./plaza.js?v=76";
import { odakyuName } from "./marks.js?v=76";
import { CHARTED3, board, lamplit } from "./kawasaki.js?v=76";
import { Charts } from "./roomlight.js?v=76";
import { escalator } from "./escalators.js?v=76";
import { LOW, noboritoDeck, noboritoGates } from "./noborito-inside.js?v=76";

const GROUND = -0.6, FLOOR = 6.4, FACE = -17.6; // FACE は広場に面した壁
const CONCRETE = "#74736f", PANEL = "#dfe2e2", FIN = "#d3d8d8", WHITE = "#e9eceb", BRONZE = "#4b4441";

/** 折れ線（x の昇順）の、x での z。 */
const along = (line, x) => {
  let i = 1;
  while (i < line.length - 1 && line[i][0] < x) i++;
  const [a, b] = [line[i - 1], line[i]];
  return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
};
// 小田原線の線路。駅舎に近いほうから順に。lines.json の線路の位置を、この座標に直したもの
const ODAKYU = [
  [[-101, -80.3], [-72, -69.9], [-43, -62.5], [-13, -58.8], [17, -58.3], [47, -58.6], [77, -59.9], [107, -61.6]],
  [[-104, -89.6], [-74, -82.2], [-44, -78], [-14, -75.3], [15, -73], [45, -71.1], [75, -69.1], [105, -68.9]],
  [[-101, -95.2], [-71, -87.4], [-42, -82.6], [-12, -79.4], [18, -76.8], [48, -74.5], [78, -73.7], [108, -72.5]],
  [[-126, -111.1], [-96, -105.2], [-66, -99.6], [-37, -94.4], [-7, -89.9], [23, -86.7], [53, -84], [82, -80.5]],
];

/** 縦に長いガラスが、張り出した縦の板で細かく区切られた壁。 */
function fins(b, p, q, y0, y1, step = 1.5, depth = 0.55) {
  const l = gap(p, q), n = Math.max(1, Math.round(l / step)), nx = (q[1] - p[1]) / l, nz = -(q[0] - p[0]) / l;
  upright(b, p, q, y0, y1, [nx, nz], "#4c6470", "glass", [n, 1]);
  for (const y of [y0, y0 + (y1 - y0) * 0.55, y1 - 0.18]) bar(b, p, q, 0.24, y, y + 0.14, FIN);
  for (let i = 0; i <= n; i++) {
    const c = lerp(p, q, i / n);
    bar(b, c, [c[0] + nx * depth, c[1] + nz * depth], 0.2, y0, y1, FIN, { under: false });
  }
}
/** 目地の入った壁。 */
function panels(b, p, q, y0, y1, tint, w, h, joint = "#7d7d7a") {
  const l = gap(p, q), nx = (q[1] - p[1]) / l, nz = -(q[0] - p[0]) / l, off = ([x, z]) => [x + nx * 0.02, z + nz * 0.02];
  upright(b, p, q, y0, y1, [nx, nz], tint);
  for (let i = 1, n = Math.round(l / w); i < n; i++) upright(b, off(lerp(p, q, i / n - 0.02 / l)), off(lerp(p, q, i / n + 0.02 / l)), y0, y1, [nx, nz], joint);
  for (let i = 1, n = Math.round((y1 - y0) / h); i < n; i++) { const y = y0 + ((y1 - y0) * i) / n; upright(b, off(p), off(q), y - 0.02, y + 0.02, [nx, nz], joint); }
}
function letters(width, height, draw) {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  draw(canvas.getContext("2d"));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.2 });
}
const GOTHIC = '"BIZ UDPGothic", "Yu Gothic", sans-serif';

/** 登戸駅の周りを b に積む。区切りごとに yield して数フレームに分ける。 */
export function* noborito(b, sign, plate, onRoad, bounds, { center }) {
  b.charts = new Charts(CHARTED3, 2);
  const lit = lamplit(b, "Nb");
  // ---- 橋上駅舎の本体。広場側は、灰色のコンクリートの上に、縦に細かく区切ったガラスの壁 ----
  const TOP = 14.2, door = [6.5, 13.5];
  for (const [z0, z1, y0, y1] of [[-33, door[0], GROUND, FLOOR], [door[0], door[1], 4, FLOOR], [door[1], 38, GROUND, FLOOR]]) panels(b, [FACE, z1], [FACE, z0], y0, y1, CONCRETE, 3.6, 1.8);
  panels(b, [-12, 38], [FACE, 38], GROUND, FLOOR, CONCRETE, 3, 1.8);
  panels(b, [FACE, -33], [-12, -33], GROUND, FLOOR, CONCRETE, 3, 1.8);
  // 入口。奥にシャッターと柱が見える
  upright(b, [-13, door[0]], [-13, door[1]], GROUND, 4, [-1, 0], "#33383b");
  for (const z of door) upright(b, [FACE, z], [-13, z], GROUND, 4, [0, z === door[0] ? 1 : -1], "#5c5d5c");
  prism(b, rectangle(FACE, -13, ...door), 3.95, 4, "#4a4c4c");
  prism(b, rectangle(FACE - 2, -13, ...door), GROUND, GROUND + 0.06, "#8d8b86", { under: false });
  b.box(-14.6, GROUND, 9.2, 0.7, 4.6, 0.7, "#8a8b89");
  for (const z of [7.4, 10.6, 12.2]) b.box(-13.2, GROUND, z, 0.12, 3.6, 1.3, "#767c7f");
  panels(b, [FACE - 0.12, -7], [FACE - 0.12, -17], FLOOR, 10.6, PANEL, 2.6, 1.05, "#b2b7b7");
  panels(b, [FACE - 0.12, -17], [FACE - 0.12, -33], 9.6, 10.6, PANEL, 2.6, 1, "#b2b7b7"); // 下は、デッキからの入口
  fins(b, [FACE, -7], [FACE, -33], 10.6, TOP);
  fins(b, [FACE, 18], [FACE, -7], FLOOR, TOP);
  const mouth = [center(0, 18) + 1.62, center(0, 18) - 1.62]; // 3・2番線のホームの階段が入る所
  for (const [p, q] of [[17, mouth[0]], [mouth[1], FACE]]) { fins(b, [p, 18], [q, 18], FLOOR + 1, TOP); upright(b, [p, 18], [q, 18], FLOOR - 0.45, FLOOR + 1, [0, 1], PANEL); }
  fins(b, [mouth[0], 18], [mouth[1], 18], 8.2, TOP);
  for (const [z0, z1] of [[-33, -31], [-19, 18]]) { panels(b, [17, z0], [17, z1], FLOOR - 0.45, FLOOR + 1.6, PANEL, 3, 1, "#b2b7b7"); fins(b, [17, z0], [17, z1], FLOOR + 1.6, TOP); }
  fins(b, [17, -31], [17, -19], 9.3, TOP); // 下は、多摩川口への出口
  upright(b, [FACE, -33], [17, -33], 12, TOP, [0, -1], PANEL);
  const roof = rectangle(FACE - 1.5, 18.2, -34, 20);
  prism(b, roof, TOP, TOP + 0.35, "#e4e9e9", { side: "#a9b0b1" });
  for (let z = -33; z < 20; z += 2) bar(b, [FACE - 1.4, z], [18.1, z], 0.05, TOP + 0.35, TOP + 0.41, "#cdd4d4", { under: false });
  for (const z of [-3.5, 7.5]) b.box(-6.5, TOP + 0.35, z, 5, 0.5, 5.4, "#f4f6f6");
  // 駅名。左の会社の標章は入れない
  sign(letters(1024, 320, (g) => {
    g.fillStyle = "#f4f6f5"; g.textAlign = "center";
    g.font = `bold 168px ${GOTHIC}`; g.fillText("登戸駅", 512, 168, 560);
    g.font = "bold 88px Arial, sans-serif"; g.fillText("Noborito Station", 512, 282, 960);
  }), 5.2, 1.62, FACE - 0.08, 4.9, 17.6, [-1, 0]);

  yield;
  // ---- 川崎寄りの低い棟 ----
  const wing = rectangle(FACE, -6, 18, 38);
  prism(b, wing, FLOOR - 0.35, FLOOR, "#b9bcba");
  panels(b, [-6, 18], [-6, 38], FLOOR, 7.3, PANEL, 3, 1, "#b2b7b7");
  fins(b, [FACE, 38], [FACE, 18], FLOOR, 9.7, 1.5, 0.4);
  fins(b, [-6, 38], [FACE, 38], FLOOR, 9.7, 1.5, 0.4);
  fins(b, [-6, 18], [-6, 38], 7.3, 9.7, 1.5, 0.4);
  prism(b, rectangle(FACE - 0.9, -5.6, 18, 39), 9.7, 10, "#e4e9e9", { side: "#a9b0b1" });

  // ---- 小田原線側の棟と、広場へ出る屋根付きのデッキ ----
  const [x0, x1, z0, z1] = [-23, 12, -53, -33];
  for (const [p, q] of [[[x0, z1], [x0, z0]], [[x0, z0], [x1, z0]], [[x1, z0], [x1, z1]], [[FACE, z1], [x0, z1]]]) {
    panels(b, p, q, FLOOR - 0.3, 8, PANEL, 3, 1.1, "#b2b7b7");
    fins(b, p, q, 8, 11.4, 2, 0.25);
    upright(b, p, q, 11.4, 12.4, [(q[1] - p[1]) / gap(p, q), -(q[0] - p[0]) / gap(p, q)], PANEL);
  }
  prism(b, rectangle(x0 - 0.6, x1 + 0.6, z0 - 0.4, z1), 12.4, 12.7, "#e4e9e9", { side: "#c3c9c9" });
  noboritoDeck(b, lit, sign, onRoad);

  // 通路の先の、小田急の中央口。上にガラスの壁と看板がある。中は小田原線の駅の側 (noboritoOdakyu) で作る
  for (const x of [-62.8, -57.6, -47.4, -42.2]) b.box(x, LOW, -60.8, 0.34, 8 - LOW, 0.34, WHITE);
  glazing(b, [-42, -60.9], [-63, -60.9], 8, 9.6, 2.4);
  b.box(-52.5, 8.1, -60.62, 7.4, 1.4, 0.12, "#8e9597");
  sign(odakyuName(), 7.2, 1.275, -52.5, 8.8, -60.5, [0, 1]);

  yield;
  // ---- 広場へ降りる階段。斜めのガラス屋根と、両側の白い壁 ----
  const [sx, top, foot] = [-22.4, -15.5, 3], W = 2.6, step = (z) => FLOOR + ((GROUND - FLOOR) * (z - top)) / (foot - top);
  prism(b, rectangle(sx - W, sx + W, -17, top), FLOOR - 0.4, FLOOR, "#b9b6ae");
  flight(b, [sx, foot], [sx, top], 2.16, GROUND, FLOOR, "#a9aba8");
  { const long = (FLOOR - GROUND - 0.09) * Math.sqrt(3) + 4.28; for (const [s, up] of [[-1, true], [1, false]]) escalator(b, { at: (d) => [sx + s * 1.84, top - 0.2 + long - d], out: [1, 0], long, y0: GROUND + 0.09, y1: FLOOR, wide: 1, body: 1.48, up }); } // 小田急の構内図のとおり、階段の両脇に並ぶ
  for (const [parts, z, y, n] of [[[["down", "生田緑地口　1階　バスのりば", "Ikuta-ryokuchi Exit / Buses"]], top - 1.2, FLOOR + 2.55, -1], [[["up", "登戸駅　小田急線・南武線", "Odakyu Line / Nambu Line"]], foot + 0.9, GROUND + 2.75, 1]]) sign(board(parts, 4.8, 0.5, "#1f7d4d", "#ffffff"), 4.8, 0.5, sx, y, z, [0, n]);
  for (const s of [-1, 1]) {
    const x = sx + s * W, quad = (low, high, kind, tint, off = 0) => {
      const f = [[x + off, low(top), top], [x + off, low(foot), foot], [x + off, high(foot), foot], [x + off, high(top), top]];
      b.face(kind, [f[0], f[1], f[2], f[0], f[2], f[3]], [-1, 0, 0], null, tint);
      b.face(kind, [f[0], f[2], f[1], f[0], f[3], f[2]], [1, 0, 0], null, tint);
    };
    quad((z) => Math.max(GROUND, step(z) - 1.9), (z) => step(z) + 1, "plain", "#d5d9d9"); // 斜めの腰壁
    quad(() => GROUND, (z) => Math.max(GROUND, step(z) - 1.9), "pane", "#7fa9a6"); // 階段の下の青緑のガラス
    quad((z) => step(z) + 1, (z) => step(z) + 2.75, "pane", "#ffffff");
    for (let z = top; z <= foot + 0.01; z += (foot - top) / 9) b.box(x, step(z) + 0.9, z, 0.12, 1.9, 0.12, "#7f8789");
  }
  const over = (z) => step(z) + 2.8, L = sx - W - 0.9, Rr = sx + W + 0.7;
  const slope = (xa, xb, za, zb, up, kind, tint) => {
    const f = [[xa, over(za) + up, za], [xb, over(za) + up, za], [xb, over(zb) + up, zb], [xa, over(zb) + up, zb]], t = (FLOOR - GROUND) / (foot - top), n = Math.hypot(1, t);
    b.face(kind, [f[0], f[2], f[1], f[0], f[3], f[2]], [0, 1 / n, t / n], null, tint);
    b.face(kind, [f[0], f[1], f[2], f[0], f[2], f[3]], [0, -1 / n, -t / n], null, tint);
  };
  slope(L, Rr, top - 1.5, foot, 0, "pane", "#ffffff");
  for (let i = 0; i <= 14; i++) { const z = top - 1.5 + ((foot - top + 1.5) * i) / 14; slope(L, Rr, z - 0.09, z + 0.09, 0.1, "plain", "#c9cecf"); }
  for (let i = 0; i <= 5; i++) { const x = L + ((Rr - L) * i) / 5; slope(x - 0.07, x + 0.07, top - 1.5, foot, 0.14, "plain", "#aeb5b7"); }
  prism(b, rectangle(L - 0.8, Rr + 0.3, foot - 0.4, 9), 2.75, 3, "#6d7274", { side: "#5b6062" }); // 階段の下の庇
  for (const x of [L, Rr]) for (const z of [foot + 0.6, 8.4]) b.box(x, GROUND, z, 0.22, 3.4, 0.22, "#6a7072");
  // エレベーターの塔
  const lift = rectangle(-31, -26, -23, -17);
  prism(b, lift, GROUND, 11.2, "#dde0e0", { side: "#a8acad" });
  for (const [p, q] of [[[-31.03, -18.2], [-31.03, -21.8]], [[-27.2, -16.97], [-29.8, -16.97]]]) fins(b, p, q, GROUND + 0.4, 10.6, 1.8, 0.08);
  prism(b, rectangle(-31.5, -25.5, -23.5, -16.5), 11.2, 11.45, "#c9cdcd");
  b.box(-25.98, FLOOR, -20.6, 0.05, 2.3, 1.7, "#7f878b"); for (const u of [-0.4, 0.4]) b.box(-25.94, FLOOR + 0.02, -20.6 + u, 0.04, 2.15, 0.78, "#cfd5d8", "brushed"); b.box(-25.96, FLOOR + 0.95, -19.4, 0.04, 0.34, 0.18, "#33383b");
  sign(board([[null, "エレベーター", "Elevator"]], 2, 0.4, "#1f7d4d", "#ffffff"), 2, 0.4, -25.95, FLOOR + 2.65, -20.6, [1, 0]);

  // ---- 多摩川口へ降りる階段。駅舎の脇の通路から、歩道へ下りる ----
  const HEAD = -14, FOOT = 0.4, [X0, X1] = [17, 21.4], down = (z) => FLOOR + ((GROUND - FLOOR) * (z - HEAD)) / (FOOT - HEAD), mid = (X0 + X1) / 2;
  prism(lit, rectangle(X0, X1, -33, HEAD), FLOOR - 0.6, FLOOR, "#c9c8c3", { side: "#d5d8d6", kind: "pavers", size: 2.4, sideKind: "plain" });
  flight(lit, [mid, FOOT], [mid, HEAD], X1 - X0 - 0.2, GROUND, FLOOR, "#a9aba8");
  glazing(lit, [X1, -33], [X1, HEAD], FLOOR, 7.6, 2.4);
  prism(lit, rectangle(X0, X1 + 0.6, -33, HEAD), 9.4, 9.65, "#eef1f0");
  { const wedge = (x, low, high, kind, tint) => { const f = [[x, low(HEAD), HEAD], [x, low(FOOT), FOOT], [x, high(FOOT), FOOT], [x, high(HEAD), HEAD]]; lit.face(kind, [f[0], f[1], f[2], f[0], f[2], f[3]], [-1, 0, 0], null, tint); lit.face(kind, [f[0], f[2], f[1], f[0], f[3], f[2]], [1, 0, 0], null, tint); };
    for (const x of [X0 + 0.04, X1]) { wedge(x, (z) => Math.max(GROUND, down(z) - 0.9), (z) => down(z) + 1, "plain", "#d5d9d9"); wedge(x, (z) => down(z) + 1, (z) => down(z) + 2.9, "pane", "#ffffff"); for (let i = 0; i <= 8; i++) { const z = HEAD + ((FOOT - HEAD) * i) / 8; lit.box(x, down(z) + 0.9, z, 0.12, 2, 0.12, "#7f8789"); } }
    const n = 8; for (let i = 0; i < n; i++) { const [za, zb] = [i, i + 1].map((k) => HEAD + ((FOOT - HEAD) * k) / n), t = (FLOOR - GROUND) / (FOOT - HEAD), l = Math.hypot(1, t), f = (o) => [[X0 - 0.1, down(za) + 2.95 + o, za], [X1 + 0.5, down(za) + 2.95 + o, za], [X1 + 0.5, down(zb) + 2.95 + o, zb], [X0 - 0.1, down(zb) + 2.95 + o, zb]], [p, q] = [f(0), f(0.12)]; // 斜めの屋根
      lit.face("plain", [q[0], q[2], q[1], q[0], q[3], q[2]], [0, 1 / l, t / l], null, i % 2 ? "#e6eaea" : "#dfe4e4"); lit.face("plain", [p[0], p[1], p[2], p[0], p[2], p[3]], [0, -1 / l, -t / l], null, "#cfd4d3"); lit.box(mid, down((za + zb) / 2) + 2.82, (za + zb) / 2, 0.12, 0.05, 1.2, "#ffffff", "tube"); } }
  for (let z = -32; z < HEAD; z += 6) { lit.box(21.2, FLOOR, z, 0.16, 3, 0.16, WHITE); if (!onRoad(20, z)) b.box(20, GROUND, z, 0.7, FLOOR - 0.6 - GROUND, 0.7, "#c6c9c6"); lit.box(mid, 9.36, z + 3, 0.14, 0.05, 2.2, "#ffffff", "tube"); }

  yield;
  // ---- 駅の中。改札階と、2つのホームへの階段 ----
  yield* noboritoGates(b, lit, sign, onRoad, center);

  yield;
  // ---- 交番 ----
  const box = rectangle(-24, -17.7, 21.4, 30.6);
  prism(b, box, GROUND, 6.7, "#8f9597", { side: "#a4a8a9" });
  prism(b, rectangle(-24.2, -17.6, 21.2, 30.8), 6.7, 6.95, "#767c7e");
  for (const [z, y] of [[24, 3.7], [28, 3.7], [27.8, 0.4]]) { b.box(-24.03, y, z, 0.05, 1.5, 2, "#e4e7e7"); b.box(-24.05, y + 0.1, z, 0.06, 1.3, 1.8, "#33434c"); }
  b.box(-24.03, GROUND, 23.8, 0.08, 2.6, 2.4, "#3a474e");
  prism(b, rectangle(-25.6, -24, 22, 26), 2.3, 2.45, "#6b7173");
  b.box(-21, 3.7, 21.37, 1.8, 1.4, 0.06, "#33434c");
  const koban = letters(512, 128, (g) => { g.fillStyle = "#23292c"; g.font = "bold 104px Arial, sans-serif"; g.textAlign = "center"; g.fillText("KOBAN", 256, 102, 490); });
  sign(koban, 3.2, 0.8, -24.06, 5.9, 26, [-1, 0]);
  sign(koban, 3.2, 0.8, -21, 5.9, 21.35, [0, -1]);
  // 入口の前の花壇と白い柵
  for (const z of [14.4, 17, 19.6]) {
    b.box(-20.4, GROUND, z, 1.1, 0.55, 2, "#b0705c");
    for (let i = 0; i < 6; i++) b.box(-20.7 + (i % 2) * 0.55, GROUND + 0.55, z - 0.75 + i * 0.3, 0.34, 0.24, 0.34, ["#e9d04a", "#f1f0ea", "#8aa55a"][i % 3]);
  }

  yield;
  // ---- 駅前広場。明るい舗装、木と石のベンチのある島、駅舎に沿った上屋 ----
  const plaza = [[FACE, -17], [FACE, 40], [-30, 40], [-50, 35], [-80, 28], [-80, 8], [-72, -14], [-62, -30], [-45, -38], [-30, -30]];
  prism(b, plaza, GROUND, GROUND + 0.035, "#b4b3af", { under: false, walls: false });
  prism(b, [[FACE, -17], [FACE, 40], [-29, 38], [-29.5, 20], [-29.5, -12], [-31, -17]], GROUND + 0.035, GROUND + 0.09, "#a39f98", { under: false }); // 歩道
  const islands = [
    [[-41, 7], [-39.5, 11], [-41, 15.5], [-46, 17.5], [-56, 17.5], [-65, 14], [-67.5, 7], [-65, -3], [-60.5, -9], [-57.5, -8], [-55, -1], [-49, 4.5]],
    [[-41, -25], [-39.5, -16], [-40.5, -9], [-44, -6.5], [-48, -9], [-51.5, -16], [-52, -23], [-47, -28]],
  ];
  const middle = (p) => [p.reduce((n, v) => n + v[0], 0) / p.length, p.reduce((n, v) => n + v[1], 0) / p.length];
  for (const points of islands) {
    const c = middle(points), shrink = (k) => points.map((p) => lerp(c, p, k));
    prism(b, shrink(1.09), GROUND + 0.035, GROUND + 0.045, "#eeeeea", { under: false, walls: false }); // 白線
    prism(b, shrink(1.06), GROUND + 0.045, GROUND + 0.055, "#b4b3af", { under: false, walls: false });
    prism(b, points, GROUND, GROUND + 0.2, "#c9c9c4", { under: false });
    prism(b, shrink(0.95), GROUND + 0.2, GROUND + 0.24, "#64813f", { under: false });
    // 砂利の小道
    const far = points.reduce((n, p) => (gap(p, c) > gap(n, c) ? p : n)), back = points.reduce((n, p) => (gap(p, far) > gap(n, far) ? p : n));
    const path = [lerp(c, far, 0.85), c, lerp(c, back, 0.85)];
    path.slice(1).forEach((q, i) => bar(b, path[i], q, 1.7, GROUND + 0.24, GROUND + 0.26, "#a89a86", { under: false }));
    for (let i = 0; i < 12; i++) {
      const t = (i + 0.5) / 6, p = t < 1 ? lerp(path[0], path[1], t) : lerp(path[1], path[2], t - 1), side = i % 2 ? 1 : -1, u = lerp(path[0], path[2], 1), l = gap(path[0], path[2]) || 1;
      const nx = (u[1] - path[0][1]) / l, nz = -(u[0] - path[0][0]) / l, near = [p[0] + nx * side * 1.25, p[1] + nz * side * 1.25], away = [p[0] + nx * side * 2.7, p[1] + nz * side * 2.7];
      if (i % 3 === 1 && inside(near, points)) bar(b, near, [near[0] + (u[0] - path[0][0]) / l * 1.8, near[1] + (u[1] - path[0][1]) / l * 1.8], 0.5, GROUND + 0.24, GROUND + 0.62, "#b9bab6");
      else if (i % 3 === 0 && inside(near, points)) b.box(near[0], GROUND + 0.24, near[1], 0.8, 0.85, 0.8, "#6d7174");
      if (inside(away, points)) birch(b, away[0], away[1], 4.6 + ((i * 7) % 5) * 0.35, i);
    }
  }
  // 島の先の、斜めのしま模様と車線
  for (let i = 0; i < 6; i++) bar(b, [-70.5 - i * 0.35, 9 - i * 3.2], [-68.2 + i * 0.25, 6.6 - i * 3.2], 0.9, GROUND + 0.035, GROUND + 0.045, "#eeeeea", { under: false, walls: false });
  for (const line of [[[-34, 34], [-33.5, 12], [-34, -14], [-37, -27]], [[-73, 24], [-76, 12], [-70, -10], [-61, -25]]]) line.slice(1).forEach((q, i) => bar(b, line[i], q, 0.15, GROUND + 0.035, GROUND + 0.045, "#eeeeea", { under: false, walls: false }));
  // 上屋。焦げ茶の柱に、黒っぽい板の屋根
  const shelter = [[-28, -14], [-28, 21], [-31, 28], [-38, 32], [-50, 33.5]];
  shelter.slice(1).forEach((q, i) => {
    const p = shelter[i], l = gap(p, q), n = Math.max(1, Math.round(l / 5)), nx = (q[1] - p[1]) / l, nz = -(q[0] - p[0]) / l;
    bar(b, p, q, 3.2, 3, 3.14, "#59616b", { side: BRONZE });
    for (let k = 0; k <= n; k++) {
      const c = lerp(p, q, k / n);
      bar(b, [c[0] + nx * 1.6, c[1] + nz * 1.6], [c[0] - nx * 1.6, c[1] - nz * 1.6], 0.16, 2.78, 3.2, BRONZE);
      if (!onRoad(...c)) b.box(c[0], GROUND, c[1], 0.24, 3.6, 0.24, BRONZE);
    }
    for (let d = 1.6; d < l; d += 1.7) { const c = lerp(p, q, d / l); bar(b, [c[0] + nx * 1.55, c[1] + nz * 1.55], [c[0] - nx * 1.55, c[1] - nz * 1.55], 0.06, 3.14, 3.17, "#8b939b", { under: false }); }
  });
  // 街灯
  for (const [x, z] of [[-26, 12], [-26, -10], [-38, 24], [-55, 23], [-37, -22]]) if (!onRoad(x, z)) { b.box(x, GROUND, z, 0.16, 8.2, 0.16, "#5a4038"); b.box(x - 0.5, 7.5, z, 1.3, 0.14, 0.3, "#4a3a35"); }

  yield;
  // ---- 小田原線のホームの全体を覆う、白い大屋根と両側の壁 ----
  const [north, a, c, south] = ODAKYU;
  for (let x = -70; x < 90; x += 10) {
    const strip = (from, to, lift0, lift1, y0, y1, tint, options) => prism(b, [[x, along(from, x) + lift0], [x + 10, along(from, x + 10) + lift0], [x + 10, along(to, x + 10) + lift1], [x, along(to, x) + lift1]], y0, y1, tint, options);
    strip(north, south, 3, -3, 17.4, 17.75, x % 20 ? "#e6eaea" : "#dfe4e4", { side: "#c5cbcb" });
    for (const [line, off] of [[north, 2.7], [south, -2.7]]) {
      const p = [x, along(line, x) + off], q = [x + 10, along(line, x + 10) + off], [s, e] = off > 0 ? [q, p] : [p, q];
      for (const [f, t] of [[s, e], [e, s]]) panels(b, f, t, 9.4, 12.9, "#e3e6e5", 2.5, 1.2, "#bfc5c5");
      glazing(b, s, e, 12.9, 16.6, 2.5);
      bar(b, p, q, 0.3, 16.6, 17.4, WHITE);
    }
    if (!(x + 5 > -48 && x + 5 < -30) && !(x + 5 > -26 && x + 5 < -21) && !(x + 5 > -15 && x + 5 < 6)) for (const [f, t] of [[north, a], [c, south]]) { const z = (along(f, x + 5) + along(t, x + 5)) / 2; b.tube([x + 5, 11.6, z], [x + 5, 17.4, z], 0.22, "#8cc3c1", 16); } // 階段とエスカレーターの所には立てない
  }
}

/** 株立ちの、葉のまばらな若木。 */
function birch(b, x, z, h, seed) {
  for (let i = 0; i < 3; i++) {
    const a = seed * 1.7 + i * 2.1, q = [x + Math.cos(a) * 0.7, z + Math.sin(a) * 0.7];
    for (let k = 0; k < 4; k++) { const m = lerp([x, z], q, (k + 0.5) / 4); b.box(m[0], GROUND + 0.2 + (h * k) / 4, m[1], 0.09, h / 4 + 0.05, 0.09, "#8d7a67"); }
    // 小さな葉の群れ。向きのちがう三角形を散らす
    for (let k = 0; k < 70; k++) {
      const u = (Math.sin(seed * 91.7 + i * 37.3 + k * 12.99) * 43758.5) % 1, t = a + k * 2.4, r = 0.2 + Math.abs(u) * 0.95, y = GROUND + h * (0.38 + (k / 70) * 0.68), s = 0.1 + Math.abs(u) * 0.07;
      const c = [q[0] + Math.cos(t) * r, y, q[1] + Math.sin(t) * r], v = t + u * 3, f = [[c[0] - Math.cos(v) * s, y - s * 0.5, c[2] - Math.sin(v) * s], [c[0] + Math.cos(v) * s, y - s * 0.3, c[2] + Math.sin(v) * s], [c[0] + Math.sin(v) * s, y + s, c[2] - Math.cos(v) * s]];
      const tint = ["#7d9a4b", "#6b8a3f", "#93ac5e"][(k + i) % 3];
      b.face("plain", f, [0, 1, 0], null, tint);
      b.face("plain", [f[0], f[2], f[1]], [0, 1, 0], null, tint);
    }
  }
}
