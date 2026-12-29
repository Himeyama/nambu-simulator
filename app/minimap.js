// 歩いているときに右下へ出す、小さな地図。上が北で、まん中の矢印が自分の向き。
// 動かない物は大きめの紙に描いておき、離れたときだけ描き直す。
const SIZE = 176, SCALE = 0.55; // 地図の一辺（CSS の画素）と、1 m あたりの画素
const SPARE = 90; // 紙の、地図からはみ出す余り (m)
const INK = { land: "#e8e6df", water: "#a9cfe6", house: "#cfcac0", road: "#ffffff", edge: "#b9b4a8", high: "#8fc09a", rail: "#4a4f55", station: "#14395f" };

/** 0.1 m 単位の差分の並びを、[x, z] (m) の並びに戻す。 */
const unpack = (steps, x = 0, z = 0) => { const out = []; for (let i = 0; i < steps.length; i += 2) out.push([(x += steps[i] / 10), (z += steps[i + 1] / 10)]); return out; };
const shape = (points, extra = {}) => { const xs = points.map((p) => p[0]), zs = points.map((p) => p[1]); return { points, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], ...extra }; };

export class Minimap {
  /** data は { route, buildings, roads, water, layout, chains, city, stations }。stations は [{ name, x, z }]。 */
  constructor(canvas, data) {
    const ratio = Math.min(2, devicePixelRatio || 1);
    Object.assign(this, { canvas, data, ratio, drawn: null });
    canvas.width = canvas.height = SIZE * ratio;
    canvas.style.width = canvas.style.height = `${SIZE}px`;
    this.paper = document.createElement("canvas");
    this.span = SIZE / SCALE + SPARE * 2; // 紙に描く範囲の一辺 (m)
    this.paper.width = this.paper.height = Math.ceil(this.span * SCALE * ratio);
  }

  /** 最初に使うときに、街のデータを図形に直す。 */
  #prepare() {
    const { route, buildings, roads, water, layout, chains } = this.data, last = route.x.length - 1;
    this.roads = roads.map(([kind, width, , , , , ...steps]) => shape(unpack(steps), { kind, width: width / 10 }));
    this.houses = Object.entries(buildings).flatMap(([key, list]) => { const i = Math.min(last, Math.max(0, Math.floor((Number(key) * 50) / route.step))); return list.map(([, , ...steps]) => shape(unpack(steps, route.x[i], route.z[i]))); });
    this.water = water.areas.map(([outer, ...holes]) => shape(unpack(outer), { holes: holes.map((h) => unpack(h)) }));
    const line = (flat) => { const out = []; for (let i = 0; i < flat.length; i += 3) out.push([flat[i], flat[i + 2]]); return shape(out); };
    this.rails = [...layout.tracks.filter((t) => t.length > 3).map(line), shape(route.x.map((x, i) => [x, route.z[i]]))];
    this.high = chains.map((c) => Object.assign(line(c.pts.flat()), { width: c.width }));
  }

  #draw(x, z) {
    if (!this.roads) this.#prepare();
    const g = this.paper.getContext("2d"), k = SCALE * this.ratio, half = this.span / 2, box = [x - half, z - half, x + half, z + half];
    const near = (list) => list.filter(({ box: b }) => b[2] > box[0] && b[0] < box[2] && b[3] > box[1] && b[1] < box[3]);
    const trace = (points) => points.forEach(([a, c], i) => (i ? g.lineTo(a, c) : g.moveTo(a, c)));
    const stroke = (list, color, width) => { g.strokeStyle = color; for (const s of list) { g.lineWidth = width(s); g.beginPath(); trace(s.points); g.stroke(); } };
    g.setTransform(k, 0, 0, k, -box[0] * k, -box[1] * k);
    g.fillStyle = INK.land;
    g.fillRect(box[0], box[1], this.span, this.span);
    g.lineJoin = g.lineCap = "round";
    g.fillStyle = INK.water;
    for (const { points, holes } of near(this.water)) { g.beginPath(); for (const ring of [points, ...holes]) { trace(ring); g.closePath(); } g.fill("evenodd"); }
    // 沿線の外側の街。読み終わっている区画だけを描く
    g.fillStyle = INK.house;
    let waiting = false;
    if (!this.data.streets.roads.length) waiting = true;
    for (const { a, c, name, x: cx, z: cz } of this.data.city.names ?? []) {
      const { tile } = this.data.city.head;
      if ((a + 1) * tile < box[0] || a * tile > box[2] || (c + 1) * tile < box[1] || c * tile > box[3]) continue;
      const data = this.data.city.tiles.get(name)?.data;
      if (!data) { waiting = true; continue; }
      for (let b = 0, at = 0; b < data.n; b++) {
        let px = cx, pz = cz;
        const from = at, end = at + data.sides[b];
        const reach = Math.hypot(cx + data.dx[from] / 10 - x, cz + data.dz[from] / 10 - z) < half * 1.6;
        if (reach) g.beginPath();
        for (; at < end; at++) { px += data.dx[at] / 10; pz += data.dz[at] / 10; if (reach) at === from ? g.moveTo(px, pz) : g.lineTo(px, pz); }
        if (reach) g.fill();
      }
    }
    for (const { points } of near(this.houses)) { g.beginPath(); trace(points); g.fill(); }
    const roads = [...near(this.roads), ...near(this.data.streets.roads)];
    stroke(roads, INK.edge, (s) => Math.max(1.6, s.width) + 1.8);
    stroke(roads, INK.road, (s) => Math.max(1.6, s.width));
    stroke(near(this.high), INK.high, (s) => s.width);
    stroke(near(this.rails), INK.rail, () => 1.7);
    this.drawn = { x, z, waiting, at: performance.now() };
  }

  /** 自分のいる所 (x, z) と向き yaw（0 が南、左へ回ると増える）。 */
  update({ x, z }, yaw) {
    const { drawn, canvas, ratio } = this;
    if (!drawn || Math.max(Math.abs(drawn.x - x), Math.abs(drawn.z - z)) > SPARE - 5 || (drawn.waiting && performance.now() - drawn.at > 2000)) this.#draw(x, z);
    const g = canvas.getContext("2d"), k = SCALE * ratio, full = canvas.width, place = (px, pz) => [full / 2 + (px - x) * k, full / 2 + (pz - z) * k];
    const [left, top] = place(this.drawn.x - this.span / 2, this.drawn.z - this.span / 2);
    g.drawImage(this.paper, left, top);
    g.font = `bold ${11 * ratio}px "Yu Gothic UI", sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    for (const t of this.data.stations) {
      const [px, at] = place(t.x, t.z), pz = Math.hypot(px - full / 2, at - full / 2) < 20 * ratio ? full / 2 + 20 * ratio : at; // 自分の矢印と重ならないように下げる
      if (px < 0 || pz < 0 || px > full || pz > full) continue;
      const wide = g.measureText(t.name).width / 2 + 4 * ratio, tx = Math.min(full - wide, Math.max(wide, px));
      g.lineWidth = 3.5 * ratio;
      g.strokeStyle = "#ffffff";
      g.strokeText(t.name, tx, pz);
      g.fillStyle = INK.station;
      g.fillText(t.name, tx, pz);
    }
    g.save();
    g.translate(full / 2, full / 2);
    g.rotate(Math.PI - yaw);
    g.beginPath();
    for (const [i, [a, c]] of [[0, -9], [6.5, 7], [0, 3.6], [-6.5, 7]].entries()) i ? g.lineTo(a * ratio, c * ratio) : g.moveTo(a * ratio, c * ratio);
    g.closePath();
    g.fillStyle = "#e0341f";
    g.strokeStyle = "#ffffff";
    g.lineWidth = 2 * ratio;
    g.stroke();
    g.fill();
    g.restore();
    g.fillStyle = "#3a4046";
    g.fillText("北", full - 13 * ratio, 21 * ratio);
    g.beginPath();
    g.moveTo(full - 13 * ratio, 5 * ratio); g.lineTo(full - 9 * ratio, 13 * ratio); g.lineTo(full - 17 * ratio, 13 * ratio);
    g.fill();
  }
}
