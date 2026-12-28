// 街の形。道に沿って敷地を並べ、家・店・集合住宅・電柱・電線・小物を置く。
import * as THREE from "three/webgpu";
import { Kit, random } from "./kit.js";

export const START = -20, END = 125, ROAD = 2.6, EDGE = 3.05;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const heading = s => .5 * smooth(44, 100, s);
const table = [];
for (let s = START - 10, x = 0, z = -(START - 10); s <= END + 40; s += .5) {
  table.push([x, z]);
  const h = heading(s + .25);
  x += Math.sin(h) * .5; z -= Math.cos(h) * .5;
}
const zero = table[20 - 2 * (START - 10) - 20][0];
export function place(s, t = 0) {
  const f = Math.max(0, Math.min(table.length - 1.001, (s - START + 10) * 2)), i = Math.floor(f), k = f - i, h = heading(s);
  const x = table[i][0] * (1 - k) + table[i + 1][0] * k - zero, z = table[i][1] * (1 - k) + table[i + 1][1] * k;
  return { x: x + Math.cos(h) * t, z: z + Math.sin(h) * t, h };
}
const camber = t => .05 * (1 - (t / ROAD) ** 2);

const WALLS = [["stucco", "#d9d2c3"], ["siding", "#cfc6b4"], ["spray", "#c9b99c"], ["stucco", "#b9b4aa"], ["siding", "#8f8a80"], ["spray", "#d8d3c8"], ["siding", "#a9977c"], ["stucco", "#cdbb9f"], ["tin", "#8a8780"], ["siding", "#5d5a56"]];
const ROOFS = ["#4b4d52", "#54463e", "#3d4247", "#5a5450"];
const SASH = ["#8d8f90", "#3b332d", "#c9cac8", "#2a2a2b"];

// ---- 窓・玄関など ----

function pane(kit, x0, y0, x1, y1, z, open = 0) {
  const seed = kit.rnd(), w = x1 - x0, h = y1 - y0;
  kit.quad("glass", [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [[0, 0], [w, 0], [w, h], [0, h]], "#ffffff",
    [[0, 0, seed, open], [1, 0, seed, open], [1, 1, seed, open], [0, 1, seed, open]]);
}

// 引き違いのアルミサッシ
function sash(kit, o) {
  const { x, y, w, h } = o, c = kit.sash, f = .035, X = x + w, Y = y + h;
  kit.box("alu", x, y, -.1, X, y + f, .012, c); kit.box("alu", x, Y - f, -.1, X, Y, .012, c);
  kit.box("alu", x, y, -.1, x + f, Y, .012, c); kit.box("alu", X - f, y, -.1, X, Y, .012, c);
  const n = w > 2.2 ? 4 : w > .75 ? 2 : 1, step = (w - f * 2) / n;
  for (let i = 0; i < n; i++) {
    const a = x + f + i * step - (i ? .015 : 0), b = x + f + (i + 1) * step + (i < n - 1 ? .015 : 0), z = i % 2 ? -.075 : -.045, g = .032;
    kit.box("alu", a, y + f, z - .02, a + g, Y - f, z, c); kit.box("alu", b - g, y + f, z - .02, b, Y - f, z, c);
    kit.box("alu", a, y + f, z - .02, b, y + f + .05, z, c); kit.box("alu", a, Y - f - g, z - .02, b, Y - f, z, c);
    pane(kit, a + g, y + f + .05, b - g, Y - f - g, z - .012, o.shop ? 1 : 0);
  }
  kit.box("alu", x - .03, y - .03, 0, X + .03, y, .05, c);
  if (o.bars) {
    for (let i = 0, m = Math.round(w / .11); i <= m; i++) kit.box("alu", x + w * i / m - .007, y - .04, .06, x + w * i / m + .007, Y + .04, .075, c);
    for (const v of [y, y + h * .5, Y]) kit.box("alu", x - .03, v - .012, .05, X + .03, v + .012, .085, c);
  }
  if (o.pocket) { // 雨戸の戸袋
    const a = o.pocket > 0 ? X + .02 : x - .02 - w * .54;
    kit.box("shutter", a, y - .02, 0, a + w * .54, Y + .02, .11, c);
    kit.box("alu", x - .04, Y, 0, X + .04, Y + .06, .13, c);
  }
  if (o.hood) kit.box("alu", x - .12, Y + .1, 0, X + .12, Y + .13, .34, c);
}

const window_ = (x, y, w, h, more = {}) => ({ x, y, w, h, fill: sash, ...more });

function door(kit, o) {
  const { x, y, w, h } = o, X = x + w, Y = y + h, c = kit.rnd.pick(["#3a2a20", "#4a3526", "#2c2e30", "#5b4636"]);
  kit.box("paint", x, y, -.12, X, Y, -.07, c);
  for (let i = 1; i < 6; i++) kit.box("matte", x + w * i / 6 - .004, y + .04, -.07, x + w * i / 6 + .004, Y - .04, -.067, "#15100d");
  kit.box("alu", x, y, -.1, x + .04, Y, .015, c); kit.box("alu", X - .04, y, -.1, X, Y, .015, c); kit.box("alu", x, Y - .04, -.1, X, Y, .015, c);
  kit.box("alu", X - .15, y + .8, -.07, X - .12, y + 1.25, -.02, "#b8b9ba");
  kit.box("matte", x - .32, y + 1.25, 0, x - .2, y + 1.42, .03, "#d8d8d4"); // インターホン
  kit.box("matte", x - .31, y + 1.85, 0, x - .21, y + 2.05, .1, "#a9a69b");
}

function shutter(kit, o) {
  const { x, y, w, h } = o, c = o.color ?? "#b9bcba", n = Math.max(1, Math.round(w / 2.6));
  kit.quad("shutter", [x, y, -.13], [x + w, y, -.13], [x + w, y + h, -.13], [x, y + h, -.13], [[0, 0], [w, 0], [w, h], [0, h]], c, [[0, h, 0, 0], [0, h, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
  for (let i = 0; i <= n; i++) kit.box("alu", x + w * i / n - .035, y, -.14, x + w * i / n + .035, y + h, -.06, "#9a9d9d");
  kit.box("alu", x, y, -.14, x + w, y + .07, -.09, "#8a8d8d");
  kit.box("shutter", x - .05, y + h, -.05, x + w + .05, y + h + .34, .2, c);
}

const downpipe = (kit, x, z, y0, y1, c) => {
  kit.rod("matte", [x, y0, z], [x, y1, z], .032, c);
  for (let y = y0 + .5; y < y1; y += 1.4) kit.box("matte", x - .045, y, z - .06, x + .045, y + .035, z + .04, c);
};

// 壁の配線・メーター・換気口
function fixtures(kit, x, y, z) {
  kit.box("paint", x, y + 1.7, z, x + .19, y + 2.05, z + .13, "#c9c8c0");
  kit.shape_("glow", new THREE.CylinderGeometry(.065, .065, .05, 16), "#8e9696", x + .095, y + 1.93, z + .14, Math.PI / 2);
  kit.rod("matte", [x + .1, y + 2.05, z + .03], [x + .1, y + 4.8, z + .03], .016, "#8b8c88", 6);
  kit.rod("matte", [x + .05, y + 1.7, z + .03], [x + .05, y + .1, z + .03], .02, "#b9b6ac", 6);
}

function vent(kit, x, y, z) {
  kit.shape_("alu", new THREE.SphereGeometry(.07, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), "#85878a", x, y, z, Math.PI / 2);
}

function gable(kit, name, roofColor, wallColor, x0, x1, z0, z1, y, rise, over) {
  // 棟は x 方向。けらば・軒は over だけ出す
  const zm = (z0 + z1) / 2, k = rise / (z1 - zm), a = x0 - over, b = x1 + over, th = .14;
  const zf = z1 + over, zb = z0 - over, ye = y - over * k, yr = y + rise, L = Math.hypot(zf - zm, yr - ye);
  const uv = [[a, 0], [b, 0], [b, L], [a, L]];
  kit.quad("roof", [a, ye + th, zf], [b, ye + th, zf], [b, yr + th, zm], [a, yr + th, zm], uv, roofColor);
  kit.quad("roof", [b, ye + th, zb], [a, ye + th, zb], [a, yr + th, zm], [b, yr + th, zm], uv, roofColor);
  kit.quad("matte", [b, ye, zf], [a, ye, zf], [a, yr, zm], [b, yr, zm], uv, "#b9b2a4");
  kit.quad("matte", [a, ye, zb], [b, ye, zb], [b, yr, zm], [a, yr, zm], uv, "#b9b2a4");
  kit.box("matte", a, ye - .02, zf - .02, b, ye + th + .02, zf + .02, "#5c5146");
  for (const x of [a, b]) for (const [ze, s] of [[zf, 1], [zb, -1]]) {
    const q = [[x, ye - .03, ze], [x, yr - .03, zm], [x, yr + th + .02, zm], [x, ye + th + .02, ze]];
    const flip = (x === b) === (s === 1);
    kit.quad("matte", ...(flip ? q : [q[1], q[0], q[3], q[2]]), [[0, 0], [L, 0], [L, .2], [0, .2]], "#5c5146");
  }
  kit.box("roof", a, yr + th - .06, zm - .13, b, yr + th + .07, zm + .13, roofColor);
  for (const [x, s] of [[x0, -1], [x1, 1]]) {
    const tri = s > 0 ? [[x, y, z1], [x, y, z0], [x, yr, zm]] : [[x, y, z0], [x, y, z1], [x, yr, zm]], w = z1 - z0;
    kit.quad(name, tri[0], tri[1], tri[2], tri[2], [[0, y], [w, y], [w / 2, yr], [w / 2, yr]], wallColor, [[0, rise, .3, 0], [0, rise, .3, 0], [0, .1, .3, 0], [0, .1, .3, 0]]);
    kit.at(x + s * .01, y + rise * .55, zm, s * Math.PI / 2); vent(kit, 0, 0, 0); kit.pop();
  }
  // 雨どい
  const g = new THREE.CylinderGeometry(.055, .055, b - a, 12, 1, true, 0, Math.PI);
  kit.shape_("matte", g, "#6b635a", (a + b) / 2, ye + .03, zf + .07, 0, 0, Math.PI / 2);
}

function railing(kit, x0, x1, y, z, c, h = 1.05) {
  kit.box("alu", x0, y + h, z - .03, x1, y + h + .045, z + .03, c);
  kit.box("alu", x0, y + .06, z - .015, x1, y + .1, z + .015, c);
  const n = Math.round((x1 - x0) / .115);
  for (let i = 0; i <= n; i++) kit.box("alu", x0 + (x1 - x0) * i / n - .009, y + .06, z - .009, x0 + (x1 - x0) * i / n + .009, y + h, z + .009, c);
}

// 物干し竿と洗濯物
function laundry(kit, x0, x1, y, z) {
  kit.rod("alu", [x0, y, z], [x1, y, z], .014, "#d5d7d8", 8);
  let x = x0 + .25;
  while (x < x1 - .7) {
    const w = kit.rnd.range(.35, .7), h = kit.rnd.range(.45, .85), c = kit.rnd.pick(["#e9e8e4", "#b7c6d4", "#d9c1b6", "#7d8794", "#ece6d2", "#4d5866"]), phase = kit.rnd() * 6;
    const n = 10, f = i => [x + w * i / n, Math.sin(i * .9 + phase) * .025];
    for (let i = 0; i < n; i++) {
      const [a, za] = f(i), [b, zb] = f(i + 1);
      const front = [[a, y - h, z + za * 1.8 + .02], [b, y - h, z + zb * 1.8 + .02], [b, y + .012, z + zb * .3 + .016], [a, y + .012, z + za * .3 + .016]];
      const uv = [[a, 0], [b, 0], [b, h], [a, h]];
      kit.quad("matte", ...front, uv, c);
      kit.quad("matte", front[1], front[0], front[3], front[2], uv, c);
    }
    x += w + kit.rnd.range(.05, .9);
  }
}

// ---- 敷地。x は間口 0..w、z は道の縁が 0 で奥が負 ----

const place3 = (kit, x, y, z, ry = 0, scale = 1) => kit.matrix.clone().multiply(new THREE.Matrix4().compose(
  new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(scale, scale, scale)));

function yard(kit, w, d, name = "slab", color = "#8f8c84") {
  kit.box(name, 0, -.3, -d, w, .035, 0, color);
}

function blockWall(kit, x0, x1, z, h, color = "#a19e96") {
  kit.box("block", x0, 0, z - .12, x1, h, z, color);
  kit.box("block", x0 - .01, h, z - .14, x1 + .01, h + .06, z + .02, "#918e87");
}

function hedge(kit, x0, x1, z, scale) {
  for (let x = x0 + .3; x < x1; x += kit.rnd.range(.5, .8)) kit.props.push(["bush", 2 + Math.floor(kit.rnd() * 3), place3(kit, x, .03, z + kit.rnd.range(-.1, .1), kit.rnd() * 6, scale * kit.rnd.range(.8, 1.1))]);
}

function pots(kit, x0, x1, z, n) {
  for (let i = 0; i < n; i++) {
    const x = x0 + (x1 - x0) * (i + kit.rnd.range(.3, .7)) / n; // 重ならないように割り振る
    if (kit.rnd() < .55) kit.props.push(["pot", -1, place3(kit, x, .04, z + kit.rnd.range(-.08, .08), kit.rnd() * 6, Math.min(kit.rnd.range(.55, .9), (x1 - x0) / n * 1.7))]);
    else {
      const r = kit.rnd.range(.11, .17), h = r * 1.7;
      kit.shape_("matte", new THREE.CylinderGeometry(r, r * .75, h, 18), kit.rnd.pick(["#8a5a43", "#d6d3ca", "#4c5a52", "#6f6a63"]), x, .04 + h / 2, z);
      kit.props.push(["shrub", kit.rnd() < .5 ? 1 : 3, place3(kit, x, h, z, kit.rnd() * 6, kit.rnd.range(.35, .55))]);
    }
  }
}

function house(kit, w, o = {}) {
  const r = kit.rnd, [mat, color] = o.wall ?? r.pick(WALLS), d = o.d ?? r.range(8, 10), back = o.back ?? r.range(1.5, 2.6), H1 = 2.85, H = 5.55;
  const x0 = .6, x1 = w - .6, z1 = -back, z0 = z1 - d, W = x1 - x0, base = .38;
  kit.sash = o.sash ?? r.pick(SASH);
  yard(kit, w, back + d + 2);
  kit.box("rc", x0 + .02, 0, z0 + .02, x1 - .02, base, z1 - .02, "#8e8c86");
  const doorX = o.doorLeft ? .5 : W - 1.6, winX = o.doorLeft ? 2.4 : .6, ww = Math.min(2.55, W - 3.3);
  const front = [
    { x: doorX, y: .05, w: .95, h: 2.1, reveal: .14, fill: door },
    window_(winX, .5, ww, 1.7, { pocket: ww < 1.9 ? 1 : 0, hood: true }),
    window_(.7, H1 + .75, 1.65, 1.2, { pocket: W > 6.5 ? 1 : 0 }),
    window_(W - 2.35, H1 + (o.balcony ? .1 : .75), 1.65, o.balcony ? 1.95 : 1.2),
  ];
  kit.wall(mat, x0, z1, x1, z1, base, H, color, front);
  const sides = seed => [window_(1.2, .95, .75, .9, { bars: true }), window_(d - 3, .8, 1.6, 1.1, { bars: seed }), window_(1.6, H1 + .8, 1.65, 1.05), window_(d - 2.4, H1 + 1, .7, .8)];
  kit.wall(mat, x1, z1, x1, z0, base, H, color, sides(true));
  kit.wall(mat, x0, z0, x0, z1, base, H, color, sides(false));
  kit.wall(mat, x1, z0, x0, z0, base, H, color);
  kit.box("alu", x0 - .02, H1 - .04, z0 - .02, x1 + .02, H1 + .02, z1 + .02, "#8a8378"); // 胴差の水切り
  kit.box("alu", x0 - .015, base - .02, z0 - .015, x1 + .015, base + .015, z1 + .025, kit.sash);
  const roof = r.pick(ROOFS);
  if (o.flat) {
    kit.box("alu", x0 - .06, H, z0 - .06, x1 + .06, H + .22, z1 + .06, "#55585b");
  } else if (o.turn) {
    kit.at(x0, 0, z1, -Math.PI / 2); // 妻側を道に向ける
    kit.pop();
    kit.at((x0 + x1) / 2, 0, (z0 + z1) / 2, Math.PI / 2);
    gable(kit, mat, roof, color, -d / 2, d / 2, -W / 2, W / 2, H, W * .22, .4);
    kit.pop();
  } else gable(kit, mat, roof, color, x0, x1, z0, z1, H, d * .22, .45);
  downpipe(kit, x1 - .09, z1 + .07, .1, H - .1, "#7a736a");
  if (r() < .6) downpipe(kit, x0 + .09, z1 + .07, .1, H - .1, "#7a736a");
  // 玄関ポーチとひさし
  const px = x0 + doorX;
  kit.box("tile", px - .3, 0, z1, px + 1.25, .3, z1 + .95, "#9a958b"); kit.box("tile", px - .3, 0, z1 + .95, px + 1.25, .15, z1 + 1.25, "#9a958b");
  kit.box("matte", px - .35, 2.72, z1, px + 1.3, 2.82, z1 + 1, "#5b544c");
  if (o.balcony) {
    const a = x0 + W - 3.1, b = x1 - .05;
    kit.box("slab", a, H1 - .12, z1, b, H1 + .02, z1 + 1.05, "#a9a59b");
    if (o.balcony === "bars") railing(kit, a, b, H1, z1 + 1.02, kit.sash);
    else {
      kit.box(mat, a, H1 - .12, z1 + .97, b, H1 + 1, z1 + 1.07, color); kit.box("alu", a - .02, H1 + 1, z1 + .94, b + .02, H1 + 1.04, z1 + 1.1, kit.sash);
      kit.box(mat, a, H1 - .12, z1, a + .1, H1 + 1, z1 + .97, color); kit.box(mat, b - .1, H1 - .12, z1, b, H1 + 1, z1 + .97, color);
    }
    laundry(kit, a + .1, b - .1, H1 + 1.75, z1 + .62);
  }
  fixtures(kit, x0 + .12, .1, z1);
  for (const v of [.22, .48]) vent(kit, x0 + v, H1 + .3, z1);
  // 室外機と配管ダクト
  const ax = x0 + winX + ww + .45;
  if (ax + .8 < px || o.doorLeft) {
    const at = o.doorLeft ? Math.min(ax, x1 - .9) : ax - .2;
    kit.props.push(["aircon", r() < .7 ? 0 : 1, place3(kit, at + .4, .04, z1 + .33)]);
    kit.box("matte", at + .84, .4, z1, at + .9, 2.5, z1 + .055, "#c8c3b5");
  }
  // 道との境
  const gate = [px - .5, px + 1.4], h = o.fence ?? r.pick([1.2, 1.4, .8]);
  if (o.open) { pots(kit, x0 + .2, px - .6, z1 + .3, 5); pots(kit, .4, 1.6, -.35, 3); }
  else for (const [a, b] of [[.08, gate[0]], [gate[1], w - .08]]) if (b - a > .4) {
    if (h < 1) {
      blockWall(kit, a, b, -.12, .6);
      for (let x = a + .1; x < b; x += .11) kit.box("alu", x, .66, -.19, x + .022, 1.45, -.168, "#4b4845");
      kit.box("alu", a, 1.4, -.2, b, 1.44, -.16, "#4b4845"); kit.box("alu", a, .74, -.2, b, .78, -.16, "#4b4845");
      hedge(kit, a, b, -.55, .75);
    } else { blockWall(kit, a, b, -.1, h); if (r() < .75) hedge(kit, a, b, -.5, 1.05); }
  }
  if (!o.open) {
    for (const x of gate) { kit.box("tile", x - .16, 0, -.4, x + .16, 1.5, -.06, "#8d857a"); kit.box("slab", x - .19, 1.5, -.43, x + .19, 1.56, -.03, "#8a877f"); }
    kit.box("paint", gate[1] - .11, 1.18, -.065, gate[1] + .11, 1.3, -.045, "#3a3a3a"); // 表札
    kit.box("alu", gate[1] - .13, .85, -.065, gate[1] + .13, 1.03, -.01, "#a3a5a5"); // 郵便受け
    for (let x = gate[0] + .2; x < gate[1] - .16; x += .1) kit.box("alu", x, .1, -.24, x + .018, 1.12, -.22, "#4d4a47");
    for (const y of [.1, .6, 1.12]) kit.box("alu", gate[0] + .16, y, -.25, gate[1] - .16, y + .035, -.21, "#4d4a47");
  }
  if (o.tree) kit.props.push(["bush", 0, place3(kit, o.tree, .02, -back * .55, r() * 6, 1.65)]);
  kit.drops.push([x0 + .5, H - .5, z1 + .05]);
}

function shop(kit, w, o = {}) {
  const r = kit.rnd, [mat, color] = o.wall ?? r.pick(WALLS), d = 9, H1 = 3.3, H = o.floors === 3 ? 9 : 6.3, z1 = -.25, x0 = .12, x1 = w - .12, W = x1 - x0;
  kit.sash = o.sash ?? "#8d8f90";
  yard(kit, w, d + 2);
  const holes = [];
  if (o.glass) {
    const span = W - .5 - (o.side ? 1.25 : 0), n = Math.round(span / 1.8), g = span / n;
    for (let i = 0; i < n; i++) holes.push(window_(.25 + i * g, .12, g - .06, 2.35, { shop: true }));
  } else holes.push({ x: .25, y: .04, w: W - .5 - (o.side ? 1.3 : 0), h: 2.35, reveal: .16, color: o.shutter, fill: shutter });
  if (o.side) holes.push({ x: W - 1.2, y: .04, w: .9, h: 2.05, reveal: .14, fill: door });
  for (let f = H1; f < H - 1; f += 2.8) {
    const n = Math.max(2, Math.round(W / 3));
    for (let i = 0; i < n; i++) holes.push(window_(W * (i + .5) / n - .85, f + .8, 1.7, 1.25, { hood: r() < .5, pocket: 0 }));
  }
  kit.wall(mat, x0, z1, x1, z1, 0, H, color, holes);
  for (const [a, b] of [[z1, z1 - d]]) {
    const side = [window_(2, H1 + .9, 1.2, .9), window_(5, H1 + .9, .7, .7), window_(4, 1.2, .8, .8, { bars: true })];
    kit.wall(mat, x1, a, x1, b, 0, H, color, side); kit.wall(mat, x0, b, x0, a, 0, H, color, side);
    kit.wall(mat, x1, b, x0, b, 0, H, color);
  }
  if (o.floors === 3 || o.flat) {
    kit.box("alu", x0 - .05, H, z1 - d - .05, x1 + .05, H + .1, z1 + .05, "#6d7072");
    kit.box("rc", x0, H + .1, z1 - .2, x1, H + .55, z1, "#a5a198"); kit.box("alu", x0 - .03, H + .55, z1 - .24, x1 + .03, H + .6, z1 + .04, "#7e8182");
  } else gable(kit, mat, r.pick(ROOFS), color, x0, x1, z1 - d, z1, H, 1.7, .3);
  // テント看板
  if (o.awning) {
    const y = 3, out = .85, uv = [[0, 0], [W, 0], [W, 1], [0, 1]];
    kit.quad("matte", [x0, y - .42, z1 + out], [x1, y - .42, z1 + out], [x1, y + .12, z1 + .02], [x0, y + .12, z1 + .02], uv, o.awning);
    kit.quad("matte", [x1, y - .42, z1 + out], [x0, y - .42, z1 + out], [x0, y + .12, z1 + .02], [x1, y + .12, z1 + .02], uv, o.awning);
    kit.box("matte", x0, y - .66, z1 + out - .012, x1, y - .42, z1 + out, o.awning);
    kit.signs.push([o.text, W * .62, .2, o.awning, "#f1ede2", kit.matrix.clone().multiply(new THREE.Matrix4().makeTranslation(w / 2, y - .54, z1 + out + .006))]);
  } else if (o.text) {
    kit.box("alu", x0 + .1, 2.86, z1, x1 - .1, 3.42, z1 + .14, "#8a8d8e");
    kit.signs.push([o.text, W - .3, .5, o.sign ?? "#ece7da", o.ink ?? "#2f4a3c", kit.matrix.clone().multiply(new THREE.Matrix4().makeTranslation(w / 2, 3.14, z1 + .146))]);
  }
  downpipe(kit, x1 - .06, z1 + .06, .05, H, "#8b867c");
  fixtures(kit, x0 + .02, .25, z1 + .01);
  if (o.pots) pots(kit, .5, w * .55, z1 + .32, o.pots);
  // 2階の壁掛けの室外機
  const ax = x0 + W * .5;
  kit.box("galv", ax - .42, H1 + .28, z1, ax + .42, H1 + .32, z1 + .42, "#9b9d9c");
  kit.props.push(["aircon", 0, place3(kit, ax, H1 + .3, z1 + .24, 0, .85)]);
  kit.drops.push([x0 + .4, H - .4, z1 + .1]);
}

export function mansion(kit, w, floors, o = {}) {
  const [mat, color] = o.wall ?? ["tile", "#a08a72"], F = 2.85, G = 3.2, H = G + F * (floors - 1), d = o.d ?? 11, z1 = -(o.back ?? 1.6), n = Math.max(1, Math.round(w / 5.2)), bay = (w - .4) / n, r = kit.rnd;
  kit.sash = o.sash ?? "#8d8f90";
  if (!o.far) yard(kit, w, d + 3);
  const holes = [];
  for (let f = 1; f < floors; f++) for (let i = 0; i < n; i++) holes.push(window_(i * bay + .55, G + F * (f - 1) + .08, Math.min(2.6, bay - 1.2), 2, {}));
  for (let i = 0; i < n; i++) holes.push(i === n - 1 ? { x: i * bay + .6, y: .1, w: 1.7, h: 2.3, fill: sash } : window_(i * bay + .7, .9, 1.7, 1.2, { bars: true }));
  const x0 = .2, x1 = w - .2;
  kit.wall(mat, x0, z1, x1, z1, 0, H, color, holes);
  const side = [];
  for (let f = 1; f < floors; f++) side.push(window_(d * .3, G + F * (f - 1) + .9, .9, .9), window_(d * .65, G + F * (f - 1) + .9, .6, .9));
  kit.wall(mat, x1, z1, x1, z1 - d, 0, H, color, side); kit.wall(mat, x0, z1 - d, x0, z1, 0, H, color, side); kit.wall(mat, x1, z1 - d, x0, z1 - d, 0, H, color);
  kit.box("rc", x0, H, z1 - d, x1, H + .02, z1, "#8f8d87");
  for (const b of [[x0, z1 - .18, x1, z1], [x0, z1 - d, x0 + .18, z1], [x1 - .18, z1 - d, x1, z1]]) { kit.box(mat, b[0], H, b[1], b[2], H + .7, b[3], color); kit.box("alu", b[0] - .03, H + .7, b[1] - .03, b[2] + .03, H + .75, b[3] + .03, "#84888a"); }
  for (let f = 1; f < floors; f++) {
    const y = G + F * (f - 1);
    kit.box("rc", x0, y - .16, z1, x1, y + .02, z1 + 1.25, "#b0aca2");
    if (o.solid) { kit.box(mat, x0, y - .16, z1 + 1.13, x1, y + 1.05, z1 + 1.25, color); kit.box("alu", x0 - .01, y + 1.05, z1 + 1.1, x1 + .01, y + 1.1, z1 + 1.28, "#9a9d9e"); }
    else railing(kit, x0, x1, y, z1 + 1.2, "#6a6d6f", 1.1);
    for (let i = 0; i <= n; i++) kit.box("rc", x0 + (x1 - x0) * i / n - .05, y, z1, x0 + (x1 - x0) * i / n + .05, y + F - .16, z1 + 1.12, "#c2bdb2"); // 隔て板
    for (let i = 0; i < n; i++) {
      const a = x0 + i * bay;
      if (r() < .3) laundry(kit, a + .3, a + bay - .3, y + 1.85, z1 + .75);
      if (!o.far) kit.props.push(["aircon", 0, place3(kit, a + bay - .7, y + .02, z1 + .35, 0, .8)]);
    }
    downpipe(kit, x1 - .12, z1 + 1.02, y, y + F - .16, "#9a968c");
  }
  kit.box("rc", x0, H - .16, z1, x1, H, z1 + 1.25, "#b0aca2");
  if (!o.far) { blockWall(kit, .1, w - bay, -.1, 1.1); hedge(kit, .2, w - bay, -.55, .9); kit.drops.push([.6, G + 2, z1 + 1.3]); }
}

// 上空から見える遠くの家。壁と窓と屋根だけの軽い形にする
function lowrise(kit, w, d, floors) {
  const r = kit.rnd, [mat, color] = r.pick(WALLS), H = floors * 2.8 + .2, roof = r.pick(ROOFS);
  const openings = L => { const list = []; for (let f = 0; f < floors; f++) for (let x = r.range(.7, 1.3); x < L - 2; x += r.range(2.6, 3.8)) list.push([x, f * 2.8 + .9, r.pick([.8, 1.6]), 1.15]); return list; };
  for (const [x0, z0, x1, z1] of [[0, 0, w, 0], [w, 0, w, -d], [w, -d, 0, -d], [0, -d, 0, 0]]) {
    kit.wall(mat, x0, z0, x1, z1, 0, H, color);
    kit.at(x0, 0, z0, Math.atan2(-(z1 - z0), x1 - x0));
    for (const [x, y, a, b] of openings(Math.hypot(x1 - x0, z1 - z0))) { kit.quad("alu", [x - .05, y - .05, .02], [x + a + .05, y - .05, .02], [x + a + .05, y + b + .05, .02], [x - .05, y + b + .05, .02], [[0, 0], [a, 0], [a, b], [0, b]], "#77787a"); pane(kit, x, y, x + a, y + b, .03); }
    kit.pop();
  }
  if (floors > 2 || r() < .15) {
    kit.box("rc", 0, H, -d, w, H + .02, 0, r.pick(["#8f8d87", "#7d8a83", "#a29d92"]));
    for (const b of [[0, -.15, w, 0], [0, -d, w, .15 - d], [0, -d, .15, 0], [w - .15, -d, w, 0]]) kit.box(mat, b[0], H, b[1], b[2], H + .5, b[3], color);
  } else if (r() < .5) gable(kit, mat, roof, color, 0, w, -d, 0, H, d * .22, .4);
  else { kit.at(w / 2, 0, -d / 2, Math.PI / 2); gable(kit, mat, roof, color, -d / 2, d / 2, -w / 2, w / 2, H, w * .22, .4); kit.pop(); }
}

// 路地の並びの外側に、区画と道を敷いて住宅地を広げる
function outskirts(kit) {
  const line = [], r = kit.rnd, middle = place(48);
  for (let s = -48; s <= 156; s += 6) line.push(place(s));
  // 路地の並びが占める帯（道から左右 66 m、両端の先は除く）に入るか
  const taken = (x, z) => {
    let best = 1e9, i = 0;
    line.forEach((p, k) => { const d = Math.hypot(p.x - x, p.z - z); if (d < best) { best = d; i = k; } });
    const p = line[i], along = (x - p.x) * Math.sin(p.h) - (z - p.z) * Math.cos(p.h);
    if ((i === 0 && along < -3) || (i === line.length - 1 && along > 3)) return false;
    return best < 66;
  };
  for (let bx = -6; bx <= 6; bx++) for (let bz = -11; bz <= 11; bz++) for (let i = 0; i < 5; i++) for (const row of [0, 1]) {
    const x = middle.x + bx * 58 + i * 10.6 - 26, z = middle.z + bz * 30 + (row ? 12.5 : 0), cx = x + 5, cz = z;
    if (Math.hypot(cx - middle.x, cz - middle.z) > 330 || taken(cx, cz)) continue;
    kit.seed = r();
    kit.at(x, 0, z, row ? 0 : Math.PI);
    if (!row) kit.at(-10, 0, 0);
    kit.box("slab", 0, -.06, -6, 10.2, .05, 6.2, r.pick(["#8f8c84", "#7f7d75", "#8a8f80", "#6f7a5c"]));
    if (r() < .92) { kit.at(r.range(.8, 1.6), 0, r.range(3, 4.6)); lowrise(kit, r.range(6.6, 7.8), r.range(7, 9), r() < .12 ? 3 + Math.floor(r() * 3) : 2); kit.pop(); }
    if (r() < .55) kit.props.push(["bush", 5, place3(kit, r.range(.6, 9.6), 0, 5.4, r() * 6, r.range(4, 6.5))]);
    if (!row) kit.pop();
    kit.pop();
  }
}

function parking(kit, w) {
  const d = 13;
  kit.box("asphalt", 0, -.3, -d, w, .02, 0, "#3d3d3d");
  for (let i = 0; i <= 3; i++) { const x = .6 + (w - 2.6) * i / 3; kit.box("matte", x - .05, .02, -6.2, x + .05, .024, -1.4, "#b9b7ad"); }
  for (let i = 0; i < 3; i++) { const x = .6 + (w - 2.6) * (i + .5) / 3; for (const k of [-.55, .55]) { kit.box("slab", x + k - .28, .02, -5.9, x + k + .28, .13, -5.75, "#a7a499"); } }
  kit.props.push(["car", -1, place3(kit, .6 + (w - 2.6) / 6 * 3, .02, -3.75, .02)]);
  // 奥と横の金網
  const fence = (x0, z0, x1, z1) => {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 2);
    for (let i = 0; i <= n; i++) kit.rod("galv", [x0 + (x1 - x0) * i / n, 0, z0 + (z1 - z0) * i / n], [x0 + (x1 - x0) * i / n, 1.8, z0 + (z1 - z0) * i / n], .024, "#a7aaa8");
    for (let y = .1; y < 1.8; y += .1) kit.rod("galv", [x0, y, z0], [x1, y, z1], .003, "#a7aaa8", 3);
    kit.rod("galv", [x0, 1.8, z0], [x1, 1.8, z1], .02, "#a7aaa8");
  };
  fence(.15, -d + 6.2, w - .15, -d + 6.2); fence(.15, -d + 6.2, .15, -.4); fence(w - .15, -d + 6.2, w - .15, -.4);
  hedge(kit, .4, w - .4, -d + 5.6, 1.1);
  // 精算機と看板
  kit.box("paint", w - 1.3, .02, -1.2, w - .75, 1.5, -.8, "#d9b51f"); kit.box("glow", w - 1.2, 1, -.8, w - .95, 1.25, -.79, "#6f8f95");
  kit.rod("galv", [w - .5, 0, -.5], [w - .5, 3.2, -.5], .045, "#b5b7b6", 12);
  kit.box("paint", w - 1, 2.1, -.56, w, 3.4, -.44, "#e3bd22");
  kit.box("matte", w - 1.24, .9, -.8, w - .81, 1.36, -.795, "#2b2d2f"); kit.box("alu", w - 1.2, .62, -.8, w - .85, .84, -.785, "#a9acad"); kit.box("matte", w - 1.14, .7, -.79, w - .98, .74, -.78, "#1a1a1a"); kit.box("matte", w - 1.32, 1.5, -1.24, w - .73, 1.56, -.7, "#3a3c3d");
  kit.signs.push(["P\n空車\n60分 200円", .92, 1.2, "#e3bd22", "#1d1d1b", kit.matrix.clone().multiply(new THREE.Matrix4().makeTranslation(w - .5, 2.75, -.434))]);
}

// ---- 道ばたの物 ----

function vending(kit, x, z, color) {
  kit.at(x, 0, z);
  kit.box("matte", -.5, .03, -.62, .5, .1, 0, "#2b2b2b");
  kit.box("paint", -.51, .1, -.68, .51, 1.86, 0, color);
  kit.box("matte", -.46, .84, -.0, .46, 1.78, .004, "#20262b");
  for (let row = 0; row < 3; row++) {
    const y = .93 + row * .28;
    kit.box("glow", -.45, y - .025, .004, .45, y - .005, .045, "#dfe3e2");
    for (let i = 0; i < 9; i++) {
      const px = -.4 + i * .1, c = kit.rnd.pick(["#2f6b3a", "#8c2a22", "#c99a2e", "#25476f", "#dcdad2", "#5a3a22", "#b4562a"]), can = row === 0;
      kit.shape_("paint", new THREE.CylinderGeometry(.03, .03, can ? .115 : .15, 14), c, px, y + (can ? .058 : .075), .036);
      kit.shape_("paint", new THREE.CylinderGeometry(can ? .025 : .013, .03, can ? .01 : .045, 14), can ? "#b9bbbb" : c, px, y + (can ? .12 : .172), .036);
      kit.box("glow", px - .03, y - .055, .046, px + .03, y - .03, .052, i % 3 ? "#5f86a8" : "#b04a3c");
    }
  }
  kit.box("glow", -.45, 1.77, .004, .45, 1.8, .07, "#ffffff");
  for (const s of [-1, 1]) kit.box("paint", s * .48 - .03, .8, 0, s * .48 + .03, 1.84, .08, color);
  kit.box("paint", -.51, 1.8, 0, .51, 1.86, .09, color); kit.box("paint", -.51, .78, 0, .51, .84, .09, color);
  kit.box("matte", .22, .5, 0, .42, .74, .012, "#54585a"); kit.box("alu", .28, .64, .012, .36, .66, .02, "#cfd1d1"); kit.box("glow", .25, .69, .012, .39, .72, .016, "#a3473a");
  kit.box("matte", -.38, .22, 0, .38, .44, .02, "#1c1e1f"); kit.box("alu", -.4, .43, 0, .4, .46, .04, "#a9acac");
  kit.pop();
  kit.box("matte", x + .58, .03, z - .5, x + .98, .85, z - .1, "#4d6f8a"); // 空き容器入れ
  for (const k of [-.09, .09]) kit.shape_("matte", new THREE.CylinderGeometry(.055, .055, .02, 16), "#111314", x + .78 + k, .7, z - .1, Math.PI / 2);
}

function bicycle(kit, x, z, ry, color) {
  kit.at(x, .035, z, ry, 0, .06);
  const R = .31, back = [-.52, R, 0], front = [.54, R, 0], bb = [-.08, .27, 0], seat = [-.24, .72, 0], head = [.36, .82, 0];
  for (const c of [back, front]) {
    kit.shape_("matte", new THREE.TorusGeometry(R, .019, 8, 40), "#1b1b1b", ...c);
    kit.shape_("alu", new THREE.TorusGeometry(R - .025, .009, 6, 40), "#c5c7c7", ...c);
    kit.rod("alu", [c[0], c[1], -.05], [c[0], c[1], .05], .02, "#9d9f9f");
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; kit.rod("alu", [c[0], c[1], (i % 2 - .5) * .05], [c[0] + Math.cos(a) * (R - .03), c[1] + Math.sin(a) * (R - .03), 0], .0016, "#c5c7c7", 3); }
    kit.shape_("alu", new THREE.TorusGeometry(R + .035, .02, 5, 24, Math.PI * .85), "#b7b9b9", c[0], c[1], 0, 0, 0, .25);
  }
  const tube = (a, b, r = .016) => kit.rod("paint", a, b, r, color, 10);
  tube(bb, seat); tube(bb, [.4, .58, 0], .02); tube([-.2, .6, 0], [.38, .7, 0], .017); tube(bb, back, .011); tube(seat, back, .009); tube(head, front, .015);
  kit.rod("alu", seat, [-.28, .86, 0], .012, "#bbb"); kit.rod("alu", head, [.32, 1.02, 0], .012, "#bbb");
  kit.shape_("matte", new THREE.SphereGeometry(.1, 16, 10).scale(1.35, .45, 1), "#2a211c", -.3, .89, 0);
  for (const s of [-1, 1]) { kit.rod("alu", [.32, 1.02, 0], [.2, 1.05, s * .26], .011, "#bbb"); kit.rod("matte", [.2, 1.05, s * .26], [.08, 1.04, s * .28], .016, "#2a211c"); }
  // 前かご
  for (let i = 0; i <= 6; i++) for (const s of [-1, 1]) { const u = (i / 6 - .5); kit.rod("alu", [.55 + u * .2, .68, s * .13], [.57 + u * .3, .93, s * .18], .003, "#aaadad", 4); kit.rod("alu", [.55 + s * .1, .68, u * .26], [.57 + s * .15, .93, u * .36], .003, "#aaadad", 4); }
  for (const [y, a, b] of [[.68, .1, .13], [.8, .125, .155], [.93, .15, .18]]) for (const s of [-1, 1]) { kit.rod("alu", [.56 - a, y, s * b], [.56 + a, y, s * b], .004, "#aaadad", 5); kit.rod("alu", [.56 + s * a, y, -b], [.56 + s * a, y, b], .004, "#aaadad", 5); }
  kit.rod("matte", bb, [bb[0] + .12, bb[1] - .11, .07], .01, "#777"); kit.rod("alu", [-.1, .2, .06], [-.22, .02, .16], .009, "#aaa");
  kit.pop();
}

function pole(kit, s, side, o = {}) {
  const p = place(s, side * 2.83), top = 11.2;
  // 局所座標: +x は道の中心へ、z は道に沿う
  kit.push(new THREE.Matrix4().makeRotationY(-p.h + (side > 0 ? Math.PI : 0)).setPosition(p.x, 0, p.z));
  kit.shape_("rc", new THREE.CylinderGeometry(.1, .17, top, 28, 1, true).translate(0, top / 2, 0), "#a8a59d", 0, 0, 0, 0, 0, 0, 2);
  kit.shape_("galv", new THREE.CylinderGeometry(.103, .103, .06, 20), "#8d8f8e", 0, top, 0);
  // 虎柄の巻き板（しま模様）
  for (let i = 0; i < 8; i++) kit.shape_("matte", new THREE.CylinderGeometry(.171, .173, .15, 28, 1, true), i % 2 ? "#1f1e1c" : "#c39a1e", 0, .55 + i * .15, 0);
  for (let i = 0; i < 20; i++) { const y = 2.6 + i * .42, a = i % 2 ? 1 : -1; kit.rod("galv", [0, y, a * .1], [0, y, a * .3], .009, "#8b8d8c", 6); }
  const arm = (y, half, c = "#8d908f") => { kit.box("galv", -half * .7, y - .04, -.16, half * 1.1, y + .04, -.08, c); kit.rod("galv", [half * .6, y, -.12], [0, y - .5, -.12], .018, c); };
  const insulator = (x, y) => { for (let i = 0; i < 3; i++) kit.shape_("paint", new THREE.CylinderGeometry(.03, .06 - i * .008, .05, 14), "#dcd9cf", x, y + .05 + i * .05, -.12); };
  arm(10.6, 1.05); for (const x of [-.65, .3, 1.05]) insulator(x, 10.6);
  arm(8.3, .75); for (const x of [-.45, .35, .75]) insulator(x, 8.3);
  for (const y of [9.4, 9.6]) kit.shape_("galv", new THREE.TorusGeometry(.13, .015, 6, 20), "#8b8d8c", 0, y, 0, Math.PI / 2);
  if (o.transformer) {
    for (const z of o.transformer > 1 ? [-.42, .42] : [.42]) {
      kit.shape_("paint", new THREE.CylinderGeometry(.27, .27, .85, 28), "#a5a8a6", .12, 9.1, z);
      kit.shape_("paint", new THREE.CylinderGeometry(.285, .285, .05, 28), "#989b99", .12, 9.55, z); kit.shape_("paint", new THREE.CylinderGeometry(.285, .285, .05, 28), "#989b99", .12, 8.68, z);
      for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; kit.box("paint", .12 + Math.cos(a) * .285 - .006, 8.78, z + Math.sin(a) * .285 - .006, .12 + Math.cos(a) * .285 + .006, 9.45, z + Math.sin(a) * .285 + .006, "#8f9290"); }
      for (const k of [-.1, .1]) { kit.shape_("paint", new THREE.CylinderGeometry(.02, .045, .16, 12), "#dcd9cf", .12 + k, 9.65, z); kit.rod("cable", [.12 + k, 9.73, z], [.3 + k, 10.55, -.1], .009, "#1c1c1c", 5); }
    }
    kit.box("galv", -.1, 8.6, -.75, .34, 8.66, .75, "#8b8d8c");
  }
  // 通信線の接続箱と立ち上がり管
  kit.rod("matte", [.06, 5.72, .35], [.06, 5.72, .95], .085, "#1d1e1f", 14);
  kit.box("matte", .1, 4.6, -.14, .26, 5.05, .14, "#b8b7ae");
  kit.rod("matte", [-.02, .1, .185], [-.02, 7.9, .15], .035, "#8e8b83"); kit.rod("matte", [-.1, .1, .15], [-.1, 5.5, .12], .02, "#3b3b3a");
  if (o.light) {
    kit.rod("galv", [.1, 5.2, 0], [.95, 5.45, 0], .022, "#a4a7a6"); kit.box("matte", .8, 5.38, -.09, 1.35, 5.47, .09, "#c6c8c6"); kit.box("glow", .85, 5.372, -.07, 1.3, 5.38, .07, "#e8e8e0");
  }
  kit.signs.push([o.plate ?? "緑町\n三丁目\n4", .22, .62, "#1f5a3a", "#eef0ea", kit.matrix.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI * (side > 0 ? 1 : 0)).multiply(new THREE.Matrix4().makeTranslation(0, 2.3, .185)))]);
  kit.box("alu", -.12, 1.98, -.178, .12, 2.62, -.17, "#cfd0cc");
  kit.poles.push({ s, side, m: kit.matrix.clone() });
  kit.pop();
}

function wire(kit, a, b, sag, r, color = "#161616") {
  const pts = [], n = 18;
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push(new THREE.Vector3().lerpVectors(a, b, t).add(new THREE.Vector3(0, -sag * 4 * t * (1 - t), 0))); }
  kit.shape("cable", new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 5), color);
}

function wires(kit) {
  const line = kit.poles.sort((a, b) => a.s - b.s), rnd = kit.rnd;
  const at = (p, x, y, z) => new THREE.Vector3(p.side > 0 ? x : x, y, z).applyMatrix4(p.m);
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i], b = line[i + 1];
    for (const x of [-.65, .3, 1.05]) wire(kit, at(a, x, 10.8, -.12), at(b, x, 10.8, -.12), .35, .011);
    for (const x of [-.45, .35, .75]) wire(kit, at(a, x, 8.5, -.12), at(b, x, 8.5, -.12), .45, .012);
    // 通信線は太さもたるみもまちまち
    for (let k = 0; k < 6; k++) { const y = 5.5 + k * .16; wire(kit, at(a, .16 * (k % 2 ? 1 : -1), y, 0), at(b, .16 * (k % 2 ? 1 : -1), y, 0), rnd.range(.4, .75), [.02, .012, .016, .009, .024, .01][k], k === 4 ? "#2a2c2d" : "#151515"); }
    // 引き込み線
    for (const d of kit.drops) {
      const from = [a, b].map(p => [p, at(p, .1, 7.6, 0)]).sort((p, q) => p[1].distanceTo(d) - q[1].distanceTo(d))[0];
      if (from[1].distanceTo(d) < 15 && !d.done) {
        d.done = true;
        wire(kit, from[1], d, .3, .009); wire(kit, from[1].clone().add(new THREE.Vector3(0, -1.8, 0)), d.clone().add(new THREE.Vector3(.1, -.25, 0)), .35, .007);
      }
    }
  }
}

function mirror(kit, s, side) {
  const p = place(s, side * 2.85);
  kit.push(new THREE.Matrix4().makeRotationY(-p.h).setPosition(p.x, 0, p.z));
  kit.rod("paint", [0, 0, 0], [0, 3.2, 0], .038, "#c4551c", 16);
  kit.at(0, 2.75, .12, side > 0 ? -.35 : .35, .12);
  kit.shape_("paint", new THREE.CylinderGeometry(.42, .42, .05, 40), "#c4551c", 0, 0, -.03, Math.PI / 2);
  const R = 1.1, cap = Math.asin(.385 / R);
  kit.shape_("mirror", new THREE.SphereGeometry(R, 48, 12, 0, Math.PI * 2, 0, cap).translate(0, -R * Math.cos(cap), 0), "#e9ecec", 0, 0, 0, Math.PI / 2);
  kit.shape_("paint", new THREE.CylinderGeometry(.43, .43, .22, 40, 1, true, Math.PI * .5, Math.PI), "#c4551c", 0, 0, .06, Math.PI / 2);
  kit.pop(); kit.pop();
}

function roadsign(kit, s, side) {
  const p = place(s, side * 2.86);
  kit.push(new THREE.Matrix4().makeRotationY(-p.h).setPosition(p.x, 0, p.z));
  kit.rod("galv", [0, 0, 0], [0, 2.9, 0], .03, "#d3d5d4", 14);
  kit.signs.push(["stop", .8, .72, "", "", kit.matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, 2.45, .045))]);
  kit.pop();
}

// 道の絵。R=白線、G=舗装の継ぎはぎ、B=ひびの補修
export function roadPaint() {
  const c = document.createElement("canvas"), L = END - START;
  c.width = 1024; c.height = 8192;
  const g = c.getContext("2d"), X = t => (t / 6.2 + .5) * 1024, Y = s => 8192 - (s - START) / L * 8192, rnd = random(31);
  const px = 1024 / 6.2, py = 8192 / L;
  g.fillStyle = "#000"; g.fillRect(0, 0, 1024, 8192);
  g.globalCompositeOperation = "lighter";
  const rect = (t0, t1, s0, s1, f) => { g.fillStyle = f; g.fillRect(X(t0), Y(s1), (t1 - t0) * px, (s1 - s0) * py); };
  for (const s of [-1, 1]) for (const [a, b] of [[START, 36.5], [43, END]]) rect(s * 2.18 - .075, s * 2.18 + .075, a, b, "#f00");
  rect(-2, 0, 35.2, 35.65, "#f00"); rect(0, 2, 44.2, 44.65, "#f00");
  // 埋設管の工事跡
  for (const [t0, t1, s0, s1] of [[-1.5, -.6, -6, 19], [.5, 1.4, 14, 17.5], [-.6, 1.9, 24, 27.2], [.3, 1.1, 27.2, 58], [-1.9, -.4, 47, 50], [-1.4, -.6, 62, 96]]) {
    rect(t0, t1, s0, s1, "#0b0");
    g.strokeStyle = "#00b"; g.lineWidth = 5; g.strokeRect(X(t0), Y(s1), (t1 - t0) * px, (s1 - s0) * py);
  }
  for (let i = 0; i < 26; i++) {
    let t = rnd.range(-2.2, 2.2), s = rnd.range(START, END), dir = rnd() * 6.28;
    g.strokeStyle = `rgba(0,0,255,${rnd.range(.3, .8)})`; g.lineWidth = rnd.range(2, 6); g.beginPath(); g.moveTo(X(t), Y(s));
    for (let k = 0; k < 14; k++) { dir += rnd.range(-.6, .6); t += Math.cos(dir) * .22; s += Math.sin(dir) * .22; g.lineTo(X(t), Y(s)); }
    g.stroke();
  }
  for (let i = 0; i < 60; i++) { const r = rnd.range(.05, .3); g.fillStyle = `rgba(0,${Math.floor(rnd.range(40, 130))},0,1)`; g.beginPath(); g.ellipse(X(rnd.range(-2, 2)), Y(rnd.range(START, END)), r * px, r * py, 0, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 16; t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

function ground(kit) {
  const strip = (name, t0, y0, t1, y1, s0, s1, color) => {
    for (let s = s0; s < s1 - 1e-6; s += 1) {
      const e = Math.min(s + 1, s1), a = place(s, t0), b = place(s, t1), c = place(e, t1), d = place(e, t0);
      kit.quad(name, [a.x, y0, a.z], [b.x, y1, b.z], [c.x, y1, c.z], [d.x, y0, d.z], [[t0, s], [t1, s], [t1, e], [t0, e]], color);
    }
  };
  for (let i = 0; i < 10; i++) { const a = -ROAD + i * ROAD / 5, b = a + ROAD / 5; strip("road", a, camber(a), b, camber(b), START, END, "#ffffff"); }
  for (const k of [-1, 1]) for (const [s0, s1] of [[START, 37], [42.5, END]]) {
    const q = (t0, y0, t1, y1, c) => k > 0 ? strip("gutter", t0, y0, t1, y1, s0, s1, c) : strip("gutter", -t1, y1, -t0, y0, s0, s1, c);
    q(ROAD, 0, 2.95, .012, "#97948c"); q(2.95, .012, 2.96, .05, "#8a877f"); q(2.96, .05, EDGE + .02, .05, "#97948c");
    // 溝のふた（格子）と側溝の穴
    for (let s = s0 + 4; s < s1; s += 9.6) {
      const p = place(s, k * 2.78);
      kit.at(p.x, .008, p.z, -p.h);
      kit.box("matte", -.17, -.02, -.3, .17, .006, .3, "#0b0b0b");
      for (let i = 0; i <= 14; i++) kit.box("galv", -.17, 0, -.3 + i * .0428 - .006, .17, .014, -.3 + i * .0428 + .006, "#6f716f");
      for (const x of [-.17, 0, .17]) kit.box("galv", x - .008, 0, -.31, x + .008, .015, .31, "#6f716f");
      kit.pop();
    }
  }
  kit.box("land", -2500, -.4, -2500, 2500, -.06, 2500, "#5d5c58");
  // 交差する道
  for (const k of [-1, 1]) {
    const p = place(39.75, k * EDGE);
    kit.at(p.x, 0, p.z, -p.h);
    kit.box("asphalt", k > 0 ? -.5 : -30, -.2, -2.75, k > 0 ? 30 : .5, .006, 2.75, "#606060");
    kit.pop();
  }
  // マンホールのふた
  for (const [s, t] of [[7, -.3], [21, .6], [33, -.9], [52, .2], [70, -.4]]) {
    const p = place(s, t);
    kit.at(p.x, camber(t) + .004, p.z, s);
    kit.shape_("galv", new THREE.CylinderGeometry(.33, .33, .01, 48), "#4c4a47", 0, 0, 0);
    for (let r = 1; r < 6; r++) for (let i = 0, n = r * 6; i < n; i++) { const a = i / n * 6.283 + r * .3; kit.at(Math.cos(a) * r * .053, .005, Math.sin(a) * r * .053, -a); kit.box("galv", -.017, 0, -.012, .017, .005, .012, "#5d5a55"); kit.pop(); }
    kit.shape_("galv", new THREE.TorusGeometry(.33, .012, 6, 48), "#3f3d3a", 0, .003, 0, Math.PI / 2);
    kit.pop();
  }
  // 「止まれ」
  for (const [s, turn] of [[33.2, 0]]) {
    const p = place(s, -1.05);
    kit.signs.push(["tomare", 1.5, 4.2, "", "", new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-Math.PI / 2, 0, -p.h + turn, "YXZ")).setPosition(p.x, .056, p.z)]);
  }
}

// 看板の絵を、日焼けと汚れ付きで描く。
function signMesh([text, w, h, back, ink, matrix], index) {
  const c = document.createElement("canvas"), k = Math.min(420, 2000 / Math.max(w, h));
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const g = c.getContext("2d"), rnd = random(index * 91 + 5), font = '"Hiragino Sans","Yu Gothic","Meiryo","Noto Sans JP",sans-serif';
  g.textAlign = "center"; g.textBaseline = "middle";
  const flat = text === "tomare", stop = text === "stop";
  if (flat) {
    g.fillStyle = "#e6e4dc"; g.font = `900 100px ${font}`;
    [..."止まれ"].forEach((ch, i) => { g.save(); g.translate(c.width / 2, c.height * (i + .5) / 3); g.scale(c.width / 104, c.height / 3 / 108); g.fillText(ch, 0, 4); g.restore(); });
    g.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 5200; i++) { g.globalAlpha = rnd.range(.2, .9); g.beginPath(); g.arc(rnd() * c.width, rnd() * c.height, rnd() ** 3 * 7 + .7, 0, 7); g.fill(); }
    g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
  } else if (stop) {
    const tri = m => { g.beginPath(); g.moveTo(m, m * .7); g.lineTo(c.width - m, m * .7); g.lineTo(c.width / 2, c.height - m * 1.4); g.closePath(); };
    g.lineJoin = "round";
    tri(24); g.fillStyle = g.strokeStyle = "#e8e6df"; g.lineWidth = 34; g.fill(); g.stroke();
    tri(38); g.fillStyle = g.strokeStyle = "#b3231f"; g.lineWidth = 26; g.fill(); g.stroke();
    g.fillStyle = "#efede6"; g.font = `800 ${c.width * .2}px ${font}`; g.fillText("止まれ", c.width / 2, c.height * .33);
  } else {
    g.fillStyle = back; g.fillRect(0, 0, c.width, c.height);
    const lines = text.split("\n"), size = l => Math.min(c.height / lines.length * .78, c.width * .9 / [...l].reduce((n, ch) => n + (ch < "\x7f" ? .6 : 1), 0));
    g.fillStyle = ink;
    lines.forEach((l, i) => { g.font = `700 ${size(l)}px ${font}`; g.fillText(l, c.width / 2, c.height * (i + .5) / lines.length + size(l) * .04); });
  }
  if (!flat) {
    g.globalCompositeOperation = "source-atop";
    for (let i = 0; i < 70; i++) { const x = rnd() * c.width, y = rnd() ** 3 * c.height, s = g.createLinearGradient(0, y, 0, y + c.height * .7); s.addColorStop(0, `rgba(60,50,38,${rnd() * .16})`); s.addColorStop(1, "rgba(60,50,38,0)"); g.fillStyle = s; g.fillRect(x, y, rnd() * 6 + 1, c.height); }
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 16;
  const m = new THREE.MeshStandardMaterial({ map, roughness: flat ? .8 : .45, alphaTest: flat || stop ? .5 : 0, side: stop ? THREE.DoubleSide : THREE.FrontSide });
  if (flat) { m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -4; }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  mesh.applyMatrix4(matrix); mesh.receiveShadow = true; mesh.castShadow = stop;
  return mesh;
}

const LEFT = [
  [10, k => mansion(k, 10, 4, { solid: true })],
  [8, k => shop(k, 8, { wall: ["spray", "#cfc3ab"], text: "クリーニング 山田屋", glass: true, awning: "#2f5b50" })],
  [9.5, k => house(k, 9.5, { wall: ["siding", "#c8bfae"], balcony: "bars", fence: 1.4, tree: 1.7, sash: "#3b332d", back: 2.5 })],
  [7.2, k => { shop(k, 7.2, { wall: ["stucco", "#bdb5a6"], text: "たばこ　酒　米", shutter: "#a9b0a8", side: true, sign: "#e6dfcd", ink: "#8b2c22" }); vending(k, 1.2, .32, "#e4e4e0"); }],
  [8.6, k => house(k, 8.6, { wall: ["stucco", "#ddd7ca"], open: true, turn: true, balcony: "solid", back: 2.2, sash: "#2a2a2b" })],
  [9.2, k => house(k, 9.2, { wall: ["spray", "#b7a488"], fence: 1.2, doorLeft: true, tree: 7.4 })],
  [5.5, null],
  [13, k => mansion(k, 13, 5, { wall: ["tile", "#8d7f73"] })],
  [8.8, k => house(k, 8.8, { fence: .8, balcony: "solid" })],
  [7, k => shop(k, 7, { wall: ["tin", "#94938d"], text: "自転車 修理", glass: true, flat: true })],
  [9, k => house(k, 9, { fence: 1.4, tree: 2 })],
  [9, k => house(k, 9, { open: true, turn: true })],
  [12, k => mansion(k, 12, 4, { wall: ["stucco", "#cbc4b4"], solid: true })],
  [9, k => house(k, 9, { fence: 1.4 })],
  [9, k => house(k, 9, { fence: .8, balcony: "bars" })],
];
const RIGHT = [
  [9, k => house(k, 9, { fence: 1.4 })],
  [9, k => house(k, 9, { wall: ["siding", "#7f776b"], open: true, balcony: "solid", sash: "#2a2a2b" })],
  [8, k => shop(k, 8, { wall: ["stucco", "#c9beab"], text: "喫茶 みどり", glass: true, side: true, awning: "#6b2f2a", sash: "#3b332d", pots: 5 })],
  [12, k => parking(k, 12)],
  [8.5, k => house(k, 8.5, { wall: ["tin", "#7d7c78"], turn: true, fence: 1.2, flat: false, sash: "#2a2a2b", back: 1.6 })],
  [11, k => mansion(k, 11, 3, { wall: ["rc", "#b2aea5"] })],
  [5.5, null],
  [8, k => shop(k, 8, { wall: ["spray", "#d4cbb8"], text: "文具と本", shutter: "#97a4a6", floors: 3, awning: "#38506b" })],
  [9, k => house(k, 9, { fence: 1.4, tree: 2.2, balcony: "bars" })],
  [9, k => house(k, 9, { fence: .8, doorLeft: true })],
  [10, k => mansion(k, 10, 4, { wall: ["tile", "#b0a793"] })],
  [9, k => house(k, 9, { open: true, balcony: "solid" })],
  [9, k => house(k, 9, { fence: 1.4, tree: 7 })],
  [9, k => house(k, 9, { fence: 1.2, turn: true })],
  [10, k => shop(k, 10, { shutter: "#b3aa98", text: "倉庫", floors: 3 })],
];

export function buildTown(materials, models) {
  const kit = new Kit();
  Object.assign(kit, { rnd: random(20), props: [], signs: [], drops: [], poles: [] });
  kit.shape_ = (name, g, color, x, y, z, rx = 0, ry = 0, rz = 0, scale = 1) => { kit.at(x, y, z, ry, rx, rz); kit.shape(name, g, color, scale); kit.pop(); };
  ground(kit);
  for (const [side, list] of [[-1, LEFT], [1, RIGHT]]) {
    let s = -19.5, i = 0;
    for (const [w, make] of list) {
      i++;
      if (make) {
        const p = place(s + w / 2, side * EDGE), rnd = kit.rnd;
        kit.rnd = random(i * 17 + (side > 0 ? 1000 : 0)); kit.seed = kit.rnd();
        // 右側は道を背に見て左右が逆になるので、間口の向きを反転する
        kit.push(new THREE.Matrix4().makeRotationY(-p.h - side * Math.PI / 2).setPosition(p.x, 0, p.z)).at(-w / 2, 0, 0);
        const from = kit.drops.length;
        make(kit);
        for (let k = from; k < kit.drops.length; k++) kit.drops[k] = new THREE.Vector3(...kit.drops[k]).applyMatrix4(kit.matrix);
        kit.pop().pop();
        kit.rnd = rnd;
      }
      s += w;
    }
    // 裏の並び
    for (const [t, step, low] of [[17, 11.5, 2], [33, 15, 3], [52, 19, 4]]) for (let q = -24; q < 150; q += step) {
      if (Math.abs(q + step / 2 - 39.75) < step / 2 + 2 && t < 40) continue;
      const p = place(q + step / 2, side * (t + kit.rnd.range(-1, 1)));
      kit.seed = kit.rnd();
      kit.push(new THREE.Matrix4().makeRotationY(-p.h - side * Math.PI / 2).setPosition(p.x, 0, p.z)).at(-step / 2, 0, 0);
      const W = step - kit.rnd.range(.6, 2);
      kit.box("slab", -.6, -.06, -13, W + .9, .03, 1.5, kit.rnd.pick(["#8f8c84", "#7f7d75", "#6f7a5c", "#77805f", "#99958a"]));
      for (let k = 0; k < 3; k++) if (kit.rnd() < .6) kit.props.push(["bush", 5, place3(kit, kit.rnd.range(0, W), 0, kit.rnd() < .5 ? -12 : .9, kit.rnd() * 6, kit.rnd.range(3.5, 6))]);
      if (kit.rnd() < (t < 20 ? .6 : t < 40 ? .35 : 0)) lowrise(kit, Math.min(W, 9.5), 8.5, 2);
      else mansion(kit, W, low + Math.floor(kit.rnd() * (t > 40 ? 6 : 2.4)), { far: true, solid: kit.rnd() < .6, d: 9, wall: kit.rnd.pick([...WALLS, ["tile", "#9a8c7c"], ["tile", "#b8ad9b"], ["rc", "#a8a49b"]]) });
      kit.pop().pop();
    }
  }
  outskirts(kit);
  // 道の突き当たりと、背後
  for (const [s, turn, f] of [[136, 0, 6], [-31, Math.PI, 4]]) for (const t of [-15, 0, 15]) {
    const p = place(s, t); kit.seed = kit.rnd();
    kit.push(new THREE.Matrix4().makeRotationY(-p.h + turn).setPosition(p.x, 0, p.z)).at(-7, 0, 0);
    mansion(kit, 13.6, f - (t ? 2 : 0), { far: true, wall: kit.rnd.pick([["tile", "#a89a86"], ["stucco", "#cdc7ba"]]) });
    kit.pop().pop();
  }
  pole(kit, -8, -1, { transformer: 1, light: true });
  pole(kit, 17.4, -1, { transformer: 2, light: true });
  pole(kit, 43.6, -1, { transformer: 1, plate: "緑町\n三丁目\n7" });
  pole(kit, 66, -1, { light: true }); pole(kit, 88, -1, { transformer: 2 }); pole(kit, 112, -1, { light: true });
  wires(kit);
  mirror(kit, 36.4, 1); roadsign(kit, 35.6, -1);
  const bike = (s, t, ry, c) => { const p = place(s, t); bicycle(kit, p.x, p.z, -p.h + ry, c); };
  bike(1.2, 2.98, Math.PI / 2 + .04, "#3a5a78"); bike(29, 2.92, Math.PI / 2 - .04, "#b9b7b0"); bike(-2.2, -3.0, Math.PI / 2 - .05, "#6b2f2f");
  for (const [s, t, y, a] of [[15.7, -2.75, .02, .2], [15.72, -2.76, .27, .3], [3.6, 3.2, .05, 1]]) { const p = place(s, t); kit.props.push(["crate", -1, new THREE.Matrix4().makeRotationY(a).setPosition(p.x, y, p.z)]); }

  // 溝ぎわと塀の足元の雑草。所々に固めて生やす
  for (let i = 0; i < 46; i++) {
    const s = kit.rnd.range(-14, 90), side = kit.rnd() < .5 ? -1 : 1;
    if (s > 34 && s < 45) continue;
    for (let k = 0, n = 1 + Math.floor(kit.rnd() * 4); k < n; k++) {
      const p = place(s + kit.rnd.range(-.5, .5), side * (2.97 + kit.rnd.range(-.02, .05)));
      kit.props.push(['weed', Math.floor(kit.rnd() * 5), new THREE.Matrix4().makeRotationY(kit.rnd() * 6.3).scale(new THREE.Vector3(1, 1, 1).multiplyScalar(kit.rnd.range(.6, 1.3))).setPosition(p.x, .04, p.z)]);
    }
  }

  const town = new THREE.Group();
  kit.signs.forEach((s, i) => town.add(signMesh(s, i)));
  town.add(kit.build(materials));
  // 写真素材のモデルは、同じ物をまとめて描く
  const batches = new Map();
  for (const [name, variant, matrix] of kit.props) {
    const meshes = models[name];
    // 1つの枝ぶりが材質ごとに分かれているので、親で束ねる
    const groups = [...new Set(meshes.map(m => m.parent.parent ? m.parent : m))];
    const chosen = variant < 0 ? meshes : meshes.filter(m => { const g = groups[variant % groups.length]; return m === g || m.parent === g; });
    for (const m of chosen) { if (!batches.has(m)) batches.set(m, []); batches.get(m).push([variant, matrix]); }
  }
  for (const [mesh, list] of batches) {
    const inst = new THREE.InstancedMesh(mesh.geometry, mesh.material, list.length);
    list.forEach(([variant, matrix], i) => {
      const local = mesh.matrixWorld.clone();
      if (variant >= 0) local.setPosition(0, local.elements[13], 0);
      inst.setMatrixAt(i, matrix.clone().multiply(local));
    });
    inst.castShadow = inst.receiveShadow = true;
    inst.frustumCulled = false;
    town.add(inst);
  }
  return town;
}
