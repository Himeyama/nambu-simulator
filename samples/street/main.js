// 光・後処理・操作。空の写真 → 太陽の平行光源 → 街中で撮った環境光 → SSGI → TRAA → 現像、の順で仕上げる。
import * as THREE from "three/webgpu";
import { Fn, builtinIndirectDiffuseContext, exp, float, fog, luminance, mix, mrt, normalView, packNormalToRGB, pass, positionView, positionWorld, renderOutput, rtt, sample, screenUV, smoothstep, time, unpackRGBToNormal, uniform, texture, uv, vec2, vec3, vec4, velocity, velocityViewZ, fract, sin, dot } from "three/tsl";
import { ssgi } from "three/addons/tsl/display/SSGINode.js";
import { traa } from "three/addons/tsl/display/TRAANode.js";
import { reprojectedBeauty } from "three/addons/tsl/display/ReprojectedBeautyNode.js";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { loadMaterials, loadModels, loadSky, onProgress, plain } from "./assets.js";
import { END, START, buildTown, place, roadPaint } from "./town.js";

const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
const SKIES = {
  day: { name: "kloofendal_48d_partly_cloudy_puresky", azimuth: 2.45, sun: [1, .95, .87], ratio: 4.6, haze: .0016, key: 1 },
  evening: { name: "qwantani_late_afternoon_puresky", azimuth: 2.2, sun: [1, .74, .47], ratio: 4.2, haze: .0032, key: .92 },
};
const VIEWS = [
  { s: -7, t: .75, y: 1.5, yaw: .06, pitch: .035 },
  { s: -1.5, t: -1.6, y: 1.5, yaw: -.8, pitch: .02 },
  { s: 10, t: 1.6, y: 1.5, yaw: -.3, pitch: .42 },
  { s: 26, t: .6, y: 1.5, yaw: .1, pitch: -.02 },
  { s: 40, t: 0, y: 1.5, yaw: .35, pitch: 0, lift: .9 },
];

async function start() {
  const renderer = new THREE.WebGPURenderer({ antialias: false, forceWebGL: query.has("webgl") });
  await renderer.init();
  const strong = renderer.backend.isWebGPUBackend && !query.has("light");
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  document.body.prepend(renderer.domElement);

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(43, 1, .1, 3000);
  onProgress(f => { $("progress").value = Math.max($("progress").value, f * .9); });
  let skyName = query.get("sky") === "evening" ? "evening" : "day";
  const skies = {};
  const getSky = key => skies[key] ??= loadSky(SKIES[key].name, SKIES[key].azimuth);
  const [materials, models] = await Promise.all([loadMaterials(roadPaint(), END - START), loadModels(), getSky(skyName)]);
  $("message").textContent = "光を計算しています";
  await new Promise(r => setTimeout(r, 30));
  scene.add(buildTown(materials, models));

  // 太陽。街は動かないので、影は1枚の大きな地図に1回だけ焼く
  const sun = new THREE.DirectionalLight(), size = strong ? 8192 : 4096;
  sun.castShadow = true;
  sun.shadow.mapSize.set(size, size);
  sun.shadow.bias = -.00005;
  // 路上では路地だけに絞って細かく、上空では街全体を広く焼く
  let wide;
  function fitShadow(on) {
    if (wide === on) return;
    wide = on;
    const [w, h] = on ? [340, 340] : [85, 62];
    Object.assign(sun.shadow.camera, { left: -w, right: w, top: h, bottom: -h, near: 1, far: 1000 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = on ? .1 : .025;
    sun.shadow.needsUpdate = true;
  }
  fitShadow(false);
  sun.shadow.radius = 1.6;
  sun.shadow.autoUpdate = false;
  const middle = place(48);
  scene.add(sun, sun.target);
  const flat = new THREE.HemisphereLight("#ffffff", "#888888", 2);
  flat.visible = false;
  scene.add(flat);

  // 霞。遠いほど、低いほど濃い
  const hazeColor = uniform(new THREE.Color()), hazeDensity = uniform(.002);
  const haze = fog(hazeColor, exp(positionView.length().mul(hazeDensity).mul(exp(positionWorld.y.max(0).mul(-.022))).negate()).oneMinus().max(smoothstep(300, 620, positionView.length()).mul(.985))); // 街の端は遠くの霞に溶かす

  // ---- 描画の流れ ----
  const pipeline = new THREE.RenderPipeline(renderer);
  const beauty = pass(scene, camera);
  let color = beauty.getTextureNode("output"), gi;
  if (strong) {
    const pre = pass(scene, camera, { type: THREE.UnsignedByteType });
    pre.setMRT(mrt({ output: packNormalToRGB(normalView), velocity: vec3(velocity, velocityViewZ) }));
    pre.getTexture("velocity").type = THREE.HalfFloatType;
    const depth = pre.getTextureNode("depth"), normals = pre.getTextureNode();
    gi = ssgi(rtt(reprojectedBeauty(beauty, pre)), depth, sample(at => unpackRGBToNormal(normals.sample(at))), camera);
    gi.sliceCount.value = 2;
    gi.stepCount.value = 10;
    gi.radius.value = 7;
    gi.thickness.value = .8;
    gi.giIntensity.value = 5;
    gi.aoIntensity.value = 1.15;
    beauty.contextNode = builtinIndirectDiffuseContext(vec4(gi.getGINode().sample(screenUV).rgb.mul(Math.PI), gi.getAONode().sample(screenUV).r.oneMinus()));
    color = traa(color, depth, pre.getTextureNode("velocity"), camera);
  }
  // 現像: にじみ → 露出と AgX → 締まりと彩度 → 周辺減光 → 粒子
  const warm = uniform(new THREE.Vector3(1.035, 1, .945));
  const exposure = uniform(1);
  const lens = rtt(vec4(color.rgb.mul(exposure), 1));
  const developed = renderOutput(lens.add(bloom(lens, .1, .6, 1.4)), THREE.AgXToneMapping, THREE.SRGBColorSpace);
  pipeline.outputColorTransform = false;
  const film = Fn(([input]) => {
    let c = input.rgb;
    c = mix(c, smoothstep(.015, .97, c), .72);
    c = mix(vec3(luminance(c)), c, 1.22).mul(warm);
    const d = screenUV.sub(.5).length();
    c = c.mul(smoothstep(.35, 1.05, d).mul(.42).oneMinus());
    const n = fract(sin(dot(screenUV.add(fract(time)), vec2(127.1, 311.7))).mul(43758.5453)).sub(.5);
    return vec4(c.add(n.mul(.018)).clamp(0, 1), 1);
  });
  pipeline.outputNode = film(developed);

  // 自動露出。画面を 16×9 に縮めて読み戻し、明るさの対数平均（中央重視）へゆっくり合わせる
  const meter = new THREE.RenderTarget(16, 9, { type: THREE.FloatType, depthBuffer: false }), probeMaterial = new THREE.NodeMaterial();
  const shot = texture(beauty.getTexture("output"));
  let taps = vec3(0);
  for (const x of [-1.5, -.5, .5, 1.5]) for (const y of [-1.5, -.5, .5, 1.5]) taps = taps.add(shot.sample(uv().add(vec2(x / 64, y / 36))).rgb.min(vec3(40)));
  probeMaterial.fragmentNode = vec4(taps.div(16), 1);
  const probeQuad = new THREE.QuadMesh(probeMaterial);
  let target = 0, metering = false, brightness = 1;
  async function measure() {
    metering = true;
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(meter);
    probeQuad.render(renderer);
    renderer.setRenderTarget(before);
    try {
      const d = await renderer.readRenderTargetPixelsAsync(meter, 0, 0, 16, 9);
      let sum = 0, weight = 0;
      for (let y = 0; y < 9; y++) for (let x = 0; x < 16; x++) {
        const i = (y * 16 + x) * 4, l = d[i] * .21 + d[i + 1] * .72 + d[i + 2] * .07, w = Math.exp(-(((x - 7.5) / 7) ** 2) - ((y - 4) / 4) ** 2);
        sum += Math.log(Math.max(l, 1e-4)) * w; weight += w;
      }
      const next = Math.min(8, brightness * (.15 + lift * .07) / Math.exp(sum / weight));
      if (Number.isFinite(next)) { if (!target) exposure.value = next; target = next; }
    } finally { metering = false; }
  }

  // ---- 空と光 ----
  const pmrem = new THREE.PMREMGenerator(renderer);
  let probe;
  async function light(key) {
    const spec = SKIES[key], sky = await getSky(key);
    const strength = sky.irradiance * spec.ratio;
    sun.color.setRGB(...spec.sun);
    sun.intensity = strength;
    sun.target.position.set(middle.x, 0, middle.z);
    sun.position.copy(sun.target.position).addScaledVector(sky.sun, 500);
    sun.shadow.needsUpdate = true;
    hazeColor.value.copy(sky.haze);
    hazeDensity.value = spec.haze;
    scene.background = sky.texture;
    scene.environment = sky.texture;
    scene.fogNode = null;
    brightness = spec.key;
    target = 0;
    // 路上で全方位を撮り、環境光と窓の映り込みに使う。向かいの家が窓に映り、照り返しの色も入る
    const cube = new THREE.CubeRenderTarget(1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const eye = new THREE.CubeCamera(.3, 900, cube), p = place(12, 0), tone = renderer.toneMapping;
    eye.position.set(p.x, 2.6, p.z);
    renderer.toneMapping = THREE.NoToneMapping;
    eye.update(renderer, scene);
    renderer.toneMapping = tone;
    const next = pmrem.fromCubemap(cube.texture);
    scene.environment = next.texture;
    probe?.dispose();
    probe = next;
    cube.dispose();
    scene.fogNode = haze;
    current = { key, sky, strength };
  }
  let current;
  await light(skyName);

  // ---- 操作 ----
  const eye = { s: 0, t: 0, y: 1.5, yaw: 0, pitch: 0, lift: 0 }, keys = new Set();
  const look = i => Object.assign(eye, { lift: 0 }, VIEWS[i]); // lift: 0 で路上、1 で上空
  let lift = 0;
  look(Math.min(VIEWS.length - 1, Math.max(0, Number(query.get("view")) || 0)));
  const height = () => 85 * lift ** 1.7;
  // 路上では道の上だけ、屋根より高く上がったら道の外へも動ける
  function move(forward, right) {
    const side = 2.3 + Math.max(0, height() - 18) * 1.6;
    eye.s = Math.max(START + 3, Math.min(END - 6, eye.s + Math.cos(eye.yaw) * forward + Math.sin(eye.yaw) * right));
    eye.t = Math.max(-side, Math.min(side, eye.t - Math.sin(eye.yaw) * forward + Math.cos(eye.yaw) * right));
  }
  const canvas = renderer.domElement;
  let drag;
  canvas.addEventListener("pointerdown", e => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", e => {
    if (!drag) return;
    const dx = e.clientX - drag[0], dy = e.clientY - drag[1];
    if (e.shiftKey) { // 景色をつかんで動かす
      const k = .012 + height() * .0022;
      move(dy * k, -dx * k);
    } else {
      eye.yaw += dx * .0022;
      eye.pitch = Math.max(-1.2, Math.min(1.4, eye.pitch + dy * .0022));
    }
    drag = [e.clientX, e.clientY];
  });
  for (const type of ["pointerup", "pointercancel"]) canvas.addEventListener(type, () => { drag = null; });
  canvas.addEventListener("wheel", e => { e.preventDefault(); eye.lift = Math.max(0, Math.min(1, eye.lift + Math.max(-120, Math.min(120, e.deltaMode ? e.deltaY * 33 : e.deltaY)) * .001)); }, { passive: false });
  addEventListener("keydown", e => { if (!e.ctrlKey && !e.metaKey && !e.altKey) keys.add(e.code); if (e.code === "KeyH") document.body.classList.toggle("bare"); });
  addEventListener("keyup", e => keys.delete(e.code));
  addEventListener("blur", () => keys.clear());
  document.querySelectorAll("[data-view]").forEach(b => b.addEventListener("click", () => look(Number(b.dataset.view))));

  let isPlain = false, busy = false;
  function setPlain(on) {
    isPlain = on;
    plain.value = on ? 1 : 0;
    flat.visible = on;
    sun.intensity = on ? 2 : current.strength;
    scene.environment = on ? null : probe.texture;
    scene.background = on ? new THREE.Color("#87ceeb") : current.sky.texture;
    scene.fogNode = on ? null : haze;
    renderer.toneMapping = on ? THREE.NoToneMapping : THREE.AgXToneMapping;
    $("plain").setAttribute("aria-pressed", on);
  }
  $("plain").addEventListener("click", () => { if (!busy) setPlain(!isPlain); });
  const showSky = () => $("sky").setAttribute("aria-pressed", skyName === "evening");
  showSky();
  $("sky").addEventListener("click", async () => {
    if (busy) return;
    busy = true;
    try {
      if (isPlain) setPlain(false);
      const next = skyName === "day" ? "evening" : "day";
      await light(next);
      skyName = next;
      showSky();
    } catch (error) { console.error("空を切り替えられませんでした", error); }
    busy = false;
  });

  function resize() {
    // 1.5 倍を超える細かさは、TRAA があるので見分けにくい
    renderer.setPixelRatio(Math.min(devicePixelRatio, strong ? 1.5 : 1.25));
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    // 縦長の画面でも、道幅が入るように画角を広げる
    camera.fov = camera.aspect < 1 ? 58 : 43;
    camera.updateProjectionMatrix();
  }
  addEventListener("resize", resize);
  resize();

  let last = performance.now(), first = true, frame = 0;
  const step = now => {
    const dt = Math.max(0, Math.min(.1, (now - last) / 1000)); // 最初の1コマは負になることがある
    last = now;
    const on = (...codes) => codes.some(c => keys.has(c)) ? 1 : 0;
    const speed = (keys.has("ShiftLeft") ? 4.5 : 1.7) * (1 + lift * 9) * dt;
    const forward = (on("KeyW", "ArrowUp") - on("KeyS", "ArrowDown")) * speed, right = (on("KeyD") - on("KeyA")) * speed;
    eye.yaw += (on("ArrowLeft") - on("ArrowRight")) * dt;
    move(forward, right);
    const p = place(eye.s, eye.t);
    // 上がるほど後ろへ引いて見下ろす。屋根より低いうちは、家にめり込まないように真上へ上がる
    lift += (eye.lift - lift) * (1 - Math.exp(-dt * 6));
    if (lift > .42) fitShadow(true); else if (lift < .34) fitShadow(false);
    if (current) hazeDensity.value = SKIES[current.key].haze * (1 - lift * .45); // 上空は霞の下の層を抜ける
    const up = height(), back = Math.max(0, up - 18) * .95, turn = eye.yaw - p.h;
    camera.position.set(p.x + Math.sin(turn) * back, eye.y + up, p.z + Math.cos(turn) * back);
    camera.rotation.set(Math.max(-1.5, eye.pitch - .72 * Math.min(1, up / 26)), turn, 0, "YXZ");
    if (!busy) {
      if (isPlain) renderer.render(scene, camera);
      else {
        pipeline.render();
        if (!metering && (!target || frame % 12 === 0)) measure().catch(console.error);
        exposure.value += (target - exposure.value) * (1 - Math.exp(-dt * 2.2));
      }
    }
    frame++;
    if (first) { first = false; $("progress").value = 1; $("loading").classList.add("done"); }
  };
  renderer.setAnimationLoop(step);
  window.street = { renderer, scene, camera, eye, gi, sun, look, setPlain, light, exposure };
}

start().catch(error => {
  console.error(error);
  $("message").textContent = `表示できませんでした。通信を確かめて、読み込み直してください。（${error.message}）`;
  $("progress").remove();
});
