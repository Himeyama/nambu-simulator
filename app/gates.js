// ホームドア。動かない部分は駅と一緒に作り、扉だけを動かす。
// "bar" は細い柱と横棒の簡易型（スマートホームドア）、"wall" は腰の高さの壁型。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const TOP = 1.1;
const INSET = 0.5; // ホームの端から扉の中心まで
// 車両の中心から見たドアの位置 (m)。車両モデルの扉に合わせてある。両端の車両は、運転台寄りの扉だけ中央に近い
const DOORS = [-7.41, -2.47, 2.47, 7.41], LEAD = [-7.41, -2.47, 2.47, 6], TAIL = [-6, -2.47, 2.47, 7.41];
const HALF_DOOR = 0.65, SILL = 1.13, LINTEL = 2.98;
const TYPES = { bar: { half: 1.35, post: 0.5 }, wall: { half: 1.05, post: -0.04 } };
/** 中心が middle の、cars 両の列車の扉の位置。 */
export const centers = (middle, cars = 6) => Array.from({ length: cars }, (_, car) => (car === 0 ? TAIL : car === cars - 1 ? LEAD : DOORS).map((d) => middle - (cars - 1) * 10 + car * 20 + d)).flat();
/** その面に止まる列車の中心（駅の中心から）。 */
const stopOf = (station, spec) => (spec[0] === "down" ? station.down : 0);

export function fixedDoors(b, station, spec, edge, inward, p, cars) {
  if (!station.doors) return; // ホームドアの無い駅
  const { half, post } = TYPES[station.doors], places = centers(stopOf(station, spec), cars).filter((z) => z > p.from + 2 && z < p.to - 2);
  const x = (z) => edge(z) + inward * INSET;
  const run = (from, to) => {
    if (to - from < 0.2) return;
    const m = (from + to) / 2, length = to - from;
    if (station.doors === "wall") {
      b.ribbon(TOP, 1.3, from, to, (z) => x(z) + 0.09, (z) => x(z) - 0.09, "#e9ecec", { caps: true });
      if (length > 1.4) b.ribbon(TOP + 0.62, 0.5, from + 0.35, to - 0.35, (z) => x(z) + 0.096, (z) => x(z) - 0.096, "#53656d");
      b.ribbon(TOP + 0.32, 0.1, from, to, (z) => x(z) + 0.097, (z) => x(z) - 0.097, "#f2c91c");
    } else {
      b.ribbon(TOP + 0.18, 0.07, from, to, (z) => x(z) + 0.03, (z) => x(z) - 0.03, "#d7dbdb");
      b.ribbon(TOP + 0.25, 0.75, from, to, (z) => x(z) + 0.012, (z) => x(z) - 0.012, "#c3cdd0");
      b.ribbon(TOP + 1.0, 0.09, from, to, (z) => x(z) + 0.035, (z) => x(z) - 0.035, "#f2c91c");
      for (let z = m - length / 2 + 0.05; z <= to; z += Math.max(1, length / 2)) b.box(x(z), TOP, z, 0.07, 1.05, 0.07, "#aab1b2");
    }
  };
  let last = p.from + 1;
  for (const z of places) {
    run(last, z - half - post);
    for (const side of [-1, 1]) {
      const at = z + side * (half + post / 2);
      if (station.doors === "bar") {
        b.box(x(at), TOP, at, 0.24, 1.28, post, "#eef0ef");
        b.box(x(at), TOP + 1.05, at, 0.25, 0.1, post + 0.01, "#f2c91c");
        b.box(x(at) + inward * 0.125, TOP + 0.55, at, 0.01, 0.22, 0.2, "#2c3032");
      }
    }
    last = z + half + post;
  }
  run(last, p.to - 1);
}

function leaf(kind) {
  const { half } = TYPES[kind], parts = [];
  const add = (w, h, d, y, value) => {
    const g = new THREE.BoxGeometry(w, h, d).translate(0, y + h / 2, 0).toNonIndexed(), c = new THREE.Color(value);
    g.deleteAttribute("uv");
    g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
    parts.push(g);
  };
  if (kind === "bar") {
    for (const y of [0.32, 0.62, 0.92]) add(0.05, 0.08, half, y, y > 0.9 ? "#f2c91c" : "#dfe3e3");
    parts.push(...[-1, 1].map((s) => { add(0.055, 0.72, 0.05, 0.3, "#b9c0c1"); return parts.pop().translate(0, 0, s * (half / 2 - 0.025)); }));
  } else {
    add(0.07, 1.24, half, 0.03, "#dfe4e4");
    add(0.076, 0.5, half - 0.36, 0.62, "#5f737c");
    add(0.078, 0.1, half, 0.32, "#f2c91c");
  }
  return mergeGeometries(parts);
}

export class Gates {
  constructor(world, route, lines) {
    this.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 });
    this.materials = [this.material];
    const shapes = { bar: leaf("bar"), wall: leaf("wall") }, dummy = new THREE.Object3D();
    this.sets = [];
    for (const station of lines.stations) for (const p of station.platforms) for (const [spec, inward] of [[p.left, -1], [p.right, 1]]) {
      if (typeof spec === "number" || (lines.look && spec[0] === "within") || !station.doors) continue;
      const { half } = TYPES[station.doors], mesh = new THREE.InstancedMesh(shapes[station.doors], this.material, lines.cars * 8), leaves = [];
      for (const z of centers(stopOf(station, spec), lines.cars)) {
        if (z < p.from + 2 || z > p.to - 2) continue;
        const s = station.middle + z, d = lines.edge(spec, s) + inward * INSET, pose = route.at(s), angle = route.angle(s);
        for (const side of [-1, 1]) leaves.push({ x: pose.x + Math.cos(angle) * d, y: pose.h + TOP, z: pose.z - Math.sin(angle) * d, angle, side, half });
      }
      mesh.count = leaves.length;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      world.add(mesh);
      this.sets.push({ mesh, leaves, station, track: spec[0], open: 0, shown: -1, goal: 0 });
    }
    this.dummy = dummy;
  }

  /** (x, z) の近くの、閉じている扉。half は長さの半分。 */
  closed(x, z) {
    const list = [];
    for (const { mesh, leaves, open } of this.sets) if (mesh.visible && open < 0.5) for (const f of leaves) {
      const along = (f.side * f.half) / 2, cx = f.x + Math.sin(f.angle) * along, cz = f.z + Math.cos(f.angle) * along;
      if (Math.abs(cx - x) < 2 && Math.abs(cz - z) < 2) list.push({ x: cx, y: f.y, z: cz, angle: f.angle, half: f.half / 2 });
    }
    return list;
  }

  /** wanted(station, track) は、いま開いているべきか。 */
  update(position, dt, wanted) {
    for (const set of this.sets) {
      set.mesh.visible = Math.abs(set.station.middle - position) < 420;
      if (!set.mesh.visible) continue;
      const goal = set.track === "x" ? 0 : wanted(set.station, set.track) ? 1 : 0;
      set.open += THREE.MathUtils.clamp(goal - set.open, -dt / 2.2, dt / 2.2);
      if (set.open === set.shown) continue;
      set.shown = set.open;
      const slide = THREE.MathUtils.smoothstep(set.open, 0, 1);
      set.leaves.forEach((leaf, i) => {
        const along = leaf.side * (leaf.half / 2 + slide * (leaf.half - 0.06));
        this.dummy.position.set(leaf.x + Math.sin(leaf.angle) * along, leaf.y, leaf.z + Math.cos(leaf.angle) * along);
        this.dummy.rotation.y = leaf.angle;
        this.dummy.updateMatrix();
        set.mesh.setMatrixAt(i, this.dummy.matrix);
      });
      set.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

/** 車体の形から扉を分ける。頂点は元のものを使い回し、片側の扉を抜いた車体と、扉だけの三角形を作る。 */
const split = new Map();
function parts(geometry, lead) {
  if (split.has(geometry)) return split.get(geometry);
  const { position } = geometry.attributes, index = geometry.index?.array ?? Uint32Array.from({ length: position.count }, (_, i) => i);
  const body = { 1: [], [-1]: [] }, leaves = { 1: [], [-1]: [] };
  for (let i = 0; i < index.length; i += 3) {
    const t = [index[i], index[i + 1], index[i + 2]], z = t.map((v) => position.getZ(v)), side = Math.sign(position.getX(t[0]));
    let door = null;
    if (t.every((v) => position.getX(v) * side > 1.2 && position.getY(v) > SILL - 0.01 && position.getY(v) < LINTEL + 0.01)) {
      const y = t.map((v) => position.getY(v)), frame = Math.min(...y) > LINTEL - 0.012 || Math.max(...y) < SILL + 0.006; // 上下の枠は動かない
      if (!frame) door = (lead ? LEAD : DOORS).find((c) => z.every((v) => Math.abs(v - c) < HALF_DOOR + 0.01)) ?? null;
    }
    for (const s of [1, -1]) if (door === null || s !== side) body[s].push(...t);
    if (door !== null) for (const half of [1, -1]) { // 左右の扉の境で切り分け、戸袋の側の端 jamb へ引き込む
      const jamb = door + half * HALF_DOOR, cut = [], d = z.map((v) => (v - door) * half);
      for (let k = 0; k < 3; k++) { // 頂点は [元の頂点 a, b, a から b への割合]
        const n = (k + 1) % 3;
        if (d[k] >= 0) cut.push([t[k], t[k], 0]);
        if (d[k] * d[n] < 0) cut.push([t[k], t[n], d[k] / (d[k] - d[n])]);
      }
      for (let k = 2; k < cut.length; k++) for (const v of [cut[0], cut[k - 1], cut[k]]) leaves[side].push([...v, jamb]);
    }
  }
  const made = leaves[1].length || leaves[-1].length ? {} : null;
  if (made) for (const s of [1, -1]) {
    const open = new THREE.BufferGeometry();
    for (const name in geometry.attributes) open.setAttribute(name, geometry.attributes[name]);
    open.setIndex(body[s]);
    open.boundingSphere = geometry.boundingSphere;
    made[s] = { open, leaves: leaves[s] };
  }
  split.set(geometry, made);
  return made;
}
/** 1両のある面の、扉だけの形。 */
function doorLeaves(geometry, leaves) {
  const out = new THREE.BufferGeometry();
  for (const name in geometry.attributes) {
    const from = geometry.attributes[name], to = new THREE.Float32BufferAttribute(leaves.length * from.itemSize, from.itemSize);
    leaves.forEach(([a, c, t], i) => { for (let k = 0; k < from.itemSize; k++) to.setComponent(i, k, from.getComponent(a, k) * (1 - t) + from.getComponent(c, k) * t); });
    out.setAttribute(name, to);
  }
  out.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2, 0), 9);
  const home = Array.from(leaves, (_, i) => out.attributes.position.getZ(i));
  return [out, (width) => {
    const { position } = out.attributes;
    leaves.forEach(([, , , jamb], i) => position.setZ(i, jamb + (home[i] - jamb) * (1 - width)));
    position.needsUpdate = true;
  }];
}

/** 車両の扉を動かす。node は車両、base はその元の向き。side は列車の向きで見た左右、width は 0（閉）〜1（開）。 */
export function doorways(node, base) {
  const turned = new THREE.Vector3(1, 0, 0).applyQuaternion(base).x < 0 ? -1 : 1, lead = /^Car[16]$/.test(node.name);
  const panels = [];
  node.children.filter((o) => o.isMesh).forEach((mesh) => {
    const made = parts(mesh.geometry, lead);
    if (made) panels.push({ mesh, whole: mesh.geometry, made, moving: {} });
  });
  const shown = { 1: 0, [-1]: 0 };
  return (side, width) => {
    for (const s of [1, -1]) {
      const w = s === side && width > 0.005 ? width : 0, local = s * turned;
      if (w === shown[s]) continue;
      shown[s] = w;
      for (const p of panels) {
        if (!p.made[local].leaves.length) continue;
        if (w && !p.moving[local]) {
          const [geometry, slide] = doorLeaves(p.whole, p.made[local].leaves), mesh = new THREE.Mesh(geometry, p.mesh.material);
          mesh.receiveShadow = true;
          mesh.renderOrder = p.mesh.renderOrder;
          node.add(mesh);
          p.moving[local] = { mesh, slide };
        }
        p.mesh.geometry = shown[1] ? p.made[turned].open : shown[-1] ? p.made[-turned].open : p.whole;
        const moving = p.moving[local];
        if (moving) {
          moving.mesh.visible = w > 0 && w < 0.97; // 開ききった扉は戸袋の中
          if (moving.mesh.visible) moving.slide(w);
        }
      }
    }
  };
}
