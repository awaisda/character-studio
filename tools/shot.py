"""Rasterize an SVG file to PNG with the system Chrome (Playwright). usage: python tools/shot.py in.svg out.png [scale] [clip x,y,w,h]"""
import sys, pathlib
from playwright.sync_api import sync_playwright

src, out = pathlib.Path(sys.argv[1]).resolve(), sys.argv[2]
scale = float(sys.argv[3]) if len(sys.argv) > 3 else 1
clip = [float(x) for x in sys.argv[4].split(",")] if len(sys.argv) > 4 else None
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    pg = b.new_page(viewport={"width": 1280, "height": 720}, device_scale_factor=scale)
    pg.goto(src.as_uri())
    kw = {"path": out}
    if clip:
        kw["clip"] = {"x": clip[0], "y": clip[1], "width": clip[2], "height": clip[3]}
    pg.screenshot(**kw)
    b.close()
print("wrote", out)
