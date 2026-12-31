// ホームドア。動かない部分は駅と一緒に作り、扉だけを動かす。長さの単位は m。
// "bar" は横棒のスマートホームドア、"wall" は大きなガラスの扉の従来型、"sky" は京浜東北線の、帯と扉の桟が水色の "wall"、"panel" は小田原線の、白い枠に窓のある幅の広い扉。高さ・すき間・開口は公表値で、そのほかは、
// 点字ブロックの幅 0.3 m を基準に実物の写真（新子安駅・武蔵小杉駅）から測った値。"wall" の箱の奥行きだけは推定。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Builder, MATERIALS } from "./scenery.js?v=90";
import { shadePoints, shadeShapes } from "./shade.js?v=90";
import { chart, overlay, placed } from "./fixtures.js?v=90";
import { BLOCK, EDGE, extrude } from "./blocks.js?v=90";
import { JR } from "./stock.js?v=90";

const TOP = 1.1;
const HALF_DOOR = 0.65, SILL = 1.13, LINTEL = 2.98;
/** face はホームの端から箱の前面まで、deep は箱の奥行き、leaf はホームの端から扉の中心まで、root は扉の奥の端、half は開口の半分（扉1枚が受け持つ幅）。block は、内方線つきのブロックの始まり。 */
const TYPES = { bar: { face: 0.48, deep: 0.164, leaf: 0.398, root: 1.3, half: 1, block: 0.79 }, wall: { face: 0.4, deep: 0.24, leaf: 0.29, root: 1.06, half: 1, block: 0.737 }, panel: { face: 0.42, deep: 0.3, leaf: 0.27, root: 1.21, half: 1.15, block: 0.757 } };
TYPES.sky = TYPES.wall;
/** ホームの端から、内方線つきのブロックまで。ホームドアの無い駅は、縁から 0.8 m。 */
export const blockAt = (station) => TYPES[station.doors]?.block ?? 0.8;
/** 中心が middle の、cars 両の列車の扉の位置。stock は車両の寸法 (stock.js)。両端の車両は、運転台寄りの扉だけ中央に近い。 */
export const centers = (middle, cars = 6, { long, plain, lead } = JR) => Array.from({ length: cars }, (_, car) => (car === 0 ? lead.doors.map((d) => -d).reverse() : car === cars - 1 ? lead.doors : plain.doors).map((d) => middle + (car - (cars - 1) / 2) * long + d)).flat();
/** その面に止まる列車の中心（駅の中心から）。 */
export const stopOf = (station, spec) => (spec[0] === "down" ? station.down : 0);

// ---------- 札 ----------
const SKY = "#2ba9e0", WHITE = "#dcdedd", YELLOW = "#e8c60e", ALLOY = "#b4b9ba", RUBBER = "#1d1f21";
const GOTHIC = '"BIZ UDPGothic", "Yu Gothic", sans-serif';
const SHEET = [2048, 2048];
// 号車とドアの番号の札（10両 × 4 か所）、注意書き、指をはさむ注意の札、点検口、鍵穴
const PLACES = { notice: [0, 660, 256, 128], hand: [270, 660, 128, 160], hatch: [420, 660, 368, 333], lock: [800, 660, 96, 96], step: [910, 660, 400, 66], watch: [910, 736, 400, 66], rules: [1330, 660, 384, 324], arrows: [910, 820, 300, 30] };
const TALL = 100, ROWS = { 10: 1040, 8: 1540 }; // 小田原線の号車の札。10両編成のものと8両編成のもの
const labels = new THREE.CanvasTexture((() => {
  const canvas = document.createElement("canvas"), g = canvas.getContext("2d");
  [canvas.width, canvas.height] = SHEET;
  const fill = (color, ...r) => { g.fillStyle = color; g.fillRect(...r); };
  const text = (value, x, y, size, color, align = "center", width) => { Object.assign(g, { fillStyle: color, font: `bold ${size}px ${GOTHIC}`, textAlign: align, textBaseline: "alphabetic" }); g.fillText(value, x, y, width); };
  const ban = (x, y, r) => { // 赤い丸に斜線の、手をはさむ注意
    Object.assign(g, { strokeStyle: "#c5262c", lineWidth: r * 0.17 });
    fill("#3a3d40", x - r * 0.3, y - r * 0.35, r * 0.6, r * 0.8);
    for (let i = 0; i < 4; i++) fill("#3a3d40", x - r * 0.3 + i * r * 0.16, y - r * 0.6, r * 0.11, r * 0.4);
    g.beginPath(); g.arc(x, y, r, 0, 7); g.moveTo(x - r * 0.7, y - r * 0.7); g.lineTo(x + r * 0.7, y + r * 0.7); g.stroke();
  };
  fill("#ffffff", 0, 0, ...SHEET);
  for (let car = 0; car < 10; car++) for (let door = 0; door < 4; door++) {
    const n = car * 4 + door, x = (n % 8) * 256, y = Math.floor(n / 8) * 128;
    fill("#57545a", x, y, 256, 128);
    text(String(car + 1), x + 44, y + 84, 74, "#fff", "center", 60);
    text("号車", x + 76, y + 84, 28, "#fff", "left");
    text(String(door + 1), x + 160, y + 84, 74, "#fff");
    text("番ドア", x + 182, y + 84, 24, "#fff", "left");
  }
  { const [x, y] = PLACES.notice; ban(x + 46, y + 62, 34); ["ドアにご注意ください", "寄りかからないでください", "物を立てかけないでください"].forEach((line, i) => text(line, x + 90, y + 40 + i * 30, 15, "#26292c", "left", 160)); }
  { const [x, y] = PLACES.hand; ban(x + 64, y + 60, 44); text("ドアにご注意", x + 64, y + 130, 19, "#26292c", "center", 120); text("Watch the doors", x + 64, y + 150, 13, "#26292c", "center", 120); }
  { const [x, y, w, h] = PLACES.hatch; Object.assign(g, { strokeStyle: "#5c6164", lineWidth: 4 }); g.beginPath(); g.roundRect(x + 4, y + 4, w - 8, h - 8, 22); g.stroke(); }
  { const [x, y, w] = PLACES.lock; for (const [r, color] of [[44, "#777b7e"], [38, "#c3c7c9"], [22, "#8a8f92"], [14, "#d5d8d9"]]) { g.fillStyle = color; g.beginPath(); g.arc(x + w / 2, y + w / 2, r, 0, 7); g.fill(); } fill("#303335", x + w / 2 - 3, y + w / 2 - 11, 6, 22); }
  // ---- 小田原線 ----
  const round = (x, y, w, h, r, color) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  const warn = (x, y, s) => { g.fillStyle = "#f2c51b"; g.strokeStyle = "#26292c"; g.lineWidth = s * 0.07; g.lineJoin = "round"; g.beginPath(); g.moveTo(x, y - s * 0.5); g.lineTo(x + s * 0.56, y + s * 0.45); g.lineTo(x - s * 0.56, y + s * 0.45); g.closePath(); g.fill(); g.stroke(); text("!", x, y + s * 0.36, s * 0.72, "#26292c"); };
  for (const [cars, top] of Object.entries(ROWS)) for (let n = 0; n < cars * 4; n++) {
    const x = (n % 8) * 256, y = top + Math.floor(n / 8) * TALL;
    fill("#26303a", x, y, 256, TALL);
    round(x + 12, y + 10, 56, 80, 6, "#e8f3f8");
    text(cars, x + 40, y + 52, 44, "#1b86c2", "center", 48); text("両編成", x + 40, y + 78, 16, "#1b86c2", "center", 50);
    text(String(Math.floor(n / 4) + 1), x + 112, y + 68, 72, "#fff", "center", 66); text("号車", x + 136, y + 92, 17, "#fff");
    text(`-${(n % 4) + 1}`, x + 194, y + 68, 62, "#fff"); text("番ドア", x + 214, y + 92, 17, "#fff");
  }
  for (const [name, words] of [["step", "あしもとちゅうい"], ["watch", "Watch your step"]]) { const [x, y, w, h] = PLACES[name]; fill("#f7f7f5", x, y, w, h); warn(x + 38, y + 33, 42); text(words, x + 74, y + 45, 36, "#26292c", "left", 312); }
  { const [x, y, w, h] = PLACES.rules; fill("#26303a", x, y, w, h); fill("#f7f7f5", x, y, w, 88); warn(x + 44, y + 46, 58); text("はさまれないよう", x + 84, y + 38, 27, "#26292c", "left"); text("ごちゅういください", x + 84, y + 72, 27, "#26292c", "left");
    ["かけこまない", "のりださない", "たてかけない", "たちいらない"].forEach((line, i) => { const cy = y + 118 + i * 56; round(x + 18, cy - 23, 46, 46, 23, "#f7f7f5"); ban(x + 41, cy, 18); text(line, x + 84, cy + 10, 28, "#fff", "left"); }); }
  { const [x, y, w, h] = PLACES.arrows; fill("#2b2f33", x, y, w, h); for (const k of [0, 1]) { fill("#dfe2e2", x + 40 + k * 150, y + 12, 60, 6); fill("#dfe2e2", x + 20 + k * 150, y + 8, 14, 14); } }
  return canvas;
})());
labels.colorSpace = THREE.SRGBColorSpace;
labels.anisotropy = 8;
MATERIALS.labels = new THREE.MeshStandardMaterial({ map: labels, vertexColors: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });

// ---------- 動かない部分 ----------
/** bare なら、面に貼った薄い物を省く（陰影を焼くときの形）。 */
export function fixedDoors(b, station, spec, edge, inward, p, cars, stock = JR, bare = false) {
  if (!station.doors) return; // ホームドアの無い駅
  const bar = station.doors === "bar", panel = station.doors === "panel", sky = station.doors === "sky", type = TYPES[station.doors], HALF = type.half;
  const each = stock.plain.doors.length, places = centers(stopOf(station, spec), cars, stock).map((z, i) => ({ z, i })).filter(({ z }) => z > p.from + 2 && z < p.to - 2);
  /** ホームの端から d0〜d1、高さ y0〜y1（ホームの床から）、z0〜z1 の、縁に沿う部材。 */
  const run = (d0, d1, y0, y1, z0, z1, tint, kind = "fixture") => { if (z1 - z0 > 0.02) b.ribbon(TOP + y0, y1 - y0, z0, z1, (z) => edge(z) + inward * (inward < 0 ? d0 : d1), (z) => edge(z) + inward * (inward < 0 ? d1 : d0), tint, { kind, caps: true, under: true }); };
  /** 前面に貼る札。中心 z、高さ y0〜y1。表はホームの側。 */
  const label = (z, wide, y0, y1, [u, v, w, h], tint = "#ffffff", d = type.face + 0.002) => {
    if (bare) return;
    const x = edge(z) + inward * d, s = inward, q = [[x, TOP + y0, z + s * wide / 2], [x, TOP + y0, z - s * wide / 2], [x, TOP + y1, z - s * wide / 2], [x, TOP + y1, z + s * wide / 2]];
    const [u0, u1, v0, v1] = [u / SHEET[0], (u + w) / SHEET[0], 1 - (v + h) / SHEET[1], 1 - v / SHEET[1]], uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], order = [0, 1, 2, 0, 2, 3];
    b.face("labels", order.map((i) => q[i]), [s, 0, 0], order.map((i) => uv[i]), tint);
  };
  /** 番号の札。1号車は川崎・横浜の側、1番ドアもその側から数える。 */
  const plate = (i) => { const n = (cars - 1 - Math.floor(i / each)) * 4 + (each - 1 - (i % each)); return [(n % 8) * 256, Math.floor(n / 8) * 128, 256, 128]; };
  const front = type.face, back = front - type.deep, snap = (z) => Math.round(z / BLOCK) * BLOCK;

  for (const { z } of places) { // 扉の前だけ、溝ぶたと、点状ブロックの列が増える
    const [from, to] = [snap(z - HALF + 0.1), snap(z + HALF - 0.1)], deep = type.block - BLOCK;
    const floor = (d0, d1, skin) => b.ribbon(TOP, 0.016, from, to, (at) => edge(at) + inward * (inward < 0 ? d0 : d1), (at) => edge(at) + inward * (inward < 0 ? d1 : d0), "#ffffff", { skin, size: BLOCK, side: "#7f7a6a" });
    floor(0.02, deep, "drain");
    floor(deep, type.block, "tactile");
  }

  if (bar) for (const { z, i } of places) for (const s of [-1, 1]) {
    // 扉の出る側が低い肩、奥が高い柱の、白い箱。上の面はホームの側へ下がる
    const x = edge(z + s * 1.3), at = (d) => z + s * (HALF + 0.545 - d);
    const shape = [[0, 0], [0.545, 0], [0.545, 0.683], [0.285, 0.751], [0.285, 1.2], [0, 1.2]].map(([d, y]) => [at(d), TOP + y]);
    const from = placed(b);
    extrude(b, shape, x + inward * back, x + inward * front, ["fixture", WHITE], ["fixture", WHITE], { lean: [0, 0, 0, 0, -0.056, -0.056] });
    chart(b, from, (px, y, pz, [nx, , nz]) => {
      const d = HALF + 0.545 - Math.abs(pz - z), v = 1 - (y - TOP) / 1.2;
      if (Math.abs(nx) > 0.6) return [nx * inward > 0 ? "barFront" : "barBack", d / 0.545, v];
      return Math.abs(nz) > 0.8 ? [nz * s < 0 ? "barSlot" : "barSide", ((px - x) * inward - back) / type.deep, v] : null;
    });
    label(at(0.27), 0.406, 0.055, 0.423, PLACES.hatch, WHITE);
    label(at(0.142), 0.243, 0.921, 1.047, plate(i));
    label(at(0.142), 0.243, 0.806, 0.92, PLACES.notice);
    label(at(0.49), 0.036, 0.6, 0.636, PLACES.lock);
    label(at(0.2), 0.036, 0.49, 0.526, PLACES.lock);
    b.box(x + inward * (back - 0.015), TOP + 0.52, at(0.5), 0.03, 0.12, 0.07, YELLOW); // 線路の側の、ゴムの突起
    b.box(edge(z + s * 1.16) + inward * front, TOP + 0.33, at(0.545 + 0.004), 0.02, 0.12, 0.012, YELLOW);
  }

  // 箱と箱の間
  let last = p.from + 1, before = -1; // before は、1つ前の扉の番号
  const middle = type.leaf;
  for (const { z, i } of [...places, { z: p.to - 1 + (bar ? 1.545 : HALF), i: -1 }]) {
    const next = z - (bar ? 1.545 : HALF), length = next - last;
    // 端から REACH までは、焼いた絵に合わせて分ける。その間は、長い箱だけ、カーブに沿うように分ける
    const inner = Math.max(1, Math.round(length / 5)), along = (at) => Math.min(at - last, next - at) / REACH;
    const cuts = length > REACH * 2 ? [last, ...Array.from({ length: inner + 1 }, (_, k) => last + REACH + ((length - REACH * 2) * k) / inner), next] : [last, (last + next) / 2, next];
    if (length > 0.1 && bar) { // 扉が引き込まれる、上の桁と板。下は空いている
      const from = placed(b);
      cuts.slice(1).forEach((c, k) => {
        run(middle - 0.045, middle + 0.045, 0.998, 1.112, cuts[k], c, WHITE);
        run(middle - 0.035, middle + 0.035, 0.312, 0.72, cuts[k], c, WHITE);
      });
      chart(b, from, (x, y, at, [nx]) => (Math.abs(nx) > 0.6 ? [nx * inward > 0 ? "beamFront" : "beamBack", along(at), 1 - (y - TOP) / 1.2] : null));
      if (length > 3) for (let at = last + 1.5; at < next - 0.8; at += 1.8) b.box(edge(at) + inward * middle, TOP, at, 0.1, 1.1, 0.1, WHITE);
    } else if (length > 0.1) { // 上の面が手前へ下がる、白い箱。前面に黄色い帯と、番号の札
      const parts = cuts.length - 1, from = placed(b), look = panel ? "panel" : "wall";
      for (let k = 0; k < parts; k++) {
        const [a, c] = [cuts[k], cuts[k + 1]], side = (d) => [edge(a) + inward * d, edge(c) + inward * d], [bx, by] = side(back), [fx, fy] = side(front);
        const quad = (q, n, tint = WHITE) => { const e = [q[0], q[1], q[2], q[0], q[2], q[3]], u = q[1].map((v, j) => v - q[0][j]), w = q[2].map((v, j) => v - q[0][j]), up = (u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2] > 0; b.face("fixture", up ? e : e.toReversed(), n, null, tint); };
        const [l, h, r] = [TOP, TOP + (panel ? 1.215 : 1.264), TOP + 1.3]; // 前面の上端と、奥の上端
        quad([[fx, l, a], [fy, l, c], [fy, h, c], [fx, h, a]], [inward, 0, 0]);
        quad([[bx, l, a], [by, l, c], [by, r, c], [bx, r, a]], [-inward, 0, 0]);
        quad([[fx, h, a], [fy, h, c], [fy + (by - fy) * 0.37, r, c], [fx + (bx - fx) * 0.37, r, a]], [inward * 0.38, 0.925, 0]);
        quad([[fx + (bx - fx) * 0.37, r, a], [fy + (by - fy) * 0.37, r, c], [by, r, c], [bx, r, a]], [0, 1, 0]);
        if (length > 1.2 && !panel && !bare) { // 帯
          const [m, n] = [a + (k ? 0 : 0.035), c - (k === parts - 1 ? 0.035 : 0)], [mx, nx] = [m, n].map((at) => edge(at) + inward * (front + 0.002));
          const low = l + (sky ? 1.085 : 1.1);
          quad([[mx, low, m], [nx, low, n], [nx, l + 1.2, n], [mx, l + 1.2, m]], [inward, 0, 0], sky ? SKY : YELLOW);
        }
        for (const [f, g, at, s] of [[fx, bx, a, -1], [fy, by, c, 1]]) {
          if (at !== last && at !== next) continue;
          const o = f + (g - f) * 0.37;
          quad([[f, l, at], [g, l, at], [g, h, at], [f, h, at]], [0, 0, s]);
          quad([[f, h, at], [g, h, at], [g, r, at], [o, r, at]], [0, 0, s]);
        }
      }
      const f = front - 0.01, seam = (at) => bare || run(f, front + 0.0015, 0.02, 1.25, at - 0.0025, at + 0.0025, "#54585b");
      if (!bare) run(f, front + 0.001, 0, 0.03, last, next, "#8e9292", "enamel");
      if (panel) { // 扉の右の箱に号車の札、左の箱に注意書き。左右はホームから見た向き
        const [right, left] = inward > 0 ? [[next, -1, i], [last, 1, before]] : [[last, 1, before], [next, -1, i]], wide = length > 1.1;
        for (const at of [last, next]) if (length > 0.4) label(at + (at === last ? 0.12 : -0.12), 0.034, 0.93, 0.964, PLACES.lock, "#ffffff", front + 0.004);
        if (length > 2) seam((last + next) / 2);
        const n = (door) => (cars - 1 - Math.floor(door / 4)) * 4 + (3 - (door % 4)), spot = (door, top) => [(n(door) % 8) * 256, top + Math.floor(n(door) / 8) * TALL, 256, TALL];
        if (right[2] >= 0) { label(right[0] + right[1] * 0.19, 0.256, 0.79, 0.89, spot(right[2], ROWS[10])); if (n(right[2]) < 32) label(right[0] + right[1] * 0.19, 0.256, 0.665, 0.765, spot(right[2], ROWS[8])); }
        if (left[2] >= 0 && wide) label(left[0] + left[1] * 0.3, 0.36, 0.585, 0.889, PLACES.rules);
      } else if (length > 1.2) {
        for (const at of [last + 0.033, next - 0.033, last + length / 3, next - length / 3]) seam(at);
        for (const at of [last + 0.1, next - 0.1]) label(at, 0.036, 1.128, 1.164, PLACES.lock, "#ffffff", front + 0.005);
        // 番号の札は、ホームから見て扉の左にある箱の、扉寄り
        const door = inward > 0 ? before : i, place = inward > 0 ? last + 0.253 : next - 0.253;
        if (door >= 0) { label(place, 0.313, 0.916, 1.072, plate(door)); label(place, 0.313, 0.77, 0.914, PLACES.notice); }
        if (sky) { const at = inward > 0 ? next - 0.25 : last + 0.25; label(at, 0.25, 0.7, 0.87, PLACES.hatch, WHITE); label(at, 0.034, 0.768, 0.802, PLACES.lock, "#ffffff", front + 0.004); } // 点検口
      }
      chart(b, from, (x, y, at, [nx, , nz]) => {
        const v = 1 - (y - TOP) / 1.3;
        if (Math.abs(nx) > 0.6) return [look + (nx * inward > 0 ? "Front" : "Back"), along(at), v];
        return Math.abs(nz) > 0.6 ? [`${look}End`, ((x - edge(at)) * inward - back) / type.deep, v] : null;
      });
    }
    last = z + (bar ? 1.545 : HALF);
    before = i;
  }

  // 足元の床に落ちる陰り。扉の中心からの距離で引く
  const wide = bar ? 2.1 : panel ? 1.75 : 1.6, name = bar ? "barFloor" : panel ? "panelFloor" : "wallFloor", d0 = 0.02, d1 = front + 0.4, y = TOP + 0.018;
  places.forEach(({ z }, k) => {
    for (const s of [-1, 1]) {
      const other = places[k + s]?.z, room = Math.abs((other === undefined ? (s < 0 ? p.from + 1 : p.to - 1) : (z + other) / 2) - z), at = (t, d) => [edge(z + s * t) + inward * d, y, z + s * t];
      const end = Math.min(wide, room), foot = bar ? HALF + 0.545 : end, put = (a, c, e, f) => { // 箱の下は空ける。重ねる順の都合で、箱の下端に透けるため
        const [v, w] = [e, f].map((d) => (d - d0) / (d1 - d0));
        if (c - a > 0.02) overlay(b, name, [at(a, e), at(c, e), at(c, f), at(a, f)], [0, 1, 0], [[a / wide, v], [c / wide, v], [c / wide, w], [a / wide, w]]);
      };
      put(0, HALF, d0, d1);
      for (const [a, c] of bar ? [[HALF, foot]] : [[HALF, end], [wide, room]]) { put(a, c, d0, back); put(a, c, front, d1); }
      if (bar) { put(foot, end, d0, d1); put(wide, room, d0, d1); }
    }
  });
}
const REACH = 0.6; // 焼いた絵が受け持つ、端からの長さ (m)
/** 陰影を焼くための、まっすぐなホームの見本。[ホームドアの部材, 扉]。足元の高さは TOP。 */
export function gateSample(kind) {
  const b = new Builder(), doors = [-2.47, 2.47], { leaf: d } = TYPES[kind];
  fixedDoors(b, { doors: kind, down: 0, name: "" }, ["up", 0], () => 0, 1, { from: -9, to: 9 }, 1, { long: 20, plain: { doors }, lead: { doors } }, true);
  return [b, doors.flatMap((z) => [0, Math.PI].map((turn) => leaves()[kind][0].clone().rotateY(turn).translate(d, TOP, z)))];
}

const NOTCH = [0, 0.04, 0.12, 0.3, 1];
/** 扉1枚の形。z = 0 が2枚の合わさる先端で、root まで伸びる。[不透明の部分, ガラス]。 */
function leaf(kind) {
  const { root } = TYPES[kind], signs = [], solid = [], glass = [];
  const add = (z0, z1, y0, y1, thick, value, list = solid) => {
    const long = z1 - z0, tall = y1 - y0, box = new THREE.BoxGeometry(thick, tall, long, 1, tall > 0.3 ? 4 : 1, long > 0.5 ? 4 : 1), { position: p } = box.attributes;
    if (long > 0.5) for (let i = 0; i < p.count; i++) p.setZ(i, (NOTCH[Math.round((p.getZ(i) / long + 0.5) * 4)] - 0.5) * long); // 継ぎ目の近くを細かく分け、焼いた暗さを頂点に持たせる
    const g = box.translate(0, (y0 + y1) / 2, (z0 + z1) / 2).toNonIndexed(), c = new THREE.Color(value);
    g.deleteAttribute("uv");
    g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
    list.push(g);
  };
  if (kind === "bar") {
    add(0.012, root, 1.075, 1.1, 0.05, ALLOY); // 上の棒は、上半分がアルミ、下半分が黄色
    add(0.012, root, 1.05, 1.075, 0.052, YELLOW);
    add(0.06, root, 0.515, 0.688, 0.03, ALLOY);
    add(0.06, root, 0.594, 0.598, 0.032, "#7d8385");
    add(0.012, root, 0.37, 0.425, 0.05, ALLOY);
    add(0.012, 0.074, 0.425, 1.05, 0.046, ALLOY); // 先端の縦の棒と、黒いゴム
    add(0, 0.013, 0.37, 1.1, 0.052, RUBBER);
  } else if (kind === "panel") { // 白い枠の中に窓、下は板。継ぎ目の細い線まで写す
    const PALE = "#e6e6e2", LINE = "#b9bbb8";
    add(0.024, root, 0.05, 0.53, 0.05, PALE);
    add(0.024, root, 1.02, 1.15, 0.05, PALE);
    add(0.024, 0.13, 0.53, 1.02, 0.05, PALE);
    add(1.05, root, 0.53, 1.02, 0.05, PALE);
    for (const y of [0.1, 0.455, 0.527, 1.1]) add(0.024, root, y, y + 0.003, 0.052, LINE);
    for (const z of [0.07, 1.1]) add(z, z + 0.003, 0.1, z > 1 ? 0.455 : 1.1, 0.0515, LINE);
    add(0, 0.026, 0.05, 1.15, 0.056, RUBBER);
    add(0.13, 1.05, 0.53, 1.02, 0.014, "#ffffff", glass);
    for (const [name, s] of [["step", 1], ["watch", -1]]) { // ホームから見て左の扉は +x の面、右の扉は -x の面がホームの側になる
      const [x, y, w, h] = PLACES[name], g = new THREE.PlaneGeometry(0.375, 0.062).rotateY((s * Math.PI) / 2).translate(s * 0.0085, 0.937, 0.36).toNonIndexed(), { uv, position } = g.attributes;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * w) / SHEET[0], 1 - (y + (1 - uv.getY(i)) * h) / SHEET[1]);
      g.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(position.count * 3).fill(1), 3));
      signs.push(g);
    }
  } else {
    const rail = kind === "sky" ? SKY : WHITE;
    add(0.028, root, 1.085, 1.2, 0.05, rail);
    add(0.028, root, 1.048, 1.085, 0.044, ALLOY);
    add(0.028, root, 0.255, 0.297, 0.044, ALLOY);
    add(0.028, root, 0.15, 0.255, 0.05, rail);
    add(0.028, 0.051, 0.15, 1.18, 0.048, ALLOY);
    add(0, 0.028, 0.15, 1.2, 0.054, RUBBER);
    add(0.051, root, 0.297, 1.048, 0.012, "#ffffff", glass);
  }
  return [mergeGeometries(solid), glass[0] ?? null, signs.length ? mergeGeometries(signs) : null];
}

let made = null;
/** 種類ごとの扉。どの路線でも同じ形を使い回す。 */
export function leaves() {
  if (!made) {
    made = Object.fromEntries(["bar", "wall", "panel", "sky"].map((kind) => [kind, leaf(kind)]));
    shadeShapes(Object.values(made).map(([solid]) => solid), "data/gate-shade.bin");
  }
  return made;
}

export class Gates {
  constructor(world, route, lines) {
    this.material = shadePoints(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38 }));
    this.glass = new THREE.MeshStandardMaterial({ color: "#8fa3a3", roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.24, depthWrite: false });
    this.materials = [this.material, this.glass];
    const shapes = leaves(), dummy = new THREE.Object3D();
    this.sets = [];
    for (const station of lines.stations) for (const p of station.platforms) for (const [spec, inward] of [[p.left, -1], [p.right, 1]]) {
      if (typeof spec === "number" || (lines.look && spec[0] === "within") || !station.doors) continue;
      const list = [];
      for (const z of centers(stopOf(station, spec), lines.cars, lines.stock)) {
        if (z < p.from + 2 || z > p.to - 2) continue;
        const s = station.middle + z, d = lines.edge(spec, s) + inward * TYPES[station.doors].leaf, pose = route.at(s), angle = route.angle(s);
        for (const side of [-1, 1]) list.push({ x: pose.x + Math.cos(angle) * d, y: pose.h + TOP, z: pose.z - Math.sin(angle) * d, angle, side });
      }
      const meshes = shapes[station.doors].map((shape, i) => {
        if (!shape) return null;
        const mesh = new THREE.InstancedMesh(shape, [this.material, this.glass, MATERIALS.labels][i], lines.cars * 8);
        mesh.count = list.length;
        mesh.castShadow = !i;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        if (i === 2) mesh.renderOrder = 1; // ガラスに貼った札
        world.add(mesh);
        return mesh;
      }).filter(Boolean);
      this.sets.push({ meshes, leaves: list, half: TYPES[station.doors].half, station, track: spec[0], open: 0, shown: -1, goal: 0 });
    }
    this.dummy = dummy;
  }

  /** (x, z) の近くの、閉じている扉。half は長さの半分。 */
  closed(x, z) {
    const list = [];
    for (const { meshes, leaves, open, half } of this.sets) if (meshes[0].visible && open < 0.5) for (const f of leaves) {
      const along = (f.side * half) / 2, cx = f.x + Math.sin(f.angle) * along, cz = f.z + Math.cos(f.angle) * along;
      if (Math.abs(cx - x) < 2 && Math.abs(cz - z) < 2) list.push({ x: cx, y: f.y, z: cz, angle: f.angle, half: half / 2 });
    }
    return list;
  }

  /** wanted(station, track) は、いま開いているべきか。 */
  update(position, dt, wanted) {
    for (const set of this.sets) {
      const visible = Math.abs(set.station.middle - position) < 420;
      for (const mesh of set.meshes) mesh.visible = visible;
      if (!visible) continue;
      const goal = set.track === "x" ? 0 : wanted(set.station, set.track) ? 1 : 0;
      set.open += THREE.MathUtils.clamp(goal - set.open, -dt / 2.2, dt / 2.2);
      if (set.open === set.shown) continue;
      set.shown = set.open;
      const slide = THREE.MathUtils.smoothstep(set.open, 0, 1) * (set.half - 0.045); // 開ききっても、先端は箱から少し出ている
      set.leaves.forEach((leaf, i) => {
        const along = leaf.side * slide;
        this.dummy.position.set(leaf.x + Math.sin(leaf.angle) * along, leaf.y, leaf.z + Math.cos(leaf.angle) * along);
        this.dummy.rotation.y = leaf.angle + (leaf.side < 0 ? Math.PI : 0);
        this.dummy.updateMatrix();
        for (const mesh of set.meshes) mesh.setMatrixAt(i, this.dummy.matrix);
      });
      for (const mesh of set.meshes) mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

/** 車体の形から扉を分ける。頂点は元のものを使い回し、片側の扉を抜いた車体と、扉だけの三角形を作る。 */
const split = new Map();
function parts(geometry, doors) {
  if (split.has(geometry)) return split.get(geometry);
  const { position } = geometry.attributes, index = geometry.index?.array ?? Uint32Array.from({ length: position.count }, (_, i) => i);
  const body = { 1: [], [-1]: [] }, leaves = { 1: [], [-1]: [] };
  for (let i = 0; i < index.length; i += 3) {
    const t = [index[i], index[i + 1], index[i + 2]], z = t.map((v) => position.getZ(v)), side = Math.sign(position.getX(t[0]));
    let door = null;
    if (t.every((v) => position.getX(v) * side > 1.2 && position.getY(v) > SILL - 0.01 && position.getY(v) < LINTEL + 0.01)) {
      const y = t.map((v) => position.getY(v)), frame = Math.min(...y) > LINTEL - 0.012 || Math.max(...y) < SILL + 0.006; // 上下の枠は動かない
      if (!frame) door = doors.find((c) => z.every((v) => Math.abs(v - c) < HALF_DOOR + 0.01)) ?? null;
    }
    for (const s of [1, -1]) if (door === null || s !== side) body[s].push(...t);
    if (door !== null) for (const half of [1, -1]) { // 左右の扉の境で切り分け、戸袋の側の端 jamb へ引き込む
      const jamb = door + half * HALF_DOOR, cut = [], d = z.map((v) => (v - door) * half);
      for (let k = 0; k < 3; k++) { // 頂点は [元の頂点 a, b, a から b への割合]
        const n = (k + 1) % 3;
        if (d[k] >= 0) cut.push([t[k], t[k], 0]);
        if (d[k] * d[n] < 0) cut.push([t[k], t[n], d[k] / (d[k] - d[n])]);
      }
      for (let k = 2; k < cut.length; k++) for (const v of [cut[0], cut[k - 1], cut[k]]) leaves[side].push([...v, jamb]);
    }
  }
  const made = leaves[1].length || leaves[-1].length ? {} : null;
  if (made) for (const s of [1, -1]) {
    const open = new THREE.BufferGeometry();
    for (const name in geometry.attributes) open.setAttribute(name, geometry.attributes[name]);
    open.setIndex(body[s]);
    open.boundingSphere = geometry.boundingSphere;
    made[s] = { open, leaves: leaves[s] };
  }
  split.set(geometry, made);
  return made;
}
/** 1両のある面の、扉だけの形。 */
function doorLeaves(geometry, leaves) {
  const out = new THREE.BufferGeometry();
  for (const name in geometry.attributes) {
    const from = geometry.attributes[name], to = new THREE.Float32BufferAttribute(leaves.length * from.itemSize, from.itemSize);
    leaves.forEach(([a, c, t], i) => { for (let k = 0; k < from.itemSize; k++) to.setComponent(i, k, from.getComponent(a, k) * (1 - t) + from.getComponent(c, k) * t); });
    out.setAttribute(name, to);
  }
  out.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2, 0), 9);
  const home = Array.from(leaves, (_, i) => out.attributes.position.getZ(i));
  return [out, (width) => {
    const { position } = out.attributes;
    leaves.forEach(([, , , jamb], i) => position.setZ(i, jamb + (home[i] - jamb) * (1 - width)));
    position.needsUpdate = true;
  }];
}

/** 車両の扉を動かす。node は車両、base はその元の向き。stock は車両の寸法。返す関数の side は列車の向きで見た左右、width は 0（閉）〜1（開）。 */
export function doorways(node, base, stock = JR) {
  const turned = new THREE.Vector3(1, 0, 0).applyQuaternion(base).x < 0 ? -1 : 1, lead = /^Car[16]$/.test(node.name);
  const panels = [];
  node.children.filter((o) => o.isMesh).forEach((mesh) => {
    const made = parts(mesh.geometry, (lead ? stock.lead : stock.plain).doors);
    if (made) panels.push({ mesh, whole: mesh.geometry, made, moving: {} });
  });
  const shown = { 1: 0, [-1]: 0 };
  return (side, width) => {
    for (const s of [1, -1]) {
      const w = s === side && width > 0.005 ? width : 0, local = s * turned;
      if (w === shown[s]) continue;
      shown[s] = w;
      for (const p of panels) {
        if (!p.made[local].leaves.length) continue;
        if (w && !p.moving[local]) {
          const [geometry, slide] = doorLeaves(p.whole, p.made[local].leaves), mesh = new THREE.Mesh(geometry, p.mesh.material);
          mesh.receiveShadow = true;
          mesh.renderOrder = p.mesh.renderOrder;
          node.add(mesh);
          p.moving[local] = { mesh, slide };
        }
        p.mesh.geometry = shown[1] ? p.made[turned].open : shown[-1] ? p.made[-turned].open : p.whole;
        const moving = p.moving[local];
        if (moving) {
          moving.mesh.visible = w > 0 && w < 0.97; // 開ききった扉は戸袋の中
          if (moving.mesh.visible) moving.slide(w);
        }
      }
    }
  };
}
