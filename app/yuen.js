// 向ヶ丘遊園駅の跨線橋と、北口・南口の駅舎。並びは駅の構内図、形と色は駅の中と外を歩く動画と写真、置く場所は航空写真から決め、寸法は推定。
// 座標は x = 線路からの横位置（南が正）、z = 駅の中心からの距離（小田原の側が正）、高さは足元の地面から。会社の標章は入れない。
import { STEEL, bar, flight, slope } from "./plaza.js?v=78";
import { mat, panel, write } from "./shukugawara.js?v=78";
import { board, cells, shopfront, ticketing } from "./kawasaki.js?v=78";
import { sleek } from "./scenery.js?v=78";
import { wickets } from "./wickets.js?v=78";
import { drinks } from "./drinks.js?v=78";
import { EXIT, GATES, box, descend, hung, lamps, notices, parapet, platformSign, wall } from "./ways.js?v=78";

const GROUND = -0.6, LOW = GROUND + 0.08; // 北口の床
const PLASTER = "#f3efe3", TIMBER = "#4a3427", CREAM = "#efe6cf", BROWN = "#a8937c", GREEN = "#8fae9c", CEILING = "#e9e4d6", BASE = "#8b8a84";
const LIFT = () => board([[null, "エレベーター", "Elevator"]], 1.7, 0.36, "#1d2b52", "#ffffff");

/** 焦げ茶の板に白い字の駅名。 */
const nameSign = () => panel(1040, 200, (g, w, h) => {
  g.fillStyle = "#35261c"; g.fillRect(0, 0, w, h);
  write(g, "向ヶ丘遊園駅", w / 2, 84, 'bold 112px "BIZ UDPGothic", "Yu Gothic", sans-serif', "#f6f2e6", "center", w - 60);
  write(g, "Mukōgaoka-yūen Station", w / 2, 166, '44px "BIZ UDPGothic", "Yu Gothic", sans-serif', "#e6dcc6", "center", w - 60);
});

/** 表と裏のある、平らな四角い板。点は [x, y, z] を順に並べる。 */
function sheet(b, points, tint, under = tint, thick = 0.12, kind = "plain") {
  const sub = (p, q) => p.map((v, i) => v - q[i]), e = sub(points[1], points[0]), f = sub(points[2], points[0]);
  let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
  const l = Math.hypot(...n) * (n[1] < 0 ? -1 : 1), p = n[1] < 0 ? points.toReversed() : points;
  n = n.map((v) => v / l);
  const q = p.map((v) => v.map((c, i) => c - n[i] * thick));
  b.face(kind, [p[0], p[1], p[2], p[0], p[2], p[3]], n, null, tint);
  b.face("plain", [q[0], q[2], q[1], q[0], q[3], q[2]], n.map((v) => -v), null, under);
  p.forEach((a, i) => {
    const c = p[(i + 1) % 4], d = sub(c, a), m = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]], k = Math.hypot(...m);
    b.face("plain", [a, q[i], q[(i + 1) % 4], a, q[(i + 1) % 4], c], m.map((v) => v / k), null, tint);
  });
}
/** 腰折れ屋根の断面。棟から横へ t、軒から上へ h。 */
const profile = (half, high) => [[-half, 0], [-half * 0.66, high * 0.68], [0, high], [half * 0.66, high * 0.68], [half, 0]];
/** 棟が x に沿う腰折れ屋根。表は out の側の妻で、焦げ茶の縁と、頂部の木組みと、アーチの窓が付く。 */
function gambrel(b, back, front, z, half, y, high, { arch = true, roof = GREEN } = {}) {
  const out = Math.sign(front - back), eave = 0.55, over = front + out * eave, ring = profile(half, high), wide = profile(half + 0.35, high + 0.22);
  for (let i = 0; i < 4; i++) {
    const [[t0, h0], [t1, h1]] = [wide[i], wide[i + 1]];
    sheet(b, [[back, y + h0, z + t0], [over, y + h0, z + t0], [over, y + h1, z + t1], [back, y + h1, z + t1]], roof, CEILING, 0.14, "ribs");
    const [[r0, s0], [r1, s1]] = [ring[i], ring[i + 1]]; // 妻の縁の、焦げ茶の板
    for (const x of [front + out * 0.06, over]) sheet(b, [[x - 0.07, y + s0 + 0.06, z + r0], [x + 0.07, y + s0 + 0.06, z + r0], [x + 0.07, y + s1 + 0.06, z + r1], [x - 0.07, y + s1 + 0.06, z + r1]], TIMBER, TIMBER, 0.24);
  }
  for (const [x, n] of [[front, out], [back, -out], [front - out * 0.12, -out], [back + out * 0.12, out]]) { // 妻の壁
    const p = ring.map(([t, h]) => [x, y + h, z + t]);
    for (const [i, j, k] of [[0, 1, 3], [0, 3, 4], [1, 2, 3]]) b.face("plain", n > 0 ? [p[j], p[k], p[i]] : [p[i], p[k], p[j]], [n, 0, 0], null, PLASTER);
  }
  const x = front + out * 0.05, put = (z0, z1, y0, y1, tint, d = 0.05, kind) => box(b, Math.min(x, x + out * d), Math.max(x, x + out * d), y + y0, y + y1, z0, z1, tint, kind);
  const collar = high * 0.7, w = half * 0.62; // 頂部の木組み
  put(z - w, z + w, collar, collar + 0.16, TIMBER, 0.1);
  put(z - 0.08, z + 0.08, collar, high - 0.1, TIMBER, 0.1);
  for (const s of [-1, 1]) b.tube([x + out * 0.05, y + collar + 0.1, z + s * w * 0.6], [x + out * 0.05, y + high * 0.9, z + s * 0.05], 0.06, TIMBER, 6);
  if (!arch) return;
  const r = 0.62, m = high * 0.3; // アーチの窓
  put(z - r, z + r, m - 0.75, m, "#53656d");
  for (let i = 0; i < 12; i++) {
    const [a, c] = [i, i + 1].map((k) => (k / 12) * Math.PI), at = (t, q, d) => [x + out * d, y + m + Math.sin(t) * q, z + Math.cos(t) * q], f = [[x + out * 0.05, y + m, z], at(a, r, 0.05), at(c, r, 0.05)];
    b.face("plain", out > 0 ? [f[0], f[2], f[1]] : f, [out, 0, 0], null, "#53656d");
    b.tube(at(a, r + 0.05, 0.05), at(c, r + 0.05, 0.05), 0.06, TIMBER, 6);
  }
  for (const [z0, z1, y0, y1] of [[z - r - 0.1, z - r, m - 0.8, m], [z + r, z + r + 0.1, m - 0.8, m], [z - r - 0.2, z + r + 0.2, m - 0.9, m - 0.78], [z - 0.03, z + 0.03, m - 0.78, m + r], [z - r, z + r, m - 0.03, m + 0.03]]) put(z0, z1, y0, y1, TIMBER, 0.1);
}
/** 改札の列と、その両脇の柵、上の案内板。line の out の側が改札の外。 */
function gates(b, sign, line, out, [g0, g1], y, ceil, lanes) {
  const m = (g0 + g1) / 2;
  wickets(b, { along: "x", from: line - out * 0.8, dir: -out, across: [g0, g1], y: y + 0.008, guide: m, lanes });
  hung(b, sign, [GATES(), EXIT()], 1.9, 0.4, line + out * 0.4, y + 2.75, m, [out, 0], ceil);
  mat(b, Math.min(line, line + out * 6), Math.max(line, line + out * 6), m - 0.15, m + 0.15, y + 0.02, "guideX", 0.3);
}
/** エレベーター。doors は [階の床, 扉の向き (z)] の並び。 */
function lift(b, sign, x, z, doors, y1, tint) {
  const W = 2.1, L = 2.2;
  b.box(x, GROUND, z, W, y1 - GROUND, L, tint);
  for (const [y, face] of doors) {
    const at = z + face * (L / 2);
    b.box(x, y, at + face * 0.01, 1.14, 2.2, 0.03, "#7f878b");
    for (const s of [-1, 1]) b.box(x + s * 0.225, y + 0.03, at + face * 0.025, 0.44, 2.08, 0.03, "#d5dadc", "brushed");
    b.box(x + 0.8, y + 0.95, at + face * 0.02, 0.16, 0.3, 0.04, "#33383b");
    sign(LIFT(), 1.7, 0.36, x, y + 2.42, at + face * 0.03, [0, face]);
  }
}
const BROWN_ROOF = "#4f3d31"; // 写真では、アーチ状の屋根は濃い茶色
const Z0 = 10, Z1 = 16, WEST = -28.6, EAST = 23.2; // 跨線橋の範囲
const LANE = 3.3;

/** 跨線橋の中心の z で、南北の駅舎を裏返すための和。構内図と写真では、北口が新宿の側、南口が小田原の側にある。 */
const MIRROR = Z0 + Z1;
const mark = (town) => Object.fromEntries(Object.entries(town.parts).map(([kind, part]) => [kind, part.position.length]));
/** mark の後に積んだ頂点を、z の向きに裏返す（法線と、三角形の向きも）。 */
function flip(town, marks) {
  for (const [kind, part] of Object.entries(town.parts)) {
    const from = marks[kind] ?? 0, count = part.position.length / 3;
    for (let i = from; i < part.position.length; i += 3) { part.position[i + 2] = MIRROR - part.position[i + 2]; part.normal[i + 2] = -part.normal[i + 2]; }
    for (let v = from / 3; v + 2 < count; v += 3) for (const [list, n] of [[part.position, 3], [part.normal, 3], [part.uv, 2], [part.color, 3]]) for (let k = 0; k < n; k++) { const p = (v + 1) * n + k, q = (v + 2) * n + k; [list[p], list[q]] = [list[q], list[p]]; }
  }
}

export function* yuen(town, sign0, plate, onRoad, bounds, { deck, heads }) {
  const sign = sign0, b = sleek(town), rooms = (town.rooms ??= []), outerRooms = rooms;
  /** 裏返す前の向きで書いた部分から、看板・人・部屋を置く。 */
  const flipped = {
    sign: (face, w, h, x, y, z, [nx, nz], ...rest) => sign0(face, w, h, x, y, MIRROR - z, [nx, -nz], ...rest),
    stand: (x, y, z, yaw) => (town.crowd ??= []).push([x, y, MIRROR - z, Math.PI - yaw]),
    rooms: (list) => list.map(([x0, x1, z0, z1, y0, y1]) => [x0, x1, MIRROR - z1, MIRROR - z0, y0, y1]),
  };
  const rail = deck(13) - 1.1, SLAB = rail + 6.35, FLOOR = rail + 6.75, CEIL = FLOOR + 2.75, TOP = CEIL + 0.3, glass = [FLOOR + 1.05, FLOOR + 2.3], high = FLOOR + 2.5;
  const stand = (x, y, z, yaw) => (town.crowd ??= []).push([x, y, z, yaw]);
  const put = (face, w, h, x, y, z, facing) => sign(face, w, h, x, y, z, { "x+": [1, 0], "x-": [-1, 0], "z+": [0, 1], "z-": [0, -1] }[facing]);

  // ---------- 跨線橋 ----------
  rooms.push([WEST, EAST, Z0, Z1, FLOOR - 0.1, CEIL + 0.1], [15.5, EAST, Z1, MIRROR - 3, FLOOR - 0.1, CEIL + 0.1]);
  const north = -20.5 - LANE / 2, south = 15.7 + LANE / 2; // 地上へ下りる階段の中心
  const HEAD = 3, FS = GROUND + 0.5; // 南口の階段の上端と、南口の床。駅前より3段ほど高い
  const joined = heads.map((s) => ({ ...s, face: s.dir > 0 ? Z0 : Z1 })), across = [WEST, EAST];
  box(b, WEST, EAST, SLAB, FLOOR, Z0, Z1, "#7d6a59");
  mat(b, WEST, EAST, Z0, Z1, FLOOR + 0.008, "pavers", 2.4);
  box(b, WEST, EAST, CEIL, CEIL + 0.08, Z0, Z1, CEILING);
  box(b, WEST - 0.35, EAST + 0.35, TOP, TOP + 0.16, Z0 - 0.35, Z1 + 0.35, GREEN);
  { // 南の端から小田原の側へ張り出す廊下。新宿の側へ書いて、あとで裏返す
    const marks = mark(town);
    box(b, south - LANE / 2 - 0.1, EAST, SLAB, FLOOR, HEAD, Z0, "#7d6a59");
    mat(b, south - LANE / 2 - 0.1, EAST, HEAD, Z0, FLOOR + 0.008, "pavers", 2.4);
    box(b, south - LANE / 2 - 0.1, EAST, CEIL, CEIL + 0.08, HEAD, Z0, CEILING);
    lamps(b, south - 1, EAST - 0.4, HEAD + 0.5, Z0, CEIL);
    wall(b, "z", EAST - 0.08, HEAD, Z0, SLAB, TOP, BROWN, { glass });
    wall(b, "z", south - LANE / 2 - 0.02, HEAD, Z0, SLAB, TOP, BROWN, { glass });
    flip(town, marks);
  }
  lamps(b, WEST + 0.4, EAST - 0.4, Z0 + 0.6, Z1 - 0.6, CEIL);
  const mouth = (face) => joined.filter((s) => s.face === face).map((s) => [s.x - s.half - 0.04, s.x + s.half + 0.04]);
  wall(b, "x", Z0 + 0.08, WEST, EAST, SLAB, TOP, BROWN, { holes: [...mouth(Z0), [north - LANE / 2 + 0.1, north + LANE / 2 - 0.1]], high, glass });
  wall(b, "x", Z1 - 0.08, WEST, EAST, SLAB, TOP, BROWN, { holes: [...mouth(Z1), [south - LANE / 2 + 0.05, EAST - 0.1]], high, glass });
  wall(b, "z", WEST + 0.08, Z0, Z1, SLAB, TOP, BROWN, { glass });
  wall(b, "z", EAST - 0.08, Z0, Z1, SLAB, TOP, BROWN, { glass });
  for (const z of [Z0 + 0.2, Z1 - 0.2]) for (const [p, q] of [[WEST + 5, WEST + 7], [-2.5, 0.2], [EAST - 4, EAST - 1.4]]) box(b, p, q, FLOOR + 0.84, FLOOR + 0.89, z - 0.025, z + 0.025, STEEL);
  for (const s of joined) { // ホームへの階段との間の踊り場
    const [p, q] = s.dir > 0 ? [s.z, s.face] : [s.face, s.z], n = s.dir, z = s.face + n * 0.22;
    box(b, s.x - s.half - 0.1, s.x + s.half + 0.1, SLAB, FLOOR, p, q, "#7d6a59");
    box(b, s.x - s.half - 0.2, s.x + s.half + 0.2, high, high + 0.13, p, q, GREEN);
    for (const k of [-1, 1]) wall(b, "z", s.x + k * (s.half + 0.07), p, q, FLOOR, high, BROWN, { glass, thick: 0.1 });
    sign(platformSign(s.number, "down"), 1.9, 0.4, s.x, high + 0.02, z, [0, n]);
    mat(b, s.x - s.half, s.x + s.half, Math.min(z, z + n * 0.3), Math.max(z, z + n * 0.3), FLOOR + 0.02, "tactile", 0.3);
    mat(b, s.x - 0.15, s.x + 0.15, Math.min(z + n * 0.3, 13), Math.max(z + n * 0.3, 13), FLOOR + 0.018, "guideZ", 0.3);
  }
  mat(b, north, south, 12.85, 13.15, FLOOR + 0.017, "guideX", 0.3);
  hung(b, sign, [board([["left", "北口", "North Exit"]], 1.9, 0.4), board([["right", "南口", "South Exit"]], 1.9, 0.4)], 1.9, 0.4, -4.2, FLOOR + 2.42, 13, [1, 0], CEIL);
  hung(b, sign, [EXIT("up", "南口"), EXIT("up", "北口")], 1.9, 0.4, 13.6, FLOOR + 2.42, 13, [-1, 0], CEIL);
  hung(b, sign, [EXIT("up", "南口"), EXIT("up", "北口")], 1.9, 0.4, -17.6, FLOOR + 2.42, 13, [-1, 0], CEIL);
  for (const x of [-19.95, 15.55, 22.6]) for (const z of [Z0 + 0.4, Z1 - 0.4]) box(b, x - 0.25, x + 0.25, GROUND, SLAB, z - 0.25, z + 0.25, BROWN); // 橋の脚
  for (const [x, z, y] of [[-5, 12.4, 1.6], [4.6, 13.7, -1.5], [19.5, 6.5, 0.2]]) stand(x, FLOOR, z, y);
  yield;

  // ---------- 北口 ----------
  {
    const marks = mark(town), later = [], { sign, stand } = flipped, rooms = [], put = (face, w, h, x, y, z, facing) => sign(face, w, h, x, y, z, { "x+": [1, 0], "x-": [-1, 0], "z+": [0, 1], "z-": [0, -1] }[facing]);
    const [x0, x1] = [north - LANE / 2, north + LANE / 2], foot = descend(b, north, Z1, 1, LANE - 0.36, FLOOR, LOW), BACK = -20.4, LINE = -27.4, FRONT = -33.4, A = 29, C = 42, H = GROUND + 3.3;
    rooms.push([x0, x1, Z1, A, LOW - 0.1, CEIL + 0.1], [WEST, x0, 14, A, LOW - 0.1, LOW + 2.8], [FRONT, BACK, A, C, LOW - 0.1, H + 0.1]);
    box(b, FRONT - 7.4, BACK, GROUND - 0.1, LOW, Z0, 52, "#a9a7a0"); // 駅の中と駅前の床
    mat(b, FRONT, BACK, Z1 - 1.6, C, LOW + 0.008, "pavers", 2.4);
    // 階段の棟
    mat(b, x0 + 0.2, x1 - 0.2, Z1 - 0.32, Z1 - 0.02, FLOOR + 0.02, "tactile", 0.3);
    mat(b, x0 + 0.2, x1 - 0.2, foot + 0.1, foot + 0.4, LOW + 0.02, "tactile", 0.3);
    for (const x of [x0 + 0.05, x1 - 0.05]) { wall(b, "z", x, Z1, A, GROUND, FLOOR - 0.4, PLASTER, { thick: 0.1 }); wall(b, "z", x, Z1, A, FLOOR - 0.4, TOP, BROWN, { glass: [FLOOR - 0.2, FLOOR + 1.9], thick: 0.1 }); }
    box(b, x0 - 0.2, x1 + 0.2, TOP, TOP + 0.16, Z1, A + 0.2, GREEN);
    box(b, x0, x1, CEIL, CEIL + 0.08, Z1, A, CEILING);
    box(b, x0, x1, H - 0.05, TOP, A - 0.1, A + 0.1, BROWN);
    for (let i = 1; i < 6; i++) { const z = Z1 + ((foot - Z1) * i) / 6; b.box(x0 + 0.2, FLOOR - ((FLOOR - LOW) * i) / 6 + 2.4, z, 0.08, 0.12, 1.3, "#ffffff", "tube"); }
    // エレベーター2基と、線路に沿う通路
    for (const x of [-25.15, -27.3]) lift(b, sign, x, 12.9, [[LOW, 1], [FLOOR, 1]], TOP + 1.1, "#dfe3dd");
    wall(b, "z", WEST + 0.08, 11.8, A, GROUND, LOW + 2.7, PLASTER, { glass: [LOW + 1, LOW + 2.2] });
    wall(b, "x", 11.9, WEST, -24, GROUND, SLAB, PLASTER, {});
    box(b, WEST - 0.2, x0, LOW + 2.7, LOW + 2.85, Z1 + 0.02, A, GREEN);
    box(b, WEST, x0, LOW + 2.62, LOW + 2.7, 14, A, CEILING);
    lamps(b, WEST + 0.4, x0 - 0.2, 14.3, A, LOW + 2.62);
    notices(b, x0 - 0.01, -1, LOW - 0.1, 18, 27);
    // 駅舎。白い漆喰の腰折れ屋根を通りに向ける
    const G = [31, 37.2], ceil = H - 0.1, OPEN = [30.2, 41.2];
    for (const [z, holes] of [[A, [[WEST + 0.1, x1 - 0.1]]], [C, []]]) wall(b, "x", z, FRONT, BACK, GROUND, H, PLASTER, { holes, high: LOW + 2.62 });
    wall(b, "z", BACK - 0.08, A, C, GROUND, H, PLASTER);
    box(b, BACK - 0.2, BACK - 0.16, LOW, LOW + 0.9, A, C, TIMBER);
    wall(b, "z", LINE + 0.1, G[1], C, LOW, H, PLASTER); // 改札の脇の事務室
    box(b, LINE - 0.05, LINE, LOW + 1, LOW + 2.1, G[1] + 0.9, C - 1, "#86a4ae");
    box(b, LINE - 0.1, LINE, LOW, LOW + 0.9, G[1], C, TIMBER);
    wall(b, "z", LINE + 0.1, A, G[0], LOW, H, PLASTER);
    wall(b, "z", FRONT + 0.1, A, C, LOW, H, PLASTER, { holes: [OPEN], high: LOW + 2.6 });
    box(b, FRONT, BACK, ceil, H, A, C, TIMBER);
    for (let x = FRONT + 0.7; x < BACK; x += 0.9) box(b, x - 0.05, x + 0.05, ceil - 0.1, ceil, A + 0.1, C - 0.1, "#38271d"); // 天井の桟
    for (const z of [33.2, 38]) for (let x = FRONT + 0.9; x < LINE; x += 1.9) { b.box(x + 0.9, ceil - 0.2, z, 1.85, 0.1, 0.24, "#dfe2e1"); b.box(x + 0.9, ceil - 0.23, z, 1.75, 0.03, 0.16, "#ffffff", "tube"); }
    lamps(b, LINE + 0.4, BACK - 0.4, A + 0.4, C - 0.4, ceil - 0.1);
    later.push(() => gates(b, sign0, LINE, -1, [MIRROR - G[1], MIRROR - G[0]], LOW, ceil, 6)); // 文字や表示のある機械は、裏返さずに置く
    mat(b, LINE + 1.5, north, 33.95, 34.25, LOW + 0.018, "guideX", 0.3);
    mat(b, north - 0.15, north + 0.15, foot + 0.4, 34.1, LOW + 0.019, "guideZ", 0.3);
    box(b, FRONT + 0.6, LINE - 0.5, GROUND, H, A, A + 0.28, PLASTER); // 券売機の並ぶ左の壁
    later.push(() => ticketing(b, (FRONT + LINE) / 2 - 0.2, MIRROR - (A + 0.3), -1, 4, LOW));
    sign(board([[null, "きっぱうりば", "Tickets"]], 1.9, 0.34, "#1d2b52", "#ffffff"), 1.9, 0.34, (FRONT + LINE) / 2 - 0.2, LOW + 2.45, A + 0.32, [0, 1]);
    for (const [x, z] of [[FRONT + 0.2, OPEN[0]], [FRONT + 0.2, 34.1], [FRONT + 0.2, 37.6], [FRONT + 0.2, OPEN[1]]]) box(b, x - 0.15, x + 0.15, LOW, H, z - 0.15, z + 0.15, TIMBER);
    gambrel(b, BACK + 0.2, FRONT, 35.5, 6.7, H, 5.2, { roof: BROWN_ROOF });
    // 横に長いひさしと、その上の小さな投光器
    const far = FRONT - 2.1, eave = LOW + 2.62;
    slope(b, [FRONT, 38.3], [far, 38.3], 21.4, [eave + 0.32, eave + 0.55], [eave + 0.04, eave + 0.24], TIMBER);
    box(b, far - 0.08, far + 0.08, eave, eave + 0.34, 27.6, 49, TIMBER);
    for (const z of [27.9, 31.2, 34.5, 37.8, 41.1, 45, 48.7]) { box(b, far + 0.02, far + 0.26, GROUND, eave + 0.05, z - 0.12, z + 0.12, TIMBER); b.tube([far + 0.14, eave - 0.55, z], [far + 0.9, eave + 0.1, z], 0.05, TIMBER, 6); }
    for (const z of [31, 34, 37, 40]) { b.box(far + 0.25, eave + 0.34, z, 0.12, 0.2, 0.12, "#2c2a28"); b.box(far + 0.36, eave + 0.52, z, 0.2, 0.16, 0.28, "#3c3a37"); }
    sign(nameSign(), 5.2, 1, FRONT - 0.62, H + 1.05, 35.5, [-1, 0]);
    box(b, FRONT - 0.58, FRONT, H + 0.5, H + 1.6, 32.85, 38.15, TIMBER);
    // 右に続く低い棟。店と、駅前の自動販売機
    box(b, FRONT + 0.9, BACK, GROUND, GROUND + 3.3, C + 0.08, 51.6, PLASTER);
    for (const [p, q, h0, h1] of [[FRONT - 0.2, -27, GROUND + 3.3, GROUND + 4.9], [BACK + 0.2, -27, GROUND + 3.3, GROUND + 4.9]]) sheet(b, [[p, h0, C - 0.4], [p, h0, 52], [q, h1, 52], [q, h1, C - 0.4]], "#6d5a4a", TIMBER);
    for (const [z, n] of [[51.6, 1]]) { const f = [[FRONT, GROUND + 3.3, z], [BACK, GROUND + 3.3, z], [-27, GROUND + 4.8, z]]; b.face("plain", n > 0 ? f : f.toReversed(), [0, 0, n], null, PLASTER); }
    shopfront(b, "z", FRONT + 0.05, -1, C + 0.6, 49, { y: LOW, high: 2.5, tint: TIMBER });
    for (const k of [0, 1.15]) drinks(b, put, FRONT + 0.5, LOW, 50 + k * 0.95, "x-", k ? "blue" : "red");
    mat(b, FRONT - 7.4, LINE - 6, 33.95, 34.25, LOW + 0.02, "guideX", 0.3);
    for (const [x, z, y] of [[-31, 31, 3], [-29.6, 39.4, -1.2], [-24, 33, -1.6], [-36.8, 37, 0.6]]) stand(x, LOW, z, y);
    flip(town, marks);
    outerRooms.push(...flipped.rooms(rooms));
    later.forEach((run) => run());
  }
  yield;

  // ---------- 南口 ----------
  {
    const marks = mark(town), later = [], { sign, stand } = flipped, rooms = [], put = (face, w, h, x, y, z, facing) => sign(face, w, h, x, y, z, { "x+": [1, 0], "x-": [-1, 0], "z+": [0, 1], "z-": [0, -1] }[facing]);
    const [x0, x1] = [south - LANE / 2, south + LANE / 2], foot = descend(b, south, HEAD, -1, LANE - 0.36, FLOOR, FS), LINE = 21.6, FRONT = 28.6, A = -21.5, C = 7.6, H = FS + 3.05;
    const HALL = [-19.4, -7.2], G = [-16.6, -10.4], MID = (HALL[0] + HALL[1]) / 2;
    rooms.push([x0, x1, foot - 0.4, HEAD, FS - 0.1, CEIL + 0.1], [x0, EAST, HALL[0], HEAD - 2.1, FS - 0.1, H + 0.1], [LINE, FRONT, HALL[0], HALL[1], FS - 0.1, H + 4.6]);
    box(b, x0, FRONT + 0.2, GROUND - 0.1, FS, A, Z0 - 0.4, "#a9a7a0");
    mat(b, x0, FRONT + 0.2, A, Z0 - 0.4, FS + 0.008, "pavers", 2.4);
    // 階段の棟
    mat(b, x0 + 0.2, x1 - 0.2, HEAD + 0.02, HEAD + 0.32, FLOOR + 0.02, "tactile", 0.3);
    mat(b, x0 + 0.2, x1 - 0.2, foot - 0.4, foot - 0.1, FS + 0.02, "tactile", 0.3);
    parapet(b, [x1, HEAD], [EAST - 2.4, HEAD], FLOOR, 1.1, BROWN);
    const END = foot - 0.3;
    wall(b, "z", x0 + 0.06, A, HEAD, GROUND, FS + 3, PLASTER, { thick: 0.12 });
    wall(b, "z", x0 + 0.06, END, HEAD, FS + 3, TOP, BROWN, { glass: [FLOOR - 0.2, FLOOR + 1.9], thick: 0.12 });
    wall(b, "z", x1, foot + 2.4, HEAD, FS, FS + 3, PLASTER, { thick: 0.1 }); // 下り口の側は、広間へ歩き出せるよう開ける
    wall(b, "z", x1, END, HEAD, FS + 3, TOP, BROWN, { glass: [FLOOR - 0.2, FLOOR + 1.9], thick: 0.1 });
    box(b, x0, x1, FS + 2.7, TOP, END - 0.1, END + 0.1, BROWN);
    box(b, x0 - 0.2, x1 + 0.2, TOP, TOP + 0.16, END - 0.3, HEAD, GREEN);
    box(b, x0, x1, CEIL, CEIL + 0.08, END, HEAD, CEILING);
    box(b, x0 - 0.3, EAST + 0.3, TOP, TOP + 0.16, HEAD - 0.3, Z0, GREEN);
    wall(b, "x", HEAD + 0.06, x1, EAST - 2.3, SLAB, TOP, BROWN, { glass });
    for (let i = 1; i < 6; i++) { const z = HEAD + ((foot - HEAD) * i) / 6; b.box(x0 + 0.2, FLOOR - ((FLOOR - FS) * i) / 6 + 2.4, z, 0.08, 0.12, 1.3, "#ffffff", "tube"); }
    // 白と緑のエレベーター塔。上は廊下、下は改札の中へ開く
    lift(b, sign, EAST - 1.2, HEAD - 1.05, [[FLOOR, 1], [FS, -1]], TOP + 1.6, "#eef0ea");
    for (const x of [EAST - 2.27, EAST - 0.13]) box(b, x - 0.02, x + 0.02, FS + 3.2, TOP + 1.6, HEAD - 1.75, HEAD - 0.5, "#8fb5a2");
    box(b, EAST - 2.4, EAST, TOP + 1.6, TOP + 1.8, HEAD - 2.3, HEAD + 0.15, "#5f9a83");
    // 改札の中。階段の下り口と、エレベーターへの通路
    wall(b, "x", HEAD - 2.1, x1, EAST - 2.25, FS, H, PLASTER);
    wall(b, "z", EAST, HALL[1], HEAD - 2.1, FS, H, PLASTER, { thick: 0.12 });
    lamps(b, x1 + 0.2, LINE - 0.4, HALL[1], HEAD - 2.3, H - 0.1);
    lamps(b, x0 + 0.4, LINE - 0.2, HALL[0], END, H - 0.1);
    // 広間。クリーム色の壁と、吹き抜けの黒い木組み
    for (const [z, from] of [[HALL[0], x0], [HALL[1], EAST]]) { wall(b, "x", z, from, FRONT, FS, H, CREAM); box(b, from, FRONT, FS, FS + 0.95, z - 0.1, z + 0.1, "#b79f7d"); }
    box(b, LINE - 0.08, LINE + 0.08, FS + 2.95, H + 0.6, HALL[0], HALL[1], PLASTER); // 改札の上の垂れ壁
    for (const [p, q] of [[HALL[0], G[0]], [G[1], HALL[1]]]) { wall(b, "z", LINE, p, q, FS, H, PLASTER); box(b, LINE + 0.08, LINE + 0.12, FS + 1, FS + 2.1, p + 0.5, q - 0.5, "#86a4ae"); }
    box(b, x1, LINE, H - 0.1, H, A, HEAD - 2.1, CEILING);
    box(b, x0, x1, H - 0.1, H, A, END, CEILING); // 階段の棟の上は、下り口の先だけ。階段が天井を突き抜けないように
    box(b, LINE, EAST, H - 0.1, H, HALL[1], HEAD - 2.1, CEILING);
    later.push(() => gates(b, sign0, LINE, 1, [MIRROR - G[1], MIRROR - G[0]], FS, H + 0.6, 6));
    mat(b, south, LINE - 1.4, -13.65, -13.35, FS + 0.018, "guideX", 0.3);
    later.push(() => ticketing(b, (LINE + FRONT) / 2 + 0.3, MIRROR - (HALL[0] + 0.12), -1, 4, FS));
    sign(board([[null, "きっぱうりば", "Tickets"]], 1.9, 0.34, "#1d2b52", "#ffffff"), 1.9, 0.34, (LINE + FRONT) / 2 + 0.3, FS + 2.45, HALL[0] + 0.14, [0, 1]);
    for (const k of [0, 1.15]) drinks(b, put, FRONT - 1.4 - k, FS, HALL[1] - 0.5, "z-", k ? "blue" : "red");
    const half = (HALL[1] - HALL[0]) / 2 + 0.5, RISE = 4.4;
    gambrel(b, x1 + 0.1, FRONT, MID, half, H, RISE, { arch: false, roof: BROWN_ROOF }); // 階段の棟（x0〜x1）には屋根をかけない。階段が突き抜ける
    box(b, x0 - 0.1, x1 + 0.1, H, H + 0.16, HALL[0] - 0.2, END, BROWN_ROOF); // 階段の下り口の先の、低い屋根
    box(b, x1, EAST + 0.1, H, H + 0.16, HALL[1] - 0.1, HEAD - 2.0, BROWN_ROOF); // 改札の中の通路の屋根
    for (let x = LINE + 1.2; x < FRONT - 0.5; x += 2) { // 小屋組
      const ring = profile(half - 0.25, RISE - 0.2), at = ([t, h]) => [x, H + h, MID + t];
      box(b, x - 0.1, x + 0.1, H - 0.05, H + 0.2, HALL[0], HALL[1], "#2a211c");
      box(b, x - 0.08, x + 0.08, H + 0.2, H + RISE - 0.3, MID - 0.1, MID + 0.1, "#2a211c");
      for (let i = 0; i < 4; i++) b.tube(at(ring[i]), at(ring[i + 1]), 0.1, "#2a211c", 6);
      for (const s of [-1, 1]) { b.tube([x, H + 0.3, MID + s * 0.1], at(ring[s < 0 ? 1 : 3]), 0.08, "#2a211c", 6); b.box(x, H - 0.2, MID + s * 2.6, 0.5, 0.09, 0.5, "#fff6e2", "glow"); b.box(x, H - 0.12, MID + s * 2.6, 0.03, 0.1, 0.03, "#2a211c"); }
    }
    // 正面。濃い焦げ茶の太い柱と、低く横に長い屋根
    const OPEN = [HALL[0] + 0.5, HALL[1] - 0.5], far = FRONT + 2.6, eave = GROUND + 3.15;
    wall(b, "z", FRONT - 0.08, HALL[0], HALL[1], FS, H, PLASTER, { holes: [OPEN], high: FS + 2.75 });
    for (const s of [-1, 1]) { // ひさしの上の窓
      const z = MID + s * 1.7;
      box(b, FRONT, FRONT + 0.07, H + 0.95, H + 2.25, z - 0.75, z + 0.75, TIMBER);
      for (const k of [-0.34, 0.34]) box(b, FRONT + 0.05, FRONT + 0.1, H + 1.05, H + 2.15, z + k - 0.29, z + k + 0.29, "#5d727b");
    }
    sign(nameSign(), 5.2, 1, far + 0.03, eave + 0.95, MID, [1, 0]);
    box(b, far - 0.1, far + 0.02, eave + 0.4, eave + 1.5, MID - 2.68, MID + 2.68, TIMBER);
    slope(b, [FRONT, (A + C) / 2], [far, (A + C) / 2], C - A + 0.8, [eave + 0.45, eave + 0.65], [eave + 0.05, eave + 0.25], GREEN);
    box(b, far - 0.08, far + 0.1, eave, eave + 0.34, A - 0.4, C + 0.4, TIMBER);
    for (const z of [-21.2, -17.2, -13.3, -9.4, -5.4, -1.4, 2.8, 7.2].map((v) => v)) box(b, far - 0.5, far - 0.1, GROUND, eave + 0.06, z - 0.2, z + 0.2, TIMBER);
    // 両脇の低い棟。左は事務室、右は店と銀行の ATM
    box(b, x0, FRONT, GROUND, H, A, HALL[0] - 0.08, PLASTER);
    box(b, EAST + 0.06, FRONT - 0.95, GROUND, H, HALL[1] + 0.08, C, PLASTER);
    for (const [p, q] of [[HALL[1] + 0.08, -4.4], [C - 0.6, C]]) box(b, FRONT - 0.95, FRONT, GROUND, H, p, q, PLASTER);
    box(b, FRONT - 0.95, FRONT, FS + 2.86, H, -4.4, C - 0.6, PLASTER);
    shopfront(b, "z", FRONT, 1, -4.2, C - 0.8, { y: FS, high: 2.5, tint: "#e8e3d6", look: 0 });
    box(b, FRONT, FRONT + 0.06, FS + 0.2, FS + 2.2, HALL[1] + 0.5, -4.8, "#e5e9ea");
    sign(board([[null, "ATM", ""]], 1.4, 0.4, "#20386f", "#ffffff"), 1.4, 0.4, FRONT + 0.08, FS + 2.45, -5.7, [1, 0]);
    for (const [z0, z1] of [[A, HALL[0]], [HALL[1], C]]) {
      const back = z0 === A ? x0 : EAST;
      sheet(b, [[back, H + 1.1, z0 - 0.3], [back, H + 1.1, z1 + 0.3], [FRONT + 0.1, H + 0.15, z1 + 0.3], [FRONT + 0.1, H + 0.15, z0 - 0.3]], GREEN, TIMBER);
      for (const z of [z0 + 0.02, z1 - 0.02]) b.face("plain", (z < (z0 + z1) / 2 ? [[back, H, z], [back, H + 1, z], [FRONT, H + 0.1, z]] : [[back, H, z], [FRONT, H + 0.1, z], [back, H + 1, z]]), [0, 0, z < (z0 + z1) / 2 ? -1 : 1], null, PLASTER);
      box(b, back, back + 0.1, H, H + 1, z0, z1, PLASTER);
    }
    // 駅前へは3段ほど下りる。端にスロープ
    for (let i = 1; i < 3; i++) box(b, FRONT + 0.2, FRONT + 0.2 + i * 0.36, GROUND - 0.1, FS - (i * (FS - GROUND)) / 3, HALL[0], HALL[1], "#b9bab5");
    slope(b, [FRONT + 1.2, HALL[1]], [FRONT + 1.2, HALL[1] + 7], 2, [GROUND - 0.1, FS], [GROUND - 0.1, GROUND + 0.02], "#b5b4ae");
    box(b, FRONT + 0.2, FRONT + 2.2, GROUND - 0.1, FS, HALL[1] - 1.8, HALL[1], "#b5b4ae");
    slope(b, [FRONT + 2.2, HALL[1]], [FRONT + 2.2, HALL[1] + 7], 0.05, [FS + 0.85, FS + 0.9], [GROUND + 0.87, GROUND + 0.92], STEEL);
    for (const t of [0, 0.33, 0.66, 1]) box(b, FRONT + 2.17, FRONT + 2.23, GROUND, GROUND + 0.02 + (FS - GROUND) * (1 - t) + 0.86, HALL[1] + 7 * t - 0.03, HALL[1] + 7 * t + 0.03, STEEL);
    mat(b, LINE + 6, FRONT + 0.2, -13.65, -13.35, FS + 0.02, "guideX", 0.3);
    for (const [x, z, y] of [[24.6, -17.4, 3], [26.4, -10, -1.4], [18.4, -13, 1.5]]) stand(x, FS, z, y);
    flip(town, marks);
    outerRooms.push(...flipped.rooms(rooms));
    later.forEach((run) => run());
  }
}
