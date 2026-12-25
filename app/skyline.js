// 遠くの街。空高くから見たときに、細かく作った区画の外側を、窓の無い簡単な建物と線路の帯で埋める。
// 沿線のすべてを1つの形にまとめ、細かい区画のある範囲だけを抜いて描くので、描画は2回で済む。形は、初めて高く上がったときに、数フレームに分けて作る。
import * as THREE from "three";

const GROUND = -0.6;
const WALLS = ["#d9d6cf", "#cdc9c2", "#b9bfc2", "#b4b9ba", "#cfc9bc", "#8fa3ad", "#c6cccd", "#cfcabf", "#c6cbdd", "#c9ced0", "#cfd2d2", "#c9ced0"]; // 建物の種類ごとの壁
const ROOFS = ["#5b5a58", "#aaa9a4", "#a9adae", "#7f8c93", "#a0a19c"];

export class Skyline {
  constructor(world, town, chunk) {
    this.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
    this.starts = []; // 区画ごとの、始まりの位置（三角形の頂点の並びの中で）
    this.meshes = [];
    this.work = this.#build(world, town, chunk);
  }

  *#build(world, { route, buildings, roofs, terrain, lines }, chunk) {
    const last = Math.ceil(route.end / chunk), position = [], normal = [], tint = [], index = [], color = new THREE.Color(), { starts } = this;
    /** 凸の面。頂点を扇形に結ぶ。 */
    const face = (points, n, c) => {
      const first = position.length / 3;
      for (let i = 2; i < points.length; i++) index.push(first, first + i - 1, first + i);
      color.set(c);
      for (const p of points) { position.push(...p); normal.push(n[0] * 127, n[1] * 127, n[2] * 127); tint.push(color.r * 255, color.g * 255, color.b * 255); }
    };
    for (let k = 0; k <= last; k++) {
      if (k % 12 === 0) yield;
      starts.push(index.length);
      const origin = route.at(k * chunk);
      for (const [i, [code, size, ...steps]] of (buildings[k] ?? []).entries()) {
        const ring = [];
        for (let j = 0, x = origin.x, z = origin.z; j < steps.length; j += 2) ring.push([(x += steps[j] / 10), (z += steps[j + 1] / 10)]);
        const base = GROUND + ring.reduce((n, p) => n + terrain.at(...p), 0) / ring.length, low = Math.floor(code / 100) / 10, foot = base + (low || -1.5), top = base + size / 10, type = code % 100;
        ring.forEach((p, j) => {
          const q = ring[(j + 1) % ring.length], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1, a = [p[0], foot, p[1]], b = [q[0], foot, q[1]], c = [q[0], top, q[1]], d = [p[0], top, p[1]];
          face([a, b, c, d], [-dz / l, 0, dx / l], WALLS[type] ?? WALLS[2]);
        });
        const roof = roofs[k]?.[i] || ROOFS[type] || ROOFS[2];
        for (const t of THREE.ShapeUtils.triangulateShape(ring.map(([x, z]) => new THREE.Vector2(x, -z)), [])) face(t.map((n) => [ring[n][0], top, ring[n][1]]), [0, 1, 0], roof);
      }
      // 線路の帯
      const edge = (s) => { const p = route.at(s), a = route.angle(s), { left, right } = lines.bounds(s); return [left, right].map((d) => [p.x + Math.cos(a) * d, p.h - 0.1, p.z - Math.sin(a) * d]); };
      const [[a, b], [c, d]] = [edge(k * chunk), edge(Math.min(route.end, (k + 1) * chunk))];
      face([a, b, d, c].toReversed(), [0, 1, 0], "#8b8781");
      if (origin.deck > 3) for (const [p, q, s] of [[a, c, 1], [b, d, -1]]) {
        const under = ([x, y, z]) => [x, y - origin.deck, z], n = [Math.cos(route.angle(k * chunk)) * s, 0, -Math.sin(route.angle(k * chunk)) * s], f = [p, under(p), under(q), q];
        face(s > 0 ? f : f.toReversed(), n, "#a9adb0");
      }
    }
    starts.push(index.length);
    const order = new THREE.BufferAttribute(new Uint32Array(index), 1);
    const attributes = [["position", new THREE.BufferAttribute(new Float32Array(position), 3)], ["normal", new THREE.BufferAttribute(new Int8Array(normal), 3, true)], ["color", new THREE.BufferAttribute(new Uint8Array(tint), 3, true)]];
    this.meshes = [0, 1].map(() => { // 細かい区画の手前と先
      const geometry = new THREE.BufferGeometry();
      for (const [name, list] of attributes) geometry.setAttribute(name, list);
      geometry.setIndex(order);
      const mesh = new THREE.Mesh(geometry, this.material);
      mesh.frustumCulled = false;
      world.add(mesh);
      return mesh;
    });
  }

  /** 細かく作ってある区画 first〜last の外だけを描く。shown が false なら何も描かない。 */
  update(shown, first, last) {
    if (shown && this.work?.next().done) this.work = null;
    if (this.work) return;
    const { starts, meshes } = this, end = starts.length - 1, a = starts[Math.min(end, Math.max(0, first))], b = starts[Math.min(end, Math.max(0, last + 1))];
    for (const mesh of meshes) mesh.visible = shown;
    meshes[0].geometry.setDrawRange(0, a);
    meshes[1].geometry.setDrawRange(b, starts[end] - b);
  }
}
