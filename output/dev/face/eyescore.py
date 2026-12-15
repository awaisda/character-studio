"""Eye numbers vs reference (front, yaw 0). Run after `node output/dev/face/facescore.mjs` (writes ours.svg), then:
python tools/shot.py output/dev/face/ours.svg output/dev/face/ours.png 1 && python output/dev/face/eyescore.py
Iris = brown dark pixels (r-b>=14, lum<130) in a window around each eye. Lengths in head units (1 ref px = 2.43);
ratios to the face width (66 units). Ours.png is 4 px per ref px, resized to 8 to match the 8x reference crop."""
import numpy as np
from PIL import Image
K, OX, OY = 2.43, 193.5, 56.3
ref = np.asarray(Image.open("output/dev/ref-imgzara2.jpg").convert("RGB").resize((640 * 8, 384 * 8), Image.BICUBIC)).astype(float)
crop = ref[int((OY - 36) * 8):int((OY + 24) * 8), int((OX - 30) * 8):int((OX + 30) * 8)]
ours = np.asarray(Image.open("output/dev/face/ours.png").convert("RGB").crop((0, 0, 240, 240)).resize((480, 480), Image.BICUBIC)).astype(float)

def stats(im):
    lum = .3 * im[..., 0] + .59 * im[..., 1] + .11 * im[..., 2]
    iris = (im[..., 0] - im[..., 2] >= 14) & (lum < 130)
    out = {}
    for side, (x0, x1) in {"L": (-34, -4), "R": (4, 34)}.items():
        X0, X1 = [int(240 + v / K * 8) for v in (x0, x1)]
        Y0, Y1 = [int(288 + v / K * 8) for v in (-6, 20)]
        ys, xs = np.nonzero(iris[Y0:Y1, X0:X1])
        if len(xs) < 20:
            out[side] = None
            continue
        xs, ys = xs + X0, ys + Y0
        out[side] = dict(cx=round((xs.mean() - 240) * K / 8, 1), cy=round((ys.mean() - 288) * K / 8, 1),
                         w=round((np.percentile(xs, 97) - np.percentile(xs, 3)) * K / 8, 1),
                         h=round((np.percentile(ys, 97) - np.percentile(ys, 3)) * K / 8, 1))
    return out

r, o = stats(crop), stats(ours)
for s in r:
    print(s, "ref", r[s], "ours", o[s])
if all(r.values()) and all(o.values()):
    for n, d in (("ref", r), ("ours", o)):
        sp = d["R"]["cx"] - d["L"]["cx"]
        print(n, "spacing", round(sp, 1), "=", round(sp / 66, 3), "of face width; iris w", round((d["L"]["w"] + d["R"]["w"]) / 2, 1), "h", round((d["L"]["h"] + d["R"]["h"]) / 2, 1))
