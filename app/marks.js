// 駅前の看板のロゴと切り文字。位置と見た目は、ストリートビューと現地の写真で確かめたもの。
import { logo, write } from "./plaza.js?v=90";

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

/** 小田急の登戸駅の、中央口の看板。会社の標章は入れない。 */
export const odakyuName = () => logo(null, 1536, 272, (g) => {
  g.fillStyle = "#f6f7f6"; g.fillRect(0, 0, 1536, 272);
  g.letterSpacing = "10px";
  write(g, "小田原線", 70, 108, "bold 150px", "#1d4f9c", 640);
  g.letterSpacing = "26px";
  write(g, "登戸駅", 830, 104, "bold 178px", "#17191a", 640);
  g.letterSpacing = "0px";
  write(g, "Odawara Line", 78, 232, "bold 56px Arial,", "#1d4f9c", 560);
  write(g, "Noborito Station", 850, 232, "bold 56px Arial,", "#17191a", 560);
});
