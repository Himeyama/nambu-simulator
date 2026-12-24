// 地面。全体をアスファルトにし、OpenStreetMap の道路の位置に白線・歩道・横断歩道を描く。
// 地面どうしは同じ高さなので、道路などは奥行きを書かずに renderOrder の順で塗り重ねる。
// 地面の奥行きは少しだけ奥へずらして先に書き、川の形にくり抜いてから道路を塗る。道路は川の上では橋になる。
import * as THREE from "three";
import { detail } from "./surface.js";

const GROUND = -0.6;
const flat = { depthWrite: false, roughness: 0.93 };

// ---------- 道路 ----------
const LINE = `
  // 太さ 2*half の線。遠くでちらつかないように、画素より細くなったら薄める
  float line(float d, float half_) {
    float w = fwidth(d) + 1e-4;
    return (1.0 - smoothstep(half_ - w * 0.5, half_ + w * 0.5, abs(d))) * min(1.0, half_ * 2.0 / w);
  }
  vec3 asphalt(vec2 place, float depth) {
    float grain = noise(place * 9.0) * 0.5 + noise(place * 31.0) * 0.5;
    float stain = noise(place * 0.11) * 0.5 + noise(place * 0.6) * 0.3 + noise(place * 0.023) * 0.2;
    return vec3(0.062, 0.062, 0.064) * (0.66 + 0.5 * stain + 0.4 * grain * smoothstep(60.0, 8.0, depth));
  }`;
const PAINT = {
  base: `diffuseColor.rgb = asphalt(local.xz, vViewPosition.z);`,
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
    float worn = 0.62 + 0.38 * noise(place * 5.0);
    diffuseColor.rgb = mix(asphalt(place, vViewPosition.z), vec3(0.62), white * mask * worn);`,
  walk: `
    vec2 tile = abs(fract(along * 1.7) - 0.5);
    float joint = smoothstep(0.44, 0.5, max(tile.x, tile.y)) * smoothstep(45.0, 10.0, vViewPosition.z);
    vec3 slab = vec3(0.20, 0.205, 0.21) * (0.82 + 0.3 * noise(place * 0.8)) * (1.0 - 0.3 * joint);
    float curb = 1.0 - smoothstep(0.16, 0.2, abs(along.x) - road.x);
    diffuseColor.rgb = mix(slab, vec3(0.36), road.x > 0.0 ? curb : 0.0);`,
  zebra: `
    float bar = line(mod(along.x, 0.9) - 0.45, 0.225);
    if (road.x > 0.5) bar = 1.0;
    diffuseColor.rgb = mix(asphalt(place, vViewPosition.z), vec3(0.62), bar * (0.62 + 0.38 * noise(place * 5.0)));`,
};
const paint = (name) => detail(new THREE.MeshStandardMaterial(flat), `ground-${name}`, name === "base" ? { pars: LINE, paint: PAINT.base } : {
  head: "attribute vec2 aAlong; attribute vec4 aRoad; attribute vec3 aEnds; varying vec2 along; varying vec4 road; varying vec3 ends;",
  vertex: "along = aAlong; road = aRoad; ends = aEnds;",
  pars: `varying vec2 along; varying vec4 road; varying vec3 ends;${LINE}`,
  paint: `vec2 place = local.xz;${PAINT[name]}`,
});

/** 帯状の面を集めて1つのメッシュにする。 */
class Ribbons {
  position = []; along = []; road = []; ends = []; index = [];

  add(points, width, road, trim = [0, 0]) {
    const base = this.position.length / 3, last = points.length - 1;
    const distance = [0];
    for (let i = 1; i <= last; i++) distance.push(distance[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    points.forEach(([x, z], i) => {
      const a = points[Math.max(0, i - 1)], b = points[i], c = points[Math.min(last, i + 1)];
      const d1 = i ? Math.atan2(b[0] - a[0], b[1] - a[1]) : Math.atan2(c[0] - b[0], c[1] - b[1]);
      const d2 = i < last ? Math.atan2(c[0] - b[0], c[1] - b[1]) : d1;
      const bend = Math.atan2(Math.sin(d2 - d1), Math.cos(d2 - d1)) / 2;
      const reach = width / 2 / Math.max(0.5, Math.cos(bend)), angle = d1 + bend;
      for (const side of [1, -1]) {
        this.position.push(x + Math.cos(angle) * reach * side, GROUND, z - Math.sin(angle) * reach * side);
        this.along.push((width / 2) * side, distance[i]);
        this.road.push(...road);
        this.ends.push(distance[last], ...trim);
      }
      if (i) {
        const n = base + i * 2;
        this.index.push(n - 2, n - 1, n, n, n - 1, n + 1);
      }
    });
  }

  build(name, order) {
    const geometry = new THREE.BufferGeometry();
    const set = (key, list, size) => geometry.setAttribute(key, new THREE.Float32BufferAttribute(list, size));
    set("position", this.position, 3);
    set("normal", this.position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3);
    set("aAlong", this.along, 2);
    set("aRoad", this.road, 4);
    set("aEnds", this.ends, 3);
    geometry.setIndex(this.index);
    const mesh = new THREE.Mesh(geometry, paint(name));
    mesh.material.side = THREE.DoubleSide;
    mesh.renderOrder = order;
    mesh.receiveShadow = true;
    return mesh;
  }
}

const CELL = 8;
export class Ground {
  constructor(world, { roads, zebras }, water, clear) {
    this.taken = new Set(); // 車道が通るマス目
    const walks = new Ribbons(), lanes = new Ribbons(), marks = new Ribbons();
    for (const [kind, w, count, oneway, a, b, ...steps] of roads) {
      const width = w / 10, points = [];
      let x = 0, z = 0;
      for (let i = 0; i < steps.length; i += 2) points.push([(x += steps[i]) / 10, (z += steps[i + 1]) / 10]);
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
    const sheet = new THREE.PlaneGeometry(40000, 40000).rotateX(-Math.PI / 2).translate(0, GROUND, 0);
    const base = new THREE.Mesh(sheet, paint("base"));
    base.renderOrder = -0.9;
    base.receiveShadow = true;
    const depth = new THREE.Mesh(sheet, new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 }));
    depth.renderOrder = -0.85;
    const layers = [base, walks.build("walk", -0.6), lanes.build("road", -0.5), marks.build("zebra", -0.4)];
    const river = water.build((x, z) => this.hasRoad(x, z) || clear.hit(x, z, GROUND, 2, 3.4));
    world.add(...layers, depth, ...river);
    this.materials = [...layers, ...river].map((mesh) => mesh.material);
  }

  cell(x, z) { return `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`; }

  /** その場所に車道が通っているか。 */
  hasRoad(x, z) { return this.taken.has(this.cell(x, z)); }
}
