"""Serve the repo root for the preview: python tools/serve.py [port] -> http://localhost:8765/preview/
POST /save-shape {"shape": {...}} writes the body sliders into characters/zara/spec.json (localhost only)."""
import http.server, functools, json, os, pathlib, sys

port = next((int(a) for a in sys.argv[1:] if a.isdigit()), 8765)
root = pathlib.Path(__file__).resolve().parent.parent
SPEC = root / "characters" / os.environ.get("CHAR", "zara") / "spec.json"
# keep in step with SHAPE_KEYS in systems/body.js: key -> (min, max)
LIMITS = {"height": (0.75, 1.25), "head": (0.75, 1.3), "shoulders": (0.8, 1.25), "weight": (0.75, 1.5), "bust": (0.3, 1.8),
          "waist": (0.8, 1.4), "hips": (0.8, 1.4), "thighs": (0.8, 1.5), "arms": (0.8, 1.5)}


class Handler(http.server.SimpleHTTPRequestHandler):
    def do_POST(self):
        if self.path != "/save-shape":
            return self.send_error(404)
        try:
            body = json.loads(self.rfile.read(min(int(self.headers.get("Content-Length", 0)), 4096)))
            shape = {k: round(min(hi, max(lo, float(body["shape"][k]))), 3) for k, (lo, hi) in LIMITS.items() if k in body["shape"]}
        except (ValueError, KeyError, TypeError):
            return self.send_error(400, "expected {\"shape\": {key: number}}")
        spec = json.loads(SPEC.read_text(encoding="utf8"))
        spec["shape"] = shape
        SPEC.write_text(json.dumps(spec, indent=2, ensure_ascii=False) + "\n", encoding="utf8")
        out = json.dumps({"saved": shape}).encode()
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(out))); self.end_headers(); self.wfile.write(out)


handler = functools.partial(Handler, directory=str(root))
handler.func.extensions_map[".js"] = "text/javascript"
class Server(http.server.ThreadingHTTPServer):
    allow_reuse_address = False  # Windows would let a second server share the port silently


try:
    httpd = Server(("127.0.0.1", port), handler)
except OSError:
    sys.exit(f"Port {port} is busy (another preview is already running?). Open http://localhost:{port}/preview/ or run: python tools/serve.py {port + 1}")
url = f"http://localhost:{port}/preview/"
print(f"Zara preview running: {url}  (Ctrl+C to stop)", flush=True)
if "--no-open" not in sys.argv:
    import webbrowser
    webbrowser.open(url)
httpd.serve_forever()
