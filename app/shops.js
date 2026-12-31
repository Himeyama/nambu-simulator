// コンビニ・成城石井・銀行の ATM・飲食店・郵便局・郵便ポスト・神社。場所は data/shops.json（scripts/build_shops.py が OpenStreetMap から決める）。
// 店は、いまある建物の、通りに面した壁に埋め込む構え。表は壁とほぼ同じ面で、店の中は壁の奥へ 1.05 m 入る。壁は、下の Shops の hole で開けて見せる。形と色は Wikimedia Commons の店の写真に合わせ、寸法は写真の扉（高さ約 2.1 m）と人から見積もった。
// 座標は、x = 壁に沿った横、y = 地面からの高さ、z = 壁から通りの向き。神社は、社殿の中心が原点で、z が表の向き。
// すき間の暗さは scripts/bake_vehicles.py が頂点ごとに焼き、data/shops-shade.bin に入れる。形を変えたら焼き直す。
import { add, kept } from "./cut.js?v=90";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { darken, shadeShapes } from "./shade.js?v=90";
import { markMaterial, Rooms } from "./rooms.js?v=90";
import { SHOPS } from "./storefronts.js?v=90";

const GROUND = -0.6, S = 2048;
const DEEP = 1.1, SINK = 1.05; // 店の構えの奥行きと、そのうち壁の奥へ沈める分。形は壁の面を z = 0 として作り、最後に sink で沈める
const GOTHIC = '"Yu Gothic", "Hiragino Kaku Gothic ProN", "Noto Sans JP", sans-serif', MINCHO = '"Yu Mincho", "Hiragino Mincho ProN", "Noto Serif JP", serif';

// ---------- 絵 ----------
/** 絵の中の場所 [x, y, 横, 縦]。 */
const CELLS = {
  white: [4, 4, 24, 24], store: [40, 0, 680, 400], diner: [730, 0, 680, 400], office: [1420, 0, 620, 400],
  goods: [0, 410, 512, 200], books: [520, 410, 512, 200], poster: [1040, 410, 480, 200], notice: [1530, 410, 300, 200], screen: [1840, 410, 200, 200],
  seven: [0, 620, 300, 200], lawson: [310, 620, 640, 120], famima: [960, 620, 640, 120], arches: [1610, 620, 240, 200], gusto: [1860, 620, 180, 180],
  seijo: [0, 830, 560, 200], yoshinoya: [570, 750, 380, 222], sukiya: [960, 750, 300, 248], post: [1270, 830, 560, 133], mcd: [1270, 750, 330, 70],
  mizuho: [0, 1040, 540, 90], smbc: [550, 1040, 540, 90], mufg: [1100, 1040, 540, 90], hamagin: [0, 1140, 540, 90], yucho: [550, 1140, 540, 90], sevenbank: [1100, 1140, 540, 90], resona: [0, 1240, 540, 90], kiraboshi: [550, 1240, 540, 90], aeonbank: [1100, 1240, 540, 90],
  copper: [0, 1340, 256, 256], tile: [266, 1340, 256, 256], wood: [532, 1340, 256, 256], lattice: [798, 1340, 256, 256], stone: [1064, 1340, 256, 256], brick: [1330, 1340, 256, 256], awning: [1596, 1340, 256, 128], yellow: [1596, 1478, 256, 118],
  coffee: [740, 1830, 340, 60], menu: [1650, 1040, 390, 290], slot: [0, 1610, 420, 300], slot1: [430, 1610, 300, 380], rope: [740, 1610, 128, 128], crest: [880, 1610, 200, 200], gyudon: [1090, 1610, 300, 110], curry: [1400, 1610, 300, 110], drive: [1710, 1610, 330, 110], hours: [1090, 1730, 300, 110], atm: [1400, 1730, 300, 110], milk: [1710, 1730, 145, 110], seijoTall: [1860, 1730, 120, 310], band: [1090, 1850, 300, 60], postTall: [1400, 1850, 160, 180],
};
/** 絵の中の場所の、[左, 下, 右, 上] の uv。 */
export const cellUV = (name) => { const [x, y, w, h] = CELLS[name], e = 1.5; return [(x + e) / S, 1 - (y + h - e) / S, (x + w - e) / S, 1 - (y + e) / S]; };
const hash = (i) => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

/** ロゴの絵 [ファイル, 使う範囲（幅と高さに対する割合）, 塗り替える色]。 */
const LOGOS = {
  seven: ["seven.svg", [0, 0, 0.158, 1]], lawson: ["lawson.svg", null, "#ffffff"], famima: ["familymart.svg", [0.225, 0, 0.775, 1]], arches: ["arches.svg"], gusto: ["gusto.svg"], seijo: ["seijo.svg", null, "#ffffff"], yoshinoya: ["yoshinoya.svg"], sukiya: ["sukiya.svg"], milk: ["lawson-can.svg"], post: ["post.svg", null, "#ffffff"],
  mizuho: ["mizuho.svg"], smbc: ["smbc.svg"], mufg: ["mufg.svg"], hamagin: ["hamagin.svg"], yucho: ["yucho.svg"], sevenbank: ["sevenbank.svg"], resona: ["resona.svg"], kiraboshi: ["kiraboshi.svg"], aeonbank: ["aeonbank.svg"],
};
const BANKS = Object.keys(LOGOS).slice(10);
const FIT = { milk: 0, smbc: -0.3, seven: 0.04, gusto: 0, sukiya: 0, yoshinoya: 0, arches: 0.02 }; // 枠の中の余白の割合。無ければ 0.1

function picture() {
  const canvas = Object.assign(document.createElement("canvas"), { width: S, height: S }), g = canvas.getContext("2d");
  let ox = 0, oy = 0;
  const fill = (tint, x, y, w, h) => { g.fillStyle = tint; g.fillRect(ox + x, oy + y, w, h); };
  const text = (words, x, y, size, ink, { font = GOTHIC, weight = "bold", align = "center", width } = {}) => { Object.assign(g, { fillStyle: ink, font: `${weight} ${size}px ${font}`, textAlign: align, textBaseline: "middle" }); g.fillText(words, ox + x, oy + y, width); };
  const bleed = (tint, w, h) => fill(tint, -5, -5, w + 10, h + 10); // 遠くで、となりの色がにじまないように
  const cell = (name, draw) => { const [x, y, w, h] = CELLS[name]; g.save(); g.beginPath(); g.rect(x - 5, y - 5, w + 10, h + 10); g.clip(); [ox, oy] = [x, y]; draw(w, h); g.restore(); };
  const pick = (list, i) => list[Math.floor(hash(i) * list.length)];
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, S, S);
  const PACKS = ["#d8433a", "#f0c23a", "#3f8f4d", "#ece7d8", "#e58a2c", "#2f6fb0", "#8b4a2f", "#f4f4f0", "#d9668a", "#69b7c9"];
  /** 棚に並ぶ品物。 */
  const shelf = (x, y, w, h, rows, seed, wide = 13) => {
    fill("#dfe3e2", x, y, w, h);
    for (let r = 0; r < rows; r++) {
      const base = y + (h * (r + 1)) / rows - 5, tall = h / rows - 10;
      fill("rgba(40,44,46,.28)", x, base - tall - 5, w, 7);
      for (let i = 0; i * wide < w - wide; i++) { const t = tall * (0.62 + 0.3 * hash(seed + r * 31 + (i >> 1))); fill(pick(PACKS, seed + r * 57 + (i >> 1)), x + i * wide + 1, base - t, wide - 2, t); fill("rgba(255,255,255,.5)", x + i * wide + 3, base - t * 0.72, wide - 6, t * 0.2); fill("rgba(0,0,0,.16)", x + i * wide + wide - 3, base - t, 2, t); }
      fill("#f7f6ef", x, base, w, 5); for (let i = 0; i < w; i += 27) fill("#e4d24a", x + i, base + 1, 14, 3);
    }
  };
  cell("store", (w, h) => { // 店の奥。天井の灯り、奥の冷蔵棚、手前の棚の列
    fill("#eef0ec", 0, 0, w, h); fill("#fbfbf6", 0, 0, w, 74);
    for (let i = 0; i < 4; i++) { g.fillStyle = "#ffffff"; g.beginPath(); g.moveTo(ox + 60 + i * 160, oy + 6); g.lineTo(ox + 150 + i * 160, oy + 6); g.lineTo(ox + 170 + i * 128, oy + 60); g.lineTo(ox + 130 + i * 128, oy + 60); g.fill(); }
    fill("#cfd6d6", 0, 74, w, 20); shelf(20, 96, 640, 130, 4, 3, 10);
    for (let i = 0; i < 9; i++) fill("#aeb7b8", 20 + i * 80, 96, 3, 130);
    fill("#d9d5ca", 0, 226, w, h - 226); for (let i = 0; i < 4; i++) { const x = 14 + i * 170; shelf(x, 186, 142, 186, 5, 40 + i * 9, 12); fill("#f2f2ee", x, 180, 142, 8); fill("rgba(0,0,0,.2)", x, 372, 142, 10); }
  });
  cell("diner", (w, h) => { // 飲食店の中。木目の壁、下げた灯り、椅子とテーブル
    fill("#d9b98c", 0, 0, w, h); fill("#6e4a32", 0, 0, w, 46); for (let i = 0; i < 9; i++) fill("rgba(90,55,30,.12)", i * 78, 46, 3, h);
    for (let i = 0; i < 7; i++) { fill("#3a2a20", 48 + i * 96, 0, 2, 74); g.fillStyle = "#fff3cf"; g.beginPath(); g.ellipse(ox + 49 + i * 96, oy + 84, 19, 13, 0, 0, 7); g.fill(); }
    for (let i = 0; i < 5; i++) { fill("#f6efdf", 22 + i * 134, 120, 106, 66); fill(pick(["#b8612c", "#8d3d22", "#c98b34"], i), 32 + i * 134, 128, 60, 48); g.fillStyle = "#f3e2b8"; g.beginPath(); g.ellipse(ox + 62 + i * 134, oy + 152, 20, 14, 0, 0, 7); g.fill(); }
    for (let i = 0; i < 6; i++) { const x = 10 + i * 114; fill("#7c2f26", x, 236, 88, 92); fill("#94402f", x, 232, 88, 9); fill("#5b3a28", x - 6, 300, 100, 12); fill("#3f2b20", x + 38, 312, 10, 60); }
    fill("#8f6b4a", 0, 372, w, 28);
  });
  cell("office", (w, h) => { // 窓口。番号の表示、受付の台、待つ椅子
    fill("#f0efe9", 0, 0, w, h); fill("#ffffff", 0, 0, w, 40); for (let i = 0; i < 5; i++) fill("#fffdf2", 30 + i * 124, 10, 70, 14);
    fill("#e3ddd0", 0, 40, w, 150); for (let i = 0; i < 4; i++) { fill("#c8102e", 24 + i * 150, 74, 122, 30); text(["郵便", "貯金", "保険", "ATM"][i], 85 + i * 150, 90, 20, "#ffffff"); }
    for (let i = 0; i < 7; i++) fill(pick(["#6f8fae", "#d9b25a", "#a7bfa0"], i), 36 + i * 86, 124, 46, 56);
    fill("#cdb48e", 0, 190, w, 90); fill("#e9dcc2", 0, 184, w, 12); for (let i = 0; i < 5; i++) fill("#4c7d63", 30 + i * 120, 300, 88, 54);
    fill("#c9c6bd", 0, 354, w, 46);
  });
  cell("goods", (w, h) => shelf(0, 0, w, h, 4, 71, 16));
  cell("books", (w, h) => { fill("#d8dcdb", 0, 0, w, h); for (let r = 0; r < 3; r++) for (let i = 0; i < 13; i++) { const x = i * 40 + 2, y = 6 + r * 66; fill(pick(["#e8d9c9", "#d8433a", "#f2c94c", "#5b8fc0", "#f3f1ea", "#c06a8e", "#4d9a6a"], r * 19 + i), x, y, 35, 54); fill("rgba(255,255,255,.85)", x + 3, y + 4, 29, 11); fill(pick(["#d8433a", "#22262a", "#2f6fb0"], i + r), x + 5, y + 6, 22, 6); fill("rgba(90,70,60,.35)", x + 9, y + 20, 18, 30); } });
  cell("poster", (w, h) => { for (let i = 0; i < 4; i++) { const x = i * 120; fill(["#fbe9c8", "#e2442e", "#f6f4ec", "#2f7d4f"][i], x + 3, 3, 114, h - 6); fill(["#c23b22", "#ffe27a", "#e08a2c", "#f3f0dd"][i], x + 12, 14, 96, 24); g.fillStyle = ["#a9652f", "#f7dfb0", "#d9a14b", "#e9c66a"][i]; g.beginPath(); g.ellipse(ox + x + 60, oy + 104, 42, 34, 0, 0, 7); g.fill(); g.fillStyle = "rgba(255,255,255,.4)"; g.beginPath(); g.ellipse(ox + x + 50, oy + 92, 18, 10, 0, 0, 7); g.fill(); for (let k = 0; k < 3; k++) fill("rgba(40,30,24,.65)", x + 16, 152 + k * 13, 60 + hash(i * 5 + k) * 26, 5); } });
  cell("notice", (w, h) => { fill("#e9eef0", 0, 0, w, h); for (let i = 0; i < 6; i++) { const x = 10 + (i % 3) * 96, y = 10 + (i > 2 ? 94 : 0); fill("#ffffff", x, y, 88, 86); fill(pick(["#c8102e", "#1f7a4a", "#e08a2c"], i + 3), x + 6, y + 6, 76, 16); for (let k = 0; k < 6; k++) fill("#8f979a", x + 8, y + 30 + k * 9, 46 + hash(i * 7 + k) * 26, 3); } });
  cell("screen", (w, h) => { fill("#123a5e", 0, 0, w, h); fill("#e8f2f8", 8, 8, w - 16, 36); for (let i = 0; i < 6; i++) fill(i === 5 ? "#f0c23a" : "#6fb7dd", 14 + (i % 2) * 90, 58 + Math.floor(i / 2) * 46, 80, 36); });
  for (const name of ["lawson", "famima", "arches", "seven", "gusto", "yoshinoya", "sukiya", "seijo", "post", ...BANKS]) cell(name, (w, h) => bleed({ lawson: "#0a57a8", famima: "#ffffff", arches: "#c8161d", gusto: "#d8101c", yoshinoya: "#f08300", sukiya: "#d9001b", seijo: "#b3123f", post: "#d0112b", mizuho: "#2a3c8f", smbc: "#004831" }[name] ?? "#ffffff", w, h));
  cell("mcd", (w, h) => { bleed("#3b2a22", w, h); text("McDonald's", w / 2, h / 2 + 2, 60, "#ffffff", { font: 'Arial, "Helvetica Neue", sans-serif', weight: "900", width: w - 14 }); });
  /** 金属の屋根や木目の模様。色は、頂点の色を掛ける。 */
  cell("copper", (w, h) => { fill("#f4f4f4", 0, 0, w, h); for (let i = 0; i < 8; i++) { fill("#cfcfcf", i * 32 + 24, 0, 4, h); fill("#ffffff", i * 32 + 27, 0, 4, h); fill("#a8a8a8", i * 32 + 31, 0, 1, h); } for (let i = 0; i < 60; i++) fill(`rgba(70,80,74,${0.04 + hash(i) * 0.08})`, hash(i + 90) * w, hash(i + 40) * h, 4 + hash(i * 3) * 18, 20 + hash(i * 7) * 60); for (let k = 0; k < 4; k++) fill("rgba(60,60,60,.25)", 0, k * 64, w, 2); });
  cell("tile", (w, h) => { fill("#dcdcdc", 0, 0, w, h); for (let r = 0; r < 8; r++) for (let i = 0; i < 9; i++) { const x = i * 32 - (r % 2) * 0, y = r * 32; const s = g.createLinearGradient(ox + x, 0, ox + x + 32, 0); s.addColorStop(0, "#8a8a8a"); s.addColorStop(0.35, "#ffffff"); s.addColorStop(1, "#9a9a9a"); g.fillStyle = s; g.fillRect(ox + x, oy + y, 32, 30); fill("#5a5a5a", x, y + 29, 32, 3); } });
  cell("wood", (w, h) => { fill("#ececec", 0, 0, w, h); for (let i = 0; i < 110; i++) fill(`rgba(60,40,24,${0.05 + hash(i) * 0.12})`, hash(i * 3) * w, 0, 1 + hash(i * 5) * 3, h); });
  cell("lattice", (w, h) => { fill("#5a4632", 0, 0, w, h); for (let i = 0; i < 13; i++) { fill("#f0e6d4", i * 20, 0, 0, 0); fill("#ffffff", i * 21, 0, 6, h); fill("#e2e2e2", 0, i * 21, w, 6); } fill("#ffffff", 0, 0, w, 12); fill("#ffffff", 0, h - 12, w, 12); fill("#ffffff", 0, 0, 12, h); fill("#ffffff", w - 12, 0, 12, h); });
  cell("stone", (w, h) => { fill("#eeeeee", 0, 0, w, h); for (let i = 0; i < 1500; i++) { const v = 150 + Math.floor(hash(i) * 105); fill(`rgba(${v},${v},${v - 6},.6)`, hash(i * 3 + 1) * w, hash(i * 7 + 2) * h, 2 + hash(i * 5) * 3, 2 + hash(i * 9) * 3); } });
  cell("brick", (w, h) => { fill("#c9c5bd", 0, 0, w, h); for (let r = 0; r < 16; r++) for (let i = -1; i < 5; i++) { const v = 205 + Math.floor(hash(r * 11 + i) * 50); fill(`rgb(${v},${v},${v})`, i * 56 + (r % 2) * 28 + 2, r * 16 + 2, 52, 12); } });
  cell("awning", (w, h) => { for (let i = 0; i < 16; i++) fill(i % 2 ? "#ffffff" : "#cf1f2b", i * 16, 0, 16, h); });
  cell("yellow", (w, h) => { for (let i = 0; i < 16; i++) fill(i % 2 ? "#fff3c4" : "#f7b500", i * 16, 0, 16, h); });
  cell("menu", (w, h) => { fill("#241a16", 0, 0, w, h); for (let i = 0; i < 6; i++) { const x = 12 + (i % 3) * 126, y = 40 + (i > 2 ? 124 : 0); fill("#f5ecd8", x, y, 114, 112); fill(pick(["#a3491f", "#7f3018", "#c98b34"], i), x + 6, y + 6, 102, 66); g.fillStyle = "#f3e0b0"; g.beginPath(); g.ellipse(ox + x + 57, oy + y + 40, 36, 24, 0, 0, 7); g.fill(); g.fillStyle = "#8a3c1c"; g.beginPath(); g.ellipse(ox + x + 57, oy + y + 36, 28, 16, 0, 0, 7); g.fill(); fill("#4a3a30", x + 8, y + 80, 64, 7); fill("#d8101c", x + 8, y + 94, 40, 10); } text("MENU", w / 2, 21, 26, "#f7e7b8"); });
  /** 郵便ポストの正面。取り集めの時刻の札と、差し入れ口。 */
  const plate = (x, y, w, h, words) => { fill("#b9bdbd", x, y, w, h); fill("#8d9393", x + 4, y + 4, w - 8, 34); fill("#17191a", x + 12, y + 13, w - 24, 17); fill("#dfe3e2", x + 10, y + 8, w - 20, 6); fill("#fbfbf8", x + 10, y + 46, w - 20, h - 56); text(words, x + w / 2, y + 60, 15, "#1c2023", { width: w - 30 }); for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) fill("#8f979a", x + 20 + (c * (w - 40)) / 3, y + 76 + r * 12, (w - 40) / 3 - 10, 3); };
  const emblem = (x, y, size) => { text("郵便", x, y, size, "#ffffff"); fill("#ffffff", x - size * 0.75, y + size * 0.72, size * 1.5, size * 0.17); fill("#ffffff", x - size * 0.75, y + size * 1.02, size * 1.5, size * 0.17); fill("#ffffff", x - size * 0.1, y + size * 1.02, size * 0.2, size * 0.66); text("POST", x, y + size * 2.15, size * 0.8, "#ffffff", { font: "Arial, sans-serif" }); };
  cell("slot", (w, h) => { fill("#cf1620", 0, 0, w, h); plate(14, 12, 188, 150, "手紙・はがき"); plate(218, 12, 188, 150, "その他郵便物"); emblem(w / 2, 194, 32); });
  cell("slot1", (w, h) => { fill("#cf1620", 0, 0, w, h); plate(26, 20, 248, 176, "郵便物"); emblem(w / 2, 240, 44); });
  cell("rope", (w, h) => { fill("#e6d6a4", 0, 0, w, h); for (let i = -4; i < 9; i++) { g.strokeStyle = "rgba(120,92,40,.7)"; g.lineWidth = 6; g.beginPath(); g.moveTo(ox + i * 32, oy); g.lineTo(ox + i * 32 + 64, oy + h); g.stroke(); } });
  cell("crest", (w, h) => { fill("#8a5a34", 0, 0, w, h); g.fillStyle = "#e6c15a"; g.beginPath(); g.arc(ox + w / 2, oy + h / 2, 74, 0, 7); g.fill(); for (let k = 0; k < 3; k++) { const a = (k * Math.PI * 2) / 3; g.fillStyle = "#4d3018"; g.beginPath(); g.arc(ox + w / 2 + Math.cos(a) * 34, oy + h / 2 + Math.sin(a) * 34, 24, 0, 7); g.fill(); } });
  const words = (name, back, line, size, ink, font) => cell(name, (w, h) => { bleed(back, w, h); text(line, w / 2, h / 2 + 3, size, ink, { width: w - 16, ...font }); });
  words("gyudon", "#201d1c", "牛丼", 92, "#ffe100"); words("curry", "#201d1c", "カレー", 86, "#ffe100"); words("drive", "#f5b400", "ドライブスルー", 44, "#241a16"); words("hours", "#2a211c", "24時間営業", 46, "#ffd23c"); words("atm", "#0f8a4b", "ATM", 84, "#ffffff"); words("band", "#d0112b", "〒 郵便局", 40, "#ffffff");
  words("coffee", "#1e3932", "STARBUCKS COFFEE", 33, "#ffffff", { font: '"Avenir Next", "Segoe UI", Arial, sans-serif', weight: "600" });
  cell("seijoTall", (w, h) => { fill("#b3123f", 0, 0, w, h); [..."成城石井"].forEach((c, i) => text(c, w / 2, 48 + i * 71, 66, "#ffffff")); });
  cell("postTall", (w, h) => { fill("#ffffff", 0, 0, w, h); fill("#d0112b", 0, 0, w, 122); fill("#ffffff", 40, 26, 80, 13); fill("#ffffff", 40, 51, 80, 13); fill("#ffffff", 73, 51, 14, 50); text("郵便局", w / 2, 152, 40, "#d0112b"); });

  const map = new THREE.CanvasTexture(canvas);
  Object.assign(map, { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 });
  const jobs = Object.entries(LOGOS).map(async ([name, [file, part, tint]]) => {
    const source = await (await fetch(new URL(`logos/${file}?v=2`, import.meta.url))).text(), doc = new DOMParser().parseFromString(source, "image/svg+xml").documentElement, box = doc.getAttribute("viewBox")?.trim().split(/[\s,]+/).map(Number) ?? [0, 0, parseFloat(doc.getAttribute("width")), parseFloat(doc.getAttribute("height"))];
    const [cx, cy, cw, ch] = CELLS[name], [u, v, pw, ph] = part ?? [0, 0, 1, 1], room = 1 - 2 * (FIT[name] ?? 0.1), k = Math.min((cw * room) / (box[2] * pw), (ch * room) / (box[3] * ph)) * (["gusto", "sukiya", "yoshinoya"].includes(name) ? 1.004 : 1), [w, h] = [box[2] * k, box[3] * k];
    if (!doc.getAttribute("viewBox")) doc.setAttribute("viewBox", box.join(" "));
    doc.setAttribute("width", w); doc.setAttribute("height", h);
    const image = new Image();
    image.src = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(doc)], { type: "image/svg+xml" }));
    await image.decode();
    const own = Object.assign(document.createElement("canvas"), { width: Math.ceil(w * pw), height: Math.ceil(h * ph) }), o = own.getContext("2d");
    o.drawImage(image, -u * w, -v * h, w, h);
    if (tint) { o.globalCompositeOperation = "source-in"; o.fillStyle = tint; o.fillRect(0, 0, own.width, own.height); }
    URL.revokeObjectURL(image.src);
    g.save(); g.beginPath(); g.rect(cx, cy, cw, ch); g.clip(); g.drawImage(own, cx + (cw - own.width) / 2, cy + (ch - own.height) / 2); g.restore();
  });
  Promise.allSettled(jobs).then((list) => { for (const r of list) if (r.status === "rejected") console.error("店のロゴを読めませんでした", r.reason); map.needsUpdate = true; });
  return map;
}
let sheet = null;
/** 店の絵。アゼリアの看板 (azalea.js) も同じものを使う。 */
export const shopSheet = () => (sheet ??= picture());

// ---------- 形 ----------
const REPEAT = { brick: 1.2, stone: 1.5, wood: 2.2, lattice: 2.2 }; // 模様を繰り返す大きさ (m)
const tone = new THREE.Color(), va = new THREE.Vector3(), vb = new THREE.Vector3();
/** 面を細かく分けながら集める。焼いた暗さは頂点に持つので、大きな面も 0.5 m ほどに分ける。 */
class Gear {
  constructor() { Object.assign(this, { position: [], normal: [], uv: [], color: [], glow: [], index: [], hulls: [] }); }
  /** 点の格子 at(u, v) を張る。u と v は 0〜1。 */
  sheet(at, nu, nv, tint, { cell = "white", glow = 0, flip = false, smooth = false } = {}) {
    const first = this.position.length / 3, [u0, v0, u1, v1] = cellUV(cell), e = 1e-3;
    tone.set(tint);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = at(u, v), [a, b] = [Math.min(u, 1 - e), Math.min(v, 1 - e)], o = smooth || nu > 1 || nv > 1 ? at(a, b) : at(0, 0), k = nu > 1 || smooth ? e : 1, l = nv > 1 || smooth ? e : 1;
      const q = at(k === 1 ? 1 : a + e, k === 1 ? 0 : b), r = at(l === 1 ? 0 : a, l === 1 ? 1 : b + e);
      va.set(q[0] - o[0], q[1] - o[1], q[2] - o[2]).cross(vb.set(r[0] - o[0], r[1] - o[1], r[2] - o[2])).normalize();
      if (flip) va.negate();
      this.position.push(...p); this.normal.push(va.x, va.y, va.z);
      this.uv.push(u0 + (u1 - u0) * u, v0 + (v1 - v0) * v);
      this.color.push(tone.r, tone.g, tone.b); this.glow.push(glow);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = first + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; this.index.push(...(flip ? [a, d, b, a, c, d] : [a, b, d, a, d, c])); }
  }
  /** 4つの角（表から見て、左下・右下・右上・左上）の面。 */
  quad(p, q, r, s, tint, options = {}) {
    const step = options.step ?? 0.55, l = Math.max(Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), 1e-6), h = Math.hypot(s[0] - p[0], s[1] - p[1], s[2] - p[2]);
    const at = (u, v) => p.map((_, k) => (p[k] + (q[k] - p[k]) * u) * (1 - v) + (s[k] + (r[k] - s[k]) * u) * v);
    const repeat = REPEAT[options.cell], [nu, nv] = repeat ? [Math.max(1, Math.round(l / repeat)), Math.max(1, Math.round(h / repeat))] : [1, 1];
    if (nu * nv > 1 && !options.once) { for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) this.quad(at(i / nu, j / nv), at((i + 1) / nu, j / nv), at((i + 1) / nu, (j + 1) / nv), at(i / nu, (j + 1) / nv), tint, { ...options, once: true }); return; }
    this.sheet(at, Math.max(1, Math.min(26, Math.ceil(l / step))), Math.max(1, Math.min(12, Math.ceil(h / step))), tint, options);
  }
  /** 範囲で指定する箱。faces は描く面（x- x+ y- y+ z- z+ の頭文字 l r d u b f）。cells は面ごとの絵。 */
  box(x0, x1, y0, y1, z0, z1, tint, { faces = "lrdubf", cells = {}, ...options } = {}) {
    const put = (name, ...p) => { if (faces.includes(name)) this.quad(...p, tint, { ...options, cell: cells[name] ?? options.cell ?? "white" }); };
    put("f", [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    put("b", [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    put("r", [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
    put("l", [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    put("u", [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
    put("d", [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
  }
  /** a から b への丸い棒。r2 は b の側の太さ。 */
  rod(a, b, r, tint, { r2 = r, sides = 12, parts = 1, caps = true, ...options } = {}) {
    const A = new THREE.Vector3(...a), way = new THREE.Vector3(...b).sub(A), l = way.length(), d = way.clone().normalize(), x = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), y = d.clone().cross(x);
    const at = (u, v) => { const w = -u * Math.PI * 2, s = r + (r2 - r) * v, c = Math.cos(w) * s, e = Math.sin(w) * s; return [0, 1, 2].map((k) => A.getComponent(k) + d.getComponent(k) * l * v + x.getComponent(k) * c + y.getComponent(k) * e); };
    this.sheet(at, sides, parts, tint, { ...options, smooth: true, flip: true });
    if (caps) for (const [v, f] of [[0, false], [1, true]]) this.sheet((u, t) => { const p = at(u, v), c = a.map((q, k) => q + (b[k] - q) * v); return p.map((q, k) => q + (c[k] - q) * t); }, sides, 1, tint, { ...options, flip: !f });
  }
  /** 回転体。line は [半径, 高さ] の並び。 */
  turn(x, z, line, tint, { sides = 16, ...options } = {}) {
    for (let i = 1; i < line.length; i++) { const [p, q] = [line[i - 1], line[i]]; this.sheet((u, v) => { const w = -u * Math.PI * 2, r = p[0] + (q[0] - p[0]) * v; return [x + Math.cos(w) * r, p[1] + (q[1] - p[1]) * v, z + Math.sin(w) * r]; }, sides, 1, tint, { ...options, flip: false }); }
  }
  /** 建物の壁の奥へ沈める。 */
  sink() { for (let i = 2; i < this.position.length; i += 3) this.position[i] -= SINK; for (const h of this.hulls) { h[4] -= SINK; h[5] -= SINK; } return this; }
  /** 歩く人が当たる箱。 */
  hull(x0, x1, y0, y1, z0, z1) { this.hulls.push([x0, x1, y0, y1, z0, z1]); }
  build() {
    const g = new THREE.BufferGeometry();
    for (const [name, size] of [["position", 3], ["normal", 3], ["uv", 2], ["color", 3], ["glow", 1]]) g.setAttribute(name, new THREE.Float32BufferAttribute(this[name], size));
    g.setIndex(this.index);
    return g;
  }
}

/** 店ごとの色。band は看板の帯 [高さの割合の始まり, 終わり, 色]。 */
const BRANDS = {
  seven: { band: [[0, 1, "#f7f7f4"], [0.1, 0.27, "#c8102e"], [0.36, 0.64, "#0a8f4b"], [0.73, 0.9, "#f0801f"]], logo: ["seven", 1.42, 0.95], face: "#d9c8a8", skin: "brick", frame: "#3b3f42", room: "store" },
  lawson: { band: [[0, 1, "#0a57a8"], [0, 0.14, "#f4f6f7"], [0.14, 0.18, "#e4588f"]], logo: ["lawson", 3.4, 0.64], face: "#a5533c", skin: "brick", frame: "#2f3335", room: "store" },
  famima: { band: [[0, 1, "#ffffff"], [0.7, 1, "#00a13f"], [0.13, 0.18, "#0b8fd6"], [0.03, 0.08, "#0b8fd6"]], logo: ["famima", 2.9, 0.54, -0.1], face: "#ecebe6", skin: "white", frame: "#c8cccd", room: "store" },
  seijo: { band: [[0, 1, "#e4e4df"], [0.05, 0.95, "#b3123f"]], logo: ["seijo", 2.6, 0.93], face: "#c9cac6", skin: "stone", frame: "#8f9598", room: "store" },
  yoshinoya: { band: [[0, 1, "#f08300"], [0, 0.07, "#1f4a35"]], logo: ["yoshinoya", 1.75, 1.02], face: "#8d8781", skin: "brick", frame: "#4a2f22", room: "diner" },
  sukiya: { band: [[0, 1, "#201d1c"], [0, 0.08, "#d9001b"]], logo: ["sukiya", 1.36, 1.12], face: "#99513d", skin: "brick", frame: "#34505f", room: "diner" },
  gusto: { band: [[0, 1, "#cf1322"], [0.94, 1, "#ffffff"]], logo: ["gusto", 1.1, 1.1], face: "#f0eee8", skin: "white", frame: "#3a2320", room: "diner" },
  mcd: { band: [[0, 1, "#3b2a22"], [0, 0.07, "#c8161d"]], logo: ["mcd", 3.2, 0.68], face: "#7d4a37", skin: "brick", frame: "#2d2624", room: "diner" },
  post: { band: [[0, 1, "#d0112b"], [0.95, 1, "#e9e9e4"]], logo: ["post", 2.9, 0.69], face: "#e9e8e2", skin: "white", frame: "#a9adad", room: "office" },
  starbucks: { band: [[0, 1, "#1e3932"], [0, 0.05, "#b9905c"]], logo: ["coffee", 4.1, 0.72], face: "#6b4a33", skin: "wood", frame: "#23211f", room: "diner" },
};
const DOOR = -0.6; // rooms.js の部屋の、扉の横位置
const OPEN = 2.6, HEAD = 3.72; // 看板の下端と上端

/** 看板の帯。x0〜x1 を、奥行き z0〜z1 で描く。 */
function band(b, brand, x0, x1, z0, z1, ends = "lr") {
  const tall = HEAD - OPEN;
  for (const [i, [p, q, tint]] of BRANDS[brand].band.entries()) {
    const out = i * 0.004, [y0, y1] = [OPEN + tall * p, OPEN + tall * q], glow = 0.3;
    if (!i) b.box(x0, x1, y0, y1, z0, z1, tint, { faces: `fbud${ends}`, glow, step: 0.7 });
    else b.box(x0 - (ends ? out : 0), x1 + (ends ? out : 0), y0, y1, z0, z1 + out, tint, { faces: `f${ends}`, glow, step: 1.2 });
  }
}
/** 絵を貼った板。表は +z。 */
const plate = (b, name, x, y, z, w, h, glow = 0.3, tint = "#ffffff") => b.quad([x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z], tint, { cell: name, glow, step: 9 });

/** 店の構え。w は間口。 */
function front(brand, w) {
  const b = new Gear(), glass = new Gear(), dim = new Gear(), look = BRANDS[brand], h = w / 2, D = DEEP, Z = D - 0.08, pier = w > 6 ? 0.55 : 0.34, food = look.room === "diner", post = brand === "post";
  // 床と基礎、奥の絵、天井と灯り
  b.box(-h, h, -0.9, 0.06, D - 0.1, D + 0.02, "#b7b4ab", { faces: "fulr", cell: "stone" });
  const inner = [-h + pier, h - pier];
  dim.quad([inner[0], 0.06, D - 0.1], [inner[1], 0.06, D - 0.1], [inner[1], 0.06, 0.2], [inner[0], 0.06, 0.2], "#b7b4ab", { cell: "stone" });
  const rooms = Math.max(1, Math.round((inner[1] - inner[0]) / 3.6));
  for (let i = 0; i < rooms; i++) { const [p, q] = [i, i + 1].map((k) => inner[0] + ((inner[1] - inner[0]) * k) / rooms); dim.quad([p, 0.06, 0.2], [q, 0.06, 0.2], [q, OPEN, 0.2], [p, OPEN, 0.2], "#ffffff", { cell: look.room, glow: food ? 0.4 : 0.62, step: 9 }); }
  dim.quad([inner[0], OPEN, 0.2], [inner[1], OPEN, 0.2], [inner[1], OPEN, D], [inner[0], OPEN, D], "#f4f3ee", { glow: 0.3 });
  for (let i = 0; i < Math.round(w / 1.8); i++) { const x = -h + (i + 0.5) * (w / Math.round(w / 1.8)); dim.box(x - 0.6, x + 0.6, OPEN - 0.05, OPEN - 0.01, 0.42, 0.56, food ? "#ffe9bd" : "#ffffff", { faces: "dfb", glow: 1, step: 9 }); }
  // 両端の柱型
  for (const s of [-1, 1]) {
    const [x0, x1] = s < 0 ? [-h, -h + pier] : [h - pier, h], skin = look.skin === "white" ? "white" : look.skin;
    b.quad([x0, 0.06, D], [x1, 0.06, D], [x1, OPEN, D], [x0, OPEN, D], look.face, { cell: skin });
    for (const [x, out] of [[s < 0 ? x0 : x1, s], [s < 0 ? x1 : x0, -s]]) { const back = D - 0.1, [p, q] = out > 0 ? [D, back] : [back, D]; b.quad([x, -0.6, p], [x, -0.6, q], [x, OPEN, q], [x, OPEN, p], look.face, { cell: skin }); }
  }
  // ガラスの枠と、自動ドア
  const wide = w > 6 ? 1.9 : 1.5, door = w > 9 ? -0.6 : w > 6 ? 0.5 : 0.35, frame = (x0, x1, y0, y1, z0 = Z - 0.05, z1 = Z + 0.02) => b.box(x0, x1, y0, y1, z0, z1, look.frame, { step: 1.3 });
  frame(inner[0], inner[1], OPEN - 0.09, OPEN); frame(inner[0], inner[1], 2.1, 2.17);
  const cuts = [];
  for (const [p, q] of [[inner[0], door - wide / 2], [door + wide / 2, inner[1]]]) { const n = Math.max(1, Math.round((q - p) / 1.5)); for (let i = 0; i <= n; i++) cuts.push(p + ((q - p) * i) / n); }
  for (const x of cuts) frame(x - 0.03, x + 0.03, 0.06, OPEN);
  const low = food ? 0.72 : 0.16; // 腰の高さ
  for (const [p, q] of [[inner[0], door - wide / 2], [door + wide / 2, inner[1]]]) if (q - p > 0.1) {
    b.box(p, q, 0.06, low, Z - 0.08, Z, food ? look.face : "#8f9496", { faces: "fub", cell: food ? look.skin : "white" });
    glass.quad([p, low, Z - 0.01], [q, low, Z - 0.01], [q, OPEN - 0.09, Z - 0.01], [p, OPEN - 0.09, Z - 0.01], "#ffffff", { step: 99 });
  }
  for (const s of [-1, 1]) { // 引き戸
    const [p, q] = s < 0 ? [door - wide / 2, door - 0.01] : [door + 0.01, door + wide / 2], z = Z - 0.12;
    for (const [x0, x1, y0, y1] of [[p, p + 0.045, 0.07, 2.1], [q - 0.045, q, 0.07, 2.1], [p, q, 0.07, 0.17], [p, q, 2.02, 2.1]]) b.box(x0, x1, y0, y1, z - 0.02, z + 0.02, look.frame === "#4a2f22" ? "#5a3b2a" : "#c9cdce", { step: 1.2 });
    glass.quad([p, 0.1, z], [q, 0.1, z], [q, 2.08, z], [p, 2.08, z], "#ffffff", { step: 99 });
    if (post) plate(b, "band", (p + q) / 2, 1.16, z + 0.024, q - p - 0.1, 0.15, 0.1); else b.box(p + 0.05, q - 0.05, 1.12, 1.2, z + 0.022, z + 0.024, look.band[Math.min(1, look.band.length - 1)][2], { faces: "f", step: 9 });
  }
  glass.quad([door - wide / 2, 2.17, Z - 0.01], [door + wide / 2, 2.17, Z - 0.01], [door + wide / 2, OPEN - 0.09, Z - 0.01], [door - wide / 2, OPEN - 0.09, Z - 0.01], "#ffffff", { step: 99 });
  b.box(door - 0.75, door + 0.75, 0.06, 0.075, Z - 0.05, D + 0.05, "#5b6163", { faces: "fulr", step: 9 }); // 足ふき
  // 看板
  band(b, brand, -h, h, D - 0.1, D + 0.05);
  const [logo, lw, lh, down = 0] = look.logo, k = Math.min(1, (w - 0.5) / lw), z = D + 0.078, mid = (OPEN + HEAD) / 2 + down, side = post || brand === "yoshinoya" ? h - 0.35 - (lw * k) / 2 : 0;
  if (brand === "seven") { b.box(-0.86, 0.86, OPEN, HEAD, D + 0.05, D + 0.072, "#fbfbf8", { faces: "flr", glow: 0.3, step: 9 }); }
  plate(b, logo, side, mid, z, lw * k, lh * k, brand === "starbucks" ? 0.12 : 0.3);
  if (brand === "sukiya" && w > 6) for (const [name, s] of [["gyudon", -1], ["curry", 1]]) { plate(b, name, s * (w > 9 ? 2.6 : 2), mid + 0.1, z, 1.7, 0.62); b.box(s * (w > 9 ? 2.6 : 2) - 1.05, s * (w > 9 ? 2.6 : 2) + 1.05, mid - 0.4, mid - 0.31, D + 0.05, D + 0.1, "#e01226", { glow: 0.3, step: 9 }); }
  if (brand === "mcd") { plate(b, "arches", -h + 0.75, mid + 0.02, z, 1.04, 0.87); if (w > 9) for (const x of [-3.6, 3.6]) awn(b, x, 1.9, "yellow"); }
  if (brand === "gusto" || brand === "sukiya") for (const [p, q] of [[inner[0], inner[1]]]) awn(b, (p + q) / 2, q - p, "awning", brand === "sukiya" ? "#d8554e" : "#ffffff", 0.42);
  if (brand === "seijo") for (const s of w > 6 ? [-1, 1] : [1]) plate(b, "seijoTall", s * (h - pier / 2), 1.42, D + 0.006, Math.min(pier - 0.04, 0.5), 1.3, 0.2);
  // 貼り紙と、店先の物
  if (post) { plate(b, "postTall", -h + 0.36 + pier, 1.5, Z + 0.025, 0.44, 0.5, 0.15); plate(b, "atm", door + wide / 2 + 0.36, 2.36, Z + 0.03, 0.62, 0.23, 0.4); if (w > 6) { notice(b, -h + pier + 1.3, D + 0.34); } }
  else if (food && brand !== "starbucks") { b.box(door + wide / 2 + 0.1, door + wide / 2 + 0.84, 0.5, 2.0, Z + 0.02, Z + 0.05, "#2a211c", { step: 9 }); plate(b, "menu", door + wide / 2 + 0.47, 1.5, Z + 0.056, 0.68, 0.5, 0.3); }
  else if (!food) { plate(b, "poster", door - wide / 2 - 0.72, 0.78, Z + 0.004, 1.15, 0.48, 0.05); if (w > 9) plate(b, "poster", inner[1] - 1.1, 0.78, Z + 0.004, 1.3, 0.54, 0.05); }
  b.hull(-h, h, -0.6, HEAD, 0, D);
  return [b.sink(), glass.sink(), hole(h), dim.sink(), door - DOOR];
}
/** 建物の壁を開ける所。壁のすぐ前に、色を塗らず奥行きだけを書く面。h は間口の半分。 */
function hole(h) { const b = new Gear(); b.quad([-h + 0.06, 0, 0.02], [h - 0.06, 0, 0.02], [h - 0.06, OPEN + 0.3, 0.02], [-h + 0.06, OPEN + 0.3, 0.02], "#ffffff", { step: 99 }); return b; }
/** しまの日よけ。 */
function awn(b, x, w, name, tint = "#ffffff", out = 0.5) {
  const n = Math.max(1, Math.round(w / 1.9)), y = OPEN + 0.02, z = DEEP + 0.05;
  for (let i = 0; i < n; i++) { const [p, q] = [i, i + 1].map((k) => x - w / 2 + (w * k) / n); b.quad([p, y - 0.34, z + out], [q, y - 0.34, z + out], [q, y, z], [p, y, z], tint, { cell: name, step: 0.7 }); b.quad([p, y - 0.46, z + out], [q, y - 0.46, z + out], [q, y - 0.34, z + out], [p, y - 0.34, z + out], tint, { cell: name, step: 9 }); b.quad([q, y - 0.345, z + out], [p, y - 0.345, z + out], [p, y - 0.005, z], [q, y - 0.005, z], "#8f8a84", { step: 9 }); }
}
/** 足の付いた掲示板。 */
function notice(b, x, z) {
  for (const s of [-0.62, 0.62]) b.box(x + s - 0.03, x + s + 0.03, 0, 1.75, z - 0.03, z + 0.03, "#3a3e40");
  b.box(x - 0.62, x + 0.62, 0.82, 1.72, z - 0.04, z + 0.03, "#3a3e40", { step: 0.5 });
  plate(b, "notice", x, 1.27, z + 0.034, 1.16, 0.8, 0.12);
}

/** 銀行の ATM コーナー。ステンレスの枠の中に、機械が並ぶ。 */
function cash(w) {
  const b = new Gear(), glass = new Gear(), h = w / 2, D = DEEP, steel = "#b4babc", n = w > 4 ? 3 : 2;
  const e = h - 0.2;
  b.box(-h, h, -0.9, 0.05, D - 0.1, D + 0.02, "#c4c0b4", { faces: "fulr", cell: "stone" });
  b.quad([-e, 0.05, D - 0.1], [e, 0.05, D - 0.1], [e, 0.05, 0.12], [-e, 0.05, 0.12], "#c4c0b4", { cell: "stone" });
  b.quad([-e, 0.05, 0.12], [e, 0.05, 0.12], [e, OPEN, 0.12], [-e, OPEN, 0.12], "#e2e5e3", { glow: 0.16 });
  b.quad([-e, OPEN, 0.12], [e, OPEN, 0.12], [e, OPEN, D], [-e, OPEN, D], "#f2f2ee", { glow: 0.3 });
  b.box(-h + 0.4, h - 0.4, OPEN - 0.05, OPEN - 0.01, 0.62, 0.76, "#ffffff", { faces: "dfb", glow: 1, step: 9 });
  for (let i = 0; i < n; i++) { // 機械。斜めの画面と、現金・通帳・カードの口
    const x = ((i - (n - 1) / 2) * (w - 0.9)) / n;
    b.box(x - 0.39, x + 0.39, 0.05, 0.92, 0.04, 0.6, "#d3d7d6", { faces: "flru" });
    b.box(x - 0.39, x + 0.39, 0.92, 1.62, 0.04, 0.3, "#c5cac9", { faces: "flru" });
    b.quad([x - 0.33, 0.93, 0.58], [x + 0.33, 0.93, 0.58], [x + 0.33, 1.14, 0.31], [x - 0.33, 1.14, 0.31], "#5a6467", { step: 9 });
    b.quad([x - 0.2, 0.965, 0.555], [x + 0.14, 0.965, 0.555], [x + 0.14, 1.125, 0.345], [x - 0.2, 1.125, 0.345], "#ffffff", { cell: "screen", glow: 0.6, step: 9 });
    b.box(x - 0.3, x + 0.1, 1.28, 1.36, 0.3, 0.306, "#22282a", { faces: "f", step: 9 }); b.box(x + 0.17, x + 0.32, 1.22, 1.28, 0.3, 0.308, "#2f8f58", { faces: "f", glow: 0.3, step: 9 }); b.box(x + 0.17, x + 0.32, 1.36, 1.42, 0.3, 0.308, "#e0a42c", { faces: "f", glow: 0.3, step: 9 });
    plate(b, "atm", x, 1.86, 0.15, 0.5, 0.19, 0.5);
    if (i) b.box(x - (w - 0.9) / n / 2 - 0.02, x - (w - 0.9) / n / 2 + 0.02, 0.05, 1.7, 0.02, 0.66, "#9fb0ae", { step: 0.6 }); // 仕切り
  }
  for (const s of [-1, 1]) { b.box(s > 0 ? e : -h, s > 0 ? h : -e, -0.6, OPEN, D - 0.1, D, steel, { faces: "flrb" }); b.box(s > 0 ? e : -e - 0.02, s > 0 ? e + 0.02 : -e, 0.05, OPEN, 0.12, D - 0.1, steel, { faces: "lr" }); }
  for (const y of [OPEN - 0.1, 2.1]) b.box(-h + 0.2, h - 0.2, y, y + 0.08, D - 0.12, D - 0.04, steel, { step: 1 });
  for (const x of [-0.68, 0, 0.68]) b.box(x - 0.025, x + 0.025, 0.05, 2.1, D - 0.1, D - 0.06, steel, { step: 1 });
  glass.quad([-h + 0.2, 0.06, D - 0.08], [h - 0.2, 0.06, D - 0.08], [h - 0.2, OPEN - 0.1, D - 0.08], [-h + 0.2, OPEN - 0.1, D - 0.08], "#ffffff", { step: 99 });
  b.box(-h, h, OPEN, 3.36, D - 0.1, D + 0.05, steel, { faces: "fbudlr" });
  b.box(-h + 0.08, h - 0.08, 2.7, 3.26, D + 0.05, D + 0.07, "#ffffff", { faces: "flrud", glow: 0.2, step: 9 });
  b.hull(-h, h, -0.6, 3.36, 0, D);
  return [b.sink(), glass.sink(), hole(h)];
}
const PLAIN = { mizuho: "#2a3c8f", smbc: "#004831" };
/** 銀行の名前の看板。 */
function bankSign(name, w) {
  const b = new Gear(), h = w / 2 - 0.09, k = Math.min(1, (w - 0.3) / 3);
  if (PLAIN[name]) b.box(-h, h, 2.71, 3.25, DEEP + 0.07, DEEP + 0.075, PLAIN[name], { faces: "f", glow: 0.3, step: 9 });
  plate(b, name, 0, 2.98, DEEP + 0.08, 3 * k, 0.5 * k, 0.3);
  return [b.sink()];
}

/** ローソンの、くびれた形の看板。輪郭の割合は scripts/build_lawson.py と同じ。y は下の端の高さ、w は横幅。 */
function milkSign(b, y, w) {
  const k = w / 784, d = 0.17, half = [], R = 1530, [u0, v0, u1, v1] = cellUV("milk");
  for (let i = 0; i <= 12; i++) { const x = 390 - 65 * i; half.push([x, 294 - (R - Math.sqrt(R * R - x * x))]); }
  const line = [...half, [-297, 0], ...half.map(([x, v]) => [-x, -v]), [297, 0]];
  for (const s of [1, -1]) for (let i = 0; i < 12; i++) for (const [t, e] of [[1, 0], [-1, 0]]) { // 上下に分け、縦の帯にして張る
    const edge = (n) => [half[n][0], half[n][1] * t], waist = (n) => [390 * (297 / 390) - (594 * n) / 12, e], put = [waist(i), edge(i), edge(i + 1), waist(i + 1)], first = b.position.length / 3;
    tone.set("#ffffff");
    for (const [x, v] of put) { b.position.push(x * k, y + (v + 297) * k, s * d); b.normal.push(0, 0, s); b.uv.push(u0 + (u1 - u0) * (0.5 + (x * s) / 784), v0 + (v1 - v0) * (0.5 + v / 594)); b.color.push(tone.r, tone.g, tone.b); b.glow.push(0.35); }
    b.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  for (let i = 0; i < line.length; i++) { const [p, q] = [line[i], line[(i + 1) % line.length]].map(([x, v]) => [x * k, y + (v + 297) * k]); b.quad([p[0], p[1], d], [q[0], q[1], d], [q[0], q[1], -d], [p[0], p[1], -d], "#0b5fc0", { step: 9 }); }
}
/** 道路ぎわに立てる看板。 */
function pole(brand) {
  const b = new Gear(), box = (y, w, h, tint, name, glow = 0.35, d = 0.17) => { b.box(-w / 2, w / 2, y, y + h, -d, d, tint, { glow: 0.12, step: 0.8 }); for (const s of [1, -1]) { const e = 0.05, [p, q] = [-(w / 2 - e) * s, (w / 2 - e) * s], z = s * (d + 0.004); b.quad([p, y + e, z], [q, y + e, z], [q, y + h - e, z], [p, y + h - e, z], "#ffffff", { cell: name, glow, step: 9 }); } };
  const post = (tall, tint, r = 0.09) => { b.rod([0, -0.4, 0], [0, tall, 0], r, tint, { parts: 8 }); b.box(-0.32, 0.32, -0.3, 0.1, -0.32, 0.32, "#a9a8a1", { step: 0.3 }); b.hull(-0.12, 0.12, 0, 3, -0.12, 0.12); };
  if (brand === "seven") { post(5.9, "#d9dcdb"); box(4.3, 1.9, 1.27, "#f4f5f2", "seven"); for (const s of [1, -1]) for (const [y, t] of [[5.62, "#f0801f"], [5.72, "#0a8f4b"], [5.82, "#c8102e"]]) b.box(-0.95, 0.95, y, y + 0.08, s > 0 ? 0 : -0.17, s > 0 ? 0.17 : 0, t, { glow: 0.3, step: 9 }); }
  else if (brand === "lawson") { post(5.9, "#0a57a8"); milkSign(b, 4.05, 2.1); box(3.42, 1.9, 0.5, "#0a57a8", "lawson"); }
  else if (brand === "famima") { post(5.9, "#dfe2e1"); box(4.5, 2.3, 0.56, "#ffffff", "famima"); b.box(-1.15, 1.15, 5.06, 5.5, -0.17, 0.17, "#00a13f", { glow: 0.3, step: 0.8 }); b.box(-1.15, 1.15, 4.18, 4.5, -0.17, 0.17, "#0b8fd6", { glow: 0.3, step: 0.8 }); }
  else if (brand === "yoshinoya") { post(6.4, "#3a3a3a"); box(4.6, 2.5, 1.46, "#f08300", "yoshinoya"); box(4.02, 1.6, 0.52, "#2a211c", "hours"); }
  else if (brand === "sukiya") { post(6.9, "#6e2a20", 0.13); box(5.0, 2.2, 1.82, "#d9001b", "sukiya"); box(4.4, 2.0, 0.54, "#f5b400", "drive"); box(3.8, 2.0, 0.54, "#2a211c", "hours"); }
  else if (brand === "gusto") { post(6.9, "#7d1a1f", 0.13); box(4.9, 1.9, 1.9, "#ffffff", "gusto"); }
  else if (brand === "mcd") { // 立体の M。輪郭は、ロゴの図形と同じ
    post(6.2, "#2f2826", 0.12); box(5.0, 2.3, 0.72, "#c8161d", "drive");
    const k = 2.1 / 272.7, shape = new THREE.Shape(), c = (...p) => shape.bezierCurveTo(...p.map((v, i) => (i % 2 ? (238.5 - v) * k : (v - 136.35) * k))), l = (x, y) => shape.lineTo((x - 136.35) * k, (238.5 - y) * k);
    shape.moveTo((195.8 - 136.35) * k, (238.5 - 17.933) * k); c(219.1, 17.933, 238, 116.233, 238, 237.633); l(272, 237.633); c(272, 106.933, 237.7, 1.133, 195.7, 1.133); c(171.7, 1.133, 150.5, 32.833, 136.5, 82.633); c(122.5, 32.833, 101.3, 1.133, 77.5, 1.133); c(35.5, 1.133, 1.3, 106.833, 1.3, 237.533); l(35.3, 237.533); c(35.3, 116.133, 54, 17.933, 77.3, 17.933); c(100.6, 17.933, 119.5, 108.733, 119.5, 220.733); l(153.3, 220.733); c(153.3, 108.733, 172.3, 17.933, 195.6, 17.933);
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.24, bevelEnabled: false, curveSegments: 10 }).translate(0, 5.76, -0.12), first = b.position.length / 3, { position, normal } = g.attributes, [u, v] = cellUV("white");
    tone.set("#ffc400");
    for (let i = 0; i < position.count; i++) { b.position.push(position.getX(i), position.getY(i), position.getZ(i)); b.normal.push(normal.getX(i), normal.getY(i), normal.getZ(i)); b.uv.push(u, v); b.color.push(tone.r, tone.g, tone.b); b.glow.push(0.3); b.index.push(first + i); }
  } else { post(5, "#b9bdbd"); box(3.4, 0.9, 1.6, "#b3123f", "seijoTall"); }
  return [b];
}
/** 平屋の店の、ほかの壁に回す帯。長さ 1 m で、x に伸ばす。 */
function belt(brand) { const b = new Gear(); band(b, brand, -0.5, 0.5, -0.05, 0.1, ""); return [b]; }

/** 郵便ポスト。kind 0 = 差し入れ口が2つの大きなもの、1 = 1つのもの、2 = 柱の上の小さなもの。 */
function mail(kind) {
  const b = new Gear(), RED = "#cf1620", [w, d, y0, y1] = [[0.8, 0.5, 0.42, 1.3], [0.5, 0.46, 0.4, 1.34], [0.4, 0.26, 0.78, 1.36]][kind];
  if (kind === 2) { b.rod([0, -0.3, 0], [0, y0, 0], 0.045, "#2b2e30", { parts: 4 }); b.box(-0.13, 0.13, -0.02, 0.02, -0.13, 0.13, "#55595b"); }
  else { b.box(-w / 2 + 0.05, w / 2 - 0.05, -0.4, y0, -d / 2 + 0.05, d / 2 - 0.05, kind ? "#4b4f51" : "#b3b1a8", { cell: "stone", step: 0.16 }); }
  // 前の角を丸めた胴
  const r = 0.035, line = [[-w / 2, -d / 2], [-w / 2, d / 2 - r], [-w / 2 + r * 0.3, d / 2 - r * 0.3], [-w / 2 + r, d / 2], [w / 2 - r, d / 2], [w / 2 - r * 0.3, d / 2 - r * 0.3], [w / 2, d / 2 - r], [w / 2, -d / 2]];
  for (let i = 1; i < line.length; i++) { const [[p, s], [q, t]] = [line[i - 1], line[i]]; b.quad([p, y0, s], [q, y0, t], [q, y1 - 0.09, t], [p, y1 - 0.09, s], i === 4 ? "#ffffff" : RED, { step: 0.18, ...(i === 4 ? { cell: kind ? "slot1" : "slot", step: 9 } : {}) }); }
  b.quad([w / 2, y0, -d / 2], [-w / 2, y0, -d / 2], [-w / 2, y1, -d / 2], [w / 2, y1, -d / 2], RED, { step: 0.2 });
  b.quad([-w / 2, y0, -d / 2], [w / 2, y0, -d / 2], [w / 2, y0, d / 2], [-w / 2, y0, d / 2], "#7f1016", { step: 0.2 });
  // 前へ少し張り出し、なだらかに下がる屋根
  const e = 0.018, roof = (u, v) => { const x = (u - 0.5) * (w + e * 2), z = -d / 2 - e + (d + e * 2 + 0.03) * v; return [x, y1 - 0.09 + 0.09 * Math.cos((v - 0.35) * 1.75) * (1 - Math.abs(u - 0.5) ** 6 * 26), z]; };
  b.sheet(roof, 8, 6, "#d61b24", { smooth: true, flip: true });
  b.box(-w / 2 - e, w / 2 + e, y1 - 0.125, y1 - 0.05, -d / 2 - e, d / 2 + e + 0.02, "#d61b24", { faces: "flrbd", step: 0.2 });
  b.hull(-w / 2, w / 2, 0, y1, -d / 2, d / 2);
  return [b];
}

// ---------- 神社 ----------
const VERMILION = "#d8391f", BLACK = "#1f1d1c", WOOD = "#7a5236", STONE = "#aeaba2", GOLD = "#d9ad3c";
/** 明神系の鳥居。red は朱塗りで、上と根元が黒い。もう一方は石。脇に、名前を彫った石の柱が立つ。 */
function torii(red) {
  const b = new Gear(), tint = red ? VERMILION : STONE, cell = red ? "white" : "stone", W = 1.95, H = 4.1, r = 0.19;
  for (const s of [-1, 1]) {
    b.rod([s * (W + 0.14), -0.5, 0], [s * W, H, 0], r, tint, { r2: r * 0.88, sides: 18, parts: 9, cell, caps: false });
    b.rod([s * (W + 0.15), -0.5, 0], [s * (W + 0.125), red ? 0.75 : 0.16, 0], r * (red ? 1.12 : 1.5), red ? BLACK : STONE, { sides: 18, parts: 4, cell });
    b.box(s * W - 0.05, s * W + 0.05, 3.62, 3.72, -0.24, 0.24, red ? BLACK : STONE, { step: 0.2 });
    b.hull(s * (W + 0.1) - 0.2, s * (W + 0.1) + 0.2, 0, 4, -0.2, 0.2);
  }
  b.box(-W - 0.55, W + 0.55, 3.28, 3.6, -0.085, 0.085, tint, { cell, step: 0.3 }); // 貫
  /** 反りのある横木。 */
  const beam = (half, y, tall, deep, color, lean = 0) => { const up = (x) => 0.2 * (Math.abs(x) / 2.9) ** 3; for (const [z, f] of [[deep, false], [-deep, true]]) b.sheet((u, v) => { const x = (u - 0.5) * 2 * (half + lean * v); return [x, y + up(x) + tall * v, z]; }, 18, 1, color, { flip: f, cell }); for (const [v, f] of [[1, false], [0, true]]) b.sheet((u, t) => { const x = (u - 0.5) * 2 * (half + lean * v); return [x, y + up(x) + tall * v, deep - 2 * deep * t]; }, 18, 1, color, { flip: f, cell }); for (const s of [-1, 1]) b.sheet((u, v) => { const x = s * (half + lean * v); return [x, y + up(x) + tall * v, (0.5 - u) * 2 * deep * s]; }, 1, 1, color, { cell }); };
  beam(2.72, H - 0.02, 0.26, 0.15, tint, 0.03); beam(2.86, H + 0.24, 0.22, 0.24, red ? BLACK : STONE, 0.1);
  b.box(-0.2, 0.2, 3.6, H, -0.05, 0.05, tint, { cell });
  b.box(-0.34, 0.34, 3.42, 4.2, 0.1, 0.17, red ? BLACK : "#8f8c83", { step: 0.3 }); b.box(-0.27, 0.27, 3.49, 4.13, 0.17, 0.178, red ? "#2f2c2a" : "#a5a298", { faces: "f", step: 9 }); // 額
  // 名前の石柱
  const x = -3.3; b.box(x - 0.6, x + 0.6, -0.4, 0.28, -0.5, 0.5, STONE, { cell: "stone", step: 0.2 }); b.box(x - 0.42, x + 0.42, 0.28, 0.52, -0.34, 0.34, "#a39f95", { cell: "stone", step: 0.2 }); b.box(x - 0.21, x + 0.21, 0.52, 2.5, -0.18, 0.18, "#b9b6ad", { cell: "stone", step: 0.3, faces: "flrb" });
  b.quad([x - 0.21, 2.5, 0.18], [x + 0.21, 2.5, 0.18], [x, 2.64, 0], [x, 2.64, 0], "#b9b6ad"); b.quad([x + 0.21, 2.5, -0.18], [x - 0.21, 2.5, -0.18], [x, 2.64, 0], [x, 2.64, 0], "#b9b6ad"); for (const s of [-1, 1]) b.quad([x + s * 0.21, 2.5, s * 0.18], [x + s * 0.21, 2.5, -s * 0.18], [x, 2.64, 0], [x, 2.64, 0], "#b9b6ad");
  b.hull(x - 0.5, x + 0.5, 0, 2.5, -0.45, 0.45);
  return [b];
}

/** 反りのある入母屋か切妻の屋根。gable は、三角の壁の横位置（無ければ、端まで切妻）。 */
function roof(b, { w, d, eave, top, gable, skin, tint, soffit, up = 0.3, thick = 0.13, z = 0 }) {
  const X = w / 2, Z = d / 2, H = top - eave, hip = gable ? eave + H * 0.42 : 0;
  const slope = (t) => eave + H * (1 - t) ** 1.32 * (1 - 0.12 * Math.sin(t * Math.PI)), high = (x, k) => { const t = Math.abs(k) / Z, s = Math.abs(x) / X; let y = slope(t); if (gable && Math.abs(x) > gable) y = Math.min(y, eave + (hip - eave) * ((X - Math.abs(x)) / (X - gable)) ** 1.25); return y + up * s ** 5 * t ** 4 + up * 0.35 * t ** 6 * s ** 2; };
  const parts = gable ? [[-X, -gable - 1e-3], [-gable, gable], [gable + 1e-3, X]] : [[-X, X]];
  for (const [i, [p, q]] of parts.entries()) for (const s of [1, -1]) {
    const n = gable && i !== 1 ? 5 : Math.max(4, Math.round((q - p) / 0.8)), runs = gable && i !== 1 ? 1 : Math.max(1, Math.round((q - p) / 2.4));
    for (let k = 0; k < runs; k++) { const [a, c] = [k, k + 1].map((m) => p + ((q - p) * m) / runs); b.sheet((u, v) => { const x = s > 0 ? a + (c - a) * u : c - (c - a) * u, kz = s * Z * (1 - v); return [x, high(x, kz), z + kz]; }, Math.max(2, Math.round(n / runs)), 9, tint, { cell: skin, smooth: true }); }
    b.sheet((u, v) => { const x = s > 0 ? q - (q - p) * u : p + (q - p) * u, kz = s * Z * (1 - v) * 0.995; return [x, high(x, kz) - thick - 0.1 * (1 - v), z + kz]; }, n, 5, soffit, { smooth: true, cell: "wood" });
    b.sheet((u, v) => { const x = s > 0 ? p + (q - p) * u : q - (q - p) * u; return [x, high(x, s * Z) - thick * (1 - v), z + s * Z]; }, n, 1, "#4a3a2c", {}); // 軒先
  }
  for (const s of [-1, 1]) { // 端の軒先と、三角の壁
    b.sheet((u, v) => { const k = (0.5 - u) * d * s; return [s * X, high(s * X, k) - thick * (1 - v), z + k]; }, 12, 1, "#4a3a2c", {});
    if (gable) { b.sheet((u, v) => { const k = (0.5 - u) * d * 0.98 * s, y0 = Math.min(high(s * (gable + 2e-3), k), slope(Math.abs(k) / Z)); return [s * (gable - 0.3), y0 + (slope(Math.abs(k) / Z) - 0.1 - y0) * v, z + k]; }, 14, 2, "#8a6242", { cell: "wood" }); for (const e of [-1, 1]) b.sheet((u, v) => { const k = e * Z * 0.62 * (e * s > 0 ? 1 - u : u); return [s * (gable + 0.03), slope(Math.abs(k) / Z) - 0.24 + 0.2 * v, z + k]; }, 8, 1, "#5b3f2a", {}); }
    else b.sheet((u, v) => { const k = (0.5 - u) * d * 0.96 * s; return [s * (X - 0.32), eave - 0.1 + (slope(Math.abs(k) / Z) - eave) * v, z + k]; }, 12, 2, "#8a6242", { cell: "wood" });
  }
  const g = gable ?? X, cap = Math.max(0.07, w * 0.017); // 棟と、その端の飾り
  b.box(-g - 0.12, g + 0.12, top - cap * 0.6, top + cap * 1.7, z - cap, z + cap, tint, { cell: "stone", step: 0.6 }); b.box(-g - 0.16, g + 0.16, top + cap * 1.7, top + cap * 2.2, z - cap * 1.35, z + cap * 1.35, tint, { step: 0.6 });
  for (const s of [-1, 1]) { b.box(s * (g + 0.12) - 0.07, s * (g + 0.12) + 0.07, top - cap, top + cap * 3.4, z - cap * 1.5, z + cap * 1.5, "#3b3a38", { step: 0.4 }); }
  for (const x of w > 5 ? [-g * 0.55, 0, g * 0.55] : []) for (const s of [1, -1]) b.rod([x, top + cap * 0.6, z + s * cap * 0.9], [x, top + cap * 0.6, z + s * (cap + 0.035)], cap * 0.62, GOLD, { sides: 14, glow: 0.05 });
  // 軒の垂木
  const m = Math.round(w / 0.42); for (let i = 0; i <= m; i++) { const x = -X + 0.12 + ((w - 0.24) * i) / m; for (const s of [1, -1]) { const y = high(x, s * Z) - thick - 0.1; b.box(x - 0.035, x + 0.035, y - 0.075, y, s > 0 ? z + Z * 0.72 : z - Z + 0.06, s > 0 ? z + Z - 0.06 : z - Z * 0.72, "#8d6545", { faces: s > 0 ? "flrd" : "blrd", step: 1 }); } }
}
/** 太い注連縄と紙垂。 */
function rope(b, x0, x1, y, z, r) {
  const n = 18, at = (t) => [x0 + (x1 - x0) * t, y - Math.sin(t * Math.PI) * (x1 - x0) * 0.09, z], thick = (t) => r * (0.55 + 0.75 * Math.sin(t * Math.PI));
  b.sheet((u, v) => { const p = at(v), a = -u * Math.PI * 2, w = thick(v) * (1 + 0.16 * Math.cos((u * 3 - v * 26) * Math.PI * 2)); return [p[0], p[1] + Math.cos(a) * w, p[2] + Math.sin(a) * w]; }, 12, n * 3, "#d8c58c", { smooth: true, cell: "rope" });
  for (const t of [0.2, 0.4, 0.6, 0.8]) { const [x, py] = at(t), k = (x1 - x0) * 0.045; for (let i = 0; i < 4; i++) { const o = (i % 2 ? 0.6 : 0) * k; b.quad([x + o - k / 2, py - thick(t) - (i + 1) * k, z + 0.03], [x + o + k / 2, py - thick(t) - (i + 1) * k, z + 0.03], [x + o + k / 2, py - thick(t) - i * k, z + 0.03], [x + o - k / 2, py - thick(t) - i * k, z + 0.03], "#ffffff", { step: 9, glow: 0.05 }); } }
}
/** 賽銭箱。 */
function box(b, x, y, z, k = 1) {
  b.box(x - 0.62 * k, x + 0.62 * k, y, y + 0.62 * k, z - 0.3 * k, z + 0.3 * k, "#a8713f", { cell: "wood", step: 0.3, faces: "flrb" }); plate(b, "crest", x, y + 0.31 * k, z + 0.304 * k, 0.5 * k, 0.5 * k, 0.03);
  b.box(x - 0.66 * k, x + 0.66 * k, y + 0.62 * k, y + 0.68 * k, z - 0.34 * k, z + 0.34 * k, "#8c5a30"); for (let i = 0; i < 9; i++) b.box(x + (-0.56 + i * 0.14 - 0.02) * k, x + (-0.56 + i * 0.14 + 0.02) * k, y + 0.68 * k, y + 0.71 * k, z - 0.28 * k, z + 0.28 * k, "#c08a54", { faces: "fulr", step: 9 });
}
/** 拝殿。日枝神社（川崎市中原区）の正面の写真から、柱の間・軒の出・屋根の反りの割合を取った。 */
function hall(dark) {
  const b = new Gear(), F = 0.95, H = 3.3, W = 7.4, D = 6.2, X = W / 2, Z = D / 2, tint = dark ? "#4a4d50" : "#8fae9f", skin = dark ? "tile" : "copper";
  b.box(-X - 1.5, X + 1.5, -0.7, 0.24, -Z - 1.4, Z + 2.6, STONE, { cell: "stone", faces: "flrbu", step: 0.8 }); // 石の壇
  b.box(-1.9, 1.9, -0.7, 0.12, Z + 2.6, Z + 3.0, STONE, { cell: "stone", faces: "flru" });
  // 床下と縁
  for (const x of [-X, -X / 3, X / 3, X]) for (const z of [-Z, 0, Z]) b.box(x - 0.13, x + 0.13, 0.24, F - 0.08, z - 0.13, z + 0.13, "#6b4a33", { step: 0.3 });
  b.box(-X - 1, X + 1, F - 0.1, F, -Z - 0.9, Z + 1, "#8d6848", { cell: "wood", step: 0.7 });
  b.box(-X + 0.1, X - 0.1, 0.24, F - 0.1, -Z + 0.2, Z - 0.2, "#3a2a20", { faces: "flrb", step: 0.6 });
  // 柱・長押・壁
  const xs = [-X, -X / 3, X / 3, X], zs = [-Z, 0, Z];
  for (const x of xs) for (const z of zs) b.rod([x, F, z], [x, F + H, z], 0.15, WOOD, { sides: 12, parts: 6, cell: "wood", caps: false });
  for (const y of [F + 0.02, F + 2.32, F + H - 0.24]) { for (const s of [-1, 1]) { b.box(-X, X, y, y + 0.17, s * Z - 0.09, s * Z + 0.09, "#6f4a31", { cell: "wood" }); b.box(s * X - 0.09, s * X + 0.09, y, y + 0.17, -Z, Z, "#6f4a31", { cell: "wood" }); } }
  for (const s of [-1, 1]) { for (const [p, q] of [[-Z, 0], [0, Z]]) { b.box(s * X - 0.04, s * X + 0.04, F + 0.19, F + 2.32, p + 0.15, q - 0.15, "#8a6446", { cell: "lattice", faces: "lr", step: 1.1 }); b.box(s * X - 0.03, s * X + 0.03, F + 2.49, F + H, p, q, "#efe9dc", { faces: "lr" }); } b.box(-X, X, F + 2.49, F + H, s * Z - 0.03, s * Z + 0.03, "#efe9dc", { faces: "fb" }); }
  b.box(-X, X, F + 0.19, F + 2.32, -Z - 0.03, -Z + 0.03, "#8f6b4c", { cell: "wood", faces: "fb" });
  for (const s of [-1, 1]) b.box(s > 0 ? X / 3 + 0.15 : -X + 0.15, s > 0 ? X - 0.15 : -X / 3 - 0.15, F + 0.19, F + 2.32, Z - 0.05, Z + 0.03, "#8a6446", { cell: "lattice", faces: "fb", step: 1.1 });
  // 開いた正面の奥。金の飾りと鏡、明かり
  b.quad([-X, F + 0.01, Z], [X, F + 0.01, Z], [X, F + 0.01, -Z], [-X, F + 0.01, -Z], "#b99a5e"); b.quad([-X, F + H, -Z], [X, F + H, -Z], [X, F + H, Z], [-X, F + H, Z], "#6b4a33", { cell: "wood" });
  b.box(-1.15, 1.15, F, F + 2.2, -1.2, -1.1, "#a33d28", { faces: "f", glow: 0.12 }); b.box(-0.8, 0.8, F, F + 0.85, -1.05, -0.6, "#caa24a", { glow: 0.15, step: 0.4 }); b.rod([0, F + 1.18, -0.82], [0, F + 1.18, -0.78], 0.24, "#f3f1e6", { sides: 18, glow: 0.35 }); for (const s of [-1, 1]) b.rod([s * 0.62, F + 0.85, -0.78], [s * 0.62, F + 1.32, -0.78], 0.09, "#fff0c0", { sides: 10, glow: 0.8 });
  // 組物と、彫り物の付く梁
  for (const x of xs) for (const z of [Z, -Z]) { b.box(x - 0.3, x + 0.3, F + H - 0.06, F + H + 0.1, z - 0.3, z + 0.3, "#7a5236"); b.box(x - 0.42, x + 0.42, F + H + 0.1, F + H + 0.22, z - 0.12, z + 0.42 * Math.sign(z), "#8b6243"); }
  roof(b, { w: W + 3.2, d: D + 3.0, eave: F + H + 0.12, top: F + H + 3.05, gable: X - 0.3, skin, tint, soffit: "#74502f" });
  // 向拝。前へ延びる屋根を、2本の柱で受ける
  const pz = Z + 2.0, y0 = F + H + 0.32, yp = F + H - 0.42;
  b.sheet((u, v) => { const x = (u - 0.5) * 5.6, t = 1 - v, z = Z + 1.15 + 1.75 * t; return [x, y0 + 0.12 - (y0 - yp + 0.06) * t ** 0.85 + 0.22 * (Math.abs(x) / 2.8) ** 4 * t, z]; }, 12, 6, tint, { smooth: true, cell: skin });
  b.sheet((u, v) => { const x = (0.5 - u) * 5.6, t = 1 - v, z = Z + 1.0 + 1.88 * t; return [x, y0 - 0.02 - (y0 - yp + 0.06) * t ** 0.85 + 0.22 * (Math.abs(x) / 2.8) ** 4 * t, z]; }, 12, 5, "#74502f", { smooth: true, cell: "wood" });
  b.sheet((u, v) => { const x = (u - 0.5) * 5.6; return [x, yp - 0.08 + 0.22 * (Math.abs(x) / 2.8) ** 4 + 0.14 * v, Z + 2.9]; }, 12, 1, "#4a3a2c", {});
  for (const s of [-1, 1]) { b.box(s * 1.75 - 0.13, s * 1.75 + 0.13, 0.24, yp - 0.28, pz - 0.13, pz + 0.13, WOOD, { cell: "wood", step: 0.5 }); b.box(s * 1.75 - 0.22, s * 1.75 + 0.22, 0.24, 0.4, pz - 0.22, pz + 0.22, STONE, { cell: "stone" }); b.box(s * 1.75 - 0.08, s * 1.75 + 0.08, yp - 0.62, yp - 0.4, Z, pz, "#8b6243", { cell: "wood" }); }
  b.box(-2.3, 2.3, yp - 0.62, yp - 0.3, pz - 0.1, pz + 0.1, "#8b6243", { cell: "wood", step: 0.4 }); b.box(-0.7, 0.7, yp - 0.3, yp - 0.06, pz - 0.07, pz + 0.07, "#6b4a33", { step: 0.3 });
  // 階段・欄干・賽銭箱・鈴の緒・注連縄
  for (let i = 0; i < 4; i++) b.box(-1.6, 1.6, 0.24, F - 0.02 - i * 0.18, Z + 1 + i * 0.27, Z + 1.27 + i * 0.27, "#94704d", { cell: "wood", faces: "fulr" });
  const rail = (x0, z0, x1, z1) => { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 1.1)); for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n; b.box(x - 0.045, x + 0.045, F, F + 0.72, z - 0.045, z + 0.045, "#7a5236", { step: 0.4 }); } for (const h of [0.3, 0.52, 0.72]) b.rod([x0, F + h, z0], [x1, F + h, z1], 0.032, "#8b6243", { sides: 7, parts: n }); };
  for (const s of [-1, 1]) { rail(s * (X + 0.92), Z + 0.92, s * 1.75, Z + 0.92); rail(s * (X + 0.92), Z + 0.92, s * (X + 0.92), -Z - 0.8); }
  box(b, 0, 0.24, pz + 0.05, 1); rope(b, -1.66, 1.66, yp - 0.5, pz + 0.18, 0.11);
  b.rod([0, yp - 0.6, pz - 0.42], [0, 1.35, pz - 0.35], 0.035, "#d8433a", { sides: 8, parts: 5 }); b.rod([0.06, yp - 0.6, pz - 0.42], [0.06, 1.35, pz - 0.35], 0.03, "#f5f3ec", { sides: 8, parts: 5 }); b.turn(0, pz - 0.42, [[0.02, yp - 0.34], [0.12, yp - 0.42], [0.13, yp - 0.52], [0.05, yp - 0.62]].reverse(), GOLD, { sides: 14 });
  b.hull(-X - 1, X + 1, -0.6, F + 2.6, -Z - 0.9, Z + 0.95); b.hull(-1.62, 1.62, 0, 1, Z + 0.95, Z + 1.4); b.hull(-0.6, 0.6, 0, 0.9, pz - 0.3, pz + 0.35); for (const s of [-1, 1]) b.hull(s * 1.75 - 0.15, s * 1.75 + 0.15, 0, 3, pz - 0.15, pz + 0.15);
  return [b];
}
/** 小さな社。流れるような前の屋根と、朱塗りの柱。 */
function small() {
  const b = new Gear(), F = 0.85, H = 2.0, W = 3.4, D = 3.0, X = W / 2, Z = D / 2;
  b.box(-X - 0.7, X + 0.7, -0.6, 0.3, -Z - 0.6, Z + 1.7, STONE, { cell: "stone", faces: "flrbu", step: 0.5 }); b.box(-0.9, 0.9, -0.6, 0.15, Z + 1.7, Z + 2.0, STONE, { cell: "stone", faces: "flru", step: 0.4 });
  b.box(-X - 0.35, X + 0.35, F - 0.09, F, -Z - 0.1, Z + 0.55, "#8d6848", { cell: "wood", step: 0.5 }); b.box(-X, X, 0.3, F - 0.09, -Z, Z, "#4a3526", { faces: "flrb", step: 0.4 });
  for (const x of [-X, X]) for (const z of [-Z, Z]) b.box(x - 0.08, x + 0.08, 0.3, F + H, z - 0.08, z + 0.08, "#a8402a", { step: 0.4 });
  for (const s of [-1, 1]) b.box(s * X - 0.04, s * X + 0.04, F, F + H, -Z, Z, "#e9e2d2", { faces: "lr", step: 0.5 });
  b.box(-X, X, F, F + H, -Z - 0.03, -Z + 0.03, "#e9e2d2", { faces: "fb", step: 0.5 });
  for (const s of [-1, 1]) b.box(s > 0 ? 0.02 : -X + 0.08, s > 0 ? X - 0.08 : -0.02, F + 0.05, F + 1.75, Z - 0.05, Z + 0.01, "#9a6b48", { cell: "lattice", faces: "fb", step: 0.8 });
  for (const y of [F + 1.75, F + H - 0.05]) b.box(-X - 0.12, X + 0.12, y, y + 0.13, Z - 0.07, Z + 0.07, "#a8402a", { step: 0.5 });
  b.box(-X, X, F + 1.88, F + H - 0.05, Z - 0.03, Z, "#efe9dc", { faces: "f" });
  roof(b, { w: W + 1.5, d: D + 1.9, eave: F + H - 0.08, top: F + H + 1.35, skin: "copper", tint: "#7f9c8e", soffit: "#74502f", up: 0.14, thick: 0.1, z: 0.35 });
  for (let i = 0; i < 3; i++) b.box(-0.8, 0.8, 0.3, F - 0.04 - i * 0.17, Z + 0.55 + i * 0.24, Z + 0.79 + i * 0.24, "#94704d", { cell: "wood", faces: "fulr", step: 0.4 });
  for (const s of [-1, 1]) b.box(s * X * 0.8 - 0.07, s * X * 0.8 + 0.07, 0.3, F + H - 0.1, Z + 1.05, Z + 1.19, "#a8402a", { step: 0.4 });
  box(b, 0, 0.3, Z + 1.36, 0.62); rope(b, -X * 0.78, X * 0.78, F + H - 0.22, Z + 1.22, 0.07);
  b.rod([0, F + H - 0.3, Z + 1.0], [0, 1.2, Z + 1.0], 0.026, "#d8433a", { sides: 8, parts: 4 }); b.turn(0, Z + 1.0, [[0.03, F + H - 0.38], [0.08, F + H - 0.3], [0.06, F + H - 0.2], [0.01, F + H - 0.16]], GOLD, { sides: 12 });
  b.hull(-X - 0.35, X + 0.35, -0.6, F + 2, -Z - 0.1, Z + 0.55); b.hull(-0.45, 0.45, 0, 0.8, Z + 1.15, Z + 1.6);
  return [b];
}
/** 石の台に載った祠。 */
function hokora() {
  const b = new Gear();
  b.box(-0.95, 0.95, -0.5, 0.35, -0.85, 0.95, STONE, { cell: "stone", faces: "flrbu", step: 0.25 }); b.box(-0.7, 0.7, 0.35, 0.72, -0.6, 0.6, "#a29e94", { cell: "stone", faces: "flrbu", step: 0.25 });
  b.box(-0.48, 0.48, 0.72, 0.8, -0.42, 0.5, "#8d6848", { step: 0.25 }); b.box(-0.4, 0.4, 0.8, 1.55, -0.36, 0.3, "#8f6b4c", { cell: "wood", faces: "lrb", step: 0.3 });
  for (const s of [-1, 1]) { b.quad(...(s < 0 ? [[-0.36, 0.84, 0.3], [-0.01, 0.84, 0.3], [-0.01, 1.42, 0.3], [-0.36, 1.42, 0.3]] : [[0.01, 0.84, 0.3], [0.36, 0.84, 0.3], [0.36, 1.42, 0.3], [0.01, 1.42, 0.3]]), "#9a6b48", { cell: "lattice", step: 0.3 }); b.box(s * 0.4 - 0.045, s * 0.4 + 0.045, 0.8, 1.55, 0.26, 0.35, "#a8402a", { step: 0.25 }); }
  b.box(-0.46, 0.46, 1.44, 1.55, 0.27, 0.36, "#a8402a", { step: 0.25 }); b.quad([-0.4, 0.8, 0.29], [0.4, 0.8, 0.29], [0.4, 1.5, 0.29], [-0.4, 1.5, 0.29], "#3a2a20");
  roof(b, { w: 1.5, d: 1.55, eave: 1.5, top: 2.05, skin: "copper", tint: "#7f9c8e", soffit: "#74502f", up: 0.05, thick: 0.05, z: 0.1 });
  rope(b, -0.4, 0.4, 1.46, 0.42, 0.03); for (const s of [-1, 1]) { b.turn(s * 0.3, 0.68, [[0.045, 0.35], [0.06, 0.46], [0.03, 0.55], [0.04, 0.6]], "#f0eee6", { sides: 10 }); b.rod([s * 0.3, 0.58, 0.68], [s * 0.3, 0.84, 0.68], 0.05, "#3f6a35", { r2: 0.09, sides: 7 }); }
  b.hull(-0.9, 0.9, -0.5, 1.6, -0.8, 0.9);
  return [b];
}
/** 台に座る狛犬。side = 1 は右。 */
function lion(side) {
  const b = new Gear(), tint = "#a9a69c", o = { cell: "stone", smooth: true };
  b.box(-0.5, 0.5, -0.5, 0.3, -0.62, 0.62, STONE, { cell: "stone", step: 0.2 }); b.box(-0.38, 0.38, 0.3, 1.02, -0.5, 0.5, "#b3b0a6", { cell: "stone", step: 0.22 }); b.box(-0.43, 0.43, 1.02, 1.14, -0.55, 0.55, STONE, { cell: "stone", step: 0.22 });
  /** 楕円の玉。 */
  const ball = (x, y, z, rx, ry, rz, nu = 14, nv = 9) => b.sheet((u, v) => { const a = -u * Math.PI * 2, e = (v - 0.5) * Math.PI, c = Math.cos(e); return [x + Math.cos(a) * c * rx, y + Math.sin(e) * ry, z + Math.sin(a) * c * rz]; }, nu, nv, tint, o);
  ball(0, 1.36, -0.2, 0.2, 0.24, 0.27); ball(0, 1.56, 0.02, 0.18, 0.3, 0.19); ball(0, 1.62, 0.12, 0.17, 0.2, 0.15);
  ball(side * -0.05, 1.96, 0.16, 0.18, 0.17, 0.18); ball(side * -0.07, 1.93, 0.31, 0.13, 0.06, 0.1); ball(side * -0.07, 1.835, 0.28, 0.105, 0.035, 0.09, 10, 5); ball(side * -0.07, 1.965, 0.395, 0.05, 0.03, 0.03, 8, 5); for (let i = 0; i < 11; i++) { const a = -0.75 + (i * (Math.PI + 1.5)) / 10; ball(side * -0.05 + Math.cos(a) * 0.2, 1.95 + Math.sin(a) * 0.19, 0.07, 0.065, 0.065, 0.07, 8, 5); } ball(side * -0.04, 1.9, 0.02, 0.23, 0.22, 0.16);
  for (const s of [-1, 1]) { b.rod([s * 0.12, 1.14, 0.26], [s * 0.1, 1.56, 0.16], 0.062, tint, { sides: 9, parts: 3, cell: "stone" }); ball(s * 0.12, 1.18, 0.31, 0.075, 0.05, 0.1, 9, 5); ball(s * 0.19, 1.25, -0.14, 0.09, 0.13, 0.2, 9, 6); ball(s * 0.085 - side * 0.06, 2.02, 0.325, 0.05, 0.022, 0.035, 8, 5); ball(s * 0.17 - side * 0.05, 2.04, 0.17, 0.04, 0.085, 0.03, 8, 5); for (let i = 0; i < 3; i++) ball(s * (0.17 + i * 0.015), 1.98 - i * 0.11, 0.06 - i * 0.05, 0.06, 0.06, 0.06, 8, 5); }
  ball(0, 1.58, -0.42, 0.09, 0.22, 0.09, 10, 7); ball(0, 1.8, -0.42, 0.13, 0.12, 0.06, 10, 6);
  b.hull(-0.45, 0.45, 0, 2, -0.55, 0.55);
  return [b];
}
/** 石の灯籠。 */
function lantern() {
  const b = new Gear(), o = { sides: 12, cell: "stone" };
  b.turn(0, 0, [[0.42, -0.4], [0.42, 0.16], [0.3, 0.2], [0.3, 0.3], [0.14, 0.4], [0.13, 0.86], [0.155, 0.9], [0.13, 0.94], [0.14, 1.3], [0.34, 1.44], [0.34, 1.52], [0.24, 1.55]], STONE, o);
  for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3, r = 0.2, [p, q] = [a, a + Math.PI / 3].map((t) => [Math.cos(t) * r, Math.sin(t) * r]); b.quad([q[0], 1.55, q[1]], [p[0], 1.55, p[1]], [p[0], 1.86, p[1]], [q[0], 1.86, q[1]], i % 3 === 1 ? "#4a443a" : STONE, { cell: "stone", step: 0.15, glow: i % 3 === 1 ? 0.12 : 0 }); }
  b.turn(0, 0, [[0.2, 1.84], [0.48, 1.9], [0.5, 1.96], [0.3, 2.05], [0.12, 2.18], [0.08, 2.22], [0.11, 2.3], [0.08, 2.4], [0.005, 2.48]], STONE, o);
  b.hull(-0.3, 0.3, 0, 2.2, -0.3, 0.3);
  return [b];
}
/** 参道の敷石。長さ 10 m で、z に伸ばす。 */
function path() {
  const b = new Gear();
  for (let i = 0; i < 12; i++) for (const s of [-1, 1]) { const z0 = -5 + (i * 10) / 12, v = ["#b9b6ab", "#aeaba0", "#c2bfb4"][(i * 5 + (s > 0 ? 1 : 0)) % 3]; b.box(s > 0 ? 0.01 : -0.89, s > 0 ? 0.89 : -0.01, -0.1, 0.045, z0 + 0.01, z0 + 10 / 12 - 0.01, v, { cell: "stone", faces: "flrbu", step: 0.45 }); }
  return [b];
}

const WIDE = [5, 8, 11];
/** 形の一覧。[名前, 作る関数, 見える距離 (m), 数, 影を落とすか]。並びは、焼いた値 (data/shops-shade.bin) の順でもある。 */
const LIST = [
  ...Object.keys(BRANDS).flatMap((n) => WIDE.map((w) => [`${n}:${w}`, () => front(n, w), 420, 12, false])),
  ...[3, 5].flatMap((w) => [[`atm:${w}`, () => cash(w), 300, 24, false], ...BANKS.map((n) => [`atm:${n}:${w}`, () => bankSign(n, w), 300, 10, false])]),
  ...["seven", "lawson", "famima", "seijo", "yoshinoya", "sukiya", "gusto", "mcd"].map((n) => [`pole:${n}`, () => pole(n), 620, 12, true]),
  ...Object.keys(BRANDS).map((n) => [`belt:${n}`, () => belt(n), 420, 60, false]),
  ["box:0", () => mail(0), 160, 16, true], ["box:1", () => mail(1), 160, 16, true], ["box:2", () => mail(2), 160, 10, true],
  ["torii", () => torii(true), 520, 12, true], ["stone", () => torii(false), 420, 14, true], ["hall:0", () => hall(false), 700, 6, true], ["hall:1", () => hall(true), 700, 6, true], ["shrine", small, 420, 6, true], ["hokora", hokora, 220, 6, true],
  ["lionL", () => lion(1), 150, 8, true], ["lionR", () => lion(-1), 150, 8, true], ["lantern", lantern, 170, 14, true], ["path", path, 300, 10, false],
];
/** 陰影を焼く形。壁に付く物の wall は、壁に開ける穴の幅の半分（穴の無い物は 0.001）。scripts/export_scooter.py が書き出す。 */
export const shopGear = () => LIST.map(([name, make]) => { const [solid, , open] = make(); return { geometry: solid.build(), wall: /^(pole|box|torii|stone|hall|shrine|hokora|lion|lantern|path)/.test(name) ? 0 : open ? +name.split(":")[1] / 2 - 0.06 : 0.001 }; });

/** 名前の札の形。[横, 縦, x, y, z, 縦書きか, 地の色, 字の色, 書体]。 */
const TAGS = {
  post: (w) => [2.4, 0.34, -w / 2 + 1.5, 3.1, DEEP + 0.08 - SINK, false, null, "#ffffff", GOTHIC],
  atm: (w) => [w - 0.4, 0.46, 0, 2.98, DEEP + 0.075 - SINK, false, null, "#14305c", GOTHIC],
  torii: () => [0.4, 0.56, 0, 3.81, 0.184, true, null, "#e6c15a", MINCHO],
  stone: () => [0.36, 1.7, -3.3, 1.5, 0.186, true, null, "#3a3732", MINCHO],
  stele: () => [0.36, 1.7, -3.3, 1.5, 0.186, true, null, "#3a3732", MINCHO],
};
function tagMap(words, [w, h, , , , down, , ink, font]) {
  const H = down ? 512 : 96, W = Math.max(48, Math.round((H * w) / h)), canvas = Object.assign(document.createElement("canvas"), { width: W, height: H }), g = canvas.getContext("2d"), list = [...words];
  Object.assign(g, { fillStyle: ink, textAlign: "center", textBaseline: "middle" });
  if (down) { const rows = Math.max(1, Math.ceil(list.length / (h / w > 3 ? 12 : 4))), each = Math.ceil(list.length / rows), size = Math.min((H * 0.94) / each, (W * 0.92) / rows); g.font = `bold ${size * 0.92}px ${font}`; list.forEach((c, i) => g.fillText(c, W / 2 + ((rows - 1) / 2 - Math.floor(i / each)) * size, H / 2 + ((i % each) - (Math.min(each, list.length) - 1) / 2) * size)); }
  else { g.font = `bold ${H * 0.72}px ${font}`; g.fillText(words, W / 2, H / 2 + 4, W * 0.98); }
  const map = new THREE.CanvasTexture(canvas);
  return Object.assign(map, { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 });
}

// ---------- 街に置く ----------
const ROOM = 150; // 中の部屋まで立体で描く距離 (m)。もっと遠い店には、奥の絵だけを見せる
const CELL = 256, key = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
/** 社殿に置き換える建物か。gone は、建物の輪郭の最初の点の並び。 */
class Gone {
  constructor(list) { this.cells = new Map(); for (const [x, z] of list) { const k = key(x / 10, z / 10); (this.cells.get(k) ?? this.cells.set(k, []).get(k)).push([x / 10, z / 10]); } }
  has(x, z) { return this.cells.get(key(x, z))?.some(([a, c]) => Math.abs(a - x) < 0.35 && Math.abs(c - z) < 0.35) ?? false; }
}
/** 店の構えが付く建物か。輪郭 ring から 0.7 m 以内に店があるか。(ox, oz) は輪郭の原点。 */
class Fronts {
  constructor(items) { this.cells = new Map(); for (const [kind, x, z] of items) if (BRANDS[kind] || kind.startsWith("atm")) { const k = key(x / 10, z / 10); (this.cells.get(k) ?? this.cells.set(k, []).get(k)).push([x / 10, z / 10]); } }
  on(ring, ox, oz) {
    const xs = ring.map((p) => p[0] + ox), zs = ring.map((p) => p[1] + oz), [x0, x1, z0, z1] = [Math.min(...xs) - 1, Math.max(...xs) + 1, Math.min(...zs) - 1, Math.max(...zs) + 1];
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let k = Math.floor(z0 / CELL); k <= Math.floor(z1 / CELL); k++) for (const [x, z] of this.cells.get(`${i},${k}`) ?? []) {
      if (x < x0 || x > x1 || z < z0 || z > z1) continue;
      if (xs.some((a, j) => { const n = (j + 1) % xs.length, dx = xs[n] - a, dz = zs[n] - zs[j], t = Math.min(1, Math.max(0, ((x - a) * dx + (z - zs[j]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a + dx * t - x, zs[j] + dz * t - z) < 0.7; })) return true;
    }
    return false;
  }
}
export const shopData = async () => {
  try { const response = await fetch(new URL("data/shops.json?v=3", import.meta.url)); if (!response.ok) throw new Error(`shops.json: ${response.status}`); const data = await response.json(); const items = [...data.items.filter(kept), ...add]; return { ...data, items, gone: new Gone(data.gone), fronts: new Fronts(items) }; }
  catch (error) { console.error(error); return { names: [""], items: [], belts: [], gone: new Gone([]), fronts: new Fronts([]) }; } // 読めなくても、店が無いだけで走れる
};

export class Shops {
  constructor(world, terrain, data) {
    Object.assign(this, { world, kinds: new Map(), hulls: null, sign: "", at: null, told: 0, glassy: [], inlaid: [] });
    const map = shopSheet();
    this.material = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.62, side: THREE.DoubleSide });
    this.material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float shade, glow; varying float vShade, vGlow;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvShade = shade; vGlow = glow;");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vShade, vGlow;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow;");
      darken(shader, "vShade");
    };
    this.material.customProgramCacheKey = () => "shops";
    this.glass = new THREE.MeshStandardMaterial({ color: "#9fb4ba", roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.2, depthWrite: false });
    // 壁に埋め込む店は、空のあと、街より先に、中・ガラス・壁の穴の順に描く。穴が壁より手前の奥行きを書くので、あとから描く建物の壁が、そこだけ描かれない
    const near = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }; // 遠くでも、壁とちらつかないように
    this.set = Object.assign(this.material.clone(), near, { onBeforeCompile: this.material.onBeforeCompile, customProgramCacheKey: this.material.customProgramCacheKey });
    Object.assign(this.glass, near, { transparent: false, blending: THREE.CustomBlending });
    this.open = new THREE.MeshBasicMaterial({ colorWrite: false, stencilWrite: true, stencilZPass: THREE.ZeroStencilOp, ...near });
    this.mark = markMaterial();
    this.rooms = new Rooms(world);
    this.tagLook = Array.from({ length: 14 }, () => new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, depthWrite: false }));
    this.materials = [this.material, this.set, this.glass, ...this.tagLook];
    this.tags = this.tagLook.map((material) => { const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material); mesh.visible = false; mesh.matrixAutoUpdate = false; mesh.receiveShadow = true; mesh.userData.tag = true; world.add(mesh); return mesh; });
    const shapes = [];
    for (const [name, make, reach, most, casts] of LIST) {
      const [solid, glass, open, dim, shift] = make(), flat = /^(atm|belt)/.test(name) || !!open, add = (geometry, material, shadow, order = 0) => { const mesh = new THREE.InstancedMesh(geometry, material, most); Object.assign(mesh, { count: 0, frustumCulled: false, castShadow: shadow, receiveShadow: true, renderOrder: order }); world.add(mesh); return mesh; };
      const geometry = solid.build();
      shapes.push(geometry);
      this.kinds.set(name, { reach, most, meshes: [add(geometry, flat ? this.set : this.material, casts, flat ? -0.99 : 0), ...(open ? [add(glass.build(), this.glass, false, -0.98), add(open.build(), this.open, false, -0.97)] : [])], hulls: solid.hulls });
      if (dim) { const kind = this.kinds.get(name); kind.mark = add(kind.meshes[2].geometry, this.mark, false, -0.998); kind.dim = add(dim.build(), this.set, false, -0.99); kind.move = new THREE.Matrix4().makeTranslation(shift, 0, 0); }
    }
    for (const [name, { room, open }] of Object.entries(SHOPS)) if (room) { // 宿河原の専用の店。形は storefronts.js が描き、ここでは、ガラスの所にだけ部屋を見せる
      const pane = (out) => { const b = new Gear(); for (const [s0, s1, y0, y1, d] of open) b.quad([s0, y0, d + out], [s1, y0, d + out], [s1, y1, d + out], [s0, y1, d + out], "#ffffff", { step: 99 }); return b.build(); };
      const make = (geometry, material, order) => { const mesh = new THREE.Mesh(geometry, material); Object.assign(mesh, { visible: false, matrixAutoUpdate: false, frustumCulled: false, receiveShadow: true, renderOrder: order }); world.add(mesh); return mesh; };
      this.inlaid.push({ name, brand: room[0], at: null, inner: new THREE.Matrix4().makeTranslation(room[1], -0.04, open[0][4] + 0.12), meshes: [make(pane(0.004), this.mark, -0.998), make(pane(0.002), this.glass, -0.98), make(pane(0.004), this.open, -0.97)] });
    }
    for (const { dim } of this.kinds.values()) if (dim) dim.geometry.setAttribute("shade", new THREE.BufferAttribute(new Uint8Array(dim.geometry.attributes.position.count).fill(200), 1, true));
    shadeShapes(shapes, "data/shops-shade.bin");
    this.settle(terrain, data);
  }
  /** 置く所を、区画ごとに分けておく。外側の地形を読んだ後にも呼び、地面の高さに合わせ直す。 */
  settle(terrain = this.terrain, data = this.data) {
    Object.assign(this, { terrain, data, cells: new Map(), at: null });
    for (const mesh of this.tags) { mesh.visible = false; mesh.userData.name = null; }
    const up = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion(), put = (kind, x, z, y, angle, scale, more = {}) => {
      if (!this.kinds.has(kind)) { console.error(`店の種類が無い: ${kind}`); return; }
      const k = key(x, z), list = this.cells.get(k) ?? this.cells.set(k, []).get(k);
      list.push({ kind, x, z, matrix: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), turn.setFromAxisAngle(up, angle), new THREE.Vector3(...scale)), ...more });
    };
    const near = new Map(); // 帯の高さをそろえるための、店の床の高さ
    for (const [kind, x10, z10, a, w, d, n] of data.items) {
      const x = x10 / 10, z = z10 / 10, angle = a / 1000, wide = w / 100, deep = d / 100, name = data.names[n].replace(/\s*[(（].*$/, "").trim(), y = terrain.at(x, z) + GROUND, [base, bank] = kind.split(":");
      if (BRANDS[base]) { // 坂では、間口の両端と中央の、いちばん高い地面に合わせる
        const top = Math.max(...[-0.4, 0, 0.4].map((t) => terrain.at(x + Math.cos(angle) * wide * t + Math.sin(angle), z - Math.sin(angle) * wide * t + Math.cos(angle)))) + GROUND;
        put(`${base}:${wide}`, x, z, top, angle, [1, 1, deep], base === "post" && name && wide > 6 ? { tag: ["post", name, wide] } : {});
        (near.get(base) ?? near.set(base, []).get(base)).push([x, z, top]);
      } else if (base === "atm") { put(`atm:${wide}`, x, z, y, angle, [1, 1, deep], bank ? {} : { tag: ["atm", name, wide] }); if (bank) put(`atm:${bank}:${wide}`, x, z, y, angle, [1, 1, deep]); }
      else if (base === "box") put(`box:${bank ?? (name === "lamp" ? 2 : hash(x10 + z10) < 0.72 ? 0 : 1)}`, x, z, y, angle, [1, 1, 1]);
      else if (base === "path") { // 敷石は、坂に沿って傾ける
        const [low, high] = [-5, 5].map((t) => terrain.at(x + Math.sin(angle) * t * deep, z + Math.cos(angle) * t * deep) + GROUND);
        put("path", x, z, (low + high) / 2, angle, [1, 1, deep]);
        this.cells.get(key(x, z)).at(-1).matrix.elements[9] = (high - low) / 10;
      }
      else if (base === "hall") put(`hall:${hash(x10 - z10) < 0.55 ? 0 : 1}`, x, z, y, angle, [wide, wide, wide]);
      else put(kind, x, z, y, angle, [wide, wide, wide], name && (kind === "torii" || kind === "stone") ? { tag: [kind, name, 0] } : {});
      if (kind === "torii" && name) this.cells.get(key(x, z)).at(-1).stele = name;
    }
    for (const [kind, ...p] of data.belts) {
      const [x0, z0, x1, z1] = p.map((v) => v / 10), l = Math.hypot(x1 - x0, z1 - z0), x = (x0 + x1) / 2, z = (z0 + z1) / 2, best = (near.get(kind) ?? []).reduce((m, s) => { const e = Math.hypot(s[0] - x, s[1] - z); return e < m[0] ? [e, s] : m; }, [70, null])[1];
      if (!best) continue;
      let angle = Math.atan2(-(z1 - z0), x1 - x0); // x の向きを壁に合わせる。表は、店から見て外の側
      const nx = Math.sin(angle), nz = Math.cos(angle), out = p[4] ? 1 : this.#outside(data, x, z, nx, nz);
      if (out < 0) angle += Math.PI;
      put(`belt:${kind}`, x, z, best[2], angle, [l, 1, 1]);
    }
  }
  /** 壁の線の、どちらが建物の外か。帯を回した壁どうしの、まん中の反対側を外とする。 */
  #outside(data, x, z, nx, nz) {
    this.middles ??= (() => { const list = []; for (const [, x0, z0, x1, z1] of data.belts) list.push([(x0 + x1) / 20, (z0 + z1) / 20]); for (const [kind, sx, sz] of data.items) if (BRANDS[kind]) list.push([sx / 10, sz / 10]); return list; })();
    let sum = 0;
    for (const [mx, mz] of this.middles) { const dx = mx - x, dz = mz - z, d = Math.hypot(dx, dz); if (d > 0.5 && d < 32) sum += (dx * nx + dz * nz) / d; }
    return sum > 0 ? -1 : 1;
  }

  /** 宿河原の専用の店の場所を決める。at(x, z) は、駅の座標の点を地図の [x, y, z] にする (y は地面)。 */
  inlay(at) {
    for (const shop of this.inlaid) {
      const { at: [x, z], n: [nx, nz], wide } = SHOPS[shop.name], h = wide / 2, spot = (s, d) => at(x + nz * s + nx * d, z - nx * s + nz * d), [l, r, o, f] = [spot(-h, 0), spot(h, 0), spot(0, 0), spot(0, 1)];
      const y = spot(0, 0.5)[1];
      shop.at = { x: o[0], z: o[2] };
      shop.matrix = new THREE.Matrix4().set((r[0] - l[0]) / wide, 0, f[0] - o[0], o[0], 0, 1, 0, y, (r[2] - l[2]) / wide, 0, f[2] - o[2], o[2], 0, 0, 0, 1);
    }
  }
  /** 近い物から、決めた数までを描く。here は街の描く中心、walk は歩いている人の位置（歩いていなければ null）。 */
  update(here, walk, now) {
    if (this.at && Math.hypot(here.x - this.at.x, here.z - this.at.z) < 6 && now - this.told < 1500) return;
    if (this.at && now - this.told < 200) return;
    this.at = { x: here.x, z: here.z };
    this.told = now;
    const [ci, ck] = [Math.floor(here.x / CELL), Math.floor(here.z / CELL)], found = new Map([...this.kinds.keys()].map((k) => [k, []])), tags = [], hulls = [];
    for (let i = ci - 3; i <= ci + 3; i++) for (let k = ck - 3; k <= ck + 3; k++) for (const item of this.cells.get(`${i},${k}`) ?? []) {
      const d = Math.hypot(item.x - here.x, item.z - here.z);
      if (d < this.kinds.get(item.kind).reach) found.get(item.kind).push([d, item]);
      if (item.tag && d < 130) tags.push([d, item, item.tag]);
      if (item.stele && d < 90) tags.push([d + 1, item, ["stele", item.stele, 0]]);
      if (walk && Math.hypot(item.x - walk.x, item.z - walk.z) < 90 && this.kinds.get(item.kind).hulls.length) hulls.push(item);
    }
    const inside = new Map(); // 店の種類ごとの、部屋を描く所
    for (const [name, list] of found) {
      const { meshes, most, mark, dim, move } = this.kinds.get(name);
      if (list.length > most) list.sort((a, b) => a[0] - b[0]);
      for (const mesh of meshes) { mesh.count = Math.min(most, list.length); mesh.visible = mesh.count > 0; for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, list[i][1].matrix); mesh.instanceMatrix.needsUpdate = true; }
      if (!dim) continue;
      const brand = name.split(":")[0], seen = list.slice(0, most), close = seen.some(([d]) => d < ROOM) && this.rooms.ready(brand) ? seen.filter(([d]) => d < ROOM) : [], rest = seen.filter((v) => !close.includes(v));
      for (const [mesh, own] of [[mark, close], [dim, rest]]) { mesh.count = own.length; mesh.visible = own.length > 0; own.forEach(([, item], i) => mesh.setMatrixAt(i, item.matrix)); mesh.instanceMatrix.needsUpdate = true; }
      (inside.get(brand) ?? inside.set(brand, []).get(brand)).push(...close.map(([d, item]) => [d, item.matrix.clone().multiply(move)]));
    }
    for (const { brand, at, matrix, inner, meshes } of this.inlaid) {
      if (!at) continue;
      const d = Math.hypot(at.x - here.x, at.z - here.z), shown = d < ROOM && this.rooms.ready(brand);
      for (const mesh of meshes) { mesh.visible = shown; mesh.matrix.copy(matrix); mesh.matrixWorldNeedsUpdate = true; }
      if (shown) (inside.get(brand) ?? inside.set(brand, []).get(brand)).push([d, matrix.clone().multiply(inner)]);
      else if (!inside.has(brand)) inside.set(brand, []);
    }
    for (const [brand, list] of inside) this.rooms.show(brand, list.sort((a, b) => a[0] - b[0]).map(([, m]) => m));
    this.#label(tags.sort((a, b) => a[0] - b[0]).slice(0, this.tags.length));
    this.#collide(hulls);
  }
  /** 近くの郵便局・銀行・神社に、名前を入れる。 */
  #label(list) {
    const names = list.map(([, item, tag]) => `${item.x},${item.z},${tag[0]}`), free = this.tags.filter((mesh) => { const keep = names.includes(mesh.userData.name); if (!keep) mesh.visible = false; return !keep; });
    list.forEach(([, item, [kind, words, wide]], i) => {
      if (this.tags.some((mesh) => mesh.userData.name === names[i] && mesh.visible)) return;
      const mesh = free.pop(), spec = TAGS[kind](wide), [w, h, x, y, z] = spec;
      mesh.material.map?.dispose();
      mesh.material.map = mesh.material.emissiveMap = tagMap(words, spec);
      mesh.material.emissive.set(kind === "post" || kind === "atm" ? "#4d4d4d" : "#000000"); // 看板の中の灯り
      mesh.material.needsUpdate = true;
      mesh.matrix.multiplyMatrices(item.matrix, new THREE.Matrix4().makeTranslation(x, y, z)).scale(new THREE.Vector3(w, h, 1));
      mesh.userData.name = names[i];
      mesh.visible = true;
    });
  }
  /** 歩く人が当たる箱を、近い分だけ1つの見えない形にする。solid.js が拾う。 */
  #collide(items) {
    const sign = items.map((o) => `${o.x},${o.z}`).sort().join(";");
    if (sign === this.sign) return;
    this.sign = sign;
    if (this.hulls) { this.hulls.removeFromParent(); this.hulls.geometry.dispose(); this.hulls = null; }
    const boxes = items.flatMap((item) => this.kinds.get(item.kind).hulls.map(([x0, x1, y0, y1, z0, z1]) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).applyMatrix4(item.matrix)));
    if (!boxes.length) return;
    this.hulls = new THREE.Mesh(mergeGeometries(boxes), (this.unseen ??= new THREE.MeshBasicMaterial()));
    this.hulls.visible = false;
    this.world.add(this.hulls);
  }
}
