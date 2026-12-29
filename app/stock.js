// 車両の寸法。1両の長さ・台車の間隔・扉の位置と、車内を歩くときの座席の位置を、路線の車両ごとに持つ。長さの単位は m。
// 位置は車両の中心から。両端の車両は、z の正の端が運転台。
const PITCH = 0.485; // 座席とつり革の間隔
const row = (middle, count, pitch = PITCH) => ({ from: middle - (count * pitch) / 2 - 0.05, to: middle + (count * pitch) / 2 + 0.05, places: Array.from({ length: count }, (_, i) => middle + (i - (count - 1) / 2) * pitch) });

/** long は1両の長さ、bogie は中心から台車まで。plain は中間車、lead は先頭車。end は、車内を歩ける所の +z の端。cab は、運転台との仕切り。gauge は、線路の中心からレールまで。 */
export const JR = {
  long: 20, bogie: 7, gauge: 0.565,
  plain: { doors: [-7.41, -2.47, 2.47, 7.41], rows: [row(-8.92, 3), row(-4.94, 7), row(0, 7), row(4.94, 7), row(8.92, 3)], end: 10.1 },
  lead: { doors: [-7.41, -2.47, 2.47, 6], rows: [row(-8.92, 3), row(-4.94, 7), row(0, 7), row(4.235, 4)], end: 7.1 },
  cab: 7.5,
};
/** 京急 1000形。stretch は、元の車両の前後の位置 [元, 先]。scripts/build_keikyu_train.py の SPAN・CAB と同じ値で、焼いた陰影を元の位置で引くのに使う。 */
export const KEIKYU = {
  long: 18, bogie: 6, gauge: 0.749,
  plain: { doors: [-5.655, 0, 5.655], rows: [row(-7.485, 3, 0.739), row(-2.83, 7, 0.5955), row(2.83, 7, 0.5955), row(7.485, 3, 0.739)], end: 9.1 },
  lead: { doors: [-5.655, 0, 5.655], rows: [row(-7.485, 3, 0.739), row(-2.83, 7, 0.5955), row(2.83, 7, 0.5955)], end: 6.64 },
  cab: 7.04,
  stretch: { span: [[0, 2.47], [0.9, 3.37], [4.755, 6.51], [6.555, 8.31], [8.75, 9.75], [9.75, 10.75]], cab: [[6.555, 6.9], [8.5, 9.3], [9.7, 10.5]], join: 6.555, flat: 8.75 / 9.75, front: 8.5 / 9.3 },
};
