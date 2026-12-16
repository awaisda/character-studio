"""SVG frames -> PNG frames (system Chrome via Playwright), or a contact sheet.
usage: python tools/raster.py <svgDir> <pngDir>            all frames
       python tools/raster.py <svgDir> --contact out.png   one 3-column sheet of every SVG in the folder
"""
import sys, pathlib, time
from playwright.sync_api import sync_playwright, Error

src = pathlib.Path(sys.argv[1]).resolve()
files = sorted(src.glob("*.svg"))
if "--shard" in sys.argv:  # "0/4": every 4th file, to run several at once
    i, n = map(int, sys.argv[sys.argv.index("--shard") + 1].split("/")); files = files[i::n]
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    if sys.argv[2] == "--contact":
        out = pathlib.Path(sys.argv[3]).resolve()
        cols, w = 3, 640
        rows = (len(files) + cols - 1) // cols
        pg = b.new_page(viewport={"width": cols * w, "height": rows * 360})
        html = "<body style='margin:0;display:grid;grid-template-columns:repeat(3,640px);gap:0'>" + "".join(
            f"<div style='position:relative'><img src='{f.as_uri()}' width=640 height=360><span style='position:absolute;left:6px;top:4px;font:14px sans-serif;background:#fffc;padding:1px 5px'>f{int(f.stem)} · {int(f.stem)/24:.2f}s</span></div>" for f in files) + "</body>"
        tmp = src / "_contact.html"; tmp.write_text(html, encoding="utf8")
        pg.goto(tmp.as_uri()); pg.wait_for_load_state("networkidle"); pg.screenshot(path=str(out), full_page=True); tmp.unlink()
        print("contact", out)
    else:
        dst = pathlib.Path(sys.argv[2]).resolve(); dst.mkdir(parents=True, exist_ok=True)
        pg = b.new_page(viewport={"width": 1280, "height": 720})
        t0 = time.time()
        for i, f in enumerate(files):
            for left in (2, 1, 0):  # Chrome sometimes cannot take a picture on a busy machine: a fresh page, then again
                try:
                    pg.set_content(f"<body style='margin:0;overflow:hidden'>{f.read_text(encoding='utf8')}</body>")
                    pg.screenshot(path=str(dst / f"{f.stem}.png")); break
                except Error:
                    if not left: raise
                    time.sleep(2); pg = b.new_page(viewport={"width": 1280, "height": 720})
        print(f"rasterized {len(files)} frames in {time.time() - t0:.1f}s")
    b.close()
