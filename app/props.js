// 木と、駐車場に止めてある車。位置は航空写真から拾ったもの (scripts/find_trees_cars.py)、形はここで作る。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Rows, pickCar } from "./fleet.js?v=90";
import { detail } from "./surface.js?v=90";

const GROUND = -0.6;
const SECTION = 200; // まとめて描く区画の大きさ (m)
const PARKED = 560; // 駐車中の車を描く距離 (m)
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
/** 遠くの木の樹冠。葉のかたまりの凹凸と、ぎざぎざした輪郭は、CROWN のシェーダーで描く。 */
export function lump(seed, detail = 2) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, rng = seeded(seed), color = [], normal = [];
  const waves = Array.from({ length: 6 }, () => new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(9));
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const bump = 0.86 + waves.reduce((n, w) => n + Math.sin(v.dot(w)) * 0.045, 0), shade = 0.3 + 0.34 * (v.y + 1) / 2;
    p.setXYZ(i, v.x * bump, 0.63 + v.y * bump * 0.37, v.z * bump);
    color.push(shade, shade, shade);
    normal.push(v.x, v.y * 0.8 + 0.12, v.z);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3)); // 面ごとの角を見せない
  g.normalizeNormals();
  return g;
}
/** 樹冠を、葉のかたまりの集まりに見せる GLSL。輪郭に近い所は、葉のすき間を抜く。 */
const CROWN = {
  head: "\nvarying float luck_;",
  vertex: `
    #ifdef USE_INSTANCING
      luck_ = fract(dot(instanceMatrix[3].xz, vec2(0.137, 0.291)));
    #else
      luck_ = 0.0;
    #endif`,
  pars: `
    varying float luck_;
    vec2 wrap_(vec3 p) { return vec2(atan(p.x, p.z) * 1.6, (p.y - 0.63) * 2.7) + luck_ * 37.0; }
    /** 葉のかたまりの高さ。真上は、上から見た座標へなめらかに替える。 */
    float tuft_(vec3 p, float fine) {
      float top = smoothstep(0.86, 0.95, p.y);
      vec2 a = wrap_(p), b = p.xz * 2.4 + luck_ * 37.0;
      float v = 0.0;
      if (top < 1.0) v += (1.0 - top) * (noise(a * 3.1) * 0.55 + noise(a * 7.7) * 0.3 + mix(0.5, noise(a * 21.0), fine) * 0.25);
      if (top > 0.0) v += top * (noise(b * 3.1) * 0.55 + noise(b * 7.7) * 0.3 + mix(0.5, noise(b * 21.0), fine) * 0.25);
      return v;
    }
    float lift_ = 0.0;`,
  paint: `
    float fine = smoothstep(420.0, 160.0, vViewPosition.z), rim = abs(dot(normalize(vNormal), normalize(vViewPosition)));
    lift_ = tuft_(local, fine);
    if (rim < 0.62 * lift_ - 0.02) discard;
    diffuseColor.rgb *= mix(0.42, 1.5, smoothstep(0.25, 0.85, lift_)) * mix(vec3(1.0), vec3(1.12, 1.04, 0.8), noise(wrap_(local) * 1.3));`,
  bump: `
    vec3 across = dFdx(-vViewPosition), down = dFdy(-vViewPosition);
    float dx = dFdx(lift_), dy = dFdy(lift_), size = max(length(across), length(down));
    vec3 lean = (across * dx + down * dy) / max(size * size, 1e-6);
    normal = normalize(normal - clamp(lean * 1.4, -0.9, 0.9));`,
  shade: "reflectedLight.indirectDiffuse *= mix(0.45, 1.1, smoothstep(0.25, 0.8, lift_));",
};
const trunk = () => {
  const limbs = [new THREE.CylinderGeometry(0.035, 0.06, 0.6, 7).translate(0, 0.3, 0)];
  for (let i = 0; i < 4; i++) limbs.push(new THREE.CylinderGeometry(0.012, 0.03, 0.42, 5).translate(0, 0.21, 0).rotateZ(0.55).rotateY(i * 1.6).translate(0, 0.38, 0));
  return tint(plainOf(mergeGeometries(limbs)), "#5b4f45");
};
export const GREENS = ["#5f7a3c", "#4e6d36", "#6f8344", "#46643a", "#7a8648", "#577345"];

export class Props {
  constructor(world, { trees, cars }, terrain, fleet) {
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
    const far = detail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), "crown", CROWN);
    this.materials = [bark, leaf, far, fleet.material];
    this.shapes = {
      trunk: trunk(), leaves: [foliage(1, 110), foliage(2, 110), foliage(3, 110)], lump: lump(1),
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
        const holder = { x: (i + 0.5) * SECTION, z: (j + 0.5) * SECTION, near: new THREE.Group(), far: new THREE.Group() };
        this.sections.set(key, holder);
        world.add(holder.near, holder.far);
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
    // 駐車中の車。まわりの分だけを並べる
    this.rows = new Rows(world, fleet, [24, 160, 420]);
    this.parked = cars.map(([x, z, turn, type, rgb]) => {
      const { kind, work } = pickCar(fleet, type, rng(), false);
      dummy.position.set(x / 10, GROUND + terrain.at(x / 10, z / 10), z / 10);
      dummy.rotation.set(0, turn / 1000, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      // 写真の色はかすんでいるので、白・黒・銀へはっきり寄せる
      color.set(rgb);
      const light = (color.r + color.g + color.b) / 3;
      color.lerp(new THREE.Color(light, light, light), 0.35).multiplyScalar(light > 0.3 ? 1.35 : light < 0.08 ? 0.45 : 0.9);
      if (work) color.setScalar(light > 0.12 ? 0.86 : 0.5);
      return { x: x / 10, z: z / 10, kind, matrix: dummy.matrix.clone(), color: new THREE.Color(...color.toArray().map((v) => Math.min(v, 0.78))) };
    });
  }

  /** 点 (x, z) からの距離で、木の細かい形と簡単な形を切り替える。here は見ている所で、車はここからの距離で並べる。 */
  update({ x, z }, reach, here) {
    if (!this.last || Math.hypot(this.last.x - here.x, this.last.z - here.z) > 8) {
      this.last = { x: here.x, z: here.z };
      this.rows.clear();
      for (const car of this.parked) {
        const away = Math.hypot(car.x - here.x, car.z - here.z);
        if (away < PARKED) this.rows.add(car.kind, car.matrix, car.color, away);
      }
      this.rows.done();
    }
    for (const s of this.sections.values()) {
      const d = Math.hypot(s.x - x, s.z - z);
      s.near.visible = d < CLOSE;
      s.far.visible = d >= CLOSE && d < reach;
    }
  }
}
