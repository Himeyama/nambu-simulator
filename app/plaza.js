// 川崎駅の周り。中央通路のかまぼこ屋根、東口の大屋根と階段、アゼリア（地下街）のガラスの入口、
// ルフロン・ラゾーナ・川崎タワーへ続く歩行者デッキ、北口の通路とバス乗り場の屋根。ラゾーナの建物は lazona.js で作る。
// 座標は x = 線路からの横位置（左が正）、y = 高さ、z = 駅の中心からの距離。形は OSM と航空写真から、高さは見た目からの推定。
import * as THREE from "three";
import { Charts } from "./roomlight.js?v=77";
import { PLAZA, lazona } from "./lazona.js?v=77";
import { hollow } from "./entrances.js?v=77";
import { azaleaLetters, azaleaMark, kawasakiName } from "./marks.js?v=77";
import { WELL } from "./concourse.js?v=77";
import { FLOOR as INNER, SLAB, CHARTED, interior, lamplit } from "./kawasaki.js?v=77";
import { MAIN, STAIRS, VOID } from "./underground.js?v=77";
import { azalea } from "./azalea.js?v=77";
import { escalator } from "./escalators.js?v=77";
import shape from "./plaza-data.js?v=77";

const GROUND = -0.6, DECK = 6.4, ROOF = 3.4; // ROOF はバス乗り場の上屋の高さ
export const STEEL = "#e3e7e7", STONE = "#c3c4bf", FRAME = "#d9dedd";

/** app/logos の画像を描く板。画像が届いたら draw(g, 画像) で描く。draw が無ければ全体に広げる。 */
export function logo(file, width, height, draw = (g, image) => g.drawImage(image, 0, 0, width, height)) {
  const canvas = Object.assign(document.createElement("canvas"), { width, height }), map = new THREE.CanvasTexture(canvas), g = canvas.getContext("2d");
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  if (file) {
    const image = new Image();
    image.onload = () => { draw(g, image); map.needsUpdate = true; };
    image.src = new URL(`logos/${file}?v=2`, import.meta.url);
  } else draw(g);
  return new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, color: new THREE.Color().setScalar(0.9) });
}
/** 地の色の上に、ロゴを余白 gap の割合を残して収めた看板。more(g, 画像) で描き足す。 */
export const signboard = (file, width, height, back, gap = 0.16, more = null) => logo(file, width, height, (g, image) => {
  g.fillStyle = back; g.fillRect(0, 0, width, height);
  if (more) return more(g, image);
  const k = Math.min((width - height * gap * 2) / image.naturalWidth, (height * (1 - gap * 2)) / image.naturalHeight), w = image.naturalWidth * k, h = image.naturalHeight * k;
  g.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
});
export const write = (g, text, x, y, font, fill, width) => { Object.assign(g, { font: `${font} "BIZ UDPGothic", "Yu Gothic", sans-serif`, fillStyle: fill, textBaseline: "middle" }); g.fillText(text, x, y, width); };

const area = (p) => p.reduce((n, a, i) => { const b = p[(i + 1) % p.length]; return n + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
export const inside = ([x, z], p) => {
  let hit = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) hit = !hit;
  return hit;
};
export const rectangle = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

/** 立てた四角。p から q へ、高さ y0〜y1。表は (nx, nz) の側。 */
export function upright(b, p, q, y0, y1, [nx, nz], tint, kind = "plain", uv = null) {
  const flip = (q[1] - p[1]) * nx - (q[0] - p[0]) * nz < 0, [s, e] = flip ? [q, p] : [p, q];
  // s→e を進むとき、外側が右に来る向きが表
  const [a, c, d, f] = [[e[0], y0, e[1]], [s[0], y0, s[1]], [s[0], y1, s[1]], [e[0], y1, e[1]]];
  b.face(kind, [a, c, d, a, d, f], [nx, 0, nz], uv && [[0, 0], [uv[0], 0], uv, [0, 0], uv, [0, uv[1]]], tint);
}
/** 平らな多角形の板や柱。size は、上面に敷く絵1枚分の大きさ (m)。 */
export function prism(b, points, y0, y1, tint, { kind = "plain", side = tint, sideKind = kind, under = true, walls = true, top = true, size = 0 } = {}) {
  const turn = Math.sign(area(points));
  if (walls) points.forEach((p, i) => {
    const q = points[(i + 1) % points.length], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz);
    if (l > 0.01) upright(b, p, q, y0, y1, [(turn * dz) / l, (-turn * dx) / l], side, sideKind);
  });
  const ring = points.map(([x, z]) => new THREE.Vector2(x, -z));
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(ring, [])) {
    const t = [points[i], points[j], points[k]], up = (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]) - (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) > 0, o = up ? t : [t[0], t[2], t[1]];
    if (top) b.face(kind, o.map(([x, z]) => [x, y1, z]), [0, 1, 0], size ? o.map(([x, z]) => [x / size, z / size]) : null, tint);
    if (under) b.face(kind, [o[0], o[2], o[1]].map(([x, z]) => [x, y0, z]), [0, -1, 0], null, side);
  }
}
/** p から q へ伸びる、幅 w の棒や板。 */
export function bar(b, p, q, w, y0, y1, tint, options) {
  const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1, u = (dz / l) * (w / 2), v = (-dx / l) * (w / 2);
  prism(b, [[p[0] + u, p[1] + v], [q[0] + u, q[1] + v], [q[0] - u, q[1] - v], [p[0] - u, p[1] - v]], y0, y1, tint, options);
}
export const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
export const gap = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]);
/** 折れ線 line の始まりから s (m) の所の、点と進む向き。side は進む向きの左への横位置。 */
function along(line, s, side = 0) {
  let i = 0;
  while (i < line.length - 2 && s > gap(line[i], line[i + 1])) s -= gap(line[i], line[++i]);
  const [p, q] = [line[i], line[i + 1]], l = gap(p, q), u = (q[0] - p[0]) / l, v = (q[1] - p[1]) / l;
  return { at: [p[0] + u * s + v * side, p[1] + v * s - u * side], way: [u, v] };
}
/** ガラスの壁。細い縦枠と、上下の枠が付く。 */
export function glazing(b, p, q, y0, y1, step = 2, kind = "pane") {
  const l = gap(p, q), n = Math.max(1, Math.round(l / step)), nx = (q[1] - p[1]) / (l || 1), nz = -(q[0] - p[0]) / (l || 1);
  if (l < 0.2) return;
  upright(b, p, q, y0, y1, [nx, nz], "#ffffff", kind);
  for (const y of [y0, y1 - 0.1]) bar(b, p, q, 0.1, y, y + 0.1, FRAME);
  for (let i = 0; i <= n; i++) { const c = lerp(p, q, i / n); b.box(c[0], y0, c[1], 0.08, y1 - y0, 0.08, FRAME); }
}
/** p から q へ、高さが変わっていく棒や板。幅 w。p の所で a0〜a1、q の所で c0〜c1 の高さになる。 */
export function slope(b, p, q, w, [a0, a1], [c0, c1], tint, kind = "plain", side = 0) {
  const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1, u = [dx / l, dz / l], v = [u[1], -u[0]], at = ([x, z], y, s) => [x + v[0] * (side + (s * w) / 2), y, z + v[1] * (side + (s * w) / 2)];
  const quad = (f, n) => { const e = f[1].map((k, i) => k - f[0][i]), g = f[2].map((k, i) => k - f[0][i]), out = (e[1] * g[2] - e[2] * g[1]) * n[0] + (e[2] * g[0] - e[0] * g[2]) * n[1] + (e[0] * g[1] - e[1] * g[0]) * n[2] > 0; b.face(kind, (out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((i) => f[i]), n, null, tint); };
  for (const s of w > 0.021 ? [-1, 1] : [1]) quad([at(p, a0, s), at(q, c0, s), at(q, c1, s), at(p, a1, s)], [v[0] * s, 0, v[1] * s]);
  if (w <= 0.021) return; // 薄いガラスは、1枚の面にする
  const tilt = (c1 - a1) / l, k = Math.hypot(1, tilt), n = [(-u[0] * tilt) / k, 1 / k, (-u[1] * tilt) / k];
  quad([at(p, a1, -1), at(p, a1, 1), at(q, c1, 1), at(q, c1, -1)], n);
  quad([at(p, a0, -1), at(p, a0, 1), at(q, c0, 1), at(q, c0, -1)], n.map((i) => -i));
  quad([at(p, a0, -1), at(p, a0, 1), at(p, a1, 1), at(p, a1, -1)], [-u[0], 0, -u[1]]);
  quad([at(q, c0, -1), at(q, c0, 1), at(q, c1, 1), at(q, c1, -1)], [u[0], 0, u[1]]);
}
/** 階段の裏と脇。段の内側の角を結ぶ線に沿って、平らな斜めの板を渡す。marks は [位置 t, 段の足元の高さ] の並び、spot(t) は中心の点、base(t) は床の高さ。板はその下へは出さない。 */
export function underside(b, marks, spot, w, base, tint, thick = 0.3) {
  for (let i = 1; i < marks.length; i++) {
    const [[t0, a], [t1, c]] = [marks[i - 1], marks[i]], l = gap(spot(t0), spot(t1));
    if (l < 0.02) continue;
    const cuts = new Set([0, 1]), n = Math.ceil(l / 3); // 曲がったホームに沿わせる
    for (let k = 1; k < n; k++) cuts.add(k / n);
    const free = [0, 1].map((k) => (k ? c : a) - thick - base(k ? t1 : t0)); // 板の裏が床から離れる所で分ける
    if (free[0] * free[1] < 0) cuts.add(free[0] / (free[0] - free[1]));
    const list = [...cuts].sort((p, q) => p - q);
    for (let k = 1; k < list.length; k++) {
      const [p, q] = [list[k - 1], list[k]].map((s) => { const t = t0 + (t1 - t0) * s, y = a + (c - a) * s; return [spot(t), [Math.min(y, Math.max(base(t), y - thick)), y]]; });
      slope(b, p[0], q[0], w, p[1], q[1], tint);
    }
  }
}
/** 階段。p が下、q が上。手すりは、段の先を結ぶ線に沿ってまっすぐ傾く。rails は、手すりを付ける側。 */
export function flight(b, p, q, w, y0, y1, tint = STONE, rails = [-1, 1]) {
  const n = Math.max(3, Math.round((y1 - y0) / 0.17));
  for (let i = 0; i < n; i++) {
    const y = y0 + ((y1 - y0) * (i + 1)) / n;
    bar(b, lerp(p, q, i / n), lerp(p, q, (i + 1) / n), w, y - (y1 - y0) / n, y, i % 2 ? tint : "#b2b3ae");
  }
  underside(b, [[0, y0], [1, y1]], (t) => lerp(p, q, t), w, () => y0, tint);
  const l = gap(p, q) || 1, u = (q[1] - p[1]) / l, v = -(q[0] - p[0]) / l, rise = (y1 - y0) / n, posts = Math.max(2, Math.round(l / 1.5));
  const nose = (t) => y0 + rise + (y1 - y0 - rise) * t; // 段の先を結ぶ線
  for (const s of rails) {
    const side = s * (w / 2 - 0.03), beam = (h0, h1, wide, tint, kind) => slope(b, p, q, wide, [nose(0) + h0, nose(0) + h1], [nose(1) + h0, nose(1) + h1], tint, kind, side);
    beam(0.87, 0.93, 0.06, STEEL);
    beam(0.09, 0.13, 0.04, FRAME);
    beam(0.13, 0.87, 0.02, "#ffffff", "pane");
    for (let i = 0; i <= posts; i++) { const t = Math.min(0.995, Math.max(0.005, i / posts)), c = lerp(p, q, t); b.box(c[0] + u * side, nose(t) - rise, c[1] + v * side, 0.05, 0.87 + rise, 0.05, FRAME); }
  }
}
/** 半円に近い屋根。axis の向きに長く、もう一方の向きに丸い。 */
function vault(b, x0, x1, z0, z1, y, rise, tint, axis) {
  const N = 12, long = axis === "x" ? [x0, x1] : [z0, z1], [c0, c1] = axis === "x" ? [z0, z1] : [x0, x1], half = (c1 - c0) / 2, mid = (c0 + c1) / 2;
  const at = (i, t) => { const a = Math.PI * (i / N), c = mid - Math.cos(a) * half, h = y + Math.sin(a) * rise; return axis === "x" ? [t, h, c] : [c, h, t]; };
  const parts = Math.max(1, Math.round((long[1] - long[0]) / 12));
  for (let k = 0; k < parts; k++) for (let i = 0; i < N; i++) {
    const a = long[0] + ((long[1] - long[0]) * k) / parts, e = long[0] + ((long[1] - long[0]) * (k + 1)) / parts, m = Math.PI * ((i + 0.5) / N);
    const across = -Math.cos(m) * rise, up = Math.sin(m) * half, l = Math.hypot(across, up), n = axis === "x" ? [0, up / l, across / l] : [across / l, up / l, 0];
    const [p, q, r, s] = [at(i, a), at(i, e), at(i + 1, e), at(i + 1, a)], front = axis === "x" ? [p, r, q, p, s, r] : [p, q, r, p, r, s];
    const shade = k % 2 ? tint : new THREE.Color(tint).multiplyScalar(0.94);
    b.face("plain", front, n, null, shade);
    b.face("plain", [front[0], front[2], front[1], front[3], front[5], front[4]], n.map((v) => -v), null, "#c9c6bf");
  }
  for (const t of long) for (let i = 0; i < N; i++) {
    const [p, q] = [at(i, t), at(i + 1, t)];
    b.face("pane", [p, q, [q[0], y, q[2]], p, [q[0], y, q[2]], [p[0], y, p[2]]], axis === "x" ? [1, 0, 0] : [0, 0, 1], null, "#ffffff");
  }
}

/**
 * 北口の東側。大きなガラスの箱の中を階段が上がり、広場側に、薄いガラスの庇を持つガラス張りの入口がある。
 * 後ろに、白い壁のアトレの高い棟と、格子に包まれた駐車場の塔が立つ。
 */
function* northGate(b, sign, atre, onRoad) {
  const WHITE = "#fbfbf9", EAST = -92;
  // 高い棟。窓のある低い側と、看板のある高い側
  const wall = (p, q, y0, y1, n) => upright(b, p, q, y0, y1, n, WHITE, "board", [Math.max(1, Math.round(gap(p, q) / 6)), Math.round((y1 - y0) / 5.6)]);
  for (const [z0, z1, top] of [[4, 44, 23], [44, 66, 34]]) {
    wall([EAST, z0], [EAST, z1], 14, top, [-1, 0]);
    wall([-60, z0], [-60, z1], 14, top, [1, 0]);
    wall([EAST, z0], [-60, z0], 14, top, [0, -1]);
    wall([EAST, z1], [-60, z1], top > 30 ? GROUND : 14, top, [0, 1]);
    prism(b, rectangle(EAST, -60, z0, z1), top - 0.6, top - 0.5, "#aeb0ac", { walls: false, under: false });
  }
  for (const [z0, z1, y] of [[12, 36, 19], [22, 36, 15.8], [39, 42.5, 19.6], [39, 42.5, 16]]) { // 横長の窓
    b.box(EAST - 0.03, y, (z0 + z1) / 2, 0.08, 1.7, z1 - z0, "#4d5d6b");
    for (let z = z0; z <= z1; z += 2) b.box(EAST - 0.06, y, z, 0.08, 1.7, 0.12, "#c9d0d2");
  }
  b.box(EAST - 0.1, 25, 58, 0.16, 6.6, 7, "#9db4c6"); // 空を映す四角い板
  sign(atre, 6.2, 2.33, EAST - 0.22, 28.4, 58, [-1, 0]);
  yield;
  // 格子の塔。中に斜めの車路が見える
  const [x0, x1, z0, z1, y0, y1] = [EAST + 0.4, -74, 66.2, 84, 10.4, 30];
  b.box((x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0 - 3, y1 - y0 - 1, z1 - z0 - 3, "#5b6063");
  b.box((x0 + x1) / 2, GROUND, 71, x1 - x0 - 1, y0 - GROUND, 9.4, WHITE);
  for (const [p, q] of [[[x0, z0], [x0, z1]], [[x0, z1], [x1, z1]]]) {
    for (let y = y0; y < y1; y += 0.62) bar(b, p, q, 0.12, y, y + 0.3, "#f3f4f2");
    for (let i = 0, n = Math.round(gap(p, q) / 2.2); i <= n; i++) { const c = lerp(p, q, i / n); b.box(c[0], y0, c[1], 0.16, y1 - y0, 0.16, "#dfe2e0"); }
  }
  for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1]]) b.box(x, y0, z, 0.5, y1 - y0 + 0.3, 0.5, "#f3f4f2");
  yield;
  // ガラスの箱と、中の階段・エスカレーター。屋根は通路の側へ下がる
  const G = { x0: -107, x1: -90, z0: 72.5, z1: 87, high: 14.6, low: 12.2 }, STAGE = 3.2;
  for (const [p, q, h0, h1] of [[[G.x0, G.z0], [G.x0, G.z1], G.low, G.high], [[G.x0, G.z1], [G.x1, G.z1], G.high, G.low]]) {
    const n = Math.round(gap(p, q) / 2.1);
    for (let i = 0; i < n; i++) {
      const [a, c] = [lerp(p, q, i / n), lerp(p, q, (i + 1) / n)], top = [h0 + ((h1 - h0) * i) / n, h0 + ((h1 - h0) * (i + 1)) / n];
      b.face("jade", [[a[0], GROUND, a[1]], [c[0], GROUND, c[1]], [c[0], top[1], c[1]], [a[0], GROUND, a[1]], [c[0], top[1], c[1]], [a[0], top[0], a[1]]], [p[0] === q[0] ? -1 : 0, 0, p[0] === q[0] ? 0 : 1], null, "#ffffff");
      b.box(a[0], GROUND, a[1], 0.12, top[0] - GROUND, 0.12, "#eef2f0");
      bar(b, a, c, 0.14, (top[0] + top[1]) / 2 - 0.1, (top[0] + top[1]) / 2 + 0.1, "#eef2f0");
      for (let y = STAGE; y < Math.min(...top); y += 2.4) bar(b, a, c, 0.07, y, y + 0.08, "#dbe6e2");
    }
  }
  b.box(G.x0, GROUND, G.z1, 0.24, G.high - GROUND, 0.24, "#eef2f0");
  const lid = [[G.x0, G.low, G.z0], [G.x1, G.low, G.z0], [G.x1, G.low, G.z1], [G.x0, G.high, G.z1]];
  b.face("jade", [lid[0], lid[2], lid[1], lid[0], lid[3], lid[2]], [0, 1, 0], null, "#ffffff");
  prism(b, rectangle(G.x1 - 0.5, -83, 76, 97), DECK - 0.5, DECK, "#c9c5bb");
  flight(b, [G.x0 + 2, 83.4], [G.x1 - 0.5, 83.4], 3.6, GROUND, DECK);
  for (const [z, up] of [[79.6, true], [77.6, false]]) escalator(b, { at: (d) => [G.x0 + 1.9 + d, z], out: [0, 1], long: (DECK - GROUND) * Math.sqrt(3) + 4.28, y0: GROUND, y1: DECK, up, glass: true });
  yield;
  // 薄い庇と、その下のガラス張りの入口
  const hood = [[-131, 68.6], [-108, 68.6], [-104.5, 72.4], [-112, 86.4], [-126, 86.4]], room = [[-125, 71.4], [-109.4, 71.4], [-108, 74], [-113.6, 83], [-122.4, 83]], EDGE = 5.1;
  prism(b, hood, EDGE + 0.95, EDGE + 1.05, "#cfd6d3", { under: false, walls: false });
  prism(b, hood, EDGE, EDGE + 0.06, "#e9ebe8", { walls: false });
  hood.forEach((p, i) => {
    const q = hood[(i + 1) % hood.length], l = gap(p, q), nx = (q[1] - p[1]) / l, nz = -(q[0] - p[0]) / l;
    upright(b, p, q, EDGE, EDGE + 1, [nx, nz], "#ffffff", "jade");
    bar(b, p, q, 0.22, EDGE + 1, EDGE + 1.12, "#c9d3cf");
    bar(b, p, q, 0.12, EDGE - 0.05, EDGE + 0.03, "#c9d3cf");
    const c = lerp(p, [-117.5, 77], 0.13);
    if (!onRoad(...c)) prism(b, Array.from({ length: 12 }, (_, k) => [c[0] + Math.cos((k / 6) * Math.PI) * 0.42, c[1] + Math.sin((k / 6) * Math.PI) * 0.42]), GROUND, EDGE, "#eceeec", { under: false, top: false });
  });
  room.forEach((p, i) => {
    const q = room[(i + 1) % room.length];
    if (i === 2) { glazing(b, p, q, 2.4, EDGE, 1.8); return; } // 駅の側は、上だけガラスの出入口
    glazing(b, p, q, GROUND + 0.75, EDGE, 1.9);
    bar(b, p, q, 0.36, GROUND, GROUND + 0.75, "#d3d4d0");
  });
  prism(b, room, GROUND, GROUND + 0.1, "#cfccc3", { under: false });
  for (const [x, z] of [[-126.4, 75.5], [-125.2, 82.6]]) if (!onRoad(x, z)) b.box(x, GROUND, z, 1, 2.8, 4, "#cfd1ce", "panel", [2, 1.4]); // 石の袖壁
  for (let i = 0; i < 4; i++) b.box(-117.5, EDGE - 0.08, 72.6 + i * 2.9, 6, 0.06, 0.16, "#ffffff", "tube");
  b.box(-116.6, GROUND + 3.3, 77, 8, 0.5, 0.16, "#26343b"); // 案内の帯
}

/** 川崎駅の周りを b に積む。量が多いので、区切りごとに yield して数フレームに分ける。sign(文字の材質, 幅, 高さ, x, y, z, 表の向き [x, z]) で看板を付ける。 */
export function* kawasaki(b, sign, plate, onRoad) {
  b.charts = new Charts(CHARTED); // 駅の中の、焼いた明るさ
  const passage = [[-92, -23], [55, -23], [49.5, 1], [-92, 1]], north = rectangle(-83, 7, 87, 97);
  const strip = (points, w) => points.slice(1).map((q, i) => {
    const p = points[i], l = gap(p, q), u = ((q[1] - p[1]) / l) * (w / 2), v = (-(q[0] - p[0]) / l) * (w / 2), e = lerp(p, q, 1 + 1.2 / l), o = lerp(q, p, 1 + 1.2 / l);
    return [[o[0] + u, o[1] + v], [e[0] + u, e[1] + v], [e[0] - u, e[1] - v], [o[0] - u, o[1] - v]];
  });
  const toLefront = strip(shape.lefront, 5), toLazona = strip(shape.north, 6);
  const floors = [passage, north, PLAZA, ...shape.decks, ...toLefront, ...toLazona];

  // ---- デッキの床・手すり・柱 ----
  const MOUTHS = [[25, 29, 80, 84.5]]; // 下の道から階段が上がってくる所 [x0, x1, z0, z1]。柵を切る
  const railing = (points) => points.forEach((p, i) => {
    const q = points[(i + 1) % points.length], l = gap(p, q), n = Math.max(1, Math.round(l / 3)), turn = Math.sign(area(points)), nx = (turn * (q[1] - p[1])) / (l || 1), nz = (-turn * (q[0] - p[0])) / (l || 1);
    for (let k = 0; k < n && l > 0.1; k++) {
      const a = lerp(p, q, k / n), c = lerp(p, q, (k + 1) / n), m = lerp(a, c, 0.5), beyond = [m[0] + nx * 1.4, m[1] + nz * 1.4];
      if (floors.some((f) => f !== points && inside(beyond, f))) continue; // ほかのデッキや通路につながる所は開ける
      const mouth = MOUTHS.find(([x0, x1, z0, z1]) => Math.max(a[0], c[0]) > x0 && Math.min(a[0], c[0]) < x1 && m[1] > z0 && m[1] < z1), cuts = mouth ? [mouth[0], mouth[1]].map((x) => Math.max(0, Math.min(1, (x - a[0]) / (c[0] - a[0])))).sort((s, t) => s - t) : [1, 1];
      for (const [t0, t1] of [[0, cuts[0]], [cuts[1], 1]]) if (t1 - t0 > 0.02) {
        const [e, f] = [lerp(a, c, t0), lerp(a, c, t1)];
        upright(b, e, f, DECK, DECK + 1.05, [nx, nz], "#ffffff", "pane");
        bar(b, e, f, 0.09, DECK + 1.05, DECK + 1.14, STEEL);
        for (const g of t0 || mouth ? [e, f] : [e]) b.box(g[0], DECK, g[1], 0.07, 1.1, 0.07, STEEL);
      }
    }
  });
  for (const points of floors.slice(3)) {
    prism(b, points, DECK - 0.75, DECK, "#b9b6ae", { side: "#d5d8d5" });
    railing(points);
    yield;
  }
  // 線路と車道には柱を立てない
  const clear = (x, z) => (x > 11 || x < -50) && !onRoad(x, z);
  for (const points of [...shape.decks, ...toLazona]) {
    const xs = points.map((p) => p[0]), zs = points.map((p) => p[1]);
    for (let x = Math.min(...xs) + 2; x < Math.max(...xs); x += 9) for (let z = Math.min(...zs) + 2; z < Math.max(...zs); z += 9) {
      if (inside([x, z], points) && clear(x, z)) b.box(x, GROUND, z, 0.8, DECK - 0.75 - GROUND, 0.8, "#c9ccc9");
    }
  }

  yield;
  // ---- ルフロンへの連絡通路の屋根 ----
  shape.lefront.slice(1).forEach((q, i) => {
    const p = shape.lefront[i], n = Math.max(1, Math.round(gap(p, q) / 6)), l = gap(p, q), u = ((q[1] - p[1]) / l) * 2.3, v = (-(q[0] - p[0]) / l) * 2.3;
    bar(b, p, q, 5.4, DECK + 3, DECK + 3.16, "#8f7f70");
    for (let k = 0; k <= n; k++) {
      const c = lerp(p, q, k / n);
      for (const s of [-1, 1]) b.box(c[0] + u * s, DECK, c[1] + v * s, 0.14, 3, 0.14, STEEL);
      if (clear(...c)) b.box(c[0], GROUND, c[1], 1, DECK - 0.75 - GROUND, 1, "#c9ccc9");
    }
  });

  yield;
  // ---- 中央通路。ベージュの板の壁に大きな窓が並び、平らな屋根のまん中にかまぼこ形の屋根が載る ----
  const BEIGE = "#d9cfbd", TRIM = "#c9bfae", EAVES = 13;
  prism(b, passage, DECK - 0.9, DECK + 0.02, "#c9c5bb", { side: BEIGE });
  /** p から q への、通路の外の壁。表は (nx, nz) の側。doors は、階段やデッキへ出る所の番号。 */
  const facade = (p, q, normal, doors) => {
    const l = gap(p, q), n = Math.round(l / 8);
    upright(b, p, q, EAVES - 1.7, EAVES, normal, BEIGE, "panel", [n * 3, 1]);
    for (let i = 0; i < n; i++) {
      if (doors.includes(i)) continue;
      upright(b, lerp(p, q, i / n), lerp(p, q, (i + 1) / n), DECK - 0.9, DECK + 1.1, normal, BEIGE, "panel", [3, 1]);
      const [a, c, d, e] = [0, 0.13, 0.87, 1].map((t) => lerp(p, q, (i + t) / n));
      for (const [s, f] of [[a, c], [d, e]]) upright(b, s, f, DECK + 1.1, EAVES - 1.7, normal, BEIGE);
      upright(b, c, d, DECK + 1.1, DECK + 1.8, normal, "#9b9186", "louver", [6, 1]);
      glazing(b, c, d, DECK + 1.8, EAVES - 1.7, 3);
      bar(b, lerp(c, d, 0), lerp(c, d, 1), 0.1, DECK + 3.6, DECK + 3.7, "#8c8a84");
    }
    bar(b, p, q, 0.9, EAVES - 0.1, EAVES + 0.25, TRIM);
  };
  facade([7, -23], [55, -23], [0, -1], [2, 5]);
  facade([7, 1], [49.5, 1], [0, 1], [4]);
  for (const points of [[[-92, -23], [WELL.x0, -23], [WELL.x0, 1], [-92, 1]], [[WELL.x0, -23], [WELL.x1, -23], [WELL.x1, WELL.z0], [WELL.x0, WELL.z0]], [[WELL.x0, WELL.z1], [WELL.x1, WELL.z1], [WELL.x1, 1], [WELL.x0, 1]], [[WELL.x1, -23], [55, -23], [49.5, 1], [WELL.x1, 1]]]) prism(b, points, EAVES, EAVES + 0.2, "#978e83", { side: TRIM }); // 天窓の下はあける
  vault(b, 13, 50, -16, -6, EAVES + 0.2, 3.6, "#d2cbbd", "x");
  vault(b, -2, 12, -17.5, -4.5, EAVES + 0.2, 5.2, "#f4f5f2", "x");
  vault(b, -91, -3, -16, -6, EAVES + 0.2, 3.2, "#8e8679", "x");
  for (const x of [-27, -65]) b.box(x, EAVES + 3, -11, 6, 0.6, 5, "#4b5357"); // 天窓
  for (let x = 14; x <= 50; x += 9) for (const z of [-21, -1]) if (!onRoad(x, z)) b.box(x, GROUND, z, 1.1, DECK - 0.9 - GROUND, 1.1, "#c3bcae");
  upright(b, [54.9, -22.8], [49.6, 0.8], EAVES - 2.4, EAVES + 0.1, [0.976, 0.218], BEIGE);
  sign(plate("川崎駅　中央西口", { back: "#f4f5f3", ink: "#26302c", size: 58 }), 8, 1.9, 52.7, EAVES - 1.15, -11, [0.976, 0.218]);

  /** 西口の階段とエスカレーターの棟。p が地上の入口、q が通路につながる上の端。斜めの屋根の中央に、丸いガラスの筋が通る。 */
  const stairhall = (p, q, w, edge, [bay0, bay1]) => { // edge は通路の縁の z、bay0〜bay1 は壁をあけてある x の範囲
    const l = gap(p, q), u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], v = [u[1], -u[0]], at = (t, side) => [p[0] + u[0] * t + v[0] * side, p[1] + u[1] * t + v[1] * side];
    const LOW = 4.4, HIGH = EAVES + 0.4, h = (t) => (t < 3 ? LOW : LOW + ((HIGH - LOW) * (t - 3)) / (l - 3)), tilt = (HIGH - LOW) / (l - 3), k = Math.hypot(1, tilt);
    for (const s of [-1, 1]) for (const [t0, t1] of [[0, 3], [3, l]]) for (const o of [0, 0.35]) { // 内と外の壁
      const [a, c] = [at(t0, s * (w / 2 - o)), at(t1, s * (w / 2 - o))], f = [[a[0], GROUND, a[1]], [c[0], GROUND, c[1]], [c[0], h(t1), c[1]], [a[0], h(t0), a[1]]], n = [v[0] * s * (o ? -1 : 1), 0, v[1] * s * (o ? -1 : 1)];
      const g = (s > 0) === !o ? [f[1], f[0], f[3], f[2]] : f;
      const long = Math.max(1, Math.round((t1 - t0) / 3));
      b.face("panel", [g[0], g[1], g[2], g[0], g[2], g[3]], n, [[0, 0], [long, 0], [long, 2], [0, 0], [long, 2], [0, 2]], BEIGE);
    }
    /** 斜めの屋根の一枚。横は s0〜s1、上へ rise だけ浮かせる。 */
    const roof = (s0, s1, h0, h1, tint, kind = "plain") => {
      const f = [[3, s0, h0], [l, s0, h0], [l, s1, h1], [3, s1, h1]].map(([t, s, o]) => { const [x, z] = at(t, s); return [x, h(t) + o, z]; }), m = Math.hypot(s1 - s0, h1 - h0), side = -(h1 - h0) / m;
      const n = [-u[0] * (tilt / k) + v[0] * side, 1 / k, -u[1] * (tilt / k) + v[1] * side];
      b.face(kind, [f[0], f[1], f[2], f[0], f[2], f[3]], n, null, tint);
      b.face(kind, [f[0], f[2], f[1], f[0], f[3], f[2]], n.map((c) => -c), null, tint);
    };
    for (const s of [-1, 1]) { const [a, c] = [s * (w / 2), s * (w / 2 - 0.5)]; roof(Math.min(a, c), Math.max(a, c), 0.05, 0.05, TRIM); }
    roof(-w / 2 + 0.5, -1.5, 0, 0, "#93766f");
    roof(1.5, w / 2 - 0.5, 0, 0, "#93766f");
    for (let i = 0; i < 6; i++) { const [a, c] = [i, i + 1].map((j) => (j / 6) * Math.PI); roof(-Math.cos(a) * 1.5, -Math.cos(c) * 1.5, Math.sin(a) * 1.2, Math.sin(c) * 1.2, "#aeb0aa", i % 2 ? "plain" : "cream"); }
    const porch = [at(-3.4, -w / 2 + 1), at(-2.6, -w / 2), at(3.2, -w / 2), at(3.2, w / 2), at(-2.6, w / 2), at(-3.4, w / 2 - 1)];
    prism(b, porch, LOW - 1, LOW + 0.1, BEIGE, { side: BEIGE });
    prism(b, [at(l - 0.4, -w / 2), at(l, -w / 2), at(l, w / 2), at(l - 0.4, w / 2)], DECK + 2.6, HIGH, BEIGE);
    flight(b, at(3.5, 1.2), at(l, 1.2), w / 2 - 0.2, GROUND, DECK, "#a58f82");
    { const long = (DECK - GROUND) * Math.sqrt(3) + 4.28; escalator(b, { at: (d) => at(l + 0.3 - long + d, -1.9), out: v, long, y0: GROUND, y1: DECK }); }
    { // 上の端。棟は通路に斜めに付くので、間の三角の所に床を張り、開いた脇を壁でふさぐ
      const cross = (edge - q[1]) / v[1], T = l - 0.06, side = [-w / 2, cross], [e, f] = side.map((s) => at(T, s)), corner = [e[0], edge], out = Math.sign(e[1] - edge);
      prism(b, [e, f, [f[0], edge - out * 0.12], [corner[0], edge - out * 0.12]], DECK - 0.5, DECK - 0.002, "#c9c5bb");
      for (const [a, c] of [[at(l - 0.1, -w / 2 + 0.1), corner], [[Math.abs(bay0 - e[0]) < Math.abs(bay1 - e[0]) ? bay0 : bay1, edge], corner]]) if (gap(a, c) > 0.06) bar(b, a, c, 0.2, DECK - 0.9, EAVES - 1.7, BEIGE);
      const [k0, k1] = [bay0, bay1].map((x) => [x, edge]), far = at(l, w / 2), end = Math.abs(bay0 - far[0]) < Math.abs(bay1 - far[0]) ? k0 : k1;
      if ((far[0] - end[0]) * (e[0] - end[0]) > 0 && gap(far, end) > 0.3) bar(b, [far[0], edge], end, 0.2, DECK - 0.9, EAVES - 1.7, BEIGE);
      for (const [s0, s1] of [[-w / 2 + 0.2, -2.66], [-1.14, 1.2 - (w / 2 - 0.2) / 2], [1.2 + (w / 2 - 0.2) / 2, w / 2 - 0.2]]) if (s1 - s0 > 0.05) bar(b, at(l - 0.35, s0), at(l - 0.35, s1), 0.08, DECK - 0.5, DECK + 0.95, BEIGE); // 階段とエスカレーターの間の、落ちないための板
    }
    for (const s of [-1, 1]) for (const t of [l * 0.55, l * 0.75]) { const [a, c] = [at(t, s * (w / 2 + 0.02)), at(t + 0.5, s * (w / 2 + 0.02))]; upright(b, a, c, h(t) * 0.45, h(t) * 0.8, [v[0] * s, v[1] * s], "#4f5a60"); } // 細い窓
  };
  stairhall([58.5, -43], [51.5, -23.4], 7, -23, [47, 55]);
  stairhall([40.5, 18.5], [44.8, 1.2], 6.4, 1, [41, 49.5]);

  // 南へ伸びるデッキの、光を通す屋根
  const cover = [[26.8, -24], [25.4, -40], [24.2, -58], [23.2, -78], [22.6, -96], [24.8, -114], [29.6, -132]];
  cover.slice(1).forEach((q, i) => {
    const p = cover[i], l = gap(p, q), n = Math.round(l / 4.5), u = ((q[1] - p[1]) / l) * 3.6, v = (-(q[0] - p[0]) / l) * 3.6;
    bar(b, p, q, 7.4, DECK + 3.7, DECK + 3.78, "#ffffff", { kind: "cream", walls: false });
    for (const s of [-1, 1]) bar(b, [p[0] + u * s, p[1] + v * s], [q[0] + u * s, q[1] + v * s], 0.22, DECK + 3.45, DECK + 3.75, STEEL);
    for (let k = 0; k < n; k++) {
      const c = lerp(p, q, k / n);
      bar(b, [c[0] + u, c[1] + v], [c[0] - u, c[1] - v], 0.16, DECK + 3.4, DECK + 3.7, STEEL);
      if (k % 2 === 0) for (const s of [-1, 1]) b.box(c[0] + u * s, DECK, c[1] + v * s, 0.18, 3.5, 0.18, STEEL);
    }
  });

  yield;
  // ---- 線路の上の駅舎。南が改札のある棟、北がアトレ ----
  const LINE = "#e7e8e4";
  /** 四角い棟。faces は壁を見せる側。 */
  const block = (x0, x1, z0, z1, y0, y1, tint, kind, cell, roof, doors = {}) => { // doors は、面の番号ごとの開口 [から, まで, 上端]
    for (const [side, [p, q, n]] of [[[x0, z0], [x1, z0], [0, -1]], [[x0, z1], [x1, z1], [0, 1]], [[x0, z0], [x0, z1], [-1, 0]], [[x1, z0], [x1, z1], [1, 0]]].entries()) {
      const put = (from, to, low) => { if (side > 1 && to - from > 9) { const n = Math.round((to - from) / 6); for (let i = 0; i < n; i++) put(from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n, low); return; } const at = (t) => (side < 2 ? [t, p[1]] : [p[0], t]); if (to - from > 0.01 && y1 - low > 0.01) upright(b, at(from), at(to), low, y1, n, tint, kind, kind === "plain" ? null : [Math.max(1, Math.round((to - from) / cell[0])), Math.max(1, Math.round((y1 - low) / cell[1]))]); };
      const [from, to] = side < 2 ? [x0, x1] : [z0, z1];
      let t = from;
      for (const [a, c, top] of doors[side] ?? []) { const [e, f] = [Math.max(a, from), Math.min(c, to)]; put(t, e, y0); put(e, f, Math.max(y0, top)); t = f; }
      put(t, to, y0);
    }
    if (roof) prism(b, rectangle(x0, x1, z0, z1), y1 - 0.5, y1 - 0.4, roof, { walls: false, under: false });
  };
  const FRONT = [[-100, 10, 13]], WINGS = [[-41.3, -36.8, 9.4], [-23.3, -19.5, 9.4], [-8.2, -3.8, 9.4]]; // 通路に面した側と、南のホームへ下りる階段の口
  block(-91.9, 4.9, -65.9, -23.2, SLAB, 9.4, BEIGE, "board", [4, 3], null, { 0: WINGS, 1: FRONT });
  block(-91.7, 4.7, -65.7, -23.4, 9.4, 11.8, "#dfe4e4", "ribbon", [3.4, 2.4], null, { 1: FRONT });
  block(-91.9, 4.9, -65.9, -23.2, 11.8, 16.8, BEIGE, "panel", [6, 5], "#7d6158", { 1: FRONT });
  b.box(-28, 16.4, -44, 14, 0.6, 7, "#b0563f");
  b.box(-50, 16.4, -50, 16, 1.4, 24, "#544d4d");
  for (const [x, z, w, d, h] of [[-65, -42, 8, 14, 2.2], [-66, -56, 8, 8, 1.6], [-66, -30, 6, 5, 1.8], [-80, -30, 14, 6, 1.4]]) b.box(x, 16.4, z, w, h, d, "#b9bab4");
  yield;
  const NORTHERN = [[-19, -8, 9.6]];
  block(-54, 4.9, 3, 87, SLAB, 9.6, LINE, "board", [4, 3], null, { 0: FRONT, 1: NORTHERN, 2: [...FRONT, [46.9, 51.1, 9.6]] }); // 最後の開口はアトレ改札
  block(-53.8, 4.7, 3.2, 86.9, 9.6, 11.6, "#dfe4e4", "ribbon", [3.4, 2], null, { 0: FRONT });
  block(-54, 4.9, 3, 87, 11.6, 17, LINE, "board", [6, 5.4], null, { 0: FRONT });
  for (const [x0, x1, z0, z1] of [[-54, -18, 3, 87], [1, 4.9, 3, 87], [-18, 1, 3, 17], [-18, 1, 85, 87]]) prism(b, rectangle(x0, x1, z0, z1), 16.5, 16.6, "#b7b9b5", { walls: false }); // 丸い大屋根の下は、改札の中まで吹き抜け
  vault(b, -18, 1, 17, 85, 16.6, 3.4, "#e3e8ea", "z");
  for (let i = 0; i < 16; i++) b.box(-26 - (i % 4) * 7, 16.6, 22 + Math.floor(i / 4) * 16, 4.4, 1.6 + (i % 3) * 0.5, 9, ["#b4b8b7", "#9da3a3", "#c6c5bd"][i % 3]);
  block(-91.9, -54, 3, 85.9, SLAB, 14.5, LINE, "board", [6, 5.4], "#a6a69f", { 0: FRONT, 1: [[-91.9, -83.1, 10.6]], 2: [[76.1, 85.9, 10.6]], 3: [[3, 86, 14]] });
  // 北口東の階段とエスカレーターを上がった所の、駅ビルの角の広間
  prism(b, rectangle(-91.9, -90.4, 80.32, 85.9), DECK - 0.5, DECK - 0.004, "#a9a69f"); // エスカレーターの通る所はあけておく
  prism(b, rectangle(-91.9, -83, 76, 86), 10.45, 10.6, "#eceeed");
  bar(b, [-83.05, 76], [-83.05, 86.9], 0.2, DECK - 0.4, 10.5, "#eceeed");
  bar(b, [-91.8, 76.05], [-83, 76.05], 0.2, DECK - 0.4, 10.5, "#eceeed");
  for (const x of [-89.6, -85.6]) for (const z of [78.5, 82.5]) b.box(x, 10.42, z, 1.8, 0.05, 0.3, "#ffffff", "tube");
  b.box(-79, 14.1, 47, 20, 0.5, 46, "#a08f74");
  for (let z = 26; z < 74; z += 9) b.box(-61, 14.1, z, 6, 2, 6, "#b4b8b7");

  yield* interior(b, sign, onRoad);
  yield;
  // ---- 東側のアトレ。横の細い目地が入った白い壁、線路沿いに長い低い棟 ----
  const X0 = -92, X1 = -130, Z0 = -73, Z1 = 67, LID = 16.8;
  block(X1, X0, Z0, Z1, 5.6, LID, "#e9e9e6", "board", [6, 5.6], "#a9a69c", { 3: [[-23.3, 1.2, 13]] });
  const GATE = [-24.4, 2.4], LINTEL = GROUND + 3.7; // 中央東口の改札の開口
  { // 1階のガラス。開口の所だけあける
    const [x0, x1, z0, z1] = [X1 + 0.2, X0 - 0.2, Z0 + 0.2, Z1 - 0.2];
    for (const [p, q, n, y = GROUND] of [[[x0, z0], [x1, z0], [0, -1]], [[x0, z1], [x1, z1], [0, 1]], [[x1, z0], [x1, z1], [1, 0]], [[x0, z0], [x0, GATE[0]], [-1, 0]], [[x0, GATE[1]], [x0, z1], [-1, 0]], [[x0, GATE[0]], [x0, GATE[1]], [-1, 0], LINTEL]]) upright(b, p, q, y, 5.6, n, "#c9d0d0", "glass", [Math.round(gap(p, q) / 3), y > GROUND ? 1 : 2]);
  }
  for (let z = Z0 + 3.5; z < Z1; z += 7) if (z < -27 || z > 5) b.box(X1 + 0.1, GROUND, z, 0.7, 6.2, 0.9, "#dcdcd7");
  for (const [z0, z1] of [[Z0, -27], [5, Z1]]) { // 1階の上の庇と、上の階の横長の窓
    prism(b, rectangle(X1 - 2.2, X1, z0, z1), 4.7, 5.3, "#e2e4e1", { side: "#f1f2ef" });
    const [a, c] = z0 === Z0 ? [z0 + 4, z1 - 6] : [z0 + 8, 40];
    upright(b, [X1 - 0.04, a], [X1 - 0.04, c], 8.4, 10.2, [-1, 0], "#cdd6d8", "ribbon", [Math.round((c - a) / 3.4), 1]);
  }
  // 北の角のガラスの出窓
  const [g0, g1] = [46, Z1 + 0.5];
  for (const [p, q, n] of [[[X1 - 1.3, g0], [X1 - 1.3, g1], [-1, 0]], [[X1 - 1.3, g1], [X1 + 14, g1], [0, 1]], [[X1 - 1.3, g0], [X1, g0], [0, -1]]]) upright(b, p, q, 6.2, 14.6, n, "#dfeaec", "glass", [Math.max(1, Math.round(gap(p, q) / 3)), 3]);
  prism(b, rectangle(X1 - 1.3, X1 + 14, g0, g1), 6, 6.2, "#d5d8d5");
  prism(b, rectangle(X1 - 1.6, X1 + 14, g0, g1 + 0.3), 14.6, LID + 0.2, "#eeeeea");
  const atre = logo("atre.svg", 512, 192, (g, image) => g.drawImage(image, 52, 0, 408, 192));
  upright(b, [X1 - 1.65, g0], [X1 - 1.65, g1], 15.35, 16.15, [-1, 0], "#7f8f96", "ribbon", [7, 1]); // 文字の後ろを通る細い帯窓
  // 角の帯に、左から駅名、アトレの順に並ぶ切り文字。会社の標章は入れない
  sign(kawasakiName(), 12, 2, X1 - 1.8, 15.8, 50.7, [-1, 0], true);
  sign(atre, 5.6, 2.1, X1 - 1.8, 15.8, 60.2, [-1, 0], true);
  sign(atre, 5.6, 2.1, X1 + 6, 15.7, Z1 + 0.9, [0, 1]);
  sign(atre, 8, 3, -88.6, 41.2, -46, [-1, 0]); // 駐車場の塔
  // 屋上の設備と庭
  for (const [x, z, w, d, h] of [[-104, -52, 14, 22, 3.2], [-112, -20, 10, 22, 2.4], [-104, 4, 12, 10, 3], [-116, 60, 14, 5, 2.6]]) b.box(x, LID - 0.4, z, w, h, d, "#b9bdbb");
  prism(b, rectangle(-124, -96, 14, 56), LID - 0.38, LID - 0.3, "#7a6a55", { walls: false, under: false });
  prism(b, rectangle(-122, -106, 20, 34), LID - 0.28, LID - 0.24, "#4f8a72", { walls: false, under: false });
  prism(b, rectangle(-116, -100, 38, 54), LID - 0.28, LID - 0.24, "#64803f", { walls: false, under: false });
  for (const [x, z] of [[-103, 40], [-110, 44], [-104, 50], [-114, 51], [-99, 30], [-121, 40]]) {
    const part = b.part("plain"), begin = part.position.length;
    b.tree(x, z, 2.6, "#58783a");
    for (let i = begin + 1; i < part.position.length; i += 3) part.position[i] += LID - 0.3;
  }
  for (const s of [X1 + 0.2, X1 + 2.6]) for (let z = 8; z < 64; z += 5) b.box(s, LID - 0.4, z, 0.16, 3, 0.16, "#f1f2ef");
  prism(b, rectangle(X1, X1 + 2.8, 8, 64), LID + 2.6, LID + 2.75, "#ffffff", { kind: "cream", walls: false });
  // 中央東口。ガラスの大きな開口
  hollow(b, [-130.65, -129.95], [-27, 5], [GROUND, GROUND + 18], GATE, LINTEL, [[-1, 0.7]], "#f0f2f1");
  // 地上から天井までガラス張り。奥の明るい通路が見え、扉の前には段差が無い
  hollow(b, [-132.4, -130], [-25, 3], [GROUND, GROUND + 11.6], GATE, LINTEL, [[-1, 2.4]], "#aeb4b2"); // 線路の曲がりで真ん中が膨らむので、絵より控える
  sign(plate("", { back: "#d8d5c9" }), 27, 6.2, -133.1, GROUND + 7.6, -11, [-1, 0]);
  for (let x = -25; x < 3; x += 3.5) b.box(-133.5, 10.4, x + 1.7, 0.1, 0.12, 2.6, "#ffffff", "tube");
  glazing(b, [-134.1, -25], [-134.1, 3], 3.4, 11.2, 2.3, "jade"); // 下は、改札へ入る開口
  for (const y of [3.4, 7.2]) bar(b, [-134.1, -25], [-134.1, 3], 0.14, y, y + 0.14, FRAME);

  yield;
  // ---- 東口の大屋根。地上は柱だけの広場で、階段は駅ビルの中にある。縁はガラスの深い箱、裏は暗い細い板 ----
  const hood = rectangle(-162, -127, -33, 16);
  prism(b, hood, 14.3, 14.4, "#ffffff", { kind: "green", walls: false, under: false });
  hood.forEach((p, i) => { // 縁のガラス
    const q = hood[(i + 1) % 4], l = gap(p, q), n = Math.round(l / 3.5), nx = -(q[1] - p[1]) / l, nz = (q[0] - p[0]) / l;
    upright(b, p, q, 11.2, 14.4, [-nx, -nz], "#ffffff", "jade");
    for (let k = 0; k <= n; k++) { const c = lerp(p, q, k / n); b.box(c[0], 11.2, c[1], 0.06, 3.2, 0.06, "#9fb5ae"); }
    for (const y of [11.12, 14.36]) bar(b, p, q, 0.16, y, y + 0.1, "#c4d3ce");
  });
  prism(b, hood, 11.36, 11.4, "#33302d", { walls: false });
  for (let z = -32.6; z < 16; z += 0.6) b.box(-144.5, 11.18, z, 34.4, 0.16, 0.13, "#4b4641"); // 天井の細い板
  for (let x = -159; x < -128; x += 5) for (let z = -29.5; z < 15; z += 5.4) for (const d of [-0.35, 0.35]) b.box(x + d, 11.12, z, 0.42, 0.08, 0.42, "#ffffff", "tube");
  for (let z = -33; z <= 16.1; z += 3.5) bar(b, [-162, z], [-127, z], 0.22, 13.9, 14.3, STEEL);
  for (let x = -162; x <= -126.9; x += 5) bar(b, [x, -33], [x, 16], 0.3, 13.6, 14, STEEL);
  const round = (x, z, r, y0, y1) => prism(b, Array.from({ length: 14 }, (_, i) => [x + Math.cos((i / 7) * Math.PI) * r, z + Math.sin((i / 7) * Math.PI) * r]), y0, y1, "#eef0ee", { under: false, top: false });
  for (const z of [-30.5, 13.5]) for (let x = -160; x < -131; x += 5.6) if (!onRoad(x, z)) round(x, z, 0.42, GROUND, 11.2);
  for (const z of [-19, -8.5, 2]) if (!onRoad(-159.5, z)) round(-159.5, z, 0.42, GROUND, 11.2);
  // 広場に立つ、白い板張りのエレベーターの上屋と、地図の板
  b.box(-141, GROUND, -40.5, 6.4, 3.3, 5, "#eef0ee", "panel", [1.6, 1.6]);
  b.box(-144.25, GROUND + 0.2, -40.5, 0.08, 2.5, 3.2, "#9fc0c0");
  b.box(-144.28, GROUND + 2.5, -40.5, 0.08, 0.5, 3.3, "#4d5254");
  for (const z of [-22, -19.6]) { b.box(-137, GROUND, z, 0.2, 2.5, 2.1, "#1f5b4a"); b.box(-137.12, GROUND + 0.5, z, 0.05, 1.7, 1.7, "#dfe8df"); }

  yield;
  // ---- アゼリアの入口：ガラス張りの上屋 ----
  shape.azalea.forEach((points, n) => {
    const turn = Math.sign(area(points)), top = n ? 3.6 : 4.4, xs = points.map((p) => p[0]), zs = points.map((p) => p[1]);
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length], l = gap(p, q);
      if (Math.abs(q[0] - p[0]) < l * 0.5 && l > 4) { // 線路と平行な面は人が出入りする。上だけガラス
        glazing(b, p, q, 2.6, top, 1.6);
        return;
      }
      glazing(b, p, q, GROUND, top, 1.6);
    });
    prism(b, points, top, top + 0.1, "#ffffff", { kind: "pane", walls: false, under: false });
    for (let x = x0; x <= x1 + 0.01; x += 2.2) { // 屋根の桟
      const span = [];
      for (let z = z0 - 0.5; z <= z1 + 0.5; z += 0.25) if (inside([x + 0.01, z], points)) span.push(z);
      if (span.length > 4) bar(b, [x, span[0]], [x, span.at(-1)], 0.14, top - 0.14, top + 0.04, STEEL);
    }
    points.forEach((p, i) => { const q = points[(i + 1) % points.length]; bar(b, p, q, 0.35, top, top + 0.4, "#f4f6f5"); });
    const TOP = GROUND + 0.12, { x0: hx0, x1: hx1, z0: hz0, z1: hz1 } = VOID;
    const well = [[hx1, hz1], [hx1, hz0], [hx0, hz0], [hx0, hz1]], cut = Math.sign(area(well)) === turn ? [well[0], well[3], well[2], well[1]] : well; // 天窓は、床の輪郭から切り込んで抜く
    if (turn) prism(b, n ? points : [...points, ...cut, cut[0], points.at(-1)], GROUND, TOP, "#dad7cf", { under: false });
    if (!n) well.forEach((p, i) => glazing(b, p, well[(i + 1) % 4], TOP, TOP + 1.05, 2.4)); // 吹き抜けのまわりの柵
  });
  // 中央東口の前の、地下街への主な降り口。三方をガラスで囲う
  { const { x0, x1, z0, z1 } = MAIN;
    for (const [p, q] of [[[x0, z0 - 0.1], [x1 - 0.4, z0 - 0.1]], [[x0, z1 + 0.1], [x1 - 0.4, z1 + 0.1]], [[x0 - 0.1, z0], [x0 - 0.1, z1]]]) { bar(b, p, q, 0.24, GROUND, GROUND + 0.35, "#d9d6cc"); glazing(b, p, q, GROUND + 0.35, 3.1, 1.7); bar(b, p, q, 0.3, 3.1, 3.5, "#26302c"); }
    const letters = azaleaLetters("#e9efe9");
    sign(letters, 2.2, 0.36, x0 - 0.27, 3.3, (z0 + z1) / 2, [-1, 0]); sign(letters, 2.2, 0.36, (x0 + x1) / 2, 3.3, z0 - 0.27, [0, -1]); sign(letters, 2.2, 0.36, (x0 + x1) / 2, 3.3, z1 + 0.27, [0, 1]);
  }
  // 駅を向いた屋根の縁に立つ、金属の切り文字。裏からは逆向きに見える
  const letters = azaleaLetters("#2f3538");
  letters.side = THREE.DoubleSide;
  sign(letters, 5, 1.46, -157.6, 5.45, 2.6, [1, 0]);
  // 広場の周りにある、地下街への小さな階段の上屋
  const small = azaleaMark(), frosted = azaleaLetters("rgba(240, 248, 246, 0.8)"); // 端の板と、横のガラスのすりガラスの文字
  for (const [p0, q0] of shape.stairs) {
    const real = Object.values(STAIRS).find(({ top, foot }) => [top, foot].some((c) => gap(c, p0) < 1)), base = real?.drop ?? 0; // real は、歩いて下りられる階段
    const l = gap(p0, q0), p = lerp(p0, q0, -0.8 / l), q = lerp(p0, q0, 1 + 0.8 / l), u = (q[1] - p[1]) / gap(p, q), v = -(q[0] - p[0]) / gap(p, q), w = 1.9;
    for (const s of [-1, 1]) glazing(b, [p[0] + u * s * w, p[1] + v * s * w], [q[0] + u * s * w, q[1] + v * s * w], GROUND + base, 2.5 + base, 1.8);
    bar(b, p, q, w * 2 + 0.7, 2.5 + base, 2.7 + base, "#eef1f0");
    if (!real) bar(b, p0, q0, 3, GROUND + 0.04, GROUND + 0.06, "#1a1c1d", { under: false });
    if (!real) for (let i = 0; i < 7; i++) bar(b, lerp(p0, q0, i * 0.09), lerp(p0, q0, i * 0.09 + 0.05), 2.9, GROUND + 0.07, GROUND + 0.08, new THREE.Color("#a5a49e").multiplyScalar(1 - i / 7.5), { under: false });
    const ux = (q[0] - p[0]) / gap(p, q), uz = (q[1] - p[1]) / gap(p, q);
    sign(small, 1.8, 0.6, p[0] - ux * 0.05, 2.15 + base, p[1] - uz * 0.05, [-ux, -uz]);
    sign(small, 1.8, 0.6, q[0] + ux * 0.05, 2.15 + base, q[1] + uz * 0.05, [ux, uz]);
    const [mx, mz] = lerp(p, q, 0.5);
    for (const s of [-1, 1]) sign(frosted, 2.6, 0.76, mx + u * s * (w + 0.06), 0.5 + base, mz + v * s * (w + 0.06), [u * s, v * s]);
  }

  yield;
  // ---- 北口の通路 ----
  prism(b, north, DECK - 0.4, INNER, "#a9a69f", { side: "#d8dad7", kind: "pavers", sideKind: "plain", size: 2.4 });
  for (const [x0, x1, z] of [[-83, -18.6, 87], [4.8, 7, 87], [-83, 7, 97]]) glazing(b, [x0, z], [x1, z], INNER, 10.4, 2.5);
  for (let x = -80; x < 6; x += 5) b.box(x, 10.32, 92, 2.4, 0.06, 0.3, "#ffffff", "tube");
  prism(b, rectangle(-84, 8, 86.4, 97.6), 10.4, 10.8, "#dfe3e2");
  // 階段を上がった所。通路と同じ床と屋根が続く
  prism(b, rectangle(-90.5, -84, 84.2, 97.6), 10.4, 10.8, "#dfe3e2");
  prism(b, rectangle(-90.5, -83, 76, 97), DECK - 0.02, DECK + 0.015, "#a9a69f", { kind: "pavers", sideKind: "plain", side: "#d8dad7", size: 2.4, under: false });
  for (const [p, q] of [[[-90.4, 85.6], [-90.4, 97]], [[-90.4, 97], [-83, 97]]]) glazing(b, p, q, DECK, 10.4, 2.5);
  for (const x of [-88.5, -85.5]) b.box(x, 10.32, 92, 2.4, 0.06, 0.3, "#ffffff", "tube");
  yield* northGate(b, sign, atre, onRoad);
  // ラゾーナへの橋の屋根と、途中の丸いガラス屋根
  shape.north.slice(1).forEach((q, i) => {
    const p = shape.north[i], l = gap(p, q), n = Math.max(1, Math.round(l / 6)), u = ((q[1] - p[1]) / l) * 2.7, v = (-(q[0] - p[0]) / l) * 2.7;
    bar(b, p, q, 6.2, DECK + 3.4, DECK + 3.5, "#ffffff", { kind: "pane", under: false });
    for (let k = 0; k <= n; k++) {
      const c = lerp(p, q, k / n);
      for (const s of [-1, 1]) b.box(c[0] + u * s, DECK, c[1] + v * s, 0.14, 3.4, 0.14, STEEL);
      bar(b, [c[0] + u, c[1] + v], [c[0] - u, c[1] - v], 0.14, DECK + 3.25, DECK + 3.42, STEEL);
    }
  });
  const [cx, cz] = [31, 85], R = 6;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 16; i++) {
    const at = (a, h) => { const t = (a / 16) * Math.PI * 2, f = (h / 4) * (Math.PI / 2); return [cx + Math.cos(t) * Math.cos(f) * R, DECK + 3.5 + Math.sin(f) * 3, cz + Math.sin(t) * Math.cos(f) * R]; };
    const [p, q, r, s] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
    b.face("pane", [p, r, q, p, s, r], [0, 1, 0], null, "#ffffff");
    if (!j) bar(b, [p[0], p[2]], [q[0], q[2]], 0.25, DECK + 3.3, DECK + 3.6, STEEL);
  }
  flight(b, [27, 60], [27, 82.3], 4, GROUND, DECK); // 西口北バス乗り場へ
  prism(b, rectangle(25, 29, 82.25, 83), DECK - 0.4, DECK - 0.004, "#b9b6ae", { side: "#d5d8d5" }); // 斜めのデッキの縁との間

  yield;
  // ---- バス乗り場などの上屋 ----
  for (const points of shape.roofs) {
    const size = Math.abs(area(points)), xs = points.map((p) => p[0]), zs = points.map((p) => p[1]), y = size > 900 ? 4.6 : ROOF;
    prism(b, points, y, y + 0.28, "#e9ecea", { side: "#f5f7f6" });
    if (shape.stands.some(({ curb }) => inside(along(curb, 20, 1.8).at, points))) continue; // 乗り場の柱は、下で縁にそろえて立てる
    const step = size > 900 ? 11 : 6;
    for (let x = Math.min(...xs) + 1; x < Math.max(...xs); x += step) for (let z = Math.min(...zs) + 1; z < Math.max(...zs); z += step) if (inside([x, z], points)) b.box(x, GROUND, z, 0.24, y - GROUND, 0.24, "#b8bfbe");
  }
  yield;
  // ---- 西口のバス乗り場。歩道と縁石、停車枠、標柱。形は道路と上屋の位置に合わせた推定 ----
  const FLOOR = GROUND + 0.15, PAINT = "#e3e5e2";
  /** 縁石。p, q は縁の両端。 */
  const curbs = (points, closed) => points.forEach((p, i) => { if (i || closed) bar(b, points.at(i - 1), p, 0.3, GROUND, FLOOR + 0.02, "#d3d4cf", { under: false }); });
  /** 車道の線。曲がった縁に沿うように、短く区切る。 */
  const stripe = (curb, s0, s1, side, w = 0.15) => { for (let s = s0, n = Math.max(1, Math.round((s1 - s0) / 3)), k = 0; k < n; k++, s += (s1 - s0) / n) bar(b, along(curb, s, side).at, along(curb, s + (s1 - s0) / n, side).at, w, GROUND, GROUND + 0.05, PAINT, { under: false, walls: false }); };
  const pole = logo(null, 256, 384, (g) => {
    g.fillStyle = "#f4f5f2"; g.fillRect(0, 0, 256, 384);
    g.fillStyle = "#2a62a8"; g.fillRect(0, 0, 256, 112);
    g.textAlign = "center";
    write(g, "のりば", 128, 60, "bold 66px", "#ffffff", 236);
    g.fillStyle = "#b9bfc0"; for (let y = 146; y < 350; y += 26) g.fillRect(28, y, 200, 8);
  });
  for (const { curb, rest, bays, lane } of shape.stands) {
    const length = curb.slice(1).reduce((n, p, i) => n + gap(curb[i], p), 0), LONG = 12.5;
    prism(b, [...curb, ...rest], GROUND, FLOOR, "#e6e3da", { kind: "pavers", size: 2.4, side: "#c3c4bf", sideKind: "plain", under: false });
    curbs(curb);
    for (let s = 1; s < length; s += 6) {
      const { at } = along(curb, s, 1.8);
      if (shape.roofs.some((points) => inside(at, points))) b.box(at[0], FLOOR, at[1], 0.2, ROOF - FLOOR, 0.2, "#b8bfbe");
    }
    for (let s = 0; lane && s < length - 3; s += 6) stripe(curb, s, s + 3, -lane); // 停車する車線と、追い越す車線の境
    for (const middle of bays) {
      const [back, front] = [middle - LONG / 2, middle + LONG / 2];
      for (const side of [-0.35, -2.95]) stripe(curb, back, front, side);
      for (const s of [back, front]) bar(b, along(curb, s, -0.35).at, along(curb, s, -2.95).at, 0.15, GROUND, GROUND + 0.05, PAINT, { under: false, walls: false });
      const { at: [x, z], way: [u, v] } = along(curb, front - 1, 0.75), wide = [[x + v * 0.3, z - u * 0.3], [x - v * 0.3, z + u * 0.3]];
      b.box(x, FLOOR, z, 0.42, 0.1, 0.42, "#6f7678");
      b.box(x, FLOOR, z, 0.07, 1.5, 0.07, "#8d9391");
      bar(b, ...wide, 0.05, FLOOR + 1.3, FLOOR + 2.2, "#8d9391");
      for (const s of [1, -1]) sign(pole, 0.6, 0.9, x + u * s * 0.03, FLOOR + 1.75, z + v * s * 0.03, [u * s, v * s]);
    }
  }
  for (const points of shape.islands) { // ロータリーの中の、植え込みの島
    prism(b, points, GROUND, FLOOR, "#54703c", { under: false });
    curbs(points, true);
  }
  yield;
  yield* lazona(b, sign, onRoad);
  yield;
  yield* azalea(b, lamplit, sign);

  yield;
  // ---- ルフロンの正面。ロゴは Wikimedia Commons の公有のもの。無いものは似た文字で描く ----
  const face = [0, 1], wall0 = -159.95;
  sign(logo("yodobashi.svg", 1024, 130), 14.5, 1.85, -180.2, 42.6, -159, face);
  /** 左の壁に縦に並ぶ店の名前。左端をそろえる。 */
  const shop = (material, w, h, y) => sign(material, w, h, -186.7 + w / 2, GROUND + y, wall0, face);
  shop(logo(null, 1000, 110, (g) => { write(g, "カワスイ", 0, 58, "bold 104px", "#1f9e86", 500); write(g, "川崎水族館", 450, 66, "bold 78px", "#8f989b", 440); }), 12.5, 1.4, 32.6);
  shop(logo("life.svg", 780, 200, (g, image) => { // 四つ葉は Commons の画像、文字は写真に合わせて描く
    g.drawImage(image, 0, 0, 410, 326, 0, 0, 252, 200);
    write(g, "LIFE", 262, 108, "900 168px Arial Black, Arial,", "#ee5a2a", 510);
  }), 6.2, 1.6, 30.6);
  shop(logo("xebio.png", 900, 190, (g, image) => {
    write(g, "SUPER", 60, 70, "italic bold 84px Arial,", "#1d4fa8", 330);
    write(g, "SPORTS", 0, 146, "italic bold 84px Arial,", "#d0263a", 370);
    for (const [x, y] of [[0, 0], [5, 0], [0, 4], [5, 4]]) g.drawImage(image, 56, 0, 368, 193, 415 + x, y - 4, 368, 190); // 遠くからも読めるよう、線を太らせる
  }), 8.2, 1.73, 28.8);
  shop(logo(null, 1000, 120, (g) => write(g, "DECO HOME", 0, 64, "900 122px Arial Black, Arial,", "#ee5a2a", 990)), 10.6, 1.3, 26.9);
  shop(logo(null, 640, 120, (g) => {
    g.strokeStyle = "#3b9cd0"; g.lineWidth = 14; g.strokeRect(10, 40, 52, 72); g.strokeRect(76, 58, 40, 54);
    write(g, "パシオス", 136, 64, "bold 112px", "#3b9cd0", 500);
  }), 6.7, 1.26, 25);
  shop(logo("montbell.svg", 1040, 208), 7.4, 1.5, 23);
  shop(logo("nishimatsuya.png", 478, 123), 4.9, 1.26, 21.1);
  // 開口に吊るす「Le FRONT」。Commons の黒い文字を、写真に合わせて白と橙に塗り直す
  sign(logo("lefront.png", 800, 330, (g, image) => {
    g.imageSmoothingQuality = "high";
    g.drawImage(image, 22, 28, 160, 38, 20, 0, 760, 181);
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = "#fff"; g.fillRect(0, 0, 800, 330);
    g.fillStyle = "#f0792a"; g.beginPath(); g.moveTo(195, 108); g.lineTo(300, 62); g.lineTo(330, 90); g.lineTo(240, 122); g.fill();
    g.globalCompositeOperation = "source-over";
    write(g, "ルフロン", 215, 262, "bold 120px", "#ffffff", 420);
  }), 8.6, 3.55, -142.9, 20, -166, face);

  // ---- ルフロンの前のデッキと、赤い彫刻、街路樹 ----
  const front = [[-194.6, -160], [-157.2, -160.4], [-157.2, -163.2], [-126.6, -164], [-126.6, -153.6], [-194.6, -153.6]];
  prism(b, front, DECK - 1.1, DECK, "#c8c6be", { side: "#eef0ee" });
  for (const [p, q, n] of [[[-194.6, -153.6], [-126.6, -153.6], [0, 1]], [[-194.6, -160], [-194.6, -153.6], [-1, 0]]]) {
    upright(b, p, q, DECK, DECK + 1.05, n, "#ffffff", "pane");
    bar(b, p, q, 0.09, DECK + 1.05, DECK + 1.14, STEEL);
    for (let i = 0, k = Math.round(gap(p, q) / 3); i <= k; i++) { const c = lerp(p, q, i / k); b.box(c[0], DECK, c[1], 0.07, 1.1, 0.07, STEEL); }
  }
  for (let x = -192; x < -128; x += 9) if (!onRoad(x, -154.6)) b.box(x, GROUND, -154.6, 0.8, DECK - 1.1 - GROUND, 0.8, "#dcdfdd");
  const [sx, sz] = [-139, -146];
  prism(b, Array.from({ length: 16 }, (_, i) => [sx + Math.cos((i / 8) * Math.PI) * 4.2, sz + Math.sin((i / 8) * Math.PI) * 2.6]), GROUND, GROUND + 0.45, "#6f7476", { under: false });
  // 三日月のようにねじれた2枚の帯
  for (const [dx, from, to, lean] of [[-1.5, 0.75, 1.62, 0.3], [1.2, -0.55, 1.25, -0.35]]) {
    const at = (t, s) => { const a = (from + (to - from) * t) * Math.PI, w = 1.15 * Math.sin(Math.PI * Math.min(0.99, Math.max(0.02, t))) ** 0.7, r = 2.3 + s * w * 0.78; return [sx + dx + Math.cos(a) * r, GROUND + 3.4 + Math.sin(a) * r, sz + s * w * (0.6 + lean) + Math.cos(a * 0.7) * 0.7]; };
    for (let i = 0; i < 22; i++) {
      const [p, q, r, s] = [at(i / 22, -1), at((i + 1) / 22, -1), at((i + 1) / 22, 1), at(i / 22, 1)], a = (from + ((to - from) * (i + 0.5)) / 22) * Math.PI, n = [-Math.cos(a) * 0.6, -Math.sin(a) * 0.6, 0.8];
      b.face("plain", [p, q, r, p, r, s], n, null, "#e8432a");
      b.face("plain", [p, r, q, p, s, r], n.map((v) => -v), null, "#d63a24");
    }
  }
  for (const [x, size, tint] of [[-200, 4.6, "#5c8a3a"], [-190, 5, "#4f7d34"], [-181, 4.7, "#5c8a3a"], [-171, 4.4, "#548236"], [-161, 5, "#4f7d34"], [-151, 4.8, "#5c8a3a"]]) {
    if (onRoad(x, -147)) continue;
    const part = b.part("plain"), begin = part.position.length;
    b.tree(x, -147, size, tint);
    for (const [dx, dz, k] of [[1.6, 0.8, 0.82], [-1.7, -0.5, 0.8], [0.3, -1.6, 0.9], [-0.4, 1.5, 0.74]]) b.tree(x + dx, -147 + dz, size * k, tint);
    for (let i = begin + 1; i < part.position.length; i += 3) part.position[i] += GROUND;
  }

  // ---- 東芝のビルの看板 ----
  const toshiba = logo("toshiba.svg", 1024, 156);
  sign(toshiba, 14.6, 2.22, 127.43, GROUND + 66.3, -86.25, [-0.7579, 0.6524]);
  sign(toshiba, 14.6, 2.22, 179.25, GROUND + 66.3, -138.25, [-0.6242, -0.7813]);
}
