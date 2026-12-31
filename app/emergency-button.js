// ホームの非常停止ボタン（非常ボタン）の箱。黄色い本体と少し出た前蓋、赤い円環と透明キャップのボタン、
// 銘板と SOS のステッカー、左のケーブル、下の金具。形と配置は実物の写真1枚の比率から決めた。寸法は推定で、
// 公表値ではない。絵は video-texture でトレースして app/signs/ に書き出したもの（scripts/pack_signs.py）。
// 銘板の会社名と標章は入れない。
import * as THREE from "three";
import { picture } from "./signpics.js?v=90";

const WIDE = 0.176, HIGH = 0.3; // 正面の幅と高さ
const BACK = 0.06, SEAM = 0.145, FRONT = 0.17; // 柱の中心から、本体の背・本体と前蓋の合わせ目・前蓋の表まで
const YELLOW = "#dda916", METAL = "#8d9294", CABLE = "#63676a";
const color = new THREE.Color();

/** 非常ボタンの箱を、(x, z) の柱の、facing（1 なら進む向き、-1 なら逆）の面に付ける。bottom は箱の下端の高さ、floor はホームの床の高さ。 */
export function emergencyButton(b, put, x, floor, bottom, z, facing = 1) {
  // 箱の中の位置 [右, 上, 手前] (m) を、駅の [横, 高さ, 距離] にする。右と上は、正面の左下から測る
  const at = (u, v, w) => [x + facing * (u - WIDE / 2), bottom + v, z + facing * w];
  const turn = ([u, v, w]) => [facing * u, v, facing * w];

  /** 三角形を、頂点ごとの向きを付けて足す。 */
  const triangle = (points, normals, tint) => {
    const out = b.part("plain");
    color.set(tint);
    points.forEach((p, i) => {
      out.position.push(...at(...p));
      out.normal.push(...turn(normals[i]));
      out.uv.push(0.01, 0.01);
      out.color.push(color.r, color.g, color.b);
    });
  };
  const quad = (p, n, tint) => { triangle([p[0], p[1], p[2]], [n[0], n[1], n[2]], tint); triangle([p[0], p[2], p[3]], [n[0], n[2], n[3]], tint); };

  /** 正面から見て角の丸い四角の厚板。bevel は、表の縁の丸みの大きさ。 */
  const slab = (u, v, width, height, radius, w0, w1, tint, bevel = 0) => {
    // 輪郭を、左下から反時計回りにたどる。各点は [右, 上, 外向きの右, 外向きの上]
    const ring = (inset) => [[width - radius, radius, -90], [width - radius, height - radius, 0], [radius, height - radius, 90], [radius, radius, 180]]
      .flatMap(([cu, cv, start]) => Array.from({ length: 6 }, (_, i) => {
        const a = ((start + i * 18) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
        return [u + cu + c * (radius - inset), v + cv + s * (radius - inset), c, s];
      }));
    const outer = ring(0), inner = ring(bevel), lip = w1 - bevel;
    outer.forEach((p, i) => {
      const k = (i + 1) % outer.length, q = outer[k], n = [p[2], p[3], 0], m = [q[2], q[3], 0];
      quad([[p[0], p[1], w0], [q[0], q[1], w0], [q[0], q[1], lip], [p[0], p[1], lip]], [n, m, m, n], tint);
      if (bevel) quad([[p[0], p[1], lip], [q[0], q[1], lip], [inner[k][0], inner[k][1], w1], [inner[i][0], inner[i][1], w1]], [n, m, [0, 0, 1], [0, 0, 1]], tint);
      triangle([[u + width / 2, v + height / 2, w1], [inner[i][0], inner[i][1], w1], [inner[k][0], inner[k][1], w1]], Array(3).fill([0, 0, 1]), tint);
    });
  };

  /** 中心 (u, v) の輪の帯を重ねた回転体。profile は [半径, 手前の位置, 色] を外側から並べる。 */
  const lathe = (u, v, profile, sides = 32) => {
    for (let j = 0; j + 1 < profile.length; j++) {
      const [r0, w0, tint] = profile[j], [r1, w1] = profile[j + 1], dr = r0 - r1, dw = w1 - w0, size = Math.hypot(dr, dw) || 1;
      for (let i = 0; i < sides; i++) {
        const [c0, c1] = [i, i + 1].map((k) => { const a = (k / sides) * Math.PI * 2; return [Math.cos(a), Math.sin(a)]; });
        const point = (c, r, w) => [u + c[0] * r, v + c[1] * r, w], normal = (c) => [(c[0] * dw) / size, (c[1] * dw) / size, dr / size];
        quad([point(c0, r0, w0), point(c1, r0, w0), point(c1, r1, w1), point(c0, r1, w1)], [normal(c0), normal(c1), normal(c1), normal(c0)], tint);
      }
    }
  };

  // 本体と前蓋。間に細い溝を残す
  slab(0, 0, WIDE, HIGH, 0.009, BACK, SEAM - 0.0025, YELLOW, 0.003);
  slab(0.003, 0.003, WIDE - 0.006, HIGH - 0.006, 0.008, SEAM - 0.0025, SEAM, "#8a6a12");
  slab(0, 0, WIDE, HIGH, 0.014, SEAM, FRONT, YELLOW, 0.005);
  slab(-0.012, HIGH - 0.05, 0.02, 0.03, 0.005, BACK, BACK + 0.006, YELLOW); // 左上の取り付け耳

  /** 絵を1枚、前蓋の表の (u, v) を左下にして貼る。 */
  const decal = (name, u, v, width, height, w) => {
    const [px, py, pz] = at(u + width / 2, v + height / 2, w);
    put(picture(name), width, height, px, py, pz, facing > 0 ? "z+" : "z-");
  };
  // 上の銘板
  slab(0.0485, 0.2635, 0.1235, 0.0255, 0.001, FRONT, FRONT + 0.0015, "#dfe2e6");
  decal("emergency_button_plate", 0.049, 0.264, 0.1225, 0.0247, FRONT + 0.002);
  // ステッカーと、下に敷いた黄色いシート
  slab(0.0025, 0.014, 0.172, 0.09, 0.003, FRONT, FRONT + 0.0006, "#dfb432");
  decal("emergency_button_sticker", 0.027, 0.0155, 0.1225, 0.0854, FRONT + 0.0012);

  // 赤い円環、黒いすき間、ボタン（赤いボタンに透明キャップをかぶせた色）
  const hub = [0.1083, HIGH - 0.1063];
  lathe(...hub, [[0.048, FRONT, "#b5263c"], [0.0478, FRONT + 0.0008, "#b5263c"], [0.0305, FRONT + 0.0008, "#33222a"], [0.0285, FRONT + 0.0006, "#33222a"]]);
  lathe(...hub, [
    [0.0285, FRONT, "#8d8798"], [0.0275, FRONT + 0.009, "#b6afc0"], [0.0255, FRONT + 0.0115, "#b6afc0"],
    [0.0225, FRONT + 0.012, "#a05470"], [0.016, FRONT + 0.0145, "#a35270"], [0.008, FRONT + 0.016, "#a65472"], [0, FRONT + 0.0165, "#a65472"],
  ]);

  // 左側面の銘板。写真では、側面の奥寄りの下の方にある
  {
    const [px, py, pz] = at(-0.0008, 0.037, 0.098);
    put(picture("emergency_button_name"), 0.046, 0.04, px, py, pz, facing > 0 ? "x-" : "x+");
  }

  // 左を通る灰色のケーブル。上は柱に入る。箱の近くは、細かいひだを刻む
  const left = -0.019, deep = 0.048, low = floor - bottom, top = HIGH + 0.05;
  b.tube(at(left, low, deep), at(left, -0.04, deep), 0.017, CABLE, 10);
  for (let v = -0.04; v < top - 0.001; v += 0.01) {
    b.tube(at(left, v, deep), at(left, v + 0.007, deep), 0.017, CABLE, 10);
    b.tube(at(left, v + 0.007, deep), at(left, v + 0.01, deep), 0.0155, "#4a4e51", 10);
  }
  const bend = [[left, top, deep], [left + 0.012, top + 0.045, deep - 0.012], [left + 0.05, top + 0.07, 0.035], [WIDE / 2, top + 0.075, 0]];
  for (let i = 0; i + 1 < bend.length; i++) b.tube(at(...bend[i]), at(...bend[i + 1]), 0.017, CABLE, 10);

  // 下の金具。電線管の継手と、受けの金具
  b.tube(at(0.03, -0.09, 0.095), at(0.03, 0, 0.095), 0.022, METAL, 12);
  b.tube(at(0.03, -0.02, 0.095), at(0.03, -0.002, 0.095), 0.026, "#a4a9ab", 12);
  b.tube(at(0.03, -0.09, 0.095), at(WIDE / 2, -0.14, 0.03), 0.014, CABLE, 8);
  const under = (u, v, w, width, height, depth, tint) => { const [px, py, pz] = at(u, v, w); b.box(px, py, pz, width, height, depth, tint); };
  under(0.103, -0.012, 0.132, 0.07, 0.012, 0.055, METAL);
  under(0.103, -0.038, 0.11, 0.03, 0.028, 0.012, "#6f7476");
  under(0.112, -0.019, 0.16, 0.032, 0.008, 0.012, YELLOW);
  b.tube(at(0.07, -0.008, 0.166), at(0.14, -0.008, 0.166), 0.004, "#b9bdbf", 8);
}
