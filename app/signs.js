// 線路の左に立つ制限速度の標識。上り線と下り線の、それぞれの向きに立てる。各駅を出た先と、駅間が長い所では約 900 m ごとに置く。
import * as THREE from "three";
import { beside } from "./clear.js?v=43";

const SIDE = 2.5; // 線路の中心からの横位置（左が正）
const SIZE = 0.9; // 板の一辺 (m)
const BOTTOM = 1.5; // レール面から板の下端までの高さ
const SHOWN = 700; // 表示する距離 (m)
const CHUNK = 50; // 架線柱の間隔。柱と重ならないよう、間の位置に立てる

function face(limit) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const g = canvas.getContext("2d");
  g.fillStyle = "#15171a";
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = "#f7f7f4";
  g.fillRect(10, 10, 236, 236);
  g.fillStyle = "#15171a";
  g.font = "bold 190px Arial, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  g.fillText(limit, 128, 196, 216);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** 標識を立てる距離程。駅のホームと踏切は避ける。 */
function places(stations, crossings, way) {
  if (way < 0) return places([...stations].reverse().map((t) => ({ middle: -t.middle })), crossings.map((c) => -c), 1).map((s) => -s);
  const list = [];
  for (let i = 0; i < stations.length - 1; i++) {
    const end = stations[i + 1].middle - 300;
    for (let s = stations[i].middle + 130; s < end; s += 900) {
      let at = Math.ceil((s - 27) / CHUNK) * CHUNK + 27;
      while (crossings.some((c) => Math.abs(c - at) < 12)) at += CHUNK;
      list.push(at);
    }
  }
  return list;
}

export class Signs {
  constructor(world, route, lines, clear, limit) {
    const map = face(limit);
    const board = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: "#ffffff", emissiveIntensity: 0.3, roughness: 0.6 }); // 反射材の板なので、日陰でも読める明るさにする
    const metal = new THREE.MeshStandardMaterial({ color: "#8d9496", roughness: 0.6 });
    this.materials = [board, metal];
    const plate = new THREE.BoxGeometry(SIZE, SIZE, 0.04).translate(0, BOTTOM + SIZE / 2, 0);
    const front = new THREE.PlaneGeometry(SIZE, SIZE).translate(0, BOTTOM + SIZE / 2, 0.025);
    const post = new THREE.CylinderGeometry(0.04, 0.04, BOTTOM + SIZE + 0.5, 10).translate(0, (BOTTOM + SIZE - 0.7) / 2, -0.06);
    this.list = [1, -1].flatMap((way) => places(lines.stations, route.crossings, way).map((s) => [s, way])).flatMap(([s, way]) => {
      const { h } = route.at(s), angle = route.angle(s), d = way > 0 ? SIDE : lines.downAt(s) - SIDE, { x, z } = beside(route, s, d);
      if ((way < 0 || lines.look) && clear.hit(x, z, h - 0.4, h + BOTTOM + SIZE, 1.9)) return []; // 隣の線路にかかる所
      const group = new THREE.Group();
      for (const [geometry, material] of [[plate, metal], [front, board], [post, metal]]) {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.castShadow = geometry !== front;
        mesh.receiveShadow = true;
        group.add(mesh);
      }
      group.position.set(x, h + (way > 0 ? 0 : lines.riseAt(s)), z);
      group.rotation.y = angle + (way > 0 ? Math.PI : 0); // 近づいてくる電車に表を向ける
      world.add(group);
      return [{ s, group }];
    });
  }

  update(position) {
    for (const { s, group } of this.list) group.visible = Math.abs(s - position) < SHOWN;
  }
}
