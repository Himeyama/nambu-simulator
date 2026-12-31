// 南武線のほかの列車。すれ違う向きは時刻表どおりに走り、自分と同じ向きは、前を1本走る。
import * as THREE from "three";
import { parts } from "./e233.js?v=90";
import { doorways } from "./gates.js?v=90";
import { Journey } from "./motion.js?v=90";

const HALF = 60;
const SHOWN = 950;
const LEAD = 210; // 前の列車が、自分より先に出た秒数
const WAITING = { station: "宿河原", shift: -46, d: [10.5, 14] }; // 回送列車を停めておく駅と、駅の中心からのずれ (m)、線路の横位置の範囲。いちばん多摩川寄りの待機線
const CLOSE = 1500; // 前の列車にこれより近づいたら、前の列車を先へ進ませる (m)
const tilt = new THREE.Euler(0, 0, 0, "YXZ"), turn = new THREE.Quaternion(), front = new THREE.Vector3(), rear = new THREE.Vector3();

/** 行先表示器の絵。車両のモデルに付いている「各駅停車 川崎」と同じ割り付けにする。to を省くと、kind だけを中央に書く。 */
export function destination(original, kind, to) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const g = canvas.getContext("2d");
  g.fillStyle = "#0a0a0a";
  g.fillRect(0, 0, 1024, 256);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = kind === "快速" ? "#ff5a3c" : "#ffd400";
  if (!to) { g.font = 'bold 190px "BIZ UDPGothic", "Yu Gothic", sans-serif'; g.fillStyle = "#ffffff"; g.fillText(kind[0], 340, 130); g.fillText(kind[1], 684, 130); }
  else if (kind === "快速") { g.font = 'bold 100px "BIZ UDPGothic", "Yu Gothic", sans-serif'; g.fillText("快速", 143, 130); }
  else if (kind === "普通") { g.font = 'bold 100px "BIZ UDPGothic", "Yu Gothic", sans-serif'; g.fillText("普通", 143, 130); }
  else { g.font = 'bold 92px "BIZ UDPGothic", "Yu Gothic", sans-serif'; g.fillText("各駅", 143, 82); g.fillText("停車", 143, 176); }
  if (to) {
    g.fillStyle = "#ffffff";
    g.font = 'bold 190px "BIZ UDPGothic", "Yu Gothic", sans-serif';
    if (to.length === 2) { g.fillText(to[0], 500, 130); g.fillText(to[1], 784, 130); } else g.fillText(to, 640, 130, 640);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.flipY = original.map.flipY;
  const material = new THREE.MeshBasicMaterial({ map, side: original.side });
  return material;
}

/** 影を落とすだけの、見えない箱。細かい車体の形で影を計算すると、とても重くなるため。 */
export const shadowBox = new THREE.BoxGeometry(2.7, 2.75, 19.3).translate(0, 2.15, 0), hidden = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
/** long は1両の長さ (m)。 */
export function shadow(frame, long = 20) {
  const mesh = new THREE.Mesh(shadowBox, hidden);
  mesh.scale.z = long / 20;
  mesh.castShadow = true;
  frame.add(mesh);
}

/** 両端の車両の灯を、進む向きに合わせて替える関数を返す。モデルは、1号車を先頭に川崎へ向かう形で灯が付いている。 */
export function endLamps(root) {
  const PAIRS = { headlight: "headlight_off", headlight_off: "headlight", taillight: "taillight_on", taillight_on: "taillight" }, found = {}, list = [];
  root.traverse((o) => { if (o.isMesh && PAIRS[o.material.name]) { found[o.material.name] = o.material; list.push([o, o.material.name]); } });
  return (way) => { for (const [mesh, name] of list) mesh.material = found[way > 0 ? name : PAIRS[name]] ?? mesh.material; };
}

/** 6両の車両モデル model から、中間車を増やして count 両の編成を作る。change は、材質を替える関数。 */
export function consist(model, count, change) {
  const root = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const node = model.getObjectByName(`Car${i === 0 ? 1 : i === count - 1 ? 6 : 2 + ((i - 1) % 4)}`).clone();
    node.traverse((o) => { if (o.isMesh) o.material = change(o.material); });
    root.add(node);
  }
  return root;
}

/** 6両編成1本。自分の電車と同じ形を使い回す。 */
export class Formation {
  constructor(model) {
    this.root = model.clone();
    this.root.visible = false;
    this.boards = []; // 行先表示器
    this.root.traverse((o) => { if (o.isMesh && o.material.name === "display") this.boards.push(o); });
    this.cars = Array.from({ length: 6 }, (_, i) => {
      const node = this.root.getObjectByName(`Car${i + 1}`), base = node.quaternion.clone(), frame = new THREE.Group();
      frame.quaternion.copy(base).invert();
      node.add(frame);
      shadow(frame);
      return { node, base, frame, doors: doorways(node, base) };
    });
    this.face = endLamps(this.root); // face(way) で、灯を進む向きに合わせる
  }

  /** center は編成の中心の距離程、side は距離程から横位置を返す関数。 */
  place(route, center, side) {
    const point = (s, out) => {
      const p = route.at(s), a = route.angle(s), d = side(s);
      return out.set(p.x + Math.cos(a) * d, p.h, p.z - Math.sin(a) * d);
    };
    this.cars.forEach(({ node, base }, i) => {
      const s = center + 50 - i * 20;
      point(s + 7, front);
      point(s - 7, rear);
      node.position.addVectors(front, rear).multiplyScalar(0.5);
      front.sub(rear);
      tilt.set(-Math.asin(front.y / front.length()), Math.atan2(front.x, front.z), 0);
      node.quaternion.copy(turn.setFromEuler(tilt)).multiply(base);
    });
  }
  show(material) { for (const mesh of this.boards) mesh.material = material; }
  open(side, width) { for (const car of this.cars) car.doors(side, width); }
}

export class Traffic {
  constructor(world, route, lines) {
    Object.assign(this, { world, route, lines, way: 1, clock: 36000, list: [], lead: null, left: null, pool: [], openings: new Map() });
    // 位置は、進む向きに増える値 way * 距離程 で扱う
    this.tables = { 1: this.#table(1, lines.ups), [-1]: this.#table(-1, lines.timetable) };
  }
  /** 時刻表から、way の向き（1 = 川崎方面、-1 = 登戸方面）の列車を作る。 */
  #table(way, rows) {
    const { stations } = this.lines, order = way > 0 ? stations : [...stations].reverse();
    return rows.map((row) => {
      const called = order.filter((t) => row[t.i + 1] !== null), stops = called.map((t, k) => {
        const big = ["武蔵溝ノ口", "武蔵小杉", "登戸"].includes(t.name), end = t.name === "川崎", dwell = end ? 200 : big ? 40 : 28;
        return { s: way * (t.middle + (way < 0 ? t.down : 0)), dep: row[t.i + 1] * 60 + (end && way > 0 ? dwell : 0), dwell, station: t };
      });
      if (way < 0) stops.push({ s: 400, dwell: 0 }); // 登戸の先まで走り抜ける
      else if (called[0].name === "登戸") stops.unshift({ s: -400, dep: stops[0].dep - 150, dwell: 0 }); // 登戸の手前から来る
      return Object.assign(new Journey(stops, { top: 25.5 }), { board: way > 0 ? (row[0] ? "upRapid" : "up") : row[0] ? "rapid" : "local" });
    });
  }
  /** 車両のモデルを読み込んだら呼ぶ。 */
  dress(model) {
    let original = null;
    model.traverse((o) => { if (o.isMesh && o.material.name === "display") original = o.material; });
    this.boards = original && { up: original, upRapid: destination(original, "快速", "川崎"), local: destination(original, "各停", "立川"), rapid: destination(original, "快速", "立川") };
    for (let i = 0; i < 3; i++) {
      const f = new Formation(model);
      this.pool.push(f);
      this.world.add(f.root);
    }
    this.#wait(model, original);
    this.#stable(model, original);
  }
  /** 待機線に、回送列車を1本停めておく。動かないので、踏切や信号には関わらない。 */
  #wait(model, original) {
    const center = this.lines.stations.find((t) => t.name === WAITING.station).middle + WAITING.shift, [low, high] = WAITING.d;
    const track = this.lines.sidings.find((e) => [-HALF, 0, HALF].every((x) => { const d = this.lines.extraAt(e, center + x); return d > low && d < high; }));
    if (!track) return;
    const f = new Formation(model);
    f.place(this.route, center, (s) => this.lines.extraAt(track, s));
    f.face(1);
    f.open(1, 0);
    if (original) f.show(destination(original, "回送"));
    this.world.add(f.root);
    this.waiting = { root: f.root, s: center };
  }

  /** 武蔵中原と武蔵新城の間の電車区の、留置線の8割に6両編成を停めておく。動かないので、同じ形をまとめて描く。 */
  #stable(model, original) {
    const { route, lines } = this, yard = lines.sidings.filter((e) => e.low && e.low[0] > 9e4), slots = [];
    const alone = (e, s) => { const d = lines.extraAt(e, s); return d !== null && yard.every((o) => { const v = o === e ? null : lines.extraAt(o, s); return v === null || Math.abs(v - d) > 3.3; }); }; // 隣の線と合わさる所には停めない
    const ends = yard.filter((e) => e.s[0] < Math.min(...yard.map((o) => o.s[0])) + 60).sort((a, b) => b.d[0] - a.d[0]); // 車止めのある端から並べる
    for (const e of ends) { const center = e.s[0] + HALF + 9; if (Array.from({ length: 25 }, (_, i) => center - HALF + i * 5).every((s) => alone(e, s))) slots.push({ e, center }); }
    const empty = Math.max(0, slots.length - Math.round(ends.length * 0.8)), filled = slots.filter((_, i) => !Array.from({ length: empty }, (_, k) => Math.floor(((k + 0.5) * slots.length) / empty)).includes(i));
    if (!filled.length) return;
    model.updateMatrixWorld(true);
    const home = model.matrixWorld.clone().invert(), off = {}, board = original && destination(original, "回送"), group = new THREE.Group();
    model.traverse((o) => { if (o.isMesh) off[o.material.name] = o.material; });
    const look = (m) => (m.name === "headlight" ? off.headlight_off ?? m : m.name === "taillight_on" ? off.taillight ?? m : m.name === "display" ? board ?? m : m);
    const dim = new Map(), shut = (m) => { if (!m.transparent) return m; if (!dim.has(m)) dim.set(m, Object.assign(m.clone(), { opacity: 0.9 })); return dim.get(m); }; // 車内は描かない
    const matrix = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), point = (e, s, out) => { const p = route.at(s), a = route.angle(s), d = lines.extraAt(e, s); return out.set(p.x + Math.cos(a) * d, p.h - p.deck + lines.deckAt(e, s, p.deck), p.z - Math.sin(a) * d); };
    for (let i = 0; i < 6; i++) {
      const shapes = parts(model.getObjectByName(`Car${i + 1}`)).map(([m, g]) => [shut(look(m)), g.applyMatrix4(home), false]);
      for (const [material, geometry, cast] of [...shapes, [hidden, shadowBox, true]]) {
        const mesh = new THREE.InstancedMesh(geometry, material, filled.length);
        filled.forEach(({ e, center }, n) => {
          const s = center + 50 - i * 20;
          point(e, s + 7, front); point(e, s - 7, rear);
          const middle = front.clone().add(rear).multiplyScalar(0.5);
          front.sub(rear);
          mesh.setMatrixAt(n, matrix.compose(middle, turn.setFromEuler(tilt.set(-Math.asin(front.y / front.length()), Math.atan2(front.x, front.z), 0)), one));
        });
        mesh.castShadow = cast; mesh.receiveShadow = !cast;
        mesh.computeBoundingSphere();
        group.add(mesh);
      }
    }
    this.world.add(group);
    this.depot = { root: group, s: filled[0].center, count: filled.length, of: slots.length, materials: [...dim.values()] };
  }

  /** 自分は way の向きに、stations（進む順の停車駅）へ停まりながら走る。前の列車を、駅 index を LEAD 秒前に出たことにして走らせる。 */
  reset(index, way, stations) {
    this.way = way;
    this.lead = null;
    if (index >= stations.length - 1) return;
    const stops = stations.slice(index).map((t) => ({ s: t.middle, dwell: 24, station: t.station }));
    this.lead = { journey: new Journey(stops, { start: 0, top: 25.8, rate: 0.85 }), time: LEAD };
  }

  /** 駅 index に停まっている way の向きの列車を、ドアを閉めて発車させる。自分が反対向きの列車へ乗り換えたとき、残った編成に使う。 */
  leave(index, way, stations) {
    if (index >= stations.length - 1) return;
    const stops = stations.slice(index).map((t) => ({ s: t.middle, dwell: 24, station: t.station }));
    this.left = { way, journey: new Journey(stops, { start: 0, top: 25.8 }), time: -7 };
  }

  /** position は自分の先頭の位置（進む向きに増える値）、clock は 0 時からの秒数、seen は画面が見ている所の距離程。 */
  update(position, clock, dt, seen = this.way * position) {
    const { way } = this;
    this.list = [];
    this.openings.clear();
    if (this.waiting) this.waiting.root.visible = Math.abs(this.waiting.s - seen) < SHOWN;
    if (this.depot) this.depot.root.visible = Math.abs(this.depot.s - seen) < SHOWN * 1.4;
    for (const journey of this.tables[-way]) {
      if (clock < journey.begin || clock > journey.end) continue;
      const now = journey.at(clock);
      this.add(now, -way * now.s, -way, journey);
    }
    if (this.lead) {
      const { journey } = this.lead;
      let now = journey.at(this.lead.time);
      const gap = now.s + HALF - position;
      this.lead.time += dt * (gap < CLOSE ? (now.stop >= 0 ? 4 : 1.35) : 1);
      if (this.lead.time > journey.end + 20) this.lead = null; // 川崎に着いたら、折り返して出ていったことにする
      else this.add(now, way * now.s, way, journey);
    }
    if (this.left) {
      const { journey, way: to } = this.left, now = journey.at((this.left.time += dt)), center = to * now.s;
      if (to === way || this.left.time > journey.end || (now.stop < 0 && Math.abs(center - seen) > SHOWN) || this.list.some((t) => t.way === to && Math.abs(t.center - center) < 160)) this.left = null; // 離れたか、時刻表の列車と重なるなら片付ける
      else this.add(now, center, to, journey);
    }
    // 近い列車から順に、編成の形を割り当てる
    const near = this.list.filter((t) => Math.abs(t.center - seen) < SHOWN).sort((a, b) => Math.abs(a.center - seen) - Math.abs(b.center - seen));
    this.pool.forEach((f, i) => {
      const t = near[i];
      f.root.visible = Boolean(t);
      if (!t) return;
      f.place(this.route, t.center, t.way > 0 ? () => 0 : (s) => this.lines.downAt(s));
      f.face(t.way);
      f.open(t.side, t.open);
      if (this.boards) f.show(this.boards[t.board]);
    });
  }

  add(now, center, way, journey) {
    const track = way > 0 ? "up" : "down", station = now.stop >= 0 ? journey.stops[now.stop].station : null;
    let open = 0, side = 0;
    if (station) {
      const since = now.since ?? 99;
      open = THREE.MathUtils.clamp(Math.min((since - 1) / 2, (now.left - 3) / 2), 0, 1);
      const p = station.platforms.find((q) => [q.left, q.right].some((e) => e[0] === track));
      side = p?.left[0] === track ? -1 : 1; // ホームの左端が線路に面していれば、列車から見てホームは右（-x）
      if (open > 0) this.openings.set(`${station.name} ${track}`, true);
    }
    this.list.push({ center, head: center + HALF * way, way, speed: now.v, open, side, board: journey.board ?? (way > 0 ? "up" : "local") });
  }
}
