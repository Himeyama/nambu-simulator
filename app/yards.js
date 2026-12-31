// 建物の敷地。建物の周りの地面をコンクリート・砂利・土などに塗り分け、線路に近い家には塀や生け垣を付ける。
// 近くの区画だけを作り、離れたら片づける。塀は、道路・線路・ホーム・川・ほかの建物にかかる所には立てない。
import * as THREE from "three";
import { PHOTO, SKIN } from "./photos.js?v=90";
import { BOUNCE, detail, OVERLAY, PHOTOS, ROUGH, TERRAIN } from "./surface.js?v=90";

const GROUND = -0.6;
const CHUNK = 50; // buildings.json の1区画の長さ (m)
const AHEAD = 900, BEHIND = 350; // 敷地を作る範囲 (m)。この手前で、周りの地面の色になじませる
const PATCH = 9; // 地形に沿わせるために敷地を分ける大きさ (m)
const WALLED = 220; // 塀を付ける、線路からの距離 (m)
const STEP = 0.8; // 塀を立てられるか調べる間隔 (m)
const GATE = 2.8; // 門の幅 (m)
const WIDE = ["登戸", "宿河原", "武蔵中原", "川崎"]; // 駅前まで細かく作った駅。塀を付けない

// 敷地の種類（surface.js の tone の値）。同じ値を並べるほど多くなる
const COVERS = { house: [0.5, 0.5, 0.5, 0.7, 0.7, 0.9, 0.9, 0.1], other: [0.5, 0.5, 0.1, 0.1, 2] };
const FENCES = [
  { tints: ["#a9a8a2", "#b7b3a9", "#96969a"], high: [1.1, 1.5], half: 0.06, leafy: 0 }, // ブロック塀
  { tints: ["#e2dccd", "#d3c9b8", "#d8d9d6", "#b99f8a"], high: [1.2, 1.6], half: 0.08, leafy: 0 }, // 塗り壁
  { tints: ["#54713a", "#4b6636", "#667d3f"], high: [0.9, 1.5], half: 0.3, leafy: 1 }, // 生け垣
];

function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (rng, list) => list[Math.floor(rng() * list.length)];

/** 建物を囲む、いちばん長い壁にそろえた長方形。中心 (x, z)、縦の向き (ux, uz)、縦横の半分 a, c。すき間の多い形なら loose。 */
function frame(ring) {
  let long = 0, ux = 1, uz = 0, size = 0;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    size += (p[0] * q[1] - q[0] * p[1]) / 2;
    if (l > long) [long, ux, uz] = [l, (q[0] - p[0]) / l, (q[1] - p[1]) / l];
  });
  const along = ring.map(([x, z]) => x * ux + z * uz), across = ring.map(([x, z]) => z * ux - x * uz);
  const [a0, a1, c0, c1] = [Math.min(...along), Math.max(...along), Math.min(...across), Math.max(...across)], a = (a1 - a0) / 2, c = (c1 - c0) / 2;
  const m = (a0 + a1) / 2, n = (c0 + c1) / 2;
  return { x: m * ux - n * uz, z: m * uz + n * ux, ux, uz, a, c, loose: Math.abs(size) < 4 * a * c * 0.5 };
}
/** (x, z) が、長方形を pad だけ広げた中か。 */
const within = (f, x, z, pad) => Math.abs((x - f.x) * f.ux + (z - f.z) * f.uz) < f.a + pad && Math.abs((z - f.z) * f.ux - (x - f.x) * f.uz) < f.c + pad;

export class Yards {
  /** blocked(x, z) は、道路・線路・川など、塀を立てられない所か。 */
  constructor(world, { route, buildings, lines, terrain }, blocked) {
    Object.assign(this, { world, route, buildings, lines, terrain, blocked, chunks: new Map(), plots: new Map() });
    this.gaps = new Set(route.gaps.map(([index, side]) => `${index},${side}`));
    this.cover = detail(new THREE.MeshStandardMaterial({ depthWrite: false, roughness: 0.93 }), "yard", {
      head: "attribute vec4 aLot; varying vec4 lot;",
      vertex: "lot = aLot;",
      tail: OVERLAY,
      pars: `varying vec4 lot;${TERRAIN}`,
      // 目地と縁石を引き、遠くでは周りの地面の平均の色に近づける
      paint: `
        float depth = vViewPosition.z, near_ = smoothstep(70.0, 15.0, depth);
        vec4 look = tone(lot.w);
        vec3 bed = plot(look, local.xz, depth);
        vec2 slab = abs(fract(lot.xy / (lot.w > 1.5 ? 0.4 : 2.6)) - 0.5);
        float joint = smoothstep(lot.w > 1.5 ? 0.44 : 0.485, 0.5, max(slab.x, slab.y)) * (lot.w > 1.5 || (lot.w > 0.34 && lot.w < 0.62) ? 1.0 : 0.0);
        bed *= 1.0 - 0.35 * joint * near_;
        bed = mix(bed, vec3(0.27, 0.265, 0.25), smoothstep(0.2, 0.14, lot.z) * smoothstep(160.0, 60.0, depth));
        diffuseColor.rgb = mix(bed, yard(vec4(0.146, 0.149, 0.149, 0.0), local.xz, depth), smoothstep(450.0, 800.0, depth));`,
      bump: ROUGH,
      shade: BOUNCE,
      uniforms: PHOTOS,
    });
    this.fence = detail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), "fence", {
      head: "attribute vec3 aSpot; varying vec3 spot;",
      vertex: "spot = aSpot;",
      pars: `varying vec3 spot;${PHOTO}`,
      uniforms: PHOTOS,
      // 生け垣は葉の濃淡、塀はブロックの目地と、足元の汚れ
      paint: `
        float near_ = smoothstep(60.0, 12.0, vViewPosition.z);
        if (spot.z > 0.5) {
          float leaf = noise(spot.xy * 9.0) * 0.6 + noise(spot.xy * 23.0) * 0.4;
          diffuseColor.rgb *= mix(0.8, 0.3 + leaf, 0.35 + 0.65 * near_) * (0.75 + 0.25 * smoothstep(0.0, 0.9, spot.y));
        } else {
          diffuseColor.rgb *= mix(vec3(1.0), shot_(spot.xy, ${SKIN.rough}.0), 0.85) * (0.8 + 0.3 * noise(spot.xy * vec2(3.0, 0.4)));
          vec2 block = spot.xy / vec2(0.4, 0.2);
          block.x += 0.5 * mod(floor(block.y), 2.0);
          vec2 edge = abs(fract(block) - 0.5);
          diffuseColor.rgb *= 1.0 - 0.16 * near_ * step(0.46, max(edge.x * 0.98, edge.y)) - 0.2 * smoothstep(0.5, 0.0, spot.y) * noise(spot.xy * 2.0);
        }`,
    });
    this.materials = [this.cover, this.fence];
  }

  /** 区画 index の建物を囲む長方形と、敷地の広さ。 */
  #plots(index) {
    if (this.plots.has(index)) return this.plots.get(index);
    const { route } = this, origin = route.at(Math.max(0, index * CHUNK)), rng = seeded(index * 7919 + 17), list = [];
    for (const [type, , ...steps] of this.buildings[index] ?? []) {
      const ring = [], luck = rng(), wide = rng();
      for (let i = 0, x = origin.x, z = origin.z; i < steps.length; i += 2) ring.push([(x += steps[i] / 10), (z += steps[i + 1] / 10)]);
      const f = frame(ring); // 種類が 100 以上の建物は、下を通れる
      list.push({ ...f, loose: f.loose || type > 99, id: index * 1000 + list.length, luck, house: type === 0 && !f.loose, pad: type === 0 ? 1.1 + wide * 1.1 : 1.8 + wide * 2, reach: Math.hypot(f.a, f.c) + 4 });
    }
    this.plots.set(index, list);
    return list;
  }

  /** 点の距離程 s と横位置 d、そこでの線路の向き (ux, uz)。guess は、近い距離程の見当。 */
  #along(x, z, guess) {
    let s = guess, d = 0, ux = 0, uz = 1;
    for (let i = 0; i < 3; i++) {
      const p = this.route.at(s), a = this.route.angle(s), dx = x - p.x, dz = z - p.z;
      [ux, uz] = [Math.sin(a), Math.cos(a)];
      d = dx * uz - dz * ux;
      s += dx * ux + dz * uz;
    }
    return { s, d, ux, uz };
  }

  /** 線路の敷地・ホーム・駅舎・自動生成の建物の列にかかるか。 */
  #reserved(s, d) {
    if (Math.abs(d) > 110) return false;
    const { left, right } = this.lines.bounds(s);
    if (d > right - 1.2 && d < left + 1.2) return true;
    if (Math.abs(d) < 56 && this.gaps.has(`${Math.floor(s / CHUNK)},${Math.sign(d)}`)) return true;
    return this.lines.stations.some((t) => {
      const at = s - t.middle;
      if (WIDE.includes(t.name) && Math.abs(at) < 200 && Math.abs(d) < 110) return true;
      return [...(t.halls ?? []), ...(t.bridges ?? [])].some((h) => at > h.s[0] - 4 && at < h.s[1] + 4 && d > h.d[0] - 4 && d < h.d[1] + 4);
    });
  }

  #build(index) {
    const plots = this.#plots(index), cover = { position: [], normal: [], aLot: [], index: [] }, fence = { position: [], normal: [], color: [], aSpot: [] };
    const others = [-2, -1, 0, 1, 2].flatMap((k) => this.#plots(index + k));
    for (const plot of plots) {
      if (plot.loose) continue; // 隣の塀がかからないように、調べるときだけ使う
      this.#pave(cover, plot);
      const place = this.#along(plot.x, plot.z, index * CHUNK);
      if (plot.house && Math.abs(place.d) < WALLED && plot.luck < 0.8) this.#enclose(fence, plot, others.filter((o) => o !== plot && Math.hypot(o.x - plot.x, o.z - plot.z) < o.reach + plot.reach), place);
    }
    const mesh = ({ index, ...lists }, material) => {
      const geometry = new THREE.BufferGeometry();
      if (index) geometry.setIndex(index);
      for (const [name, list] of Object.entries(lists)) geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, name === "aLot" ? 4 : 3));
      const made = new THREE.Mesh(geometry, material);
      made.receiveShadow = true;
      this.world.add(made);
      return made;
    };
    const made = [];
    if (cover.position.length) {
      made.push(mesh(cover, this.cover));
      made[0].renderOrder = -0.88; // 地面のすぐ後、川と道路より前
    }
    if (fence.position.length) {
      const m = mesh(fence, this.fence);
      m.castShadow = true;
      made.push(m);
    }
    return made;
  }

  /** 敷地を塗る。aLot は、敷地の中の位置 (m)・縁からの距離・種類。 */
  #pave({ position, normal, aLot, index }, plot) {
    const { terrain } = this, { x, z, ux, uz } = plot, a = plot.a + plot.pad, c = plot.c + plot.pad, kind = pick(seeded(plot.id), plot.house ? COVERS.house : COVERS.other);
    // 縁石を引けるように、外側の PATCH より細い帯と内側に分ける
    const cuts = (half) => { const n = Math.max(1, Math.ceil((half * 2 - 1) / PATCH)); return [-half, ...Array.from({ length: n + 1 }, (_, i) => (half - 0.5) * ((2 * i) / n - 1)), half]; };
    const us = cuts(a), vs = cuts(c), base = position.length / 3, up = terrain.normal(x, z), n = vs.length;
    us.forEach((u, i) => vs.forEach((v, k) => {
      const px = x + ux * u - uz * v, pz = z + uz * u + ux * v, here = base + i * n + k;
      position.push(px, GROUND + terrain.at(px, pz), pz);
      normal.push(...up);
      aLot.push(u, v, Math.min(a - Math.abs(u), c - Math.abs(v)), kind);
      if (i && k) index.push(here - n - 1, here, here - 1, here - n - 1, here - n, here);
    }));
  }

  /** 敷地の縁に塀を立てる。near は、近くの建物の敷地。先に作る敷地の中には立てないので、隣の塀と重ならない。place は、線路から見た敷地の位置。 */
  #enclose(out, plot, near, place) {
    const { x, z, ux, uz } = plot, a = plot.a + plot.pad - 0.1, c = plot.c + plot.pad - 0.1, rng = seeded(plot.id + 5), style = pick(rng, FENCES), high = style.high[0] + rng() * (style.high[1] - style.high[0]), tint = new THREE.Color(pick(rng, style.tints));
    const at = (u, v) => [x + ux * u - uz * v, z + uz * u + ux * v], corners = [at(-a, -c), at(a, -c), at(a, c), at(-a, c)];
    const reserved = (dx, dz) => this.#reserved(place.s + dx * place.ux + dz * place.uz, place.d + dx * place.uz - dz * place.ux);
    const free = (px, pz) => !near.some((o) => within(o, px, pz, o.house && o.id < plot.id ? o.pad + 0.3 : 0.5)) && !reserved(px - x, pz - z) && !this.blocked(px, pz);
    const sides = corners.map((p, i) => { const q = corners[(i + 1) % 4], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return { p, q, l, nx: (q[1] - p[1]) / l, nz: (p[0] - q[0]) / l }; });
    // 道に面した辺に門を空ける
    const front = sides.findIndex(({ p, q, nx, nz }) => this.blocked((p[0] + q[0]) / 2 + nx * 2, (p[1] + q[1]) / 2 + nz * 2)), open = front < 0 ? Math.floor(rng() * 4) : front, gate = 0.3 + rng() * 0.4;
    sides.forEach(({ p, q, l }, side) => {
      const n = Math.ceil(l / STEP), point = (k) => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n];
      const ok = Array.from({ length: n + 1 }, (_, k) => !(side === open && Math.abs((k / n - gate) * l) < GATE / 2) && free(...point(k)));
      for (let k = 0, from = 0; k <= n; k++) {
        if (!ok[k]) from = k + 1;
        else if (k === n || !ok[k + 1]) if (k - from >= 2) this.#fence(out, point(from), point(k), style, high, tint);
      }
    });
  }

  /** 点 p から q までの塀。地形に沿わせて 4 m ごとに分ける。 */
  #fence({ position, normal, color, aSpot }, p, q, { half, leafy }, high, tint) {
    const { terrain } = this, l = Math.hypot(q[0] - p[0], q[1] - p[1]), ux = (q[0] - p[0]) / l, uz = (q[1] - p[1]) / l, n = Math.ceil(l / 4), slim = half * (leafy ? 0.75 : 1);
    /** 塀に沿った位置 t、横 side、高さ y の点。 */
    const at = (t, side, y) => { const x = p[0] + ux * t, z = p[1] + uz * t, w = (y > 0 ? slim : half) * side; return { p: [x - uz * w, GROUND + terrain.at(x, z) + y, z + ux * w], s: [t, y, leafy] }; };
    const quad = (list, way) => { for (const i of [0, 1, 2, 0, 2, 3]) { position.push(...list[i].p); aSpot.push(...list[i].s); normal.push(...way); color.push(tint.r, tint.g, tint.b); } };
    for (let i = 0; i < n; i++) {
      const s = -half + ((l + 2 * half) * i) / n, e = -half + ((l + 2 * half) * (i + 1)) / n, low = -0.25;
      quad([at(s, 1, low), at(e, 1, low), at(e, 1, high), at(s, 1, high)], [-uz, 0, ux]);
      quad([at(e, -1, low), at(s, -1, low), at(s, -1, high), at(e, -1, high)], [uz, 0, -ux]);
      const top = [at(s, 1, high), at(e, 1, high), at(e, -1, high), at(s, -1, high)];
      top.forEach((v, k) => { v.s = [v.s[0], high + (k > 1 ? half * 2 : 0), leafy]; });
      quad(top, [0, 1, 0]);
    }
    quad([at(-half, -1, -0.25), at(-half, 1, -0.25), at(-half, 1, high), at(-half, -1, high)], [-ux, 0, -uz]);
    quad([at(l + half, 1, -0.25), at(l + half, -1, -0.25), at(l + half, -1, high), at(l + half, 1, high)], [ux, 0, uz]);
  }

  /** 距離程 position の前後の区画をそろえる。1回に1区画だけ、近い順に作る。around なら、後ろも前と同じだけ作る。 */
  update(position, around = false, way = 1) {
    const first = Math.floor((position - (around || way < 0 ? AHEAD : BEHIND)) / CHUNK), last = Math.floor((position + (around || way > 0 ? AHEAD : BEHIND)) / CHUNK), here = position / CHUNK;
    for (const [index, meshes] of this.chunks) if (index < first || index > last) {
      for (const mesh of meshes) { mesh.removeFromParent(); mesh.geometry.dispose(); }
      this.chunks.delete(index);
    }
    let next = null;
    for (let index = first; index <= last; index++) if (!this.chunks.has(index) && (next === null || Math.abs(index - here) < Math.abs(next - here))) next = index;
    if (next !== null) this.chunks.set(next, this.#build(next));
  }
}
