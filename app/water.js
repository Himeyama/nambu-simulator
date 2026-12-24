// 川・用水・池。国土地理院のベクトルタイルから取った実際の形に地面をくり抜き、一段低い所に水面を張る。
import * as THREE from "three";
import { detail, plain } from "./surface.js";

const GROUND = -0.6, CELL = 100;
export const DEEP = 1.7; // 地面から水面までの深さ (m)
const KERB = 0.25; // 護岸が地面から出る高さ。線路の砕石 (0.33 m) より低くする

const unpack = (flat) => {
  const out = [];
  for (let i = 0, x = 0, z = 0; i < flat.length; i += 2) out.push([(x += flat[i]) / 10, (z += flat[i + 1]) / 10]);
  return out;
};
const inside = (ring, x, z) => {
  let odd = false;
  for (let i = 0, k = ring.length - 1; i < ring.length; k = i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[k];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
  }
  return odd;
};

export class Water {
  constructor({ areas, walls }) {
    this.areas = areas.map((rings) => rings.map(unpack));
    this.walls = walls.map(unpack);
    this.cells = new Map();
    for (const area of this.areas) {
      const xs = area[0].map((p) => Math.floor(p[0] / CELL)), zs = area[0].map((p) => Math.floor(p[1] / CELL));
      for (let i = Math.min(...xs); i <= Math.max(...xs); i++) for (let k = Math.min(...zs); k <= Math.max(...zs); k++) {
        const key = `${i},${k}`;
        if (!this.cells.has(key)) this.cells.set(key, []);
        this.cells.get(key).push(area);
      }
    }
  }

  /** (x, z) が水面の上か。 */
  at(x, z) {
    return (this.cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []).some(([outer, ...holes]) => inside(outer, x, z) && !holes.some((h) => inside(h, x, z)));
  }

  /** 地面のくり抜き・水面・護岸。地面の奥行きを書いた後、道路を塗る前に描く。bare(x, z) は、道路や線路が渡る所か。 */
  build(bare) {
    const position = [];
    for (const [outer, ...holes] of this.areas) {
      const flat = (ring) => ring.map(([x, z]) => new THREE.Vector2(x, z)), all = [outer, ...holes].flat();
      for (const f of THREE.ShapeUtils.triangulateShape(flat(outer), holes.map(flat))) for (const i of f) position.push(all[i][0], 0, all[i][1]);
    }
    const sheet = new THREE.BufferGeometry();
    sheet.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    sheet.setAttribute("normal", new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));

    // 地面の奥行きを、いちばん遠くに戻す。ここから先は、低い所にある水面と護岸が見える
    const cut = new THREE.Mesh(sheet, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, colorWrite: false, depthFunc: THREE.AlwaysDepth,
      vertexShader: "void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "void main() { gl_FragColor = vec4(0.0); gl_FragDepth = 1.0; }",
    }));
    cut.position.y = GROUND;
    cut.renderOrder = -0.8;

    const surface = new THREE.Mesh(sheet, detail(new THREE.MeshStandardMaterial({ color: "#3e4d43", roughness: 0.16, envMapIntensity: 1.3 }), "water", {
      // 裏向きの三角形もあるので、面の向きは常に上とする。さざ波の分だけ揺らす
      paint: `
        float broad = noise(local.xz * 0.07), ripple = noise(local.xz * vec2(1.3, 2.1)) * 0.6 + noise(local.xz * 4.7) * 0.4;
        diffuseColor.rgb *= 0.72 + 0.4 * broad + 0.3 * ripple * smoothstep(160.0, 10.0, vViewPosition.z);`,
    }));
    surface.material.side = THREE.DoubleSide;
    const compile = surface.material.onBeforeCompile;
    surface.material.onBeforeCompile = (shader) => {
      compile(shader);
      shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;");
    };
    surface.position.y = GROUND - DEEP;
    surface.renderOrder = -0.75;
    surface.receiveShadow = true;

    const points = [], normals = [], colors = [], stone = new THREE.Color("#9b9c96"), top = new THREE.Color("#b9bab4");
    const quad = (a, b, c, d, n, tint) => { for (const p of [a, b, c, a, c, d]) { points.push(...p); normals.push(...n); colors.push(tint.r, tint.g, tint.b); } };
    for (const line of this.walls) for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1], [bx, bz] = line[i], l = Math.hypot(bx - ax, bz - az);
      if (l < 0.05) continue;
      const nx = (bz - az) / l, nz = -(bx - ax) / l, high = bare((ax + bx) / 2, (az + bz) / 2) ? GROUND : GROUND + KERB, low = GROUND - DEEP - 0.1;
      for (const s of [0.12, -0.12]) quad([ax + nx * s, low, az + nz * s], [bx + nx * s, low, bz + nz * s], [bx + nx * s, high, bz + nz * s], [ax + nx * s, high, az + nz * s], [nx * Math.sign(s), 0, nz * Math.sign(s)], stone);
      quad([ax + nx * 0.12, high, az + nz * 0.12], [bx + nx * 0.12, high, bz + nz * 0.12], [bx - nx * 0.12, high, bz - nz * 0.12], [ax - nx * 0.12, high, az - nz * 0.12], [0, 1, 0], top);
    }
    const banks = new THREE.BufferGeometry();
    for (const [name, list] of [["position", points], ["normal", normals], ["color", colors]]) banks.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
    const bank = new THREE.Mesh(banks, plain());
    bank.material.side = THREE.DoubleSide;
    bank.material.onBeforeCompile = ((before) => (shader) => {
      before(shader);
      shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;");
    })(bank.material.onBeforeCompile);
    bank.material.customProgramCacheKey = () => "bank";
    bank.renderOrder = -0.75;
    bank.receiveShadow = true;
    return [cut, surface, bank];
  }
}
