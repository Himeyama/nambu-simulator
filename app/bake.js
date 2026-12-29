// Blender で焼いた明るさ。街は scripts/bake_town.py、車両は scripts/bake_train.py で作る。
// 壁の際・建物のすき間・屋上・高架の下の細かい陰影は scripts/bake_near.py で作り、近くだけに重ねる（NearShade）。
// 街は、空の見える割合・照り返し・日なたを、2 m 間隔の点と高さごとの値で持ち、面のある場所と向きに合わせて読む。
import * as THREE from "three";

const TILE = 512, PIXELS = 256, SLOTS = 8; // 1区画の大きさ (m) と画素、縦横に持っておく区画の数
const WINDOW = TILE * SLOTS, SIZE = PIXELS * SLOTS;
const NEAR = 700; // 走り出す前に、必ず読んでおく範囲 (m)
const MOST = 4; // 同時に読む数
const GROUND = -0.6;
const FAR = -1000; // 焼いていない区画の床の高さ。どこも高い所とみなし、空がすべて見えることにする
const FINE = { size: 1024, slots: 4, near: 500, far: 740 }; // 細かい陰影の1区画の画素、縦横に持つ区画の数、薄れ始める距離と消える距離 (m)
const SUNLIGHT = "vec3(1.0, 0.93, 0.83) * 5.2"; // light.js の太陽の色と強さ

const NEAR_VERSION = 2; // near/ を変えたら上げる
const uniforms = { townView: { value: new THREE.Matrix4() }, townCenter: { value: new THREE.Vector2() } };

THREE.ShaderChunk.aomap_pars_fragment += `
  #ifdef USE_CSM
    uniform sampler2D townSky, townGlow, townBase, townNear;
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
    vec2 base_ = texture2D(townBase, uv_).rg; // 床の高さと、床の地面からの高さ
    float high_ = spot_.y - base_.r, above_ = high_ + base_.g; // above_ は、地面からの高さ
    // 細かい陰影。r = 低い所、g = 高い所（屋上と高架の裏も）、b = 高架の下の空、a = 高架の下か
    vec4 near_ = texture2D(townNear, (spot_.xz + face_.xz * 0.6) / ${(TILE * FINE.slots).toFixed(1)});
    float close_ = 1.0 - smoothstep(${FINE.near.toFixed(1)}, ${FINE.far.toFixed(1)}, distance(spot_.xz, townCenter));
    float below_ = max(smoothstep(-0.45, -0.8, high_), step(face_.y, -0.7) * step(high_, 0.8)) * step(3.0, base_.g); // 高架の下
    float under_ = mix(near_.b, 1.0, 0.1 + 0.25 * smoothstep(-0.4, -0.9, face_.y)); // 高架の裏は、地面からの照り返しの分だけ明るい
    float wall_ = mix(min(1.0, near_.r * 1.7) * mix(0.62, 1.0, smoothstep(-0.2, 1.7, above_)), min(1.0, near_.g * 1.7), smoothstep(1.0, 6.0, above_)); // 開けた所の壁を 1 とする
    wall_ = mix(wall_, 1.0, smoothstep(8.0, 18.0, above_) * (1.0 - below_));
    float flat_ = above_ < 2.2 ? near_.r : below_ > 0.5 || base_.g < 3.0 ? near_.g : 1.0;
    float tight_ = mix(1.0, mix(wall_, flat_, smoothstep(0.35, 0.75, abs(face_.y))), close_);
    float seen_ = mix(mix(mix(open_.r, open_.g, clamp((high_ - 1.9) / 5.1, 0.0, 1.0)), open_.b, clamp((high_ - 7.0) / 11.0, 0.0, 1.0)), 1.0, clamp((high_ - 18.0) / 30.0, 0.0, 1.0));
    float roof_ = smoothstep(0.5, 0.8, face_.y) * smoothstep(2.4, 3.4, high_); // 屋根や屋上
    seen_ = mix(seen_, open_.a, roof_) * mix(mix(1.0, 0.45, smoothstep(-1.5, -3.0, high_)), mix(1.0, under_, below_), close_); // 高架の下は暗い
    glow_.rg *= glow_.rg;
    float bounce_ = mix(glow_.g, glow_.r, 0.5 + 0.5 * face_.y) * (1.0 - roof_) * mix(1.0, 0.4, smoothstep(10.0, 50.0, high_)) * mix(1.0, min(1.0, near_.b + 0.12), below_ * close_);
    float lit_ = mix(mix(glow_.b, 1.0, smoothstep(2.0, 5.0, high_)), glow_.a, roof_);
    seen_ = mix(1.0, sqrt(seen_ * seen_ + 0.12) / 1.058, known_); // 屋根に覆われた駅や高架の下にも、照明の分の明るさを残す
    reflectedLight.indirectDiffuse *= seen_;
    reflectedLight.indirectDiffuse += material.diffuseColor * RECIPROCAL_PI * ${SUNLIGHT} * bounce_ * known_;
    reflectedLight.indirectSpecular *= mix(0.12, 1.0, seen_);
    reflectedLight.indirectDiffuse *= tight_;
    reflectedLight.indirectSpecular *= tight_;
    reflectedLight.directDiffuse *= mix(0.72, 1.0, tight_);
    // 影の計算が届かない遠くでは、焼いた影を使う
    float beyond_ = smoothstep(560.0, 740.0, vViewPosition.z) * known_;
    reflectedLight.directDiffuse *= mix(1.0, lit_, beyond_);
    reflectedLight.directSpecular *= mix(1.0, lit_, beyond_);
  }
  #endif`;

/** 細かい陰影。近くの区画だけを、別のスレッドで復号して読む。 */
class NearShade {
  constructor(renderer) {
    const { size, slots } = FINE, wide = size * slots, map = new THREE.DataTexture(new Uint8Array(wide * wide * 4).fill(255), wide, wide);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.minFilter = map.magFilter = THREE.LinearFilter;
    map.needsUpdate = true;
    renderer.initTexture(map);
    map.image.data = null; // GPU へ送ったら、手元には残さない
    Object.assign(this, { renderer, map, tiles: new Set(), slots: new Array(slots * slots).fill(null), busy: false });
    uniforms.townNear = { value: map };
    fetch(new URL(`near/tiles.json?v=${NEAR_VERSION}`, import.meta.url)).then((r) => { if (!r.ok) throw new Error(`near/tiles.json: ${r.status}`); return r.json(); })
      .then((names) => { this.tiles = new Set(names); }).catch((error) => { console.error(error); }); // 読めなければ、細かい陰影なしで描く
    this.worker = new Worker(new URL("near-worker.js?v=64", import.meta.url));
    this.worker.onmessage = ({ data: { id: [name, slot], made, error } }) => {
      this.busy = false;
      if (error) console.error(error);
      else if (this.slots[slot] === name) this.#write(name, made);
    };
    this.worker.onerror = (event) => { console.error(event.message); }; // 復号できなければ、busy のままにして、もう頼まない
  }
  #write(name, list) {
    const { size, slots } = FINE, [a, c] = name.split("_").map(Number), part = new THREE.DataTexture(list, size, size);
    part.needsUpdate = true;
    this.renderer.copyTextureToTexture(part, this.map, null, new THREE.Vector2(THREE.MathUtils.euclideanModulo(a, slots) * size, THREE.MathUtils.euclideanModulo(c, slots) * size));
    part.dispose();
  }
  /** 毎フレーム呼ぶ。(x, z) に近い区画から、1つずつ読む。 */
  update({ x, z }) {
    if (this.busy || !this.tiles.size) return;
    const { size, slots } = FINE, ci = Math.round(x / TILE), ck = Math.round(z / TILE);
    let best = null;
    for (let a = ci - slots / 2; a < ci + slots / 2; a++) for (let c = ck - slots / 2; c < ck + slots / 2; c++) {
      const slot = THREE.MathUtils.euclideanModulo(c, slots) * slots + THREE.MathUtils.euclideanModulo(a, slots), name = `${a}_${c}`, away = Math.hypot((a + 0.5) * TILE - x, (c + 0.5) * TILE - z);
      if (this.slots[slot] !== name && (!best || away < best.away)) best = { name, slot, away };
    }
    if (!best) return;
    const { name, slot } = best, old = this.slots[slot];
    this.slots[slot] = name;
    if (!this.tiles.has(name)) { if (this.tiles.has(old)) this.#write(name, (this.blank ??= new Uint8Array(size * size * 4).fill(255))); return; }
    this.busy = true;
    this.worker.postMessage({ id: [name, slot], url: new URL(`near/${name}.webp?v=${NEAR_VERSION}`, import.meta.url).href });
  }
}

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
    /** 床の高さと、床の地面からの高さ。焼いていない所の値で埋める。 */
    const floors = (count) => { const list = new Uint16Array(count * 2), far = THREE.DataUtils.toHalfFloat(FAR); for (let i = 0; i < list.length; i += 2) list[i] = far; return list; };
    const bright = () => new Uint8Array(SIZE * SIZE * 4).fill(255);
    const glow = bright();
    for (let i = 0; i < glow.length; i += 4) glow[i] = glow[i + 1] = 0;
    this.maps = [make(THREE.RGBAFormat, THREE.UnsignedByteType, bright()), make(THREE.RGBAFormat, THREE.UnsignedByteType, glow), make(THREE.RGFormat, THREE.HalfFloatType, floors(SIZE * SIZE))];
    this.uniforms = Object.assign(uniforms, { townSky: { value: this.maps[0] }, townGlow: { value: this.maps[1] }, townBase: { value: this.maps[2] } });
    this.near = new NearShade(renderer);
    this.list = fetch(new URL("light/tiles.json?v=6", import.meta.url)).then((r) => { if (!r.ok) throw new Error(`tiles.json: ${r.status}`); return r.json(); })
      .then((names) => { this.tiles = new Set(names); }).catch((error) => { console.error(error); }); // 読めなければ、焼いた明るさなしで描く
    const count = PIXELS * PIXELS;
    this.blank = [new Uint8Array(count * 4).fill(255), new Uint8Array(count * 4).map((_, i) => (i % 4 < 2 ? 0 : 255)), floors(count)];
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
    const name = `${a}_${c}`, data = await pixels(new URL(`light/${name}.webp?v=6`, import.meta.url));
    if (this.slots[slot]?.name !== name) return; // 読んでいる間に、遠くへ移った
    const sky = new Uint8Array(PIXELS * PIXELS * 4), glow = new Uint8Array(PIXELS * PIXELS * 4), base = new Uint16Array(PIXELS * PIXELS * 2), step = TILE / PIXELS, WIDE = PIXELS * 3;
    for (let k = 0, n = 0; k < PIXELS; k++) for (let i = 0; i < PIXELS; i++, n++) {
      const at = (q) => data[((Math.floor(q / 3) * PIXELS + k) * WIDE + (q % 3) * PIXELS + i) * 4];
      for (let q = 0; q < 4; q++) { sky[n * 4 + q] = at(q); glow[n * 4 + q] = at(q + 4); }
      base[n * 2] = THREE.DataUtils.toHalfFloat(this.terrain.at(a * TILE + (i + 0.5) * step, c * TILE + (k + 0.5) * step) + GROUND + at(8) / 10);
      base[n * 2 + 1] = THREE.DataUtils.toHalfFloat(at(8) / 10);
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
    this.near.update(at);
    world.updateMatrix();
    uniforms.townCenter.value.set(at.x, at.z);
    uniforms.townView.value.multiplyMatrices(this.inverse.copy(world.matrix).invert(), camera.matrixWorld);
  }
}

// ---------- 車内 ----------
// scripts/bake_cabin.py の cabin.webp。点と向きごとの、天井の灯りと、窓から入る空の明るさ
const CABIN = { x: 32, y: 24, z: 208, low: [-1.5, 1.08, -9.8], size: [3, 2.16, 19.6] };
const cabin = { value: null };
const CABIN_LIGHT = (() => {
  const { x, y, z, low, size } = CABIN, vec = (v) => `vec3(${v.map((n) => n.toFixed(3)).join(", ")})`;
  return `
        uniform mediump sampler3D cabin_;
        /** x = 天井の灯り、y = 窓からの空 */
        vec2 cabinFace_(vec3 at, float face, float kind) {
          vec2 v = texture(cabin_, vec3(at.x, (face + clamp(at.y, ${(0.5 / y).toFixed(5)}, ${(1 - 0.5 / y).toFixed(5)})) / 6.0, (step(0.5, kind) + clamp(at.z, ${(0.5 / z).toFixed(5)}, ${(1 - 0.5 / z).toFixed(5)})) / 2.0)).rg;
          return v * v;
        }
        vec2 cabinLight_(vec3 spot, vec3 way, float kind) {
          vec3 n = normalize(way), part = n * n, at = (spot + n * 0.07 - ${vec(low)}) / ${vec(size)};
          return cabinFace_(at, n.x > 0.0 ? 0.0 : 1.0, kind) * part.x + cabinFace_(at, n.y > 0.0 ? 2.0 : 3.0, kind) * part.y + cabinFace_(at, n.z > 0.0 ? 4.0 : 5.0, kind) * part.z;
        }`;
})();
const CEILING = "vec3(1.0, 0.985, 0.95)"; // 車内灯の色
function needCabin() {
  if (cabin.value) return;
  const { x, y, z } = CABIN, map = (cabin.value = new THREE.Data3DTexture(new Uint8Array(x * y * 6 * z * 2 * 2).fill(150), x, y * 6, z * 2));
  Object.assign(map, { format: THREE.RGFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1, needsUpdate: true });
  loadCabin().catch((error) => { console.error(error); });
}
async function loadCabin() {
  const { x: nx, y: ny, z: nz } = CABIN, data = await pixels(new URL("textures/cabin.webp?v=1", import.meta.url)), list = cabin.value.image.data;
  // 向きごとの塊を縦（y）に、車両の種類を奥（z）に積む
  for (let car = 0; car < 2; car++) for (let face = 0; face < 6; face++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) for (let z = 0; z < nz; z++) {
    const row = ((face * ny + y) * nx + x) * nz * 4, to = (((car * nz + z) * ny * 6 + face * ny + y) * nx + x) * 2;
    for (let k = 0; k < 2; k++) list[to + k] = data[(row + (car * 2 + k) * nz + z) * 4];
  }
  cabin.value.needsUpdate = true;
}
/** 車内の材質に、焼いた明るさを重ねる。届くまでは、一様に明るい。 */
export function cabinLight(material) {
  needCabin();
  material.defines = { ...material.defines, INDOOR: "" }; // 外の陰は、車内には重ねない
  material.onBeforeCompile = (shader) => {
    shader.uniforms.cabin_ = cabin;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 spot; varying vec3 vIn; varying vec3 vWay; varying float vKind;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvIn = spot.xyz; vWay = normal; vKind = spot.w;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vIn; varying vec3 vWay; varying float vKind;${CABIN_LIGHT}`)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>
        {
          vec2 lit_ = cabinLight_(vIn, vWay, vKind);
          reflectedLight.indirectDiffuse *= min(1.0, lit_.y * 1.6);
          reflectedLight.indirectDiffuse += material.diffuseColor * (0.1 + lit_.x * 1.5) * ${CEILING};
          reflectedLight.indirectSpecular *= 0.25 + 0.5 * lit_.y;
          // 天井の2本の灯り
          totalEmissiveRadiance += ${CEILING} * 1.7 * step(3.1, vIn.y) * step(vWay.y, -0.7) * step(0.9, min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)));
        }`);
  };
  material.customProgramCacheKey = () => "cabin";
}

// ---------- 車両 ----------
const BODY = new Set(["stainless", "band_yellow", "band_orange", "band_brown", "front_lower", "front_pillar", "underfloor", "equipment", "roof", "bogie", "wheel", "pantograph"]);
const train = { value: null };

/** 車両のどの部分かを、頂点ごとに覚えさせる。spot = 車両の座標での位置と、種類（0 = 運転台つき、1 = 中間車）。stretch は、長さを変えた車両の、元の位置との対応 (stock.js)。 */
export function markCars(model, stretch = null) {
  const done = new Set(), pull = (list, v) => { let i = 1; while (i < list.length - 1 && list[i][0] < v) i++; const [[a, c], [b, d]] = [list[i - 1], list[i]]; return c + ((v - a) / (b - a)) * (d - c); };
  const FLAT = new Set(["roof", "underfloor", "equipment"]);
  model.traverse((o) => {
    if (!o.isMesh || done.has(o.geometry)) return;
    done.add(o.geometry);
    const { position } = o.geometry.attributes, spot = new Float32Array(position.count * 4);
    let part = o;
    while (part.parent && !/^Car\d/.test(part.name)) part = part.parent;
    const type = /^Car[16]$/.test(part.name) ? 0 : 1, shift = /_(Bogie|Pantograph)/.test(part.name) ? -7 : 0; // 台車とパンタグラフは、どの車両でも同じ形を使う
    for (let i = 0; i < position.count; i++) spot.set([position.getX(i), position.getY(i), position.getZ(i) + shift, type], i * 4);
    if (stretch) for (let i = 0; i < position.count; i++) { // 縮めた車両は、元の車両での位置で引く
      const z = position.getZ(i);
      if (shift) { spot[i * 4 + 2] = z - 7; continue; }
      if (FLAT.has(o.material.name)) spot[i * 4 + 2] = z / (!type && z > 0 ? stretch.front : stretch.flat);
      else if (!type && z > stretch.join) spot[i * 4 + 2] = pull(stretch.cab, z);
      else { spot[i * 4 + 2] = Math.sign(z) * pull(stretch.span, Math.abs(z)); spot[i * 4 + 3] = 1; }
    }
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
  if (metal) needCabin();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.train_ = train;
    if (metal) shader.uniforms.cabin_ = cabin;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nattribute vec4 spot; varying vec4 vSpot; varying vec3 vFace;${more.vertex}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvSpot = spot; vFace = normal;${more.begin}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform sampler2D train_;
        varying vec4 vSpot; varying vec3 vFace;${more.pars}${metal ? CABIN_LIGHT : ""}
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
      }${metal ? `
      if (vSpot.x * vFace.x < 0.0 && abs(vFace.x) > 0.7 && abs(vSpot.x) > 1.2 && vSpot.y > 1.1 && vSpot.y < 3.2) { // ドアの内側。車内の灯りが照らす
        vec2 lit_ = cabinLight_(vSpot.xyz, vFace, vSpot.w);
        reflectedLight.indirectDiffuse = vec3(0.6, 0.6, 0.58) * (0.1 + lit_.x * 1.5) * ${CEILING};
        reflectedLight.indirectSpecular *= 0.2;
        reflectedLight.directSpecular *= 0.2;
      }` : ""}`);
  };
  material.customProgramCacheKey = () => (metal ? "steel" : "worn");
  return material;
}
