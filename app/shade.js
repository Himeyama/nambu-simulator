// 自動車・スクーター・自動販売機に、焼いた暗さを重ねる。値は scripts/bake_vehicles.py で作る。
import * as THREE from "three";

const VERSION = 4; // textures/fixture-shade.jpg・fixture-dim.jpg・cars-shade.jpg・contact.jpg・vending-shade.jpg・crossing-shade.jpg・signal-foot.jpg と data/*-shade.bin を変えたら上げる
export const baked = (name) => new URL(`${name}?v=${VERSION}`, import.meta.url).href;

const GRID = [4, 3], ROOM = 1; // contact.jpg の升の数と、物の大きさに足した幅 (m)
export const MARK = { scooter: 9, vending: 10 }; // 升の番号。0〜8 は、data/cars.bin の車種の順
export const SCOOTER = [0.8, 1.64, 0.233]; // スクーターの幅・長さ・中心の前後の位置 (m)

/** 地面に落ちる陰り。届くまでは、何も描かない。 */
export function dim(name) {
  const map = new THREE.TextureLoader().load(baked(name), () => { material.opacity = 0.9; });
  map.flipY = false;
  map.anisotropy = 8;
  const material = new THREE.MeshBasicMaterial({ color: "#050506", alphaMap: map, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  material.userData.flat = true; // 影を落とさない
  return material;
}
export const contact = dim("textures/contact.jpg");
/** 踏切。左半分はレールの脇の溝、右半分は警報機と遮断機の足元。 */
export const crossingShade = dim("textures/crossing-shade.jpg");

/** 升 i の陰りを描く四角の、角の [横, 前後, 絵の u, v]。size は物の幅と長さ (m)。 */
export function markCorners(i, [wide, long]) {
  const w = (wide + ROOM) / 2, l = (long + ROOM) / 2, [a, b] = [i % GRID[0], Math.floor(i / GRID[0])];
  return [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([x, z]) => [x * w, z * l, (a + 0.5 + x * 0.496) / GRID[0], (b + 0.5 + z * 0.498) / GRID[1]]);
}
/** 地面に敷く四角。 */
export function markShape(i, size, high = 0.025) {
  const g = new THREE.BufferGeometry(), corners = markCorners(i, size);
  g.setAttribute("position", new THREE.Float32BufferAttribute(corners.flatMap(([x, z]) => [x, high, z]), 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(corners.flatMap(() => [0, 1, 0]), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(corners.flatMap(([, , u, v]) => [u, v]), 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

/** シェーダーに、暗さを重ねる計算を差し込む。value は、暗さ (1 で開けた所) を求める GLSL の式。 */
export const darken = (shader, value) => {
  shader.fragmentShader = shader.fragmentShader.replace("#include <aomap_fragment>", `#include <aomap_fragment>
    {
      float open_ = ${value};
      reflectedLight.indirectDiffuse *= open_;
      reflectedLight.indirectSpecular *= open_ * open_;
      reflectedLight.directDiffuse *= mix(0.6, 1.0, open_);
      reflectedLight.directSpecular *= open_;
    }`);
};

/** 形の並び geometries の頂点に、焼いた暗さを持たせる。初めは、すべて開けた所とする。 */
export function shadeShapes(geometries, name) {
  for (const g of geometries) g.setAttribute("shade", new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count).fill(255), 1, true));
  fetch(baked(name)).then(async (response) => {
    if (!response.ok) throw new Error(`${name}: ${response.status}`);
    const all = new Uint8Array(await response.arrayBuffer());
    if (all.length !== geometries.reduce((n, g) => n + g.attributes.position.count, 0)) throw new Error(`${name}: 形を変えたら焼き直す`);
    let at = 0;
    for (const { attributes: { shade } } of geometries) { shade.array.set(all.subarray(at, (at += shade.count))); shade.needsUpdate = true; }
  }).catch((error) => { console.error(error); });
}

/** 頂点の shade に、焼いた暗さを持つ材質にする。 */
export function shadePoints(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float shade; varying float vShade;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvShade = shade;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vShade;");
    darken(shader, "vShade");
  };
  material.customProgramCacheKey = () => "shade";
  return material;
}
