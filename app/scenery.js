// 沿線の街を、走った距離に合わせて区画ごとに組み立てる。
// 実在の建物は PLATEAU の輪郭と高さから作り、データの無い区画だけ自動生成する。
// 線路ぎわの物は「横位置（左が正）・高さ・距離程」で組み立ててから、実際のカーブに沿わせる。反対方向の線路は横位置 -3.8。
import * as THREE from "three";
import { FRONT_CAVES, FRONTS, frontage } from "./fronts.js?v=89";
import { WALLS, wallTexture } from "./facades.js?v=89";
import { beam, crossed, gantry, mast, yardGantry } from "./catenary.js?v=89";
import { SIGHT, SUN } from "./light.js?v=89";
import { ballast, plain, sleepers, steel, wall } from "./surface.js?v=89";
import { SKINS, lefront, tamagawa, toshiba } from "./towers.js?v=89";
import { smalls } from "./smalls.js?v=89";
import { Turnouts } from "./turnouts.js?v=89";
import { Skyline } from "./skyline.js?v=89";
import { DEEP } from "./water.js?v=89";
import { carve } from "./cut.js?v=89";

export const CHUNK = 50; // 1区画の長さ (m)
const AHEAD = SIGHT;
const BEHIND = 450;
const FINE = 650; // 枕木を描く距離
const GROUND = -0.6; // レール面から見た地面の高さ
const PILLARS = 5.3; // 高架の柱の、横の間隔 (m)
const LEFT_EDGE = 9; // 自動生成の建物はこれより外側に置く
const RIGHT_EDGE = -13;

function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (rng, list) => list[Math.floor(rng() * list.length)];
const range = (rng, lo, hi) => lo + rng() * (hi - lo);

const rect = (g, color, ...r) => { g.fillStyle = color; g.fillRect(...r); };

export const MATERIALS = { plain: plain(), ballast: ballast(), steel: steel(), sleepers: sleepers(), inox: new THREE.MeshStandardMaterial({ color: "#dfe3e4", vertexColors: true, metalness: 1, roughness: 0.2 }) };
for (const [name, draw] of Object.entries(WALLS)) MATERIALS[name] = wall(...wallTexture(draw, 1, name), name);
MATERIALS.front = wall(...wallTexture(FRONTS, 4), "front", 4, FRONT_CAVES); // 1階だけの絵。fronts.js で作る

for (const [name, draw] of Object.entries(SKINS)) MATERIALS[name] = wall(...wallTexture(draw), name);

const BOX = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
const LEAF = new THREE.IcosahedronGeometry(1, 1);
const color = new THREE.Color();

/** 同じ所へ積むが、壁や柱にコンクリートの肌を付けない Builder。材質 smooth は kawasaki.js にある。 */
export const sleek = (b) => Object.assign(Object.create(b), { part: (kind) => b.part(kind === "plain" ? "smooth" : kind) });

/** 材質ごとに頂点をまとめ、少ない描画回数で済むようにする。 */
export class Builder {
  constructor() { this.parts = {}; }

  part(kind) {
    return (this.parts[kind] ??= { position: [], normal: [], uv: [], color: [], foot: [] });
  }

  /** 底面の中心が (x, y, z) の箱。bay は壁の絵1枚分の幅と高さ。 */
  box(x, y, z, w, h, d, tint, kind = "plain", bay = [3.2, 3]) {
    const out = this.part(kind);
    const { position, normal, uv } = BOX.attributes;
    color.set(tint);
    const across = Math.max(1, Math.round(w / bay[0]));
    const along = Math.max(1, Math.round(d / bay[0]));
    const floors = Math.max(1, Math.round(h / bay[1]));
    for (let i = 0; i < position.count; i++) {
      out.position.push(x + position.getX(i) * w, y + (position.getY(i) + 0.5) * h, z + position.getZ(i) * d);
      out.normal.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      const flat = Math.abs(normal.getY(i)) > 0.5;
      const count = Math.abs(normal.getX(i)) > 0.5 ? along : across;
      out.uv.push(flat ? 0.01 : uv.getX(i) * count, flat ? 0.01 : uv.getY(i) * floors);
      out.color.push(color.r, color.g, color.b);
    }
  }

  /** 距離程に沿った長い部材。カーブに沿うよう 5 m ごとに分ける。 */
  rail(x, y, from, to, w, h, tint, kind = "plain") {
    const parts = Math.max(1, Math.round((to - from) / 5)), length = (to - from) / parts;
    for (let i = 0; i < parts; i++) this.box(x, y, from + (i + 0.5) * length, w, h, length, tint, kind);
  }

  /** 距離程に沿った帯。横位置の両端を距離の関数で決めるので、線路やホームの幅の変化に沿う。skin は上面だけの材質、size は絵1枚分の大きさ (m) で、[横, 進む向き] でもよい。 */
  ribbon(y, h, from, to, left, right, tint, { kind = "plain", skin = null, size = 1, side = tint, under = false, caps = false, step = 5 } = {}) {
    const parts = Math.max(1, Math.round((to - from) / step)), top = y + h, FLIP = [0, 2, 1, 3, 5, 4], [across, along] = [size, size].map((v, i) => v[i] ?? v);
    const put = (material, points, normal, uvs, color) => this.face(material, FLIP.map((n) => points[n]), normal, uvs && FLIP.map((n) => uvs[n]), color);
    for (let i = 0; i < parts; i++) {
      const a = from + ((to - from) * i) / parts, b = from + ((to - from) * (i + 1)) / parts;
      const la = left(a), lb = left(b), ra = right(a), rb = right(b), u = (d, z) => [d / across, z / along];
      put(skin ?? kind, [[la, top, a], [lb, top, b], [rb, top, b], [la, top, a], [rb, top, b], [ra, top, a]], [0, 1, 0],
        skin ? [u(la - ra, a), u(lb - rb, b), u(0, b), u(la - ra, a), u(0, b), u(0, a)] : null, tint);
      if (h > 0.001) {
        put(kind, [[la, y, a], [lb, y, b], [lb, top, b], [la, y, a], [lb, top, b], [la, top, a]], [1, 0, 0], null, side);
        put(kind, [[ra, y, a], [rb, top, b], [rb, y, b], [ra, y, a], [ra, top, a], [rb, top, b]], [-1, 0, 0], null, side);
        if (caps && i === 0) put(kind, [[la, y, a], [la, top, a], [ra, top, a], [la, y, a], [ra, top, a], [ra, y, a]], [0, 0, -1], null, side);
        if (caps && i === parts - 1) put(kind, [[lb, y, b], [rb, top, b], [lb, top, b], [lb, y, b], [rb, y, b], [rb, top, b]], [0, 0, 1], null, side);
      }
      if (under) put(kind, [[la, y, a], [rb, y, b], [lb, y, b], [la, y, a], [ra, y, a], [rb, y, b]], [0, -1, 0], null, side);
    }
  }

  face(kind, points, normal, uvs, tint) {
    const out = this.part(kind);
    color.set(tint);
    points.forEach((p, i) => {
      out.position.push(...p);
      out.normal.push(...normal);
      out.uv.push(...(uvs?.[i] ?? [0.01, 0.01]));
      out.color.push(color.r, color.g, color.b);
    });
  }

  /** 実在の建物。ring は上から見て反時計回りの輪郭。 */
  building(ring, height, { wall, roof, kind, bay, peak, low = 0, front, faces }) {
    const floors = Math.max(1, Math.round((height - low) / bay[1])), foot = GROUND + low;
    const top = GROUND + height, story = foot + (height - low) / floors;
    let turns = 0;
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length], r = ring[(i + 2) % ring.length];
      const dx = q[0] - p[0], dz = q[1] - p[1], length = Math.hypot(dx, dz);
      if (dx * (r[1] - q[1]) - dz * (r[0] - q[0]) > 0) turns++; // へこんだ角
      const count = Math.round(length / bay[0]);
      const u = count || 0.01, v = count ? floors : 0.01;
      const under = count > 0 && front?.(this, i, count, foot, story, wall) ? 1 : 0, y = under ? story : foot; // 1階を別に描いた壁は、2階から上だけ
      if (under === floors) return;
      const a = [p[0], y, p[1]], b = [q[0], y, q[1]], c = [q[0], top, q[1]], d = [p[0], top, p[1]];
      this.face(count ? faces?.[i] ?? kind : "plain", [a, b, c, a, c, d], [-dz / length, 0, dx / length], [[0, under], [u, under], [u, v], [0, under], [u, v], [0, v]], wall);
    });
    if (peak && turns === 0) {
      // 角錐形の屋根をのせる（屋根の形はデータに無いので見た目だけのもの）
      const x = ring.reduce((n, p) => n + p[0], 0) / ring.length, z = ring.reduce((n, p) => n + p[1], 0) / ring.length;
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length];
        const dx = q[0] - p[0], dz = q[1] - p[1], length = Math.hypot(dx, dz);
        const away = ((p[0] - x) * -dz + (p[1] - z) * dx) / length, slope = Math.hypot(away, peak);
        this.face("plain", [[p[0], top, p[1]], [q[0], top, q[1]], [x, top + peak, z]], [(-dz / length) * peak / slope, away / slope, (dx / length) * peak / slope], null, roof);
      });
    } else {
      // 平らな屋根は、壁の上端より少し下げて縁を残す
      const rim = height - low > 5 ? 0.55 : 0;
      if (rim) ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length], dx = q[0] - p[0], dz = q[1] - p[1], length = Math.hypot(dx, dz);
        const a = [p[0], top - rim, p[1]], b = [q[0], top - rim, q[1]], c = [q[0], top, q[1]], d = [p[0], top, p[1]];
        this.face("plain", [b, a, d, b, d, c], [dz / length, 0, -dx / length], null, wall);
      });
      const contour = ring.map(([x, z]) => new THREE.Vector2(x, -z));
      for (const face of THREE.ShapeUtils.triangulateShape(contour, [])) {
        this.face("plain", face.map((i) => [ring[i][0], top - rim, ring[i][1]]), [0, 1, 0], null, roof);
        if (low) this.face("plain", face.toReversed().map((i) => [ring[i][0], foot, ring[i][1]]), [0, -1, 0], null, "#a9aba7");
      }
    }
    return turns === 0;
  }

  /** まだ地面に置いていない部材を、高さ base の地面に載せる。 */
  settle(base) {
    for (const { position, foot } of Object.values(this.parts)) while (foot.length * 3 < position.length) {
      position[foot.length * 3 + 1] += base;
      foot.push(base);
    }
  }

  /** 横位置・高さ・距離程で並べた部材を、線路のカーブに沿わせる。raised は高さをレール面から、そうでなければ足元の地面から測る。 */
  bend(route, start, origin, raised, lift = 0) {
    const cache = new Map();
    for (const { position, normal, foot, move } of Object.values(this.parts)) {
      for (let i = 0; i < position.length; i += 3) {
        const s = start + position[i + 2];
        let pose = cache.get(s);
        if (!pose) {
          const angle = route.angle(s);
          cache.set(s, (pose = { ...route.at(s), cos: Math.cos(angle), sin: Math.sin(angle) }));
        }
        const side = position[i], nx = normal[i], nz = normal[i + 2];
        position[i] = pose.x - origin.x + pose.cos * side;
        position[i + 1] += (raised ? pose.h : pose.g) + lift;
        foot.push(pose.g);
        position[i + 2] = pose.z - origin.z - pose.sin * side;
        normal[i] = pose.cos * nx + pose.sin * nz;
        normal[i + 2] = -pose.sin * nx + pose.cos * nz;
        if (move) [move[i], move[i + 2]] = [pose.cos * move[i] + pose.sin * move[i + 2], -pose.sin * move[i] + pose.cos * move[i + 2]];
      }
    }
    return this;
  }

  /** 点 a から b への丸い棒。r は太さの半分で、[a 側, b 側] でもよい。 */
  tube(a, b, r, tint, sides = 8) {
    const out = this.part("plain"), [r0, r1] = [r[0] ?? r, r[1] ?? r], axis = b.map((v, i) => v - a[i]), l = Math.hypot(...axis), [ux, uy, uz] = axis.map((v) => v / l);
    const flat = Math.hypot(ux, uz), p = flat > 1e-3 ? [uz / flat, 0, -ux / flat] : [1, 0, 0], q = [uy * p[2] - uz * p[1], uz * p[0] - ux * p[2], ux * p[1] - uy * p[0]];
    color.set(tint);
    for (let k = 0; k < sides; k++) {
      const way = [k, k + 1].map((i) => { const t = (i / sides) * Math.PI * 2; return p.map((v, n) => v * Math.cos(t) + q[n] * Math.sin(t)); });
      for (const [end, side] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) {
        const n = way[side], from = end ? b : a, size = end ? r1 : r0;
        out.position.push(...from.map((v, i) => v + n[i] * size));
        out.normal.push(...n);
        out.uv.push(0.01, 0.01);
        out.color.push(color.r, color.g, color.b);
      }
    }
  }

  /** 三角屋根。棟は z 方向。 */
  gable(x, y, z, w, h, d, tint) {
    const out = this.part("plain");
    color.set(tint);
    const l = x - w / 2, r = x + w / 2, a = z - d / 2, b = z + d / 2, t = y + h;
    const s = Math.hypot(h, w / 2);
    const faces = [
      [[r, y, b], [r, y, a], [x, t, a], [x, t, b], [h / s, w / 2 / s, 0]],
      [[l, y, a], [l, y, b], [x, t, b], [x, t, a], [-h / s, w / 2 / s, 0]],
      [[l, y, b], [r, y, b], [x, t, b], null, [0, 0, 1]],
      [[r, y, a], [l, y, a], [x, t, a], null, [0, 0, -1]],
    ];
    for (const [p, q, u, v, n] of faces) {
      for (const point of v ? [p, q, u, p, u, v] : [p, q, u]) {
        out.position.push(...point);
        out.normal.push(...n);
        out.uv.push(0, 0);
        out.color.push(color.r, color.g, color.b);
      }
    }
  }

  tree(x, z, size, tint) {
    this.box(x, 0, z, 0.25, size, 0.25, "#6b5847");
    const out = this.part("plain");
    const { position, normal } = LEAF.attributes;
    color.set(tint);
    for (let i = 0; i < position.count; i++) {
      out.position.push(x + position.getX(i) * size * 0.5, size * 1.25 + position.getY(i) * size * 0.65, z + position.getZ(i) * size * 0.5);
      out.normal.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      out.uv.push(0, 0);
      out.color.push(color.r, color.g, color.b);
    }
  }

  /** ほかの Builder の中身を取り込み、描画回数を減らす。 */
  take(...others) {
    for (const other of others) {
      for (const [kind, data] of Object.entries(other.parts)) {
        const out = this.part(kind);
        for (const name in data) for (const value of data[name]) (out[name] ??= []).push(value);
      }
    }
    return this;
  }

  build(shadow = true) {
    const group = new THREE.Group();
    for (const [kind, data] of Object.entries(this.parts)) {
      const geometry = new THREE.BufferGeometry();
      for (const [name, size] of [["position", 3], ["normal", 3], ["uv", 2], ["color", 3]]) {
        geometry.setAttribute(name, new THREE.Float32BufferAttribute(data[name], size));
      }
      if (data.move) geometry.setAttribute("move", new THREE.Float32BufferAttribute(data.move, 3)); // 動く踏段 (escalators.js)
      if (data.chart) geometry.setAttribute("chart", new THREE.BufferAttribute(data.chart, 2)); // 焼いた絵の中の位置 (roomlight.js)
      if (data.foot.length * 3 === data.position.length) geometry.setAttribute("foot", new THREE.Float32BufferAttribute(data.foot, 1));
      const mesh = new THREE.Mesh(geometry, MATERIALS[kind]);
      mesh.castShadow = shadow && !MATERIALS[kind].userData.flat;
      mesh.receiveShadow = true;
      MATERIALS[kind].userData.made?.(mesh);
      group.add(mesh);
    }
    return group;
  }
}

const HOUSE_WALLS = ["#f1efea", "#e4dfd6", "#dfe4e6", "#d3cdc4", "#bfb3a5", "#f6f6f4", "#b5bec2"];
const HOUSE_ROOFS = ["#4d5358", "#5d4a42", "#3f4d5c", "#75493b", "#66696b"];
const APARTMENT_WALLS = ["#eceae6", "#d6cec4", "#ab8874", "#dfe2e3", "#96705f", "#ccd4d8"];
const OFFICE_WALLS = ["#dfe1e0", "#c4cbce", "#aeaaa6", "#e9e9e6", "#9fa9ae"];
const SIGNS = ["#c8382f", "#2f6fb0", "#e0a526", "#2f8a57", "#d9682c"];
const LEAVES = ["#4e6638", "#435c34", "#5c6f3d", "#3c5633"];

function house(b, rng, x, z, w, d) {
  const floors = rng() < 0.85 ? 2 : 3;
  const h = floors * 2.8;
  b.box(x, 0, z, w, h, d, pick(rng, HOUSE_WALLS), "house", [3.6, 2.8]);
  const roof = pick(rng, HOUSE_ROOFS);
  if (rng() < 0.75) b.gable(x, h, z, w + 0.8, range(rng, 1.3, 2.2), d + 0.7, roof);
  else b.box(x, h, z, w + 0.3, 0.35, d + 0.3, roof);
  if (rng() < 0.45) b.tree(x + (w / 2 + 0.9) * (rng() < 0.5 ? 1 : -1), z + range(rng, -d / 3, d / 3), range(rng, 1.6, 2.8), pick(rng, LEAVES));
}

function apartment(b, rng, x, z, w, d, tall) {
  const floors = Math.floor(tall ? range(rng, 8, 15) : range(rng, 3, 7));
  const h = floors * 3;
  const wall = pick(rng, APARTMENT_WALLS);
  b.box(x, 0, z, w, h, d, wall, "apartment");
  b.box(x, 0, z - d / 2 + 1.1, w + 0.5, h + 0.9, 2.4, wall); // 階段室
  b.box(x, h, z, w * 0.96, 0.5, d * 0.96, "#aaa9a4");
  b.box(x, h + 0.5, z + d * 0.2, 2.6, 2.2, 2.6, "#c9cac6"); // 給水塔
}

function office(b, rng, x, z, w, d, tall, side) {
  const floors = Math.floor(tall ? range(rng, 7, 13) : range(rng, 2, 6));
  const h = floors * 3.6;
  b.box(x, 0, z, w, h, d, pick(rng, OFFICE_WALLS), "office", [3.4, 3.6]);
  b.box(x, h, z, w * 0.5, 1.8, d * 0.4, "#b4b8b9");
  if (rng() < 0.6) b.box(x - side * (w / 2 + 0.15), h * 0.45, z - d / 2 + 1.2, 0.3, h * 0.4, 1.5, pick(rng, SIGNS));
}

/** 建物1列分を、隙間を空けながら z 方向に並べる。棟数を返す。 */
function row(b, rng, side, start, depth, zone, tall, blocked) {
  let z = 0.8, count = 0;
  while (true) {
    const kind = pick(rng, zone);
    const length = kind === "house" ? range(rng, 7, 10) : kind === "apartment" ? range(rng, 13, 24) : range(rng, 9, 17);
    if (z + length > CHUNK - 0.5) break;
    const center = z + length / 2;
    const w = Math.min(depth, kind === "house" ? range(rng, 6.5, 9) : range(rng, 9, 12.5));
    const x = start + side * (w / 2 + range(rng, 0, Math.max(0, depth - w)));
    if (blocked(x, center, w, length)) {
      // 実在の道路が通る場所は空けておく
    } else if (rng() < 0.08) {
      for (let i = 0; i < 4; i++) b.tree(start + side * range(rng, 1, depth - 1), z + range(rng, 1, length - 1), range(rng, 2.4, 4.4), pick(rng, LEAVES));
    } else {
      if (kind === "house") house(b, rng, x, center, w, length - 1.4);
      else if (kind === "apartment") apartment(b, rng, x, center, w, length - 1.5, tall);
      else office(b, rng, x, center, w, length - 1, tall, side);
      count++;
    }
    z += length + range(rng, 0.4, 2.5);
  }
  return count;
}

const ZONES = [
  ["house", "house", "house", "house", "apartment"],
  ["house", "house", "apartment", "apartment"],
  ["apartment", "office", "house"],
];

// 建物の種類ごとの見た目。番号は scripts/build_route.py と同じ
// front は、線路に近い建物の1階の絵の組（fronts.js）
const LOOKS = [
  { kind: "house", bay: [3.6, 2.8], walls: HOUSE_WALLS, roofs: HOUSE_ROOFS, front: "house" },
  { kind: "apartment", bay: [3.2, 3], walls: APARTMENT_WALLS, roofs: ["#aaa9a4", "#b9b6ae", "#9b9d9c"], front: "apartment" },
  { kind: "office", bay: [3.4, 3.6], walls: OFFICE_WALLS, roofs: ["#a9adae", "#bdbbb4", "#8f9596"], front: "office" },
  { kind: "shed", bay: [6, 5], walls: ["#b9c2c4", "#c9c6bb", "#a3b1b8", "#d4d3cc"], roofs: ["#7f8c93", "#8f8b82", "#6d7f86"], front: "shed" }, // 倉庫や工場
  { kind: "office", bay: [4, 3.7], walls: ["#e6dfcf", "#d9d3c5", "#e9e8e3"], roofs: ["#a9a79f", "#94999a"], front: "office" },
  { kind: "glass", bay: [3, 4.3], walls: ["#ffffff"], roofs: ["#a5abad"] }, // ガラス張りの高層ビル
  { kind: "ribbon", bay: [3.2, 4.2], walls: ["#eef0ef"], roofs: ["#a9adae"], front: "office" }, // 横長の窓が並ぶ事業所
  { kind: "office", bay: [7, 5.5], walls: ["#e8e3d8"], roofs: ["#b9bcba"], front: "shop" }, // 商業施設
  { build: headquarters }, // 富士通本社
  { build: toshiba }, // ラゾーナ川崎の隣の、東芝のビル
  { build: lefront }, // 川崎ルフロン
  { build: tamagawa }, // 向河原の NEC玉川ソリューションセンター
];
const PLAIN = { ...LOOKS[3], kind: "plain", front: null }; // 煙突のような細い塔
const SLAB = { ...PLAIN, walls: ["#c9cdca"], roofs: ["#b9bdba"] }; // デッキの床と屋根

/** 種類3は、用途の分からない建物も含む。高くて広いものは事業所、細いものは塔とみなす。 */
function lookOf(type, height, area) {
  if (type !== 3) return LOOKS[type];
  if (height > 2.2 * Math.sqrt(area)) return PLAIN;
  return height < 18 || area < 180 ? LOOKS[3] : { ...LOOKS[area > 2000 ? 6 : 2], walls: LOOKS[3].walls };
}

/** 富士通本社。角の丸い淡い藤色の壁に、18階分の帯のような窓が回り、上に窓のない幅広の壁が載る。 */
function headquarters(b, corners, height) {
  const R = 3, tint = "#c6cbdd", top = GROUND + height, low = GROUND + 5.4, high = top - 7.4;
  const ring = corners.flatMap((p, i) => {
    const toward = (q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + ((q[0] - p[0]) / l) * R, p[1] + ((q[1] - p[1]) / l) * R]; };
    const a = toward(corners.at(i - 1)), c = toward(corners[(i + 1) % corners.length]);
    return [0, 0.25, 0.5, 0.75, 1].map((t) => [0, 1].map((k) => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * p[k] + t * t * c[k]));
  });
  let u = 0;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz), n = [-dz / l, 0, dx / l], v = u + l / 3.2;
    const side = (kind, y0, y1, uv, shade) => b.face(kind, [[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y0, p[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]], n, uv, shade);
    side("glass", GROUND, low, [[u, 0], [v, 0], [v, 1], [u, 0], [v, 1], [u, 1]], "#ffffff");
    side("band", low, high, [[u, 0], [v, 0], [v, 18], [u, 0], [v, 18], [u, 18]], tint);
    side("plain", high, top, null, tint);
    if (l > 30 && l < 50) { // 短い面にある、縦の細い溝
      const at = (t) => [p[0] + dx * t + n[0] * 0.06, p[1] + dz * t + n[2] * 0.06], [a, c] = [at(0.4), at(0.43)];
      b.face("plain", [[a[0], low, a[1]], [c[0], low, c[1]], [c[0], top, c[1]], [a[0], low, a[1]], [c[0], top, c[1]], [a[0], top, a[1]]], n, null, "#59616b");
    }
    u = v;
  });
  const cap = (points, y, shade) => { for (const f of THREE.ShapeUtils.triangulateShape(points.map(([x, z]) => new THREE.Vector2(x, -z)), [])) b.face("plain", f.map((i) => [points[i][0], y, points[i][1]]), [0, 1, 0], null, shade); };
  cap(ring, top, "#b4b8bd");
  const x = corners.reduce((n, p) => n + p[0], 0) / 4, z = corners.reduce((n, p) => n + p[1], 0) / 4;
  for (const d of [-2, 2]) b.box(x + d, top, z, 0.25, 6, 0.25, "#8b9296"); // アンテナ
}

/** 建物の種類ごとの、壁の絵の組。sunny は日当たりのよい南側、shady は反対側、end は短い側面。 */
const FACES = {
  house: [{ sunny: "house", shady: "houseSide", end: "houseSide" }],
  apartment: [{ sunny: "apartment", shady: "gallery", end: "gable" }, { sunny: "rail", shady: "gallery", end: "gable" }, { sunny: "screen", shady: "gallery", end: "gable" }, { sunny: "rail", shady: "gable", end: "gable" }],
  office: [{ all: "office" }, { all: "frame" }, { all: "slit" }, { all: "ribbon" }],
};
/** 面ごとの壁の絵の名前。同じ建物は、いつも同じ絵になる。ring の z は南。 */
function facing(ring, kind) {
  const sets = FACES[kind];
  if (!sets) return null;
  const set = sets[Math.floor(Math.abs(Math.sin(ring[0][0] * 12.9898 + ring[0][1] * 78.233 + ring.length) * 43758.5453) % 1 * sets.length)];
  if (set.all) return ring.map(() => set.all);
  const sides = ring.map((p, i) => { const q = ring[(i + 1) % ring.length], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz); return { l, sun: (dx + 0.35 * dz) / (l || 1) }; }), long = Math.max(...sides.map(({ l }) => l));
  return sides.map(({ l, sun }) => (l < long * 0.5 ? set.end : sun > 0.05 ? set.sunny : set.shady));
}

/** 輪郭のどこかが線路にかかるか。x, z は輪郭の原点。 */
const onTrack = (clear, ring, x, z, low, top) => ring.some((p, i) => {
  const q = ring[(i + 1) % ring.length], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]));
  for (let k = 0; k < n; k++) if (clear.hit(x + p[0] + ((q[0] - p[0]) * k) / n, z + p[1] + ((q[1] - p[1]) * k) / n, low, top, 1.5)) return true;
  return false;
});

const NEAR = 60; // 1階を作り込むのは、線路からこの距離までの建物 (m)
const DOWNTOWN = 350; // 駅からこの距離までの事務所は、1階を店にする (m)
const SMALLS = 150; // 宿河原の駅からこの距離までの建物に、小物（smalls.js）を足す (m)

function realBuildings(b, rng, list, { clear, terrain, land, route, stations }, origin, tops, start) {
  const track = [0, 25, 50].map((d) => route.at(start + d)).map((p) => [p.x - origin.x, p.z - origin.z]), downtown = stations.some((s) => Math.abs(s.middle - start) < DOWNTOWN);
  const road = (x, z) => land.hasRoad(origin.x + x, origin.z + z);
  const shuku = stations.some((s) => s.name === "宿河原" && Math.abs(s.middle - start) < SMALLS); // 小物を足す、宿河原の駅からの距離 (m)
  const cleared = stations.flatMap((s) => (s.clearing ?? []).map(([z, d]) => { const p = route.at(s.middle + z), angle = route.angle(s.middle + z); return [p.x + Math.cos(angle) * d - origin.x, p.z - Math.sin(angle) * d - origin.z]; }));
  const wells = stations.flatMap((s) => (s.decks ?? []).filter((d) => d.stairs && Math.abs(s.middle - start) < 200).map(({ stairs: [head, dir], d }) => ({ at: (px, pz) => { const p = route.at(s.middle + pz), n = route.angle(s.middle + pz); return [p.x + Math.cos(n) * px - origin.x, p.z - Math.sin(n) * px - origin.z]; }, z0: Math.min(head + dir * 0.35, head + dir * 15), z1: Math.max(head + dir * 0.35, head + dir * 15), x0: d[1] - 3.5 })));
  const inWell = (x, z) => wells.some(({ at, z0, z1, x0 }) => { const [a, c, e] = [at(x0, z0), at(x0, z1), at(x0 + 3.2, z0)], side = (m, n) => { const dx = n[0] - m[0], dz = n[1] - m[1], l = Math.hypot(dx, dz), t = ((x - m[0]) * dx + (z - m[1]) * dz) / l; return t > -0.5 && t < l + 0.5; }; return side(a, c) && side(a, e); });
  let last = null; // 1つ前の建物の見た目
  for (const [index, [code, size, ...steps]] of carve(list).entries()) {
    const type = code % 100, low = Math.floor(code / 100) / 10, height = size / 10; // low は、道をまたぐ建物の床の下の高さ (scripts/clear_roads.py)
    let ring = [], x = 0, z = 0;
    for (let i = 0; i < steps.length; i += 2) ring.push([(x += steps[i]) / 10, (z += steps[i + 1]) / 10]);
    if (cleared.some(([cx, cz]) => Math.hypot(ring.reduce((n, p) => n + p[0], 0) / ring.length - cx, ring.reduce((n, p) => n + p[1], 0) / ring.length - cz) < 7)) continue; // 駅舎として作る建物
    if (land.chains.gone.has(origin.x + ring[0][0], origin.z + ring[0][1])) continue; // 社殿 (shops.js) を置く所
    const area = Math.abs(ring.reduce((n, p, i) => { const q = ring[(i + 1) % ring.length]; return n + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
    const look = low && height - low < 2 ? SLAB : lookOf(type, height, area);
    if (look === SLAB && low < 7) ring = notch(ring, wells);
    // 坂では、建物の周りの平均の高さに床を合わせ、低い側は基礎を地面まで伸ばす
    const feet = ring.map(([px, pz]) => terrain.at(origin.x + px, origin.z + pz)), base = feet.reduce((a, v) => a + v) / feet.length, drop = base - Math.min(...feet);
    if (onTrack(clear, ring, origin.x, origin.z, GROUND + base + low, GROUND + base + height)) continue;
    if (drop > 0.03 && !low) ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, low = GROUND - drop - 0.2;
      b.face("plain", [[p[0], low, p[1]], [q[0], low, q[1]], [q[0], GROUND, q[1]], [p[0], low, p[1]], [q[0], GROUND, q[1]], [p[0], GROUND, p[1]]], [-(q[1] - p[1]) / l, 0, (q[0] - p[0]) / l], null, "#a7a49c");
    });
    if (look.build) {
      look.build(b, ring, height);
      b.settle(base);
      continue;
    }
    const near = ring.some((p) => track.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < NEAR));
    const set = low || !(near || look.front === "shed") || land.chains.fronts.on(ring, origin.x, origin.z) ? null : look.front === "office" && type === 2 && downtown ? "shop" : look.front;
    const peak = type === 0 && !low && ring.length <= 8 && height < 11 && rng() < 0.8 ? range(rng, 1.1, 1.8) : 0;
    // 道で切り分けた建物は、続けて並んでいる。同じ色にそろえる
    const [wall, roof] = low && last?.type === type && last.size === size ? last.tints : [pick(rng, look.walls), tops?.[index] || pick(rng, look.roofs)]; // tops は、航空写真から取った屋根の色
    last = { type, size, tints: [wall, roof] };
    const front = set && frontage(set, ring, look.bay[0], road, rng);
    if (ring.some((p) => land.razed(origin.x + p[0], origin.z + p[1]))) continue; // 駅舎 (yuen.js など) を建てる所。隣の建物の色が変わらないように、乱数を引いた後で除く
    const simple = b.building(ring, Math.max(2.4, height - peak), { ...look, wall, roof, peak, low, faces: facing(ring, look.kind), front });
    if (shuku && !front) smalls(b, ring, height, road); // 宿河原の駅の周りだけ、家ごとの細かい小物を足す
    if (simple && !peak && !low && height > 12) {
      const cx = ring.reduce((n, p) => n + p[0], 0) / ring.length, cz = ring.reduce((n, p) => n + p[1], 0) / ring.length;
      b.box(cx, GROUND + height - 0.55, cz, 3, 2.8, 3, "#c9cac6"); // 屋上の設備
    }
    if (look === SLAB) posts(b, ring, low, (x, z) => inWell(x, z) || road(x, z) || clear.hit(origin.x + x, origin.z + z, GROUND + base, GROUND + base + low, 2.2));
    b.settle(base);
  }
}

/** 歩行者デッキの建物データの縁に、駅から下りる階段 (ways.js の walkway) の切り欠きを入れる。wells は、地図の点を返す関数 at と、階段の範囲 [z0, z1, x0]。 */
function notch(ring, wells) {
  for (const { at, z0, z1, x0 } of wells) {
    const [p, q] = [at(x0 + 3.2, z0), at(x0 + 3.2, z1)], away = (a, c, v) => { const dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz) || 1, t = ((v[0] - a[0]) * dx + (v[1] - a[1]) * dz) / l; return [t, l, Math.abs((v[0] - a[0]) * dz - (v[1] - a[1]) * dx) / l]; };
    const i = ring.findIndex((a, k) => [p, q].every((v) => { const [t, l, d] = away(a, ring[(k + 1) % ring.length], v); return t > 0 && t < l && d < 1.2; }));
    if (i < 0) continue;
    const a = ring[i], c = ring[(i + 1) % ring.length], on = (v) => { const [t, l] = away(a, c, v); return [a[0] + ((c[0] - a[0]) * t) / l, a[1] + ((c[1] - a[1]) * t) / l, t]; }, [e, f] = [z0, z1].map((z) => ({ edge: on(at(x0 + 3.2, z)), deep: at(x0, z) })).sort((m, n) => m.edge[2] - n.edge[2]);
    ring = [...ring.slice(0, i + 1), e.edge.slice(0, 2), e.deep, f.deep, f.edge.slice(0, 2), ...ring.slice(i + 1)];
  }
  return ring;
}

/** 宙に浮いた床や屋根を支える柱。車道と線路は避ける。 */
function posts(b, ring, low, blocked) {
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz), n = Math.round(l / 9);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, x = p[0] + dx * t + (dz / l) * 0.5, z = p[1] + dz * t - (dx / l) * 0.5;
      if (!blocked(x, z)) b.box(x, GROUND - 0.5, z, 0.34, low + 0.5, 0.34, "#a9adab");
    }
  });
}

/** 踏切の路面を track に積む。c は crossings.js の踏切に、区画の中での位置 at を足したもの。high・low は、両端の線路の横位置を返す関数。 */
export function pave(track, c, high, low) {
  // 斜めに渡る道は、舗装も斜めにする。両端の線 from・to は、左右の端での位置を結んだもの
  const edges = [0, 1].map((k) => ({ middle: c.at + (c.spans[0][k] + c.spans[1][k]) / 2, lean: (c.spans[0][k] - c.spans[1][k]) / (2 * c.half) }));
  const top = (z) => Math.max(high(z) + 3.9, c.middle + c.half + 0.4), bottom = (z) => Math.min(low(z) - 3.9, c.middle - c.half - 0.4);
  const reach = (z, side) => edges.reduce((x, { middle, lean }, k) => {
    if (Math.abs(lean) < 0.02 || (lean > 0) === (k === 0) !== side > 0) return x;
    const cut = c.middle + (z - middle) / lean;
    return side > 0 ? Math.max(bottom(z), Math.min(x, cut)) : Math.min(top(z), Math.max(x, cut));
  }, side > 0 ? top(z) : bottom(z));
  const span = c.spans.flat(), far = [0, 1].map((k) => Math.abs(edges[k].lean) * 3.9);
  // 斜めの道の外側では幅が 0 になる。そこまで敷くと、側面だけの板が道の外へ伸びて見えるので、幅のある所だけに敷く
  const wide = (z) => reach(z, 1) - reach(z, -1) > 0.05;
  let from = c.at + Math.min(...span) - far[0], to = c.at + Math.max(...span) + far[1];
  while (from < to && !wide(from)) from += 0.05;
  while (from < to && !wide(to)) to -= 0.05;
  if (from < to) track.ribbon(-0.14, 0.12, from, to, (z) => reach(z, 1), (z) => reach(z, -1), "#46494c", { step: 0.5 });
}

function buildChunk(town, index) {
  const { route, seed } = town;
  const start = index * CHUNK, end = start + CHUNK;
  const rng = random(seed ^ Math.imul(index + 1000, 2654435761));
  const origin = route.at(Math.max(0, start));
  const track = new Builder(), fine = new Builder(), land = new Builder(), real = new Builder();
  const { lines, clear, water } = town;
  const yard = new Builder(), yardFine = new Builder(); // 地上に降りた側線
  /** 坂の途中の側線の、地面からの高さ。地上では 0。 */
  const slope = lines.sidings.find((e) => e.low && e.low[0] < 9e4), climb = (z) => (slope ? lines.deckAt(slope, start + z, route.at(start + z).deck) : 0);
  /** 横位置 x・区画の中の位置 z に、線路の高さから low〜high の物を置くと車両に当たるか。 */
  const hits = (x, z, low, high, radius) => { const p = clear.at(start + z, x); return clear.hit(p.x, p.z, p.h + low, p.h + high, radius); };
  const crossings = town.crossings.filter(({ s }) => s > start - 25 && s < end + 25).map((c) => ({ ...c, at: c.s - start }));
  /** 横位置 x・区画の中の位置 z が、踏切の道の中か。道は斜めのこともある。 */
  const atCrossing = (z, x) => crossed(crossings, start + z, x);
  const low = (z) => lines.at(lines.right, start + z), high = (z) => lines.at(lines.left, start + z);

  // 線路。車止めの少し先で終わる
  const run = Math.min(CHUNK, route.end + 2.5 - start), bare = run <= 0;
  const { turnouts } = town;
  const lay = (line, from, to, [track, fine]) => {
    const at = (z) => line.d(Math.min(line.s[1], Math.max(line.s[0], start + z))) ?? 0;
    const strip = (builder, a, b, left, right, y, h, tint, kind, step = 5) => builder.ribbon(y, h, a, b, (z) => at(z) + left(z), (z) => at(z) + right(z), tint, { kind, step, caps: step < 5 });
    /** 1本のレール。left・right は、頭の両端の横位置。 */
    const rail = (a, b, left, right, step) => {
      strip(fine, a, b, (z) => left(z) + 0.027, (z) => right(z) - 0.027, -0.165, 0.02, "#5a4438", "plain", step);
      strip(track, a, b, (z) => left(z) - 0.008, (z) => right(z) + 0.008, -0.165, 0.15, "#5a4438", "plain", step);
      strip(track, a, b, left, right, -0.014, 0.014, "#c9ccce", "steel", step);
    };
    for (const [s0, s1, shaped] of turnouts.cut(line, start + from, start + to)) for (const side of [-1, 1]) {
      if (!shaped) {
        const bent = Array.from({ length: Math.ceil((s1 - s0) / 5) + 1 }, (_, i) => Math.min(s1, s0 + i * 5)).some((s) => Math.abs(Math.sin(route.angle(s + 2.5) - route.angle(s - 2.5))) > 0.004 || Math.abs(at(s - start + 2.5) + at(s - start - 2.5) - 2 * at(s - start)) > 0.01);
        rail(s0 - start, s1 - start, () => side * 0.565 + 0.033, () => side * 0.565 - 0.033, bent ? 1.25 : 5); // 曲がる所は細かく区切り、折れて見えないようにする
        continue;
      }
      // 分岐の中は細かく区切り、レールの無い所を空ける
      const n = Math.max(1, Math.round((s1 - s0) / 0.4)), step = (s1 - s0) / n, heads = Array.from({ length: n + 1 }, (_, i) => turnouts.head(line, side, s0 + i * step));
      const edge = (k) => (z) => heads[Math.round((start + z - s0) / step)][k];
      for (let i = 0, a = 0; i <= n; i++) {
        if (!heads[i]) a = i + 1;
        else if ((i === n || !heads[i + 1]) && i > a) rail(s0 + a * step - start, s0 + i * step - start, edge(1), edge(0), step);
      }
    }
    for (const [s0, s1, d] of turnouts.guards.get(line)) {
      const a = Math.max(start + from, s0), b = Math.min(start + to, s1);
      if (b - a > 0.05) strip(track, a - start, b - start, (z) => d(start + z) + 0.03, (z) => d(start + z) - 0.03, -0.165, 0.163, "#6d5b4f", "plain", 0.45);
    }
  };
  /** 枕木と、分岐の先端の転てつ機。 */
  const tie = () => {
    for (let z = 0.3; z < run; z += 0.625) for (const [left, right, long, low] of turnouts.sleepers(start + z)) (low ? yardFine : fine).box((left + right) / 2, -0.27, z, left - right, 0.12, 0.24, long ? "#8d8982" : "#a6a8a9");
    for (const { s, way, host, branch, side } of turnouts.toes) {
      if (s < start || s >= start + run) continue;
      const at = (d) => 0.3 + 0.3125 + Math.round((s + way * d - start - 0.6125) / 0.625) * 0.625, middle = (z) => host.d(start + z) ?? 0, out = host.low && branch.low ? yardFine : fine; // 棒は、枕木の間を通す
      const beside = [-side, side].find((k) => !hits(middle(at(0.6)) + k * 2.05, at(0.6), -0.3, 0.6, 1.5)) ?? -side;
      for (const d of [0.6, 1.9]) if (at(d) > 0) out.box(middle(at(d)), -0.13, at(d), 1.06, 0.035, 0.05, "#3c4042");
      out.box(middle(at(0.6)) + beside * 1.1, -0.14, at(0.6), 1.3, 0.04, 0.05, "#3c4042");
      for (const z of [-0.3125, 0.3125]) out.box(middle(at(0.6)) + beside * 1.5, -0.27, at(0.6) + z, 1.6, 0.13, 0.24, "#8d8982");
      out.box(middle(at(0.6)) + beside * 1.95, -0.15, at(0.6), 0.52, 0.25, 0.85, "#5f676a");
      out.box(middle(at(0.6)) + beside * 1.95, 0.1, at(0.6), 0.44, 0.04, 0.76, "#747d80");
    }
  };
  if (!bare) {
    const under = [0, run].map((z) => lines.bounds(start + z).station).concat(lines.bounds(start + run / 2).station).find((t) => t?.below); // 高架下へ下りる階段のある駅
    if (under) for (let z = 0; z < run; z += 5) { // 階段が砕石に埋まらないように、ホームの下には敷かない
      const wells = lines.wells(under), k = start + z + 2.5 - under.middle;
      if (!wells.some(([p, q]) => k > p - 2.6 && k < q + 2.6)) { track.ribbon(-0.6, 0.33, z, z + 5, (t) => high(t) + 2.3, (t) => low(t) - 2.3, "#8b8781", { kind: "ballast" }); continue; }
      const lanes = [0, lines.downAt(start + z + 2.5), ...lines.extras.map((e) => lines.extraAt(e, start + z + 2.5)).filter((d) => d !== null)].sort((p, q) => q - p);
      lanes.forEach((d, i) => { if (!i || lanes[i - 1] - d > 0.5) track.ribbon(-0.6, 0.33, z, z + 5, () => d + Math.min(1.62, i ? (lanes[i - 1] - d) / 2 : 9), () => d - Math.min(1.62, i < lanes.length - 1 ? (d - lanes[i + 1]) / 2 : 9), "#8b8781", { kind: "ballast" }); });
    } else if ([0, 25, 50].every((z) => !lines.split(start + z))) track.ribbon(-0.6, 0.33, 0, run, (z) => high(z) + 2.3, (z) => low(z) - 2.3, "#8b8781", { kind: "ballast" });
    else for (let z = 0; z < run; z += 5) {
      const cut = lines.split(start + z + 2.5), at = (t, k) => (lines.split(start + t) ?? cut)[k];
      for (const [l, r] of cut ? [[(t) => high(t) + 2.3, (t) => at(t, 0) + 0.1], [(t) => at(t, 1) - 0.1, (t) => low(t) - 2.3]] : [[(t) => high(t) + 2.3, (t) => low(t) - 2.3]]) track.ribbon(-0.6, 0.33, z, z + 5, l, r, "#8b8781", { kind: "ballast" });
    }
    layYard();
    tie();
    for (const line of turnouts.tracks.slice(0, 2)) lay(line, 0, run, [track, fine]);
    for (const line of turnouts.tracks.slice(2)) {
      const { e } = line;
      const from = Math.max(0, e.s[0] - start), to = Math.min(run, e.s.at(-1) - start);
      const at = (z) => lines.extraAt(e, Math.min(e.s.at(-1), Math.max(e.s[0], start + z))) ?? 0;
      if (to - from > 0.05) lay(line, from, to, e.low ? [yard, yardFine] : [track, fine]);
      // 高架から地上へ降りる坂
      const foot = e.low ? Math.min(to, e.low[1] - start) : to; // 坂を上りきった先は、本線と同じ高架の上
      if (foot - from > 1 && e.low && e.s.at(-1) > e.low[0] + 1) {
        yard.ribbon(-0.6, 0.33, from, foot, (z) => at(z) + 2, (z) => at(z) - 2, "#8b8781", { kind: "ballast" });
        yard.ribbon(-1.6, 1, from, foot, (z) => at(z) + 2.2, (z) => at(z) - 2.2, "#b3b6b8", { under: true });
        for (const side of [2.15, -2.15]) yard.ribbon(-0.6, 1.2, from, foot, (z) => at(z) + side + 0.08, (z) => at(z) + side - 0.08, "#c0c4c6");
        for (let z = Math.ceil((from + 1) / 10) * 10 + 2.5; z < foot; z += 10) if (!hits(at(z), z, GROUND - 9, -9 + 0.1, 0) && climb(z) > 1.7 && !((p) => town.land.hasRoad(p.x, p.z))(clear.at(start + z, at(z)))) land.box(at(z), GROUND, z, 1.2, climb(z) - 1, 1.2, "#a9a7a0");
      }
    }
  }

  /** 地上の電車区。砕石を敷き、線路をまたぐ架線の柱を立てる。 */
  function layYard() {
    for (let z = 0; z < run; z += 5) {
      const spans = [z, z + 5].map((t) => lines.yard(start + t));
      if (!spans[0] || !spans[1]) continue;
      const at = (t, side) => spans[t > z ? 1 : 0][side];
      yard.ribbon(-0.6, 0.33, z, z + 5, (t) => at(t, "left") + 2.6, (t) => at(t, "right") - 2.6, "#8b8781", { kind: "ballast" });
    }
    const here = yardGantry(town, index);
    if (!here) return;
    for (const x of here.posts) mast(yard, x, GROUND - 0.3, 2, 7);
    beam(yard, here, 2);
  }

  /** 区画の中の位置 z の前後 2.5 m で、歩道を含む道が線路敷の下を横切るか。縁に沿うだけの道は数えない。低い盛土の下は通れない。 */
  const passes = (z) => [-2.5, 0, 2.5].some((dz) => {
    const s = start + z + dz, { left, right } = lines.bounds(s);
    if (route.at(s).deck < 3.4) return false;
    for (let x = right + 2; x < left - 1.9; x += 2) { const p = clear.at(s, x); if (town.land.onRoad(p.x, p.z)) return true; }
    return false;
  });
  /** 橋げた1つ分 (5 m)。高架下へ下りる階段の所には、穴をあける。 */
  const girder = (y, h, z, l, r, tint) => {
    const { station } = lines.bounds(start + z), from = z - 2.5, to = z + 2.5, off = start - (station?.middle ?? 0), wells = lines.wells(station).filter(([p, q]) => p < to + off && q > from + off);
    const cuts = [from, ...wells.flatMap(([p, q]) => [p - off, q - off]).filter((v) => v > from + 0.01 && v < to - 0.01), to].sort((p, q) => p - q);
    for (let i = 1; i < cuts.length; i++) {
      const m = (cuts[i - 1] + cuts[i]) / 2 + off;
      let left = l;
      for (const [, , at, half] of wells.filter(([p, q]) => m > p && m < q).sort((p, q) => q[2](m) - p[2](m))) { track.ribbon(y, h, cuts[i - 1], cuts[i], left, (t) => at(t + off) + half, tint, { under: true }); left = (t) => at(t + off) - half; }
      track.ribbon(y, h, cuts[i - 1], cuts[i], left, r, tint, { under: true });
    }
  };
  // 高架・盛土。地上の柵は fences.js
  for (let z = 2.5; z < run; z += 5) {
    const { deck: h } = route.at(start + z), { left, right, station } = lines.bounds(start + z);
    const l = (t) => lines.bounds(start + t).left, r = (t) => lines.bounds(start + t).right;
    const width = left - right;
    if (h > 5.5) {
      const cut = lines.split(start + z), inner = (t, k) => (lines.split(start + t) ?? cut)[k];
      for (const [a, c] of cut ? [[(t) => l(t) + 0.25, (t) => inner(t, 0)], [(t) => inner(t, 1), (t) => r(t) - 0.25]] : [[(t) => l(t) + 0.25, (t) => r(t) - 0.25]]) girder(-1.7, 1.12, z, a, c, "#b3b6b8");
      if (cut && !lines.split(start + z - 5)) track.box((cut[0] + cut[1]) / 2, -1.7, z - 2.5, cut[0] - cut[1], 2.5, 0.16, "#c0c4c6"); // 橋げたが分かれ始める所
      if (cut) for (const k of [0, 1]) track.ribbon(-0.6, 1.4, z - 2.5, z + 2.5, (t) => inner(t, k) + 0.08, (t) => inner(t, k) - 0.08, "#c0c4c6");
      // 柱は 10 m ごと。横は、上下線のまん中から両側へ同じ幅で並べ、梁でつなぐ
      const center = lines.downAt(start + z) / 2, most = z % 10 === 2.5 ? Math.ceil(width / PILLARS) + 1 : 0, parts = cut ? [[left, cut[0]], [cut[1], right]] : [[left, right]];
      if (most && !lines.wells(station).some(([p, q]) => start + z - station.middle > p - 0.6 && start + z - station.middle < q + 0.6)) for (const [a, c] of parts) if (!hits((a + c) / 2, z, -2.4, -1.7, (a - c) / 2)) track.box((a + c) / 2, -2.35, z, a - c - 1.4, 0.66, 0.9, "#a4a29b");
      for (let k = -most; k < most; k++) {
        const x = center + (k + 0.5) * PILLARS;
        if (!parts.some(([a, c]) => x < a - 0.9 && x > c + 0.9)) continue;
        if (lines.kept(station, start + z - station?.middle, x) || hits(x, z, GROUND - h, -1.6, 2.2)) continue; // 高架下の改札の中と、下を通る線路の上には立てない
        const p = clear.at(start + z, x), foot = water.at(p.x, p.z) ? DEEP : 0; // 川の中では水底から立てる
        if (town.land.hasRoad(p.x, p.z)) continue;
        land.box(x, GROUND - foot, z, 1.1, h - 1 + foot, 1.1, "#a9a7a0");
      }
    } else if (h > 0.3) {
      if (station?.below && start + z + 2.5 > station.middle + station.below.span[0] && start + z - 2.5 < station.middle + station.below.span[1]) { // 盛土の下を、改札への通路が通る所
        girder(-1.5, 0.93, z, (t) => l(t) + 0.25, (t) => r(t) - 0.25, "#a9adb0");
      } else if (passes(z)) { // 道が下をくぐる所は、鉄の橋げたにする
        track.ribbon(-1.5, 0.93, z - 2.5, z + 2.5, (t) => l(t) + 0.25, (t) => r(t) - 0.25, "#9aa3a8", { side: "#46709c", under: true });
        for (const at of [l, r]) track.ribbon(-1.75, 1.2, z - 2.5, z + 2.5, (t) => at(t) + 0.32, (t) => at(t) - 0.32, "#46709c", { under: true });
      } else track.ribbon(-h - 0.7, h + 0.13, z - 2.5, z + 2.5, (t) => l(t) + 0.25, (t) => r(t) - 0.25, "#a9adb0", { caps: passes(z - 5) || passes(z + 5) });
    }
    // 川を渡る所は橋げたで支える
    if (h <= 0.3 && [-2.5, 0, 2.5].some((dz) => [0, lines.downAt(start + z)].some((d) => { const p = clear.at(start + z + dz, d); return water.at(p.x, p.z); }))) track.ribbon(-1.25, 0.66, z - 2.5, z + 2.5, (t) => high(t) + 2.3, (t) => low(t) - 2.3, "#6f7f7c", { under: true, caps: true });
    if (h > 0.3) for (const [x, at] of [[left, l], [right, r]]) {
      if ([-2.5, -1.25, 0, 1.25, 2.5].some((dz) => atCrossing(z + dz, at(z + dz)))) continue;
      const open = station?.platforms.some((p) => {
        const s = start + z - station.middle, edge = lines.edge(x === left ? p.left : p.right, start + z);
        return s > p.from - 3 && s < p.to + 3 && Math.abs(edge - x) < 0.6;
      });
      if (open || [-2.5, -1.25, 0, 1.25, 2.5].some((dz) => hits(at(z + dz), z + dz, -0.6, 1.1, 1.55))) continue;
      track.ribbon(-0.6, 1.7, z - 2.5, z + 2.5, (t) => at(t) + 0.09, (t) => at(t) - 0.09, "#c0c4c6");
    }
  }

  // 踏切の路面。警報機と遮断機は crossings.js で作る
  for (const c of crossings) {
    if (c.at < 0 || c.at >= CHUNK) continue;
    pave(track, c, high, low);
  }

  // 架線柱
  const gate = gantry(town, index);
  if (gate) {
    const { deck } = route.at(start + 2);
    for (const x of gate.posts) {
      const p = clear.at(start + 2, x), wet = deck <= 0.3 && water.at(p.x, p.z);
      mast(track, x, deck > 0.3 || wet ? GROUND : Math.min(0, town.terrain.at(p.x, p.z) - p.h) + GROUND - 0.3, 2, 7); // 斜面では、低い地面まで伸ばす
      if (!wet) continue;
      const edge = x > 0 ? high(2) + 2.2 : low(2) - 2.2, tip = x + Math.sign(x) * 0.28; // 川の上では、橋げたから張り出した受けに載せる
      track.box((edge + tip) / 2, GROUND - 0.4, 2, Math.abs(tip - edge), 0.4, 0.5, "#6f7f7c");
    }
    beam(track, gate, 2);
  }

  // 建物。データの無い区画だけ自動生成する
  const list = town.buildings[index] ?? [];
  realBuildings(real, rng, list, town, origin, town.roofs[index], start);
  let made = 0;
  const filler = new Builder();
  const blocked = (x, z, w, length) => {
    for (let a = -w / 2 - 1; a <= w / 2 + 1; a += 2) for (let c = -length / 2; c <= length / 2; c += 2) if (hits(x + a, z + c, -1, 40, 2.6)) return true;
    for (const dx of [-0.5, 0, 0.5]) {
      for (const dz of [-0.5, 0, 0.5]) {
        const p = route.at(start + z + dz * length), angle = route.angle(start + z + dz * length), d = x + dx * w;
        if (town.land.hasRoad(p.x + Math.cos(angle) * d, p.z - Math.sin(angle) * d)) return true;
      }
    }
    return false;
  };
  for (const [gap, side] of town.gaps) {
    if (gap !== index) continue;
    const edge = side > 0 ? LEFT_EDGE : RIGHT_EDGE;
    const zone = pick(rng, ZONES);
    made += row(filler, rng, side, edge, 11, zone, false, blocked);
    made += row(filler, rng, side, edge + side * 19, 13, zone, false, blocked);
    made += row(filler, rng, side, edge + side * 38, 14, zone, rng() < 0.35, blocked);
  }

  // 坂では、地面から測った高さに持ち上げる
  const raise = (part) => { if (slope) for (const { position } of Object.values(part.parts)) for (let i = 0; i < position.length; i += 3) if (onSlope(position[i], position[i + 2])) position[i + 1] += climb(position[i + 2]); return part; };
  const onSlope = (x, z) => { const d = lines.extraAt(slope, start + z) ?? slopeEnd(z); return d !== null && Math.abs(x - d) < 2.4; };
  const slopeEnd = (z) => lines.sidings.reduce((n, e) => (e.low && e.low[0] < 9e4 ? n ?? lines.extraAt(e, start + z) : n), null);
  const group = track.bend(route, start, origin, true)
    .take(raise(yard).bend(route, start, origin, false), land.bend(route, start, origin, false), filler.bend(route, start, origin, false, GROUND), real)
    .build();
  const near = fine.bend(route, start, origin, true).take(raise(yardFine).bend(route, start, origin, false)).build(false);
  group.add(near);
  group.position.set(origin.x, 0, origin.z);
  return { group, near, box: enclose(group, route.angle(Math.max(0, start))), real: list.length, made };
}

// 駅名標の文字：[駅番号, かな, ローマ字, 中国語, 韓国語]
export const NAMES = {
  中野島: ["15", "なかのしま", "Nakanoshima"],
  登戸: ["14", "のぼりと", "Noborito", "登户", "노보리토"],
  宿河原: ["13", "しゅくがわら", "Shukugawara", "宿河原", "슈쿠가와라"],
  久地: ["12", "くじ", "Kuji", "久地", "구지"],
  津田山: ["11", "つだやま", "Tsudayama", "津田山", "쓰다야마"],
  武蔵溝ノ口: ["10", "むさしみぞのくち", "Musashi-Mizonokuchi", "武藏沟之口", "무사시미조노쿠치"],
  武蔵新城: ["09", "むさししんじょう", "Musashi-Shinjō", "武藏新城", "무사시신조"],
  武蔵中原: ["08", "むさしなかはら", "Musashi-Nakahara", "武藏中原", "무사시나카하라"],
  武蔵小杉: ["07", "むさしこすぎ", "Musashi-Kosugi", "武藏小杉", "무사시코스기"],
  向河原: ["06", "むかいがわら", "Mukaigawara", "向河原", "무카이가와라"],
  平間: ["05", "ひらま", "Hirama", "平间", "히라마"],
  鹿島田: ["04", "かしまだ", "Kashimada", "鹿岛田", "가시마다"],
  矢向: ["03", "やこう", "Yakō", "矢向", "야코"],
  尻手: ["02", "しって", "Shitte", "尻手", "싯테"],
  川崎: ["01", "かわさき", "Kawasaki", "川崎", "가와사키"],
};
export const SIGN = { width: 3.4, height: 0.92 };

/** 小田原線の駅名標。割合と色は、登戸駅と向ヶ丘遊園駅の写真に合わせてある。登戸だけは、地が水色で帯が赤い。引数は stationSign と同じ。 */
export function odakyuSign(name, left, right, forward, { mark, names }) {
  const W = 1360, H = 474, EDGE = 22, canvas = Object.assign(document.createElement("canvas"), { width: W, height: H }), g = canvas.getContext("2d");
  const gothic = '"BIZ UDPGothic", "Yu Gothic", sans-serif', latin = '"Segoe UI", "Helvetica Neue", Arial, sans-serif', special = name === "登戸";
  const [blue, ink, title, band] = special ? ["#1583c6", "#1583c6", "#ffffff", "#e3331f"] : ["#1b7fc4", "#1d2023", "#1d2023", "#1b7fc4"];
  const write = (text, x, y, font, fill, align = "left", width = 900) => { Object.assign(g, { font, fillStyle: fill, textAlign: align }); g.fillText(text, x, y, width); };
  const wide = (text, font) => { g.font = font; return g.measureText(text).width; };
  /** 角の丸い枠の駅番号。(x, y) は中心。 */
  const badge = (number, x, y, size, halo) => {
    const ring = (r, fill) => { g.fillStyle = fill; g.beginPath(); g.roundRect(x - r, y - r, r * 2, r * 2, r * 0.8); g.fill(); };
    if (halo) { ring(size * 0.54, "#ffffff"); ring(size * 0.515, "#00a0dc"); ring(size * 0.46, "#ffffff"); } else { ring(size / 2, blue); ring(size * 0.42, "#ffffff"); }
    write(mark, x, y - size * 0.06, `bold ${size * 0.3}px ${latin}`, blue, "center");
    write(number, x, y + size * 0.31, `bold ${size * 0.42}px ${latin}`, blue, "center");
  };
  const metal = g.createLinearGradient(0, 0, 0, H);
  for (const [at, tint] of [[0, "#c9d1d6"], [0.5, "#a9b3ba"], [1, "#8f9aa2"]]) metal.addColorStop(at, tint);
  g.fillStyle = metal;
  g.fillRect(0, 0, W, H);
  rect(g, "#f6f7f5", EDGE, EDGE, W - EDGE * 2, H - EDGE * 2);
  const TOP = 268, BOTTOM = 338;
  if (special) rect(g, "#00a0dc", EDGE, EDGE, W - EDGE * 2, TOP - EDGE);

  const [number, kana, roman, chinese, korean, old] = names[name], big = `bold 108px ${gothic}`, small = `bold 66px ${latin}`, shown = name.length === 2 ? name.split("").join("\u2002") : name;
  const half = Math.min(560, wide(shown, big)) / 2, reach = Math.max(half, Math.min(560, wide(roman, small)) / 2), middle = W / 2;
  write(shown, middle, 150, big, title, "center", 560);
  write(roman, middle, 232, small, title, "center", 560);
  badge(number, middle - reach - 104, 146, 144, special);
  [[chinese, '"Microsoft YaHei"'], [old, '"Microsoft JhengHei"'], [korean, '"Malgun Gothic"']].filter(([text]) => text).forEach(([text, face], i, all) => write(text, middle + half + 32, (all.length > 2 ? 80 : 92) + i * 40, `bold 30px ${face}, ${gothic}`, title));

  // 帯。進む側に矢印、反対の端に四角
  rect(g, band, EDGE, TOP, W - EDGE * 2, BOTTOM - TOP);
  if (!special) { rect(g, "#1d2c4a", EDGE, BOTTOM, W - EDGE * 2, 7); rect(g, "#f6f7f5", middle - 25, TOP + 9, 50, BOTTOM - TOP - 9); }
  const way = forward === "left" ? -1 : 1, y = (TOP + BOTTOM) / 2, end = middle + way * (middle - EDGE);
  rect(g, special ? "#f9c9b4" : "#0f4aa3", middle - way * (middle - EDGE - 38) - 25, TOP + 9, 50, BOTTOM - TOP - 18);
  if (way < 0 ? left : right) {
    Object.assign(g, { strokeStyle: "#ffffff", lineWidth: 11, lineJoin: "miter" });
    g.beginPath();
    g.moveTo(end - way * 88, y); g.lineTo(end - way * 32, y);
    g.moveTo(end - way * 56, y - 24); g.lineTo(end - way * 30, y); g.lineTo(end - way * 56, y + 24);
    g.stroke();
  }

  const LINE = 406, reading = `bold 62px ${gothic}`;
  write(kana, middle, LINE + 4, reading, ink, "center", 580);
  const room = middle - EDGE - 14 - Math.min(580, wide(kana, reading)) / 2 - 26;
  for (const [other, side] of [[left, -1], [right, 1]]) {
    if (!other) continue;
    const ahead = side === way, mainFont = `bold 42px ${gothic}`, subFont = `bold 31px ${latin}`, [a, c] = [wide(other, mainFont), wide(names[other][2], subFont)], fit = Math.min(1, (room - 12 - (ahead ? 84 : 0)) / (a + c)), edge = middle + side * (middle - EDGE - 14), start = edge - side * (ahead ? 84 : 0), align = side < 0 ? "left" : "right";
    if (ahead) badge(names[other][0], edge - side * 38, 392, 76);
    write(other, start, LINE, mainFont, ink, align, a * fit);
    write(names[other][2], start - side * (a * fit + 12), LINE, subFont, ink, align, c * fit);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshBasicMaterial({ map });
}

/**
 * JR の駅名標。left と right は両隣の駅、forward は電車の進む側（"left" か "right"）。look は、南武線でない路線の記号 mark・色 color・駅の名前 names・帯の色 band。
 * 位置と大きさは、撮った宿河原駅の駅名標をトレースした値（3494×932 の座標）。フォント（Noto Sans JP）が届いたら、描き直す。
 */
export function stationSign(name, left, right, forward, { mark = "JN", color: line = "#ffd400", names = NAMES, band = "#378640" } = {}) {
  const W = 3494, H = 932, canvas = Object.assign(document.createElement("canvas"), { width: W / 2, height: H / 2 }), g = canvas.getContext("2d");
  const SC = '"Noto Sans SC", "Microsoft YaHei", sans-serif', KR = '"Noto Sans KR", "Malgun Gothic", sans-serif';
  const family = '"Noto Sans JP", "BIZ UDPGothic", "Yu Gothic", sans-serif', ink = "#231f20", way = forward === "left" ? -1 : 1;
  const [number, kana, roman, chinese, korean] = names[name];
  const write = (text, x, y, size, weight, align = "center", width = 900, fill = ink, face = family) => {
    Object.assign(g, { font: `${weight} ${size}px ${face}`, textAlign: align, textBaseline: "alphabetic", fillStyle: fill });
    g.fillText(text, x, y, width);
  };
  /** ローマ字。Noto Sans JP の ō・ū は横線が右にずれるので、素の字を描いて線を重ねる。 */
  const latin = (text, x, y, size, align, width) => {
    const chars = [...text], plain = chars.map((c) => c.normalize("NFD")[0]).join("");
    write(plain, x, y, size, 500, align, width);
    const full = g.measureText(plain).width, fit = Math.min(1, width / full), start = x - full * fit * { left: 0, center: 0.5, right: 1 }[align];
    chars.forEach((c, i) => {
      if (!c.normalize("NFD").includes("\u0304")) return;
      const before = g.measureText(plain.slice(0, i)).width, own = g.measureText(plain[i]).width, high = plain[i] === plain[i].toUpperCase() ? 0.86 : 0.7;
      g.fillRect(start + (before + own * 0.14) * fit, y - size * high, own * 0.72 * fit, size * 0.075);
    });
  };
  /** 漢字の駅名。字の間を空けて並べ、width に収まらなければ横に縮める。戻り値は [左端, 右端]。 */
  const spaced = (text, x, y, size, align, width, fill, narrow = 1) => {
    const chars = [...text], gap = size * ([0, 0, 0.55, 0.3, 0.1][chars.length] ?? 0) * (size > 200 && chars.length === 4 ? 0.3 : 1);
    Object.assign(g, { font: `900 ${size}px ${family}`, textAlign: "left", textBaseline: "alphabetic", fillStyle: fill });
    const widths = chars.map((c) => g.measureText(c).width), full = widths.reduce((n, w) => n + w, gap * (chars.length - 1)), fit = Math.min(narrow, width / full);
    const start = x - full * fit * { left: 0, center: 0.5, right: 1 }[align];
    g.save(); g.translate(start, y); g.scale(fit, 1);
    chars.reduce((at, c, i) => (g.fillText(c, at, 0), at + widths[i] + gap), 0);
    g.restore();
    return [start, start + full * fit];
  };
  /** 駅番号の枠。(x, y) は左上。 */
  const badge = (code, x, y, small) => {
    const [size, thick, radius] = small ? [155, 20, 15] : [280, 37, 30];
    g.fillStyle = line; g.beginPath(); g.roundRect(x, y, size, size, radius); g.fill();
    g.fillStyle = "#ffffff"; g.beginPath(); g.roundRect(x + thick, y + thick, size - thick * 2, size - thick * 2, radius / 3); g.fill();
    write(mark, x + size / 2, y + size * (small ? 0.41 : 0.41), small ? 52 : 92, 700, "center", size - thick * 2);
    write(code, x + size / 2, y + size * (small ? 0.8 : 0.8), small ? 73 : 130, 600, "center", size - thick * 2);
  };
  const draw = () => {
    g.setTransform(0.5, 0, 0, 0.5, 0, 0);
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, W, H);
    const [from, to] = spaced(name, 1787, [...name].length > 3 ? 300 : 310, [...name].length > 3 ? 272 : 300, "center", 1135, ink);
    badge(number, from - 400, 51);
    if (chinese) write(chinese, to + 132, 158, 98, 700, "left", 800, ink, SC);
    if (korean) write(korean, to + 128, 300, 96, 700, "left", 850, ink, KR);
    write(kana, 1785, 470, 106, 800, "center", 1400);

    // 緑の帯。進む側の端が矢印になる
    const tip = way < 0 ? left : right;
    g.save();
    if (way < 0) { g.translate(W, 0); g.scale(-1, 1); }
    g.fillStyle = band; g.beginPath(); g.moveTo(0, 539);
    if (tip) { g.lineTo(3243, 540); g.lineTo(3430, 635); g.lineTo(3240, 729); } else { g.lineTo(W, 539); g.lineTo(W, 730); }
    g.lineTo(0, 730); g.fill();
    g.restore();
    g.fillStyle = line; g.fillRect(1682, 539, 195, 191);
    latin(roman, 1775, 878, 126, "center", 1500);

    for (const [other, side] of [[left, -1], [right, 1]]) {
      if (!other) continue;
      const ahead = side === way, align = side < 0 ? "left" : "right", edge = (margin) => (side < 0 ? margin : W - margin);
      spaced(other, edge(ahead ? 383 : 174), ahead ? 698 : 680, ahead ? 172 : 122, align, 800, "#ffffff", 0.85);
      if (ahead) {
        badge(names[other][0], side < 0 ? 229 : 3110, 749, true);
        latin(names[other][2], edge(400), 868, 86, align, 1000);
      } else latin(names[other][2], edge(188), 861, 100, align, 1150);
    }
  };
  draw();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const text = [name, kana, roman, chinese, left, right, mark, number].filter(Boolean).join("") + [left, right].filter(Boolean).map((n) => names[n][2] + names[n][0]).join("");
  Promise.all([...[500, 600, 700, 800, 900].map((w) => document.fonts.load(`${w} 100px "Noto Sans JP"`, text)), chinese && document.fonts.load(`700 100px "Noto Sans SC"`, chinese), korean && document.fonts.load(`700 100px "Noto Sans KR"`, korean)]).then(() => { draw(); map.needsUpdate = true; }).catch(() => {});
  map.anisotropy = 8;
  return new THREE.MeshBasicMaterial({ map }); // 中から光る看板なので、日陰でも明るい
}

export function dispose(group) {
  group.traverse((o) => o.geometry?.dispose());
  for (const material of group.userData.materials ?? []) {
    material.map.dispose();
    material.dispose();
  }
  group.removeFromParent();
}

/** 区画の物がすべて入る、線路の向き angle にそろえた箱。中心は地図の上の点で、along・across・tall は長さの半分。 */
function enclose(group, angle) {
  const sin = Math.sin(angle), cos = Math.cos(angle), low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  group.traverse(({ geometry }) => {
    const p = geometry?.attributes.position?.array;
    for (let i = 0; p && i < p.length; i += 3) {
      const at = [p[i] * sin + p[i + 2] * cos, p[i + 1], p[i] * cos - p[i + 2] * sin];
      for (let k = 0; k < 3; k++) { if (at[k] < low[k]) low[k] = at[k]; if (at[k] > high[k]) high[k] = at[k]; }
    }
  });
  if (low[0] > high[0]) return null;
  const [a, y, c] = low.map((v, k) => (v + high[k]) / 2), [along, tall, across] = low.map((v, k) => (high[k] - v) / 2);
  return { x: group.position.x + a * sin + c * cos, y, z: group.position.z + a * cos - c * sin, sin, cos, along, tall, across };
}

const lens = new THREE.Matrix4(), view = new THREE.Frustum();

export class Town {
  /** world: 街を入れるグループ。stations: [{ name, at, middle }]（at は停止位置の距離程） */
  constructor(world, route, buildings, lines, land, buildStation, clear, water, crossings, terrain, roofs, overpasses) {
    Object.assign(this, { world, route, buildings, lines, clear, water, terrain, roofs, overpasses, stations: lines.stations, land, buildStation, gaps: route.gaps, chunks: new Map(), platforms: new Map() });
    this.crossings = crossings.list; // 踏切の距離程 s と、道の幅 span
    this.turnouts = new Turnouts(lines);
    this.skyline = new Skyline(world, this, CHUNK); // 細かく作る範囲の外側の街
    this.real = this.made = 0;
    this.minutes = 600; // いまの時刻（0 時からの分）。発車標に使う
    this.seen = new Set();
    this.reset();
  }

  /** 色と、自動生成の建物を変える。 */
  reset() {
    this.seed = crypto.getRandomValues(new Uint32Array(1))[0];
    for (const { group } of this.chunks.values()) dispose(group);
    this.chunks.clear();
  }

  /** 最寄りの踏切までの距離 (m)。前方が正。 */
  nearestCrossing(position) {
    let best = Infinity;
    for (const { s } of this.crossings) if (Math.abs(s - position) < Math.abs(best)) best = s - position;
    return best;
  }

  /** 画面に映らず、画面の中へ影も落とさない区画を隠す。影の計算のためだけに描くのを防ぐ。カメラと街の位置が決まってから呼ぶ。 */
  hide(camera) {
    camera.updateMatrixWorld();
    this.world.updateMatrix();
    view.setFromProjectionMatrix(lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(this.world.matrix)); // 地図の座標で表した視野
    for (const { group, box } of this.chunks.values()) {
      if (!box) continue;
      const fall = (box.tall * 2 + 10) / SUN.y; // 屋根の影が地面に届くまでの長さ
      group.visible = view.planes.every(({ normal: n, constant }) =>
        n.x * box.x + n.y * box.y + n.z * box.z + constant
        + Math.abs(n.x * box.sin + n.z * box.cos) * box.along + Math.abs(n.y) * box.tall + Math.abs(n.x * box.cos - n.z * box.sin) * box.across
        + Math.max(0, -n.dot(SUN) * fall) >= 0);
    }
  }

  /** 距離程 position の前後だけを残し、足りない区画を作る。behind は、後ろへ描く距離 (m)、way は前の向き（1 = 川崎方面、-1 = 登戸方面）。 */
  update(position, budget = 1, behind = BEHIND, sight = SIGHT, way = 1) {
    const [back, fore] = way > 0 ? [behind, AHEAD] : [AHEAD, behind];
    const first = Math.floor((position - back) / CHUNK);
    const last = Math.floor((position + fore) / CHUNK);
    for (const [index, { group }] of this.chunks) {
      if (index < first || index > last) {
        dispose(group);
        this.chunks.delete(index);
      }
    }
    // 目の前から順に作り、後ろは最後にする
    const here = Math.floor(position / CHUNK);
    const order = [];
    for (let index = here - 2 * way; index >= first && index <= last; index += way) order.push(index);
    for (let index = here - 3 * way; index >= first && index <= last; index -= way) order.push(index);
    if (behind > BEHIND) order.sort((a, b) => Math.abs(a - here) - Math.abs(b - here)); // 後ろも見える視点では、近い順に作る
    for (const index of order) {
      if (budget <= 0) break;
      if (this.chunks.has(index)) continue;
      const chunk = buildChunk(this, index);
      this.chunks.set(index, chunk);
      this.world.add(chunk.group);
      if (!this.seen.has(index)) {
        this.seen.add(index);
        this.real += chunk.real;
        this.made += chunk.made;
      }
      budget--;
    }
    if (sight > SIGHT) {
      let [a, b] = [here, here];
      while (this.chunks.has(a - 1)) a--;
      while (this.chunks.has(b + 1)) b++;
      this.skyline.update(true, a, b);
    } else this.skyline.update(false, 0, 0);
    for (const [index, { near }] of this.chunks) near.visible = Math.abs(index * CHUNK - position) < FINE;
    this.stations.forEach((station, i) => {
      const near = station.at > position - Math.min(back, 1300) - 80 && station.at < position + Math.min(fore, 1300);
      const group = this.platforms.get(i);
      if (near && !group) {
        const made = this.buildStation(this.route, this.lines, this.minutes, station, this.stations[i - 1]?.name ?? "中野島", this.stations[i + 1]?.name, this.land);
        this.platforms.set(i, made);
        this.world.add(made);
      } else if (near && group.userData.later) {
        if (group.userData.later.next().done) delete group.userData.later;
      } else if (!near && group) {
        dispose(group);
        this.platforms.delete(i);
      }
    });
  }
}
