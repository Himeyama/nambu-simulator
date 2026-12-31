// 鉄道の信号機。駅の手前に場内、駅の先に出発、その間に閉塞信号を立てる。
// 1区間に1本しか入れない。前の区間に列車がいれば赤、その手前は黄、さらに手前は緑になる。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { beside } from "./clear.js?v=90";

const HALF = 60, BLOCK = 620, SHOWN = 1000;
const COLORS = { green: "#19e08a", yellow: "#ffb01c", red: "#ff2a1c" };
const ORDER = ["green", "yellow", "red"]; // 上から

function paint(geometry, value) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry, c = new THREE.Color(value);
  g.deleteAttribute("uv");
  g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
  return g;
}
const box = (w, h, d, x, y, z, value) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), value);
const HEAD = 4.15, STEP = 0.42; // まん中の灯の高さと間隔
const lampY = (i) => HEAD + (1 - i) * STEP;

/** 灯は -z（近づく列車）を向く。 */
function frame() {
  const parts = [paint(new THREE.CylinderGeometry(0.075, 0.09, 5.2, 12).translate(0, 2, 0.14), "#8f979a"), box(0.42, 0.35, 0.42, 0, -0.5, 0.14, "#a9a8a1")];
  const shape = new THREE.Shape();
  shape.absarc(0, STEP, 0.33, 0, Math.PI);
  shape.absarc(0, -STEP, 0.33, Math.PI, Math.PI * 2);
  parts.push(paint(new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false, curveSegments: 16 }).translate(0, HEAD, 0), "#131517"));
  parts.push(box(0.36, 1.3, 0.16, 0, HEAD, 0.12, "#2a2d2f"));
  for (let i = 0; i < 3; i++) {
    const hood = new THREE.CylinderGeometry(0.15, 0.15, 0.26, 16, 1, true, Math.PI * 0.5, Math.PI).rotateX(Math.PI / 2);
    parts.push(paint(hood.translate(0, lampY(i), -0.13), "#131517"));
  }
  // はしご
  for (const x of [-0.17, 0.17]) parts.push(box(0.03, 3.6, 0.03, x, 1.6, 0.42, "#8f979a"));
  for (let y = 0; y < 3.4; y += 0.32) parts.push(box(0.34, 0.025, 0.025, 0, y, 0.42, "#8f979a"));
  return mergeGeometries(parts);
}
function glow() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d"), light = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  light.addColorStop(0, "rgba(255,255,255,.9)");
  light.addColorStop(0.3, "rgba(255,255,255,.28)");
  light.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = light;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

export class Signals {
  /** clear を渡すと、ほかの路線の線路に当たる所にも立てない。 */
  constructor(world, route, lines, clear = null) {
    const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide });
    this.dark = new THREE.MeshStandardMaterial({ color: "#1c2022", roughness: 0.25 });
    this.materials = [metal, this.dark];
    this.lit = Object.fromEntries(ORDER.map((name) => [name, new THREE.MeshBasicMaterial({ color: new THREE.Color(COLORS[name]).multiplyScalar(2.2) })]));
    const halo = glow();
    this.halo = Object.fromEntries(ORDER.map((name) => [name, new THREE.SpriteMaterial({ map: halo, color: COLORS[name], blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })]));
    const shape = frame(), lens = new THREE.CircleGeometry(0.125, 20).rotateY(Math.PI);

    this.way = 1; // 自分の進む向き
    this.list = [];
    for (const way of [1, -1]) {
      const own = way > 0 ? "up" : "down";
      const track = (s) => (way > 0 ? 0 : lines.downAt(s));
      /** 線路の左脇で、ホーム・踏切・隣の線路に当たらない所を探す。 */
      const stand = (s, step = -4) => {
        for (let k = 0; k < 40; k++, s += way * step) {
          const d = track(s) + way * 2.45;
          if (route.crossings.some((c) => Math.abs(c - s) < 9) || lines.covered(s)) continue;
          if ((s - 2) % 50 < 2.5 || (s - 2) % 50 > 47.5) continue; // 架線柱
          if (lines.stations.some((t) => t.platforms.some((p) => s > t.middle + p.from - 2 && s < t.middle + p.to + 2 && d < lines.edge(p.left, s) + 0.5 && d > lines.edge(p.right, s) - 0.5))) continue;
          const others = [0, lines.downAt(s), ...lines.sidings.map((e) => (e.low ? null : lines.extraAt(e, s))).filter((v) => v !== null)];
          if (others.some((v) => Math.abs(v - d) < 2.05)) continue;
          if (clear) { const p = beside(route, s, d); if (clear.hit(p.x, p.z, p.h - 0.5, p.h + 5, 2.05)) continue; }
          return s;
        }
        return null;
      };
      const marks = [], before = 150 + (lines.cars * lines.stock.long) / 2; // 場内信号から駅の中心まで (m)
      const stations = way > 0 ? lines.stations : [...lines.stations].reverse();
      const reach = (t) => Math.max(...t.platforms.filter((p) => [p.left, p.right].some((e) => e[0] === own)).map((p) => (way > 0 ? p.to : -p.from)));
      stations.forEach((t, i) => {
        const home = stand(t.middle - way * before);
        if (home !== null) marks.push({ s: home, kind: "場内" });
        const next = stations[i + 1];
        if (!next) return;
        const start = stand(t.middle + way * (Math.max(reach(t), 72) + 10), 3);
        if (start === null) return;
        marks.push({ s: start, kind: "出発" });
        const end = next.middle - way * before, n = Math.round(Math.abs(end - start) / BLOCK);
        for (let k = 1; k < n; k++) {
          const s = stand(start + ((end - start) * k) / n);
          if (s !== null) marks.push({ s, kind: "閉塞" });
        }
      });
      marks.sort((a, b) => (a.s - b.s) * way);
      const kept = marks.filter((m, i) => m.s > 0 && m.s < route.end && (!i || Math.abs(m.s - marks[i - 1].s) > 60));
      kept.forEach((mark, i) => {
        const p = route.at(mark.s), a = route.angle(mark.s), d = track(mark.s) + way * 2.45, group = new THREE.Group();
        const body = new THREE.Mesh(shape, metal);
        body.castShadow = body.receiveShadow = true;
        group.add(body);
        const lamps = ORDER.map((_, k) => {
          const mesh = new THREE.Mesh(lens, this.dark);
          mesh.position.set(0, lampY(k), -0.03);
          group.add(mesh);
          return mesh;
        });
        const sprite = new THREE.Sprite(this.halo.green);
        sprite.position.set(0, HEAD, -0.3);
        group.add(sprite);
        group.position.set(p.x + Math.cos(a) * d, p.h + (way > 0 ? 0 : lines.riseAt(mark.s)), p.z - Math.sin(a) * d);
        group.rotation.y = a + (way > 0 ? 0 : Math.PI);
        group.visible = false;
        world.add(group);
        this.list.push({ ...mark, way, group, lamps, sprite, order: i, end: kept[i + 1]?.s ?? mark.s + way * 900, aspect: "" });
      });
    }
  }

  /** trains: [{ center, way, half }]（自分も含む）。half は編成の長さの半分 */
  update(position, trains) {
    for (const way of [1, -1]) {
      const row = this.list.filter((q) => q.way === way);
      let ahead = "green";
      for (let i = row.length - 1; i >= 0; i--) {
        const q = row[i], low = Math.min(q.s, q.end), high = Math.max(q.s, q.end);
        const taken = trains.some((t) => t.way === way && t.center + (t.half ?? HALF) > low && t.center - (t.half ?? HALF) < high);
        const aspect = taken ? "red" : ahead === "red" ? "yellow" : "green";
        ahead = aspect;
        if (aspect !== q.aspect) {
          q.aspect = aspect;
          q.lamps.forEach((lamp, k) => { lamp.material = ORDER[k] === aspect ? this.lit[aspect] : this.dark; });
          q.sprite.material = this.halo[aspect];
          q.sprite.position.y = lampY(ORDER.indexOf(aspect));
        }
        const far = (q.s - position) * way;
        q.group.visible = Math.abs(far) < SHOWN;
        // 遠くでも見つけられるよう、にじみを距離に応じて少し大きくする。裏側からは見えない
        q.sprite.visible = way === this.way && far > -2;
        q.sprite.scale.setScalar(0.55 + Math.max(0, far) * 0.0035);
      }
    }
  }

  /** 距離程 position から、前方でいちばん近い赤信号までの距離 (m)。途中に別の信号があっても見つける。なければ Infinity。 */
  nextRed(position) {
    return Math.min(...this.list.filter((q) => q.way === this.way && q.aspect === "red").map((q) => (q.s - position) * q.way).filter((d) => d > 0));
  }
}
