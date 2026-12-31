// 車両どうしの連結部分。通り抜ける幌・ホームから落ちるのを防ぐ幌・雨どい・連結器・床下のホースを、両側の車両が半分ずつ持つ。
// 寸法は、E235系と E233系の連結面を真横から写した写真 (Commons の E235 TypeE235-TypeE233、Saro E233-3005) で測った。連結器の太さと、幌の幅は推定。
// N700S は、車体と同じ太さの幌が全体をおおうので、scripts/build_n700s.py の ends で作る。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { JR } from "./stock.js?v=90";

const GAP = 0.25; // 車体の端から、連結面のまんなかまで (m)
const SWAP = new Set(["roof", "underfloor", "equipment"]); // 前に付いていた簡単な形を取り除く材質
let paint = null;

/** 奥まった所ほど暗くする。すき間の外から入る光は、中央まで届きにくい。 */
const dim = (x, y) => 0.34 + 0.66 * THREE.MathUtils.smoothstep(Math.max(Math.abs(x), (y - 2.35) * 1.05, (1.05 - y) * 1.9), 0.55, 1.4);

/** +z の端の半分。end は車体の端の z、look は車両ごとの寸法と色 (stock.js の joint)。 */
function half(end, { wide, hood, plate, bellows = "#45494b" }) {
  const list = [], color = new THREE.Color();
  const add = (geometry, tone, shade = dim) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry, { position } = g.attributes, colors = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) color.set(typeof tone === "function" ? tone(position.getZ(i)) : tone).multiplyScalar(shade(position.getX(i), position.getY(i))).toArray(colors, i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.deleteAttribute("uv");
    list.push(g);
  };
  const box = (x, y, z, w, h, d, tone) => add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), tone);
  const rod = (a, b, r, tone, sides = 10) => add(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(...a), new THREE.Vector3(...b)), 1, r, sides), tone);

  // 通り抜ける幌。ひだを、太い所と細い所をくり返す輪で作る
  const ring = (grow) => {
    const out = [], [w, low, high, r] = [0.6 + grow, 1.06 - grow, 3.17 + grow, 0.13];
    for (const [sx, y, start] of [[1, high - r, 0], [-1, high - r, 1], [-1, low + r, 2], [1, low + r, 3]]) for (let k = 0; k <= 3; k++) { const t = (start + k / 3) * Math.PI / 2; out.push([sx * (w - r) + r * Math.cos(t), y + r * Math.sin(t)]); }
    return out;
  };
  const folds = 5, rows = Array.from({ length: folds * 2 + 1 }, (_, i) => [end + 0.012 + (GAP - 0.012) * i / (folds * 2), ring(i % 2 ? 0.045 : 0)]), cloth = [];
  for (let i = 1; i < rows.length; i++) {
    const [[za, a], [zb, b]] = [rows[i - 1], rows[i]];
    for (let k = 0; k < a.length; k++) { const n = (k + 1) % a.length; cloth.push(...a[k], za, ...a[n], za, ...b[n], zb, ...a[k], za, ...b[n], zb, ...b[k], zb); }
  }
  const skin = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(cloth, 3));
  skin.computeVertexNormals();
  add(skin, bellows, (x, y) => dim(x, y) * 1.15);
  box(0, 3.24, end + 0.03, 1.36, 0.07, 0.06, "#8b9194"); // 幌を車体に留める枠
  for (const s of [1, -1]) box(s * 0.665, 2.12, end + 0.02, 0.07, 2.2, 0.04, "#6d7376");

  for (const s of [1, -1]) {
    // 転落防止の幌。車体の角から、連結面の近くまで張り出す、角の丸い板
    const [low, high, reach] = hood, r = 0.035, shape = new THREE.Shape();
    shape.moveTo(0, low).lineTo(reach - r, low).quadraticCurveTo(reach, low, reach, low + r).lineTo(reach, high - r).quadraticCurveTo(reach, high, reach - r, high).lineTo(0, high).closePath();
    add(new THREE.ExtrudeGeometry(shape, { depth: 0.045, bevelEnabled: false, curveSegments: 3 }).rotateY(-Math.PI / 2).translate(s * (wide - 0.055) + 0.0225, 0, end), plate, (x) => (Math.abs(x) > wide - 0.06 ? 1 : 0.5));
    for (const y of [low + 0.12, (low + high) / 2, high - 0.12]) box(s * (wide - 0.1), y, end + 0.035, 0.07, 0.05, 0.07, "#7d8386");
    // 屋根の水を落とす雨どい
    rod([s * (wide - 0.1), 1.02, end + 0.035], [s * (wide - 0.1), 3.36, end + 0.035], 0.024, "#b4b9bb", 8);
    // 床下のホース。まんなかでいちばん低くなり、隣の車両の半分とつながる
    for (const [x, from, y, sag, thick] of [[0.98, 0.16, 0.92, 0.41, 0.036], [0.84, 0.10, 0.9, 0.52, 0.036], [0.7, 0.13, 0.93, 0.6, 0.03], [0.46, 0.02, 0.86, 0.56, 0.016], [0.37, 0.02, 0.84, 0.5, 0.016]]) {
      const start = new THREE.Vector3(s * x, y, end - from), low_ = new THREE.Vector3(s * x, sag, end + GAP), way = new THREE.Vector3(0, -0.55, 0.8);
      const curve = new THREE.CubicBezierCurve3(start, start.clone().addScaledVector(way, 0.3), low_.clone().add(new THREE.Vector3(0, 0, -0.2)), low_);
      add(new THREE.TubeGeometry(curve, 12, thick, 8), "#24282a", () => 0.9);
      if (thick > 0.02) { // ホースの根元の金具
        const tip = start.clone().addScaledVector(way, 0.13);
        rod(start.clone().addScaledVector(way, -0.07).toArray(), tip.toArray(), thick + 0.022, "#5d6467", 12);
        rod(tip.clone().addScaledVector(way, -0.035).toArray(), tip.toArray(), thick + 0.034, "#7e8689", 12);
        box(s * x, y + 0.06, end - from - 0.05, 0.11, 0.12, 0.14, "#3a4043");
      }
    }
    box(s * 0.84, 1.0, end - 0.14, 0.56, 0.05, 0.16, "#3a4043");
  }
  // 連結器。太い棒と、まんなかで合わさる円い板
  box(0, 0.88, end - 0.32, 0.34, 0.3, 0.44, "#33393b");
  rod([0, 0.88, end - 0.2], [0, 0.88, end + GAP - 0.045], 0.075, "#41484b", 14);
  rod([0, 0.88, end + GAP - 0.05], [0, 0.88, end + GAP], 0.15, "#4c5457", 18);
  for (let k = 0; k < 6; k++) { const t = k / 6 * 2 * Math.PI; rod([0.115 * Math.cos(t), 0.88 + 0.115 * Math.sin(t), end + GAP - 0.08], [0.115 * Math.cos(t), 0.88 + 0.115 * Math.sin(t), end + GAP - 0.05], 0.018, "#7e8689", 6); }
  return mergeGeometries(list);
}

/** モデルの各車両に、連結部分を付ける。先頭と最後尾は、運転台のない側だけ。stock は車両の寸法 (stock.js)。 */
export function couple(model, { long = 20, joint = JR.joint } = JR) {
  if (!joint) return;
  const end = long / 2 - GAP, front = half(end, joint), back = front.clone().rotateY(Math.PI), both = mergeGeometries([front, back]), cut = new Set(), cars = [];
  paint ??= Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.05, side: THREE.DoubleSide }), { name: "coupling" });
  model.traverse((o) => { if (/^Car\d$/.test(o.name)) cars.push(o); });
  for (const car of cars) {
    const lead = /^Car[16]$/.test(car.name);
    for (const o of car.isMesh ? [car] : car.children) {
      if (!o.isMesh || !SWAP.has(o.material.name) || cut.has(o.geometry)) continue;
      cut.add(o.geometry);
      const { index, attributes: { position } } = o.geometry, keep = [];
      for (let i = 0; i < index.count; i += 3) {
        const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
        if (!t.every((v) => (lead ? -position.getZ(v) : Math.abs(position.getZ(v))) > end - 0.025)) keep.push(...t);
      }
      o.geometry.setIndex(keep);
    }
    car.add(new THREE.Mesh(lead ? back : both, paint));
  }
}
