"""Full-page SVG -> PNG (tools/shot.py only captures the 1280x720 viewport). usage: python output/dev/face/shotfull.py in.svg out.png"""
import sys, pathlib
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    pg = b.new_page(viewport={"width": 1320, "height": 1100})
    pg.goto(pathlib.Path(sys.argv[1]).resolve().as_uri())
    pg.screenshot(path=sys.argv[2])
    b.close()
