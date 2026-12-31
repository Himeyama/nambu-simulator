// 撮った動画から作った看板・地図・舗装の絵 (app/signs/)。作り直したら、scripts/pack_signs.py を走らせて VERSION を上げる。
import * as THREE from "three";

const VERSION = 4;
const loader = new THREE.TextureLoader(), textures = new Map(), materials = new Map();

export function texture(name) {
  if (textures.has(name)) return textures.get(name);
  const map = loader.load(new URL(`signs/${name}.webp?v=${VERSION}`, import.meta.url).href);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  textures.set(name, map);
  return map;
}

let adopt = null;
/** 絵の材質を、光と影の計算へ渡す (light.js の adopt)。渡さないと太陽4つ分の明るさになり、光って見える。後で作る材質も渡す。 */
export function lit(to) {
  adopt = to;
  to(...materials.values());
}

/** 看板の板の材質。壁と同じように光と影を受ける（暗い所で浮いて見えないように）。透明な所は抜く。 */
export function picture(name) {
  if (!materials.has(name)) materials.set(name, new THREE.MeshStandardMaterial({ map: texture(name), roughness: 0.85, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));
    adopt?.(materials.get(name));
  return materials.get(name);
}
