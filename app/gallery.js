// 車両モデル一覧。メニューから開き、1つの編成か1両を、回したり近づいたりして見る。
// 走っている画面と同じ描画の道具（renderer・Post・空の映り込み）を使い、開いている間は、街のほうを止めておく。
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { markCars } from "./bake.js?v=66";
import { LAYERS, LIVERIES, split, WHEELS } from "./e233.js?v=66";
import { doorways } from "./gates.js?v=66";
import { greenCar, greenMaterial } from "./greencar.js?v=66";
import { SUN, tuneTrain } from "./light.js?v=66";
import { E235, JR, KEIKYU, N700S, ODAKYU } from "./stock.js?v=66";
import { Post } from "./post.js?v=66";
import { destination, endLamps, hidden, shadowBox } from "./trains.js?v=66";

const E233 = "e233-nambu-6cars.glb?v=2";
const BANDS = ["band_yellow", "band_orange", "band_brown", "band_top"];
/** cars は両数、long は1両の長さ (m)、pans はモデルのパンタグラフ付きの車両を使う位置、greens は2階建てのグリーン車の位置。stock は、E233系でない車両の寸法と、陰影の絵 (stock.js)、cabin は、車内も作ってあるか。 */
const TRAINS = [
  { id: "nambu", name: "E233系 8000番台", line: "南武線", color: "#ffd400", url: E233, cars: 6, note: "6両編成・片側4扉・1両の長さ 約20 m", cabin: true },
  { id: "keihin", name: "E233系 1000番台", line: "京浜東北線", color: "#00a7e3", url: E233, cars: 10, bands: LIVERIES.sky.bands, board: ["各停", "大船"], note: "10両編成・片側4扉・1両の長さ 約20 m", cabin: true },
  { id: "yokosuka", name: "E235系 1000番台", line: "横須賀線", color: "#1f5aa8", url: "e235-yokosuka.glb?v=3", stock: E235, cars: 11, board: ["普通", "千葉"], note: "11両編成・片側4扉・1両の長さ 約20 m", cabin: true },
  { id: "tokaido", name: "E233系 3000番台", line: "東海道線", color: "#f0862b", url: E233, cars: 10, bands: LIVERIES.citrus.bands, board: ["普通", "熱海"], greens: [3, 4], note: "10両編成・4号車と5号車は2階建てのグリーン車", cabin: true },
  { id: "odakyu", name: "4000形", line: "小田原線", color: "#2b86dc", url: "odakyu-4000.glb?v=2", stock: ODAKYU, cars: 10, board: ["各停", "新宿"], note: "10両編成・片側4扉・1両の長さ 約20 m", cabin: true },
  { id: "keikyu", name: "1000形 1600番台", line: "京浜電鉄", color: "#c8142b", url: "keikyu-1000.glb?v=1", cars: 6, stock: KEIKYU, long: KEIKYU.long, board: ["普通", "浦賀"], note: "6両編成・片側3扉・1両の長さ 約18 m", cabin: true },
  { id: "n700s", name: "N700S", line: "東海道新幹線", color: "#1d4f9c", url: "n700s.glb?v=1", stock: N700S, cars: 16, long: 25, pans: LIVERIES.express.pans, note: "16両編成・1両の長さ 約25 m（先頭車 約27 m）" },
];
const GROUND = "#8f979b", AIR = "#b7c4cc";
const EYE = 2.62; // 車内を見るときの目の高さ (m)。レールの上から

export class Gallery {
  /** box は一覧の画面、scene は空の映り込みを借りる元の場面。closed は、閉じたときに呼ぶ。 */
  constructor(box, renderer, scene, closed) {
    Object.assign(this, { box, renderer, from: scene, closed, on: false, files: new Map(), built: new Map(), car: null, lit: true, open: 0, want: 0, inside: false });
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(AIR);
    this.scene.fog = new THREE.Fog(AIR, 100, 500);
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 900);
    this.post = new Post(renderer, this.scene, this.camera);
    this.#stage();
    this.pad = box.querySelector(".pad");
    this.controls = new OrbitControls(this.camera, this.pad);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.09, autoRotateSpeed: 0.9 });
    this.controls.addEventListener("start", () => this.#spin(false));
    this.#panel();
    addEventListener("keydown", (e) => { // 開いている間は、運転や街歩きのキーを効かせない
      if (!this.on) return;
      e.stopImmediatePropagation();
      if (e.key === "Escape") this.close();
    }, true);
  }

  /** 床とレールと太陽。 */
  #stage() {
    const { scene } = this, floor = new THREE.Mesh(new THREE.CircleGeometry(700, 48).rotateX(-Math.PI / 2).translate(0, -0.34, 0), new THREE.MeshStandardMaterial({ color: GROUND, roughness: 0.95 }));
    floor.receiveShadow = true;
    const steel = new THREE.MeshStandardMaterial({ color: "#8d8a86", roughness: 0.35, metalness: 0.8 }), wood = new THREE.MeshStandardMaterial({ color: "#a9a8a2", roughness: 0.9 });
    this.rails = [1, -1].map((s) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.17, 1), steel); m.position.set(s * 0.566, -0.085, 0); m.receiveShadow = true; return m; });
    this.sleepers = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 0.17, 0.24), wood, 720);
    Object.assign(this.sleepers, { receiveShadow: true, castShadow: true, frustumCulled: false });
    this.sun = new THREE.DirectionalLight("#fff0df", 4.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow, { bias: -0.0003, normalBias: 0.04 });
    scene.add(floor, ...this.rails, this.sleepers, this.sun, this.sun.target);
  }
  /** 一覧と、下の操作のボタン。 */
  #panel() {
    const { box } = this, list = box.querySelector(".trains"), $ = (q) => box.querySelector(q);
    this.buttons = TRAINS.map((train) => {
      const b = document.createElement("button"), [name, line] = [document.createElement("b"), document.createElement("span")];
      name.textContent = train.name;
      line.textContent = train.line;
      b.style.setProperty("--line", train.color);
      b.append(line, name);
      b.onclick = () => this.pick(train);
      list.append(b);
      return b;
    });
    $(".close").onclick = () => this.close();
    $("[data-do=spin]").onclick = () => this.#spin(!this.controls.autoRotate);
    $("[data-do=doors]").onclick = () => { this.want = this.want ? 0 : 1; this.#marks(); };
    $("[data-do=lamps]").onclick = () => { this.lit = !this.lit; this.shown?.lamps(this.lit ? 1 : -1); this.#marks(); };
    $("[data-do=inside]").onclick = () => { this.inside = !this.inside; if (this.inside && this.car === null) this.car = 0; this.#frame(); };
  }
  #spin(on) { this.controls.autoRotate = on; this.#marks(); }
  /** ボタンの見た目を、いまの状態に合わせる。 */
  #marks() {
    const press = (name, on, text) => { const b = this.box.querySelector(`[data-do=${name}]`); b.setAttribute("aria-pressed", on); if (text) b.textContent = text; };
    press("spin", this.controls.autoRotate);
    press("doors", Boolean(this.want), this.want ? "ドアを閉める" : "ドアを開ける");
    press("lamps", !this.lit, this.lit ? "尾灯にする" : "前照灯にする");
    press("inside", this.inside, this.inside ? "外から見る" : "車内を見る");
    this.box.querySelectorAll(".cars button").forEach((b, i) => b.setAttribute("aria-pressed", (i ? i - 1 : null) === this.car));
    this.buttons.forEach((b, i) => b.setAttribute("aria-pressed", TRAINS[i] === this.train));
  }

  async show() {
    this.on = true;
    this.box.hidden = false;
    document.body.classList.add("gallery");
    this.scene.environment = this.from.environment;
    this.scene.environmentIntensity = 0.75;
    this.width = 0;
    this.box.querySelector(".close").focus();
    await this.pick(this.train ?? TRAINS[0]);
  }
  close() {
    this.on = false;
    this.box.hidden = true;
    document.body.classList.remove("gallery");
    this.post.color.setSize(1, 1); // 使わない間は、絵の置き場を空けておく
    this.closed();
  }

  /** 編成 train を選ぶ。初めてなら、モデルを読んで組み立てる。 */
  async pick(train) {
    const state = this.box.querySelector(".state");
    this.train = train;
    this.box.querySelector(".about").replaceChildren(...[["b", `${train.line}　${train.name}`], ["span", train.note]].map(([tag, text]) => Object.assign(document.createElement(tag), { textContent: text })));
    this.#marks();
    state.textContent = this.built.has(train) ? "" : "モデルを読み込んでいます";
    if (this.shown) this.shown.root.visible = false;
    this.shown = null;
    try {
      if (!this.files.has(train.url)) this.files.set(train.url, new GLTFLoader().loadAsync(train.url).then(({ scene }) => { markCars(scene, train.stock); scene.updateMatrixWorld(true); return scene; }));
      const model = await this.files.get(train.url);
      if (!this.built.has(train)) this.built.set(train, this.#build(train, model));
    } catch (error) {
      console.error(error);
      this.files.delete(train.url);
      if (this.train === train) state.textContent = "モデルを読み込めませんでした。通信を確かめて、もう一度選んでください";
      return;
    }
    if (this.train !== train) return; // 待つ間に、ほかの編成を選んだ
    state.textContent = "";
    this.shown = this.built.get(train);
    this.shown.root.visible = true;
    Object.assign(this, { car: null, want: 0, open: 0, lit: true, inside: false });
    this.shown.lamps(1);
    for (const doors of this.shown.doors) doors?.(1, 0);
    const row = this.box.querySelector(".cars");
    row.replaceChildren(...Array.from({ length: train.cars + 1 }, (_, i) => {
      const b = document.createElement("button");
      b.textContent = i ? `${i}号車` : "編成全体";
      b.onclick = () => { this.car = i ? i - 1 : null; if (!this.#cabin()) this.inside = false; this.#frame(); };
      return b;
    }));
    this.box.querySelector("[data-do=doors]").hidden = this.box.querySelector("[data-do=inside]").hidden = !train.cabin;
    this.car = 0; // はじめは先頭車を大きく見せる
    this.#frame();
    this.#spin(!matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  /** 選んでいる車両に、車内の形があるか。 */
  #cabin() { return this.train.cabin && !(this.train.greens?.includes(this.car)); }

  /** 編成を組み立てる。先頭の1号車を +z へ向け、編成の中心を原点に置く。 */
  #build(train, model) {
    const root = new THREE.Group(), { cars, long = 20, greens = [] } = train, nodes = [], doors = [], own = new Map(), halves = new Map();
    let original = null;
    model.traverse((o) => { if (o.isMesh && o.material.name === "display") original = o.material; });
    const board = train.board && original ? destination(original, ...train.board) : null;
    const dye = (material, name = material.name) => {
      if (name === "display" && board) return board;
      const band = train.bands ? BANDS.indexOf(name) : -1, key = band < 0 ? material : name;
      if (!own.has(key)) {
        const m = band < 0 ? material : material.clone();
        tuneTrain(m, this.from);
        if (band >= 0) m.color.set(train.bands[band]);
        if (LAYERS[m.name]) Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -LAYERS[m.name], polygonOffsetUnits: -4 * LAYERS[m.name] });
        for (const map of [m.map, m.emissiveMap]) if (map) map.anisotropy = 8;
        own.set(key, m);
      }
      return own.get(key);
    };
    for (let i = 0; i < cars; i++) {
      const last = cars - 1, name = i === 0 ? 1 : i === last ? 6 : train.pans ? (train.pans.includes(i) ? 2 : 3) : 2 + ((i - 1) % 4), node = model.getObjectByName(`Car${name}`).clone();
      if (train.pans && i === last) node.rotateY(Math.PI); // N700S のファイルは、最後尾も前を向いている
      const base = node.quaternion.clone();
      node.position.set(0, 0, ((cars - 1) / 2 - i) * long);
      const list = [];
      node.traverse((o) => { if (o.isMesh) list.push(o); });
      if (greens.includes(i)) { // 台車だけを残し、車体を2階建てに替える
        for (const o of list) if (WHEELS.has(o.material.name)) o.material = dye(o.material); else o.visible = false;
        if (!own.has("green")) { const m = greenMaterial(); tuneTrain(m, this.from); own.set("green", m); }
        const k = greens.indexOf(i), body = new THREE.Mesh(k ? greenCar(4 + k).rotateY(Math.PI) : greenCar(4 + k), own.get("green")), frame = new THREE.Group();
        frame.quaternion.copy(base).invert();
        frame.add(body);
        node.add(frame);
        doors.push(null);
      } else {
        for (const o of list) {
          const m = o.material;
          if (train.bands && m.name === "band_yellow") { // 窓の上と下の帯を分ける
            if (!halves.has(o.geometry)) halves.set(o.geometry, split([m, o.geometry]));
            const [low, high] = halves.get(o.geometry), top = o.clone(false);
            Object.assign(o, { geometry: low[2], material: dye(m, "band_yellow") });
            Object.assign(top, { geometry: high[2], material: dye(m, "band_top") });
            o.parent.add(top);
          } else o.material = dye(m);
        }
        doors.push(train.cabin ? doorways(node, base, train.stock ?? JR) : null);
      }
      node.traverse((o) => { if (o.isMesh) Object.assign(o, { castShadow: false, receiveShadow: true }); });
      const shade = new THREE.Mesh(shadowBox, hidden), frame = new THREE.Group();
      if (train.stock) shade.scale.z = long / 20;
      if (train.pans) shade.scale.set(1.18, 1.1, i === 0 || i === last ? 1.2 : 1.27);
      shade.castShadow = true;
      frame.quaternion.copy(base).invert();
      frame.add(shade);
      node.add(frame);
      root.add(node);
      nodes.push(node);
    }
    this.scene.add(root);
    return { root, nodes, doors, lamps: endLamps(root) };
  }

  /** 選んだ車両（なければ編成全体）が収まる所へ、カメラを移す。 */
  #frame() {
    const { shown, camera, controls, car, train } = this;
    if (!shown) return;
    const { cars, long = 20 } = train, middle = car === null ? 0 : ((cars - 1) / 2 - car) * long;
    shown.nodes.forEach((node, i) => (node.visible = car === null || i === car));
    const span = (car === null ? cars * long : long) + 14;
    for (const [i, rail] of this.rails.entries()) { rail.position.x = (i ? -1 : 1) * (train.stock ?? JR).gauge; rail.scale.z = span; rail.position.z = middle; }
    const n = Math.min(720, Math.floor(span / 0.6)), m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) this.sleepers.setMatrixAt(i, m.makeTranslation(0, -0.255, middle + (i - (n - 1) / 2) * 0.6));
    this.sleepers.count = n;
    this.sleepers.instanceMatrix.needsUpdate = true;
    if (this.inside) {
      camera.fov = 68;
      camera.position.set(0, EYE, middle);
      controls.target.set(0, EYE - 0.002, middle + 0.02);
      Object.assign(controls, { enableZoom: false, enablePan: false, rotateSpeed: -0.35, minDistance: 0, maxDistance: Infinity, minPolarAngle: 0.5, maxPolarAngle: 2.6 });
      this.#spin(false);
    } else {
      camera.fov = 32;
      const far = (car === null ? Math.min(270, 24 + cars * long * 0.72) : long * 1.55) * Math.max(1, 1.25 / Math.max(0.4, innerWidth / innerHeight)), back = car === cars - 1 && cars > 1 ? -1 : 1;
      controls.target.set(0, 1.9, middle);
      camera.position.set(0.7, 0.17, 0.72 * back).multiplyScalar(far).add(controls.target);
      Object.assign(controls, { enableZoom: true, enablePan: true, rotateSpeed: 0.8, minDistance: 1.6, maxDistance: 420, minPolarAngle: 0.05, maxPolarAngle: 1.62 });
    }
    camera.updateProjectionMatrix();
    controls.update();
    this.post.snap();
    this.#marks();
  }
  #fit() {
    this.width = innerWidth;
    this.height = innerHeight;
    this.camera.aspect = innerWidth / innerHeight;
    const wide = innerWidth > 700; // 一覧と操作に隠れない所へ、車両を寄せる
    this.camera.setViewOffset(innerWidth, innerHeight, wide ? -innerWidth * 0.07 : 0, innerHeight * (wide ? 0.04 : 0.02), innerWidth, innerHeight);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.renderer.setSize(innerWidth, innerHeight);
    Object.assign(this.renderer.domElement.style, { left: "0px", top: "0px" });
    this.post.setSize();
    this.canvas = this.renderer.domElement.width;
  }
  draw(dt) {
    if (this.width !== innerWidth || this.height !== innerHeight || this.canvas !== this.renderer.domElement.width) this.#fit();
    const { camera, controls, sun, scene } = this, step = Math.sign(this.want - this.open) * Math.min(Math.abs(this.want - this.open), dt / 2.4);
    if (step) { this.open += step; for (const doors of this.shown?.doors ?? []) doors?.(1, this.open); }
    controls.update(dt);
    camera.position.y = Math.max(camera.position.y, 0.15);
    const far = camera.position.distanceTo(controls.target), reach = Math.min(130, Math.max(16, far * 0.8)), shade = sun.shadow.camera;
    Object.assign(scene.fog, { near: far + 60, far: far + 420 });
    sun.target.position.copy(controls.target);
    sun.position.copy(SUN).multiplyScalar(200).add(controls.target);
    if (Math.abs(shade.right - reach) > reach * 0.1) { Object.assign(shade, { left: -reach, right: reach, top: reach, bottom: -reach, near: 20, far: 420 }); shade.updateProjectionMatrix(); }
    this.post.render();
  }
}
