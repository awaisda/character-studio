"""Compare every pair of expressions at 64 px. usage: python tools/readable.py <folder from readable.mjs> [limit]
Difference = mean grey change over the part of the face that moves at all (brows, eyes, mouth), after a 3x3 blur like video scaling.
It is a pixel measure, not a human reading test: it finds faces that cannot be told apart, it does not prove a face is understood."""
import json, pathlib, sys
from PIL import Image, ImageFilter
from playwright.sync_api import sync_playwright

d, limit = pathlib.Path(sys.argv[1]), float(sys.argv[2]) if len(sys.argv) > 2 else 7
meta = json.loads((d / "names.json").read_text()); names, keep = meta["names"], meta["readable"]
worst, alike = {}, set()
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome"); pg = b.new_page(viewport={"width": 640, "height": 128})
    for f in d.resolve().glob("*.svg"): pg.goto(f.as_uri()); pg.screenshot(path=str(f.with_suffix(".png")))
    b.close()
for f in sorted(d.glob("*.png")):
    im = Image.open(f).convert("L"); s = im.width // 10
    faces = [list(im.crop((i % 10 * s, i // 10 * s, i % 10 * s + s, i // 10 * s + s)).resize((64, 64), Image.BOX).filter(ImageFilter.BoxBlur(1)).tobytes()) for i in range(len(names))]
    moves = [k for k in range(64 * 64) if max(x[k] for x in faces) - min(x[k] for x in faces) > 24]
    for i in range(len(names)):
        for j in range(i):
            v = sum(abs(faces[i][k] - faces[j][k]) for k in moves) / max(1, len(moves))
            p = (names[j], names[i]); worst[p] = min(worst.get(p, (999,))[0:1] + (v,)), f.stem if v <= worst.get(p, (999,))[0] else worst[p][1]
for p, (v, who) in sorted(worst.items(), key=lambda x: x[1][0]):
    if v < limit: alike.add(p); print(f"alike {v:5.1f}  {p[0]} / {p[1]}  ({who})")
bad = [p for p in alike if p[0] in keep and p[1] in keep]
print(f"counted: {len(keep)}; lowest difference among them:", min((worst[p][0], p) for p in worst if p[0] in keep and p[1] in keep))
sys.exit(f"FAIL: counted but alike: {bad}" if bad else 0)
