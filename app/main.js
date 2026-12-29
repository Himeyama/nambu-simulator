import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { SIGHT, SUN, setupLight, tuneTrain } from "./light.js?v=75";
import { markCars, TownLight } from "./bake.js?v=75";
import { Buffers } from "./buffers.js?v=75";
import { Cars } from "./cars.js?v=75";
import { Catenary } from "./catenary.js?v=75";
import { beside, Clearance } from "./clear.js?v=75";
import { Crossings } from "./crossings.js?v=75";
import { Ramps } from "./ramps.js?v=75";
import { clockText, Desk, START } from "./desk.js?v=75";
import { Forest } from "./forest.js?v=75";
import { Ground } from "./ground.js?v=75";
import { Grass } from "./grass.js?v=75";
import { Lines } from "./lines.js?v=75";
import { doorways, Gates } from "./gates.js?v=75";
import { build, fail, finish, gradually, reopen, stage } from "./loading.js?v=75";
import { Mascon } from "./mascon.js?v=75";
import { Lots } from "./lots.js?v=75";
import { Overpasses } from "./overpasses.js?v=75";
import { People } from "./people.js?v=75";
import { surfaces } from "./photos.js?v=75";
import { Post } from "./post.js?v=75";
import { loadFleet } from "./fleet.js?v=75";
import { Props } from "./props.js?v=75";
import { dig, under as beneath } from "./underground.js?v=75";
import { Rails } from "./rails.js?v=75";
import { RoadSigns } from "./roadsigns.js?v=75";
import { Roam } from "./roam.js?v=75";
import { loadRoute } from "./route.js?v=75";
import { Shops } from "./shops.js?v=75";
import { Halts, READINGS as MORE, Ride } from "./rides.js?v=75";
import { dispose, MATERIALS, Town } from "./scenery.js?v=75";
import { Signals } from "./signals.js?v=75";
import { Signs } from "./signs.js?v=75";
import { CHANNELS, hasMelody, Sound } from "./sound.js?v=75";
import { Site } from "./site.js?v=75";
import { buildStation } from "./stations.js?v=75";
import { lampMaterials, TOKAIDO } from "./kawasaki.js?v=75";
import { GREEN, JR, N700S } from "./stock.js?v=75";
import { consist, destination, endLamps, shadow, Traffic } from "./trains.js?v=75";
import { Utility } from "./utility.js?v=75";
import { Cabin, FLOOR } from "./cabin.js?v=75";
import { DoorHeads } from "./doorheads.js?v=75";
import { Gallery } from "./gallery.js?v=75";
import { Minimap } from "./minimap.js?v=75";
import { Turnstiles } from "./passage.js?v=75";
import { Escalators } from "./escalators.js?v=75";
import { Walker } from "./walker.js?v=75";

import { Water } from "./water.js?v=75";
import { City } from "./city.js?v=75";
import { Streets } from "./streets.js?v=75";
import { Fences } from "./fences.js?v=75";
import { Yards } from "./yards.js?v=75";

const $ = (selector) => document.querySelector(selector);
const FRONT_Z = 60; // 編成の先頭の位置（編成の中心が原点）
const TOP_SPEED = { on: 110, off: 120 }; // 出せる速さの上限 (km/h)。ATS を切ると、E233系の設計最高速度まで出せる
// 速さだけを変える遊びのモード。top は最高速度 (km/h)、pull は加速、brake はブレーキの強さ、knee はここから加速が鈍る速さ、drag は走行抵抗の割合
const MODES = {
  shinkansen: { label: "新幹線モード", top: 300, pull: 4.5, brake: 1.2, knee: 240, drag: 0.4 }, // のぞみの最高速度
  linear: { label: "リニアモード", top: 500, pull: 9, brake: 2.2, knee: 420, drag: 0.25 }, // 中央新幹線の計画の最高速度
};
const PLAIN = { pull: 2.6, brake: 1, knee: 42, drag: 1 };
let mode = null; // 選んでいるモード

// 登戸発・川崎行き。middle はホーム中央、at は先頭の停止位置の距離程 (m)
const READINGS = { 登戸: "のぼりと", 宿河原: "しゅくがわら", 久地: "くじ", 津田山: "つだやま", 武蔵溝ノ口: "むさしみぞのくち", 武蔵新城: "むさししんじょう", 武蔵中原: "むさしなかはら", 武蔵小杉: "むさしこすぎ", 向河原: "むかいがわら", 平間: "ひらま", 鹿島田: "かしまだ", 矢向: "やこう", 尻手: "しって", 川崎: "かわさき", ...MORE };
// 車両は、沿線の準備と並行して受け取る
const model = new GLTFLoader().loadAsync("e233-nambu-6cars.glb?v=2").catch((error) => { console.error(error); });
const cars = loadFleet();
cars.catch(() => {}); // 失敗は、使う所で受け取る
await stage(0.04, "沿線のデータを受け取っています");
const { route, buildings, roads, props, lines: layout, traffic: streets, water: rivers, terrain, overpasses: bridges, roofs, places, shops: chains } = await loadRoute().catch((error) => {
  fail("沿線のデータを読み込めませんでした。通信を確かめて、開き直してください");
  throw error;
});
const fleet = await cars.catch((error) => {
  fail("車のデータを読み込めませんでした。通信を確かめて、開き直してください");
  throw error;
});
const lines = new Lines(layout, route.stations.map(([name, middle]) => ({ name, middle, at: middle + 60 })));
// 運転できる路線。route と lines は南武線のもので、街を並べる基準にも使う。ほかの路線は rides.js
const nambu = { id: "nambu", name: "南武線", cars: 6, limit: 95, route, lines, edges: { 1: route.end - 0.9, [-1]: 20 }, ends: true, stock: JR }; // ends は、端の駅が終点か
const rides = ["keihin", "yokosuka", "odakyu", "keikyu"].map((id) => new Ride(id, layout, terrain));
let line = nambu; // いま運転している路線
/** 編成の長さの半分 (m)。 */
const half = () => (line.cars * line.stock.long) / 2;
/** 終点か、行先表示器の駅の名前。 */
const bound = () => line.bound?.[way] ?? stations.at(-1).name;
/** way の向き（1 = 川崎方面、-1 = 登戸方面）に走るときの、進む順の駅。middle と at は、進む向きに増える位置 way * 距離程。side はドアの開く側で、川崎を向いて左が 1。 */
const course = (way) => (way > 0 ? line.lines.stations : [...line.lines.stations].reverse()).map((station) => {
  const middle = way * (station.middle + (way < 0 ? station.down : 0)), side = way > 0 ? (station.open === "left" ? 1 : -1) : station.platforms.some((p) => p.left[0] === "down") ? -1 : 1;
  return { name: station.name, station, middle, at: middle + half(), side, open: side === way ? "left" : "right" };
});
let way = 1; // 自分の電車の向き
let stations = course(way);
const clear = new Clearance(route, lines, [...layout.tracks, layout.tail]); // 線路の上に物を置かないための判定

// ---------- 画面 ----------
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.2, SIGHT); // これより遠くは、かすみに溶け込んで見えない
const townLight = new TownLight(renderer, terrain); // 街の焼いた明るさ
const light = setupLight(renderer, scene, camera, townLight.uniforms);
const post = new Post(renderer, scene, camera), sunward = new THREE.Vector3(), UPWARD = new THREE.Vector3(0, 1, 0);
post.sun = () => sunward.copy(SUN).applyAxisAngle(UPWARD, world.rotation.y); // 描く向きに合わせた、日の向き

// 編成の先頭を画面の決まった位置に置き、街のほうを動かす
const world = new THREE.Group();
scene.add(world);
const water = new Water(rivers);
const land = await build(0.1, 0.17, "地面と道路を並べています", roads.roads.length, new Ground(world, roads, water, clear, terrain, [nambu, ...rides].flatMap((r) => r.lines.stations.map(({ middle }) => r.route.at(middle)))));
const lots = await stage(0.17, "地面と道路を並べています", () => new Lots(world, terrain, route, lines.stations)); // 取り壊しの跡地と運動場
const overpasses = await stage(0.18, "地面と道路を並べています", () => new Overpasses(world, bridges, { route, lines, terrain, water, clear, land })); // 線路をまたぐ高架の道路
/** (x, z) の地面から low〜high (m) の高さの物が、radius 以内を通る車両に当たるか。 */
const strikes = (x, z, low, high, radius) => { const y = terrain.at(x, z); return clear.hit(x, z, y + low, y + high, radius); };
const dry = ([x, z]) => !water.at(x / 10, z / 10) && !strikes(x / 10, z / 10, -0.6, 3, 2.4) && !overpasses.over(x / 10, z / 10, 2) && !lots.has(x / 10, z / 10); // 川と線路の上には木や車を置かない
const greens = await stage(0.2, "草木を並べています", () => new Props(world, { trees: props.trees.filter(dry), cars: props.cars.filter(dry) }, terrain, fleet));
const grass = await stage(0.2, "草木を並べています", () => new Grass(world, terrain, (x, z) => !land.onRoad(x, z, 0.5) && !water.at(x, z) && !(terrain.town(x, z) & 4) && !strikes(x, z, -0.6, 1, 3.4) && !overpasses.over(x, z) && !lots.has(x, z)));
const forest = await stage(0.2, "草木を並べています", () => new Forest(world, { terrain, route, buildings, cars: props.cars }, greens, (x, z) => !land.onRoad(x, z, 2) && !water.at(x, z) && !strikes(x, z, -0.6, 12, 5) && !overpasses.over(x, z, 3) && !lots.has(x, z))); // 山を埋める木
const parked = new Set(props.cars.map(([x, z]) => `${Math.round(x / 30)},${Math.round(z / 30)}`)); // 止めてある車のある 3 m のマス目
const yards = await stage(0.22, "草木を並べています", () => new Yards(world, { route, buildings, lines, terrain }, (x, z) => land.onRoad(x, z, 0.4) || water.at(x, z) || strikes(x, z, -0.6, 2, 3.4) || overpasses.over(x, z, 1.5) || lots.has(x, z) || parked.has(`${Math.round(x / 3)},${Math.round(z / 3)}`))); // 建物の敷地と塀
const kawasaki = lines.stations.find((t) => t.name === "川崎"), noborito = lines.stations.find((t) => t.name === "登戸");
const terminal = rides.find((r) => r.id === "keikyu"), odakyu = rides.find((r) => r.id === "odakyu"); // 京急川崎から出る路線と、登戸の中央口がある路線
/** 川崎駅の中心からの距離。駅から離れた所では null。 */
const kawasakiAt = (x, z) => { const s = route.nearest(x, z), q = route.at(s), a = route.angle(s); return Math.hypot(x - q.x, z - q.z) < 60 ? s + (x - q.x) * Math.sin(a) + (z - q.z) * Math.cos(a) - kawasaki.middle : null; };
/** 柱を立てる点 (x, z) が、駅の階段の中なら、線路に沿って階段の外へずらす。川崎駅の駅舎と乗換通路の下には立てず、null を返す。 */
const offStairs = (x, z) => {
  { const { route, lines } = terminal, t = lines.stations[0], s = route.nearest(x, z), q = route.at(s), a = route.angle(s), d = (x - q.x) * Math.cos(a) - (z - q.z) * Math.sin(a), k = s - t.middle;
    if (k > -27 && k < 118 && d > -20 && (d < 9.6 || (d < 30 && k > 22 && k < 82)) && Math.hypot(x - q.x, z - q.z) < 31) return null; } // 京急川崎の駅の中と中央口の前、大師線のホーム
  { const { route, lines } = odakyu, t = lines.stations[0], s = route.nearest(x, z), q = route.at(s), a = route.angle(s), d = (x - q.x) * Math.cos(a) - (z - q.z) * Math.sin(a), k = s - t.middle;
    if (k > 10 && k < 81 && d > -30 && d < 6) return null; } // 登戸の小田急の中央口。柱は noborito-inside.js で立てる
  const k = kawasakiAt(x, z);
  if (k !== null && ((k > -67 && k < 88) || (k > -134 && k < -126))) return null;
  for (const { route, lines } of [nambu, ...rides]) {
    const about = route.nearest(x, z), q = route.at(about), a = route.angle(about), dx = x - q.x, dz = z - q.z;
    if (Math.hypot(dx, dz) > 40) continue;
    const s = about + dx * Math.sin(a) + dz * Math.cos(a), d = dx * Math.cos(a) - dz * Math.sin(a), hit = lines.onStairs(s, d);
    if (!hit) continue;
    const p = beside(route, s - hit[0] < hit[1] - s ? hit[0] - 0.6 : hit[1] + 0.6, d);
    return [p.x, p.z];
  }
  return [x, z];
};
const crossings = await stage(0.23, "踏切と標識を並べています", () => new Crossings(world, route, lines, roads.roads, clear));
const gates = await stage(0.24, "踏切と標識を並べています", () => new Gates(world, route, lines)); // ホームドア
const buffers = new Buffers(world, route, layout);
const signs = await stage(0.24, "踏切と標識を並べています", () => new Signs(world, route, lines, clear, nambu.limit));
const signals = (nambu.signals = new Signals(world, route, lines));
{ // 川崎駅の東海道線のホームは、階段が突き抜ける所の屋根を開ける
  const t = kawasaki, hall = layout.platforms.find(([, x, z]) => Math.hypot(x - route.at(t.middle).x, z - route.at(t.middle).z) < 220);
  if (hall) hall[0] -= 1.1; // この1つだけ、線路の高さではなくホームの上面の高さが入っている
  if (hall) hall.open = (x, z) => { const k = kawasakiAt(x, z); return k === null ? 0 : TOKAIDO.some(([z0, z1]) => k > z0 - 1 && k < z1 + 1) ? 1 : k > -66 && k < 87 ? 2 : 0; };
}
const daishi = terminal.route.at(2244 + 40); // 大師線のホームは keikyu-kawasaki.js で作る
const rails = await build(0.25, 0.47, "並走する線路を並べています", 5400, new Rails(world, { ...layout, platforms: layout.platforms.filter(([, x, z]) => Math.hypot(x - daishi.x, z - daishi.z) > 60), tracks: [...layout.tracks, layout.tail] }, clear, water, terrain, (x, z) => land.hasRoad(x, z), offStairs)); // 並行・交差するほかの路線
const others = await stage(0.47, "並走する線路を並べています", () => new Traffic(world, route, lines)); // 南武線のほかの列車
for (const ride of rides) ride.build(world, clear, rails, roads.roads);
const ramps = new Ramps(world, [{ route, lines, list: crossings.list }, ...rides.map((r) => ({ route: r.route, lines: r.lines, list: r.crossings.list }))], terrain); // 道から踏切へ上がる坂
const streetcars = await stage(0.48, "車と人を並べています", () => new Cars(world, streets, crossings, fleet, (x, z) => strikes(x, z, -0.6, 1.5, 1.2), terrain, overpasses, ramps));
others.reset(0, way, stations);
lampMaterials();
townLight.room(route.at(kawasaki.middle), route.angle(kawasaki.middle));
townLight.room2(terminal.route.at(terminal.lines.stations[0].middle), terminal.route.angle(terminal.lines.stations[0].middle));
townLight.room3(route.at(noborito.middle), route.angle(noborito.middle));
townLight.room4(odakyu.route.at(odakyu.lines.stations[0].middle), odakyu.route.angle(odakyu.lines.stations[0].middle));
dig(route.at(kawasaki.middle), route.angle(kawasaki.middle), ([x, z]) => { const p = route.at(kawasaki.middle + z), a = route.angle(kawasaki.middle + z); return { x: p.x + Math.cos(a) * x, z: p.z - Math.sin(a) * x }; });
light.adopt(...rides.flatMap((ride) => ride.materials), ...Object.values(MATERIALS), ...land.materials, ...greens.materials, ...grass.materials, ...signs.materials, ...crossings.materials, ...gates.materials, ...signals.materials, ...rails.materials, ...streetcars.materials, ...buffers.materials, ...lots.materials, ...overpasses.materials, ...yards.materials);
land.chains = chains; // 店の構えが付く建物と、社殿に置き換える建物
const town = await stage(0.52, "車と人を並べています", () => new Town(world, route, buildings, lines, land, buildStation, clear, water, crossings, terrain, roofs, overpasses));
const halts = new Halts(world, rides, town, buildStation, dispose); // 南武線でない路線の駅
const site = await stage(0.52, "車と人を並べています", () => new Site({ route, lines, buildings, roads: roads.roads, zebras: roads.zebras, props, streets, layout, clear, water, overpasses, lots, crossings, terrain, streetcars, land })); // 人や電柱を立ててよい所
const fences = await stage(0.53, "車と人を並べています", () => new Fences(world, { route, lines, tracks: [...layout.tracks, layout.tail], platforms: layout.platforms, clear, terrain, land, water, site, ramps, halts })); // 地上の線路の柵
const roadsigns = await stage(0.53, "車と人を並べています", () => new RoadSigns(world, site)); // 道路標識。電柱より先に場所を取る
const people = await stage(0.54, "車と人を並べています", () => new People(world, site));
const catenary = await stage(0.55, "車と人を並べています", () => new Catenary(world, town, rails)); // 架線と、それを吊る金具
const utility = await stage(0.55, "車と人を並べています", () => new Utility(world, site)); // 電柱と電線
const blocks = (corners) => corners.some(([x, z], i) => { // 建物の輪郭が、駅か線路にかかるか
  const q = corners[(i + 1) % corners.length], n = Math.ceil(Math.hypot(q[0] - x, q[1] - z) / 4), y = terrain.at(x, z);
  return halts.covers(x, z) || Array.from({ length: n }, (_, k) => [x + ((q[0] - x) * k) / n, z + ((q[1] - z) * k) / n]).some(([a, c]) => clear.hit(a, c, y, y + 20, 1.6));
});
const city = new City(world, terrain, water.looks, (x, z, corners) => lots.has(x, z) || chains.gone.has(x, z) || (overpasses.over(x, z, 30) && corners().some(([a, c]) => overpasses.over(a, c))) || (rides.some((ride) => ride.passes(x, z)) && blocks(corners()))); // 沿線の外側の街と海
const suburbs = new Streets(world, terrain, land, water.looks.bank, (x, z) => city.wet(x, z)); // 沿線の外側の道路
const shops = new Shops(world, terrain, chains); // コンビニ・飲食店・郵便局・ポスト・神社
light.adopt(...shops.materials, ...suburbs.materials, ...people.materials, ...utility.materials, ...catenary.materials, ...roadsigns.materials, town.skyline.material, city.material, water.looks.sea);

let position = stations[0].at; // 先頭の位置 (m)。進む向きに増え、距離程は way * position
const UP = new THREE.Vector3(0, 1, 0);
/** 位置 p の、自分の線路の上の点。 */
function spot(p) {
  const q = line.route.at(way * p);
  if (way > 0) return q;
  const a = line.route.angle(-p), d = line.lines.downAt(-p);
  return { ...q, x: q.x + Math.cos(a) * d, z: q.z - Math.sin(a) * d, h: q.h + line.lines.riseAt(-p) };
}
/** 位置 p での進む向き。 */
function heading(p) {
  if (way > 0) return line.route.angle(p);
  const a = spot(p - line.route.step), b = spot(p + line.route.step);
  return Math.atan2(b.x - a.x, b.z - a.z);
}
/** 位置 p の点を、画面の座標で返す。 */
function onScreen(p) {
  const { x, z, h } = spot(p);
  return new THREE.Vector3(x, h, z).applyAxisAngle(UP, world.rotation.y).add(world.position);
}
function placeWorld() {
  const { x, z, h } = spot(position);
  world.rotation.y = -heading(position);
  world.position.set(-x, -h, -z).applyAxisAngle(UP, world.rotation.y);
  world.position.z += FRONT_Z;
}

/** 各車両を、2つの台車の位置に合わせて線路に沿わせる。 */
// 編成は line.train = { root, cars, doors（各車両のドアを開け閉めする関数）, turn（灯と行先を、進む向きに合わせる関数） }
const tilt = new THREE.Euler(0, 0, 0, "YXZ");
function placeCars() {
  const { long, bogie } = line.stock;
  line.train.cars.forEach(({ node, base }, i) => {
    const middle = position - (0.5 + (way > 0 ? i : line.cars - 1 - i)) * long; // 反対の向きへは、うしろの車両が先頭になる
    const front = onScreen(middle + bogie * way), rear = onScreen(middle - bogie * way);
    node.position.addVectors(front, rear).multiplyScalar(0.5);
    front.sub(rear);
    tilt.set(-Math.asin(front.y / front.length()), Math.atan2(front.x, front.z), 0);
    node.quaternion.setFromEuler(tilt).multiply(base);
  });
}

let message = 0;
function say(text, seconds = 6) {
  $("#message").textContent = text;
  message = seconds;
}

// ---------- 視点 ----------
const controls = new OrbitControls(camera, renderer.domElement);
controls.maxPolarAngle = Math.PI / 2 - 0.02;
controls.autoRotateSpeed = 0.8;
const under = new THREE.Vector3();
const roam = new Roam(controls, camera, (p) => { // カメラの真下の地面
  under.copy(p).sub(world.position).applyAxisAngle(UP, -world.rotation.y);
  return terrain.at(under.x, under.z) - 0.6 + world.position.y;
});

const views = {
  cab: { position: [0.7, 2.75, 60.3], target: [0.35, 2.2, 160], fov: 52 },
  ahead: { position: [-4.7, 2.9, 76], target: [0.6, 2.1, 53], fov: 38 },
  front: { position: [0, 2.3, 76], target: [0, 2.2, 60], fov: 32 },
  behind: { position: [-5, 8, -92], target: [-0.5, 2, 0], fov: 38 },
  sky: { position: [44, 98, -24], target: [0, 0, 34], fov: 38 },
};
let view = "cab";

function setView(name) {
  endWalk();
  view = name;
  const { position, target, fov } = views[name];
  const cab = name === "cab";
  document.body.classList.toggle("cab", cab);
  controls.enabled = !cab;
  if (cab) setSpin(false);
  camera.fov = fov;
  camera.position.set(...position);
  controls.target.set(...target);
  roam.reset();
  post.snap();
  camera.lookAt(controls.target);
  if (line.train) line.train.root.visible = !cab;
  for (const b of document.querySelectorAll("[data-view]")) b.setAttribute("aria-pressed", b.dataset.view === name);
  resize();
}
// 重いときに順に下げる画質。解像度は、文字や線路がギザギザに見えない細かさより下げない
const FULL = () => Math.min(devicePixelRatio, 1.5);
const LEAST = () => Math.min(devicePixelRatio, 1.25) * 0.9;
const GRADES = [
  { shading: true, ratio: FULL },
  { shading: false, ratio: FULL },
  { shading: false, ratio: LEAST },
];
let grade = 0;
function setGrade(value) {
  grade = value;
  post.shading = GRADES[grade].shading;
  resize();
}
function resize() {
  const width = innerWidth, height = innerHeight, desk = $("#desk").offsetHeight;
  // 計器に隠れる所は描かない。運転台では、窓枠（index.html の #frame）に隠れる上と左右も描かない
  const cab = view === "cab", bottom = height - desk + 1;
  const top = cab ? Math.floor(height * 0.06) : 0, left = cab ? Math.floor(width * (0.055 - 0.025 * Math.max(0, bottom / height - 0.09) / 0.91)) : 0;
  const w = width - left * 2, h = Math.max(1, bottom - top);
  camera.aspect = width / height;
  // 計器に隠れる分だけ、景色の中心を上へずらす
  camera.setViewOffset(width, height, left, top + desk / 2, w, h);
  renderer.setPixelRatio(GRADES[grade].ratio());
  renderer.setSize(w, h);
  Object.assign(renderer.domElement.style, { left: `${left}px`, top: `${top}px` });
  post.setSize();
  light.resize();
}
function setSpin(on) {
  controls.autoRotate = on;
  $("#spin").setAttribute("aria-pressed", on);
}
addEventListener("resize", resize);
new ResizeObserver(resize).observe($("#desk")); // 計器の高さが変わると、見える範囲も変わる
let gone = false; // 列車から離れて、景色だけを見ているか
/** 列車から離れたら運転台を隠し、近くへ戻ったら出す。境目でちらつかないように、隠す距離と出す距離を変える。 */
function hideDesk() {
  let far = 0;
  if (view !== "cab" && view !== "walk") {
    eye.copy(camera.position).sub(world.position).applyAxisAngle(UP, -world.rotation.y);
    const { long } = line.stock;
    far = Infinity;
    for (let i = 0; i < line.cars; i++) { const p = spot(position - (i + 0.5) * long); far = Math.min(far, Math.hypot(p.x - eye.x, p.h - eye.y, p.z - eye.z)); }
  }
  const now = far > (gone ? 170 : 220);
  if (now === gone) return;
  document.body.classList.toggle("gone", (gone = now));
  resize();
}
/** 運転台から見える向きと広さ。ほかの視点では、あらゆる向きが見えるので null。 */
function sight() {
  if (view !== "cab") return null;
  const { x, z } = spot(position), a = heading(position);
  return { x, z, ux: Math.sin(a), uz: Math.cos(a), spread: Math.tan((camera.fov * Math.PI) / 360) * camera.aspect };
}
/**
 * 景色を描く中心。運転台では電車の前方。ほかの視点では、カメラと見ている点の中間に合わせ、マウスで電車から離れても周りを描く。
 * s はいちばん近い線路の距離程、here・ahead は地図の上の点。free は、前後のどちらも見える視点か。
 */
const eye = new THREE.Vector3(), lens = new THREE.Vector3();
/** (x, z) にいちばん近い、南武線の距離程。川崎の先では、離れた分だけ先の値にして、見えない南武線の街を作らない。 */
function along({ x, z }) {
  const s = route.nearest(x, z);
  if (s < route.end - 1) return s;
  const p = route.at(s), far = Math.hypot(p.x - x, p.z - z);
  return s + Math.max(0, far - 200);
}
function focus() {
  if (walker.ride || view === "cab") {
    const here = spot(position - 40), own = line === nambu;
    return { s: own ? way * position : along(here), here, ahead: (d) => spot(position + d), free: Boolean(walker.ride) || !own };
  }
  if (view === "walk") {
    const here = { x: walker.at.x, z: walker.at.z };
    return { s: along(here), here, ahead: () => here, free: true };
  }
  eye.addVectors(camera.position, controls.target).multiplyScalar(0.5).sub(world.position).applyAxisAngle(UP, -world.rotation.y);
  const here = { x: eye.x, z: eye.z };
  return { s: along(here), here, ahead: () => here, free: true };
}
const FARTHEST = 12000; // 空高くから見える距離 (m)。もっと高く上がると、高さに合わせて延びる
/** 見える距離。高く上がるほど遠くまで見える。 */
const sightNow = () => (view === "cab" || view === "walk" ? SIGHT : THREE.MathUtils.clamp(SIGHT + (roam.height - 40) * 26, SIGHT, Math.max(FARTHEST, roam.height * 3.4)));
let shown = null; // 前のフレームで描いた中心
/** 中心 at の周りの地面と街をそろえる。視点を切り替えて遠くへ飛んだときは、近くをまとめて作る。 */
function showAround({ s, here, ahead, free }, reach) {
  const jumped = shown && Math.hypot(shown.x - here.x, shown.z - here.z) > 300;
  shown = here;
  town.update(s, jumped ? 10 : 1, free ? SIGHT : undefined, reach, way);
  halts.update(here);
  land.update(here, jumped ? 999 : undefined, reach);
  overpasses.update(here, reach);
  yards.update(s, free, way);
  grass.update(ahead(40), jumped ? 999 : undefined);
  greens.update(ahead(150), SIGHT, here);
  forest.update(ahead(150), jumped ? 12 : undefined);
  people.update(here, town.platforms);
  utility.update(ahead(100));
  catenary.update(ahead(60));
  roadsigns.update(ahead(80));
  signs.update(s);
  buffers.update(s);
  const eye = view === "cab" || view === "walk" ? here : lens.copy(camera.position).sub(world.position).applyAxisAngle(UP, -world.rotation.y);
  city.update(eye, here, reach, view !== "cab");
  suburbs.update(eye, reach);
}
for (const b of document.querySelectorAll("[data-view]")) b.onclick = () => setView(b.dataset.view);
$("#spin").onclick = () => {
  const on = !controls.autoRotate;
  if (on && view === "cab") setView("sky");
  setSpin(on);
};

/** 受け取った車両のモデルの材質を整える。 */
function tune(train, stock = JR) {
  markCars(train, stock);
  train.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = false; // 影は、見えない箱に任せる
    o.receiveShadow = true;
    tuneTrain(o.material, scene);
    light.adopt(o.material);
    for (const map of [o.material.map, o.material.emissiveMap]) if (map) map.anisotropy = renderer.capabilities.getMaxAnisotropy();
  });
}
/** 受け取った車両を、自分の電車とほかの列車に使う。 */
async function dressTrains(gltf) {
  const train = gltf.scene;
  tune(train);
  await stage(0.56, "車両を組み立てています");
  others.dress(train);
  light.adopt(...(others.depot?.materials ?? []));
  await stage(0.57, "車両を組み立てています");
  const dressed = rails.dress(train, route); // 並走する E233系
  light.adopt(...dressed);
  for (const ride of rides) {
    const dyed = new Map(), dye = (material) => { // 帯の色だけを替える
      const band = ["band_yellow", "band_orange", "band_brown"].indexOf(material.name);
      if (band < 0) return material;
      if (!dyed.has(material)) {
        const own = material.clone();
        tuneTrain(own, scene);
        own.color.set(ride.bands[band]);
        light.adopt(own);
        dyed.set(material, own);
      }
      return dyed.get(material);
    };
    const root = consist(train, ride.cars, dye), { up } = others.boards;
    if (ride.model) ride.spare = () => equip(ride, root, up);
    else equip(ride, root, up);
  }
  makeTrain(nambu, train, { 1: others.boards.up, [-1]: others.boards.local });
  cabin.cars = line.train.cars;
  train.visible = view !== "cab";
}
/** 路線 ride の編成 root に、行先表示を付ける。original は、モデルに付いている行先表示器の材質。 */
function equip(ride, root, original) {
  makeTrain(ride, root, { 1: destination(original, ride.kind, ride.bound[1]), [-1]: destination(original, ride.kind, ride.bound[-1]) });
}
/** 南武線と形の違う車両（E235系・小田急 4000形・京急 1000形）を読む。起動を待たせないように、走り出してから呼ぶ。読めなければ、帯の色を替えた E233系で走る。 */
async function fetchTrain(ride) {
  try {
    const { scene: train } = await new GLTFLoader().loadAsync(ride.model);
    let original = null;
    tune(train, ride.stock);
    train.traverse((o) => { if (o.isMesh && o.material.name === "display") original = o.material; });
    light.adopt(...rails.dress(train, route, ride.fleet)); // すれ違う列車
    equip(ride, consist(train, ride.cars, (material) => material), original);
    renderer.setRenderTarget(post.color); // 初めて映ったときに止まらないように、描き方を先に用意する
    const ready = renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(null);
    await ready;
  } catch (error) {
    console.error(error);
    if (!ride.train) ride.spare?.();
  }
}
/** 東海道線の2階建てのグリーン車を読む。読めなければ、ふつうの車両のまま走る。 */
async function fetchGreen() {
  try {
    const { scene: train } = await new GLTFLoader().loadAsync("e233-green.glb?v=1");
    tune(train, GREEN);
    light.adopt(...rails.dressGreen(train));
  } catch (error) { console.error(error); }
}
/** 東海道新幹線の N700S を読む。走らせるだけなので、読めなければ簡単な形のまま走る。 */
async function fetchExpress() {
  try {
    const { scene: train } = await new GLTFLoader().loadAsync("n700s.glb?v=2");
    tune(train, N700S);
    light.adopt(...rails.dress(train, route, "n700s"));
    renderer.setRenderTarget(post.color);
    const ready = renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(null);
    await ready;
  } catch (error) { console.error(error); }
}
/** 路線 ride の編成 root を、動かせるようにする。signs は、向きごとの行先表示。 */
function makeTrain(ride, root, signs) {
  const lamps = endLamps(root), boards = [], cars = [], doors = [];
  root.traverse((o) => { if (o.isMesh && o.material.name === "display") boards.push(o); });
  for (const node of ride === nambu ? Array.from({ length: 6 }, (_, i) => root.getObjectByName(`Car${i + 1}`)) : [...root.children]) {
    const base = node.quaternion.clone(), frame = new THREE.Group();
    frame.quaternion.copy(base).invert();
    node.add(frame);
    shadow(frame, ride.stock.long);
    cars.push({ node, base });
    doors.push(doorways(node, base, ride.stock));
  }
  ride.train = { root, cars, doors, turn: () => { lamps(way); for (const mesh of boards) mesh.material = signs[way]; } };
  if (["nambu", "keihin", "yokosuka", "keikyu"].includes(ride.id)) ride.heads = new DoorHeads(cars, (car) => cabin.plan(car, cars.length, ride.stock).doors, ride.id); // ドアの上の画面
  root.visible = false;
  scene.add(root);
}

// ---------- 駅に降りて歩く ----------
const turnstiles = new Turnstiles(world, (pass) => { // 改札機
  sound.tap(pass);
  if (!pass) return say("この通路は出口専用です。隣の通路を通ってください", 4);
  const near = closest();
  if (near.away < 260) settle(near);
});
const escalators = new Escalators(world);
const unsolid = new Set([MATERIALS.flap, MATERIALS.flapLit, MATERIALS.flapKk, MATERIALS.flapNb, MATERIALS.flapOd, ...land.materials, land.depth, yards.cover, town.skyline.material, water.looks.sea]); // 当たらない材質。地面の高さは terrain から求める。敷地の色 (yards.cover) は、地下街への降り口の上にもかかる
const cabin = new Cabin(world, [], () => (doorWidth > 0.85 && doorsOpen() ? stations[next].side : 0));
const walker = new Walker(world, camera, renderer.domElement, {
  ground: (x, z) => (beneath(x, z, walker?.at.y) ? terrain.at(x, z) - 8 : ramps.at(x, z) ?? terrain.at(x, z) - 0.6), // 踏切の路面は、街の区画を読む前でも落ちないように、計算した高さを使う
  wet: (x, z, y) => y < terrain.at(x, z) + 0.6 && (water.at(x, z) || city.wet(x, z)) && !land.onRoad(x, z, 0.3), // 高架の道や、道路の橋の上なら渡れる
  skip: (o) => unsolid.has(o.material) || others.pool.some((f) => f.root === o),
  trains: (x, z) => {
    const list = [], add = (p, angle, car, long) => { if (Math.hypot(p.x - x, p.z - z) < 14) list.push({ x: p.x, y: p.h, z: p.z, angle, car, long }); }, { long } = line.stock;
    for (let i = 0; i < line.cars; i++) add(spot(position - (i + 0.5) * long), heading(position - (i + 0.5) * long), cabin.ready ? (way > 0 ? i : line.cars - 1 - i) : undefined, long / 2 - 0.05);
    for (const t of others.list) for (let i = 0; i < 6; i++) {
      const s = t.center - 50 + i * 20, a = route.angle(s), d = t.way > 0 ? 0 : lines.downAt(s), p = route.at(s);
      add({ x: p.x + Math.cos(a) * d, z: p.z - Math.sin(a) * d, h: p.h }, a);
    }
    return list;
  },
  gates: (x, z) => [...gates.closed(x, z), ...turnstiles.closed(x, z)],
  turnstiles,
  escalators,
  adopt: (...list) => light.adopt(...list),
  cabin,
  boarded: (on) => {
    if (on) say(next === stations.length - 1 && arrived ? "この電車は終点です" : `${bound()}行きに乗りました`);
    if (on && !auto.on && !(next === stations.length - 1 && arrived)) setAuto(true, `${bound()}行きに乗りました。自動運転で走ります`);
    if (on) return;
    if (auto.on) setAuto(false);
    setNotch(NEUTRAL - 4);
    say(`${stations[next].name}駅のホームに降りました`);
  },
});
/** 駅 t のホームの上の、降りて立つ所。prefer の線路に面したホームを選ぶ。 */
function platformSpot(t, prefer = "up") {
  const p = t.platforms.find((q) => [q.left, q.right].some((e) => e[0] === prefer)) ?? t.platforms[0], left = p.left[0] === prefer || (p.right[0] !== prefer && typeof p.left !== "number");
  const middle = prefer === "down" ? t.down : 0, clash = (z) => (p.stairs ?? []).some(([a, b]) => z > Math.min(a, b) - 3 && z < Math.max(a, b) + 3);
  const z = [-7.5, 12.5, -27.5, 32.5, -47.5, 47.5, 0].map((d) => middle + d).find((v) => v > p.from + 4 && v < p.to - 4 && !clash(v)) ?? (p.from + p.to) / 2;
  const { route, lines } = line, s = t.middle + z, l = lines.edge(p.left, s), r = lines.edge(p.right, s), d = left ? l - Math.min(1.9, (l - r) / 2) : r + Math.min(1.9, (l - r) / 2), { x, z: at, h } = beside(route, s, d);
  return { x, y: h + 1.1, z: at, yaw: route.angle(s) + (way > 0 ? 0 : Math.PI) };
}
/** 駅 t の近くの、道の上の立てる所。near があれば、その点に近い所にする。 */
function streetSpot(t, near = null) {
  const { x, z } = near ?? line.route.at(t.middle);
  walker.solid.build(x, z, 130);
  // 道のデータが無い所では、線路の外の空いている所にする
  for (const road of [true, false]) for (let r = near ? 2 : 12; r <= 124; r += near ? 3 : 4) for (let i = 0, n = Math.max(6, Math.round(r / 1.2)); i < n; i++) {
    const a = (i / n) * Math.PI * 2, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r, y = terrain.at(px, pz) - 0.6;
    if ((road ? !land.onRoad(px, pz, -0.4) : halts.covers(px, pz)) || water.at(px, pz) || strikes(px, pz, -0.6, 3, 3)) continue;
    const top = Math.max(y, walker.solid.floor(px, pz, y + 0.5));
    if (walker.fits(px, top, pz)) return { x: px, y: top, z: pz, yaw: a };
  }
  return null;
}
/** いるホームの駅。ホームの上でなければ null。 */
function platformNow() {
  const { route, lines } = line, { x, z, y } = walker.at, s = route.nearest(x, z);
  return lines.stations.find((t) => t.platforms.some((p) => {
    if (Math.abs(s - t.middle) > 210) return false;
    const q = route.at(s), a = route.angle(s), d = (x - q.x) * Math.cos(a) - (z - q.z) * Math.sin(a);
    return s > t.middle + p.from - 3 && s < t.middle + p.to + 3 && d < lines.edge(p.left, s) + 0.5 && d > lines.edge(p.right, s) - 0.5 && y > q.h + 0.6;
  })) ?? null;
}
const ownTrack = () => (way > 0 ? "up" : "down");
/** 路線 v の駅 t で、点 (x, z) を含むホーム。高さ y も合うときだけ返す。 */
const platformAt = (v, { x, y, z }) => {
  const s = v.route.nearest(x, z), q = v.route.at(s), a = v.route.angle(s), d = (x - q.x) * Math.cos(a) - (z - q.z) * Math.sin(a);
  if (Math.abs(d) > 60 || y < q.h + 0.6 || y > q.h + 2.4) return null;
  for (const t of v.lines.stations) if (Math.abs(s - t.middle) < 210) for (const p of t.platforms) if (s > t.middle + p.from && s < t.middle + p.to && d < v.lines.edge(p.left, s) && d > v.lines.edge(p.right, s)) return { owner: v, t, p };
  return null;
};
/** いまの路線を先にした、すべての路線。 */
const everyLine = () => [line, nambu, ...rides].filter((v, i, all) => all.indexOf(v) === i);
/** すべての路線から、いちばん近い駅。同じ名前の駅があれば、いまの路線のものにする。 */
function closest() {
  const { x, z } = walker.at, all = everyLine().flatMap((owner) => owner.lines.stations.map((t) => { const q = owner.route.at(t.middle); return { owner, t, away: Math.hypot(x - q.x, z - q.z) }; }));
  const best = all.reduce((a, b) => (b.away < a.away ? b : a));
  return all.find((v) => v.owner === line && v.t.name === best.t.name && v.away < 260) ?? best;
}
/** 歩いて入った駅を、運転画面の「いまの駅」にする。人は動かさず、電車だけを、その駅に着いた所へ置く。 */
async function settle({ owner, t, p }) {
  if (busy || walker.ride || (owner === line && stations[next]?.station === t && arrived)) return;
  if (owner.coming && !owner.train) { // 車両がまだ届いていない。歩き続けられるように、画面は覆わない
    if (settling === owner) return;
    settling = owner;
    try { await owner.coming; } finally { settling = null; }
    if (view !== "walk" || walker.ride || busy) return;
  }
  if (auto.on) setAuto(false);
  if (owner !== line) { changeLine(owner); turnTo(1); }
  const tracks = p ? [p.left[0], p.right[0]] : [];
  if (tracks.length && !tracks.includes(ownTrack()) && tracks.includes(way > 0 ? "down" : "up")) turnTo(-way); // 反対向きの線路にだけ面したホーム
  const index = stations.findIndex((s) => s.station === t);
  if (index < 0) return;
  arriveAt(index);
  setNotch(NEUTRAL - 4);
  if (line.train) { line.train.root.visible = true; placeWorld(); placeCars(); }
  setDoors("opening");
  say(`${line.name}　${t.name}駅に入りました`, 4);
}
let settling = null;
function watchStation() {
  if (busy || walker.ride) return;
  for (const v of everyLine()) { const on = platformAt(v, walker.at); if (on) return settle(on); }
}
function putWalker(p) { walker.place(p.x, p.y, p.z, p.yaw); }
/** ホームからは駅前の道へ、街からは近くの駅のホームへ移る。 */
async function passGate() {
  if (view !== "walk" || busy) return;
  if (walker.ride) return alight();
  const inside = platformNow(), near = inside ? null : closest(), t = inside ?? near.t;
  if (onFoot(inside)) return say("改札へ向かうと、そのまま駅の外へ歩いて出られます", 5); // 中まで作った駅では、外へ移さない
  if (near?.away > 260) return say(`${t.name}駅にもっと近づくと、ホームへ入れます`);
  if (near) await settle(near);
  if (near && (line !== near.owner || busy)) return;
  const to = inside ? streetSpot(t) : platformSpot(t, ownTrack());
  if (!to) return say("駅前に出られる所が見つかりませんでした。ホームの階段を使ってください");
  putWalker(to);
  entered = !inside;
  say(inside ? `${t.name}駅の改札を出ました` : `${t.name}駅のホームに入りました`);
}
/** 改札の中まで作ってあり、外と歩いて行き来できる駅か。 */
const onFoot = (t) => !!(t?.inside || t?.walk);
/** 改札の口。歩いて入ったら、ボタンを押さなくても駅の外へ出る。外の、出る所の近くの点を返す。 */
function throughGate() {
  if (walker.ride || busy) return null;
  const { route, lines } = line, { at } = walker, about = route.nearest(at.x, at.z), q = route.at(about), a = route.angle(about), dx = at.x - q.x, dz = at.z - q.z;
  const s = about + dx * Math.sin(a) + dz * Math.cos(a), d = dx * Math.cos(a) - dz * Math.sin(a), y = at.y - route.at(s).h;
  const t = lines.stations.find((t) => Math.abs(s - t.middle) < 170);
  if (!t || onFoot(t)) return null; // 改札の中まで作ってある駅では、そのまま歩いて出る
  const z = s - t.middle, outside = (side) => { const { left, right } = lines.bounds(s); return { t, ...beside(route, s, side > 0 ? left + 5 : right - 5) }; };
  for (const p of t.platforms) {
    const l = lines.edge(p.left, s), r = lines.edge(p.right, s), onTrack = (e) => typeof e !== "number" && e[0] !== "within", island = onTrack(p.left) && onTrack(p.right);
    // 駅舎や高架下へ続く階段。跨線橋でほかのホームへ渡る階段は、そのまま歩ける
    if (d < l + 0.3 && d > r - 0.3) for (const [foot, head, way = 1] of p.stairs ?? []) {
      const dir = Math.sign(head - foot), wide = Math.abs(lines.edge(p.left, t.middle + foot) - lines.edge(p.right, t.middle + foot)), half = Math.max(0.7, Math.min(3, island ? wide - 5 : wide - 3.1) / 2);
      const middle = island ? (l + r) / 2 : onTrack(p.left) ? r + half + 0.25 : l - half - 0.25;
      if (Math.abs(d - middle) > half) continue;
      if (way < 0 ? (z - foot) * dir > 1 && (head - z) * dir > 0 && y < 2.6 : y > 5.6 && Math.abs(z - head) < 1.6 && !(t.bridges ?? []).some((b) => { const gap = ((dir > 0 ? b.s[0] : b.s[1]) - head) * dir; return !b.elsewhere && gap >= 0 && gap < 5; })) return outside(d - (lines.bounds(s).left + lines.bounds(s).right) / 2);
    }
    // 線路の外まで伸びる跨線橋の端。駅前へ降りる
    if (y > 5.6 && y < 9) for (const b of t.bridges ?? []) {
      if (z < b.s[0] - 0.3 || z > b.s[1] + 0.3) continue;
      const [d0, d1] = b.d, edges = t.platforms.flatMap((q) => [lines.edge(q.left, s), lines.edge(q.right, s)]);
      for (const [end, side, far] of [[d1, 1, d1 - Math.max(...edges)], [d0, -1, Math.min(...edges) - d0]]) if (far > 1.5 && (end - d) * side < 1.3) return { t, ...beside(route, s, end + side * 3) };
    }
    // ホームの脇や端の改札
    if (!island && y < 2.6) for (const h of t.houses ?? []) {
      const side = Math.sign(h.d[0]), [from, to] = h.gate ?? h.s, edge = side > 0 ? l : r;
      if (side !== Math.sign(l + r)) continue;
      if (h.way === "end" ? z < p.from - 0.2 && z > h.s[0] - 1 && d < l + 1 && d > r - 1 : z > from - 0.4 && z < to + 0.4 && (d - edge) * side > 0.05 && (Math.abs(d) < Math.max(...h.d.map(Math.abs)))) return { t, ...beside(route, t.middle + (from + to) / 2, side * (Math.max(...h.d.map(Math.abs)) + 2.5)) };
    }
  }
  return null;
}
/** 改札の奥のエレベーターの前に立ったら、ホームへ上がる。 */
function takeLift() {
  if (walker.ride || walker.riding || busy) return;
  const { x, y, z } = walker.at;
  for (const [key, { userData }] of town.platforms) {
    if (!userData.lifts?.some((p) => Math.hypot(p.x - x, p.z - z) < 0.7 && Math.abs(p.y - y) < 1)) continue;
    const { name } = userData.halt?.station ?? lines.stations[key], owner = everyLine().find((v) => v.lines.stations.some((s) => s.name === name)), t = owner?.lines.stations.find((s) => s.name === name);
    if (!t) return;
    settle({ owner, t }).then(() => { if (line !== owner) return; putWalker(platformSpot(t, ownTrack())); say(`${name}駅のホームに入りました`); });
    return;
  }
}
let entered = false; // ホームに立ったか。街から改札へ入る人を、外へ戻さないため
function leaveByGate() {
  const out = throughGate();
  if (!out && platformNow()) entered = true;
  if (!out || !entered) return;
  const to = streetSpot(out.t, out);
  if (!to) return;
  entered = false;
  putWalker({ ...to, yaw: Math.atan2(to.x - walker.at.x, to.z - walker.at.z) });
  say(`${out.t.name}駅の改札を出ました`);
}
/** 開いているドアから、ホームへ降りる。 */
function alight() {
  const { car, at } = walker.ride, side = cabin.side(car);
  if (!side) return say(arrived ? "ドアが開くまで待ってください" : "駅に着いてドアが開くと降りられます");
  const door = cabin.plan(car).doors.reduce((a, b) => (Math.abs(b - at.z) < Math.abs(a - at.z) ? b : a)), { x, y, z } = cabin.toMap(car, new THREE.Vector3(side * 2.5, FLOOR, door));
  putWalker({ x, y, z, yaw: cabin.angle(car) + (side * Math.PI) / 2 });
  walker.boarded(false);
}
/** 乗れるドア。自分の電車のドアが開いていて、近くにいるときだけ返す。 */
function doorNear() {
  if (walker.ride || walker.riding || !cabin.ready || !arrived) return null;
  const door = cabin.entrance(walker.at);
  return door && door.far < 14 && platformNow() ? door : null;
}
/** いまできる動作。[キー F の動作, キー G の動作]。それぞれ [名前, すること] か null。 */
function deeds() {
  const { ride } = walker;
  if (!ride) { const door = doorNear(); return [door && ["電車に乗る", () => walker.board(door.car, 0, door.z, door.z > 0 ? Math.PI : 0)], null]; }
  if (ride.pose === "sit") return [["立つ", () => walker.pose(null)], null];
  if (ride.pose === "hold") return [["座る", () => walker.pose("sit")], ["手を離す", () => walker.pose(null)]];
  return cabin.nearest(ride.car, ride.at.x, ride.at.z) ? [["座る", () => walker.pose("sit")], ["つり革を掴む", () => walker.pose("hold")]] : [null, null];
}
const act = (i) => { if (view === "walk" && !busy) deeds()[i]?.[1](); };
/** 歩くときのボタンを、いまできることに合わせる。 */
function showDeeds() {
  const label = (id, text) => {
    const button = $(id), span = button.firstElementChild;
    button.hidden = !text;
    if (text && span.textContent !== text) span.textContent = text;
  };
  const [first, second] = deeds();
  label("#act", first?.[0]);
  label("#grab", second?.[0]);
  const { riding } = walker;
  if (document.body.classList.toggle("scooting", riding)) $("#pace").textContent = `${Math.round(Math.abs(walker.pace) * 3.6)} km/h`;
  $("#scooter").setAttribute("aria-pressed", riding);
  label("#scooter", walker.ride ? "" : riding ? "スクーターを降りる" : "スクーターに乗る");
  label("#gate", walker.ride ? (cabin.side(walker.ride.car) ? "降りる" : "") : platformNow() ? (onFoot(platformNow()) ? "" : "改札を出る") : "駅のホームに入る");
}
/** 街歩き中に、スクーターに乗り降りする。ホームからは、駅の外へ出てから乗る。 */
function rideScooter() {
  if (view !== "walk" || busy) return;
  if (walker.ride) return say("電車を降りると、スクーターに乗れます");
  if (walker.riding) { walker.mount(false); return say("スクーターを降りました"); }
  if (onFoot(platformNow())) return say("駅の外へ歩いて出ると、スクーターに乗れます", 4);
  if (platformNow()) {
    const to = streetSpot(platformNow());
    if (!to) return say("駅の外へ出ると、スクーターに乗れます");
    putWalker(to);
  }
  walker.mount(true);
  say("スクーターに乗りました。W で進み、S で止まります");
}
$("#scooter").onclick = (e) => { e.currentTarget.blur(); openPopup(null); rideScooter(); };
$("#act").onclick = (e) => { e.currentTarget.blur(); act(0); };
$("#grab").onclick = (e) => { e.currentTarget.blur(); act(1); };
let walkCall = 0;
async function startWalk() {
  if (busy || view === "walk") return;
  const call = ++walkCall;
  if (!walker.avatar) {
    say("人物を読み込んでいます", 60);
    try { await walker.load((t) => { if (call === walkCall) say(`人物を読み込んでいます　${Math.round(t * 100)}%`, 60); }); } catch (error) {
      console.error(error);
      return say("人物を読み込めませんでした。通信を確かめて、もう一度押してください");
    }
  }
  if (call !== walkCall || busy) return;
  const onboard = (!arrived || speed > 0 || !doorsOpen()) && cabin.ready; // 走っている間は、車内に立つ
  if (!onboard) {
    if (auto.on) setAuto(false);
    setNotch(NEUTRAL - 4);
  }
  honk(false);
  setSpin(false);
  view = "walk";
  document.body.classList.remove("cab");
  document.body.classList.add("walk");
  document.activeElement?.blur?.(); // スペースで、選んでいたボタンが押されないようにする
  controls.enabled = false;
  camera.fov = 50;
  if (line.train) line.train.root.visible = true;
  for (const b of document.querySelectorAll("[data-view]")) b.setAttribute("aria-pressed", false);
  $("#walk").setAttribute("aria-pressed", true);
  $("#walk").textContent = "電車に戻る";
  walker.start();
  resize();
  if (onboard) {
    placeWorld();
    placeCars();
    world.updateMatrixWorld();
    return walker.board(2, 0, 1.5, way > 0 ? 0 : Math.PI);
  }
  const { station, name } = stations[next], to = platformSpot(station, ownTrack());
  putWalker(to);
  if (walker.at.y < to.y - 0.5) { // 空撮で遠くへ離れていて、ホームが片付けられている。作り直してから立たせる
    busy = true;
    reopen(`${name}へ戻っています`);
    await prepare(0);
    if (view === "walk") putWalker(to);
    busy = false;
    finish();
  }
  say(`${name}駅のホームに降りました`);
}
/** 歩くのをやめる。続けて、ほかの視点に切り替える。 */
function endWalk() {
  walkCall++;
  if (view !== "walk") return;
  walker.stop();
  document.body.classList.remove("walk");
  $("#walk").setAttribute("aria-pressed", false);
  $("#walk").textContent = "駅に降りて歩く";
}
$("#walk").onclick = () => { openPopup(null); if (view === "walk") setView("cab"); else startWalk(); };
$("#gate").onclick = (e) => { e.currentTarget.blur(); passGate(); };
$("#board").onclick = () => setView("cab");

// ---------- 運転 ----------
// 実車のワンハンドルと同じく、奥（上）がブレーキ、手前（下）が力行
const NOTCHES = ["非常", "B8", "B7", "B6", "B5", "B4", "B3", "B2", "B1", "N", "P1", "P2", "P3", "P4", "P5"];
const NEUTRAL = NOTCHES.indexOf("N");
let notch = NEUTRAL;
let off = false; // 「切」。N と同じく力行もブレーキもかからない
let speed = 0; // km/h
let force = 0; // いま効いている加速度 (km/h/s)
let next = 0;
let arrived = true;
let announced = false; // 「次は」を案内したか
let nearing = false; // 「まもなく」を案内したか
const NEARING = 400; // 「まもなく」を流し始める、停止位置までの距離 (m)

const sound = new Sound();
const lever = $("#lever");
NOTCHES.forEach((name, i) => {
  const mark = document.createElement("span");
  mark.textContent = name;
  mark.className = i < NEUTRAL ? "brake" : i > NEUTRAL ? "power" : "neutral";
  lever.append(mark);
});
function setNotch(value, cut = false) {
  if (auto.on && !auto.steering) setAuto(false, "自動運転を解除しました"); // 手でハンドルを動かしたら、運転を引き渡す
  const from = notch;
  if (cut !== off && value === from) sound.clack(true);
  off = cut;
  notch = Math.min(NOTCHES.length - 1, Math.max(0, value));
  for (let i = Math.min(4, Math.abs(notch - from)); i > 0; i--) sound.clack(i === 1 && (notch === NEUTRAL || notch === 0));
  if (notch > from && notch > NEUTRAL) hurryDoors();
  if (notch === 0 && from !== 0 && speed > 5) warnStop();
  lever.style.setProperty("--at", notch);
  lever.setAttribute("aria-valuenow", notch);
  const name = off ? "切" : NOTCHES[notch];
  lever.setAttribute("aria-valuetext", name);
  lever.children[NEUTRAL].textContent = off ? "切" : "N";
  [...lever.querySelectorAll("span")].forEach((m, i) => m.classList.toggle("on", i === notch));
  $("#notch").textContent = name;
  $("#notch").className = notch < NEUTRAL ? "brake" : notch > NEUTRAL ? "power" : "";
}
function dragLever(event) {
  const { top, height } = lever.getBoundingClientRect();
  setNotch(Math.floor(((event.clientY - top) / height) * NOTCHES.length));
}
lever.onpointerdown = (e) => { lever.setPointerCapture(e.pointerId); dragLever(e); };
lever.onpointermove = (e) => { if (lever.hasPointerCapture(e.pointerId)) dragLever(e); };
$("#more-brake").onclick = () => setNotch(notch - 1);
$("#more-power").onclick = () => setNotch(notch + 1);
/** N に向かって1段戻す。 */
const ease = () => setNotch(notch - Math.sign(notch - NEUTRAL));
/** 一気に N へ。N にいるときは「切」へ。 */
const release = () => setNotch(NEUTRAL, notch === NEUTRAL);
$("#ease").onclick = ease;
$("#neutral").onclick = release;
$("#stop").onclick = $("#emergency").onclick = () => setNotch(0);

// 警笛。ボタンかキーを押している間だけ鳴る
const horn = $("#horn");
let honking = false;
function honk(on) {
  if (on === honking) return;
  honking = on;
  horn.classList.toggle("on", on);
  if (on) sound.hornOn();
  else sound.hornOff();
}
horn.onpointerdown = (e) => { if (e.button === 0) { horn.setPointerCapture(e.pointerId); honk(true); } };
horn.onpointerup = horn.onpointercancel = horn.onlostpointercapture = () => honk(false);
horn.oncontextmenu = (e) => e.preventDefault(); // スマホの長押しメニューを出さない
horn.onclick = (e) => { if (e.detail === 0) { honk(true); honk(false); } }; // Enter や読み上げソフトからの操作
addEventListener("keyup", (e) => { if (e.code === "KeyF") honk(false); walker.key(e.code, false); });
addEventListener("blur", () => honk(false));

addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || $("#licenses").open) return;
  if (e.key.startsWith("Arrow") && e.target.closest?.("#mixer")) return; // 音量のつまみを矢印キーで動かせるようにする
  if (view === "walk") { // 歩いている間は、運転のキーを使わない
    if (walker.key(e.code, true)) e.preventDefault();
    else if (e.code === "KeyE") { if (!e.repeat) passGate(); }
    else if (e.code === "KeyF" || e.code === "KeyG") { if (!e.repeat) act(e.code === "KeyF" ? 0 : 1); }
    else if (e.code === "KeyR") { if (!e.repeat) rideScooter(); }
    else if (e.code === "KeyM") setSound(!sound.on);
    return;
  }
  // 日本語入力中でも効くように、文字ではなくキーの位置で判定する
  if (e.code === "KeyQ" || e.key === "ArrowUp") setNotch(notch - 1);
  else if (e.code === "KeyZ" || e.key === "ArrowDown") setNotch(notch + 1);
  else if (e.code === "KeyA") ease();
  else if (e.code === "KeyS") { if (!e.repeat) release(); }
  else if (e.code === "KeyD") setNotch(0);
  else if (e.code === "KeyF") honk(true);
  else if (e.code === "KeyM") setSound(!sound.on);
  else if (e.code === "KeyC") nextView();
  else return;
  e.preventDefault();
});
function nextView() {
  const names = Object.keys(views);
  setView(names[(names.indexOf(view) + 1) % names.length]);
}
$("#change-view").onclick = nextView;
$("#rebuild").onclick = () => {
  if (busy) return;
  const at = focus();
  town.reset();
  town.update(at.s, 99, at.free ? SIGHT : undefined, sightNow(), way);
  say("街の色を変えました");
};

// ブラウザの決まりで、音は最初の操作のあとに鳴り始める
async function setSound(on) {
  $("#sound").setAttribute("aria-pressed", on);
  $("#sound").title = on ? "音を消す" : "音を出す";
  await sound.set(on);
}
const firstTouch = async (e) => {
  removeEventListener("pointerdown", firstTouch);
  removeEventListener("keydown", firstTouch);
  if (e.code !== "KeyM" && !e.target.closest?.("#sound, #change-sound")) await setSound(true);
  if (e.code === "KeyF" || e.target.closest?.("#horn")) { // 最初の操作が警笛なら、音の準備ができたここで鳴らす
    sound.hornOn();
    if (!honking) sound.hornOff();
  }
  if (doors.phase === "waiting") setDoors("announce");
};
addEventListener("pointerdown", firstTouch);
addEventListener("keydown", firstTouch);
$("#sound").onclick = $("#change-sound").onclick = () => setSound(!sound.on);

// ---------- 音量 ----------
// 種類ごとのつまみ。設定はこのブラウザに保存する
const LEVELS_KEY = "nambu-levels";
const readLevels = () => { try { return JSON.parse(localStorage.getItem(LEVELS_KEY)) ?? {}; } catch { return {}; } };
const saveLevels = () => { try { localStorage.setItem(LEVELS_KEY, JSON.stringify(sound.levels)); } catch { /* 保存できない環境では、今回だけ有効 */ } };
const savedLevels = readLevels();
const sliders = Object.entries(CHANNELS).map(([name, [label, max]]) => {
  const row = document.createElement("label");
  row.innerHTML = `<span>${label}</span><input type="range" min="0" max="${max * 100}" step="5" data-channel="${name}"><output></output>`;
  const [, input, output] = row.children;
  const show = (level) => {
    input.value = Math.round(level * 100);
    output.textContent = `${input.value}%`;
    sound.setLevel(name, input.value / 100);
  };
  input.oninput = () => { show(input.value / 100); saveLevels(); };
  show(Number.isFinite(savedLevels[name]) ? savedLevels[name] : 1);
  $("#mixer").append(row);
  return show;
});
const standard = document.createElement("button");
standard.textContent = "標準に戻す";
standard.onclick = () => { for (const show of sliders) show(1); saveLevels(); };
$("#mixer").append(standard);

// 右上のボタンから開く小窓。同時に開くのは1つだけ
const POPUPS = { mix: "mixer", more: "menu-more" };
function openPopup(name) {
  for (const [button, popup] of Object.entries(POPUPS)) {
    $(`#${popup}`).hidden = button !== name;
    $(`#${button}`).setAttribute("aria-expanded", button === name);
  }
}
for (const [button, popup] of Object.entries(POPUPS)) $(`#${button}`).onclick = () => openPopup($(`#${popup}`).hidden ? button : null);
addEventListener("pointerdown", (e) => { if (!e.target.closest?.(".popup, #mix, #more")) openPopup(null); });
addEventListener("keydown", (e) => { if (e.key === "Escape") openPopup(null); });
let gallery = null; // 車両モデル一覧
$("#show-trains").onclick = async () => {
  openPopup(null);
  const loud = sound.on;
  gallery ??= new Gallery($("#gallery"), renderer, scene, () => { gallery.after(); resize(); last = performance.now(); $("#more").focus(); });
  gallery.after = () => { if (loud) sound.set(true); }; // 見ている間は、街の音を止める
  if (loud) sound.set(false);
  await gallery.show();
};
$("#show-licenses").onclick = () => { openPopup(null); $("#licenses").showModal(); };
$("#licenses").onclick = (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }; // 枠の外を押したら閉じる
$("#auto").onclick = () => { openPopup(null); setAuto(!auto.on); };
for (const b of document.querySelectorAll("[data-line]")) b.onclick = () => { openPopup(null); setLine(b.dataset.line); };
for (const b of document.querySelectorAll("[data-way]")) b.onclick = () => { openPopup(null); setWay(Number(b.dataset.way)); };
$("#ats-off").onclick = () => { openPopup(null); setAts(ats.off && !mode); };
for (const name of Object.keys(MODES)) $(`#${name}`).onclick = () => { openPopup(null); setMode(mode === MODES[name] ? null : MODES[name]); };

// ---------- ドア ----------
// 到着 → プシュー・キンコン×3で開く → 「駅名、駅名」 → 発車メロディー → キンコン×6 と同時に閉まる → 鳴り終わったら発車できる
const doors = { phase: "waiting", time: 0 };
const LENGTHS = { opening: [3.2, 1], announce: [1, 2], melody: [0.5, 2], closing: [4.8, 2.4] }; // [音あり, 音なし] の秒数。駅名とメロディーは、音ありなら流し終わるまで待つ
const ANNOUNCE_MAX = 10; // 読み上げの終わりを検知できないときに打ち切る秒数
const BEFORE = { announce: [16.4, 4.4], melody: [4.8, 2.4] }; // [音あり, 音なし] 発車時刻の何秒前に次へ進むか。メロディーは、長い南武線のもので約11秒
const WAIT_MAX = 40; // 早く着きすぎたときは、発車時刻のこの秒数前まで時計を進める
const FOLLOWING = { opening: "announce", announce: "melody", melody: "closing", closing: "closed" };
/** ドアの次の段階。発車メロディーの無い路線では、案内の次に閉める。 */
const following = (phase) => (FOLLOWING[phase] === "melody" && !hasMelody(line.id) ? "closing" : FOLLOWING[phase]);
/** 段階 phase から次へ進むのは、発車時刻の何秒前か。 */
const before = (phase) => BEFORE[following(phase) === "closing" ? "melody" : phase];
function setDoors(phase) {
  if (doors.phase === "waiting" && phase === "announce") clock = 0; // 操作が始まるまでの時間は数えない
  doors.phase = phase;
  doors.time = 0;
  if (phase !== "melody") sound.stopMelody();
  if (phase === "opening") sound.doorOpen();
  if (phase === "announce") {
    sound.loadMelody(line.id); // 次に流すので、先に読み込んでおく
    const { name } = stations[next];
    sound.speak(`${READINGS[name]}、${READINGS[name]}。`, true);
  }
  if (phase === "melody") sound.playMelody(line.id);
  if (phase === "closing") {
    sound.doorChime(6);
    sound.hissOut(0, DOOR_TIME);
  }
  if (phase === "closed") say("ドアが閉まりました。発車できます");
}
/** 駅名やメロディーがまだ流れているか。 */
function stillPlaying() {
  if (!sound.ready) return false;
  if (doors.phase === "announce") return sound.speaking && doors.time < ANNOUNCE_MAX;
  return doors.phase === "melody" && Boolean(sound.melody);
}
/** 車両とホームのドアが開いている（開きつつある）か。 */
const doorsOpen = () => doors.phase !== "closed" && doors.phase !== "closing";
const DOOR_TIME = 2; // ドアが動ききる秒数
let doorWidth = 0; // 車両のドアの開き（0〜1）
function moveDoors(dt) {
  doorWidth = THREE.MathUtils.clamp(doorWidth + (doorsOpen() ? dt : -dt) / DOOR_TIME, 0, 1);
  const { side } = stations[Math.min(next, stations.length - 1)];
  for (const open of line.train?.doors ?? []) open(side, doorWidth);
}
/** 発車時刻までの秒数。時刻を過ぎたら 0。速いモードでは時刻を待たない。 */
const untilLeave = () => (mode ? 0 : Math.max(0, desk.plan[next].leave - START - clock));
/** 音ありなら 0、音なしなら 1。上の表を引く番号。 */
const quietly = () => (sound.ready ? 0 : 1);
function runDoors(dt) {
  if (doors.phase === "closed" || doors.phase === "waiting") return;
  if (view === "walk" && !walker.ride && BEFORE[doors.phase]) return; // 降りて歩いている間は、ドアを開けて待つ
  if (next >= stations.length - 1 && arrived && doors.phase !== "opening") return; // 終点では開けたまま
  doors.time += dt;
  if (doors.phase === "closing" && doorWidth > 0) return; // 閉まりきるまでは発車できない
  const quiet = quietly();
  if (doors.time <= LENGTHS[doors.phase][quiet] || stillPlaying()) return;
  if (BEFORE[doors.phase]) {
    clock += Math.max(0, untilLeave() - WAIT_MAX);
    if (untilLeave() > before(doors.phase)[quiet]) return;
  }
  setDoors(following(doors.phase));
}
/** 駅メロの途中で加速側に入れたら、メロディーを切り上げて閉める。発車時刻より前には閉めない。 */
function hurryDoors() {
  if (doors.phase === "closed" || (next >= stations.length - 1 && arrived)) return;
  const early = untilLeave() - BEFORE.melody[quietly()];
  if (early > 0 && BEFORE[doors.phase] && !run.fresh) say(waitText());
  else if (early > 0 && BEFORE[doors.phase] && doors.time > 2) { // 走り始めの駅では待たせず、時計のほうを進める
    clock += early;
    setDoors("closing");
  } else if (doors.phase === "announce" && doors.time > 2) setDoors(following("announce")); // 駅名の案内を切り上げる
  else if (doors.phase === "melody" && doors.time > 2.5) setDoors("closing");
  else say("ドアが閉まると発車します");
}

// ---------- ATS ----------
// 制限速度を 1 km/h 超えたら弱く効かせ、制限速度に戻ったらすぐ緩める。
// 停止信号と停止位置には、そこで止まれる上限の速さ（パターン）を計算し続ける。
// 停止信号では、超えたら止まるのに必要な段だけ効かせる。停止位置では、行き過ぎを防ぐだけなので、B8 で手前に止めて運転士に返す。どちらも非常ブレーキは使わない
const PATTERN_BRAKE = 1; // パターンの減速度 (m/s²)。B8 より少し緩い
const NOTCH_BRAKE = 4.2 / 8 / 3.6; // ブレーキ1段ぶんの減速度 (m/s²)
const MARGIN = 3; // 停止位置をここまで過ぎるのは許す (m)
const ats = { off: false, pattern: line.limit, near: false, braking: false, slowing: false, stopping: false, catching: false, level: 0, slowed: -Infinity };
/** 赤信号までの距離 (m)。手前 12 m で止まるように見込む。赤がなければ Infinity。 */
function toRed() {
  return line.signals.nextRed(way * position) - 12;
}
function watchSpeed() {
  const { limit } = line;
  if (ats.off) return;
  const rest = arrived ? Infinity : stations[next].at - position, room = Math.max(0, toRed() + 1);
  const within = (distance) => 3.6 * Math.sqrt(2 * PATTERN_BRAKE * Math.max(0, distance)); // distance (m) で止まれる速さ
  const toSignal = within(room), toStation = rest > -5 ? within(rest + MARGIN) : Infinity;
  const stopping = Math.min(toSignal, toStation);
  ats.pattern = Math.min(limit, stopping);

  const near = speed > 12 && speed > stopping - 5;
  if (near && !ats.near) sound.bell();
  ats.near = near;

  if (!ats.slowing && speed >= limit + 1) {
    ats.slowing = true;
    if (clock - ats.slowed > 15) { // 力行を入れたままだと何度も効くので、知らせるのは最初だけ
      sound.bell(3);
      say("ATS-P：制限速度まで減速します");
    }
  } else if (ats.slowing && speed <= limit) ats.slowing = false;
  if (ats.slowing) ats.slowed = clock;

  const freed = speed === 0 && notch <= NEUTRAL; // 止まったあとは、力行を切るまで緩めない
  if (!ats.stopping && speed > toSignal) {
    ats.stopping = true;
    sound.bell(3);
    say("ATS-P：停止信号に合わせて減速します");
  } else if (ats.stopping && (speed < toSignal - 5 || freed)) ats.stopping = false;
  if (!ats.catching && speed > toStation) {
    ats.catching = true;
    sound.bell(3);
    say("ATS-P：停止位置を行き過ぎないよう、ブレーキをかけます");
  } else if (ats.catching && ((speed < toStation - 5 && notch < NEUTRAL) || freed)) ats.catching = false; // 自分でブレーキをかけていれば、途中で返す

  ats.braking = ats.slowing || ats.stopping || ats.catching;
  const slow = ats.slowing ? Math.ceil(speed - limit) + 1 : 0;
  const stop = ats.stopping ? Math.max(4, Math.ceil((speed / 3.6) ** 2 / 2 / Math.max(room, 0.1) / NOTCH_BRAKE)) : 0;
  ats.level = ats.catching ? 8 : Math.min(8, Math.max(slow, stop));
}

/** ATS を切ると、制限速度と停止信号・停止位置の自動ブレーキが効かなくなる。 */
function setAts(on, text = on ? "ATS を入れました" : `ATS を切りました。最高 ${TOP_SPEED.off} km/h まで出せます`) {
  mode = null;
  showMode();
  Object.assign(ats, { off: !on, near: false, braking: false, slowing: false, stopping: false, catching: false, level: 0, pattern: on ? line.limit : TOP_SPEED.off });
  $("#ats-off").setAttribute("aria-pressed", !on);
  say(text);
}

/** 新幹線モードやリニアモードにする。null なら元の電車に戻し、ATS を入れる。その間 ATS は切り、前を走る列車は出さない。 */
function setMode(value) {
  if (!value) return setAts(true, `${mode.label}を終わります`);
  setAts(false, `${value.label}：最高 ${value.top} km/h。車両はそのままです`);
  mode = value;
  ats.pattern = mode.top;
  $("#ats-off").setAttribute("aria-pressed", false);
  others.lead = null;
  showMode();
}
function showMode() {
  for (const name of Object.keys(MODES)) $(`#${name}`).setAttribute("aria-pressed", mode === MODES[name]);
  desk.setMode(mode);
}

// ---------- 自動運転 ----------
// ドアが閉まったら加速し、制限速度の手前で惰行、次の駅の停止位置に合わせてブレーキをかける。終点で終わる
const auto = { on: false, steering: false, coasting: false, braking: false, trim: 0, wait: 0, think: 0, goal: NEUTRAL };
const cruise = () => { const top = mode?.top ?? line.limit; return [top - 1.8, top - 0.7]; }; // 加速し直す速さと、惰行に移る速さ (km/h)
// ブレーキは B6 が主体。遅くなったら段を緩めて、揺り戻しなく止まる [この速さ以上で, 段]
const EASING = [[8, 6], [3, 4], [0, 2]];
const FINAL = 8; // これより遅くなったら、止まる位置が停止位置に合う段を選び続ける (km/h)
const easing = (v) => EASING.find(([from]) => v >= from)[1];
const CLICK = 0.045; // ハンドルを1段動かす秒数
function steer(value) {
  if (value === notch && !off) return;
  auto.steering = true;
  setNotch(value);
  auto.steering = false;
}
function setAuto(on, text = on ? "自動運転を始めます" : "自動運転を終わります") {
  if (on && next >= stations.length - 1 && arrived) return say("ここまでです。路線図の駅を押して移動すると、自動運転を始められます");
  Object.assign(auto, { on, coasting: false, braking: false, trim: 0, wait: 0, think: 0, goal: notch });
  $("#auto").setAttribute("aria-pressed", on);
  $("#auto").textContent = on ? "自動運転 オン" : "自動運転 オフ";
  $("#more").classList.toggle("auto", on);
  say(text);
}
/** 今からブレーキをかけたとき、止まるまでに進む距離 (m)。levelAt は速さから段を決める関数。 */
function stoppingDistance(levelAt = easing, dt = 0.05) {
  let v = speed, f = force, d = 0;
  const { brake, drag } = mode ?? PLAIN;
  while (v > 0 && d < 20000) {
    f += (-4.2 * brake * levelAt(v) / 8 - f) * dt * 2.5;
    const slower = Math.max(0, v + (f - 0.05 - 0.000016 * drag * v * v) * dt);
    d += ((v + slower) / 2 / 3.6) * dt;
    v = slower;
  }
  return d;
}
/** いま入れるべきノッチ。N を 0 とし、正が力行、負がブレーキ。 */
function autoLevel() {
  if (arrived && doors.phase !== "closed") return -4;
  if (ats.braking) return 0;
  const red = toRed();
  if (red < stoppingDistance() + 45) return speed > 0.5 ? -6 : -4; // 前の列車が進むのを待つ
  const rest = arrived ? Infinity : stations[next].at - position;
  if (rest < -5) return stoppingDistance() < rest + OVERRUN ? -7 : 2; // 行き過ぎたら止まって、停止位置まで下がる。止まりきれなければ通過する
  const over = stoppingDistance() - rest; // 正なら行き過ぎる
  if (!auto.braking && speed > 12 && over > -0.3 * (speed / 3.6)) Object.assign(auto, { braking: true, trim: 0 }); // ハンドルを動かす間に進む分だけ早めに
  else if (speed < 1 && over < -1) auto.braking = false; // 手前で止まりそうなら、少し進む
  if (auto.braking && speed < FINAL) {
    const miss = (level) => Math.abs(stoppingDistance(() => level, 0.02) - rest);
    let best = Math.min(6, Math.max(1, NEUTRAL - notch));
    for (let level = 1; level <= 6; level++) if (miss(level) < miss(best) - 0.015) best = level;
    return -best;
  }
  if (auto.braking) {
    // ずれが大きくなったときだけ1段足し引きし、収まったら元の段へ戻す
    const slack = 0.4 + rest * 0.035;
    if (over > slack) auto.trim = over > slack * 3 ? 2 : 1;
    else if (over < -slack) auto.trim = -1;
    else if (over * auto.trim <= 0) auto.trim = 0;
    return -Math.max(1, easing(speed) + auto.trim);
  }
  if (rest < 60) return speed < 8 ? 1 : 0;
  const [again, enough] = cruise();
  if (speed >= enough) auto.coasting = true;
  else if (speed < again) auto.coasting = false;
  return auto.coasting ? 0 : 5;
}
function runAuto(dt) {
  if (!auto.on) return;
  if (next >= stations.length - 1 && arrived) {
    steer(NEUTRAL - 4);
    return setAuto(false, `${line.ends ? "終点、" : ""}${stations[next].name}に到着しました。自動運転を終わります`);
  }
  if ((auto.think -= dt) <= 0) {
    auto.think = 0.1;
    auto.goal = NEUTRAL + autoLevel();
  }
  // 決めた段まで、1段ずつ「ガチャガチャガチャッ」と一気に動かす
  auto.wait -= dt;
  while (auto.goal !== notch && auto.wait <= 0) {
    steer(notch + Math.sign(auto.goal - notch));
    auto.wait += CLICK;
  }
  if (auto.goal === notch) auto.wait = Math.max(0, auto.wait);
}

// ---------- 物理マスコン ----------
// レバーは画面のハンドルと同じ15段。A 警笛（押している間）、X 視点、− 音、＋ 自動運転
const mascon = new Mascon();
function readMascon() {
  const { connected, disconnected, lever: at, pressed, released } = mascon.poll();
  if (disconnected) {
    honk(false);
    if (notch > NEUTRAL && !auto.on) setNotch(NEUTRAL); // 加速したまま放っておかない
    say("マスコンが外れました");
    return;
  }
  // つないだ直後はレバーの位置に合わせる。自動運転中は、レバーを動かすまで引き渡さない
  if (at !== undefined && at !== notch && !(connected && auto.on)) setNotch(at);
  if (pressed.includes("a")) honk(true);
  if (released.includes("a")) honk(false);
  if (pressed.includes("x")) nextView();
  if (pressed.includes("minus")) setSound(!sound.on);
  if (pressed.includes("plus")) setAuto(!auto.on);
  // ブラウザの決まりで、マスコンの操作だけでは音を出せない。ドアの流れだけ先に始める
  if (mascon.connected && doors.phase === "waiting") setDoors("announce");
  if (connected) say(sound.on ? "マスコンをつなぎました" : "マスコンをつなぎました。画面を一度押すと音が出ます");
}

let clock = 0; // 出発からの秒数
let warned = -Infinity;
/** 非常ブレーキをかけたときの車内案内。案内は音声だけで流し、画面には出さない。続けて何度も流れないようにする。 */
function warnStop() {
  if (clock - warned < 12) return;
  warned = clock;
  sound.speak("急停車します。ご注意ください。", true);
}

// ---------- 評価 ----------
// 駅ごとに、停止位置 40 点・時刻 30 点・ブレーキ 30 点。自動運転と速いモードで走った駅は数えない
const FULL_MARKS = [40, 30, 30], PASSED = [0, 0, 0];
const OVERRUN = 150; // 停止位置をここまで過ぎて止まったら、オーバーランとして停止位置まで下がる。それより先は通過 (m)
/** 1駅ぶんの走りの記録。fresh は、始発や移動した駅からまだ発車していないこと。 */
const newRun = (fresh = false) => ({ fresh, helped: false, emergency: false, ats: false, braking: false, applied: 0, jolt: 0, over: 0, back: false }); // over = オーバーランした距離 (m)、back = 停止位置まで下がっている途中
let run = newRun(true);
let marks = []; // 駅ごとの点。通過した駅は 0 点
const share = (v) => 1 - THREE.MathUtils.clamp(v, 0, 1);
const total = (list) => list.reduce((sum, v) => sum + v, 0);
const rank = (score) => `${score >= 90 ? "A" : score >= 75 ? "B" : score >= 60 ? "C" : "D"} ${score}点`;
function watchRun(before) {
  if (auto.on || mode) run.helped = true;
  if (ats.stopping || ats.catching) run.ats = true;
  if (notch === 0 && before > 0) run.emergency = true;
  const braking = notch < NEUTRAL;
  if (braking && !run.braking && speed > 5) run.applied++;
  run.braking = braking;
  if (before > 0 && speed === 0) run.jolt = -force / (4.2 / 8); // 止まる瞬間のブレーキの段数
}
/** 着いた駅を採点し、画面に出す文を返す。gap は停止位置とのずれ (m)。 */
function judge(gap) {
  const late = Math.round(clock + START - desk.plan[next].arrive), much = Math.abs(late);
  const rough = Math.max(0, run.jolt - 3) * 4 + Math.max(0, run.applied - 2) * 4;
  const points = [share(((run.over || gap) - 0.5) / 4.5), share((late - 10) / 60), run.emergency || run.ats ? 0 : share(rough / 30)].map((v, i) => Math.round(v * FULL_MARKS[i]));
  points.over = run.over > 0;
  marks.push(points);
  const span = much < 60 ? `${much}秒` : `${Math.floor(much / 60)}分${much % 60}秒`;
  const time = much <= 5 ? "定刻" : span + (late > 0 ? "遅れ" : "早着");
  const brake = run.ats ? "ATS 動作" : run.emergency ? "非常ブレーキ" : run.jolt > 3.5 ? "止まり際が強い" : run.applied > 2 ? "ブレーキの入れ直しが多い" : "なめらか";
  return `${rank(total(points))}（${run.over ? `オーバーラン ${run.over.toFixed(1)} m` : `ずれ ${gap.toFixed(1)} m`}・${time}・${brake}）`;
}
/** 終点での、走り始めてからの平均。採点した駅がなければ空。 */
function summary() {
  if (!marks.length) return "";
  const [place, time, brake] = FULL_MARKS.map((full, i) => Math.round(total(marks.map((m) => m[i])) / marks.length)), passed = marks.filter((m) => m === PASSED).length, over = marks.filter((m) => m.over).length;
  return `この運転の評価は ${rank(place + time + brake)}です（${marks.length}駅の平均。停止位置 ${place}/40・時刻 ${time}/30・ブレーキ ${brake}/30${over ? `・オーバーラン ${over}駅` : ""}${passed ? `・通過 ${passed}駅` : ""}）`;
}

// ---------- 停車中の案内 ----------
const waitText = () => `発車時刻 ${clockText(desk.plan[next].leave)} まで待ちます${run.fresh && !auto.on ? "。加速側に入れると、待たずに発車できます" : ""}`;
let still = 0; // 止まってからの秒数
/** ほかに出す文がない間、画面に出し続ける案内。なければ空。 */
function guidance() {
  if (view === "walk") return walker.ride && arrived && next < stations.length - 1 && BEFORE[doors.phase] && untilLeave() > BEFORE.melody[quietly()] ? waitText() : "";
  if (arrived) {
    if (next === stations.length - 1) return summary();
    if (doors.phase === "closed" && ats.braking) return "ATS で止まりました。ハンドルを一度 N に戻すと発車できます";
    return BEFORE[doors.phase] && untilLeave() > BEFORE.melody[quietly()] ? waitText() : "";
  }
  if (still < 1) return "";
  const { at, name } = stations[next], rest = at - position;
  if (toRed() < Math.min(30, rest)) return "停止信号で止まっています。信号が変わるまで待ってください";
  if (auto.on) return "";
  const go = ats.braking ? "ハンドルを一度 N に戻してから、" : "";
  if (run.over && rest < 0) return `${name}で ${run.over.toFixed(0)} m オーバーランしました。${notch === 0 ? "非常ブレーキを緩めると、" : ""}停止位置まで下がります`;
  if (rest < 200) return `停止位置の ${rest.toFixed(0)} m 手前です。${go}ゆっくり前へ進んでください`;
  return `駅の間で止まっています。${go}加速して発車してください`;
}
function showMessage(dt) {
  still = speed > 0 ? 0 : still + dt;
  if ((message -= dt) > 0) return;
  message = 0;
  const text = guidance();
  if ($("#message").textContent !== text) $("#message").textContent = text;
}

/** 実際に効いている段数。ATS が動作中なら、ハンドルより強いブレーキになる。 */
const acting = () => (run.back ? 0 : ats.braking ? Math.min(-ats.level, notch - NEUTRAL) : notch - NEUTRAL);

/** オーバーランしたあと、停止位置までゆっくり下がる。非常ブレーキにすると、その場で止まる。 */
function backUp(dt) {
  const rest = position - stations[next].at, top = notch === 0 ? 0 : Math.min(12, Math.max(0.8, 3.6 * Math.sqrt(2 * 0.3 * rest)));
  force = 0;
  speed = notch === 0 ? Math.max(0, speed - 5 * dt) : Math.min(top, speed + 1.5 * dt);
  position -= Math.min(rest, (speed / 3.6) * dt);
  if (position - stations[next].at > 0.02) return;
  speed = 0;
  run.back = false;
}

function drive(dt) {
  const backing = run.back;
  if (backing) {
    backUp(dt);
    if (run.back) return;
  }
  watchSpeed();
  const level = backing ? -4 : acting(); // 下がり終えた瞬間は、ブレーキで止めておく
  const { pull, brake, knee, drag: air } = mode ?? PLAIN;
  let wanted = 0;
  if (level > 0 && doors.phase !== "closed") wanted = 0; // ドアが開いている間は動かない
  else if (level > 0) wanted = pull * (level / 5) * Math.min(1, knee / Math.max(speed, 1));
  else if (level === -9) wanted = -5 * brake;
  else if (level < 0) wanted = 4.2 * brake * (level / 8);
  force += (wanted - force) * Math.min(1, dt * 2.5); // 効き始めの遅れ
  const drag = speed > 0 ? 0.05 + 0.000016 * air * speed * speed : 0;
  const before = speed;
  speed = Math.min(Math.max(mode?.top ?? (ats.off ? TOP_SPEED.off : Math.max(TOP_SPEED.on, line.limit + 10)), before), Math.max(0, speed + (force - drag) * dt));
  position += ((before + speed) / 2 / 3.6) * dt;
  watchRun(before);
  // 川崎の先は車止め。先頭の連結器が当たる所で止まる。登戸の先は、線路のデータがある所まで
  const edge = line.edges[way], bumped = position >= edge;
  if (bumped) {
    if (speed > 0) {
      say(line === nambu && way > 0 ? "車止めに当たりました" : "この先へは進めません");
      run.jolt = 9;
    }
    position = edge;
    speed = force = 0;
  }

  const station = stations[next], end = next === stations.length - 1;
  const rest = station.at - position;
  if (!arrived && speed === 0 && Math.abs(rest) < 5) {
    arrived = true;
    setDoors("opening");
    const gap = Math.abs(rest);
    say(`${end && line.ends ? `終点、${station.name}です` : `${station.name}に到着`}${run.helped ? `（${run.over ? `オーバーラン ${run.over.toFixed(1)} m` : `ずれ ${gap.toFixed(1)} m`}）` : `　${judge(gap)}`}`, 8);
  } else if (!arrived && speed === 0 && rest <= -5 && (end || rest > -OVERRUN)) { // オーバーラン。少し待って、停止位置まで下がる
    if (!run.over) {
      run.over = -rest;
      say(`オーバーラン ${run.over.toFixed(1)} m　${station.name}の停止位置まで下がります`, 6);
      sound.speak("停止位置を直します。ご注意ください。", true);
    }
    if (still > 2.5 && level <= 0) run.back = true;
  } else if (!end && (arrived ? rest < -8 || speed > 8 : rest < -OVERRUN || (rest < -25 && level > 0))) { // 加速するまでは、まだ通過としない
    if (!arrived) {
      say(run.over ? `${station.name}をオーバーランし、そのまま発車しました` : `${station.name}を通過しました`);
      if (!run.helped) marks.push(run.over ? Object.assign([0, 0, 0], { over: true }) : PASSED);
    }
    run = newRun();
    arrived = announced = nearing = false;
    next++;
  }

  // 発車して少し走ったら、次の駅を案内する
  const coming = stations[next];
  if (coming && !arrived && !announced && position - stations[next - 1].at > 110) {
    announced = true;
    const last = line.ends && next === stations.length - 1;
    const phrase = (name) => `次は${last ? "終点、" : ""}${name}、次は${last ? "終点、" : ""}${name}。お出口は${coming.open === "left" ? "左" : "右"}側です。`;
    sound.speak(phrase(READINGS[coming.name]), Boolean(mode)); // 速いモードでは、前の駅の案内を切り上げる
  }
  // 駅に近づいたら、到着を案内する
  if (coming && !arrived && !nearing && speed > 0 && coming.at - position < NEARING) {
    nearing = true;
    const phrase = (name) => `まもなく、${name}、${name}です。`;
    if (speed < 150) sound.speak(phrase(READINGS[coming.name])); // それより速ければ通過する
  }
}

// ---------- 計器 ----------
let desk = new Desk(stations, line.limit, warp);
function showGauges(dt, crossing) {
  const voice = doors.phase === "announce" || Boolean(window.speechSynthesis?.speaking);
  desk.update(dt, { speed, level: acting(), ats, position, next, arrived, doorsOpen: doors.phase !== "closed", voice, crossing, seconds: clock });
  desk.count(town.real, town.made);
}

let busy = false; // 移った先の街を作っている間は、画面を進めない
function turnTo(value) {
  way = line.signals.way = value;
  stations = course(way);
  desk = new Desk(stations, line.limit, warp, way, line === nambu ? undefined : line);
  desk.setMode(mode);
  if (!ats.off) ats.pattern = line.limit;
  line.train?.turn();
  showRoute();
}
/** 進む向きを変え、始発駅から始める。 */
function setWay(value) {
  if (busy) return;
  turnTo(value);
  return warp(0, `${stations[0].name}発、${bound()}行きです`);
}
/** メニューの路線と向きのボタンを、いまの運転に合わせる。 */
function showRoute() {
  const names = line.lines.stations.map((t) => t.name);
  for (const b of document.querySelectorAll("[data-line]")) b.setAttribute("aria-pressed", b.dataset.line === line.id);
  for (const b of document.querySelectorAll("[data-way]")) {
    const own = Number(b.dataset.way);
    b.textContent = own > 0 ? `${names[0]} → ${names.at(-1)}` : `${names.at(-1)} → ${names[0]}`;
    b.setAttribute("aria-pressed", own === way);
  }
}
function changeLine(chosen) {
  if (line.train) line.train.root.visible = false;
  line = chosen;
  cabin.cars = line.train?.cars ?? [];
  cabin.stock = line.stock;
  views.behind.position[2] = 28 - half() * 2; // 編成の後ろの端から見る
}
/** 運転する路線を変え、始発駅から始める。 */
async function setLine(id) {
  if (busy || line.id === id) return;
  const chosen = [nambu, ...rides].find((v) => v.id === id);
  if (chosen.coming && !chosen.train) { // 車両がまだ届いていない
    busy = true;
    reopen("車両を受け取っています");
    await chosen.coming;
    busy = false;
  }
  if (view === "walk") setView("cab");
  changeLine(chosen);
  if (view !== "cab") setView(view);
  return setWay(1);
}
/** 電車を、駅 index に着いた所へ置く。 */
function arriveAt(index) {
  next = index;
  position = stations[index].at;
  speed = force = 0;
  arrived = true;
  clock = desk.plan[index].arrive - START; // 移った駅の時刻表に合わせる
  warned = ats.slowed = -Infinity;
  run = newRun(true);
  marks = [];
  announced = nearing = ats.braking = ats.slowing = ats.stopping = ats.catching = ats.near = auto.braking = auto.coasting = false;
  steer(NEUTRAL);
  window.speechSynthesis?.cancel();
  others.reset(index, line === nambu ? way : 1, stations);
  if (mode || line !== nambu) others.lead = null;
}
/** 路線図で選んだ駅へ移り、到着した所から始める。 */
async function warp(index, text) {
  if (busy) return;
  busy = true;
  arriveAt(index);
  reopen(`${stations[index].name}へ移動しています`);
  placeWorld();
  if (line.train) placeCars();
  if (view === "walk") walker.ride = null;
  if (view === "walk") walker.at.copy(platformSpot(stations[index].station, ownTrack()));
  await prepare(0);
  if (view === "walk") {
    if (auto.on) setAuto(false);
    putWalker(platformSpot(stations[index].station, ownTrack()));
  }
  busy = false;
  finish();
  setDoors("opening");
  say(text ?? (index === stations.length - 1 && line.ends ? `終点、${stations[index].name}です` : `${stations[index].name}に移動しました`));
}

/** 増えなくなるまで update を呼び、items をそろえる。 */
const fill = (from, to, label, count, items, update) => gradually(from, to, label, count, () => { const before = items.size; update(); return items.size > before; });
/** いまの位置の周りの街を、画面を止めずに作る。start は、始めたときの進み具合。 */
async function prepare(start) {
  const part = (t) => start + (0.94 - start) * t, at = focus(), reach = sightNow(), behind = at.free ? SIGHT : undefined;
  const build = () => { town.update(at.s, 1, behind, reach, way); halts.update(at.here); };
  while (halts.update(at.here)) await stage(part(0), "街と駅を作っています");
  town.update(at.s, 0, behind, reach, way); // 先に、離れた所の街を片付ける。作るのと同時だと数が増えず、fill が途中で終わる
  await fill(part(0), part(0.5), "街と駅を作っています", 57, town.chunks, build);
  await gradually(part(0.5), part(0.6), "街と駅を作っています", 45, () => { build(); return [...town.platforms.values()].some((p) => p.userData.later); });
  await fill(part(0.6), part(0.7), "地面と草木を敷いています", 70, land.tiles, () => land.update(at.here, 1, reach));
  await fill(part(0.7), part(0.73), "地面と草木を敷いています", 80, grass.cells, () => grass.update(at.ahead(40), 1));
  let woods = 12;
  await gradually(part(0.73), part(0.78), "地面と草木を敷いています", woods, () => { forest.update(at.ahead(150), 1); return --woods > 0; });
  await fill(part(0.78), part(0.85), "景色を整えています", 26, yards.chunks, () => yards.update(at.s, at.free, way));
  shown = at.here;
  await stage(part(0.86), "景色を整えています", () => showAround(at, reach));
  await townLight.ready(at.here);
}

/** 重い環境では画質を1段ずつ下げ、余裕が続けば戻す。下げても速くならないとき（ブラウザ側の上限など）は元に戻す。 */
const pace = { from: 0, frames: 0, before: 0, good: 0, raises: 0, fixed: false };
function watchPace(now) {
  if (document.hidden || now - pace.from > 4000) Object.assign(pace, { from: now, frames: 0, before: 0 });
  pace.frames++;
  if (now - pace.from < 2500) return;
  const fps = (pace.frames * 1000) / (now - pace.from);
  Object.assign(pace, { from: now, frames: 0 });
  if (pace.fixed || clock < 5 || fps < 8) return; // 8 未満は、裏のタブで間引かれているだけ
  const before = pace.before;
  pace.before = 0;
  if (before && fps < before * 1.1) {
    pace.fixed = true;
    setGrade(grade - 1);
    return;
  }
  pace.good = fps > 55 ? pace.good + 1 : 0;
  if (fps < 38 && grade < GRADES.length - 1) {
    pace.before = fps;
    setGrade(grade + 1);
  } else if (pace.good >= 6 && grade > 0 && pace.raises < 2) { // 行ったり来たりしないよう、戻すのは2回まで
    pace.good = 0;
    pace.raises++;
    setGrade(grade - 1);
  }
}

// ---------- 左上の場所 ----------
let told = 0, fading = 0;
const label = $("#place"), [placeName, placeTown] = label.children;
/** いる所の駅か町を、変わったときに3秒だけ出す。外から見る視点では、見ている点の場所にする。 */
function showPlace() {
  let p = view === "walk" ? walker.at : spot(position);
  if (view !== "walk" && view !== "cab") p = eye.copy(controls.target).sub(world.position).applyAxisAngle(UP, -world.rotation.y);
  const town = places.at(p.x, p.z), station = [line, nambu, ...rides].map(({ route, lines }) => {
    const s = route.nearest(p.x, p.z), q = route.at(s);
    return Math.hypot(p.x - q.x, p.z - q.z) < 70 && lines.stations.find((t) => Math.abs(t.middle - s) < 130);
  }).find(Boolean), first = station ? `${station.name}駅` : town, second = station ? town : "";
  if (placeName.textContent === first && placeTown.textContent === second) return;
  placeName.textContent = first;
  placeTown.textContent = second;
  label.classList.add("on");
  clearTimeout(fading);
  fading = setTimeout(() => label.classList.remove("on"), 3000);
}

/** ドアの上の画面に、次の駅と着くまでの分を出す。 */
function showGuide() {
  const { heads } = line;
  if (!heads) return;
  heads.show(Boolean(walker.ride));
  if (!walker.ride) return;
  const { plan } = desk, from = stations[Math.max(0, next - 1)].at, rest = arrived ? 0 : THREE.MathUtils.clamp((stations[next].at - position) / Math.max(1, stations[next].at - from), 0, 1) * (plan[next].arrive - plan[Math.max(0, next - 1)].leave);
  heads.update({ stations, at: next, stopped: arrived, soon: nearing, way, car: walker.ride.car + 1, seconds: clock, time: clockText(START + clock).slice(0, -3), minutes: (i) => (rest + plan[i].arrive - (arrived ? plan[next].leave : plan[next].arrive)) / 60 });
}

// ---------- 歩いている人の周り ----------
let map = null;
function showMap() {
  if (!map) {
    const seen = new Set(), named = [nambu, ...rides].flatMap(({ route, lines }) => lines.stations.map((t) => ({ name: t.name, ...route.at(t.middle) }))).filter((t) => !seen.has(t.name) && seen.add(t.name));
    map = new Minimap($("#minimap"), { route, buildings, roads: roads.roads, water: rivers, layout, chains: overpasses.chains, city, streets: suburbs, stations: named });
  }
  const { ride } = walker, p = ride ? cabin.toMap(ride.car, new THREE.Vector3(ride.at.x, 0, ride.at.z)) : walker.at;
  map.update(p, walker.yaw);
}
/** 降りて歩いている人に聞こえる音。電車も踏切も車も、人からの距離と向きで決まる。 */
function listen() {
  const { x, z } = walker.at, near = (d, reach) => 1 / (1 + (d / reach) ** 2);
  const pan = (p) => { const dx = p.x - x, dz = p.z - z, l = Math.hypot(dx, dz) || 1; return (Math.min(1, l / 6) * 0.85 * (dz * Math.sin(walker.yaw) - dx * Math.cos(walker.yaw))) / l; };
  const from = (cars) => cars.reduce((best, p) => { const far = Math.max(0, Math.hypot(p.x - x, p.z - z) - 9); return far < best.far ? { far, x: p.x, z: p.z } : best; }, { far: 1e4, x, z });
  const own = from(Array.from({ length: line.cars }, (_, i) => spot(position - (i + 0.5) * line.stock.long)));
  // ほかの列車。速いほど、近いほど大きい
  const trains = [...rails.near, ...others.list.flatMap((t) => Array.from({ length: 6 }, (_, i) => ({ ...beside(route, t.center - 50 + i * 20, t.way > 0 ? 0 : lines.downAt(t.center)), v: t.speed })))];
  let passing = 0, source = null;
  for (const p of trains) {
    const loud = Math.min(1, p.v / 28) * near(Math.max(0, Math.hypot(p.x - x, p.z - z) - 9), 16);
    if (loud > passing) { passing = loud; source = p; }
  }
  // 鳴っている踏切のうち、いちばん近いもの
  const bell = [crossings, ...rides.map((r) => r.crossings)].flatMap((c) => c.list).filter((c) => c.closed && c.group.visible).map((c) => ({ x: c.x, z: c.z, far: Math.hypot(c.x - x, c.z - z) })).sort((a, b) => a.far - b.far)[0];
  const street = streetcars.noise(x, z);
  return {
    passing, crossing: bell ? Math.max(1, bell.far) : 1e6,
    ears: {
      near: { run: near(own.far, 12), door: near(own.far, 11), melody: near(own.far, 38), speech: near(own.far, 38), horn: near(own.far, 90), cab: 0 },
      street: street.loud, pans: { passing: source ? pan(source) : 0, crossing: bell ? pan(bell) : 0, street: street.at ? pan({ x: street.at[0], z: street.at[1] }) : 0 },
    },
  };
}

// ---------- 毎フレーム ----------
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
let last = 0;
function frame(now) {
  if (busy) return void (last = now);
  if (gallery?.on) { // 車両モデル一覧を見ている間は、街を止める
    gallery.draw(Math.min(0.1, (now - last) / 1000));
    return void (last = now);
  }
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  clock += dt;
  const before = position;
  if (view !== "walk") readMascon();
  runAuto(dt);
  drive(dt);
  runDoors(dt);
  const own = line === nambu, crossing = own ? way * town.nearestCrossing(way * position) : way * line.nearestCrossing(way * position);
  const time = 36000 + clock, at = focus(), reach = sightNow();
  light.range(reach, view === "cab" ? 0.2 : view === "walk" ? 0.12 : THREE.MathUtils.clamp(roam.height * 0.01, 0.2, 20));
  others.update(position, time, dt, at.s);
  // すれ違う列車の風切り音。運転台の横を編成が通り過ぎる間だけ大きくなる
  const passing = (own ? others.list : line.oncoming ?? []).reduce((most, t) => {
    const gap = Math.max(0, Math.abs(way * t.center - (position - half())) - half()); // 自分の編成の横から離れた距離
    return t.way === -way ? Math.max(most, Math.min(1, (t.speed + speed / 3.6) / 45) / (1 + (gap / 14) ** 2)) : most;
  }, 0);
  sound.update({ speed: Math.min(speed, 120 + Math.max(0, speed - 120) * 0.2), force, position, moved: position - before, dt, crossing, passing, ...(view === "walk" && !walker.ride ? listen() : {}), scooter: walker.riding ? walker.pace : null });
  town.minutes = time / 60;
  showAround(at, reach);
  rails.update(at.here, time, reach, own ? null : line.path(way));
  signals.update(at.s, own ? [...others.list, { center: way * (position - half()), way }] : others.list);
  crossings.update(at.s, dt, own ? [...others.list, { head: way * position, way }] : others.list);
  /** 自分の電車が停まっていて、ドアを開けているホームか。 */
  const opened = (station, track) => track === ownTrack() && station === stations[next]?.station && arrived && doorsOpen();
  for (const ride of rides) ride.update(at.here, dt, time, ride === line ? { center: way * (position - half()), way, half: half() } : null, opened);
  ramps.update();
  fences.update(at.here);
  shops.update(at.here, view === "walk" ? walker.at : null, now);
  streetcars.update(at.ahead(60), dt, sight(), at.here); // 踏切の開閉が決まってから動かす
  moveDoors(dt);
  escalators.update(dt);
  gates.update(at.s, dt, (station, track) => opened(station, track) || others.openings.has(`${station.name} ${track}`));
  placeWorld();
  if (view !== "cab") placeCars();
  if (view === "cab") {
    const shake = calm ? 0 : Math.min(1, speed / 80) * 0.008;
    const [x, y, z] = views.cab.position;
    camera.position.set(x + Math.sin(position * 0.21) * shake, y + Math.sin(position * 0.5) * shake, z);
  } else if (view === "walk") {
    world.updateMatrixWorld();
    turnstiles.update(dt, walker.ride ? null : walker.at, walker.velocity);
    walker.update(dt, now);
    leaveByGate();
    takeLift();
    showMap();
    showDeeds();
    showGuide();
  } else roam.update();
  hideDesk();
  { const group = town.platforms.get(lines.stations.indexOf(kawasaki)), near = view !== "cab" && Math.hypot(at.here.x - group?.position.x, at.here.z - group?.position.z) < 340; for (const o of group?.userData.deep ?? []) o.visible = near; } // 地下街は、近くだけ描く
  town.hide(camera);
  showMessage(dt);
  if (now - told > 300) { told = now; showPlace(); if (view === "walk") watchStation(); }
  light.update(clock, world.rotation.y);
  townLight.update(at.here, world, camera);
  showGauges(dt, crossing);
  post.render();
  watchPace(now);
}

// ---------- 走り出す前の準備 ----------
await stage(0.56, "車両を受け取っています");
const gltf = await model;
if (gltf) await dressTrains(gltf);
setNotch(NEUTRAL);
setView("cab");
placeWorld();
await prepare(0.58);
await stage(0.94, "空と街の色を整えています");
await Promise.race([Promise.all([light.ready, surfaces]), new Promise((done) => setTimeout(done, 6000))]); // 通信が遅いときは、先に進む
const pictures = new Set(); // 絵を GPU へ送っておく
scene.traverse(({ material }) => { for (const m of [material ?? []].flat()) for (const map of Object.values(m)) if (map?.isTexture && !map.isRenderTargetTexture && !map.isDepthTexture && map.image && map.image.complete !== false) pictures.add(map); });
const queue = [...pictures];
await gradually(0.94, 0.95, "光と影を整えています", queue.length, () => { if (queue.length) renderer.initTexture(queue.pop()); return queue.length > 0; });
await stage(0.95, "光と影を整えています");
renderer.setRenderTarget(post.color); // 実際に描くときと同じ条件で、描き方を先に用意する
await renderer.compileAsync(scene, camera);
renderer.setRenderTarget(null);
await stage(0.98, "まもなく発車します", () => { last = performance.now(); frame(last); });
say(gltf ? "登戸発、川崎行きです。Z で加速、Q でブレーキです" : "車両を読み込めませんでした。通信を確かめて、開き直してください");
last = performance.now();
renderer.setAnimationLoop(frame);
finish();
city.load().then((ready) => { if (ready) { shops.settle(); land.refresh(forest.yield()); overpasses.extend(); return suburbs.load(); } }); // 外側の街は、走り出してから読む
if (gltf) for (const ride of rides) if (ride.model) ride.coming = fetchTrain(ride);
if (gltf) fetchGreen().then(fetchExpress);
