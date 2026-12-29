// 東海道線の E233系の4・5号車につながる、2階建てのグリーン車。車体の中ほどが2階建てで、両端の台車の上が平屋。
// 実車の写真をもとに、側面を1枚の絵にして、断面の形に沿わせて貼る。
import * as THREE from "three";

const END = 9.75, DECK = 5.1; // 車体の端と、2階建ての部分の端 (m)
const SCALE = 210, WIDE = 4096, TALL = 1024; // 絵の細かさ (1 m あたりの画素) と大きさ
// 側面の断面 [中心からの幅, 高さ]。平屋の部分は FLOOR から上だけを使う
const FLOOR = 2, SIDE = [[1.34, 0.3], [1.44, 0.74], [1.46, 1], [1.46, 3], [1.43, 3.26], [1.34, 3.5], [1.16, 3.72]];
const ROOF = [[1.16, 3.72], [0.95, 3.83], [0.55, 3.94], [0, 3.98]];
const ARC = SIDE.reduce((list, p, i) => [...list, i ? list[i - 1] + Math.hypot(p[0] - SIDE[i - 1][0], p[1] - SIDE[i - 1][1]) : 0], []);
const ORANGE = "#ee7d1c", GREEN = "#2c8a4b", STEEL = "#e8ebec"; // 帯は e233.js、ステンレスは light.js の、ほかの車両と同じ色
// 絵の下の余白に置く、無地の色 [色, 粗さ, 金属らしさ]
const PLAIN = { roof: ["#a4abad", 0.55, 0.3], dark: ["#24282a", 0.8, 0.1], end: ["#8d9597", 0.45, 0.5], hood: ["#5c666c", 0.6, 0.1], cooler: ["#b7bdbe", 0.5, 0.3] };
const SWATCH = 800, DIGIT = 900;

/** 高さ y (m) の、絵の上での縦の位置。 */
function row(y) {
  let i = 1;
  while (i < SIDE.length - 1 && SIDE[i][1] < y) i++;
  const t = (y - SIDE[i - 1][1]) / (SIDE[i][1] - SIDE[i - 1][1]);
  return (ARC.at(-1) - ARC[i - 1] - (ARC[i] - ARC[i - 1]) * t) * SCALE;
}
const column = (z) => (z + END) * SCALE;

/** 色の絵と、粗さ (緑)・金属らしさ (青) の絵。 */
function paint() {
  const [skin, gloss] = [0, 1].map(() => Object.assign(document.createElement("canvas"), { width: WIDE, height: TALL }).getContext("2d"));
  const rough = (r, m) => `rgb(0,${Math.round(r * 255)},${Math.round(m * 255)})`;
  /** z0〜z1、高さ y0〜y1 の、角の丸い四角。 */
  const block = (z0, z1, y0, y1, color, r = 0.3, m = 0.7, round = 0) => {
    for (const [g, c] of [[skin, color], [gloss, rough(r, m)]]) {
      g.fillStyle = c;
      g.beginPath();
      g.roundRect(column(z0), row(y1), (z1 - z0) * SCALE, row(y0) - row(y1), round * SCALE);
      g.fill();
    }
  };
  const window = (z0, z1, y0, y1, split = false) => {
    block(z0 - 0.045, z1 + 0.045, y0 - 0.045, y1 + 0.045, "#7f888b", 0.4, 0.5, 0.11);
    block(z0, z1, y0, y1, "#1b2528", 0.06, 0, 0.08);
    const g = skin; // 奥の座席と、窓の上半分に映る空
    g.fillStyle = "#33434a";
    g.fillRect(column(z0) + 10, row(y0 + (y1 - y0) * 0.42), (z1 - z0) * SCALE - 20, (y1 - y0) * 0.3 * SCALE);
    if (split) block((z0 + z1) / 2 - 0.018, (z0 + z1) / 2 + 0.018, y0, y1, "#59666b", 0.4, 0.3);
  };
  const stripe = (z0, z1, low, middle, high) => { block(z0, z1, low, middle, GREEN, 0.2, 0); block(z0, z1, middle, high, ORANGE, 0.2, 0); };

  block(-END, END, SIDE[0][1], SIDE.at(-1)[1], STEEL, 0.25, 0.94);
  // 2階建ての部分
  block(-DECK, DECK, 0.3, 0.74, "#4b5153", 0.4, 0.5);
  block(-DECK, DECK, 0.74, 0.77, "#8a9294", 0.4, 0.5);
  stripe(-DECK + 0.06, DECK - 0.06, 1.72, 2.08, 2.27);
  for (let k = 0; k < 4; k++) {
    const z = -4.4 + k * 1.95;
    window(z, z + 1.72, 2.42, 3.36, true);
    window(z, z + 1.72, 0.94, 1.6, true);
  }
  window(3.4, 4.15, 2.42, 3.36);
  for (const z of [-4.8, 4.62]) { // グリーン車の印
    const x = column(z), y = row(2.72), g = skin;
    g.fillStyle = "#19a558";
    for (const a of [-1, 1]) for (const c of [-1, 1]) { g.beginPath(); g.roundRect(x + (a < 0 ? -27 : 1), y + (c < 0 ? -46 : 1), 26, 45, a * c > 0 ? [18, 3, 18, 3] : [3, 18, 3, 18]); g.fill(); }
  }
  // 平屋の部分。+z 側は大きな窓が3つ、-z 側は窓2つと、乗務員室などの小窓
  for (const [z0, z1] of [[-END, -DECK], [DECK, END]]) {
    stripe(z0, z1, 1.48, 1.74, 1.87);
    block(z0, z1, 3.1, 3.25, GREEN, 0.2, 0);
    block(z0, z1, 3.06, 3.08, "#8a9294", 0.4, 0.5);
  }
  for (const [z0, z1] of [[6.36, 7.26], [7.46, 8.36], [8.56, 9.42], [-7.02, -6.4], [-7.8, -7.18]]) window(z0, z1, 2, 2.95);
  window(-8.85, -8.5, 2.2, 2.88);
  for (const z of [-5.65, 5.65]) { // 扉
    block(z - 0.5, z + 0.5, 0.98, 3.04, "#5f686b", 0.5, 0.4, 0.05);
    block(z - 0.44, z + 0.44, 1.04, 2.99, STEEL, 0.25, 0.94, 0.05);
    stripe(z - 0.44, z + 0.44, 1.48, 1.74, 1.87);
    window(z - 0.18, z + 0.18, 1.98, 2.86);
    block(z + Math.sign(z) * 1.25 - 0.4, z + Math.sign(z) * 1.25 + 0.4, 3.09, 3.26, "#0b0d0e", 0.2, 0, 0.02); // 行先表示器
    for (const [c, k] of [["#22b35f", -0.3], ["#ffffff", -0.08], ["#ffffff", 0.16]]) { skin.fillStyle = c; skin.fillRect(column(z + Math.sign(z) * 1.25 + k), row(3.21), 32, 18); }
  }
  // 無地の色
  Object.values(PLAIN).forEach(([color, r, m], i) => { for (const [g, c] of [[skin, color], [gloss, rough(r, m)]]) { g.fillStyle = c; g.fillRect(i * 80, SWATCH, 80, 80); } });
  skin.font = 'bold 72px "Segoe UI", Arial, sans-serif';
  skin.textAlign = "center";
  for (const [i, text] of ["4", "5"].entries()) {
    for (const [g, c] of [[skin, STEEL], [gloss, rough(0.25, 0.94)]]) { g.fillStyle = c; g.fillRect(i * 80, DIGIT - 16, 100, 140); }
    skin.fillStyle = "#33393b";
    skin.fillText(text, i * 80 + 40, DIGIT + 76);
  }
  return [skin, gloss].map(({ canvas }, i) => {
    const map = new THREE.CanvasTexture(canvas);
    if (!i) map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    return map;
  });
}

export function greenMaterial() {
  const [map, gloss] = paint();
  return Object.assign(new THREE.MeshStandardMaterial({ map, roughnessMap: gloss, metalnessMap: gloss, roughness: 1, metalness: 1 }), { name: "green", userData: { sheet: "-green" } });
}

/** 車体の形。number は号車の数字。大きな窓の側が +z を向く。 */
export function greenCar(number) {
  const position = [], normal = [], uv = [];
  /** 四隅 p、向き n (1つか、四隅ごと)、絵の位置 t (画素)。 */
  const quad = (p, n, t) => {
    const list = Array.isArray(n[0]) ? n : Array(4).fill(n), [a, b, c] = p.map((v) => new THREE.Vector3(...v));
    const flip = b.sub(a).cross(c.sub(a)).dot(new THREE.Vector3(...list[0])) < 0; // 面の表を外へ向ける
    for (const i of flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) {
      position.push(...p[i]);
      normal.push(...list[i]);
      uv.push(t[i][0] / WIDE, 1 - t[i][1] / TALL);
    }
  };
  const flat = (name) => Array(4).fill([Object.keys(PLAIN).indexOf(name) * 80 + 40, SWATCH + 40]);
  const box = (x, y, z, w, h, d, name) => {
    const at = (a, b, c) => [x + (a * w) / 2, y + (b * h) / 2, z + (c * d) / 2], t = flat(name);
    for (const s of [1, -1]) {
      quad([at(s, -1, -1), at(s, -1, 1), at(s, 1, 1), at(s, 1, -1)], [s, 0, 0], t);
      quad([at(-1, s, -1), at(1, s, -1), at(1, s, 1), at(-1, s, 1)], [0, s, 0], t);
      quad([at(-1, -1, s), at(1, -1, s), at(1, 1, s), at(-1, 1, s)], [0, 0, s], t);
    }
  };
  /** 断面 line の、点ごとの外向き。 */
  const outward = (line) => line.map((_, i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [(b[1] - a[1]) / l, (a[0] - b[0]) / l];
  });
  const whole = [...SIDE, ...ROOF.slice(1)], facing = outward(whole);
  facing[2] = facing[3] = [1, 0];
  for (const s of [1, -1]) {
    for (const [z0, z1, from] of [[-END, -DECK, FLOOR], [-DECK, DECK, 0], [DECK, END, FLOOR]]) for (let i = from; i < whole.length - 1; i++) {
      const [p, q] = [whole[i], whole[i + 1]], [m, n] = [facing[i], facing[i + 1]].map(([x, y]) => [x * s, y, 0]), side = i < SIDE.length - 1;
      const at = (z, k) => [column(z), (ARC.at(-1) - ARC[k]) * SCALE];
      quad([[p[0] * s, p[1], z0], [p[0] * s, p[1], z1], [q[0] * s, q[1], z1], [q[0] * s, q[1], z0]], [m, m, n, n], side ? [at(z0, i), at(z1, i), at(z1, i + 1), at(z0, i + 1)] : flat("roof"));
    }
  }
  for (const s of [1, -1]) {
    /** 断面を左右いっぱいにふさぐ面。 */
    const wall = (z, line, name) => { for (let i = 1; i < line.length; i++) { const [p, q] = [line[i - 1], line[i]]; quad([[-p[0], p[1], z], [p[0], p[1], z], [q[0], q[1], z], [-q[0], q[1], z]], [0, 0, s], flat(name)); } };
    wall(s * END, whole.slice(FLOOR), "end");
    wall(s * DECK, SIDE.slice(0, FLOOR + 1), "dark");
    box(0, 1.03, (s * (END + DECK)) / 2, 2.86, 0.1, END - DECK, "dark"); // 平屋の部分の床下
    box(0, 0.72, s * 9.2, 2.3, 0.56, 0.75, "dark");
    box(0, 2.15, s * 9.87, 1.15, 2.2, 0.26, "dark"); // 隣の車両への通路
    for (const x of [-1.3, 1.3]) box(x, 2, s * 9.84, 0.14, 1.9, 0.2, "hood"); // ホームから落ちるのを防ぐ、連結部のおおい
    box(0, 3.98, s * 7.45, 1.5, 0.24, 3.3, "cooler");
    for (let k = 0; k < 5; k++) box(0, 4.105, s * (6.3 + k * 0.16), 1.1, 0.012, 0.07, "dark");
    // 号車の数字。どちらの側面でも正しく読める向きに貼る
    const u = number === 4 ? 0 : 80, z = 4.93, w = 0.07, x = s * 1.472;
    quad([[x, 2.84, z + s * w], [x, 2.84, z - s * w], [x, 3, z - s * w], [x, 3, z + s * w]], [s, 0, 0], [[u, DIGIT + 100], [u + 80, DIGIT + 100], [u + 80, DIGIT], [u, DIGIT]]);
  }
  box(0, 0.31, 0, 2.66, 0.02, DECK * 2, "dark");
  for (let x = -0.9; x <= 0.91; x += 0.3) box(x, 3.93 + (0.9 - Math.abs(x)) * 0.05, 0, 0.05, 0.05, DECK * 2, "cooler"); // 屋根の補強の筋
  const shape = new THREE.BufferGeometry();
  for (const [name, list, n] of [["position", position, 3], ["normal", normal, 3], ["uv", uv, 2]]) shape.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
  shape.setAttribute("spot", new THREE.Float32BufferAttribute(Array.from({ length: position.length / 3 }, (_, i) => [...position.slice(i * 3, i * 3 + 3), 0]).flat(), 4)); // 焼いた陰影を引く位置 (bake.js)
  return shape;
}
