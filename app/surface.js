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

/** Blender で焼いた、繰り返し使える絵 (scripts/bake_textures.py)。 */
const loader = new THREE.TextureLoader();
function baked(name) {
  const map = loader.load(new URL(`textures/${name}.jpg?v=1`, import.meta.url).href);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  if (!name.endsWith("normal")) map.colorSpace = THREE.SRGBColorSpace;
  return { value: map };
}
const CONCRETE = { concrete_: baked("concrete") };
/** コンクリートのしみと粒を、面の向きに合わせて貼る。平均が 1 の倍率を返す。 */
const GRAIN = `
  uniform sampler2D concrete_;
  vec3 grain_(vec3 p) {
    vec3 w = abs(cross(dFdx(p), dFdy(p)));
    vec2 at = w.y > max(w.x, w.z) ? p.xz : w.x > w.z ? p.zy : p.xy;
    vec3 near_ = texture2D(concrete_, at / 1.7).rgb, wide_ = texture2D(concrete_, at.yx / 11.3).rgb;
    return mix(vec3(1.0), near_ * wide_ / 0.16, 0.75);
  }`;

/** 頂点の座標を渡し（foot があれば、高さはその足元の地面から測る）、色を決める GLSL (paint) と、面の向きを変える GLSL (bump)、間接光を弱める GLSL (shade) を差し込む。 */
export function detail(material, name, { head = "", vertex = "", tail = "", pars = "", paint = "", shade = "", bump = "", uniforms = {} }) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nattribute float foot;\nvarying vec3 local;${head}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nlocal = position - vec3(0.0, foot, 0.0);${vertex}`)
      .replace("#include <project_vertex>", `#include <project_vertex>\n${tail}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 local;${NOISE}${pars}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n{${paint}}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n{${bump}}`)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>\n{${shade}}`);
  };
  material.customProgramCacheKey = () => name;
  return material;
}

const DIRT = `
  float broad = noise(local.xz * 0.21 + local.y * 0.13), fine_ = noise(local.xz * 2.3 + local.y * 1.7);
  diffuseColor.rgb *= 0.84 + 0.17 * broad + 0.07 * fine_;`;

/** 壁。map は1部屋分の絵、mask は窓だけ黒い絵（つやの地図を兼ねる）。 */
/** 地面に重ねて描く面を、見た目の位置を変えずに、奥行きだけ手前へずらす。地面の三角形との、わずかな高さの違いで欠けないようにする。 */
export const OVERLAY = `
  float before_ = mvPosition.z * 0.96;
  gl_Position.z = (projectionMatrix[2][2] * before_ + projectionMatrix[3][2]) / 0.96;`;

export const wall = (map, mask) => detail(new THREE.MeshStandardMaterial({ map, roughnessMap: mask, vertexColors: true, roughness: 0.92 }), "wall", {
  uniforms: CONCRETE,
  pars: GRAIN,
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
    diffuseColor.rgb *= mix(vec3(1.0), grain_(local), 0.5 * (1.0 - glass));
    // 雨だれの筋と、足元の汚れ
    float streak = noise(vec2(vMapUv.x * 7.0, local.y * 0.09));
    diffuseColor.rgb *= 1.0 - (1.0 - glass) * (0.16 * smoothstep(0.55, 0.95, streak) + 0.14 * smoothstep(1.6, -0.6, local.y));`,
});

/** 屋根・コンクリートなど、絵の無い面。 */
export const plain = () => detail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93 }), "plain", { uniforms: CONCRETE, pars: GRAIN, paint: `${DIRT} diffuseColor.rgb *= grain_(local);` });

/** 砕石。同じ絵の繰り返しが目立たないように、大きさと向きの違う2枚を、むらに合わせて混ぜる。 */
export const ballast = () => detail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), "ballast", {
  uniforms: { stones_: baked("ballast"), slant_: baked("ballast-normal") },
  pars: `
    uniform sampler2D stones_, slant_;
    uniform mat3 normalMatrix;
    float swap_(vec2 at) { return smoothstep(0.42, 0.58, noise(at * 0.7)); }
    /** 模様を貼る座標。盛土の縁の立った面では、縦に伸びないように、高さも使う。 */
    vec3 lay_(vec3 p) {
      vec3 w = abs(cross(dFdx(p), dFdy(p)));
      return w.y * 1.2 > max(w.x, w.z) ? vec3(p.xz, 1.0) : vec3(w.x > w.z ? p.z : p.x, p.y, 0.0);
    }
    vec2 other_(vec2 at) { return vec2(at.x * 0.8 - at.y * 0.6, at.x * 0.6 + at.y * 0.8) / 2.9; }`,
  paint: `
    vec2 at = lay_(local).xy;
    vec3 stone = mix(texture2D(stones_, at / 2.5).rgb, texture2D(stones_, other_(at)).rgb, swap_(at));
    float rust = noise(at * 0.5);
    diffuseColor.rgb *= stone * 5.4 * mix(vec3(1.0), vec3(0.94, 0.86, 0.79), rust * 0.6);`,
  bump: `
    vec3 lay = lay_(local);
    vec2 at = lay.xy;
    vec3 slant = texture2D(slant_, at / 2.5).xyz * 2.0 - 1.0, turned = texture2D(slant_, other_(at)).xyz * 2.0 - 1.0;
    turned.xy = vec2(turned.x * 0.8 + turned.y * 0.6, turned.y * 0.8 - turned.x * 0.6); // 回して貼った分を戻す
    slant = mix(slant, turned, swap_(at));
    float keep = smoothstep(40.0, 8.0, vViewPosition.z) * 0.8 * lay.z;
    normal = normalize(mix(normal, normalize(normalMatrix * vec3(slant.x, slant.z, slant.y)), keep));`,
});

/** 枕木と砕石を1枚に焼いた、ほかの路線の線路。 */
export const sleepers = () => new THREE.MeshStandardMaterial({ map: baked("track").value, normalMap: baked("track-normal").value, vertexColors: true, color: new THREE.Color(1.25, 1.22, 1.16), roughness: 1 });

/** 車輪で磨かれたレールの上面。 */
export const steel = () => new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.9, roughness: 0.3 });
