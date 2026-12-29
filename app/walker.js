// 駅に降りて街を歩くモード。WASD で歩き、Shift で走り、スペースで跳ぶ。マウスで見回す。
// 位置は地図の座標（街を入れるグループ world の中の座標）で持つ。向き yaw は 0 が +z、左へ回ると増える。
import * as THREE from "three";
import { loadAvatar } from "./avatar.js?v=72";
import { helmet } from "./helmet.js?v=72";
import { FLOOR, RING, SEAT } from "./cabin.js?v=72";
import { BASE, GRIPS, SADDLE, Scooter } from "./scooter.js?v=72";
import { Solid } from "./solid.js?v=72";

const GRAVITY = 9.80665; // 地球の標準重力 (m/s²)
const LEAP = 2.97; // 踏み切る速さ (m/s)。人の垂直跳びと同じ、約 45 cm の高さになる
const WALK = 6 / 3.6, RUN = 25 / 3.6; // 歩きは 6 km/h、走りは 25 km/h (m/s)
const RADIUS = 0.27, TALL = 1.62; // 体の半径と背の高さ (m)
const STEP = 0.42; // 跳ばずに上がれる段の高さ (m)
const ROLL = 0.24; // スクーターで越えられる段の高さ (m)
const EYES = 1.4; // カメラが見る高さ (m)
const { clamp, lerp } = THREE.MathUtils;
const MOVES = { KeyW: [1, 0], KeyS: [-1, 0], KeyA: [0, -1], KeyD: [0, 1] };

export class Walker {
  /**
   * ground(x, z) は地面の高さ、wet(x, z, y) は入れない水面か、skip(物) は当たらない物か。
   * trains(x, z) は近くの車両 [{ x, y, z, angle }]、gates(x, z) は近くの閉じたホームドア [{ x, y, z, angle, half }]。
   */
  constructor(world, camera, canvas, { ground, wet, skip, trains, gates, turnstiles, escalators, adopt, cabin, boarded }) {
    Object.assign(this, { cabin, boarded, turnstiles, escalators, ride: null }); // ride は、乗っている車両 car と、その中の位置 at・速さ vx, vz・姿勢 pose
    this.hand = new THREE.Vector3();
    this.spin = new THREE.Quaternion();
    Object.assign(this, { world, camera, canvas, ground, wet, trains, gates, adopt, on: false, avatar: null, keys: new Set(), yaw: 0, pitch: 0.18, far: 4.2, near: 4.2, face: 0 });
    this.solid = new Solid(world, (o) => o === this.avatar?.root || o === this.scooter?.root || skip(o));
    this.at = new THREE.Vector3(); // 足元
    this.velocity = new THREE.Vector3();
    this.body = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.grounded = true;
    this.riding = false; // スクーターに乗っているか
    this.pace = this.bend = this.lean = this.tilt = 0; // スクーターの速さ (m/s)・ハンドルの向き・傾き・坂の傾き
    this.shown = 0; // 描く足元の高さ。階段でがたつかないように、少し遅れて付いてくる
    canvas.addEventListener("pointerdown", (e) => { if (this.on) { canvas.setPointerCapture(e.pointerId); this.drag = [e.clientX, e.clientY]; } });
    canvas.addEventListener("pointermove", (e) => {
      if (!this.on || !this.drag) return;
      this.yaw -= (e.clientX - this.drag[0]) * 0.003;
      this.pitch = clamp(this.pitch + (e.clientY - this.drag[1]) * 0.0025, -0.75, 1.35);
      this.drag = [e.clientX, e.clientY];
    });
    for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) canvas.addEventListener(name, () => { this.drag = null; });
    canvas.addEventListener("wheel", (e) => { if (this.on) { e.preventDefault(); const far = clamp(this.far * Math.exp(e.deltaY * 0.001), 0.3, 14); this.near *= far / this.far; this.far = far; } }, { passive: false });
    addEventListener("blur", () => this.keys.clear());
  }

  async load(progress) {
    if (this.avatar) return;
    this.avatar = await loadAvatar(this.adopt, progress);
    this.avatar.root.visible = false;
    this.world.add(this.avatar.root);
  }

  /** (x, z) の、高さ y に近い床に立たせる。 */
  place(x, y, z, yaw) {
    this.mount(false);
    this.ride = null;
    this.windup = 0;
    this.at.y = y; // 地下にいるかどうかを、移った先の高さで決める
    this.solid.build(x, z);
    this.at.set(x, Math.max(this.solid.floor(x, z, y + 0.6), this.ground(x, z)), z);
    this.velocity.set(0, 0, 0);
    this.shown = this.at.y;
    this.yaw = this.face = yaw;
    this.pitch = 0.18;
    this.near = this.far;
    this.grounded = true;
  }
  /** スクーターに乗る。false なら降りる。 */
  mount(on) {
    if (on && !this.scooter) {
      this.scooter = new Scooter();
      this.helmet = helmet();
      this.avatar.wear(this.helmet.root);
      this.adopt(...this.scooter.materials, ...this.helmet.materials);
      this.world.add(this.scooter.root);
    }
    if (this.riding === on) return;
    this.riding = on;
    this.pace = this.bend = this.lean = this.tilt = 0;
    this.velocity.set(0, 0, 0);
    this.scooter.root.visible = this.helmet.root.visible = on;
    this.avatar.root.rotation.set(0, this.face, 0, on ? "YXZ" : "XYZ");
    if (on) { this.yaw = this.face; this.far = Math.max(this.far, 4.8); }
  }
  start() { this.on = this.avatar.root.visible = true; this.keys.clear(); }
  stop() { this.mount(false); this.on = false; this.ride = null; if (this.avatar) this.avatar.root.visible = false; this.keys.clear(); this.drag = null; }

  /** キーを使ったら true。 */
  key(code, down) {
    if (!(code in MOVES) && !["ShiftLeft", "ShiftRight", "Space", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(code)) return false;
    if (down) this.keys.add(code);
    else this.keys.delete(code);
    return true;
  }

  /** (x, z) に立てるか。y は足元の高さ。壁や低い天井があれば false。 */
  fits(x, y, z) {
    if (this.solid.ceiling(x, z, y + 0.3) < y + 2.2) return false;
    return [0.6, 1.1].every((h) => this.solid.push(this.body.set(x, y + h, z), 0.45) === 0);
  }

  #ground(x, z, top) {
    let best = this.ground(x, z);
    for (const [dx, dz] of [[0, 0], [0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12]]) best = Math.max(best, this.solid.floor(x + dx, z + dz, top));
    return best;
  }

  /** 壁・車両・ホームドアから押し戻す。 */
  #collide() {
    const { at, body, solid } = this;
    for (let round = 0; round < 3; round++) {
      let moved = 0;
      const reach = this.riding ? 0.36 : RADIUS;
      for (const h of [(this.riding ? ROLL : STEP) + reach + 0.02, (STEP + TALL) / 2 + 0.05, TALL - RADIUS]) {
        moved += solid.push(body.set(at.x, at.y + h, at.z), reach);
        at.x = body.x;
        at.z = body.z;
      }
      if (moved < 0.001) break;
    }
    /** 向き angle の箱（横幅の半分 w、長さの半分 l）から出す。 */
    const box = ({ x, z, angle }, w, l) => {
      const sin = Math.sin(angle), cos = Math.cos(angle), dx = at.x - x, dz = at.z - z, side = dx * cos - dz * sin, along = dx * sin + dz * cos;
      const a = w + RADIUS - Math.abs(side), b = l + RADIUS - Math.abs(along);
      if (a <= 0 || b <= 0) return;
      if (a <= b) { at.x += Math.sign(side || 1) * a * cos; at.z -= Math.sign(side || 1) * a * sin; }
      else { at.x += Math.sign(along || 1) * b * sin; at.z += Math.sign(along || 1) * b * cos; }
    };
    for (const t of this.trains(at.x, at.z)) if (at.y < t.y + 3.7 && at.y > t.y - 3) {
      if (!this.riding && t.car !== undefined && at.y > t.y + 0.7 && this.#entering(t.car)) continue;
      box(t, 1.47, t.long ?? 9.95);
    }
    for (const g of this.gates(at.x, at.z)) if (at.y < g.y + 1.1 && at.y > g.y - 1.2) box(g, 0.04, g.half);
  }

  /** 開いたドアの前か。中へ入ったら、乗ったことにする。 */
  #entering(car) {
    const { cabin, at, body } = this, { x, y, z } = cabin.toLocal(car, body.copy(at));
    if (Math.abs(x) > 1.8 || !cabin.doorway(car, x, z)) return false;
    if (Math.abs(x) < 1.5) this.pending = { car, x, y, z };
    return true;
  }
  /** 車両 car の (x, z) に乗せる。yaw は車両の +z から見た向き。省くと、いまの向きのまま。 */
  board(car, x, z, yaw) {
    const angle = this.cabin.angle(car);
    this.ride = { car, at: new THREE.Vector3(x, FLOOR, z), angle, vx: 0, vz: 0, rise: 0, pose: null, seat: null };
    this.pending = null;
    if (yaw !== undefined) { this.yaw = this.face = angle + yaw; this.pitch = 0.18; }
    this.near = Math.min(this.near, this.far);
    this.cabin.toMap(car, this.at.copy(this.ride.at));
    this.shown = this.at.y;
    this.velocity.set(0, 0, 0);
    this.grounded = true;
    this.boarded(true);
  }
  /** 座る（sit）か、つり革を握る（hold）。null なら立つ。 */
  pose(kind) {
    const { ride, cabin } = this;
    if (!ride) return;
    const seat = kind && cabin.nearest(ride.car, ride.at.x, ride.at.z);
    if (kind && !seat) return;
    if (!kind && ride.pose === "sit") ride.at.x = ride.seat.side * 0.5;
    ride.pose = kind;
    ride.seat = seat;
    if (!kind) return;
    const { side, z } = seat, out = cabin.angle(ride.car) + (side * Math.PI) / 2; // out は窓の向き
    ride.vx = ride.vz = ride.rise = 0;
    this.grounded = true;
    ride.at.set(side * (kind === "sit" ? 1.02 : 0.42), FLOOR, kind === "sit" ? z : z - side * 0.17);
    this.face = kind === "sit" ? out + Math.PI : out;
    if (kind === "sit") { this.yaw = out + 0.35; this.pitch = 0.12; } // 通路から、座った姿を見る
  }
  /** 車内を動く。車両と一緒に進むので、位置は車両の座標で持つ。 */
  #travel(dt, wx, wz, moving) {
    const { ride, cabin, at, keys } = this, turned = cabin.angle(ride.car), change = Math.atan2(Math.sin(turned - ride.angle), Math.cos(turned - ride.angle));
    ride.angle = turned;
    this.yaw += change;
    this.face += change;
    if (ride.pose && (moving || keys.has("Space"))) this.pose(null);
    if (!ride.pose) {
      const sin = Math.sin(turned), cos = Math.cos(turned), grip = 1 - Math.exp(-dt * 11);
      ride.vx += (wx * cos - wz * sin - ride.vx) * grip;
      ride.vz += (wx * sin + wz * cos - ride.vz) * grip;
      const parts = Math.max(1, Math.ceil((Math.hypot(ride.vx, ride.vz) * dt) / 0.08));
      for (let i = 0; i < parts; i++) {
        const x = ride.at.x + (ride.vx * dt) / parts, z = ride.at.z + (ride.vz * dt) / parts;
        if (cabin.inside(ride.car, x, ride.at.z)) ride.at.x = x;
        else ride.vx = 0;
        if (cabin.inside(ride.car, ride.at.x, z)) ride.at.z = z;
        else ride.vz = 0;
        const beyond = cabin.next(ride.car, ride.at);
        if (beyond) {
          Object.assign(ride, { car: beyond.car, angle: cabin.angle(beyond.car) });
          ride.at.x = beyond.x;
          ride.at.z = beyond.z;
          return this.#travel(0, wx, wz, moving);
        }
      }
      if (Math.abs(ride.at.x) > 1.1 && !cabin.doorway(ride.car, ride.at.x, ride.at.z)) ride.at.x = Math.sign(ride.at.x) * 1.1; // ドアが閉まったら、中へ戻す
      if (this.grounded && keys.has("Space")) { ride.rise = LEAP; this.grounded = false; }
      if (!this.grounded) {
        ride.at.y += ride.rise * dt - (GRAVITY * dt * dt) / 2;
        ride.rise -= GRAVITY * dt;
        if (ride.at.y <= FLOOR) { ride.at.y = FLOOR; ride.rise = 0; this.grounded = true; }
      }
    }
    const leaving = Math.abs(ride.at.x) > 1.62, speed = Math.hypot(ride.vx, ride.vz);
    cabin.toMap(ride.car, at.copy(ride.at));
    this.shown = at.y;
    this.velocity.set(leaving ? wx : 0, 0, leaving ? wz : 0);
    if (leaving) {
      this.ride = null;
      this.solid.build(at.x, at.z);
      this.boarded(false);
    }
    return speed;
  }

  update(dt, now) {
    const { at, velocity, keys, solid } = this;
    if (!this.ride) solid.update(at.x, at.z, now);
    const held = (...codes) => codes.some((c) => keys.has(c));
    this.yaw += ((held("ArrowLeft") ? 1 : 0) - (held("ArrowRight") ? 1 : 0)) * dt * 1.9;
    this.pitch = clamp(this.pitch + ((held("ArrowUp") ? -1 : 0) + (held("ArrowDown") ? 1 : 0)) * dt * 1.1, -0.75, 1.35);

    // 進みたい向き。カメラの向きを前とする
    let ahead = 0, right = 0;
    for (const [code, [f, r]] of Object.entries(MOVES)) if (keys.has(code)) { ahead += f; right += r; }
    const long = Math.hypot(ahead, right) || 1, top = held("ShiftLeft", "ShiftRight") && !this.turnstiles.slow ? RUN : WALK, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const wx = ((ahead * sin - right * cos) / long) * top, wz = ((ahead * cos + right * sin) / long) * top;
    if (this.ride) return this.#riding(dt, this.#travel(dt, wx, wz, Boolean(ahead || right)), ahead || right ? Math.atan2(wx, wz) : null);
    const step = this.riding ? ROLL : STEP, began = [at.x, at.z];
    if (this.riding) this.#steer(dt, ahead, right, held("ShiftLeft", "ShiftRight"), keys.has("Space"));
    else {
      const grip = 1 - Math.exp(-dt * (this.grounded ? 11 : 1.5)); // 空中では、ほとんど向きを変えられない
      velocity.x += (wx - velocity.x) * grip;
      velocity.z += (wz - velocity.z) * grip;
    }

    if (this.riding || !this.grounded) this.windup = 0;
    else if (keys.has("Space") && !this.windup) this.windup = Math.hypot(velocity.x, velocity.z) > 3 ? 0.05 : 0.13; // 跳ぶ前に、ひざを曲げて力をためる時間 (s)
    if (this.windup) { this.windup -= dt; if (this.windup <= 0) { this.windup = 0; velocity.y = LEAP; this.grounded = false; } }
    this.avatar.ready = this.windup ? 1 : 0;
    const carry = this.grounded && !this.riding ? this.escalators.under(at) : null; // エスカレーターが運ぶ速さ
    const speed = Math.hypot(velocity.x + (carry?.x ?? 0), velocity.z + (carry?.z ?? 0)), fast = Math.max(speed, Math.abs(velocity.y)), parts = clamp(Math.ceil((fast * dt) / 0.12), 1, 40), t = dt / parts;
    for (let i = 0; i < parts; i++) {
      const [x, z] = [at.x, at.z];
      at.x += (velocity.x + (carry?.x ?? 0)) * t;
      at.z += (velocity.z + (carry?.z ?? 0)) * t;
      this.#collide();
      if (this.pending) {
        const { car, x: side, y: up, z: along } = this.pending;
        this.board(car, side, along);
        this.ride.at.y = Math.max(FLOOR, up);
        this.grounded = up <= FLOOR + 0.05;
        this.ride.rise = velocity.y;
        return this.#riding(0, 0, null);
      }
      if (this.wet(at.x, at.z, at.y)) { at.x = x; at.z = z; }
      if (this.grounded) {
        const y = this.#ground(at.x, at.z, at.y + step);
        if (at.y - y > step) { this.grounded = false; velocity.y = 0; } // 足場が無くなったら落ちる
        else at.y = y;
        continue;
      }
      const before = at.y;
      let y = before + velocity.y * t - (GRAVITY * t * t) / 2;
      velocity.y -= GRAVITY * t;
      if (y > before) { const roof = solid.ceiling(at.x, at.z, before + TALL - 0.1); if (y + TALL > roof) { y = Math.max(before, roof - TALL); velocity.y = 0; } }
      const floor = this.#ground(at.x, at.z, before + 0.05);
      if (y <= floor) { y = floor; velocity.y = 0; this.grounded = true; }
      at.y = y;
    }
    const foot = (this.grounded && !this.riding && this.escalators.under(at)?.y) || at.y;
    if (!this.grounded) this.shown = at.y;
    else this.shown = Math.abs(this.shown - foot) > 1 ? foot : lerp(this.shown, foot, 1 - Math.exp(-dt * 16));

    if (this.riding) return this.#roll(dt, (at.x - began[0]) * Math.sin(this.face) + (at.z - began[1]) * Math.cos(this.face));

    // 姿
    const { root } = this.avatar, moving = Math.hypot(velocity.x, velocity.z);
    if (long && (ahead || right)) {
      const turn = Math.atan2(Math.sin(Math.atan2(wx, wz) - this.face), Math.cos(Math.atan2(wx, wz) - this.face));
      this.face += turn * (1 - Math.exp(-dt * 12));
    }
    root.position.set(at.x, this.shown, at.z);
    root.rotation.set(0, this.face, 0, "XYZ"); // 車内で付いた傾きを残さない。残すと、体が進む向きと違うほうを向く
    this.avatar.touch(this.turnstiles.tap && root.worldToLocal(this.world.localToWorld(this.hand.copy(this.turnstiles.tap))), dt);
    this.avatar.update(dt, moving, this.grounded, velocity.y);
    this.#film(dt);
  }

  /** スクーターの速さと向き。ahead は進む・止まる、right は右左。 */
  #steer(dt, ahead, right, slow, brake) {
    const top = (slow ? 30 : 60) / 3.6, { velocity } = this;
    const toward = (to, rate) => { this.pace += clamp(to - this.pace, -rate * dt, rate * dt); };
    this.braking = brake || (ahead < 0 && this.pace > 0.1);
    if (this.braking) toward(0, 6);
    else if (ahead > 0) toward(top, this.pace > top ? 2 : 2.8);
    else if (ahead < 0) toward(-1.2, 1.5); // 足で押して下がる
    else toward(0, 1.1);
    // 速いほど、ハンドルを切る角度を小さくする。横にかかる力を、体を倒して支えられる 4 m/s² までにする
    const v = Math.abs(this.pace), most = Math.min(0.62, Math.atan((4 * BASE) / Math.max(0.1, v * v)));
    this.bend = lerp(this.bend, clamp(-right, -1, 1) * most, 1 - Math.exp(-dt * 6));
    const spin = (this.pace * Math.tan(this.bend)) / BASE;
    if (this.grounded) this.face += spin * dt;
    this.lean = lerp(this.lean, Math.atan((spin * this.pace) / GRAVITY), 1 - Math.exp(-dt * 8));
    velocity.x = Math.sin(this.face) * this.pace;
    velocity.z = Math.cos(this.face) * this.pace;
    // 見回していなければ、カメラが進む向きの後ろへ回る
    if (!this.drag) this.yaw += Math.atan2(Math.sin(this.face - this.yaw), Math.cos(this.face - this.yaw)) * (1 - Math.exp(-dt * 2.6 * clamp(v / 3, 0, 1)));
  }
  /** スクーターと、乗っている人の姿。went は、壁に止められた分を引いた、実際に進んだ距離。 */
  #roll(dt, went) {
    const { at, scooter, face } = this, { root } = this.avatar, sin = Math.sin(face), cos = Math.cos(face);
    if (dt > 0 && this.grounded && Math.abs(went) < Math.abs(this.pace) * dt * 0.7) this.pace = went / dt; // 壁に当たった
    const height = (d) => { const y = this.#ground(at.x + sin * d, at.z + cos * d, at.y + 0.5); return Math.abs(y - at.y) < 0.6 ? y : at.y; };
    this.tilt = lerp(this.tilt, this.grounded ? -Math.atan2(height(0.7) - height(-0.5), 1.2) : this.tilt, 1 - Math.exp(-dt * 9));
    for (const o of [scooter.root, root]) {
      o.position.set(at.x, this.shown, at.z);
      o.rotation.set(this.tilt, face, -this.lean, "YXZ");
    }
    scooter.update(went, this.bend, this.braking);
    this.avatar.update(dt, 0, true, 0, SADDLE, null, false, GRIPS);
    this.#film(dt);
  }

  /** 車内での姿とカメラ。to は歩いて行く向き。 */
  #riding(dt, speed, to) {
    const { ride, avatar: { root } } = this;
    if (to !== null && !ride?.pose) this.face += Math.atan2(Math.sin(to - this.face), Math.cos(to - this.face)) * (1 - Math.exp(-dt * 12));
    root.position.copy(this.at);
    root.rotation.set(0, this.face, 0);
    if (ride) {
      this.cabin.turn(ride.car, root.quaternion);
      root.quaternion.multiply(this.spin.setFromAxisAngle(root.up, this.face - ride.angle));
    }
    const pose = ride?.pose;
    this.avatar.update(dt, speed, this.grounded, ride?.rise ?? 0, pose === "sit" ? SEAT : null, pose === "hold" ? this.hand.set(-0.17, RING, 0.38) : null, Boolean(ride));
    this.#film(dt);
  }

  /** from から向き (dx, dy, dz) へ、街・車両・ホームドアに当たらずに進める距離。 */
  #clear(from, dx, dy, dz, reach) {
    if (this.ride) return this.cabin.clear(this.ride.car, this.body.set(this.ride.at.x, this.ride.at.y + EYES, this.ride.at.z), dx, dy, dz, reach);
    let best = this.solid.clear(from, dx, dy, dz, reach);
    const box = ({ x, y, z, angle }, w, l, low, high) => {
      const sin = Math.sin(angle), cos = Math.cos(angle), ox = from.x - x, oz = from.z - z;
      let enter = 0, leave = best;
      for (const [o, d, a, b] of [[ox * cos - oz * sin, dx * cos - dz * sin, -w, w], [ox * sin + oz * cos, dx * sin + dz * cos, -l, l], [from.y, dy, y + low, y + high]]) {
        if (Math.abs(d) < 1e-9) { if (o < a || o > b) return; continue; }
        const p = (a - o) / d, q = (b - o) / d;
        enter = Math.max(enter, Math.min(p, q));
        leave = Math.min(leave, Math.max(p, q));
      }
      if (enter < leave) best = enter;
    };
    for (const t of this.trains(from.x, from.z)) box(t, 1.5, 10, 0, 3.8);
    for (const g of this.gates(from.x, from.z)) box(g, 0.04, g.half, -0.1, 1.2);
    return best;
  }

  /** 後ろからのカメラ。壁の向こうに入るときは、手前へ寄せる。 */
  #film(dt) {
    const { camera, look, yaw, pitch, world } = this;
    look.set(this.at.x, this.shown + EYES - (this.riding ? 0.1 : this.avatar.sit * 0.35), this.at.z);
    const dx = -Math.sin(yaw) * Math.cos(pitch), dy = Math.sin(pitch), dz = -Math.cos(yaw) * Math.cos(pitch);
    const room = Math.max(this.ride ? 0.02 : 0.35, this.#clear(look, dx, dy, dz, this.far + 0.3) - (this.ride ? 0.12 : 0.3));
    this.near = room < this.near ? room : lerp(this.near, room, 1 - Math.exp(-dt * 6));
    camera.position.set(look.x + dx * this.near, look.y + dy * this.near, look.z + dz * this.near);
    if (!this.ride) camera.position.y = Math.max(camera.position.y, this.ground(camera.position.x, camera.position.z) + 0.25);
    this.avatar.root.visible = this.near > 0.6; // 近すぎるときは、体の中が映らないように隠す
    camera.position.applyMatrix4(world.matrixWorld);
    camera.lookAt(look.applyMatrix4(world.matrixWorld));
  }
}
