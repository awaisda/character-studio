"""Full demo render: timeline -> SVG frames (node) -> PNG frames (Chrome) -> MP4 with audio (ffmpeg).
usage: python tools/render.py [timeline.json] [outDir]
"""
import json, pathlib, subprocess, sys, time, datetime, shutil

tl_path = sys.argv[1] if len(sys.argv) > 1 else "examples/zara-demo.timeline.json"
out = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else "output/zara-demo")
tl = json.loads(pathlib.Path(tl_path).read_text(encoding="utf8"))
log = []
def step(name, cmd):
    t0 = time.time(); r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf8")
    dt = time.time() - t0
    log.append(f"[{datetime.datetime.now():%H:%M:%S}] {name}: {dt:.1f}s exit={r.returncode}\n  $ {' '.join(map(str, cmd))}\n" + "".join(f"  | {l}\n" for l in (r.stdout + r.stderr).strip().splitlines()[-12:]))
    if r.returncode: (out / "render-log.txt").write_text("".join(log), encoding="utf8"); sys.exit(f"{name} failed, see render-log.txt")
    return r.stdout, dt

for d in ("svg", "frames"): shutil.rmtree(out / d, ignore_errors=True)
d = tl["dialogue"]
if not (out / "cues.json").exists():
    step("lipsync", [sys.executable, "lipsync/lipsync.py", "--out", str(out), "--roman", d["roman"], "--script", d["script"], "--voice", d["voice"], "--lang", d["lang"]])
perf, t_svg = step("svg frames", ["node", "tools/render.mjs", tl_path, str(out)])
_, t_png = step("png frames", [sys.executable, "tools/raster.py", str(out / "svg"), str(out / "frames")])
mp4 = out / "zara-demo.mp4"
delay = int(d["at"] * 1000)
_, t_enc = step("encode", ["ffmpeg", "-v", "error", "-y", "-framerate", str(tl["fps"]), "-i", str(out / "frames" / "%04d.png"),
                           "-i", str(out / "audio" / "speech.wav"), "-filter_complex", f"[1:a]adelay={delay}|{delay},apad[a]", "-map", "0:v", "-map", "[a]",
                           "-t", str(tl["duration"]), "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
                           "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", str(mp4)])
probe, _ = step("probe", ["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height,r_frame_rate,nb_frames,duration", "-of", "json", str(mp4)])
shutil.rmtree(out / "svg", ignore_errors=True)
summary = {"perf": json.loads(perf.strip().splitlines()[-1]), "seconds": {"svg": round(t_svg, 1), "png": round(t_png, 1), "encode": round(t_enc, 1)}, "probe": json.loads(probe)}
log.append("summary: " + json.dumps(summary, indent=1) + "\n")
(out / "render-log.txt").write_text("".join(log), encoding="utf8")
print(json.dumps(summary, indent=1))
