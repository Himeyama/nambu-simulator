// マウスと指での視点の移動。OrbitControls の回転はそのまま使い、前後と横の移動は、注視点までの距離ではなくカメラ自身の高さで速さを決める。
// 高い所ほど速く動くので、車両からどれだけ離れても、同じ手ごたえで動き続けられる。
import * as THREE from "three";

const CEILING = 6000; // 上がれる高さ (m)
const FLOOR = 1.2; // 地面からこれより下がらない (m)
const { clamp } = THREE.MathUtils;

export class Roam {
  /** floor(点) は、画面の座標での、その点の真下の地面の高さ。 */
  constructor(controls, camera, floor) {
    Object.assign(this, { controls, camera, floor, glide: 0, streak: 1, last: 0, away: false, ahead: new THREE.Vector3(), before: new THREE.Vector3() });
    controls.minDistance = 0;
    controls.maxDistance = Infinity;
    // 左右は、つかんで回す向きと逆にする（街歩きの walker.js とそろえる）
    const turn = controls._rotateLeft;
    controls._rotateLeft = (angle) => turn.call(controls, -angle);
    // 拡大と縮小の代わりに、カメラを前後へ動かす
    controls._handleMouseWheel = (event) => this.push(-event.deltaY / 100, true);
    controls._dollyOut = (scale) => this.push(Math.log(scale) * 22); // 指2本で広げる
    controls._dollyIn = (scale) => this.push(-Math.log(scale) * 22);
    controls.addEventListener("start", () => { if (this.away) this.aim(); this.before.copy(controls.target); });
    controls.addEventListener("change", () => { if (controls.target.distanceToSquared(this.before) > 1) this.away = true; });
  }

  get height() { return Math.max(FLOOR, this.camera.position.y - this.floor(this.camera.position)); }

  /** n 目盛り分、見ている向きへ進む（負なら下がる）。続けて回すほど速くなる。 */
  push(n, wheel = false) {
    const now = performance.now();
    this.streak = wheel && now - this.last < 260 && n * this.glide >= 0 ? Math.min(6, this.streak + Math.abs(n) * 0.35) : 1;
    this.last = now;
    if (n * this.glide < 0) this.glide = 0;
    this.glide += n * this.streak * clamp(this.height * 0.2, 3, 500);
    this.away = true;
  }

  /** 視点を選び直したとき。車両の周りを回る状態に戻す。 */
  reset() { this.glide = 0; this.away = false; this.before.copy(this.controls.target); }

  /** 回転の中心を、見ている先の地面に置き直す。見える向きは変わらない。 */
  aim() {
    const { camera, controls, ahead, height } = this;
    camera.getWorldDirection(ahead);
    const reach = ahead.y < -0.02 ? height / -ahead.y : Infinity;
    controls.target.copy(camera.position).addScaledVector(ahead, clamp(reach, 6, height * 4 + 30));
  }

  update(dt) {
    const { camera, controls, ahead } = this;
    if (Math.abs(this.glide) > 0.01) {
      const step = this.glide * (1 - Math.exp(-dt * 9)), drop = controls.target.y;
      this.glide -= step;
      camera.getWorldDirection(ahead);
      if (step < 0) ahead.y = Math.min(ahead.y, -0.45); // 引くときは必ず上がる。水平を向いていても、高くなるほど速く遠ざかれる
      if (camera.position.y + ahead.y * step > CEILING) this.glide = 0;
      else {
        camera.position.addScaledVector(ahead, step);
        controls.target.addScaledVector(ahead, step);
        this.lift();
        if (drop !== controls.target.y) this.aim();
      }
    }
    controls.panSpeed = clamp(this.height * 3.2, 80, 9000) / Math.max(1, camera.position.distanceTo(controls.target));
    controls.update();
    this.lift();
  }
  /** 地面にもぐらないように、カメラと注視点を一緒に持ち上げる。 */
  lift() {
    const up = this.floor(this.camera.position) + FLOOR - this.camera.position.y;
    if (up <= 0) return;
    this.camera.position.y += up;
    this.controls.target.y += up;
  }
}
