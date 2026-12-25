// 川崎駅の周り。中央通路のかまぼこ屋根、東口の大屋根と階段、アゼリア（地下街）のガラスの入口、
// ルフロン・ラゾーナ・川崎タワーへ続く歩行者デッキ、北口の通路とバス乗り場の屋根。
// 座標は x = 線路からの横位置（左が正）、y = 高さ、z = 駅の中心からの距離。形は OSM と航空写真から、高さは見た目からの推定。
import * as THREE from "three";
import shape from "./plaza-data.js?v=29";

const GROUND = -0.6, DECK = 6.4, ROOF = 3.4; // ROOF はバス乗り場の上屋の高さ
export const STEEL = "#e3e7e7", STONE = "#c3c4bf", FRAME = "#d9dedd";

/** app/logos の画像を描く板。画像が届いたら draw(g, 画像) で描く。draw が無ければ全体に広げる。 */
function logo(file, width, height, draw = (g, image) => g.drawImage(image, 0, 0, width, height)) {
  const canvas = Object.assign(document.createElement("canvas"), { width, height }), map = new THREE.CanvasTexture(canvas), g = canvas.getContext("2d");
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  if (file) {
    const image = new Image();
    image.onload = () => { draw(g, image); map.needsUpdate = true; };
    image.src = new URL(`logos/${file}?v=1`, import.meta.url);
  } else draw(g);
  return new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, color: new THREE.Color().setScalar(0.9) });
}
const write = (g, text, x, y, font, fill, width) => { Object.assign(g, { font: `${font} "BIZ UDPGothic", "Yu Gothic", sans-serif`, fillStyle: fill, textBaseline: "middle" }); g.fillText(text, x, y, width); };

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
export function glazing(b, p, q, y0, y1, step = 2) {
  const l = gap(p, q), n = Math.max(1, Math.round(l / step)), nx = (q[1] - p[1]) / (l || 1), nz = -(q[0] - p[0]) / (l || 1);
  if (l < 0.2) return;
  upright(b, p, q, y0, y1, [nx, nz], "#ffffff", "pane");
  for (const y of [y0, y1 - 0.1]) bar(b, p, q, 0.1, y, y + 0.1, FRAME);
  for (let i = 0; i <= n; i++) { const c = lerp(p, q, i / n); b.box(c[0], y0, c[1], 0.08, y1 - y0, 0.08, FRAME); }
}
/** 階段。p が下、q が上。 */
export function flight(b, p, q, w, y0, y1, tint = STONE) {
  const n = Math.max(3, Math.round((y1 - y0) / 0.17));
  for (let i = 0; i < n; i++) {
    const y = y0 + ((y1 - y0) * (i + 1)) / n;
    bar(b, lerp(p, q, i / n), lerp(p, q, (i + 1) / n), w, Math.max(y0, y - 0.5), y, i % 2 ? tint : "#b2b3ae");
  }
  const l = gap(p, q) || 1, u = (q[1] - p[1]) / l, v = -(q[0] - p[0]) / l;
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) {
    const at = (t) => { const c = lerp(p, q, t); return [c[0] + u * s * (w / 2), c[1] + v * s * (w / 2)]; }, y = y0 + ((y1 - y0) * (i + 0.5)) / 8;
    bar(b, at(i / 8), at((i + 1) / 8), 0.06, y + 0.95, y + 1.05, STEEL);
    glazing(b, at(i / 8), at((i + 1) / 8), y + 0.05, y + 0.95, 9);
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

/** 川崎駅の周りを b に積む。量が多いので、区切りごとに yield して数フレームに分ける。sign(文字の材質, 幅, 高さ, x, y, z, 表の向き [x, z]) で看板を付ける。 */
export function* kawasaki(b, sign, plate, onRoad) {
  const passage = rectangle(-92, 52, -26, 3), north = rectangle(-83, 7, 87, 97);
  const strip = (points, w) => points.slice(1).map((q, i) => {
    const p = points[i], l = gap(p, q), u = ((q[1] - p[1]) / l) * (w / 2), v = (-(q[0] - p[0]) / l) * (w / 2), e = lerp(p, q, 1 + 1.2 / l), o = lerp(q, p, 1 + 1.2 / l);
    return [[o[0] + u, o[1] + v], [e[0] + u, e[1] + v], [e[0] - u, e[1] - v], [o[0] - u, o[1] - v]];
  });
  const toLefront = strip(shape.lefront, 5), toLazona = strip(shape.north, 6);
  const floors = [passage, north, ...shape.decks, ...toLefront, ...toLazona];

  // ---- デッキの床・手すり・柱 ----
  const railing = (points) => points.forEach((p, i) => {
    const q = points[(i + 1) % points.length], l = gap(p, q), n = Math.max(1, Math.round(l / 3)), turn = Math.sign(area(points)), nx = (turn * (q[1] - p[1])) / (l || 1), nz = (-turn * (q[0] - p[0])) / (l || 1);
    for (let k = 0; k < n && l > 0.1; k++) {
      const a = lerp(p, q, k / n), c = lerp(p, q, (k + 1) / n), m = lerp(a, c, 0.5), beyond = [m[0] + nx * 1.4, m[1] + nz * 1.4];
      if (floors.some((f) => f !== points && inside(beyond, f))) continue; // ほかのデッキや通路につながる所は開ける
      upright(b, a, c, DECK, DECK + 1.05, [nx, nz], "#ffffff", "pane");
      bar(b, a, c, 0.09, DECK + 1.05, DECK + 1.14, STEEL);
      b.box(a[0], DECK, a[1], 0.07, 1.1, 0.07, STEEL);
    }
  });
  for (const points of floors.slice(2)) {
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
  sign(plate("川崎ルフロン　→", { back: "#2c3338", size: 62 }), 6, 1.5, -62, DECK + 2.2, -147.4, [0, 1]);

  yield;
  // ---- 中央通路 ----
  prism(b, passage, DECK, DECK + 0.4, "#c9c5bb", { side: "#d8dad7" });
  for (const z of [-26, 3]) {
    glazing(b, [8, z], [52, z], DECK + 0.4, 12.4, 3);
    upright(b, [-92, z], [8, z], DECK + 0.4, 12.4, [0, Math.sign(z)], "#d9d4c8");
  }
  for (const z of [-26, 3]) bar(b, [-92, z], [52, z], 0.7, 12.4, 13, "#cfd2cf");
  vault(b, -92, 52, -26, 3, 13, 5.2, "#a39a8c", "x");
  glazing(b, [52, -26], [52, 3], DECK + 0.4, 12.9, 2.4);
  for (let x = 14; x <= 50; x += 9) for (const z of [-25, 2]) if (!onRoad(x, z)) b.box(x, GROUND, z, 1.1, DECK - GROUND, 1.1, "#c3c5c1");
  sign(plate("川崎駅　中央西口", { back: "#f4f5f3", ink: "#26302c", size: 58 }), 11, 2.6, 52.25, 15.2, -11.5, [1, 0]);
  flight(b, [55, -42], [55, -23], 4.4, GROUND, DECK); // 西口の階段

  yield;
  // ---- 駅ビル（東側） ----
  const wall = "#dcdedb";
  b.box(-111, GROUND, -3, 38, 30, 140, wall, "office", [4.4, 5]);
  b.box(-111, GROUND + 30, -3, 38.4, 1.2, 140.4, "#c5c8c6");
  for (const [x, z, w, d, h] of [[-104, -52, 14, 22, 4], [-116, 34, 10, 30, 3], [-103, 20, 12, 12, 5]]) b.box(x, GROUND + 31, z, w, h, d, "#b9bdbb");
  b.box(-72, GROUND, -47, 40, 7.4, 38, "#cfcdc6", "office", [4, 3.7]);
  b.box(-72, GROUND, 45, 40, 7.4, 84, "#d6d8d5", "office", [4, 3.7]);
  // 中央東口。ガラスの大きな開口
  b.box(-130.3, GROUND, -11, 0.7, 16.5, 32, "#f0f2f1");
  glazing(b, [-130.8, -25], [-130.8, 3], DECK, 14.6, 2.3);
  glazing(b, [-130.8, -25], [-130.8, 3], GROUND, DECK - 0.8, 2.3);
  sign(plate("川　崎　駅", { back: "#f4f5f3", ink: "#26302c", size: 88 }), 13, 3.2, -130.75, 19.4, -11, [-1, 0]);

  yield;
  // ---- 東口の大屋根と階段 ----
  prism(b, rectangle(-135, -130, -25, 5), DECK - 0.6, DECK, "#c9c5bb");
  flight(b, [-156, -5], [-135, -5], 9, GROUND, DECK);
  for (const z of [-15.5, -12.5, 2.5]) flight(b, [-154, z], [-135, z], 1.5, GROUND, DECK, "#6f7678"); // エスカレーター
  const hood = rectangle(-162, -127, -33, 16);
  prism(b, hood, 11.6, 11.72, "#ffffff", { kind: "pane", walls: false, under: false });
  for (let z = -33; z <= 16.1; z += 3.5) bar(b, [-162, z], [-127, z], 0.22, 11.2, 11.6, STEEL);
  for (let x = -162; x <= -126.9; x += 5) bar(b, [x, -33], [x, 16], 0.3, 11, 11.5, STEEL);
  for (const z of [-30, -8.6, 13]) for (const x of [-160, -140]) if (!onRoad(x, z)) b.box(x, GROUND, z, 0.55, 11.7, 0.55, STEEL);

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
    if (turn) prism(b, points, GROUND, GROUND + 0.12, "#dad7cf", { under: false });
    if (n) return;
    // 地下へ降りる階段とエスカレーターの口
    const z = (z0 + z1) / 2;
    for (const [dz, w, tint] of [[-3.2, 3.4, "#a9a8a2"], [1.2, 1.3, "#62696b"], [3, 1.3, "#62696b"]]) {
      b.box(-172, GROUND + 0.13, z + dz, 16, 0.02, w, "#141617");
      for (let i = 0; i < 12; i++) b.box(-164.4 - i * 0.75, GROUND + 0.15, z + dz, 0.5, 0.01, w - 0.1, new THREE.Color(tint).multiplyScalar(1 - i / 12.5));
      for (const s of [-1, 1]) glazing(b, [-164, z + dz + (s * w) / 2], [-180, z + dz + (s * w) / 2], GROUND + 0.1, 0.55, 4);
    }
  });
  const name = plate("川崎アゼリア　AZALEA", { width: 1024, back: "#f6f8f7", ink: "#0f7f86", size: 74 });
  sign(name, 9, 1.05, -157.7, 3.5, -1, [1, 0]);
  sign(name, 9, 1.05, -200.2, 3, 4, [-1, 0]);
  sign(name, 9, 1.05, -170, 3.6, 6.9, [0, 1]);
  sign(name, 9, 1.05, -170, 3.6, -8, [0, -1]);
  // 広場の周りにある、地下街への小さな階段の上屋
  const small = plate("アゼリア　地下街 ↓", { back: "#0f7f86", size: 48 });
  for (const [p0, q0] of shape.stairs) {
    const l = gap(p0, q0), p = lerp(p0, q0, -0.8 / l), q = lerp(p0, q0, 1 + 0.8 / l), u = (q[1] - p[1]) / gap(p, q), v = -(q[0] - p[0]) / gap(p, q), w = 1.9;
    for (const s of [-1, 1]) glazing(b, [p[0] + u * s * w, p[1] + v * s * w], [q[0] + u * s * w, q[1] + v * s * w], GROUND, 2.5, 1.8);
    bar(b, p, q, w * 2 + 0.7, 2.5, 2.7, "#eef1f0");
    bar(b, p0, q0, 3, GROUND + 0.04, GROUND + 0.06, "#1a1c1d", { under: false });
    for (let i = 0; i < 7; i++) bar(b, lerp(p0, q0, i * 0.09), lerp(p0, q0, i * 0.09 + 0.05), 2.9, GROUND + 0.07, GROUND + 0.08, new THREE.Color("#a5a49e").multiplyScalar(1 - i / 7.5), { under: false });
    const ux = (q[0] - p[0]) / gap(p, q), uz = (q[1] - p[1]) / gap(p, q);
    sign(small, 3.4, 0.6, p[0] - ux * 0.05, 2.15, p[1] - uz * 0.05, [-ux, -uz]);
    sign(small, 3.4, 0.6, q[0] + ux * 0.05, 2.15, q[1] + uz * 0.05, [ux, uz]);
  }

  yield;
  // ---- 北口の通路 ----
  prism(b, north, DECK, DECK + 0.4, "#c9c5bb", { side: "#d8dad7" });
  for (const z of [87, 97]) glazing(b, [-83, z], [7, z], DECK + 0.4, 10.4, 2.5);
  prism(b, rectangle(-84, 8, 86.4, 97.6), 10.4, 10.8, "#dfe3e2");
  flight(b, [-108, 72], [-86, 90], 5, GROUND, DECK);
  prism(b, shape.hood, 7.6, 7.75, "#ffffff", { kind: "pane", walls: false, under: false });
  shape.hood.forEach((p, i) => { bar(b, p, shape.hood[(i + 1) % shape.hood.length], 0.3, 7.4, 7.8, STEEL); if (!onRoad(...p)) b.box(p[0], GROUND, p[1], 0.35, 8, 0.35, STEEL); });
  sign(plate("川崎駅　北口", { back: "#f4f5f3", ink: "#26302c", size: 70 }), 7, 1.7, -84.3, 9, 92, [-1, 0]);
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
  flight(b, [27, 60], [27, 84], 4, GROUND, DECK); // 西口北バス乗り場へ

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
  // ---- ラゾーナの丸い広場 ----
  const ring = (r, n = 40) => Array.from({ length: n }, (_, i) => [110 + Math.cos((i / n) * Math.PI * 2) * r, -18 + Math.sin((i / n) * Math.PI * 2) * r]);
  prism(b, ring(27), GROUND, GROUND + 0.14, "#b9a78f", { under: false });
  prism(b, ring(18), GROUND + 0.14, GROUND + 0.2, "#6f9a55", { under: false });
  for (const [x, z, w, d] of [[86, -46, 24, 18], [73, -17, 17, 23], [85, 11, 24, 18]]) {
    b.box(x, GROUND, z, w, 11, d, "#ece9e1", "office", [5, 5.5]);
    b.box(x, GROUND + 11, z, w + 1, 0.4, d + 1, "#8d9496");
  }
  const n = Math.hypot(90, 108);
  sign(plate("ラゾーナ川崎プラザ", { width: 1024, back: "#f5f4ef", ink: "#b5452c", size: 92 }), 30, 3.6, 137, 17.5, 15.2, [-90 / n, -108 / n]);
  sign(plate("川崎ルフロン", { back: "#f5f4ef", ink: "#27405e", size: 80 }), 20, 4.6, -81.4, 39, -226, [1, 0]);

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
  shop(logo(null, 560, 120, (g) => {
    g.fillStyle = "#2f7fc4"; g.beginPath(); g.arc(60, 60, 54, 0, 7); g.fill();
    g.strokeStyle = "#fff"; g.lineWidth = 12; g.beginPath(); g.arc(66, 52, 28, 0.6, 3.6); g.stroke();
    write(g, "西松屋", 136, 64, "bold 124px", "#c8374a", 420);
  }), 5.8, 1.24, 21.1);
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
