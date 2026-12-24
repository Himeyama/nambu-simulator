// 実際の線路の形。距離程 s (m) から、位置・高さ・向きを求める。
// 座標は x = 東、y = 上、z = 南。
export class Route {
  constructor(data) { Object.assign(this, data); }

  /** 距離程 s の位置。線路の端より先は、まっすぐ延ばす。 */
  at(s) {
    const last = this.x.length - 1;
    const i = Math.min(last - 1, Math.max(0, Math.floor(s / this.step)));
    const t = s / this.step - i;
    const mix = (list) => list[i] + (list[i + 1] - list[i]) * t;
    const inside = t >= 0 && t <= 1;
    return { x: mix(this.x), z: mix(this.z), h: inside ? mix(this.h) : this.h[t < 0 ? 0 : last] };
  }

  /** 距離程 s での進む向き。0 が +z、左へ曲がると増える。 */
  angle(s) {
    const a = this.at(s - this.step), b = this.at(s + this.step);
    return Math.atan2(b.x - a.x, b.z - a.z);
  }
}

export async function loadRoute() {
  const read = async (name) => {
    const response = await fetch(new URL(`data/${name}?v=6`, import.meta.url));
    if (!response.ok) throw new Error(`${name}: ${response.status}`);
    return response.json();
  };
  const [route, buildings, roads, props, lines, traffic, water] = await Promise.all(["route.json", "buildings.json", "roads.json", "props.json", "lines.json", "traffic.json", "water.json"].map(read));
  return { route: new Route(route), buildings, roads, props, lines, traffic, water };
}
