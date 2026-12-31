// 街の道路標識。一時停止・進入禁止・一方通行・最高速度・駐車禁止・横断歩道・踏切ありと、大きな交差点の手前の案内標識。
// 場所は、道のつながり・幅・一方通行・信号・横断歩道・踏切のデータから決める。実物の標識の位置を写したものではない。
// 形は x = 進む向きの左、y = 上、z = 進む向き。足元が原点で、表は走ってくる車（-z）に向く。
// 絵と板の輪郭は、標準図と実物の写真から測ったもの（sign-shapes.js）。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { SIGNS } from "./sign-shapes.js?v=87";

const GROUND = -0.6;
const SHOWN = 360, MOST = 400; // 描く距離 (m) と、種類ごとの上限
const CELL = 200;
const APART = 3.5; // 標識どうしの間隔 (m)
const SLIDES = [0, 0.8, 1.6, 2.6, 3.8, 5.2]; // 立てられない所では、手前へずらす (m)
const GOTHIC = '"BIZ UDPGothic", "Yu Gothic", "Hiragino Sans", "Noto Sans JP", sans-serif';
// 反射材の色。標準図の色と、晴れた日の写真で測った色の間
const RED = "#b0101b", BLUE = "#064b96", WHITE = "#f1f2ef", YELLOW = "#f4c812", BLACK = "#17181a";
const INK = { red: RED, blue: BLUE, white: WHITE, yellow: YELLOW, black: BLACK };

// ---------- 絵 ----------
const S = 512, COLUMNS = 4, ROWS = 4, EDGE = 0.01; // EDGE は、となりの絵がにじまないように空ける縁
const polygon = (g, color, points) => { g.fillStyle = color; g.beginPath(); points.forEach((p) => g.lineTo(...p)); g.closePath(); g.fill(); };
const word = (g, text, x, y, size, color, width, font = GOTHIC) => { Object.assign(g, { font: `bold ${size}px ${font}`, fillStyle: color, textAlign: "center", textBaseline: "middle" }); g.fillText(text, x, y, width); };
/** 測った標識 name を、1000 × 1000 の座標で描く。 */
function drawn(g, { base, rim, layers }) {
  const fill = (color, loops) => {
    g.fillStyle = color; g.beginPath();
    for (const l of loops) {
      if (l.length === 3) { g.moveTo(l[0] + l[2], l[1]); g.arc(...l, 0, Math.PI * 2); } else for (let i = 0; i < l.length; i += 2) g[i ? "lineTo" : "moveTo"](l[i], l[i + 1]);
      g.closePath();
    }
    g.fill("evenodd");
  };
  g.fillStyle = INK[base]; g.fillRect(-20, -20, 1040, 1040);
  if (rim.length === 3) { g.fillStyle = WHITE; g.fillRect(-20, -20, 1040, 1040); fill(INK[base], [[500, 500, 485]]); } // 丸い標識は、白い縁が板の端まである
  for (const [color, ...loops] of layers) fill(INK[color], loops);
}
const flat = (color) => (g) => { g.fillStyle = color; g.fillRect(-20, -20, 1040, 1040); };
const FACES = {
  ...Object.fromEntries(Object.entries(SIGNS).map(([name, sign]) => [name, (g) => drawn(g, sign)])),
  except(g) { // 補助標識
    flat(WHITE)(g);
    g.save(); g.scale(1, 2.5);
    word(g, "自転車を除く", 500, 207, 150, BLACK, 880);
    g.restore();
  },
  steel: flat("#a3a8a8"), paint: flat("#d3d5d1"),
};
const NAMES = Object.keys(FACES);
function atlas() {
  const canvas = document.createElement("canvas");
  canvas.width = S * COLUMNS;
  canvas.height = S * ROWS;
  const g = canvas.getContext("2d");
  NAMES.forEach((name, i) => {
    g.save();
    g.translate((i % COLUMNS) * S, Math.floor(i / COLUMNS) * S);
    g.beginPath(); g.rect(0, 0, S, S); g.clip();
    g.save(); g.translate(S * EDGE, S * EDGE); g.scale((S * (1 - 2 * EDGE)) / 1000, (S * (1 - 2 * EDGE)) / 1000);
    FACES[name](g);
    g.restore();
    // 反射材の細かい目
    g.fillStyle = "rgba(20,24,30,0.05)";
    for (let y = 0; y < S; y += 5) g.fillRect(0, y, S, 1.4);
    // 雨だれと日焼け。上から筋になって薄く汚れる
    const fade = g.createLinearGradient(0, 0, 0, S);
    fade.addColorStop(0, "rgba(70,66,54,0.16)"); fade.addColorStop(0.18, "rgba(120,116,100,0.03)"); fade.addColorStop(1, "rgba(80,76,62,0.09)");
    g.fillStyle = fade; g.fillRect(0, 0, S, S);
    for (let k = 0; k < 14; k++) { const v = Math.abs(Math.sin((i * 31 + k) * 12.9898) * 43758.5453) % 1; g.fillStyle = `rgba(60,55,44,${0.01 + 0.025 * v})`; g.fillRect(((k * 197 + i * 83) % 509), 0, 3 + v * 9, S * (0.25 + 0.7 * v)); }
    g.restore();
  });
  return texture(canvas);
}
function texture(canvas) {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

// ---------- 形 ----------
/** 絵 name の、左から u・下から v (0〜1) の点。 */
function pin(geometry, name, uv) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry, i = NAMES.indexOf(name), list = [];
  for (let k = 0; k < g.attributes.position.count; k++) {
    const [u, v] = uv ? uv(k) : [0.5, 0.5];
    list.push(((i % COLUMNS) + u) / COLUMNS, 1 - (Math.floor(i / COLUMNS) + 1 - v) / ROWS);
  }
  g.setAttribute("uv", new THREE.Float32BufferAttribute(list, 2));
  return g;
}
const tube = (r, from, to, x, z, name = "paint") => pin(new THREE.CylinderGeometry(r, r, to - from, 10).translate(x, (from + to) / 2, z), name);
const bar = (w, h, d, x, y, z, name = "steel") => pin(new THREE.BoxGeometry(w, h, d).translate(x, y, z), name);
/** 角を丸めた多角形。points は中心からの位置。 */
function rounded(points, r) {
  const shape = new THREE.Shape();
  points.forEach((p, i) => {
    const toward = (q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + ((q[0] - p[0]) / l) * r, p[1] + ((q[1] - p[1]) / l) * r]; };
    const a = toward(points.at(i - 1)), b = toward(points[(i + 1) % points.length]);
    if (i) shape.lineTo(...a); else shape.moveTo(...a);
    shape.quadraticCurveTo(...p, ...b);
  });
  return shape;
}
const slab = (w, h, r = 0.02) => rounded([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], r);
// 板の幅 (m)。丸は直径 0.6、一時停止は一辺 0.8、横断歩道は底辺 0.6、警戒標識は一辺 0.45。高さは、測った縦横比から決まる
const WIDE = { stop: 0.8, railway: 0.63 };
const BOARDS = Object.fromEntries(Object.entries(SIGNS).map(([name, { ratio, rim }]) => {
  const w = WIDE[name] ?? 0.6, h = w / ratio;
  if (rim.length === 3) return [name, [new THREE.Shape().absarc(0, 0, w / 2, 0, Math.PI * 2), w, w]];
  const points = [];
  for (let i = 0; i < rim.length; i += 2) points.push(new THREE.Vector2((rim[i] / 1000 - 0.5) * w, (0.5 - rim[i + 1] / 1000) * h));
  return [name, [new THREE.Shape(points), w, h]];
}));
BOARDS.except = [slab(0.5, 0.2), 0.5, 0.2];
/** 表が -z を向く板。中心の高さが y。裏には補強材と、柱を抱く留め金が付く。 */
function board(name, y) {
  const [shape, w, h] = BOARDS[name], face = new THREE.ShapeGeometry(shape, 24).toNonIndexed(), p = face.attributes.position, T = 0.012;
  pin(face, name, (k) => [EDGE + (1 - 2 * EDGE) * (p.getX(k) / w + 0.5), EDGE + (1 - 2 * EDGE) * (p.getY(k) / h + 0.5)]);
  const back = pin(new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false, curveSegments: 24 }), "steel"), parts = [face.rotateY(Math.PI).translate(0, y, -0.062), back.translate(0, y, -0.06)];
  for (const k of h < 0.3 ? [0] : name === "stop" ? [0.3, 0.02] : [0.21, -0.21]) {
    const wide = name === "stop" ? w * (0.55 + k) : name === "railway" ? w * 0.42 : w * 0.72;
    parts.push(bar(wide, 0.04, 0.014, 0, y + h * k, -0.041), pin(new THREE.CylinderGeometry(0.036, 0.036, 0.034, 12).translate(0, y + h * k, 0), "steel"));
    for (const x of [-0.045, 0.045]) parts.push(bar(0.03, 0.034, 0.05, x, y + h * k, -0.012));
  }
  return parts;
}
const post = (top) => [tube(0.03, -0.3, top, 0, 0), tube(0.032, top, top + 0.015, 0, 0, "steel")]; // 直径 60.5 mm の鋼管
const LOW = 2.1, HIGH = 2.5; // 板の下端の高さ (m)。歩道のない細い道と、歩道のある道
const twice = (name, back, y) => [...board(name, y).map((g) => g.rotateY(-Math.PI / 2)), ...board(back, y).map((g) => g.rotateY(Math.PI / 2))];
const KINDS = {
  stop: () => [...post(LOW + 0.74), ...board("stop", LOW + 0.36)],
  noEntry: () => [...post(LOW + 0.84), ...board("noEntry", LOW + 0.52), ...board("except", LOW + 0.1)],
  // 道に沿って立ち、交わる道から見える。両面に、進む向きの矢印
  oneWay: () => [...post(LOW + 0.62), ...twice("left", "right", LOW + 0.4), ...twice("except", "except", LOW + 0.1)],
  slow: () => [...post(LOW + 0.64), ...board("thirty", LOW + 0.3)],
  street: () => [...post(HIGH + 1.27), ...board("forty", HIGH + 0.94), ...board("noParking", HIGH + 0.31)],
  noParking: () => [...post(HIGH + 0.64), ...board("noParking", HIGH + 0.3)],
  shared: () => [...post(HIGH + 0.64), ...board("shared", HIGH + 0.3)],
  zebra: () => [...post(HIGH + 0.66), ...board("zebra", HIGH + 0.35)],
  children: () => [...post(HIGH + 0.66), ...board("children", HIGH + 0.35)],
  railway: () => [...post(LOW + 0.6), ...board("railway", LOW + 0.32)],
};
const PANELS = 12; // 同時に見せる案内標識の数
const PANEL = [2.7, 1.8], RAISED = 5; // 案内標識の幅と高さ、車道の上の高さ (m)
/** 案内標識の柱。車道の上へ腕を伸ばす。 */
function gantry() {
  const x = -1.1 - PANEL[0] / 2, y = RAISED + PANEL[1] / 2, arm = 1.1 + PANEL[0] - 0.15;
  const parts = [tube(0.11, -0.3, RAISED + PANEL[1] + 0.1, 0, 0.1), bar(0.5, 0.05, 0.5, 0, 0.02, 0.1)];
  for (const k of [-0.5, 0.5]) parts.push(pin(new THREE.CylinderGeometry(0.05, 0.05, arm, 10).rotateZ(Math.PI / 2).translate(-arm / 2, y + k, 0.1), "paint"));
  parts.push(bar(...PANEL, 0.03, x, y, 0.02));
  return parts;
}

/** 案内標識の絵を canvas に描く。names は { ahead, left, right }。それぞれ [漢字, ローマ字] で、道のない向きは undefined。 */
function guide(canvas, names) {
  const g = canvas.getContext("2d");
  g.lineCap = "butt"; g.fillStyle = BLUE; g.fillRect(0, 0, 768, 512);
  Object.assign(g, { strokeStyle: WHITE, lineWidth: 9 });
  g.beginPath(); g.roundRect(14, 14, 740, 484, 26); g.stroke();
  const head = (x, y, dx, dy) => polygon(g, WHITE, [[x + dx * 46, y + dy * 46], [x - dy * 40, y + dx * 40], [x + dy * 40, y - dx * 40]]);
  const line = (...points) => { Object.assign(g, { strokeStyle: WHITE, lineWidth: 34, lineCap: "butt", lineJoin: "miter" }); g.beginPath(); points.forEach((p) => g.lineTo(...p)); g.stroke(); };
  const { ahead, left, right } = names;
  line([384, 470], [384, ahead === undefined ? 283 : 200]);
  if (ahead !== undefined) head(384, 200, 0, -1);
  if (left !== undefined) { line([384, 300], [298, 300]); head(298, 300, -1, 0); }
  if (right !== undefined) { line([384, 300], [470, 300]); head(470, 300, 1, 0); }
  const label = (name, x, y, width) => { if (!name) return; word(g, name[0], x, y, 66, WHITE, width); word(g, name[1], x, y + 54, 34, WHITE, width, "Arial, sans-serif"); };
  label(ahead, 384, 72, 520);
  label(left, 134, 282, 206);
  label(right, 634, 282, 206);
}
// 案内標識に書く地名。位置は、同じ名前の駅のもの
const TOWNS = { 登戸: ["登戸", "Noborito"], 武蔵溝ノ口: ["溝口", "Mizonokuchi"], 武蔵新城: ["新城", "Shinjo"], 武蔵中原: ["中原", "Nakahara"], 武蔵小杉: ["小杉", "Kosugi"], 平間: ["平間", "Hirama"], 鹿島田: ["鹿島田", "Kashimada"], 矢向: ["矢向", "Yako"], 川崎: ["川崎", "Kawasaki"] };

// ---------- 並べ方 ----------
const luck = (n) => Math.abs(Math.sin(n * 12.9898 + 4.1) * 43758.5453) % 1; // いつも同じになる乱数
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)); // a から b への回り。左が正

export class RoadSigns {
  constructor(world, site) {
    Object.assign(this, { world, site, cells: new Map(), taken: new Map(), guides: [], last: null, count: 0 });
    const map = atlas();
    this.material = new THREE.MeshStandardMaterial({ map, emissiveMap: map, color: "#d6d6d6", emissive: "#ffffff", emissiveIntensity: 0.07, roughness: 0.75 }); // 反射材の板なので、日陰でも読める明るさにする
    this.materials = [this.material];
    this.meshes = Object.fromEntries([...Object.entries(KINDS), ["gantry", gantry]].map(([name, make]) => {
      const parts = make().map((g) => { const f = g.index ? g.toNonIndexed() : g; for (const key of Object.keys(f.attributes)) if (!["position", "normal", "uv"].includes(key)) f.deleteAttribute(key); return f; });
      const mesh = new THREE.InstancedMesh(mergeGeometries(parts), this.material, name === "gantry" ? 40 : MOST);
      Object.assign(mesh, { count: 0, visible: false, castShadow: true, receiveShadow: true, frustumCulled: false }); // まわりの分だけを入れてある
      world.add(mesh);
      return [name, mesh];
    }));
    // 案内標識の板。近くの分だけ、絵を描き直して使い回す
    const panel = new THREE.PlaneGeometry(...PANEL).rotateY(Math.PI).translate(-1.1 - PANEL[0] / 2, RAISED + PANEL[1] / 2, 0);
    this.panels = Array.from({ length: PANELS }, () => {
      const canvas = Object.assign(document.createElement("canvas"), { width: 768, height: 512 }), drawn = texture(canvas);
      const mesh = new THREE.Mesh(panel, new THREE.MeshStandardMaterial({ map: drawn, emissiveMap: drawn, color: "#d6d6d6", emissive: "#ffffff", emissiveIntensity: 0.07, roughness: 0.75 }));
      Object.assign(mesh, { visible: false, receiveShadow: true });
      this.materials.push(mesh.material);
      world.add(mesh);
      return { mesh, canvas, sign: null };
    });
    this.matrix = new THREE.Matrix4();
    this.#plan();
  }

  /** 道の始まりから s (m) の点と向き。 */
  #at({ line, at }, s) {
    let i = 1;
    while (i < at.length - 1 && at[i] < s) i++;
    const p = line[i - 1], q = line[i], t = (s - at[i - 1]) / (at[i] - at[i - 1] || 1);
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, Math.atan2(q[0] - p[0], q[1] - p[1])];
  }

  /** 道の中心 (x, z) から、向き a の左へ寄せて立てる。立てられたら true。 */
  #stand(name, x, z, a, half, walk, extra) {
    const { site } = this, off = walk ? half + 0.4 : Math.max(half - 0.05, Math.max(1.95, half / 2 + 0.95) + 0.24), px = x + Math.cos(a) * off, pz = z - Math.sin(a) * off;
    const key = (i, k) => (Math.floor(px / APART) + i) * 65536 + Math.floor(pz / APART) + k;
    for (const i of [-1, 0, 1]) for (const k of [-1, 0, 1]) if (this.taken.get(key(i, k))?.some((q) => Math.hypot(q[0] - px, q[1] - pz) < APART)) return false;
    if (!site.free(px, pz, { road: walk ? 0.25 : -9, cars: 0.2, wall: 0.38, porch: 0.1, fence: 0.4, line: 1 })) return false;
    if (!this.taken.has(key(0, 0))) this.taken.set(key(0, 0), []);
    this.taken.get(key(0, 0)).push([px, pz]);
    site.things.add(px - 0.5, pz - 0.5, px + 0.5, pz + 0.5, { x: px, z: pz, r: 0.5 }); // 人と電柱がよける
    const cell = `${Math.floor(px / CELL)},${Math.floor(pz / CELL)}`, sign = { name, x: px, y: site.terrain.at(px, pz) + GROUND, z: pz, a, ...extra };
    if (!this.cells.has(cell)) this.cells.set(cell, []);
    this.cells.get(cell).push(sign);
    this.count++;
    return true;
  }
  /** 道の s (m) の左に、車線の向きへ立てる。だめなら手前へずらす。 */
  #along(name, lane, s, extra) {
    return SLIDES.some((d) => { if (s - d < 1.5) return false; const [x, z, a] = this.#at(lane, s - d); return this.#stand(name, x, z, a, lane.half, lane.kind === 2, extra); });
  }

  #plan() {
    const { site } = this, { nodes, lanes, signals } = site.streetcars, roads = lanes.filter((lane) => lane.deck === null && !lane.fast);
    const into = nodes.map(() => []), out = nodes.map(() => []);
    for (const lane of roads) { into[lane.to].push(lane); out[lane.from].push(lane); }
    const lamps = signals.filter(Boolean), lit = (x, z, r) => lamps.some((q) => Math.hypot(q.x - x, q.z - z) < r);

    // 案内標識。広い道どうしの交差点の手前
    for (const lane of roads) if (lane.kind === 2 && lane.light && lane.length > 45) this.#guide(lane, roads);
    // 踏切あり
    for (const lane of roads) for (const { stop } of lane.gates) if (stop > 12) this.#along("railway", lane, Math.max(4, stop - 30));
    // 一時停止。信号のない交差点で、突き当たる道か、狭いほうの道に立てる
    nodes.forEach((node, n) => {
      if (node.signal >= 0 || node.arms < 3 || lit(node.x, node.z, 16)) return;
      const rank = (lane) => lane.half + (lane.kind === 2 ? 10 : 0), arms = [...into[n].map((lane) => [lane.end, lane]), ...out[n].filter((lane) => !lane.twin).map((lane) => [lane.start + Math.PI, lane])]; // 向きは、交差点へ入る向き
      const facing = (a) => arms.filter(([b]) => Math.abs(turn(a, b + Math.PI)) < 0.6);
      for (const lane of into[n]) {
        const opposite = facing(lane.end), across = arms.filter(([b]) => Math.abs(Math.sin(b - lane.end)) > 0.6).map(([, o]) => rank(o)), mine = Math.max(rank(lane), ...opposite.map(([, o]) => rank(o)));
        if (!across.length || lane.length < 9) continue;
        const major = Math.max(...across), tie = Math.abs(major - mine) < 0.3, flat = Math.abs(Math.sin(lane.end)) > 0.7071;
        const yields = !opposite.length ? major > mine - 0.3 : major > mine + 0.3 || (tie && across.length > 1 && flat === luck(n) < 0.5); // 同じ幅の十字路は、どちらか一方だけ
        if (yields && luck(n + 7000) < (major > 10 ? 0.95 : 0.75)) this.#along("stop", lane, lane.line_);
      }
    });
    // 一方通行と進入禁止。同じ向きの一方通行がまっすぐ続く所では省く
    for (const lane of roads) {
      if (!lane.oneway || lane.kind !== 1 || lane.length < 12) continue;
      const goes = (list, a, key) => list.some((o) => o !== lane && o.oneway && Math.abs(turn(a, o[key])) < 0.6);
      if (!goes(into[lane.from], lane.start, "end")) SLIDES.some((d) => { const s = nodes[lane.from].big + 1.5 + d; if (s > lane.length - 3) return false; const [x, z, a] = this.#at(lane, s); return this.#stand("oneWay", x, z, a, lane.half, false); });
      if (nodes[lane.to].arms > 1 && !goes(out[lane.to], lane.end, "start")) SLIDES.some((d) => { const s = lane.length - nodes[lane.to].big - 1.5 - d; if (s < 3) return false; const [x, z, a] = this.#at(lane, s); return this.#stand("noEntry", x, z, a + Math.PI, lane.half, false); });
    }
    // 横断歩道。信号のない所だけ
    for (const [x, z, angle, w, oneway] of site.zebras) {
      const half = w / 20, a = angle / 1000;
      if (half < 2.4 || lit(x / 10, z / 10, half + 24)) continue;
      for (const b of oneway ? [a] : [a, a + Math.PI]) [2.3, 3, 1.9, 4].some((d) => this.#stand(luck(x + z) < 0.4 ? "children" : "zebra", x / 10 - Math.sin(b) * d, z / 10 - Math.cos(b) * d, b, half, half > 3.6 || w === 43));
    }
    // 最高速度・駐車禁止・自転車と歩行者の歩道
    roads.forEach((lane, i) => {
      if (lane.kind === 2) {
        for (let s = 24 + luck(i) * 30, k = 0; s < lane.length - 12; s += 85, k++) this.#along(["street", "noParking", "shared"][Math.floor(luck(i + k * 31) * 3)], lane, s);
      } else if (lane.half >= 2.4 && lane.length > 45 && luck(i) < 0.25) this.#along("slow", lane, 16 + luck(i + 5) * 12);
    });
  }

  /** 案内標識。曲がる先の道の向きにある町の名前を書く。 */
  #guide(lane, roads) {
    const { site } = this, q = site.streetcars.signals[lane.light.signal], ways = {};
    if (!q || this.guides.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 12 && Math.abs(turn(o.a, lane.end)) < 0.5)) return;
    for (const o of roads) {
      if (o.kind !== 2 || o.length < 25 || Math.hypot(o.line[0][0] - q.x, o.line[0][1] - q.z) > 24) continue;
      const [x, z] = this.#at(o, Math.min(o.length, 25));
      if (Math.hypot(x - q.x, z - q.z) < Math.hypot(o.line[0][0] - q.x, o.line[0][1] - q.z) + 8) continue; // 交差点から出ていく道だけ
      const t = turn(lane.end, o.start), key = Math.abs(t) < 0.6 ? "ahead" : Math.abs(t) > 2.4 ? null : t > 0 ? "left" : "right";
      if (key) ways[key] ??= o.start;
    }
    if (ways.left === undefined && ways.right === undefined) return;
    const used = new Set(), names = {};
    for (const key of ["ahead", "left", "right"]) {
      if (ways[key] === undefined) continue;
      let best = null, least = Infinity;
      for (const { name, middle } of site.lines.stations) {
        if (!TOWNS[name] || used.has(name)) continue;
        const p = site.route.at(middle), far = Math.hypot(p.x - q.x, p.z - q.z), off = Math.abs(turn(ways[key], Math.atan2(p.x - q.x, p.z - q.z)));
        const cost = far * (1 + off * 2) * (name === "川崎" || name === "武蔵小杉" || name === "武蔵溝ノ口" ? 0.6 : 1);
        if (far > 500 && off < 0.75 && cost < least) [best, least] = [name, cost];
      }
      if (!best) return; // 書く地名のない向きがあれば、立てない
      used.add(best);
      names[key] = TOWNS[best];
    }
    if (this.#along("gantry", lane, Math.max(6, lane.length - 45), { names })) this.guides.push({ x: q.x, z: q.z, a: lane.end });
  }

  /** (x, z) は自分の位置。見える範囲だけを描く。 */
  update({ x, z }) {
    if (this.last && Math.hypot(this.last.x - x, this.last.z - z) < 20) return;
    this.last = { x, z };
    const counts = Object.fromEntries(Object.keys(this.meshes).map((name) => [name, 0])), { matrix } = this, guides = [];
    for (const [key, list] of this.cells) {
      const [i, k] = key.split(",").map(Number), far = Math.hypot((i + 0.5) * CELL - x, (k + 0.5) * CELL - z) > SHOWN + CELL;
      for (const sign of list) {
        const mesh = this.meshes[sign.name], near = !far && Math.hypot(sign.x - x, sign.z - z) < SHOWN;
        if (near && sign.names) guides.push(sign);
        if (!near || counts[sign.name] >= mesh.instanceMatrix.count) continue;
        mesh.setMatrixAt(counts[sign.name]++, matrix.makeRotationY(sign.a).setPosition(sign.x, sign.y, sign.z));
      }
    }
    this.#show(guides.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).slice(0, PANELS));
    for (const [name, mesh] of Object.entries(this.meshes)) {
      mesh.count = counts[name];
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** 近くの案内標識 list に、板を割り当てる。 */
  #show(list) {
    const { panels } = this;
    for (const p of panels) if (p.sign && !list.includes(p.sign)) { p.sign = null; p.mesh.visible = false; }
    for (const sign of list) {
      if (panels.some((p) => p.sign === sign)) continue;
      const free = panels.find((p) => !p.sign);
      if (!free) return;
      free.sign = sign;
      guide(free.canvas, sign.names);
      free.mesh.material.map.needsUpdate = true;
      free.mesh.position.set(sign.x, sign.y, sign.z);
      free.mesh.rotation.y = sign.a;
      free.mesh.visible = true;
    }
  }
}