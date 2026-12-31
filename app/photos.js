// 写真の素材。Poly Haven（CC0）の空と、壁・屋根・舗装・草の表面を読む。
// 届くまでと、届かないときは、模様のない面と、計算で描いた空のままで動く。
import * as THREE from "three";

const FROM = "https://dl.polyhaven.org/file/ph-assets";
const SMALL = Math.min(screen.width, screen.height) < 700 || (navigator.maxTouchPoints > 1 && /Mac|iPad|iPhone/.test(navigator.userAgent)); // スマートフォンと iPad は GPU のメモリが少ないので、細かさを抑える
const SIZE = SMALL ? 512 : 1024;

const worker = new Worker(new URL("photo-worker.js?v=90", import.meta.url));
const waiting = new Map();
let last = 0;
const fetchPhoto = (kind, ...urls) => new Promise((resolve, reject) => {
  waiting.set(++last, { resolve, reject });
  worker.postMessage({ id: last, kind, urls, size: SIZE });
});
worker.onmessage = ({ data: { id, made, error } }) => {
  const { resolve, reject } = waiting.get(id);
  waiting.delete(id);
  if (error) reject(new Error(error));
  else resolve(made);
};
worker.onerror = (event) => { for (const { reject } of waiting.values()) reject(new Error(event.message)); waiting.clear(); };

// ---------- 表面 ----------
// 素材の名前と、写真1枚に写っている大きさ (m)
const SKINS = {
  asphalt: ["asphalt_01", 2.08], // ひびの写った写真は、同じひびが並んで見えるので使わない
  stucco: ["white_stucco", 2],
  siding: ["exterior_wall_cladding_03", 1.96],
  tile: ["rectangular_facade_tiles", 1.5],
  concrete: ["concrete_wall_008", 2.71],
  tin: ["corrugated_iron_02", 2.7],
  shingle: ["grey_roof_tiles_02", 1.8],
  slab: ["concrete_floor_worn_001", 3],
  gravel: ["gravel_concrete_03", 2.1],
  rough: ["granular_concrete", 2.4],
  turf: ["leafy_grass", 2],
  earth: ["brown_mud_leaves_01", 2],
  brick: ["red_brick_03", 1],
  wood: ["oak_veneer_01", 1.83],
};
const names = Object.keys(SKINS), COUNT = names.length;
/** 素材の番号。GLSL へ小数で渡す。 */
export const SKIN = Object.fromEntries(names.map((name, i) => [name, i]));

function stack(format, channels, fill) {
  const map = new THREE.DataArrayTexture(new Uint8Array(SIZE * SIZE * COUNT * channels).fill(fill), SIZE, SIZE, COUNT);
  Object.assign(map, { format, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
  return map;
}
const colors = stack(THREE.RGBAFormat, 4, 128), tilts = stack(THREE.RGFormat, 2, 128); // 128 は、倍率 1 と、平らな面
export const PHOTOS = { photo_: { value: colors }, relief_: { value: tilts }, metres_: { value: Object.values(SKINS).map(([, size]) => size) } };

/** 写真を読む GLSL。place は m。shot_ は平均が 1 の倍率、slope_ は面の傾き。 */
export const PHOTO = `
  uniform sampler2DArray photo_, relief_;
  uniform float metres_[${COUNT}];
  vec3 shot_(vec2 place, float skin) { vec3 c = texture(photo_, vec3(place / metres_[int(skin)], skin)).rgb; return 4.0 * c * c; }
  vec2 slope_(vec2 place, float skin) { return texture(relief_, vec3(place / metres_[int(skin)], skin)).rg * 2.0 - 1.0; }
  vec2 tilt_ = vec2(0.0); // 塗るときに決めた傾きを、面の向きの計算へ渡す
  float coarse_ = 0.75; // 塗るときに決めた写真の粗さ。0.75 は、材質の粗さをそのまま使う印
  float rough_(vec2 place, float skin) { return texture(photo_, vec3(place / metres_[int(skin)], skin)).a; }`;

const url = (name, map) => `${FROM}/Textures/jpg/1k/${name}/${name}_${map}_1k.jpg`;
/** すべての表面が届いたら終わる。1枚でも届かなければ、その面だけ模様なしになる。 */
export const surfaces = Promise.all(names.map(async (name, i) => {
  try {
    const { color, tilt } = await fetchPhoto("layer", url(SKINS[name][0], "diff"), url(SKINS[name][0], "nor_gl"), url(SKINS[name][0], "arm"));
    for (const [map, list] of [[colors, color], [tilts, tilt]]) {
      map.image.data.set(list, i * list.length);
      map.addLayerUpdate(i);
      map.needsUpdate = true;
    }
  } catch (error) { console.warn(`素材 ${name} を読めませんでした`, error); }
}));

// ---------- 空 ----------
/** 空の写真。detail は "1k" など。sunU と sunUp は写真の中の太陽の位置、irradiance と horizon は空の明るさ。 */
export async function skyPhoto(detail) {
  const name = "kloofendal_48d_partly_cloudy_puresky", { width, height, data, ...facts } = await fetchPhoto("sky", `${FROM}/HDRIs/hdr/${detail}/${name}_${detail}.hdr`);
  const map = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  Object.assign(map, { wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true });
  map.onUpdate = () => { map.image.data = null; }; // GPU へ送ったら、手元には残さない
  return { map, ...facts };
}
export const FINEST = SMALL ? "2k" : "4k";
