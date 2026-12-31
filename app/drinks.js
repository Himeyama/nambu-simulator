// 自動販売機。JR の駅は、白い機械に青緑の曲線の塗り分け。ほかは、よくある赤い機械と青い機械。色と並びは写真に合わせ、会社や商品の標章は入れない。
import * as THREE from "three";
import "./blocks.js?v=90"; // 塗装の材質 enamel
import { MATERIALS } from "./scenery.js?v=90";
import { baked, contact, MARK, markCorners } from "./shade.js?v=90";
import { panel as flat } from "./shukugawara.js?v=90";

const TEAL = "#0f7487";
const SIZE = [1.05, 1.75, 0.75]; // 幅・高さ・奥行き (m)

MATERIALS.contact = contact;
/** 焼いた暗さの絵。左から、JR の駅の正面・ほかの正面・側面 (scripts/bake_vehicles.py)。 */
const shade = new Image();
shade.src = baked("textures/vending-shade.jpg");
const arrived = shade.decode().catch((error) => { console.error("vending-shade.jpg", error); return Promise.reject(error); });
/** 絵を描き、暗さの絵の、左から left 画素の所を重ねる。 */
function panel(width, height, left, draw) {
  let pen = null;
  const material = flat(width, height, (g) => { pen = g; draw(g); });
  arrived.then(() => {
    pen.globalCompositeOperation = "multiply";
    pen.drawImage(shade, left, 0, width, height, 0, 0, width, height);
    pen.globalCompositeOperation = "source-over";
    material.map.needsUpdate = true;
  }, () => {});
  return material;
}

/** 角の丸い四角を塗る関数を返す。 */
const painter = (g) => (color, x, y, w, h, r = 0) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
/** JR の駅の機械の正面。中から光る。 */
const station = panel(512, 892, 0, (g) => {
  const rect = painter(g);
  rect("#eceae7", 0, 0, 512, 892);
  // 左下から右へ上がる、青緑の塗り分け
  g.fillStyle = TEAL;
  g.beginPath(); g.moveTo(12, 866); g.lineTo(12, 640); g.quadraticCurveTo(40, 612, 170, 610); g.quadraticCurveTo(330, 596, 380, 548); g.lineTo(424, 548); g.quadraticCurveTo(390, 740, 352, 800); g.quadraticCurveTo(240, 806, 150, 866); g.fill();
  // 商品の棚。上の2段は冷たい青、下の段は温かい赤
  rect("#f8fcfd", 10, 20, 436, 432, 4);
  const cans = ["#dfe9f2", "#3f8fc9", "#7cc4a0", "#2b57a5", "#d9b43a", "#c8402f", "#6a4a35", "#e8e4da", "#3d7d4d", "#e08a3a", "#27292d"];
  for (let r = 0; r < 3; r++) {
    const y = 28 + r * 142, back = g.createLinearGradient(20, 0, 436, 0);
    for (const [t, c] of r < 2 ? [[0, "#45b8dd"], [0.5, "#2791b4"], [1, "#8fd9ea"]] : [[0, "#c9523f"], [0.8, "#d9705a"], [1, "#e9a08e"]]) back.addColorStop(t, c);
    rect(back, 20, y, 416, 112);
    for (let i = 0; i < 13; i++) {
      const h = r === 2 ? 62 : i > 8 ? 64 : 86, x = 26 + i * 31.4, neck = h > 70 ? 10 : 0; // 左の背の高いものは、ふたの付いたボトル
      if (neck) rect("#f2f4f3", x + 8, y + 104 - h, 10, 12, 2);
      rect(cans[(i * 4 + r * 3 + (i >> 2)) % cans.length], x, y + 110 - h + neck, 26, h - neck, neck ? 7 : 3);
      rect("rgba(255,255,255,.72)", x + 3, y + 110 - h * 0.6, 20, h * 0.28, 2);
    }
    rect("#e9edef", 14, y + 112, 428, 24, 2);
    for (let i = 0; i < 13; i++) { rect("#23262b", 28 + i * 31.4, y + 116, 22, 15, 7); rect(r < 2 ? "#3f6cf0" : "#f0502c", 32 + i * 31.4, y + 120, 14, 7, 3); }
  }
  // 掲示
  rect("#c9cccb", 16, 474, 176, 126, 3); rect("#f1cf3e", 22, 480, 164, 114);
  for (const [y, w] of [[496, 120], [516, 96]]) rect("#3b3a30", 38, y, w, 9, 2);
  rect("#fbf6df", 34, 540, 66, 42, 3); rect("#fbf6df", 108, 540, 66, 42, 3);
  // 支払いの機械
  rect("#202326", 268, 482, 40, 38, 3); rect("#1a1c1f", 326, 470, 54, 72, 8); rect("#cfe4ee", 334, 478, 38, 30, 2);
  rect("#26292b", 330, 456, 42, 12, 2); rect("#54e07c", 346, 459, 14, 6);
  rect("#2b2e30", 392, 472, 34, 36, 4); rect("#8fb7a2", 398, 478, 22, 14);
  rect("#1d1f21", 434, 454, 62, 38, 19); rect("#e8a52a", 456, 466, 24, 12, 4);
  rect("#f2efe6", 392, 516, 40, 26, 2); rect("#26292b", 440, 500, 48, 40, 2);
  // 商品とおつりの取り出し口
  rect("#1e2022", 82, 634, 336, 88, 4); rect("#777a7a", 90, 642, 320, 54, 3); rect("#a7aaa8", 90, 642, 320, 12); rect("#34383a", 90, 700, 320, 16);
  rect("#e39a2b", 452, 640, 40, 46, 8); rect("#4a3a22", 458, 646, 28, 24, 3);
  rect("#33272a", 472, 58, 28, 72, 3); rect("#f1cf3e", 472, 138, 28, 78, 3); rect("#c3c5c2", 478, 392, 18, 40, 9);
  rect("#c9cbc8", 24, 792, 40, 56, 2); rect("#f1f0ea", 24, 770, 36, 18, 1);
  for (let i = 0; i < 26; i++) for (const y of [852, 861]) rect("#26292b", 176 + i * 10, y - i * 0.7, 5, 6, 2); // 放熱の穴
  g.strokeStyle = "#c3c2bf"; g.lineWidth = 3; g.strokeRect(5, 5, 502, 882);
});

/** ほかの機械の正面。coat は塗装の色、poster は掲示の色、dial は、支払いの機械をまとめた黒い板があるか。 */
const plain = ({ coat, edge, poster, dial }) => panel(512, 892, 512, (g) => {
  const rect = painter(g);
  rect(coat, 0, 0, 512, 892);
  rect(edge, 0, 0, 512, 6); rect(edge, 0, 0, 5, 892); rect(edge, 507, 0, 5, 892); rect(edge, 340, 440, 2, 250);
  rect("#dfe5e6", 18, 36, 470, 394, 16);
  rect("#f6f9f9", 24, 42, 458, 382, 12);
  rect("#ee8a63", 262, 46, 180, 100, 4); // 温かい飲み物の棚の、赤い背景
  const drinks = ["#3f8a52", "#e2a92c", "#cfe3ef", "#c9302a", "#5b2f74", "#2f62ad", "#7fb93f", "#26282b", "#e57f2a", "#efe9dc", "#7a4c2c"];
  for (let r = 0; r < 3; r++) {
    const y = 46 + r * 126;
    for (let i = 0; i < 14; i++) {
      const bottle = r === 1 ? i < 10 : r === 0 && i < 7, h = bottle ? 94 : 60, x = 34 + i * 31.4, tint = drinks[(i * 5 + r * 4 + (i >> 1)) % drinks.length];
      if (bottle) rect(i % 3 ? "#f2f4f3" : tint, x + 7, y + 98 - h, 11, 12, 2);
      rect(tint, x, y + 98 - h + (bottle ? 9 : 0), 25, h - (bottle ? 9 : 0), bottle ? 8 : 4);
      rect("rgba(255,255,255,.78)", x + 2, y + 98 - h * 0.58, 21, h * 0.27, 2);
      rect(["#c9302a", "#2f62ad", "#3f8a52"][(i + r) % 3], x + 5, y + 98 - h * 0.5, 15, h * 0.08);
    }
    rect("#eef1f1", 26, y + 98, 452, 24, 4);
    for (let i = 0; i < 14; i++) { rect(r === 0 && i > 6 ? "#c5302a" : "#2458a0", 33 + i * 31.4, y + 100, 28, 10, 1); rect("#2a2d30", 37 + i * 31.4, y + 112, 20, 7, 4); }
  }
  // 掲示
  rect("#c5c9c9", 28, 452, 172, 126, 3); rect(poster, 34, 458, 160, 114, 2);
  rect("rgba(255,255,255,.9)", 52, 486, 124, 16, 8); rect("rgba(255,255,255,.9)", 52, 512, 88, 12, 6); rect("rgba(255,255,255,.35)", 34, 544, 160, 12);
  // 支払いの機械。お札の口・表示・つまみ・硬貨の口・鍵
  rect("#1c1e20", 280, 500, 38, 40, 2);
  if (dial) { g.fillStyle = "#25282b"; g.beginPath(); g.moveTo(338, 446); g.lineTo(462, 446); g.bezierCurveTo(462, 540, 440, 566, 380, 566); g.quadraticCurveTo(338, 566, 338, 540); g.fill(); }
  rect("#15181a", 346, 456, 50, 24, 3); rect("#54e07c", 372, 464, 18, 7);
  rect("#3a3e41", 350, 498, 42, 44, 4); rect("#a9b0ae", 354, 504, 34, 22, 2); rect("#101113", 354, 528, 34, 5);
  rect(dial ? "#4a4f52" : "#1d1f21", 402, 458, 34, 34, 17); rect(dial ? "#c5c8c9" : "#e8a52a", 408, 471, 24, 8, 4);
  rect("#d9dcdb", 442, 458, 15, 15, 8); rect("#f4f5f3", 408, 514, 32, 16, 2);
  rect("#b9bdbd", 474, 452, 20, 52, 10); rect("#5b6062", 480, 466, 8, 20, 4);
  rect("#c9cccb", 440, 588, 52, 26, 2); rect("#f3f4f2", 438, 616, 54, 22, 2);
  // 商品とおつりの取り出し口
  rect("#1b1d1f", 68, 676, 346, 98, 5); rect("#6f7476", 78, 686, 326, 62, 3); rect("#a6abab", 78, 686, 326, 14); rect("#31363a", 78, 752, 326, 15);
  rect("#dfe3e2", 200, 698, 60, 26, 2);
  rect(dial ? "#3a3d40" : "#e39a2b", 450, 702, 36, 44, 6); rect("#1d1f21", 455, 710, 26, 22, 3);
  rect("#f1f2ef", 24, 742, 32, 32, 16); rect("#2f8a57", 29, 747, 22, 22, 11); // 空き缶の回収の印のような丸い札
  rect("#c5c9c9", 20, 792, 36, 26, 2); rect("#e5e7e5", 450, 800, 36, 22, 2);
  rect("#17191a", 126, 850, 268, 14, 4); // 放熱の穴
});

/** JR の駅の機械の側面。白地に、青緑の縦長の丸い形。 */
const flank = (draw) => new THREE.MeshStandardMaterial({ map: panel(256, 597, 1024, draw).map, roughness: 0.5 });
const curve = (MATERIALS.flank = flank((g) => {
  g.fillStyle = "#e9e7e4"; g.fillRect(0, 0, 256, 597);
  g.fillStyle = TEAL;
  g.beginPath(); g.moveTo(24, 180); g.quadraticCurveTo(120, 130, 226, 142); g.bezierCurveTo(232, 280, 200, 470, 130, 478); g.bezierCurveTo(50, 474, 14, 300, 24, 180); g.fill();
}));
/** 1色の側面。 */
const coated = (name, tint) => (MATERIALS[name] = flank((g) => { g.fillStyle = tint; g.fillRect(0, 0, 256, 597); }));

/** 機械の種類。coat は塗装の色、side は側面の絵。 */
const KINDS = {
  station: { face: station, coat: "#e9e7e4", side: curve },
  red: { face: plain({ coat: "#cf1f1c", edge: "#a51614", poster: "#e23a2e", dial: true }), coat: "#cf1f1c", side: coated("flankRed", "#cf1f1c") },
  blue: { face: plain({ coat: "#2a35a8", edge: "#1d2680", poster: "#c62a25", dial: false }), coat: "#2a35a8", side: coated("flankBlue", "#2a35a8") },
};

/** (x, z) に1台置く。top は床の高さ、facing は正面の向き（"x+" か "x-"）、put は看板を貼る関数 (stations.js)、kind は KINDS の名前。 */
export function drinks(b, put, x, top, z, facing, kind) {
  const { face, coat, side } = KINDS[kind], [wide, tall, deep] = SIZE, y = top + 0.08 + tall / 2;
  const [p, q, r, s] = markCorners(MARK.vending, [deep, wide]), corners = [p, q, r, p, r, s];
  b.face("contact", corners.map(([dx, dz]) => [x + dx, top + 0.012, z + dz]), [0, 1, 0], corners.map(([, , u, v]) => [u, v]), "#ffffff"); // 足元の陰り
  b.box(x, top, z, deep + 0.05, 0.02, wide + 0.03, "#1b1c1e"); // 黒い敷板に、4本の足で立つ
  for (const dx of [-0.3, 0.3]) for (const dz of [-0.45, 0.45]) b.box(x + dx, top, z + dz, 0.06, 0.08, 0.06, "#8d9294");
  b.box(x, top + 0.08, z, deep, tall, wide, coat, "enamel");
  put(face, wide, tall, x + (facing === "x+" ? 1 : -1) * (deep / 2 + 0.005), y, z, facing);
  for (const s of [1, -1]) put(side, deep, tall, x, y, z + s * (wide / 2 + 0.005), s > 0 ? "z+" : "z-");
}
