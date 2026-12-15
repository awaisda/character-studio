// Numeric face-rig checks (no browser):
//  inside  - % of frames (yaw 0..90, head yaw/pitch/roll, expressions) where every eye/brow/mouth point lies inside the
//            face outline (1 head-unit tolerance)
//  nearEye - % of frames with the face toward camera (|yaw| <= 70) where the near eye's iris is drawn
//  mouthMono - % of mouth.open steps (0.05 apart, also with smile / round) where the open mouth area does not shrink
//  visemeMono - visemes sorted by mouth.open: % of neighbours whose area is non-decreasing
// Usage: node output/dev/face/facequality.mjs
import { readFileSync } from "node:fs";
import { createCharacter } from "../../../engine/character.js";
import { defaultPose } from "../../../engine/pose.js";
import { skeleton } from "../../../systems/body.js";
import { EXPRESSION_NAMES, expressionParams } from "../../../systems/expressions.js";
import { VISEMES } from "../../../systems/mouth.js";

const spec = JSON.parse(readFileSync("characters/zara/spec.json")), pal = JSON.parse(readFileSync("characters/zara/palette.json"));
const c = createCharacter(spec, pal, { id: "z" });
const nums = (d) => d.match(/-?\d*\.?\d+(e-?\d+)?/g).map(Number);
const pairs = (d) => { const n = nums(d), o = []; for (let i = 0; i + 1 < n.length; i += 2) o.push([n[i], n[i + 1]]); return o; };
const inside = (pt, poly) => { let r = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) r = !r; } return r; };
const segD = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const edgeD = (p, poly) => Math.min(...poly.map((a, i) => segD(p, a, poly[(i + 1) % poly.length])));
const area = (poly) => Math.abs(poly.reduce((s, [x, y], i) => { const [u, v] = poly[(i + 1) % poly.length]; return s + x * v - u * y; }, 0)) / 2;

const frames = [];
for (const y of [0, 15, 30, 45, 60, 75, 90]) for (const pitch of [-15, 0, 15, 22]) for (const roll of [-10, 0, 10]) frames.push({ "body.yaw": y, "head.pitch": pitch, "head.roll": roll });
for (const hy of [-45, -30, -15, 15, 30, 45]) frames.push({ "head.yaw": hy });
for (const e of EXPRESSION_NAMES) for (const y of [0, 30, 60]) frames.push({ ...expressionParams(e), "body.yaw": y });
for (const v of Object.keys(VISEMES)) for (const y of [0, 45]) frames.push({ ...VISEMES[v], "body.yaw": y });
for (const g of [[-1, -1], [1, 1], [1, -1], [-1, 1]]) frames.push({ "gaze.x": g[0], "gaze.y": g[1], "body.yaw": 30 });

let ok = 0, nearN = 0, nearOk = 0; const bad = [];
for (const f of frames) {
  const pose = { ...defaultPose(), ...f }, { items } = c.draw(pose);
  const S = Math.hypot(...[0, 3, 6].map((i) => skeleton(pose).head.Hm[i]));
  const face = items.find((it) => it.id === "z.face"), poly = pairs(face.d);
  let worst = 0, who = "";
  for (const it of items) {
    if (it.kind !== "path" || !/^z\.(eye[LR]\.|brow[LR]|mouth\.)/.test(it.id) || (it.opacity ?? 1) < 0.05 || it.clip) continue; // clipped items stay inside their clip (checked itself)
    for (const p of pairs(it.d)) if (!inside(p, poly)) { const d = edgeD(p, poly) / S; if (d > worst) { worst = d; who = it.id; } }
  }
  if (worst <= 1) ok++; else bad.push(`${JSON.stringify(f).slice(0, 70)} ${who} ${worst.toFixed(1)}`);
  const yaw = (f["body.yaw"] || 0) + (f["head.yaw"] || 0);
  if (Math.abs(yaw) <= 70 && !f["eye.happy.L"] && !(f["eye.open.L"] < 0.5)) { nearN++; if (items.some((it) => it.id === `z.eye${yaw >= 0 ? "R" : "L"}.iris`)) nearOk++; }
}
// mouth area vs open amount
const mouthArea = (p) => { const it = c.draw({ ...defaultPose(), ...p }).items.find((i) => i.id === "z.mouth.interior"); return it ? area(pairs(it.d)) : 0; };
let mono = 0, steps = 0;
for (const extra of [{}, { "mouth.smile.L": 0.8, "mouth.smile.R": 0.8 }, { "mouth.round": 1 }, { "mouth.smile.L": -0.6, "mouth.smile.R": -0.6 }]) {
  let prev = -1;
  for (let o = 0; o <= 1.0001; o += 0.05) { const a = mouthArea({ ...extra, "mouth.open": o }); if (prev >= 0) { steps++; if (a >= prev - 1e-6) mono++; } prev = a; }
}
const vis = Object.entries(VISEMES).sort((a, b) => a[1]["mouth.open"] - b[1]["mouth.open"]).map(([, v]) => mouthArea(v));
let vm = 0; for (let i = 1; i < vis.length; i++) if (vis[i] >= vis[i - 1] - 1e-6) vm++;
console.log(JSON.stringify({ frames: frames.length, inside: +(100 * ok / frames.length).toFixed(1), nearEye: +(100 * nearOk / nearN).toFixed(1), mouthMono: +(100 * mono / steps).toFixed(1), visemeMono: +(100 * vm / (vis.length - 1)).toFixed(1) }));
if (process.argv.includes("-v")) console.log(bad.join("\n"));
