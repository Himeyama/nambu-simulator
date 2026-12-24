// ホームドア。動かない部分は駅と一緒に作り、扉だけを動かす。
// "bar" は細い柱と横棒の簡易型（スマートホームドア）、"wall" は腰の高さの壁型。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const TOP = 1.1;
const INSET = 0.5; // ホームの端から扉の中心まで
const DOORS = [-7.23, -2.41, 2.41, 7.23]; // 車両の中心から見たドアの位置 (m)
const TYPES = { bar: { half: 1.35, post: 0.5 }, wall: { half: 1.05, post: 0.12 } };
export const centers = (middle) => Array.from({ length: 6 }, (_, car) => DOORS.map((d) => middle - 50 + car * 20 + d)).flat();
/** その面に止まる列車の中心（駅の中心から）。 */
const stopOf = (station, spec) => (spec[0] === "down" ? station.down : 0);

export function fixedDoors(b, station, spec, edge, inward, p) {
  const { half, post } = TYPES[station.doors], places = centers(stopOf(station, spec)).filter((z) => z > p.from + 2 && z < p.to - 2);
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
    add(0.09, 1.24, 0.05, 0.03, "#30363a");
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
      if (typeof spec === "number") continue;
      const { half } = TYPES[station.doors], mesh = new THREE.InstancedMesh(shapes[station.doors], this.material, 48), leaves = [];
      for (const z of centers(stopOf(station, spec))) {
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

/** 車体の側面に、開いたドアの口を描く。width は 0〜1。 */
export function doorways(node, base, material) {
  const geometry = new THREE.PlaneGeometry(1.3, 1.86), list = { 1: [], [-1]: [] };
  for (const side of [1, -1]) for (const z of DOORS) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(side * 1.515, 2.06, z);
    mesh.rotation.y = (side * Math.PI) / 2;
    mesh.visible = false;
    node.add(mesh);
    list[side].push(mesh);
  }
  return (side, width) => {
    for (const s of [1, -1]) for (const mesh of list[s]) {
      const w = s === side ? width : 0;
      mesh.visible = w > 0.02;
      mesh.scale.x = Math.max(0.02, w);
    }
  };
}
