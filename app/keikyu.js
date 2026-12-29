// 京急線の駅名標。白い地に、下は水色の帯。駅番号は、水色の角の丸い枠の中に書く。会社の標章は入れない。
import * as THREE from "three";

const BLUE = "#00a0c8", INK = "#1d2023", GOTHIC = '"BIZ UDPGothic", "Yu Gothic", sans-serif', LATIN = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';

/** 引数は scenery.js の stationSign と同じ。 */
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
