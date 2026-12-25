// 川崎駅の横を走る、京浜東北線と東海道線の E233系。南武線の車両モデルを流用し、帯の色と行先だけを替える。
// 1両の三角形が多いので、同じ形をまとめて描き、近い車両だけに使う。遠い車両は rails.js の簡単な形のまま描く。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { destination, shadowBox, hidden } from "./trains.js?v=34";

const NEAR = 280, MOST = 44; // 細かい形で描く距離 (m) と、1種類あたりの両数の上限
// 帯の色は、上から [幅の広い帯, その下の帯, いちばん下の細い線]。to は [東京方面, 横浜方面] の行先
const LIVERIES = {
  sky: { bands: ["#16a4da", "#16a4da", "#0f86bd"], kind: "各停", to: ["大宮", "大船"] }, // 京浜東北線
  citrus: { bands: ["#ee7d1c", "#2c8a4b", "#2c8a4b"], kind: "普通", to: ["東京", "熱海"] }, // 東海道線
};
const BANDS = ["band_yellow", "band_orange", "band_brown"];
const SKIP = new Set(["interior", "lamp"]); // 走っている車両の外からは、ほとんど見えない

/** 1両の形を、材質ごとに1つにまとめる。 */
function parts(node) {
  const lists = new Map(), home = new THREE.Matrix4().makeTranslation(node.position).invert();
  node.traverse((o) => {
    if (!o.isMesh || SKIP.has(o.material.name)) return;
    const shape = new THREE.BufferGeometry(), { attributes, index } = o.geometry;
    for (const name of ["position", "normal", ...(o.material.map ? ["uv"] : [])]) shape.setAttribute(name, attributes[name].clone());
    shape.setIndex(index?.clone() ?? Array.from({ length: attributes.position.count }, (_, i) => i));
    shape.applyMatrix4(home.clone().multiply(o.matrixWorld));
    if (!lists.has(o.material)) lists.set(o.material, []);
    lists.get(o.material).push(shape);
  });
  return [...lists].map(([material, shapes]) => [material, mergeGeometries(shapes)]);
}

export class E233 {
  /** model は、まだどこにも置いていない南武線の編成。 */
  constructor(world, model, paths, route) {
    model.updateMatrixWorld(true);
    const inverse = model.matrixWorld.clone().invert(), kawasaki = route.at(route.end), along = route.angle(route.end);
    const cars = ["Car1", "Car2", "Car3", "Car6"].map((name) => parts(model.getObjectByName(name)).map(([m, g]) => [m, g.applyMatrix4(inverse)])); // 先頭、パンタグラフのある車両、ない車両、最後尾
    const own = new Map(); // 塗り替えた材質
    const dye = (material, key, change) => {
      const id = `${material.name} ${key}`;
      if (!own.has(id)) own.set(id, change(material));
      return own.get(id);
    };
    this.sets = new Map();
    for (const path of paths) {
      const look = LIVERIES[path.kind];
      if (!look) continue;
      // 川崎駅にいちばん近い所での向き
      const near = path.pts.slice(1).reduce((best, q, i) => { const d = Math.hypot(q[1] - kawasaki.x, q[3] - kawasaki.z); return d < best.d ? { d, p: path.pts[i], q } : best; }, { d: Infinity });
      const ahead = Math.sin(along) * (near.q[1] - near.p[1]) + Math.cos(along) * (near.q[3] - near.p[3]) > 0, to = look.to[ahead ? 0 : 1];
      this.sets.set(path, cars.map((list) => ({
        count: 0,
        meshes: [...list.map(([material, geometry]) => {
          const band = BANDS.indexOf(material.name);
          const skin = band >= 0 ? dye(material, path.kind, (m) => { const c = m.clone(); c.color.set(look.bands[band]); return c; }) : material.name === "display" ? dye(material, to, (m) => destination(m, look.kind, to))
            : material.transparent ? dye(material, "closed", (m) => Object.assign(m.clone(), { opacity: 0.9 })) : material; // 車内を描かないので、窓は向こう側が透けない濃さにする
          return this.#mesh(world, geometry, skin, false);
        }), this.#mesh(world, shadowBox, hidden, true)],
      })));
    }
    this.materials = [...own.values()].filter((m) => m.isMeshStandardMaterial);
  }
  #mesh(world, geometry, material, shadow) {
    const mesh = new THREE.InstancedMesh(geometry, material, MOST);
    Object.assign(mesh, { count: 0, visible: false, frustumCulled: false, castShadow: shadow, receiveShadow: !shadow });
    world.add(mesh);
    return mesh;
  }

  begin() { for (const set of this.sets.values()) for (const car of set) car.count = 0; }
  /** 編成 path の前から i 両目を matrix に置く。細かい形で描かない車両なら false を返す。 */
  put(path, i, matrix, distance) {
    const set = distance < NEAR && this.sets.get(path);
    if (!set) return false;
    const car = set[i === 0 ? 0 : i === path.cars - 1 ? 3 : i % 3 === 1 ? 1 : 2];
    if (car.count >= MOST) return false;
    for (const mesh of car.meshes) mesh.setMatrixAt(car.count, matrix);
    car.count++;
    return true;
  }
  end() {
    for (const set of this.sets.values()) for (const { count, meshes } of set) for (const mesh of meshes) {
      mesh.visible = count > 0;
      mesh.count = count;
      if (count) mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
