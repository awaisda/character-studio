"""Debug overlay: reference side crop at 4x with the extracted profile edge (red line) and landmarks (yellow). usage: python tools/profdebug.py out.png"""
import json, sys
from PIL import Image, ImageDraw
r = json.load(open("output/dev/facereview/result.json"))["profile"]
im = Image.open("output/dev/ref-imgzara2.jpg").convert("RGB")
cx, cy, S = 291, 55.6, 24  # canvas is 6 px per ref px; 4x of that
c = im.resize((im.width * S, im.height * S), Image.BICUBIC).crop((int((cx - 30) * S), int((cy - 36) * S), int((cx + 30) * S), int((cy + 30) * S)))
d = ImageDraw.Draw(c); k = 4  # canvas px -> overlay px
for y, x in enumerate(r["refX"]):
    if x >= 0: d.rectangle([x * k - 2, y * k - 2, x * k + 2, y * k + 2], fill=(230, 20, 20))
p = r["ref"]
for x, y in [(p["nx"], p["ny"]), (p["sx"], p["sy"]), (p["lx"], p["ly"]), (p["cx"], p["cy"]), (p["cx"], p["cb"])]:
    d.ellipse([x * k - 8, y * k - 8, x * k + 8, y * k + 8], outline=(255, 220, 0), width=3)
c.crop((0, 700, 700, 1420)).save(sys.argv[1])
