"""Run output/dev/facereview/facereview.html (made by tools/facereview.mjs) in Chrome; saves sheet.png / extremes.png and prints the checklist. usage: python tools/facereview.py"""
import json, base64, pathlib
from playwright.sync_api import sync_playwright

d = pathlib.Path("output/dev/facereview")
# facereview.mjs skips pictures without all three views: do not score a stale page
import os, sys
ref = json.loads(pathlib.Path(f"characters/{os.environ.get('CHAR', 'zara')}/reference.json").read_text(encoding="utf8"))
if not all(v in ref["head"] for v in ("front", "side", "back")): print("facereview: skipped (needs front, side, back)"); sys.exit(0)
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", args=["--allow-file-access-from-files"])
    pg = b.new_page()
    pg.on("pageerror", lambda e: print("PAGE ERROR", e))
    pg.goto((d / "facereview.html").resolve().as_uri())
    res = pg.evaluate("window.run()")
    b.close()
for k in ("sheet", "extremes", "debug"):
    (d / f"{k}.png").write_bytes(base64.b64decode(res.pop(k).split(",")[1]))
(d / "result.json").write_text(json.dumps(res, indent=1))
print("IoU", res["iou"])
for r in res["rows"]:
    print(("PASS" if r["pass"] else "FAIL"), r["grp"], r["key"], "ref", r["ref"], "ours", r["ours"], "tol", r["tol"])
print(f"RESEMBLANCE: {res['pass']}/{res['total']} items pass")
# gate: every item passes AND every view's region IoU >= 80 (not the mean)
views = {k: res["iou"][k + "_region"] for k in ("front", "side", "back")}
ok = res["pass"] == res["total"] and all(v >= 80 for v in views.values())
print(f"110% gate: all items pass={res['pass'] == res['total']}, region IoU {views} (each need >= 80) -> {'PASS, pending manual visual-defect check of sheet.png/extremes.png' if ok else 'FAIL'}")
