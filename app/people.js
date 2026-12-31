// ホームで電車を待つ人と、駅前・歩道にいる人。数種類の形を使い回し、服の色・背丈・向きを変える。
// 形は x = 左右、y = 上、z = 前。足元が原点。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { beside } from "./clear.js?v=89";
import { centers } from "./gates.js?v=89";
import { seeded } from "./site.js?v=89";

const TOP = 1.1, GROUND = -0.6; // ホームの高さと、地面の高さ
const SHOWN = 280, NEAR = 45; // 描く距離と、細かい形にする距離 (m)
const MOST = { near: 90, far: 260 }; // 1種類あたりの人数の上限
const FRONT = 230, AREA = 400; // 駅前とする範囲と、駅と一緒に作る範囲（駅の中心から、m）
const SPARSE = 130; // 駅から離れた歩道で、人を置く間隔 (m)
// ホームで待つ人数。乗降客の多さに合わせる
const CROWD = { 登戸: 54, 宿河原: 16, 久地: 14, 津田山: 12, 武蔵溝ノ口: 58, 武蔵新城: 32, 武蔵中原: 34, 武蔵小杉: 66, 向河原: 20, 平間: 18, 鹿島田: 32, 矢向: 18, 尻手: 16, 川崎: 76 };

// ---------- 形 ----------
const SKIN = "#d9a887", TOPS = 1, BOTTOMS = 2; // 部品の色。TOPS と BOTTOMS は、人ごとに変える上着とズボンの色

/** 点 [x, y, z, 横の半径, 奥の半径] を順につないだ、丸みのある筒。 */
function tube(path, sides, tint) {
  const position = [], index = [], n = path.length, t = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3();
  path.forEach(([x, y, z, rx, rz], i) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)];
    t.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    u.set(1, 0, 0).addScaledVector(t, -t.x).normalize();
    v.crossVectors(t, u);
    for (let k = 0; k < sides; k++) {
      const c = Math.cos((k / sides) * Math.PI * 2) * rx, s = Math.sin((k / sides) * Math.PI * 2) * rz;
      position.push(x + u.x * c + v.x * s, y + u.y * c + v.y * s, z + u.z * c + v.z * s);
      if (i) index.push(...[[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]].map(([up, on]) => (i - 1 + up) * sides + ((k + on) % sides)));
    }
  });
  for (const [ring, flip] of [[0, true], [n - 1, false]]) { // 両端をふさぐ
    for (let k = 1; k < sides - 1; k++) index.push(ring * sides, ring * sides + (flip ? k + 1 : k), ring * sides + (flip ? k : k + 1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return dye(g, tint);
}
function dye(g, tint) {
  const c = new THREE.Color(typeof tint === "string" ? tint : "#fff"), part = typeof tint === "string" ? 0 : tint, { count } = g.attributes.position;
  g.deleteAttribute("uv");
  g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [c.r, c.g, c.b]).flat(), 3));
  g.setAttribute("part", new THREE.Float32BufferAttribute(new Float32Array(count).fill(part), 1));
  return g;
}
const box = (w, h, d, x, y, z, tint, lean = 0) => dye(new THREE.BoxGeometry(w, h, d).rotateX(lean).translate(x, y, z), tint);

/**
 * 1人分。fine は細かい形か。
 * legs: "trousers" か "skirt"、hem: 上着の裾の高さ、hair: "short" "bob" "long"、bag: "case" "back" "tote"、phone: スマートフォンを見ているか、tie: ワイシャツとネクタイ
 */
function person({ legs, hem, hair, bag, phone, tie, dark = "#1d1916", shoes = "#1c1b1c" }, fine) {
  const N = fine ? 10 : 5, n = fine ? 7 : 4, parts = [], add = (path, sides, tint) => parts.push(tube(path, sides, tint));
  const skirt = legs === "skirt";
  for (const s of [-1, 1]) {
    const x = s * 0.085, w = skirt ? 0.72 : 1; // スカートの下は、細い素足
    add([[x, 0.05, -0.1, 0.03, 0.03], [x, 0.05, -0.05, 0.044, 0.048], [x, 0.045, 0.05, 0.048, 0.044], [x, 0.032, 0.13, 0.044, 0.03], [x, 0.028, 0.165, 0.022, 0.018]], n, shoes);
    add([[x, 0.05, -0.03, 0.055 * w, 0.06 * w], [x, 0.26, -0.03, 0.062 * w, 0.07 * w], [x, 0.48, 0, 0.066 * w, 0.072 * w], [x, 0.72, 0, 0.082, 0.09], [x * 0.9, 0.84, 0, 0.082, 0.088], [x * 0.7, 0.93, 0, 0.06, 0.06]], n, skirt ? "#3a2f2c" : BOTTOMS);
  }
  if (skirt) add([[0, 0.5, 0, 0.19, 0.16], [0, 0.7, 0, 0.18, 0.145], [0, 0.88, 0, 0.158, 0.115], [0, 1, 0, 0.13, 0.09]], N, BOTTOMS);
  // 胴。肩の丸みから首元まで
  const coat = hem < 0.8 ? [[0, hem, 0, 0.2, 0.155], [0, 0.8, 0, 0.187, 0.135]] : [[0, hem, 0, 0.183, 0.132]]; // 裾は、太ももが出ない太さにする
  add([...coat, [0, 0.96, 0, 0.164, 0.117], [0, 1.08, 0, 0.146, 0.1], [0, 1.22, 0, 0.162, 0.112], [0, 1.33, 0, 0.176, 0.108], [0, 1.4, -0.005, 0.158, 0.088], [0, 1.445, -0.008, 0.1, 0.068], [0, 1.47, -0.005, 0.062, 0.058]], N, TOPS);
  if (tie) {
    add([[0, 1.16, 0.094, 0.012, 0.014], [0, 1.32, 0.096, 0.036, 0.016], [0, 1.44, 0.056, 0.046, 0.02]], 4, "#eef0f1");
    add([[0, 1.15, 0.1, 0.01, 0.014], [0, 1.3, 0.104, 0.016, 0.016], [0, 1.43, 0.066, 0.01, 0.018]], 4, "#5a2430");
  }
  // 腕。phone なら、両手を胸の前へ上げる
  for (const s of [-1, 1]) {
    const up = phone && (s > 0 || bag !== "case");
    const elbow = up ? [s * 0.225, 1.13, -0.03] : [s * 0.232, 1.12, -0.035], wrist = up ? [s * 0.075, 1.16, 0.205] : [s * 0.236, 0.88, 0.03];
    const tip = up ? [s * 0.03, 1.2, 0.27] : [s * 0.228, 0.79, 0.055];
    add([[s * 0.1, 1.405, -0.005, 0.03, 0.045], [s * 0.165, 1.385, -0.006, 0.04, 0.056], [s * 0.202, 1.33, -0.01, 0.046, 0.056], [s * 0.218, 1.23, -0.02, 0.046, 0.052], [...elbow, 0.044, 0.048], [...elbow.map((v, i) => (v + wrist[i]) / 2), 0.04, 0.042], [...wrist, 0.032, 0.036]], n, TOPS);
    add([[...wrist, 0.024, 0.028], [...wrist.map((v, i) => (v + tip[i]) / 2), 0.03, 0.04], [...tip, 0.016, 0.022]], fine ? 6 : 3, SKIN);
  }
  if (phone) parts.push(box(0.075, 0.15, 0.012, 0, 1.235, 0.275, "#14171a", -0.6));
  // 頭。スマートフォンを見ている人は、うつむく
  const head = [], onHead = (path, sides, tint) => head.push(tube(path, sides, tint));
  onHead([[0, 1.44, -0.01, 0.052, 0.054], [0, 1.5, 0, 0.05, 0.054], [0, 1.512, 0.02, 0.05, 0.062], [0, 1.55, 0.02, 0.069, 0.086], [0, 1.6, 0.012, 0.077, 0.094], [0, 1.65, 0.004, 0.074, 0.09], [0, 1.695, 0, 0.05, 0.06]], N, SKIN);
  const back = { short: [[0, 1.53, -0.045, 0.055, 0.045]], bob: [[0, 1.46, -0.035, 0.07, 0.055], [0, 1.5, -0.034, 0.092, 0.07]], long: [[0, 1.28, -0.105, 0.05, 0.02], [0, 1.38, -0.1, 0.09, 0.036], [0, 1.48, -0.06, 0.092, 0.056]] }[hair];
  onHead([...back, [0, 1.57, -0.034, 0.085, 0.076], [0, 1.62, -0.014, 0.088, 0.096], [0, 1.67, -0.004, 0.081, 0.1], [0, 1.71, 0, 0.056, 0.07], [0, 1.728, 0, 0.018, 0.022]], N, dark);
  if (fine) onHead([[0, 1.553, 0.1, 0.01, 0.008], [0, 1.567, 0.108, 0.012, 0.012], [0, 1.6, 0.1, 0.007, 0.007]], 4, SKIN); // 鼻
  if (phone) for (const g of head) g.translate(0, -1.46, 0).rotateX(0.38).translate(0, 1.46, 0.01);
  parts.push(...head);

  if (bag === "case") {
    parts.push(box(0.08, 0.27, 0.38, -0.235, 0.58, 0.055, "#2b2320"));
    if (fine) parts.push(box(0.025, 0.07, 0.13, -0.235, 0.745, 0.055, "#1d1816"));
  }
  if (bag === "tote") {
    parts.push(box(0.1, 0.27, 0.34, 0.285, 0.88, -0.02, "#8a6a4c"));
    if (fine) add([[0.27, 1, -0.14, 0.01, 0.01], [0.205, 1.41, -0.05, 0.012, 0.012], [0.27, 1, 0.1, 0.01, 0.01]], 4, "#6d523a");
  }
  if (bag === "back") {
    add([[0, 0.98, -0.155, 0.1, 0.04], [0, 1.01, -0.175, 0.135, 0.075], [0, 1.18, -0.185, 0.14, 0.085], [0, 1.35, -0.165, 0.12, 0.065], [0, 1.4, -0.14, 0.06, 0.03]], N, "#2a3036");
    if (fine) for (const s of [-1, 1]) add([[s * 0.1, 1.38, -0.12, 0.02, 0.012], [s * 0.105, 1.44, -0.01, 0.02, 0.012], [s * 0.11, 1.33, 0.103, 0.02, 0.012], [s * 0.125, 1.12, 0.09, 0.02, 0.012]], 4, "#2a3036");
  }
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}
const KINDS = [
  { legs: "trousers", hem: 0.8, hair: "short", bag: "case", tie: true }, // 背広
  { legs: "trousers", hem: 0.86, hair: "short", bag: "back", phone: true, shoes: "#d9dad6" },
  { legs: "skirt", hem: 0.94, hair: "long", bag: "tote", dark: "#2f211a" },
  { legs: "trousers", hem: 0.6, hair: "bob", phone: true }, // 長い上着
  { legs: "trousers", hem: 0.84, hair: "short", dark: "#6f6c68" }, // 年配の人
  { legs: "trousers", hem: 0.84, hair: "long", bag: "tote", phone: true, dark: "#45301f", shoes: "#c9c4ba" },
];
const SUITS = ["#1b2130", "#23262b", "#3a3d42", "#2b2f3d"], JACKETS = ["#23272e", "#5b6b7c", "#dad7cf", "#7d8a6c", "#8f3f3a", "#c8b698", "#3f5f88", "#ececea", "#b07a86", "#4b4f4a", "#d1a84a"], PANTS = ["#22252b", "#2d3a55", "#4a5a78", "#6b665d", "#a39a88", "#38393b"];

/** 人ごとの上着とズボンの色を、頂点の色に掛ける。 */
function cloth() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float part;\nattribute vec3 upper, lower;")
      .replace("#include <color_vertex>", "#include <color_vertex>\nvColor *= part < 0.5 ? vec3(1.0) : part < 1.5 ? upper : lower;");
  };
  material.customProgramCacheKey = () => "cloth";
  return material;
}

export class People {
  constructor(world, site) {
    Object.assign(this, { site, lists: new Map(), last: null });
    const material = cloth();
    this.materials = [material];
    this.meshes = KINDS.map((kind) => ["near", "far"].map((level) => {
      const geometry = person(kind, level === "near"), most = MOST[level], mesh = new THREE.InstancedMesh(geometry, material, most);
      for (const name of ["upper", "lower"]) geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3));
      mesh.count = 0;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false; // まわりの人だけを入れてある
      world.add(mesh);
      return mesh;
    }));
    this.dummy = new THREE.Object3D();
    this.lists.set("street", this.#street());
  }

  /** 1人。yaw は向き。色と形は rng で決まる。 */
  #one(rng, x, y, z, yaw) {
    const kind = Math.floor(rng() * KINDS.length), pick = (list) => new THREE.Color(list[Math.floor(rng() * list.length)]).multiplyScalar(0.85 + rng() * 0.3);
    const suit = KINDS[kind].tie ? pick(SUITS) : null;
    return { x, y, z, yaw, kind, size: 0.93 + rng() * 0.13 - (KINDS[kind].hair === "short" ? 0 : 0.05), upper: suit ?? pick(JACKETS), lower: suit ?? pick(PANTS) };
  }

  /** 駅のホームで待つ人。扉の両脇に並び、残りはホームに散らばる。 */
  #platform(station, { lines, route } = this.site) {
    const rng = seeded(100 + station.i + lines.cars), out = [];
    const isTrack = (spec) => typeof spec !== "number" && spec[0] !== "within";
    const faces = station.platforms.flatMap((p) => [[p.left, -1], [p.right, 1]].filter(([spec]) => isTrack(spec)).map(([spec, inward]) => ({ p, spec, inward })));
    for (const { p, spec, inward } of faces) {
      const doors = centers(spec[0] === "down" ? station.down : 0, lines.cars).filter((z) => z > p.from + 3 && z < p.to - 3), goal = Math.round((station.crowd ?? CROWD[station.name]) / faces.length), rows = goal > 20 ? 3 : 2;
      let count = 0;
      for (let tries = 0; count < goal && tries < goal * 12; tries++) {
        const queue = doors.length && rng() < 0.75, row = Math.floor(rng() ** 1.6 * rows);
        const z = queue ? doors[Math.floor(rng() * doors.length)] + (rng() < 0.5 ? -1 : 1) * 0.72 + (rng() - 0.5) * 0.16 : p.from + 3 + rng() * (p.to - p.from - 6), s = station.middle + z;
        const edge = lines.edge(spec, s), d = edge + inward * (queue ? 1.68 + row * 0.72 + rng() * 0.12 : 1.6 + rng() * 5);
        if (!this.#open(lines, station, p, z, d) || out.some((o) => Math.hypot(o.s - s, o.d - d) < 0.58)) continue;
        const { x, z: wz, h } = beside(route, s, d), track = route.angle(s) - inward * (Math.PI / 2); // 線路を向く
        out.push({ ...this.#one(rng, x, h + TOP, wz, track + (queue ? (rng() - 0.5) * 0.5 : (rng() - 0.5) * 4)), s, d });
        count++;
      }
    }
    return out;
  }

  /** ホーム p の (z, d) に立てるか。寸法は stations.js の組み立てと同じ。 */
  #open(lines, station, p, z, d) {
    const s = station.middle + z, l = lines.edge(p.left, s), r = lines.edge(p.right, s), wide = l - r;
    const track = [p.left, p.right].map((spec) => typeof spec !== "number" && spec[0] !== "within"), island = track[0] && track[1];
    if (d > l - (track[0] ? 1.55 : 0.5) || d < r + (track[1] ? 1.55 : 0.5) || z < p.from + 1.5 || z > p.to - 1.5) return false;
    const spine = island ? (l + r) / 2 : track[0] ? r + 1.1 : l - 1.1; // 柱・ベンチ・自動販売機の列
    if (Math.abs(d - spine) < 0.7) return false;
    for (const [foot, head] of p.stairs ?? []) {
      if (z < Math.min(foot, head) - 1.4 || z > Math.max(foot, head) + 1.4) continue;
      const w = Math.min(3, island ? lines.edge(p.left, station.middle + foot) - lines.edge(p.right, station.middle + foot) - 5 : wide - 3.1), half = Math.max(0.7, w / 2);
      const middle = island ? (l + r) / 2 : track[0] ? r + half + 0.25 : l - half - 0.25;
      if (Math.abs(d - middle) < half + 0.42) return false;
    }
    // ホームに立つ駅名標。吊るしたものは下を通れる
    for (const at of p.standing ?? []) if (Math.abs(z - at) < 1.95 && [[track[0], l, -1], [track[1], r, 1]].some(([on, edge, inward]) => on && Math.abs(d - edge - inward * Math.min(2.2, wide * 0.45)) < 0.4)) return false;
    return true;
  }

  /** 道 road に沿って、およそ every (m) おきに人を置く。 */
  #walkers(rng, road, every, out, allowed) {
    const { kind, half, pts } = road, { site } = this;
    let next = every * rng();
    for (let i = 1; i < pts.length; i++) {
      const [p, q] = [pts[i - 1], pts[i]], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      for (; next < l; next += every * (0.4 + rng() * 1.2)) {
        const side = rng() < 0.5 ? -1 : 1, off = side * (kind === 2 ? half + 0.8 + rng() * 1.1 : kind === 1 ? half + 0.4 : rng() * Math.max(0, half - 0.4));
        const ux = (q[0] - p[0]) / l, uz = (q[1] - p[1]) / l, x = p[0] + ux * next + uz * off, z = p[1] + uz * next - ux * off, way = Math.atan2(ux, uz);
        const turn = rng() < 0.5 ? 0 : Math.PI, two = rng() < 0.3;
        for (const [along, yaw] of two ? [[-0.42, way + (rng() - 0.5) * 0.6], [0.42, way + Math.PI + (rng() - 0.5) * 0.6]] : [[0, way + turn + (rng() - 0.5) * 0.8]]) { // 向き合って話す2人か、1人
          const px = x + ux * along, pz = z + uz * along, one = this.#one(rng, px, 0, pz, yaw);
          if (!allowed(px, pz) || !site.free(px, pz, { road: 0.35, wall: 0.45, fence: 0.58, line: 1 })) continue;
          one.y = site.terrain.at(px, pz) + GROUND;
          out.push(one);
        }
      }
      next -= l;
    }
  }

  /** 駅から離れた、大きな道の歩道。沿線から見える所だけに置く。 */
  #street() {
    const { site } = this, out = [], { stations } = site.lines, centers = stations.map((t) => site.route.at(t.middle));
    site.roads.forEach((road, i) => {
      if (road.kind !== 2) return;
      this.#walkers(seeded(7000 + i), road, SPARSE, out, (x, z) => site.beside(x, z) && centers.every((c) => Math.hypot(c.x - x, c.z - z) > AREA));
    });
    return out;
  }

  /** 駅と駅前の人。group は組み上がった駅で、その部材にぶつかる人は置かない。 */
  #station(station, group) {
    const { site } = this, { x, z } = site.route.at(station.middle), every = 4500 / (CROWD[station.name] + 20), out = this.#platform(station);
    site.roads.forEach((road, i) => {
      if (road.pts.every(([a, b]) => Math.hypot(a - x, b - z) > AREA)) return;
      this.#walkers(seeded(9000 + i), road, road.kind === 1 ? every * 2 : every, out, (a, b) => Math.hypot(a - x, b - z) < FRONT);
      if (road.kind === 2) this.#walkers(seeded(8000 + i), road, SPARSE, out, (a, b) => { const l = Math.hypot(a - x, b - z); return l >= FRONT && l <= AREA; });
    });
    const rng = seeded(500 + station.i);
    for (const { x, y, z, yaw } of group.userData.crowd ?? []) out.push(this.#one(rng, x, y, z, yaw + (rng() - 0.5) * 0.8));
    return apartFrom(group, out);
  }

  /** (x, z) は自分の位置。platforms は、いま組み上がっている駅（番号 → 物）。 */
  update({ x, z }, platforms) {
    for (const [i, group] of platforms) if (!group.userData.later && !this.lists.has(i)) {
      const { halt } = group.userData; // 南武線でない路線の駅では、ホームの人だけを置く
      this.lists.set(i, halt ? apartFrom(group, this.#platform(halt.station, halt.ride)) : this.#station(this.site.lines.stations[i], group));
      this.last = null;
    }
    if (this.last && Math.hypot(this.last.x - x, this.last.z - z) < 10) return;
    this.last = { x, z };
    const count = this.meshes.map(() => [0, 0]), { dummy } = this;
    for (const list of this.lists.values()) for (const p of list) {
      const away = Math.hypot(p.x - x, p.z - z);
      if (away > SHOWN) continue;
      const level = away < NEAR ? 0 : 1, mesh = this.meshes[p.kind][level], i = count[p.kind][level];
      if (i >= mesh.instanceMatrix.count) continue;
      count[p.kind][level]++;
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.y = p.yaw;
      dummy.scale.setScalar(p.size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      p.upper.toArray(mesh.geometry.attributes.upper.array, i * 3);
      p.lower.toArray(mesh.geometry.attributes.lower.array, i * 3);
    }
    this.meshes.forEach((pair, kind) => pair.forEach((mesh, level) => {
      mesh.count = count[kind][level];
      mesh.visible = mesh.count > 0;
      for (const a of [mesh.instanceMatrix, mesh.geometry.attributes.upper, mesh.geometry.attributes.lower]) a.needsUpdate = true;
    }));
  }
}

/** list のうち、group の面に体（半径 0.27 m、足元の少し上から頭まで）が触れない人だけを返す。 */
function apartFrom(group, list) {
  const R = 0.27, LOW = 0.1, HIGH = 1.75, SIZE = 4, cells = new Map(), hit = new Set(), p = [0, 1, 2].map(() => new THREE.Vector3()), matrix = new THREE.Matrix4();
  for (const one of list) for (let i = Math.floor((one.x - R) / SIZE); i <= Math.floor((one.x + R) / SIZE); i++) for (let k = Math.floor((one.z - R) / SIZE); k <= Math.floor((one.z + R) / SIZE); k++) {
    const key = i * 65536 + k;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(one);
  }
  const touches = (one) => {
    // 三角形を体の高さで切り、上から見た形までの距離を測る
    let cut = p;
    for (const [at, way] of [[one.y + LOW, 1], [one.y + HIGH, -1]]) cut = cut.flatMap((a, i) => {
      const b = cut[(i + 1) % cut.length], u = (a.y - at) * way, v = (b.y - at) * way, out = u >= 0 ? [a] : [];
      if (u * v < 0) out.push(a.clone().lerp(b, u / (u - v)));
      return out;
    });
    if (!cut.length) return false;
    let inside = false;
    for (let i = 0, k = cut.length - 1; i < cut.length; k = i++) {
      const a = cut[i], b = cut[k], dx = b.x - a.x, dz = b.z - a.z, t = Math.min(1, Math.max(0, ((one.x - a.x) * dx + (one.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(a.x + dx * t - one.x, a.z + dz * t - one.z) < R) return true;
      if (a.z > one.z !== b.z > one.z && one.x < (dx * (one.z - a.z)) / dz + a.x) inside = !inside;
    }
    return inside;
  };
  group.updateMatrix();
  for (const mesh of group.children) {
    const { position } = mesh.geometry.attributes, index = mesh.geometry.index?.array;
    mesh.updateMatrix();
    matrix.multiplyMatrices(group.matrix, mesh.matrix);
    for (let i = 0; i < (index?.length ?? position.count); i += 3) {
      p.forEach((v, k) => v.fromBufferAttribute(position, index ? index[i + k] : i + k).applyMatrix4(matrix));
      const x0 = Math.floor((Math.min(p[0].x, p[1].x, p[2].x) - R) / SIZE), x1 = Math.floor((Math.max(p[0].x, p[1].x, p[2].x) + R) / SIZE), z0 = Math.floor((Math.min(p[0].z, p[1].z, p[2].z) - R) / SIZE), z1 = Math.floor((Math.max(p[0].z, p[1].z, p[2].z) + R) / SIZE);
      for (let a = x0; a <= x1; a++) for (let c = z0; c <= z1; c++) for (const one of cells.get(a * 65536 + c) ?? []) if (!hit.has(one) && touches(one)) hit.add(one);
    }
  }
  return list.filter((one) => !hit.has(one));
}
