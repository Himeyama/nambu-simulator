// 撮った動画から作った看板・地図・舗装の絵 (app/signs/)。作り直したら、scripts/pack_signs.py を走らせて VERSION を上げる。
import * as THREE from "three";

const VERSION = 1;
const loader = new THREE.TextureLoader(), textures = new Map(), materials = new Map();

export function texture(name) {
  if (textures.has(name)) return textures.get(name);
  const map = loader.load(new URL(`signs/${name}.webp?v=${VERSION}`, import.meta.url).href);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  textures.set(name, map);
  return map;
}

/** 看板の板の材質。透明な所は抜く。 */
export function picture(name) {
  if (!materials.has(name)) materials.set(name, new THREE.MeshBasicMaterial({ map: texture(name), color: new THREE.Color().setScalar(0.8), alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));
  return materials.get(name);
}
