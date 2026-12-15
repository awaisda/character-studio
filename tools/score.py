"""Run a score page (window.run() -> JSON) in the system Chrome. usage: python tools/score.py page.html"""
import sys, json, pathlib
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", args=["--allow-file-access-from-files"])
    pg = b.new_page()
    pg.goto(pathlib.Path(sys.argv[1]).resolve().as_uri())
    if "--show" in sys.argv: pg.evaluate("window.SHOW = true")
    res = pg.evaluate("window.run()")
    import base64
    for k, v in res.items():
        if isinstance(v, dict) and "diff" in v:
            pathlib.Path(sys.argv[1]).with_name(f"diff_{k}.png").write_bytes(base64.b64decode(v.pop("diff").split(",")[1]))
    print(json.dumps(res))
    b.close()
