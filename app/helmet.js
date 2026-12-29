// スクーターに乗る人のヘルメット。顔の所が開いた形で、透明な風防と、あごのひもが付く。会社の標章は入れない。
// 寸法は、歩く人のモデルの頭と髪を測って決めた。座標は、モデルが元の姿勢で立ったときの x = 左、y = 上、z = 前（メートル）。
import * as THREE from "three";

const CENTRE = [0, 1.605, -0.036], SIZE = [0.137, 0.147, 0.15]; // 殻の中心と、横・縦・前後の半径
const BROW = 0.05, HEM = -0.108; // 殻の縁の、中心からの高さ。顔の上と、横から後ろ
const { smoothstep } = THREE.MathUtils;

/** 向き a（0 が正面）、高さ y での、殻の面の点。out は外へのふくらみ (m)。 */
function at(a, y, out = 0) {
  const n = y < 0 ? 3 : 2.15, wide = Math.max(0, 1 - Math.min(1, Math.abs(y) / (SIZE[1] + out)) ** n) ** (1 / n);
  return [CENTRE[0] + Math.sin(a) * (SIZE[0] + out) * wide, CENTRE[1] + y, CENTRE[2] + Math.cos(a) * (SIZE[2] + out) * wide];
}
/** 向き a での、殻の縁の高さ。 */
const edge = (a) => { const t = Math.abs(a); return THREE.MathUtils.lerp(BROW, HEM, smoothstep(t, 0.95, 1.42)) - 0.012 * smoothstep(t, 1.8, Math.PI); };

/** 格子の点から面を作る。 */
function sheet(across, down, point) {
  const position = [], index = [];
  for (let i = 0; i <= across; i++) for (let k = 0; k <= down; k++) {
    position.push(...point(i / across, k / down));
    if (i < across && k < down) { const p = i * (down + 1) + k, q = p + down + 1; index.push(p, p + 1, q, q, p + 1, q + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
/** 殻。上から縁まで。1周の継ぎ目は、法線をそろえて見えなくする。 */
function shell(out) {
  const across = 72, down = 28, top = SIZE[1] + out, g = sheet(across, down, (u, v) => { const a = (u * 2 - 1) * Math.PI, low = Math.acos(edge(a) / top); return at(a, top * Math.cos(low * v), out); });
  const { normal } = g.attributes;
  for (let k = 0; k <= down; k++) {
    const p = k, q = across * (down + 1) + k, x = normal.getX(p) + normal.getX(q), y = normal.getY(p) + normal.getY(q), z = normal.getZ(p) + normal.getZ(q), l = Math.hypot(x, y, z) || 1;
    for (const i of [p, q]) normal.setXYZ(i, x / l, y / l, z / l);
  }
  for (let i = 0; i <= across; i++) normal.setXYZ(i * (down + 1), 0, 1, 0);
  return g;
}
const tube = (points, r, closed = false, steps = 96) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed), steps, r, 10, closed);

/** ヘルメット。{ root, materials } を返す。 */
export function helmet() {
  const look = (color, roughness, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide, ...more });
  const white = look("#e9e6dd", 0.18), lining = look("#26272a", 0.95), rubber = look("#17181a", 0.6), clear = look("#b9c6cc", 0.05, { transparent: true, opacity: 0.2, depthWrite: false });
  const root = new THREE.Group(), put = (material, ...list) => { for (const g of list) { const m = new THREE.Mesh(g, material); m.castShadow = material !== clear; m.receiveShadow = true; m.frustumCulled = false; root.add(m); } };
  put(white, shell(0));
  put(lining, shell(-0.011));
  put(rubber, tube(Array.from({ length: 80 }, (_, i) => { const a = (i / 80 - 0.5) * Math.PI * 2; return at(a, edge(a), -0.005); }), 0.0078, true, 200));
  // 風防と、その上の縁・留め具
  const REACH = 1.3, HIGH = 0.075, LOW = -0.092, rim = (y) => Array.from({ length: 25 }, (_, i) => at((i / 12 - 1) * REACH, y, 0.007));
  put(clear, sheet(40, 10, (u, v) => at((u * 2 - 1) * REACH, HIGH + (LOW - HIGH) * v, 0.007)));
  put(rubber, tube(rim(HIGH), 0.0028));
  for (const s of [1, -1]) {
    const p = new THREE.Vector3(...at(s * 1.42, 0.012, 0.007));
    put(rubber, new THREE.CylinderGeometry(0.017, 0.019, 0.009, 28).rotateZ(-s * Math.PI / 2).rotateY(-s * 0.12).translate(...p));
  }
  put(rubber, tube([[0.106, 1.505, -0.03], [0.082, 1.485, 0], [0.04, 1.473, 0.034], [0, 1.47, 0.043], [-0.04, 1.473, 0.034], [-0.082, 1.485, 0], [-0.106, 1.505, -0.03]], 0.0045)); // あごのひも
  return { root, materials: [white, lining, rubber, clear] };
}
