// 各駅の造り。ホームの形は OpenStreetMap、屋根・駅舎・跨線橋の位置は国土地理院の空中写真から読み取った。
// 長さの単位は m。s は駅の中心からの距離（＋が川崎側）、横位置は上り線の中心から左が正。
// ホームの端は数値か、線路からの離れ（"within" は数値のうち、すぐ外の側線にかかる分だけ引っ込める）：["up", 1.6] は上り線、["down", -1.6] は下り線、["x", 9.4, -1.6] は横位置 9.4 付近の側線から。
const G = 1.6; // 線路の中心からホームの端まで
const up = (n) => ["up", n], down = (n) => ["down", n], side = (d, n) => ["x", d, n];

export const STATIONS = {
  登戸: {
    open: "left", down: 15, doors: "wall",
    platforms: [
      { from: -70, to: 70, left: side(10.3, -G), right: up(G), number: ["3", "2"], roofs: [[-60, 54, "wing"]], stairs: [[-18, -4.54], [27, 13.5]] },
      { from: -54, to: 85, left: down(-G), right: -11.6, number: ["1"], roofs: [[-54, 84, "slope"]], stairs: [[-18, -5.5], [25, 10.5]] },
    ],
    halls: [
      { s: [-53, -33], d: [-23, 12], y: [5.95, 12.4], elsewhere: true },
      { s: [-33, 18], d: [-17.5, 17], y: [5.95, 14.2], elsewhere: true }, // noborito.js で作る
    ],
    floors: [[-53, 18, 5.95]], // 看板を吊るす、床の下の面
    inside: true, // 改札階と階段は noborito-inside.js
  },
  宿河原: {
    open: "left", down: 62, doors: "bar", walk: true, // 改札も自由通路も、歩いて出入りできる
    platforms: [
      { from: -70, to: 70, left: 6, right: up(G), number: ["2"], roofs: [[-58, 24, "slope"], [38, 70, "slope"]], stairs: [[10, 24]] },
      { from: -5, to: 129, left: down(-G), right: -8.9, number: ["1"], roofs: [[52, 121, "slope"]], stairs: [[10, 24]] },
    ],
    bridges: [{ s: [25.5, 28.5], d: [-9, 6], wall: "#9aa19d" }, { s: [34, 38], d: [-12.8, 20.6], elsewhere: true }], // 自由通路と駅舎は shukugawara.js で作る
    houses: [{ s: [3.5, 10.5], d: [-25, -9.2], elsewhere: true }],
  },
  久地: {
    open: "left", down: 2, doors: "bar",
    platforms: [
      { from: -67, to: 65, left: 7.4, right: up(G), number: ["1"], roofs: [[-58, -44, "slope"], [-26, 65, "slope"]], stairs: [[-22, -36]] },
      { from: -60, to: 64, left: down(-G), right: -9.8, number: ["2"], roofs: [[-46, -36, "slope"], [-26, 64, "slope"]], stairs: [[-22, -36]] },
    ],
    bridges: [{ s: [-42, -37], d: [-9.6, 7.2], wall: "#8f9995" }],
    houses: [{ s: [-85, -66], d: [3.8, 13], h: 4.9, wall: "#ece3cc", roof: "#dfe3e2", band: "#ebe7dc", open: [-78, -66], gate: [-70.6, -67.6], way: "end", canopy: 2.2 }],
  },
  津田山: {
    open: "right", down: 0, doors: "bar",
    platforms: [{ from: -71, to: 70, left: up(-G), right: down(G), number: ["1", "2"], roofs: [[-46, 68, "wing"]], stairs: [[-44, -29], [8, -7]] }],
    halls: [{ s: [-27, -9], d: [-17, 13.5], y: [6.6, 11.6], wall: "#eceeed", roof: "#f1f3f2", name: true, exits: [1, -1] }],
  },
  武蔵溝ノ口: {
    open: "left", down: 23, doors: "wall",
    platforms: [
      { from: -64, to: 64, left: 7.6, right: up(G), number: ["1"], roofs: [[-64, 64, "slope"]], stairs: [[18, 3], [-48, -34]] },
      { from: -60, to: 106, left: down(-G), right: side(-11.4, G), number: ["2", "3"], roofs: [[-60, 100, "wing"]], stairs: [[18, 3], [-48, -34]] },
    ],
    halls: [
      { s: [-62, -46], d: [-35, 12], y: [6.6, 14], wall: "#c9cdcb", roof: "#a3a8a6", glass: true, exits: [] },
      { s: [-46, 1], d: [-12, 12], y: [6.6, 13], wall: "#dfe1de", roof: "#9aa19f", name: true, porch: [-28, 11], exits: [1] },
    ],
    decks: [{ s: [-115, 0], d: [12, 24], y: 6.4, roof: true, gate: [-34, -22], stairs: [-42, -1] }],
  },
  武蔵新城: {
    open: "right", down: 0, doors: "bar",
    platforms: [{ from: -92, to: 93, left: up(-G), right: down(G), number: ["1", "2"], roofs: [[-80, 92, "flat"]], stairs: [[-32, -18, -1], [34, 20, -1]] }],
    canopy: [[-34, 38, 2.9, -2.9]],
    below: { span: [-33, 35], pass: [-4, 6], wall: "#aab0b0" }, // 高架下の改札口
  },
  武蔵中原: {
    // 富士通本社のロゴ。駅を向いた面の右上だけに付く。[横, 高さ, 進む向き, 幅, 壁の向き(横, 進む向き)]
    logos: [[131.6, 77.1, -278.2, 12.4, -0.853, 0.521]],
    open: "right", down: 0, doors: "bar",
    platforms: [
      { from: -85, to: 85, left: up(-G), right: side(-9, G), number: ["1", "2"], roofs: [[-84, -67, "flat", "#8f9593"], [-67, 57, "flat"], [57, 84, "flat", "#8f9593"]], stairs: [[-4, -18, -1], [34, 20, -1]] },
      { from: -86, to: 86, left: side(-15.5, -G), right: down(G), number: ["3", "4"], roofs: [[-84, -67, "flat", "#8f9593"], [-67, 57, "flat"], [57, 84, "flat", "#8f9593"]], stairs: [[-4, -18, -1], [34, 20, -1]] },
    ],
    canopy: [[-67, 57, 2.9, -2.9]],
    below: { span: [-37.8, 35], pass: [-37, -27], wall: "#d6d0c3" },
  },
  武蔵小杉: {
    open: "left", down: 0, doors: "wall",
    platforms: [
      { from: -71, to: 71, left: 8.4, right: up(G), number: ["1"], roofs: [[-71, 71, "slope"]], stairs: [[-8, -23], [44, 58]] },
      { from: -71, to: 71, left: down(-G), right: -11.6, number: ["2"], roofs: [[-71, 71, "slope"]], stairs: [[-8, -23], [44, 58]] },
    ],
    halls: [{ s: [-74, -25], d: [-14, 20.5], y: [6.6, 11], wall: "#aeb6b6", roof: "#7f8b8c", grounded: true, exits: [1], gates: { 1: -1 } }],
  },
  向河原: {
    open: "left", down: -7, doors: "bar",
    platforms: [
      { from: -71, to: 72, left: 6.6, right: up(G), number: ["1"], roofs: [[-41, 55, "slope"]], stairs: [[0, -12]] },
      { from: -77, to: 63, left: down(-G), right: -9.4, number: ["2"], roofs: [[-76, -60, "slope"], [-30, 50, "slope"]], stairs: [[0, -12]] },
    ],
    bridges: [{ s: [-18, -13.5], d: [-9.4, 6.6], wall: "#6f7773" }],
    houses: [{ s: [-37, -14], d: [6.8, 14], h: 4.8, wall: "#e9e4d8", roof: "#dfe3e2", open: [-29, -18], gate: [-23.4, -18.4] }],
  },
  平間: {
    open: "left", down: 0, doors: "bar",
    platforms: [
      { from: -69, to: 68, left: 6.6, right: up(G), number: ["1"], roofs: [[-60, 54, "slope"]], stairs: [[-12, -23]] },
      { from: -69, to: 68, left: down(-G), right: -9.8, number: ["2"], roofs: [[-60, 52, "slope"]], stairs: [[-12, -23]] },
    ],
    bridges: [{ s: [-60, -55], d: [-10.4, 7.4], wall: "#f0f1f0" }, { s: [-28, -24], d: [-9.8, 6.6], wall: "#7a807a" }, { s: [54, 56.5], d: [-19, 21], wall: "#8c7d72", open: true }],
    houses: [{ s: [-68, -56], d: [6.8, 12], h: 4.7, wall: "#efe7d4", roof: "#dfe3e2", open: [-64.5, -56.3], gate: [-61, -56.8] }],
  },
  鹿島田: {
    open: "left", down: 0, doors: "bar",
    platforms: [
      { from: -64, to: 74, left: 6.6, right: up(G), number: ["1"], roofs: [[-52, 44, "slope", "#8fa3cf"]], stairs: [[28, 42]] },
      { from: -67, to: 74, left: down(-G), right: -10.4, number: ["2"], roofs: [[-67, 44, "slope", "#8fa3cf"]], stairs: [[28, 42]] },
    ],
    halls: [{ s: [43, 71], d: [-12, 12], y: [6.6, 11.8], shell: true, through: [-3.6, 3.6] }], // 壁と屋根、膜屋根の通路は houses.js で作る
  },
  矢向: {
    open: "left", down: 0, doors: "bar",
    platforms: [
      { from: -66, to: 74, left: side(9.2, -G), right: up(G), number: ["3", "2"], roofs: [[-65, -14, "wing"], [43, 74, "wing"]], stairs: [[32, 46]] },
      { from: -79, to: 72, left: down(-G), right: -9.8, number: ["1"], roofs: [[-66, 2, "slope"], [40, 72, "slope"]], stairs: [[32, 46]] },
    ],
    bridges: [{ s: [48, 53], d: [-9.8, 7.4], wall: "#e9e7e4" }, { s: [82, 87], d: [-10, 8.6], wall: "#a5b0b7" }],
    houses: [{ s: [66, 73], d: [-19, -10.2], elsewhere: true }], // houses.js で作る。s はホームの柵を空ける範囲
  },
  尻手: {
    open: "left", down: 56, doors: "bar",
    platforms: [
      { from: -75, to: 75, left: 6.1, right: up(G), number: ["1"], roofs: [[18, 77, "slope", "#5c6062"]], stairs: [[37.5, 49, -1]] },
      { from: -16, to: 129, left: down(-G), right: ["within", -11.4, G], number: ["2", "3"], roofs: [[8, 34, "wing"], [49, 57, "wing"]], stairs: [[37.5, 49, -1]] },
    ],
    houses: [{ s: [44, 62], d: [10.4, 18], h: 3.9, wall: "#efe6cd", roof: "#6e3531", gable: 2.5, open: [45, 57], gate: [48.5, 53.5], way: "flat", sign: true }], // 看板と、ホームへ上がる建屋は houses.js で作る
    below: { span: [36.6, 54.4], door: [48.7, 53.3, 10.4], wall: "#a9a79c" }, // 盛土の下の通路
    clearing: [[57, 17]], // 駅舎を倉庫として持っている建物データ
  },
  川崎: {
    open: "right", down: 0, doors: "wall",
    platforms: [{ from: -124, to: 76, left: up(-G), right: down(G), number: ["6", "5"], roofs: [[-124, -66, "wing"]], stairs: [[-113, -127], [-82, -66], [-67, -54], [-29, -43], [11, 24], [38, 52]] }],
    inside: true, // 階段と改札階は kawasaki.js で作り、歩いて改札を通れる
    halls: [
      { s: [-66, -26], d: [-92, 8], y: [5.5, 19], elsewhere: true },
      { s: [-26, 3], d: [-92, 52], y: [6.8, 18], elsewhere: true },
      { s: [87, 97], d: [-83, 7], y: [6.8, 10.8], elsewhere: true },
      { s: [3, 87], d: [-92, 7], y: [5.5, 21], elsewhere: true },
    ],
    floors: [[-65.5, 86.5, 5.5]], // ほかで作る床の下面 [から, まで, 高さ]。看板を吊るす
    clearing: [[65, 194], [69.7, 68.8], [79.8, -100.7]], // ラゾーナと、その北のデッキのエレベーター（lazona.js）、北口の上屋（plaza.js）
    bridges: [{ s: [-152, -143], d: [-90, 18], elsewhere: true }, { s: [-133, -127], d: [-38, -2], elsewhere: true }],
  },
};
