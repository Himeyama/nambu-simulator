// 店の中。壁に埋め込んだ店 (shops.js) の、ガラスの奥に見える部屋を、店の種類ごとに立体で作る。
// 座標は、x = 壁に沿った横（中央の店の扉は x = -0.6）、y = 床からの高さ、z = 0 がガラスのすぐ内側で、奥が負。
// 部屋はどれも幅 11 m で作り、間口の狭い店では、狭い穴から同じ部屋を覗く。
// 明るさは、天井の灯りと照り返しを scripts/bake_rooms.py が頂点ごとに焼き、data/rooms/*.bin に入れる。形か、絵の升の並びを変えたら焼き直す。
import * as THREE from "three";
import { PHOTO, PHOTOS, SKIN } from "./photos.js?v=90";

const VERSION = 2; // data/rooms/*.bin を変えたら上げる
const W = 5.5, H = 2.54; // 部屋の幅の半分と、天井の高さ
const SHEET = [4096, 2048];
const GOTHIC = '"Yu Gothic", "Hiragino Kaku Gothic ProN", "Noto Sans JP", sans-serif';
const noise = (i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const pick = (list, i) => list[Math.floor(noise(i) * list.length)];

// ---------- 絵 ----------
const CELLS = {}; // 名前ごとの [x, y, 横, 縦]
const DRAW = []; // 名前と、描く関数
{
  let x = 4, y = 4, row = 0;
  /** 絵の升を、左上から順に取る。 */
  const add = (name, w, h, draw) => {
    if (x + w + 4 > SHEET[0]) { x = 4; y += row + 8; row = 0; }
    CELLS[name] = [x, y, w, h]; DRAW.push([name, draw]); x += w + 8; row = Math.max(row, h);
  };
  const shine = (p, w, h, a = 0.5) => { const s = p.g.createLinearGradient(0, 0, w, 0); for (const [t, c] of [[0, "rgba(0,0,0,.34)"], [0.16, "rgba(0,0,0,.06)"], [0.27, `rgba(255,255,255,${a})`], [0.36, "rgba(255,255,255,.04)"], [0.72, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,.4)"]]) s.addColorStop(t, c); p.rect(s, 0, 0, w, h); };
  /** 袋の、しわと照り。 */
  const crease = (p, w, h, seed) => { for (let i = 0; i < 16; i++) { const a = noise(seed + i) * w, b = noise(seed + i + 40) * h, l = 14 + noise(seed + i + 80) * 40; p.line(i % 2 ? "rgba(255,255,255,.32)" : "rgba(0,0,0,.18)", 1 + noise(seed + i + 9) * 3, [[a, b], [a + (noise(seed + i + 3) - 0.5) * 26, b + l]]); } shine(p, w, h, 0.3); };
  /** 食べ物の写真のような、不ぞろいな粒や切れ端の集まり。 */
  const heap = (p, x0, y0, rx, ry, tints, n, size, seed, flat = 0.55) => { for (let i = 0; i < n; i++) { const a = noise(seed + i) * 6.28, r = Math.sqrt(noise(seed + i + 200)), s = size * (0.6 + noise(seed + i + 400) * 0.8), u = x0 + Math.cos(a) * r * rx, v = y0 + Math.sin(a) * r * ry; p.oval("rgba(20,8,2,.35)", u + 1, v + 2, s, s * flat, a); p.oval(pick(tints, seed + i + 600), u, v, s, s * flat, a); p.oval("rgba(255,246,220,.25)", u - s * 0.2, v - s * flat * 0.35, s * 0.5, s * flat * 0.25, a); } };

  // 飲み物 [地, ラベル, 字, 名, ふた]
  [["#5d8a2a", "#dcebc0", "#2d5a1c", "緑茶", "#f2f2ee"], ["#8a4a12", "#f6e3b4", "#7a2d10", "麦茶", "#e8e2d2"], ["#d9e8f0", "#2f82c8", "#ffffff", "天然水", "#f7f7f7"], ["#3a1408", "#b81820", "#ffffff", "コーラ", "#b81820"], ["#e9eef0", "#f2d23c", "#2d6a3a", "レモン", "#f2d23c"], ["#c8781c", "#7a3a18", "#ffe9b8", "紅茶", "#c9a13a"], ["#6b3b1c", "#1c1816", "#e8c878", "珈琲", "#1c1816"], ["#f08a1e", "#f7f3e4", "#d8501c", "オレンジ", "#f08a1e"], ["#e6e9ea", "#1f58a8", "#ffffff", "スポーツ", "#1f58a8"], ["#a86a28", "#e8d9b0", "#59301a", "烏龍茶", "#59301a"], ["#e9d4da", "#c93a62", "#ffffff", "もも", "#ffffff"], ["#efe9dc", "#3a8a5a", "#ffffff", "乳酸菌", "#3a8a5a"]].forEach(([liquid, label, ink, name, cap], i) => add(`bottle${i}`, 120, 260, (p, w, h) => {
    p.rect(liquid, 0, 0, w, h); p.rect(cap, 0, 0, w, 26); for (let k = 0; k < 24; k++) p.rect("rgba(0,0,0,.16)", k * 5, 2, 2, 22);
    p.rect(label, 0, 92, w, 104); p.rect(ink, 0, 98, w, 4); p.rect(ink, 0, 186, w, 4); p.down(name, w / 2, 144, Math.min(34, 84 / name.length), ink); p.rect("rgba(255,255,255,.65)", 10, 112, 14, 62); p.text("500ml", 98, 178, 11, ink);
    for (let k = 0; k < 5; k++) p.rect("rgba(0,0,0,.12)", 0, 206 + k * 10, w, 3); shine(p, w, h, 0.55);
  }));
  [["#c9ced1", "#b4141c", "生"], ["#e8c24a", "#7a1c14", "麦"], ["#1d2c4c", "#e4e7ea", "黒"], ["#dfe5e6", "#1f7a48", "檸檬"], ["#5a2412", "#e0b45a", "微糖"], ["#1a1a1c", "#d8dadb", "無糖"]].forEach(([base, ink, name], i) => add(`can${i}`, 96, 170, (p, w, h) => { p.rect(base, 0, 0, w, h); p.oval(ink, w / 2, 72, 32, 40); p.down(name, w / 2, 72, 28, base); p.rect(ink, 0, 128, w, 8); p.text("350ml", w / 2, 148, 11, ink); p.rect("#aeb3b5", 0, 0, w, 9); p.rect("#9ba0a2", 0, h - 7, w, 7); shine(p, w, h, 0.6); }));
  // 菓子・箱・袋
  const SNACKS = [["#d8301f", "#ffe15a", "ポテト", "うすしお"], ["#2f8a3c", "#fff3c0", "ポテト", "のり塩"], ["#e88a1c", "#5a1c10", "コーン", "チーズ"], ["#5a2c18", "#f3d9a0", "チョコ", "ミルク"], ["#b8203c", "#ffffff", "いちご", "チョコ"], ["#f0d9a8", "#7a3b1a", "ビスケ", "バター"], ["#22508f", "#ffffff", "クッキー", "バニラ"], ["#f3ede0", "#b03a24", "せんべい", "しょうゆ"], ["#7a4a9a", "#ffe9ff", "グミ", "ぶどう"], ["#f2c62e", "#9a2a14", "カレー", "スナック"], ["#17181a", "#d9b45c", "カカオ", "72%"], ["#3aa0a8", "#ffffff", "ミント", "タブレット"]];
  SNACKS.forEach(([base, ink, name, more], i) => add(`pack${i}`, 130, 170, (p, w, h) => {
    const s = p.g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, base); s.addColorStop(1, `color-mix(in srgb, ${base} 72%, #000)`); p.rect(s, 0, 0, w, h);
    p.oval("rgba(255,255,255,.18)", w / 2, 116, 62, 46); heap(p, w / 2, 120, 38, 22, i % 3 === 0 ? ["#f0c050", "#e0a83a", "#f7d880"] : i % 3 === 1 ? ["#8a4a20", "#6b3414", "#b06a30"] : ["#e8c890", "#cf9a4c", "#f3dcae"], 16, 13, i * 50);
    p.text(name, w / 2, 40, Math.min(32, 116 / name.length), ink); p.text(more, w / 2, 70, 16, ink); p.rect(ink, 12, 82, w - 24, 2); p.rect("#ffffff", 8, h - 22, 34, 14); for (let k = 0; k < 9; k++) p.rect("#111111", 11 + k * 3.2, h - 20, 1.6, 10); crease(p, w, h, i * 17);
  }));
  [["#f4f1e6", "#c8201c", "しょうゆ"], ["#c8281c", "#ffe9a8", "担々麺"], ["#2c5aa0", "#ffffff", "シーフード"], ["#e9b52c", "#6a2412", "カレー"], ["#1f1d1c", "#e8c26a", "とんこつ"], ["#3c8a4a", "#fff6d0", "きつね"]].forEach(([base, ink, name], i) => add(`cup${i}`, 170, 130, (p, w, h) => { p.rect(base, 0, 0, w, h); p.rect(ink, 0, 14, w, 6); p.text(name, w / 2, 46, Math.min(30, 150 / name.length), ink); p.oval("#5a2412", w / 2, 98, 48, 22); p.oval("#d9862c", w / 2, 97, 43, 18); heap(p, w / 2, 97, 34, 11, ["#f3d488", "#e8b850", "#7da84a", "#c84a30"], 22, 7, i * 71); shine(p, w, h, 0.45); }));
  // おにぎり・サンド・弁当・惣菜。弁当は上から見た絵
  [["鮭", "#e8602c"], ["梅", "#c01c3c"], ["昆布", "#3a6a34"], ["ツナ", "#2f78b8"]].forEach(([name, tint], i) => add(`rice${i}`, 110, 110, (p, w, h) => { p.rect("#e9ebea", 0, 0, w, h); p.shape("#181a16", [[w / 2, 8], [w - 6, h - 8], [6, h - 8]]); p.shape("#f6f5ef", [[w / 2, 8], [w / 2 + 19, 40], [w / 2 - 19, 40]]); p.rect(tint, 24, 54, w - 48, 30); p.text(name, w / 2, 70, 24, "#ffffff"); crease(p, w, h, i * 23 + 5); }));
  for (let i = 0; i < 3; i++) add(`sand${i}`, 130, 110, (p, w, h) => { p.rect("#dfe3e0", 0, 0, w, h); p.shape("#f3e6c4", [[6, h - 8], [w - 6, h - 8], [w - 6, 14]]); for (let k = 0; k < 4; k++) p.line([["#f7d24a", "#fdf3d8", "#f7d24a", "#fff"], ["#d9584a", "#7cae45", "#fff6e0", "#d9584a"], ["#7cae45", "#f2b8a8", "#fbe9b0", "#8a5a30"]][i][k], 11, [[24 + k * 6, h - 14 - k * 3], [w - 10, 30 + k * 13]]); p.rect("#fdfdfb", 12, 10, 62, 24); p.text(["たまご", "野菜", "ハム"][i], 43, 23, 17, "#33302c"); crease(p, w, h, i * 31 + 2); });
  for (let i = 0; i < 6; i++) add(`bento${i}`, 200, 140, (p, w, h) => {
    p.rect("#141210", 0, 0, w, h); p.rect("#2a2420", 6, 6, w - 12, h - 12); p.rect("#f4f2ea", 12, 12, 92, h - 24); heap(p, 58, h / 2, 42, 52, ["#ffffff", "#f1eee4", "#e6e2d6"], 130, 5, i * 91); p.oval("#a81c30", 58, h / 2, 8, 8);
    heap(p, 148, 44, 34, 24, [["#a8641c", "#c98430", "#8a4a14"], ["#7a3a1c", "#93502c", "#5a2612"], ["#c8792c", "#e0a04a", "#a85a1c"]][i % 3], 26, 14, i * 37); heap(p, 128, 104, 16, 18, ["#5c9a3a", "#7ab850", "#3f7a28"], 20, 8, i * 13); heap(p, 170, 104, 16, 16, ["#f2c43a", "#f7d868", "#e07a2c"], 16, 9, i * 19);
    p.rect("rgba(255,255,255,.14)", 0, 0, w, 24); p.rect("#fbf6e6", 116, 62, 70, 20); p.text(["からあげ", "ハンバーグ", "幕の内"][i % 3], 151, 73, 13, "#a01c1c");
  });
  for (let i = 0; i < 12; i++) add(`mag${i}`, 130, 176, (p, w, h) => {
    const base = ["#e9e2d8", "#d63a34", "#f3f1ec", "#2b4f86", "#f0c0c8", "#1b1c1e", "#e8d44a", "#9ec4cf"][i % 8], ink = ["#c0202c", "#ffffff", "#1b1b1b", "#ffe26a", "#a81c4c", "#f2f0e8", "#1b1b1b", "#ffffff"][i % 8];
    p.rect(base, 0, 0, w, h); const s = p.g.createRadialGradient(w / 2, 90, 10, w / 2, 100, 90); s.addColorStop(0, "rgba(255,255,255,.55)"); s.addColorStop(1, "rgba(0,0,0,.12)"); p.rect(s, 0, 34, w, h - 34);
    if (i % 3) { const skin = pick(["#e2b496", "#d9a684", "#ecc4a8"], i), hair = pick(["#2a1c16", "#4a2c1c", "#1b1614"], i + 9); p.oval(hair, w / 2, 86, 27, 33); p.oval(pick(["#f3f3ef", "#30486a", "#b03a48"], i + 4), w / 2, 172, 48, 44); p.rect(skin, w / 2 - 9, 108, 18, 24); p.oval(skin, w / 2, 90, 19, 25); p.oval(hair, w / 2, 69, 24, 13); p.oval("#3a241c", w / 2 - 8, 88, 3, 2); p.oval("#3a241c", w / 2 + 8, 88, 3, 2); p.oval("#b8574e", w / 2, 102, 6, 2.4); } else heap(p, w / 2, 108, 40, 34, pick([["#c8602c", "#e8b04a", "#6a9a3c"], ["#7ea4b8", "#e9e4d8", "#506a78"]], i), 24, 15, i * 7);
    p.text(["暮らし", "週刊街角", "旅時間", "車と道", "装い", "音楽界", "料理帖", "住まい"][i % 8], w / 2, 21, 28, ink); for (let k = 0; k < 5; k++) p.rect(ink, k % 2 ? 8 : w - 38, 48 + k * 24, 28 - noise(i + k) * 10, 5); p.rect("#ffffff", 6, h - 20, 26, 14);
  });
  for (let i = 0; i < 4; i++) add(`wine${i}`, 90, 260, (p, w, h) => { p.rect(["#1c2418", "#3a1018", "#5a6a2c", "#20141a"][i], 0, 0, w, h); p.rect(["#7a1420", "#c8a24a", "#e9e4d4", "#1b1b1b"][i], 0, 0, w, 58); p.rect(["#f2ead6", "#efe6cf", "#fbf8ee", "#e4d6b4"][i], 6, 136, w - 12, 86); p.text(["Rouge", "Riserva", "Blanc", "Noir"][i], w / 2, 160, 17, "#3a2018"); p.rect("#b0903c", 16, 174, w - 32, 2); p.oval("#8a7440", w / 2, 196, 13, 13); shine(p, w, h, 0.4); });
  // 壁一面の物
  add("tobacco", 512, 300, (p, w, h) => { p.rect("#3a3e40", 0, 0, w, h); for (let r = 0; r < 6; r++) for (let c = 0; c < 20; c++) { const x = c * 25.6 + 2, y = r * 50 + 4; p.rect(pick(["#f3f3f0", "#1d3a78", "#b01c24", "#17181a", "#c9a44a", "#2e7a5a", "#dfe3e6"], r * 23 + c), x, y, 21, 36); p.rect("rgba(255,255,255,.75)", x + 3, y + 19, 15, 9); p.rect(pick(["#b01c24", "#17181a", "#2f6fb0"], r + c * 7), x + 4, y + 6, 13, 6); p.rect("#f4f1e2", x, y + 38, 21, 7); p.text(String(r * 20 + c + 1), x + 10, y + 42, 7, "#222222"); } });
  add("fryer", 400, 170, (p, w, h) => { p.rect("#fff0c8", 0, 0, w, h); for (let r = 0; r < 2; r++) { const y = r * 84; p.rect("#d9d5c8", 0, y + 66, w, 10); for (let i = 0; i < 5; i++) heap(p, 40 + i * 80, y + 46, 30, 15, [["#c8781c", "#a85c14", "#e09a3a"], ["#8a4a18", "#a8602a", "#6b3410"], ["#dba24a", "#c9862c", "#f0c070"]][(i + r) % 3], 16, 13, r * 90 + i * 31); for (let i = 0; i < 5; i++) { p.rect("#ffffff", 12 + i * 80, y + 68, 56, 14); p.text(["からあげ", "コロッケ", "チキン", "串かつ", "ポテト"][i], 40 + i * 80, y + 75, 10, "#b01c1c"); } } });
  add("sweets", 400, 170, (p, w, h) => { p.rect("#f2f2ee", 0, 0, w, h); for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) { const x = i * 66 + 36, y = r * 84 + 40; p.oval("rgba(0,0,0,.2)", x, y + 22, 28, 8); p.rect(pick(["#f7e6c0", "#6a3418", "#f6f0e4", "#e8a8b4", "#8aa85a"], r * 9 + i), x - 24, y - 12, 48, 32); p.oval("#fffaf0", x, y - 12, 24, 9); p.oval(pick(["#c81c30", "#6a3418", "#8aa85a"], i + r * 3), x, y - 17, 7, 6); p.rect("#ffffff", x - 22, y + 28, 44, 11); p.text("¥" + (180 + i * 30), x, y + 34, 9, "#222222"); } });
  // 表面
  const grain = (p, w, h, n, a, seed = 0) => { for (let i = 0; i < n; i++) { const v = noise(seed + i) > 0.5 ? 255 : 0; p.rect(`rgba(${v},${v},${v},${a * noise(seed + i + 7)})`, noise(seed + i * 3) * w, noise(seed + i * 5 + 1) * h, 1 + noise(i) * 3, 1 + noise(i + 5) * 2); } };
  add("floor", 256, 256, (p, w, h) => { p.rect("#dedcd4", 0, 0, w, h); for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) p.rect(`rgba(${x ^ y ? "255,255,255,.12" : "120,116,104,.08"})`, x * 128, y * 128, 128, 128); grain(p, w, h, 1700, 0.13); for (const k of [0, 127]) { p.rect("rgba(90,86,78,.55)", k, 0, 1.6, h); p.rect("rgba(90,86,78,.55)", 0, k, w, 1.6); } });
  const planks = (p, w, h, base, rows) => { p.rect(base, 0, 0, w, h); for (let r = 0; r < rows; r++) { const y = (r * h) / rows, l = h / rows; p.rect(`rgba(${noise(r) > 0.5 ? "255,236,200" : "40,18,6"},${0.05 + noise(r + 3) * 0.12})`, 0, y, w, l); for (let i = 0; i < 34; i++) { const v = y + noise(r * 40 + i) * l; p.line(`rgba(50,24,8,${0.06 + noise(i + r) * 0.16})`, 0.6 + noise(i) * 1.5, [[0, v], [w * 0.33, v + noise(i + r * 7) * 4 - 2], [w * 0.66, v + noise(i + r * 9) * 4 - 2], [w, v]]); } p.rect("rgba(24,10,2,.6)", 0, y, w, 1.6); p.rect("rgba(24,10,2,.6)", noise(r + 11) * w, y, 1.6, l); } };
  add("planks", 256, 256, (p, w, h) => planks(p, w, h, "#a8743f", 4)); add("walnut", 256, 256, (p, w, h) => planks(p, w, h, "#5e3a22", 3)); add("pale", 256, 256, (p, w, h) => planks(p, w, h, "#d8b888", 3));
  add("carpet", 256, 256, (p, w, h) => { p.rect("#6a4a40", 0, 0, w, h); grain(p, w, h, 6000, 0.3, 50); for (let i = 0; i < 4; i++) p.rect("rgba(210,150,90,.18)", i * 64 + 20, 0, 12, h); });
  add("ceiling", 256, 256, (p, w, h) => { p.rect("#f1f0ea", 0, 0, w, h); for (let i = 0; i < 700; i++) p.rect("rgba(90,88,80,.3)", noise(i) * w, noise(i + 900) * h, 2, 1 + noise(i + 5) * 5); for (const k of [0, 127]) p.rect("rgba(110,108,100,.5)", 0, k, w, 1.4); p.rect("rgba(110,108,100,.5)", 0, 0, 1.4, h); });
  add("steel", 256, 256, (p, w, h) => { const s = p.g.createLinearGradient(0, 0, 0, h); for (const [t, c] of [[0, "#c9cdce"], [0.3, "#e4e6e6"], [0.55, "#a9afb1"], [1, "#d2d5d5"]]) s.addColorStop(t, c); p.rect(s, 0, 0, w, h); for (let i = 0; i < 220; i++) p.rect(`rgba(${i % 2 ? "255,255,255" : "40,44,46"},.08)`, 0, noise(i) * h, w, 1); });
  add("wall", 256, 256, (p, w, h) => { p.rect("#ffffff", 0, 0, w, h); for (let r = 0; r < 8; r++) for (let i = -1; i < 5; i++) { const v = 224 + Math.floor(noise(r * 9 + i) * 26); p.rect(`rgb(${v},${v},${v})`, i * 64 + (r % 2) * 32 + 1, r * 32 + 1, 62, 30); p.rect("rgba(255,255,255,.7)", i * 64 + (r % 2) * 32 + 3, r * 32 + 3, 58, 3); } });
  add("plain", 32, 32, (p, w, h) => p.rect("#ffffff", 0, 0, w, h));
  add("grille", 128, 128, (p, w, h) => { p.rect("#e9eae6", 0, 0, w, h); p.rect("#f7f7f3", 26, 26, 76, 76); for (let i = 0; i < 9; i++) p.rect("rgba(60,64,64,.5)", 30, 30 + i * 8, 68, 3); for (const [x, y, a, c] of [[14, 6, 100, 9], [14, 113, 100, 9], [6, 14, 9, 100], [113, 14, 9, 100]]) p.rect("#565b5c", x, y, a, c); });
  add("price", 256, 16, (p, w, h) => { p.rect("#f4f3ec", 0, 0, w, h); for (let i = 0; i < 8; i++) { p.rect(i % 3 ? "#ffffff" : "#f7e04a", i * 32 + 2, 1, 27, 14); p.text(String(98 + Math.floor(noise(i) * 30) * 10), i * 32 + 18, 9, 10, i % 3 ? "#1b1b1b" : "#c01c1c"); } });
  // 看板と献立
  const dish = (p, x, y, r, i) => { p.oval("rgba(0,0,0,.45)", x + 3, y + 7, r * 1.04, r * 0.66); p.oval(["#24344e", "#7a1c18", "#f4f1e8"][i % 3], x, y, r, r * 0.66); p.oval("#f1ece0", x, y - r * 0.04, r * 0.88, r * 0.55); heap(p, x, y - r * 0.05, r * 0.7, r * 0.4, [["#8a4a24", "#a8653a", "#6b3216", "#c89060"], ["#8f4a12", "#a85c18", "#7a3a0c"], ["#7a3a1c", "#93502c", "#c8a040"]][i % 3], 70, r * 0.17, i * 83, 0.4); if (i % 2) p.oval("#f7b52c", x, y - r * 0.08, r * 0.17, r * 0.13); heap(p, x + r * 0.36, y + r * 0.12, r * 0.2, r * 0.1, i % 2 ? ["#5c9a3a", "#88b860"] : ["#d8384a", "#f0707c"], 14, r * 0.07, i * 41); };
  add("gyudon", 640, 170, (p, w, h) => { p.rect("#1d1816", 0, 0, w, h); for (let i = 0; i < 6; i++) { const x = i * 106 + 5; p.rect(i % 2 ? "#3a1410" : "#4a2a14", x, 6, 100, h - 12); dish(p, x + 50, 70, 40, i * 3); p.text(["牛丼 並盛", "ねぎ玉", "チーズ", "カレー", "定食", "豚丼"][i], x + 50, 122, 17, "#ffffff"); p.text(`${430 + i * 70}円`, x + 50, 146, 20, "#ffd83a"); } });
  add("burger", 640, 220, (p, w, h) => { p.rect("#f7f5ef", 0, 0, w, h); for (let i = 0; i < 8; i++) { const x = (i % 4) * 160 + 6, y = i > 3 ? 112 : 4, c = x + 50, m = y + 54; p.rect("#ffffff", x, y, 148, 100); p.oval("rgba(0,0,0,.2)", c, m + 32, 42, 8); p.oval("#b8702a", c, m + 20, 38, 12); p.oval("#5a2a14", c, m + 11, 40, 10); p.shape("#f7b82a", [[c - 38, m + 4], [c + 38, m + 4], [c + 26, m + 16], [c - 12, m + 14]]); heap(p, c, m + 3, 36, 4, ["#6aa83a", "#8ac850"], 16, 7, i * 5); p.oval("#c9813a", c, m - 10, 38, 21); p.oval("#e0a05a", c - 7, m - 18, 22, 9); for (let k = 0; k < 14; k++) p.oval("#f7e6c0", c - 26 + noise(i * 20 + k) * 52, m - 24 + noise(i * 30 + k) * 16, 2, 1.3); p.text(["バーガー", "ダブル", "チーズ", "フィッシュ", "チキン", "月見", "ベーコン", "セット"][i], x + 116, y + 30, 13, "#33241c", 58); p.text(`¥${190 + i * 60}`, x + 118, y + 62, 19, "#c81c20"); } });
  add("family", 400, 220, (p, w, h) => { p.rect("#fdf6e6", 0, 0, w, h); p.rect("#c8201c", 0, 0, w, 36); p.text("季節のおすすめ", w / 2, 19, 24, "#ffffff"); for (let i = 0; i < 4; i++) { dish(p, 54 + i * 98, 100, 42, i + 1); p.text(["ハンバーグ", "オムライス", "パスタ", "ドリア"][i], 54 + i * 98, 152, 15, "#40241a"); p.text(`${649 + i * 100}円`, 54 + i * 98, 180, 18, "#c8201c"); } });
  const board = (name, base, ink, w = 320, h = 60) => add(`sign:${name}`, w, h, (p) => { p.rect(base, 0, 0, w, h); p.text(name, w / 2, h / 2 + 2, Math.min(h * 0.62, (w * 0.9) / name.length), ink); });
  for (const [n, b, i] of [["お弁当・おにぎり", "#f4f3ee", "#2a5a3a"], ["ドリンク", "#f4f3ee", "#1f5a9a"], ["お菓子", "#f4f3ee", "#b04a1c"], ["日用品", "#f4f3ee", "#444444"], ["レジ", "#2a5a3a", "#ffffff"], ["お渡し口", "#1f3f36", "#ffffff"], ["ワイン", "#4a1822", "#f0e0c0"], ["チーズ", "#e8d9b0", "#4a2c14"], ["輸入菓子", "#e8d9b0", "#4a2c14"], ["郵便窓口", "#c8102e", "#ffffff"], ["貯金窓口", "#1f7a4a", "#ffffff"], ["保険窓口", "#1f5a9a", "#ffffff"], ["ドリンクバー", "#7a1c18", "#fff0d0"], ["ご注文", "#c8161d", "#ffffff"], ["お受け取り", "#f2b81c", "#33241c"]]) board(n, b, i);
  add("number", 120, 90, (p, w, h) => { p.rect("#101416", 0, 0, w, h); p.text("127", w / 2, h / 2 + 3, 56, "#ff7a2c"); });
  add("till", 160, 110, (p, w, h) => { p.rect("#eef3f6", 0, 0, w, h); p.rect("#1f5a9a", 0, 0, w, 20); p.text("いらっしゃいませ", w / 2, 11, 13, "#ffffff"); for (let i = 0; i < 4; i++) { p.rect("#d0dbe2", 8, 28 + i * 13, 88, 9); p.rect(["#e8602c", "#2f9a5a", "#f2b81c", "#2f78b8"][i], 104, 28 + i * 19, 48, 15); } p.text("¥648", 50, 94, 20, "#c01c1c"); });
  add("kiosk", 160, 280, (p, w, h) => { p.rect("#fbfaf6", 0, 0, w, h); p.rect("#c8161d", 0, 0, w, 36); p.text("ここで注文", w / 2, 20, 22, "#ffffff"); for (let i = 0; i < 6; i++) { const x = (i % 2) * 76 + 6, y = 44 + Math.floor(i / 2) * 66; p.rect("#efe9dc", x, y, 72, 60); heap(p, x + 36, y + 28, 20, 11, ["#c9813a", "#5a2a14", "#f7b82a", "#6aa83a"], 18, 8, i * 44); p.rect("#33241c", x + 14, y + 47, 44, 6); } p.rect("#f2b81c", 20, 248, 120, 24); });
  for (const [i, [a, b, t]] of [["#e8f0e2", "#2f7a48", "新発売"], ["#fbe6d0", "#c84a1c", "期間限定"], ["#dce8f4", "#1f5a9a", "お知らせ"], ["#fdf0f2", "#c0203c", "キャンペーン"]].entries()) add(`poster${i}`, 150, 212, (p, w, h) => { p.rect(a, 0, 0, w, h); p.rect(b, 0, 0, w, 40); p.text(t, w / 2, 22, Math.min(30, 140 / t.length), "#ffffff"); if (i === 2) for (let k = 0; k < 11; k++) p.rect("#7f8a90", 14, 54 + k * 13, 90 + noise(k) * 30, 5); else { p.oval("rgba(255,255,255,.6)", w / 2, 108, 62, 50); heap(p, w / 2, 110, 44, 30, [["#7ab850", "#e8f0c0", "#3f7a28"], ["#c8602c", "#e8b04a", "#8a3c18"], [], ["#f0a0b0", "#ffffff", "#c84a60"]][i], 34, 15, i * 66); p.text("税込 298円", w / 2, 180, 20, b); } });
  add("forms", 200, 130, (p, w, h) => { p.rect("#d9dcda", 0, 0, w, h); for (let i = 0; i < 12; i++) { const x = (i % 6) * 33 + 3, y = i > 5 ? 67 : 4; p.rect(pick(["#ffffff", "#e4f0e6", "#fbe9ea", "#e6eef8"], i), x, y, 28, 56); p.rect(pick(["#c8102e", "#1f7a4a", "#1f5a9a"], i + 4), x + 3, y + 4, 22, 9); for (let k = 0; k < 5; k++) p.rect("#9aa2a5", x + 4, y + 18 + k * 7, 18, 2); } });
  add("coffee", 640, 196, (p, w, h) => { p.rect("#1f1e1c", 0, 0, w, h); ["コーヒー", "エスプレッソ", "ティー", "フード"].forEach((n, i) => { const x = i * 160 + 12; p.text(n, x + 66, 24, 23, "#f2e8d4"); p.rect("#b9905c", x, 42, 132, 2); for (let r = 0; r < 6; r++) { p.rect("rgba(242,232,212,.78)", x, 56 + r * 22, 62 + noise(i * 7 + r) * 34, 6); p.rect("rgba(242,232,212,.55)", x + 106, 56 + r * 22, 26, 6); } }); });
  for (const [i, [a, b]] of [["#5a2f1c", "#e9d6b0"], ["#2f5a48", "#efe6d0"], ["#c9a06a", "#3a2416"]].entries()) add(`beans${i}`, 110, 170, (p, w, h) => { p.rect(a, 0, 0, w, h); p.rect(b, 0, 58, w, 62); p.oval(a, w / 2, 88, 15, 21); p.line(b, 3, [[w / 2 + 5, 68], [w / 2 - 4, 88], [w / 2 + 5, 108]]); p.rect("rgba(0,0,0,.25)", 0, 0, w, 14); crease(p, w, h, 300 + i * 20); });
  // 青果・精肉・野菜の売り場、郵便の振込の機械
  for (const [i, tints] of [["#d8301f", "#e8503a", "#b81c18"], ["#f0a020", "#f7bc3c", "#e08a14"], ["#5c9a3a", "#7ab850", "#3f7a28"], ["#f2d84a", "#f7e67c", "#d9b828"], ["#e8762c", "#f09448", "#c85a18"], ["#6a3a7a", "#8a5a9a", "#4a2458"]].entries()) add(`crate${i}`, 170, 120, (p, w, h) => { p.rect("#3a5a34", 0, 0, w, h); for (let r = 0; r < 5; r++) for (let c = 0; c < 7; c++) { const x = 12 + c * 24 + (r % 2) * 10, y = 14 + r * 23, k = noise(i * 90 + r * 7 + c); p.oval("rgba(20,10,4,.5)", x + 2, y + 4, 13, 12); p.oval(pick(tints, i * 50 + r * 9 + c), x, y, 12 + k * 2, 11 + k * 2); p.oval("rgba(255,255,255,.5)", x - 4, y - 4, 3.4, 2.6); } });
  for (let i = 0; i < 4; i++) add(`tray${i}`, 150, 100, (p, w, h) => { p.rect("#f4f4f1", 0, 0, w, h); p.rect("#dfe2e0", 6, 6, w - 12, h - 12); heap(p, w / 2, 48, 54, 28, [["#c8383a", "#e8a0a0", "#a82428"], ["#f0a080", "#f7c4ac", "#e08464"], ["#e9b8a8", "#f4d8cc", "#d99a8a"], ["#c8d8e0", "#8aa4b4", "#eef4f6"]][i], 40, 15, i * 77); p.rect("#ffffff", w - 58, h - 40, 50, 32); p.rect(["#c8102e", "#e8762c", "#c84a60", "#1f5a9a"][i], w - 58, h - 40, 50, 10); p.text(String(198 + i * 100), w - 33, h - 18, 16, "#c8102e"); shine(p, w, h, 0.25); });
  add("atm", 200, 260, (p, w, h) => { p.rect("#e6ebe8", 0, 0, w, h); p.rect("#1f8a4c", 0, 0, w, 34); p.text("ゆうちょ ATM", w / 2, 18, 22, "#ffffff"); p.rect("#26302c", 18, 46, 110, 88); p.rect("#cfe8dc", 22, 50, 102, 80); for (let i = 0; i < 6; i++) { p.rect(i === 5 ? "#e8762c" : "#1f8a4c", 27 + (i % 2) * 49, 66 + Math.floor(i / 2) * 21, 44, 17); p.text(["引出し", "預入れ", "通帳", "残高", "送金", "やめる"][i], 49 + (i % 2) * 49, 75 + Math.floor(i / 2) * 21, 11, "#ffffff"); } p.rect("#33393a", 142, 50, 42, 12); p.rect("#2f9a5a", 142, 66, 42, 5); p.rect("#33393a", 142, 84, 42, 14); p.rect("#e8a02c", 142, 102, 42, 5); p.rect("#4a5152", 18, 150, 110, 40); p.rect("#1c2022", 26, 164, 94, 10); p.rect("#b9c0be", 142, 120, 42, 70); for (let i = 0; i < 12; i++) p.rect("#ffffff", 146 + (i % 3) * 12, 126 + Math.floor(i / 3) * 15, 9, 11); });
  for (const [n, b, i] of [["野菜・くだもの", "#2f8a4a", "#ffffff"], ["お肉・お魚", "#b8262c", "#ffffff"], ["冷凍食品", "#1f5a9a", "#ffffff"], ["パン", "#c8842c", "#ffffff"], ["お惣菜", "#d8601c", "#ffffff"], ["セルフレジ", "#b8262c", "#ffffff"], ["ゆうゆう窓口", "#e8762c", "#ffffff"]]) board(n, b, i);
  for (const [i, t] of [["#e4d6bc", "#6b4326", "#2f5a48"], ["#d9e0d4", "#2f5a48", "#b9783a"], ["#efe6d6", "#b9604a", "#3a2a20"]].entries()) add(`art${i}`, 260, 190, (p, w, h) => { p.rect(t[0], 0, 0, w, h); for (let n = 0; n < 26; n++) { const x = noise(n + i * 50) * w, y = noise(n * 3 + i * 50 + 9) * h, r = 10 + noise(n + 77) * 24; p.oval(n % 3 ? t[1] : t[2], x, y, r, r * 0.62); p.line(t[0], 2, [[x - r * 0.7, y + 3], [x, y - 3], [x + r * 0.7, y + 3]]); } p.rect("rgba(255,255,255,.12)", 0, 0, w, h); });
}
/** 絵を描く道具。 */
class Pen {
  constructor(g) { this.g = g; }
  rect(tint, x, y, w, h) { this.g.fillStyle = tint; this.g.fillRect(x, y, w, h); }
  oval(tint, x, y, rx, ry, turn = 0) { const { g } = this; g.fillStyle = tint; g.beginPath(); g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), turn, 0, 7); g.fill(); }
  shape(tint, points) { const { g } = this; g.fillStyle = tint; g.beginPath(); points.forEach((p, i) => g[i ? "lineTo" : "moveTo"](...p)); g.fill(); }
  line(tint, wide, points) { const { g } = this; Object.assign(g, { strokeStyle: tint, lineWidth: wide }); g.beginPath(); points.forEach((p, i) => g[i ? "lineTo" : "moveTo"](...p)); g.stroke(); }
  text(words, x, y, size, ink, width) { const { g } = this; Object.assign(g, { fillStyle: ink, font: `bold ${size}px ${GOTHIC}`, textAlign: "center", textBaseline: "middle" }); g.fillText(words, x, y, width); }
  down(words, x, y, size, ink) { const list = [...words]; list.forEach((c, i) => this.text(c === "ー" ? "｜" : c, x, y + (i - (list.length - 1) / 2) * size, size * 0.94, ink)); }
}
let canvas = null;
function paint() {
  if (canvas) return canvas;
  canvas = Object.assign(document.createElement("canvas"), { width: SHEET[0], height: SHEET[1] });
  const g = canvas.getContext("2d");
  g.fillStyle = "#808080"; g.fillRect(0, 0, ...SHEET);
  for (const [name, draw] of DRAW) {
    const [x, y, w, h] = CELLS[name];
    g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); draw(new Pen(g), w, h); g.restore();
    for (const [sx, sy, sw, sh, dx, dy, dw, dh] of [[x, y, 1, h, x - 3, y, 3, h], [x + w - 1, y, 1, h, x + w, y, 3, h], [x, y, w, 1, x, y - 3, w, 3], [x, y + h - 1, w, 1, x, y + h, w, 3]]) g.drawImage(canvas, sx, sy, sw, sh, dx, dy, dw, dh); // 縁を伸ばして、となりの色がにじまないようにする
  }
  return canvas;
}

// ---------- 形 ----------
const tone = new THREE.Color();
class Kit {
  constructor() { Object.assign(this, { position: [], uv: [], color: [], glow: [], index: [], x: 0, y: 0, z: 0, cos: 1, sin: 0 }); }
  /** (x, z) に、turn だけ左へ回して置く。make の中では、正面が +z。 */
  at(x, z, turn, make, y = 0) {
    const old = [this.x, this.y, this.z, this.cos, this.sin], c = Math.cos(turn), s = Math.sin(turn);
    [this.x, this.y, this.z, this.cos, this.sin] = [old[0] + x * old[3] + z * old[4], old[1] + y, old[2] - x * old[4] + z * old[3], old[3] * c - old[4] * s, old[4] * c + old[3] * s];
    make(); [this.x, this.y, this.z, this.cos, this.sin] = old;
  }
  /** 点の格子を張る。part は、升の中の使う範囲 [左, 下, 右, 上]。 */
  sheet(at, nu, nv, tint, { cell = "plain", glow = 0, part = [0, 0, 1, 1] } = {}) {
    const first = this.position.length / 3, [cx, cy, cw, ch] = CELLS[cell];
    tone.set(tint);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const [x, y, z] = at(i / nu, j / nv), u = part[0] + ((part[2] - part[0]) * i) / nu, v = part[1] + ((part[3] - part[1]) * j) / nv;
      this.position.push(this.x + x * this.cos + z * this.sin, this.y + y, this.z - x * this.sin + z * this.cos);
      this.uv.push((cx + 0.5 + u * (cw - 1)) / SHEET[0], 1 - (cy + 0.5 + (1 - v) * (ch - 1)) / SHEET[1]);
      this.color.push(tone.r, tone.g, tone.b); this.glow.push(glow);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = first + j * (nu + 1) + i, c = a + nu + 1; this.index.push(a, a + 1, c + 1, a, c + 1, c); }
  }
  /** 4つの角（左下・右下・右上・左上）の面。step は頂点の間隔、tile は絵を繰り返す大きさ (m)。 */
  quad(p, q, r, s, tint, o = {}) {
    const l = Math.hypot(...q.map((v, i) => v - p[i])), h = Math.hypot(...s.map((v, i) => v - p[i])), at = (u, v) => p.map((_, k) => (p[k] + (q[k] - p[k]) * u) * (1 - v) + (s[k] + (r[k] - s[k]) * u) * v), step = o.step ?? 0.5;
    if (!o.tile) return this.sheet(at, Math.max(1, Math.ceil(l / step)), Math.max(1, Math.ceil(h / step)), tint, o);
    const nu = Math.max(1, Math.round(l / o.tile)), nv = Math.max(1, Math.round(h / o.tile)), k = Math.max(1, Math.round(o.tile / step));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) this.sheet((u, v) => at((i + u) / nu, (j + v) / nv), k, k, tint, o);
  }
  box(x0, x1, y0, y1, z0, z1, tint, { faces = "lruf", cells = {}, ...o } = {}) {
    const put = (n, ...p) => { if (faces.includes(n)) this.quad(...p, tint, { ...o, cell: cells[n] ?? o.cell }); };
    put("f", [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]); put("b", [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    put("r", [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]); put("l", [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    put("u", [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]); put("d", [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
  }
  /** 絵の板。表は +z。 */
  card(cell, x, y, z, w, h, glow = 0, step = 9) { this.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], "#ffffff", { cell, glow, step }); }
  /** 回転体。line は [半径, 高さ, 絵の縦の位置] の並び。half なら、手前の半分だけ。 */
  turn(x, y, z, line, tint, { sides = 8, half = false, ...o } = {}) {
    for (let i = 1; i < line.length; i++) { const [p, q] = [line[i - 1], line[i]]; this.sheet((u, v) => { const a = half ? Math.PI * (1 - u) : -u * Math.PI * 2 + Math.PI / 2, r = p[0] + (q[0] - p[0]) * v; return [x + Math.cos(a) * r, y + p[1] + (q[1] - p[1]) * v, z + Math.sin(a) * r]; }, sides, 1, tint, { ...o, part: [0, p[2] ?? 0, half ? 1 : 1, q[2] ?? 1] }); }
  }
  rod(a, b, r, tint) { const [x, y, z] = a, d = b.map((v, i) => v - a[i]); if (Math.abs(d[1]) > 0.01) this.turn(x, y, z, [[r, 0], [r, d[1]]], tint, { sides: 8, cell: "steel" }); else this.box(Math.min(x, b[0]) - (d[0] ? 0 : r), Math.max(x, b[0]) + (d[0] ? 0 : r), y - r, y + r, Math.min(z, b[2]) - (d[2] ? 0 : r), Math.max(z, b[2]) + (d[2] ? 0 : r), tint, { faces: "lrudfb", cell: "steel" }); }
}

/** 部屋の床・壁・天井。floor は別の Kit に入れ、映り込みを重ねる。 */
function shell(k, f, D, { floor, tint = "#ffffff", tile = 0.9, wall = "#f3f1ea", skin = "plain", ceiling = "#ffffff", dado }) {
  f.quad([-W, 0, 0.12], [W, 0, 0.12], [W, 0, -D], [-W, 0, -D], tint, { cell: floor, tile, step: 0.15 });
  k.quad([-W, H, -D], [W, H, -D], [W, H, 0.12], [-W, H, 0.12], ceiling, { cell: "ceiling", tile: 1.2, step: 0.4 });
  const side = (p, q) => { k.quad([...p.slice(0, 1), 0, p[1]], [q[0], 0, q[1]], [q[0], H, q[1]], [p[0], H, p[1]], wall, { cell: skin, step: 0.3, ...(skin === "plain" ? {} : { tile: 1.2 }) }); };
  side([-W, -D], [W, -D]); side([-W, 0.12], [-W, -D]); side([W, -D], [W, 0.12]);
  if (dado) { k.box(-W, W, 0, 0.95, -D, -D + 0.03, dado, { cell: "walnut", tile: 0.95, faces: "fu" }); for (const s of [-1, 1]) k.at(s * W, -D / 2, -s * Math.PI / 2, () => k.box(-D / 2, D / 2, 0, 0.95, 0, 0.03, dado, { cell: "walnut", tile: 0.95, faces: "fu" })); }
}
/** 天井の細長い灯り。 */
const tube = (k, x, z, l, glow = 5, tint = "#ffffff") => { k.box(x - l / 2, x + l / 2, H - 0.045, H, z - 0.1, z + 0.1, "#e9e9e4", { faces: "lrfb" }); k.quad([x - l / 2, H - 0.046, z - 0.09], [x + l / 2, H - 0.046, z - 0.09], [x + l / 2, H - 0.046, z + 0.09], [x - l / 2, H - 0.046, z + 0.09], tint, { glow, step: 0.6 }); };
/** 吊り下げた、丸い笠の灯り。 */
const lamp = (k, x, y, z, tint = "#3a2a20", r = 0.17) => { k.rod([x, y + 0.2, z], [x, H, z], 0.006, "#222222"); k.turn(x, y, z, [[r, 0], [r * 0.82, 0.1], [0.035, 0.2]], tint, { sides: 14 }); k.turn(x, y + 0.012, z, [[0.004, 0], [r * 0.93, 0.001]], "#ffd9a0", { sides: 14, glow: 7 }); };
/** 天井に埋めた、丸い灯り。 */
const spot = (k, x, z, glow = 9, tint = "#ffe2b8") => k.turn(x, H - 0.012, z, [[0.004, 0], [0.085, 0.001]], tint, { sides: 12, glow });
const vent = (k, x, z) => { k.quad([x - 0.45, H - 0.03, z - 0.45], [x + 0.45, H - 0.03, z - 0.45], [x + 0.45, H - 0.03, z + 0.45], [x - 0.45, H - 0.03, z + 0.45], "#ffffff", { cell: "grille" }); k.box(x - 0.45, x + 0.45, H - 0.03, H, z - 0.45, z + 0.45, "#e6e6e0", { faces: "lrfb" }); };
/** 天井から吊った案内。 */
const hang = (k, name, x, y, z, w = 1.1, glow = 0.35) => { k.card(`sign:${name}`, x, y, z, w, w * 0.1875, glow); k.box(x - w / 2, x + w / 2, y, y + w * 0.1875, z - 0.03, z - 0.002, "#dcdcd6", { faces: "lrbu" }); for (const s of [-0.4, 0.4]) k.rod([x + s * w, y + w * 0.1875, z - 0.015], [x + s * w, H, z - 0.015], 0.004, "#999999"); };

const BOTTLES = [...Array(12).keys()].map((i) => `bottle${i}`), PACKS = [...Array(12).keys()].map((i) => `pack${i}`), CUPS = [...Array(6).keys()].map((i) => `cup${i}`), CANS = [...Array(6).keys()].map((i) => `can${i}`), WINES = [...Array(4).keys()].map((i) => `wine${i}`);
const bottle = (k, x, y, z, cell, r = 0.032, h = 0.21) => { k.turn(x, y, z, [[r, 0, 0], [r, h * 0.66, 0.66], [r * 0.44, h * 0.88, 0.89], [r * 0.44, h, 1]], "#ffffff", { sides: 6, half: true, cell }); k.quad([x - r * 0.4, y + h, z + r * 0.4], [x + r * 0.4, y + h, z + r * 0.4], [x + r * 0.4, y + h, z - r * 0.4], [x - r * 0.4, y + h, z - r * 0.4], "#e4e4e0"); };
const can = (k, x, y, z, cell, r = 0.033, h = 0.12) => { k.turn(x, y, z, [[r, 0, 0], [r, h, 1]], "#ffffff", { sides: 6, half: true, cell }); k.quad([x - r, y + h, z + r * 0.6], [x + r, y + h, z + r * 0.6], [x + r * 0.6, y + h, z - r], [x - r * 0.6, y + h, z - r], "#b4b8ba", { cell: "steel" }); };
/** 1段に品物を並べる。同じ品は 2〜3 個ずつ続き、ところどころ欠けて、前後もそろわない。 */
function row(k, x0, x1, y, z, kinds, seed, { wide = 0.12, high = 0.16, deep = 0.22, lie = false } = {}) {
  for (let x = x0 + 0.02, i = 0; x < x1 - wide * 0.8; i++) {
    const cell = kinds[(Math.floor(i / 3) + Math.floor(noise(seed) * 40)) % kinds.length], form = cell.replace(/\d+$/, ""), back = noise(seed * 7 + i) * 0.035, gone = noise(seed * 3 + i * 5) > 0.95;
    const w = { bottle: 0.068, can: 0.07, wine: 0.085, cup: 0.115, rice: 0.1, sand: 0.12, mag: 0.19 }[form] ?? wide;
    if (!gone) {
      const c = x + w / 2, f = z - 0.02 - back;
      if (form === "bottle") bottle(k, c, y, f - 0.034, cell);
      else if (form === "wine") k.turn(c, y, f - 0.04, [[0.037, 0, 0], [0.037, 0.18, 0.62], [0.014, 0.225, 0.78], [0.014, 0.295, 1]], "#ffffff", { sides: 6, half: true, cell });
      else if (form === "can") { can(k, c, y, f - 0.034, cell); if (noise(seed + i) > 0.3) can(k, c, y + 0.121, f - 0.034, cell); }
      else if (form === "cup") { const n = 1 + (noise(seed + i * 2) > 0.4); for (let j = 0; j < n; j++) { k.turn(c, y + j * 0.09, f - 0.055, [[0.042, 0, 0], [0.054, 0.085, 1]], "#ffffff", { sides: 6, half: true, cell }); k.quad([c - 0.05, y + 0.086 + j * 0.09, f - 0.03], [c + 0.05, y + 0.086 + j * 0.09, f - 0.03], [c + 0.04, y + 0.086 + j * 0.09, f - 0.1], [c - 0.04, y + 0.086 + j * 0.09, f - 0.1], "#f0ede4"); } }
      else if (lie) { const h = 0.05, n = 1 + Math.floor(noise(seed + i * 9) * 3); k.box(x + 0.006, x + w - 0.006, y, y + h * n, f - deep, f, "#ffffff", { cells: { u: cell, f: "plain", l: "plain", r: "plain" }, faces: "lru" }); k.quad([x + 0.006, y, f], [x + w - 0.006, y, f], [x + w - 0.006, y + h * n, f], [x + 0.006, y + h * n, f], "#2a2624"); }
      else { const h = high * (0.82 + noise(seed + Math.floor(i / 3) * 11) * 0.24), t = (noise(seed + i * 13) - 0.5) * 0.02; k.sheet((u, v) => [x + 0.004 + (w - 0.008) * u, y + h * v, f - 0.02 * v + t * (u - 0.5) + (form === "pack" ? Math.sin(v * Math.PI) * Math.sin(u * Math.PI) * 0.022 : 0)], form === "pack" ? 2 : 1, form === "pack" ? 2 : 1, "#ffffff", { cell }); k.quad([x + 0.004, y + h, f - 0.02], [x + w - 0.004, y + h, f - 0.02], [x + w - 0.004, y + h, f - deep], [x + 0.004, y + h, f - deep], pick(["#cfc9bc", "#a8433a", "#5a6f8a", "#d8b45a"], seed + Math.floor(i / 3)), {}); for (const [X, a, b] of [[x + 0.004, f - deep, f - 0.01], [x + w - 0.004, f - 0.01, f - deep]]) k.quad([X, y, a], [X, y, b], [X, y + h, b], [X, y + h, a], "#8a847a"); }
    }
    x += w + 0.006;
  }
}
/** 棚板と値札。 */
const board = (k, x0, x1, y, z0, z1, tint = "#eceae4", cell) => { k.box(x0, x1, y - 0.025, y, z0, z1, tint, { faces: "ulrd", cell, step: 0.3 }); for (let x = x0; x < x1 - 0.05; x += 0.6) { const e = Math.min(x1, x + 0.6); k.quad([x, y - 0.04, z1 + 0.004], [e, y - 0.04, z1 + 0.004], [e, y + 0.004, z1 + 0.012], [x, y + 0.004, z1 + 0.012], "#ffffff", { cell: "price", part: [0, 0, (e - x) / 0.6, 1] }); } };
/** 両面の棚。手前の面にだけ品物を並べる。 */
function gondola(k, x0, x1, high, kinds, seed, { tint = "#e4e3de", cell } = {}) {
  const n = Math.round(high / 0.3); k.box(x0, x1, 0, 0.13, -0.42, 0.42, "#6f7476", { faces: "lrf" }); k.box(x0, x1, 0.13, high + 0.04, -0.03, 0.02, tint, { faces: "lrfu", cell, step: 0.3 });
  for (let i = 0; i < n; i++) { const y = 0.15 + (i * (high - 0.1)) / n, z = 0.42 - i * 0.035; board(k, x0, x1, y, 0.02, z, tint, cell); row(k, x0, x1, y, z, kinds[i % kinds.length], seed + i * 5); }
  for (const s of [0, 1]) { const x = s ? x1 : x0; k.box(x - 0.015, x + 0.015, 0, high, -0.42, 0.4, tint, { faces: "lrfu", cell, step: 0.3 }); }
}
/** 棚の端の、張り出した陳列。 */
function endcap(k, kinds, seed) { k.box(-0.42, 0.42, 0, 1.3, -0.05, 0, "#e4e3de", { faces: "lrfu" }); for (let i = 0; i < 4; i++) { const y = 0.16 + i * 0.29; board(k, -0.42, 0.42, y, 0, 0.32); row(k, -0.42, 0.42, y, 0.32, kinds, seed + i); } k.card("poster1", 0, 1.32, 0.02, 0.3, 0.42, 0.05); }
/** 扉の付いた、飲み物の冷蔵庫。幅は 0.76 m の扉 n 枚分。 */
function cooler(k, n, kinds, seed, high = 2.05) {
  const w = 0.76, X = (n * w) / 2;
  k.box(-X - 0.06, X + 0.06, high, H, -0.7, 0.04, "#e9ebea", { faces: "flr" }); k.box(-X - 0.06, X + 0.06, 0, 0.2, -0.7, 0.04, "#4a4f52", { faces: "flru" }); k.box(-X, X, 0.2, high, -0.7, -0.66, "#dfe6e8", { faces: "f", step: 0.4 }); k.quad([-X, high - 0.01, -0.7], [X, high - 0.01, -0.7], [X, high - 0.01, 0], [-X, high - 0.01, 0], "#f4f6f6");
  for (let d = 0; d < n; d++) {
    const x0 = -X + d * w, x1 = x0 + w;
    for (let i = 0; i < 6; i++) { const y = 0.26 + i * 0.295; board(k, x0 + 0.04, x1 - 0.04, y, -0.62, -0.12, "#f0f2f2"); row(k, x0 + 0.05, x1 - 0.05, y, -0.12, i < 1 ? CUPS.slice(0, 0).concat(BOTTLES) : kinds[(d + Math.floor(i / 3)) % kinds.length], seed + d * 9 + i); }
    for (const [a, b] of [[x0, x0 + 0.035], [x1 - 0.035, x1]]) k.box(a, b, 0.2, high, -0.02, 0.03, "#3c4144", { faces: "lrf", cell: "steel" });
    k.box(x0, x1, 0.2, 0.25, -0.02, 0.03, "#3c4144", { faces: "uf", cell: "steel" }); k.box(x0, x1, high - 0.05, high, -0.02, 0.03, "#3c4144", { faces: "fd", cell: "steel" }); k.box(x1 - 0.075, x1 - 0.05, 0.85, 1.45, 0.03, 0.07, "#b9bec0", { faces: "lrfu", cell: "steel" });
    k.box(x0 + 0.036, x0 + 0.05, 0.27, high - 0.06, -0.07, -0.05, "#ffffff", { faces: "rfb", glow: 3.2, step: 9 });
  }
}
/** 扉の無い、冷えた棚。 */
function chiller(k, l, kinds, seed, high = 1.95) {
  const X = l / 2; k.box(-X, X, 0, 0.32, -0.75, 0.1, "#e4e6e4", { faces: "flru" }); k.box(-X, X, 0.32, high, -0.75, -0.7, "#f0f3f3", { faces: "f", step: 0.35 }); k.box(-X, X, high, high + 0.2, -0.75, -0.08, "#eceeec", { faces: "flrud" }); k.quad([-X, high - 0.01, -0.2], [X, high - 0.01, -0.2], [X, high - 0.01, -0.13], [-X, high - 0.01, -0.13], "#ffffff", { glow: 4, step: 0.6 });
  for (const s of [-X, X]) k.box(s - 0.025, s + 0.025, 0, high + 0.2, -0.75, 0, "#d9dcda", { faces: "lrf", step: 0.4 });
  for (let i = 0; i < 5; i++) { const y = 0.36 + i * 0.32, z = 0.06 - i * 0.075; board(k, -X + 0.03, X - 0.03, y, -0.7, z, "#f3f4f2"); const set = kinds[i % kinds.length], lie = set[0].startsWith("bento"); if (!lie && i) k.box(-X + 0.03, X - 0.03, y - 0.045, y - 0.03, z - 0.05, z - 0.02, "#ffffff", { faces: "d", glow: 2.4, step: 0.8 }); row(k, -X + 0.04, X - 0.04, y, z, set, seed + i * 3, lie ? { wide: 0.21, lie: true, deep: 0.16 } : { high: 0.13 }); }
}
/** レジ。正面は客の側。 */
function till(k, x) { k.box(x - 0.2, x + 0.2, 0, 0.05, -0.18, 0.14, "#2c3032"); k.at(x, -0.06, Math.PI, () => { k.sheet((u, v) => [(u - 0.5) * 0.36, 0.12 + v * 0.24, 0.03 - v * 0.07], 1, 1, "#ffffff", { cell: "till", glow: 0.8 }); }); k.box(x - 0.19, x + 0.19, 0.1, 0.37, -0.06, -0.02, "#25292b", { faces: "lrufb" }); k.at(x, 0, 0, () => k.card("till", 0, 0.2, 0.02, 0.24, 0.16, 0.8)); k.box(x + 0.26, x + 0.36, 0, 0.16, -0.05, 0.1, "#33383a"); k.box(x - 0.42, x - 0.26, 0, 0.012, -0.1, 0.12, "#3f6fa0"); }
/** カウンター。長さ l で、正面は +z。 */
function counter(k, l, { high = 0.95, deep = 0.6, body = "#e6e3da", top = "#c9c4b8", cell, cap = "plain" } = {}) { k.box(-l / 2, l / 2, 0.1, high - 0.04, -deep, 0, body, { faces: "flrb", cell, step: 0.3, ...(cell ? { tile: high - 0.14 } : {}) }); k.box(-l / 2 + 0.03, l / 2 - 0.03, 0, 0.1, -deep + 0.03, -0.05, "#33383a", { faces: "flrb" }); k.box(-l / 2 - 0.02, l / 2 + 0.02, high - 0.04, high, -deep - 0.02, 0.03, top, { faces: "flrbud", cell: cap, step: 0.3 }); }
function stool(k, x, z, tint, high = 0.66) { k.turn(x, 0, z, [[0.19, 0], [0.17, 0.02], [0.025, 0.035], [0.025, high - 0.08]], "#b9bec0", { sides: 10, cell: "steel" }); k.turn(x, high - 0.08, z, [[0.13, 0], [0.18, 0.02], [0.18, 0.07], [0.16, 0.09], [0.003, 0.095]], tint, { sides: 12 }); }
function chair(k, x, z, turn, seat, leg = "#3a3533") { k.at(x, z, turn, () => { for (const [a, c] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) k.box(a - 0.015, a + 0.015, 0, c < 0 ? 0.84 : 0.43, c - 0.015, c + 0.015, leg, { faces: "lrfb" }); k.box(-0.21, 0.21, 0.43, 0.48, -0.21, 0.21, seat, { faces: "lrufbd", step: 0.21 }); k.sheet((u, v) => [(u - 0.5) * 0.42, 0.6 + v * 0.26, -0.2 - v * 0.05 - Math.cos((u - 0.5) * 2) * 0.03], 4, 2, seat); k.sheet((u, v) => [(0.5 - u) * 0.42, 0.6 + v * 0.26, -0.225 - v * 0.05 - Math.cos((u - 0.5) * 2) * 0.03], 4, 2, seat); }); }
function table(k, x, z, w, d, top = "pale", tint = "#ffffff") { k.box(x - w / 2, x + w / 2, 0.68, 0.72, z - d / 2, z + d / 2, tint, { faces: "lrufbd", cells: { u: top }, step: 0.25 }); k.turn(x, 0, z, [[0.24, 0], [0.22, 0.02], [0.035, 0.04], [0.035, 0.68]], "#3a3c3d", { sides: 10, cell: "steel" }); }
/** 卓上の、箸・七味・醤油と、紙の献立。 */
function caddy(k, x, y, z) { k.box(x - 0.13, x + 0.13, y, y + 0.05, z - 0.06, z + 0.06, "#2a2220"); k.turn(x - 0.08, y + 0.03, z, [[0.024, 0], [0.024, 0.1], [0.012, 0.13]], "#4a1c10", { sides: 8 }); k.turn(x - 0.02, y + 0.03, z, [[0.02, 0], [0.02, 0.08], [0.02, 0.1]], "#c8301c", { sides: 8 }); k.box(x + 0.03, x + 0.11, y + 0.04, y + 0.16, z - 0.04, z + 0.04, "#6b4226", { cell: "walnut" }); }
function tablet(k, x, y, z, turn) { k.at(x, z, turn, () => { k.sheet((u, v) => [(u - 0.5) * 0.24, 0.03 + v * 0.16, 0.02 - v * 0.05], 1, 1, "#ffffff", { cell: "family", glow: 0.7 }); k.box(-0.13, 0.13, 0, 0.2, -0.06, -0.035, "#1c1e20", { faces: "lrufb" }); }, y); }
/** 向かい合わせの長椅子の席。前後 1.7 m。 */
function booth(k, x, z, seat, w = 1.2, wood = "walnut") { for (const s of [-1, 1]) k.at(x, z + s * 0.62, s > 0 ? Math.PI : 0, () => { k.box(-w / 2, w / 2, 0, 0.4, -0.24, 0.22, "#ffffff", { cell: wood, tile: 0.6, faces: "lrf" }); k.sheet((u, v) => [(u - 0.5) * w, 0.4 + Math.sin(Math.min(1, v * 4) * 1.57) * 0.08, 0.24 - v * 0.4], 4, 6, seat); k.sheet((u, v) => [(u - 0.5) * w, 0.46 + v * 0.56, -0.13 - v * 0.09 + Math.sin(v * Math.PI) * 0.035 - Math.abs(Math.sin(u * Math.PI * 3)) * -0.008], 12, 5, seat); k.box(-w / 2, w / 2, 0, 1.06, -0.3, -0.22, "#ffffff", { cell: wood, tile: 0.8, faces: "lrub" }); }); table(k, x, z, w - 0.1, 0.72, "pale"); caddy(k, x + w * 0.3, 0.72, z); tablet(k, x - w * 0.3, 0.72, z, Math.PI / 2 - Math.PI / 2); }
/** 丼と湯のみ。 */
function meal(k, x, y, z, i) { k.box(x - 0.19, x + 0.19, y, y + 0.012, z - 0.13, z + 0.13, "#2a1a14"); k.turn(x - 0.05, y + 0.012, z, [[0.035, 0], [0.04, 0.015], [0.078, 0.07]], i % 2 ? "#22406a" : "#7a1c18", { sides: 12 }); k.turn(x - 0.05, y + 0.07, z, [[0.074, 0], [0.04, 0.02], [0.002, 0.028]], "#8a5430", { sides: 12 }); k.turn(x + 0.11, y + 0.012, z - 0.03, [[0.03, 0], [0.034, 0.07]], "#e9e2d0", { sides: 10 }); }
function plant(k, x, z, h = 1.3) { k.turn(x, 0, z, [[0.14, 0], [0.19, 0.34], [0.17, 0.34], [0.01, 0.31]], "#e6e2d8", { sides: 14 }); k.rod([x, 0.3, z], [x, h * 0.7, z], 0.015, "#5a4028"); for (let i = 0; i < 34; i++) { const a = i * 2.4, y = 0.45 + (i / 34) * (h - 0.4), r = 0.34 * Math.sin(0.5 + (i / 34) * 2.3), t = 0.05 + noise(i) * 0.03; k.sheet((u, v) => { const d = v * r, w = Math.sin(v * Math.PI) * t * (u - 0.5) * 2.4; return [x + Math.cos(a) * d - Math.sin(a) * w, y + Math.sin(v * 2.2) * 0.12, z + Math.sin(a) * d + Math.cos(a) * w]; }, 1, 4, pick(["#3f6a34", "#4f7e3c", "#2f5528", "#6a9448"], i)); } }

// ---------- 部屋 ----------
/** コンビニ。扉の右に雑誌と棚、左にレジ、奥に飲み物、右の壁に弁当。 */
function store(k, f, { accent, second = accent }) {
  const D = 7.2; shell(k, f, D, { floor: "floor", wall: "#f5f4ef" });
  for (const z of [-0.9, -2.4, -3.9, -5.4]) for (const x of [-3.9, -1.3, 1.3, 3.9]) tube(k, x, z, 2.2, 5.2);
  vent(k, 0, -3.15); vent(k, -4.4, -4.6);
  for (const [y, h, t] of [[2.24, 0.16, accent], [2.19, 0.035, second]]) { k.box(-W, W, y, y + h, -D, -D + 0.62, t, { faces: "f", glow: 0.25 }); }
  k.at(1.72, -D + 0.62, 0, () => cooler(k, 9, [BOTTLES, BOTTLES.slice(3).concat(BOTTLES.slice(0, 3)), CANS], 11)); k.card("sign:ドリンク", 1.6, 2.21, -D + 0.68, 1.1, 0.2, 0.5);
  k.at(W - 0.02, -3.3, -Math.PI / 2, () => { k.at(0, 0.7, 0, () => chiller(k, 5.2, [["bento0", "bento1", "bento2", "bento3"], ["bento4", "bento5", "bento1"], ["sand0", "sand1", "sand2"], ["rice0", "rice1", "rice2", "rice3"], ["sand2", "rice1", "sand0"]], 41)); k.card("sign:お弁当・おにぎり", 0, 2.22, 0.12, 1.5, 0.28, 0.35); });
  // 窓ぎわの雑誌
  k.at(2.75, -0.62, Math.PI, () => { k.box(-2.2, 2.2, 0, 1.12, -0.36, -0.33, "#dcdcd6", { faces: "fbu", step: 0.3 }); for (let i = 0; i < 3; i++) { const y = 0.3 + i * 0.3, z = 0.02 - i * 0.11; board(k, -2.2, 2.2, y, -0.33, z); row(k, -2.2, 2.2, y, z, [...Array(12).keys()].map((n) => `mag${(n + i * 4) % 12}`), 60 + i, { high: 0.25, deep: 0.03 }); } });
  for (let i = 0; i < 20; i++) if (noise(i + 70) > 0.15) k.card(`mag${(i * 5) % 12}`, 0.68 + i * 0.215, 0.86 + noise(i) * 0.02, -0.24, 0.185, 0.25); k.box(0.55, 4.95, 0.8, 0.86, -0.3, -0.2, "#e4e4de");
  // 棚と、端の陳列
  k.at(0, -2.25, 0, () => gondola(k, 0.95, 3.85, 1.36, [PACKS.slice(0, 6), PACKS.slice(6), PACKS.slice(3, 9), PACKS, CUPS], 100)); k.at(0, -3.75, 0, () => gondola(k, 0.95, 3.85, 1.36, [CUPS, CUPS, PACKS.slice(2, 8), CANS, PACKS], 140)); k.at(0, -5.2, 0, () => gondola(k, 0.95, 3.85, 1.36, [CANS, WINES, PACKS.slice(5), CUPS, PACKS], 180));
  for (const [z, s] of [[-2.25, 3], [-3.75, 8], [-5.2, 13]]) k.at(0.93, z, -Math.PI / 2, () => endcap(k, s === 8 ? CUPS : PACKS.slice(s % 9), 200 + s));
  hang(k, "お菓子", 2.4, 1.98, -2.25); hang(k, "日用品", 2.4, 1.98, -3.75);
  // レジと、その後ろ
  k.at(-2.5, -3.4, Math.PI / 2, () => { counter(k, 4.4, { body: "#f1efe8", top: "#d8d4c8" }); k.box(-2.2, 2.2, 0.72, 0.8, 0, 0.012, accent, { faces: "f" }); k.at(0, -0.25, 0, () => { till(k, -1.0); till(k, 0.9); }, 0.95); k.box(-2.1, 2.1, 0.3, 0.34, 0, 0.16, "#d9d6cc", { faces: "lrfu" }); row(k, -2.05, -0.1, 0.34, 0.16, PACKS, 230, { high: 0.12 }); row(k, 0.1, 2.05, 0.34, 0.16, PACKS.slice(4), 231, { high: 0.12 });
    k.at(1.75, -0.3, 0, () => { k.box(-0.4, 0.4, 0, 0.06, -0.22, 0.22, "#c9cccc", { cell: "steel" }); k.card("fryer", 0, 0.06, 0.12, 0.78, 0.4, 0.75, 0.3); k.box(-0.4, 0.4, 0.46, 0.54, -0.22, 0.22, accent, { faces: "lrufb" }); for (const s of [-0.4, 0.4]) k.box(s - 0.012, s + 0.012, 0.06, 0.46, -0.22, 0.22, "#c9cccc", { faces: "lrf", cell: "steel" }); }, 0.95); k.box(-0.2, 0.25, 0.95, 1.2, -0.45, -0.15, "#33302e", { faces: "lruf" }); });
  k.at(-W, -3.4, Math.PI / 2, () => { k.box(-2.4, 2.4, 0, 0.9, 0, 0.5, "#e4e2da", { faces: "flru", step: 0.4 }); for (const x of [-1.7, -0.5]) k.card("tobacco", x, 1.0, 0.16, 1.16, 0.95, 0.12, 0.3); k.box(-2.3, 0.1, 0.96, 1.98, 0, 0.14, "#4a4f52", { faces: "lru" }); for (const x of [0.65, 1.15]) { k.box(x - 0.2, x + 0.2, 0.9, 1.5, 0.06, 0.44, "#26282a", { faces: "lruf" }); k.card("till", x, 1.24, 0.445, 0.24, 0.17, 0.7); k.box(x - 0.08, x + 0.08, 0.98, 1.16, 0.44, 0.46, "#b9bec0", { faces: "f", cell: "steel" }); } k.box(1.5, 2.2, 0.9, 1.35, 0.05, 0.48, "#ffffff", { cell: "steel", faces: "lruf" }); }); hang(k, "レジ", -2.5, 2.05, -1.25, 0.9);
  // 左の窓ぎわ。複合機と ATM、かご
  k.at(-4.6, -0.75, Math.PI, () => { k.box(-0.32, 0.32, 0, 0.95, -0.3, 0.3, "#e9ebea", { faces: "flrub", step: 0.3 }); k.box(-0.3, 0.3, 0.95, 1.12, -0.28, 0.18, "#d3d7d8", { faces: "flrub" }); k.card("till", 0.05, 1.02, 0.2, 0.26, 0.18, 0.7); }); k.at(-3.75, -0.75, Math.PI, () => { k.box(-0.26, 0.26, 0, 1.5, -0.3, 0.25, "#dfe5ea", { faces: "flrub", step: 0.3 }); k.card("till", 0, 1.02, 0.255, 0.34, 0.26, 0.8); });
  for (let i = 0; i < 7; i++) k.box(0.05, 0.47, 0.03 + i * 0.045, 0.06 + i * 0.045, -0.98, -0.68, accent, { faces: "lrfub" }); k.card("poster0", -4.6, 1.3, -0.12, 0.42, 0.6, 0.05); k.card("poster3", -3.0, 1.3, -0.12, 0.42, 0.6, 0.05);
}
/** 成城石井。木の棚、電球色の灯り、ワインの壁と、チーズの冷蔵台。 */
function seijo(k, f) {
  const D = 7.2; shell(k, f, D, { floor: "planks", tile: 1.1, wall: "#efe6d4", ceiling: "#e9e0d0" });
  for (const z of [-0.8, -2.2, -3.6, -5, -6.2]) for (const x of [-4.4, -2.6, -0.8, 1, 2.8, 4.6]) spot(k, x, z, 30); for (const z of [-1.5, -4.3]) for (const x of [-3, 0, 3]) tube(k, x, z, 1.6, 3, "#fff0d8");
  k.at(1.72, -D + 0.62, 0, () => cooler(k, 9, [BOTTLES, CANS, BOTTLES.slice(5)], 311)); k.box(-W, W, 2.2, H, -D, -D + 0.66, "#8c1c38", { faces: "f", glow: 0.12 });
  k.at(-W, -3.6, Math.PI / 2, () => { k.box(-3.3, 3.3, 0, 2.2, 0, 0.04, "#ffffff", { cell: "walnut", tile: 1.1, faces: "f" }); for (let i = 0; i < 6; i++) { board(k, -3.3, 3.3, 0.2 + i * 0.34, 0.04, 0.36, "#8a5a34", "walnut"); row(k, -3.3, 3.3, 0.2 + i * 0.34, 0.36, i < 5 ? WINES : PACKS, 320 + i); } for (const x of [-3.3, -1.1, 1.1, 3.3]) k.box(x - 0.02, x + 0.02, 0, 2.2, 0, 0.38, "#ffffff", { cell: "walnut", faces: "lrf" }); }); k.at(-W + 0.45, -2.6, Math.PI / 2, () => hang(k, "ワイン", 0, 2.24, 0, 1.2));
  k.at(W - 0.02, -3.3, -Math.PI / 2, () => k.at(0, 0.7, 0, () => chiller(k, 5.2, [["bento2", "bento3"], ["bento0", "bento5"], ["sand1", "sand2"], ["pack5", "pack10", "pack3"], ["sand0", "sand1"]], 341)));
  const wood = { tint: "#c89a64", cell: "pale" }; k.at(0, -3.6, 0, () => gondola(k, 0.95, 3.85, 1.5, [PACKS.slice(3, 8), PACKS.slice(5), CUPS, PACKS, WINES], 350, wood)); k.at(0, -5.2, 0, () => gondola(k, 0.95, 3.85, 1.5, [WINES, PACKS, CANS, PACKS.slice(6)], 380, wood)); hang(k, "輸入菓子", 2.4, 2.08, -3.6); hang(k, "チーズ", 2.6, 2.08, -1.5);
  k.at(2.6, -1.6, 0, () => { counter(k, 3.2, { high: 0.72, deep: 0.9, cell: "walnut", body: "#ffffff", top: "#f0ece2" }); for (let i = 0; i < 3; i++) k.at(-1.05 + i * 1.05, -0.12 - 0.3, 0, () => { k.sheet((u, v) => [(u - 0.5) * 0.98, 0.74 + v * 0.16, 0.36 - v * 0.62], 3, 3, "#ffffff", { cell: "sweets", glow: 0.12 }); }); k.box(-1.6, 1.6, 1.12, 1.15, -0.7, -0.35, "#e9ecec", { faces: "lrufbd" }); for (const x of [-1.58, 1.58]) k.rod([x, 0.72, -0.5], [x, 1.12, -0.5], 0.012, "#b9bec0"); });
  for (const [x, t, s] of [[-3.1, "#e8902c", 1], [-2.2, "#c8281c", 2], [-3.9, "#8ab03a", 3]]) k.at(x, -1.35, 0, () => { k.box(-0.4, 0.4, 0, 0.7, -0.3, 0.3, "#ffffff", { cell: "pale", faces: "flrb", tile: 0.7 }); for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) k.turn(-0.31 + i * 0.155, 0.68 + (3 - j) * 0.045 + noise(i * 7 + j + s) * 0.02, 0.22 - j * 0.14, [[0.02, 0], [0.07, 0.035], [0.075, 0.07], [0.05, 0.12], [0.004, 0.135]], t, { sides: 9 }); });
  k.at(-2.6, -4.6, Math.PI / 2, () => { counter(k, 2.6, { cell: "walnut", body: "#ffffff", top: "#e9e2d2" }); k.at(0, -0.25, 0, () => { till(k, -0.7); till(k, 0.6); }, 0.95); });
}
/** 牛丼の店。厨房を囲むカウンターと、窓ぎわの席。 */
function gyudon(k, f, { accent, seat, dado = "#ffffff", booths = false }) {
  const D = 6.8; shell(k, f, D, { floor: "floor", tint: "#a89a8c", wall: "#efe6d2", dado });
  for (const z of [-0.9, -2.5, -4.2]) for (const x of [-3.6, 0, 3.6]) tube(k, x, z, 1.8, 3.6, "#fff0d6"); for (const z of [-1.7, -3.4]) for (const x of [-4.4, -2.2, 1, 2.8, 4.6]) spot(k, x, z, 16); vent(k, 1.8, -3.3);
  // 厨房。奥の壁はタイル、ステンレスの台と、煮る鍋、換気の覆い
  k.quad([-W, 0.95, -D + 0.04], [W, 0.95, -D + 0.04], [W, 2.0, -D + 0.04], [-W, 2.0, -D + 0.04], "#f4f4f0", { cell: "wall", tile: 1.05 }); k.box(-4.6, 4.6, 0, 0.86, -D + 0.05, -D + 0.75, "#ffffff", { cell: "steel", faces: "flru", tile: 0.9 }); k.box(-3.2, 1.2, 1.75, 2.3, -D + 0.05, -D + 0.95, "#ffffff", { cell: "steel", faces: "flrd", tile: 1.1 });
  for (const [x, r, t] of [[-2.6, 0.24, "#c9cdce"], [-1.9, 0.24, "#c9cdce"], [-1.0, 0.17, "#8a8f91"], [0.2, 0.2, "#c9cdce"]]) { k.turn(x, 0.86, -D + 0.42, [[r, 0], [r, 0.28], [r * 1.05, 0.29], [r * 0.9, 0.27]], t, { sides: 14, cell: "steel" }); k.turn(x, 1.1, -D + 0.42, [[r * 0.95, 0], [0.004, 0.001]], "#6b3216", { sides: 14 }); } for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) k.turn(1.6 + i * 0.17, 0.87 + j * 0.028, -D + 0.45, [[0.04, 0], [0.074, 0.05]], i % 3 ? "#22406a" : "#7a1c18", { sides: 9 });
  k.box(1.5, 4.4, 1.45, 1.48, -D + 0.05, -D + 0.4, "#ffffff", { cell: "steel", faces: "lrufd" }); for (let i = 0; i < 14; i++) k.turn(1.65 + i * 0.2, 1.48, -D + 0.24, [[0.035, 0], [0.04, 0.1 + noise(i) * 0.08], [0.02, 0.2]], pick(["#e9e4d6", "#c8301c", "#4a7a3a", "#d9a43a"], i), { sides: 8 });
  // 献立の板
  for (const x of [-3.3, 0, 3.3]) { k.card("gyudon", x, 2.02, -D + 1.35, 3.1, 0.5, 0.9, 0.8); k.box(x - 1.57, x + 1.57, 2.0, H, -D + 1.24, -D + 1.34, "#2a201c", { faces: "lrdb" }); }
  // コの字のカウンター
  const bar = (l, seats, s) => { counter(k, l, { high: 0.76, deep: 0.5, cell: "walnut", body: "#ffffff", top: "#ffffff", cap: "pale" }); k.box(-l / 2, l / 2, 0.76, 1.02, -0.5, -0.47, "#5a3a26", { faces: "lrufb", cell: "walnut" }); for (let i = 0; i < seats; i++) { const x = -l / 2 + ((i + 0.5) * l) / seats; stool(k, x, 0.32, seat, 0.5); if (i % 2 === 0) caddy(k, x + l / seats / 2, 0.76, -0.38); if (noise(s + i) > 0.5) meal(k, x, 0.76, -0.17, i); } };
  k.at(0.4, -3.9, 0, () => bar(6.6, 10, 5)); k.at(-2.9, -4.65, -Math.PI / 2, () => bar(1.5, 2, 9)); k.at(3.7, -4.65, Math.PI / 2, () => bar(1.5, 2, 12));
  if (booths) for (const x of [-4.35, -2.65, 1.75, 3.15, 4.55]) booth(k, x, -1.25, seat, 1.15); else { k.at(3.0, -0.95, Math.PI, () => bar(3.9, 6, 21)); k.at(-3.6, -0.95, Math.PI, () => bar(2.6, 4, 31)); }
  k.box(-1.6, -1.05, 0, 1.55, -2.75, -2.35, accent, { faces: "lrufb", step: 0.3 }); k.card("kiosk", -1.32, 0.72, -2.345, 0.42, 0.74, 0.85); // 券売機
  for (const [i, x] of [-4.6, -3.6, 4.7].entries()) k.card(`poster${i === 2 ? 3 : i}`, x, 1.15, -D + 0.05, 0.5, 0.72); k.at(-W + 0.05, -2.6, Math.PI / 2, () => { for (const x of [-1.2, 0, 1.2]) k.card("poster1", x, 1.2, 0, 0.6, 0.85); }); k.at(W - 0.05, -2.6, -Math.PI / 2, () => { for (const x of [-1.2, 0, 1.2]) k.card("poster3", x, 1.2, 0, 0.6, 0.85); });
}
/** ファミリーレストラン。仕切りのある長椅子の席と、ドリンクバー。 */
function family(k, f) {
  const D = 7.4; shell(k, f, D, { floor: "carpet", tile: 0.9, wall: "#f1e4c8", dado: "#ffffff", ceiling: "#f4ead8" });
  for (const z of [-2.7, -4.6, -6.4]) for (const x of [-4.4, -2.2, 0, 2.2, 4.4]) spot(k, x, z, 26); for (const z of [-2.35, -5.6]) for (const x of [-3.2, 0.4, 3.4]) tube(k, x, z, 1.5, 3, "#ffeccc");
  for (const [i, x] of [-4.5, -2.75, 1.3, 2.95, 4.6].entries()) { booth(k, x, -1.15, i % 2 ? "#a8382c" : "#8a5a34", 1.35); lamp(k, x, 1.62, -1.15, "#b8402c"); }
  for (const [i, x] of [-3.6, -1.9, 1.2, 2.9, 4.5].entries()) { booth(k, x, -4.0, i % 2 ? "#8a5a34" : "#a8382c", 1.35); lamp(k, x, 1.62, -4.0, "#e8d9b8"); }
  for (const x of [-1.05, 2.05, 3.75]) { k.box(x - 0.04, x + 0.04, 0, 1.15, -4.9, -3.1, "#ffffff", { cell: "walnut", tile: 0.9, faces: "lrfub" }); }
  k.at(-0.2, -D + 0.75, 0, () => { counter(k, 5.4, { cell: "pale", body: "#ffffff", top: "#e9e6de", deep: 0.7 }); for (const [x, t] of [[-2.2, "#c8281c"], [-1.5, "#1f5a9a"], [0.2, "#26282a"], [0.9, "#26282a"]]) { k.box(x - 0.26, x + 0.26, 0.95, 1.6, -0.6, -0.12, "#d9dcdc", { cell: "steel", faces: "lruf" }); k.box(x - 0.24, x + 0.24, 1.3, 1.56, -0.12, -0.1, t, { faces: "f", glow: 0.5 }); k.card("till", x, 1.12, -0.1, 0.2, 0.13, 0.7); } for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) k.turn(1.5 + i * 0.12, 0.95 + j * 0.09, -0.3, [[0.03, 0], [0.038, 0.09]], "#e4ecee", { sides: 8 }); }); hang(k, "ドリンクバー", -0.4, 1.95, -D + 0.9, 1.7, 0.6);
  for (const x of [-4.3, 3.6]) { k.card("family", x, 1.15, -D + 0.06, 1.5, 0.82); } k.at(-W + 0.05, -3.4, Math.PI / 2, () => { for (const x of [-2, 0, 2]) { k.box(-0.52 + x, 0.52 + x, 1.12, 1.78, 0, 0.03, "#4a3020", { faces: "lruf" }); k.card("family", x, 1.17, 0.034, 0.96, 0.54); } }); plant(k, -0.05, -2.45, 1.5); plant(k, 5.05, -6.4, 1.6);
  k.at(-1.0, -2.55, 0, () => { counter(k, 1.3, { cell: "walnut", body: "#ffffff", top: "#e9e6de", deep: 0.5 }); k.at(0, -0.25, 0, () => till(k, 0.1), 0.95); });
}
/** ハンバーガーの店。奥のカウンターと光る献立、注文の端末、客席。 */
function burger(k, f) {
  const D = 7.2; shell(k, f, D, { floor: "floor", tint: "#b8b2a8", wall: "#e4dccd", ceiling: "#dcd8ce" });
  for (const z of [-0.8, -2.2, -3.6]) for (const x of [-4.6, -2.8, -1, 0.8, 2.6, 4.4]) spot(k, x, z, 26); for (const x of [-3.6, 0, 3.6]) { tube(k, x, -6.4, 2.4, 5); tube(k, x, -4.4, 1.8, 3); }
  // 厨房と注文のカウンター
  k.quad([-W, 0, -D + 0.03], [W, 0, -D + 0.03], [W, H, -D + 0.03], [-W, H, -D + 0.03], "#f0f0ec", { cell: "wall", tile: 1.25 }); k.box(-4.8, 4.8, 0, 0.9, -D + 0.05, -D + 0.7, "#ffffff", { cell: "steel", faces: "flru", tile: 0.9 }); k.box(-4.8, 4.8, 1.3, 1.62, -D + 0.05, -D + 0.5, "#ffffff", { cell: "steel", faces: "flrud", tile: 1.2 }); for (let i = 0; i < 12; i++) k.box(-4.4 + i * 0.75, -3.9 + i * 0.75, 0.9, 1.12 + noise(i) * 0.12, -D + 0.12, -D + 0.6, pick(["#d9dcdc", "#33383a", "#c9b48a"], i), { cell: i % 3 ? "steel" : "plain" });
  k.at(0.4, -5.1, 0, () => { counter(k, 7.6, { cell: "pale", body: "#ffffff", top: "#efece4", deep: 0.7, high: 1.0 }); k.at(0, -0.3, 0, () => { for (const x of [-2.4, -0.4, 1.6]) till(k, x); }, 1.0); k.box(-3.8, 3.8, 0.86, 0.92, 0, 0.012, "#c8161d", { faces: "f" }); });
  for (let i = 0; i < 4; i++) { const x = -2.95 + i * 2.2; k.box(x - 1.06, x + 1.06, 1.74, H - 0.03, -5.42, -5.32, "#1c1c1c", { faces: "lrdf" }); k.card("burger", x, 1.77, -5.31, 2.04, 0.7, 1.15, 0.5); }
  hang(k, "ご注文", -1.2, 1.5, -5.28, 0.8, 0.7); hang(k, "お受け取り", 3.4, 1.5, -5.28, 0.9, 0.7);
  for (const x of [-2.6, -1.75]) k.at(x, -3.5, 0, () => { k.box(-0.3, 0.3, 0, 1.75, -0.12, 0, "#2a2826", { faces: "lrufb", step: 0.4 }); k.card("kiosk", 0, 0.7, 0.006, 0.52, 0.95, 1.05); });
  // 客席
  k.at(-3.3, -0.72, Math.PI, () => { counter(k, 3.4, { high: 1.02, deep: 0.42, body: "#5a3a26", cell: "walnut", top: "#ffffff", cap: "pale" }); for (let i = 0; i < 5; i++) stool(k, -1.36 + i * 0.68, 0.34, i % 2 ? "#c8161d" : "#e8a81c", 0.76); });
  for (const [i, [x, z]] of [[1.4, -1.1], [2.9, -1.1], [4.4, -1.1], [1.4, -2.7], [2.9, -2.7], [4.4, -2.7]].entries()) { table(k, x, z, 0.62, 0.62, i % 2 ? "pale" : "walnut"); chair(k, x, z + 0.55, Math.PI, ["#c8161d", "#e4ddd0", "#3a5a44"][i % 3]); chair(k, x, z - 0.55, 0, ["#e4ddd0", "#3a5a44", "#c8161d"][i % 3]); if (i % 2 === 0) { k.box(x - 0.18, x + 0.18, 0.72, 0.735, z - 0.13, z + 0.13, "#7a4a2c"); k.turn(x + 0.09, 0.735, z, [[0.032, 0], [0.042, 0.13], [0.004, 0.135]], "#f4f2ec", { sides: 10 }); k.turn(x - 0.06, 0.735, z, [[0.05, 0], [0.055, 0.02], [0.05, 0.05], [0.004, 0.07]], "#c9813a", { sides: 10 }); } lamp(k, x, 1.75, z, "#2a2826", 0.14); }
  k.box(2.1, 5.1, 0, 0.9, -3.75, -3.68, "#ffffff", { cell: "walnut", tile: 0.9, faces: "lrufb" }); k.box(4.6, 5.3, 0, 1.2, -4.5, -4.0, "#ffffff", { cell: "walnut", tile: 1.2, faces: "lruf" });
  k.at(W - 0.04, -2, -Math.PI / 2, () => { for (const [i, x] of [-1.2, 0, 1.2].entries()) { k.box(x - 0.45, x + 0.45, 1.0, 1.95, 0, 0.03, "#2a2826", { faces: "lruf" }); k.card(["poster1", "poster0", "poster3"][i], x, 1.04, 0.034, 0.6, 0.86); } }); k.at(-W + 0.04, -3, Math.PI / 2, () => k.quad([-3, 0, 0], [3, 0, 0], [3, H, 0], [-3, H, 0], "#ffffff", { cell: "planks", tile: 1.27 })); plant(k, 0.55, -3.6, 1.3);
}
/** 郵便局。番号の付いた窓口、待つ長椅子、書く台、貼り紙。 */
function post(k, f) {
  const D = 6.6; shell(k, f, D, { floor: "floor", tile: 0.9, wall: "#f3f0e6" });
  for (const z of [-1, -2.6, -4.2, -5.8]) for (const x of [-3.6, 0, 3.6]) tube(k, x, z, 1.9, 5); vent(k, 1.8, -3.4); vent(k, -1.8, -3.4);
  k.at(0, -3.9, 0, () => {
    counter(k, 9.6, { body: "#ffffff", cell: "pale", top: "#efe9da", high: 0.98 });
    [["郵便窓口", -3.6], ["郵便窓口", -1.2], ["貯金窓口", 1.2], ["保険窓口", 3.6]].forEach(([name, x], i) => { hang(k, name, x, 1.86, 0.02, 1.5, 0.6); k.box(x + 0.85, x + 1.15, 1.86, 2.1, -0.04, 0.01, "#1c2022", { faces: "lrud" }); k.card("number", x + 1.0, 1.87, 0.014, 0.28, 0.22, 1.1); k.at(x, -0.28, 0, () => till(k, 0.45), 0.98); k.box(x + 1.18, x + 1.22, 0.98, 1.55, -0.55, 0, "#d9d3c4", { cell: "pale", faces: "lrfu" }); k.box(x - 0.35, x - 0.05, 0.98, 1.0, -0.2, -0.02, i < 2 ? "#c8102e" : "#1f7a4a"); if (i < 2) { k.box(x - 0.75, x - 0.45, 0.98, 1.06, -0.4, -0.12, "#d9dcdc", { cell: "steel" }); } });
  });
  for (const [i, x] of [-3.4, -1.4, 1.0, 3.2].entries()) { k.box(x - 0.6, x + 0.6, 0.68, 0.72, -5.4, -4.95, "#e4e2da", { faces: "lrufb" }); k.box(x - 0.55, x + 0.55, 0, 0.68, -5.38, -5.3, "#c9cac6", { faces: "f" }); k.box(x - 0.2, x + 0.2, 0.78, 1.06, -5.2, -5.16, "#2a2e30", { faces: "lrufb" }); chair(k, x + 0.3, -4.7, Math.PI, "#3a4a5a"); if (i % 2) k.box(x - 0.55, x - 0.3, 0.72, 0.95, -5.35, -5.05, "#a8784a"); }
  k.box(-4.9, 4.9, 0, 1.9, -D + 0.02, -D + 0.42, "#d8dad6", { faces: "lruf", step: 0.4 }); for (let i = 0; i < 11; i++) { k.box(-4.86 + i * 0.89, -4.03 + i * 0.89, 0.06, 1.84, -D + 0.42, -D + 0.432, i % 4 === 1 ? "#c9b896" : "#e6e7e3", { faces: "lrfu" }); k.box(-4.12 + i * 0.89, -4.08 + i * 0.89, 0.85, 1.0, -D + 0.43, -D + 0.45, "#8a8f91", { faces: "lrf" }); } for (let i = 0; i < 9; i++) k.box(-4.6 + i * 1.05, -4.15 + i * 1.05, 1.9, 2.15 + noise(i) * 0.1, -D + 0.05, -D + 0.38, pick(["#c99a5c", "#b8864a", "#e6e2d6"], i));
  for (const z of [-2.0, -2.95]) for (const x of [-2.9, 1.9]) k.at(x, z, Math.PI, () => { for (let i = 0; i < 4; i++) { const c = -0.84 + i * 0.56; k.sheet((u, v) => [c + (u - 0.5) * 0.5, 0.42 + (v > 0.5 ? (v - 0.5) * 0.8 : 0) - Math.sin(Math.min(1, v * 2) * Math.PI) * 0.02, 0.24 - Math.min(1, v * 2) * 0.42 - Math.max(0, v - 0.5) * 0.16], 2, 8, i === 1 ? "#c8503c" : "#3f7a5c"); k.sheet((u, v) => [c - (u - 0.5) * 0.5, 0.4 + (v > 0.5 ? (v - 0.5) * 0.8 : 0), 0.22 - Math.min(1, v * 2) * 0.43 - Math.max(0, v - 0.5) * 0.16], 1, 4, "#5a5f61"); } k.box(-1.1, 1.1, 0.34, 0.38, -0.03, 0.03, "#9ca2a4", { cell: "steel", faces: "lrufbd" }); for (const s of [-0.9, 0.9]) k.box(s - 0.03, s + 0.03, 0, 0.36, -0.22, 0.2, "#9ca2a4", { cell: "steel", faces: "lrf" }); });
  k.at(-3.3, -0.7, Math.PI, () => { counter(k, 2.2, { high: 0.98, deep: 0.45, cell: "pale", body: "#ffffff", top: "#efe9da" }); for (const x of [-0.6, 0.6]) { k.sheet((u, v) => [x + (u - 0.5) * 0.7, 1.0 + v * 0.26, -0.2 - v * 0.16], 1, 1, "#ffffff", { cell: "forms" }); } });
  k.at(W - 0.04, -2.2, -Math.PI / 2, () => { for (const [i, x] of [-1.6, -0.8, 0, 0.8, 1.6].entries()) k.card(`poster${[2, 3, 0, 2, 1][i]}`, x, 1.05, 0, 0.58, 0.82); }); k.at(-W + 0.04, -2.2, Math.PI / 2, () => { k.box(-1.6, 1.6, 0.9, 2.0, 0, 0.03, "#b8b2a2", { faces: "lruf" }); for (const [i, x] of [-1.1, -0.35, 0.4, 1.15].entries()) k.card(`poster${[2, 0, 2, 3][i]}`, x, 1.0, 0.034, 0.6, 0.85); });
  k.at(3.4, -0.62, Math.PI, () => { k.box(-0.8, 0.8, 0, 1.0, -0.2, 0.1, "#e6e2d6", { faces: "lrufb", step: 0.3 }); for (let i = 0; i < 6; i++) k.box(-0.74 + i * 0.25, -0.54 + i * 0.25, 1.0, 1.12 + (i % 3) * 0.06, -0.15, 0.05, "#d8b070", { faces: "lrufb" }); }); plant(k, 5.0, -1.0, 1.4); plant(k, -5.05, -3.2, 1.5);
}

/** まいばすけっと。小さなスーパー。正面から奥へ延びる棚の列、窓ぎわの野菜と果物、左にレジとセルフレジ、奥と右の壁に冷えた棚。 */
function grocery(k, f) {
  const D = 9.4, RED = "#b8262c", TRAYS = ["tray0", "tray1", "tray2", "tray3"]; shell(k, f, D, { floor: "floor", tint: "#f4f2ea", wall: "#f4f2ec" });
  for (const z of [-0.9, -2.5, -4.1, -5.7, -7.3]) for (const x of [-3.8, -1.3, 1.2, 3.7]) tube(k, x, z, 2.0, 5.2);
  vent(k, 0, -3.3); vent(k, 2.6, -5.0);
  // 奥の壁。肉・魚の冷えた棚と、飲み物の冷蔵庫
  k.box(-W, W, 2.18, H, -D, -D + 0.85, RED, { faces: "f", glow: 0.22 });
  k.at(-2.3, -D + 0.78, 0, () => chiller(k, 5.6, [TRAYS, TRAYS.slice(1).concat("tray0"), ["tray2", "tray3"], ["sand0", "sand1", "sand2"], ["tray3", "tray1"]], 511)); k.card("sign:お肉・お魚", -2.3, 2.24, -D + 0.86, 1.4, 0.26, 0.5);
  k.at(2.9, -D + 0.74, 0, () => cooler(k, 6, [BOTTLES, CANS, BOTTLES.slice(4)], 523)); k.card("sign:ドリンク", 2.9, 2.24, -D + 0.86, 1.3, 0.24, 0.5);
  // 右の壁。弁当・惣菜の冷えた棚
  k.at(4.55, -4.6, -Math.PI / 2, () => { chiller(k, 6.2, [["bento0", "bento1", "bento2", "bento3"], ["bento4", "bento5", "bento1"], ["sand0", "sand1", "sand2"], ["rice0", "rice1", "rice2", "rice3"], ["sand2", "rice1", "sand0"]], 541); k.card("sign:お惣菜", -1.4, 2.0, -0.06, 1.2, 0.225, 0.45); k.card("sign:お弁当・おにぎり", 1.4, 2.0, -0.06, 1.4, 0.26, 0.45); });
  // 奥へ延びる棚。通路の両側に品物が向く
  for (const [x, s] of [[0.75, 560], [2.55, 600]]) {
    const kinds = s === 560 ? [PACKS.slice(0, 6), PACKS.slice(6), CUPS, PACKS.slice(3, 9), CUPS] : [CUPS, PACKS.slice(4), CANS, WINES, PACKS];
    for (const [side, n] of [[-1, 0], [1, 20]]) k.at(x + side * 0.02, -5.0, (side * Math.PI) / 2, () => gondola(k, -2.35, 2.35, 1.36, kinds, s + n));
    k.at(x, -2.62, 0, () => { k.box(-0.44, 0.44, 0, 1.42, -0.04, 0, "#e4e3de", { faces: "lrfu" }); for (let i = 0; i < 4; i++) { const y = 0.16 + i * 0.3; board(k, -0.42, 0.42, y, 0, 0.36); row(k, -0.42, 0.42, y, 0.36, s === 560 ? PACKS.slice(i, i + 3) : CUPS.slice(i, i + 2), s + 40 + i); } k.card(s === 560 ? "sign:お菓子" : "sign:日用品", 0, 1.46, 0.02, 0.86, 0.16, 0.2); });
  }
  hang(k, "お菓子", 0.75, 2.02, -4.2, 1.0); hang(k, "日用品", 2.55, 2.02, -4.2, 1.0);
  // 左の窓ぎわの、野菜と果物の台。手前へ傾けた箱
  const crates = (l, seed) => { k.box(-l / 2, l / 2, 0, 0.55, -0.75, 0, "#ffffff", { cell: "pale", faces: "flrb", tile: 0.6 }); for (let r = 0; r < 2; r++) for (let i = 0; i < Math.round(l / 0.44); i++) { const c = -l / 2 + 0.22 + i * 0.44, y = 0.58 + r * 0.24, z = -0.02 - r * 0.38, w = 0.2, name = `crate${(seed + i + r * 2) % 6}`; k.sheet((u, v) => [c + (u - 0.5) * w * 2, y + v * 0.17 + Math.sin(u * Math.PI) * 0.02, z - v * 0.34], 4, 3, "#ffffff", { cell: name }); k.quad([c - w, y - 0.1, z + 0.005], [c + w, y - 0.1, z + 0.005], [c + w, y + 0.02, z + 0.005], [c - w, y + 0.02, z + 0.005], "#d9b98a", { cell: "pale" }); k.quad([c - 0.09, y - 0.09, z + 0.012], [c + 0.09, y - 0.09, z + 0.012], [c + 0.09, y - 0.01, z + 0.012], [c - 0.09, y - 0.01, z + 0.012], "#ffffff", { cell: "price", part: [0, 0, 0.25, 1] }); } };
  k.at(-3.0, -1.55, 0, () => crates(2.6, 0)); k.at(-3.0, -2.4, Math.PI, () => crates(2.6, 3)); hang(k, "野菜・くだもの", -3.0, 1.98, -1.9, 1.3);
  k.at(1.9, -1.35, 0, () => { crates(1.7, 1); }); hang(k, "パン", 3.9, 1.98, -1.4, 0.8);
  k.at(3.55, -1.35, 0, () => { for (let i = 0; i < 4; i++) { const y = 0.3 + i * 0.29; board(k, -0.6, 0.6, y, -0.36, 0.02 - i * 0.03, "#c89a64", "pale"); row(k, -0.58, 0.58, y, 0.02 - i * 0.03, ["pack5", "pack7", "sand0", "sand1"], 650 + i, { high: 0.13 }); } for (const s of [-0.61, 0.61]) k.box(s - 0.015, s + 0.015, 0, 1.4, -0.38, 0.03, "#c89a64", { cell: "pale", faces: "lrfu" }); });
  // レジ。左の壁に沿って、奥にセルフレジ
  k.at(-3.1, -4.35, Math.PI / 2, () => { counter(k, 2.6, { body: "#f1efe8", top: "#d8d4c8" }); k.box(-1.3, 1.3, 0.7, 0.8, 0, 0.012, RED, { faces: "f" }); k.at(0, -0.25, 0, () => { till(k, -0.65); till(k, 0.65); }, 0.95); for (const x of [-0.05, 1.12]) for (let i = 0; i < 4; i++) k.box(x - 0.17, x + 0.17, 0.955 + i * 0.05, 0.99 + i * 0.05, -0.5, -0.12, "#2f9a55", { faces: "lrufb" }); });
  k.at(-4.55, -4.35, Math.PI / 2, () => { k.box(-1.6, 1.6, 0, 0.9, 0, 0.45, "#e4e2da", { faces: "flru", step: 0.4 }); for (const x of [-0.9, 0.3]) k.card("tobacco", x, 1.0, 0.16, 1.16, 0.95, 0.12, 0.3); });
  hang(k, "レジ", -3.1, 2.05, -3.0, 0.9);
  for (const z of [-6.3, -7.1]) k.at(-3.7, z, Math.PI / 2, () => { k.box(-0.3, 0.3, 0, 0.85, -0.3, 0, "#e9ebea", { faces: "lrufb" }); k.box(-0.24, 0.24, 0.95, 1.4, -0.2, -0.14, "#2a2e30", { faces: "lrufb" }); k.card("till", 0, 0.98, -0.135, 0.44, 0.38, 0.85); k.box(-0.28, -0.06, 0.85, 0.87, -0.26, -0.02, "#1c2022"); }); hang(k, "セルフレジ", -3.7, 2.05, -5.9, 0.95);
  // 入口の買い物かごと、窓の内側の貼り紙
  for (let i = 0; i < 9; i++) k.box(-1.98, -1.6, 0.03 + i * 0.05, 0.07 + i * 0.05, -0.62, -0.34, "#2f9a55", { faces: "lrfub" });
  for (const [i, x] of [2.35, 2.85].entries()) k.at(x, -0.06, Math.PI, () => k.card(`poster${i ? 3 : 1}`, 0, 1.35, 0, 0.36, 0.52));
}
/** 川崎宿河原郵便局。左の扉を入ると、正面に窓口のカウンター、右の窓の奥に ATM と待つ長椅子。窓には縦のブラインド。 */
function counterhall(k, f) {
  const D = 7.0; shell(k, f, D, { floor: "floor", tile: 0.9, tint: "#efece4", wall: "#f3f0e6" });
  for (const z of [-1, -2.6, -4.4, -6]) for (const x of [-3.6, -1.2, 1.2, 3.6]) tube(k, x, z, 1.7, 5); vent(k, 0, -3.4); vent(k, 3, -3.4);
  k.box(-4.45, 4.45, 2.2, H, -4.75, -4.6, "#e8762c", { faces: "flrb", glow: 0.2 });
  k.at(-0.4, -4.1, 0, () => { // 窓口。番号の表示、仕切り、はかり、受け皿
    counter(k, 8.0, { body: "#ffffff", cell: "pale", top: "#efe9da", high: 0.98 });
    [["ゆうゆう窓口", -3.0], ["郵便窓口", -1.0], ["貯金窓口", 1.0], ["保険窓口", 3.0]].forEach(([name, x], i) => {
      hang(k, name, x - 0.1, 1.82, 0.02, 1.4, 0.6); k.box(x + 0.66, x + 0.96, 1.82, 2.08, -0.04, 0.01, "#1c2022", { faces: "lrud" }); k.card("number", x + 0.81, 1.84, 0.014, 0.27, 0.21, 1.1);
      k.at(x, -0.28, 0, () => till(k, 0.42), 0.98); k.box(x + 0.98, x + 1.02, 0.98, 1.5, -0.55, 0, "#d9d3c4", { cell: "pale", faces: "lrfu" }); k.box(x - 0.35, x - 0.05, 0.98, 1.0, -0.2, -0.02, i < 2 ? "#c8102e" : "#1f7a4a");
      if (i < 2) { k.box(x - 0.78, x - 0.46, 0.98, 1.05, -0.42, -0.12, "#d9dcdc", { cell: "steel" }); k.box(x - 0.72, x - 0.52, 1.05, 1.2, -0.36, -0.18, "#c99a5c"); }
      k.box(x - 0.62, x + 0.62, 0.35, 0.8, 0, 0.012, i < 2 ? "#e8762c" : "#1f8a4c", { faces: "f" }); });
  });
  for (const [i, x] of [-3.4, -1.4, 0.6, 2.6].entries()) { k.box(x - 0.6, x + 0.6, 0.68, 0.72, -5.7, -5.25, "#e4e2da", { faces: "lrufb" }); k.box(x - 0.2, x + 0.2, 0.78, 1.06, -5.5, -5.46, "#2a2e30", { faces: "lrufb" }); chair(k, x + 0.3, -5.0, Math.PI, "#3a4a5a"); if (i % 2) k.box(x - 0.55, x - 0.3, 0.72, 0.95, -5.65, -5.35, "#a8784a"); }
  k.box(-4.9, 4.9, 0, 1.9, -D + 0.02, -D + 0.42, "#d8dad6", { faces: "lruf", step: 0.4 }); for (let i = 0; i < 11; i++) { k.box(-4.86 + i * 0.89, -4.03 + i * 0.89, 0.06, 1.84, -D + 0.42, -D + 0.432, i % 4 === 1 ? "#c9b896" : "#e6e7e3", { faces: "lrfu" }); k.box(-4.12 + i * 0.89, -4.08 + i * 0.89, 0.85, 1.0, -D + 0.43, -D + 0.45, "#8a8f91", { faces: "lrf" }); } for (let i = 0; i < 9; i++) k.box(-4.6 + i * 1.05, -4.15 + i * 1.05, 1.9, 2.15 + noise(i) * 0.1, -D + 0.05, -D + 0.38, pick(["#c99a5c", "#b8864a", "#e6e2d6"], i));
  // 右の壁に沿った ATM。正面は左
  for (const z of [-1.5, -2.6]) k.at(4.45, z, -Math.PI / 2, () => { k.box(-0.42, 0.42, 0, 0.95, 0, 0.62, "#dfe5e2", { faces: "flru", step: 0.3 }); k.box(-0.42, 0.42, 0.95, 1.75, 0, 0.3, "#dfe5e2", { faces: "flru", step: 0.3 }); k.sheet((u, v) => [(u - 0.5) * 0.78, 0.96 + v * 0.62, 0.6 - v * 0.29], 2, 3, "#ffffff", { cell: "atm", glow: 0.45 }); for (const s of [-0.5, 0.5]) k.box(s - 0.02, s + 0.02, 0, 1.75, 0, 0.75, "#9fb8ac", { faces: "lrfu" }); k.box(-0.5, 0.5, 1.8, 2.1, 0, 0.3, "#1f8a4c", { faces: "flrd", glow: 0.35 }); });
  // 待つ長椅子
  for (const [x, z] of [[-0.2, -2.9], [2.1, -2.9]]) k.at(x, z, Math.PI, () => { for (let i = 0; i < 3; i++) { const c = -0.58 + i * 0.58; k.sheet((u, v) => [c + (u - 0.5) * 0.52, 0.42 + (v > 0.5 ? (v - 0.5) * 0.8 : 0) - Math.sin(Math.min(1, v * 2) * Math.PI) * 0.02, 0.24 - Math.min(1, v * 2) * 0.42 - Math.max(0, v - 0.5) * 0.16], 2, 8, "#3f7a5c"); k.sheet((u, v) => [c - (u - 0.5) * 0.52, 0.4 + (v > 0.5 ? (v - 0.5) * 0.8 : 0), 0.22 - Math.min(1, v * 2) * 0.43 - Math.max(0, v - 0.5) * 0.16], 1, 4, "#5a5f61"); } k.box(-0.85, 0.85, 0.34, 0.38, -0.03, 0.03, "#9ca2a4", { cell: "steel", faces: "lrufbd" }); for (const s of [-0.7, 0.7]) k.box(s - 0.03, s + 0.03, 0, 0.36, -0.22, 0.2, "#9ca2a4", { cell: "steel", faces: "lrf" }); });
  // 窓ぎわの、書く台と用紙。番号札の機械
  k.at(2.0, -0.62, Math.PI, () => { counter(k, 1.9, { high: 0.98, deep: 0.42, cell: "pale", body: "#ffffff", top: "#efe9da" }); for (const x of [-0.5, 0.45]) k.sheet((u, v) => [x + (u - 0.5) * 0.7, 1.0 + v * 0.26, -0.2 - v * 0.16], 1, 1, "#ffffff", { cell: "forms" }); });
  k.at(-1.15, -2.0, 0, () => { k.box(-0.18, 0.18, 0, 1.05, -0.16, 0.16, "#e6e8e6", { faces: "lrufb" }); k.sheet((u, v) => [(u - 0.5) * 0.3, 1.06 + v * 0.2, 0.14 - v * 0.14], 1, 1, "#ffffff", { cell: "till", glow: 0.7 }); });
  // 荷物を送る箱の見本と、壁の貼り紙
  k.at(-4.5, -2.4, Math.PI / 2, () => { for (let i = 0; i < 3; i++) { board(k, -0.8, 0.8, 0.4 + i * 0.42, 0, 0.36, "#d9d6cc"); for (let j = 0; j < 4; j++) k.box(-0.74 + j * 0.39, -0.42 + j * 0.39, 0.4 + i * 0.42, 0.56 + i * 0.42 + noise(i * 5 + j) * 0.14, 0.05, 0.3, pick(["#d8b070", "#c99a5c", "#f0ece0", "#d8301f"], i * 7 + j), { faces: "lrufb" }); } for (const [i, x] of [1.2, 1.9].entries()) k.card(`poster${i * 2}`, x, 1.05, 0.02, 0.58, 0.82); });
  k.at(4.47, -3.7, -Math.PI / 2, () => k.card("poster3", 0, 1.1, 0, 0.58, 0.82));
  plant(k, -4.0, -1.0, 1.4);
  // 縦のブラインド。羽根は半分ほど開き、窓の上の端から腰まで
  for (const [a, c] of [[0.02, 0.6], [0.8, 3.1], [3.3, 3.88]]) { k.box(a, c, 2.42, 2.5, -0.09, -0.01, "#e9e7df", { faces: "lrufdb" }); const n = Math.round((c - a) / 0.1); for (let i = 0; i <= n; i++) { const x = a + ((c - a) * i) / n; if (i > n * 0.3 && i < n * 0.7 && c - a > 1) continue; k.quad([x - 0.022, 0.42, -0.07], [x + 0.022, 0.42, -0.02], [x + 0.022, 2.42, -0.02], [x - 0.022, 2.42, -0.07], "#e6e3d8", { step: 0.7 }); } }
}

/** コーヒーの店。木のカウンターと菓子の棚、黒い献立の板、窓ぎわの長い机、ソファの席。 */
function cafe(k, f) {
  const D = 7.2; shell(k, f, D, { floor: "planks", tint: "#9a8f86", tile: 1.1, wall: "#cdbfa9", ceiling: "#8f857a" });
  for (const z of [-0.9, -2.3, -3.7]) for (const x of [-4.6, -2.8, -1, 0.8, 2.6, 4.4]) spot(k, x, z, 30, "#ffdcae"); for (const x of [-3.6, -1.2, 1.2]) for (const z of [-4.9, -6.3]) spot(k, x, z, 42, "#ffe6c4");
  for (const x of [-4.3, -0.4]) vent(k, x, -3.0);
  // 奥の壁。白いタイルと、木の棚に並ぶ器と豆、黒い献立の板
  k.quad([-W, 0.9, -D + 0.03], [2.6, 0.9, -D + 0.03], [2.6, H, -D + 0.03], [-W, H, -D + 0.03], "#e9e6dc", { cell: "wall", tile: 0.8 }); k.box(-W, 2.6, 0, 0.9, -D + 0.04, -D + 0.66, "#ffffff", { cell: "walnut", faces: "fr", tile: 0.9 }); k.box(-W, 2.6, 0.9, 0.93, -D + 0.04, -D + 0.68, "#ffffff", { cell: "steel", faces: "ufr", tile: 0.9 });
  for (const x of [-3.9, -1.7, 0.5]) { k.box(x - 1.04, x + 1.04, 1.86, H - 0.02, -D + 1.0, -D + 1.06, "#1d1c1a", { faces: "lrdfb" }); k.card("coffee", x, 1.88, -D + 1.066, 2.04, 0.62, 1.0, 0.5); }
  k.box(-4.9, 2.2, 1.44, 1.47, -D + 0.04, -D + 0.36, "#ffffff", { cell: "walnut", faces: "ufd", tile: 0.6 });
  for (let i = 0; i < 24; i++) { const x = -4.75 + i * 0.29, z = -D + 0.2; if (i % 6 < 3) k.turn(x, 1.47, z, [[0.036, 0], [0.036, 0.19], [0.014, 0.23], [0.014, 0.28]], pick(["#8a4a1c", "#c98b34", "#e9dcc0", "#5a2a14"], i), { sides: 8 }); else k.turn(x, 1.47, z, [[0.045, 0], [0.055, 0.1], [0.05, 0.1], [0.04, 0.02]], pick(["#f2efe8", "#2f6b52", "#f2efe8"], i), { sides: 10 }); }
  for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) k.turn(-4.7 + i * 0.12, 0.94 + j * 0.028, -D + 0.3 + (i % 2) * 0.12, [[0.033, 0], [0.046, 0.12]], "#f4f2ec", { sides: 9 }); // 重ねた紙のカップ
  for (const x of [-3.0, -0.6]) { k.box(x - 0.24, x + 0.24, 0.93, 1.36, -D + 0.12, -D + 0.5, "#2b2d2e", { faces: "lruf" }); k.box(x - 0.2, x + 0.2, 0.98, 1.1, -D + 0.5, -D + 0.51, "#c9cdce", { cell: "steel", faces: "f" }); k.turn(x, 1.36, -D + 0.3, [[0.13, 0], [0.16, 0.22]], "#6b4326", { sides: 12 }); } // 豆を挽く機械
  // カウンター。右の端に菓子の棚、左に抽出の機械
  k.at(-1.55, -4.75, 0, () => {
    counter(k, 7.0, { high: 0.98, deep: 0.62, cell: "walnut", body: "#ffffff", top: "#4a4038" });
    k.at(0, -0.3, 0, () => { till(k, 0.75); till(k, -0.35); }, 0.98);
    k.at(2.45, 0, 0, () => { k.box(-0.95, 0.95, 0.98, 1.0, -0.6, -0.02, "#e9e4da", { faces: "uf" }); for (const [y, z] of [[1.0, -0.1], [1.2, -0.2]]) { k.sheet((u, v) => [(u - 0.5) * 1.84, y + v * 0.12, z - v * 0.26], 4, 2, "#ffffff", { cell: "sweets", glow: 0.35, part: [0, y > 1.1 ? 0.5 : 0, 1, y > 1.1 ? 1 : 0.5] }); k.box(-0.93, 0.93, y - 0.015, y, z - 0.32, z + 0.02, "#d9d4c8", { faces: "fu" }); } k.box(-0.95, 0.95, 1.4, 1.44, -0.6, -0.04, "#2a2826", { faces: "lrufbd" }); k.quad([-0.92, 1.398, -0.12], [0.92, 1.398, -0.12], [0.92, 1.398, -0.06], [-0.92, 1.398, -0.06], "#fff2d8", { glow: 5, step: 0.5 }); for (const x of [-0.94, 0.94]) k.box(x - 0.012, x + 0.012, 1.0, 1.4, -0.58, -0.04, "#2a2826", { faces: "lrf" }); });
    k.at(-2.2, -0.32, 0, () => { k.box(-0.52, 0.52, 0.04, 0.44, -0.24, 0.2, "#ffffff", { cell: "steel", faces: "lrufb", tile: 0.5 }); k.box(-0.5, 0.5, 0.44, 0.5, -0.22, 0.18, "#2a2826", { faces: "lrufb" }); for (let i = 0; i < 7; i++) k.turn(-0.4 + i * 0.13, 0.5, -0.02, [[0.034, 0], [0.042, 0.07]], "#f4f2ec", { sides: 9 }); for (const x of [-0.26, 0.26]) { k.rod([x, 0.44, 0.25], [x, 0.3, 0.25], 0.012, "#c9cdce"); k.box(x - 0.05, x + 0.05, 0.27, 0.31, 0.18, 0.32, "#26282a", { faces: "lrufd" }); } }, 0.98); // エスプレッソの機械
    for (const [i, x] of [-3.2, -3.0, -1.3].entries()) k.turn(x, 0.98, -0.16, [[0.03, 0], [0.043, 0.13], [0.045, 0.135], [0.004, 0.15]], i % 2 ? "#e9e2d2" : "#f6f4ee", { sides: 12 });
  });
  for (const x of [-4.3, -3.4, -2.5]) lamp(k, x, 1.78, -4.55, "#1f3f36", 0.15);
  k.at(-5.05, -3.95, 0, () => counter(k, 0.7, { high: 0.98, deep: 0.8, cell: "walnut", body: "#ffffff", top: "#4a4038" })); hang(k, "お渡し口", -3.75, 1.5, -4.72, 0.8, 0.6);
  // 豆とタンブラーの棚
  k.at(3.3, -D + 0.05, 0, () => { k.box(-0.62, 1.95, 0, 2.2, 0, 0.03, "#ffffff", { cell: "walnut", faces: "fu", tile: 1.1 }); for (let i = 0; i < 5; i++) { board(k, -0.6, 1.93, 0.36 + i * 0.36, 0.03, 0.38, "#8a5a34", "walnut"); if (i % 2) for (let j = 0; j < 15; j++) k.turn(-0.5 + j * 0.165, 0.36 + i * 0.36, 0.25, [[0.034, 0], [0.043, 0.17], [0.045, 0.175], [0.03, 0.2], [0.004, 0.2]], pick(["#2f6b52", "#d9d4c8", "#1d1c1a", "#c98b7a", "#8fb0a4"], i * 9 + (j >> 1)), { sides: 10 }); else row(k, -0.55, 1.88, 0.36 + i * 0.36, 0.38, ["beans0", "beans1", "beans2"], 400 + i, { high: 0.24, wide: 0.15 }); } for (const x of [-0.62, 0.66, 1.94]) k.box(x - 0.015, x + 0.015, 0, 2.2, 0, 0.4, "#ffffff", { cell: "walnut", faces: "lrf" }); });
  // 窓ぎわの高い机と、丸椅子
  k.at(-3.35, -0.62, Math.PI, () => { counter(k, 3.6, { high: 1.0, deep: 0.42, cell: "walnut", body: "#ffffff", top: "#ffffff", cap: "pale" }); for (let i = 0; i < 5; i++) stool(k, -1.44 + i * 0.72, 0.34, "#3a2a20", 0.74); for (const [x, t] of [[-0.9, "#f6f4ee"], [0.75, "#f6f4ee"]]) k.turn(x, 1.0, -0.14, [[0.03, 0], [0.043, 0.13], [0.045, 0.135], [0.004, 0.15]], t, { sides: 12 }); k.box(0.1, 0.44, 1.0, 1.012, -0.3, -0.08, "#c9ccce"); });
  for (const x of [-4.7, -3.8, -2.9, -2.0]) lamp(k, x, 1.78, -0.78, "#1d1c1a", 0.13);
  // 大きな机と、小さな机
  k.at(-2.9, -2.55, 0, () => { k.box(-1.15, 1.15, 0.68, 0.74, -0.42, 0.42, "#ffffff", { faces: "lrufbd", cell: "pale", tile: 0.7 }); for (const s of [-1, 1]) k.box(s * 0.95 - 0.04, s * 0.95 + 0.04, 0, 0.68, -0.34, 0.34, "#26221e", { faces: "lrfb" }); for (const x of [-0.75, 0, 0.75]) { chair(k, x, 0.66, Math.PI, "#7a5236"); chair(k, x, -0.66, 0, "#7a5236"); } k.turn(0.3, 0.74, 0.1, [[0.035, 0], [0.045, 0.08], [0.04, 0.08], [0.03, 0.02]], "#f4f2ec", { sides: 12 }); k.box(-0.6, -0.28, 0.74, 0.755, -0.02, 0.2, "#b9bdbf"); });
  for (const x of [-3.5, -2.3]) lamp(k, x, 1.7, -2.55, "#1f3f36", 0.2);
  for (const [i, [x, z]] of [[1.5, -1.2], [2.9, -1.2], [1.5, -2.75], [2.9, -2.75]].entries()) { k.turn(x, 0, z, [[0.24, 0], [0.22, 0.02], [0.03, 0.04], [0.03, 0.68]], "#26221e", { sides: 12 }); k.turn(x, 0.68, z, [[0.31, 0], [0.32, 0.02], [0.32, 0.035], [0.004, 0.036]], "#a8743f", { sides: 22 }); chair(k, x - 0.02, z + 0.58, Math.PI, ["#7a5236", "#3a4a42"][i % 2], "#26221e"); chair(k, x + 0.02, z - 0.58, 0, ["#3a4a42", "#7a5236"][i % 2], "#26221e"); if (i % 3 === 0) { k.turn(x + 0.1, 0.716, z + 0.05, [[0.03, 0], [0.043, 0.13], [0.045, 0.135], [0.004, 0.15]], "#f6f4ee", { sides: 12 }); k.turn(x - 0.12, 0.716, z - 0.04, [[0.09, 0], [0.1, 0.012], [0.004, 0.012]], "#e9e4da", { sides: 14 }); k.turn(x - 0.12, 0.728, z - 0.04, [[0.045, 0], [0.05, 0.03], [0.004, 0.05]], "#b9783a", { sides: 10 }); } }
  // 右の壁の、続いたソファ
  k.at(W - 0.05, -2.2, -Math.PI / 2, () => { k.box(-1.9, 1.9, 0, 0.3, 0, 0.6, "#ffffff", { cell: "walnut", faces: "lrf", tile: 0.6 }); k.sheet((u, v) => [(u - 0.5) * 3.8, 0.3 + Math.sin(Math.min(1, v * 4) * 1.57) * 0.13, 0.62 - v * 0.5], 14, 6, "#4d5a50"); k.sheet((u, v) => [(u - 0.5) * 3.8, 0.42 + v * 0.46, 0.16 - v * 0.1 + Math.sin(v * Math.PI) * 0.04], 14, 5, "#4d5a50"); for (const x of [-1.2, 1.2]) k.at(x, 0.98, 0, () => { k.turn(0, 0, 0, [[0.2, 0], [0.03, 0.03], [0.03, 0.55]], "#26221e", { sides: 12 }); k.turn(0, 0.55, 0, [[0.27, 0], [0.28, 0.03], [0.004, 0.031]], "#a8743f", { sides: 20 }); }); for (const [i, x] of [-1.25, 0, 1.25].entries()) { k.box(x - 0.5, x + 0.5, 1.2, 1.95, 0, 0.03, "#26221e", { faces: "lrufd" }); k.card(`art${i}`, x, 1.23, 0.034, 0.94, 0.69); } });
  k.at(-W + 0.04, -2.4, Math.PI / 2, () => { for (const [i, x] of [-1.1, 0.4].entries()) { k.box(x - 0.6, x + 0.6, 1.15, 2.05, 0, 0.03, "#26221e", { faces: "lrufd" }); k.card(`art${i + 1}`, x, 1.18, 0.034, 1.14, 0.84); } });
  plant(k, 0.35, -0.55, 1.4); plant(k, 5.05, -0.5, 1.3); plant(k, 2.65, -5.6, 1.5);
}

/** 店ごとの [焼いた明るさの名前, 作る関数]。形が同じ店は、同じ明るさを使う。 */
const ROOMS = {
  seven: ["store", (k, f) => store(k, f, { accent: "#e8762c", second: "#1f8a4c" })], lawson: ["store", (k, f) => store(k, f, { accent: "#1f6ab8", second: "#e4588f" })], famima: ["store", (k, f) => store(k, f, { accent: "#1f9a48", second: "#1b8fd0" })],
  seijo: ["seijo", seijo], yoshinoya: ["yoshinoya", (k, f) => gyudon(k, f, { accent: "#e07a14", seat: "#c8641c" })], sukiya: ["sukiya", (k, f) => gyudon(k, f, { accent: "#c01c20", seat: "#a82c24", booths: true })], gusto: ["family", family], mcd: ["burger", burger], post: ["post", post], starbucks: ["cafe", cafe], mybasket: ["mybasket", grocery], shukupost: ["shukupost", counterhall],
};
const LIFT = 0.06, BACK = -0.17; // 店の床の高さと、部屋の手前の端 (m)。shops.js の座標で
function make(brand) {
  const solid = new Kit(), floor = new Kit();
  ROOMS[brand][1](solid, floor);
  return [solid, floor];
}
/** 明るさを焼く部屋。scripts/export_rooms.py が書き出す。色は、絵の平均を掛けたもの。 */
export function roomParts() {
  const g = paint().getContext("2d"), mean = new Map(), done = new Set(), out = [];
  const cells = Object.values(CELLS), average = (u, v) => {
    const x = u * SHEET[0], y = (1 - v) * SHEET[1], c = cells.find(([a, b, w, h]) => x >= a && x <= a + w && y >= b && y <= b + h);
    if (!mean.has(c)) { const d = g.getImageData(...c).data, sum = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += (d[i + k] / 255) ** 2.2; mean.set(c, sum.map((s) => (s * 4) / d.length)); }
    return mean.get(c);
  };
  for (const [brand, [name]] of Object.entries(ROOMS)) {
    if (done.has(name)) continue;
    done.add(name);
    const parts = make(brand), color = [], glow = [], position = [], index = [];
    for (const k of parts) { const first = position.length / 3; for (const v of k.position) position.push(v); for (const v of k.index) index.push(v + first); for (const v of k.glow) glow.push(v); for (let i = 0; i < k.glow.length; i++) { const m = average(k.uv[i * 2], k.uv[i * 2 + 1]); for (let c = 0; c < 3; c++) color.push(k.color[i * 3 + c] * m[c]); } }
    out.push({ name, position, index, color, glow });
  }
  return out;
}

// ---------- 描く ----------
const BRIGHT = 4; // 焼いた明るさの、いちばん明るい値。scripts/bake_rooms.py とそろえる
const LIT = "attribute vec3 lit; varying vec3 vLit;";
/** 写真の粒を重ねる絵の升 [升, 写真, 升1枚の大きさ (m), 濃さ]。 */
const GRAINS = [["planks", "wood", 1.1, 0.7], ["walnut", "wood", 1, 0.8], ["pale", "wood", 1, 0.8], ["floor", "slab", 0.9, 0.45], ["carpet", "earth", 0.9, 0.4]];
const grainy = () => GRAINS.map(([cell, skin, size, strength]) => { const [x, y, w, h] = CELLS[cell], f = (v) => v.toFixed(6); return `{ vec2 q_ = (vMapUv - vec2(${f(x / SHEET[0])}, ${f(1 - (y + h) / SHEET[1])})) / vec2(${f(w / SHEET[0])}, ${f(h / SHEET[1])}); if (q_.x > 0.0 && q_.x < 1.0 && q_.y > 0.0 && q_.y < 1.0) diffuseColor.rgb *= mix(vec3(1.0), shot_((q_${skin === "wood" ? ".yx" : ""}) * ${size.toFixed(2)}, ${SKIN[skin]}.0), ${strength.toFixed(2)}); }`; }).join("\n");
/** 焼いた明るさを掛けるだけの材質。kind は solid・mirror（床に映る、上下の逆さの姿）・floor。 */
function look(map, kind) {
  const m = new THREE.MeshBasicMaterial({ map, vertexColors: true, side: THREE.DoubleSide, stencilWrite: true, stencilRef: 2, stencilFunc: THREE.EqualStencilFunc, fog: true });
  if (kind === "floor") m.blending = THREE.CustomBlending;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, PHOTOS);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>\n${LIT} varying vec3 vEye;`).replace("#include <begin_vertex>", `#include <begin_vertex>\nvLit = lit * lit * ${BRIGHT.toFixed(1)};${kind === "mirror" ? `\ntransformed.y = ${(2 * LIFT).toFixed(3)} - transformed.y;` : ""}`).replace("#include <project_vertex>", "#include <project_vertex>\nvEye = mvPosition.xyz;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vLit, vEye;${PHOTO}`).replace("#include <color_fragment>", `#include <color_fragment>\n${grainy()}\ndiffuseColor.rgb *= vLit * 1.15;${kind === "floor" ? "\nvec3 up_ = normalize(cross(dFdx(vEye), dFdy(vEye)));\ndiffuseColor.a = 0.9 - 0.62 * pow(1.0 - abs(dot(up_, normalize(vEye))), 3.0);" : ""}`); // 浅い角度で見るほど、床によく映る
  };
  m.customProgramCacheKey = () => `room ${kind}`;
  return m;
}
/** 壁の穴の形に、部屋を描く所の印を付ける材質。 */
export const markMaterial = () => new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: 2, stencilZPass: THREE.ReplaceStencilOp, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });

/** 近くの店の部屋。初めて近づいたときに作る。 */
export class Rooms {
  constructor(world) { Object.assign(this, { world, made: new Map(), light: new Map() }); }
  #looks() {
    if (this.looks) return this.looks;
    const map = new THREE.CanvasTexture(paint());
    Object.assign(map, { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 });
    return (this.looks = ["mirror", "solid", "floor"].map((kind) => look(map, kind)));
  }
  /** brand の部屋を用意する。明るさが届いて描けるようになったら true。 */
  ready(brand) {
    const old = this.made.get(brand);
    if (old) return old.meshes !== null;
    const entry = { meshes: null };
    this.made.set(brand, entry);
    const [name] = ROOMS[brand];
    if (!this.light.has(name)) this.light.set(name, fetch(new URL(`data/rooms/${name}.bin?v=${VERSION}`, import.meta.url)).then(async (r) => { if (!r.ok) throw new Error(`${name}.bin: ${r.status}`); return new Uint8Array(await r.arrayBuffer()); }));
    this.light.get(name).then((all) => {
      const parts = make(brand), looks = this.#looks();
      if (all.length !== parts.reduce((n, k) => n + k.position.length, 0)) throw new Error(`${name}: 形を変えたら焼き直す`);
      let at = 0;
      const [solid, floor] = parts.map((k) => {
        const g = new THREE.BufferGeometry(), n = k.position.length / 3;
        g.setAttribute("position", new THREE.Float32BufferAttribute(k.position, 3)); g.translate(0, LIFT, BACK);
        g.setAttribute("uv", new THREE.Float32BufferAttribute(k.uv, 2)); g.setAttribute("color", new THREE.Uint8BufferAttribute(k.color.map((v) => Math.round(Math.min(1, v) * 255)), 3, true));
        g.setAttribute("lit", new THREE.BufferAttribute(all.slice(at, (at += n * 3)), 3, true)); g.setIndex(k.index);
        return g;
      });
      entry.meshes = [[solid, looks[0], -0.996], [solid, looks[1], -0.995], [floor, looks[2], -0.994]].map(([g, m, order]) => { const mesh = new THREE.InstancedMesh(g, m, 8); Object.assign(mesh, { count: 0, visible: false, frustumCulled: false, renderOrder: order }); this.world.add(mesh); return mesh; });
    }).catch((error) => console.error(error));
    return false;
  }
  /** brand の部屋を、matrices の所に描く。 */
  show(brand, matrices) {
    for (const mesh of this.made.get(brand)?.meshes ?? []) { mesh.count = Math.min(8, matrices.length); mesh.visible = mesh.count > 0; for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, matrices[i]); mesh.instanceMatrix.needsUpdate = true; }
  }
}
