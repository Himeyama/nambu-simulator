// 沿線の外側の街と海。川崎市の全域と横浜市鶴見区の建物、東京湾・運河・川を、1024 m の区画ごとに、近づいたときだけ読んで描く。
// データは scripts/build_city.py で作る。読み込みは走り出してから始めるので、起動の時間は変わらない。
// 建物は大きい順に並んでいて、遠い区画では、画面で見えない小さい建物を省く。
import * as THREE from "three";
import { PHOTO, PHOTOS, SKIN } from "./photos.js?v=75";
import { CARVE, FAR_HOLES, LAYER, RECESS, stacked } from "./facades.js?v=75";
import { FACADE, LEAN, MIRROR, NOISE, ROOM, RUNS } from "./surface.js?v=75";

const GROUND = -0.6, KERB = 0.25;
const MOST = 8; // 同時に読む区画の数
const PACE = 6; // 1フレームで区画を作るのに使う時間 (ms)。少なくとも1区画は作る
const TINY = 0.0009; // 距離に対して、これより小さい建物は描かない（ほぼ1画素）
const SHORE = 2200; // この距離までの岸には、護岸の壁を付ける (m)
const SHADE = 900; // 建物の影を落とすのは、この距離までの区画 (m)
const LAP = 0.3; // 海の区画を、隣と重ねる幅 (m)
const NEAR = 60, PEAK = 1.5; // 屋根を三角にする住宅の、棟の高さ (m)

// 建物の種類ごとの色。0 = 住宅、1 = 共同住宅、2 = 事務所や店、3 = 工場や倉庫、4 = 学校や役所
const WALLS = [["#f1efea", "#e4dfd6", "#dfe4e6", "#d3cdc4", "#bfb3a5", "#f6f6f4", "#b5bec2"], ["#eceae6", "#d6cec4", "#ab8874", "#dfe2e3", "#96705f", "#ccd4d8"], ["#dfe1e0", "#c4cbce", "#aeaaa6", "#e9e9e6", "#9fa9ae"], ["#b9c2c4", "#c9c6bb", "#a3b1b8", "#d4d3cc"], ["#e6dfcf", "#d9d3c5", "#e9e8e3"]];
const ROOFS = [["#4d5358", "#5d4a42", "#3f4d5c", "#75493b", "#66696b"], ["#aaa9a4", "#b9b6ae", "#9b9d9c"], ["#a9adae", "#bdbbb4", "#8f9596"], ["#7f8c93", "#8f8b82", "#6d7f86", "#9fa8a9"], ["#a9a79f", "#94999a"]];
const STOREY = [28, 30, 36, 50, 37]; // 1階分の高さ (0.1 m)。建物の高さがちょうど割り切れるように、少し伸び縮みさせる
const PALETTE = [], PLACE = [WALLS, ROOFS].map((table) => table.map((list) => list.map((c) => PALETTE.push(new THREE.Color(c)) - 1)));

const material = () => {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true });
  const [coat, info] = stacked();
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, PHOTOS, { coats_: { value: coat }, infos_: { value: info }, holes_: { value: FAR_HOLES.hole }, caves_: { value: FAR_HOLES.cave }, palette_: { value: PALETTE } });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float up; attribute vec2 near; attribute vec4 look; varying vec3 vSpot; varying vec4 vLook; varying vec3 vPart;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = position * 0.1; vLook = look; vPart = vec3(near.x, up, near.y) * 0.1;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform vec3 palette_[${PALETTE.length}]; varying vec3 vSpot; varying vec4 vLook; varying vec3 vPart;${NOISE}${PHOTO}
uniform sampler2DArray coats_, infos_;
uniform mat3 normalMatrix;
uniform vec4 holes_[${FAR_HOLES.hole.length}];
uniform vec3 caves_[${FAR_HOLES.cave.length}];
vec3 aside_;${CARVE("coats_", "infos_", "vec3(uv, layer_)")}${RUNS}${ROOM}${LEAN}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        {
          // vPart は建物の中での位置。街の座標は桁が大きく、面の向きや窓の並びが計算の誤差で乱れる
          vec3 n = cross(dFdx(vPart), dFdy(vPart));
          n /= max(length(n), 1e-9);
          vec3 wall = palette_[int(vLook.x + 0.5)], roof = palette_[int(vLook.y + 0.5)];
          float kind = floor(vLook.z / 32.0 + 0.01), luck = fract(vLook.z / 32.0 + 0.01);
          float top = smoothstep(0.25, 0.35, abs(n.y)), house = luck;
          vec2 scale = vec2(kind < 0.5 ? 3.6 : kind < 1.5 ? 3.2 : kind < 2.5 ? 3.4 : kind < 3.5 ? 6.0 : 4.0, vLook.w / 40.0);
          vec3 t = length(n.xz) > 1e-3 ? normalize(vec3(n.z, 0.0, -n.x)) : vec3(1.0, 0.0, 0.0);
          vec2 at = vec2(dot(vPart.xz, t.xz), vPart.y), uv = at / scale, cells = vec2(1.0);
          aside_ = t;
          gx_ = dFdx(uv);
          gy_ = dFdy(uv);
          if (top < 1.0 && vPart.y > 0.0) {
            // 壁の絵。南を向く面にベランダや大きな窓、反対側に外廊下や小さな窓が付く
            float sun = n.z - 0.35 * n.x, pick = hash(vLook.xy + luck * 7.0), skin;
            if (kind < 0.5) { layer_ = sun > 0.05 ? ${LAYER.house}.0 : ${LAYER.houseSide}.0; skin = luck < 0.5 ? ${SKIN.siding}.0 : ${SKIN.stucco}.0; }
            else if (kind < 1.5) { layer_ = sun > 0.05 ? (pick < 0.5 ? ${LAYER.apartment}.0 : ${LAYER.rail}.0) : pick < 0.6 ? ${LAYER.gallery}.0 : ${LAYER.gable}.0; skin = luck < 0.6 ? ${SKIN.tile}.0 : ${SKIN.stucco}.0; }
            else if (kind < 2.5) { layer_ = pick < 0.4 ? ${LAYER.office}.0 : pick < 0.7 ? ${LAYER.frame}.0 : ${LAYER.slit}.0; skin = luck < 0.5 ? ${SKIN.tile}.0 : ${SKIN.concrete}.0; }
            else if (kind < 3.5) { layer_ = ${LAYER.shed}.0; skin = ${SKIN.tin}.0; }
            else { layer_ = ${LAYER.office}.0; skin = ${SKIN.stucco}.0; }
            vec3 tint = wall, cave = caves_[int(layer_)];
            vec4 hole = holes_[int(layer_)];
            ${FACADE}
            wall = diffuseColor.rgb;
          }
          glassy_ *= 1.0 - top;
          float near_ = smoothstep(900.0, 300.0, vViewPosition.z);
          if (top > 0.0 && near_ > 0.0) roof *= mix(vec3(1.0), shot_(vSpot.xz, abs(n.y) > 0.97 ? ${SKIN.slab}.0 : ${SKIN.shingle}.0) * (0.7 + 0.5 * noise(vSpot.xz * 0.17)), near_ * 0.85);
          diffuseColor.rgb = mix(wall, roof, top) * (0.86 + 0.2 * luck) * (0.9 + 0.16 * noise(vSpot.xz * 0.2 + vSpot.y * 0.1));
        }`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.1, glassy_);")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = normalize(normal + lean_(aside_ * tilt_.x + vec3(0.0, tilt_.y, 0.0)));")
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>\n{ vec3 local = vec3(vSpot.x, vPart.y, vSpot.z); ${MIRROR}${RECESS} }`);
  };
  m.customProgramCacheKey = () => "city";
  return m;
};

/** 下位のバイトの並びと上位のバイトの並びから、整数を戻す。 */
export class Reader {
  constructor(buffer) { this.bytes = new Uint8Array(buffer); this.at = 0; }
  raw(n) { return this.bytes.subarray(this.at, (this.at += n)); }
  short(n) {
    const low = this.raw(n), high = this.raw(n), out = new Int16Array(n);
    for (let i = 0; i < n; i++) out[i] = low[i] | (high[i] << 8);
    return out;
  }
  steps(n) {
    const parts = [0, 1, 2, 3].map(() => this.raw(n)), out = new Uint32Array(n);
    for (let i = 0, v = 0; i < n; i++) out[i] = v += parts[0][i] | (parts[1][i] << 8) | (parts[2][i] << 16) | (parts[3][i] << 24);
    return out;
  }
}

async function open(name) {
  const response = await fetch(new URL(`data/city/${name}?v=2`, import.meta.url));
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return response;
}
const unzip = async (name) => new Response((await open(name)).body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();

export class City {
  /** waters は、川と同じ描き方の材質 (water.js の looks)。taken(x, z, corners) は、建物を置かない所か。corners は、建物の角 [x, z] の並び。 */
  constructor(world, terrain, waters, taken) {
    Object.assign(this, { world, terrain, waters, taken, tiles: new Map(), names: null, busy: 0, count: 0 });
    this.material = material();
  }

  /** 一覧と、外側の地形を読む。地形がそろったら true を返す。 */
  async load() {
    try {
      const [head, bytes] = await Promise.all([open("tiles.json").then((r) => r.json()), unzip("terrain.bin")]);
      this.terrain.extend(head.terrain, bytes);
      this.head = head;
      this.names = head.tiles.map((name) => { const [a, c] = name.split(",").map(Number); return { name, a, c, x: (a + 0.5) * head.tile, z: (c + 0.5) * head.tile }; });
      this.#offing();
      return true;
    } catch (error) {
      console.error(error); // 読めなくても、沿線はそのまま走れる
      return false;
    }
  }

  /** 海だけの区画と、データの範囲の外の沖。 */
  #offing() {
    const { tile, open: list, offing, shore } = this.head, position = [];
    const quad = (x0, z0, x1, z1) => position.push(x0, 0, z0, x0, 0, z1, x1, 0, z0, x1, 0, z0, x0, 0, z1, x1, 0, z1);
    for (const name of list) { const [a, c] = name.split(",").map(Number); quad(a * tile - LAP, c * tile - LAP, (a + 1) * tile + LAP, (c + 1) * tile + LAP); }
    for (const [x0, z0, x1, z1] of offing) quad(x0 - LAP, z0 - LAP, x1 + LAP, z1 + LAP);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    this.#sea(geometry, geometry, this.world, shore + GROUND);
  }

  /** 水面1枚分。くり抜き (sheet) は地面の高さ、水面 (surface) は水の高さに描く。 */
  #sea(sheet, surface, parent, lift = 0) {
    const { mark, cut, sea } = this.waters;
    for (const [geometry, look, order, y] of [[sheet, mark, -0.82, lift], [sheet, cut, -0.8, lift], [surface, sea, -0.75, 0]]) {
      const mesh = new THREE.Mesh(geometry, look);
      mesh.renderOrder = order;
      mesh.position.y = y;
      parent.add(mesh);
    }
  }

  async #read(entry) {
    const data = await unzip(`${entry.a}_${entry.c}.bin`), [n, points, nv, ni, nc] = new Int32Array(data, 0, 5);
    const r = new Reader(data);
    r.at = 20;
    entry.data = { n, kinds: r.raw(n), sides: r.raw(n), feet: r.raw(n), heights: r.short(n), bases: r.short(n), dx: r.short(points), dz: r.short(points), nv, x: r.short(nv), z: r.short(nv), y: r.short(nv), index: r.steps(ni), coast: Array.from({ length: 6 }, () => r.short(nc)), nc };
  }

  /** 読んだ区画を、描ける形にする。 */
  #build(entry) {
    const { data } = entry, group = new THREE.Group();
    group.position.set(entry.x, 0, entry.z);
    if (data.n) this.#houses(entry, group);
    if (data.index.length) this.#water(entry);
    group.updateMatrix();
    this.world.add(group);
    entry.group = group;
  }

  #houses(entry, group) {
    const { n, kinds, sides, feet, heights, bases, dx, dz } = entry.data, position = [], look = [], near = [], index = [];
    entry.ends = new Uint32Array(n);
    entry.sizes = new Float32Array(n);
    let at = 0, made = 0, last = Infinity, low = Infinity, high = -Infinity;
    for (let b = 0; b < n; b++) {
      const count = sides[b], kind = kinds[b], tall = heights[b] & 0xffff, ring = [];
      let x = 0, z = 0, area = 0;
      for (let i = 0; i < count; i++, at++) ring.push([(x += dx[at]), (z += dz[at])]);
      let turns = 0;
      for (let i = 0; i < count; i++) {
        const p = ring[i], q = ring[(i + 1) % count], s = ring[(i + 2) % count];
        area += p[0] * q[1] - q[0] * p[1];
        if ((q[0] - p[0]) * (s[1] - q[1]) - (q[1] - p[1]) * (s[0] - q[0]) > 0) turns++; // へこんだ角
      }
      if (!this.taken(entry.x + ring[0][0] / 10, entry.z + ring[0][1] / 10, () => ring.map(([px, pz]) => [entry.x + px / 10, entry.z + pz / 10]))) {
        const luck = Math.abs(Math.imul(ring[0][0] * 73 + ring[0][1] * 179 + tall, 2654435761)) >>> 3, first = position.length / 4, base = bases[b] + GROUND * 10;
        const peak = kind === 0 && !turns && count <= 8 && tall < 110 && area > -4000 ? PEAK * 10 : 0, top = tall - peak;
        const [wall, roof] = PLACE.map((table) => table[kind][(luck >> (table === PLACE[0] ? 0 : 5)) % table[kind].length]), tone = kind * 32 + ((luck >> 9) & 31);
        const floor = Math.min(255, Math.round((top / Math.max(1, Math.round(top / STOREY[kind]))) * 4)), [mx, mz] = [0, 1].map((i) => Math.round(ring.reduce((s, p) => s + p[i], 0) / count));
        for (const [px, pz] of ring) { position.push(px, base - feet[b], pz, -feet[b], px, base + top, pz, top); look.push(wall, roof, tone, floor, wall, roof, tone, floor); near.push(px - mx, pz - mz, px - mx, pz - mz); }
        for (let i = 0; i < count; i++) { const p = first + i * 2, q = first + ((i + 1) % count) * 2; index.push(p, q, q + 1, p, q + 1, p + 1); }
        if (peak) {
          const tip = position.length / 4;
          position.push(mx, base + tall, mz, tall);
          look.push(wall, roof, tone, floor);
          near.push(0, 0);
          for (let i = 0; i < count; i++) index.push(first + i * 2 + 1, first + ((i + 1) % count) * 2 + 1, tip);
        } else if (!turns) for (let i = 2; i < count; i++) index.push(first + 1, first + i * 2 - 1, first + i * 2 + 1);
        else for (const f of THREE.ShapeUtils.triangulateShape(ring.map(([px, pz]) => new THREE.Vector2(px, -pz)), [])) index.push(...f.map((i) => first + i * 2 + 1));
        low = Math.min(low, base - feet[b]);
        high = Math.max(high, base + tall);
        made++;
      }
      entry.ends[b] = index.length;
      entry.sizes[b] = last = Math.min(last, Math.sqrt((tall / 10) * Math.sqrt(-area / 200))); // 大きい順
    }
    this.count += entry.made = made;
    const buffer = new THREE.InterleavedBuffer(new Int16Array(position), 4), geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.InterleavedBufferAttribute(buffer, 3, 0));
    geometry.setAttribute("up", new THREE.InterleavedBufferAttribute(buffer, 1, 3));
    geometry.setAttribute("look", new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Uint8Array(look), 4), 4, 0));
    geometry.setAttribute("near", new THREE.BufferAttribute(new Int16Array(near), 2));
    geometry.setIndex(new THREE.BufferAttribute(position.length / 4 > 65535 ? new Uint32Array(index) : new Uint16Array(index), 1));
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (low + high) / 2, 0), Math.hypot(8500, (high - low) / 2)); // 端の建物は、区画から少しはみ出す
    const mesh = new THREE.Mesh(geometry, this.material);
    mesh.scale.setScalar(0.1);
    mesh.receiveShadow = true;
    group.add(mesh);
    entry.mesh = mesh;
  }

  #water(entry) {
    const { x, z, y, nv, index } = entry.data, sheet = new Float32Array(nv * 3), top = new Float32Array(nv * 3), normal = new Float32Array(nv * 3), order = new THREE.BufferAttribute(index, 1);
    for (let i = 0; i < nv; i++) {
      const px = entry.x + x[i] / 10, pz = entry.z + z[i] / 10;
      sheet.set([px, this.terrain.at(px, pz) + GROUND, pz], i * 3);
      top.set([px, y[i] / 100, pz], i * 3);
      normal[i * 3 + 1] = 1;
    }
    const [low, high] = [sheet, top].map((list) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(list, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
      g.setIndex(order);
      return g;
    });
    entry.wet = new THREE.Group(); // 模様がつながるように、街の座標のまま置く
    this.#sea(low, high, entry.wet);
    this.world.add(entry.wet);
    entry.cells = new Map(); // 歩く人が入れない水面を探す表
    for (let i = 0; i < index.length; i += 3) {
      const [xs, zs] = [x, z].map((v) => [v[index[i]] / 10, v[index[i + 1]] / 10, v[index[i + 2]] / 10]);
      for (let a = Math.floor(Math.min(...xs) / NEAR); a <= Math.floor(Math.max(...xs) / NEAR); a++) for (let c = Math.floor(Math.min(...zs) / NEAR); c <= Math.floor(Math.max(...zs) / NEAR); c++) {
        const k = a * 1000 + c;
        if (!entry.cells.has(k)) entry.cells.set(k, []);
        entry.cells.get(k).push([xs, zs]);
      }
    }
  }

  /** 護岸の壁と、その上の縁。 */
  #banks(entry) {
    const { coast: [ax, az, bx, bz, ya, yb], nc } = entry.data, position = [], normal = [], color = [], index = [], stone = new THREE.Color("#9b9c96"), rim = new THREE.Color("#b9bab4");
    const quad = (points, n, tint) => {
      const first = position.length / 3;
      for (const p of points) { position.push(...p); normal.push(...n); color.push(tint.r, tint.g, tint.b); }
      index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    };
    for (let i = 0; i < nc; i++) {
      const [x0, z0, x1, z1] = [entry.x + ax[i] / 10, entry.z + az[i] / 10, entry.x + bx[i] / 10, entry.z + bz[i] / 10], l = Math.hypot(x1 - x0, z1 - z0);
      if (l < 0.05) continue;
      const nx = ((z1 - z0) / l) * 0.14, nz = (-(x1 - x0) / l) * 0.14, g0 = this.terrain.at(x0, z0) + GROUND + KERB, g1 = this.terrain.at(x1, z1) + GROUND + KERB, w0 = ya[i] / 100 - 0.4, w1 = yb[i] / 100 - 0.4;
      for (const s of [1, -1]) quad([[x0 + nx * s, w0, z0 + nz * s], [x1 + nx * s, w1, z1 + nz * s], [x1 + nx * s, g1, z1 + nz * s], [x0 + nx * s, g0, z0 + nz * s]], [(nx * s) / 0.14, 0, (nz * s) / 0.14], stone);
      quad([[x0 + nx, g0, z0 + nz], [x1 + nx, g1, z1 + nz], [x1 - nx, g1, z1 - nz], [x0 - nx, g0, z0 - nz]], [0, 1, 0], rim);
    }
    const geometry = new THREE.BufferGeometry();
    for (const [name, list] of [["position", position], ["normal", normal], ["color", color]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
    geometry.setIndex(index);
    entry.bank = new THREE.Mesh(geometry, this.waters.bank);
    entry.bank.renderOrder = -0.75;
    entry.bank.receiveShadow = true;
    this.world.add(entry.bank);
  }

  #drop(entry) {
    for (const part of [entry.group, entry.wet, entry.bank]) {
      part?.traverse((o) => o.geometry?.dispose());
      part?.removeFromParent();
    }
    this.count -= entry.made ?? 0;
    this.tiles.delete(entry.name);
  }

  /** eye（カメラの地図の上の点）から sight (m) までの区画を、here（見ている所）に近い順にそろえる。shade は、近くの建物の影を落とすか。 */
  update(eye, here, sight, shade) {
    if (!this.names) return;
    const reach = sight + this.head.tile * 0.75, wanted = [], ready = [];
    for (const place of this.names) {
      const d = Math.hypot(place.x - eye.x, place.z - eye.z), entry = this.tiles.get(place.name);
      if (!entry) { if (d < reach) wanted.push([Math.hypot(place.x - here.x, place.z - here.z), place]); continue; }
      if (d > reach + 5000) { this.#drop(entry); continue; }
      if (!entry.group) { if (entry.data) ready.push([Math.hypot(place.x - here.x, place.z - here.z), () => this.#build(entry)]); continue; }
      const shown = d < reach, edge = Math.max(0, d - this.head.tile * 0.7);
      entry.group.visible = shown;
      if (entry.wet) entry.wet.visible = shown;
      if (entry.bank) entry.bank.visible = edge < SHORE;
      else if (entry.data.nc && edge < SHORE) ready.push([d, () => this.#banks(entry)]);
      if (!entry.mesh || !shown) continue;
      const { sizes, ends, mesh } = entry, least = edge * TINY;
      let a = 0, b = sizes.length; // least より大きい建物の数
      while (a < b) { const m = (a + b) >> 1; if (sizes[m] > least) a = m + 1; else b = m; }
      mesh.geometry.setDrawRange(0, a ? ends[a - 1] : 0);
      mesh.castShadow = shade && edge < SHADE;
    }
    ready.sort((p, q) => p[0] - q[0]);
    for (const start = performance.now(); ready.length; ) {
      ready.shift()[1]();
      if (performance.now() - start > PACE) break;
    }
    this.wanted = wanted.sort((p, q) => q[0] - p[0]);
    this.#fetch();
  }

  /** 近い順に、区画を読み始める。1つ読み終わるごとに、次を読む。 */
  #fetch() {
    while (this.busy < MOST && this.wanted.length) {
      const [, place] = this.wanted.pop(), entry = { ...place };
      this.tiles.set(place.name, entry);
      this.busy++;
      this.#read(entry).catch((error) => { console.error(error); }).finally(() => { this.busy--; this.#fetch(); });
    }
  }

  /** (x, z) が、この街の水面の上か。 */
  wet(x, z) {
    if (!this.head) return false;
    const { tile } = this.head, name = `${Math.floor(x / tile)},${Math.floor(z / tile)}`, entry = this.tiles.get(name);
    if (!entry?.cells) return (this.sea ??= new Set(this.head.open)).has(name);
    const px = x - entry.x, pz = z - entry.z;
    return (entry.cells.get(Math.floor(px / NEAR) * 1000 + Math.floor(pz / NEAR)) ?? []).some(([xs, zs]) => {
      const side = [0, 1, 2].map((i) => { const j = (i + 1) % 3; return (xs[j] - xs[i]) * (pz - zs[i]) - (zs[j] - zs[i]) * (px - xs[i]); });
      return side.every((v) => v >= 0) || side.every((v) => v <= 0);
    });
  }
}
