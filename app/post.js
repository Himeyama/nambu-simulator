// 仕上げ。奥行きから、物の付け根やすき間の陰を求めて重ね、明るい所の光をにじませ、
// 目が慣れるように露出を合わせてから、写真のような階調へ変換する。
import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

const VERTEX = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }";
const DEPTH = `
  varying vec2 vUv;
  uniform sampler2D depth;
  uniform mat4 unproject;
  vec3 at(vec2 uv) {
    vec4 p = unproject * vec4(vec3(uv, texture2D(depth, uv).r) * 2.0 - 1.0, 1.0);
    return p.xyz / p.w;
  }`;

const HALOS = 5; // 光のにじみを作る、縮めた絵の数
const target = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });

export class Post {
  constructor(renderer, scene, camera) {
    Object.assign(this, { renderer, scene, camera, shading: true });
    this.color = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: navigator.maxTouchPoints > 1 && /Mac|iPad|iPhone/.test(navigator.userAgent) ? 0 : 4, stencilBuffer: true, resolveStencilBuffer: false });
    this.color.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedInt248Type);
    this.color.depthTexture.format = THREE.DepthStencilFormat; // 川の形のくり抜きに、ステンシルを使う
    this.shade = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }); // rgb = 近くの面からの照り返し、a = 陰
    const depth = { value: this.color.depthTexture }, unproject = { value: camera.projectionMatrixInverse }, size = { value: new THREE.Vector2() };
    this.size = size.value;
    this.shader = (uniforms, fragmentShader) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { depth, unproject, size, ...uniforms }, vertexShader: VERTEX, fragmentShader, depthTest: false, depthWrite: false }));

    this.occlusion = this.shader({ zoom: { value: 1 }, color: { value: this.color.texture } }, `${DEPTH}
      uniform sampler2D color;
      uniform vec2 size;
      uniform float zoom;
      void main() {
        vec3 p = at(vUv);
        if (-p.z > 420.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
        // 隣の画素のうち、奥行きの近い側から面の向きを求める
        vec2 px = 1.0 / size;
        vec3 l = p - at(vUv - vec2(px.x, 0.0)), r = at(vUv + vec2(px.x, 0.0)) - p;
        vec3 d = p - at(vUv - vec2(0.0, px.y)), u = at(vUv + vec2(0.0, px.y)) - p;
        vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u));
        float reach = clamp(-p.z * 0.09, 0.7, 7.0);          // 陰の届く距離 (m)。遠くほど大きな陰だけを見る
        float disk = min(reach * zoom / -p.z, 0.16);          // 画面の高さに対する半径
        float turn = 6.2832 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
        float sum = 0.0;
        vec3 bounce = vec3(0.0);
        for (int i = 0; i < 18; i++) {
          float k = (float(i) + 0.5) / 18.0, a = turn + float(i) * 2.39996;
          vec2 spot = vUv + vec2(cos(a), sin(a)) * disk * sqrt(k) * vec2(size.y / size.x, 1.0);
          vec3 v = at(spot) - p;
          float dd = dot(v, v), near = max(0.0, 1.0 - dd / (reach * reach));
          float facing = max(0.0, dot(v, n) - 0.015 - 0.0012 * -p.z) / sqrt(dd + 1e-4) * near;
          sum += facing;
          bounce += min(texture2D(color, spot).rgb, vec3(3.0)) * facing;
        }
        float open_ = pow(clamp(1.0 - sum / 18.0 * 2.1, 0.0, 1.0), 1.4);
        float fade = smoothstep(250.0, 420.0, -p.z);
        gl_FragColor = vec4(bounce / 18.0 * 2.4 * (1.0 - fade), mix(open_, 1.0, fade));
      }`);

    // 光のにじみ。明るい所だけを抜き出して、半分ずつ縮め、広げながら足し戻す
    this.halos = Array.from({ length: HALOS }, target);
    const image = () => ({ image: { value: null }, texel: { value: new THREE.Vector2() } });
    this.shrink = this.shader({ ...image(), first: { value: 0 }, meter: { value: null } }, `
      varying vec2 vUv;
      uniform sampler2D image, meter;
      uniform vec2 texel;
      uniform float first;
      vec3 take(vec2 d) {
        vec3 c = min(texture2D(image, vUv + d * texel).rgb, vec3(40.0));
        if (first < 0.5) return c;
        float peak = max(c.r, max(c.g, c.b)) * texture2D(meter, vec2(0.5)).r;
        return c * smoothstep(1.0, 3.0, peak) / (1.0 + peak * 0.12); // 小さな強い光が、ちらつかないようにする
      }
      void main() {
        vec3 sum = take(vec2(0.0)) * 0.25;
        for (int i = 0; i < 4; i++) { vec2 d = vec2(i < 2 ? -1.0 : 1.0, i % 2 == 0 ? -1.0 : 1.0); sum += take(d) * 0.125 + take(d * vec2(2.0, 0.0)) * 0.03125 + take(d * vec2(0.0, 2.0)) * 0.03125; }
        gl_FragColor = vec4(sum, 1.0);
      }`);
    this.spread = this.shader(image(), `
      varying vec2 vUv;
      uniform sampler2D image;
      uniform vec2 texel;
      void main() {
        vec3 sum = texture2D(image, vUv).rgb * 4.0;
        for (int i = 0; i < 4; i++) {
          vec2 d = vec2(i < 2 ? -1.0 : 1.0, i % 2 == 0 ? -1.0 : 1.0);
          sum += texture2D(image, vUv + d * texel).rgb + texture2D(image, vUv + (i < 2 ? vec2(d.y, 0.0) : vec2(0.0, d.y)) * texel).rgb * 2.0;
        }
        gl_FragColor = vec4(sum / 16.0, 1.0);
      }`);
    Object.assign(this.spread.material, { blending: THREE.AdditiveBlending, transparent: true });

    // 露出。画面の中央を重く見た明るさの平均に、ゆっくり慣れる。1画素の絵に、いまの倍率を持つ
    this.meters = [target(), target()];
    this.measure = this.shader({ color: { value: this.color.texture }, before: { value: null }, pace: { value: 1 } }, `
      uniform sampler2D color, before;
      uniform float pace;
      void main() {
        float sum = 0.0, weight = 0.0;
        for (int x = 0; x < 24; x++) for (int y = 0; y < 14; y++) {
          vec2 uv = (vec2(x, y) + 0.5) / vec2(24.0, 14.0), off = uv - vec2(0.5, 0.42);
          float w = exp(-dot(off, off) * 3.5);
          sum += log(max(dot(texture2D(color, uv).rgb, vec3(0.2126, 0.7152, 0.0722)), 0.004)) * w;
          weight += w;
        }
        float want = clamp(pow(0.17 / exp(sum / weight), 0.62), 0.8, 2.6);
        gl_FragColor = vec4(mix(texture2D(before, vec2(0.5)).r, want, pace), 0.0, 0.0, 1.0);
      }`);
    this.last = 0;

    this.finish = this.shader({ halo: { value: this.halos[0].texture }, meter: { value: null }, tick: { value: 0 }, color: { value: this.color.texture }, shade: { value: this.shade.texture }, amount: { value: 1 }, sun: { value: new THREE.Vector3(0, 1, 0) } }, `${DEPTH}
      uniform sampler2D color, shade, halo, meter;
      uniform vec2 size;
      uniform float amount, tick;
      uniform vec3 sun; // 画面から見た、日の向き
      void main() {
        vec3 light = texture2D(color, vUv).rgb, place = at(vUv);
        // レンズで締まる輪郭。明るさの差が大きい所は、縁取りが出ないように抑える
        vec3 round_ = vec3(0.0);
        for (int i = 0; i < 4; i++) round_ += texture2D(color, vUv + (i < 2 ? vec2(float(i) * 2.0 - 1.0, 0.0) : vec2(0.0, float(i) * 2.0 - 5.0)) / size).rgb * 0.25;
        light = max(light + clamp((light - round_) * 0.45, -0.18 * light, 0.18 * light), 0.0);
        if (amount > 0.0) {
          // ざらつきを、同じ奥行きの画素どうしでならす
          float z = place.z, weight = 0.0;
          vec4 sum = vec4(0.0);
          for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) {
            vec2 uv = vUv + vec2(x, y) / size;
            float w = exp(-abs(at(uv).z - z) / (0.02 * -z + 0.05));
            sum += texture2D(shade, uv) * w;
            weight += w;
          }
          sum /= weight;
          vec3 tint = light / (max(light.r, max(light.g, light.b)) + 0.04); // 面の色の代わり
          light = light * mix(1.0, sum.a, amount) + sum.rgb * tint * 0.42 * amount;
        }
        // 空気に散る日の光。日の方向の遠くほど、暖かく明るくかすむ
        float glare = max(dot(normalize(place), sun), 0.0), away = 1.0 - exp(-min(-place.z, 6000.0) / 1500.0);
        light += vec3(1.0, 0.86, 0.66) * (0.10 * pow(glare, 3.0) + 0.30 * pow(glare, 18.0)) * away;
        light = (light + texture2D(halo, vUv).rgb * 0.05) * texture2D(meter, vec2(0.5)).r;
        vec2 off = vUv - 0.5;
        light *= 1.0 - 0.38 * dot(off, off); // レンズの周りの、わずかな暗さ
        gl_FragColor = vec4(light, 1.0);
        #include <tonemapping_fragment>
        // 中間を引き締めて、眠い画にしない
        vec3 c = clamp(gl_FragColor.rgb, 0.0, 1.0);
        c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.2);
        gl_FragColor.rgb = max(c * vec3(1.03, 1.0, 0.955), 0.0); // 午後の日差しの、暖かい色
        #include <colorspace_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, smoothstep(0.0, 1.0, gl_FragColor.rgb), 0.66);
        // 写真のような、暗い所ほど見える細かい粒
        vec2 cell = gl_FragCoord.xy + vec2(tick * 37.0, tick * 91.0);
        float grain = fract(sin(dot(mod(cell, 1031.0), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
        gl_FragColor.rgb += grain * 0.022 * (1.0 - 0.6 * dot(gl_FragColor.rgb, vec3(0.333)));
        gl_FragColor.rgb += (fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))) - 0.5) / 255.0; // 空の縞を防ぐ
      }`);
  }

  setSize() {
    this.renderer.getDrawingBufferSize(this.size);
    this.color.setSize(this.size.x, this.size.y);
    this.shade.setSize(this.size.x, this.size.y);
    this.halos.forEach((halo, i) => halo.setSize(Math.max(1, this.size.x >> (i + 1)), Math.max(1, this.size.y >> (i + 1))));
  }

  /** 視点を切り替えたときに呼ぶ。露出を、次のコマですぐに合わせる。 */
  snap() { this.last = 0; }

  /** 露出を測り、明るい所のにじみを作る。 */
  #expose() {
    const { renderer, meters, halos, shrink, spread, measure } = this, now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000);
    const draw = (quad, target) => { renderer.setRenderTarget(target); quad.render(renderer); };
    Object.assign(measure.material.uniforms.before, { value: meters[0].texture });
    measure.material.uniforms.pace.value = this.last ? 1 - Math.exp(-dt * 1.6) : 1;
    this.last = now;
    draw(measure, meters[1]);
    meters.reverse();
    const small = shrink.material.uniforms, wide = spread.material.uniforms;
    small.meter.value = this.finish.material.uniforms.meter.value = meters[0].texture;
    halos.forEach((halo, i) => {
      const from = i ? halos[i - 1] : this.color;
      small.image.value = from.texture;
      small.texel.value.set(1 / from.width, 1 / from.height);
      small.first.value = i ? 0 : 1;
      draw(shrink, halo);
    });
    const { autoClear } = renderer;
    renderer.autoClear = false;
    for (let i = HALOS - 1; i > 0; i--) {
      wide.image.value = halos[i].texture;
      wide.texel.value.set(1 / halos[i].width, 1 / halos[i].height);
      draw(spread, halos[i - 1]);
    }
    renderer.autoClear = autoClear;
  }

  render() {
    const { renderer } = this;
    renderer.setRenderTarget(this.color);
    renderer.render(this.scene, this.camera);
    if (this.shading) {
      this.occlusion.material.uniforms.zoom.value = this.camera.projectionMatrix.elements[5] / 2;
      renderer.setRenderTarget(this.shade);
      this.occlusion.render(renderer);
    }
    this.#expose();
    this.finish.material.uniforms.tick.value = Math.floor(performance.now() / 42) % 29;
    this.finish.material.uniforms.amount.value = this.shading ? 1 : 0;
    if (this.sun) this.finish.material.uniforms.sun.value.copy(this.sun()).transformDirection(this.camera.matrixWorldInverse);
    renderer.setRenderTarget(null);
    this.finish.render(renderer);
  }
}
