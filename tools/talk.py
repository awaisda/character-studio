"""A conversation video: several characters, each with the voice from its own spec.json.
usage: python tools/talk.py <scene.json> <outDir> [--audio-only]
Lines already spoken are reused; delete <outDir>/lines to speak them again."""
import json, pathlib, shutil, subprocess, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "lipsync"))
import lipsync as ls

def run(*cmd): subprocess.run([str(c) for c in cmd], check=True)

JOBS = 4
def stresses(wav, sr, gap=0.42):
    """Times of the stressed syllables: the loudest peaks of the voice, at least `gap` apart. Gestures and nods land on them."""
    n = sr // 100; e = [sum(abs(x) for x in wav[i:i + n]) / n for i in range(0, len(wav) - n, n)]
    s = [sum(e[max(0, i - 4):i + 5]) / len(e[max(0, i - 4):i + 5]) for i in range(len(e))]; top = max(s, default=0); out = []
    for i in sorted((i for i in range(1, len(s) - 1) if s[i] >= s[i - 1] and s[i] >= s[i + 1] and s[i] > 0.45 * top), key=lambda i: -s[i]):
        if all(abs(i / 100 - t) >= gap for t in out): out.append(i / 100)
    return sorted(out)

MIN_CLOSED = 0.09  # M, B, P: the closure must hold at least one whole frame at 24 fps after blending

def hold_closures(cues):
    """Lengthen short lip closures, taking the time from the sounds next to them."""
    for i, c in enumerate(cues):
        need = MIN_CLOSED - (c["end"] - c["start"])
        if c["value"] != "A" or need <= 0: continue
        for j, edge, other, sign in ((i - 1, "start", "end", -1), (i + 1, "end", "start", 1)):
            if not 0 <= j < len(cues): continue
            n = cues[j]; take = min(need, max(0, n["end"] - n["start"] - 0.05))
            c[edge] = n[other] = round(c[edge] + sign * take, 4); need -= take
    return cues

def main(src, out):
    sc, out = json.loads(pathlib.Path(src).read_text("utf8")), pathlib.Path(out)
    at, spoken, mix = sc["lead"], [], ls.array.array("h")
    for i, L in enumerate(sc["lines"]):
        v = json.loads(pathlib.Path(f"characters/{L['who']}/spec.json").read_text("utf8"))["voice"]
        d = out / "lines" / f"{i:02d}-{L['who']}"; tone = v.get("tone", 1)
        if not (d / "voice.wav").exists():
            ls.build(d, L["roman"], L["script"], v["tts"], "ur", v.get("rate", "+0%"))
            # tone moves pitch and throat size together, the length stays: a smaller or older throat from the same base voice
            run("ffmpeg", "-v", "error", "-y", "-i", d / "audio" / "speech.wav", "-af", f"asetrate={round(ls.SR * tone)},aresample={ls.SR},atempo={1 / tone:.5f},loudnorm=I=-18:TP=-2,aresample={ls.SR}", "-ac", "1", "-sample_fmt", "s16", d / "voice.wav")
        data = json.loads((d / "cues.json").read_text("utf8")); cues = hold_closures(data["cues"]); wav = ls.read_wav(d / "voice.wav")
        start = int(at * ls.SR); mix.extend(ls.array.array("h", bytes(2 * max(0, start - len(mix))))); mix.extend(wav)
        spoken.append({"who": L["who"], "voice": v, "at": round(at, 3), "duration": data["meta"]["duration"], "cues": cues, "beats": [round(b, 2) for b in stresses(wav, ls.SR)], "offset_ms": data["meta"]["offset_ms"]})
        at += data["meta"]["duration"] + L.get("gap", 0.45)
    ls.write_wav(out / "voices.wav", mix)
    (out / "lines.json").write_text(json.dumps(spoken, ensure_ascii=False, indent=1), "utf8")
    run("node", "tools/talk.mjs", src, out)
    if "--audio-only" in sys.argv: return
    for x in ("svg", "frames"): shutil.rmtree(out / x, ignore_errors=True)
    for cmd in (["node", "tools/render.mjs", out / "talk.timeline.json", out, "--shard={}/{}"], [sys.executable, "tools/raster.py", out / "svg", out / "frames", "--shard", "{}/{}"]):
        jobs = [subprocess.Popen([str(c).replace("{}/{}", f"{i}/{JOBS}") for c in cmd]) for i in range(JOBS)]
        if any([j.wait() for j in jobs]): sys.exit(f"{cmd[1]} failed")
    mp4 = out / (pathlib.Path(src).name.split(".")[0] + ".mp4")
    run("ffmpeg", "-v", "error", "-y", "-framerate", sc["fps"], "-i", out / "frames" / "%04d.png", "-i", out / "voices.wav", "-af", "apad", "-shortest", "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", mp4)
    shutil.rmtree(out / "svg", ignore_errors=True)
    print(mp4)

if __name__ == "__main__": main(sys.argv[1], sys.argv[2])
