// Blender で焼いた明るさ。街は scripts/bake_town.py、車両は scripts/bake_train.py で作る。
// 街は、空の見える割合・照り返し・日なたを、2 m 間隔の点と高さごとの値で持ち、面のある場所と向きに合わせて読む。
import * as THREE from "three";

const TILE = 512, PIXELS = 256, SLOTS = 8; // 1区画の大きさ (m) と画素、縦横に持っておく区画の数
const WINDOW = TILE * SLOTS, SIZE = PIXELS * SLOTS;
const NEAR = 700; // 走り出す前に、必ず読んでおく範囲 (m)
const MOST = 4; // 同時に読む数
const GROUND = -0.6;
const FAR = -1000; // 焼いていない区画の床の高さ。どこも高い所とみなし、空がすべて見えることにする
const SUNLIGHT = "vec3(1.0, 0.93, 0.83) * 5.2"; // light.js の太陽の色と強さ

const uniforms = { townView: { value: new THREE.Matrix4() }, townCenter: { value: new THREE.Vector2() } };

THREE.ShaderChunk.aomap_pars_fragment += `
  #ifdef USE_CSM
    uniform sampler2D townSky, townGlow, townBase;
    uniform mat4 townView;
    uniform vec2 townCenter;
  #endif`;
// INDOOR は、車内灯が照らす車内の材質
THREE.ShaderChunk.aomap_fragment += `
  #if defined(USE_CSM) && !defined(INDOOR)
  {
    vec3 spot_ = (townView * vec4(-vViewPosition, 1.0)).xyz, face_ = normalize(mat3(townView) * normal);
    vec2 uv_ = (spot_.xz + face_.xz * 2.4) / ${WINDOW.toFixed(1)}; // 壁は、すぐ外側の点を読む
    float known_ = 1.0 - smoothstep(1450.0, 1750.0, distance(spot_.xz, townCenter));
    vec4 open_ = texture2D(townSky, uv_), glow_ = texture2D(townGlow, uv_);
    float high_ = spot_.y - texture2D(townBase, uv_).r;
    float seen_ = mix(mix(mix(open_.r, open_.g, clamp((high_ - 1.9) / 5.1, 0.0, 1.0)), open_.b, clamp((high_ - 7.0) / 11.0, 0.0, 1.0)), 1.0, clamp((high_ - 18.0) / 30.0, 0.0, 1.0));
    float roof_ = smoothstep(0.5, 0.8, face_.y) * smoothstep(2.4, 3.4, high_); // 屋根や屋上
    seen_ = mix(seen_, open_.a, roof_) * mix(1.0, 0.45, smoothstep(-1.5, -3.0, high_)); // 高架の下は暗い
    glow_.rg *= glow_.rg;
    float bounce_ = mix(glow_.g, glow_.r, 0.5 + 0.5 * face_.y) * (1.0 - roof_) * mix(1.0, 0.4, smoothstep(10.0, 50.0, high_));
    float lit_ = mix(mix(glow_.b, 1.0, smoothstep(2.0, 5.0, high_)), glow_.a, roof_);
    seen_ = mix(1.0, sqrt(seen_ * seen_ + 0.12) / 1.058, known_); // 屋根に覆われた駅や高架の下にも、照明の分の明るさを残す
    reflectedLight.indirectDiffuse *= seen_;
    reflectedLight.indirectDiffuse += material.diffuseColor * RECIPROCAL_PI * ${SUNLIGHT} * bounce_ * known_;
    reflectedLight.indirectSpecular *= mix(0.12, 1.0, seen_);
    // 影の計算が届かない遠くでは、焼いた影を使う
    float beyond_ = smoothstep(560.0, 740.0, vViewPosition.z) * known_;
    reflectedLight.directDiffuse *= mix(1.0, lit_, beyond_);
    reflectedLight.directSpecular *= mix(1.0, lit_, beyond_);
  }
  #endif`;

/** 灰色の絵を読み、1画素1バイトの並びにする。 */
async function pixels(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const image = await createImageBitmap(await response.blob(), { colorSpaceConversion: "none" }), canvas = document.createElement("canvas");
  Object.assign(canvas, { width: image.width, height: image.height });
  const g = canvas.getContext("2d", { willReadFrequently: true });
  g.drawImage(image, 0, 0);
  image.close();
  return g.getImageData(0, 0, canvas.width, canvas.height).data;
}

export class TownLight {
  constructor(renderer, terrain) {
    Object.assign(this, { renderer, terrain, tiles: new Set(), slots: new Array(SLOTS * SLOTS).fill(null), busy: 0, inverse: new THREE.Matrix4() });
    const make = (format, type, list) => {
      const map = new THREE.DataTexture(list, SIZE, SIZE, format, type);
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.minFilter = map.magFilter = THREE.LinearFilter;
      map.needsUpdate = true;
      renderer.initTexture(map);
      map.image.data = null; // GPU へ送ったら、手元には残さない
      return map;
    };
    const bright = () => new Uint8Array(SIZE * SIZE * 4).fill(255);
    const glow = bright();
    for (let i = 0; i < glow.length; i += 4) glow[i] = glow[i + 1] = 0;
    this.maps = [make(THREE.RGBAFormat, THREE.UnsignedByteType, bright()), make(THREE.RGBAFormat, THREE.UnsignedByteType, glow), make(THREE.RedFormat, THREE.HalfFloatType, new Uint16Array(SIZE * SIZE).fill(THREE.DataUtils.toHalfFloat(FAR)))];
    this.uniforms = Object.assign(uniforms, { townSky: { value: this.maps[0] }, townGlow: { value: this.maps[1] }, townBase: { value: this.maps[2] } });
    this.at = new THREE.Vector2();
    this.list = fetch(new URL("light/tiles.json?v=2", import.meta.url)).then((r) => { if (!r.ok) throw new Error(`tiles.json: ${r.status}`); return r.json(); })
      .then((names) => { this.tiles = new Set(names); }).catch((error) => { console.error(error); }); // 読めなければ、焼いた明るさなしで描く
    const count = PIXELS * PIXELS;
    this.blank = [new Uint8Array(count * 4).fill(255), new Uint8Array(count * 4).map((_, i) => (i % 4 < 2 ? 0 : 255)), new Uint16Array(count).fill(THREE.DataUtils.toHalfFloat(FAR))];
  }

  /** 区画の値を、GPU の絵の決まった場所へ書く。場所は、区画の番号を SLOTS で割った余りで決まる。 */
  #write(a, c, lists) {
    const to = new THREE.Vector2(THREE.MathUtils.euclideanModulo(a, SLOTS) * PIXELS, THREE.MathUtils.euclideanModulo(c, SLOTS) * PIXELS);
    lists.forEach((list, i) => {
      const map = this.maps[i], part = new THREE.DataTexture(list, PIXELS, PIXELS, map.format, map.type);
      part.needsUpdate = true;
      this.renderer.copyTextureToTexture(part, map, null, to);
      part.dispose();
    });
  }

  async #load(a, c, slot) {
    const name = `${a}_${c}`, data = await pixels(new URL(`light/${name}.webp?v=2`, import.meta.url));
    if (this.slots[slot]?.name !== name) return; // 読んでいる間に、遠くへ移った
    const sky = new Uint8Array(PIXELS * PIXELS * 4), glow = new Uint8Array(PIXELS * PIXELS * 4), base = new Uint16Array(PIXELS * PIXELS), step = TILE / PIXELS, WIDE = PIXELS * 3;
    for (let k = 0, n = 0; k < PIXELS; k++) for (let i = 0; i < PIXELS; i++, n++) {
      const at = (q) => data[((Math.floor(q / 3) * PIXELS + k) * WIDE + (q % 3) * PIXELS + i) * 4];
      for (let q = 0; q < 4; q++) { sky[n * 4 + q] = at(q); glow[n * 4 + q] = at(q + 4); }
      base[n] = THREE.DataUtils.toHalfFloat(this.terrain.at(a * TILE + (i + 0.5) * step, c * TILE + (k + 0.5) * step) + GROUND + at(8) / 10);
    }
    this.#write(a, c, [sky, glow, base]);
  }

  /** (x, z) の周りの区画をそろえる。近い順に読む。 */
  #gather(x, z) {
    if (!this.tiles.size) return;
    const ci = Math.round(x / TILE), ck = Math.round(z / TILE), wanted = [];
    for (let a = ci - SLOTS / 2; a < ci + SLOTS / 2; a++) for (let c = ck - SLOTS / 2; c < ck + SLOTS / 2; c++) {
      const slot = THREE.MathUtils.euclideanModulo(c, SLOTS) * SLOTS + THREE.MathUtils.euclideanModulo(a, SLOTS), name = `${a}_${c}`;
      if (this.slots[slot]?.name === name) continue;
      const baked = this.tiles.has(name);
      if (this.slots[slot]?.filled) this.#write(a, c, this.blank); // 前にここにあった、遠くの区画の値を消す
      this.slots[slot] = { name: baked ? null : name, filled: false };
      if (baked) wanted.push([Math.hypot((a + 0.5) * TILE - x, (c + 0.5) * TILE - z), a, c, slot, name]);
    }
    wanted.sort((p, q) => p[0] - q[0]);
    for (const [away, a, c, slot, name] of wanted) {
      if (this.busy >= MOST) break;
      const entry = (this.slots[slot] = { name, filled: true, away });
      this.busy++;
      entry.done = this.#load(a, c, slot).catch((error) => { console.error(error); }).finally(() => { this.busy--; entry.done = null; });
    }
  }

  /** 走り出す前に、(x, z) の近くがそろうまで待つ。通信が遅いときは、先に進む。 */
  async ready({ x, z }, patience = 6000) {
    const start = performance.now();
    await Promise.race([this.list, new Promise((done) => setTimeout(done, patience))]);
    while (performance.now() - start < patience) {
      this.#gather(x, z);
      const rest = this.slots.filter((s) => s?.done && s.away < NEAR);
      if (!rest.length) return;
      await Promise.race([Promise.any(rest.map((s) => s.done)), new Promise((done) => setTimeout(done, 200))]);
    }
  }

  /** 毎フレーム呼ぶ。at は街の描く中心。 */
  update(at, world, camera) {
    this.#gather(at.x, at.z);
    world.updateMatrix();
    uniforms.townCenter.value.set(at.x, at.z);
    uniforms.townView.value.multiplyMatrices(this.inverse.copy(world.matrix).invert(), camera.matrixWorld);
  }
}

// ---------- 車両 ----------
const BODY = new Set(["stainless", "band_yellow", "band_orange", "band_brown", "front_lower", "front_pillar", "underfloor", "equipment", "roof", "bogie", "wheel", "pantograph"]);
const train = { value: null };

/** 車両のどの部分かを、頂点ごとに覚えさせる。spot = 車両の座標での位置と、種類（0 = 運転台つき、1 = 中間車）。 */
export function markCars(model) {
  const done = new Set();
  model.traverse((o) => {
    if (!o.isMesh || done.has(o.geometry)) return;
    done.add(o.geometry);
    const { position } = o.geometry.attributes, spot = new Float32Array(position.count * 4);
    let part = o;
    while (part.parent && !/^Car\d/.test(part.name)) part = part.parent;
    const type = /^Car[16]$/.test(part.name) ? 0 : 1, shift = /_(Bogie|Pantograph)/.test(part.name) ? -7 : 0; // 台車とパンタグラフは、どの車両でも同じ形を使う
    for (let i = 0; i < position.count; i++) spot.set([position.getX(i), position.getY(i), position.getZ(i) + shift, type], i * 4);
    o.geometry.setAttribute("spot", new THREE.BufferAttribute(spot, 4));
  });
}

/** 焼いた陰と汚れを重ねる材質なら true。 */
export const wears = (material) => BODY.has(material.name);
/** 材質に、焼いた陰と汚れを重ねる。more は、さらに差し込む GLSL（light.js のステンレス）。 */
export function wear(material, more = { vertex: "", begin: "", pars: "", rough: "", normal: "", shade: "" }) {
  if (!train.value) {
    train.value = new THREE.TextureLoader().load(new URL("textures/train.jpg?v=1", import.meta.url).href);
    train.value.flipY = false;
    train.value.anisotropy = 8;
  }
  const metal = material.name === "stainless";
  material.onBeforeCompile = (shader) => {
    shader.uniforms.train_ = train;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nattribute vec4 spot; varying vec4 vSpot; varying vec3 vFace;${more.vertex}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvSpot = spot; vFace = normal;${more.begin}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform sampler2D train_;
        varying vec4 vSpot; varying vec3 vFace;${more.pars}
        /** 赤 = すき間の明るさ、緑 = 汚れ、青 = 磨きのむら */
        vec3 worn_() {
          vec3 n = normalize(vFace), a = abs(n);
          bool top = n.y > max(a.x, a.z);
          float v = top ? 820.0 + clamp((1.6 - vSpot.x) / 3.2, 0.01, 0.99) * 204.0 : (n.x > 0.0 ? 0.0 : 410.0) + clamp(1.0 - vSpot.y / 4.1, 0.005, 0.995) * 410.0;
          vec2 fine = top ? vec2(1.0 / 20.48, 204.0 / 3.2 / 2048.0) : vec2(1.0 / 20.48);
          vec2 across = top ? vec2(dFdx(vSpot.x), dFdy(vSpot.x)) : vec2(dFdx(vSpot.y), dFdy(vSpot.y));
          vec3 look = textureGrad(train_, vec2(vSpot.z / 20.48 + 0.5, (v + step(0.5, vSpot.w) * 1024.0) / 2048.0), vec2(dFdx(vSpot.z), across.x) * fine, vec2(dFdy(vSpot.z), across.y) * fine).rgb;
          if (n.y < -0.7) return vec3(0.35, 0.6, 0.5); // 裏側
          return mix(look, vec3(0.9, 0.2, 0.5), smoothstep(0.75, 0.95, a.z)); // 前後を向く面は、焼いた絵に写っていない
        }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 look_ = worn_();
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.50, 0.44, 0.38), look_.g * ${metal ? "0.42" : "0.6"});`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n{ roughnessFactor = min(1.0, roughnessFactor + look_.g * 0.3 + (look_.b - 0.5) * 0.12); ${more.rough}}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n{${more.normal}}`)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>\n{${more.shade}
        reflectedLight.indirectDiffuse *= look_.r;
        reflectedLight.indirectSpecular *= look_.r * look_.r;
        reflectedLight.directDiffuse *= mix(0.55, 1.0, look_.r);
        reflectedLight.directSpecular *= look_.r;
      }`);
  };
  material.customProgramCacheKey = () => (metal ? "steel" : "worn");
  return material;
}
