// 宿河原駅の周りで、専用の店の建物に替える所。scripts/build_storefronts.py が data/storefronts-cut.json に書く。
// cut は、切り取る街の建物（鍵）と、残りの輪郭。drop は、除く店構え (shops.json) の位置。add は、代わりに置く物（郵便ポスト）。
const response = await fetch(new URL("data/storefronts-cut.json?v=3", import.meta.url));
if (!response.ok) throw new Error(`storefronts-cut.json: ${response.status}`);
export const { cut, drop, add } = await response.json();

/** 区画の建物の並びから、専用の店の建物と重なる所を除く。 */
export const carve = (list) => list.flatMap((house) => cut[house.slice(0, 8).join(",")] ?? [house]);
/** shops.json の項目 [種類, x, z, …] が、専用の店の建物に替わっていないか。 */
export const kept = ([, x, z]) => !drop.some(([a, c]) => a === x && c === z);
