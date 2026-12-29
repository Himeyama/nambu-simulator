// 自分の電車の車内。歩ける所・座席・つり革の位置を、車両モデルに合わせて持つ。
// 位置は車両ごとの座標（x = 横、y = レールからの高さ、z = 前後）で表す。両端の車両は、z の正の端が運転台。
import * as THREE from "three";

export const FLOOR = 1.13; // 床の高さ (m)
export const SEAT = 1.58 - FLOOR; // 座面の、床からの高さ
export const RING = 2.55 - FLOOR; // つり革の握る所の、床からの高さ
const PITCH = 0.485; // 座席とつり革の間隔
const row = (middle, count) => ({ from: middle - (count * PITCH) / 2 - 0.05, to: middle + (count * PITCH) / 2 + 0.05, places: Array.from({ length: count }, (_, i) => middle + (i - (count - 1) / 2) * PITCH) });
const PLAIN = { doors: [-7.41, -2.47, 2.47, 7.41], rows: [row(-8.92, 3), row(-4.94, 7), row(0, 7), row(4.94, 7), row(8.92, 3)], end: 10.1 };
const LEAD = { doors: [-7.41, -2.47, 2.47, 6], rows: [row(-8.92, 3), row(-4.94, 7), row(0, 7), row(4.235, 4)], end: 7.1 }; // 運転台の付く車両
const AISLE = 0.62, WIDE = 1.1; // 座席の間と、ドアの前で、中心から歩ける幅 (m)
const GANGWAY = 0.3, WALL = 9.35; // 隣の車両への通り道
const OUT = 1.62; // ここまで外へ出たら、ホームに降りたとみなす
const matrix = new THREE.Matrix4(), inverse = new THREE.Matrix4(), axis = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();

export class Cabin {
  /** cars は [{ node }]、open() は開いているドアの側（列車の向きで見た 1 か -1）。閉まっていれば 0。 */
  constructor(world, cars, open) { Object.assign(this, { world, cars, open }); }
  get ready() { return this.cars.length > 0; }
  /** 車両 car の寸法。count は編成の両数。 */
  plan(car, count = this.cars.length) { return car === 0 || car === count - 1 ? LEAD : PLAIN; }

  /** 車両 car の座標から、地図の座標への変換。 */
  #matrix(car) {
    const { node } = this.cars[car];
    node.updateMatrixWorld();
    return matrix.copy(this.world.matrixWorld).invert().multiply(node.matrixWorld);
  }
  toMap(car, v) { return v.applyMatrix4(this.#matrix(car)); }
  toLocal(car, v) { return v.applyMatrix4(inverse.copy(this.#matrix(car)).invert()); }
  /** 車両の傾き。 */
  turn(car, q) { return q.setFromRotationMatrix(this.#matrix(car)); }
  /** 車両の +z の、地図での向き。 */
  angle(car) { axis.setFromMatrixColumn(this.#matrix(car), 2); return Math.atan2(axis.x, axis.z); }

  /** 開いているドアの側を、車両 car の座標の x の符号で返す。閉まっていれば 0。 */
  side(car) {
    const { node, base } = this.cars[car];
    return this.open() * (axis.set(1, 0, 0).applyQuaternion(base).x < 0 ? -1 : 1);
  }
  /** 車両 car の (x, z) が、開いたドアの所か。 */
  doorway(car, x, z) { return x * this.side(car) > 0 && this.plan(car).doors.some((d) => Math.abs(z - d) < 0.42); }
  /** 車両 car の (x, z) に立てるか。 */
  inside(car, x, z) {
    const { rows, end } = this.plan(car), wide = Math.abs(x);
    if (z > end || z < -10.1) return false;
    if (Math.abs(z) > WALL) return wide < GANGWAY;
    if (rows.some(({ from, to }) => z > from - 0.2 && z < to + 0.2)) return wide <= AISLE;
    return wide <= WIDE || (wide < OUT + 0.1 && this.doorway(car, x, z));
  }
  /** 車両の端を越えたら、隣の車両の番号と位置を返す。 */
  next(car, p) {
    if (Math.abs(p.z) < 9.97) return null;
    this.toMap(car, a.copy(p));
    for (const other of [car - 1, car + 1]) if (this.cars[other]) {
      this.toLocal(other, b.copy(a));
      if (Math.abs(b.z) < 10.2 && Math.abs(b.x) < 0.6) return { car: other, x: THREE.MathUtils.clamp(b.x, -GANGWAY + 0.01, GANGWAY - 0.01), z: Math.sign(b.z) * Math.min(Math.abs(b.z), 9.96) };
    }
    return null;
  }
  /** 車両 car の (x, z) から reach 以内で、いちばん近い座席かつり革。row の places が両方の前後の位置になる。 */
  nearest(car, x, z, reach = 0.75) {
    let best = null;
    for (const { places } of this.plan(car).rows) for (const at of places) {
      const far = Math.abs(at - z);
      if (far < reach) { reach = far; best = { side: x < 0 ? -1 : 1, z: at }; }
    }
    return best;
  }
  /** 地図の点 p にいちばん近い、開いているドアの内側。 */
  entrance(p) {
    let best = null, near = Infinity;
    for (let car = 0; car < this.cars.length; car++) {
      const side = this.side(car);
      if (!side) return null;
      this.toLocal(car, a.copy(p));
      for (const z of this.plan(car).doors) {
        const far = Math.hypot(a.x - side * 1.6, a.z - z);
        if (far < near) { near = far; best = { car, x: side * 0.8, z, far }; }
      }
    }
    return best;
  }
  /** 車両 car の from から、地図での向き (dx, dy, dz) へ、壁や床に当たらずに進める距離。 */
  clear(car, from, dx, dy, dz, reach) {
    const { end } = this.plan(car);
    axis.set(dx, dy, dz).transformDirection(inverse.copy(this.#matrix(car)).invert());
    let best = reach;
    for (const [o, d, low, high] of [[from.x, axis.x, -1.36, 1.36], [from.y, axis.y, FLOOR + 0.05, 3.02], [from.z, axis.z, Math.min(-9.55, from.z), Math.max(end > 9 ? 9.55 : 7.35, from.z)]]) {
      if (Math.abs(d) > 1e-6) best = Math.min(best, Math.max(0, ((d > 0 ? high : low) - o) / d));
    }
    return best;
  }
}
