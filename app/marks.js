// 駅前の看板のロゴと切り文字。位置と見た目は、ストリートビューと現地の写真で確かめたもの。
import { logo, write } from "./plaza.js?v=33";

/** 「川崎駅」の白い立体文字。右に、2行のローマ字が付く。 */
export const kawasakiName = () => logo(null, 1536, 256, (g) => {
  for (const [shift, ink] of [[7, "#59656b"], [0, "#fbfcfb"]]) { // 影と、文字の面
    g.letterSpacing = "30px";
    write(g, "川崎駅", 20 + shift, 130 + shift, "bold 226px", ink, 860);
    g.letterSpacing = "0px";
    write(g, "Kawasaki", 900 + shift, 74 + shift, "bold 124px Arial,", ink, 610);
    write(g, "Station", 900 + shift, 190 + shift, "bold 124px Arial,", ink, 610);
  }
});

/** 川崎アゼリアの、飾りのある欧文の切り文字。 */
export const azaleaLetters = (ink) => logo(null, 1024, 300, (g) => {
  g.textAlign = "center";
  write(g, "Azalea", 512, 160, "300px Georgia, 'Times New Roman', serif,", ink, 1000);
});

/** 川崎アゼリアの今のロゴ。角の丸い独自のカナの下に、小さな欧文が付く。 */
export const azaleaMark = () => logo(null, 1024, 340, (g) => {
  g.fillStyle = "#f5f6f4"; g.fillRect(0, 0, 1024, 340);
  g.translate(84, 22);
  g.scale(5, 5);
  Object.assign(g, { strokeStyle: "#17191a", lineWidth: 5.6, lineJoin: "round" });
  const line = (...p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  for (const x of [0, 139]) line([x, 6.5], [x + 29, 6.5], [x + 25.5, 17.5], [x + 17, 17.5], [x + 11, 36]); // ア
  line([46, 14.5], [77, 11], [71, 22]); line([56, 3], [56, 33.5], [78, 33.5]); // ゼ
  g.lineWidth = 3.6;
  line([74.5, 1], [76, 7]); line([81, 0], [82.5, 6]);
  g.lineWidth = 5.6;
  line([99, 4], [99, 20]); line([120, 3], [120, 20], [111, 36]); // リ
  g.textAlign = "center";
  write(g, "azalea", 85.5, 48, "bold 12px 'Trebuchet MS', Arial,", "#17191a");
});

/** エポックなかはらの壁にある、銀色の切り文字。 */
export const welfareName = () => logo(null, 2048, 200, (g) => {
  g.textAlign = "center";
  write(g, "川崎市総合福祉センター", 1027, 107, "bold 172px", "#4d5254", 2020); // 影
  write(g, "川崎市総合福祉センター", 1021, 101, "bold 172px", "#8b9193", 2020);
});

// 小田急電鉄のマーク。Wikimedia Commons の公有の図形（Odakyu electric railway company logos.svg）の輪郭。[輪郭, 色の変わる線の両端, 始まりの色, 終わりの色]
const ODAKYU = [
  ["M20.625,12.756c-15.881,9.174-14.215,29.048-2.325,54.972,30.241,65.885,125.74,145.71,147.01,159.1,12.594,7.924,21.88,10.513,28.788,9.985-10.13-11.605-19.105-25.731-26.89-41.246-23.579-46.969-36.267-106.72-37.002-148.02-35.699-16.628-73.229-37.316-97.232-37.316-4.67,0-8.822,0.78-12.353,2.522", [55, 0, 147, 254], "#5DB6E7", "#004EA1"],
  ["M130.2,47.542c41.582,19.358,85.082,43.923,115.18,70.349,5.961-8.934,10.584-17.678,13.265-25.863-2.603-8.313-9.697-13.418-22.022-21.539-27.869-18.325-76.894-38.222-105.18-47.092-0.99,6.943-1.39,15.104-1.24,24.146", [130, 0, 258, 0], "#5DB6E7", "#009FE8"],
  ["M20.615,12.756c21.697-10.716,66.959,14.93,109.59,34.783-0.16-9.039,0.25-17.2,1.251-24.141-25.78-8.135-50.637-13.78-70.25-15.584-20.233-1.874-31.193-0.485-40.585,4.942", [0, 0, 1, 0], "#00A4E3", "#00A4E3"],
  ["M245.39,117.89c-18.892,28.335-51.322,58.418-78.182,77.676,7.785,15.515,16.76,29.641,26.89,41.246,14.858-1.153,28.347-24.416,33.309-33.648,18.319-33.932,31.764-85.956,32.38-100.62,0.152-4.098-0.21-7.503-1.132-10.517-2.69,8.177-7.31,16.927-13.27,25.857", [170, 226, 268, 109], "#5DB6E7", "#004EA1"],
];
/** 小田急の登戸駅の、中央口の看板。 */
export const odakyuName = () => logo(null, 1536, 272, (g) => {
  g.fillStyle = "#f6f7f6"; g.fillRect(0, 0, 1536, 272);
  g.save();
  g.translate(44, 24);
  g.scale(0.92, 0.92);
  for (const [path, line, from, to] of ODAKYU) {
    const tint = g.createLinearGradient(...line);
    tint.addColorStop(0, from); tint.addColorStop(1, to);
    g.fillStyle = tint;
    g.fill(new Path2D(path));
  }
  g.restore();
  write(g, "小田急", 350, 150, "bold 122px", "#1d4f9c", 380);
  g.letterSpacing = "26px";
  write(g, "登戸駅", 790, 104, "bold 178px", "#17191a", 640);
  g.letterSpacing = "0px";
  write(g, "Noborito Station", 850, 232, "bold 56px Arial,", "#17191a", 560);
});
