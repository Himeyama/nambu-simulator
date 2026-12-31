// 歩く人の姿。VRM 1.0 のモデルを読み込み、骨を動かして、立つ・歩く・走る・跳ぶの動きを付ける。
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { Gait } from "./gait.js?v=90";

const FILE = "models/ningen-web.vrm?v=1";
const BONES = ["hips", "spine", "chest", "neck", "head", "leftUpperLeg", "leftLowerLeg", "leftFoot", "rightUpperLeg", "rightLowerLeg", "rightFoot", "leftToes", "rightToes", "leftUpperArm", "leftLowerArm", "leftHand", "rightUpperArm", "rightLowerArm", "rightHand"];
const FINGERS = ["Index", "Middle", "Ring", "Little"].flatMap((f) => ["Proximal", "Intermediate", "Distal"].map((part) => `right${f}${part}`));
const LEFT = FINGERS.map((name) => name.replace("right", "left"));
const { lerp, clamp } = THREE.MathUtils, smooth = (a, b, v) => THREE.MathUtils.smoothstep(v, a, b);
const euler = new THREE.Euler(), turn = new THREE.Quaternion(), wanted = new THREE.Quaternion(), above = new THREE.Quaternion();
// つり革を握る手の向き。指は上へ、手のひらは前へ
const UPWARD = new THREE.Vector3(0, 0.86, 0.51), PALM = new THREE.Vector3(0, -0.51, 0.86);
const HOLD = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(UPWARD.clone().negate(), PALM.clone().negate(), new THREE.Vector3().crossVectors(UPWARD, PALM)));
const THUMB = [["rightThumbMetacarpal", 0, -0.3, 0.3], ["rightThumbProximal", 0, -0.4, 0.35], ["rightThumbDistal", 0, -0.3, 0.6]];
const ALONG = { right: new THREE.Vector3(-1, 0, 0), left: new THREE.Vector3(1, 0, 0) }; // 元の姿勢での、腕の向き
const shoulder = new THREE.Vector3(), upper = new THREE.Vector3(), lower = new THREE.Vector3(), pole = new THREE.Vector3(), wrist = new THREE.Vector3(), bend = new THREE.Quaternion(), palm = new THREE.Quaternion(), thigh = new THREE.Vector3(), knee = new THREE.Vector3(), flat = new THREE.Vector3();

/** モデルを読み込む。progress(0〜1) は受け取った割合。 */
export async function loadAvatar(adopt, progress) {
  const gltf = await new GLTFLoader().loadAsync(FILE, (e) => { if (e.total) progress(e.loaded / e.total); });
  const { humanBones } = gltf.parser.json.extensions.VRMC_vrm.humanoid, bones = {};
  for (const name of [...BONES, ...FINGERS, ...LEFT, ...THUMB.map(([thumb]) => thumb)]) if (humanBones[name]) bones[name] = await gltf.parser.getDependency("node", humanBones[name].node);
  return new Avatar(gltf.scene, bones, adopt);
}

class Avatar {
  constructor(root, bones, adopt) {
    this.root = root;
    root.updateMatrixWorld(true);
    // 元の姿勢（両腕を横に広げた形）での、骨の向き
    this.bones = Object.fromEntries(Object.entries(bones).map(([name, node]) => {
      const rest = node.getWorldQuaternion(new THREE.Quaternion());
      return [name, { node, local: node.quaternion.clone(), rest, back: rest.clone().invert(), x: 0, y: 0, z: 0 }];
    }));
    this.hips = bones.hips.position.y;
    this.middle = bones.hips.position.x;
    this.crown = bones.head.matrixWorld.clone().invert(); // 元の姿勢の座標から、頭の骨の座標へ
    const reach = (from, to) => bones[from].getWorldPosition(new THREE.Vector3()).distanceTo(bones[to].getWorldPosition(new THREE.Vector3()));
    this.arm = [reach("rightUpperArm", "rightLowerArm"), reach("rightLowerArm", "rightHand")];
    const spot = (name) => bones[name].getWorldPosition(new THREE.Vector3()), foot = spot("leftFoot");
    this.gait = new Gait({ thigh: reach("leftUpperLeg", "leftLowerLeg"), shin: reach("leftLowerLeg", "leftFoot"), ankle: foot.y, ball: bones.leftToes ? spot("leftToes").z - foot.z : 0.12, heel: 0.05 });
    this.wide = spot("leftUpperLeg").x; // 体の中心から、脚の付け根まで
    this.card = this.#card(spot("rightHand"));
    this.tap = 0; // 改札機へ手を伸ばす度合い
    this.pad = new THREE.Vector3();
    this.sit = this.grip = 0; // 座る姿勢と、つり革を握る姿勢の度合い
    const made = new Map();
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      o.castShadow = o.receiveShadow = true;
      if (!made.has(o.material)) made.set(o.material, this.#cloth(o.material));
      o.material = made.get(o.material);
    });
    adopt(...made.values(), this.card.material);
    this.lit = [...made.values()].filter((m) => m.map);
    this.phase = this.time = this.air = this.pace = 0;
    this.ready = this.sunk = this.shock = 0; // 踏み切る前にかがむ指示（walker.js が 0 か 1 にする）・いまのかがみ・着地で沈む深さ
    this.fell = 0; this.since = 9; // 落ちてきた速さと、着地してからの時間
  }
  /** 頭に付ける。hat は、元の姿勢の座標で作った物。 */
  wear(hat) {
    hat.applyMatrix4(this.crown);
    this.bones.head.node.add(hat);
  }
  /** 右手の指にはさむ IC カード。wrist は、元の姿勢での手首の位置。会社の標章は入れない。 */
  #card(wrist) {
    const card = new THREE.Mesh(new THREE.BoxGeometry(0.0856, 0.0016, 0.054), new THREE.MeshStandardMaterial({ color: "#3fa77a", roughness: 0.4 }));
    card.position.set(wrist.x - 0.165, wrist.y - 0.016, wrist.z + 0.004);
    card.updateMatrix();
    card.applyMatrix4(this.bones.rightHand.node.matrixWorld.clone().invert());
    card.castShadow = true;
    card.visible = false;
    this.bones.rightHand.node.add(card);
    return card;
  }
  /** 右手のカードを、体の座標の点 to へ伸ばす。null なら手を下ろす。 */
  touch(to, dt) {
    this.tap = lerp(this.tap, to ? 1 : 0, 1 - Math.exp(-dt * (to ? 13 : 7)));
    if (to) this.pad.copy(to);
    this.card.visible = this.tap > 0.12;
  }
  /** 街の光を受ける材質に替える。 */
  #cloth({ name, map, color, transparent, alphaTest, side, depthWrite }) {
    return new THREE.MeshStandardMaterial({ name, map, color, transparent, alphaTest, side, depthWrite, roughness: 0.9, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: map ? 0.1 : 0 });
  }
  /** 骨を、元の姿勢から x・z 軸の周りに回す。y は肘に使う。急に変わらないように、少しずつ近づける。 */
  #bend(name, k, x, y = 0, z = 0) {
    const b = this.bones[name];
    if (!b) return;
    b.x = lerp(b.x, x, k); b.y = lerp(b.y, y, k); b.z = lerp(b.z, z, k);
    b.node.quaternion.copy(b.local).multiply(b.back).multiply(turn.setFromEuler(euler.set(b.x, b.y, b.z))).multiply(b.rest);
  }

  /** 骨 name を、元の姿勢から to だけ回した向きにする。to は体の座標。 */
  #aim(name, to, k) {
    const { node, rest } = this.bones[name];
    node.parent.updateWorldMatrix(true, false);
    node.parent.getWorldQuaternion(above).premultiply(this.root.getWorldQuaternion(turn).invert()).invert();
    wanted.copy(to).multiply(rest);
    node.quaternion.slerp(wanted.premultiply(above), k);
    node.updateMatrixWorld(true);
  }
  /** 右手で、体の座標の点 bar にある棒を握る。 */
  #grab(bar, k) {
    this.#reach("right", wrist.copy(bar).addScaledVector(UPWARD, -0.078).addScaledVector(PALM, -0.03), HOLD, k);
  }
  /** 両手を、ももの上に置く。 */
  #rest(k) {
    this.root.updateMatrixWorld(true);
    for (const side of ["left", "right"]) {
      this.root.worldToLocal(this.bones[`${side}UpperLeg`].node.getWorldPosition(thigh));
      this.root.worldToLocal(this.bones[`${side}LowerLeg`].node.getWorldPosition(knee));
      flat.subVectors(knee, thigh).normalize();
      wrist.lerpVectors(thigh, knee, 0.5).y += 0.115;
      flat.x = side === "left" ? -0.25 : 0.25; // 指先は、少し内側へ
      this.#reach(side, wrist, palm.setFromUnitVectors(ALONG[side], flat.normalize()), k);
    }
  }
  /** 両手で、左右の点 to.left と to.right にあるハンドルを握る。手のひらは下へ向ける。 */
  #hold(to, k) {
    for (const side of ["left", "right"]) {
      flat.set(side === "left" ? -0.12 : 0.12, -0.12, 1).normalize();
      this.#reach(side, wrist.copy(to[side]).addScaledVector(flat, -0.075).setY(to[side].y + 0.035), palm.setFromUnitVectors(ALONG[side], flat), k);
    }
  }
  /** side の手首を、体の座標の点 to へ伸ばし、手を hand の向きにする。ひじは外側の下へ曲げる。 */
  #reach(side, to, hand, k) {
    const [a, b] = this.arm;
    this.root.updateMatrixWorld(true);
    this.root.worldToLocal(this.bones[`${side}UpperArm`].node.getWorldPosition(shoulder));
    upper.subVectors(to, shoulder);
    const d = clamp(upper.length(), 0.1, (a + b) * 0.995), cos = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
    upper.normalize();
    pole.set(side === "left" ? 0.6 : -0.6, -1, this.sit > 0.5 ? -0.8 : 0).addScaledVector(upper, -pole.dot(upper)).normalize();
    upper.multiplyScalar(cos).addScaledVector(pole, Math.sqrt(1 - cos * cos)).normalize();
    lower.copy(to).sub(shoulder).addScaledVector(upper, -a).normalize();
    this.#aim(`${side}UpperArm`, bend.setFromUnitVectors(ALONG[side], upper), k);
    this.#aim(`${side}LowerArm`, bend.setFromUnitVectors(ALONG[side], lower), k);
    this.#aim(`${side}Hand`, hand, k);
  }

  /** speed は進む速さ (m/s)、grounded は足が地面に付いているか、rise は上向きの速さ (m/s)。
   * seat は座る面の高さ (m)、hand は右手で握る点、grips は両手で握るハンドルの左右の点。どれも体の座標で、なければ null。
   */
  update(dt, speed, grounded, rise, seat = null, hand = null, aboard = false, grips = null) {
    this.time += dt;
    this.pace = lerp(this.pace, speed, 1 - Math.exp(-dt * 10));
    for (const m of this.lit) m.emissiveIntensity = aboard ? 0.32 : 0.1; // 車内の明かり
    const ease = 1 - Math.exp(-dt * 7);
    this.sit = lerp(this.sit, seat === null ? 0 : 1, ease);
    this.grip = lerp(this.grip, hand ? 1 : 0, ease);
    if (seat !== null) this.seat = seat;
    const { sit } = this;
    this.air = clamp(this.air + (grounded ? -dt : dt) / 0.12, 0, 1);
    // 跳ぶ動き。かがんで腕を後ろへ引き、前へ振り上げて踏み切り、落ちながら腕を下ろして、ひざで受け止める
    if (!grounded) { this.fell = Math.min(0, rise); this.since = 0; } else { if (!this.since) this.shock = clamp(-this.fell / 4.5, 0, 1); this.since += dt; }
    const back = this.since < 0.08 ? this.since / 0.08 : 1 - smooth(0.08, 0.42, this.since);
    this.sunk = lerp(this.sunk, this.ready, 1 - Math.exp(-dt * 30));
    const crouch = grounded ? Math.max(this.sunk, back * this.shock) * (1 - sit) : 0, up = smooth(-1.8, 1.6, rise), dash = clamp(this.pace / 3.5, 0, 1), fold = 0.62 * crouch * lerp(1, 0.3, dash);
    const k = 1 - Math.exp(-dt * 22), { air, gait } = this, step = gait.at(this.pace), { run } = step, TURN = Math.PI * 2;
    this.phase = (this.phase + (this.pace * dt) / step.stride) % 1; // 2歩で進む距離で、足の運びを合わせる
    const go = clamp(this.pace / 0.7, 0, 1) * (1 - air) * (1 - sit), breath = Math.sin(this.time * 1.7) * 0.012;
    const beat = Math.cos(TURN * (this.phase - lerp(0.02, -0.13, run))) * go * step.size; // 左の脚が前にあるとき 1
    const sway = Math.cos(TURN * (this.phase - lerp(0.3, 0.125, run))) * lerp(0.018, 0.008, run) * go; // 体重を乗せた足の側へ、腰が寄る
    for (const [side, way, at] of [["left", 1, this.phase], ["right", -1, this.phase + 0.5]]) {
      const [thigh, bent, pitch] = gait.leg(at, step), hip = -thigh * go - air * lerp(lerp(0.34, 0.1, up), way > 0 ? 0.95 : -0.3, dash) - sit * 1.5 - fold;
      const knee = bent * go + air * lerp(lerp(0.55, 0.16, up), way > 0 ? lerp(0.6, 1.05, up) : 0.7, dash) + sit * 1.5 + fold * 2;
      const inward = ((lerp(0.75, 0.3, run) - 1) * this.wide * way * go - sway) / gait.long; // 走るほど、足を体の真ん中の近くへ着く
      this.#bend(`${side}UpperLeg`, 1, hip, 0, inward);
      this.#bend(`${side}LowerLeg`, 1, knee);
      this.#bend(`${side}Foot`, 1, -(pitch * go + hip + knee) * (1 - sit) * (1 - air) + air * lerp(0.12, 0.62, up));
      this.#bend(`${side}Toes`, 1, Math.min(0, pitch) * go * (at % 1 < lerp(gait.walk.duty, gait.run.duty, run) ? 0.8 : 0.25)); // かかとが上がっても、指は地面に残る
      const swing = air * lerp(-lerp(0.3, 1.25, up), way * 0.62 - 0.2, dash) + fold * (this.ready ? 1.1 : 0.35); // 走って跳ぶときは、前へ出した脚と逆の腕が前に出る
      const arm = way * beat; // 腕は、同じ側の脚と逆に振る
      this.#bend(`${side}UpperArm`, k, arm * lerp(0.36, 0.66, run) + run * go * 0.16 + swing, 0, -way * (lerp(1.36, 1.22, run) + breath));
      this.#bend(`${side}LowerArm`, k, 0, -way * (0.16 + go * lerp(0.12, 1.45, run) - arm * lerp(0.12, 0.22, run) + air * lerp(lerp(0.45, 0.85, up), 1.2, dash) + fold * 0.5), 0);
    }
    // 上体は少し前へ倒し、肩は骨盤と逆へ回す。頭は前を向いたまま
    this.#bend("spine", k, run * go * 0.1 + air * lerp(0.14, 0.02, up) + fold * 0.42, beat * lerp(0.05, 0.08, run), sway * 1.2);
    this.#bend("chest", k, run * go * 0.05 + breath + fold * 0.14, beat * lerp(0.06, 0.14, run));
    this.#bend("neck", k, -run * go * 0.1 - fold * 0.4, -beat * lerp(0.08, 0.17, run));
    this.bones.hips.node.position.y = this.hips + gait.rise(this.phase, step) * go - air * 0.02 - gait.long * (1 - Math.cos(fold)) - (sit ? sit * (this.hips - this.seat - 0.1) : 0);
    this.bones.hips.node.position.x = this.middle + sway;
    const fist = lerp(0.2, 0.75, run * go); // 指は軽く曲げ、走るときは握る
    for (const name of FINGERS) this.#bend(name, k, 0, 0, lerp(lerp(fist, 0.12, this.tap), 1.25, this.grip));
    for (const name of LEFT) this.#bend(name, k, 0, 0, -fist);
    for (const [name, x, y, z] of THUMB) this.#bend(name, k, x * this.grip, y * this.grip, z * this.grip);
    if (hand) this.held = hand;
    for (const side of ["left", "right"]) this.bones[`${side}Hand`].node.quaternion.copy(this.bones[`${side}Hand`].local);
    if (grips) this.#hold(grips, 1);
    else if (sit > 0.01) this.#rest(sit);
    if (this.grip > 0.01) this.#grab(this.held, this.grip);
    if (this.tap > 0.01) { // カードを、当てる面に平らに置く
      flat.set(0.05, -0.16, 1).normalize();
      this.#reach("right", wrist.copy(this.pad).addScaledVector(flat, -0.165).setY(this.pad.y + 0.05), palm.setFromUnitVectors(ALONG.right, flat), this.tap);
    }
  }
}
