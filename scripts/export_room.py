"""川崎駅・京急川崎駅・登戸駅の中の形を、scripts/bake_room.py で焼くために書き出す。

使い方: python -X utf8 scripts/export_room.py 出力のフォルダー [keikyu = 京急川崎駅 | noborito = 登戸駅の南武線の側 | odakyu = 登戸駅の小田急の側]
続けて http://localhost:8772/ をブラウザーで開き、題名が「書き出しました」になったら Ctrl+C で止める。

出力（どれも float32 の並び。座標は app/kawasaki.js・app/keikyu-kawasaki.js・app/noborito-inside.js と同じ）
  solid・glow・tube  三角形の頂点の x, y, z。順に、光を通さない面、光る天井や窓、灯り
  solid-color        solid の三角形ごとの色 r, g, b
  charts             焼く四角ごとの、角・横の向き・縦の向き・表の向き・横と縦の長さ・絵の中の位置と画素の数
  size               絵の横と縦
"""

import re
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path, PurePosixPath
from urllib.parse import urlparse

ROOT, OUT, ROOM = Path(__file__).resolve().parent.parent, Path(sys.argv[1]), ["kawasaki", "keikyu", "noborito", "odakyu"].index((sys.argv[2:] or ["kawasaki"])[0])
NAMES = {"solid", "solid-color", "glow", "tube", "charts", "size"}

EXPORT = r"""
;(async () => {
  renderer.setAnimationLoop(null);
  const { Charts, ATLASES } = await import("./roomlight.js?v=VERSION");
  const room = (Charts.room = ROOM), ride = [null, terminal, null, odakyu][room], here = room ? noborito : kawasaki, key = ride ? `${ride.id} 0` : lines.stations.indexOf(here), pause = () => new Promise((done) => setTimeout(done, 0));
  const old = town.platforms.get(key);
  if (old) { old.removeFromParent(); town.platforms.delete(key); } // 開いた所の駅は、面の並びを残すために作り直す
  const keep = (Charts.keep = { parts: [], charts: [] });
  for (let n = 0; n < 6000; n++) { if (ride) halts.update(ride.route.at(ride.lines.stations[0].middle)); else town.update(here.middle, 1, 300, 300, 1); const p = town.platforms.get(key); if (p && !p.userData.later) break; if (n % 20 === 0) await pause(); }
  const out = { solid: [], "solid-color": [], glow: [], tube: [], charts: keep.charts, size: ATLASES[room] };
  for (const parts of keep.parts) for (const [kind, { position, color }] of Object.entries(parts)) {
    if (/^(pane|glass|contact|flap\w*)$/.test(kind)) continue;
    const to = kind === "glow" || kind === "tube" ? kind : "solid";
    for (const v of position) out[to].push(v);
    if (to === "solid") for (let k = 0; k < color.length; k += 9) out["solid-color"].push(color[k], color[k + 1], color[k + 2]);
  }
  for (const [name, list] of Object.entries(out)) { const r = await fetch(`/${name}.bin`, { method: "POST", body: new Float32Array(list) }); if (!r.ok) throw new Error(`${name}: ${r.status}`); }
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
        version = re.search(r"kawasaki\.js\?v=(\d+)", code)[1]  # 同じ番号で読まないと、別の物になる
        body = (code + EXPORT.replace("VERSION", version).replace("ROOM", str(ROOM))).encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/javascript; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        name = PurePosixPath(urlparse(self.path).path).stem
        if name not in NAMES:
            return self.send_error(404)
        (OUT / f"{name}.bin").write_bytes(self.rfile.read(int(self.headers["Content-Length"])))
        self.send_response(204)
        self.end_headers()


OUT.mkdir(parents=True, exist_ok=True)
print("http://localhost:8772/ を開いてください", flush=True)
ThreadingHTTPServer(("127.0.0.1", 8772), Handler).serve_forever()
