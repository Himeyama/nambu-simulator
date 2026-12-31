// 南武線のほかに運転できる路線。京浜東北線（川崎〜鶴見）、横須賀線（新川崎〜武蔵小杉）、小田原線（登戸〜新百合ヶ丘）、京浜電鉄（京急川崎〜京急鶴見）。
// 線路は scripts/build_rides.py・build_odakyu.py・build_keikyu.py が lines.json に入れたもの。up（距離程が増える向き、way = 1）を基準に、下り線は横位置と高さの差で持つ。
import { Gates } from "./gates.js?v=90";
import { keikyuSign, keikyuTrack } from "./keikyu.js?v=90";
import { E235, JR, KEIKYU, ODAKYU } from "./stock.js?v=90";
import { Crossings } from "./crossings.js?v=90";
import { Lines } from "./lines.js?v=90";
import { Route } from "./route.js?v=90";
import { Builder, odakyuSign, pave } from "./scenery.js?v=90";
import { Signals } from "./signals.js?v=90";
import { Signs } from "./signs.js?v=90";

const G = 1.6; // 線路の中心からホームの端まで
const up = (n) => ["up", n], down = (n) => ["down", n], fence = (n) => ["within", "down", n]; // fence は、線路に面していない側の、下り線からの横位置
/** 運転しない線路。n は lines.json の rides の sides の順、way は案内に書く方面 (look.ways) の名前。 */
const side = (n, gap, way) => ["side", n, gap, way];
const [N2, N3, M1, S1, S3, S4, S6] = [0, 1, 2, 3, 4, 5, 6]; // 小田原線の sides。登戸2番・3番、向ヶ丘遊園1番、新百合ヶ丘1番・3番・4番・6番
const SHOWN = 1300; // 駅を組み立てる距離 (m)
const STEP = 5;

/**
 * middle は、駅の中心の距離程 (m)。駅の寸法の書き方は stations-data.js と同じ。
 * model は、南武線と形の違う車両のモデル、fleet はその種類 (e233.js)、stock は寸法 (stock.js。書かなければ 20 m・4扉)。bands は、南武線のモデルを使うときの、車両の [窓の下の帯と窓の上の帯, その下の帯, いちばん下の細い線] の色。bound は、行先表示器に出す行き先。
 */
const SPECS = {
  keihin: {
    name: "京浜東北線", cars: 10, limit: 90, code: "京浜", paths: { 1: 16, [-1]: 17 },
    kind: "各停", bound: { 1: "大船", [-1]: "大宮" }, bands: ["#16a4da", "#16a4da", "#0f86bd"],
    motors: [3, 4, 5, 7, 8, 9], pantographs: [4, 8],
    look: {
      name: "京浜東北線", roman: "Keihin-Tōhoku Line", color: "#00a7e3", mark: "JK",
      ways: { 1: ["横浜・大船方面", "for Yokohama & Ōfuna"], [-1]: ["東京・大宮方面", "for Tōkyō & Ōmiya"] }, ends: ["蒲田", "新子安"],
      names: {
        蒲田: ["17", "かまた", "Kamata", "蒲田", "가마타"], 川崎: ["16", "かわさき", "Kawasaki", "川崎", "가와사키"],
        鶴見: ["15", "つるみ", "Tsurumi", "鹤见", "쓰루미"], 新子安: ["14", "しんこやす", "Shin-Koyasu", "新子安", "신코야스"],
      },
    },
    stations: [
      ["川崎", 1307, {
        open: "right", down: 0, doors: "sky", crowd: 70,
        platforms: [{ from: -111, to: 111, left: up(-G), right: down(G), number: ["3", "4"], roofs: [[-111, 111, "wing"]], stairs: [[102.5, 116.5], [72, 56.5], [57.5, 45], [13.5, 27], [-29, -42.5], [-80.5, -66.5]] }],
        inside: true, // 階段は kawasaki.js で作る
        halls: [{ s: [-104, 57], d: [-34, 60], y: [6.8, 18], elsewhere: true }], // 南武線の川崎駅と一緒に作る
        floors: [[-103, -96, 6], [-94.5, 56, 5.5]], // その床の下面 [から, まで, 高さ]。看板を吊るす
      }],
      ["鶴見", 4531, {
        open: "right", down: 0, doors: "sky", crowd: 48,
        platforms: [{ from: -105, to: 105, left: up(-G), right: down(G), number: ["1", "2"], roofs: [[-96, 98, "wing"]], stairs: [[-38, -24], [38, 24]] }],
        halls: [{ s: [-22, 22], d: [-19, 7.4], y: [6.6, 12.4], wall: "#e4e0d6", roof: "#a9aeac", name: true, exits: [-1] }],
      }],
    ],
  },
  yokosuka: {
    name: "横須賀線", model: "e235-yokosuka.glb?v=3", fleet: "e235", stock: E235, cars: 11, limit: 110, code: "横須", paths: { 1: 12, [-1]: 13 },
    kind: "普通", bound: { 1: "千葉", [-1]: "逗子" }, bands: ["#1f4e9c", "#efe3bd", "#1f4e9c"],
    motors: [2, 3, 6, 7, 9, 10], pantographs: [3, 7, 10],
    look: {
      name: "横須賀線", roman: "Yokosuka Line", color: "#1f5aa8", mark: "JO",
      ways: { 1: ["品川・東京・千葉方面", "for Shinagawa, Tōkyō & Chiba"], [-1]: ["横浜・大船・逗子方面", "for Yokohama, Ōfuna & Zushi"] }, ends: ["横浜", "西大井"],
      names: {
        横浜: ["13", "よこはま", "Yokohama", "横滨", "요코하마"], 新川崎: ["14", "しんかわさき", "Shin-Kawasaki", "新川崎", "신카와사키"],
        武蔵小杉: ["15", "むさしこすぎ", "Musashi-Kosugi", "武藏小杉", "무사시코스기"], 西大井: ["16", "にしおおい", "Nishi-Ōi", "西大井", "니시오이"],
      },
    },
    stations: [
      ["新川崎", 3230, {
        open: "right", down: 0, doors: null, crowd: 40,
        platforms: [{ from: -158, to: 158, left: up(-G), right: down(G), number: ["2", "1"], roofs: [[-120, 125, "wing"]], stairs: [[-54, -40], [10, -4]] }],
        halls: [{ s: [-38, -6], d: [-19, 3.6], y: [6.6, 11.8], wall: "#dcdfdd", roof: "#8f9a9c", name: true, exits: [-1] }],
      }],
      ["武蔵小杉", 5920, {
        open: "right", down: -50, doors: null, crowd: 64,
        platforms: [
          { from: -157, to: 157, left: up(-G), right: fence(2.3), number: ["3"], roofs: [[-150, 150, "slope"]], stairs: [[-52, -38, -1], [38, 24, -1]] },
          { from: -200, to: 104, left: down(-G), right: fence(-9), number: ["4"], roofs: [[-196, 100, "slope"]], stairs: [[-90, -76, -1], [-6, -20, -1]] },
        ],
        below: { span: [-91, 39], pass: [3, 13], wall: "#c3c8ca" },
      }],
    ],
  },
  odakyu: {
    name: "小田原線", model: "odakyu-4000.glb?v=2", fleet: "odakyu", stock: ODAKYU, cars: 10, limit: 100, code: "小田", paths: { 1: 0, [-1]: 1 },
    kind: "各停", bound: { 1: "本厚木", [-1]: "新宿" }, bands: ["#2f66b8", "#2f66b8", "#2f66b8"],
    motors: [2, 3, 6, 7, 8, 9], pantographs: [3, 7, 9],
    look: {
      name: "小田原線", roman: "Odawara Line", color: "#1f77c4", band: "#1f77c4", mark: "OH", sign: { draw: odakyuSign, width: 2.64, frame: "#a9b3ba" },
      // 番線の案内 [行き先の2行, 英語, 中国語, 韓国語]
      toward: {
        1: [["小田原", "片瀬江ノ島"], "for Odawara, Katase-Enoshima", "前往小田原 片濑江之岛方向", "오다와라・가타세에노시마 방면"], [-1]: [["新宿", "千代田線"], "for Shinjuku, Chiyoda Line", "前往新宿 千代田线方向", "신주쿠・지요다선 방면"],
        tama: [["多摩線", "唐木田"], "for Karakida (Tama Line)", "前往唐木田方向", "가라키다 방면"],
      },
      ways: { 1: ["町田・小田原・藤沢方面", "for Machida, Odawara & Fujisawa"], [-1]: ["新宿・代々木上原方面", "for Shinjuku & Yoyogi-Uehara"], tama: ["唐木田方面", "for Karakida", "多摩線"] }, ends: ["和泉多摩川", "柿生"],
      names: {
        和泉多摩川: ["17", "いずみたまがわ", "Izumi-Tamagawa", "和泉多摩川", "이즈미타마가와"], 登戸: ["18", "のぼりと", "Noborito", "登户", "노보리토", "登戶"],
        向ヶ丘遊園: ["19", "むこうがおかゆうえん", "Mukogaoka-yuen", "向丘游园", "무코가오카유엔"], 生田: ["20", "いくた", "Ikuta", "生田", "이쿠타"],
        読売ランド前: ["21", "よみうりらんどまえ", "Yomiuri-Land-mae", "读卖乐园前", "요미우리랜드마에"], 百合ヶ丘: ["22", "ゆりがおか", "Yurigaoka", "百合丘", "유리가오카"],
        新百合ヶ丘: ["23", "しんゆりがおか", "Shin-Yurigaoka", "新百合丘", "신유리가오카"], 柿生: ["24", "かきお", "Kakio", "柿生", "가키오"],
      },
    },
    // ホームの位置と幅は、国土地理院の航空写真で測った線路の間隔に合わせてある
    stations: [
      ["登戸", 2707.2, { // 屋根と壁は noborito.js の大屋根。向ヶ丘遊園の側は線路どうしが近づくので、ホームが線路にかからない所まで新宿寄りに置く
        open: "right", down: 0, doors: "panel", crowd: 60,
        platforms: [
          { from: -103, to: 103, left: up(-G), right: side(N2, G, 1), number: ["1", "2"], roofs: [[-100, 100, "wing"]], stairs: [[46.5, 60.5, -1], [27, 11.2, -1]] },
          { from: -103, to: 103, left: side(N3, -G, -1), right: down(G), number: ["3", "4"], roofs: [[-100, 100, "wing"]], stairs: [[46.5, 60.5, -1], [27, 11.2, -1]] },
        ],
        inside: true, around: "登戸 小田急", bare: [9, 81], round: true, // 中央口とホームへの階段は noborito-inside.js
      }],
      ["向ヶ丘遊園", 3354.8, {
        open: "left", down: 0, doors: null, crowd: 44,
        platforms: [
          { from: -104, to: 103, left: side(M1, -G, 1), right: up(G), number: ["1", "2"], roofs: [[-70, 80, "wing"]], stairs: [[-5, 9], [31, 17]] },
          { from: -104, to: 103, left: side(N3, -G, -1), right: down(G), number: ["3", "4"], roofs: [[-70, 80, "wing"]], stairs: [[-5, 9], [31, 17]] },
        ],
        around: "向ヶ丘遊園", paving: "#8f8f8c", posts: ["#ece4cd", "#4c8c86"], floors: [[10, 16, 6.35]], // 跨線橋と駅舎は yuen.js
        bridges: [{ s: [10, 16], d: [-28.7, 23.4], elsewhere: true }],
        houses: [{ s: [18, 48], d: [15.4, 30], elsewhere: true }, { s: [-26, 10], d: [-34, -20.4], elsewhere: true }], // 南口（小田原の側）と北口（新宿の側）
        built: [[-34.5, -19, -28, 14]], // 駅舎の下。道路を通さない
        razed: [[14, 40, 17.5, 60], [14, 26, 7, 18], [-40.5, -19.5, -30, 42]], // 駅舎に替える、街のデータの建物 [x の範囲, z の範囲]
      }],
      ["生田", 5461.9, {
        open: "left", down: 0, doors: null, crowd: 40,
        platforms: [
          { from: -112, to: 101, left: 6.4, right: up(G), number: ["1"], roofs: [[-90, 80, "slope"]], stairs: [[-66, -52], [-12, -28]] },
          { from: -101, to: 112, left: down(-G), right: fence(-6), number: ["2"], roofs: [[-80, 90, "slope"]], stairs: [[-66, -52], [-12, -28]] },
        ],
        halls: [{ s: [-50, -30], d: [-15, 13], y: [6.6, 11.8], wall: "#e5e2da", roof: "#a3a9a8", name: true, exits: [1, -1] }],
      }],
      ["読売ランド前", 6736.2, {
        open: "left", down: 0, doors: null, crowd: 30,
        platforms: [
          { from: -105, to: 105, left: 6.3, right: up(G), number: ["1"], roofs: [[-70, 75, "slope"]], stairs: [[-25, -11], [11, -3]] },
          { from: -105, to: 105, left: down(-G), right: fence(-9.1), number: ["2"], roofs: [[-70, 75, "slope"]], stairs: [[-25, -11], [11, -3]] },
        ],
        bridges: [{ s: [-10, -4], d: [-10, 6.2], wall: "#a9b1ae" }],
        houses: [{ s: [18, 42], d: [6.5, 14], h: 4.8, wall: "#ece6d8", roof: "#cfd5d3", open: [20, 36], gate: [24, 30] }],
      }],
      ["百合ヶ丘", 8044.6, {
        open: "left", down: 0, doors: null, crowd: 34,
        platforms: [
          { from: -105, to: 105, left: 8.6, right: up(G), number: ["1"], roofs: [[-80, 85, "slope"]], stairs: [[35, 19]] },
          { from: -105, to: 105, left: down(-G), right: fence(-8.6), number: ["2"], roofs: [[-80, 85, "slope"]], stairs: [[35, 19]] },
        ],
        halls: [{ s: [-13, 17], d: [-15, 11], y: [6.6, 11.6], wall: "#e2e4e1", roof: "#9aa3a2", name: true, exits: [1, -1] }],
      }],
      ["新百合ヶ丘", 9034, {
        open: "left", down: 0, doors: null, crowd: 72,
        platforms: [
          { from: -105, to: 105, left: side(S1, -G, 1), right: up(G), number: ["1", "2"], roofs: [[-95, 98, "wing"]], stairs: [[-70, -54], [38, 22]] },
          { from: -105, to: 105, left: side(S3, -G, "tama"), right: side(S4, G, "tama"), number: ["3", "4"], roofs: [[-95, 98, "wing"]], stairs: [[-70, -54], [38, 22]] },
          { from: -105, to: 105, left: down(-G), right: side(S6, G, -1), number: ["5", "6"], roofs: [[-95, 98, "wing"]], stairs: [[-70, -54], [38, 22]] },
        ],
        halls: [{ s: [-52, 20], d: [-34.6, 19.4], y: [6.6, 13.6], wall: "#dcdad3", roof: "#8f9a9c", name: true, exits: [1, -1] }],
      }],
    ],
  },
  keikyu: {
    name: "京浜電鉄", model: "keikyu-1000.glb?v=1", fleet: "keikyu", stock: KEIKYU, cars: 6, limit: 110, code: "京浜電", paths: { 1: 21, [-1]: 20 },
    kind: "普通", bound: { 1: "浦賀", [-1]: "品川" }, bands: ["#efe6d2", "#b5102a", "#b5102a"],
    motors: [1, 2, 5, 6], pantographs: [2, 5],
    look: {
      name: "京浜電鉄", roman: "Keihin Electric Railway", color: "#00a0c8", band: "#00a0c8", mark: "KK", sign: { draw: keikyuSign, number: keikyuTrack, width: 3.3, frame: "#17181c" },
      // [行き先, 英語, 別の路線名, 中国語, 韓国語]
      ways: { 1: ["横浜・三浦海岸方面", "for Yokohama, Miurakaigan", null, "横滨・三浦海岸方向", "요코하마・미우라카이간 방면"], [-1]: ["品川・羽田空港方面", "for Shinagawa, Haneda Airport", null, "品川・羽田机场方向", "시나가와・하네다공항 방면"] }, ends: ["六郷土手", "花月総持寺"],
      names: {
        六郷土手: ["19", "ろくごうどて", "Rokugōdote", "六乡土手", "로쿠고도테"], 京急川崎: ["20", "けいきゅうかわさき", "Keikyū Kawasaki", "京急川崎", "게이큐 가와사키"],
        八丁畷: ["27", "はっちょうなわて", "Hatchōnawate", "八丁畷", "핫초나와테"], 鶴見市場: ["28", "つるみいちば", "Tsurumi-ichiba", "鹤见市场", "쓰루미이치바"],
        京急鶴見: ["29", "けいきゅうつるみ", "Keikyū Tsurumi", "京急鹤见", "게이큐 쓰루미"], 花月総持寺: ["30", "かげつそうじじ", "Kagetsu-sōjiji", "花月总持寺", "가게쓰소지지"],
      },
    },
    stations: [
      ["京急川崎", 2244, {
        open: "left", down: 0, doors: "wall", crowd: 60,
        platforms: [
          { from: -112, to: 111, left: side(0, -G, 1), right: up(G), number: ["4", "5"], roofs: [[-106, 105, "wing"]], stairs: [[10, 24, -1], [-10, -24.45, -1]] },
          { from: -112, to: 111, left: down(-G), right: side(1, G, -1), number: ["6", "7"], roofs: [[-106, 105, "wing"]], stairs: [[10, 24, -1], [-10, -24.45, -1]] },
        ],
        inside: true, around: "京急川崎", bare: [-26, 118], // 改札の中と大師線のホームは keikyu-kawasaki.js
      }],
      ["八丁畷", 3653, {
        open: "left", down: 0, doors: null, crowd: 26,
        platforms: [
          { from: -58, to: 58, left: 5.5, right: up(G), number: ["1"], roofs: [[-46, 50, "slope"]], stairs: [[-24, -12], [8, -4]] },
          { from: -58, to: 58, left: down(-G), right: fence(-4.3), number: ["2"], roofs: [[-46, 50, "slope"]], stairs: [[-24, -12], [8, -4]] },
        ],
        bridges: [{ s: [-11, -5], d: [-8, 5.5], wall: "#b9bfbd" }],
        houses: [{ s: [6, 26], d: [5.7, 12.6], h: 4.6, wall: "#dfe0db", roof: "#c9d0cf", open: [8, 22], gate: [12, 18] }],
      }],
      ["鶴見市場", 4383, {
        open: "left", down: 0, doors: null, crowd: 24,
        platforms: [
          { from: -78, to: 77, left: 4.8, right: up(G), number: ["1"], roofs: [[-50, 52, "slope"]], stairs: [[-34, -20], [22, 8]] },
          { from: -78, to: 77, left: down(-G), right: fence(-4.3), number: ["2"], roofs: [[-50, 52, "slope"]], stairs: [[-34, -20], [22, 8]] },
        ],
        halls: [{ s: [-18, 6], d: [-10, 7], y: [6.6, 11.4], wall: "#e2dfd6", roof: "#99a2a1", name: true, exits: [1, -1] }],
      }],
      ["京急鶴見", 5765, {
        open: "left", down: 0, doors: "wall", crowd: 34,
        platforms: [
          { from: -110, to: 59, left: 9, right: up(G), number: ["1"], roofs: [[-104, 54, "slope"]], stairs: [[-52, -38, -1], [18, 4, -1]] },
          { from: -73, to: 92, left: down(-G), right: side(2, G, -1), number: ["2", "3"], roofs: [[-68, 86, "wing"]], stairs: [[-40, -26, -1], [30, 16, -1]] },
        ],
        below: { span: [-53, 31], pass: [-16, -6], wall: "#cfcdc6", canopy: true },
      }],
    ],
  },
};
export const READINGS = { 鶴見: "つるみ", 新川崎: "しんかわさき", 向ヶ丘遊園: "むこうがおかゆうえん", 生田: "いくた", 読売ランド前: "よみうりランドまえ", 百合ヶ丘: "ゆりがおか", 新百合ヶ丘: "しんゆりがおか", 京急川崎: "けいきゅうかわさき", 八丁畷: "はっちょうなわて", 鶴見市場: "つるみいちば", 京急鶴見: "けいきゅうつるみ" };

/** [x, y, z, …] の折れ線を、始まりからの長さが STEP おきの点の並びにする。 */
function even(flat) {
  const p = [], t = [];
  for (let i = 0; i < flat.length; i += 3) {
    const q = flat.slice(i, i + 3), l = p.length ? Math.hypot(q[0] - p.at(-1)[0], q[2] - p.at(-1)[2]) : 1;
    if (l > 1e-6) { t.push(p.length ? t.at(-1) + l : 0); p.push(q); }
  }
  const out = [];
  for (let s = 0, i = 1; s <= t.at(-1); s += STEP) {
    while (t[i] < s) i++;
    const k = (s - t[i - 1]) / (t[i] - t[i - 1]);
    out.push(p[i].map((v, n) => p[i - 1][n] + (v - p[i - 1][n]) * k));
  }
  return out;
}
/** xs（増える順）の点の値 ys を、x で補間する。範囲の外は端の値。 */
function mix(xs, ys, x) {
  if (x <= xs[0]) return ys[0];
  if (x >= xs.at(-1)) return ys.at(-1);
  let a = 0, b = xs.length - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (xs[m] <= x) a = m; else b = m; }
  return ys[a] + ((ys[b] - ys[a]) * (x - xs[a])) / (xs[b] - xs[a]);
}

export class Ride {
  constructor(id, layout, terrain) {
    const spec = SPECS[id], main = even(layout.tracks[layout.rides[id].up]), other = even(layout.tracks[layout.rides[id].down]), g = main.map(([x, , z]) => terrain.at(x, z));
    Object.assign(this, { stock: JR }, spec, { id });
    /** 編成の長さの半分 (m)。 */
    this.half = (this.cars * this.stock.long) / 2;
    const route = (this.route = new Route({ step: STEP, end: (main.length - 1) * STEP, x: main.map((p) => p[0]), z: main.map((p) => p[2]), h: main.map((p, i) => p[1] - g[i]), g, crossings: layout.rides[id].crossings ?? [], gaps: [] }));
    /** ほかの線路の点を、上り線から見た距離程・横位置・高さの差に直す。 */
    const beside = (pts) => pts.map(([x, y, z], i) => {
      let s = route.nearest(x, z), d = 0;
      for (let k = 0; k < 3; k++) { const p = route.at(s), a = route.angle(s), dx = x - p.x, dz = z - p.z; d = dx * Math.cos(a) - dz * Math.sin(a); s += dx * Math.sin(a) + dz * Math.cos(a); }
      return { s, d, rise: y - route.at(s).h, run: i * STEP };
    }).filter(({ d }) => Math.abs(d) < 40);
    const seen = beside(other);
    this.run = [seen.map((p) => p.run), seen.map((p) => p.s)]; // 下り線の始まりからの長さと、距離程
    const rows = [...seen].sort((a, b) => a.s - b.s), xs = rows.map((p) => p.s), list = (key) => main.map((_, i) => mix(xs, rows.map((p) => p[key]), i * STEP)), offset = list("d");
    this.edges = { 1: route.end - 20, [-1]: -(Math.max(0, xs[0]) + 20) }; // ここより先へは走れない（進む向きに増える位置）
    const extras = (layout.rides[id].sides ?? []).map((n) => {
      const pts = beside(even(layout.tracks[n])).sort((a, b) => a.s - b.s).filter((p, i, all) => !i || p.s > all[i - 1].s + 0.5);
      return { s: pts.map((p) => p.s), d: pts.map((p) => p.d) };
    });
    /** 点ごとの、いちばん端の線路の横位置。 */
    const reach = (pick) => main.map((_, i) => pick(0, offset[i], ...extras.filter((e) => i * STEP >= e.s[0] && i * STEP <= e.s.at(-1)).map((e) => mix(e.s, e.d, i * STEP))));
    this.lines = new Lines({ down: offset, rise: list("rise"), left: reach(Math.max), right: reach(Math.min), extras: [], timetable: [], ups: [] },
      spec.stations.map(([name, middle, shape]) => ({ name, middle, at: middle + this.half, spec: shape })), spec.cars, this.stock);
    Object.assign(this.lines, { extras, sidings: extras, look: spec.look, coming: (station, way, minutes) => this.#coming(station, way, minutes) });
  }

  /** 信号機・標識・ホームドア・踏切を置く。rails は並走する線路と列車 (rails.js)、roads は道路。 */
  build(world, clear, rails, roads) {
    this.rails = rails;
    this.gates = new Gates(world, this.route, this.lines);
    this.signs = new Signs(world, this.route, this.lines, clear, this.limit);
    this.signals = new Signals(world, this.route, this.lines, clear);
    this.crossings = new Crossings(world, this.route, this.lines, roads, clear);
    this.materials = [this.gates, this.signs, this.signals, this.crossings].flatMap((o) => o.materials);
    for (const c of this.crossings.list) { // 踏切の路面。警報機と一緒に見え隠れする
      const track = new Builder(), at = (list) => (z) => this.lines.at(list, c.s + z);
      pave(track, { ...c, at: 0 }, at(this.lines.left), at(this.lines.right));
      const road = track.bend(this.route, c.s, { x: c.x, z: c.z }, true).build();
      road.position.set(c.x, 0, c.z);
      world.add(road);
      c.road = road;
    }
  }
  /** 距離程 s から、いちばん近い踏切までの距離 (m)。前方が正。無ければ、とても大きな値。 */
  nearestCrossing(s) { return this.crossings.list.reduce((best, c) => (Math.abs(c.s - s) < Math.abs(best) ? c.s - s : best), 1e6); }

  /** (x, z) が、この路線の線路か駅の近くか。 */
  passes(x, z) {
    this.cells ??= new Set(this.route.x.flatMap((px, i) => [-1, 0, 1].flatMap((a) => [-1, 0, 1].map((c) => `${Math.floor(px / 64) + a},${Math.floor(this.route.z[i] / 64) + c}`))));
    return this.cells.has(`${Math.floor(x / 64)},${Math.floor(z / 64)}`);
  }
  path(way) { return this.rails.paths[this.paths[way]]; }

  /** 駅 station から、分単位の時刻 minutes の後に出る2本。rails.js の列車と同じ時刻になる。 */
  #coming(station, way, minutes) {
    const { journey, shift, every } = this.path(way), leg = way > 0 ? station.i : this.lines.stations.length - 1 - station.i, leave = journey.legs[leg].next - shift, first = leave + Math.ceil((minutes * 60 - leave) / every) * every;
    return [first, first + every].map((time) => { const m = Math.floor(time / 60); return [this.kind, `${Math.floor(m / 60) % 24}:${String(m % 60).padStart(2, "0")}`, this.bound[way]]; });
  }

  /** way の向きに走っている列車。center は編成の中心の距離程。 */
  trains(way, clock) {
    const { journey, shift, every } = this.path(way), { half } = this, out = [];
    for (let t = (clock + shift) % every; t < journey.end; t += every) {
      const now = journey.at(t), at = now.s - half;
      if (at > 0 && (way > 0 ? at < this.route.end : at < this.run[0].at(-1))) out.push({ center: way > 0 ? at : mix(...this.run, at), way, speed: now.v, half });
    }
    return out;
  }

  /** here は見ている所。own は、自分がこの路線を走っているときの { center, way }。wanted(station, track) は、ホームドアが開いているべきか。 */
  update(here, dt, clock, own, wanted) {
    const s = this.route.nearest(here.x, here.z), p = this.route.at(s), near = Math.hypot(p.x - here.x, p.z - here.z) < 1500, at = near ? s : -1e6;
    this.gates.update(at, dt, wanted);
    this.signs.update(at);
    this.oncoming = [1, -1].filter((way) => way !== own?.way).flatMap((way) => this.trains(way, clock));
    const running = own ? [...this.oncoming, own] : this.oncoming;
    this.signals.update(at, running);
    this.crossings.update(at, dt, running.map(({ center, way, half }) => ({ head: center + way * half, way })));
    for (const c of this.crossings.list) c.road.visible = c.group.visible;
  }
}

/** (x, z) が、駅舎と、屋根付きの通路 (駅のデータの halls と decks) の下か。木が床を突き抜けないように使う。 */
export const housed = (list, x, z) => list.some(({ route, lines }) => lines.stations.some((t) => {
  const covers = [...(t.halls ?? []), ...(t.decks ?? [])];
  const c = route.at(t.middle);
  if (Math.hypot(x - c.x, z - c.z) > 180) return false;
  const s = route.nearest(x, z), p = route.at(s), a = route.angle(s), d = (x - p.x) * Math.cos(a) - (z - p.z) * Math.sin(a), k = s - t.middle;
  return covers.some((h) => k > h.s[0] - 1.5 && k < h.s[1] + 1.5 && d > h.d[0] - 1.5 && d < h.d[1] + 1.5);
}));
/** (x, z) が、街のデータの建物を除いて駅舎を建てる所 (駅のデータの razed) か。 */
export const razed = (rides, x, z, key = "razed") => rides.some(({ route, lines }) => lines.stations.some((t) => {
  if (!t[key]) return false;
  const o = route.at(t.middle);
  if (Math.hypot(o.x - x, o.z - z) > 90) return false;
  const s = route.nearest(x, z), p = route.at(s), a = route.angle(s), d = (x - p.x) * Math.cos(a) - (z - p.z) * Math.sin(a), k = s - t.middle;
  return t[key].some(([x0, x1, z0, z1]) => d > x0 && d < x1 && k > z0 && k < z1);
}));
/** (x, z) が、駅舎の下になる所 (駅のデータの built)。街の道路は、ここを通さない。 */
export const built = (rides, x, z) => razed(rides, x, z, "built");
/** 見ている所に近い駅を組み立て、遠い駅を片付ける。組み立てた駅は、南武線の駅と一緒に town.platforms に入れる。 */
export class Halts {
  constructor(world, rides, town, build, dispose) {
    this.list = rides.flatMap((ride) => ride.lines.stations.map((station) => ({ ride, station, key: `${ride.id} ${station.i}`, ...ride.route.at(station.middle) })));
    Object.assign(this, { world, rides, town, build, dispose });
  }
  /** 足りない駅を1つ作ったら true。 */
  update({ x, z }) {
    const { platforms, land, minutes } = this.town;
    for (const { ride, station, key, x: sx, z: sz } of this.list) {
      const near = Math.hypot(sx - x, sz - z) < SHOWN, group = platforms.get(key), { stations, look } = ride.lines;
      if (!near && group) { this.dispose(group); platforms.delete(key); }
      if (near && group?.userData.later) { if (group.userData.later.next().done) delete group.userData.later; return true; }
      if (!near || group) continue;
      const made = this.build(ride.route, ride.lines, minutes, station, stations[station.i - 1]?.name ?? look.ends[0], stations[station.i + 1]?.name ?? look.ends[1], land);
      made.userData.halt = { ride, station };
      platforms.set(key, made);
      this.world.add(made);
      return true;
    }
    return false;
  }
  /** (x, z) が、駅のホームか駅舎にかかるか。 */
  covers(x, z) {
    return razed(this.rides, x, z) || this.list.some(({ ride, station, x: sx, z: sz }) => {
      if (Math.hypot(sx - x, sz - z) > 240) return false;
      const { route, lines } = ride, s = route.nearest(x, z), p = route.at(s), a = route.angle(s), d = (x - p.x) * Math.cos(a) - (z - p.z) * Math.sin(a), k = s - station.middle;
      return station.platforms.some((q) => k > q.from - 3 && k < q.to + 3 && d < lines.edge(q.left, s) + 2 && d > lines.edge(q.right, s) - 2)
        || (station.halls ?? []).some((h) => !h.elsewhere && k > h.s[0] - 2 && k < h.s[1] + 2 && d > h.d[0] - 2 && d < h.d[1] + 2);
    });
  }
}
