// 仕上げ。奥行きから、物の付け根やすき間の陰を求めて重ね、最後に写真のような階調へ変換する。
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

export class Post {
  constructor(renderer, scene, camera) {
    Object.assign(this, { renderer, scene, camera, shading: true });
    this.color = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, stencilBuffer: true, resolveStencilBuffer: false });
    this.color.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedInt248Type);
    this.color.depthTexture.format = THREE.DepthStencilFormat; // 川の形のくり抜きに、ステンシルを使う
    this.shade = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    const depth = { value: this.color.depthTexture }, unproject = { value: camera.projectionMatrixInverse }, size = { value: new THREE.Vector2() };
    this.size = size.value;
    this.shader = (uniforms, fragmentShader) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { depth, unproject, size, ...uniforms }, vertexShader: VERTEX, fragmentShader, depthTest: false, depthWrite: false }));

    this.occlusion = this.shader({ zoom: { value: 1 } }, `${DEPTH}
      uniform vec2 size;
      uniform float zoom;
      void main() {
        vec3 p = at(vUv);
        if (-p.z > 420.0) { gl_FragColor = vec4(1.0); return; }
        // 隣の画素のうち、奥行きの近い側から面の向きを求める
        vec2 px = 1.0 / size;
        vec3 l = p - at(vUv - vec2(px.x, 0.0)), r = at(vUv + vec2(px.x, 0.0)) - p;
        vec3 d = p - at(vUv - vec2(0.0, px.y)), u = at(vUv + vec2(0.0, px.y)) - p;
        vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u));
        float reach = clamp(-p.z * 0.09, 0.7, 5.0);          // 陰の届く距離 (m)。遠くほど大きな陰だけを見る
        float disk = min(reach * zoom / -p.z, 0.16);          // 画面の高さに対する半径
        float turn = 6.2832 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
        float sum = 0.0;
        for (int i = 0; i < 18; i++) {
          float k = (float(i) + 0.5) / 18.0, a = turn + float(i) * 2.39996;
          vec3 v = at(vUv + vec2(cos(a), sin(a)) * disk * sqrt(k) * vec2(size.y / size.x, 1.0)) - p;
          float dd = dot(v, v), near = max(0.0, 1.0 - dd / (reach * reach));
          sum += max(0.0, dot(v, n) - 0.015 - 0.0012 * -p.z) / sqrt(dd + 1e-4) * near;
        }
        float open_ = pow(clamp(1.0 - sum / 18.0 * 2.1, 0.0, 1.0), 1.4);
        gl_FragColor = vec4(mix(open_, 1.0, smoothstep(250.0, 420.0, -p.z)));
      }`);

    this.finish = this.shader({ color: { value: this.color.texture }, shade: { value: this.shade.texture }, amount: { value: 1 } }, `${DEPTH}
      uniform sampler2D color, shade;
      uniform vec2 size;
      uniform float amount;
      void main() {
        vec3 light = texture2D(color, vUv).rgb;
        if (amount > 0.0) {
          // ざらつきを、同じ奥行きの画素どうしでならす
          float z = at(vUv).z, sum = 0.0, weight = 0.0;
          for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) {
            vec2 uv = vUv + vec2(x, y) / size;
            float w = exp(-abs(at(uv).z - z) / (0.02 * -z + 0.05));
            sum += texture2D(shade, uv).r * w;
            weight += w;
          }
          light *= mix(1.0, sum / weight, amount);
        }
        gl_FragColor = vec4(light, 1.0);
        #include <tonemapping_fragment>
        // 中間を引き締めて、眠い画にしない
        vec3 c = clamp(gl_FragColor.rgb, 0.0, 1.0);
        c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.12);
        gl_FragColor.rgb = c;
        #include <colorspace_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, smoothstep(0.0, 1.0, gl_FragColor.rgb), 0.55);
        gl_FragColor.rgb += (fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))) - 0.5) / 255.0; // 空の縞を防ぐ
      }`);
  }

  setSize() {
    this.renderer.getDrawingBufferSize(this.size);
    this.color.setSize(this.size.x, this.size.y);
    this.shade.setSize(this.size.x, this.size.y);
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
    this.finish.material.uniforms.amount.value = this.shading ? 1 : 0;
    renderer.setRenderTarget(null);
    this.finish.render(renderer);
  }
}
