// 川崎駅前と向河原の、壁まで作り込んだビル。scenery.js の建物の種類から呼ぶ。看板は plaza.js で付ける。
import * as THREE from "three";

const GROUND = -0.6;
const rect = (g, color, ...r) => { g.fillStyle = color; g.fillRect(...r); };

/** 壁の絵。1枚が「1階分 × 1部屋分」（128 × 128）で、暗い所はガラスとして光る。 */
export const SKINS = {
  /** 細かい縦の羽根が並ぶ白い板。 */
  louver: (g) => {
  for (let x = 0; x < 128; x += 8) { rect(g, "#e9eae8", x, 0, 8, 128); rect(g, "#a9adad", x + 5, 0, 2, 128); }
  rect(g, "#c3c6c5", 0, 0, 128, 3);
},
  /** 窓の前に、日を遮る縦のリブが並ぶ壁。 */
  ribs: (g) => {
    rect(g, "#3b474f", 0, 0, 128, 128);
    rect(g, "#aeb3b3", 0, 0, 128, 34);
    for (let x = 0; x < 128; x += 32) { rect(g, "#e2e5e4", x, 0, 15, 128); rect(g, "#9aa0a1", x + 15, 0, 4, 128); }
  },
  /** 目地の入った白い外壁の板。 */
  panel: (g) => { rect(g, "#b9bfc3", 0, 0, 128, 2); rect(g, "#b9bfc3", 0, 0, 2, 128); rect(g, "#dfe2e4", 64, 0, 1, 128); },
  /** 細い横の目地が並ぶ外壁の板。 */
  board: (g) => { for (let y = 0; y < 128; y += 16) rect(g, "#cfd2d2", 0, y, 128, 1.5); rect(g, "#c3c7c7", 0, 0, 2, 128); },
  /** 商業施設の回廊に面した店。上に看板の帯、下は明かりのついた店の中が見えるガラス。 */
  shops: (g) => {
    rect(g, "#d9d2c4", 0, 0, 128, 128);
    rect(g, "#3b3a3a", 6, 14, 116, 18);
    rect(g, "#f4e6c4", 34, 19, 60, 7);
    rect(g, "#b08d5f", 6, 34, 116, 94);
    rect(g, "#e8cf9d", 6, 34, 116, 26);
    for (const [x, w, c] of [[12, 18, "#8e6f55"], [36, 22, "#c9a77c"], [68, 14, "#75604f"], [90, 26, "#a98a66"]]) rect(g, c, x, 74, w, 46);
    for (const x of [6, 44, 82, 119]) rect(g, "#efece4", x, 34, 3, 94);
  },
  /** 立体駐車場の1階分。腰壁の上に、奥の暗い口が空く。 */
  storeys: (g) => { rect(g, "#6b6a66", 10, 22, 108, 44); rect(g, "#7d7b76", 10, 22, 108, 10); rect(g, "#d8d6cf", 0, 66, 128, 2); },
  /** 白緑のガラス。 */
  jade: (g) => { rect(g, "#9fd6cb", 0, 0, 128, 128); rect(g, "#a9ddd2", 0, 0, 128, 60); rect(g, "#6fa59b", 0, 0, 128, 3); rect(g, "#7fb3a9", 0, 0, 3, 128); },
  /** 乳白のガラスの格子。 */
  milk: (g) => { rect(g, "#e4e8e8", 0, 0, 128, 128); rect(g, "#cfd5d6", 0, 70, 128, 58); rect(g, "#8a9193", 0, 0, 128, 12); rect(g, "#a3aaab", 0, 0, 5, 128); },
  /** 暗いガラスの前に、太さと間隔の違う縦格子が並ぶ壁。 */
  fins: (g) => {
  rect(g, "#2c3a44", 0, 0, 128, 128);
  for (const [x, w, c] of [[6, 14, "#3f5a68"], [40, 10, "#4a6f7c"], [74, 18, "#36505e"], [108, 9, "#527a86"]]) rect(g, c, x, 24, w, 90);
  rect(g, "#1d262d", 0, 0, 128, 16);
  rect(g, "#c9cccb", 0, 118, 128, 10);
  for (const [x, w] of [[1, 3], [8, 2], [13, 4], [22, 2], [31, 3], [36, 2], [46, 4], [53, 2], [58, 3], [70, 2], [76, 4], [83, 2], [93, 3], [98, 2], [104, 4], [114, 2], [121, 3]]) { rect(g, "#e4e6e4", x, 0, w, 128); rect(g, "#8b9296", x + w, 0, 1, 128); }
},
};

/** NEC玉川ソリューションセンター。長い面は横長の窓が12階分並び、短い面は縦のリブで日を遮る。長い面から張り出した所は、窓のない板張りの塔になり、屋上より高い。写真と資料に合わせた。 */
export function tamagawa(b, ring, height) {
  const FLOORS = 12, top = GROUND + height, crown = top - 3, TALL = 9.3; // 塔屋までで 64.5 m
  const edges = ring.map((p, i) => { const q = ring[(i + 1) % ring.length], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz); return { p, q, l, u: [dx / l, dz / l], n: [-dz / l, dx / l] }; });
  const long = edges.reduce((a, e) => (e.l > a.l ? e : a)).u;
  const quad = (kind, p, q, y0, y1, n, uv, tint) => b.face(kind, [[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y0, p[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]], [n[0], 0, n[1]], uv && [[0, 0], [uv[0], 0], uv, [0, 0], uv, [0, uv[1]]], tint);
  const lid = (points, y, tint) => { for (const f of THREE.ShapeUtils.triangulateShape(points.map(([x, z]) => new THREE.Vector2(x, -z)), [])) b.face("plain", f.map((i) => [points[i][0], y, points[i][1]]), [0, 1, 0], null, tint); };
  for (const { p, q, l, u, n } of edges) {
    const along = Math.abs(u[0] * long[0] + u[1] * long[1]) > 0.9, kind = l < 6 ? "panel" : along ? "ribbon" : "ribs";
    quad(kind, p, q, GROUND, crown, n, [Math.max(1, Math.round(l / 3.6)), FLOORS], kind === "ribbon" ? "#e3e6e5" : "#c9cdcd");
    quad("plain", p, q, crown, top, n, null, kind === "ribs" ? "#aeb3b4" : "#6d6c70"); // 上の端の暗い帯
  }
  lid(ring, top - 0.4, "#a5a59f");
  for (const { p, q, l, u, n } of edges) {
    if (l < 9.8 || l > 10.6 || Math.abs(u[0] * long[0] + u[1] * long[1]) < 0.9) continue;
    const at = (a, d) => [p[0] + u[0] * a + n[0] * d, p[1] + u[1] * a + n[1] * d], box = [at(-0.2, 0.2), at(l + 0.2, 0.2), at(l + 0.2, -11), at(-0.2, -11)];
    box.forEach((c, i) => { const e = box[(i + 1) % 4], w = Math.hypot(e[0] - c[0], e[1] - c[1]); quad("panel", c, e, GROUND, top + TALL, [-(e[1] - c[1]) / w, (e[0] - c[0]) / w], [Math.round(w / 3.5), 14], "#e6e8e7"); });
    lid(box, top + TALL, "#b9bcba");
    quad("plain", at(l * 0.35, 0.24), at(l * 0.35 + 0.7, 0.24), GROUND + 4, top + TALL, n, null, "#7e8588"); // 縦の細い溝
  }
}

/** 東芝のビル。暗いガラスと縦格子の壁の前に、縦の羽根の白い板を市松にずらして張り出す。corners[0] が駅に近い角で、そこから左右へ見える2面を写真に合わせた。 */
export function toshiba(b, corners, height) {
  const BASE = 7.5, CROWN = 7.6, ROWS = 10, top = GROUND + height, low = GROUND + BASE, floor = (height - BASE - CROWN) / ROWS, high = top - CROWN;
  corners.forEach((p, side) => {
    const q = corners[(side + 1) % 4], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz), n = [-dz / l, 0, dx / l], columns = 9;
    const at = (d, out, y) => [p[0] + (dx / l) * d + n[0] * out, y, p[1] + (dz / l) * d + n[2] * out];
    const wall = (kind, a, c, y0, y1, out, uv, tint) => { const f = [at(a, out, y0), at(c, out, y0), at(c, out, y1), at(a, out, y0), at(c, out, y1), at(a, out, y1)]; b.face(kind, f, n, uv && [[0, 0], [uv[0], 0], uv, [0, 0], uv, [0, uv[1]]], tint); };
    wall("glass", 0, l, GROUND, low, 0, [Math.round(l / 3), 2], "#59636a");
    wall("fins", 0, l, low, high, 0, [Math.round(l / 7), ROWS], "#ffffff");
    wall("fins", 0, l, high, top - 0.5, 0, [Math.round(l / 5), 1], "#ffffff");
    /** 壁から out だけ張り出した板。 */
    const panel = (a, c, y0, y1, out) => {
      wall("louver", a, c, y0, y1, out, [Math.max(1, Math.round((c - a) / 2.6)), 1], "#f3f3f0");
      for (const [y, s] of [[y0, -1], [y1, 1]]) { const f = [at(a, 0, y), at(c, 0, y), at(c, out, y), at(a, out, y)]; b.face("plain", s > 0 ? [f[0], f[3], f[2], f[0], f[2], f[1]] : [f[0], f[1], f[2], f[0], f[2], f[3]], [0, s, 0], null, s > 0 ? "#e8e9e6" : "#84898b"); }
      for (const [d, s] of [[a, -1], [c, 1]]) { const f = [at(d, 0, y0), at(d, out, y0), at(d, out, y1), at(d, 0, y1)]; b.face("plain", s < 0 ? [f[0], f[1], f[2], f[0], f[2], f[3]] : [f[1], f[0], f[3], f[1], f[3], f[2]], [(s * dx) / l, 0, (s * dz) / l], null, "#d3d6d4"); }
    };
    const w = l / columns;
    for (let r = 0; r < ROWS; r++) for (let k = 0; k < columns; k++) {
      if ((k + r) % 2) continue;
      const slip = (((k * 7 + r * 5 + side * 3) % 5) - 2) * 0.09 * w, a = Math.max(1.4, k * w + slip), c = Math.min(l - 0.2, a + w * (0.9 + ((k * 3 + r) % 3) * 0.05));
      panel(a, c, low + r * floor + 0.35, low + (r + 1) * floor + 0.1, 0.9);
    }
    // 上の2階分は、大きな板と格子だけの所が並ぶ
    for (const [a, c] of side === 3 ? [[0, 2.1], [4.6, 5.8]] : [[0, 2.1], [3.7, 4.9], [7.7, 9]]) panel(a * w + 0.2, c * w - 0.2, high + 0.6, top + 0.6, 1);
  });
  const ring = corners.map(([x, z]) => new THREE.Vector2(x, -z));
  for (const f of THREE.ShapeUtils.triangulateShape(ring, [])) b.face("plain", f.map((i) => [corners[i][0], top - 1.4, corners[i][1]]), [0, 1, 0], null, "#a9adae");
  const x = corners.reduce((n, p) => n + p[0], 0) / 4, z = corners.reduce((n, p) => n + p[1], 0) / 4;
  b.box(x, top - 1.4, z, 26, 3.4, 26, "#c3c7c6");
}

/** 川崎ルフロン。corners[0]→[1] が駅前を向く白い壁の下の辺。その左に鉄骨の階段の塔、右に白緑のガラスの2棟と大きな開口を足す。 */
export function lefront(b, corners, height) {
  // 正面は北東向きで日陰になりやすい。写真の明るさに近づけるため、白い壁の色を持ち上げる
  const bright = (r, g = r, c = r) => new THREE.Color(r, g, c), WHITE = bright(1.7, 1.73, 1.77), JADE = bright(1.75);
  const [o, e] = corners, L = Math.hypot(e[0] - o[0], e[1] - o[1]), U = [(e[0] - o[0]) / L, (e[1] - o[1]) / L], N = [-U[1], U[0]], top = GROUND + height, Y = (v) => GROUND + v;
  /** 正面に沿って u、手前へ v、高さ y の点。 */
  const at = (u, v, y) => [o[0] + U[0] * u + N[0] * v, y, o[1] + U[1] * u + N[1] * v];
  const quad = (kind, p, n, uv, tint) => b.face(kind, [p[0], p[1], p[2], p[0], p[2], p[3]], n, uv && [[0, 0], [uv[0], 0], uv, [0, 0], uv, [0, uv[1]]], tint);
  const front = [N[0], 0, N[1]], back = [-N[0], 0, -N[1]], right = [U[0], 0, U[1]], left = [-U[0], 0, -U[1]];
  /** 正面と平行な直方体。u0〜u1、奥 v0〜手前 v1。cell は壁の絵1枚分の幅と高さ。 */
  const block = (u0, u1, v0, v1, y0, y1, tint, kind = "plain", cell = [4, 4], sides = "fblrtu") => {
    const n = (w) => [Math.max(1, Math.round(w / cell[0])), Math.max(1, Math.round((y1 - y0) / cell[1]))], skin = (w) => (kind === "plain" ? null : n(w));
    if (sides.includes("f")) quad(kind, [at(u0, v1, y0), at(u1, v1, y0), at(u1, v1, y1), at(u0, v1, y1)], front, skin(u1 - u0), tint);
    if (sides.includes("b")) quad(kind, [at(u1, v0, y0), at(u0, v0, y0), at(u0, v0, y1), at(u1, v0, y1)], back, skin(u1 - u0), tint);
    if (sides.includes("r")) quad(kind, [at(u1, v1, y0), at(u1, v0, y0), at(u1, v0, y1), at(u1, v1, y1)], right, skin(v1 - v0), tint);
    if (sides.includes("l")) quad(kind, [at(u0, v0, y0), at(u0, v1, y0), at(u0, v1, y1), at(u0, v0, y1)], left, skin(v1 - v0), tint);
    if (sides.includes("t")) quad("plain", [at(u0, v1, y1), at(u1, v1, y1), at(u1, v0, y1), at(u0, v0, y1)], [0, 1, 0], null, kind === "plain" ? tint : "#aeb2b1");
    if (sides.includes("u")) quad("plain", [at(u0, v0, y0), at(u1, v0, y0), at(u1, v1, y0), at(u0, v1, y0)], [0, -1, 0], null, kind === "plain" ? tint : "#7d8282");
  };

  // ---- 本体の壁と屋上 ----
  corners.forEach((p, i) => {
    const q = corners[(i + 1) % corners.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [-(q[1] - p[1]) / l, 0, (q[0] - p[0]) / l], low = i ? GROUND : Y(9.6);
    const side = (kind, y0, y1, uv, tint) => quad(kind, [[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]], n, uv, tint);
    side("panel", low, top, [Math.max(1, Math.round(l / 4.2)), Math.round((top - low) / 4.2)], i ? "#eef1f4" : WHITE);
    if (!i) side("glass", GROUND, low, [Math.round(l / 4), 2], "#4c555b");
  });
  for (const f of THREE.ShapeUtils.triangulateShape(corners.map(([x, z]) => new THREE.Vector2(x, -z)), [])) b.face("plain", f.map((i) => [corners[i][0], top, corners[i][1]]), [0, 1, 0], null, "#a5a29b");
  corners.forEach((p, i) => { // 屋上の縁
    const q = corners[(i + 1) % corners.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l];
    for (const s of [1, -1]) quad("plain", s > 0 ? [[p[0], top, p[1]], [q[0], top, q[1]], [q[0], top + 0.9, q[1]], [p[0], top + 0.9, p[1]]] : [[q[0], top, q[1]], [p[0], top, p[1]], [p[0], top + 0.9, p[1]], [q[0], top + 0.9, q[1]]], [n[0] * s, 0, n[1] * s], null, "#dfe2e3");
  });
  // 屋上の塔屋と、コート
  block(20.6, 31.6, -13, -1.2, top, top + 5.6, WHITE, "panel", [4, 5.6]);
  block(31.6, 34, -15, -5, top, top + 3.4, "#d6d9da");
  for (const [u0, u1, v0, v1, tint] of [[3, 29, -45, -15, "#5f7f63"], [65, 86, -52, -43, "#a4584c"], [65, 86, -42, -33, "#55658f"], [65, 86, -32, -23, "#55658f"], [5, 60, -72, -48, "#9b9c98"]]) block(u0, u1, v0, v1, top, top + 0.15, tint);

  // ---- 白い壁の上の部分：灰色の帯、張り出し、横長の窓 ----
  block(-0.6, 32, 0, 0.9, Y(41.4), top + 0.9, "#b4b8b5");
  for (let y = 41.8; y < 45; y += 0.75) block(20.6, 32, 0.9, 1, Y(y), Y(y + 0.42), "#d3d6d4");
  block(-0.4, 32, 0, 0.6, Y(38.9), Y(41.2), WHITE);
  quad("glass", [at(0.9, 0.05, Y(36.8)), at(31.8, 0.05, Y(36.8)), at(31.8, 0.05, Y(38.9)), at(0.9, 0.05, Y(38.9))], front, [15, 1], "#a9b4ba");
  block(0, 32, 0, 0.5, Y(9.2), Y(9.6), "#6d7375");

  // ---- 左の、鉄骨の階段の塔 ----
  const STEEL = "#7f868c", DARK = "#5b6167", high = Y(41.6);
  for (const u of [-5.8, -0.4]) for (const v of [-12, -0.6]) block(u - 0.18, u + 0.18, v - 0.18, v + 0.18, GROUND, high, STEEL);
  for (let k = 1; k < 10; k++) {
    const y = Y(k * 4.1);
    block(-5.8, -0.4, -12, -0.6, y, y + 0.22, DARK);
    if (k === 9) continue;
    for (const [v0, v1, y0, y1] of [[-2, -10, y + 0.2, y + 2.1], [-10, -2, y + 2.1, y + 4.1]]) { // 折り返す階段
      const u0 = v0 > v1 ? -5.4 : -2.8, u1 = u0 + 2.2, p = [at(u0, v0, y0), at(u1, v0, y0), at(u1, v1, y1), at(u0, v1, y1)];
      for (const s of [1, -1]) quad("plain", s > 0 ? p : [p[1], p[0], p[3], p[2]], [0, s, 0], null, "#6a7177");
      for (const s of [1, -1]) quad("plain", s > 0 ? p : [p[1], p[0], p[3], p[2]], [0, -s, 0], null, "#6a7177");
    }
  }
  for (let y = 4.4; y < 37.5; y += 0.68) {
    block(-5.9, -0.3, -0.52, -0.44, Y(y), Y(y + 0.13), "#8b9298", "plain", undefined, "fbtu");
    block(-5.98, -5.9, -12, -0.5, Y(y), Y(y + 0.13), "#8b9298", "plain", undefined, "lrtu");
  }
  for (const u of [-3.1]) block(u - 0.08, u + 0.08, -0.6, -0.4, Y(4), high, STEEL);
  block(-5.9, -0.3, -0.7, -0.4, high - 0.2, high, STEEL);

  // ---- 右の、白緑のガラスの2棟と開口 ----
  const tall = Y(38.7), F = -2.9, B = -34.4, A = [32.1, 40.2], C = [55.6, 65.2];
  for (const [u0, u1] of [A, C]) {
    block(u0, u1, B, F, Y(10), tall, JADE, "jade", [2.7, 2], "ft");
    block(u0, u1, B, F - 0.4, GROUND, Y(10), "#474e52", "glass", [3.4, 4.6], "f");
    block(u0, u1, F - 0.4, F + 0.15, Y(8.9), Y(10), "#4d5458");
    // 屋上の細い格子
    for (const y of [39.6, 40.6, 41.5]) block(u0, u1, F - 0.2, F - 0.1, Y(y), Y(y + 0.09), "#c3c0c4");
    for (let u = u0 + 0.1; u <= u1; u += 0.9) block(u - 0.03, u + 0.03, F - 0.2, F - 0.1, tall, Y(41.6), "#c3c0c4", "plain", undefined, "fblr");
    for (const v of [F - 0.15, F - 7]) for (const u of [u0 + 0.1, u1 - 0.1]) block(u - 0.1, u + 0.1, v - 0.1, v + 0.1, tall, Y(41.6), "#b3b2b5");
  }
  block(C[0], C[1], B, F, GROUND, tall, "#e6e9ea", "panel", [4.2, 4.2], "r");
  // 開口の上の、乳白のガラスの箱。屋根は奥の吹き抜けまで続く
  block(A[1] + 0.5, C[0] - 0.3, F - 9, F + 0.5, Y(26.8), Y(38.4), JADE, "milk", [2.2, 0.92]);
  block(A[1], C[0], B, F - 9, Y(26.8), Y(37.6), "#686e71");
  quad("plain", [at(A[1], F - 0.2, Y(26.7)), at(A[1], B, Y(26.7)), at(C[0], B, Y(26.7)), at(C[0], F - 0.2, Y(26.7))], [0, -1, 0], null, "#33383b");
  // 開口の両側の壁と、奥
  quad("plain", [at(A[1], F, GROUND), at(A[1], B, GROUND), at(A[1], B, Y(27)), at(A[1], F, Y(27))], right, null, "#4b4f50");
  quad("plain", [at(C[0], B, GROUND), at(C[0], F, GROUND), at(C[0], F, Y(27)), at(C[0], B, Y(27))], left, null, "#c5c1b6");
  quad("glass", [at(A[1], B + 0.1, GROUND), at(C[0], B + 0.1, GROUND), at(C[0], B + 0.1, Y(27)), at(A[1], B + 0.1, Y(27))], front, [6, 6], "#2f363a");
  for (let k = 0; k < 5; k++) for (let v = F - 5; v > B + 3; v -= 6) block(C[0] - 0.08, C[0], v - 1, v, Y(11.5 + k * 3), Y(13.6 + k * 3), "#2e3539", "plain", undefined, "lfb");
  for (let k = 0; k < 4; k++) { // 左の奥に見える、灯りのついた各階
    const y = Y(11.4 + k * 3.7);
    block(A[1], A[1] + 4.6, F - 19, F - 8, y, y + 0.5, "#6b6d6c");
    block(A[1], A[1] + 4.7, F - 7.95, F - 7.85, y + 2, y + 2.7, "#f0a72c");
    block(A[1], A[1] + 4.7, F - 7.95, F - 7.85, y + 0.5, y + 1.4, "#4e5557", "glass", [2, 1]);
  }
  for (const u of [A[1] + 5.2, A[1] + 9.2]) block(u - 0.3, u + 0.3, F - 9.3, F - 8.7, GROUND, Y(27), "#8d8e88");
  // 看板を支えるトラスと、入口の上のガラスの庇
  for (const y of [18.4, 22.4]) block(A[1], C[0], F - 3.2, F - 3, Y(y), Y(y + 0.14), "#aab0b2");
  for (let u = A[1]; u < C[0]; u += 1.1) block(u, u + 0.06, F - 3.13, F - 3.07, Y(18.4), Y(22.4), "#959b9d", "plain", undefined, "fblr");
  for (let u = A[1] + 0.6; u < C[0]; u += 1.2) for (const y of [9.9, 11.2]) block(u, u + 0.08, F - 5, F + 4.5, Y(y), Y(y + 0.08), "#d5d9da");
  for (let v = F - 4.6; v <= F + 4.6; v += 1.5) for (const y of [9.9, 11.2]) block(A[1] + 0.4, C[0] - 0.4, v - 0.04, v + 0.04, Y(y), Y(y + 0.08), "#d5d9da");
}
