// 建物の1階。上の階とは別の絵を1部屋ずつ貼り、玄関・入口・店の構えを、車道に面した壁だけに付ける。
// 店の名前やロゴは入れない。壁の絵と同じく、赤の成分が 0x68 より暗い所はガラスとして光る。
const rect = (g, color, ...r) => { g.fillStyle = color; g.fillRect(...r); };
const WINDOW = "#3b4952", FRAME = "#f4f5f3";

const siding = (g) => { for (let y = 12; y < 128; y += 14) rect(g, "#ececec", 0, y, 128, 2); };
const base = (g) => rect(g, "#c4c3be", 0, 120, 128, 8); // 建物の足元のコンクリート
const ribs = (g) => { for (let x = 0; x < 128; x += 8) rect(g, "#dcdedd", x, 0, 2, 128); };
const slats = (g, x, y, w, h) => { rect(g, "#d3d6d4", x, y, w, h); for (let k = y; k < y + h; k += 5) rect(g, "#a9aeac", x, k, w, 1.5); };
/** 室外機 */
const cooler = (g, x) => {
  rect(g, "#dfe1de", x, 90, 36, 30);
  g.fillStyle = "#a5aaa8";
  g.beginPath();
  g.arc(x + 14, 105, 11, 0, 7);
  g.fill();
  rect(g, "#c9ccc9", x + 3, 104, 22, 1.5);
  rect(g, "#d5d3cc", x + 30, 20, 4, 70);
};
/** 店の構え。看板の帯の下に、大きなガラスと扉。 */
const shop = (sign, stripe) => (g) => {
  rect(g, sign, 0, 6, 128, 30);
  rect(g, stripe, 0, 30, 128, 6);
  rect(g, "#8b8f8e", 0, 36, 128, 4);
  rect(g, "#34434b", 0, 40, 128, 82);
  rect(g, "#5c7480", 0, 40, 128, 20);
  for (const x of [0, 62, 124]) rect(g, "#d9dcda", x, 40, 4, 82);
  rect(g, "#d9dcda", 0, 60, 62, 3);
  rect(g, "#b9b1a2", 6, 98, 52, 24); // 店先の台
  rect(g, "#e3e5e2", 92, 78, 3, 20); // 取っ手
  base(g);
};

// 1枚の絵に 4 × 4 で並べる
const CELLS = {
  houseDoor: (g) => {
    siding(g);
    rect(g, FRAME, 14, 32, 50, 90);
    rect(g, "#86664c", 18, 36, 32, 86);
    rect(g, WINDOW, 52, 40, 9, 78);
    rect(g, "#d8c9a8", 44, 76, 3, 14);
    rect(g, "#a9a7a0", 8, 118, 62, 10); // 玄関の段
    rect(g, FRAME, 82, 44, 30, 30);
    rect(g, WINDOW, 85, 47, 24, 24);
  },
  houseYard: (g) => {
    siding(g);
    rect(g, FRAME, 16, 32, 96, 88);
    rect(g, WINDOW, 20, 36, 42, 80);
    rect(g, "#4d5d67", 66, 36, 42, 80);
    base(g);
  },
  houseBack: (g) => {
    siding(g);
    rect(g, FRAME, 18, 42, 36, 32);
    rect(g, "#8e9da1", 21, 45, 30, 26);
    cooler(g, 74);
    base(g);
  },
  apartmentDoor: (g) => {
    rect(g, "#b8b1a4", 10, 16, 108, 106);
    rect(g, "#35424a", 40, 34, 72, 88);
    for (const x of [40, 74, 109]) rect(g, "#d5d8d6", x, 34, 3, 88);
    rect(g, "#fff3d2", 46, 24, 60, 5);
    for (let k = 0; k < 8; k++) rect(g, "#8f9695", 15 + (k % 2) * 10, 48 + (k >> 1) * 9, 9, 8); // 集合ポスト
    base(g);
  },
  apartmentYard: (g) => {
    rect(g, "#6f7a80", 12, 18, 104, 74);
    rect(g, "#2f3a42", 18, 24, 44, 68);
    rect(g, "#46535c", 66, 24, 44, 68);
    rect(g, "#7d8a62", 0, 92, 128, 30); // 植え込み
    for (let x = 3; x < 128; x += 13) rect(g, "#939f76", x, 94 + ((x * 7) % 9), 7, 5);
    base(g);
  },
  apartmentBack: (g) => {
    rect(g, "#a3988a", 14, 40, 34, 82);
    rect(g, "#d6d7d3", 41, 78, 3, 10);
    rect(g, "#c9cbc8", 54, 62, 14, 60); // 電気とガスの箱
    rect(g, "#e4e6e4", 80, 44, 34, 32);
    rect(g, "#8a989d", 83, 47, 28, 26);
    base(g);
  },
  shopRed: shop("#c1493b", "#f3e6d2"),
  shopYellow: shop("#dba63a", "#8a5a34"),
  shopWhite: shop("#e8e9e4", "#9a8f7c"),
  shutter: (g) => {
    rect(g, "#b9bab4", 0, 6, 128, 30);
    slats(g, 6, 40, 116, 82);
    base(g);
  },
  officeDoor: (g) => {
    rect(g, "#a4a9a9", 8, 22, 112, 100);
    rect(g, "#33434c", 14, 30, 100, 92);
    for (const x of [14, 38, 63, 87, 111]) rect(g, "#dfe2e1", x, 30, 3, 92);
    rect(g, "#dfe2e1", 14, 52, 100, 3);
    base(g);
  },
  officeHall: (g) => {
    rect(g, "#3d5261", 4, 30, 120, 74);
    rect(g, "#5d7685", 4, 30, 120, 16);
    for (const x of [4, 62, 120]) rect(g, "#d5d8d8", x, 30, 4, 74);
    base(g);
  },
  officeBack: (g) => {
    rect(g, "#9b9d99", 16, 40, 32, 82);
    slats(g, 66, 30, 46, 30);
    cooler(g, 70);
    base(g);
  },
  shedShutter: (g) => {
    ribs(g);
    rect(g, "#8f9593", 14, 22, 100, 100);
    slats(g, 18, 28, 92, 94);
    base(g);
  },
  shedDoor: (g) => {
    ribs(g);
    rect(g, "#8b9290", 20, 58, 24, 64);
    rect(g, "#e9ebea", 66, 50, 42, 28);
    rect(g, "#4b5a62", 69, 53, 36, 22);
    base(g);
  },
  shedBack: (g) => { ribs(g); rect(g, "#c3c7c6", 0, 0, 3, 128); base(g); },
};
const PLACE = Object.fromEntries(Object.keys(CELLS).map((name, i) => [name, [i % 4, i >> 2]]));

/** 1階の絵を1枚にまとめて描く。 */
export function FRONTS(g) {
  const size = g.canvas.width / 4;
  for (const [name, draw] of Object.entries(CELLS)) {
    g.save();
    g.beginPath();
    g.rect(PLACE[name][0] * size, PLACE[name][1] * size, size, size);
    g.clip();
    g.translate(PLACE[name][0] * size, PLACE[name][1] * size);
    g.scale(size / 128, size / 128);
    draw(g);
    g.restore();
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