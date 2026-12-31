// 川崎駅の東口の地下街「川崎アゼリア」。通路・広場・店・降り口。
// 通路と店の並びは公式の館内図 (https://www.azalea.co.jp/floorguide/) を OpenStreetMap の出口の位置に合わせたもの、床・天井・柱の見た目は中を歩く動画から。深さと高さは推定。
// 店の名前は館内図のとおりだが、店の中は、業種ごとの共通の作り。閉じた所は、シャッターで塞いである。
// 座標は [m, z]。m は横位置だが、通路がまっすぐになるように曲がりを戻してある（shift）。z は駅の中心からの距離。
import { cellUV, shopSheet } from "./shops.js?v=90";
import * as THREE from "three";
import { Builder, MATERIALS } from "./scenery.js?v=90";
import { bar, flight, gap, lerp } from "./plaza.js?v=90";
import { panel, write } from "./shukugawara.js?v=90";
import { escalator } from "./escalators.js?v=90";
import { HEAD, LOW, MAIN, STAIRS, VOID } from "./underground.js?v=90";

const GROUND = -0.6, CEIL = LOW + HEAD, OPEN = 2.45; // OPEN は、店の口の高さ
const GOTHIC = '"BIZ UDPGothic", "Yu Gothic", sans-serif';
const shift = (z) => 0.1063 * z + 0.00037 * z * z, lean = (z) => 0.1063 + 0.00074 * z;
const Z = (X) => -1 - (X - 656.6) * 0.42; // 館内図の横の目盛りから、距離へ

// ---------- 材質 ----------
const canvas = (w, h, draw, repeat = true) => {
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
  draw(c.getContext("2d"), w, h);
  const map = new THREE.CanvasTexture(c);
  Object.assign(map, { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 });
  if (repeat) map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
};
const lerp1 = (a, c, t) => a + (c - a) * t;
const rough = (i) => { const v = Math.sin(i * 127.1) * 43758.5453; return v - Math.floor(v); };
/** 磨いた大理石。横長の板が、半分ずつずれて並ぶ。1枚が 2.4 m 角。 */
MATERIALS.marble = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0, map: canvas(512, 512, (g) => {
  for (let i = 0; i < 4; i++) for (let k = -1; k < 3; k++) {
    const x = k * 256 + (i % 2) * 128, y = i * 128, n = i * 7 + ((k + 4) % 2) * 3;
    g.save(); g.beginPath(); g.rect(x, y, 256, 128); g.clip();
    const v = 238 + Math.round(rough(n) * 10); g.fillStyle = `rgb(${v},${v - 3},${v - 10})`; g.fillRect(x, y, 256, 128);
    for (let q = 0; q < 6; q++) { g.strokeStyle = `rgba(150,130,100,${0.05 + rough(n + q) * 0.07})`; g.lineWidth = 1 + rough(n * 3 + q) * 5; g.beginPath(); g.moveTo(x + rough(n + q * 9) * 256, y); g.bezierCurveTo(x + rough(q + n) * 256, y + 40, x + rough(q * 5 + n) * 256, y + 90, x + rough(q * 11 + n) * 256, y + 128); g.stroke(); }
    g.strokeStyle = "rgba(120,110,95,.5)"; g.lineWidth = 1.5; g.strokeRect(x, y, 256, 128); g.restore();
  }
}) });
/** 濃い茶の格子の天井。1枚が 1.2 m 角で、目は 15 cm。 */
MATERIALS.lattice = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, map: canvas(256, 256, (g) => {
  g.fillStyle = "#120d0a"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i++) { g.fillStyle = "#5d4a3c"; g.fillRect(i * 32, 0, 6, 256); g.fillRect(0, i * 32, 256, 6); g.fillStyle = "#3a2d24"; g.fillRect(i * 32 + 6, 0, 3, 256); g.fillRect(0, i * 32 + 6, 256, 3); }
}) });
MATERIALS.chrome = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.85 });
/** 店の奥に見える棚や品物の絵。業種ごとに 1 升。文字は書かない。 */
const KINDS = ["food", "wear", "goods", "cafe", "desk", "market", "bank", "drug"];
const wares = canvas(2048, 1024, (g) => {
  const pick = (list, i) => list[Math.floor(rough(i) * list.length)], cell = (i) => { g.setTransform(1, 0, 0, 1, (i % 4) * 512, i > 3 ? 512 : 0); g.save(); g.beginPath(); g.rect(0, 0, 512, 512); g.clip(); };
  const fill = (tint, x, y, w, h) => { g.fillStyle = tint; g.fillRect(x, y, w, h); };
  cell(0); fill("#c9a57a", 0, 0, 512, 512); fill("#6b4630", 0, 0, 512, 60); // 木の壁に、写真入りの献立と、下げた灯り
  for (let i = 0; i < 8; i++) { const x = 20 + (i % 4) * 122, y = 90 + (i > 3 ? 120 : 0); fill("#f4ecda", x, y, 108, 104); fill(pick(["#a0522d", "#c8792f", "#7c3a22", "#d9b25a"], i), x + 8, y + 8, 92, 62); g.fillStyle = pick(["#f3e6c4", "#8fae4d", "#e8d8b0"], i + 9); g.beginPath(); g.ellipse(x + 54, y + 40, 30, 19, 0, 0, 7); g.fill(); fill("#7d6a58", x + 14, y + 80, 60, 5); fill("#b23b2c", x + 14, y + 90, 36, 7); }
  fill("#4a3022", 0, 340, 512, 26); fill("#8a5f40", 0, 366, 512, 146); for (let x = 0; x < 512; x += 64) fill("#6f4b33", x, 366, 4, 146);
  g.restore(); cell(1); fill("#efeae2", 0, 0, 512, 512); // 棹に掛けた服と、棚
  for (const y of [70, 290]) { fill("#8f9598", 10, y, 492, 6); for (let i = 0; i < 24; i++) { const h = 120 + rough(i + y) * 60, x = 16 + i * 20.3; fill(pick(["#3b4a63", "#e8e2d6", "#b98a6a", "#6f7f70", "#c7a9a0", "#2c2c30", "#8c93a8"], i * 3 + y), x, y + 12, 17, h); fill("rgba(0,0,0,.14)", x + 13, y + 12, 4, h); } }
  g.restore(); cell(2); fill("#e9e3d8", 0, 0, 512, 512); // 雑貨の棚
  for (let r = 0; r < 5; r++) { fill("#9c7d5e", 0, 92 + r * 100, 512, 9); for (let i = 0; i < 13; i++) { const h = 30 + rough(r * 31 + i) * 48; fill(pick(["#d98f6b", "#6fa0a8", "#e3c566", "#93a96c", "#c5667a", "#f2f0ea", "#5c6b86"], r * 17 + i), 8 + i * 39, 92 + r * 100 - h, 31, h); } }
  g.restore(); cell(3); fill("#7a5a44", 0, 0, 512, 512); fill("#2c2320", 0, 40, 512, 150); // 黒板の献立と、菓子の並ぶ棚
  for (let i = 0; i < 4; i++) { fill("#efe6d6", 24 + i * 122, 60, 60, 7); for (let k = 0; k < 6; k++) fill("#bfae98", 24 + i * 122, 82 + k * 17, 40 + rough(i * 7 + k) * 50, 4); }
  for (let r = 0; r < 3; r++) { fill("#d9c4a2", 0, 290 + r * 86, 512, 10); for (let i = 0; i < 12; i++) { g.fillStyle = pick(["#c98b45", "#a9652f", "#e3bd7d", "#7b4526"], r * 13 + i); g.beginPath(); g.ellipse(28 + i * 41, 276 + r * 86, 18, 13, 0, 0, 7); g.fill(); } }
  g.restore(); cell(4); fill("#f1f1ee", 0, 0, 512, 512); fill("#d5dde2", 0, 330, 512, 182); // 受付の奥。額と観葉植物
  for (let i = 0; i < 3; i++) { fill("#ffffff", 40 + i * 160, 90, 116, 156); fill(pick(["#9cc0d8", "#e6b7a4", "#a9caa4", "#d8cfa0"], i + 40), 50 + i * 160, 100, 96, 90); fill("#a9b0b3", 50 + i * 160, 204, 70, 5); fill("#c2c7c9", 50 + i * 160, 218, 50, 5); }
  g.restore(); cell(5); fill("#e9ede4", 0, 0, 512, 512); // 食品の棚
  for (let r = 0; r < 6; r++) { fill("#c9cdc8", 0, 78 + r * 84, 512, 10); for (let i = 0; i < 17; i++) { const h = 40 + rough(r * 23 + i) * 26; fill(pick(["#d94a35", "#f0c23a", "#4f8f3d", "#e8e3d4", "#d97f2c", "#3d6ea8", "#8b4a2f"], r * 29 + (i >> 1)), 4 + i * 30, 78 + r * 84 - h, 26, h); } fill("#fff6c9", 0, 80 + r * 84, 512, 5); }
  g.restore(); cell(6); fill("#dfe6e6", 0, 0, 512, 512); fill("#3f7f76", 0, 0, 512, 46); // 現金自動預け払い機の並ぶ壁
  g.restore(); cell(7); fill("#f4f4f1", 0, 0, 512, 512);
  for (let r = 0; r < 7; r++) { fill("#d5d7d6", 0, 66 + r * 72, 512, 8); for (let i = 0; i < 26; i++) { const h = 34 + rough(r * 37 + i) * 22; fill(pick(["#3fa3c4", "#e86a8a", "#f3f3ef", "#58b27c", "#f0a030", "#7b63b0", "#d8433a"], r * 41 + (i >> 1)), 2 + i * 19.7, 66 + r * 72 - h, 16, h); } }
  g.restore();
}, false);
MATERIALS.wares = new THREE.MeshBasicMaterial({ map: wares, vertexColors: true, color: new THREE.Color().setScalar(0.86) });

// ---------- 店の並び ----------
/** 館内図の横の範囲で書いた店 [名前, 始まり, 終わり, 業種, 帯の色, 字の色]。 */
const T = (text, kind, tint, ink = "#ffffff") => text.trim().split(/\s*\n\s*/).map((line) => { const [, name, a, c] = line.match(/^(.*) (\d+)-(\d+)$/); return [name, Number(a), Number(c), kind, tint, ink]; });
const NORTH = [
  ...T("東京だし茶漬け こめから 391-411\nジャスミンパレス 412-432\n牛カツ京都勝牛 433-453\n牛たん焼き仙台 辺見 454-474\n玉バラそば屋 475-502\n雲呑房 508-531\n225 551-570\n築地寿司岩 572-595\n麦と卵 597-620\nキリンシティ 621-643\nとんかつ和幸 644-668\nペッパーランチ 669-692\nカレーハウス ピヨ 694-718\n杵屋 719-740\n浪花ろばた八角 762-785\n宮崎ステーキハウス 霧峰 787-809\n中華そば 青葉 811-835\n太陽のトマト麺 840-852", "food", "#5e3329"),
];
const SOUTH = [
  ...T("ヴィ・ド・フランス 365-405\nサンマルクカフェ 884-911", "cafe", "#5a3a28"),
  ...T("さち福や CAFÉ 406-453\n天丼てんや 454-477\nそじ坊 478-501\n築地食堂 源ちゃん 502-525\n回転寿司みさき 526-549\n鶏味座 550-573\nケンタッキーフライドチキン 574-601\nSUBWAY 618-643\nSOLAH SPICES TOKYO 644-668\nヱビスバー 669-693\nGARLIC JO'S 710-737\nからやま 738-761\n銀座ハゲ天 763-785\n蓮蓮 787-809\n大阪ぼてぢゅう 811-833\n洋麺屋五右衛門 835-857\nコリアンキッチン シジャン 859-883", "food", "#4f352b"),
];
const THIRD = [
  ...T("リーガルシューズ 365-405\ncoonea 406-453\nルデークオル 454-477\nミズファースト 478-513\nレリアン 514-549\nRe-J&SUPURE 550-601\nブケオブケ 618-638\nビースリー 738-761", "wear", "#ece7de", "#2b2624"),
  ...T("丸福珈琲店 639-693", "cafe", "#3f2a20"),
  ...T("宗家 源吉兆庵 710-737\nぐるめどさんこ市場 763-809", "market", "#29553f"),
  ...T("ラフィネ 811-833\nQB PREMIUM 835-857\nALBA歯科&矯正歯科 859-911", "desk", "#e8efef", "#22424a"),
];
const ISLAND = [
  ...T("LUNA EARTH 378-421\nMeRvism / CA.L 437-463\nI・K2 464-481\nfitfit 501-529\nEthical&SEA 580-602", "wear", "#e4ddd2", "#2b2624"),
  ...T("まくら先生 482-500\nプチユザワヤ / パンジー 541-567\n馬渡養蜂場 / 崎陽軒 746-771", "goods", "#8a2f35"),
  ...T("カコイノマーケット 711-731\nこだわりや 783-824\nDHC 825-848", "drug", "#2e6b4f"),
  ...T("横浜銀行 849-875", "bank", "#1f4f9a"), ...T("保険クリニック 890-911", "desk", "#dfeaf3", "#1f4f8a"),
];
const SECOND = [
  ...T("エコー 392-428\nクイーンズウェイ 430-453\nDoCLASSE 454-501\nPICONE ACCESSORI 556-575\n49BOY 576-595", "wear", "#ece7de", "#2b2624"),
  ...T("Standard Products / THREEPPY 502-554", "goods", "#30443c"), ...T("アインズ&トルペ 596-625", "drug", "#1c2b4d"),
  ...T("KAWASAKI Craft Beer Stand 687-738", "food", "#2a2522"), ...T("惣菜 739-810\nそうてつローゼン 812-882", "market", "#74402f"), ...T("キーコーヒークラブ 883-911", "cafe", "#1f3f78"),
];
const FIRST = [
  ...T("リフレッシュハンズ 430-453\nオーダースーツSADA 883-911", "desk", "#dfe7e4", "#224238"), ...T("セブン‐イレブン 454-477", "market", "#f5f6f3", "#1f7a4a"), ...T("N+ 479-501\nTRARIUM by ACE 576-595", "wear", "#26282b"),
  ...T("Standard Products 502-575", "goods", "#30443c"), ...T("久世福商店 597-625\nはなまるダイニングセレクト 739-753\nあおばだんご本舗 754-776\n赤羽あんこ 777-810\nそうてつローゼン 812-882", "market", "#7d2a24"), ...T("箱根ベーカリー 687-738", "cafe", "#8a5a34"),
];
const LAST = [
  ...T("ゼクシィ相談カウンター 431-448\n川崎本町眼科クリニック 483-504", "desk", "#f3e6e8", "#8a2f48"), ...T("ポポンデッタ 462-482\nペットパラダイスプラス 506-526\n無印良品500 528-572", "goods", "#7f1d27"),
  ...T("ドトールコーヒー 573-616", "cafe", "#2a2420"), ...T("モナポルト 694-714\nうおや 715-735\nTAKAGI FOODS 736-758\nカルディコーヒーファーム 810-838", "market", "#2d4a78"), ...T("ローソン 785-808", "market", "#1e6cb5"),
  ...T("コクミンドラッグ 839-875", "drug", "#d8a21c", "#1f2a5a"), ...T("AENA 890-911", "wear", "#e9e4da", "#2b2624"),
];
/** 市役所ロードの奥の壁と、南広場の右側。壁の端からの割合で並べる。 */
const ROAD = [["イオン銀行", "bank", "#8a1f6a"], ["BRICK HOUSE", "wear", "#35506a"], ["保険クリニック", "desk", "#dfeaf3", "#1f4f8a"], ["クイック", "goods", "#a0522d"], ["セブン銀行", "bank", "#2b6a4a"], ["アシックスウォーキング", "wear", "#22336a"], ["Dr.ストレッチ", "desk", "#d9692b"], ["アトリエはるか", "desk", "#f0dfe2", "#7a2f48"], ["QBハウス", "desk", "#d8262c"]];
const PLAZA = [["ゼッテリア", 287, 336, "food", "#b3202a"], ["フォンテーヌクチュール", 337, 383, "wear", "#ece7de", "#2b2624"], ["買取大吉", 385, 434, "desk", "#d6241f"], ["エポスカード", 449, 464, "bank", "#c0282d"], ["J・マーケット", 465, 500, "goods", "#1f4f8a"], ["スマップル", 501, 528, "goods", "#2c8ac0"], ["レインボーハット", 529, 556, "cafe", "#c75b7a"], ["青山ネイル", 558, 586, "desk", "#f3e9e4", "#5a3a34"], ["高齢者住みかえ支援センター", 587, 622, "desk", "#e6ede0", "#2f5a34"]];
const ACROSS = [[287, -234.5], [292, -222], [336, -214], [357, -207.5], [368, -203.5], [380, -201.5], [407, -193], [432, -184.5], [531, -159.5], [557, -152], [626, -134]]; // 館内図の縦の目盛りから、m へ
const M = (Y) => { const i = Math.max(1, ACROSS.findIndex(([y]) => y >= Y)), [[y0, m0], [y1, m1]] = [ACROSS[i - 1], ACROSS[i]]; return m0 + ((m1 - m0) * (Y - y0)) / (y1 - y0); };

const names = [...new Set([...NORTH, ...SOUTH, ...THIRD, ...ISLAND, ...SECOND, ...FIRST, ...LAST, ...ROAD, ...PLAZA].map((s) => `${s[0]}\n${(s[5] ?? (typeof s[3] === "string" && s[3].startsWith("#") && s.length < 5 ? s[3] : null)) || "#ffffff"}`))];
const COLS = 4, CELL = [512, 72], ROWS = Math.ceil(names.length / COLS);
const cellOf = new Map(names.map((key, i) => [key, i]));
MATERIALS.shopname = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, alphaTest: 0.35, color: new THREE.Color().setScalar(0.95), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, map: canvas(COLS * CELL[0], ROWS * CELL[1], (g) => {
  names.forEach((key, i) => { const [name, ink] = key.split("\n"); write(g, name, (i % COLS) * CELL[0] + 256, Math.floor(i / COLS) * CELL[1] + 38, `bold 48px ${GOTHIC}`, ink, "center", 496); });
}, false) });

/** チェーン店の看板 [絵 (shops.js), 地の色, 横線 [下, 上, 色], 高さに対する横幅, 絵の縦横の比]。 */
const CHAIN = {
  "セブン‐イレブン": ["seven", "#f7f7f4", [[0.1, 0.27, "#c8102e"], [0.36, 0.64, "#0a8f4b"], [0.73, 0.9, "#f0801f"]], 1.35, 0.667], "ローソン": ["lawson", "#0a57a8", [[0, 0.12, "#f4f6f7"]], 4, 0.1875],
  "イオン銀行": ["aeonbank", "#ffffff", [], 5, 0.1667], "セブン銀行": ["sevenbank", "#ffffff", [], 5, 0.1667], "横浜銀行": ["hamagin", "#ffffff", [], 5, 0.1667],
};
MATERIALS.brand = new THREE.MeshBasicMaterial({ map: shopSheet(), color: new THREE.Color().setScalar(0.95), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });

// ---------- 部品 ----------
/** 壁の面。p から q へは、向かって立つ人の左から右。n が表の向き。 */
const frame = (p, q) => { const l = gap(p, q), u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; return { p, l, u, n: [-u[1], u[0]], at: (s, d = 0) => [p[0] + u[0] * s - u[1] * d, p[1] + u[1] * s + u[0] * d] }; };
const box = (b, f, s0, s1, y0, y1, d0, d1, tint, kind = "plain") => bar(b, f.at(s0, (d0 + d1) / 2), f.at(s1, (d0 + d1) / 2), Math.abs(d1 - d0), LOW + y0, LOW + y1, tint, { kind });
/** 壁に平行な四角。絵の範囲は [u0, v0, u1, v1]。 */
const plate = (b, f, s0, s1, y0, y1, d, tint, kind = "plain", uv = null) => {
  const [a, c] = [f.at(s0, d), f.at(s1, d)], P = [[a[0], LOW + y0, a[1]], [c[0], LOW + y0, c[1]], [c[0], LOW + y1, c[1]], [a[0], LOW + y1, a[1]]], U = uv && [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]];
  b.face(kind, [0, 1, 2, 0, 2, 3].map((i) => P[i]), [f.n[0], 0, f.n[1]], U && [0, 1, 2, 0, 2, 3].map((i) => U[i]), tint);
};
const flat = (b, points, y, kind, tint, size, down = false) => { // 平らな四角。線路の曲がりに沿うよう、呼ぶ側で細かく分ける
  const area = points.reduce((n, p, i) => { const q = points[(i + 1) % 4]; return n + p[0] * q[1] - q[0] * p[1]; }, 0), order = area > 0 === down ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
  b.face(kind, order.map((i) => [points[i][0], y, points[i][1]]), [0, down ? -1 : 1, 0], size ? order.map((i) => [points[i][0] / size, points[i][1] / size]) : null, tint);
};
const column = (b, m, z, r, y0, y1, tint, kind = "plain", sides = 20) => {
  for (let i = 0; i < sides; i++) { const [p, q] = [i, i + 1].map((k) => { const a = (k / sides) * Math.PI * 2; return [Math.cos(a), Math.sin(a)]; }), k = (p[0] + q[0]) / 2, l = (p[1] + q[1]) / 2, first = b.part(kind).normal.length; b.face(kind, [[p, y0], [q, y1], [q, y0], [p, y0], [p, y1], [q, y1]].map(([c, y]) => [m + c[0] * r, LOW + y, z + c[1] * r]), [k, 0, l], null, tint); [p, q, q, p, p, q].forEach((c, j) => { b.part(kind).normal[first + j * 3] = c[0]; b.part(kind).normal[first + j * 3 + 2] = c[1]; }); }
};
const ball = (b, x, y, z, r, tint) => { for (let i = 0; i < 5; i++) for (let k = 0; k < 12; k++) { const at = (i, k) => { const t = (i / 5) * Math.PI, a = (k / 6) * Math.PI; return [Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a)]; }, [p, q, s, t] = [at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)], n = at(i + 0.5, k + 0.5); for (const f of [i ? [p, q, s] : null, i < 4 ? [p, s, t] : null]) if (f) b.face("plain", f.map((v) => [x + v[0] * r, y + v[1] * r, z + v[2] * r]), n, null, tint); } };
/** 現金自動預け払い機。箱の角は、壁の面の f で s0 から 0.9 m。 */
export function atm(b, f, s0, tint = "#2f7f74", base = 0) {
  const s1 = s0 + 0.86, m = (s0 + s1) / 2;
  box(b, f, s0, s1, base, base + 0.86, 0, 0.72, "#e4e7e6"); // 下の箱
  box(b, f, s0, s1, base + 0.86, base + 1.72, 0, 0.34, "#e9ebea"); // 立った面
  box(b, f, s0, s1, base + 1.72, base + 1.98, 0, 0.4, tint);
  box(b, f, s0 + 0.05, s1 - 0.05, base + 0.86, base + 0.9, 0.34, 0.7, "#b9bfc0"); // 手前の台
  plate(b, f, m - 0.2, m + 0.2, base + 1.08, base + 1.4, 0.345, "#9fd0ea", "glow");
  plate(b, f, m - 0.23, m + 0.23, base + 1.05, base + 1.43, 0.343, "#22282b");
  box(b, f, s0 + 0.09, s0 + 0.31, base + 0.9, base + 0.915, 0.44, 0.62, "#30363a"); // 札の口
  box(b, f, m - 0.02, m + 0.16, base + 0.9, base + 0.92, 0.44, 0.62, "#dfe2e1"); for (let i = 0; i < 9; i++) box(b, f, m + (i % 3) * 0.05, m + 0.035 + (i % 3) * 0.05, base + 0.92, base + 0.927, 0.46 + Math.floor(i / 3) * 0.05, 0.495 + Math.floor(i / 3) * 0.05, "#4d5558"); // 数字のボタン
  plate(b, f, s1 - 0.17, s1 - 0.06, base + 1.2, base + 1.24, 0.345, "#15181a"); plate(b, f, s1 - 0.17, s1 - 0.06, base + 1.32, base + 1.36, 0.345, "#3fae5a", "glow"); // カードと通帳の口
}
/** 店1つ。口の中は奥行き 1.5 m だけ作り、奥の壁に棚の絵を張る。 */
function shop(b, f, s0, s1, [name, kind, tint, ink = "#ffffff"], seed, special) {
  const w = s1 - s0, D = 1.5, n = Math.max(1, Math.round(w / 2.7)), art = KINDS.includes(kind) ? KINDS.indexOf(kind) : 5, cell = [(art % 4) / 4, art > 3 ? 0 : 0.5], back = kind === "bank" ? "#dfe6e6" : "#ffffff";
  for (const s of [s0 + 0.06, s1 - 0.06]) box(b, f, s - 0.06, s + 0.06, 0, HEAD, -D, 0.03, kind === "food" ? "#4b3528" : "#d9d5cc"); // 隣との柱
  if (special?.(b, f, s0 + 0.12, s1 - 0.12, kind)) return;
  box(b, f, s0 + 0.12, s1 - 0.12, OPEN, HEAD, -0.12, 0.05, tint);
  for (let i = 0; i < n; i++) plate(b, f, s0 + (w * i) / n, s0 + (w * (i + 1)) / n, 0, OPEN, -D + 0.01, back, "wares", [cell[0] + 0.002, cell[1] + 0.004, cell[0] + 0.248, cell[1] + 0.496]);
  const [p, q, r, t] = [f.at(s0, 0), f.at(s1, 0), f.at(s1, -D), f.at(s0, -D)];
  flat(b, [p, q, r, t], LOW + 0.012, "marble", kind === "food" || kind === "cafe" ? "#a08468" : "#e8e4dc", 2.4);
  flat(b, [p, q, r, t], LOW + OPEN - 0.02, "plain", "#efece6", 0, true);
  box(b, f, s0 + 0.3, s1 - 0.3, OPEN - 0.06, OPEN - 0.03, -1.1, -0.5, kind === "food" || kind === "cafe" ? "#ffe6bd" : "#fffaf0", "glow");
  // 看板
  const cellAt = cellOf.get(`${name}\n${ink}`) ?? 0, high = 0.4, wide = Math.min((high * CELL[0]) / CELL[1], w - 0.4), u = (cellAt % COLS) / COLS, v = 1 - (Math.floor(cellAt / COLS) + 1) / ROWS, m = (s0 + s1) / 2, tall = (wide * CELL[1]) / CELL[0];
  if (!CHAIN[name]) plate(b, f, m - wide / 2, m + wide / 2, (OPEN + HEAD) / 2 - tall / 2, (OPEN + HEAD) / 2 + tall / 2, 0.056, "#ffffff", "shopname", [u, v, u + 1 / COLS, v + 1 / ROWS]);
  const mark = CHAIN[name];
  if (mark) { // チェーン店は、実際のしまとロゴ
    const [sign, back, lines, share] = mark, h = HEAD - OPEN, [u0, v0, u1, v1] = cellUV(sign), long = Math.min(share * (HEAD - OPEN), w - 0.5);
    plate(b, f, s0 + 0.12, s1 - 0.12, OPEN, HEAD, 0.06, back, "glow");
    for (const [y0, y1, line] of lines) for (const [p, q] of sign === "seven" ? [[s0 + 0.12, m - h * 0.8], [m + h * 0.8, s1 - 0.12]] : [[s0 + 0.12, s1 - 0.12]]) plate(b, f, p, q, OPEN + h * y0, OPEN + h * y1, 0.07, line, "glow"); // セブンの線は、ロゴの両脇だけ
    plate(b, f, m - long / 2, m + long / 2, (OPEN + HEAD) / 2 - long * mark[4] / 2, (OPEN + HEAD) / 2 + long * mark[4] / 2, 0.08, "#ffffff", "brand", [u0, v0, u1, v1]);
  }
  const goods = ["#a4683f", "#d9b36a", "#8c9a5b", "#c95a4a", "#e8dcc2", "#6d8fa8", "#3d4654"], hue = (i) => goods[Math.floor(rough(seed * 7 + i) * goods.length)];
  if (kind === "bank") { for (let s = s0 + 0.4; s + 0.9 < s1 - 0.2; s += 1.15) atm(b, { ...f, at: (a, d = 0) => f.at(a, d - D + 0.02) }, s, tint); return; }
  if (kind === "food") { // 腰の高さの板とガラス。片側が出入口で、品物の見本の棚が付く
    const door = 1.5, flip = seed % 2, [a, c] = flip ? [s0 + 0.12 + door, s1 - 0.12] : [s0 + 0.12, s1 - 0.12 - door], y = 0.82;
    if (c - a > 0.8) {
      box(b, f, a, c, 0, y, -0.12, 0, "#5a3c2a"); box(b, f, a, c, y, y + 0.05, -0.34, 0.03, "#8a6242");
      plate(b, f, a, c, y + 0.05, OPEN, -0.02, "#ffffff", "pane");
      const k = Math.max(2, Math.floor((c - a) / 1.2)); for (let i = 0; i <= k; i++) { const s = a + ((c - a) * i) / k; box(b, f, s - 0.025, s + 0.025, y, OPEN, -0.05, 0.01, "#4a3122"); }
      for (let i = 0, k = Math.floor((c - a - 0.3) / 0.34); i < k; i++) { const s = a + 0.2 + i * 0.34; box(b, f, s, s + 0.24, y + 0.05, y + 0.1, -0.3, -0.08, i % 3 ? "#f0ede4" : "#2f2a28"); box(b, f, s + 0.04, s + 0.2, y + 0.1, y + 0.15, -0.26, -0.12, hue(i)); } // 見本の皿
    }
    const [p0, p1] = flip ? [s0 + 0.12, a] : [c, s1 - 0.12], cloth = seed % 3 ? "#7a2d20" : "#26375c";
    for (let i = 0; i < 4; i++) { const s = p0 + 0.06 + ((p1 - p0 - 0.12) * i) / 4; plate(b, f, s + 0.01, s + (p1 - p0 - 0.12) / 4 - 0.01, OPEN - 0.55, OPEN - 0.05, -0.04, cloth); } // のれん
    const at = f.at(flip ? p1 + 0.35 : p0 - 0.35, 0.45); b.box(at[0], LOW, at[1], 0.5, 1.15, 0.36, "#3a2a20"); // 献立の台
  } else if (kind === "cafe") {
    box(b, f, s0 + 0.12, s1 - 1.5, 0, 0.95, -0.62, -0.05, "#6f4d36"); box(b, f, s0 + 0.12, s1 - 1.5, 0.95, 1, -0.68, -0.02, "#e6dccb");
    plate(b, f, s0 + 0.4, s1 - 1.9, 0.2, 0.85, -0.045, "#ffe9c4", "glow");
    for (let i = 0, k = Math.floor((w - 2.2) / 0.3); i < k; i++) { const s = s0 + 0.3 + i * 0.3; box(b, f, s, s + 0.2, 1, 1.05 + rough(i + seed) * 0.25, -0.5, -0.25, hue(i)); }
  } else if (kind === "wear") {
    for (let i = 0; i < n; i++) { // 棹の服と人台
      const a = s0 + 0.3 + (w * i) / n, c = s0 + (w * (i + 1)) / n - 0.3, m = c - 0.35;
      box(b, f, a, c - 0.9, 1.4, 1.43, -0.72, -0.69, "#8f9598"); for (const s of [a, c - 0.93]) box(b, f, s, s + 0.03, 0, 1.4, -0.72, -0.69, "#8f9598");
      for (let k = 0, e = Math.floor((c - 1.1 - a) / 0.11); k < e; k++) box(b, f, a + 0.08 + k * 0.11, a + 0.14 + k * 0.11, 0.55 + rough(k + seed) * 0.2, 1.37, -0.9, -0.5, hue(k >> 1));
      box(b, f, m - 0.015, m + 0.015, 0, 0.8, -0.42, -0.39, "#777b7d"); box(b, f, m - 0.17, m + 0.17, 0.55, 1, -0.5, -0.3, hue(i + 4)); box(b, f, m - 0.2, m + 0.2, 0.98, 1.45, -0.51, -0.29, hue(i + 1)); box(b, f, m - 0.05, m + 0.05, 1.45, 1.58, -0.45, -0.35, "#eadfd1"); box(b, f, m - 0.09, m + 0.09, 1.56, 1.8, -0.5, -0.3, "#f0e8dc");
    }
  } else if (kind === "desk") {
    const c = Math.min(s1 - 1.4, s0 + 2.6); box(b, f, s0 + 0.4, c, 0, 0.98, -0.75, -0.3, "#c9b79d"); box(b, f, s0 + 0.35, c + 0.05, 0.98, 1.03, -0.8, -0.24, "#f1eee8");
    for (let s = c + 0.4; s + 0.5 < s1 - 0.2; s += 0.75) { box(b, f, s, s + 0.5, 0.38, 0.45, -1, -0.5, "#5b7f8c"); box(b, f, s, s + 0.5, 0.45, 0.85, -1.05, -1, "#5b7f8c"); box(b, f, s + 0.22, s + 0.28, 0, 0.38, -0.78, -0.72, "#7f8588"); }
    plate(b, f, c, s1 - 0.12, 0.1, OPEN, -0.02, "#ffffff", "pane");
  } else for (let i = 0; i < n; i++) { // 平台と、積んだ品物
    const a = s0 + 0.3 + (w * i) / n, c = s0 + (w * (i + 1)) / n - 0.3, wood = kind === "drug" ? "#eef0ef" : "#a98660";
    for (const [y, d0, d1] of [[0.45, -0.2, 0.1], [0.75, -0.5, -0.2], [1.05, -0.8, -0.5]]) { box(b, f, a, c, 0, y, d0, d1, wood); for (let k = 0, e = Math.floor((c - a) / 0.26); k < e; k++) box(b, f, a + 0.03 + k * 0.26, a + 0.24 + k * 0.26, y, y + 0.08 + rough(k * 3 + y * 9 + seed) * 0.16, d0 + 0.04, d1 - 0.04, hue(k + Math.round(y * 10))); }
  }
}
/** 店の間を塞ぐ壁。ところどころに、光る広告が入る。 */
function blank(b, f, s0, s1, seed, tint = "#ddd5c4") {
  if (s1 - s0 < 0.04) return;
  box(b, f, s0, s1, 0, HEAD, -0.14, 0, tint);
  box(b, f, s0, s1, 0, 0.14, 0, 0.015, "#6a645c");
  for (let s = s0 + 1.2; s < s1 - 0.4; s += 1.2) plate(b, f, s, s + 0.012, 0.14, HEAD, 0.002, "#b9b3a6"); // 目地
  if (s1 - s0 > 2.6) { const m = (s0 + s1) / 2; box(b, f, m - 0.62, m + 0.62, 0.75, 2.25, 0, 0.05, "#3a3d40"); plate(b, f, m - 0.56, m + 0.56, 0.81, 2.19, 0.052, ["#cfe5ea", "#f0dcc6", "#dfe8cf", "#ead3da"][seed % 4], "glow"); }
}
const shutter = (b, f, s0, s1) => { for (let a = s0; a < s1 - 0.5; ) { const c = Math.min(s1, a + 3); box(b, f, a, c, 0, HEAD, -0.12, 0, "#9ea4a6"); for (let y = 0.05; y < 2.6; y += 0.11) plate(b, f, a + 0.08, c - 0.08, y, y + 0.055, 0.012, "#c3c8ca"); box(b, f, a - 0.06, a + 0.06, 0, HEAD, 0, 0.08, "#6d7274"); a = c; } box(b, f, s0, s1, 2.6, HEAD, 0, 0.1, "#7b8082"); };

/**
 * 地下街を town に積む。lamplit は、灯りの下の材質へ積み替える関数。hang は看板を付ける関数、special は、この業種なら店構えを自分で作る関数。
 * 区切りごとに yield する。town.deep が true の間に作ったものは、近くを歩くときだけ描く。
 */
export function* azalea(town, lamplit, hang, special) {
  const b = lamplit(town), crowd = (town.crowd ??= []);
  let own = new Builder();
  /** 通路をまっすぐに直した座標で作った物を、曲げて積む。 */
  const pour = () => {
    for (const [kind, { position, normal, uv, color, move }] of Object.entries(own.parts)) {
      const to = b.part(kind);
      for (let i = 0; i < position.length; i += 3) {
        const z = position[i + 2], nz = normal[i + 2] - lean(z) * normal[i], l = Math.hypot(normal[i], normal[i + 1], nz) || 1;
        to.position.push(position[i] + shift(z), position[i + 1], z); to.normal.push(normal[i] / l, normal[i + 1] / l, nz / l);
      }
      for (const v of uv) to.uv.push(v);
      for (const v of color) to.color.push(v);
      if (move) for (const v of move) (to.move ??= []).push(v);
    }
    own = new Builder();
  };
  const stand = (m, z, yaw) => crowd.push([m + shift(z), LOW, z, yaw]);
  const put = (material, w, h, m, y, z, n) => hang(material, w, h, m + shift(z), LOW + y, z, n);
  town.deep = true;

  // ---- 床と天井 ----
  const SLANT = (m) => 121.4 - (m + 225) * 0.452; // 市役所ロードの、手前の縁
  /** m0〜m1、z0〜z1 の通路。z1 は横位置の関数でもよい。lights が "line" なら横向きの線の灯り、"spot" なら四角い灯り。 */
  const hall = (m0, m1, z0, z1, { lights = "line", tint = "#e9dfcc", bands = true, holes = null, edges = true } = {}) => {
    const far = (m) => z1.call?.(null, m) ?? z1, last = Math.max(far(m0), far(m1)), n = Math.max(1, Math.round((last - z0) / 6)), wide = Math.max(1, Math.round((m1 - m0) / 6));
    for (let i = 0; i < n; i++) for (let k = 0; k < wide; k++) {
      const [a, c] = [m0 + ((m1 - m0) * k) / wide, m0 + ((m1 - m0) * (k + 1)) / wide], z = (m, t) => z0 + ((far(m) - z0) * t) / n, P = [[a, z(a, i)], [c, z(c, i)], [c, z(c, i + 1)], [a, z(a, i + 1)]];
      flat(own, P, LOW, "marble", tint, 2.4);
      if (!holes) flat(own, P, CEIL, "lattice", "#ffffff", 1.2, true);
    }
    if (holes) { const { x0, x1, z0: h0, z1: h1 } = holes; const e = (m, z) => (m === x0 || m === x1 ? m - shift(z) : m); // 穴の縁は、地面の穴に合わせてまっすぐにする
      for (const [a, c, p, q] of [[m0, m1, z0, h0], [m0, m1, h1, z1], [m0, x0, h0, h1], [x1, m1, h0, h1]]) for (let i = 0; i < 4; i++) flat(own, [[lerp1(e(a, p), e(c, p), i / 4), p], [lerp1(e(a, p), e(c, p), (i + 1) / 4), p], [lerp1(e(a, q), e(c, q), (i + 1) / 4), q], [lerp1(e(a, q), e(c, q), i / 4), q]], CEIL, "lattice", "#ffffff", 1.2, true); }
    const free = (m, z) => !holes || m < holes.x0 - 0.8 || m > holes.x1 + 0.8 || z < holes.z0 - 0.8 || z > holes.z1 + 0.8;
    if (lights === "line") for (let z = z0 + 2; z < Math.min(far(m0), far(m1)) - 0.6; z += 4) own.box((m0 + m1) / 2, CEIL - 0.045, z, (m1 - m0) * 0.7, 0.04, 0.13, "#fff6e4", "tube");
    else for (let m = m0 + 1.8; m < m1 - 0.6; m += 3.6) for (let z = z0 + 1.8; z < last - 0.6; z += 3.6) if (free(m, z)) own.box(m, CEIL - 0.045, z, 0.36, 0.04, 0.36, "#fff6e4", "tube");
    if (bands) for (let z = z0 + 0.8, i = 0; z < Math.min(far(m0), far(m1)) - 0.4; z += 1.5, i++) { const long = (m1 - m0) * (0.42 + rough(i + m0) * 0.4), from = m0 + 0.35 + rough(i * 3 + m0) * (m1 - m0 - long - 0.7); flat(own, [[from, z], [from + long, z], [from + long, z + 0.3], [from, z + 0.3]], LOW + 0.004, "marble", "#6d5444", 2.4); }
    if (edges) for (const [a, c] of [[m0, m0 + 0.3], [m1 - 0.3, m1]]) for (let i = 0; i < n; i++) { const [p, q] = [i, i + 1].map((k) => z0 + ((far((a + c) / 2) - z0) * k) / n); flat(own, [[a, p], [c, p], [c, q], [a, q]], LOW + 0.003, "marble", "#4d4b4a", 2.4); }
  };
  const tactile = (m, z0, z1) => { const n = Math.max(1, Math.round((z1 - z0) / 6)); for (let i = 0; i < n; i++) { const a = z0 + ((z1 - z0) * i) / n, c = a + (z1 - z0) / n, p = [[m - 0.15, a], [m - 0.15, c], [m + 0.15, c], [m + 0.15, a]]; own.face("guideZ", [0, 1, 2, 0, 2, 3].map((k) => [p[k][0], LOW + 0.012, p[k][1]]), [0, 1, 0], [0, 1, 2, 0, 2, 3].map((k) => [(p[k][0] - m + 0.15) / 0.3, (p[k][1] - a) / 0.3]), "#ffffff"); } };
  hall(-225, -219, -108, SLANT, { tint: "#e0c4aa" });
  hall(-206.5, -200.5, -108, SLANT);
  hall(-190.5, -184.5, -108, SLANT);
  hall(-159, -152, -108, SLANT);
  pour(); yield;
  hall(-219, -206.5, 15.2, 22.2, { lights: "spot", edges: false });
  hall(-219, -206.5, -23.2, -16.3, { lights: "spot", edges: false });
  hall(-200.5, -190.5, -23.9, 22, { lights: "spot", edges: false });
  hall(-184.5, -159, -13.8, 12.3, { lights: "spot", bands: false, holes: VOID, edges: false });
  hall(-232, -124, -126, -108, { lights: "spot", edges: false });
  for (const [m0, m1, z0, z1] of [[-239.7, -225, -88, -83.6], [-239.2, -225, -42, -37.9], [-237.3, -225, 108.8, 113], [-232, -228.6, -142.1, -126]]) hall(m0, m1, z0, z1, { bands: false, edges: false });
  // 市役所ロード。斜めに抜ける
  for (let i = 0; i < 14; i++) {
    const [a, c] = [i, i + 1].map((k) => -231 + (85 * k) / 14), P = [[a, SLANT(a)], [c, SLANT(c)], [c, SLANT(c) + 13.2], [a, SLANT(a) + 13.2]];
    flat(own, P, LOW, "marble", "#e9dfcc", 2.4); flat(own, P, CEIL, "lattice", "#ffffff", 1.2, true);
    for (const t of [2.6, 6.6, 10.6]) own.box((a + c) / 2, CEIL - 0.045, SLANT((a + c) / 2) + t, 0.36, 0.04, 0.36, "#fff6e4", "tube");
    flat(own, [[a + 1, SLANT(a + 1) + 3], [a + 1.4, SLANT(a + 1.4) + 3], [a + 1.4, SLANT(a + 1.4) + 10], [a + 1, SLANT(a + 1) + 10]], LOW + 0.004, "marble", "#6d5444", 2.4);
  }
  tactile(-203.5, -120, 108); tactile(-155.5, -120, 88);
  // サンライト広場の床の、赤茶の曲線の帯
  for (let k = 0; k < 4; k++) for (let i = 0; i < 24; i++) { const at = (t, r) => { const a = (t / 24) * Math.PI * 2; return [-171.4 + Math.cos(a) * r * 1.25, -0.8 + Math.sin(a) * r]; }, r = 4.4 + k * 2; if (i % 6 === k) continue; flat(own, [at(i, r), at(i + 1, r), at(i + 1, r + 0.7), at(i, r + 0.7)], LOW + 0.005 + k * 0.0005, "marble", k % 2 ? "#a9705a" : "#8a5646", 2.4); }
  pour(); yield;

  // ---- 店 ----
  /** m の壁に、館内図の範囲で並んだ店を置き、間を壁で塞ぐ。out は表の向き、gaps は開けておく所 [z0, z1]。 */
  const row = (list, m, out, z0, z1, gaps = [], tint) => {
    const f = out > 0 ? frame([m, z1], [m, z0]) : frame([m, z0], [m, z1]), S = (z) => (out > 0 ? z1 - z : z - z0);
    // 表の向きが f.n と合うように、左右の端を決めてある
    const taken = [...list.map((s) => ({ s, r: [S(Z(s[1])), S(Z(s[2]))].sort((p, q) => p - q) })), ...gaps.map((g) => ({ r: g.map(S).sort((p, q) => p - q) }))].map((e) => ({ ...e, r: [Math.max(0, e.r[0]), Math.min(f.l, e.r[1])] })).filter((e) => e.r[1] - e.r[0] > 0.6).sort((p, q) => p.r[0] - q.r[0]);
    let s = 0, i = 0;
    for (const e of [...taken, { r: [f.l, f.l] }]) { if (e.r[0] > s) blank(own, f, s, e.r[0], i, tint); if (e.s) shop(own, f, Math.max(s, e.r[0]), e.r[1], [e.s[0], e.s[3], e.s[4], e.s[5]], Math.round(e.s[1] + Math.abs(m)), special); s = Math.max(s, e.r[1]); i++; }
  };
  const RED = "#7c4a3e";
  row(NORTH, -225, 1, -108, SLANT(-225), [[-42, -37.9], [-88, -83.6], [108.8, 113]], RED); pour(); yield;
  const parts = [[22.2, null], [-16.3, 15.2], [-108, -23.2]];
  for (const [z0, z1] of parts) { row(SOUTH, -219, -1, z0, z1 ?? SLANT(-219), [], RED); row(THIRD, -206.5, 1, z0, z1 ?? SLANT(-206.5)); }
  pour(); yield;
  for (const [z0, z1] of [[22, null], [-108, -23.9]]) { row(ISLAND, -200.5, -1, z0, z1 ?? SLANT(-200.5)); row(ISLAND, -190.5, 1, z0, z1 ?? SLANT(-190.5)); }
  pour(); yield;
  for (const [z0, z1] of [[12.3, null], [-108, -13.8]]) { row(SECOND, -184.5, -1, z0, z1 ?? SLANT(-184.5)); row(FIRST, -159, 1, z0, z1 ?? SLANT(-159)); }
  pour(); yield;
  row(LAST, -152, -1, -108, SLANT(-152), [[MAIN.z0 + 0.2, MAIN.z1 + 0.2]]);
  // 区画の端の壁
  const wall = (p, q, i = 0, tint = "#e2dccd") => { const f = frame(p, q); blank(own, f, 0, f.l, i, tint); };
  for (const [m0, m1] of [[-219, -206.5], [-200.5, -190.5], [-184.5, -159]]) { wall([m0, SLANT(m0)], [m1, SLANT(m1)], 1); wall([m1, -108], [m0, -108], 2); }
  for (const [m0, m1, z, up] of [[-219, -206.5, 22.2, 0], [-219, -206.5, 15.2, 1], [-219, -206.5, -16.3, 0], [-219, -206.5, -23.2, 1], [-200.5, -190.5, 22, 0], [-200.5, -190.5, -23.9, 1], [-184.5, -159, 12.3, 0], [-184.5, -159, -13.8, 1]]) wall(up ? [m0, z] : [m1, z], up ? [m1, z] : [m0, z], 3 + up);
  // 南広場の周り
  wall([-225, -108], [-232, -108], 1); wall([-232, -108], [-232, -126], 2);
  { const f = frame([-228.6, -126], [-124, -126]); let s = 0; for (const [i, [name, y0, y1, kind, tint, ink]] of PLAZA.entries()) { const [a, c] = [M(y0) + 228.6, M(y1) + 228.6].map((v) => Math.min(f.l, Math.max(0, v))); if (c - a < 1) continue; if (a > s) blank(own, f, s, a, i); shop(own, f, Math.max(s, a), c, [name, kind, tint, ink], i + 40, special); s = c; } blank(own, f, s, f.l, 1); }
  wall([-124, -126], [-124, -108], 1); wall([-124, -108], [-125.7, -108], 0); wall([-129.3, -108], [-152, -108], 3);
  pour(); yield;
  // 市役所ロードの奥の壁と、閉じた端
  { const [p, q] = [[-146, SLANT(-146) + 13.2], [-231, SLANT(-231) + 13.2]], f = frame(p, q), step = f.l / (ROAD.length + 1); let s = 0; ROAD.toReversed().forEach(([name, kind, tint, ink], i) => { const a = step * (i + 0.55), c = a + step * 0.86; blank(own, f, s, a, i); shop(own, f, a, c, [name, kind, tint, ink], i + 60, special); s = c; }); blank(own, f, s, f.l, 1); }
  { const f = frame([-231, SLANT(-231) + 13.2], [-231, SLANT(-231)]); shutter(own, f, 0, f.l); const g = frame([-146, SLANT(-146)], [-146, SLANT(-146) + 13.2]); shutter(own, g, 0, g.l); }
  wall([-231, SLANT(-231)], [-225, SLANT(-225)], 0); wall([-152, SLANT(-152)], [-146, SLANT(-146)], 0);
  // 階段へ折れる廊下の壁
  for (const [m0, z0, z1] of [[-239.7, -88, -83.6], [-239.2, -42, -37.9], [-237.3, 108.8, 113]]) wall([m0, z1], [m0, z0], 0);
  const gapAt = (z, m) => [m - 1.62 - shift(z), m + 1.62 - shift(z)];
  { const [a, c] = gapAt(-83.6, STAIRS.north.foot[0]); wall([-239.7, -88], [-225, -88], 0); wall([-225, -83.6], [c, -83.6], 0); if (a > -239.7) wall([a, -83.6], [-239.7, -83.6], 0); }
  { const [a, c] = gapAt(-37.9, STAIRS.bank.foot[0]); wall([-239.2, -42], [-225, -42], 0); wall([-225, -37.9], [c, -37.9], 0); if (a > -239.2) wall([a, -37.9], [-239.2, -37.9], 0); }
  { const [a, c] = gapAt(108.8, STAIRS.hall.foot[0]); wall([-225, 113], [-237.3, 113], 0); if (a > -237.3) wall([-237.3, 108.8], [a, 108.8], 0); wall([c, 108.8], [-225, 108.8], 0); }
  wall([-232, -126], [-232, -142.1], 0); wall([-228.6, -142.1], [-228.6, -126], 0);
  // 柱。南広場は鏡のようなステンレス、サンライト広場は上に光る帯のある灰色
  for (let m = -216; m < -128; m += 9) if (Math.abs(m + 203.5) > 1.2 && Math.abs(m + 155.5) > 1.2) { column(own, m, -117, 0.42, 0, HEAD, "#dfe4e6", "chrome"); column(own, m, -117, 0.45, 0, 0.12, "#5d6163"); }
  for (const m of [-183, -172, -160.4]) for (const z of [-9.4, 8]) { column(own, m, z, 0.5, 0, HEAD, "#a9adad"); column(own, m, z, 0.52, 2.2, 2.42, "#ffe9b8", "glow"); }
  pour(); yield;

  // ---- 吹き抜け。広場の天窓から、外の光が入る ----
  { const { x0, x1, z0, z1 } = VOID, y0 = CEIL - LOW - 0.02, y1 = GROUND - LOW, rim = [[[x1, z1], [x0, z1]], [[x1, z0], [x1, z1]], [[x0, z0], [x1, z0]], [[x0, z1], [x0, z0]]]; // 表は、穴の内側
    for (const [p, q] of rim) { const f = frame(p, q); plate(b, f, 0, f.l, y0, y1, 0, "#efece4"); plate(b, f, 0, f.l, y0 + 0.02, y0 + 0.34, 0.012, "#ffd95a", "glow"); plate(b, f, 0, f.l, y0 + 1.5, y0 + 1.62, 0.012, "#ffd95a", "glow"); }
    // ガラスのエレベーター
    const [ex, ez] = [-179.6, -0.8], TOP = GROUND + 2.5;
    for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.box(ex + i * 0.95, LOW, ez + k * 0.95, 0.12, TOP - LOW, 0.12, "#b9c1c4", "brushed");
    for (const y of [LOW + 2.4, CEIL + 0.6, GROUND - 0.1, TOP]) for (const s of [-1, 1]) { b.box(ex, y, ez + s * 0.95, 2, 0.12, 0.1, "#b9c1c4", "brushed"); b.box(ex + s * 0.95, y, ez, 0.1, 0.12, 2, "#b9c1c4", "brushed"); }
    for (const s of [-1, 1]) { b.box(ex, LOW, ez + s * 0.95, 1.8, TOP - LOW, 0.02, "#ffffff", "pane"); b.box(ex + s * 0.95, LOW, ez, 0.02, TOP - LOW, 1.8, "#ffffff", "pane"); }
    b.box(ex, LOW + 0.05, ez, 1.6, 2.3, 1.6, "#ffffff", "pane"); b.box(ex, LOW + 0.05, ez, 1.6, 0.1, 1.6, "#777d80"); b.box(ex, LOW + 2.25, ez, 1.6, 0.12, 1.6, "#d5dadc");
  }
  yield;

  // ---- 地上から下りる階段 ----
  for (const { top, foot, drop } of Object.values(STAIRS)) {
    const y1 = GROUND + drop, l = gap(top, foot), run = Math.min(l - 0.4, ((y1 - LOW) / 0.17) * 0.31), end = lerp(top, foot, (run + 0.2) / l), side = frame(top, foot);
    flight(b, end, top, 3, LOW, y1, "#a08c78");
    flat(b, [side.at(run + 0.1, -1.6), side.at(run + 0.1, 1.6), side.at(l + 0.1, 1.6), side.at(l + 0.1, -1.6)], LOW, "marble", "#e9dfcc", 2.4);
    for (const s of [-1, 1]) { const [p, q] = [side.at(0, s * 1.6), side.at(l, s * 1.6)], f = s > 0 ? frame(q, p) : frame(p, q); plate(b, f, 0, f.l, 0, y1 - LOW, 0, "#ebe7dc"); plate(b, f, 0, f.l, 0.0, 0.12, 0.004, "#6a645c"); for (let k = 2; k < f.l - 1; k += 4) { const t = s > 0 ? 1 - k / f.l : k / f.l, h = Math.max(2.3, (y1 - LOW) * (1 - t) + 2.1); if (h < y1 - LOW - 0.3) plate(b, f, k - 0.6, k + 0.6, h, h + 0.12, 0.01, "#fff6e4", "glow"); } }
    { const f = frame(side.at(0, 1.6), side.at(0, -1.6)); plate(b, f, 0, f.l, 0, y1 - LOW, 0, "#ebe7dc"); const back = frame(side.at(l, -1.6), side.at(l, 1.6)); plate(b, back, 0, back.l, HEAD, y1 - LOW, 0, "#ebe7dc"); }
  }
  yield;

  // ---- 中央東口の前の、主な降り口。2本のエスカレーターの両脇に広い階段、間に白い段の植え込み ----
  { const { x0, x1, z0, z1 } = MAIN, TOP = GROUND + 0.03, long = (TOP - LOW) * Math.sqrt(3) + 4.28;
    for (const [z, up] of [[-7.9, false], [-3.1, true]]) escalator(b, { at: (d) => [x1 - long + d, z], out: [0, 1], long, y0: LOW, y1: TOP, up, glass: true });
    b.box(x1 + 0.28, TOP - 0.34, (z0 + z1) / 2, 0.6, 0.324, z1 - z0, "#8b8f90"); // 舗装の縁との間をふさぐ
    for (const [a, c] of [[z0, -8.75], [-2.25, z1]]) { flight(b, [x1 - 12.6, (a + c) / 2], [x1, (a + c) / 2], c - a, LOW, TOP, "#a08370"); }
    for (let x = x0 - 4.2; x < x1 - 12.2; x += 3) for (const [a, c] of [[z0, -5.5], [-5.5, z1]]) flat(b, [[x, a], [Math.min(x + 3, x1 - 12.2), a], [Math.min(x + 3, x1 - 12.2), c], [x, c]], LOW + 0.002, "marble", "#e9dfcc", 2.4);
    for (let i = 0; i < 9; i++) { // 植え込み
      const a = x1 - 13 + i * 1.44, y = LOW + 0.5 + ((TOP - LOW - 0.5) * i) / 9; b.box(a + 0.72, LOW, -5.5, 1.44, y - LOW, 3.1, "#f4f3ef"); b.box(a + 0.72, y, -5.5, 1.2, 0.03, 2.8, "#5d7a45");
      const z = -5.5 + (i % 2 ? 0.7 : -0.7), r = 0.3 + (i % 3) * 0.07; if (i % 3 === 1) b.tube([a + 0.7, y, z], [a + 0.7, y + 1.1, z], [0.36, 0.02], "#fbfbf9", 16); else ball(b, a + 0.7, y + r, z, r, "#fbfbf9"); ball(b, a + 0.72, y + 0.12, -11 - z, 0.32, "#6b8a4a");
    }
    const f = (p, q) => frame(p, q), h = TOP - LOW;
    for (const [p, q] of [[[x1, z0], [x0, z0]], [[x0, z1], [x1, z1]]]) { const s = f(q, p); plate(b, s, 0, s.l, 0, h, 0, "#efece4"); for (let k = 1.5; k < s.l; k += 3) plate(b, s, k, k + 0.012, 0, h, 0.003, "#b9b3a6"); }
    { const s = f([x1, z0], [x1, z1]); plate(b, s, 0, s.l, 0, h - 0.02, 0, "#efece4"); }
    // 奥の壁。下が地下街の口で、上に、黒い板に載った白い楕円の看板
    const s = f([x0, z1], [x0, z0]), m = s.l / 2;
    box(b, s, 0, s.l, HEAD, h, -0.25, 0, "#efece4");
    plate(b, s, 0, s.l, HEAD, HEAD + 0.16, 0.012, "#ffd95a", "glow");
    const at = s.at(m, 0.03), logo = panel(1024, 420, (g) => { g.clearRect(0, 0, 1024, 420); g.fillStyle = "#121414"; g.fillRect(0, 0, 1024, 420); g.fillStyle = "#fbfbf8"; g.beginPath(); g.ellipse(512, 210, 440, 176, 0, 0, 7); g.fill(); write(g, "Azalea", 512, 222, "italic 220px Georgia, 'Times New Roman', serif", "#2f8f4c", "center", 760); }, { transparent: true });
    hang(logo, 5.2, 2.13, at[0], LOW + HEAD + 1.75, at[1], s.n);
    for (const k of [2.2, s.l - 2.2]) { box(b, s, k - 1.3, k + 1.3, HEAD + 0.6, HEAD + 2.9, 0, 0.05, "#3a3d40"); plate(b, s, k - 1.22, k + 1.22, HEAD + 0.68, HEAD + 2.82, 0.055, k < 4 ? "#f0dcc6" : "#cfe5ea", "glow"); }
    // 口から通路までの、両脇の壁と天井
    for (const [z, d] of [[z0, 1], [z1, -1]]) { const w = d > 0 ? f([-152 + shift(z), z], [x0, z]) : f([x0, z], [-152 + shift(z), z]); box(b, w, 0, w.l, 0, HEAD, -0.12, 0, "#efece4"); }
    for (let z = z0; z < z1 - 0.1; z += (z1 - z0) / 3) flat(b, [[-153.4, z], [x0, z], [x0, z + (z1 - z0) / 3], [-153.4, z + (z1 - z0) / 3]], CEIL - 0.004, "lattice", "#ffffff", 1.2, true);
    for (const z of [-11, -5.5, 0]) b.box(-151, CEIL - 0.045, z, 0.36, 0.04, 0.36, "#fff6e4", "tube");
  }
  // ---- 吊り案内と、通りの名前 ----
  const board = (rows, wide) => panel(1024, Math.round((1024 * 0.42) / wide), (g, w, h) => { g.fillStyle = "#f7f6f1"; g.fillRect(0, 0, w, h); const each = w / rows.length; rows.forEach(([mark, text, latin], i) => { g.fillStyle = "#1d6b45"; g.fillRect(i * each + 8, 8, h * 0.7, h - 16); write(g, mark, i * each + 8 + h * 0.35, h / 2 + 3, `bold ${h * 0.5}px ${GOTHIC}`, "#fff", "center", h * 0.62); write(g, text, i * each + h * 0.85, h * 0.36, `bold ${h * 0.4}px ${GOTHIC}`, "#22282a", "left", each - h); write(g, latin, i * each + h * 0.85, h * 0.76, `${h * 0.23}px Arial, sans-serif`, "#22282a", "left", each - h); }); });
  const over = (m, z, wide, front, back, along) => { own.box(m, CEIL - 0.52, z, along === "z" ? wide : 0.1, 0.46, along === "z" ? 0.1 : wide, "#5d6163"); const n = along === "z" ? [0, 1] : [1, 0]; put(board(front, wide), wide - 0.04, 0.42, m + n[0] * 0.056, HEAD - 0.29, z + n[1] * 0.056, n); put(board(back, wide), wide - 0.04, 0.42, m - n[0] * 0.056, HEAD - 0.29, z - n[1] * 0.056, n.map((v) => -v)); };
  const toStation = ["↑", "JR川崎駅", "JR Kawasaki Sta."], toKeikyu = ["↑", "京急川崎駅", "Keikyu Kawasaki Sta."], toHall = ["↑", "市役所・市役所ロード", "City Hall"], toSouth = ["↑", "南広場・新川ロード", "South Plaza"];
  for (const m of [-222, -203.5, -187.5, -155.5]) { over(m, 26, 4.6, [toStation, toSouth], [toKeikyu, toHall], "z"); over(m, -28, 4.6, [toStation, toHall], [toSouth], "z"); }
  over(-153, -5.5, 5, [["↑", "サンライト広場", "Sunlight Plaza"]], [["↑", "JR川崎駅 中央東口", "JR Kawasaki Sta. Central East Exit"]], "x");
  const street = (text, tint) => panel(1024, 128, (g) => { g.fillStyle = "#fffdf4"; g.fillRect(0, 0, 1024, 128); write(g, text, 512, 68, "bold 84px 'Century Gothic', Futura, Arial, sans-serif", tint, "center", 960); }, { color: new THREE.Color().setScalar(1) });
  for (const [text, tint, m, z, n] of [["LIFEGRAND", "#2c4a78", -171.7, 12.24, [0, -1]], ["DELICHIKA", "#8a3a24", -171.7, -13.74, [0, 1]], ["GOURMESSE", "#8a2a1c", -212.7, 15.26, [0, 1]]]) put(street(text, tint), 4.8, 0.6, m, 2.62, z, n);
  pour();
  for (let i = 0; i < 74; i++) { const lane = [-222, -203.4, -187.5, -155.6][i % 4] + (rough(i) - 0.5) * 3.6, z = -104 + rough(i * 5 + 2) * 196; stand(lane, z, rough(i * 3) > 0.5 ? 0 : Math.PI); }
  for (let i = 0; i < 18; i++) stand(-182 + rough(i + 90) * 22, i % 2 ? -8 - rough(i) * 4 : 5 + rough(i) * 5, rough(i * 7) * 6.2);
  for (let i = 0; i < 16; i++) stand(-226 + rough(i + 300) * 96, -110.5 - rough(i + 200) * 4, i % 2 ? Math.PI / 2 : -Math.PI / 2);
  yield;
  town.deep = false;
}
