// 川・用水・池。国土地理院のベクトルタイルから取った実際の形に地面をくり抜き、一段低い所に水面を張る。水面は、岸の標高に沿わせる。
import * as THREE from "three";
import { detail, OVERLAY, plain } from "./surface.js?v=42";

const GROUND = -0.6, CELL = 100, PIECE = 20; // PIECE は、地形に沿わせるために水面を分ける大きさ (m)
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

/** 平らな多角形を、一定の間隔の線で分ける。axis は 0 が x、1 が z。 */
function slices(polygon, axis) {
  const values = polygon.map((p) => p[axis]), first = Math.floor(Math.min(...values) / PIECE), last = Math.ceil(Math.max(...values) / PIECE), out = [];
  const cut = (points, at, way) => points.flatMap((p, i) => {
    const q = points[(i + 1) % points.length], a = (p[axis] - at) * way, b = (q[axis] - at) * way, list = a >= 0 ? [p] : [];
    if (a * b < 0) list.push([p[0] + ((q[0] - p[0]) * a) / (a - b), p[1] + ((q[1] - p[1]) * a) / (a - b)]);
    return list;
  });
  for (let i = first; i < last; i++) {
    const part = cut(last - first > 1 ? cut(polygon, i * PIECE, 1) : polygon, (i + 1) * PIECE, -1);
    if (part.length > 2) out.push(part);
  }
  return out;
}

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
  build(bare, terrain) {
    const position = [];
    for (const [outer, ...holes] of this.areas) {
      const flat = (ring) => ring.map(([x, z]) => new THREE.Vector2(x, z)), all = [outer, ...holes].flat();
      for (const f of THREE.ShapeUtils.triangulateShape(flat(outer), holes.map(flat))) {
        for (const strip of slices(f.map((i) => all[i]), 0)) for (const part of slices(strip, 1)) {
          const points = part.map(([x, z]) => [x, terrain.at(x, z), z]);
          for (let i = 2; i < points.length; i++) position.push(...points[0], ...points[i - 1], ...points[i]);
        }
      }
    }
    const sheet = new THREE.BufferGeometry();
    sheet.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    sheet.setAttribute("normal", new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));

    // 手前の丘に隠れず、実際に見えている水面の画素に印を付ける
    const vertexShader = `void main() { vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition; ${OVERLAY} }`;
    const mark = new THREE.Mesh(sheet, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, colorWrite: false, depthWrite: false, vertexShader, fragmentShader: "void main() { gl_FragColor = vec4(0.0); }",
      stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp,
    }));
    mark.position.y = GROUND;
    mark.renderOrder = -0.82;

    // 印の付いた所だけ、地面の奥行きを、いちばん遠くに戻す。ここから先は、低い所にある水面と護岸が見える
    const cut = new THREE.Mesh(sheet, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, colorWrite: false, depthFunc: THREE.AlwaysDepth, vertexShader,
      stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc, stencilZPass: THREE.ZeroStencilOp,
      fragmentShader: "void main() { gl_FragColor = vec4(0.0); gl_FragDepth = 1.0; }",
    }));
    cut.position.y = GROUND;
    cut.renderOrder = -0.8;

    const film = (name, tint, spot) => detail(new THREE.MeshStandardMaterial({ color: "#3e4d43", roughness: 0.16, envMapIntensity: 1.3 }), name, {
      // 裏向きの三角形もあるので、面の向きは常に上とする。さざ波の分だけ揺らす
      paint: `
        ${tint}
        vec2 spot = ${spot};
        float broad = noise(local.xz * 0.07), ripple = noise(spot * vec2(1.3, 2.1)) * 0.6 + noise(spot * 4.7) * 0.4;
        diffuseColor.rgb *= 0.72 + 0.4 * broad + 0.3 * ripple * smoothstep(160.0, 10.0, vViewPosition.z);`,
    });
    const level = (material) => {
      const compile = material.onBeforeCompile;
      material.side = THREE.DoubleSide;
      material.onBeforeCompile = (shader) => {
        compile(shader);
        shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;");
      };
      return material;
    };
    // 海面に近い所ほど、海の色にする。height は、その水面の標高
    const salt = (height) => `diffuseColor.rgb = mix(vec3(0.026, 0.068, 0.092), diffuseColor.rgb, smoothstep(0.0, 3.0, ${height}));`;
    const surface = new THREE.Mesh(sheet, level(film("water", salt(`local.y - ${(DEEP - GROUND).toFixed(2)}`), "local.xz")));
    // 街の外側の川と海 (city.js)。原点から遠いので、細かい波は 512 m ごとに繰り返す
    const sea = level(film("sea", salt("local.y"), "mod(local.xz, 512.0)"));
    surface.position.y = GROUND - DEEP;
    surface.renderOrder = -0.75;
    surface.receiveShadow = true;

    const points = [], normals = [], colors = [], stone = new THREE.Color("#9b9c96"), top = new THREE.Color("#b9bab4");
    const quad = (a, b, c, d, n, tint) => { for (const p of [a, b, c, a, c, d]) { points.push(...p); normals.push(...n); colors.push(tint.r, tint.g, tint.b); } };
    const pieces = this.walls.flatMap((line) => line.slice(1).flatMap((q, i) => {
      const p = line[i], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / terrain.cell)), at = (k) => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n];
      return Array.from({ length: n }, (_, k) => [at(k), at(k + 1)]);
    }));
    for (const [[ax, az], [bx, bz]] of pieces) {
      const ga = terrain.at(ax, az), gb = terrain.at(bx, bz), l = Math.hypot(bx - ax, bz - az);
      if (l < 0.05) continue;
      const nx = (bz - az) / l, nz = -(bx - ax) / l, high = bare((ax + bx) / 2, (az + bz) / 2) ? GROUND : GROUND + KERB, low = GROUND - DEEP - 0.1;
      for (const s of [0.12, -0.12]) quad([ax + nx * s, ga + low, az + nz * s], [bx + nx * s, gb + low, bz + nz * s], [bx + nx * s, gb + high, bz + nz * s], [ax + nx * s, ga + high, az + nz * s], [nx * Math.sign(s), 0, nz * Math.sign(s)], stone);
      quad([ax + nx * 0.12, ga + high, az + nz * 0.12], [bx + nx * 0.12, gb + high, bz + nz * 0.12], [bx - nx * 0.12, gb + high, bz - nz * 0.12], [ax - nx * 0.12, ga + high, az - nz * 0.12], [0, 1, 0], top);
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
    this.looks = { mark: mark.material, cut: cut.material, sea, bank: bank.material };
    return [mark, cut, surface, bank];
  }
}
