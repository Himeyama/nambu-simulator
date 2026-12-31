// 材質の質感。のっぺりした面に、汚れ・むら・窓ごとの違い・谷間の暗さを足す。
import * as THREE from "three";
import { CARVE, CAVES, holes, RECESS } from "./facades.js?v=90";
import { PHOTO, PHOTOS, SKIN } from "./photos.js?v=90";

/** 午後の、西南西からの日差しの向き（x = 東、z = 南）。街の陰影も、この向きで焼いてある。 */
export const SUN_AT = [-0.74, 0.56, 0.44].map((v) => v / Math.hypot(-0.74, 0.56, 0.44));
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
    if (kind < 0.38) return vec4(0.100, 0.103, 0.106, 0.5);  // 古びた舗装
    if (kind < 0.66) return vec4(0.192, 0.194, 0.192, 0.3);  // コンクリート
    if (kind < 0.86) return vec4(0.150, 0.149, 0.145, 1.1);  // 砂利
    if (kind < 1.5) return vec4(0.088, 0.073, 0.056, 0.7);   // 湿った黒い土
    return vec4(0.215, 0.150, 0.118, 0.3);                   // レンガ敷き
  }
  vec3 yard(vec4 look, vec2 place, float depth) { return look.rgb * (1.0 + 0.7 * (stains(place) - 0.5) + look.a * (grains(place, depth) - 0.5)); }
  vec3 meadow(vec2 place) {
    return mix(vec3(0.040, 0.072, 0.020), vec3(0.098, 0.122, 0.042), noise(place * 0.045) * 0.6 + noise(fold(place) * 3.1) * 0.4);
  }`;
/** 地面の写真。SOIL の色に、舗装・砂利・土・草の粒と凹凸を重ねる。傾きは tilt_ に残す。 */
export const TERRAIN = `${SOIL}${PHOTO}
  uniform mat3 normalMatrix;
  /** 同じ写真の繰り返しが見えないように、向きと大きさの違う2枚を、むらに合わせて混ぜる。 */
  vec3 blend_(vec2 place, float skin, float strength) {
    vec2 other = vec2(place.x * 0.8 - place.y * 0.6, place.x * 0.6 + place.y * 0.8) * 0.73;
    float swap = smoothstep(0.42, 0.58, noise(place * 0.31));
    vec2 a = slope_(place, skin), b = slope_(other, skin);
    tilt_ = mix(a, vec2(b.x * 0.8 + b.y * 0.6, b.y * 0.8 - b.x * 0.6), swap) * strength;
    coarse_ = mix(rough_(place, skin), rough_(other, skin), swap) * 0.95; // 路面は、骨材の出っぱりでつやが違う
    return mix(shot_(place, skin), shot_(other, skin), swap);
  }
  /** 細かい粒。noise の乱数は、細かく使うと格子が見えるので、整数で混ぜる。 */
  float speck_(ivec2 p) { uvec2 q = uvec2(p + 65536) * uvec2(1597334673u, 3812015801u); return float((q.x ^ q.y) * 1597334673u >> 8) / 16777216.0; }
  float grit_(vec2 p) {
    ivec2 i = ivec2(floor(p));
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(speck_(i), speck_(i + ivec2(1, 0)), f.x), mix(speck_(i + ivec2(0, 1)), speck_(i + ivec2(1, 1)), f.x), f.y);
  }
  /** 車道。粒・むら・掘り返して埋めた跡。 */
  vec3 tarmac(vec2 place, float depth) {
    vec3 c = mix(vec3(1.0), blend_(place, ${SKIN.asphalt}.0, 1.25), mix(0.15, 1.0, smoothstep(240.0, 50.0, depth)));
    float broad = stains(place), close = smoothstep(26.0, 5.0, depth);
    c *= mix(vec3(1.0), c, 0.6); // 粒の明暗をはっきりさせる
    if (close > 0.0) { // 磨かれて顔を出した、白っぽい骨材と黒い目
      vec2 q = fold(place);
      float stone = 0.55 * grit_(mat2(0.82, 0.57, -0.57, 0.82) * q * 73.0) + 0.45 * grit_(mat2(0.36, -0.93, 0.93, 0.36) * q * 131.0);
      c *= 1.0 + close * (0.7 * smoothstep(0.64, 0.84, stone) - 0.4 * smoothstep(0.38, 0.2, stone));
    }
    // 古びた所にだけ入る、細いひび
    if (depth < 90.0) {
      // 等高線のような丸い輪にならないように、細かく折れ曲がらせ、所々の古びた帯にだけ、細く入れる
      vec2 jag = vec2(noise(place * 7.0), noise(place * 7.0 + 19.0)) - 0.5, bend = place * 0.55 + (vec2(noise(place * 2.3), noise(place * 2.3 + 19.0)) - 0.5) * 0.5 + jag * 0.16;
      float wide = 0.0025 + 0.0005 * depth, crack = min(abs(noise(bend) - 0.5), abs(noise(bend * 1.9 + 31.0) - 0.5) * 1.6);
      c *= 1.0 - 0.42 * smoothstep(wide, 0.0, crack) * smoothstep(0.64, 0.84, noise(place * 0.09 + 5.0)) * smoothstep(60.0, 20.0, depth);
    }
    return vec3(0.079, 0.081, 0.084) * c * (0.6 + 0.76 * broad);
  }
  /** コンクリートの細かい粒・気孔・骨材。近くだけ、大きさの違う3つの粒を重ねる。 */
  float fleck_(vec2 place, float depth) {
    float near = smoothstep(45.0, 5.0, depth);
    if (near <= 0.0) return 1.0;
    vec2 q = fold(place);
    float s = 0.45 * grit_(q * 41.0) + 0.35 * grit_(mat2(0.82, 0.57, -0.57, 0.82) * q * 97.0) + 0.2 * grit_(mat2(0.36, -0.93, 0.93, 0.36) * q * 223.0);
    return 1.0 + near * ((s - 0.5) * 0.7 - 0.22 * smoothstep(0.2, 0.05, s)); // 暗い気孔
  }
  /** 敷地。look は tone の値で、ざらつき a から、写真を選ぶ。 */
  vec3 plot(vec4 look, vec2 place, float depth) {
    float skin = look.a < 0.4 ? ${SKIN.slab}.0 : look.a < 0.6 ? ${SKIN.asphalt}.0 : look.a < 0.9 ? ${SKIN.earth}.0 : ${SKIN.gravel}.0;
    vec3 c = mix(vec3(1.0), blend_(place, skin, 0.9), (look.a < 0.4 ? 0.95 : 0.8) * mix(0.15, 1.0, smoothstep(240.0, 50.0, depth))); // 遠くでは、写真の繰り返しを見せない
    return look.rgb * c * (0.66 + 0.68 * stains(place)) * (look.a < 0.6 ? fleck_(place, depth) : 1.0);
  }
  vec3 turf(vec2 place) { return meadow(place) * mix(vec3(1.0), blend_(place, ${SKIN.turf}.0, 1.1), 0.8); }`;
export const ROUGH = "normal = normalize(normal + normalMatrix * vec3(tilt_.x, 0.0, tilt_.y)); roughnessFactor = clamp(roughnessFactor * coarse_ / 0.75, 0.2, 1.0);";
export { PHOTOS };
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
/** 頂点の座標を渡し（foot があれば、高さはその足元の地面から測る）、色を決める GLSL (paint) と、面の向きを変える GLSL (bump)、間接光を弱める GLSL (shade) を差し込む。 */
export function detail(material, name, { head = "", vertex = "", tail = "", pars = "", paint = "", shade = "", bump = "", uniforms = {} }) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nattribute float foot;\nvarying vec3 local, facing_;${head}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nlocal = position - vec3(0.0, foot, 0.0); facing_ = normal;${vertex}`)
      .replace("#include <project_vertex>", `#include <project_vertex>\n${tail}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 local, facing_;${NOISE}${pars}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n{${paint}\n}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n{${bump}\n}`)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>\n{${shade}\n}`);
  };
  material.customProgramCacheKey = () => name;
  return material;
}

/** 地面に重ねて描く面を、見た目の位置を変えずに、奥行きだけ手前へずらす。地面の三角形との、わずかな高さの違いで欠けないようにする。 */
export const OVERLAY = `
#ifndef DECK // 橋の床は、地面に重ねないので、手前へ寄せない
  float before_ = mvPosition.z * 0.96;
  gl_Position.z = (projectionMatrix[2][2] * before_ + projectionMatrix[3][2]) / 0.96;
#endif
`;

/** 壁の面に沿った座標と、窓に映る街。 */
export const RUNS = `
  /** 固まって付く雨だれ。x は横、down は上端からの距離 (m)。 */
  float runs_(float x, float down, float seed) {
    float where = smoothstep(0.48, 0.75, noise(vec2(x * 0.5 + seed * 17.0, seed * 5.0)));
    float thin = smoothstep(0.35, 0.9, noise(vec2(x * 9.0, down * 0.12 + seed * 31.0))) * 0.7 + 0.3 * noise(vec2(x * 23.0, down * 0.3));
    return where * thin * exp(-down * mix(0.35, 1.6, noise(vec2(x * 1.3, seed * 9.0))));
  }`;
const FACE = `${PHOTO}${RUNS}
  uniform mat3 normalMatrix;
  /** 面に沿った横の向き。窓の絵の u が増える向きと同じ。 */
  vec3 aside_() { return length(facing_.xz) > 1e-3 ? normalize(vec3(facing_.z, 0.0, -facing_.x)) : vec3(1.0, 0.0, 0.0); }`;

/** ガラスへの映り込み。空だけの環境光に、向かいの街並みの暗さを重ねる。townView は bake.js。 */
export const MIRROR = `
  #ifdef USE_CSM
    vec3 back_ = mat3(townView) * reflect(-geometryViewDir, normal);
    float turn_ = atan(back_.x, back_.z) * 9.0 + local.x * 0.05 + local.z * 0.05, slot_ = floor(turn_);
    float roof_ = 0.03 + 0.26 * hash(vec2(slot_, 3.0)) * smoothstep(40.0, 4.0, local.y);
    float town_ = smoothstep(roof_ + 0.015, roof_ - 0.015, back_.y);
    float lit_ = 0.25 + 0.55 * hash(vec2(slot_, 17.0));
    lit_ *= 1.0 - 0.45 * step(0.45, fract(back_.y * 34.0)) * step(0.3, fract(turn_ * 4.0)); // 向かいの建物の窓
    reflectedLight.indirectSpecular *= mix(1.0, 5.4 * mix(0.85, lit_ * 0.8, town_), glassy_);
  #endif
`;

/** 窓の奥に見える部屋。at は部屋の中の場所 (0〜1)、ray は、面に沿った向きで表した視線。 */
export const ROOM = `
  vec3 room_(vec2 at, vec3 ray, float seed) {
    vec3 deep = vec3(3.2, 2.7, 3.6), from = vec3(at * deep.xy, 0.0);
    vec3 far = (step(0.0, ray) * deep - from) / (ray + sign(ray) * 1e-4);
    float t = min(far.z, min(far.x, far.y));
    vec3 hit = from + ray * t;
    vec3 paint = t == far.y ? (ray.y > 0.0 ? vec3(0.42, 0.41, 0.38) : vec3(0.16, 0.11, 0.07)) : vec3(0.36, 0.33, 0.29);
    if (t == far.z) paint = mix(paint, vec3(0.15, 0.1, 0.07), step(0.5, hash(floor(vec2(hit.x * 1.4, seed * 40.0)))) * step(hit.y, 1.0 + 0.8 * seed));
    return paint * exp(-hit.z * 0.7) * 0.22; // 日の光は、窓枠とガラスに遮られて弱い
  }`;
export const SUNNY = `vec3(${SUN_AT.map((v) => v.toFixed(4)).join(", ")})`;

/**
 * 壁を塗る GLSL。先に、uv（絵の座標）・at（面に沿った m）・scale（uv 1 つ分の m）・n と t（面の向きと横の向き）・
 * cells（縦横に並べた絵の数）・hole と cave（奥まった箱。facades.js の CAVES）・tint（建物の色）・skin（写真の番号）・house（建物ごとの乱数）を用意しておく。
 */
export const FACADE = `
  float distance_ = vViewPosition.z, close_ = smoothstep(130.0, 60.0, distance_), mid_ = smoothstep(420.0, 220.0, distance_);
  vec2 low = floor(uv * cells) / cells, high = low + 1.0 / cells;
  if (cells.x < 1.5) { low = vec2(-1e5); high = vec2(1e5); }
  else { low += 0.002; high -= 0.002; }
  vec3 ray = normalize(normalize(-vViewPosition) * normalMatrix); // 視点から見た向きを、街の向きへ戻す
  float into = max(0.14, -dot(ray, n));
  float fence = 1.0 - colorAt_(uv).a; // 手前の手すり
  float reach = cave.x > 0.0 ? 0.16 : 0.42, hit = 1.0;
  vec2 slope = vec2(dot(ray, t), ray.y) / scale / into * close_;
  if (close_ > 0.0) uv = carve_(uv, slope, reach, low, high, hit);
  else if (cave.x > 0.0) hit = step(depthAt_(uv), reach);
  bool inner = cave.x > 0.0 && hit < 0.5, flat_ = cave.x > 0.0 && !inner && cells.x < 1.5; // flat_ は、ベランダの仕切りや手すり壁の前面。奥との境で影を求めると、縁に点線が出る
  if (inner) uv = enter_(uv, slope, reach, cells, hole, cave);
  vec4 info = infoAt_(uv);
  float deep = (1.0 - info.r) * 1.2, glass = 1.0 - info.g;
  vec3 coat = colorAt_(uv).rgb;
  nook_ = mix(1.0, info.a, 0.85);
  if (inner) {
    deep = into_;
    nook_ = mix(1.0, side_ == 3 ? 0.42 : 0.52, smoothstep(0.0, 1.1, into_));
    if (side_ > 0) { info.b = side_ == 3 ? 1.0 : 0.0; glass = 0.0; coat = side_ == 1 ? vec3(0.62, 0.65, 0.61) : side_ == 2 ? vec3(0.36, 0.36, 0.34) : vec3(0.68, 0.68, 0.64); }
  }
  vec3 toSun = ${SUNNY};
  float ahead = dot(toSun, n);
  if (inner) sunny_ = ahead > 0.0 ? mix(1.0, inlit_(uv, vec2(dot(toSun, t), toSun.y) / scale / max(ahead, 0.1), cells, hole), mid_) : 0.0;
  else if (mid_ > 0.0 && ahead > 0.0 && !flat_) sunny_ = mix(1.0, sunlit_(uv, deep, vec2(dot(toSun, t), toSun.y) / scale / max(ahead, 0.1), low, high), mid_);

  // 窓ごとに、カーテンやブラインド、部屋の暗さが違う
  vec2 room = floor(uv), inside = fract(uv * cells);
  float luck = hash(room + house * 57.0), other = hash(room * 1.7 + 11.3 + house);
  float drawn = step(0.45, luck) * step(1.0 - other * 1.2, max(inside.y, abs(inside.x - 0.5) * 1.5));
  vec3 cloth = mix(vec3(0.27, 0.265, 0.25), vec3(0.36, 0.38, 0.39), other) * (0.9 + 0.1 * sin(at.x * 38.0 + 16.0 * noise(vec2(at.x * 1.3, luck * 9.0))) * close_);
  vec3 dark = coat * (0.16 + 0.4 * other);
  if (close_ > 0.0 && glass > 0.0) dark = mix(dark, room_(inside, vec3(dot(ray, t), ray.y, into), luck), close_);
  vec3 pane = mix(dark, cloth * 0.7, drawn * 0.85);

  // 壁の写真と、窓の下や上端から垂れた雨だれ、足元の泥はね、大きなむら
  float walled = info.b * (1.0 - smoothstep(0.35, 0.6, deep) * 0.5);
  vec3 face = coat * mix(vec3(1.0), tint, info.b) * mix(vec3(1.0), shot_(at, skin), 0.12 + 0.75 * walled);
  float above = 0.0;
  for (int i = 1; i <= 3; i++) above += (1.0 - infoAt_(clamp(uv + vec2(0.0, 0.1 * float(i)) / cells, low, high)).g) * (0.55 - 0.12 * float(i));
  float patch_ = noise(at * 0.13 + house * 40.0);
  float dirt = max(above * smoothstep(0.4, 0.9, noise(vec2(at.x * 7.0, at.y * 0.12 + house * 9.0))) * smoothstep(0.3, 0.75, noise(at * vec2(0.45, 0.2) + house * 23.0)), runs_(at.x, fract(at.y / 9.0 + house) * 9.0, house) * 0.5);
  dirt = max(dirt, smoothstep(0.95, 0.0, at.y + 0.5 * noise(vec2(at.x * 1.7, 2.0))) * 0.5);
  face *= mix(0.72, 0.92, patch_) * mix(vec3(1.0), vec3(0.43, 0.39, 0.34), dirt * (0.55 + 0.7 * other));
  glassy_ = glass;
  coarse_ = mix(0.9, mix(0.9, rough_(at, skin), 0.75) * (1.0 - 0.25 * dirt), info.b * (1.0 - glass)); // 汚れた所ほど、つやが落ちる
  tilt_ = mix(slope_(at, skin) * 0.8 * info.b, (vec2(hash(room + 5.1), hash(room + 9.7)) - 0.5) * 0.045 + (vec2(noise(at * 0.9), noise(at * 0.9 + 31.0)) - 0.5) * 0.03, glass); // ガラスは、わずかに傾いて波打つ
  if (inner && side_ > 0) tilt_ = side_ == 2 || (side_ == 4 && turned_ == 0.0) ? vec2(0.0, 30.0) : side_ == 3 ? vec2(0.0, -30.0) : vec2(30.0 * turned_, 0.0); // 床・天井・仕切りの向き
  else if (close_ > 0.0 && !flat_) { // 絵の段差の、面取りした縁
    vec2 e = 1.5 / 512.0 / cells, wide = 2.0 * e * scale;
    vec2 edge = vec2(infoAt_(clamp(uv + vec2(e.x, 0.0), low, high)).r - infoAt_(clamp(uv - vec2(e.x, 0.0), low, high)).r, infoAt_(clamp(uv + vec2(0.0, e.y), low, high)).r - infoAt_(clamp(uv - vec2(0.0, e.y), low, high)).r) * 1.2 / wide;
    tilt_ -= clamp(edge, -0.9, 0.9) * close_;
  }
  diffuseColor.rgb = mix(mix(face, pane, glass), house < 0.6 ? vec3(0.06, 0.065, 0.07) : vec3(0.36, 0.38, 0.38), fence);
  sunny_ = mix(sunny_, 1.0, fence);
  nook_ = mix(nook_, 1.0, fence);
  glassy_ *= 1.0 - fence;`;
/** 面の傾きを、町の向きから画面の向きへ移す。縮めて描く物でも、傾きの大きさは変えない。 */
export const LEAN = "vec3 lean_(vec3 v) { return length(v) * normalize(normalMatrix * v + 1e-9); }";

/** 壁に貼る写真。建物ごとに、2つのうちどちらかになる。 */
const COATS = { house: ["siding", "stucco"], houseSide: ["siding", "stucco"], shed: ["tin", "siding"], front: ["stucco", "tile"], office: ["tile", "concrete"], frame: ["concrete", "tile"], slit: ["tile", "stucco"], ...Object.fromEntries(["apartment", "rail", "screen", "gallery", "gable"].map((name) => [name, ["tile", "stucco"]])) };

/** 絵の番号ごとの、奥まった箱。どの壁も同じシェーダーを使うので、数を 16 にそろえる。 */
const boxes = (caves) => { const { hole, cave } = holes(Array.from({ length: 16 }, (_, i) => caves[i])); return { holes_: { value: hole }, caves_: { value: cave } }; };
/** 壁。map は1部屋分の絵、info は奥行きなど（facades.js）。name は壁の種類、cells は絵を縦横に並べた数、caves は奥まった箱の一覧。 */
export const wall = (map, info, name, cells = 1, caves = [CAVES[name]]) => detail(new THREE.MeshStandardMaterial({ map, roughnessMap: info, vertexColors: true, roughness: 0.92 }), "wall", {
  uniforms: { ...PHOTOS, coat_: { value: map }, info_: { value: info }, cells_: { value: cells }, ...boxes(caves), coats_: { value: new THREE.Vector2(...(COATS[name] ?? ["concrete", "stucco"]).map((skin) => SKIN[skin])) } },
  pars: `${FACE}
    uniform sampler2D coat_, info_;${CARVE("coat_", "info_", "uv")}${ROOM}${LEAN}
    uniform vec2 coats_;
    uniform vec4 holes_[16];
    uniform vec3 caves_[16];
    uniform float cells_;`,
  paint: `
    vec3 n = normalize(facing_), t = aside_(), tint = vColor.rgb;
    vec2 uv = vMapUv, at = vec2(dot(local.xz, t.xz), local.y), cells = vec2(cells_);
    gx_ = dFdx(uv);
    gy_ = dFdy(uv);
    vec2 scale = clamp(vec2(length(vec2(dFdx(at.x), dFdy(at.x))), length(vec2(dFdx(at.y), dFdy(at.y)))) / max(vec2(length(vec2(gx_.x, gy_.x)), length(vec2(gx_.y, gy_.y))), 1e-7), 0.5, 60.0); // 絵1枚分の長さ (m)
    float house = hash(floor(tint.rg * 91.0) + 3.7), skin = house < 0.5 ? coats_.x : coats_.y;
    ivec2 which = ivec2(fract(uv) * cells); // 1階の絵は、上の段から順に並ぶ
    int cell = cells_ < 1.5 ? 0 : (3 - which.y) * 4 + which.x;
    vec4 hole = holes_[cell];
    vec3 cave = caves_[cell];
    ${FACADE}`,
  bump: "normal = normalize(normal + lean_(aside_() * tilt_.x + vec3(0.0, tilt_.y, 0.0))); roughnessFactor = mix(coarse_, 0.06, glassy_);",
  shade: `${MIRROR}${RECESS}`,
});
/** 屋根・コンクリートなど、絵の無い面。傾いた屋根は瓦、上を向いた面は床や屋上、立った面はコンクリートの壁になる。 */
export const plain = () => detail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93 }), "plain", {
  uniforms: PHOTOS,
  pars: `${FACE}
    vec3 along_ = vec3(1.0, 0.0, 0.0), rise_ = vec3(0.0, 1.0, 0.0);`,
  paint: `
    vec3 n = normalize(facing_), tint = diffuseColor.rgb;
    along_ = aside_();
    rise_ = cross(n, along_);
    if (rise_.y < 0.0) rise_ = -rise_;
    if (abs(n.y) > 0.97) { along_ = vec3(1.0, 0.0, 0.0); rise_ = vec3(0.0, 0.0, 1.0); }
    vec2 at = vec2(dot(local, along_), dot(local, rise_));
    float leafy = step(max(tint.r, tint.b) * 1.05, tint.g), sloped = step(0.45, n.y) * step(n.y, 0.97) * step(2.0, local.y) * (1.0 - leafy);
    float skin = sloped > 0.5 ? ${SKIN.shingle}.0 : abs(n.y) > 0.97 ? ${SKIN.slab}.0 : ${SKIN.concrete}.0;
    float broad = noise(local.xz * 0.21 + local.y * 0.13), wide = noise(local.xz * 0.047 + 7.0);
    vec3 shot = shot_(at, skin);
    if (skin == ${SKIN.slab}.0) shot *= mix(vec3(1.0), shot_(at.yx * 0.27, ${SKIN.rough}.0), 0.5);
    tint *= mix(vec3(1.0), shot, mix(0.8, 0.3, leafy)) * (0.78 + 0.22 * broad + 0.16 * wide);
    // 屋上にたまる水の跡と、立った面の雨だれ
    float pond = noise(local.xz * 0.33 + 3.0) * 0.5 + noise(local.xz * 1.1) * 0.27 + noise(local.xz * 3.7) * 0.15 + noise(local.xz * 11.0) * 0.08;
    pond = smoothstep(0.5, 0.78, pond) * step(0.97, n.y) * 0.36;
    float run = (1.0 - abs(n.y)) * (1.0 - leafy) * runs_(at.x, fract(local.y / 6.0) * 6.0, 0.37) * 0.45;
    float foot = (1.0 - abs(n.y)) * smoothstep(0.7, 0.0, local.y) * 0.3;
    diffuseColor.rgb = tint * mix(vec3(1.0), vec3(0.46, 0.42, 0.37), max(pond, max(run, foot)));
    tilt_ = slope_(at, skin) * mix(0.8, 0.0, leafy);
    coarse_ = mix(0.93, rough_(at, skin), 0.75 * (1.0 - leafy));`,
  bump: "normal = normalize(normal + normalMatrix * (along_ * tilt_.x + rise_ * tilt_.y)); roughnessFactor = clamp(coarse_, 0.2, 1.0);",
});
/**
 * 店構えや舗装の資材。uv は面に沿った m。写真 (skin) の粒と凹凸に、目地 joint [横, 縦, 目地の幅 (m), 1段ごとのずれ] を重ねる。
 * strength は写真の濃さ、relief は凹凸、grout は目地の暗さ、vary は1枚ごとの色の違い、dirt は雨だれと足元の汚れ、metal は金属か、hair はヘアラインの強さ。
 */
export const clad = ({ skin = "concrete", strength = 0, relief = 0, joint = [0, 0, 0, 0], grout = 0.45, vary = 0, dirt = 0, metal = 0, rough = 0.6, hair = 0 }) => detail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal }), "clad", {
  uniforms: { ...PHOTOS, skin_: { value: SKIN[skin] }, joint_: { value: new THREE.Vector4(...joint) }, look_: { value: new THREE.Vector4(strength, relief, grout, vary) }, wear_: { value: new THREE.Vector3(dirt, metal, hair) } },
  head: "varying vec2 metre_;",
  vertex: "metre_ = uv;",
  pars: `${FACE}
    varying vec2 metre_;
    uniform float skin_;
    uniform vec4 joint_, look_;
    uniform vec3 wear_;
    float line_ = 0.0, hair_ = 0.5;`,
  paint: `
    vec2 at = metre_, wide = fwidth(at) + 1e-5;
    float close = smoothstep(60.0, 15.0, vViewPosition.z);
    diffuseColor.rgb *= mix(vec3(1.0), shot_(at, skin_), look_.x);
    coarse_ = mix(0.75, rough_(at, skin_), look_.x);
    tilt_ = slope_(at, skin_) * look_.y;
    if (joint_.x > 0.0) {
      float row = floor(at.y / joint_.y);
      vec2 q = vec2(at.x / joint_.x + mod(row, 2.0) * joint_.w, at.y / joint_.y), f = fract(q), edge = min(f, 1.0 - f) * joint_.xy;
      vec2 blur = max(wide, vec2(0.0008)), c = clamp((min(edge + blur * 0.5, vec2(joint_.z * 0.5)) - max(edge - blur * 0.5, vec2(-joint_.z * 0.5))) / blur, 0.0, 1.0); // 1画素に目地が入る割合
      c = mix(c, vec2(joint_.z) / joint_.xy, smoothstep(0.18, 0.4, wide / joint_.xy)); // 遠くでは、目地の割合だけ暗くして、ちらつかせない
      line_ = max(c.x, c.y);
      float luck = hash(floor(q) + 3.1);
      diffuseColor.rgb *= 1.0 + look_.w * (luck - 0.5) * 2.0 * smoothstep(0.4, 0.15, max(wide.x / joint_.x, wide.y / joint_.y));
      diffuseColor.rgb *= mix(1.0, look_.z, line_);
      vec2 bevel = smoothstep(joint_.z * 0.5 + 0.005, joint_.z * 0.5, edge) * (1.0 - line_) * smoothstep(0.012, 0.004, max(wide.x, wide.y));
      tilt_ += sign(f - 0.5) * bevel * 0.5 + (vec2(luck, hash(floor(q) + 9.7)) - 0.5) * 0.02; // 面取りした縁と、1枚ごとのわずかな傾き
    }
    hair_ = mix(0.5, noise(vec2(at.x * 1.3, at.y * 260.0)), wear_.z * close);
    tilt_ += vec2(0.0, (hair_ - 0.5) * 0.05) + (vec2(noise(at * 0.8), noise(at * 0.8 + 31.0)) - 0.5) * 0.05 * wear_.y;
    float stand = 1.0 - abs(normalize(facing_).y);
    float grime = max(runs_(at.x, fract(local.y / 6.0) * 6.0, 0.61) * 0.6, smoothstep(0.5, 0.0, local.y + 0.25 * noise(vec2(at.x * 1.7, 2.0)))) * stand;
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.55, 0.5, 0.44), grime * wear_.x) * (1.0 + wear_.x * 0.3 * (noise(local.xz * 0.6 + local.y * 0.4) - 0.5));`,
  bump: `
    vec3 n_ = normalize(facing_), along = aside_(), rise = cross(n_, along);
    normal = normalize(normal + normalMatrix * (along * tilt_.x + rise * tilt_.y));
    roughnessFactor = clamp(mix(roughnessFactor * coarse_ / 0.75 + (hair_ - 0.5) * 0.16, 0.95, line_), 0.05, 1.0);
    metalnessFactor *= 1.0 - line_;`,
  shade: "reflectedLight.indirectSpecular *= 1.0 + wear_.y;",
});
/** 店や家の窓ガラス。奥の部屋とカーテンが、見る向きに合わせてずれて見え、空と向かいの街が映る。uv は m。 */
export const glaze = () => detail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.05 }), "glaze", {
  uniforms: PHOTOS,
  head: "varying vec2 metre_;",
  vertex: "metre_ = uv;",
  pars: `${FACE}${ROOM}
    varying vec2 metre_;
    float glassy_ = 1.0;`,
  paint: `
    vec3 n = normalize(facing_), t = aside_(), ray = normalize(normalize(-vViewPosition) * normalMatrix);
    vec2 q = metre_ / vec2(3.2, 2.7), inside = fract(q), room = floor(q);
    float luck = hash(room + floor(dot(n.xz, vec2(57.0, 91.0)) * 8.0)), other = hash(room * 1.7 + 11.3);
    vec3 dark = room_(inside, vec3(dot(ray, t), ray.y, max(0.14, -dot(ray, n))), luck) * 1.5 + 0.004;
    vec3 cloth = vec3(0.3, 0.3, 0.285) * (0.86 + 0.14 * sin(metre_.x * 46.0 + 9.0 * noise(vec2(metre_.x * 1.3, luck * 9.0))));
    diffuseColor.rgb = mix(dark, cloth * 0.6, step(0.62, luck) * 0.85);
    tilt_ = (vec2(hash(room + 5.1), hash(room + 9.7)) - 0.5) * 0.03 + (vec2(noise(metre_ * 0.9), noise(metre_ * 0.9 + 31.0)) - 0.5) * 0.03;`,
  bump: "normal = normalize(normal + normalMatrix * (aside_() * tilt_.x + vec3(0.0, tilt_.y, 0.0)));",
  shade: MIRROR,
});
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
