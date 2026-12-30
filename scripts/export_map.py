"""縮めたときの地図の絵 app/data/map.png を、ブラウザーに描かせて書き出す。

使い方: python scripts/export_map.py
続けて http://127.0.0.1:8775/?bakemap をブラウザーで開く。道路の読み込みを待って描き、app/data/map.png に書く。
「map.png を書きました」と出たら Ctrl+C で止める。描き直したら、app/minimap.js の `map.png?v=` を上げる。
"""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TARGET = ROOT / "app" / "data" / "map.png"


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(ROOT), **k)

    def do_POST(self):
        data = self.rfile.read(int(self.headers["Content-Length"]))
        TARGET.write_bytes(data)
        print(f"map.png を書きました: {len(data):,} bytes", flush=True)
        self.send_response(204)
        self.end_headers()


ThreadingHTTPServer(("127.0.0.1", 8775), Handler).serve_forever()
