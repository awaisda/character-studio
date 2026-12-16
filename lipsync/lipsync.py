"""Speech -> phonemes -> visemes -> editable timeline (no Rhubarb; text-guided, phonetic estimate).

Pipeline:
  1. TTS per phrase (edge-tts, word boundaries) or a given WAV + word timings.
  2. Speech detection: RMS energy in 10 ms frames, trims each phrase to its voiced region.
  3. Word spans: TTS word starts, each word runs to the next word's start (boundary durations run short).
  4. Roman text -> phonemes -> visemes (A-H, X) per language table (ur / hi / en).
  5. Cues spread over each word by phoneme weight, merged, short cues folded in.
  6. Writes cues.json and an editable cues.edit.json (render uses the edit if present).
  7. Measures audio/mouth offset: lag with the best correlation of mouth openness vs energy.

Limits: the phoneme step reads romanised spelling, not the audio. Urdu/Hindi spelling in roman is not
standardised, so cues are an estimate; the edit file exists to correct them by hand.

usage: python lipsync/lipsync.py --out DIR --roman "..." --script "..." [--voice ur-PK-UzmaNeural] [--lang ur]
"""
import argparse, array, asyncio, json, math, pathlib, re, subprocess, time, wave

SR = 24000
FRAME = 0.01
OPEN = {"X": 0, "A": 0, "B": 0.15, "C": 0.45, "D": 0.8, "E": 0.5, "F": 0.3, "G": 0.12, "H": 0.35}

# ---- phoneme -> viseme tables -------------------------------------------------------------------
BASE = {
    "aa": "D", "a": "C", "e": "C", "ee": "C", "i": "C", "ai": "C", "o": "E", "au": "E", "oo": "F", "u": "F", "w": "F",
    "m": "A", "b": "A", "p": "A", "bh": "A", "ph": "A", "f": "G", "v": "G", "l": "H",
}
LANG = {
    "ur": {"digraphs": ["aa", "ee", "oo", "ai", "au", "sh", "kh", "gh", "ch", "th", "ph", "bh", "dh", "jh"], "silent_final_h": True},
    "hi": {"digraphs": ["aa", "ee", "oo", "ai", "au", "sh", "kh", "gh", "ch", "th", "ph", "bh", "dh", "jh"], "silent_final_h": True},
    "en": {"digraphs": ["ee", "oo", "ai", "au", "sh", "ch", "th", "ph", "ng"], "silent_final_h": False, "extra": {"o": "E", "ow": "F", "y": "C"}},
}
VOWELS = set("aeiou")


def phonemes(word, lang="ur"):
    """Roman word -> list of phoneme strings (greedy digraphs first)."""
    cfg, w, out, i = LANG[lang], re.sub(r"[^a-z]", "", word.lower()), [], 0
    while i < len(w):
        dg = next((d for d in cfg["digraphs"] if w.startswith(d, i)), None)
        p = dg or w[i]
        if p == "h" and cfg["silent_final_h"] and i == len(w) - 1 and i > 0 and w[i - 1] in VOWELS:
            i += 1; continue  # "hai", "yeh": final h after a vowel is not voiced as a mouth shape
        if out and out[-1] == p: i += len(p); continue  # doubled letters
        out.append(p); i += len(p)
    return out


def viseme(p, lang="ur"):
    return LANG[lang].get("extra", {}).get(p) or BASE.get(p) or "B"


def weight(p):
    if p in ("aa", "ee", "oo", "ai", "au"): return 2.2
    if p[0] in VOWELS: return 1.6
    return 1.0


def word_cues(word, start, end, lang="ur"):
    ph = phonemes(word, lang) or ["a"]
    ws = [weight(p) for p in ph]
    tot, t, out = sum(ws), start, []
    for p, w in zip(ph, ws):
        d = (end - start) * w / tot
        out.append({"start": t, "end": t + d, "value": viseme(p, lang), "ph": p})
        t += d
    return out


def merge(cues, min_len=0.06):
    """Join equal neighbours, fold cues shorter than min_len into the longer neighbour (keeps closures)."""
    out = []
    for c in cues:
        if out and out[-1]["value"] == c["value"] and abs(out[-1]["end"] - c["start"]) < 1e-6: out[-1]["end"] = c["end"]
        else: out.append(dict(c))
    changed = True
    while changed:
        changed = False
        for i, c in enumerate(out):
            if c["end"] - c["start"] >= min_len or len(out) == 1: continue
            if c["value"] == "A" and c["end"] - c["start"] >= 0.04: continue  # a lip closure must stay visible
            j = i - 1 if i > 0 and (i == len(out) - 1 or out[i - 1]["end"] - out[i - 1]["start"] >= out[i + 1]["end"] - out[i + 1]["start"]) else i + 1
            if abs(out[j]["end"] - c["start"]) > 1e-6 and abs(c["end"] - out[j]["start"]) > 1e-6: continue
            out[j]["start"], out[j]["end"] = min(out[j]["start"], c["start"]), max(out[j]["end"], c["end"])
            out.pop(i); changed = True; break
    return out


# ---- audio ------------------------------------------------------------------------------------
def to_wav(src, dst):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-ac", "1", "-ar", str(SR), "-sample_fmt", "s16", str(dst)], check=True)


def read_wav(path):
    with wave.open(str(path)) as w:
        assert w.getframerate() == SR and w.getnchannels() == 1
        a = array.array("h"); a.frombytes(w.readframes(w.getnframes()))
    return a


def write_wav(path, samples):
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(samples.tobytes())


def energy(samples):
    n = int(SR * FRAME)
    return [math.sqrt(sum(x * x for x in samples[i:i + n]) / n) if samples[i:i + n] else 0 for i in range(0, len(samples), n)]


def voiced(env, rel_db=-32):
    peak = max(env) or 1
    thr = peak * 10 ** (rel_db / 20)
    return [e > thr for e in env], thr


async def tts(text, voice, rate, mp3):
    import edge_tts
    c = edge_tts.Communicate(text, voice, rate=rate, boundary="WordBoundary")
    words = []
    with open(mp3, "wb") as f:
        async for ch in c.stream():
            if ch["type"] == "audio": f.write(ch["data"])
            elif ch["type"] == "WordBoundary": words.append({"script": ch["text"], "start": ch["offset"] / 1e7})
    return words


def split_phrases(s):
    return [p.strip() for p in re.split(r"(?<=[!?؟.۔])\s+", s.strip()) if p.strip()]


def build(out, roman, script, voice, lang, rate="+12%", gap=0.2, pad=0.04):
    out = pathlib.Path(out); (out / "audio").mkdir(parents=True, exist_ok=True)
    rp, sp = split_phrases(roman), split_phrases(script)
    assert len(rp) == len(sp), f"phrase count differs: roman {len(rp)} vs script {len(sp)}"
    full, words, t = array.array("h"), [], 0.0
    for k, (r, s) in enumerate(zip(rp, sp)):
        mp3, wav = out / "audio" / f"phrase{k}.mp3", out / "audio" / f"phrase{k}.wav"
        for left in (3, 2, 1, 0):  # the free service sometimes drops a request before any audio
            try: bw = asyncio.run(tts(s, voice, rate, mp3)); break
            except Exception:
                if not left: raise
                time.sleep(4)
        to_wav(mp3, wav)
        samples = read_wav(wav)
        env = energy(samples); v, _ = voiced(env)
        first = max(0, v.index(True) * FRAME - pad); last = min(len(samples) / SR, (len(v) - v[::-1].index(True)) * FRAME + pad)
        rw = r.split()
        assert len(rw) == len(bw), f"phrase {k}: {len(rw)} roman words vs {len(bw)} TTS words ({[b['script'] for b in bw]})"
        seg = samples[int(first * SR):int(last * SR)]
        if k: full.extend(array.array("h", [0]) * int(gap * SR)); t += gap
        for i, (rwd, b) in enumerate(zip(rw, bw)):
            st = max(b["start"], first) - first + pad
            en = (bw[i + 1]["start"] - first + pad) if i + 1 < len(bw) else (last - first - pad)
            words.append({"roman": rwd, "script": b["script"], "start": round(t + st, 4), "end": round(t + en, 4), "phrase": k})
        full.extend(seg); t += len(seg) / SR
    write_wav(out / "audio" / "speech.wav", full)

    # trim each word's end to where its energy actually stops (avoid mouth flapping through pauses)
    env = energy(full); v, thr = voiced(env)
    for w in words:
        a, b = int(w["start"] / FRAME), min(len(v), int(w["end"] / FRAME))
        idx = [i for i in range(a, b) if v[i]]
        if idx: w["end"] = round(min(w["end"], (idx[-1] + 1) * FRAME + 0.02), 4)
    cues = []
    for w in words: cues += word_cues(w["roman"], w["start"], w["end"], lang)
    cues = merge(cues)
    filled, t = [], 0.0
    for c in cues:  # explicit rests between words
        if c["start"] - t > 1e-6: filled.append({"start": round(t, 4), "end": round(c["start"], 4), "value": "X"})
        filled.append({"start": round(c["start"], 4), "end": round(c["end"], 4), "value": c["value"], **({"ph": c["ph"]} if "ph" in c else {})})
        t = c["end"]
    filled.append({"start": round(t, 4), "end": round(len(full) / SR, 4), "value": "X"})
    report = measure(filled, env, v)
    meta = {"method": "text-guided phonetic estimate + TTS word boundaries + RMS speech detection", "voice": voice, "lang": lang, "rate": rate,
            "duration": round(len(full) / SR, 3), "roman": roman, "script": script, "rhubarb": False, **report}
    (out / "cues.json").write_text(json.dumps({"meta": meta, "words": words, "cues": filled}, ensure_ascii=False, indent=1), encoding="utf8")
    edit = out / "cues.edit.json"
    if not edit.exists(): edit.write_text(json.dumps({"note": "Edit start/end/value by hand; render.py prefers this file.", "cues": filled}, ensure_ascii=False, indent=1), encoding="utf8")
    return meta


def measure(cues, env, v):
    """Best lag (ms) between mouth openness and energy, plus agreement of speech/silence."""
    n = len(env)
    mouth = [0.0] * n
    for c in cues:
        for i in range(int(c["start"] / FRAME), min(n, int(c["end"] / FRAME))): mouth[i] = OPEN[c["value"]]
    def corr(lag):
        xs = [(mouth[i], env[i + lag]) for i in range(max(0, -lag), min(n, n - lag))]
        mx = sum(a for a, _ in xs) / len(xs); my = sum(b for _, b in xs) / len(xs)
        num = sum((a - mx) * (b - my) for a, b in xs); den = math.sqrt(sum((a - mx) ** 2 for a, _ in xs) * sum((b - my) ** 2 for _, b in xs)) or 1
        return num / den
    lags = range(-20, 21)
    best = max(lags, key=corr)
    speech = [i for i in range(n) if v[i]]; sil = [i for i in range(n) if not v[i]]
    return {"offset_ms": best * 10, "corr_at_0": round(corr(0), 3), "corr_best": round(corr(best), 3),
            "mouth_open_during_speech": round(sum(1 for i in speech if mouth[i] > 0) / max(1, len(speech)), 3),
            "mouth_rest_during_silence": round(sum(1 for i in sil if mouth[i] == 0) / max(1, len(sil)), 3)}


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True); ap.add_argument("--roman", required=True); ap.add_argument("--script", required=True)
    ap.add_argument("--voice", default="ur-PK-UzmaNeural"); ap.add_argument("--lang", default="ur", choices=list(LANG)); ap.add_argument("--rate", default="+12%")
    a = ap.parse_args()
    print(json.dumps(build(a.out, a.roman, a.script, a.voice, a.lang, a.rate), ensure_ascii=False, indent=1))
