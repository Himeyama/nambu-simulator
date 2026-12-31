// 川崎駅の中央通路にある物。案内板の柱・改札口の看板・時計台・ラゾーナ寄りの天井と天窓。
// 形と色は現地の写真から、寸法は写真の人や扉との比べで決めた。会社の標章は入れない。
// 座標は kawasaki.js と同じ [横, 高さ, 距離]。
import * as THREE from "three";
import { panel, write } from "./shukugawara.js?v=90";

const NAVY = "#1d2a4d", STEEL = "#c9ced1", WHITE = "#efede7";
const GOTHIC = '"BIZ UDPGothic", "Yu Gothic", sans-serif', LATIN = 'Arial, "BIZ UDPGothic", sans-serif';

/** 4点の面。n の側が表。 */
const quad = (b, f, n, tint, kind = "plain") => {
  const e = f[1].map((v, k) => v - f[0][k]), g = f[2].map((v, k) => v - f[0][k]), out = (e[1] * g[2] - e[2] * g[1]) * n[0] + (e[2] * g[0] - e[0] * g[2]) * n[1] + (e[0] * g[1] - e[1] * g[0]) * n[2] > 0;
  b.face(kind, (out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((i) => f[i]), n, null, tint);
};

// ---------- 案内板 ----------
const arrow = (g, x, y, size, left) => {
  g.save(); g.translate(x, y); if (left) g.scale(-1, 1);
  Object.assign(g, { strokeStyle: "#fff", lineWidth: size * 0.15, lineJoin: "miter", lineCap: "butt" });
  g.beginPath(); g.moveTo(-size / 2, 0); g.lineTo(size * 0.42, 0); g.moveTo(size * 0.05, -size * 0.4); g.lineTo(size * 0.45, 0); g.lineTo(size * 0.05, size * 0.4); g.stroke();
  g.restore();
};
/** 白い枠の中の、電車やバスの正面の絵。 */
const icon = (g, x, y, s, bus) => {
  Object.assign(g, { strokeStyle: "#fff", fillStyle: "#fff", lineWidth: s * 0.035 });
  g.strokeRect(x, y, s, s);
  const at = (...v) => v.map((k, i) => (i % 2 ? y : x) * (i < 2) + k * s);
  g.beginPath();
  if (bus) { // 横から見たバス
    g.roundRect(...at(0.12, 0.3, 0.76, 0.38), s * 0.05); g.fill();
    g.fillStyle = NAVY; for (let i = 0; i < 4; i++) g.fillRect(...at(0.18 + i * 0.17, 0.36, 0.13, 0.13));
    for (const c of [0.3, 0.7]) { g.fillStyle = "#fff"; g.beginPath(); g.arc(x + c * s, y + 0.69 * s, s * 0.085, 0, 7); g.fill(); g.fillStyle = NAVY; g.beginPath(); g.arc(x + c * s, y + 0.69 * s, s * 0.04, 0, 7); g.fill(); }
  } else {
    g.roundRect(...at(0.27, 0.14, 0.46, 0.56), s * 0.09); g.fill();
    g.fillStyle = NAVY; g.fillRect(...at(0.33, 0.25, 0.34, 0.2)); for (const c of [0.37, 0.63]) { g.beginPath(); g.arc(x + c * s, y + 0.57 * s, s * 0.04, 0, 7); g.fill(); }
    g.lineWidth = s * 0.05; g.beginPath(); g.moveTo(...at(0.36, 0.72)); g.lineTo(x + 0.25 * s, y + 0.87 * s); g.moveTo(...at(0.64, 0.72)); g.lineTo(x + 0.75 * s, y + 0.87 * s); g.stroke();
  }
};
const ARM = 1.92, ROW = 0.39, SIZE = [1240, 252];
/** 腕1枚の上の段。大きな行き先と、3つの言葉。left なら、矢印は左を指す。 */
const main = (text, [latin, chinese, korean], left) => panel(...SIZE, (g, w, h) => {
  g.fillStyle = NAVY; g.fillRect(0, 0, w, h);
  arrow(g, left ? 118 : w - 118, h / 2, 168, left);
  const big = Math.min(470, text.length * 118), from = left ? 232 : w - 232 - big, small = left ? from + big + 28 : 34, room = left ? w - small - 24 : from - small - 22;
  write(g, text, from, h / 2 + 6, `bold 112px ${GOTHIC}`, "#fff", "left", big);
  write(g, latin, small, 56, `62px ${LATIN}`, "#fff", "left", room);
  write(g, chinese, small, 130, `56px "Microsoft YaHei", ${GOTHIC}`, "#fff", "left", room);
  write(g, korean, small, 200, '54px "Malgun Gothic", sans-serif', "#fff", "left", room);
});
/** 下の段。行き先 [名前, 英語, bus なら true] を2行。 */
const pair = (rows, left) => panel(...SIZE, (g, w, h) => {
  g.fillStyle = NAVY; g.fillRect(0, 0, w, h);
  arrow(g, left ? 118 : w - 118, h / 2, 168, left);
  rows.forEach(([text, latin, bus], i) => {
    const y = i * 122, x = left ? w - 128 : 16;
    if (bus !== undefined) icon(g, x, y + 10, 110, bus);
    write(g, text, left ? 232 : w - 232, y + 42, `bold 62px ${GOTHIC}`, "#fff", left ? "left" : "right", w - 400);
    write(g, latin, left ? 232 : w - 232, y + 95, `42px ${LATIN}`, "#fff", left ? "left" : "right", w - 400);
  });
});
const PLACES = {
  east: { way: [-1, 0], name: ["中央東口", ["Central Exit (East)", "中央东口", "중앙 동쪽 출구"]], rows: [["京急川崎駅", "Keikyu Kawasaki Sta.", false], ["東口バスのりば", "East Exit Bus Terminal", true]] },
  west: { way: [1, 0], name: ["中央西口", ["Central Exit (West)", "中央西口", "중앙 서쪽 출구"]], rows: [["西口バスのりば", "West Exit Bus Terminal", true], ["北口西バスのりば", "North Exit Bus Terminal (West)", true]] },
  south: { way: [0, -1], name: ["中央南改札", ["Central Gate (South)", "中央南检票口", "중앙 남쪽 개찰구"]], rows: [["JR線", "JR Lines", false], ["きっぷうりば", "Tickets"]] },
  north: { way: [0, 1], name: ["中央北改札", ["Central Gate (North)", "中央北检票口", "중앙 북쪽 개찰구"]], rows: [["JR線", "JR Lines", false], ["アトレ川崎", "atré Kawasaki"]] },
};
const drawn = new Map(), once = (key, make) => drawn.get(key) ?? (drawn.set(key, make()), drawn.get(key));
/** 床に立つステンレスの柱から、行き先の向きへ紺の板が2段ずつ伸びる。上の縁に、鳥よけの針が並ぶ。 */
export function fingerpost(b, hang, x, z, floor, names) {
  const top = floor + 3.3, r = 0.085;
  b.tube([x, floor, z], [x, top, z], r, STEEL, 16);
  b.tube([x, top, z], [x, top + 0.03, z], [r, 0.01], STEEL, 16);
  b.tube([x, floor, z], [x, floor + 0.03, z], 0.15, "#8d9396", 16);
  for (const name of names) {
    const { way: [u, v], name: [text, latin], rows } = PLACES[name], mid = r + 0.01 + ARM / 2, cx = x + u * mid, cz = z + v * mid, thick = 0.07;
    for (const row of [0, 1]) {
      const y = top - 0.06 - ROW - row * (ROW + 0.012);
      b.box(cx, y, cz, u ? ARM + 0.02 : thick, ROW, v ? ARM + 0.02 : thick, NAVY);
      for (const s of [1, -1]) {
        const n = u ? [0, s] : [s, 0], left = n[1] * -u + n[0] * v > 0; // 見る人から見て、腕が左へ伸びているか
        hang(once(`${name}${row}${left}`, () => (row ? pair(rows, left) : main(text, latin, left))), ARM, ROW - 0.012, cx + n[0] * (thick / 2 + 0.004), y + ROW / 2, cz + n[1] * (thick / 2 + 0.004), n);
      }
    }
    for (let i = 0; i < 44; i++) { // 針
      const d = r + 0.04 + (i / 43) * (ARM - 0.06), px = x + u * d, pz = z + v * d, y = top - 0.06, w = 0.003;
      for (const s of [1, -1]) quad(b, u ? [[px - w, y, pz], [px + w, y, pz], [px + w, y + 0.13, pz], [px - w, y + 0.13, pz]] : [[px, y, pz - w], [px, y, pz + w], [px, y + 0.13, pz + w], [px, y + 0.13, pz - w]], u ? [0, 0, s] : [s, 0, 0], "#d6dadb");
    }
  }
}

// ---------- 改札口の看板 ----------
/** 改札の上の、緑の帯に白い文字の看板。wide は m。 */
export const gateBand = (wide, high, name, [latin, chinese, korean]) => panel(4096, Math.round((4096 * high) / wide), (g, w, h) => {
  const shade = g.createLinearGradient(0, 0, 0, h); shade.addColorStop(0, "#1c8a45"); shade.addColorStop(1, "#14743a"); g.fillStyle = shade; g.fillRect(0, 0, w, h);
  const u = h / 200; g.scale(u, u); // 高さを 200 として描く
  write(g, "川崎駅", 70, 104, `bold 112px ${GOTHIC}`, "#fff", "left");
  write(g, "Kawasaki Station", 440, 110, "bold 76px Arial, sans-serif", "#fff", "left");
  const x = Math.max(1180, w / u - 1560);
  write(g, name, x, 104, `bold 104px ${GOTHIC}`, "#fff", "left");
  const next = x + name.length * 104 + 40;
  write(g, latin, next, 62, "bold 54px Arial, sans-serif", "#fff", "left");
  write(g, `${chinese}　${korean}`, next, 138, '46px "Microsoft YaHei", "Malgun Gothic", sans-serif', "#fff", "left");
});
/** 白く光る板に、緑の「川崎駅 Kawasaki Station」。 */
export const stationBand = (wide, high) => panel(4096, Math.round((4096 * high) / wide), (g, w, h) => {
  g.fillStyle = "#f7fbf6"; g.fillRect(0, 0, w, h);
  g.fillStyle = "rgba(120,140,130,.22)"; for (let x = w / 8; x < w - 1; x += w / 8) g.fillRect(x, 0, 3, h); // 板の継ぎ目
  const u = h / 200, middle = w / u / 2; g.scale(u, u);
  write(g, "川崎駅", middle - 30, 104, `bold 132px ${GOTHIC}`, "#15793c", "right");
  write(g, "Kawasaki Station", middle + 30, 110, "104px Arial, sans-serif", "#15793c", "left");
}, { color: new THREE.Color().setScalar(0.96) });

// ---------- 時計台 ----------
const dial = () => panel(512, 512, (g) => {
  const c = 256, hand = (a, back, long, w) => { g.lineWidth = w; g.beginPath(); g.moveTo(c - Math.sin(a) * back, c + Math.cos(a) * back); g.lineTo(c + Math.sin(a) * long, c - Math.cos(a) * long); g.stroke(); };
  g.fillStyle = "#f8f6ee"; g.beginPath(); g.arc(c, c, 254, 0, 7); g.fill();
  g.strokeStyle = "#1e2226";
  for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2, long = i % 5 ? 12 : 26; g.lineWidth = i % 5 ? 4 : 9; g.beginPath(); g.moveTo(c + Math.sin(a) * (242 - long), c - Math.cos(a) * (242 - long)); g.lineTo(c + Math.sin(a) * 242, c - Math.cos(a) * 242); g.stroke(); }
  for (const [text, x, y] of [["12", 0, -172], ["3", 178, 0], ["6", 0, 172], ["9", -178, 0]]) write(g, text, c + x, c + y + 6, "bold 84px Arial, sans-serif", "#1e2226");
  hand((-60 * Math.PI) / 180 + 0.09, 26, 132, 17); hand(Math.PI / 3, 34, 206, 11); // 10時10分
  g.fillStyle = "#1e2226"; g.beginPath(); g.arc(c, c, 17, 0, 7); g.fill();
}, { transparent: true, alphaTest: 0.5 });
/** 四隅のステンレス管が、頭の上で対角に交わる2つの弧になり、四方を向いた時計を抱える。 */
export function clockTower(b, hang, x, z, floor) {
  const A = 0.4, R = A * Math.SQRT2, SPRING = 4.15, POLE = "#d5dadc", GOLD = "#a08a62", face = dial();
  for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    b.tube([x + i * A, floor, z + k * A], [x + i * A, floor + SPRING, z + k * A], 0.05, POLE, 14);
    b.tube([x + i * A, floor, z + k * A], [x + i * A, floor + 0.02, z + k * A], 0.1, "#9aa0a3", 14);
    for (let n = 0; n < 8; n++) { const at = (t) => { const a = (t / 16) * Math.PI, c = Math.cos(a) * A; return [x + i * c, floor + SPRING + Math.sin(a) * R, z + k * c]; }; b.tube(at(n), at(n + 1), 0.05, POLE, 14); }
  }
  for (const h of [1.1, 1.42, 1.77, 2.1]) { // 段になった棚板
    b.box(x, floor + h, z, A * 2 + 0.02, 0.028, A * 2 + 0.02, "#e8e6df");
    for (const s of [-1, 1]) { b.box(x + s * A, floor + h - 0.02, z, 0.03, 0.02, A * 2, POLE, "brushed"); b.box(x, floor + h - 0.02, z + s * A, A * 2, 0.02, 0.03, POLE, "brushed"); }
  }
  b.box(x, floor + 3.86, z, 0.5, 0.58, 0.5, "#c5cacc");
  b.tube([x, floor + 4.44, z], [x, floor + SPRING + R, z], 0.03, POLE, 10);
  for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const at = (d) => [x + u * d, floor + SPRING, z + v * d];
    b.tube(at(0.24), at(0.345), 0.345, GOLD, 32);
    for (let i = 0; i < 32; i++) { // 金色の縁
      const p = (r, a) => { const [o] = [at(0.345)], s = Math.sin((a / 16) * Math.PI) * r, c = Math.cos((a / 16) * Math.PI) * r; return [o[0] + v * s, o[1] + c, o[2] + u * s]; };
      quad(b, [p(0.345, i), p(0.345, i + 1), p(0.3, i + 1), p(0.3, i)], [u, 0, v], "#b89f72");
    }
    hang(face, 0.62, 0.62, x + u * 0.352, floor + SPRING, z + v * 0.352, [u, v]);
  }
  for (let i = 0; i < 8; i++) { // 足元を囲む、円筒の腰掛け
    const a = ((i + 0.5) / 8) * Math.PI * 2, sx = x + Math.cos(a) * 1.18, sz = z + Math.sin(a) * 1.18;
    b.tube([sx, floor, sz], [sx, floor + 0.4, sz], 0.175, POLE, 20);
    b.tube([sx, floor + 0.4, sz], [sx, floor + 0.42, sz], [0.175, 0.16], "#e3e7e8", 20);
    for (let n = 0; n < 20; n++) { const p = (k) => [sx + Math.cos((k / 10) * Math.PI) * 0.16, floor + 0.42, sz + Math.sin((k / 10) * Math.PI) * 0.16], c = [sx, floor + 0.42, sz]; b.face("plain", [c, p(n + 1), p(n)], [0, 1, 0], null, "#dfe3e4"); }
  }
}

// ---------- ラゾーナ寄りの通路 ----------
export const WELL = { x0: 14, x1: 48, z0: -15.2, z1: -6.8 }; // 天窓の開口
/** 西の端の斜めの面の、横位置。 */
const END = (z) => 54.2 - (5.5 * (z + 23)) / 24;
/** 低い両脇から天窓へ、白い板の天井が斜めに上がる。天窓はガラスのかまぼこ屋根で、下を太い梁が横切る。 */
export function westHall(b, hang, from, floor) {
  const LOW = 9.5, HIGH = 12.3, Z0 = -23, Z1 = 1, { x0, x1, z0, z1 } = WELL, SKY = 13.3;
  const sides = [[Z0, z0], [Z1, z1]]; // 外側の縁と、天窓の縁
  const cols = Math.round((x1 - from) / 3), rows = 5;
  for (const [out, inner] of sides) {
    const s = Math.sign(inner - out), run = Math.abs(inner - out), l = Math.hypot(run, HIGH - LOW), n = [0, -run / l, ((HIGH - LOW) / l) * s], at = (x, t, up = 0) => [x, LOW + (HIGH - LOW) * t + up, out + (inner - out) * t], edge = (t) => END(out + (inner - out) * t);
    for (let i = 0; i <= cols; i++) for (let k = 0; k < rows; k++) {
      const a = from + ((x1 - from) * i) / cols, last = i === cols, c = (t) => (last ? edge(t) : from + ((x1 - from) * (i + 1)) / cols), [p, q] = [k / rows, (k + 1) / rows], g = 0.012;
      quad(b, [at(a, p, 0.02), at(c(p), p, 0.02), at(c(q), q, 0.02), at(a, q, 0.02)], n, "#8f8d86"); // 目地の奥
      quad(b, [at(a + g, p + g / l), at(c(p) - g, p + g / l), at(c(q) - g, q - g / l), at(a + g, q - g / l)], n, (i + k) % 2 ? WHITE : "#e9e6df");
    }
    for (let x = from + 3; x < 49; x += 6) for (const t of [0.24, 0.72]) { // 丸い埋め込みの灯り
      const c = at(x + (t > 0.5 ? 3 : 0), t, -0.012), ring = (r, a) => { const [u, v] = [Math.cos(a) * r, Math.sin(a) * r]; return [c[0] + u, c[1] + (v * s * (HIGH - LOW)) / l, c[2] + (v * run) / l]; };
      for (let i = 0; i < 16; i++) { const [p, q] = [(i / 8) * Math.PI, ((i + 1) / 8) * Math.PI]; quad(b, [ring(0.2, p), ring(0.2, q), ring(0.15, q), ring(0.15, p)], n, "#b9bbb8"); b.face("glow", [c, ...(s > 0 ? [ring(0.15, p), ring(0.15, q)] : [ring(0.15, q), ring(0.15, p)])], n, null, "#fffdf4"); b.face("glow", [c, ...(s > 0 ? [ring(0.15, q), ring(0.15, p)] : [ring(0.15, p), ring(0.15, q)])], n, null, "#fffdf4"); }
    }
    // 天窓の縁の、立った面
    for (let x = x0; x < x1 - 0.1; x += 3.4) quad(b, [[x, HIGH, inner], [x + 3.4, HIGH, inner], [x + 3.4, SKY + 0.05, inner], [x, SKY + 0.05, inner]], [0, 0, s], WHITE);
    // 通路の脇の、深い梁と、上へ張り出す柱
    for (let x = from; x < 48; x += 6) b.box(x + 3, 9.12, out + s * 0.45, 6, 0.42, 0.9, "#dcd9d1");
    for (let x = from + 2.4; x < 49; x += 7.6) {
      const d = (k) => out + s * k, w = 0.42, [y0, y1] = [floor, 9.13], P = [[0.05, 0.45], [0.05, 1.5]];
      for (const e of [-1, 1]) quad(b, [[x + e * w, y0, d(P[0][0])], [x + e * w, y0, d(P[0][1])], [x + e * w, y1, d(P[1][1])], [x + e * w, y1, d(P[1][0])]], [e, 0, 0], "#e0ddd5");
      quad(b, [[x - w, y0, d(0.45)], [x + w, y0, d(0.45)], [x + w, y1, d(1.5)], [x - w, y1, d(1.5)]], [0, -0.36, s * 0.93], "#e6e3dc");
    }
  }
  // 天窓の前後の、平らな天井と、縁の面
  quad(b, [[from, HIGH, z0], [x0, HIGH, z0], [x0, HIGH, z1], [from, HIGH, z1]], [0, -1, 0], WHITE);
  quad(b, [[x1, HIGH, z0], [END(z0), HIGH, z0], [END(z1), HIGH, z1], [x1, HIGH, z1]], [0, -1, 0], WHITE);
  for (const [x, s] of [[x0, 1], [x1, -1]]) quad(b, [[x, HIGH, z0], [x, HIGH, z1], [x, SKY + 0.05, z1], [x, SKY + 0.05, z0]], [s, 0, 0], WHITE);
  // ガラスのかまぼこ屋根。中央は空、縁ほど白い
  const R = (z1 - z0) / 2, mid = (z0 + z1) / 2, N = 12, arch = (i, r = 1) => { const a = (i / N) * Math.PI; return [SKY + Math.sin(a) * 3.05 * r, mid - Math.cos(a) * R * r]; };
  for (let x = x0; x < x1 - 0.1; x += 3.4) for (let i = 0; i < N; i++) {
    const [p, q] = [arch(i), arch(i + 1)], a = ((i + 0.5) / N) * Math.PI;
    quad(b, [[x, ...p], [x + 3.4, ...p], [x + 3.4, ...q], [x, ...q]], [0, -Math.sin(a), Math.cos(a)], new THREE.Color("#e6eef2").lerp(new THREE.Color("#a9cde8"), Math.sin(a) ** 2), "glow");
  }
  for (const [x, s] of [[x0, 1], [x1, -1]]) for (let i = 0; i < N; i++) quad(b, [[x, SKY, arch(i)[1]], [x, ...arch(i)], [x, ...arch(i + 1)], [x, SKY, arch(i + 1)[1]]], [s, 0, 0], "#dfe9ef", "glow");
  for (let x = x0; x <= x1 + 0.1; x += 1.7) for (let i = 0; i < N; i++) b.tube([x, ...arch(i, 0.985)], [x, ...arch(i + 1, 0.985)], 0.045, "#74808a", 6);
  for (let i = 1; i < N; i += 1) { const [y, z] = arch(i, 0.985); for (let x = x0; x < x1 - 0.1; x += 6.8) b.box(x + 3.4, y - 0.025, z, 6.8, 0.05, 0.05, "#87929a"); }
  for (let x = x0 + 3.4; x < x1; x += 6.8) b.box(x, HIGH + 0.02, mid, 1.15, 0.78, z1 - z0, "#f6f5f1");

  // 突き当たり。緑の山形の壁に白い文字、下はガラスの扉
  const NX = -0.9747, NZ = -0.2234, on = (z, y, d = 0) => [END(z) + NX * d, y, z + NZ * d], TOP = 9.15;
  const cap = (list, d, tint) => { for (let i = 1; i < list.length; i++) { const [[za, ya], [zb, yb]] = [list[i - 1], list[i]]; quad(b, [on(za, TOP, d), on(zb, TOP, d), on(zb, yb, d), on(za, ya, d)], [NX, 0, NZ], tint); } };
  cap([[Z0, LOW], [z0, HIGH + 0.02], [z1, HIGH + 0.02], [Z1, LOW]], 0.3, WHITE);
  cap([[-22.6, 9.62], [-17, 10.75], [-15.2, 11.05], [-13, 11.2], [-9, 11.2], [-6.8, 11.05], [-5, 10.75], [0.6, 9.62]], 0.42, "#4d9a1f");
  quad(b, [on(Z0, TOP, 0), on(Z1, TOP, 0), on(Z1, TOP, 0.42), on(Z0, TOP, 0.42)], [0, -1, 0], "#d9d8d2");
  hang(panel(1024, 256, (g, w, h) => { g.clearRect(0, 0, w, h); g.letterSpacing = "10px"; write(g, "LAZONA", w / 2 + 5, 92, "500 170px Futura, 'Century Gothic', Arial, sans-serif", "#fff", "center", 1000); g.letterSpacing = "14px"; write(g, "kawasaki plaza", w / 2 + 7, 212, "500 62px Futura, 'Century Gothic', Arial, sans-serif", "#fff", "center", 900); }, { transparent: true, depthWrite: false }), 5.2, 1.3, ...on(-11, 10.35, 0.47), [NX, NZ]);
  const bays = 9, step = (Z1 - Z0 - 0.4) / bays;
  for (let i = 0; i <= bays; i++) { const c = on(Z0 + 0.2 + i * step, floor, 0.2); b.box(c[0], floor, c[2], 0.16, TOP - floor, 0.16, "#f2f3f1"); }
  for (let i = 0; i < bays; i++) {
    const [za, zb] = [i, i + 1].map((k) => Z0 + 0.2 + k * step), open = i === 4 || i === 2 || i === 6, base = open ? floor + 2.3 : floor + 0.06;
    for (const s of [1, -1]) quad(b, [on(za, base, 0.2), on(zb, base, 0.2), on(zb, TOP, 0.2), on(za, TOP, 0.2)], [NX * s, 0, NZ * s], "#ffffff", "pane");
    for (const y of open ? [floor + 2.3] : [floor, floor + 2.3]) quad(b, [on(za, y, 0.24), on(zb, y, 0.24), on(zb, y + 0.09, 0.24), on(za, y + 0.09, 0.24)], [NX, 0, NZ], "#f2f3f1");
    if (!open && i % 3 !== 1) { const m = on((za + zb) / 2, floor + 1.35, 0.22); hang(poster(i), step * 0.62, 1.7, ...m, [NX, NZ]); }
  }
}
/** ガラスに貼った、緑と白の飾りの紙。文字は書かない。 */
const poster = (i) => panel(256, 256, (g) => {
  g.fillStyle = i % 2 ? "#1f7f6d" : "#e9efe6"; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = i % 2 ? "rgba(255,255,255,.75)" : "#4d9a1f"; g.lineWidth = 9;
  for (let k = 0; k < 7; k++) { g.beginPath(); g.arc(40 + ((k * 71) % 190), 40 + ((k * 97) % 190), 18 + ((k * 13) % 34), 0, 5); g.stroke(); }
});
