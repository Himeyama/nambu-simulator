// 自動車・スクーター・自動販売機に、焼いた暗さを重ねる。値は scripts/bake_vehicles.py で作る。
import * as THREE from "three";

const VERSION = 1; // textures/cars-shade.jpg・contact.jpg・vending-shade.jpg と data/scooter-shade.bin を変えたら上げる
export const baked = (name) => new URL(`${name}?v=${VERSION}`, import.meta.url).href;

const GRID = [4, 3], ROOM = 1; // contact.jpg の升の数と、物の大きさに足した幅 (m)
export const MARK = { scooter: 9, vending: 10 }; // 升の番号。0〜8 は、data/cars.bin の車種の順
export const SCOOTER = [0.8, 1.64, 0.233]; // スクーターの幅・長さ・中心の前後の位置 (m)

/** 地面に落ちる陰り。届くまでは、何も描かない。 */
const map = new THREE.TextureLoader().load(baked("textures/contact.jpg"), () => { contact.opacity = 0.9; });
map.flipY = false;
export const contact = new THREE.MeshBasicMaterial({ color: "#050506", alphaMap: map, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
contact.userData.flat = true; // 影を落とさない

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
