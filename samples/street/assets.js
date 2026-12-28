// Poly Haven（CC0）の写真素材を読み、材質を作る。
import * as THREE from "three/webgpu";
import { abs, attribute, cameraPosition, cameraViewMatrix, cross, exp, float, fract, max, min, mix, normalMap, normalWorldGeometry, normalize, positionWorld, sin, smoothstep, step, texture, uniform, uv, vec2, vec3 } from "three/tsl";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { random } from "./kit.js";

const BASE = "https://dl.polyhaven.org/file/ph-assets";
const manager = new THREE.LoadingManager();
// glTF が指す textures/ は配布時の並びで、配信元では jpg のフォルダーに置かれている
manager.setURLModifier(url => url.replace(/\/Models\/gltf\/(\w+)\/(\w+)\/textures\//, "/Models/jpg/$1/$2/"));
const images = new THREE.TextureLoader(manager), gltf = new GLTFLoader(manager), hdr = new HDRLoader(manager);
export const onProgress = f => { manager.onProgress = (_, done, total) => f(done / total); };

// 1 にすると、写真の質感と汚れを消した「普通の」材質になる。
export const plain = uniform(0);

function setup(t, srgb) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 16;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return t;
}

// 写真の平均色。割っておくと、塗り色を頂点カラーで自由に決められる。
function mean(image) {
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(image, 0, 0, 32, 32);
  const d = g.getImageData(0, 0, 32, 32).data, sum = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += (d[i + k] / 255) ** 2.2;
  return new THREE.Vector3(...sum.map(s => Math.max(s / 1024, .01)));
}

async function photoSet(name, res = "1k") {
  const url = map => `${BASE}/Textures/jpg/${res}/${name}/${name}_${map}_${res}.jpg`;
  const [diff, nor, arm] = await Promise.all(["diff", "nor_gl", "arm"].map(m => images.loadAsync(url(m))));
  return { diff: setup(diff, true), nor: setup(nor), arm: setup(arm), mean: mean(diff.image) };
}

// 継ぎ目なく繰り返すノイズ。RGBA に粗さの違う模様を入れ、汚れ・むら・雨だれに使い回す。
function noiseTexture(size = 512) {
  const data = new Uint8Array(size * size * 4), rnd = random(7);
  [4, 8, 16, 64].forEach((base, channel) => {
    const sum = new Float32Array(size * size);
    let amp = 1, total = 0;
    for (let o = 0, n = base; o < 4 && n <= size / 2; o++, n *= 2, amp *= .55) {
      const grid = Float32Array.from({ length: n * n }, rnd);
      total += amp;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const fx = x / size * n, fy = y / size * n, ix = Math.floor(fx), iy = Math.floor(fy);
        const sx = (t => t * t * (3 - 2 * t))(fx - ix), sy = (t => t * t * (3 - 2 * t))(fy - iy);
        const at = (i, j) => grid[(j % n) * n + (i % n)];
        sum[y * size + x] += amp * ((at(ix, iy) * (1 - sx) + at(ix + 1, iy) * sx) * (1 - sy) + (at(ix, iy + 1) * (1 - sx) + at(ix + 1, iy + 1) * sx) * sy);
      }
    }
    for (let i = 0; i < sum.length; i++) data[i * 4 + channel] = Math.max(0, Math.min(255, ((sum[i] / total - .5) * 1.7 + .5) * 255));
  });
  const t = setup(new THREE.DataTexture(data, size, size));
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const tint = attribute("color", "vec3"), wx = attribute("wx", "vec4");
let noise;
const grain = at => texture(noise, at);

// 壁の汚れ: 足元の泥はね、上端と窓台からの雨だれ、大きなむら。
function weathered(albedo, amount) {
  const h = positionWorld.y, along = uv().x;
  const patch = grain(vec2(along, h).mul(.09)).r;
  const splash = smoothstep(.75, 0, h.add(grain(vec2(along.mul(.5), .3)).g.mul(.5)).sub(.2)).mul(.5);
  const run = grain(vec2(along.mul(.55), h.mul(.018).add(wx.z))).b;
  // 雨だれは所々に固まり、長さもまちまちにする（一様に並べると縞模様に見える）
  const where = smoothstep(.48, .72, grain(vec2(along.mul(.12), wx.z.mul(5).add(h.mul(.02)))).g);
  const streak = smoothstep(.45, .95, run).mul(exp(wx.y.mul(mix(-2.2, -.6, patch)))).mul(where).mul(.62);
  const edge = exp(wx.y.mul(-9)).mul(.3);
  const dirt = max(splash, max(streak, edge)).mul(amount).clamp(0, 1);
  return albedo.mul(mix(.84, 1.12, patch)).mul(mix(vec3(1), vec3(.4, .37, .32), dirt));
}

function photo(set, size, { normal = 1, dirt = 1, rough = 1, metal = 0, joint } = {}) {
  const m = new THREE.MeshStandardNodeMaterial();
  const st = uv().div(size), arm = texture(set.arm, st);
  let c = texture(set.diff, st).rgb.div(uniform(set.mean)).clamp(0, 2.2).mul(tint);
  if (joint) c = c.mul(joint);
  c = weathered(c, dirt);
  m.colorNode = mix(c, tint, plain);
  m.roughnessNode = mix(arm.g.mul(rough), .8, plain);
  m.metalnessNode = float(metal);
  m.aoNode = mix(arm.r, 1, plain);
  m.normalNode = normalMap(texture(set.nor, st), vec2(float(normal).mul(plain.oneMinus())));
  return m;
}

// 塗装・金属・樹脂。写真は貼らず、薄いむらと汚れだけを付ける。
function solid({ rough = .5, metal = 0, dirt = .5, spread = .25 } = {}) {
  const m = new THREE.MeshStandardNodeMaterial();
  const n = grain(uv().mul(.7).add(wx.z)).g, fine = grain(uv().mul(2.3)).a;
  const c = tint.mul(mix(.86, 1.08, n)).mul(mix(1, .62, smoothstep(.55, .9, n).mul(dirt)));
  m.colorNode = mix(c, tint, plain);
  m.roughnessNode = float(rough).add(n.add(fine).sub(1).mul(spread)).clamp(.06, 1);
  m.metalnessNode = float(metal);
  return m;
}

// 窓ガラス。奥に、視差のある部屋・カーテン・型板ガラスを、窓ごとの種で描き分ける。
function glass() {
  // 表と裏で2回反射するので、屈折率を上げて映り込みを倍にしておく
  const m = new THREE.MeshPhysicalNodeMaterial({ ior: 1.8 });
  const u = wx.x, y = wx.y, seed = wx.z, open = wx.w, size = uv(); // open=1 は店のガラス
  const N = normalWorldGeometry, T = normalize(cross(vec3(0, 1, 0), N));
  const ray = normalize(positionWorld.sub(cameraPosition));
  const d = vec3(ray.dot(T), ray.y, ray.dot(N).negate().max(.05));
  // 部屋は、幅は窓の 1.6 倍、天井は窓の少し上、奥行きは 3 m
  const w = size.x.div(u.max(.001)), h = size.y.div(y.max(.001));
  const p = vec2(u.sub(.5).mul(w), size.y);
  const side = w.mul(mix(.8, 5, open)), ceiling = h.add(.25), floor = h.sub(2.1).min(-.05);
  const tx = side.sub(p.x.mul(d.x.sign())).div(abs(d.x).max(.001));
  const ty = mix(floor.sub(p.y), ceiling.sub(p.y), step(0, d.y)).div(d.y.add(d.y.sign().mul(.001)));
  const tz = float(3).div(d.z);
  const t = min(tz, min(tx, ty)), depth = t.mul(d.z);
  const isBack = step(tz, min(tx, ty)), isFlat = step(ty, min(tx, tz));
  const hit = p.add(d.xy.mul(t));
  const shelf = step(.45, fract(hit.x.mul(.9).add(seed.mul(9)))).mul(step(hit.y, h.mul(.45)));
  const wallColor = mix(vec3(.34, .3, .25), vec3(.12, .085, .06), shelf.mul(isBack));
  const flat = mix(vec3(.13, .085, .05), vec3(.4, .39, .36), step(0, d.y));
  const room = mix(wallColor, flat, isFlat).mul(exp(depth.mul(-.75))).mul(.3);
  const fold = sin(size.x.mul(48).add(grain(vec2(size.x.mul(.4), size.y.mul(.03).add(seed))).g.mul(26)));
  const cloth = mix(vec3(.46, .45, .42), mix(vec3(.34, .27, .2), vec3(.2, .25, .28), step(.5, fract(seed.mul(37)))), step(.7, fract(seed.mul(13))));
  const curtain = cloth.mul(fold.mul(.16).add(.8)).mul(mix(.75, 1, y));
  const gap = fract(seed.mul(5.7)).mul(.32).add(.06);
  const drawn = step(gap, abs(u.sub(.5)));
  const kind = fract(seed.mul(91.7));
  const frosted = step(.78, kind).mul(open.oneMinus());
  const closed = step(kind, .42);
  const goods = grain(vec2(hit.x.mul(.8), hit.y.mul(.8)).add(seed)).b.mul(vec3(.42, .3, .17)).mul(shelf).mul(isBack);
  const inside = mix(room, curtain.mul(.8), max(closed, drawn.mul(frosted.oneMinus())).mul(open.oneMinus()));
  // 店の中: 腰板・棚の品物・天井灯の明かりだまり
  const panel = step(hit.y, h.mul(.38)), bay = fract(hit.x.mul(.55).add(seed)).sub(.5);
  const pool = exp(bay.mul(bay).mul(-9)).mul(smoothstep(0, h, hit.y)).mul(1.5).add(.25);
  const boards = step(.12, fract(hit.y.mul(2.6))).mul(.7).add(.3);
  const back = mix(vec3(.3, .23, .16).add(goods.mul(1.6)).mul(boards), vec3(.07, .038, .02), panel);
  const lamp = smoothstep(.14, .08, vec2(bay.mul(1.8), fract(depth.mul(.7)).sub(.5).mul(1.4)).length()).mul(step(0, d.y)).mul(6);
  const shopColor = mix(mix(vec3(.16, .11, .07), back, isBack), flat.mul(.45).add(lamp), isFlat);
  m.emissiveNode = shopColor.mul(pool).mul(open).mul(plain.oneMinus()).mul(vec3(1, .8, .58)).mul(.55);
  m.colorNode = mix(mix(inside, vec3(.3, .33, .32).mul(grain(size.mul(9)).a.mul(.4).add(.75)), frosted), vec3(.25, .35, .42), plain);
  m.roughnessNode = mix(float(.03).add(grain(size.mul(.25).add(seed)).g.mul(.05)), .42, frosted);
  // 板ガラスのわずかな傾きと波打ち。映り込みが窓ごとにずれて、本物らしくなる
  const wave = grain(size.mul(.13).add(seed.mul(3))).rg.sub(.5).mul(.035);
  const lean = vec2(fract(seed.mul(17.3)), fract(seed.mul(71.9))).sub(.5).mul(.02);
  const bend = wave.add(lean).mul(plain.oneMinus());
  m.normalNode = normalize(N.add(T.mul(bend.x)).add(vec3(0, bend.y, 0))).transformDirection(cameraViewMatrix);
  return m;
}

// 路面。白線・継ぎはぎ・ひびの補修は、道に沿った1枚の絵（paint）で持つ。
function road(set, paint, length) {
  const m = new THREE.MeshStandardNodeMaterial();
  const at = uv(), a = at.div(3), b = vec2(at.y, at.x.negate()).div(4.3).add(.37);
  const blend = smoothstep(.42, .58, grain(at.mul(.11)).g);
  const pick = map => mix(texture(map, a), texture(map, b), blend);
  const mark = texture(paint, vec2(at.x.div(6.2).add(.5), at.y.add(20).div(length)));
  const n = grain(at.mul(.06)), fine = grain(at.mul(1.7)).a;
  const wheel = smoothstep(.55, .1, abs(abs(at.x).sub(.85)));
  let c = pick(set.diff).rgb.div(uniform(set.mean)).clamp(0, 2.2).mul(.62).add(.38).mul(vec3(.12, .117, .111));
  c = c.mul(mix(.72, 1.25, n.r)).mul(wheel.mul(.12).add(1));
  c = c.mul(mix(vec3(1), vec3(.55, .55, .57), mark.g)).mul(mix(1, .3, mark.b));
  // 白線は、骨材の出っぱりから先にはげる
  const chip = pick(set.arm).r.mul(.5).add(fine.mul(.6)).add(n.g.mul(.5));
  const white = mark.r.mul(smoothstep(.62, .82, chip)).mul(.88);
  c = mix(c, vec3(.56, .55, .51).mul(mix(.75, 1, fine)), white);
  m.colorNode = mix(c, mix(vec3(.13), vec3(.6), mark.r), plain);
  m.roughnessNode = mix(pick(set.arm).g.mul(.95).sub(wheel.mul(.06)).sub(mark.b.mul(.35)), .9, plain).clamp(.3, 1);
  m.normalNode = normalMap(pick(set.nor), vec2(mix(1.1, .55, max(white, mark.g)).mul(plain.oneMinus())));
  return m;
}

export async function loadMaterials(paint, length) {
  noise = noiseTexture();
  const names = { asphalt: ["asphalt_02", "2k"], stucco: ["white_stucco"], spray: ["beige_wall_002", "2k"], siding: ["exterior_wall_cladding_03"], tile: ["rectangular_facade_tiles", "2k"], rc: ["concrete_wall_008"], tin: ["corrugated_iron_02"], granular: ["granular_concrete"], roof: ["grey_roof_tiles_02"], shutter: ["painted_metal_shutter"], slab: ["concrete_floor_worn_001", "2k"], gravel: ["gravel_concrete_03"] };
  const sets = Object.fromEntries(await Promise.all(Object.entries(names).map(async ([k, a]) => [k, await photoSet(...a)])));
  // ブロック塀の目地（390×190 mm のブロックに 10 mm の目地）
  const line = (x, period, width) => smoothstep(width, width * 1.8, abs(fract(x.div(period)).sub(.5)).oneMinus().sub(.5).mul(period));
  const row = uv().y.div(.2).floor();
  const block = mix(.55, 1, line(uv().x.add(row.mod(2).mul(.2)), .4, .005).mul(line(uv().y, .2, .005)));
  const slabJoint = mix(.5, 1, line(uv().y, .6, .004));
  const glow = new THREE.MeshStandardNodeMaterial({ roughness: .4 });
  glow.colorNode = tint;
  glow.emissiveNode = tint.mul(.35);
  // 街の外側の地面。上空から見ても繰り返しが見えないように、大きさの違うむらを重ねる
  const land = new THREE.MeshStandardNodeMaterial({ roughness: .93 });
  land.colorNode = tint.mul(mix(.75, 1.2, grain(uv().mul(.0093)).r)).mul(mix(.85, 1.12, grain(uv().yx.mul(.071)).g)).mul(mix(.85, 1.12, grain(uv().mul(.9)).a));
  const cable = new THREE.MeshStandardNodeMaterial({ roughness: .75 });
  cable.colorNode = tint;
  return {
    road: road(sets.asphalt, paint, length),
    asphalt: photo(sets.asphalt, 3, { dirt: 0 }),
    stucco: photo(sets.stucco, 2, { normal: .8 }),
    spray: photo(sets.spray, 3, { normal: 1.6 }),
    siding: photo(sets.siding, 1.96),
    tile: photo(sets.tile, 1.5, { rough: .7, dirt: .6 }),
    rc: photo(sets.rc, 2.71),
    tin: photo(sets.tin, 2.7, { rough: .8 }),
    block: photo(sets.granular, 2.4, { joint: block, dirt: 1.3 }),
    roof: photo(sets.roof, 1.8, { dirt: 0 }),
    shutter: photo(sets.shutter, 2, { rough: .9 }),
    slab: photo(sets.slab, 3, { dirt: 0 }),
    gutter: photo(sets.granular, 2.4, { joint: slabJoint, dirt: 0 }),
    gravel: photo(sets.gravel, 2.1, { dirt: 0, normal: 1.4 }),
    paint: solid({ rough: .38, dirt: .35 }),
    matte: solid({ rough: .8 }),
    alu: solid({ rough: .42, metal: .75, dirt: .2 }),
    galv: solid({ rough: .5, metal: .85, dirt: .6 }),
    mirror: solid({ rough: .06, metal: 1, dirt: 0, spread: .02 }),
    cable, glow, land, glass: glass(),
  };
}

const alphaUrl = (model, map) => `${BASE}/Models/jpg/1k/${model}/${map}_1k.jpg`;

// 葉は、抜きの絵を別に読んで付け、日が透けるようにする。
async function leaves(source, url) {
  const m = new THREE.MeshSSSNodeMaterial({ side: THREE.DoubleSide, roughness: .55, alphaTest: .45 });
  const map = source.map, alpha = await images.loadAsync(url);
  alpha.flipY = false;
  setup(alpha);
  m.colorNode = mix(texture(map, uv()).rgb, vec3(.12, .2, .06), plain);
  m.opacityNode = texture(alpha, uv()).r;
  if (source.normalMap) m.normalNode = normalMap(texture(source.normalMap, uv()));
  m.thicknessColorNode = texture(map, uv()).rgb.mul(vec3(1.1, 1.3, .5));
  m.thicknessDistortionNode = float(.3);
  m.thicknessAmbientNode = float(0);
  m.thicknessAttenuationNode = float(.5);
  m.thicknessPowerNode = float(3);
  m.thicknessScaleNode = float(1.5);
  return m;
}

export async function loadModels() {
  const list = {
    aircon: ["exterior_aircon_unit"],
    car: ["covered_car"],
    pot: ["potted_plant_02", { potted_plant_02_leaves: "potted_plant_02_leaves_alpha" }],
    bush: ["searsia_lucida", { searsia_lucida_leaves: "searsia_lucida_alpha", searsia_lucida_twigs: "searsia_lucida_alpha" }],
    shrub: ["shrub_02", { shrub_02: "shrub_02_alpha" }],
    crate: ["plastic_crate_02"],
    weed: ["weed_plant_02", { weed_plant_02: "weed_plant_02_alpha" }],
  };
  return Object.fromEntries(await Promise.all(Object.entries(list).map(async ([key, [name, cut = {}]]) => {
    const { scene } = await gltf.loadAsync(`${BASE}/Models/gltf/1k/${name}/${name}_1k.gltf`);
    scene.updateMatrixWorld(true);
    const made = new Map(), meshes = [];
    scene.traverse(o => { if (o.isMesh) meshes.push(o); });
    for (const o of meshes) {
      if (!made.has(o.material)) {
        const map = cut[o.material.name];
        if (!map) { o.material.transparent = false; o.material.depthWrite = true; }
        made.set(o.material, map ? await leaves(o.material, alphaUrl(name, map)) : o.material);
        if (o.material.map) o.material.map.anisotropy = 8;
      }
      o.material = made.get(o.material);
    }
    return [key, meshes];
  })));
}

// 空の写真。太陽の向きを探して好きな方角へ回し、太陽そのものは削って平行光源に任せる。
export async function loadSky(name, azimuth) {
  const t = await hdr.loadAsync(`${BASE}/HDRIs/hdr/4k/${name}_4k.hdr`);
  const { width: W, height: H, data } = t.image, half = THREE.DataUtils.fromHalfFloat;
  let best = 0, bx = 0, by = 0;
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    const g = half(data[(y * W + x) * 4 + 1]);
    if (g > best) { best = g; bx = x; by = y; }
  }
  // HDRLoader は flipY なので、行 0 が天頂。equirectangular の u は atan2(z, x) から決まる
  const elevation = (.5 - (by + .5) / H) * Math.PI;
  const want = (Math.atan2(Math.sin(azimuth), Math.cos(azimuth)) / (2 * Math.PI) + .5) * W;
  const shift = Math.round(want - bx);
  const sum = [0, 0, 0], horizon = [0, 0, 0];
  let count = 0;
  const cap = 24, row = new Uint16Array(W * 4), toHalf = THREE.DataUtils.toHalfFloat;
  for (let y = 0; y < H; y++) {
    const from = y * W * 4, lat = (.5 - (y + .5) / H) * Math.PI;
    for (let x = 0; x < W; x++) {
      const s = from + x * 4, d = (((x + shift) % W + W) % W) * 4;
      const c = [half(data[s]), half(data[s + 1]), half(data[s + 2])], peak = Math.max(...c), k = peak > cap ? cap / peak : 1;
      for (let i = 0; i < 3; i++) {
        row[d + i] = k < 1 ? toHalf(c[i] * k) : data[s + i];
        if (lat > 0) sum[i] += c[i] * k * Math.sin(lat) * Math.cos(lat);
        if (lat > .03 && lat < .12) horizon[i] += c[i] * k;
      }
      row[d + 3] = data[s + 3];
      if (lat > .03 && lat < .12) count++;
    }
    data.set(row, from);
  }
  const cell = (2 * Math.PI / W) * (Math.PI / H);
  const irradiance = sum.map(s => s * cell);
  // 地平線より下は、写真では空の鏡像なので、霞の色で塗る。すぐ上の空も霞へなめらかにつなぐ
  const lum = irradiance[0] * .21 + irradiance[1] * .72 + irradiance[2] * .07;
  const haze = horizon.map(h => h / count * .92);
  for (let y = 0; y < H; y++) {
    const lat = (.5 - (y + .5) / H) * Math.PI, k = Math.max(0, Math.min(1, 1 - lat / .11)) ** 1.5;
    if (k <= 0) continue;
    for (let x = 0; x < W; x++) for (let i = 0; i < 3; i++) { const at = (y * W + x) * 4 + i; data[at] = toHalf(half(data[at]) * (1 - k) + haze[i] * k); }
  }
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.needsUpdate = true;
  const ce = Math.cos(elevation);
  return { texture: t, elevation, irradiance: lum, haze: new THREE.Color(...haze),
    sun: new THREE.Vector3(Math.cos(azimuth) * ce, Math.sin(elevation), Math.sin(azimuth) * ce) };
}
