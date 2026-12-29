"""スクーター・踏切の警報機と遮断機・交差点の信号機・ホームドア・駅名標・店と神社の形を、scripts/bake_vehicles.py で焼くために書き出す。

使い方: python scripts/export_scooter.py 出力のフォルダー
続けて http://localhost:8771/ をブラウザーで開き、「書き出しました」と表示されたら Ctrl+C で止める。

形は app/scooter.js・app/crossings.js・app/lamps.js・app/gates.js・app/fixtures.js・app/shops.js がブラウザーの中で作るので、部品の順と頂点の順を変えずに、そのまま受け取る。
出力 scooter.bin・crossing.bin・signal.bin・shops.bin・gate.bin（扉）は、見出し (JSON) の長さ、見出し、部品ごとの頂点の位置 (float32) と三角形の番号 (uint32)。
fixtures.json は、ホームドアの動かない部分と駅名標の見本で、焼く面と、さえぎる物に分けてある。
"""

import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT, OUT = Path(__file__).resolve().parent.parent, Path(sys.argv[1])
PAGE = """<!doctype html><meta charset="utf-8"><title>書き出し中</title>
<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"}}</script>
<script type="module">
import * as THREE from "three";
import { Scooter } from "/app/scooter.js";
import { gear } from "/app/crossings.js";
import { signalGear } from "/app/lamps.js";
import { shopGear } from "/app/shops.js";
import { gateSample, leaves } from "/app/gates.js";
import { nameBoard, SHEETS } from "/app/fixtures.js";
import { Builder } from "/app/scenery.js";
/** 焼くのは、z が from から 0 までの面だけ。反対側は、絵の同じ所を使う。 */
function sample(name, b, more, from, base) {
  const out = { name, base, shade: { position: [], uv: [] }, dim: { position: [], uv: [] }, block: more.flatMap((g) => Array.from(g.attributes.position.array)) };
  for (const [kind, { position: p, uv }] of Object.entries(b.parts)) for (let i = 0; i < p.length; i += 9) {
    const middle = (p[i + 2] + p[i + 5] + p[i + 8]) / 3, points = p.slice(i, i + 9), k = (i / 3) * 2, to = { fixture: out.shade, fixtureDim: out.dim }[kind];
    if (to && middle > from && middle < 0) { to.position.push(...points); to.uv.push(...uv.slice(k, k + 6)); }
    else if (kind === "fixture" || kind === "plain") out.block.push(...points);
  }
  return out;
}
const board = new Builder();
nameBoard(board, { x: 0, y: 0, z: 0, long: 3, high: 0.92, frame: "#000000", rods: [-0.9, 0.9], soffit: () => 0.99, lift: 0.066 });
for (const z of [-0.9, 0.9]) board.box(0, 0.48, z, 0.05, 0.51, 0.05, "#000000");
const fixtures = { sheets: SHEETS, samples: [...["wall", "bar", "panel"].map((kind) => { const [b, more] = gateSample(kind); return sample(kind, b, more, -2.47, 1.1); }), sample("sign", board, [], -9, null)] };
const scooter = new Scooter(), v = new THREE.Vector3();
scooter.root.updateMatrixWorld(true);
async function send(name, parts) {
const head = [], body = [];
for (const { mesh, wheel } of parts) { // 店では、wheel は壁に付く物の印
  const { index, attributes: { position: p } } = mesh.geometry, at = new Float32Array(p.count * 3), list = new Uint32Array(index ? index.array : p.count).map((n, i) => (index ? n : i));
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (!wheel) v.applyMatrix4(mesh.matrixWorld); at.set(v.toArray(), i * 3); }
  head.push({ wheel, points: p.count, corners: list.length });
  body.push(at, list);
}
let text = JSON.stringify(head);
text += " ".repeat((4 - (new TextEncoder().encode(text).length % 4)) % 4);
const bytes = new TextEncoder().encode(text), sent = await fetch(name, { method: "POST", body: new Blob([new Uint32Array([bytes.length]), bytes, ...body]) });
return sent.ok;
}
const done = [await send("/scooter.bin", scooter.parts), ...await Promise.all(Object.entries({ crossing: gear(), signal: signalGear(), shops: shopGear(), gate: Object.values(leaves()).map(([solid]) => solid) }).map(([name, list]) => send(`/${name}.bin`, list.map((item) => ({ mesh: new THREE.Mesh(item.geometry ?? item), wheel: item.wall ?? 0 }))))), (await fetch("/fixtures.json", { method: "POST", body: JSON.stringify(fixtures) })).ok];
document.title = done.every(Boolean) ? "書き出しました" : "失敗しました";
document.body.append(document.title);
</script>"""


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **more):
        super().__init__(*args, directory=str(ROOT), **more)

    def do_GET(self):
        if self.path != "/":
            return super().do_GET()
        body = PAGE.encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        (OUT / {f"/{n}": n for n in ("scooter.bin", "crossing.bin", "signal.bin", "shops.bin", "gate.bin", "fixtures.json")}[self.path]).write_bytes(self.rfile.read(int(self.headers["Content-Length"])))
        self.send_response(204)
        self.end_headers()


OUT.mkdir(parents=True, exist_ok=True)
print("http://localhost:8771/ を開いてください", flush=True)
ThreadingHTTPServer(("127.0.0.1", 8771), Handler).serve_forever()
