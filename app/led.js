// 駅の発車標。128×32 個の LED で2段を表示する。
// 見た目・文字の並べ方・ドットの字形は https://github.com/Himeyama/nambu による。
const COLUMNS = 128, ROWS = 32, HALF = 11, COLON = 4; // 数字とコロンは、左の 11 列・4 列だけを使う
// 1字は16行。各行の整数のビットが、左から順の点灯を表す
const GLYPHS = {
  "0": [0, 7680, 13056, 24960, 24960, 24960, 24960, 24960, 24960, 24960, 24960, 24960, 24960, 13056, 7680, 0],
  "1": [0, 1024, 3072, 7168, 11264, 3072, 3072, 3072, 3072, 3072, 3072, 3072, 3072, 3072, 16128, 0],
  "2": [0, 7936, 12672, 24768, 24768, 24768, 192, 384, 1536, 6144, 12288, 12288, 24576, 24768, 32704, 0],
  "3": [0, 7936, 12672, 24768, 24768, 192, 384, 3584, 384, 192, 192, 24768, 24768, 12672, 7936, 0],
  "4": [0, 768, 1792, 1792, 2816, 2816, 4864, 4864, 8960, 8960, 17152, 32704, 768, 768, 768, 0],
  "5": [0, 32640, 24576, 24576, 24576, 24576, 28416, 29056, 24768, 192, 192, 24768, 24768, 12672, 7936, 0],
  "6": [0, 7936, 12672, 24768, 24768, 24576, 28416, 29056, 24768, 24768, 24768, 24768, 24768, 12672, 7936, 0],
  "7": [0, 32704, 24768, 24768, 384, 768, 768, 1536, 1536, 3072, 3072, 3072, 3072, 3072, 3072, 0],
  "8": [0, 7936, 12672, 24768, 24768, 24768, 12672, 3584, 12672, 24768, 24768, 24768, 24768, 12672, 7936, 0],
  "9": [0, 7936, 12672, 24768, 24768, 24768, 24768, 24768, 12736, 7872, 192, 192, 24768, 12672, 7936, 0],
  "各駅停車": [268437764, 310085892, 1045598175, 575834116, 1652200351, 340955797, 139703189, 410718239, 609425365, 1112740949, 4286255135, 1107989380, 1107988799, 1122668804, 2114621700, 1109037828],
  "快": [8320, 8320, 8320, 47096, 43144, 43144, 41096, 8328, 12286, 8384, 8480, 8480, 8720, 9224, 10246, 0],
  "速": [16448, 8256, 6140, 64, 2044, 1092, 1092, 59388, 8416, 8528, 8776, 9284, 8256, 22528, 34814, 0],
  "立": [256, 256, 256, 32764, 0, 16, 8208, 4112, 4128, 2080, 2080, 2112, 64, 128, 65534, 0],
  "川": [8194, 8322, 8322, 8322, 8322, 8322, 8322, 8322, 8322, 8322, 8322, 8322, 16514, 16386, 32770, 0],
  "崎": [8224, 8224, 9214, 43088, 43144, 43782, 43008, 44030, 43012, 43492, 43300, 63780, 484, 4, 28, 0],
  "登": [128, 31888, 1124, 18504, 12336, 12248, 49158, 0, 16376, 8200, 8200, 16376, 2080, 1088, 65534, 0],
  "戸": [0, 65534, 0, 0, 16380, 8196, 8196, 8196, 16380, 8192, 8192, 8192, 16384, 16384, 32768, 0],
  ":": [0, 0, 0, 0, 24576, 24576, 0, 0, 0, 0, 24576, 24576, 0, 0, 0, 0],
};
const GREEN = "#00ff00", ORANGE = "#ff8800";

/** 字形の無い字は、フォントで小さく描いた絵から作る。 */
function glyph(key) {
  if (GLYPHS[key]) return GLYPHS[key];
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  Object.assign(g, { font: '60px "BIZ UDGothic", "Yu Gothic", sans-serif', textAlign: "center", textBaseline: "middle", fillStyle: "#fff" });
  g.fillText(key, 32, 33);
  const { data } = g.getImageData(0, 0, 64, 64), rows = [];
  for (let y = 0; y < 16; y++) {
    let bits = 0;
    for (let x = 0; x < 16; x++) {
      let ink = 0;
      for (let k = 0; k < 16; k++) ink += data[((y * 4 + (k >> 2)) * 64 + x * 4 + (k & 3)) * 4 + 3];
      bits = bits * 2 + (ink > 16 * 255 * 0.42 ? 1 : 0);
    }
    rows.push(bits);
  }
  return (GLYPHS[key] = rows);
}

/** 点灯する LED を [列, 行, 色] で返す。 */
function lit(first) {
  const out = [];
  const write = (text, column, line, color) => {
    for (let i = 0; i < text.length;) {
      const key = GLYPHS[text.slice(i, i + 4)] ? text.slice(i, i + 4) : text[i], rows = glyph(key);
      const wide = key.length === 4 ? 32 : 16, step = key === ":" ? COLON : /[0-9 ]/.test(key) ? HALF : wide;
      rows?.forEach((bits, y) => { for (let x = 0; x < step; x++) if (Math.floor(bits / 2 ** (wide - 1 - x)) % 2) out.push([column + x, line * 16 + y, color]); });
      column += step;
      i += key.length;
    }
    return column;
  };
  first.forEach(([kind, time, to], line) => {
    const type = kind === "各停" ? "各駅停車" : kind, // どちらも 32 列
      place = to.length === 2 ? `${to[0]}　${to[1]}` : to;
    write(place, write(type + time.padStart(5), 0, line, GREEN), line, ORANGE);
  });
  return out;
}

export const BOARD = { width: 1.86, height: 0.64 }; // 板の大きさ (m)
export const PIXELS = [1320, 454];
/** first は [種別, 時刻, 行き先] を2件まで。label は板の上の緑の札に書く字。 */
export function drawBoard(g, label, first, font) {
  g.scale(1.5, 1.5);
  g.fillStyle = "#333333"; g.fillRect(0, 0, 880, 303);
  g.fillStyle = "#111111"; g.fillRect(5, 5, 870, 293);
  g.font = `bold 30px ${font}`;
  g.fillStyle = "#2e7d32"; g.beginPath(); g.roundRect(16, 14, g.measureText(label).width + 28, 46, 5); g.fill();
  g.fillStyle = "#ffffff"; g.fillText(label, 30, 48);
  g.fillStyle = "#1a1a1a"; g.fillRect(16, 72, 848, 216);
  const pitch = 848 / COLUMNS, dots = (list) => {
    g.beginPath();
    for (const [x, y] of list) { const cx = 16 + (x + 0.5) * pitch, cy = 74 + (y + 0.5) * pitch; g.moveTo(cx + 2.85, cy); g.arc(cx, cy, 2.85, 0, 7); }
    g.fill();
  };
  g.fillStyle = "#3a3a3a"; dots(Array.from({ length: COLUMNS * ROWS }, (_, i) => [i % COLUMNS, Math.floor(i / COLUMNS)]));
  const on = lit(first);
  for (const color of [GREEN, ORANGE]) { g.fillStyle = color; dots(on.filter((d) => d[2] === color)); }
}
