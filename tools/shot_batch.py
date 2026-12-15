"""Rasterize every SVG in a folder to PNG (system Chrome via Playwright). usage: python tools/shot_batch.py [dir] [scale]; no dir = model sheets of CHAR (default zara)"""
import os, sys, pathlib
from playwright.sync_api import sync_playwright

d = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else f"characters/{os.environ.get('CHAR', 'zara')}/model-sheet").resolve()
scale = float(sys.argv[2]) if len(sys.argv) > 2 else 1.5
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    pg = b.new_page(viewport={"width": 1280, "height": 720}, device_scale_factor=scale)
    for f in sorted(d.glob("*.svg")):
        pg.goto(f.as_uri())
        pg.screenshot(path=str(f.with_suffix(".png")))
        print("png", f.with_suffix(".png").name)
    b.close()
