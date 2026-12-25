// 木と、駐車場に止めてある車。位置は航空写真から拾ったもの (scripts/find_trees_cars.py)、形はここで作る。
import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { detail } from "./surface.js?v=38";

const GROUND = -0.6;
const SECTION = 200; // まとめて描く区画の大きさ (m)
const CLOSE = 280; // これより遠い木は簡単な形にする

function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function tint(geometry, value) {
  const c = new THREE.Color(value), count = geometry.attributes.position.count;
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [c.r, c.g, c.b]).flat(), 3));
  return geometry;
}
const plainOf = (geometry) => {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.deleteAttribute("uv");
  return g;
};

// ---------- 木 ----------
/** 小枝についた葉の束の絵。 */
function leafTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const g = canvas.getContext("2d"), rng = seeded(5);
  for (let i = 0; i < 420; i++) {
    const a = rng() * Math.PI * 2, r = 112 * Math.sqrt(rng()), size = 6 + rng() * 6, light = 150 + rng() * 105;
    g.save();
    g.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
    g.rotate(rng() * Math.PI * 2);
    g.fillStyle = `rgb(${light * 0.95},${light},${light * 0.82})`;
    g.beginPath();
    g.ellipse(0, 0, size, size * 0.45, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** 半径 1・高さ 1 の木の葉。面の向きを樹冠の外向きにそろえて、丸く柔らかい陰影にする。 */
function foliage(seed, cards) {
  const rng = seeded(seed), position = [], normal = [], uv = [], color = [];
  const lumps = Array.from({ length: 7 }, () => {
    const a = rng() * Math.PI * 2, y = rng() * 1.5 - 0.6, r = Math.sqrt(Math.max(0, 1 - y * y)) * 0.5;
    return new THREE.Vector3(Math.cos(a) * r, y * 0.55, Math.sin(a) * r);
  });
  const at = new THREE.Vector3(), way = new THREE.Vector3(), turn = new THREE.Quaternion(), corner = new THREE.Vector3();
  for (let i = 0; i < cards; i++) {
    way.set(rng() - 0.5, rng() - 0.42, rng() - 0.5).normalize();
    at.copy(lumps[i % 7]).addScaledVector(way, 0.42 + rng() * 0.12);
    turn.setFromEuler(new THREE.Euler(rng() * 6.3, rng() * 6.3, rng() * 6.3));
    const size = 0.32 + rng() * 0.14, depth = 0.5 + 0.5 * THREE.MathUtils.smoothstep(at.length() + at.y * 0.45, 0.2, 1.1);
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      corner.set((u - 0.5) * 2 * size, (v - 0.5) * 2 * size, 0).applyQuaternion(turn).add(at);
      position.push(corner.x, 0.63 + corner.y * 0.37, corner.z);
      corner.setY(corner.y + 0.25).normalize();
      normal.push(corner.x, corner.y, corner.z);
      uv.push(u, v);
      color.push(depth, depth, depth);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, n] of [["position", position, 3], ["normal", normal, 3], ["uv", uv, 2], ["color", color, 3]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
  return g;
}
/** 遠くの木の、丸い樹冠。 */
export function lump(seed, detail = 1) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, rng = seeded(seed), color = [];
  const waves = Array.from({ length: 6 }, () => new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(9));
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const bump = 0.86 + waves.reduce((n, w) => n + Math.sin(v.dot(w)) * 0.045, 0), shade = 0.32 + 0.26 * (v.y + 1) / 2;
    p.setXYZ(i, v.x * bump, 0.63 + v.y * bump * 0.37, v.z * bump);
    color.push(shade, shade, shade);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  g.computeVertexNormals();
  return g;
}
const trunk = () => {
  const limbs = [new THREE.CylinderGeometry(0.035, 0.06, 0.6, 7).translate(0, 0.3, 0)];
  for (let i = 0; i < 4; i++) limbs.push(new THREE.CylinderGeometry(0.012, 0.03, 0.42, 5).translate(0, 0.21, 0).rotateZ(0.55).rotateY(i * 1.6).translate(0, 0.38, 0));
  return tint(plainOf(mergeGeometries(limbs)), "#5b4f45");
};
export const GREENS = ["#5f7a3c", "#4e6d36", "#6f8344", "#46643a", "#7a8648", "#577345"];

// ---------- 車 ----------
/** 断面を長さ方向につないだ箱。sections: [z, 下端, 上端, 下の半幅, 上の半幅] */
function loft(sections) {
  const position = [], quad = (a, b, c, d) => position.push(...a, ...b, ...c, ...a, ...c, ...d);
  const ring = ([z, low, high, wide, narrow]) => [[-wide, low, z], [wide, low, z], [wide, low + (high - low) * 0.62, z], [narrow, high, z], [-narrow, high, z], [-wide, low + (high - low) * 0.62, z]];
  const rings = sections.map(ring);
  for (let i = 1; i < rings.length; i++) for (let k = 0; k < 6; k++) quad(rings[i - 1][k], rings[i - 1][(k + 1) % 6], rings[i][(k + 1) % 6], rings[i][k]);
  const cap = (r, flip) => { for (let k = 1; k < 5; k++) position.push(...r[0], ...r[flip ? k : k + 1], ...r[flip ? k + 1 : k]); };
  cap(rings[0], false);
  cap(rings.at(-1), true);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  return toCreasedNormals(g, 0.6);
}
const block = (w, h, d, x, y, z, value) => tint(plainOf(new THREE.BoxGeometry(w, h, d).translate(x, y, z)), value);

// [長さ, 幅, 高さ, ボンネットの長さ, 窓下の高さ, 後ろの傾き]
const TYPES = [
  [3.4, 1.48, 1.72, 0.62, 0.98, 0.12], // 軽ワゴン
  [4.05, 1.7, 1.5, 0.95, 0.95, 0.4], // 小型車
  [4.7, 1.76, 1.68, 1.05, 1.0, 0.25], // ミニバン・セダン
  [5.6, 1.86, 2.3, 0.45, 1.15, 0], // 小型トラック
];
function car([length, width, height, hood, belt, rake], type) {
  const half = length / 2, w = width / 2, paint = [], trim = [];
  const front = half - hood, back = type === 3 ? half - 1.75 : -half + 0.1;
  paint.push(loft([
    [-half, 0.42, belt - 0.12, w * 0.9, w * 0.84], [-half + 0.12, 0.24, belt, w, w * 0.94], [front, 0.24, belt, w, w * 0.94],
    [half - 0.22, 0.24, belt - 0.16, w * 0.98, w * 0.86], [half, 0.36, belt - 0.32, w * 0.86, w * 0.78],
  ]));
  // 窓まわりは暗いガラス、屋根は車体色
  const roof = height - 0.07, top = w * 0.8;
  trim.push(tint(loft([[back, belt - 0.05, belt, w * 0.93, w * 0.93], [back + rake + 0.02, belt - 0.05, roof, w * 0.93, top], [front - (type === 3 ? 0.35 : 0.72), belt - 0.05, roof, w * 0.93, top], [front, belt - 0.05, belt, w * 0.93, w * 0.93]]), "#10161a"));
  paint.push(loft([[back + rake, roof - 0.02, roof + 0.02, top, top * 0.95], [back + rake + 0.2, roof - 0.02, height, top, top * 0.9], [front - 0.85, roof - 0.02, height, top, top * 0.9], [front - (type === 3 ? 0.36 : 0.7), roof - 0.02, roof + 0.02, top, top * 0.95]]));
  if (type === 3) trim.push(block(width * 1.02, height - 0.75, length - 1.95, 0, 0.75 + (height - 0.6) / 2, -0.95, "#d9dcdc"));
  for (const x of [-1, 1]) {
    for (const z of [half - 0.72, -half + 0.7]) {
      trim.push(tint(plainOf(new THREE.CylinderGeometry(0.31, 0.31, 0.2, 14).rotateZ(Math.PI / 2).translate(x * (w - 0.08), 0.31, z)), "#17181a"));
      trim.push(tint(plainOf(new THREE.CylinderGeometry(0.19, 0.19, 0.03, 10).rotateZ(Math.PI / 2).translate(x * (w + 0.025), 0.31, z)), "#a9adb0"));
    }
    trim.push(block(0.34, 0.14, 0.05, x * w * 0.62, belt - 0.36, half - 0.03, "#e9eef0"));
    trim.push(block(0.16, 0.3, 0.05, x * w * 0.76, belt - 0.24, -half - 0.005, "#a01712"));
    trim.push(block(0.2, 0.13, 0.12, x * (w + 0.08), belt + 0.08, front - 0.25, "#1d2023"));
  }
  trim.push(block(0.36, 0.17, 0.03, 0, 0.52, half + 0.005, "#e8e9e2"), block(0.36, 0.17, 0.03, 0, 0.62, -half - 0.012, "#e8e9e2"), block(width * 0.94, 0.1, 0.06, 0, 0.36, half - 0.01, "#202327"));
  const strip = (g) => { g.deleteAttribute("uv"); return g; };
  return { paint: mergeGeometries(paint.map(strip)), trim: mergeGeometries(trim.map(strip)) };
}

export class Props {
  constructor(world, { trees, cars }, terrain) {
    this.sections = new Map();
    const bark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    const leaf = detail(new THREE.MeshStandardMaterial({ map: leafTexture(), vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85 }), "leaf", {
      // 裏側の面も表と同じ向きの光で照らし、葉を透けた光をわずかに足す
      shade: "reflectedLight.indirectDiffuse *= 0.85; reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.05, 0.06, 0.015);",
    });
    const compile = leaf.onBeforeCompile;
    leaf.onBeforeCompile = (shader) => {
      compile(shader);
      shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;");
    };
    const far = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    const paint = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.25 });
    const trim = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28 });
    this.materials = [bark, leaf, far, paint, trim];
    Object.assign(this, { paint, trim }); // 走る車（cars.js）と共通の材質
    this.shapes = {
      trunk: trunk(), leaves: [foliage(1, 110), foliage(2, 110), foliage(3, 110)], lump: lump(1),
      cars: TYPES.map(car),
    };

    const rng = seeded(9), dummy = new THREE.Object3D(), color = new THREE.Color();
    const group = (list) => {
      const cells = new Map();
      for (const item of list) {
        const key = `${Math.floor(item[0] / 10 / SECTION)},${Math.floor(item[1] / 10 / SECTION)}`;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(item);
      }
      return cells;
    };
    const section = (key) => {
      if (!this.sections.has(key)) {
        const [i, j] = key.split(",").map(Number);
        const holder = { x: (i + 0.5) * SECTION, z: (j + 0.5) * SECTION, near: new THREE.Group(), far: new THREE.Group(), both: new THREE.Group() };
        this.sections.set(key, holder);
        world.add(holder.near, holder.far, holder.both);
      }
      return this.sections.get(key);
    };
    const put = (parent, geometry, material, places, shadow = true) => {
      const mesh = new THREE.InstancedMesh(geometry, material, places.length);
      places.forEach(({ matrix, color: c }, i) => {
        mesh.setMatrixAt(i, matrix);
        if (c) mesh.setColorAt(i, c);
      });
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      parent.add(mesh);
    };

    for (const [key, list] of group(trees)) {
      const holder = section(key), kinds = [[], [], []], all = [];
      for (const [x, z, size] of list) {
        const r = size / 10;
        dummy.position.set(x / 10, GROUND + terrain.at(x / 10, z / 10), z / 10);
        dummy.rotation.set(0, rng() * 6.28, 0);
        dummy.scale.set(r, r * 1.5 + 1.6 + rng() * 1.6, r);
        dummy.updateMatrix();
        color.set(GREENS[Math.floor(rng() * GREENS.length)]).multiplyScalar(0.85 + rng() * 0.4);
        const place = { matrix: dummy.matrix.clone(), color: color.clone() };
        kinds[Math.floor(rng() * 3)].push(place);
        all.push({ matrix: place.matrix });
      }
      put(holder.near, this.shapes.trunk, bark, all);
      kinds.forEach((places, k) => {
        if (!places.length) return;
        put(holder.near, this.shapes.leaves[k], leaf, places);
      });
      put(holder.far, this.shapes.lump, far, kinds.flat());
    }
    for (const [key, list] of group(cars)) {
      const holder = section(key), kinds = [[], [], [], []];
      for (const [x, z, turn, type, rgb] of list) {
        dummy.position.set(x / 10, GROUND + terrain.at(x / 10, z / 10), z / 10);
        dummy.rotation.set(0, turn / 1000, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        // 写真の色はかすんでいるので、白・黒・銀へはっきり寄せる
        color.set(rgb);
        const light = (color.r + color.g + color.b) / 3;
        color.lerp(new THREE.Color(light, light, light), 0.35).multiplyScalar(light > 0.3 ? 1.35 : light < 0.08 ? 0.45 : 0.9);
        kinds[type].push({ matrix: dummy.matrix.clone(), color: color.clone() });
      }
      kinds.forEach((places, k) => {
        if (!places.length) return;
        put(holder.both, this.shapes.cars[k].paint, paint, places);
        put(holder.both, this.shapes.cars[k].trim, trim, places.map(({ matrix }) => ({ matrix })), false);
      });
    }
  }

  /** 線路上の点 (x, z) からの距離で、細かい形と簡単な形を切り替える。 */
  update({ x, z }, reach) {
    for (const s of this.sections.values()) {
      const d = Math.hypot(s.x - x, s.z - z);
      s.near.visible = d < CLOSE;
      s.far.visible = d >= CLOSE && d < reach;
      s.both.visible = d < 520;
    }
  }
}
