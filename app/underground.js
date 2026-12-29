// 川崎駅の東口の地下街アゼリア (azalea.js) のために、地面に開ける穴と、地下の広がりの範囲。
// 座標は plaza.js と同じ、川崎駅の中心からの [横, 距離] (m)。穴は、線路の曲がりに合わせて街の座標に直してから覚える。
import * as THREE from "three";

export const LOW = -7, HEAD = 3; // 地下街の床の高さと、天井までの高さ
/** 地上から下りる所 [上の端, 下の端, 幅の半分, 地面の高さの差]。最初の2つは、中央東口の主な降り口と、広場の天窓。 */
export const MAIN = { x0: -149.5, x1: -134, z0: -14, z1: 3 }, VOID = { x0: -181.5, x1: -161, z0: -4.4, z1: 2.75 };
export const STAIRS = {
  north: { top: [-243.9, -68.6], foot: [-244.3, -83.6], drop: -1.13 },
  bank: { top: [-239, -20.9], foot: [-241, -37.9], drop: -1.22 },
  south: { top: [-238, -158], foot: [-237.8, -142.1], drop: -0.94 },
  station: { top: [-134.3, -85.8], foot: [-134.7, -109.7], drop: 0 },
  hall: { top: [-222.2, 96.8], foot: [-219.7, 108.9], drop: -1.25 },
};
const WIDE = 1.62; // 階段の穴の、幅の半分
const across = ({ x0, x1, z0, z1 }) => [[x0, (z0 + z1) / 2], [x1, (z0 + z1) / 2], (z1 - z0) / 2];
const HOLES = [across(MAIN), across(VOID), ...Object.values(STAIRS).map(({ top, foot }) => [top, foot, WIDE])];
const FAR = 90000; // 駅の中心からの距離の2乗。これより外には、穴も地下街も無い

const at = { value: new THREE.Vector2(1e6, 1e6) }, lines = { value: HOLES.map(() => new THREE.Vector4()) }, sizes = { value: HOLES.map(() => new THREE.Vector2()) }; // 線は、始まりの点と進む向き。大きさは、長さと幅の半分
let floor = 0, turn = [0, 1];
/** 駅の中心 {x, z, g} と線路の向き angle、駅の座標を街の座標に直す place([横, 距離]) → {x, z} を決める。 */
export function dig({ x, z, g }, angle, place) {
  at.value.set(x, z);
  floor = g;
  turn = [Math.sin(angle), Math.cos(angle)];
  HOLES.forEach(([p, q, half], i) => {
    const [a, c] = [place(p), place(q)], l = Math.hypot(c.x - a.x, c.z - a.z);
    lines.value[i].set(a.x, a.z, (c.x - a.x) / l, (c.z - a.z) / l);
    sizes.value[i].set(l, half);
  });
}
/** 街の (x, z) に、高さ y で立つ人の下が、穴か、地下街か。 */
export function under(x, z, y = 1e6) {
  const dx = x - at.value.x, dz = z - at.value.y;
  if (dx * dx + dz * dz > FAR) return false;
  if (y < floor - 3.6) { const side = dx * turn[1] - dz * turn[0]; return side < -110 && side > -275; } // 地下街の中
  return lines.value.some((l, i) => { const u = x - l.x, v = z - l.y, t = u * l.z + v * l.w; return t > 0 && t < sizes.value[i].x && Math.abs(u * l.w - v * l.z) < sizes.value[i].y; });
}
/** 地面の材質に入れる式。 */
export const pit = { pitAt: at, pitLine: lines, pitSize: sizes };
export const PIT = `
  uniform vec2 pitAt, pitSize[${HOLES.length}]; uniform vec4 pitLine[${HOLES.length}];
  bool pit_(vec2 w) {
    vec2 d = w - pitAt;
    if (dot(d, d) > ${FAR.toFixed(1)}) return false;
    for (int i = 0; i < ${HOLES.length}; i++) {
      vec2 p = w - pitLine[i].xy;
      float t = dot(p, pitLine[i].zw);
      if (t > 0.0 && t < pitSize[i].x && abs(p.x * pitLine[i].w - p.y * pitLine[i].z) < pitSize[i].y) return true;
    }
    return false;
  }`;
