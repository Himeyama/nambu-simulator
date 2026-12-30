"""samples/street の路地を、scripts/render_street.py（Blender）でレンダリングするために書き出す。

使い方: python scripts/export_street.py 出力のフォルダー
続けて http://localhost:8774/samples/street/export.html をブラウザーで開く。題名が「書き出しました」になったら Ctrl+C で止める。

出力: street.glb（材質名つきの形）、paint.png（道の白線・継ぎはぎ・ひび）、meta.json（太陽の向きと、道に沿った通り道）
"""

import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path, PurePosixPath
from urllib.parse import urlparse

ROOT, OUT = Path(__file__).resolve().parent.parent, Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(ROOT), **k)

    def do_POST(self):
        name = PurePosixPath(urlparse(self.path).path).name
        if not name or name != Path(name).name:
            self.send_error(400)
            return
        data = self.rfile.read(int(self.headers["Content-Length"]))
        (OUT / name).write_bytes(data)
        print(f"{name}: {len(data):,} bytes", flush=True)
        self.send_response(204)
        self.end_headers()


ThreadingHTTPServer(("127.0.0.1", 8774), Handler).serve_forever()
