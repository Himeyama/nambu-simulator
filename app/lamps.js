// 交差点の信号機の形。いま多い薄型の LED 灯器を、公開されている写真（signal-net.sakura.ne.jp の「最近の信号機の動向」）の比率と、レンズの直径（250 mm・300 mm）から決めてある。
// - 0: 庇の無い、平らな 250 mm の低コスト灯器。2本の細い腕に、少し下を向けて付ける
// - 1: 短い庇の付いた 300 mm の薄型灯器。太い1本の腕に付ける
// 座標は、柱の根元が原点で、灯は走ってくる車（-z）へ向く。x は、車から見て左が正。メーカーの標章や銘板は入れない。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { dim, shadePoints, shadeShapes } from "./shade.js?v=90";

const X = -2.7, Y = 5.35; // 灯器の中心
const TYPES = [
  { lens: 0.125, pitch: 0.322, size: [0.99, 0.34], tilt: -0.2, z: -0.13, arms: [5.44, 5.3], arm: 0.022, body: "#8d979b" },
  { lens: 0.15, pitch: 0.4, size: [1.2, 0.43], tilt: -0.07, z: -0.16, arms: [5.35], arm: 0.043, body: "#c9ced0" },
];
export const PLATE = [5.37, 5.35]; // 地名の標識の中心の高さ
const WALK = { y: 3.05, z: -0.3, size: [0.34, 0.67], pane: 0.25, gap: 0.163 }; // 歩行者用。gap は、中心から窓の中心まで
const METAL = "#b4b9b8", DARK = "#17191a", ZINC = "#a5abab";

const paint = (geometry, value) => {
  const g = geometry.index ? geometry.toNonIndexed() : geometry, c = new THREE.Color(value);
  g.deleteAttribute("uv");
  g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
  return g;
};
const box = (w, h, d, x, y, z, tint) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), tint);
/** a から b への丸い棒。 */
const tube = (a, b, r, tint, sides = 10, r2 = r) => {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), l = p.distanceTo(q), way = q.clone().sub(p).normalize();
  return paint(new THREE.CylinderGeometry(r2, r, l, sides).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way)).translate(...p.add(q).multiplyScalar(0.5).toArray()), tint);
};
const outline = (w, h, r) => {
  const s = new THREE.Shape(), [x, y] = [w / 2, h / 2];
  s.moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r).lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y).lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y);
  return s;
};
/** 角の丸い箱。z は、奥行き d の中心。 */
const slab = (w, h, d, r, bevel, x, y, z, tint, fine, holes = []) => {
  const shape = outline(w - bevel * 2, h - bevel * 2, r);
  shape.holes = holes;
  return paint(new THREE.ExtrudeGeometry(shape, { depth: d - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: fine ? 3 : 1, curveSegments: fine ? 6 : 2 }).translate(x, y, z - d / 2 + bevel), tint);
};
/** レンズの周りの、短い庇。上が長く、横へ回るほど短い。 */
const hood = (r, long, x, y, z, fine) => {
  const n = fine ? 22 : 8, position = [], at = (i) => { const t = (i / n - 0.5) * 2 * 2.35, k = Math.min(1, Math.max(0, (Math.abs(t) - 1.05) / 1.1)); return [t, 0.035 + (long - 0.035) * (1 - k * k * (3 - 2 * k))]; };
  for (let i = 0; i < n; i++) {
    const [[a, p], [b, q]] = [at(i), at(i + 1)], v = (t, l, s) => [x + Math.sin(t) * (r + s), y + Math.cos(t) * (r + s), z - l];
    for (const s of [0, 0.004]) position.push(...v(a, 0, s), ...v(b, 0, s), ...v(b, q, s), ...v(a, 0, s), ...v(b, q, s), ...v(a, p, s));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.computeVertexNormals();
  return paint(g, "#2b2f31");
};
const ring = (r0, r1, x, y, z, tint, fine) => paint(new THREE.RingGeometry(r0, r1, fine ? 28 : 12).rotateY(Math.PI).translate(x, y, z), tint);

/** 灯器の、中心を原点にした形。正面は z = 0。 */
function head(type, fine) {
  const { lens, pitch, size: [w, h], body } = TYPES[type], parts = [], at = [pitch, 0, -pitch];
  if (type === 0) {
    parts.push(slab(w, h, 0.07, 0.05, 0.012, 0, 0, 0.035, body, fine));
    for (const x of at) parts.push(ring(lens - 0.004, lens + 0.009, x, 0, -0.002, DARK, fine));
    if (!fine) return parts;
    parts.push(slab(w - 0.1, h - 0.1, 0.05, 0.04, 0.02, 0, 0, 0.09, body, fine)); // 裏のふくらみ
    for (const x of [-0.37, 0, 0.37]) parts.push(box(0.05, 0.014, 0.03, x, h / 2 + 0.005, 0.03, ZINC)); // ふたの金具
    for (const x of [-0.22, 0.22]) parts.push(box(0.018, 0.02, 0.03, x, -h / 2 - 0.006, 0.02, DARK));
    for (const s of [1, -1]) parts.push(box(0.03, 0.15, 0.05, s * (w / 2 + 0.012), 0, 0.045, ZINC), box(0.02, 0.028, 0.028, s * (w / 2 + 0.032), 0.045, 0.045, DARK), box(0.02, 0.028, 0.028, s * (w / 2 + 0.032), -0.045, 0.045, DARK));
    return parts;
  }
  for (const [i, x] of at.entries()) {
    parts.push(slab(pitch - 0.006, h, 0.1, i === 1 ? 0.035 : 0.075, 0.022, x, 0, 0.05, body, fine));
    parts.push(ring(lens - 0.002, lens + 0.022, x, 0, -0.003, "#24282a", fine), hood(lens + 0.02, 0.17, x, 0, 0, fine));
    if (!fine) continue;
    parts.push(slab(pitch - 0.07, h - 0.13, 0.06, 0.05, 0.025, x, 0.01, 0.12, body, fine)); // 裏の、台形のふくらみ
    parts.push(box(0.07, 0.02, 0.022, x, -h / 2 + 0.014, -0.008, body), box(0.016, 0.022, 0.014, x, -h / 2 + 0.018, -0.022, ZINC)); // 留め金
  }
  if (fine) for (const s of [1, -1]) parts.push(tube([s * 0.59, 0, 0.055], [s * 0.66, 0, 0.055], 0.035, ZINC, 12), box(0.04, 0.05, 0.05, s * 0.655, 0, 0.055, METAL));
  return parts;
}

/** 歩行者用。二つの窓が奥まり、上の縁が短い庇になる。 */
function walkHead(fine) {
  const { y, z, size: [w, h], pane, gap } = WALK, parts = [], tint = "#9aa3a6", face = z - 0.055;
  const holes = fine ? [gap, -gap].map((c) => { const p = new THREE.Path(), r = 0.025, a = pane / 2 + 0.008; p.moveTo(-a + r, c - a).lineTo(-a, c - a + r).lineTo(-a, c + a - r).lineTo(-a + r, c + a).lineTo(a - r, c + a).lineTo(a, c + a - r).lineTo(a, c - a + r).lineTo(a - r, c - a).closePath(); return p; }) : [];
  if (!fine) return [box(w, h, 0.11, 0, y, z, tint), ...[gap, -gap].map((c) => box(pane, pane, 0.01, 0, y + c, face - 0.004, DARK))];
  parts.push(slab(w, h, 0.05, 0.03, 0.008, 0, y, z - 0.03, tint, fine, holes), slab(w - 0.01, h - 0.01, 0.06, 0.04, 0.02, 0, y, z + 0.025, tint, fine));
  for (const c of [gap, -gap]) {
    const top = y + c + pane / 2 + 0.012;
    parts.push(box(pane + 0.05, 0.008, 0.065, 0, top, face - 0.03, tint)); // 庇
    for (const s of [1, -1]) {
      const g = new THREE.BufferGeometry(), x = s * (pane / 2 + 0.021);
      g.setAttribute("position", new THREE.Float32BufferAttribute([x, top, face, x, top, face - 0.062, x, top - 0.17, face], 3));
      g.computeVertexNormals();
      parts.push(paint(g, tint));
    }
  }
  for (const s of [1, -1]) for (const c of [0.13, -0.17]) parts.push(box(0.03, 0.035, 0.05, s * (w / 2 + 0.01), y + c, z - 0.005, ZINC));
  for (const s of [1, -1]) { // 上下の軸と、柱へつなぐ腕
    const end = y + s * (h / 2);
    parts.push(tube([0, end - s * 0.01, z], [0, end + s * 0.05, z], 0.035, ZINC, 12), tube([0, end + s * 0.05, z - 0.02], [0, end + s * 0.05, 0], 0.024, ZINC, 8), tube([0, end + s * 0.05 - 0.035, 0], [0, end + s * 0.05 + 0.035, 0], 0.098, ZINC, 14));
  }
  return parts;
}

function whole(type, fine) {
  const t = TYPES[type], sides = fine ? 16 : 7, parts = [tube([0, -0.3, 0], [0, 6.35, 0], 0.095, METAL, sides, 0.075), tube([0, 6.35, 0], [0, 6.38, 0], 0.08, METAL, sides, 0.05)];
  const end = X - t.size[0] / 2 - 0.12;
  for (const y of t.arms) parts.push(tube([0, y, 0], [end, y, 0], t.arm, METAL, fine ? 10 : 5));
  const tilt = new THREE.Matrix4().makeRotationX(t.tilt).setPosition(X, Y, t.z);
  parts.push(...head(type, fine).map((g) => g.applyMatrix4(tilt)), ...walkHead(fine));
  if (!fine) return mergeGeometries(parts);
  for (const y of t.arms) parts.push(tube([0, y - 0.05, 0], [0, y + 0.05, 0], 0.102, ZINC, 16), box(0.05, 0.07, 0.15, 0, y, 0.09, ZINC), tube([end, y, 0], [end - 0.008, y, 0], t.arm + 0.004, DARK, 10));
  if (type === 0) for (const s of [1, -1]) { // 2本の腕をはさむ縦の金具と、灯器の横へ回る平たい棒
    const x = X + s * (t.size[0] / 2 + 0.025);
    parts.push(box(0.045, 0.24, 0.012, x, 5.37, 0.03, ZINC), box(0.045, 0.24, 0.012, x, 5.37, -0.03, ZINC), box(0.008, 0.06, 0.13, x, Y, -0.07, ZINC));
  } else for (const s of [1, -1]) parts.push(box(0.06, 0.13, 0.12, X + s * 0.655, Y, -0.03, ZINC), tube([X + s * 0.655 - 0.03, Y, 0], [X + s * 0.655 + 0.03, Y, 0], 0.055, ZINC, 14));
  parts.push(tube([0, 6.25, 0], [X + 0.9, t.arms[0] + 0.02, 0], 0.012, ZINC, 6)); // 腕を吊る棒
  parts.push(box(0.2, 0.32, 0.13, 0, 1.55, 0.16, "#aeb4b3"), box(0.17, 0.29, 0.01, 0, 1.55, 0.229, "#b9bfbe"), tube([0.05, 1.7, 0.13], [0.05, 5.2, 0.1], 0.014, "#8b9191", 6)); // 端子箱と配線の管
  for (const y of [1.45, 1.66]) parts.push(tube([0, y - 0.012, 0], [0, y + 0.012, 0], 0.1, ZINC, 14));
  parts.push(tube([X + 0.1, Y - 0.12, t.z + 0.12], [X + 0.35, Y - 0.1, -0.02], 0.009, DARK, 5)); // 灯器へ入る電線
  return mergeGeometries(parts);
}
/** 陰影を焼く形。scripts/export_scooter.py が書き出す。 */
export const signalGear = () => [0, 1].map((type) => whole(type, true));

/** LED の粒が並ぶ丸いレンズ。光らせる色は、描くときに掛ける。 */
function lensMap() {
  const S = 256, canvas = Object.assign(document.createElement("canvas"), { width: S, height: S }), g = canvas.getContext("2d");
  g.fillStyle = "#565656";
  g.fillRect(0, 0, S, S);
  const glow = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  glow.addColorStop(0, "rgba(255,255,255,.22)");
  glow.addColorStop(1, "rgba(0,0,0,.25)");
  g.fillStyle = glow;
  g.fillRect(0, 0, S, S);
  g.fillStyle = "#fff";
  for (let k = 0; k < 8; k++) for (let i = 0; i < Math.max(1, k * 6); i++) { const a = (i / Math.max(1, k * 6)) * Math.PI * 2 + k * 0.3; g.beginPath(); g.arc(S / 2 + Math.cos(a) * k * 16.4, S / 2 + Math.sin(a) * k * 16.4, 4.7, 0, Math.PI * 2); g.fill(); }
  return texture(canvas);
}
const texture = (canvas) => Object.assign(new THREE.CanvasTexture(canvas), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 });

/** 歩行者用の、立つ人（walking = false）と歩く人の絵。形を LED の粒で埋める。 */
function manMap(walking) {
  const S = 256, make = () => Object.assign(document.createElement("canvas"), { width: S, height: S }).getContext("2d"), form = make(), g = make(), u = S / 100;
  const limb = (wide, ...points) => { form.lineWidth = wide * u; form.beginPath(); points.forEach(([x, y], i) => (i ? form.lineTo(x * u, y * u) : form.moveTo(x * u, y * u))); form.stroke(); };
  Object.assign(form, { strokeStyle: "#fff", fillStyle: "#fff", lineCap: "round", lineJoin: "round" });
  const disc = (x, y, r) => { form.beginPath(); form.arc(x * u, y * u, r * u, 0, Math.PI * 2); form.fill(); };
  if (walking) { // 左へ歩く
    disc(47, 15, 8);
    limb(5, [38, 12], [56, 11]); // 帽子のつば
    limb(21, [53, 36], [54, 53]);
    limb(8, [47, 32], [37, 46], [22, 50]);
    limb(8, [62, 32], [70, 45], [69, 56]);
    limb(10, [50, 58], [45, 74], [36, 91]);
    limb(10, [58, 58], [64, 74], [74, 90]);
  } else {
    disc(50, 14, 8);
    limb(5, [40, 11], [60, 11]);
    limb(24, [50, 38], [50, 51]);
    limb(8, [35, 31], [31, 46], [30, 58]);
    limb(8, [65, 31], [69, 46], [70, 58]);
    limb(11, [43.5, 58], [43, 91]);
    limb(11, [56.5, 58], [57, 91]);
  }
  const { data } = form.getImageData(0, 0, S, S);
  g.fillStyle = "#0a0a0a";
  g.fillRect(0, 0, S, S);
  g.globalAlpha = 0.45;
  g.drawImage(form.canvas, 0, 0);
  g.globalAlpha = 1;
  g.fillStyle = "#fff";
  for (let r = 0, y = 6; y < S; y += 8.4, r++) for (let x = 5 + (r % 2) * 4.8; x < S; x += 9.6) if (data[(Math.round(y) * S + Math.round(x)) * 4 + 3] > 128) { g.beginPath(); g.arc(x, y, 3.1, 0, Math.PI * 2); g.fill(); }
  return texture(g.canvas);
}

const LIT = ["#12e6a0", "#ffb81f", "#ff2b1e"], OFF = ["#1c2b28", "#2b2922", "#2c2020"];

/** 見えている信号機を、近くは細かい形、遠くは簡単な形で描く。 */
export class SignalLamps {
  constructor(world, most) {
    this.metal = shadePoints(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.1, side: THREE.DoubleSide }));
    const fine = signalGear(), rough = [0, 1].map((type) => whole(type, false));
    shadeShapes(fine, "data/signal-shade.bin");
    for (const g of rough) g.setAttribute("shade", new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count).fill(255), 1, true));
    const make = (geometry, material, count) => { const m = new THREE.InstancedMesh(geometry, material, count); Object.assign(m, { count: 0, frustumCulled: false }); world.add(m); return m; };
    this.bodies = [0, 1].map((type) => [make(rough[type], this.metal, most), make(fine[type], this.metal, 160)]);
    for (const m of this.bodies.flat()) Object.assign(m, { castShadow: true, receiveShadow: true });
    this.lenses = make(new THREE.CircleGeometry(1, 24).rotateY(Math.PI), new THREE.MeshBasicMaterial({ map: lensMap() }), most * 3);
    this.men = [false, true].map((walking) => make(new THREE.PlaneGeometry(WALK.pane, WALK.pane).rotateY(Math.PI), new THREE.MeshBasicMaterial({ map: manMap(walking) }), most));
    const foot = new THREE.PlaneGeometry(1.2, 1.2).rotateX(-Math.PI / 2).translate(0, 0.03, 0);
    this.feet = make(foot, dim("textures/signal-foot.jpg"), most);
    for (const m of [this.lenses, ...this.men]) m.setColorAt(0, new THREE.Color());
    // 柱の足元から見た、レンズと絵の場所
    this.spots = TYPES.map((t) => { const tilt = new THREE.Matrix4().makeRotationX(t.tilt).setPosition(X, Y, t.z); return [t.pitch, 0, -t.pitch].map((x) => tilt.clone().multiply(new THREE.Matrix4().makeTranslation(x, 0, -0.004)).scale(new THREE.Vector3(t.lens, t.lens, 1))); });
    this.panes = [WALK.gap, -WALK.gap].map((c) => new THREE.Matrix4().makeTranslation(0, WALK.y + c, WALK.z - 0.035));
    this.far = [WALK.gap, -WALK.gap].map((c) => new THREE.Matrix4().makeTranslation(0, WALK.y + c, WALK.z - 0.066));
    this.matrix = new THREE.Matrix4();
    this.color = new THREE.Color();
    this.materials = [this.metal];
    this.count = 0;
  }
  begin() { this.count = 0; for (const m of this.bodies.flat()) m.count = 0; }
  /** pose に立つ信号機を足す。near なら細かい形。 */
  add(type, pose, near) {
    const i = this.count++, bodies = this.bodies[type], body = near && bodies[1].count < 160 ? bodies[1] : bodies[0], { matrix } = this;
    body.setMatrixAt(body.count++, pose);
    this.feet.setMatrixAt(i, pose);
    this.spots[type].forEach((m, k) => this.lenses.setMatrixAt(i * 3 + k, matrix.multiplyMatrices(pose, m)));
    const panes = body === bodies[1] ? this.panes : this.far;
    this.men.forEach((mesh, k) => mesh.setMatrixAt(i, matrix.multiplyMatrices(pose, panes[k])));
  }
  end() {
    this.lenses.count = this.count * 3;
    for (const m of [this.feet, ...this.men]) m.count = this.count;
    for (const m of [...this.bodies.flat(), this.lenses, this.feet, ...this.men]) m.instanceMatrix.needsUpdate = true;
  }
  /** i 番目の信号機の色。0 = 青、1 = 黄、2 = 赤。歩行者用は、青の間だけ歩く人を光らせる。 */
  show(i, state) {
    for (let k = 0; k < 3; k++) this.lenses.setColorAt(i * 3 + k, k === state ? this.color.set(LIT[k]).multiplyScalar(2.6) : this.color.set(OFF[k]).multiplyScalar(2));
    this.men.forEach((mesh, k) => { const on = (state === 0) === (k === 1); mesh.setColorAt(i, this.color.set(k ? LIT[0] : LIT[2]).multiplyScalar(on ? 2.4 : 0.06)); mesh.instanceColor.needsUpdate = true; });
    this.lenses.instanceColor.needsUpdate = true;
  }
}
