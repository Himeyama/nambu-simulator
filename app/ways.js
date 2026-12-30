// 改札の中から道まで、歩いて出られる駅の造り。橋上駅舎（overHall）と、高架下の改札（lowHall）。並びと寸法は推定。
// 座標は x = 線路からの横位置（左が正）、z = 駅の中心からの距離。高さは、橋上駅舎がレール面から、高架下が足元の地面から。
import { STEEL, bar, flight, gap, glazing, lerp, slope } from "./plaza.js?v=78";
import { canopy, nameSign, nameplate } from "./entrances.js?v=78";
import { board, cells, ticketing } from "./kawasaki.js?v=78";
import { WIDTH, sellers } from "./sellers.js?v=78";
import { mat, routeMap } from "./shukugawara.js?v=78";
import { fareBoard } from "./fares.js?v=78";
import { sleek } from "./scenery.js?v=78";
import { wickets } from "./wickets.js?v=78";
import { drinks } from "./drinks.js?v=78";

const GROUND = -0.6, TOP = 1.1, LIGHT = "#f3f1ea", BASE = "#8b8a84";
export const SLAB = 6.35, FLOOR = 6.75; // 橋上駅舎の床の、下の面と上の面。ホームから上がる階段の、最後の1段になる
const CEIL = FLOOR + 3, WIDE = 3.3; // 天井と、地上へ下りる階段の棟の幅
const POSTERS = ["#d9e4e8", "#efe3c4", "#e8d3d6", "#d5e3cf", "#d7d6ea"];

/** x0〜x1・y0〜y1・z0〜z1 の箱。z に長いものは、線路の曲がりに沿うように分ける。 */
export function box(b, x0, x1, y0, y1, z0, z1, tint, kind) {
  if (x1 - x0 < 0.005 || y1 - y0 < 0.005 || z1 - z0 < 0.005) return;
  const n = Math.max(1, Math.round((z1 - z0) / 5)), l = (z1 - z0) / n;
  for (let i = 0; i < n; i++) b.box((x0 + x1) / 2, y0, z0 + (i + 0.5) * l, x1 - x0, y1 - y0, l, tint, kind);
}
/** 開口 holes（[始まり, 終わり]）を除いた残りの範囲。 */
export function spans(from, to, holes) {
  const out = [];
  let at = from;
  for (const [a, c] of holes.filter(([a, c]) => c > from && a < to).sort((p, q) => p[0] - q[0])) { if (a - at > 0.02) out.push([at, a]); at = Math.max(at, c); }
  if (to - at > 0.02) out.push([at, to]);
  return out;
}
/** 壁。along は伸びる向き、at はもう一方の位置。holes は床から high まで開く所。glass なら [下, 上] の高さにガラスの窓が並ぶ。 */
export function wall(b, along, at, from, to, y0, y1, tint, { holes = [], high = FLOOR + 2.55, glass = null, thick = 0.16, inside = null } = {}) {
  const put = (s0, s1, h0, h1, t, color, kind) => (along === "x" ? box(b, s0, s1, h0, h1, at - t / 2, at + t / 2, color, kind) : box(b, at - t / 2, at + t / 2, h0, h1, s0, s1, color, kind));
  const pieces = spans(from, to, holes);
  if (holes.length) put(from, to, high, y1, thick, tint);
  for (const [s0, s1] of pieces) {
    const top = holes.length ? high : y1;
    if (!glass || s1 - s0 < 1.2) { put(s0, s1, y0, top, thick, tint); continue; }
    const [g0, g1] = glass, n = Math.max(1, Math.round((s1 - s0) / 1.6));
    put(s0, s1, y0, g0, thick, tint);
    put(s0, s1, g1, top, thick, tint);
    put(s0, s1, g0, g1, 0.02, "#ffffff", "pane");
    for (let i = 0; i <= n; i++) { const m = s0 + 0.05 + ((s1 - s0 - 0.1) * i) / n; put(m - 0.05, m + 0.05, g0, g1, 0.1, "#dfe3e2"); }
    put(s0, s1, g0 - 0.02, g0 + 0.05, thick + 0.06, "#dfe3e2");
  }
}
/** 階段の幅に合わせた、手すりのある腰壁。 */
export function parapet(b, p, q, y, high = 1.1, tint = "#e3e1da") {
  if (gap(p, q) < 0.1) return;
  const n = Math.max(1, Math.round(gap(p, q) / 5));
  for (let i = 0; i < n; i++) { bar(b, lerp(p, q, i / n), lerp(p, q, (i + 1) / n), 0.1, y, y + high, tint); bar(b, lerp(p, q, i / n), lerp(p, q, (i + 1) / n), 0.13, y + high, y + high + 0.05, STEEL); }
}
const PITCH = 1.72, REST = 1.4, landings = (rise) => Math.max(2, Math.round(rise / 4)) - 1; // 階段の、高さ 1 m あたりの長さ、踊り場の長さと数
/** 踊り場を挟んで地上まで下りる階段。x は中心、head は上端、dir は下りる向き (z)。下端の位置を返す。 */
export function descend(b, x, head, dir, w, high, low, pitch = PITCH, rest = REST) {
  const legs = landings(high - low) + 1, run = ((high - low) * pitch) / legs;
  let z = head, y = high;
  for (let i = 0; i < legs; i++) {
    const next = z + dir * run, foot = i === legs - 1 ? low : y - (high - low) / legs;
    flight(b, [x, next], [x, z], w, foot, y);
    [z, y] = [next, foot];
    if (i === legs - 1) break;
    box(b, x - w / 2, x + w / 2, y - 0.3, y, Math.min(z, z + dir * rest), Math.max(z, z + dir * rest), "#b9bab5");
    for (const s of [-1, 1]) box(b, x + s * (w / 2 - 0.06) - 0.03, x + s * (w / 2 - 0.06) + 0.03, y + 0.87, y + 0.93, Math.min(z, z + dir * rest), Math.max(z, z + dir * rest), STEEL);
    z += dir * rest;
  }
  return z;
}
/** 歩行者デッキの床。stairs の [上端, 向き] があれば、道の側の縁に沿って、地上へ下りる階段の穴をあける。柱を立てられない範囲を返す。 */
export function walkway(b, { s: [a, c], d: [d0, d1], y, stairs }) {
  const top = y + 0.1, hole = [];
  if (stairs) {
    const [head, dir] = stairs, x = d1 - 1.9, foot = descend(b, x, head, dir, 2.9, top, GROUND + 0.05), [z0, z1] = [Math.min(head, foot), Math.max(head, foot)];
    hole.push(z0, z1, x - 1.5, x + 1.5);
    for (const [p, q] of [[[x - 1.55, z0], [x - 1.55, z1]], [[x + 1.55, z0], [x + 1.55, z1]], [[x - 1.55, foot], [x + 1.55, foot]]]) parapet(b, p, q, top, 1.1, "#c9d0cf");
    mat(b, x - 1.5, x + 1.5, Math.min(head, head - dir * 0.3), Math.max(head, head - dir * 0.3), top + 0.014, "tactile", 0.3);
  }
  for (const [x0, x1, z0, z1] of cells([d0, d1], [a, c], hole.length ? [hole] : [])) b.box((x0 + x1) / 2, y - 0.5, (z0 + z1) / 2, x1 - x0, 0.6, z1 - z0, "#b9bcb8");
  return (x, z) => hole.length && z > hole[0] - 2 && z < hole[1] + 1 && x > hole[2] - 0.6 && x < hole[3] + 0.6;
}
/** 天井に並ぶ細長い灯り。 */
export function lamps(b, x0, x1, z0, z1, y, skip = () => false) {
  const nx = Math.max(1, Math.round((x1 - x0) / 3.6)), nz = Math.max(1, Math.round((z1 - z0) / 3.4));
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    const x = x0 + ((i + 0.5) * (x1 - x0)) / nx, z = z0 + ((k + 0.5) * (z1 - z0)) / nz;
    if (!skip(x, z)) { b.box(x, y - 0.05, z, 0.24, 0.05, Math.min(2.2, (z1 - z0) / nz - 0.5), "#dfe2e1"); b.box(x, y - 0.075, z, 0.16, 0.03, Math.min(2.1, (z1 - z0) / nz - 0.6), "#ffffff", "tube"); }
  }
}
/** 天井から2本の棒で吊るす案内板。facing は表の向き [x, z]。両面に同じ絵を貼る。 */
export function hung(b, sign, faces, wide, high, x, y, z, [nx, nz], ceil) {
  const along = Math.abs(nz) > 0.5;
  b.box(x, y - high / 2 - 0.02, z, along ? wide + 0.04 : 0.09, high + 0.04, along ? 0.09 : wide + 0.04, "#d5d8d7");
  for (const s of [-0.35, 0.35]) b.box(x + (along ? s * wide : 0), y + high / 2, z + (along ? 0 : s * wide), 0.03, ceil - y - high / 2, 0.03, "#8f9598");
  faces.forEach((face, i) => { if (face) { const s = i ? -1 : 1; sign(face, wide, high, x + nx * 0.05 * s, y, z + nz * 0.05 * s, [nx * s, nz * s]); } });
}
/** 掲示板を並べる。x は壁の面、out は表の向き。 */
export function notices(b, x, out, y, z0, z1) {
  const n = Math.floor((z1 - z0) / 1.5);
  for (let i = 0; i < n; i++) { const z = z0 + ((i + 0.5) * (z1 - z0)) / n; b.box(x + out * 0.02, y + 0.78, z, 0.04, 1.3, 1, "#7f8688"); b.box(x + out * 0.045, y + 0.82, z, 0.012, 1.22, 0.92, POSTERS[i % 5]); b.box(x + out * 0.053, y + 1.62, z, 0.01, 0.26, 0.76, ["#48667c", "#a2493f", "#4b7a5a", "#7a5b8c", "#b98a2e"][(i * 3) % 5]); b.box(x + out * 0.053, y + 1.0, z, 0.01, 0.44, 0.7, "#fbfaf4"); }
}
export const GATES = () => board([[null, "改札口", "Ticket gates"]], 1.9, 0.4, "#f4f5f3");
export const EXIT = (way = "up", text = "出口") => board([[way, text, "Exit"]], 1.9, 0.4);

/**
 * 橋上駅舎。h は駅のデータの halls の1つ。exits は、地上へ下りる階段を付ける側（左が 1、右が −1）、gates は、その階段に対して改札を置く端（z の ＋1 か −1）。
 * porch は歩行者デッキへ出る口 [中心, 幅]、grounded は駅ビルの中（階段は線路ぎわに付け、外側は広間にする）、shell は外の壁を houses.js で作る駅。
 * heads は、ホームから上がる階段の上端。
 */
export function overHall(b, hang, put, station, h, { lines, middle, heads, route, land }) {
  const rooms = (b.rooms ??= []);
  b = sleek(b);
  const [a, c] = h.s, [d0, d1] = h.d, y1 = h.y[1], cz = (a + c) / 2, { platforms } = station, look = lines.look;
  const lift = (z) => { const p = route.at(middle + z); return p.h - p.g; }, sign = (m, w, high, x, y, z, n) => hang(m, w, high, x, y + lift(z), z, n);
  /** 点 (x, z) の道の高さ（レール面から）。 */
  const street = (x, z) => { const p = route.at(middle + z), n = route.angle(middle + z); return land.terrain.at(p.x + Math.cos(n) * x, p.z - Math.sin(n) * x) + GROUND - p.h; };
  const joined = heads.map((s) => ({ ...s, face: s.dir > 0 ? a : c })).filter((s) => { const l = (s.face - s.z) * s.dir; return l >= 0 && l < 5; });
  const opened = heads.filter((s) => s.z > a && s.z < c); // 駅舎の中へ上がってくる階段
  const wide = (list) => Math.max(...list), sides = (h.exits ?? []).map((s) => {
    const at = [a, cz, c].map((z) => { const e = lines.bounds(middle + z); return s > 0 ? e.left : -e.right; }), edge = wide(at) + 0.5, far = s > 0 ? d1 : -d0;
    const inner = h.grounded ? edge : Math.max(edge, far - WIDE), outer = inner + WIDE, dir = -(h.gates?.[s] ?? 1), zone = Math.max(5.2, Math.min(7.5, (c - a) * 0.36)), deck = h.porch && s > 0;
    const head = dir < 0 ? c - zone : a + zone;
    return { s, inner, outer, far: Math.max(far, outer), dir, head, zone: dir < 0 ? [head, c] : [a, head], deck };
  });
  const left = sides.find(({ s }) => s > 0), right = sides.find(({ s }) => s < 0), X1 = left?.far ?? d1, X0 = right ? -right.far : d0;
  if (left?.deck) Object.assign(left, { zone: [h.porch[0] - h.porch[1] / 2, h.porch[0] + h.porch[1] / 2] });

  // 床と天井。階段の所に穴をあける
  const holes = opened.map((s) => { const back = s.dir * ((SLAB - TOP - 2.1) / 5.5 - 1) * s.long; const z = [s.z, s.z + back].sort((p, q) => p - q); return [Math.max(a, z[0]), Math.min(c, z[1]), s.x - s.half - 0.05, s.x + s.half + 0.05, s]; });
  for (const e of sides) if (!e.deck) {
    e.stop = e.head + e.dir * 15;
    for (let i = 0; i < 3; i++) { // 下りた所の道の高さと、階段の長さをそろえる
      e.low = street(e.s * (e.outer + 0.45), e.stop - e.dir * 1.3) + 0.08;
      e.stop = e.head + e.dir * (landings(FLOOR - e.low) * REST + (FLOOR - e.low) * PITCH + 2.6);
    }
    e.hole = [Math.min(e.head, e.stop), Math.max(e.head, e.stop), Math.min(e.s * e.inner, e.s * e.outer), Math.max(e.s * e.inner, e.s * e.outer)];
  }
  const cut = [...holes.map((q) => q.slice(0, 4)), ...sides.filter((e) => e.hole).map((e) => [Math.max(a, e.hole[0]), Math.min(c, e.hole[1]), e.hole[2], e.hole[3]])];
  for (const [x0, x1, z0, z1] of cells([X0, X1], [a, c], cut)) {
    b.box((x0 + x1) / 2, SLAB, (z0 + z1) / 2, x1 - x0, FLOOR - SLAB, z1 - z0, "#8f9696");
    mat(b, x0, x1, z0, z1, FLOOR + 0.008, "pavers", 2.4);
  }
  box(b, X0, X1, CEIL, CEIL + 0.1, a, c, LIGHT);
  lamps(b, X0 + 0.4, X1 - 0.4, a + 0.3, c - 0.3, CEIL);

  rooms.push([X0, X1, a, c, FLOOR - 0.1, CEIL + 0.1]);

  // 外の壁と屋根
  const glass = [FLOOR + 1, FLOOR + 2.4], open = joined.map((s) => ({ at: s.face, hole: [s.x - s.half - 0.04, s.x + s.half + 0.04] }));
  if (!h.shell) {
    for (const z of [a, c]) {
      const holes = open.filter((o) => o.at === z).map((o) => o.hole);
      for (const e of sides) if (e.hole && e.hole[0] < z && e.hole[1] > z) holes.push([e.hole[2] + 0.1, e.hole[3] - 0.1]);
      wall(b, "x", z + (z === a ? 0.08 : -0.08), X0, X1, SLAB, y1, h.wall, { holes, glass });
    }
    for (const [x, e] of [[X0, right], [X1, left]]) {
      const holes = e?.deck ? [e.zone] : [];
      if (!h.grounded || !e) wall(b, "z", x - Math.sign(x) * 0.08, a, c, SLAB, y1, h.wall, { holes, glass });
    }
    b.box((X0 + X1) / 2, y1, cz, X1 - X0 + 0.7, 0.35, c - a + 0.7, h.roof);
    b.box((X0 + X1) / 2 + (X1 - X0) * 0.15, y1 + 0.35, cz, (X1 - X0) * 0.3, 1.5, (c - a) * 0.3, "#b7bcbb");
  }
  if (h.shell) { // 外の壁の内側に張る、明るい壁
    for (const x of [X0 + 0.22, X1 - 0.22]) wall(b, "z", x, a + 0.1, c - 0.1, FLOOR, CEIL, "#ece9e0", { glass: [FLOOR + 1.4, FLOOR + 2.6], thick: 0.08 });
    wall(b, "x", a + 0.12, X0, X1, FLOOR, CEIL, "#ece9e0", { holes: open.map((o) => o.hole), thick: 0.08 });
    wall(b, "x", c - 0.12, X0, X1, FLOOR, CEIL, "#ece9e0", { holes: [h.through], high: CEIL, thick: 0.08 });
    notices(b, X0 + 0.26, 1, FLOOR - 0.35, a + 3, a + 14);
  }
  // ホームの階段との間の踊り場
  for (const s of joined) {
    const [from, to] = s.dir > 0 ? [s.z, s.face] : [s.face, s.z];
    box(b, s.x - s.half - 0.1, s.x + s.half + 0.1, SLAB, FLOOR, from, to, "#8f9696");
    box(b, s.x - s.half - 0.2, s.x + s.half + 0.2, FLOOR + 2.55, FLOOR + 2.68, from, to, "#c9cecc");
    for (const q of [-1, 1]) wall(b, "z", s.x + q * (s.half + 0.07), from, to, FLOOR, FLOOR + 2.55, h.wall, { glass, thick: 0.1 });
    const n = s.dir, z = s.face + n * 0.2;
    sign(board([["down", `${s.number}番線`, `Track${/・/.test(s.number) ? "s" : ""} ${s.number.replace("・", " & ")}`]], 1.9, 0.4), 1.9, 0.4, s.x, FLOOR + 2.78, z, [0, n]);
    mat(b, s.x - s.half, s.x + s.half, Math.min(z, z + n * 0.3), Math.max(z, z + n * 0.3), FLOOR + 0.02, "tactile", 0.3);
  }
  for (const [z0, z1, x0, x1, s] of holes) { // 駅舎の中へ上がる階段のまわり
    const end = s.dir > 0 ? z0 : z1;
    for (const x of [x0 - 0.05, x1 + 0.05]) parapet(b, [x, z0], [x, z1], FLOOR);
    parapet(b, [x0, end], [x1, end], FLOOR);
    mat(b, x0, x1, Math.min(s.z, s.z + s.dir * 0.3), Math.max(s.z, s.z + s.dir * 0.3), FLOOR + 0.02, "tactile", 0.3);
    hung(b, sign, [EXIT(), board([["down", `${s.number}番線`, `Track${/・/.test(s.number) ? "s" : ""} ${s.number.replace("・", " & ")}`]], 1.9, 0.4)].map((m, i) => (s.dir > 0 ? m : [board([["down", `${s.number}番線`, "Platform"]], 1.9, 0.4), EXIT()][i])), 1.9, 0.4, s.x, FLOOR + 2.6, s.z, [0, -1], CEIL);
  }

  // 改札と、地上へ下りる階段
  for (const e of sides) {
    const { s, inner, outer, far, dir, head, zone: [z0, z1] } = e, x = (t) => s * t, m = (z0 + z1) / 2, line = x(inner), span = Math.min(z1 - z0 - 0.5, e.deck ? 9 : 5.4), [g0, g1] = [m - span / 2, m + span / 2];
    const inside = (t0, t1, y0, y1, p, q, tint, kind) => box(b, Math.min(x(t0), x(t1)), Math.max(x(t0), x(t1)), y0, y1, p, q, tint, kind);
    wickets(b, { along: "x", from: line, dir: -s, across: [g0, g1], y: FLOOR + 0.008, guide: m, lanes: e.deck ? 8 : 5 });
    for (const [p, q] of [[z0, g0], [g1, z1]]) if (q - p > 0.05) inside(inner - 0.9, inner - 0.8, FLOOR, FLOOR + 1.1, p, q, "#d9dcda");
    inside(inner - 0.86, inner - 0.74, CEIL - 0.42, CEIL, z0, z1, "#e9ebe8");
    sign(GATES(), 1.9, 0.4, x(inner - 0.72), CEIL - 0.21, m, [s, 0]);
    sign(EXIT(), 1.9, 0.4, x(inner - 0.88), CEIL - 0.21, m, [-s, 0]);
    // 改札の内と外を分ける壁
    if (e.deck) {
      for (const [p, q] of [[z0, -1], [z1, 1]]) { wall(b, "x", p + q * 0.08, Math.min(x(inner - 1.6), x(far)), Math.max(x(inner - 1.6), x(far)), FLOOR, CEIL, "#ece9e0"); }
      sellers(b, { x: x(far - 0.17), out: -s, y: FLOOR, z: z1 - 1.6, count: 2 });
      continue;
    }
    const [w0, w1] = dir < 0 ? [a, head] : [head, c];
    wall(b, "z", line, w0 + 0.1, w1 - 0.1, FLOOR, CEIL, "#ece9e0");
    inside(inner - 0.09, inner - 0.08, FLOOR, FLOOR + 0.12, w0, w1, BASE);
    notices(b, x(inner - 0.08), -s, FLOOR, w0 + 0.6, Math.max(w0 + 0.6, w1 - 3.4));
    for (const k of [0, 1.15]) drinks(b, put, x(inner - 0.55), FLOOR, (dir < 0 ? w1 - 0.9 - k : w0 + 0.9 + k), s > 0 ? "x-" : "x+", k ? "blue" : "red");
    // 券売機と路線図
    const count = Math.min(3, Math.floor((z1 - z0 - 1) / (WIDTH + 0.2))), back = x(h.grounded ? outer + 5.2 : far - 0.17);
    if (h.grounded) wall(b, "z", back + s * 0.08, z0, z1, FLOOR, CEIL, "#ece9e0");
    sellers(b, { x: back, out: -s, y: FLOOR, z: m, count });
    if (!look) { const [w, h, y] = fareBoard(count * 1.15); sign(routeMap(station.name), w, h, back - s * 0.03, FLOOR + y, m, [-s, 0]); }
    // 線状ブロック
    const near = [...joined, ...opened].sort((p, q) => Math.abs(p.x - line) - Math.abs(q.x - line))[0], end = near ? near.x : 0, t0 = Math.min(end, x(inner - 1.9)), t1 = Math.max(end, x(inner - 1.9));
    mat(b, t0, t1, m - 0.15, m + 0.15, FLOOR + 0.018, "guideX", 0.3);
    if (near) { const to = near.face ?? near.z; mat(b, near.x - 0.15, near.x + 0.15, Math.min(m, to + near.dir * 0.4), Math.max(m, to + near.dir * 0.4), FLOOR + 0.019, "guideZ", 0.3); }
    mat(b, Math.min(x(inner + 0.3), x((inner + outer) / 2)), Math.max(x(inner + 0.3), x((inner + outer) / 2)), m - 0.15, m + 0.15, FLOOR + 0.018, "guideX", 0.3);

    // 階段の棟
    const mx = x((inner + outer) / 2), foot = descend(b, mx, head, dir, WIDE - 0.36, FLOOR, e.low), { stop } = e, [n0, n1] = [Math.min(head, stop), Math.max(head, stop)], [f0, f1] = [Math.min(foot, stop), Math.max(foot, stop)];
    rooms.push([Math.min(x(inner), x(outer)), Math.max(x(inner), x(outer)), n0, n1, e.low - 0.1, CEIL + 0.1]);
    const base = e.low - 0.5, low = e.low + 2.5, door = [f0 + 0.35, f1 - 0.35], roof = CEIL + 0.02, tint = h.grounded ? "#e6e3da" : h.wall;
    mat(b, mx - WIDE / 2 + 0.18, mx + WIDE / 2 - 0.18, Math.min(head, head - dir * 0.3), Math.max(head, head - dir * 0.3), FLOOR + 0.02, "tactile", 0.3);
    inside(inner, outer, base, e.low, f0, f1, "#b5b4ae");
    mat(b, Math.min(x(inner), x(outer)), Math.max(x(inner), x(outer)), f0, f1, e.low + 0.008, "pavers", 2.4);
    mat(b, mx - 1.2, mx + 1.2, dir > 0 ? foot + 0.1 : foot - 0.4, dir > 0 ? foot + 0.4 : foot - 0.1, e.low + 0.02, "tactile", 0.3);
    wall(b, "z", x(inner + 0.08), n0, n1, base, FLOOR, tint);
    if (dir > 0 ? n1 > c : n0 < a) { const [p, q] = dir > 0 ? [c, n1] : [n0, a]; wall(b, "z", x(inner + 0.08), p, q, FLOOR, roof, tint); inside(inner - 0.2, outer + 0.2, roof, roof + 0.22, p, q, h.roof); inside(inner, outer, roof - 0.02, roof, p, q, LIGHT); }
    if (h.grounded) { // 広間の床から下は壁、上は腰壁
      wall(b, "z", x(outer - 0.08), n0, n1, base, FLOOR, tint, { holes: [door], high: low });
      parapet(b, [x(outer - 0.05), n0], [x(outer - 0.05), n1], FLOOR);
      parapet(b, [x(inner), stop], [x(outer), stop], FLOOR);
    } else {
      wall(b, "z", x(outer - 0.08), n0, n1, base, FLOOR - 0.6, tint, { holes: [door], high: low });
      wall(b, "z", x(outer - 0.08), n0, n1, FLOOR - 0.6, roof, h.wall, { glass: [FLOOR - 0.5, FLOOR + 2.4] });
    }
    const gate = [Math.min(x(inner), x(outer)) + 0.4, Math.max(x(inner), x(outer)) - 0.4];
    wall(b, "x", stop - dir * 0.08, Math.min(x(inner), x(outer)), Math.max(x(inner), x(outer)), base, h.grounded ? FLOOR : roof, tint, { holes: [gate], high: low });
    wall(b, "x", head + dir * 0.08, Math.min(x(inner), x(outer)), Math.max(x(inner), x(outer)), base, SLAB, tint);
    for (let i = 1; i < 6; i++) { const z = head + ((foot - head) * i) / 6; b.box(x(inner + 0.2), FLOOR - ((FLOOR - e.low) * i) / 6 + 2.5, z, 0.08, 0.12, 1.3, "#ffffff", "tube"); }
    b.box(mx, low + 0.1, (f0 + f1) / 2, 1.4, 0.05, 0.16, "#ffffff", "tube");
    // 1階の口。ひさしと駅名
    const awning = (px, pz, w, d) => { b.box(px, low, pz, w, 0.16, d, "#d9dcda"); };
    awning(x(outer + 0.6), (f0 + f1) / 2, 1.2, 2.6);
    if (!h.grounded) awning(mx, stop + dir * 0.6, WIDE + 0.2, 1.2);
    sign(nameSign(station.name, 4.4), 4.4, 1, x(outer + 0.02), low + 0.85, n1 - n0 > 5 ? (dir > 0 ? stop - 2.4 : stop + 2.4) : (n0 + n1) / 2, [s, 0]);
    if (!h.grounded) sign(nameSign(station.name, 3.6), 2.9, 0.8, mx, low + 0.75, stop + dir * 0.02, [0, dir]);
    hung(b, sign, [EXIT("down"), null], 1.9, 0.4, mx, FLOOR + 2.62, head + dir * 0.2, [0, -dir], CEIL);
  }

  // 柱
  const e = lines.bounds(middle + cz);
  for (let z = a + 0.6; z <= c - 0.4; z += Math.max(6, (c - a - 1.2) / Math.round((c - a) / 9))) for (const [x, side] of [[X0 + 0.45, right], [X1 - 0.45, left]]) {
    if ((x < e.left - 0.2 && x > e.right + 0.2) || h.shell) continue;
    if (side?.hole && !h.grounded && z > side.hole[0] - 0.8 && z < side.hole[1] + 0.8) continue;
    const p = route.at(middle + z), n = route.angle(middle + z), y = street(x, z);
    if (!land.hasRoad(p.x + Math.cos(n) * x, p.z - Math.sin(n) * x)) b.box(x, y - 0.3, z, 0.7, SLAB - y + 0.3, 0.7, "#b4b8b6");
  }
  if (h.name) for (const [x, out] of [[X0, -1], [X1, 1]]) nameplate(hang, station.name, x, lift(cz) + (CEIL + y1) / 2, cz, out);
  // 川崎寄りの端に改札がある駅（鹿島田）
  if (h.through) {
    const [x0, x1] = h.through;
    wickets(b, { along: "z", from: c - 0.6, dir: -1, across: [x0, x1], y: FLOOR + 0.008, guide: (x0 + x1) / 2, lanes: 8 });
    hung(b, sign, [GATES(), EXIT()], 1.9, 0.4, (x0 + x1) / 2, CEIL - 0.24, c - 1.4, [0, 1], CEIL);
    for (const [x, out] of [[X0, 1], [X1, -1]]) { box(b, Math.min(x, x + out * 0.2), Math.max(x, x + out * 0.2), FLOOR, FLOOR + 0.12, a, c, BASE); }
  }
}

/** 番線の案内。number は番号の並び。 */
export const platformSign = (number, way) => board([[way, `${number}番線`, `Track${/・/.test(number) ? "s" : ""} ${number.replace("・", " & ")}`]], 1.9, 0.4);
/**
 * 高架下（盛土の下）の改札。階段でホームから下り、改札を通って、左右の道へ抜ける通路に出る。
 * 駅のデータの below: span は中を作る範囲、pass は通路の範囲。door [z0, z1, x] は、通路のかわりに、左の駅舎の裏へつなぐ口。
 */
export function lowHall(b, hang, station, { lines, middle, route, land }) {
  const rooms = (b.rooms ??= []);
  b = sleek(b);
  const { span: [za, zb], pass, door, wall: tint = "#cfcdc6", canopy: roofed } = station.below, look = lines.look;
  const xl = (z) => lines.bounds(middle + z).left - 0.7, xr = (z) => lines.bounds(middle + z).right + 0.7, deck = (z) => { const p = route.at(middle + z); return p.h - p.g; };
  const street = (x, z) => { const p = route.at(middle + z), n = route.angle(middle + z); return land.terrain.at(p.x + Math.cos(n) * x, p.z - Math.sin(n) * x) + GROUND - p.g; };
  let Y = -Infinity;
  for (let z = za; z <= zb; z += 4) for (let x = xr(z) - 1; x <= xl(z) + 1; x += 3) Y = Math.max(Y, street(x, z));
  Y += 0.08;
  const C = Math.min(Y + 3.1, Math.min(...[za, (za + zb) / 2, zb].map(deck)) - 1.75), low = (z) => deck(z) - 1.72, holes = lines.wells(station), ways = station.platforms.flatMap((p) => (p.stairs ?? []).filter(([, , way]) => way < 0).map(([foot, head]) => ({ foot, head, dir: Math.sign(head - foot), number: [...p.number].sort().join("・"), ...lines.stairway(station, p, foot) })));
  const cut = holes.map(([a, c, at, half]) => [a, c, at((a + c) / 2) - half - 0.12, at((a + c) / 2) + half + 0.12]);
  /** 左右の端に沿う面。place(z) は横位置。 */
  const run = (place, a, c, y0, y1, thick, color, kind) => { const n = Math.max(1, Math.round((c - a) / 4)); for (let i = 0; i < n; i++) { const [p, q] = [a + ((c - a) * i) / n, a + ((c - a) * (i + 1)) / n], top = typeof y1 === "function" ? y1((p + q) / 2) : y1; if (top > y0) bar(b, [place(p), p], [place(q), q], thick, y0, top, color, { kind }); } };
  for (let i = 0, n = Math.max(1, Math.round((zb - za) / 20)), l = (zb - za) / n; i < n; i++) { const z = za + (i + 0.5) * l; rooms.push([xr(z), xl(z), z - l / 2, z + l / 2, Y - 0.1, C + 0.12]); }
  // 床・天井・灯り
  for (let z = za, n = Math.max(1, Math.round((zb - za) / 4)), l = (zb - za) / n, i = 0; i < n; i++, z += l) {
    const [x0, x1] = [xr(z + l / 2), xl(z + l / 2)];
    b.box((x0 + x1) / 2, Y - 0.4, z + l / 2, x1 - x0, 0.4, l, "#b5b4ae");
    mat(b, x0, x1, z, z + l, Y + 0.008, "pavers", 2.4);
    for (const [p, q, a, c] of cells([x0, x1], [z, z + l], cut)) b.box((p + q) / 2, C, (a + c) / 2, q - p, 0.1, c - a, LIGHT);
    lamps(b, x0 + 0.5, x1 - 0.5, z, z + l, C, (x, at) => cut.some(([a, c, p, q]) => at > a - 1.2 && at < c + 1.2 && x > p - 0.2 && x < q + 0.2));
  }
  // 両脇と端の壁
  const mouths = pass ? [pass] : [];
  for (const [place, s] of [[xl, 1], [xr, -1]]) {
    const gaps = door && s > 0 ? [[door[0], door[1]]] : mouths;
    for (const [a, c] of spans(za, zb, gaps)) { run(place, a, c, Y - 0.6, low, 0.2, tint); run((z) => place(z) - s * 0.11, a, c, Y, Y + 0.12, 0.02, BASE); if (c - a > 4) notices(b, place((a + c) / 2) - s * 0.12, -s, Y, a + 1, Math.min(c - 1, a + 9)); }
    for (const [a, c] of gaps) run(place, a, c, Math.min(C, Y + 2.9), low, 0.2, tint);
  }
  for (const z of [za + 0.1, zb - 0.1]) bar(b, [xr(z), z], [xl(z), z], 0.2, Y - 0.6, low(z), tint);
  // 階段と、ホームの床までの吹き抜け
  for (const w of ways) {
    const { foot, head, dir, at, half, number } = w, [a, c] = [Math.min(foot, head), Math.max(foot, head)];
    flight(b, [at(head), head], [at(foot), foot], half * 2, Y, TOP + deck(foot));
    rooms.push([at(head) - half, at(head) + half, a, c, Y - 0.1, TOP + deck(foot) - 0.1]);
    for (const s of [-1, 1]) run((z) => at(z) + s * (half + 0.08), a, c, C, (z) => TOP + deck(z), 0.12, "#ece9e0");
    for (const z of [a - 0.02, c + 0.02]) if (z !== (dir > 0 ? a - 0.02 : c + 0.02)) box(b, at(z) - half - 0.1, at(z) + half + 0.1, C, TOP + deck(z), z - 0.05, z + 0.05, "#ece9e0");
    for (let i = 1; i < 5; i++) for (const s of [-1, 1]) { const z = foot + ((head - foot) * i) / 5; b.box(at(z) + s * (half - 0.03), TOP + deck(foot) + ((Y - TOP - deck(foot)) * i) / 5 + 2.35, z, 0.07, 0.1, 1.5, "#ffffff", "tube"); }
    mat(b, at(head) - half, at(head) + half, Math.min(head + dir * 0.1, head + dir * 0.4), Math.max(head + dir * 0.1, head + dir * 0.4), Y + 0.02, "tactile", 0.3);
    hung(b, hang, dir > 0 ? [platformSign(number, "up"), null] : [null, platformSign(number, "up")], 1.9, 0.4, at(head), C - 0.32, head + dir * 0.3, [0, 1], C);
  }
  // 改札。通路の両側に、階段のある側だけ並べる
  for (const [line, dir] of pass ? [[pass[0], -1], [pass[1], 1]] : []) {
    const inner = ways.filter((w) => (w.head - line) * dir > 0), x0 = xr(line), x1 = xl(line);
    if (!inner.length) { bar(b, [x0, line], [x1, line], 0.16, Y, C, "#ece9e0"); continue; }
    const wide = Math.min(6.4, x1 - x0 - 0.6), m = Math.max(x0 + wide / 2 + 0.3, Math.min(x1 - wide / 2 - 0.3, inner.reduce((n, w) => n + w.at(line), 0) / inner.length)), [g0, g1] = [m - wide / 2, m + wide / 2];
    wickets(b, { along: "z", from: line, dir, across: [g0, g1], y: Y + 0.008, guide: m, lanes: 6 });
    for (const [p, q] of [[x0, g0], [g1, x1]]) if (q - p > 0.05) { bar(b, [p, line + dir * 0.8], [q, line + dir * 0.8], 0.16, Y, C, "#ece9e0"); if (q - p > 2.6) { const count = Math.min(3, Math.floor((q - p - 0.4) / 0.95)); ticketing(b, (p + q) / 2, line + dir * 0.7, -dir, count, Y); if (!look) { const [w, h, y] = fareBoard(count * 1.1); hang(routeMap(station.name), w, h, (p + q) / 2, Y + y, line + dir * 0.67, [0, -dir]); } } }
    b.box(m, C - 0.42, line + dir * 0.8, wide, 0.42, 0.14, "#e9ebe8");
    for (const s of [-1, 1]) hang(s > 0 ? GATES() : EXIT(), 1.9, 0.4, m, C - 0.21, line + dir * 0.8 - s * dir * 0.08, [0, -dir * s]);
    const mid = (pass[0] + pass[1]) / 2, near = inner.sort((p, q) => Math.abs(p.head - line) - Math.abs(q.head - line))[0], x = near.at(near.head), end = near.head + near.dir * 0.4, from = line + dir * 1.9;
    mat(b, m - 0.15, m + 0.15, Math.min(line - dir * 0.3, mid), Math.max(line - dir * 0.3, mid), Y + 0.018, "guideZ", 0.3);
    mat(b, Math.min(m, x) - 0.15, Math.max(m, x) + 0.15, from - 0.15, from + 0.15, Y + 0.018, "guideX", 0.3);
    mat(b, x - 0.15, x + 0.15, Math.min(from, end), Math.max(from, end), Y + 0.019, "guideZ", 0.3);
  }
  if (pass) {
    const mid = (pass[0] + pass[1]) / 2;
    mat(b, xr(mid) - 0.8, xl(mid) + 0.8, mid - 0.15, mid + 0.15, Y + 0.017, "guideX", 0.3);
    for (const [place, s] of [[xl, 1], [xr, -1]]) {
      const x = place(mid), out = street(x + s * 1.6, mid), w = pass[1] - pass[0];
      if (Y - out > 0.35) for (let i = 1, n = Math.ceil((Y - out) / 0.17); i < n; i++) box(b, Math.min(x, x + s * i * 0.32), Math.max(x, x + s * i * 0.32), out - 0.2, Y - ((Y - out) * i) / n, pass[0], pass[1], "#b9bab5"); // 通路より低い道へは、数段下りる
      if (roofed) canopy(b, hang, station.name, x, mid, s, w - 1);
      else { b.box(x + s * 0.8, Math.min(C, Y + 2.9), mid, 1.6, 0.2, w + 0.8, "#d9dcda"); nameplate(hang, station.name, x + s * 0.1, Math.min(low(mid) - 0.65, C + 0.95), mid, s); }
    }
  }
  if (door) { // 駅舎の裏まで続く、屋根のある通路
    const [a, c, x1] = door, x0 = xl((a + c) / 2), y = Y + 2.8, foot = GROUND + 0.08;
    b.box((x0 + x1) / 2, Math.min(Y, foot) - 0.3, (a + c) / 2, x1 - x0, 0.3, c - a, "#b5b4ae");
    slope(b, [x0, (a + c) / 2], [x1, (a + c) / 2], c - a, [Math.min(Y, foot) - 0.1, Y], [Math.min(Y, foot) - 0.1, foot], "#b5b4ae");
    box(b, x0, x1, y, y + 0.14, a - 0.2, c + 0.2, "#dfe3e1");
    for (const z of [a, c]) wall(b, "x", z, x0, x1, Math.min(Y, foot) - 0.2, y, "#ece9e0", { glass: [Y + 1, Y + 2.4] });
    b.box((x0 + x1) / 2, y - 0.04, (a + c) / 2, 2.1, 0.03, 0.16, "#ffffff", "tube");
  }
}
