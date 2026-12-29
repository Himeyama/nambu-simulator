// 歩く人の姿。VRM 1.0 のモデルを読み込み、骨を動かして、立つ・歩く・走る・跳ぶの動きを付ける。
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const FILE = "models/ningen-web.vrm?v=1";
const BONES = ["hips", "spine", "chest", "neck", "head", "leftUpperLeg", "leftLowerLeg", "leftFoot", "rightUpperLeg", "rightLowerLeg", "rightFoot", "leftUpperArm", "leftLowerArm", "leftHand", "rightUpperArm", "rightLowerArm", "rightHand"];
const FINGERS = ["Index", "Middle", "Ring", "Little"].flatMap((f) => ["Proximal", "Intermediate", "Distal"].map((part) => `right${f}${part}`));
const { lerp, clamp } = THREE.MathUtils;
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
  for (const name of [...BONES, ...FINGERS, ...THUMB.map(([thumb]) => thumb)]) if (humanBones[name]) bones[name] = await gltf.parser.getDependency("node", humanBones[name].node);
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
    this.crown = bones.head.matrixWorld.clone().invert(); // 元の姿勢の座標から、頭の骨の座標へ
    const reach = (from, to) => bones[from].getWorldPosition(new THREE.Vector3()).distanceTo(bones[to].getWorldPosition(new THREE.Vector3()));
    this.arm = [reach("rightUpperArm", "rightLowerArm"), reach("rightLowerArm", "rightHand")];
    this.sit = this.grip = 0; // 座る姿勢と、つり革を握る姿勢の度合い
    const made = new Map();
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      o.castShadow = o.receiveShadow = true;
      if (!made.has(o.material)) made.set(o.material, this.#cloth(o.material));
      o.material = made.get(o.material);
    });
    adopt(...made.values());
    this.lit = [...made.values()].filter((m) => m.map);
    this.phase = this.time = this.air = this.pace = 0;
  }
  /** 頭に付ける。hat は、元の姿勢の座標で作った物。 */
  wear(hat) {
    hat.applyMatrix4(this.crown);
    this.bones.head.node.add(hat);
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
    const run = clamp((this.pace - 2) / 2.5, 0, 1), go = clamp(this.pace / 1.2, 0, 1), k = 1 - Math.exp(-dt * 22), { air } = this;
    this.phase += (this.pace * dt * Math.PI * 2) / lerp(1.35, 2.5, run); // 2歩で進む距離で、足の運びを合わせる
    const swing = lerp(0.42, 0.85, run) * go * (1 - air), breath = Math.sin(this.time * 1.7) * 0.012;
    for (const [side, way, at] of [["left", 1, this.phase], ["right", -1, this.phase + Math.PI]]) {
      const s = Math.sin(at), lift = Math.max(0, Math.cos(at)), hip = -swing * s - run * go * 0.18 * (1 - air) - air * (way > 0 ? 0.75 : 0.25) - sit * 1.5;
      const knee = (lerp(0.1, 0.3, run) + lerp(0.75, 1.45, run) * lift) * go * (1 - air) + air * (way > 0 ? 1.1 : 0.7) * (rise > -2 ? 1 : 0.6) + sit * 1.5;
      this.#bend(`${side}UpperLeg`, k, hip);
      this.#bend(`${side}LowerLeg`, k, knee);
      this.#bend(`${side}Foot`, k, clamp(-(hip + knee) * 0.55, -0.5, 0.5) + air * 0.35);
      const arm = swing * s * 0.9; // 腕は、同じ側の足と逆に振る
      this.#bend(`${side}UpperArm`, k, arm + run * go * 0.15, 0, -way * (lerp(1.36, 1.15, run) - air * 0.45 + breath));
      this.#bend(`${side}LowerArm`, k, 0, -way * (0.16 + run * go * 1.25 + air * 0.5 + Math.max(0, -s) * 0.25 * go), 0);
    }
    this.#bend("spine", k, run * go * 0.12 + air * 0.08, Math.sin(this.phase) * 0.06 * go);
    this.#bend("chest", k, breath, -Math.sin(this.phase) * 0.1 * go);
    this.#bend("neck", k, -run * go * 0.08);
    this.bones.hips.node.position.y = this.hips + (Math.abs(Math.cos(this.phase)) - 0.6) * lerp(0.03, 0.07, run) * go * (1 - air) - air * 0.03 - (sit ? sit * (this.hips - this.seat - 0.1) : 0);
    for (const name of FINGERS) this.#bend(name, k, 0, 0, this.grip * 1.25);
    for (const [name, x, y, z] of THUMB) this.#bend(name, k, x * this.grip, y * this.grip, z * this.grip);
    if (hand) this.held = hand;
    for (const side of ["left", "right"]) this.bones[`${side}Hand`].node.quaternion.copy(this.bones[`${side}Hand`].local);
    if (grips) this.#hold(grips, 1);
    else if (sit > 0.01) this.#rest(sit);
    if (this.grip > 0.01) this.#grab(this.held, this.grip);
  }
}
