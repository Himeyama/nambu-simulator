// 踏切の警報機と遮断機。電車が近づくと警報灯が交互に光り、遮断かんが下りる。通り過ぎると上がる。
// 1組を線路の左側の向きで作り、反対側には 180 度回して置く。座標は x = 線路から外向き、z = 進行方向、y = レール面から。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { SPREAD } from "./lines.js?v=90";
import { crossingShade, shadePoints, shadeShapes } from "./shade.js?v=90";

const OUT = 5.6; // 部品を作るときの、中央から遮断機までの距離 (m)。置くときに線路の本数に合わせてずらす
const POST = -4; // 道路の中心から警報機の柱までの距離 (m)
const GROUND = -0.6;
const BOOM = 6.7; // 遮断かんの長さ (m)
const HINGE = 0.92; // 遮断かんの高さ
const UP = 1.45; // 上がったときの角度 (rad)
const CLOSE_AT = 500, OPEN_AT = -150; // 踏切までの距離がこの間なら閉まっている (m)
const MOVE = 5; // 上げ下げにかかる秒数
const BLINK = 0.6; // 片方の灯が光っている秒数
const SHOWN = 800;
const REACH = BOOM + 0.25; // 1本の遮断かんでふさげる幅 (m)

/** 距離程 s の踏切を渡る道。横位置 d での道の中央は、s から middle + d * lean だけ進んだ所。half は線路に沿って測った幅の半分。 */
function ways({ x, z }, angle, roads) {
  const sin = Math.sin(angle), cos = Math.cos(angle), list = [];
  for (const [kind, w, , , , , ...steps] of roads) {
    if (kind === 0) continue;
    let px = 0, pz = 0, a = null;
    for (let i = 0; i < steps.length; i += 2) {
      const dx = (px += steps[i]) / 10 - x, dz = (pz += steps[i + 1]) / 10 - z, b = [dx * cos - dz * sin, dx * sin + dz * cos]; // [横, 線路に沿う向き]
      if (a && a[0] * b[0] <= 0 && a[0] !== b[0]) {
        const lean = (b[1] - a[1]) / (b[0] - a[0]), middle = a[1] - a[0] * lean;
        if (Math.abs(middle) < 9 && Math.abs(lean) < 1.4) list.push({ middle, lean, half: (w / 20) * Math.hypot(1, lean) + 0.3 });
      }
      a = b;
    }
  }
  return list.length ? list : [{ middle: 0.2, lean: 0, half: 3.4 }];
}
const YELLOW = "#f2c21a", BLACK = "#1b1c1e", GRAY = "#a7adae", DARK = "#54595b", RED = "#c22a20", WHITE = "#eceeec";

function paint(geometry, value) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry, c = new THREE.Color(value);
  g.deleteAttribute("uv");
  g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
  return g;
}
const box = (w, h, d, x, y, z, value) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), value);
const pole = (r, from, to, x, z, value, sides = 14) => paint(new THREE.CylinderGeometry(r, r, to - from, sides).translate(x, (from + to) / 2, z), value);
/** x 軸の向きに寝かせた円筒。 */
const disc = (r, length, x, y, z, value, r2 = r) => paint(new THREE.CylinderGeometry(r, r2, length, 24).rotateZ(-Math.PI / 2).translate(x, y, z), value);

/** 警報機の柱と、遮断機の動かない部分。 */
function fixed() {
  const parts = [], x = OUT, z = POST;
  // 柱。黄と黒のしま
  parts.push(box(0.5, 0.3, 0.5, x, GROUND + 0.1, z, "#b5b3ac"));
  for (let y = GROUND + 0.2, i = 0; y < 3.9; y += 0.45, i++) parts.push(pole(0.06, y, Math.min(3.95, y + 0.45), x, z, i % 2 ? BLACK : YELLOW));
  // ×形の踏切警標。両面から見えるように柱の前後へ付ける
  for (const face of [1, -1]) for (const lean of [1, -1]) {
    const board = [];
    for (let i = 0; i < 5; i++) board.push(box(0.022, 0.17, 0.27, 0, 0, (i - 2) * 0.27, i % 2 ? BLACK : YELLOW));
    parts.push(...board.map((g) => g.rotateX(lean * 0.68).translate(x + face * (0.085 + (lean > 0 ? 0.024 : 0)), 3.42, z)));
  }
  // 警報音を出すスピーカー
  parts.push(pole(0.075, 3.95, 4.05, x, z, DARK), disc(0.17, 0.24, x + 0.2, 4.13, z, GRAY, 0.06), disc(0.08, 0.16, x + 0.02, 4.13, z, DARK));
  // 警報灯の腕、黒い丸い背板、ひさし
  parts.push(box(0.06, 0.06, 0.78, x, 2.55, z, DARK));
  for (const side of [-0.34, 0.34]) for (const face of [1, -1]) {
    parts.push(disc(0.215, 0.025, x + face * 0.1, 2.55, z + side, BLACK), disc(0.13, 0.1, x + face * 0.05, 2.55, z + side, BLACK));
    const hood = new THREE.CylinderGeometry(0.135, 0.135, 0.24, 18, 1, true, 0, Math.PI).rotateZ(Math.PI / 2);
    parts.push(paint(hood.translate(x + face * 0.23, 2.55, z + side), BLACK));
  }
  // 列車の来る向きを示す箱と、非常ボタン
  parts.push(box(0.16, 0.52, 0.62, x, 1.94, z, BLACK));
  parts.push(box(0.14, 0.34, 0.24, x + 0.1, 0.95, z, YELLOW), disc(0.055, 0.04, x + 0.185, 0.98, z, RED), box(0.005, 0.07, 0.18, x + 0.173, 1.07, z, WHITE));
  // 遮断機の本体。台座、駆動部の箱、点検ふた、軸
  const m = POST + 0.62;
  parts.push(box(0.55, 0.22, 0.6, x, GROUND + 0.08, m, "#b5b3ac"), box(0.16, 0.7, 0.2, x, GROUND + 0.5, m, GRAY));
  parts.push(box(0.34, 0.62, 0.44, x, 0.72, m, "#c9cdcc"), box(0.38, 0.04, 0.48, x, 1.05, m, GRAY), box(0.012, 0.44, 0.32, x + 0.175, 0.7, m, "#b4b9b9"), box(0.02, 0.07, 0.03, x + 0.185, 0.7, m + 0.12, DARK));
  for (let i = 0; i < 4; i++) parts.push(box(0.345, 0.05, 0.445, x, 0.445 + i * 0.05, m, i % 2 ? BLACK : YELLOW));
  parts.push(disc(0.06, 0.3, x - 0.25, HINGE, m, DARK));
  return mergeGeometries(parts);
}

/** 遮断かん。軸を原点にして +z へ伸ばす。先へ行くほど細い。 */
function boom() {
  const parts = [], bands = 14, step = BOOM / bands, radius = (t) => 0.042 - 0.022 * t;
  for (let i = 0; i < bands; i++) {
    parts.push(paint(new THREE.CylinderGeometry(radius((i + 1) / bands), radius(i / bands), step, 12).rotateX(Math.PI / 2).translate(0, 0, 0.25 + (i + 0.5) * step), i % 2 ? BLACK : YELLOW));
  }
  for (const t of [0.3, 0.55, 0.8, 0.985]) parts.push(paint(new THREE.CylinderGeometry(0.047, 0.047, 0.1, 12).rotateX(Math.PI / 2).translate(0, 0, 0.25 + t * BOOM), RED)); // 赤い反射材
  parts.push(box(0.07, 0.13, 0.62, 0, 0, 0.12, GRAY)); // 根元の金具
  parts.push(box(0.05, 0.09, 0.8, 0, 0, -0.5, DARK), box(0.16, 0.26, 0.3, 0, -0.03, -0.85, DARK)); // つり合いのおもり
  return mergeGeometries(parts);
}

/** 陰影を焼く形。scripts/export_scooter.py が書き出す。 */
export const gear = () => [fixed(), boom()];
/** 足元の陰りの板。crossing-shade.jpg の右半分を、柱と遮断機の台座の周りに敷く。 */
const FOOT = { x: [OUT - 1, OUT + 1], z: [POST - 0.9, POST + 1.5] };
function shadow() {
  const g = new THREE.BufferGeometry(), { x: [a, b], z: [c, d] } = FOOT;
  g.setAttribute("position", new THREE.Float32BufferAttribute([a, c, a, d, b, d, b, c].flatMap((v, i, l) => (i % 2 ? [] : [v, GROUND + 0.02, l[i + 1]])), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0.5, 0, 0.5, 1, 1, 1, 1, 0], 2));
  g.setIndex([0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]); // 裏返して置く側もあるので、両面を張る
  return g;
}

/** 警報灯のレンズ。side は柱のどちら側か。 */
const lens = (side) => mergeGeometries([1, -1].map((face) => {
  const g = new THREE.SphereGeometry(0.115, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1).rotateZ(-face * Math.PI / 2);
  return g.translate(OUT + face * 0.112, 2.55, POST + side);
}));
/** 列車の来る向きの矢印。way は矢の向き (z)。 */
function arrow(way, y) {
  const shape = new THREE.Shape([[-0.22, -0.035], [0.02, -0.035], [0.02, -0.1], [0.22, 0], [0.02, 0.1], [0.02, 0.035], [-0.22, 0.035]].map(([a, b]) => new THREE.Vector2(a * way, b)));
  return mergeGeometries([1, -1].map((face) => {
    const flat = new THREE.ShapeGeometry(face > 0 ? new THREE.Shape(shape.getPoints().map((p) => new THREE.Vector2(-p.x, p.y))) : shape);
    return flat.rotateY(face * Math.PI / 2).translate(OUT + face * 0.083, y, POST);
  }));
}

export class Crossings {
  constructor(world, route, lines, roads, clear) {
    const body = shadePoints(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }));
    this.dark = new THREE.MeshStandardMaterial({ color: "#4a0f0c", roughness: 0.25, side: THREE.DoubleSide });
    this.lit = new THREE.MeshStandardMaterial({ color: "#d01208", emissive: "#ff0a00", emissiveIntensity: 1.5, roughness: 0.3, side: THREE.DoubleSide });
    this.materials = [body, this.dark, this.lit];
    const [still, bar_] = gear(), shapes = { fixed: still, boom: bar_, shadow: shadow(), left: lens(-0.34), right: lens(0.34), arrows: [[arrow(1, 2.07), arrow(-1, 1.82)], [arrow(-1, 2.07), arrow(1, 1.82)]] }; // 上が川崎方面、下が登戸方面
    shadeShapes([still, bar_], "data/crossing-shade.bin");
    this.clock = 0;
    this.list = route.crossings.map((s) => {
      const { x, z, h } = route.at(s), angle = route.angle(s), group = new THREE.Group();
      const booms = [], lamps = [[], []], arrows = [[], []];
      // 道が横切る線路のうち、いちばん外側の線路のすぐ外に遮断機を置く。手前で終わる側線は数えない
      const paths = ways({ x, z }, angle, roads);
      const reach = (way) => Math.max(...paths.map(({ middle: m, lean }) => {
        let far = 0;
        for (const track of [() => 0, (at) => lines.downAt(at), ...lines.sidings.map((e) => (at) => lines.extraAt(e, at))]) {
          let d = track(s + m);
          for (let k = 0; k < 3 && d !== null; k++) d = track(s + m + d * lean);
          if (d !== null) far = Math.max(far, d * way);
        }
        far += SPREAD;
        // すぐ隣を同じ高さで並んで走る、ほかの路線も内側に入れる
        for (let d = 0, edge = far; d < 7; d += 0.25) { const to = (edge + d) * way, p = clear.at(s + m + to * lean, to); if (clear.hit(p.x, p.z, h - 0.6, h + 0.6, 0.3)) far = edge + d + 2.6; }
        return far;
      }));
      const left = reach(1), right = -reach(-1), middle = (left + right) / 2, out = (left - right) / 2 + 0.6;
      const spans = [middle + out, middle - out].map((d) => [Math.min(...paths.map((p) => p.middle + d * p.lean - p.half)), Math.max(...paths.map((p) => p.middle + d * p.lean + p.half))]);
      const add = (parent, geometry, material, shadow = true) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.castShadow = mesh.receiveShadow = shadow;
        parent.add(mesh);
        return mesh;
      };
      const center = { x: x + Math.cos(angle) * middle, z: z - Math.sin(angle) * middle };
      // 左右に1組ずつ。1本でふさげない広い道は、両側から下ろす
      for (const [turn, flip] of [[0, 1], [1, 1], [0, -1], [1, -1]]) {
        const [from, to] = spans[turn], wide = to - from;
        if (flip < 0 && wide <= REACH) continue;
        const half = new THREE.Group(), way = turn ? -flip : flip; // way は遮断かんの伸びる向き
        half.rotation.y = turn * Math.PI;
        half.scale.z = flip;
        half.position.set((turn ? -1 : 1) * (out - OUT), 0, (way > 0 ? from : to) - way * (POST + 0.75));
        add(half, shapes.fixed, body);
        add(half, shapes.shadow, crossingShade, false);
        const bar = add(half, shapes.boom, body);
        bar.position.set(OUT - 0.36, HINGE, POST + 0.62);
        bar.scale.z = Math.min(1.2, wide > REACH ? (wide / 2 - 0.1) / REACH : 1);
        booms.push(bar);
        lamps[0].push(add(half, shapes.left, this.dark, false));
        lamps[1].push(add(half, shapes.right, this.dark, false));
        shapes.arrows[flip > 0 ? turn : 1 - turn].forEach((shape, way) => arrows[way].push(add(half, shape, this.dark, false))); // 回した側は矢印を逆にして、同じ向きを指す
        group.add(half);
      }
      group.position.set(center.x, h, center.z);
      group.rotation.y = angle;
      world.add(group);
      return { s, group, booms, lamps, arrows, down: null, closed: false, half: out, middle, x, z, angle, spans };
    });
  }

  /** position は自分の先頭の距離程。trains は、走っている列車の先頭の距離程と向き（1 = 川崎方面、-1 = 登戸方面）。 */
  update(position, dt, trains) {
    this.clock += dt;
    const phase = Math.floor(this.clock / BLINK) % 2;
    for (const c of this.list) {
      const rest = c.s - position, coming = [1, -1].map((way) => trains.some((t) => t.way === way && (c.s - t.head) * way < CLOSE_AT && (c.s - t.head) * way > OPEN_AT));
      const closed = (c.closed = coming[0] || coming[1]);
      c.group.visible = Math.abs(rest) < SHOWN;
      if (!c.group.visible) { c.down = null; continue; }
      const goal = closed ? 1 : 0;
      c.down = c.down === null ? goal : c.down + THREE.MathUtils.clamp(goal - c.down, -dt / MOVE, dt / MOVE);
      const angle = -UP * (1 - THREE.MathUtils.smoothstep(c.down, 0, 1));
      for (const bar of c.booms) bar.rotation.x = angle;
      c.lamps.forEach((pair, i) => { for (const lamp of pair) lamp.material = closed && phase === i ? this.lit : this.dark; });
      c.arrows.forEach((pair, way) => { for (const a of pair) a.material = coming[way] ? this.lit : this.dark; });
    }
  }
}
