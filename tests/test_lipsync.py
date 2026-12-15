"""Offline tests for the phoneme/viseme step (no network). run: python tests/test_lipsync.py"""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "lipsync"))
from lipsync import phonemes, viseme, word_cues, merge

assert phonemes("naam") == ["n", "aa", "m"], phonemes("naam")
assert phonemes("hai") == ["h", "ai"], phonemes("hai")          # initial h kept
assert phonemes("yeh") == ["y", "e"], phonemes("yeh")           # final h after a vowel dropped
assert phonemes("khushi") == ["kh", "u", "sh", "i"], phonemes("khushi")
assert phonemes("Hello!", "en") == ["h", "e", "l", "o"], phonemes("Hello!", "en")
assert [viseme(p) for p in phonemes("mera")] == ["A", "C", "B", "C"]
assert viseme("l") == "H" and viseme("f") == "G" and viseme("oo") == "F" and viseme("aa") == "D"

c = word_cues("naam", 1.0, 1.4)
assert abs(c[0]["start"] - 1.0) < 1e-9 and abs(c[-1]["end"] - 1.4) < 1e-9
assert [x["value"] for x in c] == ["B", "D", "A"]
assert c[1]["end"] - c[1]["start"] > c[0]["end"] - c[0]["start"], "long vowel gets more time"

m = merge([{"start": 0, "end": 0.02, "value": "B"}, {"start": 0.02, "end": 0.2, "value": "D"}, {"start": 0.2, "end": 0.25, "value": "A"}, {"start": 0.25, "end": 0.4, "value": "C"}])
assert m[0]["value"] == "D" and m[0]["start"] == 0, m          # tiny cue folded into its neighbour
assert any(x["value"] == "A" for x in m), "lip closure kept"
assert all(abs(a["end"] - b["start"]) < 1e-9 for a, b in zip(m, m[1:])), "no gaps"
print("lipsync tests: all passed")
