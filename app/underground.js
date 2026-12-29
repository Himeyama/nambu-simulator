// 地下街アゼリアへの降り口。川崎駅の前の地面に開ける穴と、その下の部屋の範囲。
// 座標は plaza.js と同じ、川崎駅の中心からの [横, 距離] (m)。
import * as THREE from "three";

export const MIDDLE = -0.2; // 上屋の中心
export const HOLE = [-178.6, -164.7, -4.2, 2.95]; // 地面に開ける穴。x0, x1 と、上屋の中心からの z0, z1
export const HALL = [-187, -164.7, -4.2, 2.95]; // 下の部屋
export const DEPTH = 5.2; // 広場の床から、下の部屋の床まで

const at = { value: new THREE.Vector4(1e6, 1e6, 0, 1) }, rect = { value: new THREE.Vector4() }, floor = { value: 0 }; // 駅の中心と線路の向き、穴の範囲
/** 駅の中心 {x, z, g}と、線路の向き angle を決める。 */
export function dig({ x, z, g }, angle) {
  at.value.set(x, z, Math.sin(angle), Math.cos(angle));
  rect.value.set(HOLE[0], HOLE[1], MIDDLE + HOLE[2], MIDDLE + HOLE[3]);
  floor.value = g;
}
/** 街の (x, z) に、高さ y で立つ人の下が、穴か、下の部屋か。 */
export function under(x, z, y = 1e6) {
  const { x: cx, y: cz, z: sin, w: cos } = at.value, dx = x - cx, dz = z - cz;
  if (dx * dx + dz * dz > 45000) return false;
  let p = dx * cos - dz * sin, q = dx * sin + dz * cos;
  p += 0.00039 * q * q;
  q /= 1 + 0.00078 * p;
  const [x0, x1, z0, z1] = rect.value;
  return q > z0 && q < z1 && p < x1 && p > (y < floor.value - 1.6 ? HALL[0] : x0);
}
/** 地面の材質に入れる式。線路の緩い曲がりは、二次の式で戻す。 */
export const pit = { pitAt: at, pitRect: rect };
export const PIT = `
  uniform vec4 pitAt, pitRect;
  bool pit_(vec2 w) {
    vec2 d = w - pitAt.xy;
    if (dot(d, d) > 45000.0) return false;
    vec2 p = vec2(d.x * pitAt.w - d.y * pitAt.z, d.x * pitAt.z + d.y * pitAt.w);
    p.x += 0.00039 * p.y * p.y;
    p.y /= 1.0 + 0.00078 * p.x;
    return p.x > pitRect.x && p.x < pitRect.y && p.y > pitRect.z && p.y < pitRect.w;
  }`;
