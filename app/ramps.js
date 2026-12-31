// 踏切へ上がる坂と、レール脇の溝。車と歩く人が走る路面の高さも、ここで決める。
import * as THREE from "three";
import { Builder, MATERIALS } from "./scenery.js?v=90";
import { crossingShade } from "./shade.js?v=90";
import { JR } from "./stock.js?v=90";

MATERIALS.groove = crossingShade;

const GROUND = -0.6, TOP = -0.02; // 地面と、踏切の路面の、レール面からの高さ (m)
const SLOPE = 0.09, SHORT = 4, LONG = 14; // 坂の急さと、長さの範囲 (m)
const LAP = 0.5; // 坂の上の端を、踏切の路面の下へ入れる長さ (m)
const PANEL = { wide: 2, long: 1.2 }; // 溝の絵1枚分の、線路を横切る長さと、線路に沿う長さ (m)。scripts/bake_vehicles.py とそろえる
const ease = (t) => (t * t * (3 - 2 * t) + t) / 2;

export class Ramps {
  /** lists は、路線ごとの { route, lines, list }。list は crossings.js の踏切。 */
  constructor(world, lists, terrain) {
    this.terrain = terrain;
    this.list = lists.flatMap(({ route, lines, list }) => list.map((c) => this.#shape(route, lines, c)));
    for (const ramp of this.list) {
      const group = this.#mesh(ramp);
      group.position.set(ramp.c.x, 0, ramp.c.z);
      world.add(group);
      ramp.group = group;
    }
  }

  #shape(route, lines, c) {
    const sin = Math.sin(c.angle), cos = Math.cos(c.angle), { spans: [left, right], half, middle } = c;
    /** 線路から横へ d の所の、道の両端の位置（線路に沿う向き）。 */
    const sides = (d) => { const t = (d - (middle - half)) / (2 * half); return [0, 1].map((k) => right[k] + (left[k] - right[k]) * t); };
    const high = (a) => route.at(c.s + a).h + TOP, put = (d, a) => [c.x + cos * d + sin * a, c.z - sin * d + cos * a];
    // 踏切の路面の端 (scenery.js の pave)
    const ends = [Math.max(lines.at(lines.left, c.s) + 3.9, middle + half + 0.4), Math.min(lines.at(lines.right, c.s) - 3.9, middle - half - 0.4)];
    const runs = ends.map((d, k) => {
      const way = k ? -1 : 1, rise = Math.max(...[0, 4, 8].map((e) => { const [a, b] = sides(d + way * e), m = (a + b) / 2; return high(m) - this.terrain.at(...put(d + way * e, m)) - GROUND; }));
      return THREE.MathUtils.clamp(rise / SLOPE, SHORT, LONG);
    });
    const tracks = [() => 0, (s) => lines.downAt(s), ...lines.sidings.filter((e) => !e.low).map((e) => (s) => lines.extraAt(e, s))];
    return { c, route, gauge: lines.stock.gauge, tracks, sin, cos, sides, high, put, ends, runs, far: Math.hypot(Math.max(...ends.map((d, k) => Math.abs(d) + runs[k])), Math.max(...left.map(Math.abs), ...right.map(Math.abs)) + LONG) };
  }

  /** (x, z) が踏切か、その坂の上なら、路面の高さ。ほかは null。 */
  at(x, z) {
    let best = null;
    for (const ramp of this.list) {
      const { c, sin, cos, far } = ramp, dx = x - c.x, dz = z - c.z;
      if (Math.abs(dx) > far || Math.abs(dz) > far) continue;
      const d = dx * cos - dz * sin, a = dx * sin + dz * cos, [from, to] = ramp.sides(d);
      if (a < from || a > to) continue;
      const y = this.#height(ramp, d, a, x, z);
      if (y !== null && (best === null || y > best)) best = y;
    }
    return best;
  }
  #height({ ends, runs, high }, d, a, x, z) {
    const k = d > 0 ? 0 : 1, over = k ? ends[1] - d : d - ends[0], top = high(a);
    if (over <= 0) return top;
    if (over >= runs[k]) return null;
    return top + (this.terrain.at(x, z) + GROUND - top) * ease(over / runs[k]);
  }

  #mesh(ramp) {
    const { c, route, gauge, tracks, sides, put, ends, runs, high } = ramp, b = new Builder(), TINT = "#46494c";
    const quad = (kind, p, q, r, s, n, uv) => b.face(kind, [p, q, r, p, r, s], n, uv && [uv[0], uv[1], uv[2], uv[0], uv[2], uv[3]], kind === "groove" ? "#ffffff" : TINT);
    ends.forEach((end, k) => {
      const way = k ? -1 : 1, rows = Math.ceil((runs[k] + LAP) / 0.75), across = Math.max(2, Math.ceil((sides(end)[1] - sides(end)[0]) / 1.5));
      const grid = Array.from({ length: rows + 1 }, (_, i) => {
        const over = Math.min(runs[k] - 1e-4, -LAP + ((runs[k] + LAP) * i) / rows), d = end + way * over, [from, to] = sides(d);
        return Array.from({ length: across + 1 }, (_, j) => {
          const a = from + ((to - from) * j) / across, [x, z] = put(d, a), y = this.#height(ramp, d, a, x, z), sink = over <= 0 ? 0.01 : i === rows ? 0.03 : 0;
          return [x - c.x, y - sink, z - c.z, Math.min(y, this.terrain.at(x, z) + GROUND) - 0.1];
        });
      });
      for (let i = 0; i < rows; i++) for (let j = 0; j < across; j++) {
        const [p, q, r, s] = [grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]].map((v) => v.slice(0, 3)), u = new THREE.Vector3(r[0] - p[0], r[1] - p[1], r[2] - p[2]), v = new THREE.Vector3(q[0] - s[0], q[1] - s[1], q[2] - s[2]), n = u.cross(v);
        if (n.y < 0) n.negate();
        const up = n.normalize().toArray(), cw = (q[0] - p[0]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[0] - p[0]) > 0;
        cw ? quad("plain", p, s, r, q, up) : quad("plain", p, q, r, s, up);
      }
      // 坂の横の面。両側から見えるように、表と裏を張る
      for (const j of [0, across]) for (let i = 0; i < rows; i++) {
        const p = grid[i][j], q = grid[i + 1][j], out = j ? 1 : -1, n = [ramp.sin * out, 0, ramp.cos * out], low = (v) => [v[0], v[3], v[2]], top = (v) => v.slice(0, 3);
        for (const f of [[low(p), low(q), top(q), top(p)], [low(p), top(p), top(q), low(q)]]) quad("plain", ...f, n);
      }
    });
    // レールの脇の溝と、敷板の継ぎ目の陰
    for (const track of tracks) {
      const first = track(c.s);
      if (first === null || first === undefined) continue;
      let [from, to] = sides(first);
      const steps = Math.max(1, Math.round((to - from) / PANEL.long)), at = (a, side) => { const s = c.s + a, d = (track(s) ?? first) + side, q = route.at(s), turn = route.angle(s); return [q.x + Math.cos(turn) * d - c.x, q.h + TOP + 0.004, q.z - Math.sin(turn) * d - c.z]; };
      for (let i = 0; i < steps; i++) {
        const [a, e] = [i, i + 1].map((n) => from + ((to - from) * n) / steps), w = (PANEL.wide / 2) * (gauge / JR.gauge); // 軌間に合わせて、溝をレールの脇へ寄せる
        quad("groove", at(a, w), at(a, -w), at(e, -w), at(e, w), [0, 1, 0], [[0, 0], [0.5, 0], [0.5, 1], [0, 1]]);
      }
    }
    return b.build();
  }

  /** 遠くの踏切は描かない。 */
  update() { for (const { c, group } of this.list) group.visible = c.group.visible; }
}
