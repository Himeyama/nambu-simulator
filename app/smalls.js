// 家ごとの細かい小物。ブロック塀・エアコンの室外機・雨どい・植木鉢。宿河原の駅の周りの建物にだけ足す（scenery.js の realBuildings）。
// 寸法はメートル。samples/street の路地（塀の高さ 1.2 m、室外機 0.78×0.55×0.3 m）に合わせてある。
// 建物の輪郭 ring は、scenery.js の building と同じ向き。辺 p→q の外側は (-dz, dx)。乱数は輪郭から決め、街全体の乱数は動かさない。
import * as THREE from "three";

const GROUND = -0.6; // scenery.js の GROUND と同じ。b.settle が、実際の地面へ載せ直す
const hash = (...v) => { let h = 0; for (const n of v) h = Math.imul(h ^ Math.round(n * 100), 2654435761) >>> 0; return h / 4294967296; };

/** 向きのついた箱。c は底面の中心、t は辺に沿う向き、n は外向き。w は t 方向、d は n 方向の大きさ。 */
function oriented(b, [cx, cz], [tx, tz], [nx, nz], w, d, y0, y1, tint, kind = "plain") {
  const at = (s, r) => [cx + tx * s * w / 2 + nx * r * d / 2, cz + tz * s * w / 2 + nz * r * d / 2];
  const ring = [at(-1, 1), at(1, 1), at(1, -1), at(-1, -1)]; // 辺ごとの外側が (-dz, dx) になる並び
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % 4], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1;
    const a = [p[0], y0, p[1]], c = [q[0], y0, q[1]], e = [q[0], y1, q[1]], f = [p[0], y1, p[1]];
    b.face(kind, [a, c, e, a, e, f], [-dz / l, 0, dx / l], null, tint);
  });
  const contour = ring.map(([x, z]) => new THREE.Vector2(x, -z));
  for (const face of THREE.ShapeUtils.triangulateShape(contour, [])) b.face(kind, face.map((i) => [ring[i][0], y1, ring[i][1]]), [0, 1, 0], null, tint);
}

/** 低い建物は塀と植木、どの建物にも室外機と雨どい。road(x, z) は、そこが車道かどうか。 */
export function smalls(b, ring, height, road) {
  const low = height < 11;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], dx = q[0] - p[0], dz = q[1] - p[1], length = Math.hypot(dx, dz);
    if (length < 3.2) return;
    const t = [dx / length, dz / length], n = [-dz / length, dx / length], at = (s, r) => [p[0] + t[0] * s + n[0] * r, p[1] + t[1] * s + n[1] * r];
    const seed = hash(p[0], p[1], i), street = road(...at(length / 2, 3)) || road(...at(length / 2, 5));

    // 雨どい: 辺の端に1本。壁に沿って、軒から地面まで
    if (height < 14 && seed < 0.7) oriented(b, at(0.25, 0.05), t, n, 0.09, 0.09, GROUND + 0.05, GROUND + Math.max(2.4, height - 0.4), "#c8c9c4");

    // 室外機: 1階の壁際と、2階のベランダの高さ
    for (let k = 0; k < (low ? 1 : 2); k++) {
      const s = 0.8 + hash(seed, k, 7) * Math.max(0.1, length - 1.8), y = k ? 3.0 : 0.05;
      if (hash(seed, k, 3) < (k ? 0.45 : 0.55) && height > y + 2.4) {
        oriented(b, at(s, 0.17), t, n, 0.78, 0.3, GROUND + y, GROUND + y + 0.55, "#d9dad6");
        oriented(b, at(s, 0.33), t, n, 0.46, 0.02, GROUND + y + 0.06, GROUND + y + 0.5, "#34373a"); // ファンの口
      }
    }

    // ブロック塀と植木: 道に面した低い建物の前に、門の分だけあけて立てる
    if (low && street && length > 5) {
      const gate = 0.3 + hash(seed, 11) * 0.4, off = 1.1;
      const clear = (s) => !road(...at(s, off)) && !road(...at(s, off + 0.8));
      const wall = (s0, s1) => { if (s1 - s0 > 0.6 && clear((s0 + s1) / 2) && clear(s0) && clear(s1)) oriented(b, at((s0 + s1) / 2, off), t, n, s1 - s0, 0.15, GROUND, GROUND + 1.2, "#b7b3aa"); };
      const gap = length * gate;
      wall(0.4, gap - 1.0);
      wall(gap + 1.0, length - 0.4);
      for (let k = 0; k < 2; k++) { // 壁と塀のあいだの植木鉢
        const s = 0.8 + hash(seed, k, 5) * (length - 1.6), pot = at(s, 0.5);
        if (hash(seed, k, 9) < 0.7 && !road(...pot)) {
          oriented(b, pot, t, n, 0.36, 0.36, GROUND, GROUND + 0.34, "#7b4a37");
          oriented(b, pot, t, n, 0.5, 0.5, GROUND + 0.34, GROUND + 0.34 + 0.3 + hash(seed, k, 2) * 0.5, "#3f6a2a");
        }
      }
    }
  });
}
