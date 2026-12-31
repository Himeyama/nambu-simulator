// 南武線・京浜東北線・横須賀線・京浜電鉄の車内の、ドアの上。駅の案内の画面を2つ並べ、片方を日本語、もう片方を英語にして入れ替え、その右に非常用ドアコックのふたを付ける。
// 並び方と画面の割り付けは、E233系・E235系・京浜電鉄の車内の写真から測った。京浜電鉄の画面の絵は keikyu.js にある。
import * as THREE from "three";
import { PANEL, STOPS, guideKeikyu } from "./keikyu.js?v=90";
import { NAMES } from "./scenery.js?v=90";

const FOOT = [1.325, 2.872], HEAD = [1.12, 3.126], BACK = 1.375; // 斜めのふたの、下の端と上の端の [x, y]。x は車両の中心から
const SLOPE = Math.hypot(HEAD[0] - FOOT[0], HEAD[1] - FOOT[1]), HALF = 0.72; // ふたの斜めの長さと、幅の半分 (m)
const GUIDES = [-0.43, 0.06], COCK = 0.5, MIDDLE = SLOPE * 0.52; // 画面の大きさと、ドアの中心から右への位置 (m)
const SLIM = 0.9545, PAIR = [-0.195, 0.195]; // 京急の車体の、幅の比と、画面の位置
const GOTHIC = '"BIZ UDPGothic", "Yu Gothic", sans-serif', LATIN = "Arial, sans-serif";
const W = 835, H = 506, FINE = 1.25; // 案内の画面の座標の大きさと、絵の細かさ

const JR = { 東海道線: ["Tōkaidō Line", "#f0862b"], 京浜東北線: ["Keihin-Tōhoku Line", "#1d9fd8"], "南武支線": ["Nambu Branch", "#f2c500"], 横須賀線: ["Yokosuka Line", "#2458b8"], 湘南新宿ライン: ["Shōnan-Shinjuku Line", "#d9622b"], 京王相模原線: ["Keiō Sagamihara Line"], 京王線: ["Keiō Line"], 武蔵野線: ["Musashino Line", "#ee7a22"], 中央線: ["Chūō Line", "#ee7a22"], 青梅線: ["Ōme Line", "#ee7a22"], 多摩モノレール: ["Tama Monorail"], 小田急線: ["Odakyū Line"], 東急東横線: ["Tōkyū Tōyoko Line"], 東急目黒線: ["Tōkyū Meguro Line"], 東急田園都市線: ["Tōkyū Den-en-toshi Line"], 東急大井町線: ["Tōkyū Ōimachi Line"] };
const CHANGES = { 川崎: ["東海道線", "京浜東北線"], 尻手: ["南武支線"], 武蔵小杉: ["横須賀線", "湘南新宿ライン", "東急東横線", "東急目黒線"], 武蔵溝ノ口: ["東急田園都市線", "東急大井町線"], 登戸: ["小田急線"], 稲田堤: ["京王相模原線"], 府中本町: ["武蔵野線"], 分倍河原: ["京王線"], 立川: ["中央線", "青梅線", "多摩モノレール"] };
// 運転する区間より先の駅。登戸からのおよその分
const BEYOND = [["中野島", "Nakanoshima", 2], ["稲田堤", "Inadazutsumi", 4], ["矢野口", "Yanokuchi", 6], ["稲城長沼", "Inagi-Naganuma", 9], ["南多摩", "Minami-Tama", 11], ["府中本町", "Fuchūhommachi", 14], ["分倍河原", "Bubaigawara", 16], ["西府", "Nishifu", 18], ["谷保", "Yaho", 21], ["矢川", "Yagawa", 23], ["西国立", "Nishi-Kunitachi", 25], ["立川", "Tachikawa", 28]];

const screen = (width, height) => {
  const canvas = Object.assign(document.createElement("canvas"), { width, height }), map = new THREE.CanvasTexture(canvas);
  Object.assign(map, { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 });
  return { canvas, map, material: new THREE.MeshBasicMaterial({ map, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, color: new THREE.Color().setScalar(0.92) }) };
};
const write = (g, text, x, y, font, fill, align = "left", width) => { Object.assign(g, { font, fillStyle: fill, textAlign: align, textBaseline: "middle" }); g.fillText(text, x, y, width); };
const shape = (g, points, fill) => { g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = fill; g.fill(); };
const box = (g, x, y, w, h, r, fill) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); };
/** 文字を [from, to] に均等に散らして書く。 */
const spread = (g, text, from, to, y, font, fill) => [...text].forEach((c, i, all) => write(g, c, all.length < 2 ? (from + to) / 2 : from + ((to - from) * i) / (all.length - 1), y, font, fill, "center"));

/** 左半分がドアコックの説明、右半分がスピーカーの穴。 */
function labels() {
  const s = screen(512, 256), g = s.canvas.getContext("2d"), red = "#d2483f";
  box(g, 4, 4, 248, 248, 14, "#dedacd");
  write(g, "非常用ドアコック", 128, 38, `bold 26px ${GOTHIC}`, red, "center", 220);
  ["中のハンドルを手前に引くと、", "ドアは手で開けられます。", "危険ですから、非常のとき以外は", "外に出ないでください。"].forEach((t, i) => write(g, t, 24, 80 + i * 23, `15px ${GOTHIC}`, "#4d4a44", "left", 208));
  write(g, "Emergency door handle", 128, 184, `bold 15px ${LATIN}`, red, "center");
  g.strokeStyle = red; g.lineWidth = 3; g.beginPath(); g.moveTo(112, 206); g.lineTo(144, 206); g.lineTo(128, 232); g.closePath(); g.stroke();
  g.fillStyle = "#4b4a46";
  for (let i = 0; i < 6; i++) for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(284 + i * 40, 28 + k * 40, 8, 0, 7); g.fill(); }
  s.map.needsUpdate = true;
  return s;
}

/** 南武線の画面。info は { list: [{ name, roman, minutes }], at: いまの駅か次の駅の番号, stopped, soon, english, time, car }。 */
function guide(g, { list, at, stopped, soon, english, time, car }) {
  g.setTransform(FINE, 0, 0, FINE, 0, 0);
  g.fillStyle = "#dfe4f3"; g.fillRect(0, 0, W, H);
  g.fillStyle = "#38383a"; g.fillRect(0, 0, W, 171);
  shape(g, [[0, 0], [220, 0], [237, 85], [215, 171], [0, 171]], "#e3b012");
  box(g, 10, 12, 195, 56, 5, "#f4f4f2");
  const last = list.at(-1);
  if (english) {
    write(g, "Local", 107, 42, `bold 46px ${LATIN}`, "#2c2c2e", "center", 186);
    write(g, "For", 16, 94, `bold 23px ${LATIN}`, "#2c2616");
    write(g, last.roman, 113, 130, `bold 38px ${LATIN}`, "#2c2616", "center", 194);
  } else {
    write(g, "各駅停車", 107, 41, `bold 45px ${GOTHIC}`, "#2c2c2e", "center", 186);
    spread(g, last.name, 58, 154, 113, `bold 37px ${GOTHIC}`, "#2c2616");
    write(g, "ゆき", 210, 149, `bold 20px ${GOTHIC}`, "#2c2616", "right");
  }
  write(g, english ? (stopped ? "Now at" : soon ? "Arriving at" : "Next") : stopped ? "ただいま" : soon ? "まもなく" : "次は", 250, 26, `bold 29px ${english ? LATIN : GOTHIC}`, "#f2f2f0");
  write(g, english ? "Time" : "現在時刻", 625, 26, `21px ${english ? LATIN : GOTHIC}`, "#c9c9c7", "right");
  g.fillStyle = "#d9dbe2"; g.fillRect(630, 12, 78, 28);
  write(g, time, 669, 27, `bold 26px ${LATIN}`, "#2c2c2e", "center");
  box(g, 789, 14, 40, 43, 4, "#f4f4f2");
  write(g, String(car), 809, 37, `bold 38px ${LATIN}`, "#2f6e46", "center");
  write(g, english ? "Car" : "号車", 809, 69, `bold 18px ${english ? LATIN : GOTHIC}`, "#f2f2f0", "center");
  const name = list[at].name, size = Math.min(110, 500 / name.length), room = Math.min(430 - size, size * (name.length < 3 ? 2 : 1.12) * (name.length - 1));
  if (english) write(g, list[at].roman, 512, 112, `bold ${Math.min(96, 960 / list[at].roman.length)}px ${LATIN}`, "#fff", "center", 520);
  else spread(g, name, 520 - room / 2, 520 + room / 2, 110, `bold ${size}px ${GOTHIC}`, "#fff");

  // 8駅ずつ。走っているときは、出た駅を左端に残す
  const now = stopped ? at : Math.max(0, at - 1), first = Math.max(0, Math.min(now, list.length - 8)), X = (i) => 84 + (i - first) * 92, Y = 357;
  const shown = list.slice(first, first + 8), end = X(first + shown.length - 1);
  shape(g, [[38, 330], [end + 72, 330], [end + 86, Y], [end + 72, 384], [38, 384]], "#e3b012");
  if (now > first) { g.fillStyle = "#a7a9b3"; g.fillRect(38, 330, X(now) - 40 - 38, 54); }
  const block = now === first ? 38 : X(now) - 40, tip = X(now) + 33;
  shape(g, [[block, 330], [tip + 4, 330], [tip + 14, Y], [tip + 4, 384], [block, 384]], "#dfe4f3");
  shape(g, [[block, 330], [tip - 6, 330], [tip + 5, Y], [tip - 6, 384], [block, 384]], stopped ? "#d3382f" : "#8c8e99");
  if (!stopped && at > now) for (const k of [0, 11]) shape(g, [[tip + 6 + k, 334], [tip + 12 + k, 334], [tip + 21 + k, Y], [tip + 12 + k, 380], [tip + 6 + k, 380], [tip + 15 + k, Y]], "#d3382f");
  shown.forEach((t, k) => {
    const i = first + k, x = X(i), gone = i < now || (!stopped && i === now), ink = gone ? "#9a9ca6" : "#232325";
    g.fillStyle = "#f7f8fb"; g.beginPath(); g.arc(x, Y, i <= now ? 10 : 23, 0, 7); g.fill();
    if (i > now) write(g, String(t.minutes), x, Y + 1, `bold 27px ${LATIN}`, "#232325", "center");
    if (english) {
      const [one, two] = t.roman.split(/(?<=-)/);
      g.save(); g.translate(x - (two ? 12 : 0), 318); g.rotate(-1.09);
      write(g, one, 0, 0, `bold 26px ${LATIN}`, ink, "left", 150);
      if (two) write(g, two, 14, 25, `bold 26px ${LATIN}`, ink, "left", 140);
      g.restore();
    } else {
      const n = t.name.length, high = Math.min(34, 132 / n), top = 190 + high / 2, low = 322 - high / 2;
      [...t.name].forEach((c, m) => write(g, c, x, n < 2 ? (top + low) / 2 : top + ((low - top) * m) / (n - 1), `bold ${Math.min(34, high * 1.05)}px ${GOTHIC}`, ink, "center"));
    }
    (CHANGES[t.name] ?? []).forEach((line, m) => {
      const [roman, color] = JR[line], y = 409 + m * 19, left = Math.min(x - 44, W - 150);
      if (color) { g.fillStyle = color; g.fillRect(left, y - 7, 13, 13); }
      else { box(g, left, y - 7, 13, 13, 2, "#38383a"); g.fillStyle = "#dfe4f3"; g.fillRect(left + 3, y - 4, 7, 4); g.fillRect(left + 3, y + 2, 2, 2); g.fillRect(left + 8, y + 2, 2, 2); }
      write(g, english ? roman : line, left + 17, y, `bold 14px ${english ? LATIN : GOTHIC}`, "#33343a", "left", CHANGES[shown[k + 1]?.name] ? 73 : 130);
    });
  });
  if (now < first + shown.length - 1) write(g, english ? "(min)" : "(分)", end + 25, 374, `bold 14px ${english ? LATIN : GOTHIC}`, "#232325", "left");
  write(g, english ? "Times do not include transfers or waiting, and may vary by train." : "のりかえ、待ち合わせの時間は含まれません。電車により多少時間が異なります。", W - 10, 494, `11px ${english ? LATIN : GOTHIC}`, "#55565e", "right");
}

// ---------- 京浜東北線 ----------
const BLUE = "#00a3cd", WIDE = 1373, TALL = 772;
// 大船から大宮へ [番号, 駅名, 川崎からのおよその分, のりかえ]。使うのは、運転する区間から8駅先まで
const KEIHIN = [["08", "山手", 23], ["09", "石川町", 21], ["10", "関内", 19, ["ブルーライン"]], ["11", "桜木町", 17, ["ブルーライン"]], ["12", "横浜", 14, ["東海道線", "横須賀線", "湘南新宿ライン", "東急東横線", "京浜電鉄", "相鉄線", "ブルーライン"]], ["13", "東神奈川", 10, ["横浜線"]], ["14", "新子安", 7], ["15", "鶴見", 4, ["鶴見線"]], ["16", "川崎", 0, ["東海道線", "南武線"]], ["17", "蒲田", 4, ["東急多摩川線", "東急池上線"]], ["18", "大森", 7], ["19", "大井町", 10, ["東急大井町線", "りんかい線"]], ["20", "品川", 14, ["東海道・山陽新幹線", "山手線", "東海道線", "横須賀線", "京浜電鉄"]], ["21", "高輪ゲートウェイ", 16, ["山手線"]], ["22", "田町", 18, ["山手線"]], ["23", "浜松町", 20, ["山手線", "東京モノレール", "都営大江戸線"]], ["24", "新橋", 22, ["銀座線", "都営浅草線", "ゆりかもめ"]]];
const MARKS = { 東海道線: ["JT", "#f0862b"], 横須賀線: ["JO", "#2458a8"], 湘南新宿ライン: ["JS", "#d9402b"], 横浜線: ["JH", "#6fb93f"], 鶴見線: ["JI", "#d9b400"], 南武線: ["JN", "#e3b012"], 山手線: ["JY", "#7fbf3f"], 東京モノレール: ["MO", "#24509a"], ブルーライン: ["B", "#1767b0", true], りんかい線: ["R", "#1f6fa8", true], 都営大江戸線: ["E", "#b0256b", true], 銀座線: ["G", "#ee8a1d", true], 都営浅草線: ["A", "#d7387d", true], "東海道・山陽新幹線": ["", "#2f86d0", false], 京葉線: ["JE", "#c9252f"], "中央・総武線": ["JB", "#e8c500"], 丸ノ内線: ["M", "#e0322d", true], 半蔵門線: ["Z", "#8a78b8", true], 都営新宿線: ["S", "#7aab33", true] }; // [記号, 色, 丸いか]。無い路線は電車の印

// 英語の表示
const ROMAN = { 大船: "Ōfuna", 大宮: "Ōmiya", 山手: "Yamate", 石川町: "Ishikawachō", 関内: "Kannai", 桜木町: "Sakuragichō", 横浜: "Yokohama", 東神奈川: "Higashi-Kanagawa", 新子安: "Shin-Koyasu", 鶴見: "Tsurumi", 川崎: "Kawasaki", 蒲田: "Kamata", 大森: "Ōmori", 大井町: "Ōimachi", 品川: "Shinagawa", 高輪ゲートウェイ: "Takanawa Gateway", 田町: "Tamachi", 浜松町: "Hamamatsuchō", 新橋: "Shimbashi", 逗子: "Zushi", 鎌倉: "Kamakura", 北鎌倉: "Kita-Kamakura", 戸塚: "Totsuka", 東戸塚: "Higashi-Totsuka", 保土ケ谷: "Hodogaya", 新川崎: "Shin-Kawasaki", 武蔵小杉: "Musashi-Kosugi", 西大井: "Nishi-Ōi", 東京: "Tōkyō", 新日本橋: "Shin-Nihombashi", 馬喰町: "Bakurochō", 錦糸町: "Kinshichō", 千葉: "Chiba" };
const LINES = { ...Object.fromEntries(Object.entries(JR).map(([name, [roman]]) => [name, roman])), 南武線: "Nambu Line", ブルーライン: "Blue Line", 京浜電鉄: "Keihin Electric Railway", 相鉄線: "Sōtetsu Line", 横浜線: "Yokohama Line", 鶴見線: "Tsurumi Line", 東急多摩川線: "Tōkyū Tamagawa Line", 東急池上線: "Tōkyū Ikegami Line", りんかい線: "Rinkai Line", "東海道・山陽新幹線": "Shinkansen", 山手線: "Yamanote Line", 東京モノレール: "Tokyo Monorail", 都営大江戸線: "Ōedo Line", 銀座線: "Ginza Line", 都営浅草線: "Asakusa Line", ゆりかもめ: "Yurikamome", 江ノ島電鉄線: "Enoden Line", 湘南モノレール: "Shōnan Monorail", 京葉線: "Keiyō Line", 丸ノ内線: "Marunouchi Line", 半蔵門線: "Hanzōmon Line", 都営新宿線: "Shinjuku Line", "中央・総武線": "Chūō-Sōbu Line" };

const side = (no) => (Number(no) > 16 ? 1 : -1); // 川崎より東京寄りか
/** 京浜東北線の画面。上に行先と次の駅を交互に、下に駅と所要時間を、進む向きに並べる。 */
function guideKeihin(g, { list, at, stopped, soon, page, english, time, bound, car, way }) {
  const D = "#26282a", put = (t, x, y, size, fill, align = "center", width) => write(g, t, x, y, `bold ${size}px ${english ? LATIN : GOTHIC}`, fill, align, width);
  const plate = (x, y, w, text) => { box(g, x, y, w, w, w * 0.12, BLUE); box(g, x + w * 0.09, y + w * 0.09, w * 0.82, w * 0.82, w * 0.05, "#f5f7f8"); write(g, "JK", x + w / 2, y + w * 0.31, `bold ${w * 0.32}px ${LATIN}`, D, "center"); write(g, text, x + w / 2, y + w * 0.66, `bold ${w * 0.43}px ${LATIN}`, D, "center"); };
  g.setTransform(0.76, 0, 0, 0.76, 0, 0);
  const head = g.createLinearGradient(0, 0, 0, 246); head.addColorStop(0, "#87898c"); head.addColorStop(1, "#abadaf");
  g.fillStyle = "#dbdfe1"; g.fillRect(0, 0, WIDE, TALL);
  g.fillStyle = head; g.fillRect(0, 0, WIDE, 246);
  g.fillStyle = "#4d4f52"; g.fillRect(0, 244, WIDE, 4);
  Object.assign(g, { font: `900 66px ${GOTHIC}`, textAlign: "left", textBaseline: "middle", lineJoin: "round", strokeStyle: "#fff", lineWidth: 14 });
  if (english) g.font = `bold 66px ${LATIN}`;
  const kind = english ? "Local" : "各駅停車";
  g.strokeText(kind, 20, 50); put(kind, 20, 50, 66, "#1f4f86", "left");
  g.fillStyle = "#2f3133"; g.fillRect(316, 68, 832, 172);
  g.fillStyle = "#f4f7fa"; g.fillRect(320, 71, 824, 163);
  const [number, name] = page ? list[at] : bound, size = Math.min(125, 640 / name.length), room = Math.min(620 - size, (name.length - 1) * Math.max(size * 1.08, 256 / (name.length - 1 || 1)));
  plate(339, 106, 98, number);
  if (english) {
    put(ROMAN[name], 790, 158, Math.min(118, 1250 / ROMAN[name].length), "#1c5a22", "center", 670);
    put(page ? (stopped ? "Now at" : soon ? "Arriving at" : "Next") : "For", 300, 160, 50, "#1d1f20", "right", 285);
  } else {
    spread(g, name, 785 - room / 2, 785 + room / 2, 156, `bold ${size}px ${GOTHIC}`, "#1c5a22");
    if (page) put(stopped ? "ただいま" : soon ? "まもなく" : "次は", 300, 160, 50, "#1d1f20", "right"); else put("行", 1184, 200, 58, "#1d1f20");
  }
  box(g, 1272, 17, 85, 84, 9, "#e9eef4"); write(g, String(car), 1314, 61, `bold 66px ${LATIN}`, D, "center", 78);
  put(english ? "Car" : "号車", 1326, 122, 27, D); put(english ? "Time" : "現在時刻", 1293, 172, 27, D);
  box(g, 1227, 190, 133, 52, 9, "#e9eef4"); write(g, time, 1293, 218, `bold 42px ${LATIN}`, D, "center", 122);

  const M = (x) => (way > 0 ? x : WIDE - x), now = stopped ? at : Math.max(0, at - 1), first = Math.max(0, Math.min(now, list.length - 8)), X = (i) => M(1209 - (i - first) * 149);
  shape(g, [[WIDE, 481], [47, 481], [17, 512], [47, 543], [WIDE, 543]].map(([x, y]) => [M(x), y]), BLUE);
  put(english ? "(min)" : "(分)", M(1303), 514, 29, "#fff");
  const here = 1209 - (now - first + (stopped || at === now ? 0 : 0.5)) * 149;
  shape(g, [[here + 40, 482], [here - 12, 482], [here - 40, 512], [here - 12, 542], [here + 40, 542]].map(([x, y]) => [M(x), y]), "#143f12");
  shape(g, [[here + 34, 487], [here - 10, 487], [here - 33, 512], [here - 10, 537], [here + 34, 537]].map(([x, y]) => [M(x), y]), "#4f9a1c");
  list.slice(first, first + 8).forEach(([no, title, , lines = [], minutes], k) => {
    const i = first + k, x = X(i), ink = i < now || (!stopped && i === now) ? "#8b8f92" : "#17191a";
    const column = (text, cx, top, bottom, most) => { const n = text.length, s = Math.min(most, ((bottom - top) / n) * 1.02); [...text].forEach((c, m) => { const y = n < 2 ? (top + bottom) / 2 : top + s / 2 + ((bottom - top - s) * m) / (n - 1); if (c === "ー") { g.save(); g.translate(cx, y); g.rotate(Math.PI / 2); put(c, 0, 0, s, ink); g.restore(); } else put(c, cx, y, s, ink); }); };
    if (english) {
      const words = ROMAN[title].length > 11 ? ROMAN[title].split(/(?<=[- ])/) : [ROMAN[title]];
      g.save(); g.translate(x - (words.length > 1 ? 22 : 4), 446); g.rotate(-1.05);
      words.forEach((word, m) => put(word.trim(), m * 18, m * 36, 36, ink, "left", 200 - m * 14));
      g.restore();
    } else if (title === "高輪ゲートウェイ") { column("高輪", x + 27, 295, 452, 50); column("ゲートウェイ", x - 25, 262, 452, 42); } else column(title, x, 295, 452, 50);
    write(g, `JK-${no}`, x, 469, `bold 27px ${LATIN}`, ink, "center");
    if (i > now) { g.fillStyle = "#f4f7fa"; g.fillRect(x - 39, 487, 78, 50); write(g, String(minutes), x, 514, `bold 45px ${LATIN}`, "#141516", "center"); }
    lines.forEach((line, m) => {
      const [mark, color, round] = MARKS[line] ?? [], y = 563 + m * 27, left = Math.min(x - 74, WIDE - 150);
      if (round) { g.beginPath(); g.arc(left + 11, y, 11, 0, 7); g.fillStyle = color; g.fill(); write(g, mark, left + 11, y + 1, `bold 13px ${LATIN}`, "#fff", "center"); }
      else if (mark) { box(g, left, y - 11, 22, 22, 3, color); box(g, left + 2, y - 9, 18, 18, 1, "#f5f7f8"); write(g, mark, left + 11, y + 1, `bold 12px ${LATIN}`, D, "center"); }
      else { box(g, left, y - 11, 22, 22, 3, color ?? D); box(g, left + 5, y - 7, 12, 11, 2, "#f5f7f8"); g.fillStyle = color ?? D; g.fillRect(left + 7, y - 5, 8, 4); g.fillStyle = "#f5f7f8"; g.fillRect(left + 5, y + 6, 12, 2); }
      put(english ? LINES[line] : line, left + 26, y, english ? 20 : 23, D, "left", 122);
    });
  });
  put(english ? "Times do not include transfers or waiting, and may vary by train." : "のりかえ、待合せ時間は含まれません。電車により多少時間が異なります。", 1345, 753, 21, "#2c2e30", "right");
}

// ---------- 横須賀線 ----------
const NAVY = "#1c46c4", BROAD = 1076, LOW = 605;
// 逗子から錦糸町へ [番号, 駅名, 新川崎からのおよその分, のりかえ]
const YOKOSUKA = [["06", "逗子", -40, ["京浜電鉄"]], ["07", "鎌倉", -35, ["江ノ島電鉄線"]], ["08", "北鎌倉", -32], ["09", "大船", -28, ["東海道線", "京浜東北線", "湘南モノレール"]], ["10", "戸塚", -22, ["東海道線", "ブルーライン"]], ["11", "東戸塚", -18], ["12", "保土ケ谷", -13], ["13", "横浜", -9, ["東海道線", "京浜東北線", "横浜線", "東急東横線", "京浜電鉄", "相鉄線", "ブルーライン"]], ["14", "新川崎", 0], ["15", "武蔵小杉", 3, ["南武線", "湘南新宿ライン", "東急東横線", "東急目黒線"]], ["16", "西大井", 7, ["湘南新宿ライン"]], ["17", "品川", 11, ["東海道・山陽新幹線", "山手線", "京浜東北線", "東海道線", "京浜電鉄"]], ["18", "新橋", 16, ["山手線", "京浜東北線", "銀座線", "都営浅草線", "ゆりかもめ"]], ["19", "東京", 19, ["東海道・山陽新幹線", "山手線", "中央線", "京葉線", "丸ノ内線"]], ["20", "新日本橋", 22, ["銀座線", "半蔵門線"]], ["21", "馬喰町", 24, ["都営新宿線"]], ["22", "錦糸町", 27, ["中央・総武線", "半蔵門線"]]];

/** 横須賀線（E235系）の画面。進む先を左へ並べ、いまの場所を赤で示す。割り付けは、車内の写真から測った。 */
function guideYokosuka(g, { list, at, stopped, soon, english, time, bound, car }) {
  const face = english ? LATIN : GOTHIC, put = (t, x, y, size, fill, align = "center", width) => write(g, t, x, y, `bold ${size}px ${face}`, fill, align, width);
  const plate = (x, y, w, no) => { box(g, x, y, w, w, w * 0.08, NAVY); box(g, x + w * 0.09, y + w * 0.09, w * 0.82, w * 0.82, w * 0.03, "#eef0fa"); write(g, "JO", x + w / 2, y + w * 0.32, `bold ${w * 0.34}px ${LATIN}`, "#1b1c20", "center"); write(g, no, x + w / 2, y + w * 0.66, `bold ${w * 0.42}px ${LATIN}`, "#1b1c20", "center"); };
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = "#d9dcee"; g.fillRect(0, 0, BROAD, LOW);
  g.fillStyle = "#2a2a2c"; g.fillRect(0, 0, BROAD, 180);
  g.fillStyle = NAVY; g.fillRect(258, 0, 44, 170);
  box(g, 16, 10, 225, 45, 3, "#dfe0ee");
  const white = "#eceefa";
  if (english) {
    put("Local", 128, 34, 38, "#2a2a2c");
    put("For", 18, 82, 24, white, "left");
    put(ROMAN[bound], 128, 124, 42, white, "center", 220);
  } else {
    spread(g, "普通", 88, 169, 34, `900 40px ${GOTHIC}`, "#2a2a2c");
    spread(g, bound, 78, 178, 108, `bold 48px ${GOTHIC}`, white);
    put("ゆき", 241, 158, 25, white, "right");
  }
  put(english ? (stopped ? "Now at" : soon ? "Arriving at" : "Next") : stopped ? "ただいま" : soon ? "まもなく" : "次は", 318, 24, 34, white, "left");
  write(g, time, 918, 25, `40px ${LATIN}`, white, "right");
  write(g, String(car), 1045, 27, `42px ${LATIN}`, "#b9bac6", "center");
  put(english ? "Car" : "号車", 1045, 60, 18, "#b9bac6");
  const [no, name] = list[at];
  plate(320, 81, 89, no);
  if (english) put(ROMAN[name], 720, 116, Math.min(104, 1010 / ROMAN[name].length), white, "center", 580);
  else { const size = Math.min(118, 540 / name.length), room = Math.min(516 - size, size * 1.7 * (name.length - 1)); spread(g, name, 720 - room / 2, 720 + room / 2, 114, `bold ${size}px ${GOTHIC}`, white); }

  // 8駅ずつ。走っているときは、出た駅を右端に残し、赤い印を次の駅との間へ進める
  const now = stopped ? at : Math.max(0, at - 1), first = Math.max(0, Math.min(now, list.length - 8)), X = (i) => 950 - (i - first) * 117.9, Y = 426, shown = list.slice(first, first + 8), end = X(first + shown.length - 1);
  shape(g, [[1004, 395], [end - 89, 395], [end - 103, Y], [end - 89, 457], [1004, 457]], NAVY);
  if (now > first) { g.fillStyle = "#a3a6b8"; g.fillRect(X(now) + 54, 395, 1004 - X(now) - 54, 62); }
  const tail = X(now) + 54, tip = X(now) - (stopped || at === now ? 38 : 54);
  shape(g, [[tail, 395], [tip, 395], [tip - 15, Y], [tip, 457], [tail, 457]], "#eef0fa");
  shape(g, [[tail, 395], [tip + 7, 395], [tip - 7, Y], [tip + 7, 457], [tail, 457]], "#b3122f");
  shown.forEach(([number, title, , lines = [], minutes], k) => {
    const i = first + k, x = X(i), gone = i < now || (!stopped && i === now && at > now), ink = gone ? "#8f92a2" : "#1b1c20";
    g.fillStyle = "#f4f5fd"; g.beginPath(); g.arc(x, Y, i <= now ? 12 : 26, 0, 7); g.fill();
    if (i > now) write(g, String(minutes), x, Y + 1, `bold 35px ${LATIN}`, "#1b1c20", "center", 44);
    if (english) {
      const words = ROMAN[title].length > 11 ? ROMAN[title].split(/(?<=[- ])/) : [ROMAN[title]];
      g.save(); g.translate(x - (words.length > 1 ? 18 : 4), 384); g.rotate(-1.05);
      words.forEach((word, m) => put(word.trim(), m * 16, m * 32, 32, ink, "left", 190 - m * 14));
      g.restore();
    } else {
      const n = title.length, size = Math.min(46, 178 / n);
      [...title].forEach((c, m) => put(c, x, 210 + size / 2 + ((175 - size) * m) / (n - 1), size, ink));
    }
    plate(x - 13.5, 462, 27, number);
    lines.forEach((line, m) => {
      const y = 498 + m * 13.8, [, color] = MARKS[line] ?? JR[line] ?? [], left = x - 48;
      box(g, left, y - 6, 12, 12, 2, color ?? "#2a2a2c");
      if (!color) { g.fillStyle = "#eef0fa"; g.fillRect(left + 3, y - 4, 6, 4); g.fillRect(left + 3, y + 2, 6, 1.5); }
      put(english ? LINES[line] : line, left + 15, y + 0.5, 13, "#24252b", "left", 100);
    });
  });
  if (now < first + shown.length - 1) put(english ? "min" : "分", end + 45, Y + 1, 22, white);
  put(english ? "Times do not include transfers or waiting, and may vary by train." : "のりかえ、待合せ時間は含まれません。電車により多少時間が異なります。", 1066, 594, 12, "#33343c", "right");
}

/** 形をためて、1つにまとめる。右へ u、斜めのふたに沿って上へ v、手前へ w (m)。 */
class Sheet {
  position = []; normal = []; color = []; uv = [];
  /** 4点 [u, v, w]（左下から左回り）の面。place は、点を車両の座標に直す関数。 */
  quad(place, points, tint = "#ffffff", [u0, v0, u1, v1] = [0, 0, 1, 1]) {
    const p = points.map(place), n = p[1].clone().sub(p[0]).cross(p[3].clone().sub(p[0])).normalize(), c = new THREE.Color(tint), uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    for (const i of [0, 1, 2, 0, 2, 3]) { this.position.push(...p[i]); this.normal.push(...n); this.color.push(c.r, c.g, c.b); this.uv.push(...uv[i]); }
  }
  flat(place, u, v, w, width, height, tint, uv) { this.quad(place, [[u - width / 2, v - height / 2, w], [u + width / 2, v - height / 2, w], [u + width / 2, v + height / 2, w], [u - width / 2, v + height / 2, w]], tint, uv); }
  /** 手前へ from〜to だけ出っ張る箱。裏は作らない。 */
  box(place, u, v, from, to, width, height, tint) {
    const [l, r, b, t] = [u - width / 2, u + width / 2, v - height / 2, v + height / 2];
    this.flat(place, u, v, to, width, height, tint);
    for (const [p, q] of [[[l, b], [r, b]], [[r, b], [r, t]], [[r, t], [l, t]], [[l, t], [l, b]]]) this.quad(place, [[...p, from], [...q, from], [...q, to], [...p, to]], tint);
  }
  mesh(material) {
    const g = new THREE.BufferGeometry();
    for (const [name, n] of [["position", 3], ["normal", 3], ["color", 3], ["uv", 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(this[name], n));
    return new THREE.Mesh(g, material);
  }
}

export class DoorHeads {
  /** cars は [{ node }]、doorsOf(car) はその車両のドアの前後の位置、id は路線（"nambu"・"keihin"・"yokosuka"・"keikyu"）。 */
  constructor(cars, doorsOf, id) {
    this.id = id;
    const east = id === "keikyu", at = east ? PAIR : GUIDES, slim = ([x, y]) => [east ? x * SLIM : x, y], foot = slim(FOOT), head = slim(HEAD), [back] = slim([BACK, 0]);
    this.screens = at.map(() => (east ? screen(...PANEL) : id === "keihin" ? screen(WIDE * 0.76, TALL * 0.76) : id === "yokosuka" ? screen(BROAD, LOW) : screen(W * FINE, H * FINE))); // 左と右
    const SCREEN = east ? [0.37, 0.218] : [0.35, id === "nambu" ? 0.212 : 0.197]; // 画面の大きさ (m)
    this.key = "";
    let inner = null;
    cars[0].node.traverse((o) => { if (o.isMesh && o.material.name === "interior") inner = o.material; });
    const notes = east ? null : labels(), WALL = "#e9e6da";
    this.meshes = cars.flatMap(({ node }, car) => {
      const shell = new Sheet(), guides = at.map(() => new Sheet()), cards = new Sheet();
      for (const side of [1, -1]) for (const z of doorsOf(car)) {
        const [dx, dy] = [(head[0] - foot[0]) / SLOPE, (head[1] - foot[1]) / SLOPE];
        const place = ([u, v, w]) => new THREE.Vector3(side * (foot[0] + dx * v - dy * w), FOOT[1] + dy * v + dx * w, z + side * u);
        const raw = (x, y, u) => new THREE.Vector3(side * x, y, z + side * u);
        shell.flat(place, 0, SLOPE / 2, 0, HALF * 2, SLOPE, WALL);
        shell.quad(([x, y, u]) => raw(x, y, u), [[back, FOOT[1], -HALF], [back, FOOT[1], HALF], [...foot, HALF], [...foot, -HALF]], "#cfccc1"); // 下の面
        for (const e of [-1, 1]) shell.quad(([x, y]) => raw(x, y, e * HALF), [[...foot], [back, FOOT[1]], [back, 3.045], [...head]], WALL);
        for (const [i, u] of at.entries()) {
          shell.box(place, u, MIDDLE, 0, 0.004, SCREEN[0] + 0.012, SCREEN[1] + 0.012, "#17181a");
          guides[i].flat(place, u, MIDDLE, 0.0055, ...SCREEN);
        }
        for (const u of [-HALF + 0.03, HALF - 0.045]) shell.flat(place, u, 0.05, 0.002, 0.014, 0.014, "#6f6f6c"); // 錠
        if (east) continue;
        // 非常用ドアコックのふた。黒いすき間から浮いた箱で、下が手をかける厚い縁になる
        shell.flat(place, COCK, MIDDLE, 0.002, 0.268, 0.238, "#26272a");
        shell.box(place, COCK, MIDDLE, 0, 0.022, 0.256, 0.226, "#efece1");
        shell.box(place, COCK, MIDDLE - 0.093, 0.02, 0.03, 0.256, 0.04, "#e6e3d8");
        cards.flat(place, COCK, MIDDLE + 0.022, 0.0235, 0.128, 0.128, "#fff", [0, 0, 0.5, 1]);
        cards.flat(place, (GUIDES[0] + GUIDES[1]) / 2, MIDDLE - 0.07, 0.0015, 0.042, 0.042, "#fff", [0.5, 0, 1, 1]);
      }
      const list = [shell.mesh(inner), ...guides.map((sheet, i) => sheet.mesh(this.screens[i].material)), ...(east ? [] : [cards.mesh(notes.material)])];
      for (const mesh of list) { mesh.visible = false; node.add(mesh); }
      return list;
    });
  }
  show(on) { if (on !== this.on) for (const mesh of this.meshes) mesh.visible = on; this.on = on; }
  /** 画面を描き替える。stations は進む順の駅、minutes(i) はその駅までの分、way は 1 が川崎方面。 */
  update({ stations, minutes, at, stopped, soon, time, way, car, seconds }) {
    if (this.id === "keihin") {
      const all = way > 0 ? [...KEIHIN].reverse() : KEIHIN, start = all.findIndex(([, name]) => name === stations[0].name), here = all.findIndex(([, name]) => name === stations[at].name), rest = stopped ? 0 : minutes(at);
      const list = all.slice(start).map(([no, name, far, lines]) => [no, name, far, lines, Math.max(1, Math.round(rest + Math.abs(far * side(no) - all[here][2] * side(all[here][0]))))]);
      return this.#draw(guideKeihin, { list, at: here - start, stopped, soon, page: Math.floor(seconds / 8) % 2 === 1, time, bound: way > 0 ? ["01", "大船"] : ["47", "大宮"], car, way }, Math.floor(seconds / 16) % 2);
    }
    if (this.id === "keikyu") {
      const all = way > 0 ? STOPS : [...STOPS].reverse(), find = (station) => all.findIndex(([, name]) => name === station.name), start = find(stations[0]);
      return this.#draw(guideKeikyu, { list: all.slice(start), at: find(stations[at]) - start, stopped, soon, car }, 0);
    }
    if (this.id === "yokosuka") {
      const all = way > 0 ? YOKOSUKA : [...YOKOSUKA].reverse(), find = (station) => all.findIndex(([, name]) => name === station.name), start = find(stations[0]), here = find(stations[at]), rest = stopped ? 0 : minutes(at);
      const list = all.slice(start).map(([no, name, far, lines]) => [no, name, far, lines, Math.max(1, Math.round(rest + Math.abs(far - all[here][2])))]);
      return this.#draw(guideYokosuka, { list, at: here - start, stopped, soon, time, bound: way > 0 ? "千葉" : "逗子", car }, Math.floor(seconds / 8) % 2);
    }
    const list = stations.map(({ name }, i) => ({ name, roman: NAMES[name][2], minutes: Math.max(1, Math.round(minutes(i))) }));
    if (way < 0) { const last = list.at(-1).minutes; list.push(...BEYOND.map(([name, roman, more]) => ({ name, roman, minutes: (at === stations.length - 1 && stopped ? 0 : last) + more }))); }
    this.#draw(guide, { list, at, stopped, soon, time, car }, Math.floor(seconds / 8) % 2);
  }
  /** 中身が変わったときだけ描く。英語にするのは、turn が 0 なら右、1 なら左の画面。 */
  #draw(paint, info, turn) {
    const key = JSON.stringify([info, turn]);
    if (key === this.key) return;
    this.key = key;
    this.screens.forEach(({ canvas, map }, i) => {
      paint(canvas.getContext("2d"), { ...info, english: i !== turn, page: i });
      map.needsUpdate = true;
    });
  }
}
