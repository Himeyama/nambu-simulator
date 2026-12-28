// 空・太陽・環境光。空と同じ光を車体やガラスへ映り込ませる。
import * as THREE from "three";
import { CSM } from "three/addons/csm/CSM.js";
import { wear, wears } from "./bake.js?v=57";
import { NOISE, SUN_AT } from "./surface.js?v=57";
import { FINEST, skyPhoto } from "./photos.js?v=57";

export const SUN = new THREE.Vector3(...SUN_AT);
const HAZE = new THREE.Color("#b9cfe0");
const SKYLIGHT = 1.75; // 空の写真の明るさをそろえる、上を向いた面に届く光の量
export const SIGHT = 2300; // 細かく作った街が見える距離 (m)。空高くへ上がると、これより遠くも簡単な形で見える

// 空気の霞み。距離とともになだらかに濃くなり、描画範囲の端で完全に溶け込む
THREE.ShaderChunk.fog_fragment = `
  #ifdef USE_FOG
    float haze_ = max(1.0 - exp(-vFogDepth / (fogFar * mix(1.5, 3.0, smoothstep(2000.0, 9000.0, fogFar)))), smoothstep(fogNear, fogFar, vFogDepth));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, haze_);
  #endif`;

/** 空の写真と、写真の中の太陽の位置。届くまで (photographed = 0) は、計算で描いた空を使う。 */
const picture = {
  photo: { value: null }, photographed: { value: 0 }, gain: { value: new THREE.Vector3(1, 1, 1) },
  spin: { value: 0 }, lift: { value: 0 }, // 写真の太陽を、SUN の方角と高さに重ねる
};
const skyMaterial = (forEnvironment) => new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  depthTest: false,
  fog: false,
  uniforms: {
    sun: { value: SUN },
    haze: { value: HAZE },
    zenith: { value: new THREE.Color("#2a62a6") },
    ground: { value: new THREE.Color("#5b5b5a") },
    environment: { value: forEnvironment ? 1 : 0 },
    drift: { value: 0 },
    ...picture,
  },
  vertexShader: `
    varying vec3 ray;
    void main() {
      ray = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform vec3 sun, haze, zenith, ground;
    uniform float environment, drift, photographed, spin, lift;
    uniform vec3 gain;
    uniform sampler2D photo;
    varying vec3 ray;
    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    float fbm(vec2 p) {
      float v = 0.0, a = 0.5;
      for (int i = 0; i < 6; i++) { v += a * noise(p); p = mat2(1.62, 1.18, -1.18, 1.62) * p + 17.0; a *= 0.5; }
      return v;
    }
    /** 写真の空。地平線のすぐ上は、霞へなめらかにつなぐ。 */
    vec3 shot(vec3 d) {
      float high = asin(clamp(d.y, 0.0, 1.0));
      vec3 c = textureLod(photo, vec2(atan(d.z, d.x) * 0.15915494 + spin, 0.5 - (high + lift * high * (1.5707963 - high)) * 0.31830989), 0.0).rgb;
      c = min(c, vec3(environment > 0.5 ? 6.0 : 24.0)) * gain;
      return mix(c, haze, pow(1.0 - smoothstep(0.0, 0.16, high), 1.5));
    }
    void main() {
      vec3 d = normalize(ray);
      float up = max(d.y, 0.0);
      float facing = max(dot(d, sun), 0.0);
      if (photographed > 0.5) {
        vec3 c = shot(d);
        if (environment > 0.5) {
          c = mix(vec3(dot(c, vec3(0.3, 0.55, 0.15))), c, 0.5); // 日陰が青くなりすぎないようにする
          c = mix(ground * 0.7, c, smoothstep(-0.05, 0.04, d.y));
        }
        gl_FragColor = vec4(c, 1.0);
        return;
      }      vec3 sky = mix(haze, zenith, pow(up, 0.5));
      sky += vec3(1.0, 0.93, 0.84) * (0.2 * pow(facing, 6.0) + 0.5 * pow(facing, 80.0));
      vec2 p = d.xz / (up + 0.14) * 1.1 + vec2(0.0, drift);
      float cover = smoothstep(0.5, 0.8, fbm(p)) * smoothstep(0.02, 0.22, up);
      float lit = clamp(fbm(p) - fbm(p + sun.xz * 0.12) + 0.5, 0.0, 1.0); // 太陽側の縁が明るい
      sky = mix(sky, mix(vec3(0.62, 0.67, 0.74), vec3(1.25, 1.22, 1.18), lit), cover * 0.8);
      sky += vec3(1.0, 0.96, 0.9) * smoothstep(0.9994, 0.9998, facing) * 12.0 * (1.0 - environment);
      if (environment > 0.5) {
        sky = mix(vec3(dot(sky, vec3(0.3, 0.55, 0.15))), sky, 0.24); // 日陰が青くなりすぎないようにする
        sky = mix(ground * 0.7, sky, smoothstep(-0.05, 0.04, d.y));
      }
      gl_FragColor = vec4(sky, 1.0);
    }`,
});

/** baked は、街の焼いた明るさ (bake.js) の uniforms。 */
export function setupLight(renderer, scene, camera, baked) {
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), skyMaterial(false));
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  scene.add(sky);
  scene.fog = new THREE.Fog(HAZE, SIGHT * 0.72, SIGHT * 0.98);

  const surroundings = new THREE.Scene();
  surroundings.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 24), skyMaterial(true)));
  const shine = new THREE.PMREMGenerator(renderer);
  let glow = shine.fromScene(surroundings, 0, 1, 100);
  scene.environment = glow.texture;
  // 晴れた日の屋外は、日なたが日陰の何倍も明るい。空の光を抑えて太陽を強くする
  scene.environmentIntensity = 0.55;

  // 近くは細かく、遠くは粗く、4段に分けて影を計算する
  const csm = new CSM({
    camera, parent: scene, cascades: 4, maxFar: 750, mode: "custom", shadowMapSize: 2048, shadowBias: -0.00012,
    lightDirection: SUN.clone().negate(), lightIntensity: 5.2, lightMargin: 260, lightFar: 1800,
    customSplitsCallback: (count, near, far, breaks) => breaks.push(28 / far, 95 / far, 280 / far, 1),
  });
  csm.lights.forEach((light, i) => {
    light.color.set("#fff0df");
    light.shadow.normalBias = [0.03, 0.08, 0.2, 0.5][i];
  });
  csm.fade = true;
  const far = csm.lights[3].shadow; // いちばん遠い影は、2フレームに1回だけ計算し直す
  far.autoUpdate = false;
  let odd = false, reach = SIGHT, near = camera.near;

  /** 空を写真に差し替える。first なら、写真に合わせて環境光と霞の色も作り直す。 */
  const hang = async (detail, first) => {
    const { map, sunU, sunUp, irradiance, horizon } = await skyPhoto(detail), old = picture.photo.value;
    renderer.initTexture(map);
    picture.photo.value = map;
    old?.dispose();
    if (!first) return;
    const gain = SKYLIGHT / (irradiance[0] * 0.21 + irradiance[1] * 0.72 + irradiance[2] * 0.07), high = Math.asin(SUN.y);
    picture.gain.value.setScalar(gain);
    picture.spin.value = sunU - Math.atan2(SUN.z, SUN.x) / (2 * Math.PI);
    picture.lift.value = (sunUp - high) / (high * (Math.PI / 2 - high));
    HAZE.setRGB(...horizon.map((v) => v * gain * 0.92));
    scene.fog.color.copy(HAZE);
    picture.photographed.value = 1;
    const before = glow;
    glow = shine.fromScene(surroundings, 0, 1, 100);
    scene.environment = glow.texture;
    for (const material of glossy) material.envMap = glow.texture;
    before.dispose();
  };
  const ready = hang("1k", true); // まず粗い写真で始め、走り出してから細かい写真に替える
  ready.then(() => hang(FINEST, false)).catch((error) => { console.warn("空の写真を読めませんでした", error); });

  const adopted = new Set();  const up = new THREE.Vector3(0, 1, 0);
  return {
    ready: ready.catch(() => {}), // 空の写真が届いたとき
    /** 影を受ける材質は、使う前に必ずここへ渡す（渡さないと太陽4つ分の明るさになる）。 */
    adopt(...materials) {
      for (const material of materials) {
        if (adopted.has(material) || !material.isMeshStandardMaterial) continue;
        adopted.add(material);
        const own = Object.hasOwn(material, "onBeforeCompile") ? material.onBeforeCompile : null;
        csm.setupMaterial(material);
        const shadows = material.onBeforeCompile;
        material.onBeforeCompile = (shader, r) => { shadows(shader, r); own?.(shader, r); if (baked) Object.assign(shader.uniforms, baked); };
        material.needsUpdate = true;
      }
    },
    /** 見える距離 far と、いちばん手前 close (m) を変える。遠くまで見るときは手前を切り、奥行きの細かさを保つ。 */
    range(far, close) {
      if (Math.abs(far / reach - 1) < 0.01 && Math.abs(close / near - 1) < 0.05 || (far === reach && close === near)) return;
      reach = far;
      near = close;
      Object.assign(scene.fog, { near: far * 0.72, far: far * 0.98 });
      Object.assign(camera, { near: close, far });
      camera.updateProjectionMatrix();
      csm.updateFrustums();
    },
    /** 視野が変わったときに呼ぶ。 */
    resize() { csm.updateFrustums(); },
    /** turn は、画面に対する街の向き。空と太陽も一緒に回す。 */
    update(seconds, turn) {
      camera.updateMatrixWorld();
      csm.lightDirection.copy(SUN).negate().applyAxisAngle(up, turn);
      csm.update();
      far.needsUpdate = odd = !odd;
      sky.position.copy(camera.position);
      sky.rotation.y = turn;
      scene.environmentRotation.y = turn;
      sky.material.uniforms.drift.value = seconds * 0.0015;
    },
  };
}

/** ヘアライン仕上げのステンレスの車体。細い横筋の入った、つや消しに近い金属に、空・街並み・地面をぼんやり映し、板のわずかな歪みで映り込みを揺らす。 */
const STEEL = {
  vertex: "varying vec3 steelPlace, steelNormal, steelUp;",
  begin: "steelPlace = position; steelNormal = normal; steelUp = normalMatrix * vec3(0.0, 1.0, 0.0);",
  pars: `varying vec3 steelPlace, steelNormal, steelUp;${NOISE}`,
  normal: `
    vec3 grain_ = normalize(steelNormal);
    float flank_ = smoothstep(0.55, 0.9, abs(grain_.x)); // 側面だけに筋と歪みと、上は空・下は地面を映すゆるい丸みを付ける
    float close_ = smoothstep(60.0, 6.0, vViewPosition.z);
    float wave_ = noise(steelPlace.zy * vec2(0.9, 1.6)) - 0.5 + 0.5 * (noise(steelPlace.zy * vec2(2.7, 0.7) + 9.0) - 0.5);
    float line_ = noise(vec2(steelPlace.z * 2.0, steelPlace.y * 260.0)) - 0.5;
    normal = normalize(normal + normalize(steelUp) * flank_ * (0.16 * (steelPlace.y - 1.9) + 0.035 * wave_ + 0.016 * line_ * close_));`,
  rough: `
    float hair_ = noise(vec2(steelPlace.z * 1.3, steelPlace.y * 190.0));
    roughnessFactor = clamp(roughnessFactor + (hair_ - 0.5) * 0.1, 0.05, 1.0);`,
  // 空だけの映り込みに、向かいの街並みと地面を足し、日の当たる所はぎらつかせる。向きは画面の座標から街の座標へ戻す
  shade: `
    vec3 bounce_ = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix);
    float turn_ = atan(bounce_.x, bounce_.z) * 7.0 + steelPlace.z * 0.16;
    float roof_ = 0.1 + 0.2 * noise(vec2(floor(turn_ * 1.6), 3.0)) + 0.06 * noise(vec2(turn_ * 3.0, 8.0));
    float town_ = smoothstep(roof_ + 0.16, roof_ - 0.14, bounce_.y) * smoothstep(-0.2, 0.06, bounce_.y);
    float road_ = smoothstep(0.06, -0.26, bounce_.y);
    float front_ = 0.4 + 0.5 * noise(vec2(floor(turn_ * 1.6), 17.0));
    reflectedLight.indirectSpecular *= mix(1.0, front_, town_) * mix(1.0, 0.95, road_) * (1.0 + 0.3 * smoothstep(0.12, 0.4, bounce_.y) * smoothstep(0.95, 0.4, bounce_.y));`,
};

/** 1枚の絵に、ステンレスも帯も窓も入っている材質。金属の所だけ、ほかの車両のステンレスと同じ筋・歪み・映り込みを付ける。0.82 は、ほかの車両に焼いた陰と汚れの平均。 */
function blend(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${STEEL.vertex}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${STEEL.begin}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${STEEL.pars}`)
      .replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>\nfloat metal_ = smoothstep(0.6, 0.9, metalnessFactor);\nif (metal_ > 0.5) {${STEEL.rough}}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\nif (metal_ > 0.5) {${STEEL.normal}}`)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>\nif (metal_ > 0.5) {${STEEL.shade}\nreflectedLight.indirectSpecular *= 0.82; reflectedLight.directSpecular *= 0.82;} else reflectedLight.indirectSpecular *= 0.5; // 帯は、映り込みを弱める`);
  };
  material.customProgramCacheKey = () => "green";
}

const glossy = new Set(); // 自分の envMap を持つ材質
const tuned = new WeakSet(); // 材質は多くの部品で使い回す。2度整えると、adopt で足した影の計算を消してしまう
/** 車両の材質を、空の映り込みに合わせて整える。 */
export function tuneTrain(material, scene) {
  if (tuned.has(material)) return;
  tuned.add(material);
  const film = { roughness: 0.2, envMapIntensity: 0.65 }; // 帯は、少しつやのあるフィルム
  const looks = {
    stainless: { metalness: 0.94, roughness: 0.25, color: "#e8ebec", envMapIntensity: 1.35 },
    green: { envMapIntensity: 1.35 }, // 東海道線のグリーン車。粗さと金属らしさは絵が持つ (greencar.js)
    front_pillar: { metalness: 0.75, roughness: 0.26, envMapIntensity: 0.9 },
    front_lower: { metalness: 0.9, roughness: 0.3, color: "#c6cacc", envMapIntensity: 1 },
    front_panel: { roughness: 0.05, envMapIntensity: 1 },
    band_yellow: film, band_orange: film, band_brown: film,
    window: { roughness: 0.04, metalness: 0.0, envMapIntensity: 1.1 },
    front_glass: { roughness: 0.03, envMapIntensity: 0.9 },
    tread: { roughness: 0.22, envMapIntensity: 0.8 },
    headlight: { emissiveIntensity: 5 },
    taillight_on: { emissiveIntensity: 2.5 },
    display: { emissiveIntensity: 1.6 },
  };
  const { color, ...look } = looks[material.name] ?? {};
  Object.assign(material, look);
  // 材質ごとの映り込みの強さ（envMapIntensity）は、材質が自分の envMap を持つときだけ効く
  if (look.envMapIntensity) {
    Object.assign(material, { envMap: scene.environment, envMapRotation: scene.environmentRotation });
    glossy.add(material);
  }
  if (color) material.color.set(color);
  if (wears(material)) wear(material, material.name === "stainless" ? STEEL : undefined);
  if (material.name === "green") blend(material);
  if (material.name !== "interior") return;
  material.defines = { ...material.defines, INDOOR: "" }; // 外の陰は、車内には重ねない
  material.onBeforeCompile = (shader) => { // 天井の明かりが、車内をいつも照らしている
    shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.28;");
  };
}