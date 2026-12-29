// 街を走るスクーター（原付）。会社の標章や車名は入れない。
// 形は、真横から撮った写真の輪郭を画素で測り、断面をつないで作る。縮尺は前後の車輪の間隔 1.18 m で決めた。
// 座標は x = 左、y = 上、z = 前（メートル）。原点は、足元の地面の、乗る人の真下。
import * as THREE from "three";
import { baked, contact, MARK, markShape, SCOOTER, shadePoints } from "./shade.js?v=61";

export const BASE = 1.18; // 前後の車輪の間隔
const PX = BASE / 878; // 写真1画素の長さ。車輪の中心は (253, 767) と (1131, 767)
const Z = (px) => (px - 500) * PX, Y = (py) => (917 - py) * PX; // 写真の横と縦 → 前後の位置と高さ
export const SADDLE = 0.7; // 座面の高さ
export const GRIPS = { left: new THREE.Vector3(0.27, Y(229), Z(800)), right: new THREE.Vector3(-0.27, Y(229), Z(800)) };
const WHEEL = 150 * PX, HUB = [Z(1131), Y(767)], REAR = [Z(253), Y(767)];
const HEAD = new THREE.Vector3(0, Y(230), Z(862)), RAKE = Math.atan2(HUB[0] - HEAD.z, HEAD.y - HUB[1]); // ハンドルの軸の上端と傾き

/** 並び rows（先頭の数が昇順）から、at での値をなめらかに読む。 */
function read(rows, at) {
  let i = 0;
  while (i < rows.length - 2 && rows[i + 1][0] < at) i++;
  const [a, b] = [rows[i], rows[i + 1]], before = rows[i - 1] ?? a, after = rows[i + 2] ?? b, l = b[0] - a[0], t = THREE.MathUtils.clamp((at - a[0]) / l, 0, 1);
  return a.map((v, k) => {
    const slope = (p, q) => (q === p ? 0 : (q[k] - p[k]) / (q[0] - p[0])), d = slope(a, b);
    const tame = (m) => (m * d <= 0 ? 0 : Math.sign(d) * Math.min(Math.abs(m), Math.abs(d) * 3)); // 行き過ぎない
    const m0 = i ? tame(slope(before, b)) : d, m1 = i + 2 < rows.length ? tame(slope(a, after)) : d;
    return v * (2 * t ** 3 - 3 * t * t + 1) + b[k] * (3 * t * t - 2 * t ** 3) + l * (m0 * (t ** 3 - 2 * t * t + t) + m1 * (t ** 3 - t * t));
  });
}
const power = (v, n) => Math.sign(v) * Math.abs(v) ** (2 / n);
/** 断面（輪）を並べて、面でつなぐ。両端はふさぐ。 */
function skin(rings, close = true) {
  const n = rings[0].length, position = rings.flat(2), index = [];
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < n - (close ? 0 : 1); k++) {
    const a = i * n + k, b = i * n + ((k + 1) % n);
    index.push(a, b, a + n, b, b + n, a + n);
  }
  if (close) for (const i of [0, rings.length - 1]) {
    const c = position.length / 3;
    position.push(...[0, 1, 2].map((q) => rings[i].reduce((s, p) => s + p[q], 0) / n));
    for (let k = 0; k < n; k++) index.push(i * n + k, i * n + ((k + 1) % n), c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
const ROUND = 40;
/** 縦の断面を前後につなぐ。rows は [横の画素, 上端, 下端, 横幅の半分 (m), 角ばり]。 */
const along = (rows, steps = 48) => skin(Array.from({ length: steps + 1 }, (_, i) => {
  const [px, top, low, wide, n] = read(rows, rows[0][0] + ((rows.at(-1)[0] - rows[0][0]) * i) / steps);
  return Array.from({ length: ROUND }, (_, k) => { const a = (k / ROUND) * Math.PI * 2; return [wide * power(Math.cos(a), n), Y((top + low) / 2) + ((Y(top) - Y(low)) / 2) * power(Math.sin(a), n), Z(px)]; });
}));
/** 横の断面を上下につなぐ。rows は [縦の画素, 後ろの端, 前の端, 横幅の半分 (m), 前の角ばり, 後ろの角ばり]。 */
const upward = (rows, steps = 48) => skin(Array.from({ length: steps + 1 }, (_, i) => {
  const [py, back, front, wide, n, m] = read(rows, rows[0][0] + ((rows.at(-1)[0] - rows[0][0]) * i) / steps), deep = m > 20 ? 0 : 0.3; // 幅がいちばん広いのは、後ろ寄り
  const z0 = Z(back), z1 = Z(front), wideAt = z0 + (z1 - z0) * (0.12 + deep * 0.5);
  return Array.from({ length: ROUND }, (_, k) => { const a = (k / ROUND) * Math.PI * 2, s = Math.sin(a), e = s > 0 ? n : m; return [wide * power(Math.cos(a), e), Y(py), wideAt + (s > 0 ? z1 - wideAt : wideAt - z0) * power(s, e)]; });
}));
/** 横から見た輪郭 [横の画素, 縦の画素] を、x0〜x1 の厚みにする。 */
function slab(points, x0, x1, round = 0.008) {
  const shape = new THREE.Shape(points.map(([px, py]) => new THREE.Vector2(Z(px), Y(py))));
  return new THREE.ExtrudeGeometry(shape, { depth: x1 - x0 - round * 2, bevelEnabled: true, bevelThickness: round, bevelSize: round, bevelOffset: -round, bevelSegments: 3 }).rotateY(-Math.PI / 2).translate(x1 - round, 0, 0);
}
/** 点 [x, 横の画素, 縦の画素] を通る管。 */
const pipe = (points, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x, px, py]) => new THREE.Vector3(x, Y(py), Z(px)))), points.length * 8, r, 12);
const ball = (x, px, py, sx, sy, sz) => new THREE.SphereGeometry(1, 28, 20).scale(sx, sy, sz).translate(x, Y(py), Z(px));

// ---- 写真から測った断面 ----
const COWL = [[156, 556, 580, 0.05, 2.2], [170, 508, 582, 0.1, 2.3], [190, 465, 583, 0.13, 2.4], [225, 428, 583, 0.152, 2.5], [265, 392, 582, 0.165, 2.5], [300, 398, 590, 0.172, 2.6], [345, 424, 604, 0.178, 2.6], [390, 438, 628, 0.182, 2.6], [430, 445, 662, 0.184, 2.6], [470, 454, 712, 0.185, 2.7], [510, 470, 750, 0.185, 2.8], [545, 500, 768, 0.184, 3], [568, 548, 776, 0.182, 3.4], [584, 640, 781, 0.181, 4], [605, 692, 786, 0.18, 5], [650, 712, 793, 0.178, 5], [720, 724, 798, 0.176, 5], [800, 735, 800, 0.176, 5], [870, 742, 796, 0.176, 4.5], [920, 728, 782, 0.174, 4], [950, 700, 762, 0.168, 3.6]];
const SHIELD = [[252, 950, 1040, 0.055, 2.4, 3], [262, 943, 1056, 0.082, 2.4, 3], [300, 925, 1062, 0.118, 2.3, 4], [345, 919, 1060, 0.148, 2.2, 5], [400, 930, 1058, 0.172, 2.2, 6], [450, 950, 1068, 0.186, 2.3, 7], [510, 964, 1076, 0.194, 2.3, 7], [560, 968, 1066, 0.197, 2.4, 7], [620, 966, 1040, 0.198, 2.5, 7], [670, 950, 1010, 0.196, 2.6, 7], [710, 925, 990, 0.189, 2.8, 6], [745, 890, 972, 0.178, 3, 5], [768, 880, 955, 0.165, 3, 4]];
const SEAT = [[262, 366, 380, 0.04, 2.2], [270, 354, 388, 0.08, 2.3], [290, 348, 402, 0.108, 2.5], [330, 354, 426, 0.128, 2.7], [380, 370, 444, 0.138, 2.8], [450, 383, 458, 0.14, 2.9], [520, 389, 482, 0.136, 3], [570, 391, 502, 0.13, 3], [620, 394, 507, 0.124, 3], [650, 405, 505, 0.116, 2.9], [673, 436, 502, 0.104, 2.7], [688, 482, 499, 0.08, 2.4]];
const FENDER = [[1000, 640, 668, 0.05, 2.6], [1030, 585, 652, 0.068, 2.5], [1050, 545, 640, 0.074, 2.4], [1090, 518, 625, 0.078, 2.3], [1140, 518, 616, 0.078, 2.3], [1190, 545, 613, 0.074, 2.3], [1222, 580, 613, 0.066, 2.3], [1243, 606, 613, 0.045, 2.3]];

/** 後ろの車体と前の盾の横腹の、写真の (px, py) の点での横位置。帯を貼るために使う。 */
function flank(px, py) {
  const [, top, low, wide, n] = read(COWL, px), t = Math.min(0.98, Math.abs(((top + low) / 2 - py) / ((low - top) / 2)));
  return wide * (1 - t ** n) ** (1 / n);
}
/** 横腹に沿う帯。lines は [横の画素, 上端, 下端]。 */
function stripe(side, lines, steps = 30) {
  return skin(Array.from({ length: steps + 1 }, (_, i) => {
    const [px, top, low] = read(lines, lines[0][0] + ((lines.at(-1)[0] - lines[0][0]) * i) / steps);
    return Array.from({ length: 6 }, (_, k) => { const py = top + ((low - top) * k) / 5; return [side * (flank(px, py) + 0.0022), Y(py), Z(px)]; });
  }), false);
}
/** 前の盾の、高さ py での断面に沿う帯。 */
function band(top, low) {
  return skin(Array.from({ length: 5 }, (_, i) => {
    const py = top + ((low - top) * i) / 4, [, back, front, wide, n] = read(SHIELD, py), z0 = Z(back), z1 = Z(front), wideAt = z0 + (z1 - z0) * 0.27;
    return Array.from({ length: 41 }, (_, k) => { const a = (k / 40) * Math.PI; return [(wide + 0.0022) * power(Math.cos(a), n), Y(py), wideAt + (z1 - wideAt + 0.0022) * power(Math.sin(a), n)]; });
  }), false);
}

export class Scooter {
  constructor() {
    const look = (color, roughness, metalness = 0, more = {}) => shadePoints(new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide, ...more }));
    const paint = look("#a80d12", 0.16), dark = look("#1d1e20", 0.62), seat = look("#202123", 0.5), black = look("#0e0f10", 0.28), chrome = look("#d5d8da", 0.12, 1), tire = look("#161718", 0.92), gray = look("#8b8c8d", 0.35, 0.3);
    const glass = look("#e9eef0", 0.06, 0.2, { emissive: "#fff4dc", emissiveIntensity: 0.9 }), red = look("#8c0f12", 0.15, 0, { emissive: "#ff1a12", emissiveIntensity: 0.3 }), amber = look("#e6952a", 0.2), plate = look("#f4f5f2", 0.5), mirror = look("#b9c3c9", 0.04, 1);
    this.red = red;
    this.materials = [paint, dark, seat, black, chrome, tire, gray, glass, red, amber, plate, mirror];
    this.root = new THREE.Group();
    this.root.rotation.order = "YXZ";
    this.steer = new THREE.Group(); // ハンドル・前の車輪・泥よけ。座標は、軸の上端を原点にして、軸を縦に立てたもの
    this.steer.position.copy(HEAD);
    const tip = new THREE.Group();
    tip.position.copy(HEAD);
    tip.rotation.x = -RAKE;
    tip.add(this.steer);
    this.steer.position.set(0, 0, 0);
    this.root.add(tip);
    const put = (material, ...list) => { for (const g of list) { const m = new THREE.Mesh(g, material); m.castShadow = m.receiveShadow = true; this.root.add(m); } };
    /** ハンドルと一緒に回る物。形は、ほかと同じ座標で作る。 */
    const swing = (material, ...list) => { for (const g of list) { const m = new THREE.Mesh(g.translate(-HEAD.x, -HEAD.y, -HEAD.z).rotateX(RAKE), material); m.castShadow = m.receiveShadow = true; this.steer.add(m); } };

    // 車体
    put(paint, along(COWL, 72), upward(SHIELD, 60));
    // 前照灯の筒と、レンズ
    put(paint, along([[960, 268, 372, 0.06, 2.2], [1000, 264, 384, 0.083, 2.1], [1040, 266, 387, 0.086, 2], [1063, 272, 384, 0.081, 2]], 20));
    put(chrome, new THREE.TorusGeometry(0.071, 0.006, 10, 40).translate(0, Y(328), Z(1064)));
    put(glass, ball(0, 1064, 328, 0.069, 0.069, 23 * PX));
    // 黒い樹脂の所。盾の内側・足を置く床・座席の下・車体の下
    put(dark, upward([[335, 842, 935, 0.1, 6, 3], [345, 844, 935, 0.13, 6, 3.4], [420, 872, 948, 0.158, 6, 4], [500, 896, 972, 0.172, 7, 4], [580, 905, 978, 0.176, 7, 4], [660, 895, 965, 0.174, 7, 4], [725, 862, 915, 0.164, 6, 4]], 36));
    put(dark, along([[610, 690, 730, 0.12, 4], [640, 700, 740, 0.156, 6], [760, 714, 750, 0.162, 6], [860, 724, 752, 0.16, 6], [890, 726, 748, 0.14, 4]], 24));
    put(dark, upward([[495, 545, 672, 0.112, 3.4, 3], [560, 555, 667, 0.118, 3.6, 3], [620, 565, 660, 0.124, 3.6, 3], [670, 575, 670, 0.132, 3.4, 3], [705, 585, 690, 0.142, 3, 3]], 24));
    put(dark, along([[540, 764, 790, 0.1, 3], [600, 775, 838, 0.128, 3], [700, 785, 843, 0.138, 3.2], [850, 785, 845, 0.136, 3.2], [905, 772, 832, 0.126, 3], [950, 742, 790, 0.1, 2.6], [962, 738, 765, 0.07, 2.4]], 30));
    put(seat, along(SEAT, 56));
    // 帯。車名は入れない
    for (const s of [1, -1]) {
      put(gray, stripe(s, [[212, 538, 545], [400, 550, 561], [580, 564, 577]]));
      put(black, stripe(s, [[212, 546, 549], [400, 562, 584], [580, 578, 608]]));
      // 横のふくらみ
      const pod = [[235, 580], [262, 572], [400, 578], [470, 586], [500, 598], [514, 620], [508, 642], [488, 651], [452, 652], [420, 640], [385, 616], [330, 602], [255, 594]];
      put(paint, slab(pod, s > 0 ? 0.13 : -0.196, s > 0 ? 0.196 : -0.13, 0.014));
      // 方向指示器
      put(chrome, ball(s * 0.198, 197, 545, 0.026, 0.026, 0.026), ball(s * 0.172, 1040, 507, 0.028, 0.028, 0.022), pipe([[s * 0.15, 205, 545], [s * 0.2, 200, 545]], 0.011), pipe([[s * 0.12, 1035, 507], [s * 0.17, 1036, 507]], 0.011));
      put(amber, ball(s * 0.198, 184, 545, 0.024, 0.024, 0.018), ball(s * 0.172, 1055, 507, 0.025, 0.025, 0.018));
    }
    put(gray, band(598, 609));
    put(black, band(610, 645), ball(0, 1070, 432, 0.02, 0.008, 0.008));
    // 後ろの手すり・尾灯・泥よけ・番号の板
    put(chrome, pipe([[0.112, 308, 449], [0.12, 285, 433], [0.122, 250, 402], [0.11, 228, 378], [0.06, 218, 374], [0, 215, 373], [-0.06, 218, 374], [-0.11, 228, 378], [-0.122, 250, 402], [-0.12, 285, 433], [-0.112, 308, 449]], 0.0105));
    put(chrome, along([[128, 505, 572, 0.075, 2.3], [150, 495, 578, 0.09, 2.3], [166, 500, 580, 0.095, 2.3]], 10));
    put(red, along([[77, 522, 552, 0.03, 2.2], [84, 506, 560, 0.056, 2.2], [105, 496, 565, 0.076, 2.3], [138, 495, 568, 0.084, 2.3]], 18));
    put(black, slab([[108, 494], [165, 476], [165, 500], [120, 502]], -0.05, 0.05));
    put(dark, slab([[122, 578], [196, 588], [160, 625], [138, 660], [118, 690], [70, 760], [66, 750], [98, 690], [108, 620]], -0.075, 0.075, 0.01));
    put(plate, new THREE.BoxGeometry(0.2, 0.1, 0.003).rotateX(0.28).translate(0, Y(640), Z(88)));
    // エンジンと排気管。排気管は右側
    put(dark, along([[372, 640, 800, 0.05, 3], [400, 636, 822, 0.085, 3.4], [470, 690, 826, 0.09, 3.4], [545, 768, 828, 0.06, 3]], 20));
    for (let i = 0; i < 7; i++) put(dark, slab([[432 + i * 13, 712 + i * 5], [438 + i * 13, 712 + i * 5], [456 + i * 13, 790 + i * 3], [450 + i * 13, 790 + i * 3]], -0.112, 0.112, 0.002));
    put(dark, slab([[250, 740], [400, 720], [430, 790], [400, 822], [250, 800], [225, 770]], 0.075, 0.13, 0.016)); // 左側の変速機
    const muffler = [[78, 712, 732, 0.02, 2], [88, 700, 748, 0.034, 2], [115, 694, 775, 0.05, 2.1], [180, 700, 795, 0.058, 2.1], [260, 712, 812, 0.06, 2.1], [330, 738, 815, 0.05, 2.1], [375, 775, 815, 0.03, 2]];
    put(dark, along(muffler, 36).translate(-0.158, 0, 0), pipe([[-0.158, 365, 797], [-0.13, 440, 812], [-0.08, 520, 822], [-0.03, 560, 815]], 0.016));
    put(chrome, ball(-0.217, 152, 727, 0.004, 0.006, 0.006), ball(-0.219, 264, 748, 0.004, 0.006, 0.006), ball(-0.1, 527, 818, 0.02, 0.017, 0.017));
    put(dark, pipe([[0.09, 575, 832], [0.125, 520, 838], [0.13, 450, 840]], 0.009)); // たたんだ横の足

    // ハンドルまわり
    swing(paint, along(FENDER, 40), ball(0, 888, 200, 0.075, 40 * PX, 26 * PX));
    swing(black, ball(0, 878, 192, 0.068, 36 * PX, 22 * PX), pipe([[0, 925, 350], [0, 895, 285], [0, 862, 225]], 0.036));
    swing(dark, pipe([[0.2, 838, 222], [0, 862, 228], [-0.2, 838, 222]], 0.012));
    for (const s of [1, -1]) {
      swing(dark, pipe([[s * 0.205, 830, 224], [s * 0.27, 800, 229], [s * 0.325, 780, 231]], 0.0165), ball(s * 0.332, 779, 231, 0.012, 0.018, 0.018), ball(s * 0.19, 828, 222, 0.036, 30 * PX, 28 * PX));
      swing(chrome, pipe([[s * 0.17, 872, 232], [s * 0.24, 858, 236], [s * 0.32, 822, 240]], 0.0055), pipe([[s * 0.185, 852, 180], [s * 0.19, 855, 130], [s * 0.2, 852, 98], [s * 0.25, 820, 80]], 0.0055));
      swing(black, pipe([[s * 0.185, 853, 212], [s * 0.185, 853, 172]], 0.0105));
      const face = new THREE.CylinderGeometry(0.062, 0.05, 0.016, 32).rotateX(Math.PI / 2).rotateX(0.08).rotateY(-s * 0.18).translate(s * 0.262, Y(65), Z(813));
      swing(chrome, face);
      swing(mirror, new THREE.CircleGeometry(0.058, 32).rotateY(Math.PI).rotateX(0.08).rotateY(-s * 0.18).translate(s * 0.262, Y(65), Z(813) - 0.0085));
      swing(black, pipe([[s * 0.06, 1050, 610], [s * 0.066, 1090, 688], [s * 0.066, 1131, 767]], 0.0125));
    }

    // 車輪。黒い8本の輻
    const wheel = () => {
      const group = new THREE.Group(), add = (material, g) => { const m = new THREE.Mesh(g, material); m.castShadow = m.receiveShadow = true; group.add(m); };
      const inner = 100 * PX, deep = (WHEEL - inner) / 2;
      add(tire, new THREE.LatheGeometry(Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return new THREE.Vector2(inner + deep + power(Math.cos(a), 2.3) * deep, power(Math.sin(a), 2.3) * 0.045); }), 56).rotateZ(Math.PI / 2));
      add(black, new THREE.LatheGeometry([[inner + 0.004, -0.032], [inner - 0.012, -0.03], [inner - 0.017, 0], [inner - 0.012, 0.03], [inner + 0.004, 0.032]].map((p) => new THREE.Vector2(...p)), 48).rotateZ(Math.PI / 2));
      add(black, new THREE.CylinderGeometry(0.043, 0.043, 0.075, 28).rotateZ(Math.PI / 2));
      add(chrome, new THREE.CylinderGeometry(0.009, 0.009, 0.15, 14).rotateZ(Math.PI / 2));
      for (let i = 0; i < 8; i++) add(black, new THREE.CylinderGeometry(0.0125, 0.0085, inner - 0.045, 8).scale(1.4, 1, 1).translate(0, (inner + 0.03) / 2, 0).rotateX((i / 8) * Math.PI * 2));
      return group;
    };
    this.wheels = [wheel(), wheel()];
    this.wheels[0].position.set(0, HUB[1] - HEAD.y, HUB[0] - HEAD.z).applyAxisAngle(new THREE.Vector3(1, 0, 0), RAKE);
    this.steer.add(this.wheels[0]);
    this.wheels[1].position.set(0, REAR[1], REAR[0]);
    this.root.add(this.wheels[1]);
    // 焼いた暗さ。部品の順と頂点の順は、scripts/export_scooter.py が書き出すときと同じ。wheel は 1 = 前の車輪、2 = 後ろの車輪
    this.parts = [];
    this.root.traverse((mesh) => { if (mesh.isMesh) this.parts.push({ mesh, wheel: this.wheels.indexOf(mesh.parent) + 1 }); });
    for (const { mesh: { geometry } } of this.parts) geometry.setAttribute("shade", new THREE.BufferAttribute(new Uint8Array(geometry.attributes.position.count).fill(255), 1, true));
    this.#shade().catch((error) => { console.error(error); });
    // 地面の陰り。車体を傾けても、地面に付けたままにする
    this.mark = new THREE.Mesh(markShape(MARK.scooter, SCOOTER), contact);
    this.mark.geometry.translate(0, 0, SCOOTER[2]);
    this.root.add(this.mark);
    this.root.visible = false;
  }

  async #shade() {
    const response = await fetch(baked("data/scooter-shade.bin"));
    if (!response.ok) throw new Error(`scooter-shade.bin: ${response.status}`);
    const all = new Uint8Array(await response.arrayBuffer());
    if (all.length !== this.parts.reduce((n, { mesh }) => n + mesh.geometry.attributes.shade.count, 0)) throw new Error("scooter-shade.bin: 形を変えたら焼き直す");
    let at = 0;
    for (const { mesh: { geometry: { attributes: { shade } } } } of this.parts) { shade.array.set(all.subarray(at, (at += shade.count))); shade.needsUpdate = true; }
  }
  /** went は進んだ距離 (m)、angle はハンドルを切った角度（左が正）、braking はブレーキをかけているか。 */
  update(went, angle, braking) {
    for (const w of this.wheels) w.rotation.x = (w.rotation.x + went / WHEEL) % (Math.PI * 2);
    this.steer.rotation.y = angle;
    this.mark.rotation.z = -this.root.rotation.z;
    this.red.emissiveIntensity = braking ? 3 : 0.3;
  }
}
