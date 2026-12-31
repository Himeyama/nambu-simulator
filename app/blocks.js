// 点字ブロックと、ホームドアの下の溝ぶた。高さの分布から、色と凹凸の絵を描く。長さの単位は、この中では mm。
// 突起の寸法は JIS T 9251:2014（点状は上面の直径 12・底面 22・高さ 5・間隔 57.5、線状は上面の幅 17・底面 27・高さ 5・間隔 75）。
// 内方線つきのブロックの奥行き 364 と、溝ぶたの細長い穴の間隔は、武蔵小杉駅の写真から、1枚の幅 300 を基準に測った値。
import * as THREE from "three";
import { MATERIALS } from "./scenery.js?v=90";

export const BLOCK = 0.3, EDGE = 0.364; // 1枚の幅と、内方線つきのブロックの奥行き (m)
const SIZE = 512, YELLOW = [0.84, 0.68, 0.22];
const ramp = (v, from, to) => Math.min(1, Math.max(0, (v - from) / (to - from)));

/** 高さ height(x, y) から、色と凹凸の絵を作る。x は左から、y は上から。w・h は絵1枚の大きさ。 */
function relief(w, h, height, paint, mirror = false) {
  const high = new Float32Array(SIZE * SIZE), color = new Uint8ClampedArray(SIZE * SIZE * 4), slant = new Uint8ClampedArray(SIZE * SIZE * 4), px = w / SIZE, py = h / SIZE;
  for (let k = 0, n = 0; k < SIZE; k++) for (let i = 0; i < SIZE; i++, n++) high[n] = height((i + 0.5) * px, (k + 0.5) * py);
  const at = (i, k) => high[((k + SIZE) % SIZE) * SIZE + ((i + SIZE) % SIZE)];
  for (let k = 0, n = 0; k < SIZE; k++) for (let i = 0; i < SIZE; i++, n++) {
    const dx = (at(i + 1, k) - at(i - 1, k)) / (2 * px), dy = (at(i, k + 1) - at(i, k - 1)) / (2 * py), l = Math.hypot(dx, dy, 1);
    slant.set([(-dx / l) * 127.5 + 127.5, (dy / l) * 127.5 + 127.5, (1 / l) * 127.5 + 127.5, 255], n * 4); // 絵の上が v の増える向き
    color.set([...paint(high[n], Math.hypot(dx, dy), (i + 0.5) * px, (k + 0.5) * py).map((v) => v * 255), 255], n * 4);
  }
  const [map, normalMap] = [color, slant].map((data) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    canvas.getContext("2d").putImageData(new ImageData(data, SIZE, SIZE), 0, 0);
    const made = new THREE.CanvasTexture(canvas);
    made.wrapS = made.wrapT = THREE.RepeatWrapping;
    made.anisotropy = 8;
    if (mirror) { made.repeat.x = -1; made.offset.x = 1; }
    return made;
  });
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, normalMap };
}

/** 黄色い面。突起の上は踏まれて明るく、根元には汚れがたまる。目地は灰色。 */
const speck = (x, y) => { const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return v - Math.floor(v); };
const yellow = (w, h) => (high, steep, x, y) => {
  const seam = Math.min(x, w - x, y, h - y), broad = Math.sin(x * 0.021 + 1) * Math.sin(y * 0.027 + 2);
  if (seam < 1.6) return [0.42, 0.39, 0.33];
  const shade = (steep > 0.3 ? 0.8 : high > 4 ? 1.07 : 0.94) + broad * 0.03 + (speck(Math.floor(x), Math.floor(y)) - 0.5) * 0.07;
  return YELLOW.map((v) => Math.min(1, v * shade));
};
/** 円すい台の突起。 */
const dot = (x, y, cx, cy) => 5 * (1 - ramp(Math.hypot(x - cx, y - cy), 6, 11));
/** 線状の突起。(x0, y0)〜(x1, y1) を芯とする、縦か横の棒。端は丸い。 */
const bar = (x, y, x0, y0, x1, y1) => 5 * (1 - ramp(Math.hypot(x - Math.min(x1, Math.max(x0, x)), y - Math.min(y1, Math.max(y0, y))), 8.5, 13.5));
const near = (v, first, pitch, count) => first + pitch * Math.min(count - 1, Math.max(0, Math.round((v - first) / pitch)));

const dots = relief(300, 300, (x, y) => dot(x, y, near(x, 35, 57.5, 5), near(y, 35, 57.5, 5)), yellow(300, 300));
/** ホームの縁のブロック。x = 0 が線路の側で、5列の点の内側に、内方線が1本ある。点の列と線の間隔は 90。 */
const edge = (mirror) => relief(364, 300, (x, y) => Math.max(dot(x, y, near(x, 17.5, 57.5, 5), near(y, 35, 57.5, 5)), bar(x, y, 337.5, 23.5, 337.5, 276.5)), yellow(364, 300), mirror);
const lines = (turned) => relief(300, 300, (x, y) => { const [p, q] = turned ? [y, x] : [x, y]; return bar(p, q, near(p, 37.5, 75, 4), 18, near(p, 37.5, 75, 4), 282); }, yellow(300, 300));
/** 溝ぶた。線路に沿って細長い穴が並ぶ。x は線路を横切る向き。 */
const drain = relief(300, 300, (x, y) => (Math.min(y, 300 - y) < 2 ? -3 : -8 * (1 - ramp(Math.abs(((x + 27.3) % 54.6) - 27.3), 6, 8)) * (1 - ramp(Math.abs(y - 150), 118, 121))),
  (high, steep, x, y) => { const v = high < -5 ? 0.05 : high < -0.5 ? 0.3 : 0.5 + (speck(Math.floor(x), Math.floor(y)) - 0.5) * 0.06; return [v, v * 0.98, v * 0.93]; });

const paved = (maps, roughness = 0.72) => new THREE.MeshStandardMaterial({ ...maps, vertexColors: true, roughness });
Object.assign(MATERIALS, {
  tactile: paved(dots),
  edgeRight: paved(edge(false)), // 線路が右（−x）にある縁
  edgeLeft: paved(edge(true)),
  guideX: paved(lines(true)), // x の向きへ進む線状ブロック
  guideZ: paved(lines(false)),
  drain: paved(drain, 0.6),
  enamel: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38 }), // 塗装した金属や樹脂
  brushed: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.4 }), // ステンレス
});

/** z の向きに沿う形の断面 [z, y] を、x0 から x1 まで伸ばした立体。断面は x の正の側から見て、どちら回りでもよい。lean は、点ごとの x1 側での高さの差。faces は、側面と周りの面の [材質, 色]。turn なら、x と z を入れ替える。 */
export function extrude(b, shape, x0, x1, sides, rim, { lean = null, turn = false } = {}) {
  const contour = shape.map(([z, y]) => new THREE.Vector2(z, y)), low = Math.min(x0, x1), high = Math.max(x0, x1), flip = x1 < x0;
  const point = (i, far) => { const [z, y] = shape[i], x = far ? high : low, dy = lean && far !== flip ? lean[i] : 0; return turn ? [z, y + dy, x] : [x, y + dy, z]; };
  const put = (kind, points, hint, tint) => {
    const [p, q, r] = points, u = q.map((v, k) => v - p[k]), w = r.map((v, k) => v - p[k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1;
    const back = n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0, s = (back ? -1 : 1) / l, list = points.length === 3 ? [p, q, r] : [p, q, r, p, r, points[3]];
    b.face(kind, back ? list.toReversed() : list, n.map((v) => v * s), null, tint);
  };
  const axis = (s) => (turn ? [0, 0, s] : [s, 0, 0]);
  for (const face of THREE.ShapeUtils.triangulateShape(contour, [])) for (const far of [false, true]) put(sides[0], face.map((i) => point(i, far)), axis(far ? 1 : -1), sides[1]);
  const area = THREE.ShapeUtils.area(contour);
  shape.forEach(([z, y], i) => {
    const k = (i + 1) % shape.length, dz = shape[k][0] - z, dy = shape[k][1] - y, s = area > 0 ? 1 : -1; // 断面の外向き
    const [kind, tint] = typeof rim === "function" ? rim(i) : rim;
    if (kind) put(kind, [point(i, false), point(k, false), point(k, true), point(i, true)], turn ? [dy * s, -dz * s, 0] : [0, -dz * s, dy * s], tint);
  });
}
