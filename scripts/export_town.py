"""街の形を、scripts/bake_town.py で焼くために書き出す。

使い方: python scripts/export_town.py 出力のフォルダー
続けて http://localhost:8770/ をブラウザーで開いたままにする。街を端から端まで組み立て、数分で「書き出しました」と表示する。終わったら Ctrl+C で止める。
http://localhost:8770/?city を開くと、外側の街 (city_*) だけを、?deck を開くと、床の高さ (deck) だけを書き出す。

街はブラウザーの中で組み立てるので、配るときにだけ app/main.js の末尾へ書き出しの処理を足す。元のファイルは変えない。

出力（どれも float32 の並び。座標は地図と同じで、x = 東、y = 上、z = 南）
  chunk_* station_* rail_* over_*  三角形の頂点
  city_*   外側の街の建物の、三角形の頂点
  trees    木の x, y, z, 半径, 高さ
  deck     高架とラゾーナの広場の床の x, z, 高さ。後に並ぶものほど優先する
  line     南武線の x, z
  terrain  地面の高さ
"""

import re
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path, PurePosixPath
from urllib.parse import urlparse

ROOT, OUT = Path(__file__).resolve().parent.parent, Path(sys.argv[1])

EXPORT = r"""
;(async () => {
  renderer.setAnimationLoop(null);
  const pause = () => new Promise((done) => setTimeout(done, 0));
  const post = (name, list) => fetch(`/${name}.bin`, { method: "POST", body: list }).then((r) => { if (!r.ok) throw new Error(`${name}: ${r.status}`); });
  const send = (name, list) => post(name, list).catch(() => pause().then(() => post(name, list))).catch(() => new Promise((done) => setTimeout(done, 3000)).then(() => post(name, list))); // 接続に失敗したら、2回までやり直す
  /** root の中の三角形を、地図の座標で1列に並べる。 */
  const soup = (root, skip) => {
    root.updateMatrixWorld(true);
    const back = world.matrixWorld.clone().invert(), lists = [];
    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || skip?.(o)) return;
      const { index, attributes: { position: p } } = o.geometry, count = index ? index.count : p.count, m = back.clone().multiply(o.matrixWorld).elements, list = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const k = index ? index.getX(i) : i, x = p.getX(k), y = p.getY(k), z = p.getZ(k);
        for (let n = 0; n < 3; n++) list[i * 3 + n] = m[n] * x + m[4 + n] * y + m[8 + n] * z + m[12 + n];
      }
      lists.push(list);
    });
    const all = new Float32Array(lists.reduce((n, l) => n + l.length, 0));
    lists.reduce((n, l) => (all.set(l, n), n + l.length), 0);
    return all;
  };
  // 床の高さ。ラゾーナの広場、高架の道路、ほかの線路、南武線の順
  const deck = [];
  { const { PLAZA } = await import("./lazona.js?v=VERSION"), { inside } = await import("./plaza.js?v=VERSION"), t = lines.stations.find((v) => v.name === "川崎"), xs = PLAZA.map((p) => p[0]), zs = PLAZA.map((p) => p[1]);
    for (let z = Math.min(...zs); z < Math.max(...zs); z += 0.7) for (let x = Math.min(...xs); x < Math.max(...xs); x += 0.7) if (inside([x, z], PLAZA)) { const q = route.at(t.middle + z), n = route.angle(t.middle + z); deck.push(q.x + Math.cos(n) * x, q.z - Math.sin(n) * x, q.g + 6.4); } }
  const along = (p, q, reach, down) => {
    const dx = q[0] - p[0], dz = q[2] - p[2], far = Math.hypot(dx, dz) || 1, count = Math.ceil(far);
    for (let i = 0; i < count; i++) for (let d = -reach; d <= reach; d++) { const t = i / count; deck.push(p[0] + dx * t + (dz / far) * d, p[2] + dz * t - (dx / far) * d, p[1] + (q[1] - p[1]) * t - down); }
  };
  for (const chain of overpasses.chains) for (let i = 1; i < chain.pts.length; i++) along(chain.pts[i - 1], chain.pts[i], chain.reach, 0);
  for (const f of lines.tracks) for (let i = 3; i < f.length; i += 3) along(f.slice(i - 3, i), f.slice(i, i + 3), 2.5, 0.6);
  for (let s = 0; s <= route.end + 3; s++) {
    const p = route.at(s);
    if (p.deck < 0.3) continue;
    const angle = route.angle(s), bounds = lines.bounds(s), split = lines.split(s);
    for (let d = bounds.right; d <= bounds.left; d++) if (!split || d >= split[0] || d <= split[1]) deck.push(p.x + Math.cos(angle) * d, p.z - Math.sin(angle) * d, p.h - 0.6);
  }
  await send("deck", new Float32Array(deck));
  if (location.search === "?deck") return void (document.title = "書き出しました");
  // 外側の街。全部の区画を組み立ててから送る
  while (!city.names) await pause();
  for (const all = () => city.names.every(({ name }) => city.tiles.get(name)?.group); !all(); ) { city.update({ x: 0, z: 0 }, { x: 0, z: 0 }, 1e9, false); await pause(); }
  world.updateMatrixWorld(true);
  for (const [, { a, c, mesh }] of city.tiles) if (mesh) await send(`city_${a}_${c}`, soup(mesh));
  if (location.search === "?city") return void (document.title = "書き出しました");
  town.gaps = [];
  town.reset();
  await send("terrain", terrain.heights);

  const chunks = new Set();
  for (let s = 0; s <= route.end + 1500; s += 1500) {
    for (let i = 0; i < 30; i++) { town.update(s, 8, 2300, 2300, 1); await pause(); }
    for (const [key, chunk] of town.chunks) {
      if (chunks.has(key)) continue;
      chunks.add(key);
      const list = soup(chunk.group, (o) => o.parent === chunk.near);
      if (list.length) await send(`chunk_${key}`, list);
    }
    document.title = `書き出し中 ${Math.min(100, Math.round((s / route.end) * 100))}%`;
  }
  for (let i = 0; i < lines.stations.length; i++) {
    const built = () => { const p = town.platforms.get(i); return p && !p.userData.later; };
    for (let n = 0; n < 3000 && !built(); n++) { town.update(lines.stations[i].middle, 1, 2300, 2300, 1); if (n % 20 === 0) await pause(); }
    if (!built()) throw new Error(`station ${i}`);
    await send(`station_${i}`, soup(town.platforms.get(i)));
  }
  for (const { key, x, z } of halts.list) { // 南武線でない路線の駅
    while (halts.update({ x, z })) await pause();
    await send(`station_${key.replace(" ", "_")}`, soup(town.platforms.get(key)));
  }
  let k = 0;
  for (const cell of rails.cells.values()) { const list = soup(cell.group); if (list.length) await send(`rail_${k++}`, list); }
  k = 0;
  for (const block of overpasses.blocks.values()) await send(`over_${k++}`, soup(block.group));

  const trees = [];
  for (const group of world.children) for (const o of group.type === "Group" ? group.children : []) {
    if (!o.isInstancedMesh || o.geometry.type !== "IcosahedronGeometry") continue;
    for (let i = 0; i < o.count; i++) { const e = o.instanceMatrix.array.subarray(i * 16, i * 16 + 16); trees.push(e[12], e[13], e[14], Math.hypot(e[0], e[1], e[2]), e[5]); }
  }
  await send("trees", new Float32Array(trees));

  const line = [];
  for (let s = 0; s <= route.end; s += 5) { const p = route.at(s); line.push(p.x, p.z); }
  await send("line", new Float32Array(line));
  document.title = "書き出しました";
})().catch((error) => { console.error(error); document.title = "書き出しに失敗しました"; });
"""


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):
        pass

    def do_GET(self):
        if urlparse(self.path).path != "/app/main.js":
            return super().do_GET()
        code = (ROOT / "app/main.js").read_text("utf-8")
        body = (code + EXPORT.replace("VERSION", re.search(r"\?v=(\d+)", code)[1])).encode()  # 同じ番号で読まないと、別の物になる
        self.send_response(200)
        self.send_header("Content-Type", "text/javascript; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        name = PurePosixPath(urlparse(self.path).path).name
        (OUT / name).write_bytes(self.rfile.read(int(self.headers["Content-Length"])))
        self.send_response(204)
        self.end_headers()


OUT.mkdir(parents=True, exist_ok=True)
print("http://localhost:8770/ を開いてください", flush=True)
ThreadingHTTPServer(("127.0.0.1", 8770), Handler).serve_forever()
