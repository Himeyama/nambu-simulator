// 建物が取り壊された跡地と運動場。地形に沿わせて地面に重ねる。
// 座標は、武蔵中原駅の中心から測った [横位置 x（左が正）, 距離 z（川崎側が正）]。形は航空写真から拾った。
import * as THREE from "three";
import { Builder } from "./scenery.js?v=37";
import { OVERLAY, detail } from "./surface.js?v=37";

const GROUND = -0.6;
const STEP = 5; // 地形に沿わせるときの網の目 (m)

// 運動場 FRONTIERS Field。A は長い辺、B は短い辺の向き
const CENTER = [304.75, -470.5], A = [0.568, 0.823], B = [-0.823, 0.568], HALF = [62.5, 37.8];
const onField = (a, c) => [CENTER[0] + A[0] * a + B[0] * c, CENTER[1] + A[1] * a + B[1] * c];
const FIELD = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, c]) => onField(HALF[0] * a, HALF[1] * c));
const RIM = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, c]) => onField((HALF[0] + 1.6) * a, (HALF[1] + 1.6) * c));
const COURTS = [[307, -557], [272, -608], [206, -562], [239, -510]]; // 隣のコート

// 取り壊しの跡地。中の道は使われていないので、上から塗りつぶす
const WEST = [[232, -459], [174, -545], [92, -492], [32, -453], [30, -402], [60, -402], [92, -373]];
const MIDDLE = [[328, -330], [296, -378], [247, -460], [128, -376], [180, -293], [193, -262], [201, -247]];
const EAST = [[208, -200], [231, -213], [309, -261], [377, -303], [381, -310], [405, -350], [411, -361], [398, -369], [378, -356], [335, -322], [299, -296], [194, -232]];
const SOUTH = [[202, -197], [166, -173], [88, -124], [80, -127], [46, -160], [66, -184], [88, -190], [100, -196], [165, -213], [186, -227]];

function random(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function trace(g, points) {
  g.beginPath();
  points.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
  g.closePath();
}
const fill = (g, points, color) => { trace(g, points); g.fillStyle = color; g.fill(); };
const outline = (g, points, color, width) => { trace(g, points); Object.assign(g, { strokeStyle: color, lineWidth: width }); g.stroke(); };
/** 中心 (x, z)、縦横 w × d、傾き turn の四角。 */
const block = (x, z, w, d, turn = 0.605) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, c]) => {
  const p = (a * w) / 2, q = (c * d) / 2;
  return [x + p * Math.cos(turn) - q * Math.sin(turn), z + p * Math.sin(turn) + q * Math.cos(turn)];
});

/** 更地の土。むら、重機の跡、残った基礎を描く。 */
function bare(g, points, base, spots, seed, tracks) {
  const rng = random(seed), xs = points.map((p) => p[0]), zs = points.map((p) => p[1]);
  const x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0, d = Math.max(...zs) - z0;
  g.save();
  trace(g, points);
  g.clip();
  g.fillStyle = base;
  g.fillRect(x0, z0, w, d);
  for (let i = 0; i < (w * d) / 45; i++) { // ぼやけた、むら
    const x = x0 + rng() * w, z = z0 + rng() * d, r = 2 + rng() * 9, soft = g.createRadialGradient(x, z, 0, x, z, r);
    soft.addColorStop(0, spots[Math.floor(rng() * spots.length)]);
    soft.addColorStop(1, "rgba(0,0,0,0)");
    g.globalAlpha = 0.18 + rng() * 0.3;
    g.fillStyle = soft;
    g.fillRect(x - r, z - r, r * 2, r * 2);
  }
  g.lineWidth = 0.45;
  g.strokeStyle = tracks;
  for (let i = 0; i < (w * d) / 1100; i++) { // 重機の通った跡
    const x = x0 + rng() * w, z = z0 + rng() * d, a = 0.605 + (rng() < 0.5 ? 0 : Math.PI / 2) + (rng() - 0.5) * 0.5, l = 18 + rng() * 40, bend = (rng() - 0.5) * 16;
    g.globalAlpha = 0.14 + rng() * 0.16;
    for (const side of [-1.1, 1.1]) {
      const ox = x - Math.sin(a) * side, oz = z + Math.cos(a) * side;
      g.beginPath();
      g.moveTo(ox, oz);
      g.quadraticCurveTo(ox + (Math.cos(a) * l) / 2 - Math.sin(a) * bend, oz + (Math.sin(a) * l) / 2 + Math.cos(a) * bend, ox + Math.cos(a) * l, oz + Math.sin(a) * l);
      g.stroke();
    }
  }
  g.globalAlpha = 1;
  return () => g.restore();
}

/** コンクリートの床や基礎の跡。割れ目と縁の影を付ける。 */
function slab(g, points, color, rng) {
  outline(g, points, "rgba(40,38,34,0.35)", 0.9);
  fill(g, points, color);
  g.save();
  trace(g, points);
  g.clip();
  g.lineWidth = 0.18;
  g.strokeStyle = "rgba(60,58,54,0.4)";
  const [p, q, , s] = points;
  for (let i = 1; i < 6; i++) for (const [a, c] of [[q, s], [s, q]]) {
    const t = i / 6 + (rng() - 0.5) * 0.04, x = p[0] + (a[0] - p[0]) * t, z = p[1] + (a[1] - p[1]) * t;
    g.beginPath(); g.moveTo(x, z); g.lineTo(x + c[0] - p[0], z + c[1] - p[1]); g.stroke();
  }
  g.restore();
}

function drawSports(g) {
  // ---- 芝の運動場 ----
  fill(g, RIM, "#c9cbc8");
  fill(g, FIELD, "#3f6e48");
  g.save();
  g.transform(A[0], A[1], B[0], B[1], ...CENTER);
  const YARD = 0.9144, GOAL = 50 * YARD, END = 60 * YARD, SIDE = 26.65 * YARD;
  for (let i = -6; i < 6; i++) { g.fillStyle = i % 2 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.05)"; g.fillRect(i * 10 * YARD, -HALF[1], 10 * YARD, HALF[1] * 2); } // 刈り目の濃淡
  const white = "#dfe6de";
  g.strokeStyle = white;
  g.lineWidth = 0.3;
  g.strokeRect(-END, -SIDE, END * 2, SIDE * 2);
  g.lineWidth = 0.16;
  const line = (x0, y0, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  for (let y = -50; y <= 50; y += 5) line(y * YARD, -SIDE, y * YARD, SIDE);
  for (let y = -49; y < 50; y++) if (y % 5) for (const v of [-SIDE + 0.6, -5.6, 5.6, SIDE - 0.6]) line(y * YARD, v - 0.35, y * YARD, v + 0.35);
  for (const s of [-1, 1]) for (const v of [SIDE + 2, SIDE + 4]) line(-25 * YARD, s * v, 25 * YARD, s * v); // ベンチの前の線
  g.fillStyle = white;
  g.font = "bold 2.6px Arial, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (let y = -40; y <= 40; y += 10) for (const s of [-1, 1]) {
    g.save();
    g.translate(y * YARD, s * (SIDE - 8));
    if (s < 0) g.rotate(Math.PI);
    const text = String(50 - Math.abs(y));
    g.fillText(text[0], -1.3, 0);
    g.fillText(text[1], 1.3, 0);
    g.restore();
  }
  // 中央の、羽を広げた鳥の印
  const bird = [[-4.6, 1.2], [-1.6, -0.6], [0.6, -4.2], [1.4, -1.6], [3.8, -3.4], [2.8, -0.4], [5.2, 0.4], [2.4, 1.2], [3, 3.4], [0.2, 2], [-1.8, 3.6], [-1.6, 1.6]];
  outline(g, bird, "#e8e5dc", 0.9);
  fill(g, bird, "#b98c6c");
  g.restore();

  // ---- 隣のコート ----
  fill(g, COURTS, "#5d5f61");
  const white2 = [[293, -572], [299.5, -559], [238, -515], [227, -528]];
  fill(g, white2, "#c4c9cc");
  fill(g, [[299, -558.5], [296, -563], [234, -523], [237, -516]], "#b9686a"); // 赤い走路
  g.strokeStyle = "#dfd2d0";
  g.lineWidth = 0.15;
  for (let i = 1; i < 5; i++) { const t = i / 5; g.beginPath(); g.moveTo(299 - 3 * t, -558.5 - 4.5 * t); g.lineTo(237 - 3 * t, -516 - 7 * t); g.stroke(); }
  const blue = [[291, -575], [267, -599], [230, -576], [253, -551]];
  fill(g, blue, "#4d7d99");
  const turf = (a, c) => { const m = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; return m(m(blue[0], blue[3], a), m(blue[1], blue[2], a), c); };
  for (const [a0, a1] of [[0.07, 0.48], [0.52, 0.93]]) { // テニスとバスケットのコートの線
    outline(g, [turf(a0, 0.1), turf(a1, 0.1), turf(a1, 0.9), turf(a0, 0.9)], "#d5dfe4", 0.18);
    const p = turf(a0, 0.5), q = turf(a1, 0.5), m = turf((a0 + a1) / 2, 0.5);
    g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke();
    g.beginPath(); g.arc(m[0], m[1], 2.4, 0, 7); g.stroke();
  }
  fill(g, [[254, -551], [238, -536], [217, -564], [233, -579]], "#2d3f55");
  fill(g, [[250.5, -551.5], [239, -541], [221.5, -563.5], [233, -574]], "#d9a257"); // 砂のコート
  outline(g, [[248, -552], [239.5, -544.5], [225, -563], [233.5, -570.5]], "#4a5a6a", 0.15);
}

function drawWest(g) {
  const end = bare(g, WEST, "#8a7a63", ["#a3947b", "#6f6250", "#96866c", "#b0a58f", "#77706a"], 11, "#5a4d3c"), rng = random(5);
  // シートと、建物の基礎を抜いた跡
  for (const [x, z, w, d] of [[185, -500, 74, 20], [118, -447, 88, 22], [92, -430, 80, 10], [68, -424, 70, 15]]) {
    const points = block(x, z, d, w, -0.60);
    outline(g, points, "rgba(70,60,48,0.5)", 1.6);
    fill(g, points, "#7f8f9b");
    for (let i = 0; i < 9; i++) fill(g, block(x + Math.sin(0.6) * (i / 8 - 0.5) * w * 0.88, z + Math.cos(0.6) * (i / 8 - 0.5) * w * 0.88, d - 1, 0.5, -0.6), i % 3 ? "#93a3ae" : "#6d7c88"); // 継ぎ目
    if (rng() < 0.7) fill(g, block(x - 3 + rng() * 6, z - 9 + rng() * 18, 6, 9, -0.6 + rng() * 0.3), "#90816a");
  }
  slab(g, block(166, -473, 14, 12, 0.97), "#b7b1a4", rng);
  slab(g, block(172, -455, 10, 12, 0.97), "#aaa69b", rng);
  for (const [x, z, r] of [[143, -492, 8], [60, -444, 6], [52, -412, 5], [142, -418, 6]]) { // 土の山
    const heap = g.createRadialGradient(x - r * 0.3, z - r * 0.3, 0, x, z, r);
    for (const [t, c] of [[0, "#b5a383"], [0.6, "#7e6d54"], [1, "rgba(90,78,60,0)"]]) heap.addColorStop(t, c);
    g.fillStyle = heap;
    g.fillRect(x - r, z - r, r * 2, r * 2);
  }
  end();
}

function drawMiddle(g) {
  const end = bare(g, MIDDLE, "#8e8d88", ["#a09d94", "#7b7c79", "#97938a", "#85827a", "#a89e8c"], 23, "#5f5f5c"), rng = random(8);
  fill(g, [[262, -452], [288, -400], [283, -396], [256, -450]], "#a69a88"); // 端に残る、色の違う舗装
  fill(g, [[288, -392], [316, -338], [300, -326], [268, -372], [276, -384]], "#a39d92");
  outline(g, [[300, -372], [313, -348], [298, -339], [284, -362]], "#61777b", 1.6);
  for (const [x, z, w, d, c] of [[246, -414, 13, 15, "#b9b5a9"], [253, -383, 13, 12, "#c3bfb4"], [236, -394, 13, 18, "#aeaaa0"], [189, -389, 16, 14, "#cfccc2"], [200, -371, 12, 11, "#84857f"], [313, -338, 9, 9, "#c7c3b8"], [232, -331, 9, 24, "#a9aaa4"], [220, -296, 11, 13, "#aaa9a2"], [203, -308, 11, 13, "#a5a7a2"], [267, -301, 8, 22, "#a9b0ae"]]) {
    const points = block(x, z, w, d, d > 20 ? -0.6 : 0.97);
    slab(g, points, c, rng);
    if (w > 12 && c !== "#cfccc2") slab(g, block(x, z, w * 0.55, d * 0.5, 0.97), "#87867f", rng);
  }
  outline(g, MIDDLE, "#5e7175", 3); // 囲いの内側の溝
  end();
}

function drawEast(g) {
  const strip = (points, seed, slabs) => {
    const end = bare(g, points, "#aaa08d", ["#c2b9a6", "#91866f", "#d0cabb", "#b5a78c", "#9a958a"], seed, "#6d6350"), rng = random(seed + 1);
    for (const [x, z, w, d, c, turn = 0.56] of slabs) {
      slab(g, block(x, z, w, d, -turn), c, rng);
      for (let i = 1; i < w / 9; i++) for (const s of [-1, 0, 1]) { // 柱の跡
        const t = i * 9 - w / 2, u = s * d * 0.36;
        fill(g, block(x + Math.cos(turn) * t + Math.sin(turn) * u, z - Math.sin(turn) * t + Math.cos(turn) * u, 1.5, 1.5, -turn), "#7f786b");
      }
    }
    end();
  };
  strip(EAST, 41, [[285, -267, 58, 21, "#d8d4c9"], [232, -233, 48, 20, "#c9c1ae"], [328, -297, 24, 17, "#ddd9cf"], [377, -338, 28, 30, "#cbc4b4", 0.95], [389, -355, 13, 12, "#e2dfd6", 0.95]]);
  strip(SOUTH, 57, [[166, -198, 46, 19, "#dbd7cc"], [120, -168, 44, 19, "#cbc3b1"], [77, -153, 30, 34, "#d3cec2"]]);
}

/** 点が多角形の中か。 */
const within = (ring, x, z) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  }
  return inside;
};

export class Lots {
  constructor(world, terrain, route, stations) {
    const { middle } = stations.find(({ name }) => name === "武蔵中原"), poses = new Map();
    /** 駅から測った座標を、世界の座標に直す。 */
    const place = (x, z) => {
      let p = poses.get(z);
      if (!p) { const { x: px, z: pz } = route.at(middle + z), a = route.angle(middle + z); poses.set(z, (p = [px, pz, Math.cos(a), Math.sin(a)])); }
      return [p[0] + p[2] * x, p[1] - p[3] * x];
    };
    this.rings = [RIM, COURTS, WEST, MIDDLE, EAST, SOUTH].map((ring) => ring.map(([x, z]) => place(x, z)));
    const all = this.rings.flat();
    this.box = [0, 1].map((k) => [Math.min(...all.map((p) => p[k])), Math.max(...all.map((p) => p[k]))]);
    this.materials = [];
    this.group = new THREE.Group();
    for (const [rings, draw, scale] of [[[RIM, COURTS], drawSports, 10], [[WEST], drawWest, 5], [[MIDDLE], drawMiddle, 5], [[EAST, SOUTH], drawEast, 5]]) this.group.add(this.#lay(rings, draw, scale, place, terrain));
    this.group.add(...this.#fence(place, terrain));
    world.add(this.group);
  }

  /** draw の絵を、rings の形に地面へ貼る。scale は 1 m あたりの画素数。 */
  #lay(rings, draw, scale, place, terrain) {
    const points = rings.flat(), low = [0, 1].map((k) => Math.floor(Math.min(...points.map((p) => p[k])) / STEP) * STEP), high = [0, 1].map((k) => Math.ceil(Math.max(...points.map((p) => p[k])) / STEP) * STEP);
    const [w, d] = [high[0] - low[0], high[1] - low[1]], canvas = document.createElement("canvas");
    canvas.width = w * scale;
    canvas.height = d * scale;
    const g = canvas.getContext("2d");
    g.setTransform(scale, 0, 0, scale, -low[0] * scale, -low[1] * scale);
    draw(g);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const material = detail(new THREE.MeshStandardMaterial({ map, roughness: 0.95, alphaTest: 0.5, depthWrite: false, side: THREE.DoubleSide }), "lots", {
      tail: OVERLAY,
      paint: "diffuseColor.rgb *= 0.78 + 0.22 * noise(local.xz * 0.35) + 0.16 * noise(local.xz * 7.0) * smoothstep(90.0, 15.0, vViewPosition.z);",
    });
    this.materials.push(material);
    const position = [], normal = [], uv = [], index = [], nx = w / STEP, nz = d / STEP;
    for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) {
      const [x, z] = place(low[0] + i * STEP, low[1] + k * STEP);
      position.push(x, terrain.at(x, z) + GROUND, z);
      normal.push(...terrain.normal(x, z));
      uv.push(i / nx, 1 - k / nz);
    }
    const near = (x, z) => rings.some((ring) => ring.some((p, i) => { // 目のそばを縁が通るか
      const q = ring[(i + 1) % ring.length], dx = q[0] - p[0], dz = q[1] - p[1], t = Math.min(1, Math.max(0, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(p[0] + dx * t - x, p[1] + dz * t - z) < STEP;
    }) || within(ring, x, z));
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      if (!near(low[0] + (i + 0.5) * STEP, low[1] + (k + 0.5) * STEP)) continue;
      const n = k * (nx + 1) + i, below = n + nx + 1;
      index.push(n, below, n + 1, n + 1, below, below + 1);
    }
    const geometry = new THREE.BufferGeometry();
    for (const [name, list, size] of [["position", position, 3], ["normal", normal, 3], ["uv", uv, 2]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
    geometry.setIndex(index);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = -0.38; // 道路と白線より後、川や建物より前
    mesh.receiveShadow = true;
    return mesh;
  }

  /** 運動場を囲む低い壁と防球ネットの柱、ゴールポスト。 */
  #fence(place, terrain) {
    const b = new Builder(), TALL = 11;
    const at = (x, z) => { const p = place(x, z); return terrain.at(p[0], p[1]); };
    /** p から q への、幅 w の部材。高さは地面から。 */
    const beam = (p, q, y0, y1, w, tint) => {
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]), u = [((q[1] - p[1]) / l) * (w / 2), (-(q[0] - p[0]) / l) * (w / 2)], hp = at(...p), hq = at(...q);
      const c = [[p[0] + u[0], p[1] + u[1], hp], [q[0] + u[0], q[1] + u[1], hq], [q[0] - u[0], q[1] - u[1], hq], [p[0] - u[0], p[1] - u[1], hp]], v = (i, y) => [c[i][0], c[i][2] + y, c[i][1]];
      const quad = (i, j, n) => { const f = [v(i, y0), v(j, y0), v(j, y1), v(i, y0), v(j, y1), v(i, y1)]; b.face("plain", f, n, null, tint); };
      quad(1, 0, [(2 * u[0]) / w, 0, (2 * u[1]) / w]);
      quad(3, 2, [(-2 * u[0]) / w, 0, (-2 * u[1]) / w]);
      b.face("plain", [v(0, y1), v(1, y1), v(2, y1), v(0, y1), v(2, y1), v(3, y1)], [0, 1, 0], null, tint);
    };
    RIM.forEach((p, i) => {
      const q = RIM[(i + 1) % 4], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.round(l / 8);
      for (let k = 0; k < n; k++) {
        const a = [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n], c = [p[0] + ((q[0] - p[0]) * (k + 1)) / n, p[1] + ((q[1] - p[1]) * (k + 1)) / n];
        beam(a, c, GROUND, GROUND + 0.7, 0.2, "#d5d8d5");
        for (const y of [3.5, 7, TALL - 0.1]) beam(a, c, GROUND + y, GROUND + y + 0.05, 0.05, "#6f7a78"); // ネットを張る線
        b.box(a[0], at(...a) + GROUND, a[1], 0.22, TALL, 0.22, "#8a9593");
      }
    });
    for (const s of [-1, 1]) { // アメリカンフットボールのゴール
      const [x, z] = onField(s * 54.9, 0), h = at(x, z) + GROUND, u = (c) => onField(s * 54.9, c);
      b.box(x, h, z, 0.22, 3.05, 0.22, "#e3c23a");
      beam(u(-2.82), u(2.82), GROUND + 3, GROUND + 3.14, 0.14, "#e3c23a");
      for (const c of [-2.82, 2.82]) { const p = u(c); b.box(p[0], h + 3, p[1], 0.12, 6.1, 0.12, "#e3c23a"); }
    }
    for (const { position, normal, foot } of Object.values(b.parts)) for (let i = 0; i < position.length; i += 3) {
      const lx = position[i], lz = position[i + 2], [x, z] = place(lx, lz), a = heading(place, lz), nx = normal[i], nz = normal[i + 2];
      foot.push(terrain.at(x, z));
      position[i] = x;
      position[i + 2] = z;
      normal[i] = a[0] * nx + a[1] * nz;
      normal[i + 2] = -a[1] * nx + a[0] * nz;
    }
    return b.build().children.slice();
  }

  /** (x, z) が跡地や運動場の中か。木や草を置かない。 */
  has(x, z) {
    const [[x0, x1], [z0, z1]] = this.box;
    return x > x0 && x < x1 && z > z0 && z < z1 && this.rings.some((ring) => within(ring, x, z));
  }
}

/** 距離 z での線路の向きの、cos と sin。 */
function heading(place, z) {
  const p = place(0, z), q = place(1, z);
  return [q[0] - p[0], p[1] - q[1]];
}
