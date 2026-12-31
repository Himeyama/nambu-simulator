// 自動改札機。長さの単位は m。
// 長さ 1.6・幅 0.175・本体の高さ 0.87・上の枠の高さ 1.0・台座 0.05 は、メーカーが公表している寸法（日本信号 GX-7）。通路の幅は 0.55、車いすなどが通る広い通路は 0.9。
// 形・色・表示・扉は、JR東日本の改札機の写真（Wikimedia Commons の JR-East-ticket-gate-machine 01〜10）から、公表寸法を基準に測った値。会社の標章は入れない。
import * as THREE from "three";
import { MATERIALS } from "./scenery.js?v=90";

const LENGTH = 1.6, WIDTH = 0.175, SHELL = 0.13, LANE = 0.55, BROAD = 0.9, TALL = 1; // SHELL は本体の幅。残りが、上へ回り込む枠
export const LEAVES = new Set(), LEAF = 87; // できたばかりの扉の形と、扉1枚の頂点の数。動かすのは passage.js
const STEEL = "#a3a6a7", BASE = "#2b2e31", DOOR = "#0c7a39", GUARD = "#8d9396"; // DOOR は JR の緑の扉、GUARD は私鉄の灰色の扉
const LOOKS = { black: { shell: "#1e2023", hoop: ["brushed", "#cfd2d3"] }, green: { shell: "#57a044", hoop: ["enamel", "#468f34"] }, steel: { shell: "#c3c7c9", kind: "brushed", hoop: ["brushed", "#dcdfe0"] } }; // きっぷも入る黒い機械と、IC 専用の緑の機械（どちらも JR）、私鉄のステンレス色の機械
const GOTHIC = '"BIZ UDPGothic", "Yu Gothic", sans-serif';

// ---------- 絵 ----------
const ATLAS = [2048, 1024];
const PLACES = {
  card: [0, 0, 380, 400], stop: [390, 0, 380, 400], slot: [780, 0, 380, 240], ticket: [780, 250, 380, 210], words: [780, 470, 380, 480],
  enter: [1170, 0, 330, 330], refuse: [1510, 0, 330, 330], only: [1170, 340, 330, 330], caution: [1510, 340, 330, 300], tape: [1850, 0, 96, 890],
  title: [0, 410, 380, 110], fare: [0, 530, 380, 200], pane: [390, 410, 380, 150], grille: [390, 570, 380, 60],
};
const PLATE = [1170, 690], SOLID = { ink: [1960, 10, 60, 60], yellow: [1960, 90, 60, 60], white: [1960, 170, 60, 60], door: [1960, 250, 60, 60], guard: [1960, 330, 60, 60] }; // PLATE は番号の札の並び。上の段が左、下の段が右を指す
function draw(g, lit) {
  const fill = (color, ...r) => { g.fillStyle = color; g.fillRect(...r); };
  const text = (value, x, y, size, color, width) => { Object.assign(g, { fillStyle: color, font: `bold ${size}px ${GOTHIC}`, textAlign: "center", textBaseline: "middle" }); g.fillText(value, x, y, width); };
  const round = (color, x, y, w, h, r) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  const at = (name, back) => { const [x, y, w, h] = PLACES[name]; fill(lit ? "#000" : back, x, y, w, h); return [x, y, w, h, x + w / 2, y + h / 2]; };
  fill("#000", 0, 0, ...ATLAS);
  /** 光の粒で描く表示。on(横, 縦) は -1〜1 */
  const dots = (name, tint, on, n = 25) => {
    const [, , w, , m, c] = at(name, "#0b0b0c"), step = (w - 30) / n;
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) {
      const u = (k - (n - 1) / 2) / ((n - 1) / 2), v = (r - (n - 1) / 2) / ((n - 1) / 2);
      if (on(u, v)) { g.fillStyle = tint; g.beginPath(); g.arc(m + u * (w / 2 - 22), c + v * (w / 2 - 22), step * 0.42, 0, 7); g.fill(); }
      else if (!lit) { g.fillStyle = "#1b1a19"; g.beginPath(); g.arc(m + u * (w / 2 - 22), c + v * (w / 2 - 22), step * 0.36, 0, 7); g.fill(); }
    }
  };
  dots("enter", "#7dff2a", (u, v) => (Math.abs(u) < 0.2 && v > -0.55 && v < 0.85) || (v < 0.22 && v > -0.85 && Math.abs(Math.abs(u) - (v + 0.8)) < 0.26 && Math.abs(u) < 0.92));
  dots("refuse", "#ff3a1c", (u, v) => u * u + v * v < 0.86 && !(Math.abs(v) < 0.17 && Math.abs(u) < 0.62));
  dots("only", "#ff4a26", (u, v) => Math.abs(v) < 0.62 && ((u > -0.82 && u < -0.5) || (u > -0.32 && Math.hypot((u - 0.28) / 0.6, v / 0.62) < 1.02 && Math.hypot((u - 0.28) / 0.33, v / 0.36) > 1 && !(u > 0.3 && Math.abs(v) < 0.2))));
  { // IC カードを当てる所。角の丸い水色の面に、中心を指す矢印
    const [x, y, w, , m] = at("card", "#131417"), c = y + 160;
    const glow = g.createRadialGradient(m, c, 60, m, c, 185);
    glow.addColorStop(0, "#36e6ff"); glow.addColorStop(0.72, "#1fd0fb"); glow.addColorStop(1, "#1a49f0");
    round("#2444ff", m - 142, c - 122, 284, 244, 104);
    g.fillStyle = glow; g.beginPath(); g.roundRect(m - 132, c - 112, 264, 224, 98); g.fill();
    g.fillStyle = "#e9a9b4"; g.beginPath(); g.ellipse(m, c, 62, 44, 0, 0, 7); g.fill();
    text("IC", m, c + 3, 54, "#c33a52");
    for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.fillStyle = "#1486b8"; g.beginPath(); g.moveTo(m + u * 66, c + v * 54); g.lineTo(m + u * 92, c + v * 58); g.lineTo(m + u * 76, c + v * 78); g.fill(); }
    if (!lit) { round("#b9bfc4", x + 46, y + 318, w - 92, 56, 14); text("しっかりタッチ", m, y + 348, 38, "#4c4a35", w - 120); }
  }
  { // 入れない向きの、当てる所
    const [, y, w, , m] = at("stop", "#1b2c47");
    if (!lit) {
      text("STOP!", m, y + 62, 76, "#f3f4f4", 340);
      Object.assign(g, { strokeStyle: "#d8332a", lineWidth: 30 }); g.beginPath(); g.moveTo(m - 90, y + 120); g.lineTo(m + 90, y + 230); g.moveTo(m + 90, y + 120); g.lineTo(m - 90, y + 230); g.stroke();
      text("出口専用", m, y + 290, 74, "#e8913a", w - 30);
      text("入場できません", m, y + 356, 42, "#f3f4f4", w - 30);
    }
  }
  if (lit) { const [x, y] = PLACES.fare; text("ＩＣカード", x + 190, y + 80, 44, "#ff8a1c", 300); text("をタッチ", x + 190, y + 130, 44, "#ff8a1c", 300); return; }
  { // きっぷの入口。斜めに引っ込んだ奥に、黄色い口
    const [x, y, w, h] = at("slot", "#0c0d0e"), face = (tint, ...p) => { g.fillStyle = tint; g.beginPath(); p.forEach(([u, v], i) => g[i ? "lineTo" : "moveTo"](x + u * w, y + v * h)); g.fill(); };
    face("#2a2c30", [0, 0], [1, 0], [0.8, 0.36], [0.24, 0.36]); face("#151619", [0, 0], [0.24, 0.36], [0.24, 0.72], [0, 1]); face("#1b1d20", [1, 0], [0.8, 0.36], [0.8, 0.72], [1, 1]); face("#33363a", [0, 1], [0.24, 0.72], [0.8, 0.72], [1, 1]);
    fill("#e8c313", x + w * 0.24, y + h * 0.34, w * 0.56, h * 0.36); fill("#b8950a", x + w * 0.24, y + h * 0.34, w * 0.56, h * 0.07);
    for (const u of [0.36, 0.56]) round("#6b5606", x + w * u, y + h * 0.5, w * 0.13, h * 0.05, 4);
    fill("#1b1705", x + w * 0.24, y + h * 0.68, w * 0.56, h * 0.045);
  }
  { // きっぷを入れる手の絵と文字
    const [x, y] = at("ticket", "#111214");
    round("#f2f3f2", x + 36, y + 22, 66, 118, 4);
    Object.assign(g, { strokeStyle: "#17181a", lineWidth: 8, lineJoin: "miter" }); g.beginPath(); g.moveTo(x + 69, y + 84); g.lineTo(x + 69, y + 36); g.moveTo(x + 50, y + 56); g.lineTo(x + 69, y + 36); g.lineTo(x + 88, y + 56); g.stroke();
    g.fillStyle = "#f2f3f2"; g.beginPath(); g.moveTo(x + 58, y + 104); g.quadraticCurveTo(x + 69, y + 84, x + 82, y + 104); g.lineTo(x + 84, y + 130); g.quadraticCurveTo(x + 144, y + 122, x + 140, y + 168); g.quadraticCurveTo(x + 124, y + 200, x + 58, y + 194); g.fill(); g.stroke();
    text("きっぷ", x + 262, y + 82, 66, "#f2f3f2", 200); text("TICKET", x + 262, y + 146, 40, "#f2f3f2", 200);
  }
  { // IC 専用
    const [, y, w, , m] = at("words", "#418c33"); text("IC", m, y + 190, 270, "#f7f8f6", w - 60); text("専用", m, y + 390, 128, "#f7f8f6", w - 90);
  }
  { // 「扉にご注意」の札
    const [x, y, w, h, m] = at("caution", "#f2b61b");
    fill("#17181a", x, y + h * 0.7, w, h * 0.3); text("扉にご注意", m + 26, y + h * 0.8, 44, "#f2b61b", w - 90); text("CAUTION", m + 26, y + h * 0.93, 24, "#f2b61b", w - 120);
    const mark = (cx, cy, r) => { g.fillStyle = "#f2b61b"; g.beginPath(); g.moveTo(cx, cy - r); g.lineTo(cx + r, cy + r * 0.8); g.lineTo(cx - r, cy + r * 0.8); g.fill(); fill("#17181a", cx - 3, cy - r * 0.35, 6, r * 0.65); fill("#17181a", cx - 3, cy + r * 0.45, 6, 6); };
    mark(x + 34, y + h * 0.85, 24);
    Object.assign(g, { strokeStyle: "#17181a", lineWidth: 24, lineCap: "round", lineJoin: "round" }); g.fillStyle = "#17181a"; g.beginPath(); g.arc(m + 46, y + 40, 21, 0, 7); g.fill();
    g.beginPath(); g.moveTo(m + 26, y + 72); g.lineTo(m - 14, y + 118); g.lineTo(m + 34, y + 142); g.lineTo(m + 12, y + 184); g.moveTo(m - 14, y + 118); g.lineTo(m - 50, y + 152); g.lineTo(m - 92, y + 146); g.moveTo(m + 22, y + 76); g.lineTo(m + 62, y + 100); g.lineTo(m + 94, y + 82); g.moveTo(m + 20, y + 74); g.lineTo(m - 36, y + 66); g.lineTo(m - 58, y + 98); g.stroke();
    fill("#17181a", m - 118, y + 20, 9, h * 0.6);
  }
  { // 枠の帯。字を縦に並べる
    const [x, y, w, , m] = at("tape", "#f4c41c");
    fill("#f7f7f4", x, y, w, 104); Object.assign(g, { strokeStyle: "#d42a22", lineWidth: 9 }); g.beginPath(); g.arc(m, y + 52, 36, 0, 7); g.moveTo(m - 25, y + 27); g.lineTo(m + 25, y + 77); g.stroke();
    [..."かけこみ禁止"].forEach((c, i) => text(c, m, y + 144 + i * 62, 60, "#17181a")); fill("#17181a", x, y + 482, w, 86); text("▲", m, y + 522, 66, "#f4c41c"); text("!", m, y + 528, 40, "#17181a");
    [..."扉にご注意"].forEach((c, i) => text(c, m, y + 610 + i * 59, 58, "#17181a"))
  }
  { const [, , w, , m, c] = at("title", "#f0d01c"); text("残額表示", m, c - 12, 62, "#1b1b1b", w - 60); text("Balance", m, c + 34, 24, "#1b1b1b"); }
  { const [x, y, w, h] = at("fare", "#f0d01c"); fill("#14110d", x + 26, y + 26, w - 52, h - 52); text("ＩＣカード", x + 190, y + 80, 44, "#a85a18", 300); text("をタッチ", x + 190, y + 130, 44, "#a85a18", 300); }
  { const [x, y, w, h] = at("pane", "#0a0b0c"); g.strokeStyle = "#3b3f42"; g.lineWidth = 6; g.strokeRect(x + 12, y + 12, w - 24, h - 24); }
  { const [x, y, w] = at("grille", STEEL); for (let r = 0; r < 3; r++) for (let k = 0; k < 9; k++) round("#26282a", x + 14 + k * (w - 20) / 9, y + 8 + r * 18, 30, 8, 4); }
  for (let n = 0; n < 6; n++) for (const flip of [0, 1]) {
    const x = PLATE[0] + n * 110, y = PLATE[1] + flip * 90, p = [[2, 40], [24, 2], [98, 2], [98, 78], [24, 78]];
    fill("#1e2023", x, y, 100, 80); g.fillStyle = "#c9cdcf"; g.beginPath(); p.forEach(([u, v], i) => g[i ? "lineTo" : "moveTo"](x + (flip ? 100 - u : u), y + v)); g.fill();
    text(String(n + 1), x + (flip ? 40 : 60), y + 44, 62, "#1b1c1e");
  }
  for (const [name, tint] of [["ink", "#0c0d0e"], ["yellow", "#f2dd1f"], ["white", "#ffffff"], ["door", DOOR], ["guard", GUARD]]) fill(tint, ...SOLID[name]);
}
const sheet = (lit) => {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = ATLAS;
  draw(canvas.getContext("2d"), lit);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
};
MATERIALS.wicket = new THREE.MeshStandardMaterial({ map: sheet(false), emissiveMap: sheet(true), emissive: "#ffffff", emissiveIntensity: 1.6, vertexColors: true, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
MATERIALS.flap = MATERIALS.wicket.clone(); // 扉。動くので、ほかと分ける
Object.assign(MATERIALS.flap, { roughness: 0.62, userData: { made: (mesh) => LEAVES.add(mesh) } });

// ---------- 形 ----------
/** 楕円の弧。角度は度で、0 が手前、90 が上。 */
const bow = (cl, ch, rl, rh, from, to, n) => Array.from({ length: n + 1 }, (_, i) => { const a = ((from + ((to - from) * i) / n) * Math.PI) / 180; return [cl - Math.cos(a) * rl, ch + Math.sin(a) * rh]; });
const FOOT = bow(0.09, 0.15, 0.09, 0.09, -80, 0, 5); // 足元の丸み
/** 横から見た本体の輪郭の、手前の半分 [奥へ, 高さ]。READER は、当てる面の奥が残額表示で盛り上がる側。PLAIN は、出てくる側。 */
const READER = [...FOOT, ...bow(0.22, 0.6, 0.22, 0.24, 0, 70, 9), [0.345, 0.899], [0.362, 0.922], [0.38, 0.938], [0.47, 0.958], [0.5, 0.957], [0.55, 0.938], [0.61, 0.902], [0.67, 0.877], [0.8, 0.868]];
const PLAIN = [...FOOT, ...bow(0.22, 0.6, 0.22, 0.23, 0, 78, 9), [0.34, 0.853], [0.5, 0.864], [0.8, 0.868]];
const HOOP = [...FOOT, ...bow(0.32, 0.7, 0.32, 0.3, 0, 90, 12), [0.8, TALL]];
const INNER = [...FOOT, ...bow(0.32, 0.7, 0.292, 0.274, 0, 90, 12), [0.8, TALL - 0.026]]; // 枠の内側
const whole = (near, far) => [...near, ...far.toReversed().slice(1).map(([l, h]) => [LENGTH - l, h])];
/** 輪郭を長さ s でたどる。s は、手前の面で高さと同じになるように測る。 */
class Outline {
  constructor(points) {
    this.points = points;
    this.at = [points[0][1]];
    for (let i = 1; i < points.length; i++) this.at.push(this.at[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    const front = this.at[5] - points[5][1]; // 足元の丸みの終わり
    this.at = this.at.map((s) => s - front);
    const flat = points.slice(1).map((p, i) => { const l = p[0] - points[i][0], h = p[1] - points[i][1], n = Math.hypot(l, h) || 1; return [-h / n, l / n]; });
    this.bend = points.map((_, i) => { const [a, c] = [flat[Math.max(0, i - 1)], flat[Math.min(flat.length - 1, i)]], n = Math.hypot(a[0] + c[0], a[1] + c[1]) || 1; return [(a[0] + c[0]) / n, (a[1] + c[1]) / n]; });
  }
  spot(s, lift = 0) {
    let i = 1;
    while (i < this.at.length - 1 && s > this.at[i]) i++;
    const t = (s - this.at[i - 1]) / (this.at[i] - this.at[i - 1]), mix = (list, k) => list[i - 1][k] + (list[i][k] - list[i - 1][k]) * t, n = [mix(this.bend, 0), mix(this.bend, 1)], size = Math.hypot(...n);
    return { l: mix(this.points, 0) + (n[0] / size) * lift, h: mix(this.points, 1) + (n[1] / size) * lift, n: n.map((v) => v / size) };
  }
  stops(s0, s1) { return [s0, ...this.at.filter((s) => s > s0 + 0.004 && s < s1 - 0.004), s1]; }
}
const LINES = { reader: new Outline(READER), plain: new Outline(PLAIN), hoop: new Outline(HOOP) };

/**
 * 改札機の列。通る向きは along（"x" か "z"）で、from が入る側の端、dir がその奥の向き（＋1 か −1）。
 * across は並びの範囲、guide は広い通路の中心を合わせたい位置（点字ブロックの線）。lanes は通路の数の上限。余った幅は柵でふさぐ。
 * cards は、IC 専用の緑の機械を混ぜるか。steel は、私鉄のステンレス色の機械にするか（省くと b.steel に従う）。
 */
export function wickets(b, { along, from, dir, across: [w0, w1], y, guide = (w0 + w1) / 2, lanes = 6, cards = false, steel = b.steel ?? false }) {
  const total = (n) => WIDTH * 2 * n + BROAD + (n - 1) * LANE;
  let n = 1;
  while (n < lanes && total(n + 1) <= w1 - w0) n++;
  // 広い通路を何番目に置けば、点字ブロックの線に合い、列が端に寄らないか
  const starts = Array.from({ length: n }, (_, k) => guide - (WIDTH + k * (LANE + WIDTH * 2) + BROAD / 2)), fits = starts.map((s, k) => [Math.abs(s + total(n) / 2 - (w0 + w1) / 2), k, s]).filter(([, , s]) => s >= w0 - 0.01 && s + total(n) <= w1 + 0.01).sort((p, q) => p[0] - q[0]);
  const [, wide, start] = fits[0] ?? [0, n >> 1, (w0 + w1 - total(n)) / 2];
  const turn = along === "x";
  const spot = (l, h, w) => (turn ? [from + dir * l, y + h, w] : [w, y + h, from + dir * l]), way = (l, h, w) => (turn ? [l * dir, h, w] : [w, h, l * dir]);
  /** 四角や多角形を、表が normal を向くように積む。normals は頂点ごとの向き。 */
  const put = (kind, corners, normal, tint, uv = null, normals = null) => {
    const p = corners.map((q) => spot(...q)), facing = way(...normal), e = p[1].map((v, k) => v - p[0][k]), f = p[2].map((v, k) => v - p[0][k]);
    const up = (e[1] * f[2] - e[2] * f[1]) * facing[0] + (e[2] * f[0] - e[0] * f[2]) * facing[1] + (e[0] * f[1] - e[1] * f[0]) * facing[2] > 0, base = p.length === 3 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3], order = up ? base : base.toReversed();
    const part = b.part(kind), first = part.normal.length;
    b.face(kind, order.map((i) => p[i]), facing, uv && order.map((i) => uv[i]), tint);
    if (normals) order.forEach((i, k) => { const v = way(...normals[i]); for (let c = 0; c < 3; c++) part.normal[first + k * 3 + c] = v[c]; });
  };
  const region = ([x, t, w, h], a = 0, c = 1) => { const v = (k) => 1 - (t + h * (1 - k)) / ATLAS[1]; return [[x / ATLAS[0], v(a)], [(x + w) / ATLAS[0], v(a)], [(x + w) / ATLAS[0], v(c)], [x / ATLAS[0], v(c)]]; };
  const box = (l0, l1, h0, h1, a, c, tint, kind = "enamel") => {
    for (const [l, s] of [[l0, -1], [l1, 1]]) put(kind, [[l, h0, a], [l, h0, c], [l, h1, c], [l, h1, a]], [s, 0, 0], tint);
    for (const [w, s] of [[a, Math.sign(a - c)], [c, Math.sign(c - a)]]) put(kind, [[l0, h0, w], [l1, h0, w], [l1, h1, w], [l0, h1, w]], [0, 0, s], tint);
    for (const [h, s] of [[h0, -1], [h1, 1]]) put(kind, [[l0, h, a], [l1, h, a], [l1, h, c], [l0, h, c]], [0, s, 0], tint);
  };
  /** 輪郭に沿って曲がる帯。丸い所は、向きをなめらかにつなぐ。 */
  const band = (points, a, c, kind, tint) => {
    const line = points.map((p, i) => { const q = points[Math.min(points.length - 1, i + 1)], r = points[Math.max(0, i - 1)], n = Math.hypot(q[0] - r[0], q[1] - r[1]) || 1; return [-(q[1] - r[1]) / n, (q[0] - r[0]) / n, 0]; });
    for (let i = 1; i < points.length; i++) { const [p, q] = [points[i - 1], points[i]]; put(kind, [[...p, a], [...p, c], [...q, c], [...q, a]], line[i - 1].map((v, k) => v + line[i][k]), tint, null, [line[i - 1], line[i - 1], line[i], line[i]]); }
  };
  /** 輪郭の中を埋める板。 */
  const plate = (points, w, s, kind, tint) => { for (const t of THREE.ShapeUtils.triangulateShape(points.map((p) => new THREE.Vector2(...p)), [])) put(kind, t.map((i) => [...points[i], w]), [0, 0, s], tint); };

  /** 閉じた扉。hinge は軸の [奥行き, 横]、reach は横へ伸びる長さ、end は手前の端の向き。初めの三角形は、軸・通路の手前の端・奥の端の位置を passage.js へ伝え、色の赤と緑が、手前と奥のそれぞれから入れるかを表す。 */
  const leaf = ([l, side], reach, end, middle, near, far) => {
    const [x, t] = SOLID[steel ? "guard" : "door"], plain = Array(4).fill([(x + 30) / ATLAS[0], 1 - (t + 30) / ATLAS[1]]), edge = end > 0 ? 0 : LENGTH;
    b.face("flap", [spot(l, 0, side), spot(edge, 0, middle), spot(LENGTH - edge, 0, middle)], [0, 1, 0], plain.slice(1), new THREE.Color().setRGB(near ? 1 : 0, far ? 1 : 0, 0));
    // 詰め物の入った、縁の丸い板
    const w = [side, side + reach], h = [0.4, 0.68], half = 0.017, IN = 0.014, mid = [(w[0] + w[1]) / 2, (h[0] + h[1]) / 2];
    const outer = [[h[0], w[0]], [h[0], w[1]], [h[1], w[1]], [h[1], w[0]]], inner = outer.map(([p, q]) => [p + Math.sign(mid[1] - p) * IN, q + Math.sign(mid[0] - q) * IN]);
    for (const f of [-1, 1]) {
      put("flap", inner.map(([p, q]) => [l + f * half, p, q]), [f, 0, 0], "#ffffff", plain);
      for (let i = 0; i < 4; i++) { const k = (i + 1) % 4, o = [(outer[i][0] + outer[k][0]) / 2 - mid[1], (outer[i][1] + outer[k][1]) / 2 - mid[0]], n = [f * 0.6, Math.abs(o[0]) > 0.1 && Math.abs(o[1]) < 0.01 ? Math.sign(o[0]) * 0.8 : 0, Math.abs(o[1]) > 0.01 ? Math.sign(o[1]) * 0.8 : 0]; put("flap", [[l + f * half, ...inner[i]], [l + f * half, ...inner[k]], [l + f * half * 0.45, ...outer[k]], [l + f * half * 0.45, ...outer[i]]], n, "#ffffff", plain); }
    }
    for (let i = 0; i < 4; i++) { const k = (i + 1) % 4, flat = outer[i][0] === outer[k][0]; put("flap", [[l - half * 0.45, ...outer[i]], [l - half * 0.45, ...outer[k]], [l + half * 0.45, ...outer[k]], [l + half * 0.45, ...outer[i]]], [0, flat ? Math.sign(outer[i][0] - mid[1]) : 0, flat ? 0 : Math.sign(outer[i][1] - mid[0])], "#ffffff", plain); }
  };

  // 通路ごとの、入れる向き。広い通路は両方、ほかは入口と出口が交互。扉は、通り抜ける先の端だけにある1組が閉じる
  const ways = Array.from({ length: n }, (_, k) => (k === wide ? 0 : (k + (k > wide ? 1 : 0)) % 2 ? -1 : 1)), width = (k) => (k === wide ? BROAD : LANE);
  const looks = ways.map((v, k) => (steel ? "steel" : cards && v && k % 4 > 1 ? "green" : "black"));
  let w = start;
  for (let k = 0; k <= n; k++) {
    for (const [lane, side, o] of [[k - 1, w, 1], [k, w + WIDTH * ((k > 0) + (k < n)), -1]]) { // side は通路に面した面、o は機械の奥へ向かう向き
      if (lane < 0 || lane >= n) continue;
      const alone = k === 0 || k === n, look = LOOKS[looks[lane]], s = -o, rim = side + o * SHELL, back = side + o * WIDTH, mine = turn ? s * -dir : s * dir; // mine は、当てる所のある端（＋1 が入る側）
      const near = mine > 0 ? whole(READER, PLAIN) : whole(PLAIN, READER);
      box(0.13, LENGTH - 0.13, 0, 0.09, side + o * 0.012, back - o * 0.012, BASE);
      band(near, side, rim, look.kind ?? "enamel", look.shell);
      plate(near, side, s, "brushed", STEEL);
      const hoop = whole(HOOP, HOOP), inside = whole(INNER, INNER);
      band(hoop, rim, back, ...look.hoop);
      for (let i = 1; i < hoop.length; i++) { const f = [[...hoop[i - 1], rim], [...hoop[i], rim], [...inside[i], rim], [...inside[i - 1], rim]]; if (Math.hypot(hoop[i][0] - inside[i][0], hoop[i][1] - inside[i][1]) > 1e-4 || Math.hypot(hoop[i - 1][0] - inside[i - 1][0], hoop[i - 1][1] - inside[i - 1][1]) > 1e-4) put(look.hoop[0], f, [0, 0, s], look.hoop[1]); }
      plate(inside, rim + o * 0.006, s, "enamel", "#121416"); // 枠の内側の、黒い樹脂の板
      if (alone) plate(hoop, back, o, "brushed", STEEL);

      // 通路に面した側の板。継ぎ目・取っ手・音の出る穴・点検の窓
      const skin = side + s * 0.0015, mark = (l0, l1, h0, h1, name = "ink", tint = "#ffffff") => put("wicket", [[l0, h0, skin], [l1, h0, skin], [l1, h1, skin], [l0, h1, skin]], [0, 0, s], tint, region(SOLID[name] ?? PLACES[name]));
      const long = width(lane) / 2 - 0.025, hinge = Math.max(0.35, long + 0.055), door = ways[lane] < 0 ? 1 : -1; // door は、扉が閉じる端
      for (const h of [0.385, 0.7]) mark(0.012, LENGTH - 0.012, h, h + 0.0025);
      if (hinge < 0.6) for (const h of [0.55]) mark(hinge + 0.03, LENGTH - hinge - 0.03, h, h + 0.0025);
      for (const l of [0.56, 1.04]) { mark(l, l + 0.0025, 0.1, 0.385); mark(l - 0.03, l + 0.05, 0.585, 0.605, "grille"); }
      mark(0.755, 0.845, 0.775, 0.815); mark(0.763, 0.837, 0.788, 0.812, "white", "#85898b");
      for (const end of [1, -1]) { // 入る側の端と、奥の端
        const q = (d) => (end > 0 ? d : LENGTH - d), span = (d0, d1) => [Math.min(q(d0), q(d1)), Math.max(q(d0), q(d1))], shuts = end === door;
        mark(...span(hinge - 0.03 - long, hinge + 0.03), 0.392, 0.688, shuts ? "ink" : "white", shuts ? "#ffffff" : "#3a3d3f"); // 扉をしまう、へこんだ所
        box(...span(hinge + 0.002, hinge + 0.026), 0.392, 0.688, side - s * 0.002, side + s * 0.016, "#d3d6d6", "brushed"); // 軸
        if (shuts) leaf([q(hinge - 0.017), side + s * 0.02], s * (long - 0.024), end, side + s * (width(lane) / 2), ways[lane] === 0 || ways[lane] === end, ways[lane] === 0 || ways[lane] === -end);
        else { // しまったままの扉。面とほぼそろう
          const [a, c] = span(hinge - 0.017 - long + 0.02, hinge - 0.004), deep = side + s * 0.008;
          put("wicket", [[a + 0.01, 0.41, deep], [c - 0.01, 0.41, deep], [c - 0.01, 0.67, deep], [a + 0.01, 0.67, deep]], [0, 0, s], "#ffffff", region(SOLID[steel ? "guard" : "door"]));
          for (const [l0, l1, nl] of [[a, a + 0.01, -1], [c, c - 0.01, 1]]) put("wicket", [[l0, 0.4, skin], [l1, 0.41, deep], [l1, 0.67, deep], [l0, 0.68, skin]], [nl * 0.6, 0, s * 0.8], "#ffffff", region(SOLID[steel ? "guard" : "door"]));
          for (const [h0, h1, nh] of [[0.4, 0.41, -1], [0.68, 0.67, 1]]) put("wicket", [[a, h0, skin], [c, h0, skin], [c - 0.01, h1, deep], [a + 0.01, h1, deep]], [0, nh * 0.6, s * 0.8], "#ffffff", region(SOLID[steel ? "guard" : "door"]));
        }

        // 端の面。輪郭に沿って絵を貼る。u は本体の幅の中の 0〜1 で、端に向かって立つ人から見て左から
        const shape = LINES[end === mine ? "reader" : "plain"], right = turn ? end * dir : -end * dir, [low, high] = [Math.min(side, rim), Math.max(side, rim)], across = (u) => (right > 0 ? low + u * SHELL : high - u * SHELL);
        const on = (line, sAt, lift) => { const p = line.spot(sAt, lift); return { p: [q(p.l), p.h], n: [end * p.n[0], p.n[1], 0] }; };
        const patch = (name, s0, s1, u0 = 0.04, u1 = 0.96, { line = shape, tint = "#ffffff", lift = 0.0015, at = across, cell = PLACES[name] ?? SOLID[name] } = {}) => {
          const cuts = line.stops(s0, s1);
          for (let i = 1; i < cuts.length; i++) { const [a, c] = [on(line, cuts[i - 1], lift), on(line, cuts[i], lift)], v = (x) => (x - s0) / (s1 - s0); put("wicket", [[...a.p, at(u0)], [...a.p, at(u1)], [...c.p, at(u1)], [...c.p, at(u0)]], a.n.map((x, j) => x + c.n[j]), tint, region(cell, v(cuts[i - 1]), v(cuts[i])), [a.n, a.n, c.n, c.n]); }
        };
        for (const seam of [0.385, 0.665]) { patch("ink", seam, seam + 0.0025, 0, 1); patch("ink", seam, seam + 0.0025, 0, 1, { line: LINES.hoop, at: (u) => rim + (back - rim) * u, tint: "#777777" }); }
        const number = (flip, u0, u1) => patch(null, 0.17, 0.205, u0, u1, { cell: [PLATE[0] + (lane % 6) * 110, PLATE[1] + (flip ? 90 : 0), 100, 80] });
        if (end !== mine) { number(true, 0.36, 0.7); patch("pane", 0.9, 0.98, 0.06, 0.94); continue; }
        const open = ways[lane] === 0 || ways[lane] === end, ticket = looks[lane] !== "green";
        number(false, 0.32, 0.66);
        patch("caution", 0.255, 0.35, 0.14, 0.86);
        patch(open ? (ticket ? "enter" : "only") : "refuse", 0.47, 0.585, 0.06, 0.94);
        if (ticket) {
          patch("ticket", 0.675, 0.742, 0.06, 0.94);
          patch("slot", 0.763, 0.832, 0.13, 0.87, { lift: 0.0025 });
          // きっぷの入口の、浮き出した黄色い枠
          const ring = (size) => Array.from({ length: 20 }, (_, i) => { const a = ((i + 0.5) / 20) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), k = 1 / Math.max(Math.abs(c), Math.abs(d)) ** 0.82; return [0.5 + c * k * (0.44 - size / SHELL), 0.7975 + d * k * (0.043 - size)]; }), rings = [[ring(0), 0.001], [ring(0.001), 0.006], [ring(0.0075), 0.006], [ring(0.009), 0.002]].map(([list, lift]) => list.map(([u, t]) => { const v = on(shape, t, lift); return { p: [...v.p, across(u)], n: v.n }; }));
          for (let r = 1; r < 4; r++) for (let i = 0; i < 20; i++) { const j = (i + 1) % 20; put("wicket", [rings[r - 1][i].p, rings[r - 1][j].p, rings[r][j].p, rings[r][i].p], rings[1][i].n, r === 2 ? "#ffffff" : "#d8d8d8", region(SOLID.yellow)); }
        } else patch("words", 0.685, 0.85, 0.06, 0.94);
        patch(open ? "card" : "stop", 0.885, 1.022, 0.03, 0.97);
        const hump = shape.at[READER.findIndex(([l]) => l === 0.345)];
        patch("title", hump + 0.004, hump + 0.046, 0.04, 0.96);
        patch("fare", hump + 0.052, hump + 0.142, 0.04, 0.96);
      }
      // 枠の上の、人を見つける黒い目と、黄色い帯
      for (const end of [1, -1]) {
        const q = (d) => (end > 0 ? d : LENGTH - d), m = (rim + back) / 2;
        box(Math.min(q(0.36), q(0.52)), Math.max(q(0.36), q(0.52)), TALL - 0.001, TALL + 0.011, m - 0.013, m + 0.013, "#15171a");
        if (end !== mine) continue;
        const right = turn ? end * dir : -end * dir, [low, high] = [Math.min(rim, back), Math.max(rim, back)], line = LINES.hoop, cuts = line.stops(0.66, 0.93), v = (x) => (x - 0.66) / 0.27, at = (u) => (right > 0 ? low + u * (high - low) : high - u * (high - low));
        for (let i = 1; i < cuts.length; i++) { const [a, c] = [cuts[i - 1], cuts[i]].map((x) => { const p = line.spot(x, 0.0015); return { p: [q(p.l), p.h], n: [end * p.n[0], p.n[1], 0] }; }); put("wicket", [[...a.p, at(0.16)], [...a.p, at(0.84)], [...c.p, at(0.84)], [...c.p, at(0.16)]], a.n.map((x, j) => x + c.n[j]), "#ffffff", region(PLACES.tape, v(cuts[i - 1]), v(cuts[i])), [a.n, a.n, c.n, c.n]); }
      }
    }
    w += WIDTH * ((k > 0) + (k < n)) + (k < n ? width(k) : 0);
  }
  // 余った幅をふさぐ、ステンレスの柵
  for (const [a, c] of [[w0, start], [start + total(n), w1]]) {
    if (c - a < 0.12) continue;
    const l = LENGTH / 2;
    for (const h of [0.12, 0.95]) box(l - 0.02, l + 0.02, h, h + 0.04, a, c, "#c4c8c9", "brushed");
    for (let k = 0, count = Math.max(1, Math.round((c - a) / 0.12)); k <= count; k++) { const at = a + 0.02 + ((c - a - 0.04) * k) / count; box(l - 0.012, l + 0.012, k % count ? 0.14 : 0, 0.97, at - 0.012, at + 0.012, "#c4c8c9", "brushed"); }
  }
}
