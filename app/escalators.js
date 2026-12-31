// エスカレーター。長さの単位は m。
// 踏段の幅 1004・604、手すりの中心の間隔 1240・840、勾配 30°、傾きの外の長さ 約 2.0〜2.3、手すりの高さ 約 0.93 は、三菱電機のカタログの寸法。
// 形と色は、新潟駅・長津田駅（ステンレスの側板）と金沢駅（ガラスの側板）の写真（Wikimedia Commons）に合わせた。会社の標章は入れない。
// 踏段は1段ぶんの動きを繰り返し、ずれの割合 moved だけを描くときに変える。運ばれる人の位置は Escalators が決める。
import * as THREE from "three";
import { moved } from "./roomlight.js?v=90";
import { MATERIALS } from "./scenery.js?v=90";

const PITCH = 0.4, SLOPE = Math.PI / 6, SPEED = 0.5; // 踏段の間隔 (m)、勾配、速さ (m/s)
const DECK = 0.16, RAIL = 0.93, NEWEL = 0.38; // 側板の下の台の高さ、手すりの高さ、端の折り返しの半径
const YELLOW = "#f0b91a", RUBBER = "#26282a", STEEL = "#b3b7b9", STEP = 36; // STEP は、踏段1つの頂点の数
const GOTHIC = '"BIZ UDPGothic", "Yu Gothic", sans-serif';
const TREADS = new Set();

THREE.ShaderChunk.uv_pars_vertex += "\n#ifdef MOVING\nattribute vec3 move; uniform float moved;\n#endif";
THREE.ShaderChunk.begin_vertex += "\n#ifdef MOVING\ntransformed += move * moved;\n#endif";

// ---------- 絵 ----------
const canvasMap = (w, h, draw, repeat = false) => {
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
  draw(canvas.getContext("2d"), w, h);
  const map = new THREE.CanvasTexture(canvas);
  Object.assign(map, { colorSpace: THREE.SRGBColorSpace, anisotropy: 16 });
  if (repeat) map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
};
/** 踏段の溝。幅 0.072 m に 8 本。 */
const GROOVES = 0.072;
MATERIALS.tread = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, defines: { STANDARD: "", MOVING: "" }, map: canvasMap(128, 8, (g, w, h) => {
  for (let i = 0; i < 8; i++) { const x = i * 16; g.fillStyle = "#ffffff"; g.fillRect(x, 0, 8, h); g.fillStyle = "#9a9a9a"; g.fillRect(x + 8, 0, 1, h); g.fillRect(x + 15, 0, 1, h); g.fillStyle = "#3a3a3a"; g.fillRect(x + 9, 0, 6, h); }
}, true) });
MATERIALS.tread.userData = { flat: true, made: (mesh) => TREADS.add(mesh) };
MATERIALS.comb = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0, map: MATERIALS.tread.map });
const NOTICES = { care: [0, 0, 300, 420], enter: [310, 0, 200, 200], refuse: [310, 210, 200, 200] };
MATERIALS.notice = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, map: canvasMap(512, 420, (g) => {
  const text = (value, x, y, size, color, width) => { Object.assign(g, { fillStyle: color, font: `bold ${size}px ${GOTHIC}`, textAlign: "center", textBaseline: "middle" }); g.fillText(value, x, y, width); };
  const disc = (tint, x, y, r) => { g.fillStyle = tint; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  g.fillStyle = "#f4f5f3"; g.fillRect(0, 0, 512, 420);
  g.fillStyle = "#f4c41c"; g.fillRect(0, 0, 300, 78);
  g.fillStyle = "#17181a"; g.beginPath(); g.moveTo(66, 12); g.lineTo(98, 66); g.lineTo(34, 66); g.fill(); text("!", 66, 48, 38, "#f4c41c"); text("注意", 186, 42, 54, "#17181a");
  disc("#1b5fae", 150, 180, 88); // 手すりにつかまって立つ人
  g.fillStyle = "#fff"; disc("#ffffff", 140, 122, 14); g.beginPath(); g.roundRect(124, 140, 32, 58, 10); g.fill(); g.fillRect(126, 190, 12, 48); g.fillRect(142, 190, 12, 48);
  Object.assign(g, { strokeStyle: "#fff", lineWidth: 11, lineCap: "round" }); g.beginPath(); g.moveTo(150, 150); g.lineTo(192, 170); g.moveTo(80, 226); g.lineTo(210, 158); g.stroke();
  text("手すりにつかまり", 150, 300, 32, "#17181a", 280); text("黄色い線の内側に", 150, 342, 32, "#17181a", 280); text("お乗りください", 150, 384, 32, "#17181a", 280);
  disc("#1f8f4a", 410, 100, 92); g.strokeStyle = "#fff"; g.lineWidth = 24; g.lineJoin = "round"; g.beginPath(); g.moveTo(410, 154); g.lineTo(410, 50); g.moveTo(366, 94); g.lineTo(410, 50); g.lineTo(454, 94); g.stroke();
  disc("#cf2a22", 410, 310, 92); g.fillStyle = "#fff"; g.fillRect(350, 292, 120, 36);
}) });

// ---------- 形 ----------
/** 三角形に広さがあるか。 */
const solid = (p, q, r) => { const [a, b, c] = [0, 1, 2].map((k) => q[k] - p[k]), [d, e, f] = [0, 1, 2].map((k) => r[k] - p[k]); return Math.hypot(b * f - c * e, c * d - a * f, a * e - b * d) > 1e-6; };
/**
 * エスカレーター。at(d) は、下の端から水平に d 進んだ所の [x, z]、out は横の向き [x, z]、long は全体の水平の長さ、y0〜y1 は床の高さ。
 * wide は踏段の幅、body は全体の幅。up なら上り。glass なら側板がガラス。under は、下の面を張る深さ（0 なら張らない）。
 */
export function escalator(b, { at, out, long, y0, y1, wide = 1, body = 1.5, up = true, glass = false, rail = "#17191b", under = 0.95, steel = STEEL }) {
  const rise = y1 - y0, slant = rise / Math.tan(SLOPE), spare = Math.max(2.6, long - slant), w0 = spare * 0.53, w1 = w0 + slant, C0 = Math.min(1, w0 - 0.6), C1 = long - Math.min(0.92, long - w1 - 0.55); // w0〜w1 が斜めの線、C0・C1 がくし板の先
  const tilt = Math.tan(SLOPE), bend = [1.1, 1.5].map((r, i) => Math.min(r * Math.tan(SLOPE / 2), (i ? C1 - w1 : w0 - C0) - 0.02));
  /** 踏段の面の高さ。両端は水平で、丸くつながる。 */
  const level = (d) => {
    if (d <= w0 - bend[0]) return y0;
    if (d >= w1 + bend[1]) return y1;
    if (d < w0 + bend[0]) { const u = d - (w0 - bend[0]); return y0 + (tilt * u * u) / (4 * bend[0]); }
    if (d > w1 - bend[1]) { const u = w1 + bend[1] - d; return y1 - (tilt * u * u) / (4 * bend[1]); }
    return y0 + (d - w0) * tilt;
  };
  const put = (d, side, h) => { const [x, z] = at(d); return [x + out[0] * side, h, z + out[1] * side]; };
  const ahead = (() => { const [p, q] = [at(0), at(long)], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; })();
  const way = (d, side, h) => [ahead[0] * d + out[0] * side, h, ahead[1] * d + out[1] * side]; // 進む向き・横・上で書いた向きを、駅の座標へ
  const face = (kind, corners, normal, tint, uv = null, normals = null) => {
    const p = corners.map((q) => put(...q)), n = way(...normal), e = p[2].map((v, k) => v - p[0][k]), f = p[3].map((v, k) => v - p[1][k]);
    const front = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2] > 0, part = b.part(kind), first = part.normal.length;
    const order = (front ? [[0, 1, 2], [0, 2, 3]] : [[0, 2, 1], [0, 3, 2]]).filter((t) => solid(...t.map((i) => p[i]))).flat(); // つぶれた三角形は作らない
    if (!order.length) return;
    b.face(kind, order.map((i) => p[i]), n, uv && order.map((i) => uv[i]), tint);
    if (normals) order.forEach((i, k) => { const v = way(...normals[i]); for (let c = 0; c < 3; c++) part.normal[first + k * 3 + c] = v[c]; });
  };
  // 坂に沿って区切る所。丸い所だけ細かい
  const cuts = (from, to) => {
    const list = [from, to];
    for (const [m, r] of [[w0, bend[0]], [w1, bend[1]]]) for (let i = 0; i <= 4; i++) list.push(m - r + (r * i) / 2);
    for (let i = 1; i < 4; i++) list.push(w0 + (slant * i) / 4);
    return list.filter((d) => d >= from && d <= to).sort((p, q) => p - q).filter((d, i, all) => !i || d - all[i - 1] > 0.01);
  };
  const slope = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [-(q[1] - p[1]) / l, 0, (q[0] - p[0]) / l]; };
  /** 立った板。side の面に、下の線 low から上の線 high まで。 */
  const wall = (kind, from, to, side, s, low, high, tint, more = []) => { const list = [...cuts(from, to), ...more].sort((p, q) => p - q); for (let i = 1; i < list.length; i++) { const [p, q] = [list[i - 1], list[i]]; if (q - p > 1e-4) face(kind, [[p, side, low(p)], [q, side, low(q)], [q, side, high(q)], [p, side, high(p)]], [0, s, 0], tint); } };
  /** 寝た板。横 s0・高さ h0 から、横 s1・高さ h1 まで。 */
  const lid = (kind, from, to, s0, h0, s1, h1, tint, down = false) => {
    const list = cuts(from, to), lean = Math.hypot(s1 - s0, h1(from) - h0(from));
    for (let i = 1; i < list.length; i++) { const [p, q] = [list[i - 1], list[i]], n = slope([p, h0(p)], [q, h0(q)]), k = -(h1(p) - h0(p)) / lean * Math.sign(s1 - s0), f = down ? -1 : 1; face(kind, [[p, s0, h0(p)], [q, s0, h0(q)], [q, s1, h1(q)], [p, s1, h1(p)]], [n[0] * f, k * f, n[2] * f], tint); }
  };
  const high = (h) => (d) => level(d) + h, HALF = wide / 2, IN = HALF + 0.085, OUT = HALF + 0.15, GRIP = HALF + 0.118, EDGE = body / 2;

  // 踏段。溝のある面、両脇と先の黄色い線、丸みのある前の面
  const part = b.part("tread"), moves = (part.move ??= []);
  const ride = (() => { const points = [[C0 - PITCH, 0]]; for (let d = C0 - PITCH, s = 0; d < C1 + PITCH; d += 0.02) { s += Math.hypot(0.02, level(d + 0.02) - level(d)); points.push([d + 0.02, s]); } return (s) => { let i = 1; while (i < points.length - 1 && points[i][1] < s) i++; const [p, q] = [points[i - 1], points[i]]; return p[0] + ((q[0] - p[0]) * (s - p[1])) / (q[1] - p[1]); }; })();
  const lift = (d) => level(d) + 0.012;
  for (let i = 0; ; i++) {
    const [here, next] = [ride(i * PITCH), ride((i + 1) * PITCH)];
    if (here > C1 - 0.02) break;
    const d = up ? here : next, to = up ? next : here, y = lift(d), g = (w) => (w + HALF) / GROOVES, dark = i % 2 ? "#4b4f52" : "#474b4e", first = part.position.length;
    const quad = (w0, w1, d0, d1, h0, h1, normal, tint) => face("tread", [[d + d0, w0, y + h0], [d + d0, w1, y + h0], [d + d1, w1, y + h1], [d + d1, w0, y + h1]], normal, tint, [[g(w0), 0], [g(w1), 0], [g(w1), 1], [g(w0), 1]]);
    quad(-HALF + 0.03, HALF - 0.03, 0.014, PITCH, 0, 0, [0, 0, 1], dark);
    quad(-HALF, -HALF + 0.03, 0.014, PITCH, 0, 0, [0, 0, 1], YELLOW);
    quad(HALF - 0.03, HALF, 0.014, PITCH, 0, 0, [0, 0, 1], YELLOW);
    quad(-HALF, HALF, 0, 0.014, 0, 0, [0, 0, 1], "#c79a1c");
    quad(-HALF, HALF, 0.012, 0, -0.09, 0, [-0.98, 0, -0.15], "#34383b");
    quad(-HALF, HALF, 0.05, 0.012, -0.215, -0.09, [-0.95, 0, -0.3], "#24282a");
    const [p, q] = [put(d, 0, 0), put(to, 0, 0)], move = [q[0] - p[0], lift(to) - y, q[2] - p[2]];
    for (let k = first; k < part.position.length; k += 3) moves.push(...move);
  }
  // 乗り降りする所の板と、黄色いくし
  for (const [from, to, y] of [[0.1, C0, y0], [C1, long - 0.1, y1]]) {
    const [a, c] = from < 1 ? [to - 0.16, to] : [from + 0.16, from], far = from < 1 ? from : to, top = y + 0.018, n = (HALF + 0.08) / GROOVES;
    face("comb", [[far, -HALF - 0.08, top], [far, HALF + 0.08, top], [a, HALF + 0.08, top], [a, -HALF - 0.08, top]], [0, 0, 1], "#9da2a4", [[0, 0], [0, n * 2], [(Math.abs(a - far) / GROOVES) * 0.4, n * 2], [(Math.abs(a - far) / GROOVES) * 0.4, 0]]);
    face("comb", [[a, -HALF, top + 0.001], [a, HALF, top + 0.001], [c, HALF, top - 0.004], [c, -HALF, top - 0.004]], [0, 0, 1], YELLOW, [[-HALF / GROOVES, 0], [HALF / GROOVES, 0], [HALF / GROOVES, 1], [-HALF / GROOVES, 1]]);
    for (const s of [-1, 1]) face("plain", [[a, s * HALF, top], [a, s * (HALF + 0.08), top], [c, s * (HALF + 0.08), top], [c, s * HALF, top]], [0, 0, 1], "#3a3e40");
    face("plain", [[far, -HALF - 0.08, y], [far, HALF + 0.08, y], [far, HALF + 0.08, top], [far, -HALF - 0.08, top]], [from < 1 ? -1 : 1, 0, 0], "#6c7173");
  }

  // 手すりの線。端で丸く折り返して、台の中へ入る
  const turnAt = [NEWEL + 0.04, long - NEWEL - 0.04], mid = RAIL - NEWEL, arc = (end) => Array.from({ length: 13 }, (_, i) => { const a = -Math.PI / 2 + (i / 12) * Math.PI; return [turnAt[end] + (end ? 1 : -1) * Math.cos(a) * NEWEL, (end ? y1 : y0) + mid + Math.sin(a) * NEWEL]; });
  const path = [[turnAt[0] + 0.16, y0 + mid - NEWEL], ...arc(0), ...cuts(turnAt[0], turnAt[1]).slice(1, -1).map((d) => [d, level(d) + RAIL]), ...arc(1).toReversed(), [turnAt[1] - 0.16, y1 + mid - NEWEL]];
  const lean = path.map((p, i) => slope(path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]));
  const SHAPE = [[-0.031, -0.026], [-0.041, -0.012], [-0.036, 0.01], [-0.018, 0.02], [0.018, 0.02], [0.036, 0.01], [0.041, -0.012], [0.031, -0.026]]; // 手すりの断面 [横, 外へ]
  /** 端の丸い所の、側板の上と下の線。 */
  const round = (d) => Math.sqrt(Math.max(0, NEWEL * NEWEL - Math.min(0, d - turnAt[0], turnAt[1] - d) ** 2)), base = (d) => (d < long / 2 ? y0 : y1);
  const roof = (d) => (d < turnAt[0] || d > turnAt[1] ? base(d) + mid + round(d) : level(d) + RAIL) - 0.024, sill = (d) => Math.max(level(d) + DECK, d < turnAt[0] || d > turnAt[1] ? base(d) + mid - round(d) + 0.02 : -Infinity);
  const bow = [0.004, 0.02, 0.06, 0.12, 0.2, 0.29].flatMap((d) => [0.04 + d, long - 0.04 - d]), NOSE = 0.24; // NOSE は、台の先
  for (const s of [-1, 1]) {
    for (let i = 1; i < path.length; i++) for (let k = 0; k < SHAPE.length; k++) {
      const [a, c] = [SHAPE[k], SHAPE[(k + 1) % SHAPE.length]], spot = (j, [w, h]) => [path[j][0] + lean[j][0] * h, s * GRIP + w, path[j][1] + lean[j][2] * h], n = [c[1] - a[1], -(c[0] - a[0])], l = Math.hypot(...n), f = -1 / l;
      const toward = (j) => [lean[j][0] * n[1] * f, n[0] * f, lean[j][2] * n[1] * f];
      face("enamel", [spot(i - 1, a), spot(i, a), spot(i, c), spot(i - 1, c)], toward(i).map((v, x) => v + toward(i - 1)[x]), rail, null, [toward(i - 1), toward(i), toward(i), toward(i - 1)]);
    }
    // 側板
    if (glass) {
      wall("pane", 0.04, long - 0.04, s * GRIP, -s, sill, roof, "#ffffff", bow);
      for (let d = 1.6; d < long - 1.2; d += 1.6) face("brushed", [[d, s * (GRIP - 0.006), level(d) + DECK], [d + 0.008, s * (GRIP - 0.006), level(d) + DECK], [d + 0.008, s * (GRIP - 0.006), roof(d)], [d, s * (GRIP - 0.006), roof(d)]], [0, -s, 0], "#5d6467");
    } else {
      wall("brushed", 0.04, long - 0.04, s * IN, -s, sill, roof, steel, bow);
      wall("brushed", 0.04, long - 0.04, s * OUT, s, sill, roof, steel, bow);
      for (let d = 1.9; d < long - 1.5; d += 2.2) face("plain", [[d, s * (IN - 0.0015), level(d) + DECK], [d + 0.004, s * (IN - 0.0015), level(d) + DECK], [d + 0.004, s * (IN - 0.0015), roof(d)], [d, s * (IN - 0.0015), roof(d)]], [0, -s, 0], "#5d6467"); // 板の継ぎ目
      for (let i = 1; i < path.length; i++) { const f = (j, w) => [path[j][0] - lean[j][0] * 0.024, s * w, path[j][1] - lean[j][2] * 0.024]; face("brushed", [f(i - 1, IN), f(i, IN), f(i, OUT), f(i - 1, OUT)], [lean[i][0], 0, lean[i][2]], "#8d9294"); } // 端の丸い縁
    }
    // 踏段の脇の板とブラシ、斜めの台、外側の台と、外の面
    wall("brushed", 0.3, long - 0.3, s * (HALF + 0.004), -s, high(-0.24), high(0.07), "#83888a");
    wall("plain", C0 - 0.1, C1 + 0.1, s * (HALF - 0.012), -s, high(0.036), high(0.05), "#101214");
    lid("plain", C0 - 0.1, C1 + 0.1, s * (HALF + 0.004), high(0.05), s * (HALF - 0.012), high(0.05), "#101214");
    lid("brushed", NOSE, long - NOSE, s * (HALF + 0.004), high(0.07), s * IN, high(DECK), "#c3c7c8");
    lid("brushed", NOSE, long - NOSE, s * (glass ? IN : OUT), high(DECK), s * EDGE, high(DECK), "#c3c7c8");
    const floor = (d) => (under ? Math.max(y0, level(d) - under) : level(d) - 0.3);
    wall("brushed", NOSE, long - NOSE, s * EDGE, s, floor, high(DECK), steel);
    for (const [d, y, f] of [[NOSE, y0, -1], [long - NOSE, y1, 1]]) {
      face("brushed", [[d, s * (HALF + 0.004), y], [d, s * EDGE, y], [d, s * EDGE, y + DECK], [d, s * (HALF + 0.004), y + DECK]], [f, 0, 0], "#c3c7c8");
      face("plain", [[d + f * 0.002, s * (GRIP - 0.055), y + DECK - 0.075], [d + f * 0.002, s * (GRIP + 0.055), y + DECK - 0.075], [d + f * 0.002, s * (GRIP + 0.055), y + DECK - 0.005], [d + f * 0.002, s * (GRIP - 0.055), y + DECK - 0.005]], [f, 0, 0], "#101214"); // 手すりの入る口
    }
    // 注意の札と、進める向きの印
    for (const end of [0, 1]) {
      const y = end ? y1 : y0, d = end ? long - 1.02 : 0.72, side = s * ((glass ? GRIP : IN) - 0.002), room = (name) => { const [x, t, w, h] = NOTICES[name]; return [x / 512, (x + w) / 512, 1 - (t + h) / 420, 1 - t / 420]; };
      const stick = (name, from, w, h, bottom, onto, n) => { const [u0, u1, v0, v1] = room(name), flip = n * (ahead[0] * out[1] - ahead[1] * out[0]) > 0, [l, r] = flip ? [u0, u1] : [u1, u0]; face("notice", [[from, onto, y + bottom], [from + w, onto, y + bottom], [from + w, onto, y + bottom + h], [from, onto, y + bottom + h]], [0, n, 0], "#ffffff", [[l, v0], [r, v0], [r, v1], [l, v1]]); };
      stick("care", d, 0.2, 0.28, 0.4, side, -s);
      stick(Boolean(end) !== up ? "enter" : "refuse", end ? long - 0.42 : 0.24, 0.18, 0.18, 0.46, side, -s);
    }
  }
  // 両端の床の下まで続く受けの板。まわりの床の縁が斜めでも、すき間から下が見えず、足も落ちない
  for (const [from, to, y] of [[-0.6, C0, y0], [C1, long + 0.6, y1]]) {
    const [top, low, w] = [y - 0.016, y - 0.32, EDGE + 0.12], ring = [[from, -w], [to, -w], [to, w], [from, w]];
    face("plain", ring.map(([d, s]) => [d, s, top]), [0, 0, 1], "#8b8f90");
    face("plain", ring.map(([d, s]) => [d, s, low]), [0, 0, -1], "#8b8f90");
    ring.forEach(([d, s], i) => { const [e, t] = ring[(i + 1) % 4]; face("plain", [[d, s, low], [e, t, low], [e, t, top], [d, s, top]], d === e ? [d === from ? -1 : 1, 0, 0] : [0, Math.sign(s), 0], "#8b8f90"); });
  }
  if (under) lid("plain", NOSE, long - NOSE, -EDGE, (d) => Math.max(y0 + 0.002, level(d) - under), EDGE, (d) => Math.max(y0 + 0.002, level(d) - under), "#8d9294", true);
}

// ---------- 動き ----------
const own = new THREE.Matrix4(), v = new THREE.Vector3(), m = new THREE.Matrix3();
export class Escalators {
  constructor(world) { Object.assign(this, { world, runs: new Map() }); }

  /** できた形から、踏段の位置と動きを集める。まだ街に置かれていない形は、次に回す。 */
  #gather() {
    for (const mesh of TREADS) {
      let root = mesh;
      while (root.parent && root !== this.world) root = root.parent;
      if (root !== this.world) continue;
      TREADS.delete(mesh);
      mesh.updateWorldMatrix(true, false);
      own.copy(this.world.matrixWorld).invert().multiply(mesh.matrixWorld);
      m.setFromMatrix4(own);
      const { position, move } = mesh.geometry.attributes, steps = [];
      for (let i = 0; i < position.count; i += STEP) {
        const at = new THREE.Vector3(), side = new THREE.Vector3();
        let far = 0;
        const go = new THREE.Vector3().fromBufferAttribute(move, i).applyMatrix3(m), flat = Math.hypot(go.x, go.z);
        const box = new THREE.Box3();
        for (let k = 0; k < 6; k++) box.expandByPoint(v.fromBufferAttribute(position, i + k).applyMatrix4(own));
        box.getCenter(at);
        side.set(-go.z / flat, 0, go.x / flat);
        for (let k = 0; k < 6; k++) far = Math.max(far, Math.abs(v.fromBufferAttribute(position, i + k).applyMatrix4(own).sub(at).dot(side)));
        steps.push({ at, go, x: go.x / flat, z: go.z / flat, wide: far + 0.03 });
      }
      this.runs.set(mesh.geometry, steps);
      mesh.geometry.addEventListener("dispose", () => this.runs.delete(mesh.geometry));
    }
  }

  update(dt) {
    if (TREADS.size) this.#gather();
    moved.value = (moved.value + (dt * SPEED) / PITCH) % 1;
  }

  /** at に立つ人が乗っている踏段の、高さ y と、運ぶ速さ x・z。乗っていなければ null。 */
  under(at) {
    let best = null;
    for (const steps of this.runs.values()) {
      if (!steps.length || Math.abs(steps[0].at.x - at.x) > 160 || Math.abs(steps[0].at.z - at.z) > 160) continue;
      for (const { at: p, go, x, z, wide } of steps) {
        const dx = at.x - p.x - go.x * moved.value, dz = at.z - p.z - go.z * moved.value, y = p.y + go.y * moved.value;
        if (Math.abs(dx * x + dz * z) > 0.21 || Math.abs(dz * x - dx * z) > wide || Math.abs(y - at.y) > 0.5 || (best && y < best.y)) continue;
        best = { y, x: (go.x / PITCH) * SPEED, z: (go.z / PITCH) * SPEED };
      }
    }
    return best;
  }
}
