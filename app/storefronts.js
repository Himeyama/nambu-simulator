// 宿河原駅の周りの店の建物。形は data/storefronts.json（scripts/build_storefronts.py）、
// 陰影は1棟ずつ data/storefronts/*.bin（scripts/bake_storefronts.py）。升の分け方と順番は、焼くスクリプトと合わせる。
import * as THREE from "three";
import { upright } from "./plaza.js?v=89";
import { picture } from "./signpics.js?v=89";

const VERSION = 5, CELL = 0.25;
const read = (path) => fetch(new URL(`${path}?v=${VERSION}`, import.meta.url)).then((r) => { if (!r.ok) throw new Error(`${path}: ${r.status}`); return r; });
const SHOPS = await (await read("data/storefronts.json")).json();
const SHADE = Object.fromEntries(await Promise.all(Object.keys(SHOPS).map(async (name) => [name, new Uint8Array(await (await read(`data/storefronts/${name}.bin`)).arrayBuffer())])));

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
      each([at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)], n);
    }
  }
}

/** 店の建物を b に積む。street(x, z) は、その場所の地面の高さ。 */
export function storefronts(b, sign, street) {
  const tint = new THREE.Color(), u = new THREE.Vector3(), v = new THREE.Vector3();
  for (const [name, shop] of Object.entries(SHOPS)) {
    const [x, z] = shop.at, [nx, nz] = shop.n, shade = SHADE[name];
    const spot = (s, d) => [x + nz * s + nx * d, z - nx * s + nz * d], ground = street(...spot(0, 0.5));
    const place = ([s, y, d]) => { const p = spot(s, d); return [p[0], ground + y, p[1]]; };
    let at = 0;
    for (const box of shop.boxes) cells(box, (quad, [fs, fy, fd]) => {
      const p = quad.map(place), normal = [nz * fs + nx * fd, fy, -nx * fs + nz * fd];
      u.set(...p[1]).sub(v.set(...p[0]));
      const out = u.cross(v.set(...p[2]).sub(new THREE.Vector3(...p[0]))).dot(v.set(...normal)) > 0;
      tint.set(box[6]).multiplyScalar(shade[at++] / 255);
      b.face("plain", (out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((i) => p[i]), normal, null, tint);
    });
    for (const [s0, s1, y0, y1, d] of shop.panes) upright(b, spot(s0, d), spot(s1, d), ground + y0, ground + y1, shop.n, "#ffffff", "pane");
    for (const [img, w, h, s, y, d] of shop.boards) {
      const p = spot(s, d);
      sign(picture(img), w, h, p[0], ground + y + h / 2, p[1], shop.n);
    }
  }
}
