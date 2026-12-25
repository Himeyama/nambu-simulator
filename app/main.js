import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { SIGHT, setupLight, tuneTrain } from "./light.js?v=35";
import { Buffers } from "./buffers.js?v=35";
import { Cars } from "./cars.js?v=35";
import { Clearance } from "./clear.js?v=35";
import { Crossings } from "./crossings.js?v=35";
import { clockText, Desk, START } from "./desk.js?v=35";
import { Forest } from "./forest.js?v=35";
import { Ground } from "./ground.js?v=35";
import { Grass } from "./grass.js?v=35";
import { Lines } from "./lines.js?v=35";
import { doorways, Gates } from "./gates.js?v=35";
import { build, fail, finish, gradually, stage } from "./loading.js?v=35";
import { Mascon } from "./mascon.js?v=35";
import { Lots } from "./lots.js?v=35";
import { Overpasses } from "./overpasses.js?v=35";
import { People } from "./people.js?v=35";
import { Post } from "./post.js?v=35";
import { Props } from "./props.js?v=35";
import { Rails } from "./rails.js?v=35";
import { Roam } from "./roam.js?v=35";
import { loadRoute } from "./route.js?v=35";
import { MATERIALS, Town } from "./scenery.js?v=35";
import { Signals } from "./signals.js?v=35";
import { Signs } from "./signs.js?v=35";
import { CHANNELS, Sound } from "./sound.js?v=35";
import { Site } from "./site.js?v=35";
import { buildStation } from "./stations.js?v=35";
import { shadow, Traffic } from "./trains.js?v=35";
import { Utility } from "./utility.js?v=35";
import { Water } from "./water.js?v=35";
import { Yards } from "./yards.js?v=35";

const $ = (selector) => document.querySelector(selector);
const FRONT_Z = 60; // 編成の先頭の位置（編成の中心が原点）
const SPEED_LIMIT = 95;
const TOP_SPEED = { on: 110, off: 120 }; // 出せる速さの上限 (km/h)。ATS を切ると、E233系の設計最高速度まで出せる
// 速さだけを変える遊びのモード。top は最高速度 (km/h)、pull は加速、brake はブレーキの強さ、knee はここから加速が鈍る速さ、drag は走行抵抗の割合
const MODES = {
  shinkansen: { label: "新幹線モード", top: 300, pull: 4.5, brake: 1.2, knee: 240, drag: 0.4 }, // のぞみの最高速度
  linear: { label: "リニアモード", top: 500, pull: 9, brake: 2.2, knee: 420, drag: 0.25 }, // 中央新幹線の計画の最高速度
};
const PLAIN = { pull: 2.6, brake: 1, knee: 42, drag: 1 };
let mode = null; // 選んでいるモード
const HALF = 60; // 編成の長さの半分

// 登戸発・川崎行き。middle はホーム中央、at は先頭の停止位置の距離程 (m)
const READINGS = { 登戸: "のぼりと", 宿河原: "しゅくがわら", 久地: "くじ", 津田山: "つだやま", 武蔵溝ノ口: "むさしみぞのくち", 武蔵新城: "むさししんじょう", 武蔵中原: "むさしなかはら", 武蔵小杉: "むさしこすぎ", 向河原: "むかいがわら", 平間: "ひらま", 鹿島田: "かしまだ", 矢向: "やこう", 尻手: "しって", 川崎: "かわさき" };
// 車両は、沿線の準備と並行して受け取る
const model = new GLTFLoader().loadAsync("e233-nambu-6cars.glb").catch((error) => { console.error(error); });
await stage(0.04, "沿線のデータを受け取っています");
const { route, buildings, roads, props, lines: layout, traffic: streets, water: rivers, terrain, overpasses: bridges, roofs } = await loadRoute().catch((error) => {
  fail("沿線のデータを読み込めませんでした。通信を確かめて、開き直してください");
  throw error;
});
const lines = new Lines(layout, route.stations.map(([name, middle]) => ({ name, middle, at: middle + HALF })));
const { stations } = lines;
const clear = new Clearance(route, lines, [...layout.tracks, layout.tail]); // 線路の上に物を置かないための判定

// ---------- 画面 ----------
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.2, SIGHT); // これより遠くは、かすみに溶け込んで見えない
const light = setupLight(renderer, scene, camera);
const post = new Post(renderer, scene, camera);

// 編成の先頭を画面の決まった位置に置き、街のほうを動かす
const world = new THREE.Group();
scene.add(world);
const water = new Water(rivers);
const land = await build(0.1, 0.17, "地面と道路を並べています", roads.roads.length, new Ground(world, roads, water, clear, terrain, stations.map(({ middle }) => route.at(middle))));
const lots = await stage(0.17, "地面と道路を並べています", () => new Lots(world, terrain, route, stations)); // 取り壊しの跡地と運動場
const overpasses = await stage(0.18, "地面と道路を並べています", () => new Overpasses(world, bridges, { route, lines, terrain, water, clear, land })); // 線路をまたぐ高架の道路
/** (x, z) の地面から low〜high (m) の高さの物が、radius 以内を通る車両に当たるか。 */
const strikes = (x, z, low, high, radius) => { const y = terrain.at(x, z); return clear.hit(x, z, y + low, y + high, radius); };
const dry = ([x, z]) => !water.at(x / 10, z / 10) && !strikes(x / 10, z / 10, -0.6, 3, 2.4) && !overpasses.over(x / 10, z / 10, 2) && !lots.has(x / 10, z / 10); // 川と線路の上には木や車を置かない
const greens = await stage(0.2, "草木を並べています", () => new Props(world, { trees: props.trees.filter(dry), cars: props.cars.filter(dry) }, terrain));
const grass = await stage(0.2, "草木を並べています", () => new Grass(world, terrain, (x, z) => !land.onRoad(x, z, 0.5) && !water.at(x, z) && !strikes(x, z, -0.6, 1, 3.4) && !overpasses.over(x, z) && !lots.has(x, z)));
const forest = await stage(0.2, "草木を並べています", () => new Forest(world, { terrain, route, buildings, cars: props.cars }, greens, (x, z) => !land.onRoad(x, z, 2) && !water.at(x, z) && !strikes(x, z, -0.6, 12, 5) && !overpasses.over(x, z, 3) && !lots.has(x, z))); // 山を埋める木
const parked = new Set(props.cars.map(([x, z]) => `${Math.round(x / 30)},${Math.round(z / 30)}`)); // 止めてある車のある 3 m のマス目
const yards = await stage(0.22, "草木を並べています", () => new Yards(world, { route, buildings, lines, terrain }, (x, z) => land.onRoad(x, z, 0.4) || water.at(x, z) || strikes(x, z, -0.6, 2, 3.4) || overpasses.over(x, z, 1.5) || lots.has(x, z) || parked.has(`${Math.round(x / 3)},${Math.round(z / 3)}`))); // 建物の敷地と塀
const crossings = await stage(0.23, "踏切と標識を並べています", () => new Crossings(world, route, lines, roads.roads, clear));
const gates = await stage(0.24, "踏切と標識を並べています", () => new Gates(world, route, lines)); // ホームドア
const buffers = new Buffers(world, route, layout);
const signs = await stage(0.24, "踏切と標識を並べています", () => new Signs(world, route, stations, SPEED_LIMIT));
const signals = new Signals(world, route, lines);
const rails = await build(0.25, 0.47, "並走する線路を並べています", 5400, new Rails(world, { ...layout, tracks: [...layout.tracks, layout.tail] }, clear, water, terrain, (x, z) => land.hasRoad(x, z))); // 並行・交差するほかの路線
const others = await stage(0.47, "並走する線路を並べています", () => new Traffic(world, route, lines)); // 南武線のほかの列車
const streetcars = await stage(0.48, "車と人を並べています", () => new Cars(world, streets, crossings, { shapes: greens.shapes.cars, paint: greens.paint, trim: greens.trim }, (x, z) => strikes(x, z, -0.6, 1.5, 1.2), terrain, overpasses));
others.reset(0);
light.adopt(...Object.values(MATERIALS), ...land.materials, ...greens.materials, ...grass.materials, ...signs.materials, ...crossings.materials, ...gates.materials, ...signals.materials, ...rails.materials, ...streetcars.materials, ...buffers.materials, ...lots.materials, ...overpasses.materials, ...yards.materials);
const town = await stage(0.52, "車と人を並べています", () => new Town(world, route, buildings, lines, land, buildStation, clear, water, crossings, terrain, roofs, overpasses));
const site = await stage(0.52, "車と人を並べています", () => new Site({ route, lines, buildings, roads: roads.roads, props, streets, layout, clear, water, overpasses, lots, crossings, terrain, streetcars, land })); // 人や電柱を立ててよい所
const people = await stage(0.54, "車と人を並べています", () => new People(world, site));
const utility = await stage(0.55, "車と人を並べています", () => new Utility(world, site)); // 電柱と電線
light.adopt(...people.materials, ...utility.materials, town.skyline.material);

let position = stations[0].at; // 先頭の距離程 (m)
const UP = new THREE.Vector3(0, 1, 0);
/** 距離程 s の点を、画面の座標で返す。 */
function onScreen(s) {
  const { x, z, h } = route.at(s);
  return new THREE.Vector3(x, h, z).applyAxisAngle(UP, world.rotation.y).add(world.position);
}
function placeWorld() {
  const { x, z, h } = route.at(position);
  world.rotation.y = -route.angle(position);
  world.position.set(-x, -h, -z).applyAxisAngle(UP, world.rotation.y);
  world.position.z += FRONT_Z;
}

/** 各車両を、2つの台車の位置に合わせて線路に沿わせる。 */
const cars = [];
// 開いたドアの奥に見える、明るい車内
const doorsOf = []; // 各車両のドアを開け閉めする関数
const tilt = new THREE.Euler(0, 0, 0, "YXZ");
function placeCars() {
  cars.forEach(({ node, base }, i) => {
    const middle = position - 10 - i * 20;
    const front = onScreen(middle + 7), rear = onScreen(middle - 7);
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
controls.enableDamping = true;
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
let train;

function setView(name) {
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
  camera.lookAt(controls.target);
  if (train) train.visible = !cab;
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
/** 運転台から見える向きと広さ。ほかの視点では、あらゆる向きが見えるので null。 */
function sight() {
  if (view !== "cab") return null;
  const { x, z } = route.at(position), a = route.angle(position);
  return { x, z, ux: Math.sin(a), uz: Math.cos(a), spread: Math.tan((camera.fov * Math.PI) / 360) * camera.aspect };
}
/**
 * 景色を描く中心。運転台では電車の前方。ほかの視点では、カメラと見ている点の中間に合わせ、マウスで電車から離れても周りを描く。
 * s はいちばん近い線路の距離程、here・ahead は地図の上の点。free は、前後のどちらも見える視点か。
 */
const eye = new THREE.Vector3();
function focus() {
  if (view === "cab") return { s: position, here: route.at(position - 40), ahead: (d) => route.at(position + d), free: false };
  eye.addVectors(camera.position, controls.target).multiplyScalar(0.5).sub(world.position).applyAxisAngle(UP, -world.rotation.y);
  const here = { x: eye.x, z: eye.z };
  return { s: route.nearest(eye.x, eye.z), here, ahead: () => here, free: true };
}
const FARTHEST = 12000; // 空高くから見える距離 (m)
/** 見える距離。高く上がるほど遠くまで見える。 */
const sightNow = () => (view === "cab" ? SIGHT : THREE.MathUtils.clamp(SIGHT + (roam.height - 40) * 26, SIGHT, FARTHEST));
let shown = null; // 前のフレームで描いた中心
/** 中心 at の周りの地面と街をそろえる。視点を切り替えて遠くへ飛んだときは、近くをまとめて作る。 */
function showAround({ s, here, ahead, free }, reach) {
  const jumped = shown && Math.hypot(shown.x - here.x, shown.z - here.z) > 300;
  shown = here;
  town.update(s, jumped ? 10 : 1, free ? SIGHT : undefined, reach);
  land.update(here, jumped ? 999 : undefined, reach);
  overpasses.update(here, reach);
  yards.update(s, free);
  grass.update(ahead(40), jumped ? 999 : undefined);
  greens.update(ahead(150), SIGHT);
  forest.update(ahead(150), jumped ? 12 : undefined);
  people.update(here, town.platforms);
  utility.update(ahead(100));
  signs.update(s);
  buffers.update(s);
}
for (const b of document.querySelectorAll("[data-view]")) b.onclick = () => setView(b.dataset.view);
$("#spin").onclick = () => {
  const on = !controls.autoRotate;
  if (on && view === "cab") setView("sky");
  setSpin(on);
};

/** 受け取った車両を、自分の電車とほかの列車に使う。 */
async function dressTrains(gltf) {
  train = gltf.scene;
  for (let i = 1; i <= 6; i++) {
    const node = train.getObjectByName(`Car${i}`);
    const base = node.quaternion.clone();
    cars.push({ node, base });
  }
  train.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = false; // 影は、見えない箱に任せる
    o.receiveShadow = true;
    tuneTrain(o.material, scene);
    light.adopt(o.material);
    for (const map of [o.material.map, o.material.emissiveMap]) if (map) map.anisotropy = renderer.capabilities.getMaxAnisotropy();
  });
  const lamp = (color) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2) });
  await stage(0.56, "車両を組み立てています");
  others.dress(train, { down: [lamp("#fff3d6"), lamp("#ff2418")] });
  await stage(0.57, "車両を組み立てています");
  light.adopt(...rails.dress(train, route)); // 並走する E233系
  for (const { node, base } of cars) {
    const frame = new THREE.Group();
    frame.quaternion.copy(base).invert();
    node.add(frame);
    shadow(frame);
    doorsOf.push(doorways(node, base));
  }
  train.visible = view !== "cab";
  scene.add(train);
}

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
addEventListener("keyup", (e) => { if (e.code === "KeyF") honk(false); });
addEventListener("blur", () => honk(false));

addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || $("#licenses").open) return;
  if (e.key.startsWith("Arrow") && e.target.closest?.("#mixer")) return; // 音量のつまみを矢印キーで動かせるようにする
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
  town.reset();
  town.update(focus().s, 99);
  say("街の色を変えました");
};

// ブラウザの決まりで、音は最初の操作のあとに鳴り始める
async function setSound(on) {
  $("#sound").setAttribute("aria-pressed", on);
  $("#sound").textContent = on ? "♪ 音 オン" : "♪ 音 オフ";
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
$("#show-licenses").onclick = () => { openPopup(null); $("#licenses").showModal(); };
$("#licenses").onclick = (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }; // 枠の外を押したら閉じる
$("#auto").onclick = () => { openPopup(null); setAuto(!auto.on); };
$("#ats-off").onclick = () => { openPopup(null); setAts(ats.off && !mode); };
for (const name of Object.keys(MODES)) $(`#${name}`).onclick = () => { openPopup(null); setMode(mode === MODES[name] ? null : MODES[name]); };

// ---------- ドア ----------
// 到着 → プシュー・キンコン×3で開く → 「駅名、駅名」 → 発車メロディー×2 → キンコン×3 と同時に閉まる → 閉まりきったら発車できる
const doors = { phase: "waiting", time: 0 };
const LENGTHS = { opening: [3.2, 1], announce: [1, 2], melody: [0.5, 2], closing: [2.4, 2.4] }; // [音あり, 音なし] の秒数。駅名とメロディーは、音ありなら流し終わるまで待つ
const ANNOUNCE_MAX = 10; // 読み上げの終わりを検知できないときに打ち切る秒数
const BEFORE = { announce: [25, 4.4], melody: [2.4, 2.4] }; // [音あり, 音なし] 発車時刻の何秒前に次へ進むか
const WAIT_MAX = 40; // 早く着きすぎたときは、発車時刻のこの秒数前まで時計を進める
const FOLLOWING = { opening: "announce", announce: "melody", melody: "closing", closing: "closed" };
function setDoors(phase) {
  if (doors.phase === "waiting" && phase === "announce") clock = 0; // 操作が始まるまでの時間は数えない
  doors.phase = phase;
  doors.time = 0;
  if (phase !== "melody") sound.stopMelody();
  if (phase === "opening") sound.doorOpen();
  if (phase === "announce") {
    const { name } = stations[next];
    sound.speak(`${READINGS[name]}、${READINGS[name]}。`, true);
  }
  if (phase === "melody") sound.playMelody(2);
  if (phase === "closing") {
    sound.doorChime();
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
  const side = stations[Math.min(next, stations.length - 1)].open === "left" ? 1 : -1;
  for (const open of doorsOf) open(side, doorWidth);
}
/** 発車時刻までの秒数。時刻を過ぎたら 0。速いモードでは時刻を待たない。 */
const untilLeave = () => (mode ? 0 : Math.max(0, desk.plan[next].leave - START - clock));
function runDoors(dt) {
  if (doors.phase === "closed" || doors.phase === "waiting") return;
  if (next >= stations.length - 1 && arrived && doors.phase !== "opening") return; // 終点では開けたまま
  doors.time += dt;
  if (doors.phase === "closing" && doorWidth > 0) return; // 閉まりきるまでは発車できない
  const quiet = sound.ready ? 0 : 1;
  if (doors.time <= LENGTHS[doors.phase][quiet] || stillPlaying()) return;
  if (BEFORE[doors.phase]) {
    clock += Math.max(0, untilLeave() - WAIT_MAX);
    if (untilLeave() > BEFORE[doors.phase][quiet]) return;
  }
  setDoors(FOLLOWING[doors.phase]);
}
/** 駅メロの途中で加速側に入れたら、メロディーを切り上げて閉める。発車時刻より前には閉めない。 */
function hurryDoors() {
  if (doors.phase === "closed" || (next >= stations.length - 1 && arrived)) return;
  const early = untilLeave() - BEFORE.melody[0];
  if (early > 0 && BEFORE[doors.phase] && !run.fresh) say(waitText());
  else if (early > 0 && BEFORE[doors.phase] && doors.time > 2) { // 走り始めの駅では待たせず、時計のほうを進める
    clock += early;
    setDoors("closing");
  } else if (doors.phase === "announce" && doors.time > 2) setDoors("melody"); // 駅名の案内を切り上げる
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
const ats = { off: false, pattern: SPEED_LIMIT, near: false, braking: false, slowing: false, stopping: false, catching: false, level: 0, slowed: -Infinity };
/** 赤信号までの距離 (m)。手前 12 m で止まるように見込む。赤がなければ Infinity。 */
function toRed() {
  const signal = signals.nextRed(position);
  return signal ? signal.s - position - 12 : Infinity;
}
function watchSpeed() {
  if (ats.off) return;
  const rest = arrived ? Infinity : stations[next].at - position, room = Math.max(0, toRed() + 1);
  const within = (distance) => 3.6 * Math.sqrt(2 * PATTERN_BRAKE * Math.max(0, distance)); // distance (m) で止まれる速さ
  const toSignal = within(room), toStation = rest > -5 ? within(rest + MARGIN) : Infinity;
  const stopping = Math.min(toSignal, toStation);
  ats.pattern = Math.min(SPEED_LIMIT, stopping);

  const near = speed > 12 && speed > stopping - 5;
  if (near && !ats.near) sound.bell();
  ats.near = near;

  if (!ats.slowing && speed >= SPEED_LIMIT + 1) {
    ats.slowing = true;
    if (clock - ats.slowed > 15) { // 力行を入れたままだと何度も効くので、知らせるのは最初だけ
      sound.bell(3);
      say("ATS-P：制限速度まで減速します");
    }
  } else if (ats.slowing && speed <= SPEED_LIMIT) ats.slowing = false;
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
  const slow = ats.slowing ? Math.ceil(speed - SPEED_LIMIT) + 1 : 0;
  const stop = ats.stopping ? Math.max(4, Math.ceil((speed / 3.6) ** 2 / 2 / Math.max(room, 0.1) / NOTCH_BRAKE)) : 0;
  ats.level = ats.catching ? 8 : Math.min(8, Math.max(slow, stop));
}

/** ATS を切ると、制限速度と停止信号・停止位置の自動ブレーキが効かなくなる。 */
function setAts(on, text = on ? "ATS を入れました" : `ATS を切りました。最高 ${TOP_SPEED.off} km/h まで出せます`) {
  mode = null;
  showMode();
  Object.assign(ats, { off: !on, near: false, braking: false, slowing: false, stopping: false, catching: false, level: 0, pattern: on ? SPEED_LIMIT : TOP_SPEED.off });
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
const cruise = () => { const top = mode?.top ?? SPEED_LIMIT; return [top - 1.8, top - 0.7]; }; // 加速し直す速さと、惰行に移る速さ (km/h)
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
  if (on && next >= stations.length - 1 && arrived) return say("終点です。路線図の駅を押して移動すると、自動運転を始められます");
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
  if (rest < -5) return 2; // 行き過ぎたら、その駅は通過する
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
    return setAuto(false, `終点、${stations[next].name}に到着しました。自動運転を終わります`);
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
/** 1駅ぶんの走りの記録。fresh は、始発や移動した駅からまだ発車していないこと。 */
const newRun = (fresh = false) => ({ fresh, helped: false, emergency: false, ats: false, braking: false, applied: 0, jolt: 0 });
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
  const points = [share((gap - 0.5) / 4.5), share((late - 10) / 60), run.emergency || run.ats ? 0 : share(rough / 30)].map((v, i) => Math.round(v * FULL_MARKS[i]));
  marks.push(points);
  const span = much < 60 ? `${much}秒` : `${Math.floor(much / 60)}分${much % 60}秒`;
  const time = much <= 5 ? "定刻" : span + (late > 0 ? "遅れ" : "早着");
  const brake = run.ats ? "ATS 動作" : run.emergency ? "非常ブレーキ" : run.jolt > 3.5 ? "止まり際が強い" : run.applied > 2 ? "ブレーキの入れ直しが多い" : "なめらか";
  return `${rank(total(points))}（ずれ ${gap.toFixed(1)} m・${time}・${brake}）`;
}
/** 終点での、走り始めてからの平均。採点した駅がなければ空。 */
function summary() {
  if (!marks.length) return "";
  const [place, time, brake] = FULL_MARKS.map((full, i) => Math.round(total(marks.map((m) => m[i])) / marks.length)), passed = marks.filter((m) => m === PASSED).length;
  return `この運転の評価は ${rank(place + time + brake)}です（${marks.length}駅の平均。停止位置 ${place}/40・時刻 ${time}/30・ブレーキ ${brake}/30${passed ? `・通過 ${passed}駅` : ""}）`;
}

// ---------- 停車中の案内 ----------
const waitText = () => `発車時刻 ${clockText(desk.plan[next].leave)} まで待ちます${run.fresh && !auto.on ? "。加速側に入れると、待たずに発車できます" : ""}`;
let still = 0; // 止まってからの秒数
/** ほかに出す文がない間、画面に出し続ける案内。なければ空。 */
function guidance() {
  if (arrived) {
    if (next === stations.length - 1) return summary();
    if (doors.phase === "closed" && ats.braking) return "ATS で止まりました。ハンドルを一度 N に戻すと発車できます";
    return BEFORE[doors.phase] && untilLeave() > BEFORE.melody[0] ? waitText() : "";
  }
  if (still < 1) return "";
  const { at, name } = stations[next], rest = at - position;
  if (toRed() < Math.min(30, rest)) return "停止信号で止まっています。信号が変わるまで待ってください";
  if (auto.on) return "";
  const go = ats.braking ? "ハンドルを一度 N に戻してから、" : "";
  if (rest <= 0) return `停止位置を ${(-rest).toFixed(0)} m 行き過ぎました。戻れないので、${go}加速して発車してください（${name}は通過になります）`;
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
const acting = () => (ats.braking ? Math.min(-ats.level, notch - NEUTRAL) : notch - NEUTRAL);

function drive(dt) {
  watchSpeed();
  const level = acting();
  const { pull, brake, knee, drag: air } = mode ?? PLAIN;
  let wanted = 0;
  if (level > 0 && doors.phase !== "closed") wanted = 0; // ドアが開いている間は動かない
  else if (level > 0) wanted = pull * (level / 5) * Math.min(1, knee / Math.max(speed, 1));
  else if (level === -9) wanted = -5 * brake;
  else if (level < 0) wanted = 4.2 * brake * (level / 8);
  force += (wanted - force) * Math.min(1, dt * 2.5); // 効き始めの遅れ
  const drag = speed > 0 ? 0.05 + 0.000016 * air * speed * speed : 0;
  const before = speed;
  speed = Math.min(Math.max(mode?.top ?? (ats.off ? TOP_SPEED.off : TOP_SPEED.on), before), Math.max(0, speed + (force - drag) * dt));
  position += ((before + speed) / 2 / 3.6) * dt;
  watchRun(before);
  // 終点の先は車止め。先頭の連結器が当たる所で止まる
  const bumped = position >= route.end - 0.9;
  if (bumped) {
    if (speed > 0) {
      say("車止めに当たりました");
      run.jolt = 9;
    }
    position = route.end - 0.9;
    speed = force = 0;
  }

  const station = stations[next], end = next === stations.length - 1;
  const rest = station.at - position;
  if (!arrived && speed === 0 && (Math.abs(rest) < 5 || (end && rest < 0))) { // 終点では、行き過ぎても通過にしない
    arrived = true;
    setDoors("opening");
    const gap = Math.abs(rest);
    say(`${end ? `終点、${station.name}です` : `${station.name}に到着`}${run.helped ? `（ずれ ${gap.toFixed(1)} m）` : `　${judge(gap)}`}`, 8);
  } else if (!(end && arrived) && (arrived ? rest < -8 || speed > 8 : rest < -25)) {
    if (!arrived) {
      say(`${station.name}を通過しました`);
      if (!run.helped) marks.push(PASSED);
    }
    run = newRun();
    arrived = announced = nearing = false;
    next++;
  }

  // 発車して少し走ったら、次の駅を案内する
  const coming = stations[next];
  if (coming && !arrived && !announced && position - stations[next - 1].at > 110) {
    announced = true;
    const last = next === stations.length - 1;
    const line = (name) => `次は${last ? "終点、" : ""}${name}、次は${last ? "終点、" : ""}${name}。お出口は${coming.open === "left" ? "左" : "右"}側です。`;
    sound.speak(line(READINGS[coming.name]), Boolean(mode)); // 速いモードでは、前の駅の案内を切り上げる
  }
  // 駅に近づいたら、到着を案内する
  if (coming && !arrived && !nearing && speed > 0 && coming.at - position < NEARING) {
    nearing = true;
    const line = (name) => `まもなく、${name}、${name}です。`;
    if (speed < 150) sound.speak(line(READINGS[coming.name])); // それより速ければ通過する
  }
}

// ---------- 計器 ----------
const desk = new Desk(stations, SPEED_LIMIT, warp);
function showGauges(dt, crossing) {
  const voice = doors.phase === "announce" || Boolean(window.speechSynthesis?.speaking);
  desk.update(dt, { speed, level: acting(), ats, position, next, arrived, doorsOpen: doors.phase !== "closed", voice, crossing, seconds: clock });
  desk.count(town.real, town.made);
}

/** 路線図で選んだ駅へ移り、到着した所から始める。 */
function warp(index) {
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
  others.reset(index);
  if (mode) others.lead = null;
  town.update(position, 99);
  land.update(route.at(position), 999);
  grass.update(route.at(position + 40), 999);
  forest.update(route.at(position + 150), 12);
  setDoors("opening");
  say(index === stations.length - 1 ? `終点、${stations[index].name}です` : `${stations[index].name}に移動しました`);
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

// ---------- 毎フレーム ----------
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
let last = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  clock += dt;
  const before = position;
  readMascon();
  runAuto(dt);
  drive(dt);
  runDoors(dt);
  const crossing = town.nearestCrossing(position);
  const time = 36000 + clock, at = focus(), reach = sightNow();
  light.range(reach, view === "cab" ? 0.2 : THREE.MathUtils.clamp(roam.height * 0.01, 0.2, 20));
  others.update(position, time, dt, at.s);
  // すれ違う列車の風切り音。運転台の横を編成が通り過ぎる間だけ大きくなる
  const passing = others.list.reduce((most, t) => {
    const gap = Math.max(0, Math.abs(t.center - position) - HALF);
    return t.way < 0 ? Math.max(most, Math.min(1, (t.speed + speed / 3.6) / 45) / (1 + (gap / 14) ** 2)) : most;
  }, 0);
  sound.update({ speed: Math.min(speed, 120 + Math.max(0, speed - 120) * 0.2), force, position, moved: position - before, dt, crossing, passing });
  town.minutes = time / 60;
  showAround(at, reach);
  rails.update(at.here, time, reach);
  signals.update(at.s, [...others.list, { center: position - HALF, way: 1 }]);
  crossings.update(at.s, dt, [...others.list, { head: position, way: 1 }]);
  streetcars.update(at.ahead(60), dt, sight()); // 踏切の開閉が決まってから動かす
  moveDoors(dt);
  gates.update(at.s, dt, (station, track) => (track === "up" && station === stations[next] && arrived && doorsOpen()) || others.openings.has(`${station.name} ${track}`));
  placeWorld();
  if (view !== "cab") placeCars();
  if (view === "cab") {
    const shake = calm ? 0 : Math.min(1, speed / 80) * 0.008;
    const [x, y, z] = views.cab.position;
    camera.position.set(x + Math.sin(position * 0.21) * shake, y + Math.sin(position * 0.5) * shake, z);
  } else roam.update(dt);
  town.hide(camera);
  showMessage(dt);
  light.update(clock, world.rotation.y);
  showGauges(dt, crossing);
  post.render();
  watchPace(now);
}

// ---------- 走り出す前の準備 ----------
await stage(0.56, "車両を受け取っています");
const gltf = await model;
if (gltf) await dressTrains(gltf);
/** 増えなくなるまで update を呼び、items をそろえる。 */
const fill = (from, to, label, count, items, update) => gradually(from, to, label, count, () => { const before = items.size; update(); return items.size > before; });
await fill(0.58, 0.74, "街と駅を作っています", 57, town.chunks, () => town.update(position, 1));
await gradually(0.74, 0.74, "街と駅を作っています", 45, () => { town.update(position, 1); return [...town.platforms.values()].some((p) => p.userData.later); });
await fill(0.74, 0.78, "地面と草木を敷いています", 70, land.tiles, () => land.update(route.at(position), 1));
await fill(0.78, 0.79, "地面と草木を敷いています", 80, grass.cells, () => grass.update(route.at(position + 40), 1));
let woods = 12;
await gradually(0.79, 0.8, "地面と草木を敷いています", woods, () => { forest.update(route.at(position + 150), 1); return --woods > 0; });
setNotch(NEUTRAL);
setView("cab");
placeWorld();
await stage(0.8, "景色を整えています", () => showAround(focus(), sightNow()));
await fill(0.85, 0.87, "景色を整えています", 26, yards.chunks, () => yards.update(position));
const pictures = new Set(); // 絵を GPU へ送っておく
scene.traverse(({ material }) => { for (const m of [material ?? []].flat()) for (const map of Object.values(m)) if (map?.isTexture && !map.isRenderTargetTexture && !map.isDepthTexture && map.image && map.image.complete !== false) pictures.add(map); });
const queue = [...pictures];
await gradually(0.87, 0.9, "光と影を整えています", queue.length, () => { if (queue.length) renderer.initTexture(queue.pop()); return queue.length > 0; });
await stage(0.9, "光と影を整えています");
renderer.setRenderTarget(post.color); // 実際に描くときと同じ条件で、描き方を先に用意する
await renderer.compileAsync(scene, camera);
renderer.setRenderTarget(null);
await stage(0.95, "まもなく発車します", () => { last = performance.now(); frame(last); });
say(gltf ? "登戸発、川崎行きです。Z で加速、Q でブレーキです" : "車両を読み込めませんでした。通信を確かめて、開き直してください");
last = performance.now();
renderer.setAnimationLoop(frame);
finish();
