// 建物の壁の絵。1枚が「1階分 × 1部屋分」で、座標は 128 × 128、上が 0。
// 色のほかに、壁の面からの奥行き・ガラスの所・建物の色で塗る所を持ち、surface.js がベランダや窓枠を立体に見せる。
import * as THREE from "three";

export const DEEP = 1.2; // 表せる奥行き (m)
const WALL = 0.05; // 壁の面。いちばん手前 (0) は、窓台や雨どいのために空けておく
const SIZE = 512;

/** 奥行き depth (m) の四角。glass はガラス、paint は建物ごとの色を掛ける所。 */
export function put(g, color, depth, x, y, w, h, { glass = false, paint = false } = {}) {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
  g.aux.fillStyle = `rgb(${Math.round(255 * (1 - depth / DEEP))}, ${glass ? 0 : 255}, ${paint ? 255 : 0})`;
  g.aux.fillRect(x, y, w, h);
}
/** 手すりの格子など、手前に浮いた細い物。奥まで伸びて見えないように、別の層（色の絵の透明度）に描く。色は建物ごとに決まる。 */
export const bar = (g, x, y, w, h) => { g.front.fillStyle = "#fff"; g.front.fillRect(x, y, w, h); };
const paint = { paint: true }, glass = { glass: true };
const ALLOY = "#a3a8a9", DARK = "#4a4f51", GLASS = "#47555d";

/** 引き違いのサッシ。壁に depth だけ埋まり、左右の障子は前後にずれる。 */
export function sash(g, x, y, w, h, { depth = 0.1, panes = 2, frame = ALLOY, bar = 2, sill = true, across = 0 } = {}) {
  put(g, frame, depth, x, y, w, h);
  const wide = (w - bar) / panes;
  for (let i = 0; i < panes; i++) {
    const at = x + bar + i * wide, back = depth + 0.03 + (i % 2) * 0.03;
    put(g, frame, back - 0.02, at - bar * 0.5, y + bar, wide, h - bar * 2);
    put(g, GLASS, back, at + bar * 0.4, y + bar * 1.7, wide - bar * 1.7, h - bar * 3.6, glass);
    if (across) put(g, frame, back - 0.02, at, y + h * across, wide, bar * 0.8);
  }
  if (sill) put(g, "#c9ccca", Math.max(0, depth - 0.1), x - 2, y + h, w + 4, 2.4);
}
/** 換気口のふた。 */
export function vent(g, x, y) {
  for (const [r, depth, color] of [[4.4, 0.0, "#d3d5d2"], [3, 0.05, "#7d8280"]]) for (const [c, tint] of [[g, color], [g.aux, `rgb(${Math.round(255 * (1 - depth / DEEP))}, 255, 0)`]]) {
    c.fillStyle = tint;
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fill();
  }
}
export const wallFace = (g, color = "#ffffff") => put(g, color, WALL, 0, 0, 128, 128, paint);
export const pipe = (g, x) => { put(g, "#cfd0cb", 0, x, 0, 2.6, 128); put(g, "#8f9390", 0, x - 0.8, 40, 4.2, 2); };
/** 横の目地。 */
const joint = (g, y) => put(g, "#a9a8a3", WALL + 0.012, 0, y, 128, 0.7, paint);
/** 室外機。 */
export function cooler(g, x, y, depth = 0) {
  put(g, "#d9dad5", depth, x, y, 32, 24);
  for (let k = 0; k < 9; k++) put(g, k % 2 ? "#8d9290" : "#b9bdb9", depth + 0.03, x + 3, y + 3 + k * 2, 18, 1.2);
  put(g, "#c3c6c2", depth + 0.01, x + 24, y + 3, 6, 18);
}

/** 奥まったベランダや廊下。奥の壁は inner(g, 奥行き) が描く。 */
function loggia(g, back, inner) {
  put(g, "#d9d7d0", back, 0, 0, 128, 128, paint);
  inner(back);
  put(g, "#f4f3ef", 0.02, 0, 0, 128, 9, paint); // 上の階の床の端
  put(g, "#b4b2ac", 0.06, 0, 9, 128, 1.4, paint); // 水切り
  put(g, "#f4f3ef", 0.02, 0, 124, 128, 4, paint);
}
/** ベランダの奥の、床までの窓。 */
const terrace = (g) => (back) => {
  sash(g, 16, 24, 62, 104, { depth: back, bar: 2, sill: false });
  sash(g, 88, 46, 26, 40, { depth: back, bar: 1.8 });
  put(g, "#e1e2de", back - 0.25, 84, 16, 30, 9); // 換気の箱
  cooler(g, 86, 98, back - 0.35);
};
const divider = (g, y = 9) => { put(g, "#d5d8d4", 0.06, 0, y, 4.3, 124 - y); };

export const WALLS = {
  /** 腰壁のあるベランダ。 */
  apartment: (g) => {
    loggia(g, 1.05, terrace(g));
    divider(g);
    put(g, "#ffffff", 0.03, 0, 80, 128, 44, paint);
    put(g, "#8f8d88", 0.05, 63.5, 80, 0.8, 44, paint);
    bar(g, 0, 73, 128, 2);
    for (const x of [16, 48, 80, 112]) bar(g, x, 75, 1.6, 5);
    put(g, "#dddcd6", 0, 0, 79, 128, 2.2, paint);
  },
  /** 縦格子の手すりのベランダ。 */
  rail: (g) => {
    loggia(g, 1.05, terrace(g));
    divider(g);
    for (let x = 1; x < 128; x += 4.27) bar(g, x, 78, 1.1, 42);
    bar(g, 0, 75, 128, 2.6);
    bar(g, 0, 118, 128, 2);
  },
  /** 半透明のパネルの手すりのベランダ。 */
  screen: (g) => {
    loggia(g, 1.05, terrace(g));
    divider(g);
    for (let x = 0; x < 128; x += 32) {
      put(g, "#9fb0b2", 0.05, x + 1, 77, 31, 47);
      put(g, "#7c8385", 0.02, x, 76, 1.6, 48);
    }
    put(g, "#8d9395", 0, 0, 75, 128, 3);
  },
  /** 玄関の並ぶ外廊下。 */
  gallery: (g) => {
    loggia(g, 1.15, (back) => {
      put(g, "#5d5650", back - 0.04, 15, 28, 34, 100); // 玄関の枠と扉
      put(g, "#8a7868", back, 17.5, 30.5, 29, 98);
      put(g, "#c9ccca", back - 0.06, 42, 78, 2, 13);
      put(g, "#b9bcb8", back - 0.03, 53, 52, 9, 76); // メーターの扉
      sash(g, 72, 42, 40, 38, { depth: back, bar: 1.8 });
      for (let x = 74; x < 112; x += 4) put(g, "#b7bbba", back - 0.06, x, 42, 0.9, 38); // 面格子
      put(g, "#fff6dd", back - 0.1, 26, 15, 13, 4); // 天井の明かり
    });
    put(g, "#ffffff", 0.03, 0, 82, 128, 42, paint);
    put(g, "#c9c8c2", 0, 0, 80, 128, 2.4, paint);
    put(g, "#cfd0cb", 0, 121, 82, 2.6, 46);
  },
  /** 建物の端の壁。小さな窓が1つ。 */
  gable: (g) => {
    wallFace(g);
    joint(g, 0);
    sash(g, 50, 40, 26, 42, { depth: 0.14, panes: 1 });
    vent(g, 98, 30);
  },
  /** 事務所の横に連なる窓。 */
  office: (g) => {
    wallFace(g);
    put(g, "#8d9293", 0.2, 0, 32, 128, 62);
    for (const x of [0, 64]) {
      put(g, GLASS, 0.24, x + 2.4, 46, 59, 46, glass);
      put(g, GLASS, 0.24, x + 2.4, 34.4, 59, 9.5, glass);
    }
    put(g, "#c6c9c7", 0, 0, 94, 128, 3);
    put(g, "#dddcd8", 0.02, 0, 28, 128, 4, paint);
    joint(g, 8);
    joint(g, 112);
    put(g, "#a9a8a3", WALL + 0.012, 0, 97, 0.7, 31, paint);
    put(g, "#a9a8a3", WALL + 0.012, 64, 97, 0.7, 31, paint);
  },
  /** 柱と梁の間に、奥まった窓が並ぶ事務所。 */
  frame: (g) => {
    put(g, "#ffffff", 0.02, 0, 0, 128, 128, paint);
    put(g, "#c9c7c1", 0.34, 12, 20, 104, 92, paint);
    sash(g, 14, 22, 100, 70, { depth: 0.34, panes: 3, frame: DARK, bar: 2.2, across: 0.24, sill: false });
    put(g, "#e9e7e1", 0.3, 12, 92, 104, 20, paint);
  },
  /** 縦長の窓が2つずつ並ぶ壁。 */
  slit: (g) => {
    wallFace(g);
    joint(g, 0);
    joint(g, 64);
    for (const x of [16, 74]) sash(g, x, 24, 38, 74, { depth: 0.17, panes: 1, frame: DARK, across: 0.68 });
  },
  /** 住宅の、日当たりのよい側の窓。 */
  house: (g) => {
    wallFace(g);
    put(g, "#e9e9e4", 0, 30, 30, 68, 60); // 窓の枠
    sash(g, 33, 33, 62, 53, { depth: 0.06, frame: "#e4e5e1", bar: 2.2 });
    put(g, "#dfe0dc", 0, 28, 24, 72, 7); // 巻き上げ雨戸の箱
    pipe(g, 122);
  },
  /** 住宅の、横や裏の小さな窓。 */
  houseSide: (g) => {
    wallFace(g);
    put(g, "#e4e5e1", 0, 46, 38, 32, 30);
    sash(g, 48.5, 40.5, 27, 24, { depth: 0.06, frame: "#dfe0dc", bar: 1.8 });
    vent(g, 96, 34);
  },
  glass: (g) => {
    put(g, "#4c5a61", 0.1, 0, 0, 128, 128, glass);
    put(g, "#33434c", 0.08, 0, 100, 128, 28, glass); // 床のある所
    put(g, "#a9b1b3", 0.03, 0, 97, 128, 2.6);
    put(g, "#a9b1b3", 0.03, 0, 28, 128, 1.8);
    put(g, "#b9c0c1", 0, 0, 0, 3, 128);
    put(g, "#a1a9ab", 0.02, 63, 0, 2, 128);
  },
  ribbon: (g) => {
    wallFace(g);
    put(g, "#6d7577", 0.16, 0, 32, 128, 62);
    for (const x of [0, 32, 64, 96]) put(g, GLASS, 0.2, x + 1.2, 34, 29.8, 57.5, glass);
    put(g, "#d3d6d5", 0, 0, 93, 128, 2.6);
    joint(g, 0);
    joint(g, 112);
  },
  band: (g) => {
    wallFace(g);
    put(g, "#7f8a90", 0.14, 0, 38, 128, 54);
    for (const x of [0, 64]) put(g, GLASS, 0.18, x + 3, 41, 58, 48, glass);
    put(g, "#e1e4e6", 0, 0, 91, 128, 3);
    joint(g, 0);
  },
  /** 倉庫や工場。上の方に、横長の窓。 */
  shed: (g) => {
    wallFace(g);
    put(g, "#8f9492", 0.01, 0, 0, 128, 2.4);
    put(g, "#d3d5d2", 0.01, 32, 20, 64, 24);
    sash(g, 34, 22, 60, 20, { depth: 0.08, panes: 4, bar: 1.4 });
    pipe(g, 124);
  },
};

/**
 * 奥まったベランダや玄関。[左, 右, 上, 手前の壁の上端, 床, 奥の壁までの奥行き (m), 室外機があるか]。左右と上下は絵の座標。外廊下は、部屋の境に仕切りが無いので、左右を大きく取る。
 * 凹凸を少しずつ探る方法では、深い所の床や仕切りが段々に崩れるので、箱とみなして、視線の当たる所を直に求める。
 */
export const CAVES = {
  apartment: [4.3, 128, 10.4, 79, 124, 1.05, 0],
  rail: [4.3, 128, 10.4, 124, 124, 1.05, 1],
  screen: [4.3, 128, 10.4, 75, 124, 1.05, 0],
  gallery: [-6400, 6400, 10.4, 80, 124, 1.15, 0],
};
/** 箱を、シェーダーに渡す形にする。[左, 床の側の端, 右, 上] と [奥行き, 床, 室外機]。v は下が 0。 */
export const holes = (list) => ({
  hole: list.map((c) => (c ? new THREE.Vector4(c[0] / 128, 1 - c[3] / 128, c[1] / 128, 1 - c[2] / 128) : new THREE.Vector4())),
  cave: list.map((c) => (c ? new THREE.Vector3(c[5], 1 - c[4] / 128, c[6]) : new THREE.Vector3())),
});

/** 描いた絵から、色の絵と、奥行き・つや・塗り・すき間の暗さの絵を作る。cells は、縦横に並べた絵の数。 */
function pictures(draw, cells) {
  const size = SIZE * cells, [g, aux, front] = [0, 1, 2].map(() => {
    const context = Object.assign(document.createElement("canvas"), { width: size, height: size }).getContext("2d", { willReadFrequently: true });
    if (cells === 1) context.scale(size / 128, size / 128);
    return context;
  });
  g.fillStyle = "#fff";
  g.fillRect(0, 0, size, size);
  Object.assign(g, { aux, front });
  draw(g);
  const from = g.getImageData(0, 0, size, size).data, mark = aux.getImageData(0, 0, size, size).data, thin = front.getImageData(0, 0, size, size).data, n = size * size;
  const color = new Uint8Array(n * 4), info = new Uint8Array(n * 4), high = new Float32Array(n);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const s = (y * size + x) * 4, o = (size - 1 - y) * size + x, d = o * 4; // 行 0 を下にして、v の向きにそろえる
    for (let k = 0; k < 3; k++) color[d + k] = from[s + k];
    color[d + 3] = 255 - thin[s + 3];
    if (mark[s + 3] > 127) for (let k = 0; k < 3; k++) info[d + k] = mark[s + k];
    else { // 奥行きを決めずに描いた絵は、暗い所をガラス、ほかは暗いほど深い溝とみなす
      const dark = from[s] < 0x68;
      info[d] = Math.round(255 * (1 - (dark ? 0.14 : WALL + (1 - from[s] / 255) * 0.05) / DEEP));
      info[d + 1] = dark ? 20 : 255;
      info[d + 2] = 255;
    }
    high[o] = info[d];
  }
  // 周りより奥まった所ほど暗い。周りの高さの平均は、縦横に分けてならして求める
  const soft = blur(blur(high, size, 1, size), size, size, 1);
  for (let i = 0; i < n; i++) info[i * 4 + 3] = Math.round(255 * Math.max(0.3, 1 - Math.max(0, soft[i] - high[i]) / 255 * DEEP * 0.95));
  return { color, info, size };
}
/** step は隣の画素、line は次の列までの間隔。端は反対の端につながる。 */
function blur(list, size, step, line) {
  const out = new Float32Array(list.length), r = SIZE >> 4;
  for (let k = 0; k < size; k++) {
    const start = k * line;
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += list[start + ((i + size) % size) * step];
    for (let i = 0; i < size; i++) {
      out[start + i * step] = sum / (2 * r + 1);
      sum += list[start + ((i + r + 1) % size) * step] - list[start + ((i - r + size) % size) * step];
    }
  }
  return out;
}
function finish(map, srgb) {
  Object.assign(map, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
  if (srgb) map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

const FAR = ["house", "houseSide", "apartment", "rail", "gallery", "gable", "office", "frame", "slit", "shed"], drawn = {}; // 外側の街 (city.js) でも使う絵
/** 壁の絵 [色, 奥行きなど]。 */
export function wallTexture(draw, cells = 1, name = null) {
  const { color, info, size } = pictures(draw, cells);
  if (FAR.includes(name)) drawn[name] = [color, info];
  return [color, info].map((data, i) => finish(new THREE.DataTexture(data, size, size), !i));
}
/** 外側の街の壁に使う絵を、番号で選べるように重ねる。LAYER は絵の番号。 */
export const LAYER = Object.fromEntries(FAR.map((name, i) => [name, i]));
export const FAR_HOLES = holes(FAR.map((name) => CAVES[name]));
export function stacked() {
  return [0, 1].map((part) => {
    const data = new Uint8Array(SIZE * SIZE * 4 * FAR.length);
    FAR.forEach((name, i) => data.set((drawn[name] ??= Object.values((({ color, info }) => [color, info])(pictures(WALLS[name], 1))))[part], i * SIZE * SIZE * 4));
    return finish(new THREE.DataArrayTexture(data, SIZE, SIZE, FAR.length), !part);
  });
}

/** 壁を立体に見せる GLSL。色は colorAt_（透明度 = 0 なら、手前の細い棒）、奥行きなどは infoAt_（赤 = 高さ、緑 = 0 ならガラス、青 = 塗る所、透明度 = すき間の明るさ）で読む。 */
export const CARVE = (map, info, place) => `
  vec2 gx_, gy_;
  float layer_ = 0.0, sunny_ = 1.0, nook_ = 1.0, glassy_ = 0.0;
  vec4 colorAt_(vec2 uv) { return textureGrad(${map}, ${place}, gx_, gy_); }
  vec4 infoAt_(vec2 uv) { return textureGrad(${info}, ${place}, gx_, gy_); }
  float depthAt_(vec2 uv) { return (1.0 - infoAt_(uv).r) * ${DEEP.toFixed(1)}; }
  float into_ = 0.0; // 奥まった箱の中なら、壁の面からの奥行き (m)
  int side_ = 0; // 箱のどの面か。0 = 奥の壁、1 = 仕切り、2 = 床、3 = 天井、4 = 室外機の上や横
  float turned_ = 0.0; // 仕切りの向き
  /** 浅い凹凸を細かくたどり、視線の当たる所の uv を返す。slope は、1 m 奥へ進む間に動く uv。low〜high は、隣の絵へはみ出さない範囲。reach より奥なら hit を 0 にする。 */
  vec2 carve_(vec2 uv, vec2 slope, float reach, vec2 low, vec2 high, out float hit) {
    float from = 0.0;
    hit = 1.0;
    for (int i = 1; i <= 14; i++) {
      float d = reach * float(i) / 14.0;
      if (depthAt_(clamp(uv + slope * d, low, high)) <= d) {
        for (int k = 0; k < 5; k++) { float m = (from + d) * 0.5; if (depthAt_(clamp(uv + slope * m, low, high)) <= m) d = m; else from = m; }
        return clamp(uv + slope * d, low, high);
      }
      from = d;
    }
    hit = 0.0;
    return clamp(uv + slope * reach, low, high);
  }
  /** 箱の中で、視線の当たる所の uv。start は、奥行き reach での uv。面の種類と奥行きを side_ と into_ に残す。 */
  vec2 enter_(vec2 start, vec2 slope, float reach, vec2 cells, vec4 hole, vec3 cave) {
    vec2 base = floor(start * cells), p = start * cells - base, rate = slope * cells;
    if (cells.x < 1.5 && p.x < hole.x * 0.5) { base.x -= 1.0; p.x += 1.0; } // 部屋の境では、絵の補間のために、仕切りを越えた所もまだ手前の部屋に見える
    p = clamp(p, hole.xy + 1e-4, hole.zw - 1e-4);
    float back = cave.x - reach;
    float tx = abs(rate.x) < 1e-5 ? 1e5 : ((rate.x > 0.0 ? hole.z : hole.x) - p.x) / rate.x;
    float ty = abs(rate.y) < 1e-5 ? 1e5 : ((rate.y > 0.0 ? hole.w : cave.y) - p.y) / rate.y;
    float t = min(back, min(tx, ty));
    side_ = t == back ? 0 : t == tx ? 1 : rate.y < 0.0 ? 2 : 3;
    turned_ = -sign(rate.x);
    if (cave.z > 0.5) { // 室外機
      vec3 box = vec3(0.672, 0.922, 0.234);
      float front = 0.7 - reach;
      vec2 q = p + rate * front;
      if (front < t && q.x > box.x && q.x < box.y && q.y < box.z) { t = front; side_ = 0; }
      else {
        float over = rate.y < 0.0 ? (box.z - p.y) / rate.y : -1.0, by = abs(rate.x) < 1e-5 ? -1.0 : ((rate.x > 0.0 ? box.x : box.y) - p.x) / rate.x;
        float ox = p.x + rate.x * over, oy = p.y + rate.y * by;
        if (over > front && over < t && ox > box.x && ox < box.y) { t = over; side_ = 4; turned_ = 0.0; }
        else if (by > front && by < t && oy < box.z) { t = by; side_ = 4; }
      }
    }
    into_ = reach + t;
    return (base + clamp(p + rate * t, hole.xy + 0.006, hole.zw - 0.006)) / cells;
  }
  /** 箱の中の点に、口から日が差すか。 */
  float inlit_(vec2 uv, vec2 toward, vec2 cells, vec4 hole) {
    vec2 q = fract(uv * cells) + toward * cells * into_, a = smoothstep(hole.xy - 0.006, hole.xy + 0.006, q) * smoothstep(hole.zw + 0.006, hole.zw - 0.006, q);
    return a.x * a.y * colorAt_(uv + toward * into_).a;
  }
  /** 奥行き depth の点に、日が当たるか。toward は、1 m 手前へ戻る間に太陽の側へ動く uv。 */
  float sunlit_(vec2 uv, float depth, vec2 toward, vec2 low, vec2 high) {
    float lit = 1.0;
    for (int i = 1; i <= 10; i++) {
      float d = depth * (1.0 - float(i) / 10.5), over = d - depthAt_(clamp(uv + toward * (depth - d), low, high));
      lit = min(lit, 1.0 - smoothstep(0.008, 0.035, over));
    }
    return lit * mix(1.0, colorAt_(clamp(uv + toward * depth, low, high)).a, smoothstep(0.1, 0.3, depth)); // 手すりの影
  }`;
/** 奥まった所の日陰と、すき間の暗さを、光に掛ける。 */
export const RECESS = `
  reflectedLight.directDiffuse *= sunny_;
  reflectedLight.directSpecular *= sunny_;
  reflectedLight.indirectDiffuse *= nook_;`;
