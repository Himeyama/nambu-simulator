// 架線と、それを支える柱・ビーム・可動ブラケット・バランサ。
// 形と寸法は、博物館に展示された実物の写真から決めた。柱は直径 216.3 mm の鋼管（銘板の値）で、ほかは柱の太さと比べて測ってある。
// 柱とビームは街や線路の形に混ぜ、架線と金具は、近くの分だけをまとめて描く。高さはレール面から。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { tint } from "./utility.js?v=90";

const SPAN = 50, FIRST = 2; // 南武線の架線柱の間隔と、最初の柱の距離程 (m)
const CONTACT = 5.02, MESSENGER = 5.9; // トロリ線と、支える所でのちょう架線の高さ
const SAG = 0.42; // 50 m の間でのちょう架線のたるみ
const STAGGER = 0.2; // パンタグラフの一か所だけが減らないように、トロリ線を左右へ振る幅
const PIPE = 0.108; // 柱の半径
const HANG = 1.9; // ビームから下げた管と、線路の中心の間
const REACHES = [HANG, 2.5, 2.95]; // 柱から線路の中心までの、形を用意しておく距離
const SHOWN = 650, NEAR = 110; // 描く距離と、細かい形にする距離 (m)
const SECTION = 24; // 架線を引き留める間隔（柱の数）。約 1.2 km
const ZINC = "#a3a9aa", DARK = "#6f7678", WHITE = "#e9e7dd", COPPER = "#5b4335", IRON = "#54585a";

// ---------- 柱とビーム ----------
/** 鋼管の柱。b は Builder、foot と top は両端の高さ。 */
export function mast(b, x, foot, z, top) {
  b.tube([x, foot, z], [x, top, z], PIPE, ZINC, 12);
  b.tube([x, top, z], [x, top + 0.035, z], [PIPE + 0.006, 0.02], ZINC, 12);
}

/** 柱の間に渡す、三角に組んだビームと、間の線路のために下げた管。 */
export function beam(b, { left, right, arms }, z) {
  const LOW = 6.42, HIGH = 6.86, n = Math.max(2, Math.round((left - right) / 0.9)), at = (i) => right + ((left - right) * i) / n;
  for (const y of [LOW, HIGH]) b.tube([right, y, z], [left, y, z], 0.045, ZINC, 6);
  for (let i = 0; i < n; i++) b.tube([at(i), i % 2 ? HIGH : LOW, z], [at(i + 1), i % 2 ? LOW : HIGH, z], 0.024, ZINC, 5);
  for (const d of new Set(arms.filter((a) => a.drop).map((a) => a.mast))) b.tube([d, 4.78, z], [d, HIGH + 0.06, z], PIPE - 0.012, ZINC, 10);
}

/** 距離程 s・横位置 x が、踏切の道の中か。道は斜めのこともある。 */
export const crossed = (crossings, s, x) => crossings.some((c) => {
  const t = (c.middle + c.half - x) / (2 * c.half), edge = (k) => c.s + c.spans[0][k] + (c.spans[1][k] - c.spans[0][k]) * t;
  return s > edge(0) - 0.9 && s < edge(1) + 0.9;
});

/** 線路 ds のそれぞれを、どこから支えるか。端の線路は柱から、間の線路はビームから下げた管から。 */
function arrange(ds, posts, left, right) {
  const middle = (Math.min(...ds) + Math.max(...ds)) / 2, arms = [];
  for (const d of ds) {
    const others = ds.filter((o) => Math.abs(o - d) > 0.05), post = posts.find((p) => Math.abs(p - d) > 1.5 && Math.abs(p - d) < 3.3 && !others.some((o) => (o - d) * (o - p) < 0));
    if (post !== undefined) { arms.push({ d, mast: post, drop: false }); continue; }
    // 隣の線路と分け合える側、線路の並びの内側の順に選ぶ
    const spots = [1, -1].map((side) => ({ mast: d + side * HANG, gap: Math.min(...others.map((o) => Math.abs(o - d - side * HANG)), 9), inward: (middle - d) * side }))
      .filter(({ mast, gap }) => gap > 1.4 && mast < left - 0.2 && mast > right + 0.2).sort((a, b) => (b.gap < 2.7) - (a.gap < 2.7) || b.inward - a.inward);
    if (!spots.length) continue; // 分岐の途中。隣の線路の金具に任せる
    const shared = arms.find((a) => a.drop && Math.abs(a.mast - spots[0].mast) < 0.45);
    arms.push({ d, mast: shared?.mast ?? spots[0].mast, drop: true });
  }
  return arms;
}

/** 南武線の index 番目の架線柱。立てられなければ null。posts は柱の横位置、arms は線路ごとの支え方。 */
export function gantry({ route, lines, clear, crossings, overpasses }, index) {
  const s = index * SPAN + FIRST, bounds = lines.bounds(s), here = route.at(Math.max(0, index * SPAN));
  let { left, right } = bounds;
  if (s < 0 || s >= route.end + 2.5 || lines.covered(s) || lines.stairTop(s) || [left, 0, right].some((x) => crossed(crossings, s, x)) || overpasses.over(here.x, here.z, 7)) return null;
  const free = (x) => { const p = clear.at(s, x); return !clear.hit(p.x, p.z, p.h - 0.6, p.h + 7, 1.6); };
  // すぐ外を別の線路が通る所では、立てられる所まで内側へ寄せる。ホームの階段の中には立てない
  const place = (x, way) => [0, 0.2, 0.4, 0.6, 0.8, 1, 1.2, ...(lines.onStairs(s, x) ? [1.5, 1.8, 2.1, 2.4, 2.7, 3, -0.3, -0.6, -0.9, -1.2] : [])].map((d) => x + way * d).find((v) => free(v) && !lines.onStairs(s, v)), l = place(left, -1), r = place(right, 1), posts = [l, r].filter((x) => x !== undefined);
  left = l ?? left;
  right = r ?? right;
  const ds = [0, lines.downAt(s), ...lines.sidings.map((e) => (e.low ? null : lines.extraAt(e, s))).filter((v) => v !== null)];
  return { left, right, posts, arms: arrange(ds, posts, left, right) };
}

/** 地上の電車区の、index 番目の架線柱。 */
export function yardGantry({ lines }, index) {
  const s = index * SPAN + FIRST, here = lines.yard(s);
  if (!here) return null;
  const edge = lines.bounds(s).right, left = Math.min(here.left + 2.6, edge), right = here.right - 2.6, posts = left < edge ? [left, right] : [right]; // 高架橋にかかる側は、橋の横腹で支える
  return { left, right, posts, arms: arrange(lines.sidings.filter((e) => e.low && s < e.low[0]).map((e) => lines.extraAt(e, s)).filter((d) => d !== null), posts, left, right) };
}

// ---------- 部品 ----------
const V = (p) => new THREE.Vector3(...p), UP = new THREE.Vector3(0, 1, 0);
/** 点 a から b への丸い棒。 */
function rod(a, b, r, value, sides = 8, r2 = r) {
  const from = V(a), way = V(b).sub(from), l = way.length();
  return tint(new THREE.CylinderGeometry(r2, r, l, sides).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, way.normalize())).translate(...a), value);
}
/** 点 a から b への平たい板。wide は縦の幅、thick は z の厚み。 */
function plate(a, b, wide, thick, value) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
  return tint(new THREE.BoxGeometry(l, wide, thick).rotateZ(Math.atan2(dy, dx)).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), value);
}
const box = (w, h, d, x, y, z, value) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), value);

/** ひだの付いた白い長幹がいし。両端に金具が付く。 */
function insulator(a, b, fine, sheds = 10) {
  const from = V(a), to = V(b), l = from.distanceTo(to), at = (d) => from.clone().lerp(to, d / l).toArray(), CAP = 0.075;
  const parts = [rod(at(0), at(CAP), 0.03, DARK, fine ? 10 : 5, 0.05), rod(at(l - CAP), at(l), 0.05, DARK, fine ? 10 : 5, 0.036)];
  if (!fine) return [...parts, rod(at(CAP), at(l - CAP), 0.06, WHITE, 6)];
  // 輪郭を回して作る。ひだは外へ向かって薄くなる
  const pitch = (l - CAP * 2) / sheds, line = [];
  for (let i = 0; i < sheds; i++) for (const [r, t] of [[0.038, 0], [0.038, 0.3], [i % 2 ? 0.07 : 0.08, 0.56], [i % 2 ? 0.07 : 0.08, 0.66], [0.038, 0.86]]) line.push(new THREE.Vector2(r, CAP + (i + t) * pitch));
  line.push(new THREE.Vector2(0.038, l - CAP));
  parts.push(tint(new THREE.LatheGeometry(line, 14).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, to.sub(from).normalize())).translate(...a), WHITE));
  return parts;
}

/** 柱に巻いたバンド。way は金具の出る向き (x)。 */
function band(y, fine) {
  if (!fine) return [];
  const parts = [tint(new THREE.CylinderGeometry(PIPE + 0.007, PIPE + 0.007, 0.09, 14, 1, true).translate(0, y, 0), "#8d9496")];
  for (const side of [1, -1]) {
    for (const z of [0.018, -0.018]) parts.push(box(0.09, 0.08, 0.01, side * (PIPE + 0.045), y, z, "#8d9496"));
    parts.push(rod([side * (PIPE + 0.055), y, -0.045], [side * (PIPE + 0.055), y, 0.045], 0.014, DARK, 6));
  }
  return parts;
}

/** 可動ブラケット。原点は柱の中心で、x が線路の側。reach は線路の中心まで、g はトロリ線の振れ。 */
function bracket(reach, g, fine) {
  const wire = reach + g, TOP = 5.82, LOW = 4.96, REST = 5.37, apex = wire + 0.34, sides = fine ? 10 : 5, parts = [];
  parts.push(...band(TOP, fine), ...band(LOW, fine));
  // 上の水平な管と、下から斜めに支える管。どちらも、がいしで柱から絶縁する
  const start = [PIPE + 0.09, LOW + 0.03], end = [apex, TOP - 0.1], l = Math.hypot(end[0] - start[0], end[1] - start[1]), on = (d) => [start[0] + ((end[0] - start[0]) * d) / l, start[1] + ((end[1] - start[1]) * d) / l, 0];
  const size = 0.58;
  parts.push(...insulator([PIPE + 0.09, TOP, 0], [PIPE + 0.09 + size, TOP, 0], fine), ...insulator(on(0), on(size), fine));
  parts.push(rod([PIPE + 0.09 + size, TOP, 0], [apex + 0.04, TOP, 0], 0.03, ZINC, sides), rod(on(size), on(l), 0.034, "#7f8788", sides));
  // 管の先の下に、トロリ線を引く金具を付ける水平な管を吊る。振れの向きで、腕を出す側が変わる
  const out = g > 0 ? -1 : 1, tail = Math.max(0.62, wire + out * 0.95), near = wire - out * 0.28, z = 0.075, slope = (x) => start[1] + ((x - start[0]) * (end[1] - start[1])) / (end[0] - start[0]);
  parts.push(rod([Math.min(tail, near), REST, z], [Math.max(tail, near, wire + 0.3), REST, z], 0.024, ZINC, sides));
  const far = Math.max(tail, wire + 0.3);
  parts.push(plate([apex, TOP, z], [far - 0.05, REST, z], 0.045, 0.012, ZINC));
  const link = Math.min(wire - 0.12, near - 0.02);
  parts.push(plate([link, slope(link), z * 0.5], [link + 0.02, REST, z * 0.5], 0.045, 0.012, ZINC));
  // 曲線引金具。根元の板から、トロリ線へゆるく曲がって下りる
  const root = [tail, REST - 0.2, z], tip = [wire, CONTACT + 0.035, 0], bow = [(root[0] + tip[0]) / 2, (root[1] + tip[1]) / 2 + 0.055, z / 2];
  parts.push(plate([tail, REST + 0.02, z], [tail, REST - 0.22, z], 0.09, 0.016, "#7f8788"));
  parts.push(rod(root, bow, 0.014, "#c9cdce", fine ? 7 : 4), rod(bow, tip, 0.014, "#c9cdce", fine ? 7 : 4));
  if (!fine) return mergeGeometries(parts);
  for (const x of [apex, far - 0.05]) parts.push(rod([x, x === apex ? TOP : REST, -0.03], [x, x === apex ? TOP : REST, z + 0.03], 0.016, DARK, 6));
  parts.push(plate([apex, TOP, -z * 0.6], [far - 0.05, REST, -z * 0.2], 0.045, 0.012, ZINC));
  parts.push(plate([apex - 0.42, TOP - 0.05, 0], [apex + 0.03, TOP - 0.05, 0], 0.07, 0.014, "#8d9496"), plate([apex - 0.05, TOP, 0], [apex + 0.02, TOP - 0.13, 0], 0.1, 0.03, "#7f8788"));
  parts.push(rod([PIPE + 0.1 + size, TOP, 0], [PIPE + 0.12 + size, TOP, 0], 0.032, "#b0392f", 10), rod(on(size + 0.01), on(size + 0.03), 0.036, "#b0392f", 10)); // がいしの端の赤い印
  // 上下の管をつなぐ短い支え
  const brace = PIPE + 0.09 + size + 0.17;
  parts.push(plate([brace, TOP - 0.02, 0.03], [brace - 0.06, slope(brace - 0.06), 0.03], 0.045, 0.012, "#7f8788"));
  for (const [x, y, r] of [[brace, TOP, 0.04], [brace - 0.06, slope(brace - 0.06), 0.044], [wire, TOP, 0.04]]) parts.push(rod([x - 0.03, y, 0], [x + 0.03, y, 0], r, "#7f8788", 10));
  // ちょう架線を載せる受け金
  parts.push(box(0.05, 0.06, 0.05, wire, TOP + 0.05, 0, "#7f8788"));
  for (const s of [1, -1]) parts.push(box(0.018, 0.06, 0.07, wire + s * 0.028, MESSENGER + 0.005, 0, "#7f8788"));
  // トロリ線をつかむイヤーと、金具の黄色い帯
  parts.push(box(0.03, 0.045, 0.07, wire, CONTACT + 0.028, 0, "#8a6a4d"));
  const part = (t) => root.map((v, i) => v + (bow[i] - v) * t);
  parts.push(rod(part(0.12), part(0.24), 0.0165, "#dcb420", 7), rod(root, part(0.12), 0.0165, IRON, 7));
  return mergeGeometries(parts);
}

/** 鎖。x か y の向きの直線に、輪を交互の向きに並べる。 */
function chain(a, b, fine) {
  if (!fine) return [rod(a, b, 0.011, DARK, 4)];
  const from = V(a), way = V(b).sub(from), l = way.length(), count = Math.round(l / 0.062), turn = new THREE.Quaternion().setFromUnitVectors(UP, way.normalize());
  return Array.from({ length: count }, (_, i) => tint(new THREE.TorusGeometry(0.02, 0.0068, 5, 10).scale(1, 1.75, 1).rotateY((i % 2) * Math.PI / 2).translate(0, ((i + 0.5) * l) / count, 0).applyQuaternion(turn).translate(...a), DARK));
}

const PULL = 5.46, HOLD = 2.95; // バランサが架線を引く高さと、柱から架線の端までの距離
/** 架線の端につながる、がいしと、2本の線を束ねる板。 */
const yoke = (fine) => [...insulator([2.12, PULL, 0], [2.74, PULL, 0], fine), plate([2.72, PULL, 0], [2.92, PULL, 0], 0.05, 0.03, DARK), box(0.05, 0.2, 0.02, HOLD - 0.02, PULL, 0, ZINC)];

/** 滑車式バランサ。大きな輪に巻いた鎖の先のおもりで、小さな歯車の鎖が架線をいつも同じ力で引く。x が架線の側。 */
function pulley(fine) {
  const X = 0.95, Y = PULL - 0.11, R = 0.42, parts = [];
  // 輪とスポーク。輪は薄い帯
  parts.push(tint(new THREE.CylinderGeometry(R, R, 0.05, fine ? 40 : 14, 1, true).rotateX(Math.PI / 2).translate(X, Y, 0), ZINC), tint(new THREE.CylinderGeometry(R - 0.012, R - 0.012, 0.05, fine ? 40 : 14, 1, true).scale(-1, 1, 1).rotateX(Math.PI / 2).translate(X, Y, 0), "#8d9496"));
  for (const z of [0.025, -0.025]) parts.push(tint(new THREE.RingGeometry(R - 0.012, R, fine ? 40 : 14).rotateY(z < 0 ? Math.PI : 0).translate(X, Y, z), ZINC));
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.9; parts.push(plate([X + Math.cos(a) * 0.07, Y + Math.sin(a) * 0.07, 0], [X + Math.cos(a) * (R - 0.006), Y + Math.sin(a) * (R - 0.006), 0], 0.045, 0.014, ZINC)); }
  // 柱から輪の軸を支える、2枚ずつの腕
  for (const [y, tip] of [[Y + 0.3, 0.02], [Y - 0.16, 0.14]]) {
    parts.push(...band(y, fine));
    for (const z of [0.085, -0.085]) parts.push(plate([PIPE + 0.03, y, z * 0.5], [PIPE + 0.2, y, z], 0.07, 0.014, "#8d9496"), plate([PIPE + 0.2, y, z], [X + tip, Y + (Y - y) * (tip / X), z], 0.06, 0.014, "#7f8788"));
  }
  parts.push(rod([X, Y, -0.13], [X, Y, 0.13], 0.024, DARK, fine ? 10 : 5), rod([X, Y, -0.065], [X, Y, 0.065], 0.095, "#7f8788", fine ? 18 : 8));
  if (fine) for (let i = 0; i < 14; i++) for (const z of [0.045, -0.045]) { const a = (i / 14) * Math.PI * 2; parts.push(tint(new THREE.BoxGeometry(0.03, 0.024, 0.022).rotateZ(a).translate(X + Math.cos(a) * 0.105, Y + Math.sin(a) * 0.105, z), "#8d9496")); }
  if (fine) parts.push(box(0.12, 0.05, 0.004, 0.55, Y + 0.13, 0.095, "#1c1d1c")); // 銘板
  for (const z of [0.045, -0.045]) parts.push(...chain([X, PULL, z], [2.05, PULL, z], fine));
  parts.push(box(0.14, 0.05, 0.13, 2.08, PULL, 0, DARK), ...yoke(fine));
  // おもりと、揺れを止める案内の棒
  const W = X - R - 0.012, GUIDE = 4.55, FOOT = 1.35, STACK = 3.35;
  parts.push(...chain([W, STACK, 0], [W, Y, 0], fine));
  for (const y of [GUIDE, FOOT]) {
    parts.push(...band(y, fine), plate([PIPE, y, 0.2], [W + 0.27, y, 0.2], 0.05, 0.012, "#8d9496"), plate([PIPE, y, -0.2], [W + 0.27, y, -0.2], 0.05, 0.012, "#8d9496"));
    for (const x of [PIPE + 0.005, W + 0.265]) parts.push(box(0.012, 0.05, 0.41, x, y, 0, "#8d9496"));
  }
  for (const z of [0.2, -0.2]) parts.push(rod([W, FOOT - 0.05, z], [W, GUIDE + 0.08, z], 0.011, ZINC, fine ? 6 : 3));
  if (fine) for (let i = 0; i < 12; i++) parts.push(tint(new THREE.CylinderGeometry(0.165, 0.165, 0.088, 18).translate(W, STACK - 0.1 - i * 0.094, 0), i % 2 ? "#8f908a" : "#9a9b95"));
  else parts.push(rod([W, STACK - 1.18, 0], [W, STACK - 0.05, 0], 0.165, "#95968f", 8));
  return mergeGeometries(parts);
}

/** ばね式バランサ。筒の中のばねで架線を引く。 */
function spring(fine) {
  const sides = fine ? 18 : 7, parts = [...band(PULL, fine), plate([PIPE + 0.05, PULL, 0], [0.24, PULL, 0], 0.06, 0.03, "#7f8788")];
  parts.push(rod([0.23, PULL, 0], [1.1, PULL, 0], 0.064, "#b4babb", sides), rod([1.1, PULL, 0], [1.26, PULL, 0], 0.046, ZINC, sides), rod([1.26, PULL, 0], [2.12, PULL, 0], 0.012, ZINC, 6), ...yoke(fine));
  if (!fine) return mergeGeometries(parts);
  for (const [x, r] of [[0.23, 0.068], [1.09, 0.068]]) parts.push(rod([x - 0.008, PULL, 0], [x + 0.012, PULL, 0], r, "#8d9496", 18));
  parts.push(box(0.05, 0.06, 0.012, 0.94, PULL + 0.085, 0, "#8d9496"), box(0.09, 0.045, 0.006, 0.96, PULL - 0.02, 0.063, "#1c1d1c"), box(0.09, 0.045, 0.006, 0.96, PULL - 0.02, -0.063, "#1c1d1c"));
  for (let i = 0; i < 4; i++) parts.push(box(0.04, 0.008, 0.03, 1.12 + i * 0.04, PULL - 0.075, 0, i % 2 ? "#f0f0ea" : "#b0392f")); // 伸びを読む目盛り
  return mergeGeometries(parts);
}

/** 1間分の架線。x は 0〜1 で、置くときに長さへ伸ばす。drop は、たるみを効かせる割合。tail は、バランサへ向かう端の1間。 */
function wires(fine, tail) {
  const position = [], normal = [], color = [], drop = [], index = [], shade = new THREE.Color();
  const line = (points, r, value, sides, upright) => {
    const base = position.length / 3;
    shade.set(value);
    points.forEach(([t, y, d], i) => { for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2, [c, s] = [Math.cos(a), Math.sin(a)];
      position.push(...(upright ? [t + (c * r) / SPAN, y, s * r] : [t, y + s * r, c * r]));
      normal.push(...(upright ? [c, 0, s] : [0, s, c]));
      color.push(shade.r, shade.g, shade.b);
      drop.push(d);
      if (i) { const p = base + (i - 1) * sides, q = p + sides, n = (k + 1) % sides; index.push(...(upright ? [p + k, q + n, q + k, p + k, p + n, q + n] : [p + k, q + k, q + n, p + k, q + n, p + n])); }
    } });
  };
  const sag = (t) => (tail ? 0 : 4 * t * (1 - t)), PARTS = 10, steps = Array.from({ length: PARTS + 1 }, (_, i) => i / PARTS), sides = fine ? 5 : 3;
  line(steps.map((t) => [t, CONTACT + (tail ? (PULL - 0.08 - CONTACT) * t : 0), 0]), 0.0085, COPPER, sides);
  line(steps.map((t) => [t, MESSENGER + (tail ? (PULL + 0.08 - MESSENGER) * t : 0), sag(t)]), 0.0085, "#7d8384", sides);
  if (!tail) for (let i = 0; i < 10; i++) { // ハンガ。5 m おきにトロリ線を吊る
    const t = (i + 0.5) / 10, d = sag(t);
    line([[t, CONTACT, 0], [t, MESSENGER, d]], 0.004, IRON, 3, true);
    if (!fine) continue;
    line([[t, MESSENGER - 0.035, d], [t, MESSENGER + 0.02, d]], 0.018, "#202223", 6, true); // ちょう架線にかぶせる黒いこま
    line([[t, CONTACT, 0], [t, CONTACT + 0.05, 0]], 0.012, "#7f8788", 5, true); // ハンガイヤー
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, n] of [["position", position, 3], ["normal", normal, 3], ["color", color, 3], ["drop", drop, 1]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
  g.setIndex(index);
  return g;
}

// ---------- 配置 ----------
export class Catenary {
  constructor(world, town, rails) {
    this.arms = []; // { x, y, z, ux, uz, kind }。(ux, uz) は形の x の向き
    this.spans = []; // { a, b, side, arc, sag, tail }
    this.pulls = [];
    this.#nambu(town);
    this.#others(rails);

    const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 }), cable = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide });
    cable.onBeforeCompile = (shader) => { // 曲線に沿う横のふくらみと、たるみ
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 bow;\nattribute float drop;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.z += 4.0 * position.x * (1.0 - position.x) * bow.x;\ntransformed.y -= drop * bow.y;");
    };
    cable.customProgramCacheKey = () => "catenary";
    this.materials = [metal, cable];
    const add = (geometry, material, most) => {
      const mesh = new THREE.InstancedMesh(geometry, material, most);
      if (material === cable) geometry.setAttribute("bow", (mesh.userData.bow = new THREE.InstancedBufferAttribute(new Float32Array(most * 2), 2)));
      mesh.count = 0;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false; // まわりの分だけを入れてある
      world.add(mesh);
      return mesh;
    };
    const pair = (make, material, near, far) => [add(make(true), material, near), add(make(false), material, far)];
    this.meshes = {
      ...Object.fromEntries(REACHES.flatMap((reach, i) => [1, -1].map((s) => [`arm${i}${s}`, pair((fine) => bracket(reach, s * STAGGER, fine), metal, 120, 700)]))),
      pulley: pair(pulley, metal, 12, 60), spring: pair(spring, metal, 12, 60),
      wire: pair((fine) => wires(fine, false), cable, 300, 1600), tail: pair((fine) => wires(fine, true), cable, 40, 160),
    };
    this.matrix = new THREE.Matrix4();
  }

  /** 線路1本分の架線を張る。nodes は支える所と区切りで、{ x, y, z, ux, uz（線路の向き）, arm（支える柱 { x, z, post }）, t }。middle(t) は、途中の線路の中心。 */
  #string(nodes, middle) {
    let since = SECTION / 2;
    const wired = nodes.map((n, i) => {
      const stagger = n.arm === undefined && (i === 0 || i === nodes.length - 1) ? 0 : (n.sign ?? (i % 2 ? 1 : -1)) * STAGGER; // 左が正
      let shift = stagger;
      if (n.arm) {
        const dx = n.x - n.arm.x, dz = n.z - n.arm.z, reach = Math.hypot(dx, dz), ux = dx / reach, uz = dz / reach, way = Math.sign(ux * n.uz - uz * n.ux) || 1; // 線路の左へ向かう腕なら 1
        const k = REACHES.reduce((best, r, j) => (Math.abs(r - reach) < Math.abs(REACHES[best] - reach) ? j : best), 0), scale = reach / REACHES[k];
        shift = stagger * scale;
        this.arms.push({ x: n.arm.x, y: n.y, z: n.arm.z, ux: ux * scale, uz: uz * scale, kind: `arm${k}${Math.sign(stagger * way) || 1}` });
      }
      return { ...n, cx: n.x, cz: n.z, x: n.x + n.uz * shift, z: n.z - n.ux * shift };
    });
    for (let i = 1; i < wired.length; i++) {
      const a = wired[i - 1], b = wired[i], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz);
      if (l < 0.5) continue;
      const side = [-dz / l, dx / l], m = middle((a.t + b.t) / 2); // side は形の z の向き
      this.spans.push({ a, b, side, arc: (m.x - (a.cx + b.cx) / 2) * side[0] + (m.z - (a.cz + b.cz) / 2) * side[1], sag: SAG * Math.min(1.2, (l / SPAN) ** 2), kind: "wire" });
      since++;
      // 引き留め。前後の架線を1間だけ重ね、それぞれの端を柱のバランサで引く
      const same = a.arm?.post && b.arm?.post && ((a.x - a.arm.x) * -dz + (a.z - a.arm.z) * dx) * ((b.x - b.arm.x) * -dz + (b.z - b.arm.z) * dx) > 0;
      if (since < SECTION || !same || l < 35 || l > 60) continue;
      since = 0;
      for (const [from, to, kind] of [[a, b, "pulley"], [b, a, "spring"]]) {
        const ex = from.x - to.arm.x, ez = from.z - to.arm.z, far = Math.hypot(ex, ez), ux = ex / far, uz = ez / far, end = { x: to.arm.x + ux * HOLD, y: to.y, z: to.arm.z + uz * HOLD };
        this.pulls.push({ x: to.arm.x, y: to.y, z: to.arm.z, ux, uz, kind });
        this.spans.push({ a: from, b: end, side: [uz, -ux], arc: 0, sag: 0, kind: "tail" });
      }
    }
  }

  /** 南武線と、その側線。 */
  #nambu(town) {
    const { route, lines } = town, last = Math.floor((route.end + 2.5 - FIRST) / SPAN), high = [], low = [];
    for (let i = 0; i <= last; i++) { high.push(gantry(town, i)); low.push(yardGantry(town, i)); }
    const end = route.end + 2;
    const tracks = [{ d: () => 0, s: [0, end], y: () => 0 }, { d: (s) => lines.downAt(s), s: [0, end], y: (s) => lines.riseAt(s) },
      ...lines.sidings.map((e) => ({ e, d: (s) => lines.extraAt(e, Math.min(e.s.at(-1), Math.max(e.s[0], s))), s: [Math.max(0, e.s[0]), Math.min(end, e.s.at(-1))], y: (s) => { const { deck } = route.at(s); return lines.deckAt(e, s, deck) - deck; } }))];
    for (const { e, d, s: [from, to], y } of tracks) {
      if (to - from < 8) continue;
      const at = (s) => { const p = route.at(s), a = route.angle(s), v = d(s); return { x: p.x + Math.cos(a) * v, y: p.h + y(s), z: p.z - Math.sin(a) * v }; };
      const node = (s, index) => {
        const p = at(s), q = at(Math.min(to, s + 1)), o = at(Math.max(from, s - 1)), l = Math.hypot(q.x - o.x, q.z - o.z), n = { ...p, t: s, ux: (q.x - o.x) / l, uz: (q.z - o.z) / l };
        if (index === undefined) return n;
        const arm = (e?.low && s < e.low[0] ? low : high)[index]?.arms.find((a) => Math.abs(a.d - d(s)) < 0.03), r = route.at(s), a = route.angle(s);
        return { ...n, sign: index % 2 ? 1 : -1, arm: arm && !(e?.low && s >= e.low[0]) ? { x: r.x + Math.cos(a) * arm.mast, z: r.z - Math.sin(a) * arm.mast, post: !arm.drop } : null };
      };
      const nodes = [node(from)];
      for (let i = Math.ceil((from + 1 - FIRST) / SPAN); i * SPAN + FIRST < to - 1; i++) if (i >= 0) nodes.push(node(i * SPAN + FIRST, i));
      nodes.push(node(to));
      this.#string(nodes, at);
    }
  }

  /** ほかの路線。データにある柱を、すぐ横の線路に割り当てる。 */
  #others({ junctions, masts }) {
    const CELL = 8, STEP = 2, REACH = 3.4, cells = new Map(), held = junctions.tracks.map(() => []);
    junctions.tracks.forEach(({ length }, n) => { for (let t = 0; t <= length; t += STEP) {
      const { p, u } = junctions.at(n, t), key = `${Math.floor(p[0] / CELL)},${Math.floor(p[2] / CELL)}`;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push({ n, t, p, u });
    } });
    for (const m of masts) {
      const best = new Map(); // 線路ごとの、いちばん近い点
      for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) for (const q of cells.get(`${Math.floor(m.x / CELL) + i},${Math.floor(m.z / CELL) + k}`) ?? []) {
        const far = Math.hypot(q.p[0] - m.x, q.p[2] - m.z);
        if (far < REACH + 1 && Math.abs(q.p[1] - m.y) < 1.2 && far < (best.get(q.n)?.far ?? 9)) best.set(q.n, { ...q, far });
      }
      const near = [...best.values()].map(({ n, t, p, u }) => { const dx = m.x - p[0], dz = m.z - p[2]; return { n, t: t + dx * u[0] + dz * u[1], g: dx * u[1] - dz * u[0], u }; }).filter(({ g }) => Math.abs(g) > 1.5 && Math.abs(g) < REACH).sort((a, b) => Math.abs(a.g) - Math.abs(b.g));
      const sides = new Set();
      for (const { n, t, g, u } of near) { // 柱の両側で、いちばん近い線路だけを支える
        const facing = Math.sign(g * (Math.abs(u[0]) > 0.2 ? u[0] : -u[1])); // 線路の向きによらない、柱のどちら側か
        if (sides.has(facing) || t < 1 || t > junctions.tracks[n].length - 1) continue;
        sides.add(facing);
        held[n].push({ t, mast: m });
      }
    }
    junctions.tracks.forEach(({ length }, n) => {
      if (length < 8) return;
      const node = (t, arm) => { const { p, u } = junctions.at(n, t); return { x: p[0], y: p[1], z: p[2], ux: u[0], uz: u[1], t, arm }; }, nodes = [node(0)];
      const reach = (t) => { // 柱の無い所は、50 m ほどに区切る
        const from = nodes.at(-1).t, k = Math.ceil((t - from) / 62);
        for (let j = 1; j < k; j++) nodes.push(node(from + ((t - from) * j) / k, null));
      };
      for (const { t, mast } of held[n].sort((a, b) => a.t - b.t)) {
        if (nodes.at(-1).arm && t - nodes.at(-1).t < 12) continue;
        reach(t);
        nodes.push(node(t, { x: mast.x, z: mast.z, post: true }));
      }
      reach(length);
      nodes.push(node(length));
      this.#string(nodes, (t) => { const { p } = junctions.at(n, t); return { x: p[0], z: p[2] }; });
    });
  }

  /** (x, z) は自分の位置。見える範囲だけを描く。 */
  update({ x, z }) {
    if (this.last && Math.hypot(this.last.x - x, this.last.z - z) < 12) return;
    this.last = { x, z };
    const { matrix, meshes } = this;
    for (const mesh of Object.values(meshes).flat()) mesh.count = 0;
    /** 置く先。いっぱいなら null。 */
    const slot = (kind, far) => { const mesh = meshes[kind][far < NEAR ? 0 : 1]; return far < SHOWN && mesh.count < mesh.instanceMatrix.count ? mesh : null; };
    for (const list of [this.arms, this.pulls]) for (const p of list) {
      const mesh = slot(p.kind, Math.hypot(p.x - x, p.z - z));
      if (!mesh) continue;
      const l = Math.hypot(p.ux, p.uz);
      mesh.setMatrixAt(mesh.count++, matrix.set(p.ux, 0, -p.uz / l, p.x, 0, 1, 0, p.y, p.uz, 0, p.ux / l, p.z, 0, 0, 0, 1));
    }
    for (const { a, b, side, arc, sag, kind } of this.spans) {
      const mesh = slot(kind, Math.hypot((a.x + b.x) / 2 - x, (a.z + b.z) / 2 - z));
      if (!mesh) continue;
      mesh.userData.bow.setXY(mesh.count, arc, sag);
      mesh.setMatrixAt(mesh.count++, matrix.set(b.x - a.x, 0, side[0], a.x, b.y - a.y, 1, 0, a.y, b.z - a.z, 0, side[1], a.z, 0, 0, 0, 1));
    }
    for (const mesh of Object.values(meshes).flat()) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.userData.bow) mesh.userData.bow.needsUpdate = true;
    }
  }
}
