// 実際の線路の形。距離程 s (m) から、位置・高さ・向きを求める。
// 座標は x = 東、y = 上、z = 南。高さは標高 (m) をもとにする。
import { hermite } from "./curve.js?v=87";
import { Places } from "./places.js?v=87";
import { shopData } from "./shops.js?v=87";
import { Terrain } from "./terrain.js?v=87";

export class Route {
  constructor(data) { Object.assign(this, data); }

  /** 距離程 s の位置。線路の端より先は、まっすぐ延ばす。h はレールの高さ、g は足元の地面の高さ、deck は地面からレールまでの高さ。 */
  at(s) {
    const last = this.x.length - 1;
    const i = Math.min(last - 1, Math.max(0, Math.floor(s / this.step)));
    const t = s / this.step - i;
    const mix = (list) => list[i] + (list[i + 1] - list[i]) * t;
    const level = (list) => (t >= 0 && t <= 1 ? mix(list) : list[t < 0 ? 0 : last]);
    const deck = level(this.h), g = level(this.g);
    /** 点の上を通る曲線。端より先は、まっすぐ。 */
    const bow = (list) => (t < 0 || t > 1 ? mix(list) : hermite(list[i], list[i + 1], (list[i + 1] - (list[i - 1] ?? 2 * list[i] - list[i + 1])) / 2, ((list[i + 2] ?? 2 * list[i + 1] - list[i]) - list[i]) / 2, t));
    return { x: bow(this.x), z: bow(this.z), h: deck + g, g, deck };
  }

  /** (x, z) にいちばん近い線路の距離程。 */
  nearest(x, z) {
    let best = Infinity, at = 0;
    for (let i = 0; i < this.x.length; i++) {
      const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2;
      if (d < best) { best = d; at = i; }
    }
    return Math.min(this.end, at * this.step);
  }

  /** 距離程 s での進む向き。0 が +z、左へ曲がると増える。 */
  angle(s) {
    const a = this.at(s - this.step), b = this.at(s + this.step);
    return Math.atan2(b.x - a.x, b.z - a.z);
  }
}

export async function loadRoute() {
  const open = async (name) => {
    const response = await fetch(new URL(`data/${name}?v=19`, import.meta.url));
    if (!response.ok) throw new Error(`${name}: ${response.status}`);
    return response;
  };
  const read = async (name) => (await open(name)).json();
  const unzip = async (name) => new Response((await open(name)).body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const [heights, route, buildings, roads, props, lines, traffic, water, head, overpasses, roofs, places, shops] = await Promise.all([unzip("terrain.bin"), ...["route.json", "buildings.json", "roads.json", "props.json", "lines.json", "traffic.json", "water.json", "terrain.json", "overpasses.json", "roofs.json", "places.json"].map(read), shopData()]);
  const terrain = new Terrain(head, heights);
  return { route: new Route({ ...route, g: head.g }), buildings, roads, props, lines: terrain.raise(lines), traffic, water, terrain, overpasses, roofs, places: new Places(places), shops };
}
