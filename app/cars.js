// 道路を走る自動車と、交差点の信号機。
// 左側通行で、前の車との間を空け、赤信号と閉まった踏切の手前で止まる。自分の電車の近くだけを動かす。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Rows, pickCar } from "./fleet.js?v=62";
import { NamePlates } from "./plates.js?v=62";

const GROUND = -0.6;
const NEAR = 430, FAR = 520; // この距離に入った道に車を置き、離れたら片づける (m)
const MOST = 260; // 同時に走る台数の上限
const LIGHTS = 620; // 信号機を描く距離
const SOON = 12; // 踏切の停止位置が道の始まりからこれより近いと、入ってからでは止まりきれない (m)
// 主な道が青・黄・全赤、交わる道が青・黄・全赤の秒数
const CYCLE = [26, 3, 3, 18, 3, 3], WALK = [34, 3, 3, 12, 0, 3];
const PAINTS = ["#e9ebeb", "#e9ebeb", "#d9dcdd", "#17191b", "#17191b", "#8f9598", "#8f9598", "#5b6166", "#27406b", "#8c2a28", "#6d5a48", "#4a6a5c"];

const random = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** 運転台の視野から外れているか。margin は、影や大きさを見込む余裕 (m)。sight が null なら、すべて見える。 */
function unseen(sight, x, z, margin) {
  if (!sight) return false;
  const dx = x - sight.x, dz = z - sight.z, ahead = dx * sight.ux + dz * sight.uz, side = Math.abs(dx * sight.uz - dz * sight.ux);
  return ahead < -margin || side > Math.max(0, ahead) * sight.spread + margin;
}

export class Cars {
  /** fleet は、駐車中の車と共通の形と材質（fleet.js）。 */
  constructor(world, { nodes, edges, signals }, crossings, fleet, onRail, terrain, overpasses, ramps) {
    this.ramps = ramps; // 踏切と、その坂の高さ (ramps.js)
    this.terrain = terrain;
    this.overpasses = overpasses;
    this.crossings = crossings;
    this.nodes = nodes.map(([x, z, signal]) => ({ x: x / 10, z: z / 10, signal, out: [], arms: 0, holder: null, big: 0 }));
    this.lanes = [];
    for (const [id, [a, b, kind, width, count, oneway, , ...steps]] of edges.entries()) {
      const pts = [];
      let x = 0, z = 0;
      for (let i = 0; i < steps.length; i += 2) pts.push([(x += steps[i]) / 10, (z += steps[i + 1]) / 10]);
      this.nodes[a].arms++; this.nodes[b].arms++;
      for (const n of [a, b]) this.nodes[n].big = Math.max(this.nodes[n].big, width / 20);
      const w = width / 10, twin = [], [deck = null, fast = 0] = overpasses.edges.get(id) ?? []; // 高架の道の番号と、自動車専用の道の速さ
      for (const back of oneway ? [false] : [false, true]) {
        const line = back ? [...pts].reverse() : pts, at = [0];
        for (let i = 1; i < line.length; i++) at.push(at[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
        const length = at.at(-1), half = Math.max(1, Math.round(count / (oneway ? 1 : 2)));
        const lane = {
          from: back ? b : a, to: back ? a : b, kind, half: w / 2, line, at, length, cars: [], oneway,
          offset: oneway ? (kind === 2 && half > 1 ? w / 4 : 0) : kind === 2 ? w / 4 : Math.max(0.95, w / 4), // 進む向きの左へ寄る
          speed: kind === 2 ? 11.5 : w >= 6 ? 8 : 5.5,
          gates: [], // この道が渡る踏切。stop は手前で止まる位置、exit は渡り終える位置
        };
        lane.deck = deck;
        // 自動車専用の道は、車線ごとに列を分ける。左の車線ほど遅い
        for (const each of fast ? Array.from({ length: count }, (_, k) => ({ ...lane, cars: [], gates: [], fast: true, offset: ((count - 1) / 2 - k) * 3.5, speed: fast * (0.84 + 0.12 * k) })) : [lane]) {
          this.nodes[each.from].out.push(this.lanes.length);
          this.lanes.push(each);
          twin.push(each);
        }
      }
      if (twin.length === 2 && !oneway) { twin[0].twin = twin[1]; twin[1].twin = twin[0]; }
      const mid = pts[pts.length >> 1], from = pts[0], to = pts.at(-1);
      for (const lane of twin) lane.box = [(from[0] + to[0] + mid[0]) / 3, (from[1] + to[1] + mid[1]) / 3, lane.length / 2];
    }
    this.signals = signals.map((q) => q && { x: q[0] / 10, z: q[1] / 10, turn: q[2] / 1000, cross: q[3], name: q[5], heads: q[4].map(([x, z, a, group, w]) => ({ x: x / 10, z: z / 10, a: a / 1000, group, w: w / 10 })) });
    for (const lane of this.lanes) {
      const end = this.nodes[lane.to], start = this.nodes[lane.from], n = lane.line.length, [p, q] = [lane.line[n - 2], lane.line[n - 1]];
      lane.end = Math.atan2(q[0] - p[0], q[1] - p[1]);
      lane.start = Math.atan2(lane.line[1][0] - lane.line[0][0], lane.line[1][1] - lane.line[0][1]);
      if (end.signal >= 0 && end.signal !== start.signal && this.signals[end.signal]) lane.light = { signal: end.signal, group: Math.abs(Math.cos(lane.end - this.signals[end.signal].turn)) > 0.7 ? 0 : 1 };
      // 止まる線：交わる道の幅と横断歩道の分だけ手前
      lane.line_ = Math.max(1, lane.length - (lane.light ? Math.min(lane.length * 0.5, end.big + 5.5) : Math.min(lane.length * 0.4, end.big + 1.5)));
    }
    this.findGates();
    // 踏切でない所で線路と重なる道は、実際には立体交差。平らに描いているので、車は通さない
    for (const lane of this.lanes) for (let s = 0; !lane.gates.length && !lane.dead && lane.deck === null && s < lane.length; s++) lane.dead = onRail(...this.spot(lane, s));
    // 行き止まりにしか行けない道には、車を入れない
    for (let again = true; again;) {
      again = false;
      for (const lane of this.lanes) {
        if (lane.dead || this.nodes[lane.to].out.some((id) => this.lanes[id] !== lane.twin && !this.lanes[id].dead)) continue;
        // 地図の端で切れている広い道は、そのまま走り去れるので使ってよい
        if (lane.kind === 2 && !this.nodes[lane.to].out.some((id) => this.lanes[id] !== lane.twin)) { continue; }
        lane.dead = again = true;
      }
    }
    this.cars = [];
    this.live = new Set();
    this.clock = 0;
    this.rng = random(31);

    this.fleet = fleet;
    this.rows = new Rows(world, fleet, [20, 90, MOST]);
    this.dummy = new THREE.Object3D();
    this.plate = new THREE.Object3D();
    this.dummy.rotation.order = "YXZ"; // 坂では、進む向きに傾ける
    this.color = new THREE.Color();
    this.buildLights(world);
    this.plates = new NamePlates(world, this.signals.filter((q) => q?.name).map((q) => q.name), 200); // 交差点の名前
    this.materials = [this.metal, this.plates.material];
  }

  // ---------- 踏切 ----------
  /** 車線ごとに、踏切の手前で止まる位置と渡り終える位置を調べる。 */
  findGates() {
    for (const crossing of this.crossings.list) {
      const { half, middle } = crossing, cos = Math.cos(crossing.angle), sin = Math.sin(crossing.angle);
      for (const lane of this.lanes) {
        if (lane.deck !== null) continue; // 高架の道は踏切を渡らない
        if (Math.hypot(lane.box[0] - crossing.x, lane.box[1] - crossing.z) > lane.length + 40) continue;
        // 線路の中央からの距離。踏切から離れた所は対象にしない
        const depth = (s, reach = 40) => {
          const [x, z] = this.spot(lane, s), dx = x - crossing.x, dz = z - crossing.z;
          return Math.abs(dx * sin + dz * cos) < reach ? Math.abs(dx * cos - dz * sin - middle) : Infinity;
        };
        const STEP = 0.25, count = Math.ceil(lane.length / STEP), at = (i) => Math.min(lane.length, i * STEP);
        let first = 0;
        while (first <= count && depth(at(first), 20) > half - 1) first++;
        if (first > count) continue;
        let last = first;
        while (first > 0 && depth(at(first - 1)) < half + 1.5) first--;
        while (last < count && depth(at(last + 1)) < half + 0.5) last++;
        // 道の途中から線路が始まるときは、足りない分を前後の道へはみ出させる
        const stop = first ? at(first) - 1 : -(half + 2.5 - depth(0)), exit = last < count ? at(last) : lane.length + half + 0.5 - depth(lane.length);
        lane.gates.push({ crossing, stop, exit, lane });
      }
    }
    // 踏切が道の始まりに近いと、その道に入ってからでは止まれない。手前の道で止める
    for (const lane of this.lanes) lane.early = lane.gates.filter((g) => g.stop < SOON);
    for (let round = 0; round < 4; round++) {
      for (const lane of this.lanes) {
        for (const id of this.nodes[lane.to].out) {
          const next = this.lanes[id];
          if (next === lane.twin) continue;
          for (const g of next.early) {
            const stop = lane.length + g.stop;
            if (stop < SOON && !lane.early.some((e) => e.crossing === g.crossing)) lane.early.push({ ...g, stop, exit: lane.length + g.exit });
          }
        }
      }
    }
  }
  /** 渡った先が詰まっていて、踏切の中で止まってしまいそうか。 */
  jammed(gate, car) {
    const { lane } = gate, own = lane.gates.find((g) => g.crossing === gate.crossing), need = own.exit + car.half * 2 + 3;
    const stuck = (c, tail) => c !== car && c.v < 3.5 && tail < need;
    if (lane.cars.some((c) => c.s > own.stop + car.half && stuck(c, c.s - c.half))) return true;
    return need > lane.length && this.nodes[lane.to].out.some((id) => this.lanes[id] !== lane.twin && this.lanes[id].cars.some((c) => stuck(c, lane.length + c.s - c.half)));
  }

  // ---------- 信号機 ----------
  buildLights(world) {
    const tint = (g, value) => {
      const f = g.index ? g.toNonIndexed() : g, c = new THREE.Color(value);
      f.deleteAttribute("uv");
      f.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: f.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
      return f;
    };
    // 日本の横型。x は左が正。灯は、走ってくる車（-z）から見て左から青・黄・赤。柱は道の左端、腕を車道の上へ伸ばす
    const parts = [tint(new THREE.CylinderGeometry(0.09, 0.12, 6.2, 10).translate(0, 3.1, 0), "#b9bcb8"), tint(new THREE.CylinderGeometry(0.05, 0.06, 3, 8).rotateZ(Math.PI / 2).translate(-1.5, 5.75, 0), "#b9bcb8")];
    parts.push(tint(new THREE.BoxGeometry(1.28, 0.44, 0.2).translate(-2.7, 5.4, -0.05), "#c9cccb"));
    this.metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide });
    for (const i of [-1, 0, 1]) parts.push(tint(new THREE.CylinderGeometry(0.17, 0.17, 0.2, 14, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(-2.7 + i * -0.4, 5.4, -0.24), "#3b3f41"));
    // 歩行者用
    parts.push(tint(new THREE.BoxGeometry(0.34, 0.68, 0.18).translate(-0.02, 3, -0.2), "#4a4f51"));
    this.poles = new THREE.InstancedMesh(mergeGeometries(parts), this.metal, 500);
    this.lamps = new THREE.InstancedMesh(new THREE.CircleGeometry(0.145, 14).rotateY(Math.PI), new THREE.MeshBasicMaterial(), 1500);
    for (const mesh of [this.poles, this.lamps]) {
      mesh.count = 0;
      mesh.frustumCulled = false;
      world.add(mesh);
    }
    this.poles.receiveShadow = true;
    this.lamps.setColorAt(0, new THREE.Color());
    this.shownAt = null;
  }

  /** 信号 id の、group の向きの色。 */
  state(id, group) {
    const { cross } = this.signals[id], plan = cross ? CYCLE : WALK, total = plan.reduce((a, b) => a + b);
    let t = (this.clock + id * 17.3) % total, phase = 0;
    while (t >= plan[phase]) t -= plan[phase++];
    if (group === 0) return phase === 0 ? 0 : phase === 1 ? 1 : 2;
    return phase === 3 ? 0 : phase === 4 ? 1 : 2;
  }

  showLights({ x, z }, sight) {
    if (!this.shownAt || this.shownAt.all !== !sight || Math.hypot(this.shownAt.x - x, this.shownAt.z - z) > 60) {
      this.shownAt = { x, z, all: !sight };
      this.shown = [];
      const { dummy } = this;
      this.plates.begin();
      this.signals.forEach((q, id) => {
        if (!q || Math.hypot(q.x - x, q.z - z) > LIGHTS || unseen(sight, q.x, q.z, 160)) return; // 次に選び直すまでに見えてくる分も含める
        for (const h of q.heads) {
          if (this.shown.length >= 500) return;
          const i = this.shown.length;
          const foot = GROUND + this.terrain.at(h.x, h.z);
          dummy.position.set(h.x, foot, h.z);
          dummy.rotation.set(0, h.a, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          this.poles.setMatrixAt(i, dummy.matrix);
          if (q.name) this.plates.add(q.name[0], h.x, foot, h.z, h.a, this.plate);
          for (let k = 0; k < 3; k++) {
            const side = -2.7 + (1 - k) * 0.4; // 左（+x）から青・黄・赤
            dummy.position.set(h.x + Math.cos(h.a) * side - Math.sin(h.a) * 0.16, foot + 5.4, h.z - Math.sin(h.a) * side - Math.cos(h.a) * 0.16);
            dummy.updateMatrix();
            this.lamps.setMatrixAt(i * 3 + k, dummy.matrix);
          }
          this.shown.push({ id, group: h.group, state: -1 });
        }
      });
      this.plates.end();
      this.poles.count = this.shown.length;
      this.lamps.count = this.shown.length * 3;
      this.poles.instanceMatrix.needsUpdate = this.lamps.instanceMatrix.needsUpdate = true;
    }
    let changed = false;
    this.shown.forEach((h, i) => {
      const state = this.state(h.id, h.group);
      if (state === h.state) return;
      h.state = state;
      changed = true;
      for (let k = 0; k < 3; k++) this.lamps.setColorAt(i * 3 + k, k === state ? this.color.set(["#12e6a0", "#ffb81f", "#ff2b1e"][k]).multiplyScalar(1.7) : this.color.set(["#0f2a24", "#2d2411", "#2c1210"][k]));
    });
    if (changed) this.lamps.instanceColor.needsUpdate = true;
  }

  // ---------- 車 ----------
  spawn(id) {
    const lane = this.lanes[id], gap = lane.fast ? 130 : lane.kind === 2 ? 42 : 170;
    if (lane.length < 14 || lane.dead) return;
    for (let s = 8 + this.rng() * gap; s < lane.length - 8; s += gap * (0.45 + this.rng() * 1.1)) {
      if (this.cars.length >= MOST) return;
      this.put(id, s);
    }
  }
  put(id, s) {
    const lane = this.lanes[id];
    if (lane.gates.some((g) => s > g.stop - 6 && s < g.exit + 4)) return; // 踏切の中には出さない
    const type = lane.kind === 2 && this.rng() < 0.2 ? 3 : Math.floor(this.rng() * 3), { kind, length, work, taxi } = pickCar(this.fleet, type, this.rng(), true);
    const car = { lane: id, s, v: lane.speed * 0.6, kind, half: length / 2, pace: 0.85 + this.rng() * 0.3, color: new THREE.Color(PAINTS[Math.floor(this.rng() * (work ? 3 : taxi ? 5 : PAINTS.length))]), next: -1, stuck: 0 };
    this.choose(car);
    lane.cars.push(car);
    this.cars.push(car);
    lane.cars.sort((a, b) => b.s - a.s);
  }
  /** 次に進む道。まっすぐ・広い道ほど選ばれやすい。 */
  choose(car) {
    const lane = this.lanes[car.lane], options = this.nodes[lane.to].out.filter((id) => this.lanes[id] !== lane.twin && !this.lanes[id].dead);
    if (!options.length) { car.next = -1; return; }
    if (lane.fast) return void (car.next = options.find((id) => this.lanes[id].offset === lane.offset) ?? options[0]); // 自動車専用の道の継ぎ目では、車線を変えない
    const weights = options.map((id) => {
      const o = this.lanes[id], turn = Math.cos(o.start - lane.end);
      return Math.max(0.02, (turn + 1.05) ** 3) * (o.kind === 2 ? 4 : lane.kind === 2 ? 0.35 : 1);
    });
    let pick = this.rng() * weights.reduce((a, b) => a + b);
    car.next = options[weights.findIndex((w) => (pick -= w) <= 0)] ?? options[0];
  }
  drop(car) {
    const node = this.nodes[this.lanes[car.lane].to], from = this.nodes[this.lanes[car.lane].from];
    for (const n of [node, from]) if (n.holder === car) n.holder = null;
    const list = this.lanes[car.lane].cars, i = list.indexOf(car);
    if (i >= 0) list.splice(i, 1);
    car.gone = true;
  }

  step(dt) {
    for (const id of this.live) {
      const lane = this.lanes[id], node = this.nodes[lane.to];
      for (let i = 0; i < lane.cars.length; i++) {
        const car = lane.cars[i], nose = car.s + car.half;
        const next = car.next >= 0 ? this.lanes[car.next] : null;
        let room = lane.fast ? 200 : 80; // 前に進める距離
        const ahead = i ? lane.cars[i - 1] : next?.cars.at(-1);
        const force = !i && this.clock < (car.force ?? 0); // 交差点で互いに詰まったときは、間を縫って抜ける
        if (ahead && !force) room = Math.min(room, (i ? ahead.s : lane.length + ahead.s) - ahead.half - nose - 1.8);
        const clearing = lane.gates.some((g) => nose > g.stop + 2 && car.s - car.half < g.exit); // 踏切を渡っている間は、交差点の手前でも止まらずに抜ける
        if (nose < lane.line_ + 0.8 && !clearing) {
          const rest = lane.line_ - nose;
          if (lane.light) {
            const state = this.state(lane.light.signal, lane.light.group);
            if (state === 2 || (state === 1 && rest > (car.v * car.v) / 5)) room = Math.min(room, rest);
          } else if (node.arms > 2 && node.signal < 0) {
            // 信号の無い交差点：1台ずつ。広い道を優先する
            if (!i && rest < 9 && (!node.holder || node.holder.gone || node.holder.stuck > 4) && this.clock > (car.wait ?? 0)) { node.holder = car; car.stuck = 0; }
            if (node.holder !== car && rest < 25 && !force) room = Math.min(room, rest);
          }
          if (next && ahead && !i && !force && ahead.s - ahead.half < car.half * 2 + 3 && ahead.v < 1) room = Math.min(room, rest); // 交差点の中で立ち往生しない
        }
        let shut = false; // 踏切が開くのを待っているか
        for (const [gates, shift] of [[lane.gates, 0], [next?.early ?? [], lane.length]]) {
          for (const gate of gates) {
            const stop = gate.stop + shift;
            if (nose > stop + 2) continue; // もう遮断かんの下にいる
            // 次の道の踏切なら、交差点に入る前に止まる
            const rest = (shift && nose < lane.line_ + 0.8 ? Math.min(stop, lane.line_) : stop) - nose;
            const { light, line_ } = gate.lane; // 渡った直後の信号が赤なら、踏切の手前で待つ
            const red = light && !shift && line_ < gate.exit + car.half * 2 && this.state(light.signal, light.group) !== 0;
            if (gate.crossing.closed || red || (rest < 20 && this.jammed(gate, car))) {
              if (rest > (car.v * car.v) / 14 - 2) room = Math.min(room, rest);
              shut = true;
            } else if (rest < 14) car.creep = Math.min(car.creep ?? 99, Math.max(1.8, rest * 0.5)); // 一時停止に近い速さまで落とす
          }
        }
        const bend = next && lane.length - car.s < 14 ? Math.max(0, Math.cos(next.start - lane.end)) : 1; // 曲がる手前で減速
        const limit = Math.min(lane.speed * car.pace, lane.fast ? 99 : 2.8 + 9 * bend, car.creep ?? 99, Math.sqrt(2 * 2.4 * Math.max(0, room - 0.4)));
        car.creep = undefined;
        car.v = limit > car.v ? Math.min(limit, car.v + 1.7 * dt) : Math.max(limit, car.v - 6 * dt, 0);
        if (room < 0.4) car.v = 0;
        car.s += car.v * dt;
        car.stuck = car.v < 0.3 ? car.stuck + dt : 0;
        const held = (lane.light && this.state(lane.light.signal, lane.light.group) === 2) || shut;
        if (!i && car.stuck > 14 && !held) { car.force = this.clock + 4; car.stuck = 0; }
        if (node.holder === car && car.stuck > 4) { node.holder = null; car.wait = this.clock + 2 + this.rng() * 2; } // 進めないなら、ほかの車に譲る
      }
    }
    for (const car of this.cars) {
      const lane = this.lanes[car.lane];
      if (car.s >= lane.length) {
        const node = this.nodes[lane.to];
        lane.cars.splice(lane.cars.indexOf(car), 1);
        if (car.next < 0 || !this.live.has(car.next)) { if (node.holder === car) node.holder = null; car.gone = true; continue; }
        if (this.nodes[lane.from].holder === car) this.nodes[lane.from].holder = null;
        car.s -= lane.length;
        car.lane = car.next;
        this.lanes[car.lane].cars.push(car);
        this.choose(car);
      }
      const from = this.nodes[this.lanes[car.lane].from];
      if (from.holder === car && car.s > car.half + from.big + 1) from.holder = null;
    }
    this.cars = this.cars.filter((c) => !c.gone);
  }

  /** (x, z) で聞こえる車の音。大きさ loud (0〜1) と、いちばん大きく聞こえる車の位置 at。 */
  noise(x, z) {
    let sum = 0, most = 0, at = null;
    for (const car of this.cars) {
      const lane = this.lanes[car.lane];
      if (Math.hypot(lane.box[0] - x, lane.box[1] - z) > lane.box[2] + 90) continue;
      const p = this.spot(lane, car.s), y = lane.deck === null ? 0 : 14, one = Math.min(1.4, 0.1 + car.v / 12) / (1 + (Math.hypot(p[0] - x, p[1] - z, y) / 7) ** 2);
      sum += one;
      if (one > most) { most = one; at = p; }
    }
    return { loud: Math.min(1, sum), at };
  }

  /** 車線の上の点。端では隣の道へなめらかにつなぐ。 */
  spot(lane, s) {
    const { at, line } = lane;
    let i = 1;
    while (i < at.length - 1 && at[i] < s) i++;
    const t = (s - at[i - 1]) / (at[i] - at[i - 1] || 1), a = line[i - 1], b = line[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [a[0] + (b[0] - a[0]) * t + ((b[1] - a[1]) / l) * lane.offset, a[1] + (b[1] - a[1]) * t - ((b[0] - a[0]) / l) * lane.offset];
  }
  point(car, s) {
    const lane = this.lanes[car.lane], next = car.next >= 0 ? this.lanes[car.next] : null, R = Math.min(7, lane.length * 0.45, next ? next.length * 0.45 : 7);
    if (next && s > lane.length - R) return this.arc(lane, next, R, (s - lane.length + R) / (2 * R));
    if (s < 0) return car.prev ? this.arc(car.prev, lane, Math.min(7, car.prev.length * 0.45, lane.length * 0.45), 0.5 + s / 14) : this.spot(lane, s);
    if (car.prev && s < Math.min(7, car.prev.length * 0.45, lane.length * 0.45)) { const r = Math.min(7, car.prev.length * 0.45, lane.length * 0.45); return this.arc(car.prev, lane, r, 0.5 + s / (2 * r)); }
    return this.spot(lane, s);
  }
  arc(a, b, R, t) {
    if (t < 0) return this.spot(a, a.length - R + t * 2 * R);
    const p = this.spot(a, a.length - R), q = this.spot(b, R), dp = [Math.sin(a.end), Math.cos(a.end)], dq = [Math.sin(b.start), Math.cos(b.start)];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) * 0.4, u = 1 - t;
    return [0, 1].map((i) => u * u * u * p[i] + 3 * u * u * t * (p[i] + dp[i] * l) + 3 * u * t * t * (q[i] - dq[i] * l) + t * t * t * q[i]);
  }

  /** sight は運転台から見える範囲。その外の車は、動かすだけで描かない。here は見ている所。 */
  update({ x, z }, dt, sight = null, here = { x, z }) {
    this.clock += dt;
    this.showLights({ x, z }, sight);
    // 近づいた道に車を置き、離れた道を片づける
    if (!this.lookedAt || Math.hypot(this.lookedAt.x - x, this.lookedAt.z - z) > 25) {
      const far = !this.lookedAt || Math.hypot(this.lookedAt.x - x, this.lookedAt.z - z) > 400;
      this.lookedAt = { x, z };
      const fresh = [];
      this.lanes.forEach(({ box: [cx, cz, half] }, id) => {
        const d = Math.hypot(cx - x, cz - z) - half, on = this.live.has(id);
        if (!on && d < NEAR) { this.live.add(id); fresh.push([d, id]); }
        else if (on && d > FAR) {
          this.live.delete(id);
          for (const car of [...this.lanes[id].cars]) this.drop(car);
        }
      });
      this.cars = this.cars.filter((c) => !c.gone);
      fresh.sort((a, b) => (this.lanes[a[1]].kind === 2 ? 0 : 200) + a[0] - ((this.lanes[b[1]].kind === 2 ? 0 : 200) + b[0]));
      for (const [, id] of fresh) this.spawn(id);
      this.goal = Math.min(MOST, [...this.live].reduce((n, id) => n + (this.lanes[id].dead ? 0 : this.lanes[id].length / (this.lanes[id].fast ? 130 : this.lanes[id].kind === 2 ? 44 : 175)), 0));
      if (far) for (let i = 0; i < 40; i++) this.step(0.1); // 置いた直後の不自然な並びをならす
    }
    this.step(Math.min(dt, 0.1));
    // 走り去った分を、離れた所の道に足す
    if ((this.refill = (this.refill ?? 0) - dt) < 0) {
      this.refill = 0.25;
      const follows = (lane) => lane.fast && [...this.live].some((i) => this.lanes[i].fast && this.lanes[i].to === lane.from); // 手前の区間から車が来る道か
      const ids = [...this.live], id = ids[Math.floor(this.rng() * ids.length)], lane = this.lanes[id];
      if (lane && this.cars.length < this.goal && lane.length > 25 && !lane.dead && !follows(lane) && (lane.kind === 2 || this.rng() < 0.2) && Math.hypot(lane.box[0] - x, lane.box[1] - z) > 260) {
        const last = lane.cars.at(-1);
        if (!last || last.s > 22) this.put(id, 7);
      }
      for (const i of ids) { // 自動車専用の道は速く走り去るので、間を空けて足し続ける
        const lane = this.lanes[i], last = lane.cars.at(-1);
        if (lane.fast && !follows(lane) && this.cars.length < MOST && (!last || last.s > 60) && this.rng() < 0.05) this.put(i, 7);
      }
    }
    const { dummy, rows } = this;
    rows.clear();
    for (const car of this.cars) {
      const lane = this.lanes[car.lane];
      if (car.was !== undefined && car.was !== car.lane) car.prev = this.lanes[car.was];
      car.was = car.lane;
      const f = this.point(car, car.s + car.half * 0.6);
      if (unseen(sight, f[0], f[1], 20)) continue;
      const r = this.point(car, car.s - car.half * 0.6);
      const level = (p) => (lane.deck === null ? null : this.overpasses.height(lane.deck, ...p)) ?? this.ramps.at(...p) ?? this.terrain.at(...p) + GROUND, nose = level(f), tail = level(r);
      dummy.position.set((f[0] + r[0]) / 2, (nose + tail) / 2, (f[1] + r[1]) / 2);
      dummy.rotation.set(-Math.atan2(nose - tail, car.half * 1.2), Math.hypot(f[0] - r[0], f[1] - r[1]) > 0.3 ? Math.atan2(f[0] - r[0], f[1] - r[1]) : lane.start, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      rows.add(car.kind, dummy.matrix, car.color, Math.hypot(dummy.position.x - here.x, dummy.position.z - here.z));
    }
    rows.done();
  }
}
