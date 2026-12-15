"""Tune the body sliders so the whole-figure score vs the reference goes up (evolution strategy, no ML).
usage: [CHAR=zara] node tools/bodyscore.mjs && python tools/fit.py [evals=200] [--apply]
-> starts from the character's current sliders, prints baseline and best; writes output/dev/fit_best.json;
--apply also saves the best sliders into characters/<CHAR>/spec.json (look at the picture first)."""
import sys, os, json, random, subprocess, time, pathlib
from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parent.parent
LIMITS = {"height": (0.75, 1.25), "head": (0.75, 1.3), "shoulders": (0.8, 1.25), "weight": (0.75, 1.5), "bust": (0.3, 1.8),
          "waist": (0.8, 1.4), "hips": (0.8, 1.4), "thighs": (0.8, 1.5), "arms": (0.8, 1.5)}
N = next((int(a) for a in sys.argv[1:] if a.isdigit()), 200)
SPEC = root / "characters" / os.environ.get("CHAR", "zara") / "spec.json"
random.seed(7)
srv = subprocess.Popen([sys.executable, str(root / "tools" / "serve.py"), "8791"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.5)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome"); pg = b.new_page(); pg.goto("http://localhost:8791/output/dev/bodyfit.html")
        cur = {k: float(json.loads(SPEC.read_text(encoding="utf8")).get("shape", {}).get(k, 1.0)) for k in LIMITS}
        def ev(s):
            r = pg.evaluate("(s) => window.fit(s)", s); return r["overall"], r
        clamp = lambda k, v: min(LIMITS[k][1], max(LIMITS[k][0], v))
        best, r0 = ev(cur); base = best; sigma = 0.08; t0 = time.time(); last = r0
        print("baseline (current sliders):", base, flush=True)
        for i in range(N):
            cand = {k: round(clamp(k, v + random.gauss(0, sigma) * (LIMITS[k][1] - LIMITS[k][0]) * (1 if random.random() < 0.5 else 0)), 3) for k, v in cur.items()}
            if cand == cur: continue
            sc, r = ev(cand)
            if sc > best: best, cur, last = sc, cand, r; sigma = min(0.25, sigma * 1.3)
            else: sigma = max(0.01, sigma * 0.96)
            if i % 25 == 0: print(i, round(best, 1), round(sigma, 3), int(time.time() - t0), "s", flush=True)
        out = {"shape": cur, "overall": best, "baseline": base, "views": {k: {a: v[a] for a in ("silhouette", "skin", "mean")} for k, v in last.items() if isinstance(v, dict)}}
        (root / "output" / "dev" / "fit_best.json").write_text(json.dumps(out, indent=1)); print(json.dumps(out)); b.close()
        if "--apply" in sys.argv and best > base:
            spec = json.loads(SPEC.read_text(encoding="utf8")); spec["shape"] = cur
            SPEC.write_text(json.dumps(spec, indent=2, ensure_ascii=False) + "\n", encoding="utf8"); print("applied to", SPEC)
finally:
    srv.terminate()
