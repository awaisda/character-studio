// Hand score, in percent. Usage (repo root): node output/dev/hands/handscore.mjs [tag]
// 1) shape: front-view hand+forearm silhouette IoU vs the imgzara2 reference (pose as tools/bodyscore.mjs front view),
//    raw and centroid-aligned, in a fixed crop of the height-normalised figure; writes diff_front_<tag>.png / diff_pair_<tag>.png here.
// 2) validity: every HAND_POSE_NAME x rolls x views draws finite paths, and no two finger capsules interpenetrate (% clean).
import { writeFileSync, readFileSync, copyFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createCharacter } from "../../../engine/character.js";
import { toSvg } from "../../../adapters/svg/svg.js";
import { HAND_POSE_NAMES, resolvePose, fingerChains } from "../../../systems/hands.js";
import { sub, add, mul, dot } from "../../../engine/math.js";

const DIR = "output/dev/hands", tag = process.argv[2] || "now";
const spec = JSON.parse(readFileSync("characters/zara/spec.json")), pal = JSON.parse(readFileSync("characters/zara/palette.json"));
const front = { "hand.L.pose": "relaxed", "hand.R.pose": "open", "arm.R.x": -70, "arm.R.y": 150, "arm.R.z": 30, "hand.R.roll": -60, "body.yaw": 10, "head.yaw": 5 };
const svg = toSvg([createCharacter(spec, pal, { id: "f" }).draw(front, { camera: { x: 0, y: -330, zoom: 0.9, cx: 640, cy: 370 } })], { background: "#ffffff" });

// closest distance between segments p1q1 and p2q2 (sampled; exact enough for a lint)
function segDist(p1, q1, p2, q2) {
  let best = Infinity;
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
    const a = add(p1, mul(sub(q1, p1), i / 8)), b = add(p2, mul(sub(q2, p2), j / 8)), d = sub(a, b);
    best = Math.min(best, Math.sqrt(dot(d, d)));
  }
  return best;
}
// finger capsules that interpenetrate (root segments skipped: neighbours share the palm)
function crossings(J) {
  const ch = fingerChains(J), bad = [];
  for (let a = 0; a < ch.length; a++) for (let b = a + 1; b < ch.length; b++) {
    let hit = false;
    for (let i = 1; i < ch[a].pts.length - 1 && !hit; i++) for (let j = 1; j < ch[b].pts.length - 1 && !hit; j++)
      hit = segDist(ch[a].pts[i], ch[a].pts[i + 1], ch[b].pts[j], ch[b].pts[j + 1]) < 0.6 * (ch[a].r + ch[b].r);
    if (hit) bad.push(`${ch[a].name}/${ch[b].name}`);
  }
  return bad;
}
let clean = 0, finite = 0, fTotal = 0;
const issues = [];
for (const h of HAND_POSE_NAMES) {
  const bad = crossings(resolvePose(h));
  if (bad.length) issues.push(`${h}: ${bad.join(" ")}`); else clean++;
  for (const roll of [-90, 0, 90, 180]) for (const yaw of [0, 90]) {
    fTotal++;
    const r = createCharacter(spec, pal, { id: "v" }).draw({ "hand.R.pose": h, "hand.L.pose": h, "hand.R.roll": roll, "hand.L.roll": roll, "body.yaw": yaw }, {});
    const hp = r.items.filter((i) => /\.hand[LR]\./.test(i.id || ""));
    if (hp.length && hp.every((i) => i.d && !/NaN|Infinity/.test(i.d))) finite++; else issues.push(`${h} roll ${roll} yaw ${yaw}: bad path`);
  }
}
// blends: half-way between every pair of poses stays crossing-free
let blendClean = 0, blendTotal = 0;
for (const a of HAND_POSE_NAMES) for (const b of HAND_POSE_NAMES) if (a !== b) { blendTotal++; if (!crossings(resolvePose(b, a, 0.5)).length) blendClean++; }

const html = `<!doctype html><body><script>
const SVG = ${JSON.stringify(svg)}, SKIN = ${JSON.stringify(pal.skin)};
const W = 400, H = 480, BOX = [40, 150, 175, 260];
const load = (src) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = src; });
function grab(img, sx, sy, sw, sh) { const c = document.createElement("canvas"); c.width = sw; c.height = sh; const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, sw, sh); g.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh); return c; }
function bbox(c) { const w = c.width, h = c.height, d = c.getContext("2d").getImageData(0, 0, w, h).data, on = new Uint8Array(w * h), lab = new Int32Array(w * h);
  for (let k = 0; k < on.length; k++) on[k] = Math.min(d[4 * k], d[4 * k + 1], d[4 * k + 2]) < 200 ? 1 : 0;
  let best = null, n = 0;
  for (let s = 0; s < on.length; s++) { if (!on[s] || lab[s]) continue; n++; const st = [s]; lab[s] = n; let cnt = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, sx = 0;
    while (st.length) { const k = st.pop(), x = k % w, y = (k / w) | 0; cnt++; sx += x; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (on[q] && !lab[q]) { lab[q] = n; st.push(q); } } }
    if (!best || cnt > best.cnt) best = { cnt, box: [x0, y0, x1, y1], cx: sx / cnt }; }
  return best; }
function norm(c) { const { box: [x0, y0, x1, y1], cx } = bbox(c), s = 440 / (y1 - y0), o = document.createElement("canvas"); o.width = W; o.height = H; const g = o.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = "high"; g.drawImage(c, x0, y0, x1 - x0, y1 - y0, W / 2 - (cx - x0) * s, 20, (x1 - x0) * s, 440); return o; }
// hand+forearm mask inside BOX: skin-coloured or outline pixels
function mask(c) { const d = c.getContext("2d").getImageData(0, 0, W, H).data, m = new Uint8Array(W * H), sk = [1, 3, 5].map((i) => parseInt(SKIN.slice(i, i + 2), 16));
  for (let y = BOX[1]; y < BOX[3]; y++) for (let x = BOX[0]; x < BOX[2]; x++) { const k = y * W + x, r = d[4 * k], g = d[4 * k + 1], b = d[4 * k + 2];
    if (Math.min(r, g, b) > 235) continue; const e = (r - sk[0]) ** 2 + (g - sk[1]) ** 2 + (b - sk[2]) ** 2; m[k] = e < 3200 || (r - b > 25 && r > 150) ? 1 : 0; }
  return m; }
const cen = (m) => { let n = 0, X = 0, Y = 0; for (let k = 0; k < m.length; k++) if (m[k]) { n++; X += k % W; Y += (k / W) | 0; } return [X / n, Y / n]; };
const at = (b, x, y) => x >= 0 && y >= 0 && x < W && y < H ? b[y * W + x] : 0;
const iou = (a, b, dx = 0, dy = 0) => { let i = 0, u = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const A = a[y * W + x], B = at(b, x - dx, y - dy); i += A && B; u += A || B; } return +(100 * i / u).toFixed(1); };
window.run = async () => {
  const ref = await load("../ref-imgzara2.jpg"), img = await load("data:image/svg+xml," + encodeURIComponent(SVG));
  const cA = norm(grab(ref, 60, 0, 192, 384)), cB = norm(grab(img, 0, 0, img.width, img.height)), A = mask(cA), B = mask(cB);
  const [ax, ay] = cen(A), [bx, by] = cen(B), dx = Math.round(ax - bx), dy = Math.round(ay - by);
  const out = { iouRaw: iou(A, B), iouAligned: iou(A, B, dx, dy), shift: [dx, dy] };
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d"), im = g.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = A[y * W + x], b = at(B, x - dx, y - dy);
    im.data.set(a && b ? [150, 150, 150, 255] : a ? [230, 40, 40, 255] : b ? [40, 90, 230, 255] : [255, 255, 255, 255], 4 * (y * W + x)); }
  g.putImageData(im, 0, 0); out.front = { diff: cv.toDataURL() };
  const s2 = document.createElement("canvas"); s2.width = 2 * W; s2.height = H; const g2 = s2.getContext("2d"); g2.drawImage(cA, 0, 0); g2.drawImage(cB, W, 0);
  g2.strokeStyle = "#0a0"; g2.strokeRect(BOX[0], BOX[1], BOX[2] - BOX[0], BOX[3] - BOX[1]); g2.strokeRect(W + BOX[0], BOX[1], BOX[2] - BOX[0], BOX[3] - BOX[1]);
  out.pair = { diff: s2.toDataURL() };
  return out;
};
</script></body>`;
writeFileSync(`${DIR}/handscore.html`, html);
const res = JSON.parse(execFileSync("python", ["tools/score.py", `${DIR}/handscore.html`]).toString().trim().split("\n").pop());
for (const n of ["front", "pair"]) copyFileSync(`${DIR}/diff_${n}.png`, `${DIR}/diff_${n}_${tag}.png`);
const out = { tag, iouRaw: res.iouRaw, iouAligned: res.iouAligned, shift: res.shift,
  posesClean: +(100 * clean / HAND_POSE_NAMES.length).toFixed(1), blendsClean: +(100 * blendClean / blendTotal).toFixed(1), pathsValid: +(100 * finite / fTotal).toFixed(1), issues };
writeFileSync(`${DIR}/handscore_${tag}.json`, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
