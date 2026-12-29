// 駅。stations-data.js の寸法から、ホーム・屋根・階段・跨線橋・駅舎と、ホームの設備を組み立てる。
import * as THREE from "three";
import { Builder, MATERIALS, SIGN, stationSign } from "./scenery.js?v=74";
import { fujitsu, nakahara } from "./nakahara.js?v=74";
import { drinks } from "./drinks.js?v=74";
import { noborito } from "./noborito.js?v=74";
import { noboritoOdakyu } from "./noborito-inside.js?v=74";
import { shukugawara } from "./shukugawara.js?v=74";
import { kawasaki, underside } from "./plaza.js?v=74";
import { kashimada, shitte, yako } from "./houses.js?v=74";
import { frontage, groundHouse, hollow, nameplate, portal, stairBlock, underpass } from "./entrances.js?v=74";
import { nameBoard } from "./fixtures.js?v=74";
import { BLOCK, EDGE } from "./blocks.js?v=74";
import { blockAt, centers, fixedDoors, stopOf } from "./gates.js?v=74";
import { BOARD, PIXELS, drawBoard } from "./led.js?v=74";
import { inGate } from "./lines.js?v=74";
import { keikyuKawasaki } from "./keikyu-kawasaki.js?v=74";

const TOP = 1.1; // ホームの高さ
const GROUND = -0.6;

// ---------- 絵 ----------
function picture(width, height, draw, repeat = true) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d"));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  if (repeat) map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}
const GOTHIC = '"BIZ UDPGothic", "Yu Gothic", sans-serif';
const painted = (map, roughness = 0.8) => new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness });
// 中から光る板。日陰でも読めるように、光の影響を受けない材質にする
const glowing = (map, power = 0.75) => new THREE.MeshBasicMaterial({ map, color: new THREE.Color().setScalar(0.35 + power * 0.65) });

const floor = picture(256, 256, (g) => {
  g.fillStyle = "#e9e8e4";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const v = 190 + Math.random() * 60;
    g.fillStyle = `rgba(${v},${v},${v - 6},.5)`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  g.strokeStyle = "#b9b8b2";
  g.lineWidth = 2;
  for (const v of [0, 128]) { g.strokeRect(v, 0, 128, 128); g.strokeRect(v, 128, 128, 128); }
});
const ribs = picture(128, 32, (g) => {
  const shade = g.createLinearGradient(0, 0, 0, 32);
  for (const [at, v] of [[0, "#ffffff"], [0.45, "#e2e4e4"], [0.5, "#a9adad"], [0.6, "#d3d6d6"], [1, "#ffffff"]]) shade.addColorStop(at, v);
  g.fillStyle = shade;
  g.fillRect(0, 0, 128, 32);
});
Object.assign(MATERIALS, {
  floor: painted(floor, 0.85), ribs: painted(ribs, 0.6),
  tube: new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#fff6e0", emissiveIntensity: 2.2 }),
  pane: new THREE.MeshStandardMaterial({ color: "#6d8792", roughness: 0.12, metalness: 0.35, transparent: true, opacity: 0.5, side: THREE.DoubleSide }),
  green: new THREE.MeshStandardMaterial({ color: "#6fae97", roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.62, side: THREE.DoubleSide }), // 川崎駅東口の大屋根のガラス
  jade: new THREE.MeshStandardMaterial({ color: "#b4ddd0", roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false }), // 川崎駅の、縁や壁の薄緑のガラス
  cream: new THREE.MeshStandardMaterial({ color: "#e9e6d3", roughness: 0.4, transparent: true, opacity: 0.72, side: THREE.DoubleSide }), // 光を通す乳白の屋根
});

const departures = (number, line, way, first) => glowing(picture(...PIXELS, (g) => drawBoard(g, `${number}番線　${line}　${way}`, first, GOTHIC), false), 0.9);
const STOP = 0.42; // 停止位置目標の対角の長さ (m)
/** 停止位置目標。オレンジの縁のひし形に、白地と黒い両数。割合は、実物の写真から測った（白地は外形の 62%、数字の高さは 37%）。 */
const stopMark = (cars) => Object.assign(glowing(picture(256, 256, (g) => {
  for (const [half, tint] of [[126, "#e0701a"], [79, "#f6f4ee"]]) {
    g.fillStyle = tint;
    g.beginPath(); g.moveTo(128, 128 - half); g.lineTo(128 + half, 128); g.lineTo(128, 128 + half); g.lineTo(128 - half, 128); g.fill();
  }
  const text = String(cars), size = text.length > 1 ? 78 : 130; // 2桁は、白地に収まる大きさにする
  g.fillStyle = "#17181a"; g.textAlign = "center"; g.font = `bold ${size}px Arial`;
  g.fillText(text, 128, 128 + size * 0.358, 100);
}, false), 0.6), { alphaTest: 0.5 });
const plate = (text, { width = 512, height = 128, back = "#16344d", ink = "#fff", size = 70 } = {}) => glowing(picture(width, height, (g) => {
  g.fillStyle = back; g.fillRect(0, 0, width, height);
  g.fillStyle = ink; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `bold ${size}px ${GOTHIC}`;
  g.fillText(text, width / 2, height / 2, width - 30);
}, false), 0.5);
/** 案内の矢印。中心 (x, y) から上向き（down なら下向き）に描く。 */
function arrow(g, x, y, size, down = false) {
  g.save();
  g.translate(x, y);
  if (down) g.scale(1, -1);
  g.lineWidth = size * 0.17;
  g.lineJoin = "miter";
  g.beginPath();
  g.moveTo(0, size / 2); g.lineTo(0, -size * 0.4);
  g.moveTo(-size * 0.4, 0); g.lineTo(0, -size * 0.4); g.lineTo(size * 0.4, 0);
  g.stroke();
  g.restore();
}
// 番線の案内に載せる主な駅。[駅の番号, 駅名, ローマ字]。立川は登戸より先
const MAJOR = [[-1, "立川", "Tachikawa"], [0, "登戸", "Noborito"], [4, "武蔵溝ノ口", "Musashi-Mizonokuchi"], [7, "武蔵小杉", "Musashi-Kosugi"], [13, "川崎", "Kawasaki"]];
const NAMBU = { name: "南武線", roman: "Nambu Line", color: "#ffd400" };
/** 南武線の i 番目の駅の、番線の案内に書く行き先。[日本語の各行, ローマ字]。up は川崎方面。 */
function toward(i, up) {
  const ahead = up ? MAJOR.filter(([at]) => at > i) : MAJOR.filter(([at]) => at < i).reverse();
  const names = ahead.map(([, name]) => name), roman = ahead.map(([, , name]) => name);
  const last = names.length > 3 ? names.splice(-2) : names.splice(-1); // 2行目に書く駅
  const lines = names.length ? [names.join("・"), `${last.join("・")}方面`] : [`${last[0]}方面`];
  const tail = roman.pop();
  return [lines, `for ${roman.length ? `${roman.join(", ")} & ` : ""}${tail}`];
}
/** 番線の案内。白地に、矢印・ラインカラーの帯・番号・行き先。 */
const numberSign = (number, { name, roman, color }, [lines, latin]) => glowing(picture(1024, 256, (g) => {
  g.fillStyle = "#f7f8f6"; g.fillRect(0, 0, 1024, 256);
  g.fillStyle = color; g.fillRect(172, 24, 60, 208);
  g.fillStyle = g.strokeStyle = "#1b1b1b";
  arrow(g, 92, 128, 124);
  g.textAlign = "center"; g.font = "170px Arial"; g.fillText(number, 318, 160, 130);
  g.textAlign = "left";
  g.font = `bold 52px ${GOTHIC}`; g.fillText(name, 412, 60);
  g.font = "bold 30px Arial"; g.fillText(roman, 412, 94);
  g.font = `bold 52px ${GOTHIC}`; lines.forEach((text, k) => g.fillText(text, 412, 148 + k * 54, 596));
  g.font = "bold 26px Arial"; g.fillText(latin, 412, lines.length > 1 ? 238 : 190, 596);
}, false), 0.55);
const PLATE = [1.52, 0.5]; // 小田原線の番線の案内の、1番線分の幅と高さ (m)
/** 小田原線の番線の案内。白地に、紺の四角に白抜きの番号と、2行の行き先。halves は左から [番号, 行き先 (look.toward), 番号を右に置くか] で、2つなら1枚に並べる。 */
const trackPlate = (halves) => glowing(picture(760 * halves.length, 250, (g) => {
  const W = 760, all = W * halves.length;
  g.fillStyle = "#a3a9ac"; g.fillRect(0, 0, all, 250);
  g.fillStyle = "#f5f6f3"; g.fillRect(12, 12, all - 24, 226);
  halves.forEach(([number, [names, ...small], right], i) => {
    const x = i * W, box = 138, left = x + (right ? W - box - 34 : 34), from = x + (right ? 34 : box + 58), room = W - box - 100, font = (size) => `bold ${size}px ${GOTHIC}`;
    if (i) { g.fillStyle = "#8d9396"; g.fillRect(x - 2, 24, 4, 202); }
    g.fillStyle = "#1c4698"; g.fillRect(left, 44, box, box);
    Object.assign(g, { fillStyle: "#ffffff", font: "bold 128px Arial", textAlign: "center", textBaseline: "alphabetic" });
    g.fillText(number, left + box / 2, 159);
    Object.assign(g, { fillStyle: "#1a1c1e", textAlign: "left", font: font(66) });
    const last = Math.min(room - 100, g.measureText(names[1]).width);
    g.fillText(names[0], from, 80, room);
    g.fillText(names[1], from, 150, last);
    g.font = font(42); g.fillText("方面", from + last + 10, 148);
    small.forEach((text, k) => { g.font = `${k ? 17 : "bold 23"}px Arial, ${k === 1 ? '"Microsoft YaHei"' : '"Malgun Gothic"'}, ${GOTHIC}`; g.fillText(text, from, 182 + k * 22, room); });
  });
}, false), 0.7);
/** 出口の案内。黄色地に黒。ratio は板の縦横比。 */
const exitSign = (ratio, down) => glowing(picture(Math.round(128 * ratio), 128, (g) => {
  const width = 128 * ratio;
  g.fillStyle = "#ffd400"; g.fillRect(0, 0, width, 128);
  g.fillStyle = g.strokeStyle = "#1b1b1b";
  const left = Math.max(12, (width - 440) / 2); // 広い板では中央に寄せる
  arrow(g, left + 46, 64, 84, down);
  g.font = `bold 62px ${GOTHIC}`; g.fillText("出口・改札", left + 108, 70, width - left - 120);
  g.font = "bold 30px Arial"; g.fillText("Exit / Ticket gates", left + 110, 110, width - left - 122);
}, false), 0.6);
const HUNG = TOP + 2.45; // 吊るした駅名標の中心。下を人が通れる高さ
const POSTERS = ["#d7e3ea", "#f0d9c4", "#cfe3cf", "#ecd0d6", "#f1ecc9"];

// ---------- 組み立て ----------
/** 進む向き (z) に沿って傾いた板。階段や屋根の斜面に使う。点は [x, y, z]。 */
function slab(b, a, c, d, e, tint, kind = "plain", thick = 0.12, uv = null) {
  const n = new THREE.Vector3().subVectors(new THREE.Vector3(...c), new THREE.Vector3(...a)).cross(new THREE.Vector3().subVectors(new THREE.Vector3(...d), new THREE.Vector3(...a))).normalize();
  let p = [a, c, d, e];
  if (n.y < 0) { p = [a, e, d, c]; n.negate(); if (uv) uv = [uv[0], uv[3], uv[2], uv[1]]; }
  const [q, r, s, t] = p, low = p.map(([x, y, z]) => [x, y - thick, z]);
  b.face(kind, [q, r, s, q, s, t], n.toArray(), uv && [uv[0], uv[1], uv[2], uv[0], uv[2], uv[3]], tint);
  b.face(kind, [low[0], low[2], low[1], low[0], low[3], low[2]], n.clone().negate().toArray(), uv && [uv[0], uv[2], uv[1], uv[0], uv[3], uv[2]], tint);
  p.forEach((v, i) => {
    const w = p[(i + 1) % 4], out = new THREE.Vector3(w[0] - v[0], w[1] - v[1], w[2] - v[2]).cross(n).normalize();
    b.face("plain", [v, low[i], low[(i + 1) % 4], v, low[(i + 1) % 4], w], out.toArray(), null, tint);
  });
}

const AROUND = { 川崎: kawasaki, 武蔵中原: nakahara, 宿河原: shukugawara, 登戸: noborito, 矢向: yako, 鹿島田: kashimada, 尻手: shitte, 京急川崎: keikyuKawasaki, "登戸 小田急": noboritoOdakyu }; // 駅前まで作り込んだ駅

export function buildStation(route, lines, minutes, station, before, next, land) {
  const b = new Builder(), ground = new Builder();
  const { look, cars, stock } = lines, jr = !look || look.mark.startsWith("J"); // look は、南武線でない路線の名前や色 (rides.js)。jr は、JR の駅か
  ground.steel = !jr; // 改札機の色 (wickets.js)
  const middle = station.middle, origin = route.at(middle), level = origin.deck;
  const materials = [], group = new THREE.Group(), signs = [];
  /** 看板。facing は、板の表が向く方向（"z+" は進む向き）。 */
  const put = (material, width, height, x, y, z, facing) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    const pose = route.at(middle + z), angle = route.angle(middle + z);
    mesh.position.set(pose.x - origin.x + Math.cos(angle) * x, pose.h + y, pose.z - origin.z - Math.sin(angle) * x);
    mesh.rotation.y = angle + { "z+": 0, "z-": Math.PI, "x+": Math.PI / 2, "x-": -Math.PI / 2 }[facing];
    signs.push(mesh);
  };
  /** 斜めの壁にも付けられる看板。向きは [横, 進む向き] の成分。高さは駅の足元の地面から。exact なら、線路のカーブに沿って曲がった後の壁の向きに合わせる。 */
  const hang = (material, width, height, x, y, z, [nx, nz], exact = false) => {
    if (!materials.includes(material)) materials.push(material);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    const pose = route.at(middle + z), angle = route.angle(middle + z);
    mesh.position.set(pose.x - origin.x + Math.cos(angle) * x, pose.g + y, pose.z - origin.z - Math.sin(angle) * x);
    mesh.rotation.y = angle + Math.atan2(nx, nz);
    if (exact) {
      const [a, c] = [-0.5, 0.5].map((t) => { const s = middle + z - nx * width * t, p = route.at(s), turn = route.angle(s), d = x + nz * width * t; return [p.x + Math.cos(turn) * d, p.z - Math.sin(turn) * d]; });
      mesh.rotation.y = Math.atan2(a[1] - c[1], c[0] - a[0]);
    }
    signs.push(mesh);
  };
  const { draw, width: long, frame } = look?.sign ?? { draw: stationSign, width: SIGN.width, frame: "#2c3032" }; // 駅名標の絵・幅・枠の色
  const own = (material) => (materials.push(material), material);
  const covers = [...(station.halls ?? []), ...(station.bridges ?? [])];
  const under = (z, pad = 0) => covers.some((h) => z > h.s[0] - pad && z < h.s[1] + pad);
  const time = (minutes) => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
  /** これから出る2本を、時刻表から選ぶ。 */
  const coming = (table, to) => look ? [] : table.filter((t) => (t[station.i + 1] ?? 0) > minutes).sort((a, c) => a[station.i + 1] - c[station.i + 1]).slice(0, 2).map((t) => [t[0] ? "快速" : "各停", time(t[station.i + 1]), to]);

  const heads = []; // 橋上へ上がる階段の上端。跨線橋とは踊り場でつなぐ
  station.platforms.forEach((p, index) => {
    const l = (z) => lines.edge(p.left, middle + z), r = (z) => lines.edge(p.right, middle + z);
    const isTrack = (spec) => typeof spec !== "number" && spec[0] !== "within";
    const faces = [[isTrack(p.left), l, -1, p.left], [isTrack(p.right), r, 1, p.right]]; // [線路に面するか, 端, 端から内側への向き, 指定]
    const island = faces.every(([track]) => track);
    // 本体と床。線路側の下は待避できるように少し引っ込んで見える色にする
    /** ホームの幅いっぱいの板。中まで作る駅では、下から上がる階段の所に穴をあける。 */
    const body = (y, h, tint, options, pad = 0) => {
      const holes = station.around ? (p.stairs ?? []).map(([a, c]) => [Math.min(a, c), Math.max(a, c)]).sort((s, t) => s[0] - t[0]) : [], left = (z) => l(z) - pad, right = (z) => r(z) + pad;
      let from = p.from;
      for (const [a, c] of [...holes, [p.to, p.to]]) {
        b.ribbon(y, h, from, a, left, right, tint, options);
        if (c > a) { const m = (z) => (l(z) + r(z)) / 2; b.ribbon(y, h, a, c, left, (z) => m(z) + 1.56, tint, options); b.ribbon(y, h, a, c, (z) => m(z) - 1.56, right, tint, options); }
        from = c;
      }
    };
    body(-0.6, 1.7, "#c9c7c0", { skin: "floor", size: 2.4, side: "#8f8f8a", caps: true });
    for (const [track, edge, inward, spec] of faces) {
      const strip = (from, to, h, tint, options) => {
        const [near, far] = [(z) => edge(z) + inward * from, (z) => edge(z) + inward * to];
        b.ribbon(TOP, h, p.from, p.to, inward < 0 ? near : far, inward < 0 ? far : near, tint, options);
      };
      if (track) {
        strip(0, 0.12, 0.012, "#efeee9"); // 縁の笠石
        if (!station.doors) strip(0.12, 0.42, 0.01, "#6e6a66"); // 滑り止め
        // 内方線つきの点状ブロック。内方線は、ホームの内側に付く
        const block = blockAt(station);
        strip(block, block + EDGE, 0.016, "#ffffff", { skin: inward < 0 ? "edgeLeft" : "edgeRight", size: [EDGE, 0.3], side: "#b98f14" });
        // 縁の下の待避用のすき間
        b.ribbon(0.55, 0.3, p.from + 1, p.to - 1, inward < 0 ? (z) => edge(z) + 0.012 : (z) => edge(z) + 0.005, inward < 0 ? (z) => edge(z) - 0.005 : (z) => edge(z) - 0.012, "#3a3b3b");
        fixedDoors(b, station, spec, edge, inward, p, cars, stock);
      } else {
        // 外側は壁か柵
        const wall = (z) => edge(z) + inward * 0.05;
        const solid = level > 2 || index % 2 === 0;
        for (let z = p.from; z < p.to; z += 4) {
          const end = Math.min(p.to, z + 4), house = station.houses?.some((h) => z + 2 > h.s[0] && z + 2 < h.s[1] && Math.sign(h.d[0]) === Math.sign(edge(z)));
          if (house) continue; // 駅舎の改札口
          b.box(wall(z), TOP, z, 0.09, solid ? 2 : 1.35, 0.09, "#8d9697");
          const [a, c] = inward < 0 ? [(t) => wall(t) + 0.03, (t) => wall(t) - 0.03] : [(t) => wall(t) + 0.03, (t) => wall(t) - 0.03];
          b.ribbon(TOP + 0.12, solid ? 1.75 : 1.1, z, end, a, c, solid ? "#d9dbd6" : "#c3cbc9");
          if (solid && (z - p.from) % 24 === 8) { // 広告と時刻表
            const x = edge(z) + inward * 0.12, tint = POSTERS[Math.abs(Math.round(z)) % 5];
            b.box(x, TOP + 0.75, z + 1.2, 0.04, 1.05, 1.5, "#4e5456");
            b.box(x + inward * 0.02, TOP + 0.8, z + 1.2, 0.04, 0.95, 1.4, tint);
            b.box(x + inward * 0.03, TOP + 1.35, z + 1.2, 0.04, 0.2, 1.2, "#48667c");
          }
        }
      }
    }
    if (look && level > 3) { // 高架の駅は、ホームの下も床で支える
      body(-1.7, 1.12, "#b3b5b3", { under: true }, -0.2);
      for (let z = p.from + 6; z < p.to; z += 15) {
        const x = (l(z) + r(z)) / 2, s = middle + z, at = route.at(s), angle = route.angle(s);
        if (!inGate(station, z) && !(station.bare && z > station.bare[0] && z < station.bare[1]) && !land.hasRoad(at.x + Math.cos(angle) * x, at.z - Math.sin(angle) * x)) ground.box(x, GROUND, z, 1.2, at.deck - 1.7 - GROUND, 1.2, "#aaaba6");
      }
    }
    // 端の柵
    for (const z of [p.from + 0.3, p.to - 0.3]) {
      if (station.houses?.some((h) => h.way === "end" && Math.abs(z - h.gate[1]) < 2 && Math.sign(h.d[0]) === Math.sign(l(z) + r(z)))) continue; // 改札からホームへ上がる所
      b.box((l(z) + r(z)) / 2, TOP + 1, z, Math.abs(l(z) - r(z)) - 1.4, 0.05, 0.05, "#d8dbdb");
      for (let k = 0; k <= 4; k++) b.box(r(z) + 0.7 + ((l(z) - r(z) - 1.4) * k) / 4, TOP, z, 0.05, 1.05, 0.05, "#d8dbdb");
    }

    // 柱を立てる横位置。島式は中央、片側だけのホームは外寄り
    const spine = (z) => (island ? (l(z) + r(z)) / 2 : isTrack(p.left) ? r(z) + 1.1 : l(z) - 1.1);
    const wide = (z) => Math.abs(l(z) - r(z));
    const stairs = p.stairs ?? [];
    const onStairs = (z, pad = 0.6) => stairs.some(([a, c]) => z > Math.min(a, c) - pad && z < Math.max(a, c) + pad);

    // 屋根
    const reach = 0.25; // 線路側へ張り出す長さ
    const outL = (z) => l(z) + (isTrack(p.left) ? reach : 0.1), outR = (z) => r(z) - (isTrack(p.right) ? reach : 0.1);
    const hi = TOP + 3.75, lo = TOP + 3.3;
    /** 屋根の左右の端の高さ。 */
    const eaves = (shape) => ["left", "right"].map((side) => (shape === "slope" ? (isTrack(p[side]) ? hi + 0.1 : lo) : hi));
    /** m を中心とする 5 m に屋根が無いか。駅舎の下と、階段が突き抜ける所は空いている。 */
    const gap = (m) => under(m, -1) || stairs.some(([a, c, way = 1]) => way > 0 && m > Math.min(a, c) - 1 && m < Math.max(a, c) + 1 && Math.abs(m - a) > Math.abs(c - a) * 0.12);
    /** 看板を吊るせる天井の高さ。屋根か、駅舎・跨線橋の床の下面。無ければ null。below なら、屋根の板の下の面。 */
    const ceiling = (x, z, below = false) => {
      let best = null;
      const found = (y, thick = 0) => { const at = below ? y - thick - 0.008 : y; best = best === null ? at : Math.min(best, at); };
      for (const [from, to, shape] of p.roofs) {
        if (z < from + 0.1 || z > to - 0.1) continue;
        const start = from + Math.floor((z - from) / 5) * 5;
        if (gap((start + Math.min(to, start + 5)) / 2)) continue;
        const [a, c] = [outL(z), outR(z)], [yL, yR] = eaves(shape), m = spine(z);
        if (x > a || x < c) continue;
        found(shape !== "wing" ? yR + ((yL - yR) * (x - c)) / (a - c) : x > m ? lo + ((yL - lo) * (x - m)) / (a - m) : lo + ((yR - lo) * (m - x)) / (m - c), shape === "flat" ? 0.22 : 0.1);
      }
      for (const h of covers) if (!h.elsewhere && z > h.s[0] + 0.1 && z < h.s[1] - 0.1 && x > h.d[0] + 0.1 && x < h.d[1] - 0.1) found(h.y?.[0] ?? 6.4);
      for (const [from, to, y] of station.floors ?? []) if (z > from + 0.1 && z < to - 0.1) found(y);
      return best;
    };
    /** 上端が y の看板を、points の各点で天井から吊るす。どこかに天井が無ければ何もせず false を返す。 */
    const suspend = (points, y) => {
      const tops = points.map(([x, z]) => ceiling(x, z));
      if (tops.some((top) => top === null || top < y)) return false;
      points.forEach(([x, z], i) => b.box(x, y - 0.02, z, 0.05, tops[i] - y + 0.04, 0.05, "#54595b"));
      return true;
    };
    // 駅名標の位置。38 m おきを目安に、近くの吊るせる所へ寄せる。どこにも天井が無い所だけ、ホームに立てる
    const plates = [], plateX = (edge, inward, z) => edge(z) + inward * Math.min(2.2, wide(z) * 0.45);
    const hangs = (z) => faces.every(([track, edge, inward]) => !track || [-1.3, 1.3].every((dz) => (ceiling(plateX(edge, inward, z), z + dz) ?? 0) >= HUNG + SIGN.height / 2 + 0.02));
    p.standing = []; // 立てた駅名標。人がよける (people.js)
    for (let at = p.from + 20; at < p.to - 12; at += 38) {
      const clash = (z) => { const off = (z - p.from - 19 + 230) % 23; return Math.min(off, 23 - off) < long / 2 + 0.4 && faces.some(([track, edge, inward]) => track && Math.abs(plateX(edge, inward, z) - spine(z)) < 0.5); }; // 非常停止ボタンの表示灯に当たるか
      const free = (z) => z > p.from + 3 && z < p.to - 3 && !onStairs(z, 3) && !clash(z) && plates.every((v) => Math.abs(v - z) > 15);
      const z = Array.from({ length: 39 }, (_, i) => at + (i % 2 ? 1 : -1) * Math.ceil(i / 2)).find((z) => free(z) && hangs(z));
      if (z !== undefined) plates.push(z);
      else if (free(at)) { plates.push(at); p.standing.push(at); }
    }
    /** at の近くで、階段を避けて天井から吊るせる所を探して place(z) を呼ぶ。 */
    const nearby = (at, taken, place) => [0, 3, -3, 6, -6, 9, -9].some((d) => {
      const z = at + d;
      if (onStairs(z, 1) || z < p.from + 4 || z > p.to - 4 || plates.some((v) => Math.abs(v - z) < 2.6) || taken.some((v) => Math.abs(v - z) < 4) || !place(z)) return false;
      return taken.push(z);
    });
    for (const [from, to, shape, tint = "#e6e8e6"] of p.roofs) {
      const [yL, yR] = eaves(shape);
      for (let z = from; z < to - 0.1; z += 5) {
        const e = Math.min(to, z + 5), m = (z + e) / 2;
        if (gap(m)) continue;
        const uv = (w) => [[0, z / 0.4], [0, e / 0.4], [w, e / 0.4], [w, z / 0.4]];
        if (shape === "wing") {
          slab(b, [outL(z), yL, z], [outL(e), yL, e], [spine(e), lo, e], [spine(z), lo, z], tint, "ribs", 0.1, uv(1));
          slab(b, [spine(z), lo, z], [spine(e), lo, e], [outR(e), yR, e], [outR(z), yR, z], tint, "ribs", 0.1, uv(1));
        } else slab(b, [outL(z), yL, z], [outL(e), yL, e], [outR(e), yR, e], [outR(z), yR, z], tint, "ribs", shape === "flat" ? 0.22 : 0.1, uv(2));
        // 蛍光灯
        for (const at of wide(m) > 6 ? [0.3, 0.7] : [0.55]) {
          const x = l(m) + (r(m) - l(m)) * at, y = Math.min(yL + (yR - yL) * at, shape === "wing" ? lo + 0.12 : 9) - 0.3;
          b.box(x, y, m, 0.14, 0.06, 2.3, "#ffffff", "tube");
        }
      }
      // 柱と梁
      for (let z = from + 2.5; z < to; z += 7.5) {
        if (under(z) || onStairs(z)) continue;
        if (station.round) { // 小田急の登戸駅の、青緑の丸柱。足元に濃い菱形が並ぶ
          b.tube([spine(z), TOP, z], [spine(z), TOP + 3.2, z], 0.2, "#8cc3c1", 16);
          for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, at = (u, h) => { const c = a + u; return [spine(z) + Math.sin(c) * 0.206, TOP + h, z + Math.cos(c) * 0.206]; }; b.face("plain", [at(-0.4, 0.45), at(0, 0.2), at(0.4, 0.45), at(-0.4, 0.45), at(0.4, 0.45), at(0, 0.7)], [Math.sin(a), 0, Math.cos(a)], null, "#3d7f86"); }
        } else {
          b.box(spine(z), TOP, z, 0.2, 3.2, 0.24, "#7f8b8d");
          b.box(spine(z), TOP, z, 0.24, 0.9, 0.28, "#d8b32a"); // 黄色い保護材
        }
        b.box((l(z) + r(z)) / 2, lo - 0.2, z, wide(z) - 0.2, 0.14, 0.16, "#7f8b8d");
      }
      // 線路側の雨どい
      for (const [x, y] of [[outL, yL], [outR, yR]]) b.ribbon(y - 0.18, 0.16, from, to, (z) => x(z) + 0.05, (z) => x(z) - 0.05, "#c6cbca");
    }

    // 階段。上りは橋上へ、下りは高架下へ
    if (!station.inside) for (const [foot, head, way = 1] of stairs) {
      const span = Math.abs(head - foot), dir = Math.sign(head - foot), w = Math.min(3, island ? wide(foot) - 5 : wide(foot) - 3.1), half = Math.max(0.7, w / 2);
      const cx = (z) => (island ? (l(z) + r(z)) / 2 : isTrack(p.left) ? r(z) + half + 0.25 : l(z) - half - 0.25);
      const rise = way > 0 ? 5.5 : -4.2;
      if (way > 0) {
        heads.push({ z: head, x: cx(head), half, dir });
        const steps = Math.round(rise / 0.18);
        for (let i = 0; i < steps; i++) {
          const z = foot + (dir * span * (i + 0.5)) / steps, h = (rise * (i + 1)) / steps;
          b.box(cx(z), TOP + h - rise / steps, z, half * 2, rise / steps, span / steps + 0.01, i % 2 ? "#b9b8b2" : "#aeada7");
        }
        underside(b, [[0, TOP], [1, TOP + rise]], (t) => { const z = foot + (head - foot) * t; return [cx(z), z]; }, half * 2, () => TOP, "#b3b2ac");
        for (const side of [-1, 1]) {
          const x = (z) => cx(z) + side * (half + 0.05);
          for (let i = 0; i < 4; i++) { // 曲がったホームでは、段と一緒に曲げる
            const [a, c] = [i, i + 1].map((k) => foot + ((head - foot) * k) / 4), [ya, yc] = [i, i + 1].map((k) => TOP + (rise * k) / 4);
            slab(b, [x(a) - 0.04, ya + 1.05, a], [x(c) - 0.04, yc + 1.05, c], [x(c) + 0.04, yc + 1.05, c], [x(a) + 0.04, ya + 1.05, a], "#dfe3e2", "plain", 1.15);
            const top = (k) => TOP + 2.6 + (rise * k) / 4;
            b.face("pane", [[x(a), ya + 1.05, a], [x(c), yc + 1.05, c], [x(c), top(i + 1), c], [x(a), ya + 1.05, a], [x(c), top(i + 1), c], [x(a), top(i), a]], [side, 0, 0], null, "#ffffff");
          }
        }
        slab(b, [cx(foot) - half - 0.2, TOP + 3.2, foot], [cx(head) - half - 0.2, TOP + rise + 2.65, head], [cx(head) + half + 0.2, TOP + rise + 2.65, head], [cx(foot) + half + 0.2, TOP + 3.2, foot], "#dfe3e1", "ribs", 0.1, [[0, 0], [0, 40], [2, 40], [2, 0]]);
        for (const side of [-1, 1]) for (const t of [0, 0.33, 0.66, 1]) { // 階段の屋根の支柱
          const z = foot + (head - foot) * t, low = t ? TOP + 1 + rise * t : TOP;
          b.box(cx(z) + side * (half + 0.05), low, z, 0.1, TOP + 3.15 + (rise - 0.55) * t - low, 0.1, "#7f8b8d");
        }
        b.box(cx(foot), TOP + 2.75, foot, half * 2 + 0.2, 0.42, 0.1, "#2c3032");
      } else {
        // 高架下へ降りる口。黒い開口と、三方の腰壁
        const m = (foot + head) / 2;
        b.box(cx(m), TOP + 0.02, m, half * 2 - 0.2, 0.012, span - 0.3, "#17191a");
        for (let i = 0; i < 6; i++) b.box(cx(m), TOP + 0.034, foot + dir * (0.4 + i * 0.4), half * 2 - 0.3, 0.004, 0.24, ["#9b9a95", "#84837f", "#6b6b68", "#52524f", "#3b3b3a", "#292a2a"][i]);
        for (const side of [-1, 1]) b.box(cx(m) + side * half, TOP, m, 0.1, 1.15, span, "#dfe3e2");
        b.box(cx(head), TOP, head, half * 2, 1.15, 0.1, "#dfe3e2");
        // 出口の案内はホームの屋根から吊るす。上りは、階段の屋根の先に付く
        if (!suspend([-1, 1].map((side) => [cx(foot) + side * half * 0.8, foot]), TOP + 3.02)) continue;
        b.box(cx(foot), TOP + 2.6, foot, half * 2 + 0.2, 0.42, 0.1, "#2c3032");
      }
      const exit = own(exitSign((half * 2) / 0.4, way < 0));
      put(exit, half * 2, 0.4, cx(foot), TOP + (way > 0 ? 2.96 : 2.81), foot - dir * 0.07, dir > 0 ? "z-" : "z+");
    }

    // 誘導ブロック。階段と改札から、いちばん近い扉の前まで線状ブロックでつなぐ。始まりと曲がる所は点状
    {
      const lane = (z) => spine(z) + (isTrack(p.left) ? 0.55 : -0.55), snap = (z) => Math.round(z / BLOCK) * BLOCK; // 柱やベンチの脇を通す
      const pave = (x0, x1, z0, z1, skin, h = 0.012) => { if (x1 - x0 > 0.05 && z1 - z0 > 0.05) b.ribbon(TOP, h, z0, z1, () => x1, () => x0, "#ffffff", { skin, size: BLOCK, side: "#b98f14" }); };
      /** z を横切ると、柱・ベンチ・自動販売機に当たるか。 */
      const blocked = (z) => {
        for (const [from, to] of p.roofs) if (z > from && z < to && Math.abs(((z - from) % 7.5) - 2.5) < 0.4) return true;
        const seat = (z - p.from - 14 + 230) % 23, drink = z - (p.from + p.to) / 2 - 17;
        return seat < 1.5 || seat > 21.5 || Math.abs(seat - 5) < 0.45 || (drink > -0.8 && drink < 2) || onStairs(z, 0.6) || z < p.from + 1 || z > p.to - 1;
      };
      /** 横位置 x、距離 z から dir の向きへ進み、線路に面する側ごとに、扉の前へ曲がる。 */
      const lead = (x, z, dir) => {
        let far = z;
        for (const [track, edge, inward, spec] of faces) {
          if (!track) continue;
          const ahead = (at) => (at - z) * dir, free = (at) => ahead(at) > 0.7 && ahead(at) < 14 && !blocked(at);
          const door = centers(spec[0] === "within" ? 0 : stopOf(station, spec), cars, stock).filter(free).sort((s, t) => ahead(s) - ahead(t))[0] ?? [1.2, 1.8, 2.4, 3, 3.6].map((t) => z + dir * t).find(free);
          if (door === undefined) continue;
          const from = snap(door - BLOCK / 2), band = edge(door) + inward * (blockAt(station) + EDGE);
          pave(x - BLOCK / 2, x + BLOCK / 2, from, from + BLOCK, "tactile", 0.016);
          if (inward < 0) pave(x + BLOCK / 2, band, from, from + BLOCK, "guideX");
          else pave(band, x - BLOCK / 2, from, from + BLOCK, "guideX");
          far = dir > 0 ? Math.max(far, from) : Math.min(far, from + BLOCK);
        }
        pave(x - BLOCK / 2, x + BLOCK / 2, Math.min(z, far), Math.max(z, far), "guideZ");
      };
      for (const [foot, head] of stairs) {
        const dir = Math.sign(foot - head), w = Math.min(3, island ? wide(foot) - 5 : wide(foot) - 3.1), half = Math.max(0.7, w / 2), start = snap(foot + dir * 0.3), end = start + dir * BLOCK;
        const m = island ? (l(foot) + r(foot)) / 2 : isTrack(p.left) ? r(foot) + half + 0.25 : l(foot) - half - 0.25, x = lane(foot);
        pave(Math.min(m - half, x - BLOCK / 2), Math.max(m + half, x + BLOCK / 2), Math.min(start, end), Math.max(start, end), "tactile", 0.016);
        lead(x, end, dir);
      }
      for (const h of station.houses ?? []) {
        if (island || Math.sign(h.d[0]) !== Math.sign(l(0) + r(0))) continue;
        if (h.way === "end") { // 端の改札から上がる所
          const start = snap(p.from + 0.6), x = lane(start);
          pave(x - 0.9, x + 0.9, start, start + BLOCK, "tactile", 0.016);
          lead(x, start + BLOCK, 1);
          continue;
        }
        const [a, c] = h.gate ?? h.s, z = [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8].map((d) => (a + c) / 2 + d).find((at) => !blocked(at));
        if (z === undefined) continue;
        const from = snap(z - BLOCK / 2), x = lane(z), out = isTrack(p.left) ? r(z) + 0.1 : l(z) - 0.1, step = isTrack(p.left) ? BLOCK : -BLOCK;
        pave(Math.min(out, out + step), Math.max(out, out + step), from - BLOCK * 2, from + BLOCK * 3, "tactile", 0.016);
        if (step > 0) pave(out + step, x - BLOCK / 2, from, from + BLOCK, "guideX");
        else pave(x + BLOCK / 2, out + step, from, from + BLOCK, "guideX");
        pave(x - BLOCK / 2, x + BLOCK / 2, from, from + BLOCK, "tactile", 0.016);
        const near = (dir) => Math.min(...faces.filter(([track]) => track).flatMap(([, , , spec]) => centers(stopOf(station, spec), cars, stock)).map((at) => (at - from) * dir).filter((d) => d > 0.7), 99);
        const dir = near(1) <= near(-1) ? 1 : -1;
        lead(x, dir > 0 ? from + BLOCK : from, dir);
      }
    }

    // ベンチ・自動販売機・非常ボタン・時計・発車標・番線・駅名標
    for (let z = p.from + 14; z < p.to - 8; z += 23) {
      if (onStairs(z, 3)) continue;
      const x = island ? spine(z) : spine(z) + (isTrack(p.left) ? -0.1 : 0.1);
      for (let k = 0; k < 4; k++) {
        b.box(x, TOP + 0.4, z - 0.9 + k * 0.6, 0.45, 0.06, 0.5, "#3f6fa3");
        b.box(x + (isTrack(p.left) ? -0.22 : 0.22), TOP + 0.46, z - 0.9 + k * 0.6, 0.05, 0.4, 0.5, "#3f6fa3");
      }
      b.box(x, TOP + 0.32, z, 0.1, 0.08, 2.4, "#6f7678");
      for (const dz of [-0.9, 0.9]) b.box(x, TOP, z + dz, 0.08, 0.34, 0.08, "#6f7678");
      if (onStairs(z + 5, 0.8)) continue;
      const pole = spine(z + 5);
      b.box(pole, TOP + 1.15, z + 5, 0.3, 0.42, 0.3, "#e0261c"); // 非常停止ボタン
      b.box(pole, TOP + 2.35, z + 5, 0.7, 0.24, 0.3, "#f2f3f1");
      b.box(pole, TOP, z + 5, 0.12, 2.36, 0.12, "#6f7678"); // 支柱
    }
    const drink = (p.from + p.to) / 2 + 17;
    if (!onStairs(drink, 2)) for (const k of [0, 1.15]) {
      const x = island ? spine(drink) : spine(drink) + (isTrack(p.left) ? -0.55 : 0.55), facing = isTrack(p.left) ? "x+" : "x-";
      drinks(b, put, x, TOP, drink + k, facing, jr ? "station" : k ? "blue" : "red");
    }

    faces.forEach(([track, edge, inward, spec], side) => {
      if (!track) return;
      const number = p.number[side] ?? p.number[0], ours = spec[0] === "up", way = ours || (spec[0] === "x" && station.name !== "武蔵溝ノ口" && station.name !== "武蔵中原" ) ? "川崎方面" : "登戸・立川方面";
      const over = (z) => edge(z) + inward * Math.min(1.9, wide(z) * 0.36);
      const list = way === "川崎方面" ? (station.name === "川崎" ? coming(lines.timetable, "立川") : coming(lines.ups, "川崎")) : coming(lines.timetable, "立川");
      const up = way === "川崎方面" && station.name !== "川崎"; // 川崎では、どの番線も立川方面へ折り返す
      const { ways } = look ?? {}, beyond = spec[0] === "side", to = beyond ? spec[3] : ours ? 1 : -1; // beyond は、列車を走らせていない線路
      const board = own(look ? departures(number, ways[to][2] ?? look.name, ways[to][0], beyond ? [] : lines.coming(station, to, minutes)) : departures(number, NAMBU.name, up ? way : station.i === 0 || station.name === "川崎" ? "立川方面" : "登戸・立川方面", list));
      const ends = look?.toward, sign = ends ? null : own(look?.sign?.number ? look.sign.number(number, [ways[to][0], ways[to][1], ways[to][3], ways[to][4]]) : look ? numberSign(number, { ...look, name: ways[to][2] ?? look.name }, [[ways[to][0]], ways[to][1]]) : numberSign(number, NAMBU, toward(station.i, up)));
      const names = [own(draw(station.name, before, next, "right", look)), own(draw(station.name, next, before, "left", look))];
      const taken = [];
      for (const at of [-34, 26]) nearby(at, taken, (z) => {
        if (!suspend([-0.7, 0.7].map((dx) => [over(z) + dx, z]), TOP + 3)) return false;
        b.box(over(z), TOP + 2.98 - BOARD.height, z, BOARD.width + 0.04, BOARD.height + 0.04, 0.14, "#1b1d1e");
        for (const face of ["z+", "z-"]) put(board, BOARD.width, BOARD.height, over(z), TOP + 3 - BOARD.height / 2, z + (face === "z+" ? 0.075 : -0.075), face);
        return true;
      });
      if (ends) { // 小田原線。島式ホームでは、両側の番線を1枚に並べて中央に吊るす
        const plateOf = (k) => { const s = faces[k][3]; return [p.number[k] ?? p.number[0], ends[s[0] === "side" ? s[3] : s[0] === "up" ? 1 : -1]]; }, both = faces.every(([on]) => on);
        const order = both ? [1, 0] : [side], long = PLATE[0] * order.length, x = both ? (z) => (faces[0][1](z) + faces[1][1](z)) / 2 : over; // order は、正面 (z+) から見た左からの並び
        const [front, rear] = [order, order.toReversed()].map((list, turned) => own(trackPlate(list.map((k) => [...plateOf(k), (k === 0) === !turned]))));
        const post = (z) => p.roofs.some(([a, c]) => z > a && z < c && Math.abs(((z - a) % 7.5) - 2.5) < 0.5);
        for (const at of both && side ? [] : [-48, 8, 50]) nearby(at, taken, (z) => {
          if ((both && post(z)) || !suspend([-0.36, 0.36].map((dx) => [x(z) + dx * long, z]), TOP + 3)) return false;
          b.box(x(z), TOP + 2.48, z, long + 0.04, PLATE[1] + 0.03, 0.12, "#a3a9ac");
          put(front, long, PLATE[1], x(z), TOP + 2.745, z + 0.065, "z+");
          put(rear, long, PLATE[1], x(z), TOP + 2.745, z - 0.065, "z-");
          return true;
        });
      } else for (const at of [-48, 8, 50]) nearby(at, taken, (z) => {
        if (!suspend([-0.7, 0.7].map((dx) => [over(z) + dx, z]), TOP + 2.97)) return false;
        b.box(over(z), TOP + 2.52, z, 1.72, 0.45, 0.1, "#2c3032");
        for (const face of ["z+", "z-"]) put(sign, 1.7, 0.425, over(z), TOP + 2.745, z + (face === "z+" ? 0.055 : -0.055), face);
        return true;
      });
      // 駅名標。天井から吊るし、天井の無い所だけホームに立てる。線路と平行で、車内から読める
      for (const z of plates) {
        const x = plateX(edge, inward, z), hung = !p.standing.includes(z), y = hung ? HUNG : TOP + 1.3;
        if (hung) suspend([-1.3, 1.3].map((dz) => [x, z + dz]), HUNG + SIGN.height / 2 + 0.02);
        nameBoard(b, { x, y, z, long, high: SIGN.height, frame, rods: hung ? [-1.3, 1.3] : [], soffit: hung ? (px, pz) => ceiling(px, pz, true) : undefined });
        if (!hung) for (const dz of [-1.3, 1.3]) b.box(x, TOP, z + dz, 0.08, 1, 0.08, "#2c3032");
        const out = -inward; // 線路の側
        // 線路から見て、左の線路側（+x 向き）の板と右の線路側では、進む向きが逆に見える
        put(out < 0 ? names[0] : names[1], long, SIGN.height, x + out * 0.065, y, z, out < 0 ? "x-" : "x+");
        put(out < 0 ? names[1] : names[0], long, SIGN.height, x - out * 0.065, y, z, out < 0 ? "x+" : "x-");
      }
      if (ours || spec[0] === "down") { // 停止位置目標。ホームの上に吊るし、線路の反対側にも低い杭で立てる
        const nose = (cars * stock.long) / 2 + 0.4, z = ours ? nose : station.down - nose, x = edge(z) + inward * 0.55, back = ours ? 0.03 : -0.03;
        const face = own(stopMark(cars)), half = STOP / 2;
        const show = (x, y, tint) => {
          const [e, f, g, h] = [[x + half, y, z], [x, y + half, z], [x - half, y, z], [x, y - half, z]];
          b.face("plain", ours ? [e, f, g, e, g, h] : [e, g, f, e, h, g], [0, 0, ours ? 1 : -1], null, tint); // 裏
          put(face, STOP, STOP, x, y, z - back * 0.2, ours ? "z-" : "z+");
        };
        const y = TOP + 2.5;
        show(x, y, "#c8661c");
        if (!suspend([[x, z + back]], y + half * 0.6)) { // 屋根が無ければ、柱から腕を出して吊るす
          const pole = x + inward * 1.1;
          b.box(pole, TOP, z + back, 0.09, 3.4, 0.09, "#8a8f8e");
          b.box((x + pole) / 2, TOP + 3.3, z + back, Math.abs(pole - x) + 0.08, 0.07, 0.07, "#8a8f8e");
          b.box(x, y + half * 0.6, z + back, 0.07, 0.75, 0.05, "#a86a2c");
        }
        const s = middle + z, mine = ours ? 0 : lines.downAt(s), out = Math.sign(mine - edge(z)) || -inward;
        const beside = [0, lines.downAt(s), ...lines.extras.map((e) => lines.extraAt(e, s))].filter((d) => d !== null && (d - mine) * out > 1).map((d) => (d - mine) * out);
        const far = Math.min(level > 2 ? 1.78 : 1.95, ...beside.map((d) => d / 2)), at = mine + out * far, { left, right } = lines.bounds(s);
        const inPlatform = station.platforms.some((q) => z > q.from - 0.5 && z < q.to + 0.5 && at < lines.edge(q.left, s) + 0.3 && at > lines.edge(q.right, s) - 0.3);
        if (far > 1.7 && !inPlatform && at < left - 0.3 && at > right + 0.3) { // 隣の線路やホームとの間に、立てる余地のある所だけ
          show(at, 0.42, "#a8501c");
          b.box(at, -0.6, z + back, 0.085, 0.95, 0.04, "#6b4a35");
        }
      }
    });
  });

  // 高架駅を覆う大屋根と、並んだ門形の骨組み
  for (const [from, to, dl, dr] of station.canopy ?? []) {
    const l = (z) => lines.bounds(middle + z).left + dl - 2.6, r = (z) => lines.bounds(middle + z).right + dr + 2.6;
    for (let z = from; z <= to + 0.1; z += 9) {
      for (const x of [l(z), r(z)]) b.box(x, -0.6, z, 0.3, 7.9, 0.3, "#8b9495");
      b.box((l(z) + r(z)) / 2, 7.1, z, l(z) - r(z), 0.35, 0.3, "#8b9495");
    }
    for (const side of [l, r]) b.ribbon(5.3, 1.9, from, to, (z) => side(z) + 0.06, (z) => side(z) - 0.06, "#aeb6b6");
  }

  // 橋上駅舎
  for (const h of station.halls ?? []) {
    if (h.elsewhere) continue; // plaza.js で作る
    const [a, c] = h.s, [d0, d1] = h.d, [y0, y1] = h.y, cx = (d0 + d1) / 2, cz = (a + c) / 2, w = d1 - d0, len = c - a;
    // 床。ホームの階段が上がってくる所は、頭がつかえないように開ける
    const holes = station.platforms.flatMap((p) => (p.stairs ?? []).filter(([, , way = 1]) => way > 0).map(([foot, head]) => {
      const low = foot + (head - foot) * Math.max(0, (y0 - TOP - 2) / 5.5), z0 = Math.max(a, Math.min(low, head)), z1 = Math.min(c, Math.max(low, head)), m = middle + (z0 + z1) / 2;
      const l = lines.edge(p.left, m), r = lines.edge(p.right, m), track = (e) => typeof e !== "number" && e[0] !== "within", island = track(p.left) && track(p.right), at = middle + foot, wide = lines.edge(p.left, at) - lines.edge(p.right, at), half = Math.max(0.7, Math.min(3, island ? wide - 5 : wide - 3.1) / 2);
      const x = island ? (l + r) / 2 : track(p.left) ? r + half + 0.25 : l - half - 0.25;
      return [z0, z1, Math.max(d0, x - half - 0.3), Math.min(d1, x + half + 0.3)];
    })).filter(([z0, z1, x0, x1]) => z1 - z0 > 0.05 && x1 > x0);
    const porch = h.porch && { deep: 5, open: [h.porch[0] - h.porch[1] / 2, h.porch[0] + h.porch[1] / 2] }; // 歩行者デッキからの入口
    if (porch) holes.push([...porch.open, d1 - porch.deep, d1]);
    const cuts = [...new Set([a, c, ...holes.flatMap(([z0, z1]) => [z0, z1])])].sort((p, q) => p - q);
    for (let i = 1; i < cuts.length; i++) {
      const [z0, z1] = [cuts[i - 1], cuts[i]], mid = (z0 + z1) / 2;
      let x = d0;
      for (const [x0, x1] of [...holes.filter((q) => mid > q[0] && mid < q[1]).map((q) => [q[2], q[3]]).sort((p, q) => p[0] - q[0]), [d1, d1]]) {
        if (x0 - x > 0.05) b.box((x + x0) / 2, y0, mid, x0 - x, 0.5, z1 - z0, "#8f9696");
        x = Math.max(x, x1);
      }
    }
    if (!h.shell) {
    if (porch) {
      const cut = (inset, low, high, ...look) => hollow(b, [d0 + inset, d1 - inset], [a + inset, c - inset], [low, high], porch.open, high, [[1, porch.deep - inset]], ...look);
      cut(0.05, y0 + 0.5, y0 + 1.5, h.wall);
      cut(0.175, y0 + 1.5, y0 + 3.4, "#ffffff", "office", [3.4, 1.9]);
      b.box(d1 - 0.1, y0 + 2.9, h.porch[0], 0.15, 0.5, h.porch[1], h.wall);
    } else {
      b.box(cx, y0 + 0.5, cz, w - 0.1, 1, len - 0.1, h.wall);
      b.box(cx, y0 + 1.5, cz, w - 0.35, 1.9, len - 0.35, "#ffffff", "office", [3.4, 1.9]);
    }
    b.box(cx, y0 + 3.4, cz, w - 0.1, y1 - y0 - 3.4, len - 0.1, h.wall, y1 - y0 > 7.5 ? "office" : "plain", [4.5, 3.8]);
    b.box(cx, y1, cz, w + 0.7, 0.35, len + 0.7, h.roof);
    b.box(cx + w * 0.15, y1 + 0.35, cz, w * 0.3, 1.5, len * 0.3, "#b7bcbb");
    }
    for (let z = a + 0.6; z <= c - 0.4; z += Math.max(6, (len - 1.2) / Math.round(len / 9))) {
      const e = lines.bounds(middle + z);
      if (h.posts) { for (const x of h.posts) ground.box(x, GROUND, z, 0.7, y0 + level - GROUND, 0.7, "#b4b8b6"); continue; }
      for (const x of h.grounded ? [d0 + 0.5] : [d0 + 0.5, d1 - 0.5]) if (x > e.left - 0.2 || x < e.right + 0.2) ground.box(x, GROUND, z, 0.7, y0 + level - GROUND, 0.7, "#b4b8b6");
    }
    // 線路の外側に、地上へ降りる階段の棟
    for (const x of [d0, d1]) {
      const e = lines.bounds(middle + cz), out = x > 0 ? x - e.left : e.right - x;
      if (h.bare || h.shell || h.grounded) continue;
      if (out <= 4) { // 真下に空きが無ければ、駅舎の外側に付ける
        const near = x - Math.sign(x) * 0.6, far = x + Math.sign(x) * 3.6;
        if (h.doors?.includes(Math.sign(x))) stairBlock(ground, hang, station.name, { x0: Math.min(near, far), x1: Math.max(near, far), z: cz, len: Math.min(len - 1, 12), height: y0 + level + 3 - GROUND, wall: h.wall, open: true });
        continue;
      }
      const m = x > 0 ? (x + e.left) / 2 + 0.5 : (x + e.right) / 2 - 0.5, w = (out - 1.4) / 2;
      stairBlock(ground, hang, station.name, { x0: m - w, x1: m + w, z: cz, len: Math.min(len - 1, 12), height: y0 + level - GROUND, wall: h.wall, open: h.doors?.includes(Math.sign(x)) });
    }
    if (h.name) for (const [x, out] of [[d0, -1], [d1, 1]]) nameplate(hang, station.name, x, level + (y0 + 3.4 + y1) / 2, cz, out);
    if (h.porch) portal(ground, hang, { x: d1, z: h.porch[0], out: 1, y: level + y0 - 0.1, w: h.porch[1], h: 3, deep: porch.deep, depth: 1.4 });
    if (h.grounded) frontage(ground, hang, station.name, { x: d1 + 0.4, inner: lines.bounds(middle + cz).left + 0.8, z0: a, z1: c, top: y1 + level + 0.4, wall: h.wall });
  }
  // 跨線橋・自由通路
  for (const h of station.bridges ?? []) {
    if (h.elsewhere) continue;
    const [a, c] = h.s, y = 6.4;
    // 近くまで上がってくる階段。橋の側面のどちらかに、踊り場でつなぐ
    const joined = heads.map((s) => ({ ...s, face: s.dir > 0 ? a : c })).filter((s) => { const l = (s.face - s.z) * s.dir; return l >= 0 && l < 5; });
    const d0 = Math.min(h.d[0], ...joined.map((s) => s.x - s.half - 0.1)), d1 = Math.max(h.d[1], ...joined.map((s) => s.x + s.half + 0.1));
    const cx = (d0 + d1) / 2, cz = (a + c) / 2, w = d1 - d0, len = c - a, e = lines.bounds(middle + cz);
    /** 橋の壁。下は板、上は窓。along は壁が伸びる向き、from〜to はその範囲、at はもう一方の位置。 */
    const wall = (along, at, from, to) => {
      if (to - from < 0.05) return;
      const put = (low, height, thick, tint, kind) => (along === "x" ? b.box((from + to) / 2, low, at, to - from, height, thick, tint, kind) : b.box(at, low, (from + to) / 2, thick, height, to - from, tint, kind));
      put(y + 0.35, 1.05, 0.1, h.wall);
      if (h.open) return;
      put(y + 1.4, 0.95, 0.04, "#ffffff", "pane");
      for (let k = 0, n = Math.max(1, Math.round((to - from) / 2.4)); k <= n; k++) {
        const m = from + 0.05 + ((to - from - 0.1) * k) / n;
        b.box(along === "x" ? m : at, y + 1.4, along === "x" ? at : m, 0.1, 0.95, 0.1, h.wall);
      }
      put(y + 2.35, 0.35, 0.1, h.wall);
    };
    b.box(cx, y, cz, w, 0.35, len, "#7c8381");
    for (const [face, z] of [[a, a + 0.06], [c, c - 0.06]]) {
      let from = d0;
      for (const s of joined.filter((s) => s.face === face).sort((p, q) => p.x - q.x)) { wall("x", z, from, s.x - s.half); from = s.x + s.half; }
      wall("x", z, from, d1);
    }
    if (!h.open) {
      b.box(cx, y + 2.7, cz, w + 0.4, 0.14, len + 0.5, "#8d9594");
      for (const x of [d0 + 0.06, d1 - 0.06]) wall("z", x, a + 0.1, c - 0.1); // 橋の両端
    }
    for (const s of joined) {
      const [from, to] = s.dir > 0 ? [s.z, s.face] : [s.face, s.z], m = (from + to) / 2;
      b.box(s.x, y, m, s.half * 2 + 0.2, 0.35, to - from + 0.1, "#7c8381");
      if (!h.open) b.box(s.x, y + 2.7, m, s.half * 2 + 0.6, 0.14, to - from + 0.4, "#8d9594");
      for (const side of [-1, 1]) wall("z", s.x + side * (s.half + 0.05), from, to);
    }
    for (const x of [d0 + 0.5, d1 - 0.5]) ground.box(x, GROUND, cz, 0.5, y + level - GROUND, Math.min(len, 1.2), "#8d9594");
    // ホームの外まで出る通路には、地上への階段を付ける
    for (const [x, out] of [[d1, d1 - e.left], [d0, e.right - d0]]) if (out > 4) {
      const s = Math.sign(x);
      for (let i = 0; i < 20; i++) ground.box(x - s * 1.2, GROUND + (i * (y + level - GROUND)) / 20, c + 11 - i * 0.55, 2.2, 0.35, 0.6, "#a5a8a5");
    }
  }
  // 歩行者デッキ
  for (const h of station.decks ?? []) {
    const [a, c] = h.s, [d0, d1] = h.d, cx = (d0 + d1) / 2, cz = (a + c) / 2, w = d1 - d0, len = c - a;
    ground.box(cx, h.y - 0.5, cz, w, 0.6, len, "#b9bcb8");
    for (const x of [d0 + 0.1, d1 - 0.1]) for (const [from, to] of h.gate && x < cx ? [[a, h.gate[0]], [h.gate[1], c]] : [[a, c]]) ground.ribbon(h.y + 0.1, 1.1, from, to, () => x + 0.05, () => x - 0.05, "#c9d0cf");
    for (let z = a + 3; z < c; z += 12) {
      for (const x of [d0 + 1, d1 - 1]) {
        ground.box(x, GROUND, z, 0.6, h.y - 0.5 - GROUND, 0.6, "#a7aba8");
        if (h.roof) ground.box(x, h.y, z, 0.16, 3, 0.16, "#8b9495");
      }
    }
    if (h.roof) ground.box(cx, h.y + 3, cz, w * 0.8, 0.14, len, "#dfe5e4");
  }
  // 地上の駅舎
  for (const h of station.houses ?? []) {
    if (h.elsewhere) continue; // 駅ごとのファイルで作る
    groundHouse(ground, hang, station.name, { ...h, jr });
  }
  // 高架下の改札口
  if (station.under) {
    const [z0, z1] = station.under.s, e = lines.bounds(middle + (z0 + z1) / 2);
    underpass(ground, hang, station.name, { left: e.left - 0.6, right: e.right + 0.6, z0, z1, low: level - 1.72, ...station.under });
  }

  if (station.logos) {
    const logo = glowing(picture(1024, 498, (g) => fujitsu(g, 1024, 498), false), 0.9);
    logo.transparent = true;
    logo.alphaTest = 0.3;
    for (const [x, y, z, width, ...facing] of station.logos) hang(logo, width, width * 0.4865, x, y, z, facing);
  }

  const lifts = (group.userData.lifts = []), raise = (list = []) => { for (const [x, y, z] of list) { const p = route.at(middle + z), a = route.angle(middle + z); lifts.push({ x: p.x + Math.cos(a) * x, y: p.g + y, z: p.z - Math.sin(a) * x }); } }; // 改札の奥のエレベーターの前
  raise(ground.lifts);
  const crowd = (group.userData.crowd = []); // 改札の中や通路に立つ人
  const all = b.bend(route, middle, origin, true).take(ground.bend(route, middle, origin, false)).build();
  group.add(...all.children);
  for (const mesh of signs) group.add(mesh);
  group.position.set(origin.x, 0, origin.z);
  group.userData.materials = materials;
  const around = look ? AROUND[station.around] : AROUND[station.name];
  if (around) group.userData.later = surroundings();
  return group;

  /** 駅の周り。呼ばれるたびに一区切りずつ作って足す。 */
  function* surroundings() {
    const part = new Builder();
    part.steel = !jr;
    signs.length = 0;
    const onRoad = (x, z) => {
      const p = route.at(middle + z), angle = route.angle(middle + z);
      return land.hasRoad(p.x + Math.cos(angle) * x, p.z - Math.sin(angle) * x);
    };
    const places = { center: (i, z) => { const p = station.platforms[i]; return (lines.edge(p.left, middle + z) + lines.edge(p.right, middle + z)) / 2; }, deck: (z) => { const p = route.at(middle + z); return p.h - p.g + TOP; } }; // ホームの中心の横位置と、床の高さ
    for (const work = around(part, hang, plate, onRoad, (z) => lines.bounds(middle + z), places); ;) {
      const { done } = work.next();
      part.charts?.add(part.parts);
      const built = part.bend(route, middle, origin, false).build();
      if (part.deep) (group.userData.deep ??= []).push(...built.children, ...signs); // 地下の物は、近くを歩くときだけ描く
      const made = [...built.children, ...signs.splice(0)];
      if (made.length) group.add(...made);
      part.parts = {};
      raise(part.lifts);
      part.lifts = [];
      for (const [x, y, z, yaw] of part.crowd?.splice(0) ?? []) { const p = route.at(middle + z), a = route.angle(middle + z); crowd.push({ x: p.x + Math.cos(a) * x, y: p.g + y, z: p.z - Math.sin(a) * x, yaw: yaw + a }); }
      if (done) return;
      yield;
    }
  }
}
