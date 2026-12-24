// 材質の質感。のっぺりした面に、汚れ・むら・窓ごとの違い・谷間の暗さを足す。
import * as THREE from "three";

export const NOISE = `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }`;

/** 地面の色。道路のアスファルト、敷地（種類 kind ごとの色とざらつき）、草地。kind は 0〜1、レンガ敷きは 2。 */
export const SOIL = `
  // 原点から遠いと、細かい模様が計算の誤差で縞になるので、80 m ごとに繰り返す
  vec2 fold(vec2 place) { return mod(place, 80.0); }
  float grains(vec2 place, float depth) {
    return mix(0.5, noise(fold(place) * 9.0) * 0.5 + noise(fold(place) * 31.0) * 0.5, smoothstep(60.0, 8.0, depth));
  }
  float stains(vec2 place) { return noise(place * 0.11) * 0.5 + noise(place * 0.6) * 0.3 + noise(place * 0.023) * 0.2; }
  vec3 asphalt(vec2 place, float depth) { return vec3(0.062, 0.062, 0.064) * (0.56 + 0.5 * stains(place) + 0.4 * grains(place, depth)); }
  vec4 tone(float kind) {
    if (kind < 0.38) return vec4(0.128, 0.125, 0.120, 0.5);  // 古びた舗装
    if (kind < 0.66) return vec4(0.225, 0.215, 0.195, 0.3);  // コンクリート
    if (kind < 0.86) return vec4(0.200, 0.182, 0.152, 1.1);  // 砂利
    if (kind < 1.5) return vec4(0.158, 0.126, 0.092, 0.7);   // 土
    return vec4(0.215, 0.150, 0.118, 0.3);                   // レンガ敷き
  }
  vec3 yard(vec4 look, vec2 place, float depth) { return look.rgb * (1.0 + 0.7 * (stains(place) - 0.5) + look.a * (grains(place, depth) - 0.5)); }
  vec3 meadow(vec2 place) {
    return mix(vec3(0.062, 0.088, 0.026), vec3(0.17, 0.165, 0.068), noise(place * 0.045) * 0.6 + noise(fold(place) * 3.1) * 0.4);
  }`;
/** 地面には、周りの壁や空から回り込む光を足し、日陰が黒くつぶれないようにする。 */
export const BOUNCE = "reflectedLight.indirectDiffuse *= 1.7;";

/** 頂点の座標を渡し（foot があれば、高さはその足元の地面から測る）、色を決める GLSL (paint) と、間接光を弱める GLSL (shade) を差し込む。 */
export function detail(material, name, { head = "", vertex = "", tail = "", pars = "", paint = "", shade = "" }) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nattribute float foot;\nvarying vec3 local;${head}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nlocal = position - vec3(0.0, foot, 0.0);${vertex}`)
      .replace("#include <project_vertex>", `#include <project_vertex>\n${tail}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 local;${NOISE}${pars}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n{${paint}}`)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>\n{${shade}}`);
  };
  material.customProgramCacheKey = () => name;
  return material;
}

// 建物の谷間は空が狭いので、低い所ほど空からの光が届かない
const CANYON = `
  float open_ = mix(0.42, 1.0, smoothstep(-2.0, 15.0, local.y));
  reflectedLight.indirectDiffuse *= open_;
  reflectedLight.indirectSpecular *= open_;`;

const DIRT = `
  float broad = noise(local.xz * 0.21 + local.y * 0.13), fine_ = noise(local.xz * 2.3 + local.y * 1.7);
  diffuseColor.rgb *= 0.84 + 0.17 * broad + 0.07 * fine_;`;

/** 壁。map は1部屋分の絵、mask は窓だけ黒い絵（つやの地図を兼ねる）。 */
/** 地面に重ねて描く面を、見た目の位置を変えずに、奥行きだけ手前へずらす。地面の三角形との、わずかな高さの違いで欠けないようにする。 */
export const OVERLAY = `
  float before_ = mvPosition.z * 0.96;
  gl_Position.z = (projectionMatrix[2][2] * before_ + projectionMatrix[3][2]) / 0.96;`;

export const wall = (map, mask) => detail(new THREE.MeshStandardMaterial({ map, roughnessMap: mask, vertexColors: true, roughness: 0.92 }), "wall", {
  paint: `
    vec2 room = floor(vMapUv);
    float glass = 1.0 - texture2D(roughnessMap, vRoughnessMapUv).g;
    float luck = hash(room + floor(vColor.rg * 91.0) + 3.7), other = hash(room * 1.7 + 11.3);
    // 窓ごとに、カーテンやブラインド、部屋の暗さが違う
    float drawn = step(0.52, luck) * step(1.0 - other * 1.1, fract(vMapUv.y) + 0.25);
    vec3 cloth = mix(vec3(0.34, 0.32, 0.28), vec3(0.42, 0.44, 0.45), other);
    vec3 pane = mix(diffuseColor.rgb * (0.35 + 0.9 * other), cloth, drawn * 0.75);
    diffuseColor.rgb = mix(diffuseColor.rgb, pane, glass);
    ${DIRT}
    // 雨だれの筋と、足元の汚れ
    float streak = noise(vec2(vMapUv.x * 7.0, local.y * 0.09));
    diffuseColor.rgb *= 1.0 - (1.0 - glass) * (0.16 * smoothstep(0.55, 0.95, streak) + 0.14 * smoothstep(1.6, -0.6, local.y));`,
  shade: CANYON,
});

/** 屋根・コンクリートなど、絵の無い面。 */
export const plain = () => detail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93 }), "plain", { paint: DIRT });

/** 砕石。 */
export const ballast = () => detail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), "ballast", {
  paint: `
    float near_ = smoothstep(45.0, 6.0, vViewPosition.z);
    float stone = hash(floor(local.xz * 19.0)) * 0.6 + noise(local.xz * 27.0) * 0.4;
    float rust = noise(local.xz * 0.5);
    diffuseColor.rgb *= mix(0.78, 0.35 + 0.95 * stone, near_) * mix(vec3(1.0), vec3(0.94, 0.86, 0.79), rust * 0.6);`,
});

/** 車輪で磨かれたレールの上面。 */
export const steel = () => new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.9, roughness: 0.3 });
