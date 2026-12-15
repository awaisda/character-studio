"""Auto reference.json + palette.json from a reference picture (no hand-measuring).
usage: python tools/newref.py <image> <charId>   (characters/<charId>/ must exist: run tools/newchar.mjs first)
Finds the background (border colour), splits figures at the emptiest column between heads, classifies front/side/back,
measures x ranges, head crop centres and unitsPerPx, then samples palette colours with tools/samplecolors.mjs."""
import sys, json, pathlib, subprocess
import numpy as np
from PIL import Image

root = pathlib.Path(__file__).resolve().parent.parent
# head units (parts/head.js): crown hair top (CROWN first row y) and chin y
TOP_U, CHIN_U = -82, 52
# at the eye line the profile spans z -65 (CROWN back) to +45 (HEAD front): silhouette centre is 10 units behind the axis
SIDE_U = 10


def skin_mask(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    return (r > 200) & (g > 150) & (r - g >= 20) & (r - b >= 35)


def analyse(path):
    a = np.asarray(Image.open(path).convert("RGB")).astype(int)
    bg = np.median(np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]]), 0)
    fg = np.abs(a - bg).sum(2) > 60
    skin = skin_mask(a) & fg
    ys = np.where(fg.any(1))[0]
    # heads are the topmost 8% of the tallest figure: they never touch, so runs there count the figures
    band = fg[ys[0]:ys[0] + int(0.08 * (ys[-1] - ys[0]))].any(0)
    heads, x = [], 0
    while x < len(band):
        if band[x]:
            s = x
            while x < len(band) and band[x]: x += 1
            if x - s > 8: heads.append((s, x - 1))
        x += 1
    cnt = fg.sum(0)
    # cut between neighbouring heads at the emptiest column
    cuts = [0] + [h0[1] + int(np.argmin(cnt[h0[1]:h1[0] + 1])) for h0, h1 in zip(heads, heads[1:])] + [fg.shape[1] - 1]
    figs = []
    for i, (h0, h1) in enumerate(heads):
        c0, c1 = cuts[i], cuts[i + 1]
        cols = np.where(cnt[c0:c1 + 1] > 0)[0] + c0
        f = fg[:, c0:c1 + 1]
        rows = np.where(f.any(1))[0]
        top, bot = int(rows[0]), int(rows[-1])
        H = bot - top
        # face region: from the crown to 20% of the figure height, inside the head columns
        sk = skin[top:top + int(0.2 * H), h0:h1 + 1]
        figs.append(dict(c0=c0, c1=c1, x0=int(cols[0]), x1=int(cols[-1]), top=top, bot=bot, H=H, h0=h0, h1=h1,
                         width=int(cols[-1] - cols[0]), skinfrac=float(sk.mean())))
    # classify: single figure = front; back = (almost) no face skin; side = narrowest of the rest
    if len(figs) == 1:
        figs[0]["view"] = "front"
    else:
        for f in figs: f["view"] = "back" if f["skinfrac"] < 0.15 * max(g["skinfrac"] for g in figs) else ""
        rest = [f for f in figs if not f["view"]]
        if len(rest) > 1: min(rest, key=lambda f: f["width"])["view"] = "side"
        for f in rest: f["view"] = f["view"] or "front"
    # units per px from the head height (crown top to chin) of the front (else side) figure
    ref = next((f for v in ("front", "side") for f in figs if f["view"] == v), figs[0])
    K = (CHIN_U - TOP_U) / (chin_row(skin, ref) - ref["top"])
    for f in figs:
        cy = f["top"] - TOP_U / K
        # neck axis = centre of the head silhouette around the eye line; in profile (facing left) the axis sits SIDE_U ahead
        cx = np.median([np.where(fg[y, f["h0"] - 10:f["h1"] + 10])[0][[0, -1]].mean() for y in range(int(cy) - 5, int(cy) + 6)]) + f["h0"] - 10
        f["cx"], f["cy"] = round(float(cx - (SIDE_U / K if f["view"] == "side" else 0)), 1), round(float(cy), 1)
    return a, bg, fg, skin, figs, K


def chin_row(skin, f):
    """chin = first local minimum of the face skin width below the widest row (face narrows, then the neck widens)."""
    w = skin[f["top"]:f["top"] + int(0.2 * f["H"]), f["h0"]:f["h1"] + 1].sum(1)
    y = int(np.argmax(w))
    while y + 1 < len(w) and 0 < w[y + 1] <= w[y]:
        y += 1
    return f["top"] + y


def sample_points(a, fg, skin, f, K):
    """palette key -> [x, y]: in a height band of the front figure, the pixel nearest the band's median colour."""
    def pick(y0, y1, xa, xb, mask=None):
        m = fg[y0:y1, xa:xb] & (mask[y0:y1, xa:xb] if mask is not None else True)
        ys, xs = np.where(m)
        if not len(ys): return None
        c = a[y0 + ys, xa + xs]; med = np.median(c, 0); i = int(np.argmin(np.abs(c - med).sum(1)))
        return [int(xa + xs[i]), int(y0 + ys[i])]
    t, H, cx, cy = f["top"], f["H"], int(f["cx"]), int(f["cy"])
    u = lambda units: int(units / K)
    Y = lambda fr: t + int(fr * H)
    face = slice(cx - u(30), cx + u(30))
    # iris and loafers are dark brown: warm (red over blue) and dark, which skips black outlines and soles
    brown = (a.sum(2) < 250) & (a[..., 0] - a[..., 2] >= 8)
    pts = {
        "hair": pick(t + 2, t + u(25), cx - u(30), cx + u(30)),
        "skin": pick(cy + u(15), cy + u(35), face.start, face.stop, skin),
        "iris": pick(cy - u(4), cy + u(8), cx - u(30), cx + u(30), brown & ~skin),
        "vest": pick(Y(0.30), Y(0.36), cx - u(25), cx + u(25)),
        "skirt": pick(Y(0.50), Y(0.54), f["x0"], f["x1"]),
        "socks": pick(Y(0.78), Y(0.84), f["x0"], f["x1"]),
        "shoes": pick(f["bot"] - int(0.05 * H), f["bot"] - int(0.015 * H), f["x0"], f["x1"], brown),
    }
    return {k: v for k, v in pts.items() if v}


def main():
    img, cid = sys.argv[1], sys.argv[2]
    d = root / "characters" / cid
    a, bg, fg, skin, figs, K = analyse(img)
    zara = json.loads((root / "characters/zara/reference.json").read_text(encoding="utf8"))
    poses = {v[0]: v[1] for v in zara["views"]}
    yaw = {k: zara["head"][k][2] for k in ("front", "side", "back")}
    PAD = 4
    W = a.shape[1]
    ref = {"image": pathlib.Path(img).resolve().relative_to(root).as_posix(), "note": "auto: tools/newref.py",
           "views": [[f["view"], poses[f["view"]], [max(0, f["x0"] - PAD), min(W - 1, f["x1"] + PAD)]] for f in figs],
           "head": {"unitsPerPx": round(K, 3), **{f["view"]: [f["cx"], f["cy"], yaw[f["view"]]] for f in figs}}}
    (d / "reference.json").write_text(json.dumps(ref, indent=1) + "\n", encoding="utf8")
    front = next(f for f in figs if f["view"] == "front") if any(f["view"] == "front" for f in figs) else figs[0]
    pts = sample_points(a, fg, skin, front, K)
    pf = root / "output/dev" / f"points_{cid}.json"
    pf.write_text(json.dumps(pts))
    subprocess.run(["node", "tools/samplecolors.mjs", img, str(pf)], cwd=root, check=True, stdout=subprocess.DEVNULL)
    out = subprocess.run([sys.executable, "tools/score.py", "output/dev/samplecolors.html"], cwd=root, check=True, capture_output=True, text=True).stdout
    cols = json.loads(out.strip().splitlines()[-1])
    pal = json.loads((d / "palette.json").read_text(encoding="utf8"))
    pal.update(cols)
    (d / "palette.json").write_text(json.dumps(pal, indent=1) + "\n", encoding="utf8")
    print(json.dumps({"views": [f["view"] for f in figs], "unitsPerPx": ref["head"]["unitsPerPx"], "head": ref["head"],
                      "ranges": [v[2] for v in ref["views"]], "colors": cols}))


if __name__ == "__main__":
    main()
