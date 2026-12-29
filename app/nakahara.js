// 武蔵中原駅の周り。北口のデッキ、屋根付きの通路、高架下の店、駐輪場、南口の広場と、富士通の庭。
// 座標は x = 線路からの横位置（左が正）、y = 高さ、z = 駅の中心からの距離。形は航空写真と OSM から、高さは推定。
import * as THREE from "three";
import { MATERIALS } from "./scenery.js?v=72";
import { STEEL, bar, flight, gap, glazing, inside, lerp, prism, rectangle, slope, upright } from "./plaza.js?v=72";
import { welfareName } from "./marks.js?v=72";

const GROUND = -0.6, DECK = 4.7, PINK = "#b98e86", ROOF = "#aeb4b1", PILLAR = "#c3c7c4";
MATERIALS.water = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.2 });

const LAWN = "#6f8f4c", GARDEN = "#5f7746", PATH = "#a9a59b";
const POND = [[37, -366], [37, -344], [38, -320], [43, -314], [50, -303], [60, -303], [67, -298], [72, -299], [72, -304], [67, -311], [59, -307], [52, -311], [45, -314], [44, -320], [49, -318], [55, -321], [62, -322], [65, -330], [69, -333], [68, -338], [74, -352], [82, -365], [80, -374], [73, -385], [63, -392], [50, -391], [38, -387], [36, -379]];
// 刈り込んだ丸い植え込み。航空写真で拾った位置
const SHRUBS = [[132, -259], [130, -262], [125, -264], [119, -263], [115, -267], [109, -270], [104, -269], [100, -266], [97, -262], [95, -257], [90, -241], [86, -235], [80, -236], [80, -230], [76, -222], [74, -217], [72, -213], [82, -211], [89, -212], [96, -213]];

/** 丸い植え込み。 */
function shrub(b, x, z, r, tint) {
  const at = (i, j) => { const a = (i / 10) * Math.PI * 2, e = (j / 3) * (Math.PI / 2); return [x + Math.cos(a) * Math.cos(e) * r, GROUND + Math.sin(e) * r * 0.8, z + Math.sin(a) * Math.cos(e) * r]; };
  for (let j = 0; j < 3; j++) for (let i = 0; i < 10; i++) {
    const [p, q, s, t] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], a = ((i + 0.5) / 10) * Math.PI * 2, e = ((j + 0.5) / 3) * (Math.PI / 2);
    b.face("plain", [p, s, q, p, t, s], [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)], null, tint);
  }
}

/** 駅の周りを b に積む。edges(z) は高架の左右の端。区切りごとに yield して数フレームに分ける。 */
export function* nakahara(b, sign, plate, onRoad, edges) {
  const flat = (points, h, tint, kind) => prism(b, points, GROUND, GROUND + h, tint, { kind, under: false, walls: h > 0.09, side: PATH, sideKind: "plain" });
  const post = (x, z, y0, y1, w = 0.6) => { if (y0 > 0 || !onRoad(x, z)) b.box(x, y0, z, w, y1 - y0, w, PILLAR); };

  // ---- 北口のデッキ ----
  const plaza = rectangle(5, 12, -76, -26), bridge = rectangle(12, 30.5, -34, -26), walk = rectangle(6, 10.2, -155, -76), works = rectangle(10.2, 36, -153.4, -149.8);
  for (const [points, tint] of [[plaza, PINK], [bridge, PINK], [walk, "#b7b4ab"], [works, "#b7b4ab"]]) prism(b, points, DECK - 0.6, DECK, tint, { side: "#d3d6d3" });
  const rail = (p, q, y = DECK, y2 = y) => {
    const n = Math.max(1, Math.round(gap(p, q) / 3)), l = gap(p, q), side = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l];
    for (let i = 0; i < n; i++) {
      const a = lerp(p, q, i / n), c = lerp(p, q, (i + 1) / n), h = y + ((y2 - y) * i) / n, e = y + ((y2 - y) * (i + 1)) / n;
      slope(b, a, c, 0.02, [h, h + 1.05], [e, e + 1.05], "#ffffff", "pane");
      slope(b, a, c, 0.09, [h + 1.05, h + 1.14], [e + 1.05, e + 1.14], STEEL);
      b.box(a[0], h, a[1], 0.07, 1.1, 0.07, STEEL);
    }
  };
  rail([12, -76], [12, -34]); rail([5, -26], [30.5, -26]); rail([12, -34], [30.5, -34]); rail([10.2, -149.8], [10.2, -76]); rail([10.2, -76], [12, -76]);
  rail([10.2, -149.8], [34, -149.8]); rail([13.6, -153.4], [34, -153.4]); rail([6, -155], [6, -76]);
  for (let z = -72; z < -26; z += 11) for (const x of [6, 11]) post(x, z, GROUND, DECK - 0.6, 0.8);
  for (let z = -146; z < -76; z += 12) post(8, z, GROUND, DECK - 0.6, 0.9);
  for (const x of [15, 29]) for (const z of [-33, -27]) post(x, z, GROUND, DECK - 0.6, 0.8);
  for (const x of [15, 33]) post(x, -151.6, GROUND, DECK - 0.6, 0.9);
  yield;

  // ---- 通路の屋根 ----
  const cover = (p, q, w, y = DECK + 2.75) => {
    const l = gap(p, q), n = Math.max(1, Math.round(l / 5)), u = ((q[1] - p[1]) / l) * (w / 2 - 0.25), v = (-(q[0] - p[0]) / l) * (w / 2 - 0.25);
    bar(b, p, q, w, y, y + 0.14, ROOF);
    bar(b, p, q, w * 0.55, y + 0.14, y + 0.3, "#bcc1be");
    for (let i = 0; i <= n; i++) for (const s of [-1, 1]) { const c = lerp(p, q, i / n); b.box(c[0] + u * s, DECK, c[1] + v * s, 0.13, y - DECK, 0.13, STEEL); }
  };
  cover([8.1, -155], [8.1, -76], 4.6);
  cover([10.4, -151.6], [36.5, -151.6], 4);
  yield;

  // ---- 階段と、赤い舗装のスロープ ----
  const covered = (p, q, w) => { // 屋根が斜めに付いた階段。p が下
    flight(b, p, q, w, GROUND, DECK);
    const l = gap(p, q), u = ((q[1] - p[1]) / l) * (w / 2 + 0.08), v = (-(q[0] - p[0]) / l) * (w / 2 + 0.08), high = (t) => GROUND + (DECK - GROUND) * t + 2.75;
    slope(b, p, q, w + 0.7, [high(0), high(0) + 0.14], [high(1), high(1) + 0.14], ROOF);
    for (let i = 0; i <= 6; i++) for (const s of [-1, 1]) { const c = lerp(p, q, i / 6); b.box(c[0] + u * s, high(i / 6) - 2.75, c[1] + v * s, 0.12, 2.8, 0.12, STEEL); }
  };
  covered([7.6, -179], [8.1, -155], 3);
  prism(b, rectangle(34, 38, -154, -149.8), DECK - 0.6, DECK, "#b7b4ab", { side: "#d3d6d3" });
  covered([38.9, -178], [36.4, -154], 3);
  const ramp = [[11.9, -153.4], [11.8, -177], [9.6, -198], [8.6, -205]], total = ramp.slice(1).reduce((n, p, i) => n + gap(ramp[i], p), 0);
  let gone = 0;
  ramp.slice(1).forEach((q, k) => {
    const p = ramp[k], l = gap(p, q), n = Math.round(l / 2);
    for (let i = 0; i < n; i++) {
      const a = lerp(p, q, i / n), c = lerp(p, q, (i + 1) / n), [y, e] = [i, i + 1].map((k) => DECK - ((DECK - GROUND) * (gone + (l * k) / n)) / total);
      slope(b, a, c, 3.2, [Math.max(GROUND - 0.1, y - 0.45), y], [Math.max(GROUND - 0.1, e - 0.45), e], "#a34f47");
      for (const s of [-1.6, 1.6]) slope(b, [a[0] + s, a[1]], [c[0] + s, c[1]], 0.1, [y - 0.45, y + 1], [e - 0.45, e + 1], "#d9dcd9");
      if (i % 5 === 2 && y > 1) post(a[0], a[1], GROUND, y - 0.4, 0.7);
    }
    gone += l;
  });
  yield;

  // ---- 高架下の店と改札口 ----
  for (let z = -98; z < 88; z += 6) for (const s of [1, -1]) {
    const e = (t) => (s > 0 ? edges(t).left - 0.15 : edges(t).right + 1.4), p = [e(z), z], q = [e(z + 6), z + 6];
    if (Math.abs(z + 3 - (72 + e(z) * 0.7)) < 13) continue; // 中原街道が下をくぐる所
    const door = z >= -38 && z < -20;
    upright(b, p, q, door ? 2.7 : GROUND, 5.35, [s, 0], door ? "#e4e5e0" : "#d6d0c3", door ? "plain" : "office", door ? null : [2, 1]);
    if (!door) bar(b, [p[0] + s * 0.5, p[1]], [q[0] + s * 0.5, q[1]], 1, 2.5, 2.62, "#7d8582");
    else bar(b, [p[0] - s * 5, p[1]], [q[0] - s * 5, q[1]], 0.1, GROUND, 2.7, "#efe9d8"); // 奥の明るい壁
  }
  // デッキに面した改札口の上屋。線路の側は壁だけにして、駅名は街の側に書く
  const x = edges(-30).left;
  bar(b, [x + 0.35, -40], [x + 0.35, -20], 0.3, DECK, 7.6, "#e4e5e0");
  glazing(b, [x + 0.55, -37], [x + 0.55, -23], DECK, DECK + 2.1, 2.3);
  bar(b, [x + 2.2, -40], [x + 2.2, -20], 3.6, DECK + 2.75, DECK + 2.95, "#e9ebe8");
  for (const z of [-39, -30, -21]) b.box(x + 3.8, DECK, z, 0.16, 2.75, 0.16, STEEL);
  sign(plate("武蔵中原駅　北口", { back: "#f4f5f3", ink: "#26302c", size: 54 }), 5.6, 0.62, x + 4.06, DECK + 2.42, -30, [1, 0]);
  const south = edges(-28).right;
  bar(b, [south - 2.4, -38], [south - 2.4, -19], 4.6, 3, 3.2, "#e9ebe8");
  for (const z of [-37, -28.5, -20]) post(south - 4.4, z, GROUND, 3, 0.2);
  sign(plate("武蔵中原駅　南口", { back: "#f4f5f3", ink: "#26302c", size: 54 }), 6.4, 0.72, south - 4.76, 3.4, -28.5, [-1, 0]);
  bar(b, [south - 4.6, -32], [south - 4.6, -25], 0.24, 3, 3.8, "#8d9694");
  // エポックなかはらの、道に面した壁のいちばん上。文字の後ろは窓のない壁
  bar(b, [32.93, 5], [34.42, 24.1], 0.2, 25.95, 28.72, "#e6e0d4");
  sign(welfareName(), 16, 1.56, 33.45, 27.35, 14, [-1, 0.078], true);
  yield;

  // ---- 線路ぎわの建物と、駐輪場の屋根 ----
  for (const [z0, z1, h, tint] of [[-19.5, -0.5, 6.6, "#dcdcd6"], [0, 10, 6, "#e6e3da"], [10.5, 24.5, 6.6, "#d5d8d7"], [25, 50, 4.4, "#b9bdbb"]]) {
    const points = rectangle(5.2, 12, z0, z1);
    if (points.some(([px, pz]) => onRoad(px, pz))) continue;
    b.box(8.6, GROUND, (z0 + z1) / 2, 6.8, h, z1 - z0, tint, "office", [3.4, 3.2]);
    b.box(8.6, GROUND + h, (z0 + z1) / 2, 7, 0.3, z1 - z0 + 0.1, h > 5 ? "#eceeec" : "#8f9694");
    if (h > 5) for (let z = z0 + 1.6; z < z1 - 1; z += 2.4) for (const dx of [-1.6, 1.4]) b.box(8.6 + dx, GROUND + h + 0.3, z, 1.5, 1.1, 1.3, "#c4c9c8"); // 室外機
  }
  const shed = (x0, x1, z0, z1, h, walls) => {
    b.box((x0 + x1) / 2, GROUND + h, (z0 + z1) / 2, x1 - x0, 0.2, z1 - z0, "#e3e8e8");
    if (walls) b.box((x0 + x1) / 2, GROUND, (z0 + z1) / 2, x1 - x0 - 0.8, h, z1 - z0 - 0.8, "#cfd3d1", "office", [4, 3.4]);
    else for (let z = z0 + 0.5; z <= z1; z += 5) for (const px of [x0 + 0.3, x1 - 0.3]) b.box(px, GROUND, z, 0.14, h, 0.14, "#9aa3a2");
  };
  shed(5.2, 11, -319.5, -251, 2.6, false);
  for (let z = -318; z < -252; z += 0.9) b.box(7, GROUND, z, 1.7, 0.95, 0.12, ["#40494d", "#7b2f2c", "#35506d", "#8b9092"][Math.abs(Math.round(z * 7)) % 4]); // 自転車
  shed(5.2, 14.8, -250, -204.5, 3.6, true);
  yield;

  // ---- 南口の広場 ----
  const park = [[-36, -81], [-36, -63], [-48, -59], [-55, -57], [-61, -53], [-75, -45], [-84, -39], [-91, -33], [-93, -49], [-84, -56], [-74, -61], [-41, -79]];
  flat(park, 0.12, "#b5aa98");
  for (const points of [[[-41, -79], [-74, -61], [-71, -59], [-41, -72]], [[-84, -54], [-92, -48], [-91, -43], [-84, -48]]]) flat(points, 0.5, GARDEN);
  for (const [px, pz] of [[-45, -75], [-52, -72], [-60, -67], [-68, -63], [-86, -51]]) shrub(b, px, pz, 1.1, "#4d6a37");
  // バスとタクシーの乗り場の上屋
  for (const [px, pz, l, s] of [[13.4, -126, 9, 1], [31, -114.5, 8, -1], [-59, -61, 8, 1]]) {
    if (onRoad(px, pz)) continue;
    b.box(px, GROUND + 2.6, pz, 1.8, 0.14, l, "#e3e8e8");
    for (const d of [-1, 0, 1]) b.box(px - s * 0.7, GROUND, pz + (d * l) / 2.3, 0.12, 2.6, 0.12, "#8d9694");
  }
  yield;

  // ---- 富士通の庭 ----
  flat([[33, -242], [33, -240], [35, -211], [51, -207], [57, -211], [67, -229], [84, -260], [87, -269], [84, -282], [85, -297], [84, -325], [89, -348], [93, -357], [93, -362], [83, -377], [75, -390], [68, -400], [59, -398], [45, -397], [27, -395], [30, -344], [32, -298]], 0.06, GARDEN);
  flat([[62, -207], [72, -209], [98, -210], [132, -222], [168, -240], [180, -250], [172, -268], [150, -262], [134, -257], [120, -266], [105, -271], [95, -262], [88, -245], [76, -224]], 0.06, GARDEN);
  flat([[131, -258], [126, -263], [116, -264], [108, -269], [100, -266], [94, -256], [108, -252], [122, -254]], 0.08, LAWN);
  flat([[96, -243], [88, -239], [81, -232], [74, -216], [84, -213], [97, -216]], 0.08, LAWN);
  flat([[42, -160], [65, -125], [63, -116], [46, -105], [50, -100], [33, -90], [37, -146]], 0.06, LAWN);
  flat(POND, 0.09, "#3c5650", "water");
  flat(rectangle(51.5, 61.5, -297, -267), 0.08, "#b8a58a"); flat(rectangle(40, 50.5, -297, -267), 0.08, "#6fa05a"); // 球技のコート
  flat(Array.from({ length: 24 }, (_, i) => [99.5 + Math.cos((i / 24) * Math.PI * 2) * 7, -286 + Math.sin((i / 24) * Math.PI * 2) * 7]), 0.2, LAWN); // 玄関前の丸い芝
  shrub(b, 99.5, -286, 3.4, "#46632f");
  SHRUBS.forEach(([px, pz], i) => shrub(b, px, pz, 1.5 + (i % 3) * 0.25, i % 7 === 3 ? "#8a9a55" : "#4a6833"));
}

// 富士通のロゴ。Wikimedia Commons の Fujitsu-Logo.svg の輪郭（200.2 × 97.4）
const LOGO = "M82.6 13.1c-1.5-1.3-3.8-2.1-6.2-2.1-5.6 0-10.2 4.4-10.2 10.2 0 5.6 4.6 10.1 10.2 10.1 3.2 0 5.9-1.3 7.8-3.5v-5.6c-1 1.7-3 4-4.8 4.7-.9.4-1.9.6-2.9.6-3.5 0-6.4-2.7-6.4-6.3 0-3.3 2.7-6.4 6.4-6.4 1.8 0 3.3.7 4.5 1.9s3.1 3.6 4 4.6c2.3 2.5 5.6 4 9.2 4 6.9 0 12.6-5.6 12.6-12.5-.2-7-5.8-12.8-12.8-12.8-4 0-7.6 2.1-9.9 5.1v7.5c1.8-4.8 5-8.6 9.9-8.6 4.8 0 8.7 3.9 8.6 8.7 0 4.8-3.9 8.6-8.6 8.6-2.1 0-4.1-.8-5.6-2.1-1.8-1.4-3.9-4.5-5.8-6.1M0 34.1h27.8v7.7s-1.4-3.1-4.4-3.1h-12.9v13.4h14v7.1s-.4-2.3-3.8-2.3h-10.2v18.3c0 2.7 2.9 4.3 2.9 4.3h-13.2s2.8-1.4 2.8-4.3v-36.4c0-3-3-4.7-3-4.7zM69.9 34.1h14.2s-3.2 1.5-3.2 4v42.6c0 14.4-14.4 16.8-15.2 16.7 1.2-.8 7.2-5.9 7.3-16.7v-42.6c0-2.4-3.1-4-3.1-4zM86.1 34.1h14.2s-3.2 1.5-3.2 4v37.1c0 2.7 3.2 4.3 3.2 4.3h-14.2s3.2-1.6 3.2-4.3v-37.1c-.1-2.5-3.2-4-3.2-4zM103.1 34.1h31.2l-2.7 8.3s-.8-3.5-3.8-3.5h-6.5v36.3c0 2.3 3.1 4.3 3.1 4.3h-13.9s3-1.8 3-4.3v-36.3h-7.8c-2.2 0-5.4 4.2-5.4 4.2zM186.5 34.1h13.7s-2.9 1.5-2.9 4v27.5c0 11.2-9.3 14.6-15.7 14.6s-16.4-3.5-16.4-14.6v-27.5c0-2.5-3-4-3-4h14.1s-3.1 1.5-3.1 4v27.5c0 5.9 3.9 9.7 8.4 9.7 4.6 0 8-4 8-9.7v-27.5c0-2.5-3.1-4-3.1-4zM53.5 34.1h13.9s-3 1.6-3 4.1v27.4c0 11.2-9.7 14.8-16.2 14.8-6.4 0-16.4-3.6-16.4-14.8v-27.4c0-2.5-2.8-4.1-2.8-4.1h14.1s-3.3 1.6-3.3 4.1v27.4c0 5.8 3.9 9.8 8.4 9.8 4.6 0 8.2-4.1 8.2-9.8v-27.4c.1-2.5-2.9-4.1-2.9-4.1zM158 41.4s-2-3.5-7.7-3.5-8.8 3-8.8 6.9c0 4.4 3.3 6.1 8.4 8.5 4.9 2.3 12.2 5.6 12.2 13.7 0 7.3-6.5 13.4-18.1 13.4-3.6 0-8.5-1.2-8.5-1.2l-2.7-8.7c2.5 2.4 6.8 4.9 11.3 4.9 4.6 0 10.2-2.9 10.2-7.5 0-8.9-20.7-7.4-20.7-22.3 0-5.1 3.6-12.5 15.9-12.5 4 0 8.5 1.2 8.5 1.2z";
export function fujitsu(g, width, height) {
  g.clearRect(0, 0, width, height);
  g.fillStyle = "#ea0000";
  g.scale(width / 200.2, height / 97.4);
  g.fill(new Path2D(LOGO));
}
