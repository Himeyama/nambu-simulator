// 草原。河川敷・土手・斜面などの草地に、草の株を立てる。近くの区画だけを作り、離れたら片づける。
import * as THREE from "three";
import { detail } from "./surface.js?v=26";

const GROUND = -0.6;
const CELL = 40; // まとめて描く区画の大きさ (m)
const REACH = 170; // 草を立てる距離 (m)。この手前で、だんだん低くして消す
const GAP = 1.25; // 株の間隔 (m)
const GREENS = ["#8d9a55", "#7b8f4a", "#a09a5c", "#6f8644", "#b0a568"];

function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 根元から扇のように広がる、細長い葉の絵。 */
function blades() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const g = canvas.getContext("2d"), rng = seeded(3);
  for (let i = 0; i < 90; i++) {
    const x = 20 + rng() * 216, lean = (rng() - 0.5) * 56, tall = 50 + rng() * 74, wide = 2.2 + rng() * 2.6, light = 120 + rng() * 135;
    const shade = g.createLinearGradient(0, 128, 0, 128 - tall);
    shade.addColorStop(0, `rgb(${light * 0.5},${light * 0.5},${light * 0.45})`);
    shade.addColorStop(1, `rgb(${light},${light},${light * 0.9})`);
    g.fillStyle = shade;
    g.beginPath();
    g.moveTo(x - wide, 128);
    g.quadraticCurveTo(x - wide + lean * 0.2, 128 - tall * 0.6, x + lean, 128 - tall);
    g.quadraticCurveTo(x + wide + lean * 0.2, 128 - tall * 0.6, x + wide, 128);
    g.fill();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** 3枚の板を交差させた、幅 2・高さ 1 の株。面の向きは上にそろえ、地面と同じ明るさにする。 */
function tuft() {
  const position = [], normal = [], uv = [];
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3, c = Math.cos(a), s = Math.sin(a);
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      position.push((u * 2 - 1) * c, v, (u * 2 - 1) * s);
      normal.push(0, 1, 0);
      uv.push(u, v);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, n] of [["position", position, 3], ["normal", normal, 3], ["uv", uv, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
  return g;
}

export class Grass {
  /** free(x, z, y) は、道路・線路・川を避けて草を立てられる所か。y は地面の高さ。 */
  constructor(world, terrain, free) {
    Object.assign(this, { world, terrain, free, cells: new Map(), shape: tuft() });
    this.material = detail(new THREE.MeshStandardMaterial({ map: blades(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.95 }), "grass", {
      vertex: `
        #ifdef USE_INSTANCING
          float far_ = length((modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz);
          transformed.y *= smoothstep(${(REACH - 15).toFixed(1)}, ${(REACH - 70).toFixed(1)}, far_);
        #endif`,
    });
    const compile = this.material.onBeforeCompile;
    this.material.onBeforeCompile = (shader) => {
      compile(shader);
      shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;");
    };
    this.materials = [this.material];
  }

  #plant(i, k) {
    const { terrain } = this, rng = seeded(Math.imul(i, 73856093) ^ Math.imul(k, 19349663)), places = [];
    for (let a = 0; a < CELL; a += GAP) for (let b = 0; b < CELL; b += GAP) {
      const x = i * CELL + a + rng() * GAP, z = k * CELL + b + rng() * GAP, size = rng(), shade = rng(), turn = rng() * 6.28;
      if (terrain.plant(x, z) !== 2) continue;
      const y = terrain.at(x, z);
      if (this.free(x, z, y)) places.push([x, y + GROUND - 0.04, z, 0.35 + size * size * 0.65, shade, turn]);
    }
    if (!places.length) return null;
    const mesh = new THREE.InstancedMesh(this.shape, this.material, places.length), spot = new THREE.Object3D(), color = new THREE.Color();
    places.forEach(([x, y, z, size, shade, turn], n) => {
      spot.position.set(x, y, z);
      spot.rotation.y = turn;
      spot.scale.set(0.6 + size * 0.5, size, 0.6 + size * 0.5);
      spot.updateMatrix();
      mesh.setMatrixAt(n, spot.matrix);
      mesh.setColorAt(n, color.set(GREENS[Math.floor(shade * GREENS.length)]));
    });
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    this.world.add(mesh);
    return mesh;
  }

  /** (x, z) の周りの区画をそろえる。budget は、1回に作る区画の数。 */
  update({ x, z }, budget = 3) {
    const ci = Math.floor(x / CELL), ck = Math.floor(z / CELL), n = Math.ceil(REACH / CELL);
    const away = (i, k) => Math.hypot((i + 0.5) * CELL - x, (k + 0.5) * CELL - z);
    for (const [key, { i, k, mesh }] of this.cells) if (away(i, k) > REACH + CELL * 1.5) {
      if (mesh) { mesh.removeFromParent(); mesh.dispose(); }
      this.cells.delete(key);
    }
    const missing = [];
    for (let i = ci - n; i <= ci + n; i++) for (let k = ck - n; k <= ck + n; k++) if (away(i, k) < REACH + CELL * 0.7 && !this.cells.has(`${i},${k}`)) missing.push([away(i, k), i, k]);
    missing.sort((a, b) => a[0] - b[0]);
    for (const [, i, k] of missing.slice(0, budget)) this.cells.set(`${i},${k}`, { i, k, mesh: this.#plant(i, k) });
  }
}
