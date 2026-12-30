// 歩いているときに右下へ出す、小さな地図。上が北で、まん中の矢印が自分の向き。
// 動かない物は大きめの紙に描いておき、離れたときだけ描き直す。
const SIZE = 176, SCALE = 0.55, ZOOM = [0.025, 2.2]; // 地図の一辺（CSS の画素）と、1 m あたりの画素（初めの値と、拡大縮小の範囲）
const SPARE = 90; // 紙の、地図からはみ出す余り (m)
// 縮めたときは、あらかじめ焼いた全体の絵 (app/data/map.png) を使う。焼き方は AGENTS.md の「全体の地図」にある。
const WHOLE = { box: [-16200, -9400, 5400, 6600], scale: 0.1, below: 0.15 }; // 絵の範囲 (m)、1 m あたりの画素、これより縮めたときに使う倍率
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
    this.whole = new Image();
    this.whole.src = new URL("data/map.png?v=1", import.meta.url).href;
    this.zoom(SCALE);
    this.pan = { x: 0, z: 0 }; // 地図の中心の、自分からのずれ (m)。ドラッグで動かす
    this.dragged = false;
    canvas.addEventListener("pointerdown", (e) => {
      const from = { x: e.clientX, y: e.clientY, pan: { ...this.pan } };
      this.dragged = false;
      canvas.setPointerCapture(e.pointerId);
      const move = (m) => {
        if (Math.hypot(m.clientX - from.x, m.clientY - from.y) > 4) this.dragged = true;
        if (this.dragged) this.pan = { x: from.pan.x - (m.clientX - from.x) / this.scale, z: from.pan.z - (m.clientY - from.y) / this.scale };
      };
      const up = () => { canvas.removeEventListener("pointermove", move); canvas.removeEventListener("pointerup", up); setTimeout(() => (this.dragged = false)); };
      canvas.addEventListener("pointermove", move);
      canvas.addEventListener("pointerup", up);
    });
    canvas.addEventListener("wheel", (e) => { e.preventDefault(); this.zoom(this.scale * Math.exp(-e.deltaY * 0.002)); }, { passive: false });
  }

  /** 1 m あたりの画素を変える。紙は描き直す。 */
  zoom(scale) {
    this.scale = Math.min(ZOOM[1], Math.max(ZOOM[0], scale));
    this.span = SIZE / this.scale + SPARE * 2; // 紙に描く範囲の一辺 (m)
    this.paper.width = this.paper.height = Math.ceil(this.span * this.scale * this.ratio);
    this.drawn = null;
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

  /** 水・道路・高架・線路を、box の範囲に描く。detail なら、建物も描く（沿線の外側の街は、読み終わった区画だけ）。読み終わっていない物があれば true を返す。 */
  #layers(g, box, thin, detail, [x, z] = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2], half = (box[2] - box[0]) / 2) {
    const near = (list) => list.filter(({ box: b }) => b[2] > box[0] && b[0] < box[2] && b[3] > box[1] && b[1] < box[3]);
    const trace = (points) => points.forEach(([a, c], i) => (i ? g.lineTo(a, c) : g.moveTo(a, c)));
    const stroke = (list, color, width) => { g.strokeStyle = color; for (const s of list) { g.lineWidth = width(s); g.beginPath(); trace(s.points); g.stroke(); } };
    g.lineJoin = g.lineCap = "round";
    g.fillStyle = INK.water;
    for (const { points, holes } of near(this.water)) { g.beginPath(); for (const ring of [points, ...holes]) { trace(ring); g.closePath(); } g.fill("evenodd"); }
    let waiting = !this.data.streets.roads.length;
    if (detail) { // 沿線の外側の街。読み終わっている区画だけを描く
      g.fillStyle = INK.house;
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
    }
    const roads = [...near(this.roads), ...near(this.data.streets.roads)];
    stroke(roads, INK.edge, (s) => Math.max(1.6, s.width, thin) + 1.8);
    stroke(roads, INK.road, (s) => Math.max(1.6, s.width, thin));
    stroke(near(this.high), INK.high, (s) => Math.max(s.width, thin));
    stroke(near(this.rails), INK.rail, () => Math.max(1.7, thin * 1.3));
    return waiting;
  }

  #draw(x, z) {
    if (!this.roads) this.#prepare();
    const g = this.paper.getContext("2d"), k = this.scale * this.ratio, half = this.span / 2, box = [x - half, z - half, x + half, z + half];
    g.setTransform(k, 0, 0, k, -box[0] * k, -box[1] * k);
    g.fillStyle = INK.land;
    g.fillRect(box[0], box[1], this.span, this.span);
    const waiting = this.#layers(g, box, 1.1 / this.scale, true, [x, z], half); // 縮めたときも、線が1画素ほどは残るように
    this.drawn = { x, z, waiting, at: performance.now() };
  }

  /** 全体の絵を焼く（?bakemap で呼ぶ）。道路・水・高架・線路だけを、WHOLE の倍率で描いて返す。 */
  async bake() {
    if (!this.roads) this.#prepare();
    for (let i = 0; i < 600 && !this.data.streets.roads.length; i++) await new Promise((done) => setTimeout(done, 100));
    const { box, scale } = WHOLE, canvas = document.createElement("canvas"), g = canvas.getContext("2d");
    canvas.width = Math.ceil((box[2] - box[0]) * scale);
    canvas.height = Math.ceil((box[3] - box[1]) * scale);
    g.setTransform(scale, 0, 0, scale, -box[0] * scale, -box[1] * scale);
    g.fillStyle = INK.land;
    g.fillRect(box[0], box[1], box[2] - box[0], box[3] - box[1]);
    this.#layers(g, box, 1.1 / scale, false);
    return canvas;
  }
  /** 地図の上で押した画面の位置 (clientX, clientY) が指す、街の位置 { x, z }。まだ描いていなければ null。 */
  pick(clientX, clientY) {
    if (!this.center) return null;
    const box = this.canvas.getBoundingClientRect();
    return { x: this.center.x + (clientX - box.left - box.width / 2) / this.scale, z: this.center.z + (clientY - box.top - box.height / 2) / this.scale };
  }

  /** 自分のいる所 (x, z) と向き yaw（0 が南、左へ回ると増える）。 */
  update({ x, z }, yaw) {
    const { drawn, canvas, ratio } = this;
    const me = { x, z };
    x += this.pan.x;
    z += this.pan.z;
    this.center = { x, z };
    const g = canvas.getContext("2d"), k = this.scale * ratio, full = canvas.width, place = (px, pz) => [full / 2 + (px - x) * k, full / 2 + (pz - z) * k];
    if (this.scale < WHOLE.below && this.whole.naturalWidth) { // 縮めたときは、焼いた絵を使う
      const [bx0, bz0, bx1, bz1] = WHOLE.box, [left, top] = place(bx0, bz0);
      g.fillStyle = INK.land;
      g.fillRect(0, 0, full, full);
      g.drawImage(this.whole, left, top, (bx1 - bx0) * k, (bz1 - bz0) * k);
    } else {
      if (!drawn || Math.max(Math.abs(drawn.x - x), Math.abs(drawn.z - z)) > SPARE - 5 || (drawn.waiting && performance.now() - drawn.at > 2000)) this.#draw(x, z);
      const [left, top] = place(this.drawn.x - this.span / 2, this.drawn.z - this.span / 2);
      g.drawImage(this.paper, left, top);
    }
    g.font = `bold ${11 * ratio}px "Yu Gothic UI", sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    for (const t of this.data.stations) {
      const [px, at] = place(t.x, t.z), [mx, mz] = place(me.x, me.z), pz = Math.hypot(px - mx, at - mz) < 20 * ratio ? mz + 20 * ratio : at; // 自分の矢印と重ならないように下げる
      if (px < 0 || pz < 0 || px > full || pz > full) continue;
      const wide = g.measureText(t.name).width / 2 + 4 * ratio, tx = Math.min(full - wide, Math.max(wide, px));
      g.lineWidth = 3.5 * ratio;
      g.strokeStyle = "#ffffff";
      g.strokeText(t.name, tx, pz);
      g.fillStyle = INK.station;
      g.fillText(t.name, tx, pz);
    }
    g.save();
    g.translate(...place(me.x, me.z));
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
