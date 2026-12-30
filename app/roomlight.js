// 川崎駅・京急川崎駅・登戸駅の中の面を、駅ごとに1枚の絵に並べる。絵 textures/room.webp・room2.webp・room3.webp・room4.webp には、scripts/bake_room.py が焼いた明るさが入る。
// 並べ方は形だけから決まり、焼くときと描くときで同じになる。形を変えたら焼き直す。
import * as THREE from "three";

export const ATLASES = [[4096, 4096], [4096, 2048], [4096, 2048], [2048, 2048]]; // 絵の大きさ。順に、川崎駅、京急川崎駅、登戸駅の南武線の側と小田急の側
const FILES = ["room", "room2", "room3", "room4"], VERSION = 6; // textures/room*.webp を変えたら上げる
const FINE = 6, DEEP = 4, COARSE = 2; // 1 m あたりの画素。DEEP は地下街、COARSE は、床下の裏の面
const NONE = 204; // 焼いた絵が届くまでの値。明るさ 1

export const moved = { value: 0 }; // エスカレーターの踏段 (escalators.js) が、次の段の位置へどれだけ進んだか (0〜1)

/** 焼いた明るさの絵。値 204 が明るさ 1 で、天井の灯りだけのときと同じ。 */
const blank = new THREE.DataTexture(new Uint8Array([NONE, NONE, NONE, 255]), 1, 1);
blank.needsUpdate = true;
export const shades = FILES.map(() => ({ value: blank }));
const asked = FILES.map(() => false);
function load(room) {
  if (asked[room]) return;
  asked[room] = true;
  const name = FILES[room], ATLAS = ATLASES[room];
  new THREE.TextureLoader().load(new URL(`textures/${name}.webp?v=${VERSION}`, import.meta.url).href, (map) => {
    Object.assign(map, { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    if (map.image.width === ATLAS[0] && map.image.height === ATLAS[1]) shades[room].value = map;
    else console.error(`${name}.webp: 大きさが違う`);
  }, undefined, () => { asked[room] = false; console.error(`${name}.webp を読めませんでした`); });
}

THREE.ShaderChunk.uv_pars_vertex += "\n#ifdef CHARTED\nattribute vec2 chart; varying vec2 vChart;\n#endif";
THREE.ShaderChunk.uv_vertex += "\n#ifdef CHARTED\nvChart = chart;\n#endif";
THREE.ShaderChunk.uv_pars_fragment += "\n#ifdef CHARTED\nvarying vec2 vChart; uniform sampler2D roomShade0, roomShade1, roomShade2, roomShade3;\n#if ROOM == 0\n#define ROOM_SHADE roomShade0\n#elif ROOM == 1\n#define ROOM_SHADE roomShade1\n#elif ROOM == 2\n#define ROOM_SHADE roomShade2\n#else\n#define ROOM_SHADE roomShade3\n#endif\n#endif";

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export class Charts {
  static room = 0; // 焼く部屋の番号
  static keep = null; // 焼くときだけ、面の並びと形をここへ残す
  constructor(kinds, room = 0) { Object.assign(this, { kinds: new Set(kinds), rows: new Map(), top: 0, full: false, room, atlas: ATLASES[room] }); load(room); }

  /** 横 w・縦 h 画素の場所を取る。縦の同じものを1段に並べる。 */
  #room(w, h) {
    let row = this.rows.get(h);
    if (!row || row.x + w > this.atlas[0]) { this.rows.set(h, (row = { x: 0, y: this.top })); this.top += h; }
    row.x += w;
    if (this.top > this.atlas[1] && !this.full) { this.full = true; console.error(`${FILES[this.room]}.webp に入りきらない`); }
    Charts.high = this.top;
    return [row.x - w, row.y];
  }

  /** 部材の並び parts の、灯りの下の面に、絵の中の位置を付ける。線路に沿って曲げる前に呼ぶ。 */
  add(parts) {
    if (Charts.room === this.room) Charts.keep?.parts.push(structuredClone(Object.fromEntries(Object.entries(parts).map(([kind, { position, color }]) => [kind, { position, color }]))));
    for (const [kind, part] of Object.entries(parts)) if (this.kinds.has(kind)) part.chart = this.#lay(part);
  }

  #lay({ position, normal }) {
    const count = position.length / 3, chart = new Float32Array(count * 2), at = (i) => position.slice(i * 3, i * 3 + 3);
    for (let i = 0; i < count; ) {
      const flat = normal.slice(i * 3, i * 3 + 3), p = at(i); let g = cross(at(i + 1).map((v, k) => v - p[k]), at(i + 2).map((v, k) => v - p[k])), l = Math.hypot(...g);
      if (l < 1e-9) [g, l] = [flat, Math.hypot(...flat) || 1]; // つぶれた三角形でも、並びを崩さない
      const n = g.map((v) => (dot(g, flat) < 0 ? -v : v) / l), base = dot(n, p); // 丸い柱は、面ごとに分ける
      const seen = new Set(), name = (k) => at(k).map((v) => Math.round(v * 1000)).join();
      let end = i;
      do { for (let k = 0; k < 3; k++) seen.add(name(end + k)); end += 3; } // 続く三角形のうち、同じ平面でつながるものをまとめる
      while (end < count && end - i < 60 && [0, 1, 2].every((k) => Math.abs(dot(at(end + k), n) - base) < 0.002) && dot(normal.slice(end * 3, end * 3 + 3), flat) > 0.999 && [0, 1, 2].filter((k) => seen.has(name(end + k))).length > 1);
      let a = Math.abs(n[1]) > 0.98 ? [-n[1], n[0], 0] : [n[2], 0, -n[0]];
      const size = Math.hypot(...a); a = a.map((v) => v / size);
      let c = cross(n, a);
      const span = (axis) => { let low = Infinity, high = -Infinity; for (let k = i; k < end; k++) { const v = dot(axis, at(k)); low = Math.min(low, v); high = Math.max(high, v); } return [low, high - low]; };
      let [u, w] = span(a), [v, h] = span(c);
      if (h > w) [a, c, u, w, v, h] = [c, a, v, h, u, w];
      const dense = p[1] < -1.5 ? DEEP : n[1] < -0.9 && p[1] < 6 ? COARSE : FINE, pixels = (s) => (s < 0.12 ? 1 : Math.max(2, Math.round(s * dense) + 1)), nx = Math.min(this.atlas[0], pixels(w)), ny = pixels(h), [x, y] = this.#room(nx, ny);
      for (let k = i; k < end; k++) {
        const q = at(k);
        chart[k * 2] = (x + 0.5 + (nx > 1 ? ((dot(a, q) - u) / w) * (nx - 1) : 0)) / this.atlas[0];
        chart[k * 2 + 1] = (y + 0.5 + (ny > 1 ? ((dot(c, q) - v) / h) * (ny - 1) : 0)) / this.atlas[1];
      }
      if (Charts.keep && Charts.room === this.room) { Charts.keep.charts.push(...a.map((s, k) => s * u + c[k] * v + n[k] * base), ...a, ...c, ...n, w, h, x, y, nx, ny); }
      i = end;
    }
    return chart;
  }
}
