// 改札機の扉と、IC カードのタッチ。扉はどれも閉じていて、歩く人がカードを当てると開き、通り終えると閉じる。
// 扉の形は wickets.js の leaf が、描く形の中へ積む。ここでは、できあがった形から扉を探して回す。
import * as THREE from "three";
import { LEAVES, LEAF } from "./wickets.js?v=69";

const SWING = 0.16; // 扉が開ききるまでの時間 (秒)
const REACH = 0.85, TOUCH = 0.28; // 手を伸ばし始める所と、カードが当たる所。改札機の端までの距離 (m)
const PAD = [0.21, 0.9]; // カードを当てる面の、端からの奥行きと高さ (m)
const own = new THREE.Matrix4(), v = new THREE.Vector3();

export class Turnstiles {
  /** beep(通れるか) は、カードを当てたときに呼ぶ。 */
  constructor(world, beep) { Object.assign(this, { world, beep, lanes: new Map(), slow: false, tap: null }); }

  /** できた形から、扉を通路ごとにまとめる。まだ街に置かれていない形は、次に回す。 */
  #gather() {
    for (const mesh of LEAVES) {
      let root = mesh;
      while (root.parent && root !== this.world) root = root.parent;
      if (root !== this.world) continue;
      LEAVES.delete(mesh);
      mesh.updateWorldMatrix(true, false);
      own.copy(this.world.matrixWorld).invert().multiply(mesh.matrixWorld);
      const { position, normal, color } = mesh.geometry.attributes, made = new Set(), point = (i) => new THREE.Vector3().fromBufferAttribute(position, i);
      for (let i = 0; i < position.count; i += LEAF) {
        const [hinge, near, far] = [0, 1, 2].map((k) => point(i + k)), pass = color.getX(i) > 0.5;
        const a = near.clone().applyMatrix4(own), b = far.clone().applyMatrix4(own), id = [a, b].map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}`).sort().join("|");
        let lane = this.lanes.get(id);
        if (!lane) this.lanes.set(id, (lane = { ends: [a, b], pass: [false, false], leaves: [], wide: 0, inset: 0, open: false, turn: 0, used: false, geometry: mesh.geometry }));
        lane.pass[a.distanceTo(lane.ends[0]) < 0.1 ? 0 : 1] = pass;
        const back = near.clone().sub(far).setY(0).normalize(), side = near.clone().sub(hinge).setY(0); // back = 開いたときに扉が向く、手前の端の向き
        lane.inset = side.dot(back);
        side.addScaledVector(back, -lane.inset);
        lane.wide = side.length() + 0.012;
        side.normalize();
        const rest = [];
        for (let k = i + 3; k < i + LEAF; k++) {
          const p = point(k).sub(hinge), n = new THREE.Vector3().fromBufferAttribute(normal, k);
          rest.push([k, p.dot(side), p.dot(back), p.y, n.dot(side), n.dot(back), n.y]);
        }
        for (const k of [1, 2]) position.setXYZ(i + k, hinge.x, hinge.y, hinge.z); // 位置を伝えるだけの三角形は、つぶす
        lane.leaves.push({ hinge, side, back, rest, position, normal });
        made.add(id);
      }
      position.needsUpdate = true;
      mesh.geometry.boundingSphere ??= (mesh.geometry.computeBoundingSphere(), mesh.geometry.boundingSphere);
      mesh.geometry.addEventListener("dispose", () => { for (const id of made) if (this.lanes.get(id)?.geometry === mesh.geometry) this.lanes.delete(id); });
    }
  }

  #swing(lane) {
    const s = lane.turn * lane.turn * (3 - 2 * lane.turn) * (Math.PI / 2), sin = Math.sin(s), cos = Math.cos(s);
    for (const { hinge, side, back, rest, position, normal } of lane.leaves) {
      for (const [k, a, d, y, na, nd, ny] of rest) {
        v.copy(hinge).addScaledVector(side, a * cos - d * sin).addScaledVector(back, a * sin + d * cos);
        position.setXYZ(k, v.x, hinge.y + y, v.z);
        v.set(0, ny, 0).addScaledVector(side, na * cos - nd * sin).addScaledVector(back, na * sin + nd * cos);
        normal.setXYZ(k, v.x, v.y, v.z);
      }
      position.needsUpdate = normal.needsUpdate = true;
    }
  }

  /** 毎フレーム呼ぶ。at は歩く人の足元、velocity はその速さ。歩いていなければ at は null。 */
  update(dt, at, velocity) {
    if (LEAVES.size) this.#gather();
    this.slow = false;
    this.tap = null;
    for (const lane of this.lanes.values()) {
      const [a, b] = lane.ends;
      let inside = false;
      if (at && Math.abs(at.x - a.x) < 5 && Math.abs(at.z - a.z) < 5 && Math.abs(at.y - a.y) < 1) {
        const long = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / long, dz = (b.z - a.z) / long, l = (at.x - a.x) * dx + (at.z - a.z) * dz, w = (at.z - a.z) * dx - (at.x - a.x) * dz; // w は、a から見て右が正
        inside = Math.abs(w) < lane.wide + 0.15 && l > -REACH - 0.2 && l < long + REACH + 0.2;
        if (inside) {
          const go = velocity.x * dx + velocity.z * dz, end = lane.used ? lane.end : go > 0 ? 0 : 1, way = end ? -1 : 1, rest = end ? l - long : -l; // rest は、手前の端までの距離
          if (Math.abs(w) < lane.wide) this.slow = true;
          if (!lane.used && rest < REACH && rest > -0.35 && go * way > 0.15 && Math.abs(w) < lane.wide) {
            this.tap = this.#pad(lane, end, dx * way, dz * way);
            if (rest < TOUCH) { Object.assign(lane, { used: true, end, hold: 0.32, open: lane.pass[end] }); this.beep(lane.pass[end]); }
          } else if (lane.used && lane.hold > 0) { lane.hold -= dt; this.tap = this.#pad(lane, end, dx * way, dz * way); }
          if (lane.used && lane.open && (end ? -l : l - long) > 0.4) lane.open = false; // 通り終えた
        }
      }
      if (!inside && lane.used) lane.open = lane.used = false;
      const to = lane.open ? 1 : 0;
      if (lane.turn !== to) { lane.turn = THREE.MathUtils.clamp(lane.turn + Math.sign(to - lane.turn) * (dt / SWING), 0, 1); this.#swing(lane); }
    }
  }
  /** 端 end から (dx, dz) へ進む人の右にある、カードを当てる面。 */
  #pad(lane, end, dx, dz) {
    const p = lane.ends[end], side = lane.wide + 0.085;
    return new THREE.Vector3(p.x + dx * PAD[0] - dz * side, p.y + PAD[1], p.z + dz * PAD[0] + dx * side);
  }

  /** (x, z) の近くの、閉じている扉。ホームドアと同じ形 [{ x, y, z, angle, half }] で返す。 */
  closed(x, z) {
    const list = [];
    for (const { ends: [a, b], wide, inset, open } of this.lanes.values()) {
      if (open || Math.abs(x - a.x) > 5 || Math.abs(z - a.z) > 5) continue;
      const long = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / long, dz = (b.z - a.z) / long, angle = Math.atan2(-dz, dx);
      for (const d of [inset, long - inset]) list.push({ x: a.x + dx * d, y: a.y, z: a.z + dz * d, angle, half: wide });
    }
    return list;
  }
}
