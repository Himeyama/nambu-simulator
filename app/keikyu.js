// 京急線の駅名標と、車内のドアの上の画面。会社の標章は入れない。
import * as THREE from "three";

const BLUE = "#00a0c8", INK = "#1d2023", GOTHIC = '"BIZ UDPGothic", "Yu Gothic", sans-serif', LATIN = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';

/** 駅名標。白い地に、下は水色の帯。駅番号は、水色の角の丸い枠の中に書く。引数は scenery.js の stationSign と同じ。 */
export function keikyuSign(name, left, right, forward, { mark, names }) {
  const W = 1360, H = 420, BAND = 288, canvas = Object.assign(document.createElement("canvas"), { width: W, height: H }), g = canvas.getContext("2d");
  const write = (text, x, y, font, fill, align = "left", width = 900) => { Object.assign(g, { font, fillStyle: fill, textAlign: align, textBaseline: "alphabetic" }); g.fillText(text, x, y, width); };
  const wide = (text, font) => { g.font = font; return g.measureText(text).width; };
  const badge = (number, x, y, size, back = "#ffffff") => {
    for (const [r, fill] of [[size / 2, BLUE], [size * 0.41, back]]) { g.fillStyle = fill; g.beginPath(); g.roundRect(x - r, y - r, r * 2, r * 2, r * 0.45); g.fill(); }
    write(mark, x, y - size * 0.05, `bold ${size * 0.3}px ${LATIN}`, INK, "center");
    write(number, x, y + size * 0.31, `bold ${size * 0.42}px ${LATIN}`, INK, "center");
  };
  g.fillStyle = "#fbfbf9";
  g.fillRect(0, 0, W, H);
  g.fillStyle = BLUE;
  g.fillRect(0, BAND, W, H - BAND);
  const [number, kana, roman, chinese, korean] = names[name], big = `bold 122px ${GOTHIC}`, middle = W / 2 + 40, half = Math.min(640, wide(name, big)) / 2;
  write(name, middle, 150, big, INK, "center", 640);
  write(kana, middle, 200, `bold 36px ${GOTHIC}`, INK, "center", 640);
  write(roman, middle, 262, `bold 54px ${LATIN}`, INK, "center", 640);
  badge(number, middle - half - 110, 130, 150);
  write(chinese, W - 30, 226, `bold 30px "Microsoft YaHei", ${GOTHIC}`, INK, "right", 260);
  write(korean, W - 30, 266, `bold 30px "Malgun Gothic", ${GOTHIC}`, INK, "right", 260);
  const way = forward === "left" ? -1 : 1, y = (BAND + H) / 2;
  for (const [other, side] of [[left, -1], [right, 1]]) {
    if (!other) continue;
    const ahead = side === way, edge = side < 0 ? 26 : W - 26, start = edge - side * (ahead ? 76 : 0), align = side < 0 ? "left" : "right";
    if (ahead) { // 進む向きの三角
      g.fillStyle = "#ffffff";
      g.beginPath(); g.moveTo(edge, y); g.lineTo(edge - side * 50, y - 36); g.lineTo(edge - side * 50, y + 36); g.fill();
    }
    write(other, start, y + 4, `bold 50px ${GOTHIC}`, "#ffffff", align, 420);
    write(`${mark}${names[other][0]}  ${names[other][2]}`, start, y + 46, `bold 30px ${LATIN}`, "#ffffff", align, 420);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshBasicMaterial({ map }); // 中から光る看板なので、日陰でも明るい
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
