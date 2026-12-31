// 宿河原駅の周りの店の建物。形は data/storefronts.json（scripts/build_storefronts.py）、
// 陰影は1棟ずつ data/storefronts/*.bin（scripts/bake_storefronts.py）。升の分け方と順番は、焼くスクリプトと合わせる。
import * as THREE from "three";
import { MATERIALS } from "./scenery.js?v=90";
import { picture } from "./signpics.js?v=90";
import { clad, glaze } from "./surface.js?v=90";

const VERSION = 7, CELL = 0.25;
const read = (path) => fetch(new URL(`${path}?v=${VERSION}`, import.meta.url)).then((r) => { if (!r.ok) throw new Error(`${path}: ${r.status}`); return r; });
/** 店の建物の形。open は、奥に部屋 (rooms.js) を見せるガラス [s0, s1, y0, y1, d]、room は部屋の種類と中央の s。 */
export const SHOPS = await (await read("data/storefronts.json")).json();
const SHADE = Object.fromEntries(await Promise.all(Object.keys(SHOPS).map(async (name) => [name, new Uint8Array(await (await read(`data/storefronts/${name}.bin`)).arrayBuffer())])));

// 資材。寸法 (m) は実物の写真から見積もった。レンダリングの近似は scripts/bake_storefronts.py の LOOKS にある
for (const [name, look] of Object.entries({
  paint: { rough: 0.42 }, // 塗った鉄板や看板の箱
  alumi: { metal: 0.85, rough: 0.36, hair: 0.6 }, // アルミのサッシ
  panel: { metal: 0.8, rough: 0.4, hair: 0.35, joint: [0.62, 0.62, 0.012, 0], grout: 0.3, vary: 0.03, dirt: 0.2 }, // 金属のパネル
  slate: { skin: "concrete", strength: 0.35, relief: 0.12, rough: 0.5, joint: [0.6, 0.75, 0.014, 0], grout: 0.4, vary: 0.05, dirt: 0.35 }, // 大きな四角いタイル
  mosaic: { rough: 0.42, joint: [0.1, 0.05, 0.005, 0], grout: 0.62, vary: 0.1, dirt: 0.35 }, // 45二丁の小さなタイル
  brick: { skin: "brick", strength: 0.9, relief: 0.9, rough: 0.8, dirt: 0.2 },
  stone: { skin: "stucco", strength: 0.5, relief: 0.3, rough: 0.55, joint: [0.9, 0.6, 0.006, 0], grout: 0.6, vary: 0.025, dirt: 0.25 }, // 石張り
  mortar: { skin: "stucco", strength: 0.8, relief: 0.7, rough: 0.9, dirt: 0.5 },
  concrete: { skin: "concrete", strength: 0.9, relief: 0.8, rough: 0.9, dirt: 0.5 },
  tin: { skin: "tin", strength: 0.6, relief: 0.9, rough: 0.5, dirt: 0.3 },
  wood: { skin: "wood", strength: 0.9, relief: 0.5, rough: 0.6 },
})) MATERIALS[`shop:${name}`] = clad(look);
MATERIALS["shop:glaze"] = glaze();

/** 箱の見える面を升に分けて、each(4隅 [s, y, d], 面の向き) を呼ぶ。 */
function cells([s0, s1, y0, y1, d0, d1], each) {
  const faces = [
    [s0, s1, y0, y1, (u, v) => [u, v, d1], [0, 0, 1]],
    [d0, d1, y0, y1, (u, v) => [s0, v, u], [-1, 0, 0]],
    [d0, d1, y0, y1, (u, v) => [s1, v, u], [1, 0, 0]],
    [s0, s1, d0, d1, (u, v) => [u, y1, v], [0, 1, 0]],
  ];
  if (d0 < 0) faces.push([s0, s1, y0, y1, (u, v) => [u, v, d0], [0, 0, -1]]); // 本体の裏
  if (y0 > 0) faces.push([s0, s1, d0, d1, (u, v) => [u, y0, v], [0, -1, 0]]);
  for (const [a, b, c, e, at, n] of faces) {
    const nu = Math.max(1, Math.ceil((b - a) / CELL - 1e-6)), nv = Math.max(1, Math.ceil((e - c) / CELL - 1e-6));
    for (let i = 0; i < nu; i++) for (let k = 0; k < nv; k++) {
      const u0 = a + ((b - a) * i) / nu, u1 = a + ((b - a) * (i + 1)) / nu, v0 = c + ((e - c) * k) / nv, v1 = c + ((e - c) * (k + 1)) / nv;
      each([at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)], n, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
    }
  }
}

/** 4隅を渡した面を升に分ける。uv は絵の中の [左, 下, 右, 上] (m)、bend は、丸い面の左右の端の向き [[s, d], [s, d]]。 */
function patches([p0, p1, p2, p3], uv, bend, each) {
  const nu = Math.max(1, Math.ceil(Math.max(Math.hypot(...p1.map((v, i) => v - p0[i])), Math.hypot(...p2.map((v, i) => v - p3[i]))) / CELL - 1e-6));
  const nv = Math.max(1, Math.ceil(Math.max(Math.hypot(...p3.map((v, i) => v - p0[i])), Math.hypot(...p2.map((v, i) => v - p1[i]))) / CELL - 1e-6));
  const at = (u, v) => p0.map((a, i) => (a * (1 - u) + p1[i] * u) * (1 - v) + (p3[i] * (1 - u) + p2[i] * u) * v);
  // 面の向きは、対角線の外積（三角形につぶれた面でも決まる）
  const a = p2.map((v, i) => v - p0[i]), c = p3.map((v, i) => v - p1[i]);
  const n = [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]], len = Math.hypot(...n) || 1;
  const place = (i, k) => (uv ? [uv[0] + ((uv[2] - uv[0]) * i) / nu, uv[1] + ((uv[3] - uv[1]) * k) / nv] : [0, 0]), way = (t) => { const [s, d] = bend[0].map((v, i) => v * (1 - t) + bend[1][i] * t), l = Math.hypot(s, d); return [s / l, 0, d / l]; };
  for (let i = 0; i < nu; i++) for (let k = 0; k < nv; k++) {
    const four = [[i, k], [i + 1, k], [i + 1, k + 1], [i, k + 1]];
    each(four.map(([u, v]) => at(u / nu, v / nv)), n.map((v) => v / len), four.map(([u, v]) => place(u, v)), bend && four.map(([u]) => way(u / nu)));
  }
}

/** 店の建物を b に積む。street(x, z) は、その場所の地面の高さ。 */
export function storefronts(b, sign, street) {
  const tint = new THREE.Color(), u = new THREE.Vector3(), v = new THREE.Vector3();
  for (const [name, shop] of Object.entries(SHOPS)) {
    const [x, z] = shop.at, [nx, nz] = shop.n, shade = SHADE[name];
    const spot = (s, d) => [x + nz * s + nx * d, z - nx * s + nz * d], ground = street(...spot(0, 0.5));
    const place = ([s, y, d]) => { const p = spot(s, d); return [p[0], ground + y, p[1]]; }, turn = ([fs, fy, fd]) => [nz * fs + nx * fd, fy, -nx * fs + nz * fd];
    const lay = (kind, quad, n, uvs, ways, color, dims) => {
      const p = quad.map(place), normal = turn(n);
      u.set(...p[1]).sub(v.set(...p[0]));
      const out = u.cross(v.set(...p[2]).sub(new THREE.Vector3(...p[0]))).dot(v.set(...normal)) > 0, order = out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
      b.face(kind, order.map((i) => p[i]), normal, order.map((i) => uvs[i]), color);
      if (ways) { const list = b.part(kind).normal; order.forEach((i, k) => turn(ways[i]).forEach((c, j) => { list[list.length - 18 + k * 3 + j] = c; })); } // 丸い面は、向きをなめらかにつなぐ
      if (dims) { const list = b.part(kind).color; order.forEach((i, k) => [color.r, color.g, color.b].forEach((c, j) => { list[list.length - 18 + k * 3 + j] = c * dims[i]; })); }
    };
    // 升ごとに焼いた陰影を、同じ向きの面が集まる角でならし、升の境目が見えないようにつなぐ
    let at = 0;
    const list = [], corners = new Map(), names = (quad, n) => quad.map((p) => [...p.map((v) => Math.round(v * 100)), ...n.map((v) => Math.round(v * 4))].join());
    const put = (color, kind) => (quad, n, uvs, ways) => {
      const [p, q, r, s] = quad, area = Math.hypot(...[0, 1, 2].map((i) => q[i] + r[i] - p[i] - s[i])) * Math.hypot(...[0, 1, 2].map((i) => r[i] + s[i] - p[i] - q[i])) + 1e-6, value = shade[at++] / 255;
      for (const name of names(quad, n)) { const sum = corners.get(name) ?? corners.set(name, [0, 0]).get(name); sum[0] += value * area; sum[1] += area; }
      list.push([`shop:${kind ?? "paint"}`, quad, n, uvs, ways, color]);
    };
    for (const box of shop.boxes) { const wall = put(box[6], box[7]), roof = put("#a5a49e", "concrete"); cells(box, (...cell) => (box[4] < -1 && cell[1][1] === 1 ? roof : wall)(...cell)); } // 屋上は、壁のタイルでなくコンクリート
    for (const [four, color, kind, uv, bend] of shop.faces) patches(four, uv, bend, put(color, kind));
    for (const [kind, quad, n, uvs, ways, color] of list) lay(kind, quad, n, uvs, ways, tint.set(color), names(quad, n).map((name) => corners.get(name)[0] / corners.get(name)[1]));
    for (const [s0, d0, s1, d1, y0, y1, u0, bend] of shop.panes) {
      const long = Math.hypot(s1 - s0, d1 - d0), n = [-(d1 - d0) / long, 0, (s1 - s0) / long];
      lay("shop:glaze", [[s0, y0, d0], [s1, y0, d1], [s1, y1, d1], [s0, y1, d0]], n, [[u0, y0], [u0 + long, y0], [u0 + long, y1], [u0, y1]], bend && [0, 1, 1, 0].map((i) => [bend[i][0], 0, bend[i][1]]), "#ffffff");
    }
    for (const [img, w, h, s, y, d] of shop.boards) {
      const p = spot(s, d);
      sign(picture(img), w, h, p[0], ground + y + h / 2, p[1], shop.n);
    }
  }
}
