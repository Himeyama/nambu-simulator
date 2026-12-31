// 自動車の形と材質。走る車 (cars.js) と、駐車中の車 (props.js) で共通に使う。
// 元のモデルは mint.gg の CC0 の8点。scripts/slim_cars.py と scripts/pack_cars.py で、軽くして1つにまとめてある。
import * as THREE from "three";
import { baked, contact, darken, markShape } from "./shade.js?v=90";

const VERSION = 1; // data/cars.bin と textures/cars*.jpg を変えたら上げる
const REACH = [32, 130]; // 細かい形・中ほどの形を使う距離 (m)。これより遠くは簡単な形

// 大きさの種類（軽・小型・中型・トラック）ごとの車種と、出てくる割合。[車種, 駐車中, 走行中]
const MIX = [
  [["japanese-kei-car", 0.78, 0.68], ["japanese-kei-truck", 0.22, 0.32]],
  [["hybrid-hatchback-car", 0.8, 0.62], ["compact-cargo-van", 0.2, 0.38]],
  [["minivan", 0.36, 0.3], ["compact-suv", 0.32, 0.26], ["sedan", 0.32, 0.26], ["white-taxi-sedan", 0, 0.18]],
  [["white-box-truck", 1, 1]],
];
const WORK = new Set(["japanese-kei-truck", "compact-cargo-van", "white-box-truck"]); // 仕事の車。白と銀だけにする

/** 形と材質を受け取る。 */
export async function loadFleet() {
  const file = (name) => new URL(`${name}?v=${VERSION}`, import.meta.url).href, loader = new THREE.TextureLoader();
  const [data, map, look, shade] = await Promise.all([
    fetch(file("data/cars.bin")).then((r) => { if (!r.ok) throw new Error(`cars.bin: ${r.status}`); return new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(); }),
    loader.loadAsync(file("textures/cars.jpg")), loader.loadAsync(file("textures/cars-look.jpg")), loader.loadAsync(baked("textures/cars-shade.jpg")),
  ]);
  map.colorSpace = THREE.SRGBColorSpace;
  for (const t of [map, look, shade]) { t.flipY = false; t.anisotropy = 4; }

  const length = new DataView(data).getUint32(0, true), kinds = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, length)));
  let at = 4 + length;
  for (const kind of kinds) {
    kind.levels = kind.levels.map(([points, corners]) => {
      const raw = new Int16Array(data, at, points * 8), bytes = new Int8Array(data, at, points * 16), marks = new Uint16Array(data, at, points * 8);
      const position = new Float32Array(points * 3), normal = new Int8Array(points * 3), uv = new Uint16Array(points * 2);
      for (let i = 0; i < points; i++) {
        for (let k = 0; k < 3; k++) { position[i * 3 + k] = raw[i * 8 + k] / 1e4; normal[i * 3 + k] = bytes[i * 16 + 8 + k]; }
        uv[i * 2] = marks[i * 8 + 6]; uv[i * 2 + 1] = marks[i * 8 + 7];
      }
      at += points * 16;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(position, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(normal, 3, true));
      g.setAttribute("uv", new THREE.BufferAttribute(uv, 2, true));
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(data, at, corners), 1));
      at += Math.ceil(corners / 2) * 4;
      return g;
    });
  }
  // look の赤は車体の色を付ける割合、緑は粗さ、青は金属らしさ。境目が白く浮かないように、半分まで来たら色を付けきる
  const material = new THREE.MeshStandardMaterial({ map, roughnessMap: look, metalnessMap: look, roughness: 1, metalness: 1 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.shade_ = { value: shade };
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D shade_;");
    darken(shader, "texture2D(shade_, vRoughnessMapUv).r");
    shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", "diffuseColor.rgb *= mix(vec3(1.0), vColor, smoothstep(0.02, 0.45, texture2D(roughnessMap, vRoughnessMapUv).r));");
  };
  return { kinds, material, index: Object.fromEntries(kinds.map((k, i) => [k.name, i])) };
}

/** 大きさの種類 type から車種を選ぶ。dice は 0〜1 の数。 */
export function pickCar(fleet, type, dice, moving) {
  const list = MIX[type];
  let rest = dice;
  const [name] = list.find((entry) => (rest -= entry[moving ? 2 : 1]) < 0) ?? list[0];
  return { kind: fleet.index[name], length: fleet.kinds[fleet.index[name]].size[2], work: WORK.has(name), taxi: name === "white-taxi-sedan" };
}

/** 車の並び。clear → add … → done の順に呼ぶ。 */
export class Rows {
  /** most は、車種ごとの、近い順の3段階の上限。 */
  constructor(world, { kinds, material }, most) {
    this.marks = kinds.map(({ size }, i) => { // 車の下の地面の陰り
      const mesh = new THREE.InstancedMesh(markShape(i, [size[0], size[2]]), contact, most[0] + most[1]);
      Object.assign(mesh, { count: 0, visible: false, frustumCulled: false });
      world.add(mesh);
      return mesh;
    });
    this.meshes = kinds.map(({ levels }) => levels.map((geometry, level) => {
      const mesh = new THREE.InstancedMesh(geometry, material, most[level]);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(most[level] * 3), 3);
      Object.assign(mesh, { count: 0, visible: false, castShadow: true, receiveShadow: true, frustumCulled: false });
      world.add(mesh);
      return mesh;
    }));
  }
  clear() { for (const mark of this.marks) mark.count = 0; for (const levels of this.meshes) for (const mesh of levels) mesh.count = 0; }
  /** away は、見ている所からの距離 (m)。 */
  add(kind, matrix, color, away) {
    const levels = this.meshes[kind];
    for (let level = away < REACH[0] ? 0 : away < REACH[1] ? 1 : 2; level < 3; level++) { // あふれた分は、1つ粗い形で描く
      const mesh = levels[level];
      if (mesh.count >= mesh.instanceMatrix.count) continue;
      mesh.setMatrixAt(mesh.count, matrix);
      mesh.setColorAt(mesh.count++, color);
      if (level < 2) this.marks[kind].setMatrixAt(this.marks[kind].count++, matrix);
      return;
    }
  }
  done() {
    for (const mark of this.marks) { mark.visible = mark.count > 0; if (mark.visible) mark.instanceMatrix.needsUpdate = true; }
    for (const levels of this.meshes) for (const mesh of levels) {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    }
  }
}
