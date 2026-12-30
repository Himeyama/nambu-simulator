"""店の中 (app/rooms.js) の形を、scripts/bake_rooms.py で明るさを焼くために書き出す。

使い方: python -X utf8 scripts/export_rooms.py 出力のフォルダー
続けて http://localhost:8773/ をブラウザーで開き、題名が「書き出しました」になったら Ctrl+C で止める。
出力は部屋ごとの .bin。頂点の数と番号の数 (uint32)、位置・色・光る強さ (float32)、三角形の番号 (uint32) の順。
"""

import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT, OUT = Path(__file__).resolve().parent.parent, Path(sys.argv[1]).resolve()
PAGE = """<!doctype html><meta charset="utf-8"><title>書き出し中</title>
<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"}}</script>
<script type="module">
import { roomParts } from "/app/rooms.js";
for (const { name, position, index, color, glow } of roomParts()) {
  const sent = await fetch(`/${name}`, { method: "POST", body: new Blob([new Uint32Array([glow.length, index.length]), new Float32Array(position), new Float32Array(color), new Float32Array(glow), new Uint32Array(index)]) });
  if (!sent.ok) throw new Error(name);
  document.body.append(`${name} ${glow.length} `);
}
document.title = "書き出しました";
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
        name = self.path[1:]
        ok = name.isalpha()
        if ok:
            (OUT / f"{name}.bin").write_bytes(self.rfile.read(int(self.headers["Content-Length"])))
        self.send_response(204 if ok else 400)
        self.end_headers()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


OUT.mkdir(parents=True, exist_ok=True)
print("http://localhost:8773/ を開いてください", flush=True)
ThreadingHTTPServer(("127.0.0.1", 8773), Handler).serve_forever()
