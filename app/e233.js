// 川崎駅の横を走る、京浜東北線と東海道線の E233系と、横須賀線の E235系と、小田原線の 4000形と、京急線の 1000形。E233系は、南武線の車両モデルを流用し、帯の色と行先だけを替える。東海道線には、2階建てのグリーン車 (scripts/build_green.py) をつなぐ。
// 東海道新幹線の N700S も、同じしくみで描く。
// 1両の三角形が多いので、同じ形をまとめて描き、近い車両だけに使う。遠い車両は rails.js の簡単な形のまま描く。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { wear } from "./bake.js?v=90";
import { destination, shadowBox, hidden } from "./trains.js?v=90";

const NEAR = 280, MOST = 44; // 細かい形で描く距離 (m) と、1種類あたりの両数の上限
// 帯の色は、上から [窓の下の帯, その下の帯, いちばん下の細い線, 窓の上の帯, 窓の下の帯の下半分（省くと同じ色）]。to は [東京方面, 横浜方面] の行先。model は、E233系でない車両のモデルの種類
export const LIVERIES = {
  sky: { bands: ["#16a4da", "#16a4da", "#0f86bd", "#16a4da"], kind: "各停", to: ["大宮", "大船"] }, // 京浜東北線
  navy: { kind: "普通", to: ["千葉", "逗子"], model: "e235" }, // 横須賀線。帯は、モデルの色のまま
  citrus: { bands: ["#ee7d1c", "#2c8a4b", "#2c8a4b", "#2c8a4b", "#2c8a4b"], kind: "普通", to: ["東京", "熱海"], green: true }, // 東海道線
  blueband: { kind: "各停", to: ["新宿", "本厚木"], model: "odakyu", east: true }, // 小田原線。東へ向かう列車が新宿行き
  crimson: { kind: "普通", to: ["品川", "浦賀"], model: "keikyu", east: true, box: [2.7, 2.75, 17.4] }, // 京急線
  express: { to: [], model: "n700s", near: 800, pans: [4, 11], box: [3.3, 3.2, 24.9] }, // 東海道新幹線。near は細かい形で描く距離、pans はパンタグラフのある車両（5・12号車）、box は影の箱の大きさ (m)
};
export const BANDS = ["band_yellow", "band_orange", "band_brown", "band_top", "band_half"];
export const bandColor = (bands, name) => bands[BANDS.indexOf(name)] ?? bands[0];
export const WHEELS = new Set(["bogie", "wheel", "tread"]);
const SKIP = new Set(["interior", "lamp"]); // 走っている車両の外からは、ほとんど見えない

/** 車体に貼った面を、遠くでも車体より手前に描く。前にあるものほど大きくする。 */
export const LAYERS = { n700_blue: 1, n700_seam: 1, n700_frame: 1, n700_glass: 2, n700_case: 2, n700_head: 3, n700_tail: 3 };

/** 窓の上と下の帯は同じ材質なので、高さで分ける。下の帯は、東海道線のために、上半分と下半分にも分ける。返す値は [名前, 材質, 形]。 */
export function split([material, geometry]) {
  if (material.name !== "band_yellow") return [[material.name, material, geometry]];
  const lists = [[], [], []], { index, attributes: { position } } = geometry;
  for (let i = 0; i < index.count; i += 3) {
    const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)], y = t.reduce((sum, v) => sum + position.getY(v) / 3, 0);
    lists[y > 2.5 ? 1 : y > 1.745 ? 0 : 2].push(...t);
  }
  return lists.map((list, i) => { const part = geometry.clone(); part.setIndex(list); return [[material.name, "band_top", "band_half"][i], material, part]; }).filter(([, , part]) => part.index.count);
}

/** 1両の形を、材質ごとに1つにまとめる。 */
export function parts(node) {
  const lists = new Map(), home = new THREE.Matrix4().makeTranslation(node.position).invert();
  node.traverse((o) => {
    if (!o.isMesh || SKIP.has(o.material.name)) return;
    const shape = new THREE.BufferGeometry(), { attributes, index } = o.geometry;
    for (const name of ["position", "normal", "spot", ...(o.material.map ? ["uv"] : []), ...(o.material.vertexColors ? ["color"] : [])]) shape.setAttribute(name, attributes[name].clone());
    shape.setIndex(index?.clone() ?? Array.from({ length: attributes.position.count }, (_, i) => i));
    shape.applyMatrix4(home.clone().multiply(o.matrixWorld));
    if (!lists.has(o.material)) lists.set(o.material, []);
    lists.get(o.material).push(shape);
  });
  return [...lists].map(([material, shapes]) => [material, mergeGeometries(shapes)]);
}

export class E233 {
  constructor(world, paths, route) { Object.assign(this, { world, paths, route, sets: new Map(), greens: new Map(), waiting: [], wheels: [], all: [] }); }

  /** 車両のモデル model を、その種類 (kind) の車両が走る経路に使う。model は、まだどこにも置いていない編成。新しく作った材質を返す。 */
  add(model, kind = "e233") {
    const { world, paths, route } = this;
    model.updateMatrixWorld(true);
    const inverse = model.matrixWorld.clone().invert(), kawasaki = route.at(route.end), along = route.angle(route.end);
    const cars = ["Car1", "Car2", "Car3", "Car6"].map((name) => parts(model.getObjectByName(name)).flatMap(([m, g]) => split([m, g.applyMatrix4(inverse)]))); // 先頭、パンタグラフのある車両、ない車両、最後尾
    const own = new Map(); // 塗り替えた材質
    const dye = (material, key, change) => {
      const id = `${material.name} ${key}`;
      if (!own.has(id)) own.set(id, change(material));
      return own.get(id);
    };
    for (const [, material] of cars.flat()) if (LAYERS[material.name]) Object.assign(material, { polygonOffset: true, polygonOffsetFactor: -LAYERS[material.name], polygonOffsetUnits: -4 * LAYERS[material.name] });
    if (kind === "e233") this.wheels = cars[2].filter(([name]) => WHEELS.has(name)); // グリーン車も使う
    for (const path of paths) {
      const look = LIVERIES[path.kind];
      if (!look || (look.model ?? "e233") !== kind) continue;
      // 川崎駅にいちばん近い所での向き
      const near = path.pts.slice(1).reduce((best, q, i) => { const d = Math.hypot(q[1] - kawasaki.x, q[3] - kawasaki.z); return d < best.d ? { d, p: path.pts[i], q } : best; }, { d: Infinity });
      const ahead = look.east ? path.pts.at(-1)[1] > path.pts[0][1] : Math.sin(along) * (near.q[1] - near.p[1]) + Math.cos(along) * (near.q[3] - near.p[3]) > 0, to = look.to[ahead ? 0 : 1];
      const shade = look.box ? new THREE.BoxGeometry(...look.box).translate(0, 0.4 + look.box[1] / 2, 0) : shadowBox;
      this.sets.set(path, cars.map((list) => ({
        count: 0, near: look.near ?? NEAR, pans: look.pans,
        meshes: [...list.map(([name, material, geometry]) => {
          const band = BANDS.indexOf(name);
          const skin = band >= 0 && look.bands ? dye(material, `${path.kind} ${name}`, (m) => { const c = wear(m.clone()); c.color.set(bandColor(look.bands, name)); return c; }) : material.name === "display" ? dye(material, to, (m) => destination(m, look.kind, to))
            : material.transparent ? dye(material, "closed", (m) => Object.assign(m.clone(), { opacity: 0.9 })) : material; // 車内を描かないので、窓は向こう側が透けない濃さにする
          return this.#mesh(world, geometry, skin, false);
        }), this.#mesh(world, shade, hidden, true)],
      })));
      if (look.green) this.waiting.push({ path, from: ahead ? path.cars - 5 : 3, order: ahead ? [5, 4] : [4, 5] });
    }
    this.#gather();
    return [...own.values()].filter((m) => m.isMeshStandardMaterial);
  }
  /** 2階建てのグリーン車のモデルを、東海道線の4・5両目に使う。熱海寄りから2両で、小さな窓の側どうしを向かい合わせにつなぐ。届くまでは、ふつうの車両で走る。新しく作った材質を返す。 */
  addGreen(model) {
    model.updateMatrixWorld(true);
    const closed = new Map(), shapes = [4, 5].map((n) => parts(model.getObjectByName(`Car${n}`)).map(([material, geometry]) => {
      if (material.transparent && !closed.has(material)) closed.set(material, Object.assign(material.clone(), { opacity: 0.9 }));
      return [closed.get(material) ?? material, geometry, geometry.clone().rotateY(Math.PI)];
    }));
    for (const { path, from, order } of this.waiting) this.greens.set(path, order.map((n, k) => ({ i: from + k, count: 0, meshes: [
      ...shapes[n - 4].map(([material, ...both]) => this.#mesh(this.world, both[k], material, false)),
      ...this.wheels.map(([, material, geometry]) => this.#mesh(this.world, geometry, material, false)), this.#mesh(this.world, shadowBox, hidden, true),
    ] })));
    this.#gather();
    return [...closed.values()];
  }
  #gather() { this.all = [...[...this.sets.values()].flat(), ...[...this.greens.values()].flat()]; }
  #mesh(world, geometry, material, shadow) {
    const mesh = new THREE.InstancedMesh(geometry, material, MOST);
    Object.assign(mesh, { count: 0, visible: false, frustumCulled: false, castShadow: shadow, receiveShadow: !shadow });
    world.add(mesh);
    return mesh;
  }

  begin() { for (const car of this.all) car.count = 0; }
  /** 編成 path の前から i 両目を matrix に置く。細かい形で描かない車両なら false を返す。 */
  put(path, i, matrix, distance) {
    const set = this.sets.get(path), near = distance < (set?.[0].near ?? NEAR), green = this.greens.get(path)?.find((g) => g.i === i);
    if (!near || !set) return false;
    if (green) return this.#add(green, matrix);
    const car = set[i === 0 ? 0 : i === path.cars - 1 ? 3 : (set[0].pans?.includes(i) ?? i % 3 === 1) ? 1 : 2];
    return this.#add(car, matrix);
  }
  #add(car, matrix) {
    if (car.count >= MOST) return false;
    for (const mesh of car.meshes) mesh.setMatrixAt(car.count, matrix);
    car.count++;
    return true;
  }
  end() {
    for (const { count, meshes } of this.all) for (const mesh of meshes) {
      mesh.visible = count > 0;
      mesh.count = count;
      if (count) mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
