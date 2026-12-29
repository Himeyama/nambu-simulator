// 京浜電鉄（京急川崎〜京急鶴見）の駅名標・番線の案内・入口の看板と、車内のドアの上の画面。会社の標章は入れない。
import * as THREE from "three";

const NAVY = "#1d2078", BACK = "#17154c", AZURE = "#2f8fe6", GOTHIC = '"BIZ UDPGothic", "Yu Gothic", sans-serif', LATIN = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';

/** 駅名標。紺の地に白い文字で、番号は青い縁の白い丸。下の段に、進む向きの隣の駅を矢印と一緒に書く。割り付けは、京急川崎駅・京急鶴見駅の写真から測った。引数は scenery.js の stationSign と同じ。 */
export function keikyuSign(name, left, right, forward, { mark, names }) {
  const W = 1360, H = 379, canvas = Object.assign(document.createElement("canvas"), { width: W, height: H }), g = canvas.getContext("2d");
  const write = (text, x, y, font, align = "left", width = 900, fill = "#ffffff") => { Object.assign(g, { font, fillStyle: fill, textAlign: align, textBaseline: "middle" }); g.fillText(text, x, y, width); };
  const wide = (text, font) => { g.font = font; return g.measureText(text).width; };
  const badge = (number, x, y, r) => {
    for (const [size, fill] of [[r, AZURE], [r * 0.87, "#ffffff"]]) { g.fillStyle = fill; g.beginPath(); g.arc(x, y, size, 0, 7); g.fill(); }
    write(mark, x, y - r * 0.44, `bold ${r * 0.42}px ${LATIN}`, "center", r * 2, NAVY);
    write(number, x, y + r * 0.22, `bold ${r * 0.92}px ${LATIN}`, "center", r * 2, NAVY);
  };
  g.fillStyle = BACK; g.fillRect(0, 0, W, H);
  g.fillStyle = AZURE; g.fillRect(0, H * 0.655, W, H * 0.03);
  g.fillStyle = "#ffffff"; g.fillRect(0, H * 0.685, W, H * 0.027);
  const [number, kana, roman, chinese, korean] = names[name], big = `bold 116px ${GOTHIC}`, half = Math.min(620, wide(name, big)) / 2, middle = W * 0.51;
  badge(number, Math.min(W * 0.185, middle - half - 90), H * 0.31, H * 0.155);
  write(kana, middle, H * 0.1, `bold 39px ${GOTHIC}`, "center", 620);
  write(name, middle, H * 0.345, big, "center", 620);
  // ローマ字・中国語・韓国語を、1行に並べて中央に置く
  const words = [[roman, `bold 48px ${LATIN}`, 26], [chinese, `bold 32px "Microsoft YaHei", ${GOTHIC}`, 30], [korean, `bold 32px "Malgun Gothic", ${GOTHIC}`, 0]], sizes = words.map(([text, font]) => wide(text, font));
  let x = middle - (sizes.reduce((n, v) => n + v, 0) + 56) / 2;
  words.forEach(([text, font, gap], i) => { write(text, x, H * (i ? 0.585 : 0.575), font); x += sizes[i] + gap; });
  const way = forward === "left" ? -1 : 1, y = H * 0.855;
  g.strokeStyle = "#ffffff"; g.lineWidth = 13; g.lineJoin = "miter"; // 進む向きの矢印
  g.beginPath(); g.moveTo(W / 2 - way * 36, y); g.lineTo(W / 2 + way * 30, y); g.moveTo(W / 2 + way * 5, y - 30); g.lineTo(W / 2 + way * 34, y); g.lineTo(W / 2 + way * 5, y + 30); g.stroke();
  for (const [other, side] of [[left, -1], [right, 1]]) {
    if (!other) continue;
    const ahead = side === way, [no, , latin] = names[other], fonts = [`bold ${ahead ? 44 : 36}px ${GOTHIC}`, `bold ${ahead ? 30 : 25}px ${LATIN}`], room = Math.min(380, Math.max(wide(other, fonts[0]), wide(latin, fonts[1]))), from = side < 0 ? (ahead ? 116 : 26) : W - 26 - room;
    if (ahead) badge(no, from - 50, y, H * 0.115);
    write(other, from, y - 19, fonts[0], "left", 380);
    write(latin, from, y + 26, fonts[1], "left", 380);
  }
  return shining(canvas);
}
/** 中から光る看板。日陰でも明るい。 */
function shining(canvas) {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshBasicMaterial({ map });
}

/** 番線の案内。左に大きな番号、縦の帯の右に4か国語の行き先。lines は [日本語, 英語, 中国語, 韓国語]。割り付けは、京急川崎駅5番線の写真から測った。 */
export function keikyuTrack(number, lines) {
  const W = 1024, H = 256, canvas = Object.assign(document.createElement("canvas"), { width: W, height: H }), g = canvas.getContext("2d");
  const write = (text, x, y, font, align = "left") => { Object.assign(g, { font, fillStyle: "#ffffff", textAlign: align, textBaseline: "middle" }); g.fillText(text, x, y, W - x - 24); };
  g.fillStyle = BACK; g.fillRect(0, 0, W, H);
  write(number, 104, 136, `bold 190px ${LATIN}`, "center");
  g.fillStyle = AZURE; g.fillRect(200, 22, 14, 212);
  g.fillStyle = "#ffffff"; g.fillRect(214, 22, 11, 212);
  const [name] = lines[0].split(/ ?方面$/), big = `bold 72px ${GOTHIC}`;
  write(name, 254, 60, big);
  write("方面", 254 + g.measureText(name).width + 14, 66, `bold 48px ${GOTHIC}`);
  write(lines[1], 254, 126, `bold 46px ${LATIN}`);
  write(lines[2], 254, 175, `bold 31px "Microsoft YaHei", ${GOTHIC}`);
  write(lines[3], 254, 217, `bold 31px "Malgun Gothic", ${GOTHIC}`);
  return shining(canvas);
}

/** 駅の入口の看板を描く。白い地に紺の駅名、水色と紺の線、ローマ字。この会社の駅でなければ false を返す。 */
export function keikyuFront(g, W, H, name) {
  const stop = STOPS.find(([, title]) => title === name);
  if (!stop) return false;
  const write = (text, x, y, size, width, font, fill) => { Object.assign(g, { font: `bold ${size}px ${font}`, fillStyle: fill, textAlign: "center", textBaseline: "middle" }); g.fillText(text, x, y, width); };
  g.fillStyle = "#2b2d33"; g.fillRect(0, 0, W, H);
  const e = H * 0.02;
  g.fillStyle = "#fbfbfa"; g.fillRect(e, e, W - e * 2, H - e * 2);
  write("京浜電鉄", W * 0.1, H * 0.2, H * 0.13, W * 0.17, GOTHIC, NAVY);
  write(`${name}駅`, W * 0.58, H * 0.32, H * 0.44, W * 0.7, GOTHIC, NAVY);
  g.fillStyle = "#3fb4e0"; g.fillRect(e, H * 0.57, W - e * 2, H * 0.045);
  g.fillStyle = NAVY; g.fillRect(e, H * 0.615, W - e * 2, H * 0.045);
  write(`${stop[2]} Station`, W * 0.58, H * 0.81, H * 0.19, W * 0.75, LATIN, NAVY);
  return true;
}

// ---------- ドアの上の画面 ----------
/** 品川から浦賀への各駅 [番号, 駅名, ローマ字]。空港線などは含めない。 */
export const STOPS = [["01", "品川", "Shinagawa"], ["02", "北品川", "Kita-shinagawa"], ["03", "新馬場", "Shimbamba"], ["04", "青物横丁", "Aomono-yokochō"], ["05", "鮫洲", "Samezu"], ["06", "立会川", "Tachiaigawa"], ["07", "大森海岸", "Ōmorikaigan"], ["08", "平和島", "Heiwajima"], ["09", "大森町", "Ōmorimachi"], ["10", "梅屋敷", "Umeyashiki"], ["11", "京急蒲田", "Keikyū Kamata"], ["18", "雑色", "Zōshiki"], ["19", "六郷土手", "Rokugōdote"], ["20", "京急川崎", "Keikyū Kawasaki"], ["27", "八丁畷", "Hatchōnawate"], ["28", "鶴見市場", "Tsurumi-ichiba"], ["29", "京急鶴見", "Keikyū Tsurumi"], ["30", "花月総持寺", "Kagetsu-sōjiji"], ["31", "生麦", "Namamugi"], ["32", "京急新子安", "Keikyū Shinkoyasu"], ["33", "子安", "Koyasu"], ["34", "神奈川新町", "Kanagawa-shimmachi"], ["35", "京急東神奈川", "Keikyū Higashi-kanagawa"], ["36", "神奈川", "Kanagawa"], ["37", "横浜", "Yokohama"], ["38", "戸部", "Tobe"], ["39", "日ノ出町", "Hinodechō"], ["40", "黄金町", "Koganechō"], ["41", "南太田", "Minamiōta"], ["42", "井土ヶ谷", "Idogaya"], ["43", "弘明寺", "Gumyōji"], ["44", "上大岡", "Kamiōoka"], ["45", "屏風浦", "Byōbugaura"], ["46", "杉田", "Sugita"], ["47", "京急富岡", "Keikyū Tomioka"], ["48", "能見台", "Nōkendai"], ["49", "金沢文庫", "Kanazawa-bunko"], ["50", "金沢八景", "Kanazawa-hakkei"], ["54", "追浜", "Oppama"], ["55", "京急田浦", "Keikyū Taura"], ["56", "安針塚", "Anjinzuka"], ["57", "逸見", "Hemi"], ["58", "汐入", "Shioiri"], ["59", "横須賀中央", "Yokosuka-chūō"], ["60", "県立大学", "Kenritsudaigaku"], ["61", "堀ノ内", "Horinouchi"], ["62", "京急大津", "Keikyū Ōtsu"], ["63", "馬堀海岸", "Maborikaigan"], ["64", "浦賀", "Uraga"]];
export const PANEL = [1000, 590]; // 画面1つの座標の大きさ

/** 2つの画面のうち、page（0 = 左、1 = 右）を描く。左は日本語、右は英語の見出しで、路線図は左の8駅から右の8駅へ続く。割り付けは車内の写真から測った。 */
export function guideKeikyu(g, { list, at, stopped, soon, car, page }) {
  const [W, H] = PANEL, DARK = "#17233f", GRAY = "#7e8796", LINE = "#0a86de", Y = 356;
  const put = (text, x, y, font, fill, align = "center", width) => { Object.assign(g, { font, fillStyle: fill, textAlign: align, textBaseline: "middle" }); g.fillText(text, x, y, width); };
  const poly = (points, fill) => { g.beginPath(); points.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fillStyle = fill; g.fill(); };
  const fade = (y0, y1, a, b) => { const f = g.createLinearGradient(0, y0, 0, y1); f.addColorStop(0, a); f.addColorStop(1, b); return f; };
  const label = (x, y, w, h) => { g.beginPath(); g.roundRect(x, y, w, h, 5); g.fillStyle = fade(y, y + h, "#5a5d63", "#25272c"); g.fill(); };
  const [number, name, roman] = list[at], last = list.at(-1);
  g.fillStyle = "#dcedfc"; g.fillRect(0, 0, W, H);
  g.fillStyle = fade(0, 158, "#eef3fa", "#b9d2f0"); g.fillRect(0, 0, W, 158);
  g.fillStyle = LINE; g.fillRect(0, 158, W, 6);
  if (page === 0) {
    label(16, 18, 200, 62);
    put("普", 82, 50, `bold 44px ${GOTHIC}`, "#fff"); put("通", 150, 50, `bold 44px ${GOTHIC}`, "#fff");
    put(last[1], 18, 117, `bold 43px ${GOTHIC}`, DARK, "left");
    put("ゆき", 116, 121, `bold 31px ${GOTHIC}`, DARK, "left");
    const n = name.length, step = n < 3 ? 108 : 70, right = 832;
    [...name].forEach((c, i) => put(c, right - (n - 1 - i) * step, 112, `bold 66px ${GOTHIC}`, DARK));
    put(stopped ? "ただいま" : soon ? "まもなく" : "つぎは", right + 33, 44, `bold 30px ${GOTHIC}`, DARK, "right");
    g.beginPath(); g.arc(932, 98, 46, 0, 7); g.fillStyle = "#fff"; g.fill(); g.strokeStyle = "#19a3e0"; g.lineWidth = 8; g.stroke();
    put("KK", 932, 75, `bold 21px ${LATIN}`, DARK); put(number, 932, 106, `bold 45px ${LATIN}`, DARK);
  } else {
    put(stopped ? "Now at" : soon ? "Arriving at" : "Next", 16, 34, `35px ${LATIN}`, DARK, "left");
    put(roman, 18, 103, `bold 70px ${LATIN}`, DARK, "left", 640);
    label(686, 18, 184, 58); put("Local", 778, 48, `bold 43px ${LATIN}`, "#fff");
    put(`for ${last[2]}`, 872, 117, `37px ${LATIN}`, DARK, "right", 200);
    g.fillStyle = "#a9bdd8"; g.fillRect(884, 14, 104, 134);
    put("Car No.", 936, 32, `25px ${LATIN}`, DARK, "center", 98); put(String(car), 936, 78, `bold 60px ${LATIN}`, DARK); put("号車", 936, 129, `bold 25px ${GOTHIC}`, DARK);
  }

  // 走っているときは出た駅を、停まっているときはその駅を、左の画面の左端に置く
  const now = stopped ? at : Math.max(0, at - 1), first = Math.max(0, Math.min(now, list.length - 16)), start = first + page * 8, shown = list.slice(start, start + 8), X = (i) => (page ? 96 : 121) + (i - start) * 111, bar = [Y - 26, Y + 26];
  const more = start + 8 < list.length || page === 0, end = more && page === 0 ? W : 984;
  poly([[0, bar[0]], [end - (page ? 24 : 0), bar[0]], [end, Y], [end - (page ? 24 : 0), bar[1]], [0, bar[1]]], LINE);
  if (page === 0) {
    const x = X(now), here = stopped || at === now;
    if (here ? now > first : true) { g.fillStyle = "#8d95a3"; g.fillRect(0, bar[0], here ? x - 40 : x + 44, 52); }
    const v = here ? x - 63 : x + 38; // 赤い矢羽。停まっているときは駅の手前、走っているときは次の駅との間
    for (const [grow, fill] of [[5, "#fff"], [0, "#e0262f"]]) poly([[v - grow, bar[0]], [v + 20 + grow, bar[0]], [v + 42 + grow, Y], [v + 20 + grow, bar[1]], [v - grow, bar[1]], [v + 20 - grow, Y]], fill);
  }
  shown.forEach(([no, title, latin], k) => {
    const i = start + k, x = X(i), gone = i < now || (!stopped && i === now && at > now), ink = gone ? GRAY : DARK, n = title.length;
    const step = n === 2 ? 84 : n === 3 ? 44 : Math.min(39, 146 / n);
    [...title].forEach((c, m) => { g.save(); g.translate(x, 305 - (n - 1 - m) * step); g.scale(1, Math.min(1, step / 39)); put(c, 0, 0, `bold 40px ${GOTHIC}`, ink); g.restore(); });
    g.beginPath(); g.arc(x, Y, 18, 0, 7); g.fillStyle = "#fff"; g.fill();
    put("KK", x, Y - 9, `bold 8px ${LATIN}`, ink); put(no, x, Y + 3, `bold 19px ${LATIN}`, ink);
    const words = latin.length > 14 || (latin.includes("-") && latin.length > 11) ? latin.split(/(?<=-)| /) : [latin], lines = words.length > 2 ? [words.slice(0, 2).join(" "), words[2]] : words;
    lines.forEach((word, m) => { g.save(); g.translate(x + 22 + (m - (lines.length - 1) / 2) * 33, 392); g.rotate(-1.07); put(word, 0, 0, `32px ${LATIN}`, ink, "right", 205); g.restore(); });
  });
}
