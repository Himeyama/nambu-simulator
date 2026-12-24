// 終点の車止め。レールを組んだ三角の枠に、赤白の当て板と赤い灯を付ける。
// 座標は x = 線路の中心から左、y = レール面から上、z = 0 が電車の当たる面で、+z が線路の外側。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const SHOWN = 900;

function paint(geometry, value) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry, c = new THREE.Color(value);
  g.deleteAttribute("uv");
  g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
  return g;
}
const box = (w, h, d, x, y, z, value) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), value);
/** 側面から見て (z, y) の2点を結ぶ鋼材。 */
function beam(x, [z1, y1], [z2, y2], value, size = 0.12) {
  const length = Math.hypot(z2 - z1, y2 - y1);
  return paint(new THREE.BoxGeometry(size, size, length).rotateX(-Math.atan2(y2 - y1, z2 - z1)).translate(x, (y1 + y2) / 2, (z1 + z2) / 2), value);
}

function stopper() {
  const parts = [], steel = "#5c4a40";
  for (const x of [-0.565, 0.565]) {
    parts.push(beam(x, [0.3, 0], [0.3, 1.2], steel, 0.14), beam(x, [0.35, 1.1], [1.9, 0.02], steel), beam(x, [0.3, 0.06], [1.95, 0.06], steel));
    parts.push(box(0.3, 0.1, 0.34, x, 0.05, 0.3, "#3f4346"), box(0.3, 0.1, 0.34, x, 0.05, 1.85, "#3f4346"));
  }
  parts.push(box(1.3, 0.1, 0.1, 0, 0.35, 0.3, steel));
  // 当て板。赤と白のしま
  parts.push(box(2.3, 0.5, 0.16, 0, 0.98, 0.17, "#e9e9e4"));
  for (let i = -2; i <= 2; i += 1) parts.push(box(0.24, 0.5, 0.012, i * 0.48, 0.98, 0.084, "#c4261d"));
  parts.push(box(0.5, 0.34, 0.1, 0, 0.98, 0.05, "#26282a")); // 連結器を受けるゴム
  // 灯の柱
  parts.push(box(0.06, 0.62, 0.06, 0, 1.5, 0.24, "#54595b"), box(0.34, 0.34, 0.14, 0, 1.86, 0.24, "#1b1c1e"));
  // ×形の車止標識
  for (const lean of [1, -1]) parts.push(paint(new THREE.BoxGeometry(0.72, 0.13, 0.02).rotateZ(lean * Math.PI / 4).translate(0.82, 1.62, 0.2 + lean * 0.012), "#e8e8e2"));
  parts.push(box(0.05, 0.7, 0.05, 0.82, 1.45, 0.25, "#54595b"));
  return mergeGeometries(parts);
}

const width = 4.6; // 突き当たりの壁の幅

export class Buffers {
  constructor(world, route, lines) {
    const body = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
    const lamp = new THREE.MeshStandardMaterial({ color: "#d01208", emissive: "#ff0a00", emissiveIntensity: 1.6, roughness: 0.3 });
    this.materials = [body, lamp];
    this.end = route.end;
    const { x, z, h } = route.at(route.end), angle = route.angle(route.end);
    this.group = new THREE.Group();
    // 走ってきた線路はここで終わり、隣の線路はもう 200 m ほど先まで続いて終わる
    const [ax, , az, bx, by, bz] = lines.tail.slice(-6);
    const ends = [[x, h, z, angle], [bx, by, bz, Math.atan2(bx - ax, bz - az)]];
    const frame = stopper(), light = new THREE.CylinderGeometry(0.115, 0.115, 0.04, 24).rotateX(Math.PI / 2).translate(0, 1.86, 0.16);
    for (const [ex, ey, ez, turn] of ends) {
      const place = new THREE.Group();
      place.position.set(ex, ey, ez);
      place.rotation.y = turn;
      this.group.add(place);
      for (const [geometry, material] of [[frame, body], [light, lamp]]) {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.castShadow = mesh.receiveShadow = material === body;
        place.add(mesh);
      }
      // 線路の突き当たりの低い壁と柵
      const wall = new THREE.Mesh(mergeGeometries([box(width, 1.7, 0.3, 0, 0.25, 2.7, "#b3b6b8"), box(width, 0.06, 0.06, 0, 2.1, 2.7, "#dcdcd6"), ...Array.from({ length: 9 }, (_, i) => box(0.05, 1, 0.05, (i / 8 - 0.5) * (width - 0.2), 1.6, 2.7, "#dcdcd6"))]), body);
      wall.castShadow = wall.receiveShadow = true;
      place.add(wall);
    }
    world.add(this.group);
    // 側線の行き止まり
    const spot = new THREE.Object3D();
    for (const [geometry, material] of [[frame, body], [light, lamp]]) {
      const mesh = new THREE.InstancedMesh(geometry, material, lines.stops.length);
      lines.stops.forEach(([x, y, z, turn], i) => {
        spot.position.set(x, y, z);
        spot.rotation.y = turn / 1000;
        spot.updateMatrix();
        mesh.setMatrixAt(i, spot.matrix);
      });
      mesh.castShadow = mesh.receiveShadow = material === body;
      mesh.frustumCulled = false;
      world.add(mesh);
    }
  }

  update(position) { this.group.visible = this.end - position < SHOWN; }
}
