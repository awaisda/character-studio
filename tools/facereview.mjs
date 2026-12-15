// Face review: renders reference crops and our head at identical scale/alignment, measures a numeric checklist on both by
// the same pixel analysis (ratios to face width, so scale cancels), and writes PNG sheets + review.md.
// Usage: node tools/facereview.mjs && python tools/facereview.py   (outputs in output/dev/facereview/)
// Crop = 60 x 66 ref px, origin (eye line, neck axis) at ref px (30, 36) of the crop; ref px and units per px from characters/<CHAR>/reference.json "head" (tools/refanchor.mjs).
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { createCharacter } from "../engine/character.js";
import { toSvg } from "../adapters/svg/svg.js";
import { skeleton } from "../systems/body.js";
import { defaultPose } from "../engine/pose.js";
import { K, REF, CHAR, IMG, HAVE } from "./refanchor.mjs";
// the checklist compares front, side and back together: with fewer views in the picture, skip instead of crashing
if (HAVE.length < 3) { console.log(`facereview: skipped (reference has ${HAVE.join(", ")}; needs front, side, back)`); process.exit(0); }
import { mv, add, rotY } from "../engine/math.js";

// Back view uses a taller crop (CHB ref px) so the hair hem (tapered ends near the waist) is inside it.
const PX = 6, CW = 60, CH = 66, CHB = 150, OXC = 30, OYC = 36;
const spec = JSON.parse(readFileSync(`characters/${CHAR}/spec.json`)), pal = JSON.parse(readFileSync(`characters/${CHAR}/palette.json`));
const c = createCharacter(spec, pal, { id: "z" });
// head yaw from the pose "body.yaw" so 90 shows the side; side faces LEFT like the reference
const render = (pose, ch = CH) => {
  const p = { ...defaultPose(), ...pose }, { Hm, center } = skeleton(p).head, S = Math.hypot(Hm[0], Hm[3], Hm[6]);
  // screen position of the eye point: rotate by the body yaw like the engine's toScreen does (camera x/y are screen-space)
  const eye = mv(rotY(p["body.yaw"]), add(center, mv(Hm, [0, 6, 0])));
  const cam = { x: eye[0], y: eye[1], zoom: PX / (K * S), cx: OXC * PX, cy: OYC * PX };
  return toSvg([c.draw(p, { camera: cam })], { width: CW * PX, height: ch * PX, background: "#fff" });
};
const SIDE_SIGN = Number(process.env.SIDE_SIGN || -1);
const views = {
  front: render({}), three: render({ "body.yaw": 35 * SIDE_SIGN }), side: render({ "body.yaw": 90 * SIDE_SIGN }), back: render({ "body.yaw": 180 }, CHB),
};
const extremes = [
  ["yaw 0", {}], ["yaw 35", { "body.yaw": 35 }], ["yaw -35", { "body.yaw": -35 }], ["yaw 60", { "body.yaw": 60 }], ["side", { "body.yaw": 90 }],
  ["pitch -15", { "head.pitch": -15 }], ["pitch +22", { "head.pitch": 22 }], ["roll -10", { "head.roll": -10 }], ["roll +10", { "head.roll": 10 }],
  ["yaw30 pitch10", { "body.yaw": 30, "head.pitch": 10 }],
].map(([label, pose]) => ({ label, svg: render(pose) }));
mkdirSync("output/dev/facereview", { recursive: true });
for (const [k, v] of Object.entries(views)) writeFileSync(`output/dev/facereview/ours_${k}.svg`, v);

const html = `<!doctype html><body><script>
const VIEWS = ${JSON.stringify(views)}, EXT = ${JSON.stringify(extremes)}, REF = ${JSON.stringify(REF)};
// U = canvas px per head unit
const K = ${K}, PX = ${PX}, CW = ${CW}, CH = ${CH}, CHB = ${CHB}, OXC = ${OXC}, OYC = ${OYC}, W = CW * PX, H = CH * PX, U = PX / K;
const load = (src) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = src; });
const svgImg = (s) => load("data:image/svg+xml," + encodeURIComponent(s));
const cvs = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
const data = (img, crop, ch = CH) => { const h = ch * PX, c = cvs(W, h), g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, W, h); g.imageSmoothingQuality = "high";
  crop ? g.drawImage(img, crop[0] - OXC, crop[1] - OYC, CW, ch, 0, 0, W, h) : g.drawImage(img, 0, 0); return { c, d: g.getImageData(0, 0, W, h).data }; };
// texture/tone items: ours is first reduced to the reference's pixel size (1 ref px), then sampled the same way as the
// reference, so the crisp vector render and the small JPEG are compared at one resolution (gradients depend on it).
// lowGrid: downsample a 6x canvas to one sample per ref px (both images): L lum, R, B.
const lowGrid = (c, ch) => { const s = cvs(CW, ch), g = s.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(c, 0, 0, W, ch * PX, 0, 0, CW, ch); const d = g.getImageData(0, 0, CW, ch).data, n = CW * ch, L = new Float32Array(n), R = new Float32Array(n), B = new Float32Array(n);
  for (let q = 0; q < n; q++) { L[q] = lumAt(d, q); R[q] = d[4 * q]; B[q] = d[4 * q + 2]; } return { L, R, B, w: CW, h: ch }; };
const pct = (a, p) => { const s = Float32Array.from(a).sort(); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; };
// hair on a grid: lum < HAIR_LUM, flood-connected to the crown (seeds: top-most dark pixel of the central columns), minus excl
const HAIR_LUM = 150;
function hairGrid(G, excl, yMax) {
  const { L, w, h } = G, cand = new Uint8Array(w * h), o = new Uint8Array(w * h), st = [];
  for (let q = 0; q < w * h; q++) cand[q] = L[q] < HAIR_LUM && (q / w | 0) < yMax && !(excl && excl[q]) ? 1 : 0;
  for (let i = w / 2 - 6; i <= w / 2 + 6; i++) for (let j = 0; j < h / 3; j++) if (cand[j * w + i]) { st.push(j * w + i); o[j * w + i] = 1; break; }
  while (st.length) { const k = st.pop(), x = k % w, y = (k / w) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (cand[q] && !o[q]) { o[q] = 1; st.push(q); } } }
  return o; }
const erodeG = (m, w, h) => { const o = new Uint8Array(m.length); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const k = y * w + x; o[k] = m[k] && m[k - 1] && m[k + 1] && m[k - w] && m[k + w] ? 1 : 0; } return o; };
// region (canvas mask) -> grid mask, dilated by 1 ref px so eyes/lashes at the face edge never count as hair
const toGrid = (reg, ch) => { const o = new Uint8Array(CW * ch); for (let j = 0; j < ch; j++) for (let i = 0; i < CW; i++) { let v = 0; for (let dj = -1; dj <= 1 && !v; dj++) for (let di = -1; di <= 1; di++) { const y = (j + dj) * PX + PX / 2, x = (i + di) * PX + PX / 2; if (y >= 0 && x >= 0 && x < W && y < ch * PX && reg[y * W + x]) { v = 1; break; } } o[j * CW + i] = v; } return o; };
// hair texture items on one grid + hair mask. eyeRow: grid row of the eye line (band search is above it).
function hairTex(G, hm, eyeRow) {
  const { L, R, B, w, h } = G, I = erodeG(hm, w, h), vals = [], o = {};
  for (let q = 0; q < I.length; q++) if (I[q]) vals.push(L[q]);
  o.p10 = +pct(vals, 0.1).toFixed(0); o.p50 = +pct(vals, 0.5).toFixed(0); o.p90 = +pct(vals, 0.9).toFixed(0);
  // mean gradient magnitude (lum per ref px, central differences) where all 4 neighbours are hair interior
  let gs = 0, gn = 0; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const k = y * w + x; if (!(I[k] && I[k - 1] && I[k + 1] && I[k - w] && I[k + w])) continue; gs += Math.hypot((L[k + 1] - L[k - 1]) / 2, (L[k + w] - L[k - w]) / 2); gn++; }
  o.grad = +(gs / (gn || 1)).toFixed(2);
  // lighter strand streaks: per row, interior samples that are a local max standing >= 6 lum above the min within 2 px on both sides; per 10 ref px of hair
  let pk = 0, len = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = y * w + x; if (!I[k]) continue; len++; if (x < 2 || x > w - 3 || !I[k - 1] || !I[k + 1]) continue;
    if (L[k] < L[k - 1] || L[k] <= L[k + 1]) continue; const lm = Math.min(L[k - 1], I[k - 2] ? L[k - 2] : 1e3), rm = Math.min(L[k + 1], I[k + 2] ? L[k + 2] : 1e3); if (L[k] - lm >= 6 && L[k] - rm >= 6) pk++; }
  o.streaks = +(10 * pk / (len || 1)).toFixed(2);
  // warmth of the lighter hair: mean R - B over interior samples at or above the 75th lum percentile (brown streaks vs grey)
  const p75 = pct(vals, 0.75); let ws = 0, wn = 0; for (let q = 0; q < I.length; q++) if (I[q] && L[q] >= p75) { ws += R[q] - B[q]; wn++; } o.warm = +(ws / (wn || 1)).toFixed(1);
  // outline: hair edge ring (hair px with a non-hair 4-neighbour) median lum minus interior median; a dark outline makes it negative
  const ring = []; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const k = y * w + x; if (hm[k] && !I[k]) ring.push(L[k]); }
  o.edge = +(pct(ring, 0.5) - o.p50).toFixed(0);
  // highlight band above the eye line: row-mean lum profile of the interior; contrast = max - median, sharpness = steepest row step / contrast
  const prof = []; for (let y = 0; y < eyeRow; y++) { let s = 0, n = 0; for (let x = 0; x < w; x++) if (I[y * w + x]) { s += L[y * w + x]; n++; } if (n >= 6) prof.push(s / n); }
  const med = pct(prof, 0.5), mx = Math.max(...prof); let st = 0; for (let i = 1; i < prof.length; i++) st = Math.max(st, Math.abs(prof[i] - prof[i - 1]));
  o.band = +(mx - med).toFixed(1); o.bandSharp = +(st / Math.max(mx - med, 1)).toFixed(2);
  return o; }
// back hair silhouette + hem on the tall grid
function hemItems(hm, w, h, eyeRow) {
  let top = h, bot = -1; const colBot = [], wid = (y) => { let a = -1, b = -1; for (let x = 0; x < w; x++) if (hm[y * w + x]) { if (a < 0) a = x; b = x; } return a < 0 ? 0 : b - a + 1; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (hm[y * w + x]) { top = Math.min(top, y); bot = Math.max(bot, y); }
  for (let x = 0; x < w; x++) { let b = -1; for (let y = 0; y < h; y++) if (hm[y * w + x]) b = y; if (b > eyeRow) colBot.push(b); }
  const len = bot - top + 1, wEye = wid(eyeRow); let wMax = 0; for (let y = top; y <= bot; y++) wMax = Math.max(wMax, wid(y));
  return { hem_len_over_w: +(len / (wEye || 1)).toFixed(3), hem_w85_over_max: +(wid(Math.round(top + 0.85 * len)) / (wMax || 1)).toFixed(3), hem_w95_over_max: +(wid(Math.round(top + 0.95 * len)) / (wMax || 1)).toFixed(3),
    hem_spread_over_len: +((pct(colBot, 0.9) - pct(colBot, 0.1)) / len).toFixed(3), hair_maxw_over_eyew: +(wMax / (wEye || 1)).toFixed(3) }; }
// side profile, crisp canvas: leftmost skin x per row (m.x), head silhouette (non-white) leftmost x
function profile(d, m) {
  const o = {}, eyeY = m.eyeY, h = m.faceH, x = (y) => m.xe[Math.round(y)], r = (v) => +(v / h).toFixed(3);
  const sil = (y) => { y = Math.round(y); for (let i = 0; i < W; i++) if (lumAt(d, y * W + i) < 222) return i; return W; };
  let ny = eyeY, nx = W; for (let y = eyeY; y < eyeY + hu(30); y++) if (x(y) >= 0 && x(y) < nx) { nx = x(y); ny = y; }
  // subnasal notch: deepest (largest x) between the nose tip and 14 units below; lip: frontmost below the notch
  let sy = ny, sx = nx; for (let y = ny; y < ny + hu(14); y++) if (x(y) > sx) { sx = x(y); sy = y; }
  let ly = sy, lx = W; for (let y = sy; y < sy + hu(10); y++) if (x(y) >= 0 && x(y) < lx) { lx = x(y); ly = y; }
  // chin: frontmost point 6..22 units below the lip; chin bottom: first row below it where the profile has gone back 8 units
  let cy = ly + hu(6), cx = W; for (let y = ly + hu(6); y < ly + hu(22) && y < H; y++) if (x(y) >= 0 && x(y) <= cx) { cx = x(y); cy = y; }
  let cb = cy; while (cb < H - 1 && x(cb) >= 0 && x(cb) - cx < hu(8)) cb++;
  o.side_nose_tip_y = r(ny - eyeY); o.side_subnasal_depth = r(sx - nx); o.side_lip_y = r(ly - eyeY); o.side_lip_back = r(lx - nx);
  o.side_chin_back = r(cx - nx); o.side_chin_bottom_y = r(cb - eyeY);
  o.side_bridge_back = r(x(eyeY + hu(2)) - nx);
  o.side_forehead_slope = r(sil(eyeY - hu(28)) - sil(eyeY - hu(8)));
  // eye in profile: dark px (lum < 115) inside the skin row span, rows eye line -12..+12 units; centre relative to the nose tip, w/h
  const Sy0 = Math.round(eyeY - hu(12)), Sy1 = Math.round(eyeY + hu(12)), S = strands(d, 0, W, Sy0, Sy1, 0.05 * m.FW);
  const C = new Uint8Array(W * H); for (let y = Sy0; y < Sy1; y++) for (let i = m.x[y]; i >= 0 && i <= m.xr[y]; i++) if (!m.comp[y * W + i] && !S[y * W + i] && lumAt(d, y * W + i) < 115) C[y * W + i] = 1;
  // wide fringe tips are not thin, so strands() misses them: drop dark components that end above the eye line (an eye reaches it)
  for (let k = 0; k < C.length; k++) if (C[k] === 1) { const f = flood(C, k); let bot = 0; for (let q = 0; q < f.length; q++) if (f[q]) bot = Math.max(bot, (q / W) | 0); for (let q = 0; q < f.length; q++) if (f[q]) C[q] = bot >= eyeY ? 2 : 0; }
  let ex0 = W, ex1 = -1, ey0 = H, ey1 = -1; for (let y = Sy0; y < Sy1; y++) for (let i = m.x[y]; i >= 0 && i <= m.xr[y]; i++) if (C[y * W + i]) { ex0 = Math.min(ex0, i); ex1 = Math.max(ex1, i); ey0 = Math.min(ey0, y); ey1 = Math.max(ey1, y); }
  o.side_eye_x_from_nose = ex1 < 0 ? 0 : r((ex0 + ex1) / 2 - nx); o.side_eye_y = ex1 < 0 ? 0 : r((ey0 + ey1) / 2 - eyeY); o.side_eye_w_over_h = ex1 < 0 ? 0 : +((ex1 - ex0 + 1) / (ey1 - ey0 + 1)).toFixed(2);
  // visible cheek depth (skin from profile to hair/ear) at the eye line and at the lip
  o.side_depth_eye = r(m.xr[Math.round(eyeY)] - x(eyeY)); o.side_depth_lip = r(m.xr[Math.round(ly)] - x(ly));
  o._pts = { ny, nx, sy, sx, ly, lx, cy, cx, cb }; o._eye = ex1 < 0 ? null : { bx0: ex0, bx1: ex1, by0: ey0, by1: ey1 }; return o; }
const lumAt = (d, k) => 0.3 * d[4 * k] + 0.59 * d[4 * k + 1] + 0.11 * d[4 * k + 2];
// skin = light peach: red high, red - blue in a band; neutral whites (sclera, paper) and dark hair excluded
const isSkin = (d, k) => { const R = d[4 * k], G = d[4 * k + 1], B = d[4 * k + 2]; return R > 175 && G > 140 && R - B > 22 && R - B < 120 && R >= G && lumAt(d, k) > 150; };
const isDark = (d, k) => lumAt(d, k) < 110;
// connected component of mask m containing seed (4-neighbour flood)
const flood = (m, seed) => { const o = new Uint8Array(W * H), st = [seed]; if (!m[seed]) return o; o[seed] = 1;
  while (st.length) { const k = st.pop(), x = k % W, y = (k / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const q = Y * W + X; if (m[q] && !o[q]) { o[q] = 1; st.push(q); } } } return o; };
// largest inscribed circle diameter of a mask (two-pass chamfer distance transform), in canvas px
const maxDt = (m, x0, y0, x1, y1) => { const w = x1 - x0, h = y1 - y0, dt = new Float32Array(w * h).fill(1e9); let best = 0;
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : dt[y * w + x]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (!m[(y + y0) * W + x + x0]) { dt[y * w + x] = 0; continue; } dt[y * w + x] = Math.min(at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.41, at(x + 1, y - 1) + 1.41, 1e9); }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const k = y * w + x; dt[k] = Math.min(dt[k], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.41, at(x - 1, y + 1) + 1.41); if (dt[k] > best && dt[k] < 1e8) best = dt[k]; }
  return 2 * best - 1; };
const meanCol = (d, x0, y0, x1, y1, test) => { let r = 0, g = 0, b = 0, n = 0; for (let y = Math.round(y0); y < y1; y++) for (let x = Math.round(x0); x < x1; x++) { const k = y * W + x; if (test(d, k)) { r += d[4 * k]; g += d[4 * k + 1]; b += d[4 * k + 2]; n++; } } return n ? [r / n, g / n, b / n, n] : null; };
const hu = (v) => v * U; // head units -> canvas px
// ---- analysis of one front crop. Returns metrics + masks
function analyseFront(d) {
  const skin = new Uint8Array(W * H); for (let k = 0; k < skin.length; k++) skin[k] = isSkin(d, k) ? 1 : 0;
  // seed: nearest skin pixel below the eye line on the axis
  // seeds on a grid below the eye line; keep the largest skin component
  let comp = null, cn = 0; const seen = new Uint8Array(W * H); for (let dy = 14; dy < 40; dy += 2) for (let dx = -48; dx <= 16; dx += 2) { const k = Math.round(OYC * PX + hu(dy)) * W + Math.round(OXC * PX + hu(dx)); if (skin[k] && !seen[k]) { const f = flood(skin, k); let n = 0; for (let q = 0; q < f.length; q++) if (f[q]) { n++; seen[q] = 1; } if (n > cn) { cn = n; comp = f; } } }
  const x = new Int16Array(H).fill(-1), xr = new Int16Array(H).fill(-1);
  for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) if (comp[y * W + i]) { if (x[y] < 0) x[y] = i; xr[y] = i; }
  const wid = (y) => (x[y] < 0 ? 0 : xr[y] - x[y] + 1), eyeY = OYC * PX;
  let FW = 0, FWy = 0; for (let y = eyeY - hu(10); y < eyeY + hu(30); y++) { const w = wid(y | 0); if (w > FW) { FW = w; FWy = y; } }
  // chin: first row below the widest row where the width falls under 45% of the face width
  let chin = FWy | 0; while (chin < H - 1 && wid(chin) > 0.45 * FW) chin++;
  // hairline: topmost skin row within the central 30% of the face width
  const cx = OXC * PX; let hair = chin; for (let y = 0; y < chin; y++) { for (let i = cx - FW * 0.15; i < cx + FW * 0.15; i++) if (comp[y * W + (i | 0)]) { hair = y; break; } if (hair < chin) break; }
  const m = { FW, FWy, chin, hair, comp, x, xr, wid, eyeY };
  m.faceH = chin - hair; return m;
}
// fringe strands crossing a window: thin dark px (horizontal dark run < thin px; lids and iris are wider) flood-connected
// through thin px to the window's bottom row or to the fringe above the eye line are hair, not eye. Returns that mask.
function strands(d, x0, x1, y0, y1, thin) {
  const T = new Uint8Array(W * H), S = new Uint8Array(W * H);
  for (let y = y0; y < y1; y++) for (let i = x0; i < x1;) { if (!isDark(d, y * W + i)) { i++; continue; } let j = i; while (j < x1 && isDark(d, y * W + j)) j++; if (j - i < thin) for (let q = i; q < j; q++) T[y * W + q] = 1; i = j; }
  // seeds: thin px on the bottom row, or above the eye line (minus 2 units) hanging from a dark px (the fringe mass)
  const seed = (y, i) => T[y * W + i] && !S[y * W + i] && (y === y1 - 1 || (y < OYC * PX - hu(2) && (y === y0 || isDark(d, (y - 1) * W + i))));
  for (let y = y0; y < y1; y++) for (let i = x0; i < x1; i++) if (seed(y, i)) { const f = flood(T, y * W + i); for (let q = 0; q < f.length; q++) if (f[q]) S[q] = 1; }
  return S; }
function eyeBox(d, m, sgn) {
  // non-skin pixels inside the row-filled face, window x 4..36 units to one side, y -10..+13 units around the eye line
  const x0 = Math.round(OXC * PX + (sgn > 0 ? hu(4) : -hu(36))), x1 = Math.round(OXC * PX + (sgn > 0 ? hu(36) : -hu(4))), y0 = Math.round(m.eyeY - hu(10)), y1 = Math.round(m.eyeY + hu(13));
  const F = new Uint8Array(W * H); let n = 0, bx0 = 1e9, bx1 = -1, by0 = 1e9, by1 = -1;
  for (let y = y0; y < y1; y++) for (let i = x0; i < x1; i++) { const k = y * W + i; if (i >= m.x[y] && i <= m.xr[y] && !m.comp[k] && (isDark(d, k) || lumAt(d, k) > 215 && Math.abs(d[4 * k] - d[4 * k + 2]) < 18)) { F[k] = 1; n++; bx0 = Math.min(bx0, i); bx1 = Math.max(bx1, i); by0 = Math.min(by0, y); by1 = Math.max(by1, y); } }
  const S = strands(d, x0, x1, y0, y1, 0.05 * m.FW);
  n = 0; bx0 = 1e9; bx1 = -1; by0 = 1e9; by1 = -1; for (let y = y0; y < y1; y++) for (let i = x0; i < x1; i++) if (F[y * W + i] && !S[y * W + i]) { n++; bx0 = Math.min(bx0, i); bx1 = Math.max(bx1, i); by0 = Math.min(by0, y); by1 = Math.max(by1, y); }
  // iris = biggest dark disc: tone below 115 and not skin
  const D = new Uint8Array(W * H); for (let y = y0; y < y1; y++) for (let i = x0; i < x1; i++) { const k = y * W + i; if (!m.comp[k] && lumAt(d, k) < 115) D[k] = 1; }
  const iris = maxDt(D, x0, y0, x1, y1);
  return n ? { bx0, bx1, by0, by1, w: bx1 - bx0 + 1, h: by1 - by0 + 1, cx: (bx0 + bx1) / 2, cy: (by0 + by1) / 2, iris, n } : null;
}
function metrics(d) {
  const m = analyseFront(d), o = {}, FW = m.FW, r = (v) => +(v / FW).toFixed(3);
  o.faceW_units = +(FW / U).toFixed(1);
  o.faceH_over_W = r(m.faceH);
  const at = (f) => r(m.wid(Math.round(m.eyeY + (m.chin - m.eyeY) * f)));
  o.jaw_w_33 = at(0.33); o.jaw_w_66 = at(0.66); o.jaw_w_90 = at(0.9);
  const L = eyeBox(d, m, -1), Rr = eyeBox(d, m, 1), eb = [L, Rr].filter(Boolean);
  const avg = (f) => (eb.length ? eb.reduce((a, e) => a + f(e), 0) / eb.length : 0);
  o.eye_w = r(avg((e) => e.w)); o.eye_h = r(avg((e) => e.h)); o.iris_d = r(avg((e) => e.iris));
  o.iris_over_eye_h = +(avg((e) => e.iris) / (avg((e) => e.h) || 1)).toFixed(3);
  o.eye_spacing = L && Rr ? r(Rr.cx - L.cx) : 0; o._eyes = eb;
  const ey = avg((e) => e.cy);
  o.eye_y_over_chin = r(m.chin - ey); o.eye_y_below_hairline = r(ey - m.hair);
  // brow: band above the eye box, share of its columns holding a dark pixel that is not part of the hair mass touching the crop top
  const hairMass = flood(Uint8Array.from({ length: W * H }, (_, k) => (isDark(d, k) ? 1 : 0)), (2 * W + W / 2) | 0);
  let seen = 0, tot = 0;
  for (const e of eb) for (let i = Math.round(e.cx - e.w / 2); i < e.cx + e.w / 2; i++) { tot++; let hit = 0; for (let y = Math.round(ey - FW * 0.34); y < ey - FW * 0.06; y++) { const k = y * W + i; if (isDark(d, k) && !hairMass[k] && !m.comp[k] && i >= m.x[y] && i <= m.xr[y]) hit = 1; } seen += hit; }
  o.brow_visible = +(tot ? seen / tot : 0).toFixed(3);
  // forehead hair coverage: dark share of the box above the eye line, face width wide, 0.25..0.95 face widths up
  let dk = 0, nn = 0; for (let y = Math.round(m.eyeY - FW * 0.95); y < m.eyeY - FW * 0.25; y++) for (let i = Math.round(OXC * PX - FW / 2); i < OXC * PX + FW / 2; i++) { nn++; if (isDark(d, y * W + i)) dk++; }
  o.hair_over_forehead = +(dk / nn).toFixed(3);
  // nose / mouth: deviation from the local skin tone inside the central strip
  const base = meanCol(d, OXC * PX - FW * 0.3, m.eyeY + (m.chin - m.eyeY) * 0.45, OXC * PX - FW * 0.2, m.eyeY + (m.chin - m.eyeY) * 0.6, (dd, k) => m.comp[k]) || [250, 215, 195];
  const dev = (k) => Math.hypot(d[4 * k] - base[0], d[4 * k + 1] - base[1], d[4 * k + 2] - base[2]);
  const bbox = (ya, yb, xa, xb, T) => { const X = [], Y = []; for (let y = Math.round(ya); y < yb; y++) for (let i = Math.round(xa); i < xb; i++) if (m.comp[y * W + i] && dev(y * W + i) > T) { X.push(i); Y.push(y); }
    if (X.length < 6) return null; X.sort((p, q) => p - q); Y.sort((p, q) => p - q); const f = (A, t) => A[Math.floor(t * (A.length - 1))], x0 = f(X, 0.03), x1 = f(X, 0.97), y0 = f(Y, 0.03), y1 = f(Y, 0.97); return { w: x1 - x0 + 1, h: y1 - y0 + 1, cy: (y0 + y1) / 2, n: X.length }; };
  const cx0 = OXC * PX, span = m.chin - m.eyeY;
  const nose = bbox(m.eyeY + hu(2), m.eyeY + span * 0.5, cx0 - FW * 0.16, cx0 + FW * 0.16, 16);
  const mouth = bbox(m.eyeY + span * 0.55, m.chin - span * 0.2, cx0 - FW * 0.22, cx0 + FW * 0.22, 30);
  o.nose_w = nose ? r(nose.w) : 0; o.nose_h = nose ? r(nose.h) : 0;
  o.mouth_w = mouth ? r(mouth.w) : 0; o.mouth_h = mouth ? r(mouth.h) : 0; o.mouth_y_over_chin = mouth ? r(m.chin - mouth.cy) : 0;
  // colours: cheek (below the eye, outside the nose), forehead centre, jaw shade (just above the chin)
  const px = (xf, yf, s) => [cx0 + FW * xf - FW * s, m.eyeY + yf * FW - FW * s, cx0 + FW * xf + FW * s, m.eyeY + yf * FW + FW * s];
  const col = (xf, yf) => { const [a, b, c2, e] = px(xf, yf, 0.04); return meanCol(d, a, b, c2, e, (dd, k) => m.comp[k]); };
  o.col_cheek = col(0.28, 0.3); o.col_forehead = col(0, -0.18); o.col_jaw = col(0, (m.chin - m.eyeY) / FW - 0.1); o.col_blush = col(-0.28, 0.42); o.col_nosebridge = col(0, 0.06);
  const lines = []; for (let y = Math.round(m.eyeY + (m.chin - m.eyeY) * 0.8); y < m.chin - 2; y++) for (const side of [0, 1]) { let best = 255; const e0 = side ? m.xr[y] + 1 : m.x[y] - 1, st = side ? 1 : -1; for (let s = 0; s < FW * 0.06; s++) { const k = y * W + e0 + st * s; if (k >= 0 && !m.comp[k]) best = Math.min(best, lumAt(d, k)); } lines.push(best); }
  o.line_lum = +(lines.reduce((a, b) => a + b, 0) / (lines.length || 1)).toFixed(0);
  o.mask = m.comp; o._m = m; return o;
}
// side: skin component facing left; depth/height, nose-protrusion, eye position
function metricsSide(d) {
  const m = analyseFront(d), o = {}, CAP = Math.round(m.eyeY + hu(51)); // skin below the cap is neck
  let top = H, x0 = W, x1 = -1;
  // true profile edge: the skin mask stops inside the thin dark outline, so step left from the first skin px to the first non-background px (lum < 225, within 6 units)
  const xe = new Int16Array(H).fill(-1);
  for (let y = 0; y < CAP; y++) if (m.x[y] >= 0) { let e = m.x[y]; for (let i = m.x[y] - 1; i >= m.x[y] - hu(6) && i >= 0 && lumAt(d, y * W + i) < 225; i--) e = i; xe[y] = e; }
  m.xe = xe;
  for (let y = 0; y < CAP; y++) if (m.x[y] >= 0) { top = Math.min(top, y); x0 = Math.min(x0, xe[y]); x1 = Math.max(x1, m.xr[y]); }
  const h = CAP - top;
  m.hair = top; m.chin = CAP; m.faceH = h;
  const row = (f) => xe[Math.round(top + h * f)];
  o.side_visible_w_over_h = +((x1 - x0 + 1) / h).toFixed(3);
  o.side_nose_protrusion = +((row(0.62) - x0) / h).toFixed(3);
  o.side_eye_y_below_top_over_h = +((m.eyeY - top) / h).toFixed(3);
  o.side_face_front_x_units = +((x0 - OXC * PX) / U).toFixed(1);
  o.mask = m.comp; o._m = m; return o;
}
const iou = (a, b) => { let i = 0, u = 0; for (let k = 0; k < a.length; k++) { i += a[k] && b[k]; u += a[k] || b[k]; } return +(100 * i / (u || 1)).toFixed(1); };
// row-filled face region: between leftmost and rightmost skin of the component, per row, above the chin
const region = (m) => { const o = new Uint8Array(W * H); for (let y = m.hair; y < m.chin; y++) if (m.x[y] >= 0) for (let i = m.x[y]; i <= m.xr[y]; i++) o[y * W + i] = 1; return o; };
const outline = (reg) => { const o = new Uint8Array(W * H); for (let y = 1; y < H - 1; y++) for (let i = 1; i < W - 1; i++) { const k = y * W + i; if (reg[k] && (!reg[k - 1] || !reg[k + 1] || !reg[k - W] || !reg[k + W])) o[k] = 1; } return o; };
const paint = (c, d, ol, col) => { const g = c.getContext("2d"), im = g.getImageData(0, 0, W, H); for (let k = 0; k < ol.length; k++) if (ol[k]) { for (const dk of [0, 1, W, W + 1, -1, -W]) { const q = k + dk; if (q >= 0 && q < ol.length) im.data.set(col, 4 * q); } } g.putImageData(im, 0, 0); return c; };
const label = (c, t) => { const g = c.getContext("2d"); g.fillStyle = "rgba(255,255,255,0.8)"; g.fillRect(0, 0, W, 18); g.fillStyle = "#000"; g.font = "13px Segoe UI, sans-serif"; g.fillText(t, 4, 14); return c; };
const clone = (c) => { const o = cvs(c.width, c.height); o.getContext("2d").drawImage(c, 0, 0); return o; };
// tolerances: [absolute tolerance, label]; colours use RGB distance 20
const TOL = { faceH_over_W: 0.12, jaw_w_33: 0.07, jaw_w_66: 0.08, jaw_w_90: 0.1, eye_w: 0.06, eye_h: 0.05, iris_d: 0.04, iris_over_eye_h: 0.2, eye_spacing: 0.08, eye_y_over_chin: 0.1, eye_y_below_hairline: 0.12, brow_visible: 0.3, hair_over_forehead: 0.15, nose_w: 0.05, nose_h: 0.06, mouth_w: 0.06, mouth_h: 0.04, mouth_y_over_chin: 0.06, line_lum: 45,
  side_visible_w_over_h: 0.12, side_nose_protrusion: 0.05, side_eye_y_below_top_over_h: 0.1, side_face_front_x_units: 5 };
const colD = (a, b) => (a && b ? Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) : 999);
// new items: [key, tolerance] (absolute) or [key, "ratio"] (ours/ref within 0.8..1.25); tolerances = about 1 ref px of noise
const TEX = [["p10", 10], ["p50", 10], ["p90", 10], ["grad", "ratio"], ["streaks", "ratio"], ["warm", 6], ["edge", 8], ["band", 8], ["bandSharp", 0.25]];
const PROF = { side_nose_tip_y: 0.05, side_subnasal_depth: 0.04, side_lip_y: 0.05, side_lip_back: 0.04, side_chin_back: 0.05, side_chin_bottom_y: 0.06, side_bridge_back: 0.05, side_forehead_slope: 0.06,
  side_eye_x_from_nose: 0.05, side_eye_y: 0.05, side_eye_w_over_h: 0.35, side_depth_eye: 0.06, side_depth_lip: 0.06 };
const HEM = { hem_len_over_w: 0.25, hem_w85_over_max: 0.08, hem_w95_over_max: 0.08, hem_spread_over_len: 0.04, hair_maxw_over_eyew: 0.08 };
window.run = async () => {
  const ref = await load(${JSON.stringify("../../../" + IMG)}), out = {}, rows = [];
  const RF = data(ref, REF.front), RS = data(ref, REF.side), RB = data(ref, REF.back, CHB);
  const O = {}; for (const [k, v] of Object.entries(VIEWS)) O[k] = data(await svgImg(v), null, k === "back" ? CHB : CH);
  const mr = metrics(RF.d), mo = metrics(O.front.d), sr = metricsSide(RS.d), so = metricsSide(O.side.d);
  const add = (grp, key, a, b, tol) => rows.push({ grp, key, ref: a, ours: b, tol, pass: tol === "ratio" ? (a > 0 && b / a >= 0.8 && b / a <= 1.25) : Math.abs(a - b) <= tol });
  for (const k of Object.keys(TOL).filter((k) => !k.startsWith("side_"))) add("front", k, mr[k], mo[k], TOL[k]);
  for (const k of ["col_cheek", "col_forehead", "col_jaw", "col_blush", "col_nosebridge"]) { if (!mr[k] && !mo[k]) continue; const dd = colD(mr[k], mo[k]); rows.push({ grp: "front", key: k, ref: mr[k] && mr[k].slice(0, 3).map(Math.round).join(","), ours: mo[k] && mo[k].slice(0, 3).map(Math.round).join(","), tol: 20, dist: +dd.toFixed(0), pass: dd <= 20 }); }
  // blush: cheek redness (R - B) above the nose-bridge neighbourhood; reference has a soft blush
  const bl = (x) => (x.col_blush && x.col_nosebridge ? (x.col_blush[0] - x.col_blush[2]) - (x.col_nosebridge[0] - x.col_nosebridge[2]) : 0);
  add("front", "blush_delta_RminusB", +bl(mr).toFixed(1), +bl(mo).toFixed(1), 5);
  for (const k of Object.keys(TOL).filter((k) => k.startsWith("side_"))) add("side", k, sr[k], so[k], TOL[k]);
  const pr = profile(RS.d, sr._m), po = profile(O.side.d, so._m);
  for (const [k, t] of Object.entries(PROF)) add("side", k, pr[k], po[k], t);
  const regF = [region(mr._m), region(mo._m)], regS = [region(sr._m), region(so._m)];
  // hair texture per view (both images reduced to ref px); front/side exclude the face region and stop at the chin
  const eyeRow = OYC, texOf = (c, ch, excl, yMax) => { const G = lowGrid(c, ch), hm = hairGrid(G, excl, yMax); return { G, hm, t: hairTex(G, hm, eyeRow) }; };
  const HX = {
    front: [texOf(RF.c, CH, toGrid(regF[0], CH), mr._m.chin / PX), texOf(O.front.c, CH, toGrid(regF[1], CH), mo._m.chin / PX)],
    side: [texOf(RS.c, CH, toGrid(regS[0], CH), sr._m.chin / PX), texOf(O.side.c, CH, toGrid(regS[1], CH), so._m.chin / PX)],
    back: [texOf(RB.c, CHB, null, CHB), texOf(O.back.c, CHB, null, CHB)],
  };
  for (const v of ["front", "side", "back"]) for (const [k, t] of TEX) add(v, "hair_" + k, HX[v][0].t[k], HX[v][1].t[k], t);
  const hr = hemItems(HX.back[0].hm, CW, CHB, eyeRow), ho = hemItems(HX.back[1].hm, CW, CHB, eyeRow);
  for (const [k, t] of Object.entries(HEM)) add("back", k, hr[k], ho[k], t);
  const iouF = iou(regF[0], regF[1]), iouS = iou(regS[0], regS[1]), iouB = iou(HX.back[0].hm, HX.back[1].hm), iouSkinF = iou(mr.mask, mo.mask), iouSkinS = iou(sr.mask, so.mask);
  const iouHF = iou(HX.front[0].hm, HX.front[1].hm), iouHS = iou(HX.side[0].hm, HX.side[1].hm);
  out.iou = { front_region: iouF, side_region: iouS, back_region: iouB, front_skin: iouSkinF, side_skin: iouSkinS, front_hair: iouHF, side_hair: iouHS, mean_region: +((iouF + iouS + iouB) / 3).toFixed(1) };
  out.profile = { ref: pr._pts, ours: po._pts, refX: Array.from(sr._m.xe), oursX: Array.from(so._m.xe) };
  // pictures
  const P = (img, t) => label(clone(img.c), t);
  const red = [230, 20, 20, 255], blue = [30, 90, 230, 255];
  const ovF = paint(clone(O.front.c), O.front.d, outline(regF[0]), red), ovS = paint(clone(O.side.c), O.side.d, outline(regS[0]), red);
  paint(ovF, O.front.d, outline(regF[1]), blue); paint(ovS, O.side.d, outline(regS[1]), blue);
  // side profile landmarks: ref red dots, ours blue dots (nose tip, subnasal, lip, chin, chin bottom)
  const dots = (c, p, col) => { const g = c.getContext("2d"); g.fillStyle = col; for (const [x, y] of [[p.nx, p.ny], [p.sx, p.sy], [p.lx, p.ly], [p.cx, p.cy], [p.cx, p.cb]]) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); } };
  dots(ovS, pr._pts, "rgb(230,20,20)"); dots(ovS, po._pts, "rgb(30,90,230)");
  // back overlay: hair masks upscaled from the ref px grid; then crop the tall back tiles to the head crop height for the main sheet
  const gridOutline = (hm, ch) => { const o = new Uint8Array(W * ch * PX); for (let j = 0; j < ch; j++) for (let i = 0; i < CW; i++) { const q = j * CW + i; if (!hm[q]) continue; const e = (i && !hm[q - 1]) || (i < CW - 1 && !hm[q + 1]) || (j && !hm[q - CW]) || (j < ch - 1 && !hm[q + CW]); if (e) for (let a = 0; a < PX; a++) for (let b = 0; b < PX; b++) if (a === 0 || b === 0 || a === PX - 1 || b === PX - 1) o[(j * PX + a) * W + i * PX + b] = 1; } return o; };
  const paintH = (c, ol, col) => { const g = c.getContext("2d"), im = g.getImageData(0, 0, c.width, c.height); for (let k = 0; k < ol.length; k++) if (ol[k]) im.data.set(col, 4 * k); g.putImageData(im, 0, 0); return c; };
  const ovB = paintH(paintH(clone(O.back.c), gridOutline(HX.back[0].hm, CHB), red), gridOutline(HX.back[1].hm, CHB), blue);
  const tall = (c, t) => { const o = cvs(W, CHB * PX); o.getContext("2d").drawImage(c, 0, 0); return label(o, t); };
  const backRow = [tall(RB.c, "reference back (tall crop)"), tall(O.back.c, "ours yaw 180"), label(ovB, "hair overlay: ref red / ours blue")];
  // hair close-up: 15 x 16.5 ref px patch per view at 4x the sheet scale; ours re-rendered crisp at 4x
  const PATCH = { front: [6, 12], side: [34, 20], back: [22, 40] }, Z = 4, pw = CW / 4, ph = CH / 4;
  const big = async (svg, ch) => svgImg(svg.replace(/width="\\d+" height="\\d+"/, 'width="' + W * Z + '" height="' + ch * PX * Z + '"'));
  const patch = (src, sx, sy, sc, t) => { const c = cvs(W, H), g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(src, sx * sc, sy * sc, pw * sc, ph * sc, 0, 0, W, H); return label(c, t); };
  const refC = { front: RF.c, side: RS.c, back: RB.c }, close = [[], []];
  for (const v of ["front", "side", "back"]) { const [x, y] = PATCH[v]; close[0].push(patch(refC[v], x, y, PX, "reference " + v + " hair 4x")); close[1].push(patch(await big(VIEWS[v], v === "back" ? CHB : CH), x, y, PX * Z, "ours " + v + " hair 4x")); }
  // patch boxes on the main tiles so the close-ups can be located
  const box = (c, v) => { const g = c.getContext("2d"), [x, y] = PATCH[v]; g.strokeStyle = "rgba(0,160,0,0.9)"; g.lineWidth = 2; g.strokeRect(x * PX, y * PX, pw * PX, ph * PX); return c; };
  const tiles = [[box(P(RF, "reference front"), "front"), box(P(O.front, "ours yaw 0"), "front"), label(ovF, "overlay: ref red / ours blue")],
    [box(P(RS, "reference side"), "side"), box(P(O.side, "ours yaw 90"), "side"), label(ovS, "overlay + profile dots: ref red / ours blue")]];
  box(backRow[0], "back"); box(backRow[1], "back");
  const SH = 2 * H + CHB * PX + 2 * H + H;
  const sheet = cvs(W * 3, SH), g = sheet.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, W * 3, SH);
  tiles.forEach((row, j) => row.forEach((t, i) => g.drawImage(t, i * W, j * H)));
  backRow.forEach((t, i) => g.drawImage(t, i * W, 2 * H));
  close.forEach((row, j) => row.forEach((t, i) => g.drawImage(t, i * W, 2 * H + CHB * PX + j * H)));
  [P(RF, "reference front"), P(O.three, "ours yaw 35 (no ref)"), P(RS, "reference side")].forEach((t, i) => g.drawImage(t, i * W, 4 * H + CHB * PX));
  out.sheet = sheet.toDataURL();
  // extremes strip: ours only, 5 per row
  const ex = cvs(W * 5, H * 2), ge = ex.getContext("2d"); ge.fillStyle = "#fff"; ge.fillRect(0, 0, W * 5, H * 2);
  for (let i = 0; i < EXT.length; i++) { const dd = data(await svgImg(EXT[i].svg)); ge.drawImage(label(dd.c, EXT[i].label), (i % 5) * W, ((i / 5) | 0) * H); }
  out.extremes = ex.toDataURL();
  // debug overlay of the measured boxes (green: eye boxes; magenta: hairline/chin rows; red dots: profile points)
  const dbgT = (img, eyes, m, pts) => { const c = clone(img.c), g = c.getContext("2d"); g.lineWidth = 2; g.strokeStyle = "rgb(0,200,0)"; for (const e of eyes) if (e) g.strokeRect(e.bx0, e.by0, e.bx1 - e.bx0 + 1, e.by1 - e.by0 + 1);
    g.strokeStyle = "rgb(220,0,220)"; for (const y of [m.hair, m.chin, m.eyeY]) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } if (pts) dots(c, pts, "rgb(230,20,20)"); return c; };
  const dbg = cvs(W * 4, H), gd = dbg.getContext("2d");
  [dbgT(RF, mr._eyes, mr._m), dbgT(O.front, mo._eyes, mo._m), dbgT(RS, [pr._eye], sr._m, pr._pts), dbgT(O.side, [po._eye], so._m, po._pts)].forEach((t, i) => gd.drawImage(t, i * W, 0));
  out.debug = dbg.toDataURL();
  out.rows = rows; out.pass = rows.filter((r) => r.pass).length; out.total = rows.length;
  out.refVals = Object.fromEntries(Object.entries(mr).filter(([k, v]) => typeof v === "number"));
  return out;
};
</script></body>`;
writeFileSync("output/dev/facereview/facereview.html", html);
console.log("wrote output/dev/facereview/facereview.html");
