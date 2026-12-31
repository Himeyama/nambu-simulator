// ホームドアと駅名標の、すき間・足元・枠の際の暗さ。値は scripts/bake_vehicles.py で焼いた2枚の絵で、長さが駅ごとに違う物にも合うように、端からの距離で引く。
import * as THREE from "three";
import { MATERIALS } from "./scenery.js?v=90";
import { baked, darken, dim } from "./shade.js?v=90";

/**
 * 絵の大きさと、升 [左, 上, 幅, 高さ]（画素）。scripts/bake_vehicles.py は、書き出した値を使う。
 * shade は面そのものの明るさで、左上の隅は開けた所。dim は、床・天井・板に重ねる陰り。
 */
export const SHEETS = {
  shade: { size: [640, 512], cells: {
    wallFront: [16, 0, 120, 264], wallBack: [140, 0, 120, 264], wallEnd: [264, 0, 48, 264], panelFront: [316, 0, 120, 264], panelBack: [440, 0, 120, 264], panelEnd: [564, 0, 60, 264],
    barFront: [0, 272, 110, 240], barBack: [114, 272, 110, 240], barSlot: [228, 272, 34, 240], barSide: [266, 272, 34, 240], beamFront: [304, 272, 120, 240], beamBack: [428, 272, 120, 240],
  } },
  dim: { size: [352, 456], cells: { wallFloor: [0, 0, 160, 80], panelFloor: [0, 88, 176, 82], barFloor: [0, 176, 210, 88], signCeil: [0, 272, 140, 140], signFace: [220, 0, 120, 368], signTop: [220, 376, 80, 70] } },
};
const clamp = (v) => Math.min(1, Math.max(0, v));
/** 升の中の (u, v) の、絵の上での位置。v は上から。となりの升がにじまないように、縁の1画素は使わない。 */
function spot(sheet, name, u, v) {
  const { size: [W, H], cells: { [name]: [x, y, w, h] } } = SHEETS[sheet];
  return [(x + 1 + clamp(u) * (w - 2)) / W, (y + 1 + clamp(v) * (h - 2)) / H];
}

const white = new THREE.DataTexture(new Uint8Array(4).fill(255), 1, 1), shade = { value: white };
white.needsUpdate = true;
/** 塗装した金属。uv は、焼いた絵の位置に使う。 */
MATERIALS.fixture = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38 });
MATERIALS.fixture.onBeforeCompile = (shader) => {
  shader.uniforms.fixture_ = shade;
  shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vFixture;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvFixture = uv;");
  shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D fixture_; varying vec2 vFixture;");
  darken(shader, "texture2D(fixture_, vFixture).r");
};
MATERIALS.fixture.customProgramCacheKey = () => "fixture";
MATERIALS.fixtureDim = dim("textures/fixture-dim.jpg");
new THREE.TextureLoader().load(baked("textures/fixture-shade.jpg"), (map) => { map.flipY = false; map.anisotropy = 8; shade.value = map; });

/** 材質 fixture の、これまでに置いた頂点の数。 */
export const placed = (b) => b.part("fixture").position.length / 3;
/** from 番目より後の頂点に、絵の位置を持たせる。pick(x, y, z, 面の向き) は [升, u, v]。開けた所なら null。 */
export function chart(b, from, pick) {
  const { position: p, normal: n, uv } = b.part("fixture");
  for (let i = from; i * 3 < p.length; i++) {
    const at = pick(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], [n[i * 3], n[i * 3 + 1], n[i * 3 + 2]]);
    [uv[i * 2], uv[i * 2 + 1]] = at ? spot("shade", ...at) : [0.01, 0.01];
  }
}
/** 陰りを重ねる四角。points は周りの順の4点、corners は点ごとの升の中の位置。 */
export function overlay(b, name, points, normal, corners) {
  const [p, q, r] = points, u = q.map((v, i) => v - p[i]), w = r.map((v, i) => v - p[i]), order = [0, 1, 2, 0, 2, 3];
  const front = (u[1] * w[2] - u[2] * w[1]) * normal[0] + (u[2] * w[0] - u[0] * w[2]) * normal[1] + (u[0] * w[1] - u[1] * w[0]) * normal[2] > 0;
  if (!front) order.reverse();
  b.face("fixtureDim", order.map((i) => points[i]), normal, order.map((i) => spot("dim", name, ...corners[i])), "#ffffff");
}

const RIM = 0.03, END = 0.3, NEAR = 0.2, PLATE = 0.055, OUT = 0.3, IN = 0.4, ASIDE = 0.35;
/**
 * 駅名標の枠。中心が (x, y, z) で、板は z の向きに長く、両面から読む。枠は板より少し前へ出る。rods は吊り棒の位置（中心から）、soffit(x, z) は天井の下面の高さか null。
 * lift は、板に重ねる陰りの、中心からの距離。
 */
export function nameBoard(b, { x, y, z, long, high, frame, rods = [], soffit = () => null, lift = 0.075 }) {
  const h = high / 2, l = long / 2, top = y + h + RIM;
  b.box(x, y - h - RIM, z, 0.12, high + RIM * 2, long + RIM * 2, frame);
  for (const s of [-1, 1]) {
    for (const low of [y - h - RIM, y + h]) b.box(x + s * 0.074, low, z, 0.028, RIM, long + RIM * 2, frame);
    for (const e of [-1, 1]) b.box(x + s * 0.074, y - h, z + e * (l + RIM / 2), 0.028, high, RIM, frame);
    for (const [a, c] of [[-l, -l + END], [-l + END, l - END], [l - END, l]]) { // 枠の際
      const u = (at) => Math.min(at + l, l - at) / END, at = x + s * lift;
      overlay(b, "signFace", [[at, y - h, z + a], [at, y - h, z + c], [at, y + h, z + c], [at, y + h, z + a]], [s, 0, 0], [[u(a), 1], [u(c), 1], [u(c), 0], [u(a), 0]]);
    }
  }
  for (const rod of rods) {
    b.box(x, top, z + rod, PLATE * 2, 0.018, PLATE * 2, "#54595b"); // 吊り棒の受け
    for (const s of [-1, 1]) overlay(b, "signTop", [[x - 0.088, top + 0.002, z + rod + s * PLATE], [x + 0.088, top + 0.002, z + rod + s * PLATE], [x + 0.088, top + 0.002, z + rod + s * NEAR], [x - 0.088, top + 0.002, z + rod + s * NEAR]], [0, 1, 0], [[PLATE / NEAR, 0], [PLATE / NEAR, 1], [1, 1], [1, 0]]);
  }
  // 天井に落ちる陰り
  for (const [a, c, ua, uc] of [[-l - OUT, -l + IN, 0, 1], [-l + IN, l - IN, 1, 1], [l - IN, l + OUT, 1, 0]]) {
    const points = [[x - ASIDE, z + a], [x + ASIDE, z + a], [x + ASIDE, z + c], [x - ASIDE, z + c]].map(([px, pz]) => [px, soffit(px, pz), pz]);
    if (points.some(([, py]) => py === null || py - top > 1.2 || py < top)) continue;
    overlay(b, "signCeil", points, [0, -1, 0], [[ua, 0], [ua, 1], [uc, 1], [uc, 0]]);
  }
}
