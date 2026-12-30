// 建物の1階。上の階とは別の絵を1部屋ずつ貼り、玄関・入口・店の構えを、車道に面した壁だけに付ける。
// 店の看板には、名前も業種も書かない。奥行きの付け方は facades.js と同じ。
import { bar, cooler, pipe, put, sash, vent, wallFace } from "./facades.js?v=83";

const paint = { paint: true }, glass = { glass: true };
const FRAME = "#dfe0dc", SHOP = "#5a666c";
const base = (g) => put(g, "#a7a59e", 0.01, 0, 119, 128, 9); // 建物の足元のコンクリート
const slats = (g, x, y, w, h, depth) => {
  put(g, "#b9bdba", depth, x, y, w, h);
  for (let k = y; k < y + h; k += 3.6) { put(g, "#c9ccc8", depth - 0.02, x, k, w, 1.6); put(g, "#8b908e", depth + 0.02, x, k + 2.8, w, 0.8); }
};
const door = (g, color, x, y, w, h, depth) => {
  put(g, "#4d4a46", depth - 0.05, x - 2, y - 2, w + 4, h + 2);
  put(g, color, depth, x, y, w, h);
  for (let k = 0; k < 4; k++) put(g, color, depth + 0.02, x + w * 0.16, y + h * (0.08 + k * 0.22), w * 0.5, h * 0.16);
  put(g, "#c9ccca", depth - 0.06, x + w * 0.82, y + h * 0.42, 1.8, h * 0.24);
};
/** 店の構え。board が描く看板か日よけの下に、奥まったガラスと扉、奥に棚と明かり。 */
const shop = (sign, board) => (g) => {
  put(g, "#8f918d", 0.03, 0, 0, 128, 128);
  put(g, sign, 0, 0, 5, 128, 27);
  g.fillStyle = "rgba(0, 0, 0, .18)";
  g.fillRect(0, 30, 128, 2);
  board(g);
  put(g, "#6d7170", 0.3, 0, 35, 128, 84);
  put(g, "#b9b4a6", 0.55, 2, 37, 124, 82);
  for (const [x, w] of [[2.5, 40], [44.5, 38], [85, 40]]) {
    put(g, SHOP, 0.36, x, 48, w, 69, glass);
    put(g, SHOP, 0.36, x, 38, w, 8, glass);
  }
  put(g, "#ece6d6", 0.35, 6, 78, 32, 26); // 窓に貼った紙
  put(g, sign, 0.345, 8, 80, 28, 7);
  for (let k = 0; k < 4; k++) put(g, "#8a8478", 0.345, 9, 90 + k * 3, 20 + (k * 7) % 6, 1);
  put(g, "#d9dcda", 0.3, 79, 70, 1.6, 22); // 取っ手
  put(g, "#d9dcda", 0.3, 87, 70, 1.6, 22);
  put(g, "#8d857a", 0.05, 4, 106, 30, 13); // 店先の鉢
  for (let k = 0; k < 16; k++) put(g, ["#4c6a35", "#3d572b", "#64803f"][k % 3], 0.03, 3 + (k * 11) % 30, 94 + (k * 5) % 12, 5, 4);
  base(g);
};

// 1枚の絵に 4 × 4 で並べる
const CELLS = {
  houseDoor: (g) => {
    wallFace(g);
    put(g, "#b7b0a4", 0.5, 14, 28, 56, 92, paint); // 奥まった玄関
    door(g, "#6b4a33", 22, 36, 28, 84, 0.55);
    put(g, "#8a979b", 0.55, 54, 40, 9, 76, glass);
    put(g, "#fff1cf", 0.42, 64, 52, 4, 7);
    put(g, "#a39f97", 0.1, 10, 115, 64, 13);
    put(g, FRAME, 0, 86, 46, 30, 30);
    sash(g, 88, 48, 26, 25, { depth: 0.07, frame: FRAME, bar: 1.6 });
    put(g, "#8d9396", 0.0, 76, 74, 8, 12); // 郵便受け
  },
  houseYard: (g) => {
    wallFace(g);
    put(g, FRAME, 0, 16, 26, 96, 93);
    put(g, "#d3d4d0", 0, 14, 21, 100, 8);
    sash(g, 19, 30, 90, 87, { depth: 0.07, frame: FRAME, bar: 2.4, sill: false });
    base(g);
    put(g, "#9d9a92", 0, 22, 118, 84, 6);
  },
  houseBack: (g) => {
    wallFace(g);
    put(g, FRAME, 0, 16, 38, 38, 32);
    sash(g, 18, 40, 34, 27, { depth: 0.07, frame: FRAME, bar: 1.6 });
    for (let x = 18; x < 53; x += 3.4) put(g, "#b9bdba", 0, x, 40, 0.8, 27);
    vent(g, 78, 32);
    put(g, "#d5d3cc", 0, 112, 26, 3.4, 78);
    cooler(g, 78, 95);
    base(g);
  },
  apartmentDoor: (g) => {
    wallFace(g);
    put(g, "#6f685f", 0.9, 8, 14, 112, 105);
    put(g, "#8b8276", 1.05, 14, 18, 100, 101);
    put(g, "#3d4446", 0.95, 48, 30, 64, 89);
    for (const x of [50, 81]) put(g, SHOP, 1.0, x, 32, 29, 86, glass);
    put(g, "#fff3d2", 0.88, 30, 16, 60, 3);
    for (let k = 0; k < 12; k++) { put(g, "#7d8382", 0.96, 17 + (k % 3) * 9, 46 + Math.floor(k / 3) * 8, 8.4, 7.4); put(g, "#3c4041", 0.98, 18 + (k % 3) * 9, 48 + Math.floor(k / 3) * 8, 6, 1); } // 集合ポスト
    put(g, "#bdb9b0", 0.3, 8, 116, 112, 4);
    base(g);
  },
  apartmentYard: (g) => {
    put(g, "#d9d7d0", 1.0, 0, 0, 128, 128, paint);
    sash(g, 16, 24, 62, 96, { depth: 1.0, sill: false });
    sash(g, 88, 42, 26, 42, { depth: 1.0, bar: 1.8 });
    put(g, "#f4f3ef", 0.02, 0, 0, 128, 9, paint);
    put(g, "#d5d8d4", 0.12, 0, 9, 3.4, 119);
    for (let x = 1; x < 128; x += 4.27) bar(g, x, 70, 1.1, 24);
    bar(g, 0, 68, 128, 2.4);
    put(g, "#ffffff", 0.2, 0, 108, 128, 20, paint);
    put(g, "#2c3f20", 0.13, 0, 93, 128, 26);
    for (let k = 0; k < 260; k++) { // 植え込み
      const x = (k * 47.3) % 128, y = 92 + ((k * 29.7) % 28), shade = ["#3c5429", "#4d6a34", "#5f7c3f", "#334a24"][k % 4];
      put(g, shade, 0.02 + ((k * 13) % 7) * 0.02, x, y, 3.4, 2.6);
    }
    base(g);
  },
  apartmentBack: (g) => {
    wallFace(g);
    door(g, "#7c7468", 14, 38, 32, 82, 0.14);
    put(g, "#c1c4c0", 0, 54, 60, 15, 34);
    put(g, "#8c918f", 0.02, 61, 62, 0.8, 30);
    sash(g, 80, 42, 34, 32, { depth: 0.12, bar: 1.8 });
    for (let x = 82; x < 114; x += 3.6) put(g, "#a9adab", 0, x, 42, 0.9, 32);
    pipe(g, 74);
    base(g);
  },
  shopRed: shop("#6e4a35", (g) => { for (let x = 1; x < 128; x += 5.3) put(g, "#80583f", -0.02, x, 6, 2.8, 25); }), // 木の格子
  shopYellow: shop("#e9e2d0", (g) => { for (let x = 0; x < 128; x += 16) put(g, "#3f7a5c", 0, x, 5, 8, 27); }), // しまの日よけ
  shopWhite: shop("#dcdcd6", (g) => { put(g, "#2f5673", 0, 0, 27, 128, 3); for (const x of [30, 94]) put(g, "#44494b", -0.05, x, 5, 4, 6); }), // 白い板と、照らす明かり
  shutter: (g) => {
    put(g, "#a5a69f", 0.02, 0, 0, 128, 128);
    put(g, "#bdbbb0", 0, 0, 5, 128, 27);
    put(g, "#8d918f", 0.06, 4, 36, 120, 84);
    slats(g, 7, 38, 114, 81, 0.12);
    base(g);
  },
  officeDoor: (g) => {
    wallFace(g);
    put(g, "#83827c", 0.7, 6, 18, 116, 102);
    put(g, "#454b4d", 0.75, 12, 26, 104, 94);
    for (const x of [14, 40, 65, 91]) { put(g, SHOP, 0.8, x, 44, 23.5, 74, glass); put(g, SHOP, 0.8, x, 28, 23.5, 14, glass); }
    put(g, "#d9dcda", 0.72, 61, 74, 1.5, 20);
    put(g, "#d9dcda", 0.72, 66, 74, 1.5, 20);
    put(g, "#fff6e0", 0.68, 44, 20, 40, 3);
    base(g);
  },
  officeHall: (g) => {
    wallFace(g);
    put(g, "#6f7576", 0.22, 4, 22, 120, 84);
    for (const x of [6, 65]) { put(g, SHOP, 0.27, x, 38, 57, 66, glass); put(g, SHOP, 0.27, x, 24, 57, 12, glass); }
    put(g, "#c3c6c4", 0, 2, 105, 124, 3);
    base(g);
  },
  officeBack: (g) => {
    wallFace(g);
    door(g, "#8a8e8b", 16, 38, 30, 82, 0.12);
    slats(g, 68, 28, 44, 28, 0.06);
    cooler(g, 72, 95);
    pipe(g, 58);
    base(g);
  },
  shedShutter: (g) => {
    wallFace(g);
    put(g, "#7f8583", 0.0, 12, 18, 104, 102);
    slats(g, 16, 24, 96, 95, 0.16);
    base(g);
  },
  shedDoor: (g) => {
    wallFace(g);
    door(g, "#7e8784", 20, 54, 22, 66, 0.1);
    put(g, FRAME, 0, 64, 48, 46, 30);
    sash(g, 66, 50, 42, 26, { depth: 0.08, bar: 1.6 });
    base(g);
  },
  shedBack: (g) => { wallFace(g); pipe(g, 6); base(g); },
};
const CAVES = { houseDoor: [14, 70, 28, 115, 115, 0.55, 0], apartmentDoor: [8, 120, 14, 116, 116, 1.02, 0], apartmentYard: [3.4, 128, 9, 91, 119, 1, 0], officeDoor: [6, 122, 18, 119, 119, 0.78, 0] };
/** 1階の絵の、奥まった箱（facades.js の CAVES と同じ形）。 */
export const FRONT_CAVES = Object.keys(CELLS).map((name) => CAVES[name]);
const PLACE = Object.fromEntries(Object.keys(CELLS).map((name, i) => [name, [i % 4, i >> 2]]));

/** 1階の絵を1枚にまとめて描く。 */
export function FRONTS(g) {
  const size = g.canvas.width / 4, both = [g, g.aux, g.front];
  for (const [name, draw] of Object.entries(CELLS)) {
    for (const c of both) {
      c.save();
      c.beginPath();
      c.rect(PLACE[name][0] * size, PLACE[name][1] * size, size, size);
      c.clip();
      c.translate(PLACE[name][0] * size, PLACE[name][1] * size);
      c.scale(size / 128, size / 128);
    }
    draw(g);
    for (const c of both) c.restore();
  }
}
/** 壁 p→q から外へ out だけ張り出した、ひさし。 */
function ledge(b, p, q, n, out, y0, y1, tint) {
  const P = [p[0] + n[0] * out, p[1] + n[1] * out], Q = [q[0] + n[0] * out, q[1] + n[1] * out], l = Math.hypot(q[0] - p[0], q[1] - p[1]), u = [(q[0] - p[0]) / l, 0, (q[1] - p[1]) / l];
  const quad = (a, c, d, e, normal) => b.face("plain", [a, c, d, a, d, e], normal, null, tint), at = ([x, z], y) => [x, y, z];
  quad(at(P, y0), at(Q, y0), at(Q, y1), at(P, y1), [n[0], 0, n[1]]);
  quad(at(P, y1), at(Q, y1), at(q, y1), at(p, y1), [0, 1, 0]);
  quad(at(p, y0), at(q, y0), at(Q, y0), at(P, y0), [0, -1, 0]);
  quad(at(Q, y0), at(q, y0), at(q, y1), at(Q, y1), u);
  quad(at(p, y0), at(P, y0), at(P, y1), at(p, y1), u.map((v) => -v));
}

const SHOPS = ["shopRed", "shopYellow", "shopWhite", "shopWhite", "shutter"];
/** 壁ごとの、1階の絵の並び。main は、玄関を付ける壁（車道に面した、いちばん長い壁）か。 */
const PLANS = {
  house: (n, road, main) => Array.from({ length: n }, (_, k) => (main && k === n >> 1 ? "houseDoor" : road || k % 2 ? "houseYard" : "houseBack")),
  apartment: (n, road, main) => Array.from({ length: n }, (_, k) => (main && k === n >> 1 ? "apartmentDoor" : road ? "apartmentYard" : "apartmentBack")),
  office: (n, road, main) => Array.from({ length: n }, (_, k) => (main && k === n >> 1 ? "officeDoor" : road || k ? "officeHall" : "officeBack")),
  shop: (n, road, main, rng) => {
    if (!road) return PLANS.office(n, road, main);
    let kind;
    return Array.from({ length: n }, (_, k) => { // 2〜3部屋ごとに店が変わる。端は上の階への入口
      if (k % 3 === 0) kind = SHOPS[Math.floor(rng() * SHOPS.length)];
      return main && n > 2 && k === n - 1 ? "officeDoor" : kind;
    });
  },
  shed: (n, road, main) => Array.from({ length: n }, (_, k) => (!road ? "shedBack" : k % 3 === 1 || n === 1 ? "shedShutter" : main && k === 0 ? "shedDoor" : "shedBack")),
};

/** 輪郭 ring の建物の1階を描く関数。描いた壁では true を返す。bay は1部屋の幅、road(x, z) はそこに車道があるか。 */
export function frontage(set, ring, bay, road, rng) {
  const walls = ring.map((p, i) => {
    const q = ring[(i + 1) % ring.length], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz), n = [-dz / l, dx / l];
    const facing = l > bay / 2 && [0.25, 0.5, 0.75].filter((t) => [4, 8].some((d) => road(p[0] + dx * t + n[0] * d, p[1] + dz * t + n[1] * d))).length > 1;
    return { p, q, l, n, facing };
  });
  const main = walls.reduce((best, w) => (w.facing && w.l > (best?.l ?? 0) ? w : best), null);
  return (b, i, count, y0, y1, tint) => {
    const { p, q, n, facing } = walls[i], at = (t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], normal = [n[0], 0, n[1]];
    PLANS[set](count, facing, walls[i] === main, rng).forEach((name, k) => {
      const c = at(k / count), d = at((k + 1) / count), [col, line] = PLACE[name], E = 0.004;
      const shift = k + i * 5, u0 = shift + col / 4 + E, u1 = shift + (col + 1) / 4 - E, v0 = 1 - (line + 1) / 4 + E, v1 = 1 - line / 4 - E; // 整数だけずらすと、絵は同じで、窓の中の様子が変わる
      b.face("front", [[c[0], y0, c[1]], [d[0], y0, d[1]], [d[0], y1, d[1]], [c[0], y0, c[1]], [d[0], y1, d[1]], [c[0], y1, c[1]]], normal, [[u0, v0], [u1, v0], [u1, v1], [u0, v0], [u1, v1], [u0, v1]], tint);
      const high = y0 + (y1 - y0) * 0.78;
      if (name.endsWith("Door") && name !== "shedDoor") ledge(b, c, d, n, name === "houseDoor" ? 0.9 : 1.2, high, high + 0.12, "#c9cbc8");
      else if (name.startsWith("shop")) ledge(b, c, d, n, 0.7, high - (y1 - y0) * 0.07, high, "#d5d2c8");
    });
    return true;
  };
}