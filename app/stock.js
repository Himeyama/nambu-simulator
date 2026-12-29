// 車両の寸法。1両の長さ・台車の間隔・扉の位置と、車内を歩くときの座席の位置を、路線の車両ごとに持つ。長さの単位は m。
// 位置は車両の中心から。両端の車両は、z の正の端が運転台。
const PITCH = 0.485; // 座席とつり革の間隔
const row = (middle, count, pitch = PITCH) => ({ from: middle - (count * pitch) / 2 - 0.05, to: middle + (count * pitch) / 2 + 0.05, places: Array.from({ length: count }, (_, i) => middle + (i - (count - 1) / 2) * pitch) });

/** 連結部分 (couplers.js)。wide は車体の端の幅の半分、hood は転落防止の幌の [下, 上, 張り出し] (m)、plate はその色。 */
const joint = (wide, hood, plate) => ({ wide, hood, plate });
/** long は1両の長さ、bogie は中心から台車まで。plain は中間車、lead は先頭車。end は、車内を歩ける所の +z の端。cab は、運転台との仕切り。gauge は、線路の中心からレールまで。 */
export const JR = {
  long: 20, bogie: 7, gauge: 0.565, joint: joint(1.47, [1.18, 2.72, 0.165], "#4d5357"),
  plain: { doors: [-7.41, -2.47, 2.47, 7.41], rows: [row(-8.92, 3), row(-4.94, 7), row(0, 7), row(4.94, 7), row(8.92, 3)], end: 10.1 },
  lead: { doors: [-7.41, -2.47, 2.47, 6], rows: [row(-8.92, 3), row(-4.94, 7), row(0, 7), row(4.235, 4)], end: 7.1 },
  cab: 7.5,
};
/** 寸法は E233系と同じで、陰影だけが違う車両。 */
export const E235 = { ...JR, sheet: "-e235", joint: joint(1.47, [1.33, 2.46, 0.16], "#85898c") };
export const ODAKYU = { ...JR, sheet: "-odakyu", joint: joint(1.4, [1.2, 2.6, 0.16], "#5f666a") };
/** 東海道線の2階建てのグリーン車。中間車だけで、台車は E233系のものを使う。 */
export const GREEN = { ...JR, sheet: "-green" };
/** 東海道新幹線。走らせるだけなので、陰影の絵とレールの幅だけを使う。 */
export const N700S = { ...JR, sheet: "-n700s", gauge: 0.749, joint: null };
/** 京浜電鉄 1000形。sheet は、この車両の形で焼いた陰影の絵の名前 (bake.js)。arm は、中心からパンタグラフまで。 */
export const KEIKYU = {
  long: 18, bogie: 6, gauge: 0.749, joint: joint(1.4, [1.2, 2.55, 0.16], "#6d7377"),
  plain: { doors: [-5.655, 0, 5.655], rows: [row(-7.485, 3, 0.739), row(-2.83, 7, 0.5955), row(2.83, 7, 0.5955), row(7.485, 3, 0.739)], end: 9.1 },
  lead: { doors: [-5.655, 0, 5.655], rows: [row(-7.485, 3, 0.739), row(-2.83, 7, 0.5955), row(2.83, 7, 0.5955)], end: 6.64 },
  cab: 7.04,
  sheet: "-keikyu", arm: 6.3,
};
