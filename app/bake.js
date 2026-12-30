// Blender で焼いた明るさ。街は scripts/bake_town.py、車両は scripts/bake_train.py で作る。
// 壁の際・建物のすき間・屋上・高架の下の細かい陰影は scripts/bake_near.py で作り、近くだけに重ねる（NearShade）。
// 街は、空の見える割合・照り返し・日なたを、2 m 間隔の点と高さごとの値で持ち、面のある場所と向きに合わせて読む。
import * as THREE from "three";
import { couple } from "./couplers.js?v=80";
import { moved, shades } from "./roomlight.js?v=80";

const TILE = 512, PIXELS = 256, SLOTS = 8; // 1区画の大きさ (m) と画素、縦横に持っておく区画の数
const WINDOW = TILE * SLOTS, SIZE = PIXELS * SLOTS;
const NEAR = 700; // 走り出す前に、必ず読んでおく範囲 (m)
const MOST = 4; // 同時に読む数
const GROUND = -0.6;
const FAR = -1000; // 焼いていない区画の床の高さ。どこも高い所とみなし、空がすべて見えることにする
const FINE = { size: 1024, slots: 4, near: 500, far: 740 }; // 細かい陰影の1区画の画素、縦横に持つ区画の数、薄れ始める距離と消える距離 (m)
const SUNLIGHT = "vec3(1.0, 0.93, 0.83) * 5.2"; // light.js の太陽の色と強さ

const NEAR_VERSION = 10; // near/ を変えたら上げる
const HALLS = 14; // 同時に明るくする、駅の中の部屋の数
const uniforms = { hallCount: { value: 0 }, hallAt: { value: Array.from({ length: HALLS }, () => new THREE.Vector4()) }, hallBox: { value: Array.from({ length: HALLS }, () => new THREE.Vector4()) }, ...Object.fromEntries(shades.map((v, i) => [`roomShade${i}`, v])), moved, townView: { value: new THREE.Matrix4() }, townCenter: { value: new THREE.Vector2() }, townRoom: { value: new THREE.Vector4(1e6, 1e6, 0, 1) }, townRoomFloor: { value: 0 }, townRoom2: { value: new THREE.Vector4(1e6, 1e6, 0, 1) }, townRoomFloor2: { value: 0 }, townRoom3: { value: new THREE.Vector4(1e6, 1e6, 0, 1) }, townRoomFloor3: { value: 0 }, townRoom4: { value: new THREE.Vector4(1e6, 1e6, 0, 1) }, townRoomFloor4: { value: 0 } }; // townRoom = 川崎駅の中心と、線路の向きの sin・cos。2 は京急川崎駅、3 と 4 は登戸駅の南武線と小田原線

THREE.ShaderChunk.aomap_pars_fragment += `
  #ifdef USE_CSM
    uniform sampler2D townSky, townGlow, townBase, townNear;
    uniform mat4 townView;
    uniform vec2 townCenter;
    uniform vec4 townRoom, townRoom2, townRoom3, townRoom4;
    uniform float townRoomFloor, townRoomFloor2, townRoomFloor3, townRoomFloor4;
    uniform int hallCount;
    uniform vec4 hallAt[${HALLS}], hallBox[${HALLS}]; // 部屋の中心と向きの sin・cos、幅の半分・奥行きの半分・床と天井の高さ
    /** 絵を焼いていない駅 (ways.js・yuen.js など) の部屋の、天井の灯りの明るさ。際と隅ほど暗い。部屋の外は 0。 */
    float hall_(vec3 at, vec3 face) {
      float best = 0.0;
      vec3 in_ = at + face * 0.22; // 壁の裏の、外の面には当てない
      for (int i = 0; i < ${HALLS}; i++) {
        if (i >= hallCount) break;
        vec2 d = in_.xz - hallAt[i].xy;
        vec4 box = hallBox[i];
        if (in_.y < box.z || in_.y > box.w || dot(d, d) > box.x * box.x + box.y * box.y) continue;
        vec2 p = abs(vec2(d.x * hallAt[i].w - d.y * hallAt[i].z, d.x * hallAt[i].z + d.y * hallAt[i].w)), rest = box.xy - p;
        if (min(rest.x, rest.y) < 0.0) continue;
        float up = in_.y - box.z, down = box.w - in_.y, level = abs(face.y);
        float side = mix(0.66, 1.0, smoothstep(0.0, 1.5, min(rest.x, rest.y))); // 床と天井の、壁の際
        float foot = mix(0.68, 1.0, smoothstep(0.0, 1.3, up)) * mix(0.82, 1.0, smoothstep(0.0, 0.7, down)); // 壁の、床と天井の際
        float turn = mix(0.78, 1.0, smoothstep(0.2, 1.2, max(rest.x, rest.y))); // 部屋の隅
        best = max(best, mix(foot * turn, side, smoothstep(0.4, 0.8, level)));
      }
      return best;
    }
    /** 登戸駅の、南武線の改札階と広場のデッキ (noborito-inside.js) か。under は、駅舎の下のホームの明るさ。 */
    bool inRoom3_(vec3 at, out float under) {
      under = 0.0;
      vec2 d = at.xz - townRoom3.xy;
      if (dot(d, d) > 9000.0) return false;
      vec2 p = vec2(d.x * townRoom3.w - d.y * townRoom3.z, d.x * townRoom3.z + d.y * townRoom3.w);
      p.x += 0.0002 * p.y * p.y;
      p.y /= 1.0 + 0.0004 * p.x;
      float y = at.y - townRoomFloor3;
      if (y > -1.0 && y < 5.9 && p.x > -11.8 && p.x < 10.0) under = smoothstep(-58.0, -50.0, p.y) * smoothstep(26.0, 18.0, p.y);
      if (y > 11.05) return false;
      if (p.x > -17.5) return y > 6.3 && p.y > -32.9 && (p.x < 16.9 ? p.y < 17.9 : p.x < 21.4 && y < 9.42 && p.y < -14.0);
      if (y > 9.62 || p.x < -62.9 || p.y > min(-17.1, p.x + 12.9)) return false;
      return p.y > (p.x > -25.0 ? -33.0 : p.x > -42.0 ? -33.0 + (p.x + 25.0) * 0.882 : -61.0) && y > (p.y < -50.0 ? 4.9 : 6.3);
    }
    /** 登戸駅の、小田急の中央口か。 */
    bool inRoom4_(vec3 at) {
      vec2 d = at.xz - townRoom4.xy;
      if (dot(d, d) > 9000.0) return false;
      vec2 p = vec2(d.x * townRoom4.w - d.y * townRoom4.z, d.x * townRoom4.z + d.y * townRoom4.w);
      p.x += 0.00128 * p.y * p.y;
      p.y /= 1.0 + 0.00256 * p.x;
      float y = at.y - townRoomFloor4;
      if (y > -0.75 && y < 4.62) return p.x > (p.y < 65.95 ? -17.45 : -19.0) && p.x < (p.y < 65.95 ? -13.8 : -12.2) && p.y > 58.7 && p.y < 77.7; // 1階へ下りる階段と、高架下の通路
      if (y < 4.9 || y > 8.75 || p.x < -27.0) return false;
      if (p.x < -0.5) return p.y > 27.0 && p.y < 77.6;
      return p.y > 56.9 && p.y < 77.6 && p.x < 1.41 + (p.y - 57.0) * 0.172;
    }
    /** 京急川崎駅の中 (keikyu-kawasaki.js) か。 */
    bool inRoom2_(vec3 at, out float under) { // under は、高架の下の大師線のホームの明るさ
      under = 0.0;
      vec2 d = at.xz - townRoom2.xy;
      if (dot(d, d) > 15000.0) return false;
      vec2 p = vec2(d.x * townRoom2.w - d.y * townRoom2.z, d.x * townRoom2.z + d.y * townRoom2.w);
      float y = at.y - townRoomFloor2;
      if (y < -0.5 || y > 7.9) return false;
      if (p.y > 70.0) p.x -= 0.16 + 0.00066 * (p.y - 70.0) * (p.y - 70.0); // 線路の緩い曲がり
      if (y > 0.9 && y < 5.0 && p.x > 8.86) under = smoothstep(22.0, 27.0, p.y) * smoothstep(84.0, 80.0, p.y) * smoothstep(31.0, 28.0, p.x);
      bool flight = (p.y > 9.8 && p.y < 23.8 || p.y > -24.2 && p.y < -9.9) && (abs(p.x - 5.8) < 1.7 || abs(p.x + 9.35) < 1.8);
      if (y > 4.8) return flight;
      if (p.y > 14.8) return p.x > (p.y > 87.9 ? -18.7 : -17.3) && p.x < (p.y > 87.9 ? 9.36 : 8.845) && p.y < 115.9; // 1階と、中央口の前
      return p.x > (p.y > -6.9 && p.y < -1.9 ? -17.35 : -16.7) && p.x < 8.8 && p.y > -10.1 || flight; // -6.9〜-1.9 は西口の階段
    }
    /** 天井の灯りが照らす、川崎駅の部屋 (kawasaki.js) の中か。線路の緩い曲がりは、二次の式で戻す。 */
    bool inRoom_(vec3 at) {
      vec2 d = at.xz - townRoom.xy;
      if (at.y < townRoomFloor - 2.6 && dot(d, d) < 90000.0) return true; // 地下街 (azalea.js)
      if (dot(d, d) > 24000.0) return false;
      vec2 p = vec2(d.x * townRoom.w - d.y * townRoom.z, d.x * townRoom.z + d.y * townRoom.w);
      p.x += 0.00039 * p.y * p.y;
      p.y /= 1.0 + 0.00078 * p.x;
      float y = at.y - townRoomFloor;
      if (p.x < -91.5) return p.x > -129.0 && p.y > -23.2 && p.y < 0.9 && y > -0.7 && y < 12.8; // 東口の大階段
      if (y < 6.3) return false;
      if (p.y < -127.1) return p.x > -37.5 && p.x < -2.7 && p.y > -132.5 && y < 9.3; // のりかえ専用通路
      if (p.y > 87.05) return p.x > -90.5 && p.x < 7.5 && p.y < 97.65 && y < 10.75; // 北口の通路
      if (p.x > 4.4) return p.y > -22.8 && p.y < 0.8 && (p.x < 48.5 ? y < 12.9 : p.x < 81.4 && y < 10.9); // 中央通路の西寄りと、ラゾーナへ抜ける通路
      return p.y > -65.4 && y < 16.2;
    }
    /** 中央東口の、灯りの付いた大屋根の下の度合い。 */
    float porch_(vec3 at) {
      vec2 d = at.xz - townRoom.xy;
      if (dot(d, d) > 27000.0) return 0.0;
      vec2 p = vec2(d.x * townRoom.w - d.y * townRoom.z, d.x * townRoom.z + d.y * townRoom.w);
      float y = at.y - townRoomFloor;
      return smoothstep(-162.0, -156.0, p.x) * step(p.x, -127.0) * smoothstep(-33.0, -29.0, p.y) * smoothstep(16.0, 12.0, p.y) * step(-2.6, y) * step(y, 11.4);
    }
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
    reflectedLight.indirectDiffuse = max(reflectedLight.indirectDiffuse, material.diffuseColor * vec3(1.0, 0.985, 0.95) * 0.5 * porch_(spot_) * mix(0.6, 1.0, tight_));
    #ifdef LAMPLIT
      bool lamp_ = true;
    #else
      float under2_ = 0.0, under3_ = 0.0;
      bool lamp_ = inRoom_(spot_) || inRoom2_(spot_, under2_) || inRoom3_(spot_, under3_) || inRoom4_(spot_);
      reflectedLight.indirectDiffuse = max(reflectedLight.indirectDiffuse, material.diffuseColor * vec3(1.0, 0.985, 0.95) * 0.52 * max(under2_, under3_) * mix(0.7, 1.0, abs(face_.y)));
    #endif
    #ifndef LAMPLIT
      if (!lamp_ && hallCount > 0) {
        float hall = hall_(spot_, face_);
        if (hall > 0.0) {
          reflectedLight.indirectDiffuse = max(reflectedLight.indirectDiffuse, material.diffuseColor * vec3(1.0, 0.985, 0.95) * hall * (face_.y > 0.0 ? mix(0.74, 0.86, face_.y) : mix(0.74, 0.66, -face_.y)) * mix(0.93, 1.05, abs(face_.x)));
          reflectedLight.indirectSpecular = max(reflectedLight.indirectSpecular, reflectedLight.indirectSpecular * 0.3 / max(mix(0.12, 1.0, seen_) * tight_, 0.05) * hall);
        }
      }
    #endif
    if (lamp_) { // 天井の灯りが照らす駅の中 (kawasaki.js)。向きごとに一様な明るさとし、天窓から入る日は残す
      reflectedLight.indirectDiffuse = material.diffuseColor * vec3(1.0, 0.985, 0.95) * (face_.y > 0.0 ? mix(0.8, 0.95, face_.y) : mix(0.8, 0.7, -face_.y)) * mix(0.93, 1.05, abs(face_.x));
      reflectedLight.indirectSpecular = 0.35 * reflectedLight.indirectSpecular / max(mix(0.12, 1.0, seen_) * tight_, 0.05);
      #ifdef CHARTED
        float room_ = texture2D(ROOM_SHADE, vChart).r * 1.25; // 焼いた明るさ (scripts/bake_room.py)
        reflectedLight.indirectDiffuse *= room_;
        reflectedLight.indirectSpecular *= room_ * room_;
      #endif
    }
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
    this.worker = new Worker(new URL("near-worker.js?v=80", import.meta.url));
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
    this.list = fetch(new URL("light/tiles.json?v=14", import.meta.url)).then((r) => { if (!r.ok) throw new Error(`tiles.json: ${r.status}`); return r.json(); })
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
    const name = `${a}_${c}`, data = await pixels(new URL(`light/${name}.webp?v=14`, import.meta.url));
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

  /** 灯りの下の部屋がある駅の、中心の位置と線路の向き。 */
  room({ x, z, g }, angle) { uniforms.townRoom.value.set(x, z, Math.sin(angle), Math.cos(angle)); uniforms.townRoomFloor.value = g; }
  /** 京急川崎駅の中心と、線路の向き。 */
  room2({ x, z, g }, angle) { uniforms.townRoom2.value.set(x, z, Math.sin(angle), Math.cos(angle)); uniforms.townRoomFloor2.value = g; }
  /** 登戸駅の、南武線の側と小田原線の側。 */
  room3({ x, z, g }, angle) { uniforms.townRoom3.value.set(x, z, Math.sin(angle), Math.cos(angle)); uniforms.townRoomFloor3.value = g; }
  room4({ x, z, g }, angle) { uniforms.townRoom4.value.set(x, z, Math.sin(angle), Math.cos(angle)); uniforms.townRoomFloor4.value = g; }

  /** 点 (x, z) に近い駅の部屋を選ぶ。list は、駅ごとの { at: [x, z, sin, cos], box: [幅の半分, 奥行きの半分, 床, 天井] } の並び。 */
  halls(list, { x, z }) {
    const near = list.map((r) => [Math.hypot(r.at[0] - x, r.at[1] - z) - Math.hypot(r.box[0], r.box[1]), r]).filter(([d]) => d < 160).sort((p, q) => p[0] - q[0]).slice(0, HALLS);
    near.forEach(([, r], i) => { uniforms.hallAt.value[i].set(...r.at); uniforms.hallBox.value[i].set(...r.box); });
    uniforms.hallCount.value = near.length;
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
const CABIN = { x: 32, y: 24, z: 208, low: [-1.5, 1.08, -9.8], size: [3, 2.16, 19.6], lamp: 3.1 }; // 横・縦・前後の点の数、点を並べる範囲、天井の灯りとみなす高さ (m)
const CABINS = { "-green": { ...CABIN, y: 48, low: [-1.5, 0.2, -9.8], size: [3, 3.84, 19.6], lamp: 1.95 }, "-n700s": { ...CABIN, z: 256, low: [-1.7, 1.08, -12.5], size: [3.4, 2.4, 25], lamp: 3.05 } };
const cabins = {}; // 絵の名前ごと。markCars の sheet
const CABIN_LIGHT = (() => {
  return `
        uniform mediump sampler3D cabin_;
        uniform vec3 cabinLow_, cabinSize_, cabinSteps_;
        /** x = 天井の灯り、y = 窓からの空 */
        vec2 cabinFace_(vec3 at, float face, float kind) {
          vec2 v = texture(cabin_, vec3(at.x, (face + clamp(at.y, 0.5 / cabinSteps_.y, 1.0 - 0.5 / cabinSteps_.y)) / 6.0, (step(0.5, kind) + clamp(at.z, 0.5 / cabinSteps_.z, 1.0 - 0.5 / cabinSteps_.z)) / 2.0)).rg;
          return v * v;
        }
        vec2 cabinLight_(vec3 spot, vec3 way, float kind) {
          vec3 n = normalize(way), part = n * n, at = (spot + n * 0.07 - cabinLow_) / cabinSize_;
          return cabinFace_(at, n.x > 0.0 ? 0.0 : 1.0, kind) * part.x + cabinFace_(at, n.y > 0.0 ? 2.0 : 3.0, kind) * part.y + cabinFace_(at, n.z > 0.0 ? 4.0 : 5.0, kind) * part.z;
        }`;
})();
const CEILING = "vec3(1.0, 0.985, 0.95)"; // 車内灯の色
function needCabin(sheet = "") {
  if (cabins[sheet]) return cabins[sheet];
  const { x, y, z, low, size, lamp } = CABINS[sheet] ?? CABIN, cabin = { value: null };
  cabins[sheet] = { cabin_: cabin, cabinLow_: { value: new THREE.Vector3(...low) }, cabinSize_: { value: new THREE.Vector3(...size) }, cabinSteps_: { value: new THREE.Vector3(x, y, z) }, lamp_: { value: lamp } };
  const map = (cabin.value = new THREE.Data3DTexture(new Uint8Array(x * y * 6 * z * 2 * 2).fill(150), x, y * 6, z * 2));
  Object.assign(map, { format: THREE.RGFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1, needsUpdate: true });
  loadCabin(cabin, sheet).catch((error) => { console.error(error); });
  return cabins[sheet];
}
async function loadCabin(cabin, sheet) {
  const { x: nx, y: ny, z: nz } = CABINS[sheet] ?? CABIN, data = await pixels(new URL(`textures/cabin${sheet}.webp?v=3`, import.meta.url)), list = cabin.value.image.data;
  // 向きごとの塊を縦（y）に、車両の種類を奥（z）に積む
  for (let car = 0; car < 2; car++) for (let face = 0; face < 6; face++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) for (let z = 0; z < nz; z++) {
    const row = ((face * ny + y) * nx + x) * nz * 4, to = (((car * nz + z) * ny * 6 + face * ny + y) * nx + x) * 2;
    for (let k = 0; k < 2; k++) list[to + k] = data[(row + (car * 2 + k) * nz + z) * 4];
  }
  cabin.value.needsUpdate = true;
}
/** 車内の材質に、焼いた明るさを重ねる。届くまでは、一様に明るい。 */
export function cabinLight(material) {
  const cabin = needCabin(material.userData.sheet);
  material.defines = { ...material.defines, INDOOR: "" }; // 外の陰は、車内には重ねない
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, cabin);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 spot; varying vec3 vIn; varying vec3 vWay; varying float vKind;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvIn = spot.xyz; vWay = normal; vKind = spot.w;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vIn; varying vec3 vWay; varying float vKind; uniform float lamp_;${CABIN_LIGHT}`)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>
        {
          vec2 lit_ = cabinLight_(vIn, vWay, vKind);
          reflectedLight.indirectDiffuse *= min(1.0, lit_.y * 1.6);
          reflectedLight.indirectDiffuse += material.diffuseColor * (0.14 + lit_.x * 2.1) * ${CEILING};
          reflectedLight.directDiffuse = reflectedLight.directSpecular = vec3(0.0); // 影を落とす箱が壁に近く、片側の壁だけに日が漏れるため、直射は入れない
          reflectedLight.indirectSpecular *= 0.25 + 0.5 * lit_.y;
          // 天井の2本の灯り
          totalEmissiveRadiance += ${CEILING} * 1.7 * step(lamp_, vIn.y) * step(vWay.y, -0.7) * step(0.9, min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)));
        }`);
  };
  material.customProgramCacheKey = () => "cabin";
}

// ---------- 車両 ----------
const BODY = new Set(["stainless", "band_yellow", "band_orange", "band_brown", "front_lower", "front_pillar", "underfloor", "equipment", "roof", "bogie", "wheel", "pantograph", "skirt", "front_red", "front_white", "front_blue", "front_frame", "front_hem", "green_skirt", "green_mark", ...["white", "roof", "skirt", "under", "truck", "wheel", "bellows", "panto", "blue", "seam"].map((part) => `n700_${part}`)]);
const SPAN = { "-n700s": [30.72, 3.6] }; // 絵に写した前後の長さと、屋根の幅 (m)。scripts/bake_train.py とそろえる
const TALL = 2688; // 絵の縦の画素
const trains = {};

/** 車両のどの部分かを、頂点ごとに覚えさせる。spot = 車両の座標での位置と、種類（0 = 運転台つき、1 = 中間車、2 = パンタグラフのある中間車。2 は、形が別になっている新幹線だけ）。stock は車両の寸法 (stock.js) で、どの絵を使うかを材質に書いておく。 */
export function markCars(model, stock = {}) {
  const { sheet = "", bogie = 7, arm = bogie } = stock, done = new Set();
  couple(model, stock);
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.material.userData.sheet = sheet;
    if (done.has(o.geometry)) return;
    done.add(o.geometry);
    const { position } = o.geometry.attributes, spot = new Float32Array(position.count * 4);
    let part = o;
    while (part.parent && !/^Car\d(_Bogie.|_Pantograph)?$/.test(part.name)) part = part.parent; // 材質ごとの面には、Car1_2 のような名前が付く
    const type = /^Car[16]$/.test(part.name) || (sheet === "-green" && part.name === "Car4") ? 0 : sheet === "-n700s" && part.name === "Car2" ? 2 : 1, shift = /_Bogie/.test(part.name) ? -bogie : /_Pantograph/.test(part.name) ? -arm : 0; // 台車とパンタグラフは、どの車両でも同じ形を使う
    for (let i = 0; i < position.count; i++) spot.set([position.getX(i), position.getY(i), position.getZ(i) + shift, type], i * 4);
    o.geometry.setAttribute("spot", new THREE.BufferAttribute(spot, 4));
  });
}

/** 焼いた陰と汚れを重ねる材質なら true。 */
export const wears = (material) => BODY.has(material.name);
/** 材質に、焼いた陰と汚れを重ねる。more は、さらに差し込む GLSL（light.js のステンレス）。 */
export function wear(material, more = { vertex: "", begin: "", pars: "", rough: "", normal: "", shade: "" }) {
  const { sheet = "" } = material.userData, grime = sheet === "-n700s" ? 0.16 : material.name === "stainless" ? 0.42 : 0.6, metal = material.name === "stainless", cabin = metal && needCabin(sheet);
  if (!trains[sheet]) {
    const map = new THREE.TextureLoader().load(new URL(`textures/train${sheet}.jpg?v=3`, import.meta.url).href);
    map.flipY = false;
    map.anisotropy = 8;
    trains[sheet] = { map: { value: map }, span: { value: new THREE.Vector2(...(SPAN[sheet] ?? [20.48, 3.2])) } };
  }
  const train = trains[sheet];
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { train_: train.map, span_: train.span, grime_: { value: grime }, ends_: { value: sheet === "-green" ? 1 : 0 } }); // ends_ = 運転台のない車両だけの絵
    if (metal) Object.assign(shader.uniforms, cabin);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nattribute vec4 spot; varying vec4 vSpot; varying vec3 vFace;${more.vertex}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvSpot = spot; vFace = normal;${more.begin}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform sampler2D train_; uniform vec2 span_; uniform float grime_, ends_;
        varying vec4 vSpot; varying vec3 vFace;${more.pars}${metal ? CABIN_LIGHT : ""}
        /** 赤 = すき間の明るさ、緑 = 汚れ、青 = 磨きのむら */
        vec3 worn_() {
          vec3 n = normalize(vFace), a = abs(n);
          bool top = n.y > max(a.x, a.z);
          float v = top ? 820.0 + clamp(0.5 - vSpot.x / span_.y, 0.01, 0.99) * 204.0 : (n.x > 0.0 ? 0.0 : 410.0) + clamp(1.0 - vSpot.y / 4.1, 0.005, 0.995) * 410.0;
          vec2 fine = vec2(1.0 / span_.x, (top ? 204.0 / span_.y : 100.0) / ${TALL.toFixed(1)});
          float row_ = v + step(0.5, vSpot.w) * 1024.0;
          if (top && vSpot.w > 1.5) row_ = v + 1638.0; // パンタグラフのある車両の屋根
          vec2 across = top ? vec2(dFdx(vSpot.x), dFdy(vSpot.x)) : vec2(dFdx(vSpot.y), dFdy(vSpot.y));
          vec3 look = textureGrad(train_, vec2(vSpot.z / span_.x + 0.5, row_ / ${TALL.toFixed(1)}), vec2(dFdx(vSpot.z), across.x) * fine, vec2(dFdy(vSpot.z), across.y) * fine).rgb;
          if (n.y < -0.7) return vec3(0.35, 0.6, 0.5); // 裏側
          if (a.z < 0.75) return look;
          vec3 face = vec3(mix(0.3, 0.82, smoothstep(0.75, 1.5, max(abs(vSpot.x), (vSpot.y - 2.2) * 0.95))), 0.35, 0.5); // 車端の面は、焼いた絵に写っていない。隣の車両との間で、奥ほど暗い
          if (n.z > 0.0 && vSpot.w < 0.5 && vSpot.z > 5.0 && ends_ < 0.5) { // 運転台の正面。幅 3.6 m
            vec2 size = vec2(100.0 / 2048.0, -100.0 / ${TALL.toFixed(1)});
            face = textureGrad(train_, vec2(clamp(vSpot.x * 100.0 + 180.0, 1.0, 359.0) / 2048.0, (2048.0 + clamp(410.0 - vSpot.y * 100.0, 1.0, 409.0)) / ${TALL.toFixed(1)}), dFdx(vSpot.xy) * size, dFdy(vSpot.xy) * size).rgb;
          }
          return mix(look, face, smoothstep(0.75, 0.95, a.z));
        }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 look_ = worn_();
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.50, 0.44, 0.38), look_.g * grime_);`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n{ roughnessFactor = min(1.0, roughnessFactor + look_.g * grime_ * 0.6 + (look_.b - 0.5) * 0.12); ${more.rough}}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n{${more.normal}}`)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>\n{${more.shade}
        reflectedLight.indirectDiffuse *= look_.r;
        reflectedLight.indirectSpecular *= look_.r * look_.r;
        reflectedLight.directDiffuse *= mix(0.55, 1.0, look_.r);
        reflectedLight.directSpecular *= look_.r;
      }${metal ? `
      if (vSpot.x * vFace.x < 0.0 && abs(vFace.x) > 0.7 && abs(vSpot.x) > 1.2 && vSpot.y > 1.1 && vSpot.y < 3.2) { // ドアの内側。車内の灯りが照らす
        vec2 lit_ = cabinLight_(vSpot.xyz, vFace, vSpot.w);
        reflectedLight.indirectDiffuse = vec3(0.6, 0.6, 0.58) * (0.14 + lit_.x * 2.1) * ${CEILING};
        reflectedLight.indirectSpecular *= 0.2;
        reflectedLight.directDiffuse = reflectedLight.directSpecular = vec3(0.0);
      }` : ""}`);
  };
  material.customProgramCacheKey = () => (metal ? "steel" : "worn");
  return material;
}
