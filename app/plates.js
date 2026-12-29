// 信号機の腕に付ける、交差点の名前の標識（主要地点）。白い板に、青い縁と青い文字。形は、写真に合わせてある。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const CELL = [400, 128], COLS = 5; // 絵1枚の画素と、横に並べる数。いちばん初めの1枚は、板の裏と金具の灰色
const TALL = 0.56, WIDE = (TALL * CELL[0]) / CELL[1]; // 板の高さと、いちばん広いときの幅 (m)
const AT = [-1.08, -0.085]; // 柱から見た、板の中心の横と前後の位置 (m)
const BLUE = "#1d3c94", FONT = '"BIZ UDPGothic", "Yu Gothic", "Hiragino Sans", sans-serif';

export class NamePlates {
  /** names は [日本語, 英語] の並び。most は、一度に描く数。 */
  constructor(world, names, most) {
    const list = [...new Map(names.map((n) => [n[0], n])).values()], canvas = document.createElement("canvas"), rows = Math.ceil((list.length + 1) / COLS);
    Object.assign(canvas, { width: CELL[0] * COLS, height: CELL[1] * rows });
    const g = canvas.getContext("2d");
    g.fillStyle = "#a9adae";
    g.fillRect(0, 0, ...CELL);
    this.cells = new Map();
    list.forEach((name, i) => { const k = i + 1, x = (k % COLS) * CELL[0], y = Math.floor(k / COLS) * CELL[1]; this.cells.set(name[0], { x: x / canvas.width, y: y / canvas.height, w: this.#draw(g, x, y, name) }); });
    const map = new THREE.CanvasTexture(canvas);
    map.flipY = false;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const gray = (geometry) => { geometry.attributes.uv.array.fill(-1); return geometry; };
    // 表は、走ってくる車（-z）へ向ける。金具は、腕と板をつなぐ
    const front = new THREE.PlaneGeometry(1, TALL).rotateY(Math.PI).translate(0, 0, -0.016), { uv } = front.attributes;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    const shape = mergeGeometries([front, gray(new THREE.BoxGeometry(1, TALL, 0.03)), ...[-0.3, 0.3].map((x) => gray(new THREE.BoxGeometry(0.04, TALL * 0.8, 0.1).translate(x, 0, 0.06)))]);
    this.cell = new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3);
    shape.setAttribute("cell", this.cell);
    this.material = new THREE.MeshStandardMaterial({ map, roughness: 0.45 });
    this.material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 cell;")
        .replace("#include <uv_vertex>", `#include <uv_vertex>\nvMapUv = uv.x < 0.0 ? vec2(${(0.5 / COLS).toFixed(5)}, ${(0.5 / rows).toFixed(6)}) : cell.xy + vec2(uv.x * cell.z / ${COLS.toFixed(1)}, uv.y / ${rows.toFixed(1)});`);
    };
    this.material.customProgramCacheKey = () => `name-plates ${rows}`;
    this.mesh = new THREE.InstancedMesh(shape, this.material, most);
    Object.assign(this.mesh, { count: 0, frustumCulled: false, receiveShadow: true, castShadow: true });
    world.add(this.mesh);
  }

  /** 1枚を描き、使った幅の割合を返す。 */
  #draw(g, x, y, [japanese, english]) {
    const [w, h] = CELL, EDGE = 5, PAD = 17, big = english ? 58 : 66, small = 33;
    g.textAlign = "center";
    g.textBaseline = "alphabetic";
    const width = (text, font) => { g.font = font; return g.measureText(text).width; };
    const fonts = [`bold ${big}px ${FONT}`, `bold ${small}px Arial, Helvetica, sans-serif`];
    const used = Math.min(w, Math.max(200, Math.max(width(japanese, fonts[0]), english ? Math.min(width(english, fonts[1]), w * 1.1) : 0) + PAD * 2));
    g.fillStyle = "#f7f8f7";
    g.fillRect(x, y, w, h);
    g.strokeStyle = BLUE;
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(x + EDGE, y + EDGE, used - EDGE * 2, h - EDGE * 2, 6);
    g.stroke();
    g.fillStyle = BLUE;
    const write = (text, font, line) => { g.font = font; g.fillText(text, x + used / 2, y + line, used - PAD * 2); }; // 長い名前は、字の幅を縮めて収める
    write(japanese, fonts[0], english ? 67 : 88);
    if (english) write(english, fonts[1], 106);
    return used / w;
  }

  begin() { this.mesh.count = 0; }
  /** 向き a の信号機の柱が、(x, z) に立っている。y は、板の中心の高さ。 */
  add(name, x, y, z, a, dummy) {
    const cell = this.cells.get(name), i = this.mesh.count;
    if (!cell || i >= this.cell.count) return;
    const sin = Math.sin(a), cos = Math.cos(a), side = AT[0] - 0.875 + (cell.w * WIDE) / 2 + (1 - cell.w) * 0.55; // 灯器の近くへ寄せる
    dummy.position.set(x + cos * side + sin * AT[1], y, z - sin * side + cos * AT[1]);
    dummy.rotation.set(0, a, 0);
    dummy.scale.set(cell.w * WIDE, 1, 1);
    dummy.updateMatrix();
    dummy.scale.setScalar(1);
    this.mesh.setMatrixAt(i, dummy.matrix);
    this.cell.setXYZ(i, cell.x, cell.y, cell.w);
    this.mesh.count++;
  }
  end() { this.mesh.instanceMatrix.needsUpdate = this.cell.needsUpdate = true; }
}
