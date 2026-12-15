// Whole-figure resemblance score vs the imgzara2 reference (front / side / back), in percent.
// Same pixel classifier on both images (nearest uniform colour), figures scaled to the same height and centred:
// silhouette IoU + IoU per class (hair, skin, vest, skirt, socks, shoes) + a per-view mean and an overall mean.
// Usage: [CHAR=zara] node tools/bodyscore.mjs && python tools/score.py output/dev/bodyscore.html   (diff_<view>.png beside it)
// Views, poses and the reference image come from characters/<CHAR>/reference.json.
import { writeFileSync, readFileSync } from "node:fs";
import { relative } from "node:path";
import { createCharacter } from "../engine/character.js";
import { toSvg } from "../adapters/svg/svg.js";
import { loadCharacter } from "./character.mjs";
const CHAR = process.env.CHAR || "zara", dir = `characters/${CHAR}`;
const { spec, palette: pal } = loadCharacter(CHAR);
const REF = JSON.parse(readFileSync(`${dir}/reference.json`));
if (process.env.SHAPE) spec.shape = JSON.parse(process.env.SHAPE);
// [name, pose, reference x-range]
const VIEWS = REF.views, refRel = relative("output/dev", REF.image).replace(/\\/g, "/");
const svgs = VIEWS.map(([n, p]) => toSvg([createCharacter(spec, pal, { id: n }).draw(p, { camera: { x: 0, y: -330, zoom: 0.9, cx: 640, cy: 370 } })], { background: "#ffffff" }));
const CLS = { hair: pal.hair, skin: pal.skin, vest: pal.vest, skirt: pal.skirt, socks: pal.socks, shoes: pal.shoes, tie: pal.tie, shirt: pal.shirtShadow };
const html = `<!doctype html><body><script>
const VIEWS = ${JSON.stringify(VIEWS.map(([n, , r]) => [n, r]))}; let SVGS = ${JSON.stringify(svgs)}; const CLS = ${JSON.stringify(CLS)};
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), C = Object.entries(CLS).map(([k, v]) => [k, hex(v)]);
const load = (src) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = src; });
const W = 200, H = 480; // normalised canvas: figure scaled to 440 px tall, top at 20
function grab(img, sx, sy, sw, sh) { const c = document.createElement("canvas"); c.width = sw; c.height = sh; const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, sw, sh); g.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh); return c; }
// figure = largest 8-connected blob of non-white pixels (drops pieces of the neighbouring figures in the reference)
function bbox(c) { const w = c.width, h = c.height, d = c.getContext("2d").getImageData(0, 0, w, h).data, on = new Uint8Array(w * h), lab = new Int32Array(w * h);
  for (let k = 0; k < on.length; k++) on[k] = Math.min(d[4 * k], d[4 * k + 1], d[4 * k + 2]) < 200 ? 1 : 0;
  let best = null, n = 0;
  for (let s = 0; s < on.length; s++) { if (!on[s] || lab[s]) continue; n++; const st = [s]; lab[s] = n; let cnt = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, sx = 0;
    while (st.length) { const k = st.pop(), x = k % w, y = (k / w) | 0; cnt++; sx += x; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (on[q] && !lab[q]) { lab[q] = n; st.push(q); } } }
    if (!best || cnt > best.cnt) best = { cnt, box: [x0, y0, x1, y1], cx: sx / cnt }; }
  return best; }
// scale to a common height (440 px), align the blob's centroid column (outstretched arms do not shift the body)
function norm(c) { const { box: [x0, y0, x1, y1], cx } = bbox(c), s = 440 / (y1 - y0), o = document.createElement("canvas"); o.width = W; o.height = H; const g = o.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = "high"; g.drawImage(c, x0, y0, x1 - x0, y1 - y0, W / 2 - (cx - x0) * s, 20, (x1 - x0) * s, 440); return g.getImageData(0, 0, W, H).data; }
// class per pixel: -1 background, else index into C (nearest colour, only for clearly non-white pixels)
function classify(d) { const o = new Int8Array(W * H).fill(-1);
  for (let k = 0; k < o.length; k++) { const r = d[4 * k], g = d[4 * k + 1], b = d[4 * k + 2]; if (Math.min(r, g, b) > 225) continue;
    let best = 0, bd = 1e9; C.forEach(([, c], i) => { const e = (r - c[0]) ** 2 + (g - c[1]) ** 2 + (b - c[2]) ** 2; if (e < bd) { bd = e; best = i; } });
    // hair and socks share a colour: split by height (socks only below the knee)
    if (C[best][0] === "hair" && k / W > H * 0.62) best = C.findIndex(([n]) => n === "socks");
    if (C[best][0] === "socks" && k / W < H * 0.62) best = C.findIndex(([n]) => n === "hair");
    // shoes are near-black brown in the reference: everything dark at the very bottom is shoe
    if (k / W > H * 0.935 && ["socks", "hair", "shoes"].includes(C[best][0])) best = C.findIndex(([n]) => n === "shoes");
    o[k] = best; }
  return o; }
const iou = (a, b, f) => { let i = 0, u = 0; for (let k = 0; k < a.length; k++) { const x = f(a[k]), y = f(b[k]); i += x && y; u += x || y; } return u ? +(100 * i / u).toFixed(1) : null; };
window.run = async () => {
  const ref = await load("${refRel}"), out = {}; let all = [];
  for (let v = 0; v < VIEWS.length; v++) {
    const [name, [rx0, rx1]] = VIEWS[v], nA = norm(grab(ref, rx0, 0, rx1 - rx0, 384)), A = classify(nA);
    const img = await load("data:image/svg+xml," + encodeURIComponent(SVGS[v])), nB = norm(grab(img, 0, 0, img.width, img.height)), B = classify(nB);
    const r = { silhouette: iou(A, B, (c) => c >= 0) };
    for (const n of ["hair", "skin", "vest", "skirt", "socks", "shoes"]) { const i = C.findIndex(([m]) => m === n); r[n] = iou(A, B, (c) => c === i); }
    const vals = Object.values(r).filter((x) => x != null); r.mean = +(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1); all.push(r.mean);
    if (window.NODIFF) { out[name] = r; continue; }
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d"), im = g.createImageData(W, H);
    for (let k = 0; k < A.length; k++) { const a = A[k] >= 0, b = B[k] >= 0; im.data.set(a && b ? (A[k] === B[k] ? [150, 150, 150, 255] : [240, 170, 0, 255]) : a ? [230, 40, 40, 255] : b ? [40, 90, 230, 255] : [255, 255, 255, 255], 4 * k); }
    g.putImageData(im, 0, 0); r.diff = cv.toDataURL(); out[name] = r;
    if (window.SHOW) { const s2 = document.createElement("canvas"); s2.width = 2 * W; s2.height = H; const g2 = s2.getContext("2d"); const a = g2.createImageData(W, H); a.data.set(nA); g2.putImageData(a, 0, 0); const b = g2.createImageData(W, H); b.data.set(nB); g2.putImageData(b, W, 0); out["pair_" + name] = { diff: s2.toDataURL() }; }
  }
  out.overall = +(all.reduce((a, b) => a + b, 0) / all.length).toFixed(1);
  return out;
};
</script></body>`;
writeFileSync("output/dev/bodyscore.html", html);
// fit page (served over http by tools/fit.py): renders the rig for a given shape in the browser, then scores it
const fit = html.replace("</script></body>", `
window.fit = async (shape) => {
  window.NODIFF = true;
  const [{ createCharacter }, { toSvg }] = await Promise.all([import("/engine/character.js"), import("/adapters/svg/svg.js")]);
  const spec = await (await fetch("/${dir}/spec.json")).json(); spec.shape = shape; spec.head = await (await fetch("/${dir}/head.json")).json();
  const pal = await (await fetch("/${dir}/palette.json")).json();
  SVGS = POSES.map(([n, p]) => toSvg([createCharacter(spec, pal, { id: n }).draw(p, { camera: { x: 0, y: -330, zoom: 0.9, cx: 640, cy: 370 } })], { background: "#ffffff" }));
  return window.run();
};
const POSES = ${JSON.stringify(VIEWS.map(([n, p]) => [n, p]))};
</script></body>`).replace(`load("${refRel}")`, `load("/${REF.image}")`);
writeFileSync("output/dev/bodyfit.html", fit);
console.log("wrote output/dev/bodyscore.html");
