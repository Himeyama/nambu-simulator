// 形を集めて、材質ごとに1つのメッシュへまとめる道具。uv は実寸（m）で持ち、写真の質感を正しい大きさで貼る。
import * as THREE from "three/webgpu";

export function random(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (from, to) => from + (to - from) * next();
  next.pick = list => list[Math.floor(next() * list.length)];
  return next;
}

const linear = new Map();
export function rgb(hex) {
  if (!linear.has(hex)) linear.set(hex, new THREE.Color(hex).toArray());
  return linear.get(hex);
}

const v = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();

export class Kit {
  parts = new Map();
  matrix = new THREE.Matrix4();
  stack = [];
  seed = 0;

  push(matrix) { this.stack.push(this.matrix.clone()); this.matrix.multiply(matrix); return this; }
  pop() { this.matrix.copy(this.stack.pop()); return this; }
  at(x, y, z, ry = 0, rx = 0, rz = 0) {
    return this.push(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")).setPosition(x, y, z));
  }

  bucket(name) {
    let b = this.parts.get(name);
    if (!b) this.parts.set(name, b = { position: [], normal: [], uv: [], color: [], wx: [] });
    return b;
  }

  // a 左下, b 右下, c 右上, d 左上（表から見て）。wx は 汚れの計算用: [_, 上端からの距離, 種, _]。
  quad(name, a, b, c, d, uv, color, wx) {
    const out = this.bucket(name);
    const p = [a, b, c, d].map(q => v.fromArray(q).applyMatrix4(this.matrix).toArray());
    e1.set(p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]);
    e2.set(p[3][0] - p[0][0], p[3][1] - p[0][1], p[3][2] - p[0][2]);
    if (e2.lengthSq() < 1e-10) e2.set(p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]);
    const n = e1.cross(e2).normalize();
    const c3 = rgb(color);
    for (const i of [0, 1, 2, 0, 2, 3]) {
      out.position.push(...p[i]);
      out.normal.push(n.x, n.y, n.z);
      out.uv.push(...uv[i]);
      out.color.push(...c3);
      out.wx.push(...(wx ? wx[i] : [0, 9, this.seed, 0]));
    }
  }

  box(name, x0, y0, z0, x1, y1, z1, color) {
    const s = this.seed * 7.3, h = y1 - y0;
    const side = (a, b, c, d, u0, u1) => this.quad(name, a, b, c, d,
      [[u0 + s, y0], [u1 + s, y0], [u1 + s, y1], [u0 + s, y1]], color,
      [[0, h, this.seed, 0], [0, h, this.seed, 0], [0, 0, this.seed, 0], [0, 0, this.seed, 0]]);
    side([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], x0, x1);
    side([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], -x1, -x0);
    side([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], -z1, -z0);
    side([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], z0, z1);
    const flat = [[x0 + s, z0], [x1 + s, z0], [x1 + s, z1], [x0 + s, z1]];
    this.quad(name, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [flat[3], flat[2], flat[1], flat[0]], color);
    this.quad(name, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], flat, color);
  }

  // three.js の形をそのまま足す。
  shape(name, geometry, color, scale = 1) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const out = this.bucket(name), c3 = rgb(color);
    const nm = new THREE.Matrix3().getNormalMatrix(this.matrix);
    const { position, normal, uv } = g.attributes;
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(this.matrix);
      out.position.push(v.x, v.y, v.z);
      v.fromBufferAttribute(normal, i).applyMatrix3(nm).normalize();
      out.normal.push(v.x, v.y, v.z);
      out.uv.push(uv.getX(i) * scale, uv.getY(i) * scale);
      out.color.push(...c3);
      out.wx.push(0, 9, this.seed, 0);
    }
  }

  // 2点を結ぶ丸棒。
  rod(name, a, b, r, color, sides = 8, r1 = r) {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), dir = to.clone().sub(from), len = dir.length();
    const g = new THREE.CylinderGeometry(r1, r, len, sides, 1);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    this.push(new THREE.Matrix4().compose(from.add(to).multiplyScalar(.5), q, new THREE.Vector3(1, 1, 1)));
    this.shape(name, g, color, Math.max(len, .2));
    this.pop();
  }

  // (x0,z0) から (x1,z1) への壁。表は、左から右へ見たときの手前側。holes は [{x,y,w,h}]。
  wall(name, x0, z0, x1, z1, y0, y1, color, holes = [], reveal = .1) {
    const w = Math.hypot(x1 - x0, z1 - z0), h = y1 - y0;
    this.at(x0, y0, z0, Math.atan2(-(z1 - z0), x1 - x0));
    const xs = [...new Set([0, w, ...holes.flatMap(o => [o.x, o.x + o.w])])].sort((a, b) => a - b);
    const ys = [...new Set([0, h, ...holes.flatMap(o => [o.y, o.y + o.h])])].sort((a, b) => a - b);
    const s = this.seed * 7.3;
    for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) {
      const a = xs[i], b = xs[i + 1], c = ys[j], d = ys[j + 1], mx = (a + b) / 2, my = (c + d) / 2;
      if (holes.some(o => mx > o.x && mx < o.x + o.w && my > o.y && my < o.y + o.h)) continue;
      // 窓の下は、窓台から雨だれが始まる
      const above = holes.filter(o => mx > o.x && mx < o.x + o.w && o.y >= d - 1e-6).map(o => o.y);
      const top = above.length ? Math.min(...above) : h;
      this.quad(name, [a, c, 0], [b, c, 0], [b, d, 0], [a, d, 0],
        [[a + s, c + y0], [b + s, c + y0], [b + s, d + y0], [a + s, d + y0]], color,
        [[0, top - c, this.seed, 0], [0, top - c, this.seed, 0], [0, top - d, this.seed, 0], [0, top - d, this.seed, 0]]);
    }
    for (const o of holes) {
      const X = o.x + o.w, Y = o.y + o.h, r = -(o.reveal ?? reveal);
      const uv = [[0, 0], [-r, 0], [-r, o.h], [0, o.h]], flat = [[0, 0], [o.w, 0], [o.w, -r], [0, -r]];
      this.quad(name, [o.x, o.y, 0], [o.x, o.y, r], [o.x, Y, r], [o.x, Y, 0], uv, color);
      this.quad(name, [X, o.y, r], [X, o.y, 0], [X, Y, 0], [X, Y, r], uv, color);
      this.quad(name, [o.x, Y, r], [X, Y, r], [X, Y, 0], [o.x, Y, 0], flat, color);
      this.quad(name, [o.x, o.y, 0], [X, o.y, 0], [X, o.y, r], [o.x, o.y, r], flat, color);
      o.fill?.(this, o);
    }
    this.pop();
  }

  build(materials) {
    const group = new THREE.Group();
    for (const [name, b] of this.parts) {
      const g = new THREE.BufferGeometry();
      for (const [key, size] of [["position", 3], ["normal", 3], ["uv", 2], ["color", 3], ["wx", 4]])
        g.setAttribute(key, new THREE.BufferAttribute(new Float32Array(b[key]), size));
      if (!materials[name]) throw new Error(`材質がない: ${name}`);
      const mesh = new THREE.Mesh(g, materials[name]);
      mesh.name = name;
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    this.parts.clear();
    return group;
  }
}
