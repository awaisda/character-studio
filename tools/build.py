"""One command: reference picture -> new character (reference.json, palette, fitted sliders, sheets, scores).
usage: python tools/build.py <image> <id> "<Name>" [from=zara]     (build.sh and build.ps1 only call this)"""
import json, os, pathlib, subprocess, sys

import newref

if len(sys.argv) < 4: sys.exit(__doc__)
root = pathlib.Path(__file__).resolve().parent.parent
img, cid, name, base = pathlib.Path(sys.argv[1]).resolve(), sys.argv[2], sys.argv[3], (sys.argv[4:] or ["zara"])[0]
if not img.is_file(): sys.exit(f"picture not found: {img}")
if root not in img.parents: sys.exit(f"put the picture inside the project first, for example in {root / 'output' / 'dev'} (Git ignores it there)")
try: newref.analyse(str(img))  # before anything is written, so a bad picture leaves no half-made character
except Exception as e: sys.exit(f"cannot use this picture ({type(e).__name__}: {e})\nIt must be an image with the whole figure on a white background, front view first. Nothing was created.")
img = img.relative_to(root).as_posix()
env = {**os.environ, "CHAR": cid, "PYTHONUTF8": "1"}


def run(*cmd):
    print("-", *cmd, flush=True)
    r = subprocess.run(cmd, cwd=root, env=env, capture_output=True, text=True, encoding="utf8")
    if r.returncode: sys.exit(f"{r.stdout}{r.stderr}\nfailed: {' '.join(cmd)}")
    return r.stdout


py = sys.executable
run("node", "tools/newchar.mjs", base, cid, name)
run(py, "tools/newref.py", img, cid)
run("node", "tools/check.mjs", "--sync", cid)  # hair and eye names follow the sampled colours
run("node", "tools/bodyscore.mjs")
run(py, "tools/fit.py", "200", "--apply")
run("node", "tools/sheets.mjs")
run(py, "tools/shot_batch.py", f"characters/{cid}/model-sheet", "1")
run("node", "tools/bodyscore.mjs")
body = json.loads(run(py, "tools/score.py", "output/dev/bodyscore.html").strip().splitlines()[-1])
run("node", "tools/facereview.mjs")
face = [l for l in run(py, "tools/facereview.py").splitlines() if "RESEMBLANCE" in l or "skipped" in l]
print("SUMMARY", cid, "body", body["overall"], {k: v["mean"] for k, v in body.items() if isinstance(v, dict)}, "| face", *face)
print(*sorted(p.relative_to(root).as_posix() for p in (root / "characters" / cid / "model-sheet").glob("*.png")), sep="\n")
