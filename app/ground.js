// 地面。標高の格子どおりに起伏をつけ、街は区画ごとに舗装・コンクリート・砂利・土、草地と斜面は緑にし、OpenStreetMap の道路の位置に白線・歩道・横断歩道を描く。
// 道路などは地面に沿わせ、奥行きを書かずに renderOrder の順で塗り重ねる。
// 地面の奥行きは少しだけ奥へずらして先に書き、川の形にくり抜いてから道路を塗る。道路は川の上では橋になる。
import { pit, PIT } from "./underground.js?v=90";
import * as THREE from "three";
import { SIGHT } from "./light.js?v=90";
import { SKIN } from "./photos.js?v=90";
import { BOUNCE, detail, OVERLAY, PHOTOS, ROUGH, TERRAIN } from "./surface.js?v=90";

const GROUND = -0.6;
const flat = { depthWrite: false, roughness: 0.93 };

// ---------- 道路 ----------
const LINE = `${TERRAIN}
  // 太さ 2*half の線。遠くでちらつかないように、画素より細くなったら薄める
  float line(float d, float half_) {
    float w = fwidth(d) + 1e-4;
    return (1.0 - smoothstep(half_ - w * 0.5, half_ + w * 0.5, abs(d))) * min(1.0, half_ * 2.0 / w);
  }
  // 街の地面を、いちばん近い点ごとの区画に分け、区画ごとに種類を変える。境目は、隣の色となじませる。駅前 (busy = 1) は舗装だけにする
  vec4 parcel(vec2 place, float busy) {
    vec2 p = place / 30.0 + (noise(place * 0.35) - 0.5) * 0.05, cell = floor(p), first = cell, second = cell;
    float a = 9.0, b = 9.0;
    for (int i = -1; i <= 1; i++) for (int k = -1; k <= 1; k++) {
      vec2 c = cell + vec2(i, k), d = c + 0.15 + 0.7 * vec2(hash(c), hash(c + 7.3)) - p;
      float l = length(d);
      if (l < a) { b = a; second = first; a = l; first = c; } else if (l < b) { b = l; second = c; }
    }
    float most = mix(1.0, 0.65, busy);
    return mix(tone(hash(first + 3.1) * most), tone(hash(second + 3.1) * most), 0.5 - 0.5 * smoothstep(0.0, 0.03 + fwidth(p.x) + fwidth(p.y), b - a));
  }`;
const PAINT = {
  base: `
    // 草と舗装の細かい模様は重いので、見える方だけを計算する
    float grown = green > 0.0 && green < 1.0 ? smoothstep(0.35, 0.65, green + (noise(local.xz * 0.09) * 0.6 + noise(local.xz * 0.9) * 0.4 - 0.5) * 0.5) : green;
    vec3 paved = vec3(0.0), grass = vec3(0.0);
    if (grown < 1.0) paved = plot(mix(parcel(local.xz, busy), (tone(0.1) + tone(0.4)) * 0.5, 0.88 * smoothstep(100.0, 1100.0, vViewPosition.z)), local.xz, vViewPosition.z); // 遠くでは、区画のまだらをならす
    if (grown > 0.0) grass = turf(local.xz);
    diffuseColor.rgb = mix(paved, grass, grown);`,
  road: `
    float across = along.x, half_ = road.x, lanes = road.y, edge = half_ - road.z;
    float mask = step(ends.y, along.y) * step(ends.z, ends.x - along.y); // 交差点の中には線を引かない
    float white = road.z > 0.0 ? line(abs(across) - edge, 0.075) : 0.0;
    if (lanes > 1.5) {
      float lane = 2.0 * edge / lanes, k = round((across + edge) / lane);
      float d = across + edge - k * lane;
      if (k > 0.5 && k < lanes - 0.5) {
        bool center = road.w < 0.5 && abs(k - lanes * 0.5) < 0.1;
        float dash = center && lanes > 3.5 ? 1.0 : step(fract(along.y / 10.0), 0.5);
        white = max(white, line(d, 0.075) * dash);
      }
    }
    vec3 bed = tarmac(place, vViewPosition.z);
    float close_ = smoothstep(120.0, 40.0, vViewPosition.z), seed = hash(floor(vec2(ends.x * 3.0, road.x * 50.0)));
    // 掘り返して埋めた、色の違う四角
    vec2 cell = vec2(along.y / 13.0, (across + half_) / max(half_, 1.6)), id = floor(cell);
    vec2 lot = vec2(fract(cell.x) * 13.0, fract(cell.y) * max(half_, 1.6)), span = vec2(1.6 + 6.0 * hash(id + seed), 0.7 + 0.9 * hash(id + 4.0 + seed));
    vec2 rim = min(lot - 0.5, 0.5 + span - lot);
    float inner = min(rim.x, rim.y), dug = step(0.62, hash(id + 8.0 + seed * 3.0));
    bed *= 1.0 - dug * close_ * (0.3 * smoothstep(-0.02, 0.02, inner) + 0.3 * smoothstep(0.05, 0.0, abs(inner)));
    // タイヤの通る所は磨かれ、車線の中央には油の染みが残る
    if (road.z > 0.0) {
      float lane = 2.0 * edge / max(lanes, 1.0), mid = (fract((across + edge) / lane) - 0.5) * lane;
      bed *= 1.0 + 0.14 * smoothstep(0.42, 0.1, abs(abs(mid) - 0.78)) - 0.16 * smoothstep(0.35, 0.0, abs(mid)) * noise(vec2(along.y * 0.4, seed * 9.0));
    }
    bed *= mix(1.0, 0.72 + 0.28 * noise(place * 1.3), smoothstep(0.55, 0.0, half_ - abs(across))); // 路肩の砂とほこり
    // マンホール
    float slot = floor(along.y / 27.0);
    vec2 hole = vec2(fract(along.y / 27.0) * 27.0 - 4.0 - 19.0 * hash(vec2(slot, seed)), across - half_ * (hash(vec2(slot, seed + 2.0)) - 0.5));
    float disc = length(hole), iron = smoothstep(0.33, 0.31, disc) * close_ * step(0.45, hash(vec2(slot, seed + 5.0)));
    vec2 dots = abs(fract(hole * 14.0) - 0.5);
    bed = mix(bed, vec3(0.05, 0.047, 0.043) * (0.6 + 1.1 * step(0.2, max(dots.x, dots.y)) + 0.6 * step(0.28, disc)), iron);
    // 白線は、骨材の出っぱりから先にはげる
    float worn = smoothstep(0.25, 0.75, dot(shot_(place, ${SKIN.asphalt}.0), vec3(0.3)) * 0.55 + 0.5 * noise(place * 1.1) + 0.2 * noise(place * 5.0) - 0.05);
    diffuseColor.rgb = mix(bed, vec3(0.60, 0.595, 0.57) * (0.84 + 0.16 * noise(place * 7.0)), white * mask * mix(0.22, 0.95, worn));`,
  walk: `
    vec2 tile = abs(fract(along * 1.7) - 0.5);
    float joint = smoothstep(0.44, 0.5, max(tile.x, tile.y)) * smoothstep(45.0, 10.0, vViewPosition.z);
    vec3 slab = vec3(0.20, 0.205, 0.21) * (0.82 + 0.3 * noise(place * 0.8)) * (1.0 - 0.3 * joint) * fleck_(place, vViewPosition.z);
    float curb = 1.0 - smoothstep(0.16, 0.2, abs(along.x) - road.x);
    slab *= mix(vec3(1.0), blend_(place, ${SKIN.rough}.0, 0.6), 0.7) * (0.8 + 0.4 * stains(place));
    diffuseColor.rgb = mix(slab, vec3(0.33) * (0.75 + 0.4 * noise(along * vec2(9.0, 1.7))), road.x > 0.0 ? curb : 0.0);`,
  zebra: `
    float bar = line(mod(along.x, 0.9) - 0.45, 0.225);
    if (road.x > 0.5) bar = 1.0;
    float worn = smoothstep(0.25, 0.8, dot(shot_(place, ${SKIN.asphalt}.0), vec3(0.3)) * 0.55 + 0.55 * noise(place * 0.9) + 0.2 * noise(place * 5.0) - 0.05);
    diffuseColor.rgb = mix(tarmac(place, vViewPosition.z), vec3(0.60, 0.595, 0.57) * (0.84 + 0.16 * noise(place * 7.0)), bar * mix(0.16, 0.95, worn));`,
};
/** 道や歩道を塗る材質。両面を描く。 */
export const surface = (name) => Object.assign(paint(name), { side: THREE.DoubleSide });
const paint = (name) => detail(new THREE.MeshStandardMaterial(name === "road" || name === "zebra" ? { ...flat, roughness: 0.78 } : flat), `ground-${name}`, name === "base" ? {
  head: "attribute float aGreen, aBusy; varying float green, busy;", vertex: "green = aGreen; busy = aBusy;", pars: `varying float green, busy;${LINE}${PIT}`, paint: `if (pit_(local.xz)) discard;${PAINT.base}`, bump: ROUGH, shade: BOUNCE, uniforms: { ...PHOTOS, ...pit },
} : {
  head: "attribute vec2 aAlong; attribute vec4 aRoad; attribute vec3 aEnds; varying vec2 along; varying vec4 road; varying vec3 ends;",
  vertex: "along = aAlong; road = aRoad; ends = aEnds;",
  tail: OVERLAY,
  pars: `varying vec2 along; varying vec4 road; varying vec3 ends;${LINE}`,
  paint: `vec2 place = local.xz;${PAINT[name]}`,
  bump: ROUGH,
  uniforms: PHOTOS,
  shade: BOUNCE,
});

/**
 * 折れ線の角を丸める。道の中心線は、地図の頂点を直線でつないだだけで、曲がり角が角張る。
 * 頂点の両側 reach (m) まで（隣の頂点までの 45% を超えない）から、頂点を制御点とする曲線を引く。両端は動かさない。
 */
const CORNER = 7;
function round(points, reach = CORNER) {
  if (points.length < 3) return points;
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const [a, v, c] = [points[i - 1], points[i], points[i + 1]];
    const l1 = Math.hypot(a[0] - v[0], a[1] - v[1]), l2 = Math.hypot(c[0] - v[0], c[1] - v[1]);
    if (l1 < 1e-6 || l2 < 1e-6) { out.push(v); continue; }
    const u1 = [(a[0] - v[0]) / l1, (a[1] - v[1]) / l1], u2 = [(c[0] - v[0]) / l2, (c[1] - v[1]) / l2];
    const turn = Math.PI - Math.acos(Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1])));
    const d = Math.min(reach, l1 * 0.45, l2 * 0.45);
    if (turn < 0.1 || d < 0.3) { out.push(v); continue; } // ほぼ直線
    const from = [v[0] + u1[0] * d, v[1] + u1[1] * d], to = [v[0] + u2[0] * d, v[1] + u2[1] * d], n = Math.max(2, Math.ceil(turn / 0.2));
    for (let k = 0; k <= n; k++) {
      const t = k / n, s = 1 - t;
      out.push([s * s * from[0] + 2 * s * t * v[0] + t * t * to[0], s * s * from[1] + 2 * s * t * v[1] + t * t * to[1]]);
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

/**
 * 道は区切りごとに別の線になっていて、その端は交差点とみなされ、手前の白線が消える (trim)。
 * まっすぐ続く相手があり、ほかに交わる道がどれも細い端では、白線を消さない。roads は { points, width, trim: [始点, 終点] } の並びで、trim を書き換える。
 */
export function through(roads) {
  const SIZE = 2, ends = new Map(), key = (x, z) => `${Math.floor(x / SIZE)},${Math.floor(z / SIZE)}`;
  const all = roads.flatMap((road) => [0, 1].map((side) => {
    const n = road.points.length - 1, at = road.points[side ? n : 0], next = road.points[side ? n - 1 : 1], l = Math.hypot(next[0] - at[0], next[1] - at[1]) || 1;
    return { road, side, at, way: [(next[0] - at[0]) / l, (next[1] - at[1]) / l] }; // way は、端から道の内側へ向く
  }));
  for (const end of all) {
    const k = key(...end.at);
    if (!ends.has(k)) ends.set(k, []);
    ends.get(k).push(end);
  }
  const clear = all.filter((end) => {
    if (!end.road.trim[end.side]) return false;
    const [x, z] = end.at, near = [];
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) for (const o of ends.get(key(x + i * SIZE, z + k * SIZE)) ?? []) if (o.road !== end.road && Math.hypot(o.at[0] - x, o.at[1] - z) < 1.3) near.push(o);
    const ahead = near.find((o) => o.way[0] * end.way[0] + o.way[1] * end.way[1] < -0.86 && Math.abs(o.road.width - end.road.width) < 2);
    return ahead && near.every((o) => o === ahead || o.road.width < end.road.width - 0.5);
  });
  for (const { road, side } of clear) road.trim[side] = 0; // 調べ終えてから消す
}

const BLOCK = 1200; // 道路をまとめて描く区画の大きさ (m)。見えない区画は描かずに済む
/** 帯状の面を集めて、区画ごとに1つのメッシュにする。 */
export class Ribbons {
  blocks = new Map();
  constructor(terrain, size = BLOCK) { Object.assign(this, { terrain, size }); }

  /** heights は、橋のように地面から離れる道の、点ごとの標高。 */
  add(corners, width, road, trim = [0, 0], heights = null) {
    if (!heights) corners = round(corners);
    const points = [[...corners[0], heights?.[0]]]; // 地形に沿うように、格子と同じ間隔に区切る
    for (let i = 1; i < corners.length; i++) {
      const [p, q] = [corners[i - 1], corners[i]], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / this.terrain.cell));
      for (let k = 1; k <= n; k++) points.push([p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n, heights && heights[i - 1] + ((heights[i] - heights[i - 1]) * k) / n]);
    }
    const key = `${Math.floor(points[0][0] / this.size)},${Math.floor(points[0][1] / this.size)}`;
    if (!this.blocks.has(key)) this.blocks.set(key, { position: [], normal: [], along: [], road: [], ends: [], index: [] });
    const block = this.blocks.get(key), base = block.position.length / 3, last = points.length - 1;
    const distance = [0];
    for (let i = 1; i <= last; i++) distance.push(distance[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    points.forEach(([x, z, y], i) => {
      const a = points[Math.max(0, i - 1)], b = points[i], c = points[Math.min(last, i + 1)];
      const d1 = i ? Math.atan2(b[0] - a[0], b[1] - a[1]) : Math.atan2(c[0] - b[0], c[1] - b[1]);
      const d2 = i < last ? Math.atan2(c[0] - b[0], c[1] - b[1]) : d1;
      const bend = Math.atan2(Math.sin(d2 - d1), Math.cos(d2 - d1)) / 2;
      const reach = width / 2 / Math.max(0.5, Math.cos(bend)), angle = d1 + bend;
      for (const side of [1, -1]) {
        const px = x + Math.cos(angle) * reach * side, pz = z - Math.sin(angle) * reach * side;
        block.position.push(px, heights ? y : GROUND + this.terrain.at(px, pz), pz);
        block.normal.push(...(heights ? [0, 1, 0] : this.terrain.normal(px, pz)));
        block.along.push((width / 2) * side, distance[i]);
        block.road.push(...road);
        block.ends.push(distance[last], ...trim);
      }
      if (i) {
        const n = base + i * 2;
        block.index.push(n - 2, n - 1, n, n, n - 1, n + 1);
      }
    });
  }

  build(name, order, material) {
    return [...this.blocks.values()].map((block) => {
      const geometry = new THREE.BufferGeometry();
      for (const [key, list, size] of [["position", block.position, 3], ["normal", block.normal, 3], ["aAlong", block.along, 2], ["aRoad", block.road, 4], ["aEnds", block.ends, 3]]) geometry.setAttribute(key, new THREE.Float32BufferAttribute(list, size));
      geometry.setIndex(block.index);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.renderOrder = order;
      mesh.receiveShadow = true;
      return mesh;
    });
  }
}

const CELL = 8;
const WAY = 16, MARGIN = 4; // 道の区間を探すマス目の大きさと、道の外側を調べられる幅 (m)
const TILE = 64; // 地面を分けて描く区画の、格子の数
const STEP = 4, WIDE = 2; // 遠くの地面の、格子の粗さと、1つにまとめる区画の数（縦横）
const SKIRT = 12; // 遠くの地面の縁を垂らして、細かさの違う所にすき間を見せない (m)
const DOWNTOWN = [150, 320]; // 駅からこの距離 (m) までは舗装だけにし、次の距離までに、砂利や土を混ぜていく
export class Ground {
  /** centers は、駅の位置 { x, z }。 */
  constructor(...parts) { this.steps = this.#build(...parts); }
  /** 作るのに時間がかかるので、区切りごとに中断できるようにする。steps を最後まで進めてから使う。 */
  *#build(world, { roads, zebras }, water, clear, terrain, centers, built = () => false) {
    Object.assign(this, { world, terrain, centers, tiles: new Map(), blocks: new Map() });
    this.taken = new Set(); // 車道が通るマス目
    this.ways = new Map(); // 道の区間を、近くのマス目から引く表
    const walks = new Ribbons(terrain), lanes = new Ribbons(terrain), marks = new Ribbons(terrain);
    const pieces = [];
    for (const [kind, w, count, oneway, a, b, ...steps] of roads) {
      if (pieces.length % 64 === 0) yield;
      const whole = [];
      let x = 0, z = 0;
      for (let i = 0; i < steps.length; i += 2) whole.push([(x += steps[i]) / 10, (z += steps[i + 1]) / 10]);
      if (whole.some(([p, q]) => built(p, q))) { // 駅舎の下を通る道は、そこで切る
        let run = [];
        const runs = [run];
        for (const p of whole) { if (built(...p)) { if (run.length) runs.push((run = [])); } else run.push(p); }
        for (const part of runs) if (part.length > 1) pieces.push([kind, w, count, oneway, a, b, part]);
        continue;
      }
      pieces.push([kind, w, count, oneway, a, b, whole]);
    }
    const marked = pieces.filter((p) => p[0]).map((p) => ({ piece: p, points: p[6], width: p[1] / 10, trim: [p[4], p[5]] }));
    through(marked);
    for (const { piece, trim } of marked) [piece[4], piece[5]] = trim;
    for (const [kind, w, count, oneway, a, b, points] of pieces) {
      yield;
      const width = w / 10;
      this.pave(points, width / 2 + (kind === 2 ? 2.4 : 0));
      if (kind === 0) {
        walks.add(points, width, [0, 0, 0, 0]);
        continue;
      }
      if (kind === 2) walks.add(points, width + 4.8, [width / 2, 0, 0, 0]);
      const inset = kind === 2 ? 0.45 : width >= 4.5 ? 0.7 : 0;
      lanes.add(points, width, [width / 2, count, inset, oneway], [a / 10, b / 10]);
      points.forEach((p, i) => {
        if (!i) return;
        const q = points[i - 1], parts = Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / 4);
        for (let k = 0; k <= parts; k++) this.taken.add(this.cell(q[0] + ((p[0] - q[0]) * k) / parts, q[1] + ((p[1] - q[1]) * k) / parts));
      });
    }
    for (const [x, z, turn, w, oneway] of zebras) {
      const angle = turn / 1000, width = w / 10;
      const at = (forward, side) => [x / 10 + Math.sin(angle) * forward + Math.cos(angle) * side, z / 10 + Math.cos(angle) * forward - Math.sin(angle) * side];
      marks.add([at(-1.6, 0), at(1.6, 0)], width - 0.8, [0, 0, 0, 0]);
      // 停止線。左側通行なので、進む向きの左半分に引く
      const span = oneway ? width - 1 : width / 2 - 0.6, middle = oneway ? 0 : width / 4;
      marks.add([at(-4.2, middle), at(-3.8, middle)], span, [1, 0, 0, 0]);
      if (!oneway) marks.add([at(3.8, -middle), at(4.2, -middle)], span, [1, 0, 0, 0]);
    }
    this.base = paint("base");
    this.depth = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 });
    this.depth.onBeforeCompile = (shader) => { // 地下街への降り口をあける
      Object.assign(shader.uniforms, pit);
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vPlace;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvPlace = position.xz;");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec2 vPlace;${PIT}`).replace("#include <color_fragment>", "#include <color_fragment>\nif (pit_(vPlace)) discard;");
    };
    this.faces = [];
    for (let k = 0; k < TILE; k++) for (let i = 0; i < TILE; i++) {
      const n = k * (TILE + 1) + i, below = n + TILE + 1;
      this.faces.push(n, below, n + 1, n + 1, below, below + 1); // terrain.at の補間と同じ対角線で分ける
    }
    this.faces = new THREE.BufferAttribute(new Uint16Array(this.faces), 1);
    // 遠くの地面。細かい地面と重なる区画だけを抜いた、組み合わせごとの三角形
    const S = TILE / STEP + 3;
    this.masks = Array.from({ length: 1 << (WIDE * WIDE) }, (_, mask) => {
      const list = [];
      for (let q = 0; q < WIDE * WIDE; q++) if (!(mask >> q & 1)) for (let k = 0; k < S - 1; k++) for (let i = 0; i < S - 1; i++) {
        const n = q * S * S + k * S + i, below = n + S;
        list.push(n, below, n + 1, n + 1, below, below + 1);
      }
      return new THREE.BufferAttribute(new Uint16Array(list), 1);
    });
    this.looks = { walk: surface("walk"), road: surface("road"), zebra: surface("zebra") };
    const layers = [];
    for (const [ribbons, look, height] of [[walks, "walk", -0.6], [lanes, "road", -0.5], [marks, "zebra", -0.4]]) { layers.push(...ribbons.build(look, height, this.looks[look])); yield; }
    const river = water.build((x, z) => this.hasRoad(x, z) || clear.hit(x, z, terrain.at(x, z) + GROUND, terrain.at(x, z) + 2, 3.4), terrain);
    world.add(...layers, ...river);
    this.materials = [this.base, ...new Set([...layers, ...river].map((mesh) => mesh.material))];
  }

  /** 格子の区画 (a, c) の地面。色を塗る面と、先に奥行きだけを書く面。 */
  #tile(a, c) {
    const { terrain } = this, { cell } = terrain, side = TILE + 1, position = new Float32Array(side * side * 3), normal = new Float32Array(side * side * 3), green = new Float32Array(side * side), busy = new Float32Array(side * side), [near, far] = DOWNTOWN;
    for (let k = 0, n = 0; k < side; k++) for (let i = 0; i < side; i++, n++) {
      const u = a * TILE + i, v = c * TILE + k, dx = terrain.node(u + 1, v) - terrain.node(u - 1, v), dz = terrain.node(u, v + 1) - terrain.node(u, v - 1), l = Math.hypot(dx, 2 * cell, dz);
      position.set([terrain.x + u * cell, terrain.node(u, v) + GROUND, terrain.z + v * cell], n * 3);
      normal.set([-dx / l, (2 * cell) / l, -dz / l], n * 3);
      const away = Math.min(...this.centers.map((p) => Math.hypot(p.x - terrain.x - u * cell, p.z - terrain.z - v * cell)));
      busy[n] = Math.min(1, Math.max(0, (far - away) / (far - near)));
      green[n] = terrain.plant(terrain.x + u * cell, terrain.z + v * cell) ? 1 : 0;
    }
    const geometry = new THREE.BufferGeometry();
    for (const [name, list, size] of [["position", position, 3], ["normal", normal, 3], ["aGreen", green, 1], ["aBusy", busy, 1]]) geometry.setAttribute(name, new THREE.BufferAttribute(list, size));
    geometry.setIndex(this.faces);
    const base = new THREE.Mesh(geometry, this.base), depth = new THREE.Mesh(geometry, this.depth);
    depth.renderOrder = -0.95;
    base.renderOrder = -0.9;
    base.receiveShadow = true;
    this.world.add(depth, base);
    return { geometry, meshes: [depth, base] };
  }

  /** 遠くの地面。区画 WIDE × WIDE 個分を、粗い格子で1つにまとめる。 */
  #block(a, c) {
    const { terrain } = this, { cell } = terrain, S = TILE / STEP + 3, count = WIDE * WIDE * S * S, position = new Float32Array(count * 3), normal = new Float32Array(count * 3), green = new Float32Array(count), busy = new Float32Array(count), [near, far] = DOWNTOWN;
    let n = 0;
    for (let q = 0; q < WIDE * WIDE; q++) for (let k = 0; k < S; k++) for (let i = 0; i < S; i++, n++) {
      const [p, r] = [i, k].map((v) => Math.min(S - 3, Math.max(0, v - 1))), edge = i !== p + 1 || k !== r + 1;
      const u = (a * WIDE + (q % WIDE)) * TILE + p * STEP, v = (c * WIDE + Math.floor(q / WIDE)) * TILE + r * STEP, x = terrain.x + u * cell, z = terrain.z + v * cell;
      const dx = terrain.node(u + 2, v) - terrain.node(u - 2, v), dz = terrain.node(u, v + 2) - terrain.node(u, v - 2), l = Math.hypot(dx, 4 * cell, dz);
      position.set([x, terrain.node(u, v) + GROUND - (edge ? SKIRT : 0), z], n * 3);
      normal.set([-dx / l, (4 * cell) / l, -dz / l], n * 3);
      busy[n] = Math.min(1, Math.max(0, (far - Math.min(...this.centers.map((s) => Math.hypot(s.x - x, s.z - z)))) / (far - near)));
      green[n] = terrain.plant(x, z) ? 1 : 0;
    }
    const geometry = new THREE.BufferGeometry();
    for (const [name, list, size] of [["position", position, 3], ["normal", normal, 3], ["aGreen", green, 1], ["aBusy", busy, 1]]) geometry.setAttribute(name, new THREE.BufferAttribute(list, size));
    geometry.setIndex(this.masks[0]);
    const base = new THREE.Mesh(geometry, this.base), depth = new THREE.Mesh(geometry, this.depth);
    depth.renderOrder = -0.95;
    base.renderOrder = -0.9;
    this.world.add(depth, base);
    return { a, c, geometry, meshes: [depth, base] };
  }

  /** sight が SIGHT より遠いとき、細かい地面の外側を遠くの地面で埋める。 */
  #beyond(x, z, sight, budget) {
    const { terrain, tiles, blocks } = this, size = TILE * terrain.cell * WIDE, shown = sight > SIGHT, reach = sight + size;
    const away = (a, c) => Math.hypot(terrain.x + (a + 0.5) * size - x, terrain.z + (c + 0.5) * size - z);
    if (shown) {
      const ci = Math.floor((x - terrain.x) / size), ck = Math.floor((z - terrain.z) / size), n = Math.ceil(reach / size), missing = [];
      for (let a = ci - n; a <= ci + n; a++) for (let c = ck - n; c <= ck + n; c++) if (away(a, c) < reach && !blocks.has(`${a},${c}`)) missing.push([away(a, c), a, c]);
      missing.sort((p, q) => p[0] - q[0]);
      for (const [, a, c] of missing.slice(0, budget * 6)) blocks.set(`${a},${c}`, this.#block(a, c));
    }
    for (const [key, { a, c, geometry, meshes }] of blocks) {
      const d = away(a, c);
      if (d > reach + size * 6) {
        for (const mesh of meshes) mesh.removeFromParent();
        geometry.setIndex(null); // 三角形は、ほかの区画と共有している
        geometry.dispose();
        blocks.delete(key);
        continue;
      }
      let mask = 0;
      for (let q = 0; q < WIDE * WIDE; q++) if (tiles.has(`${a * WIDE + (q % WIDE)},${c * WIDE + Math.floor(q / WIDE)}`)) mask |= 1 << q;
      const visible = shown && d < reach && mask < this.masks.length - 1;
      for (const mesh of meshes) mesh.visible = visible;
      if (visible && geometry.index !== this.masks[mask]) geometry.setIndex(this.masks[mask]);
    }
  }

  /** (x, z) から見える範囲の地面をそろえる。budget は、1回に作る区画の数、sight は見える距離 (m)。 */
  update({ x, z }, budget = 2, sight = SIGHT) {
    const { terrain, tiles } = this, size = TILE * terrain.cell, reach = SIGHT + size;
    const away = (a, c) => Math.hypot(terrain.x + (a + 0.5) * size - x, terrain.z + (c + 0.5) * size - z);
    for (const [key, { a, c, geometry, meshes }] of tiles) if (away(a, c) > reach + size) {
      for (const mesh of meshes) mesh.removeFromParent();
      geometry.dispose();
      tiles.delete(key);
    }
    const ci = Math.floor((x - terrain.x) / size), ck = Math.floor((z - terrain.z) / size), n = Math.ceil(reach / size), missing = [];
    for (let a = ci - n; a <= ci + n; a++) for (let c = ck - n; c <= ck + n; c++) if (away(a, c) < reach && !tiles.has(`${a},${c}`)) missing.push([away(a, c), a, c]);
    missing.sort((p, q) => p[0] - q[0]);
    for (const [, a, c] of missing.slice(0, budget)) tiles.set(`${a},${c}`, { a, c, ...this.#tile(a, c) });
    this.#beyond(x, z, sight, budget);
  }

  /** 外側の地形が届いたとき、形の変わる区画だけを捨てて、作り直させる。changed は、緑でなくなった点。 */
  refresh(changed = []) {
    const { terrain } = this, parts = [0, 0.25, 0.5, 0.75, 1];
    for (const [list, size] of [[this.tiles, TILE * terrain.cell], [this.blocks, TILE * terrain.cell * WIDE]]) {
      const touched = new Set(changed.map(([x, z]) => `${Math.floor((x - terrain.x) / size)},${Math.floor((z - terrain.z) / size)}`));
      for (const [key, { a, c, geometry, meshes }] of list) {
        if (!touched.has(key) && parts.every((s) => parts.every((t) => terrain.fine(terrain.x + (a + s) * size, terrain.z + (c + t) * size)))) continue;
        for (const mesh of meshes) mesh.removeFromParent();
        geometry.setIndex(null); // 三角形は、ほかの区画と共有している
        geometry.dispose();
        list.delete(key);
      }
    }
  }

  /** 道の区間を、onRoad で探せるように登録する。half は、歩道を含む幅の半分。 */
  pave(points, half) {
    for (let i = 1; i < points.length; i++) {
      const [p, q] = [points[i - 1], points[i]], far = half + MARGIN, from = [0, 1].map((k) => Math.floor((Math.min(p[k], q[k]) - far) / WAY)), to = [0, 1].map((k) => Math.floor((Math.max(p[k], q[k]) + far) / WAY));
      for (let a = from[0]; a <= to[0]; a++) for (let c = from[1]; c <= to[1]; c++) {
        const key = a * 65536 + c;
        if (!this.ways.has(key)) this.ways.set(key, []);
        this.ways.get(key).push([p, q, half]);
      }
    }
  }

  /** 歩道を含む道の端から gap (m) 以内か。gap は MARGIN まで。 */
  onRoad(x, z, gap = 0) {
    return (this.ways.get(Math.floor(x / WAY) * 65536 + Math.floor(z / WAY)) ?? []).some(([p, q, half]) => {
      const dx = q[0] - p[0], dz = q[1] - p[1], t = Math.min(1, Math.max(0, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(p[0] + dx * t - x, p[1] + dz * t - z) < half + gap;
    });
  }

  cell(x, z) { return `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`; }

  /** その場所に車道が通っているか。 */
  hasRoad(x, z) { return this.taken.has(this.cell(x, z)); }
}
