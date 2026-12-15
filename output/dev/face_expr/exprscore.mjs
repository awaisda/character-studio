// Expression score: renders each expression at yaw 0 and 35 and measures brow height/tilt, eye openness, mouth openness,
// corner lift against the intended direction (sign table below). Also blend smoothness, blink inside expressions, and with --grid
// the placement check (yaw x pitch x roll: features inside the face outline).
// Usage: node output/dev/face_expr/exprscore.mjs [--grid]
import { readFileSync } from "node:fs";
import { createCharacter } from "../../../engine/character.js";
import { defaultPose } from "../../../engine/pose.js";
import { skeleton } from "../../../systems/body.js";
import { EXPRESSION_NAMES, expressionParams } from "../../../systems/expressions.js";
import { exprAt } from "../../../engine/scene.js";

const spec = JSON.parse(readFileSync("characters/zara/spec.json")), pal = JSON.parse(readFileSync("characters/zara/palette.json"));
const c = createCharacter(spec, pal, { id: "z" });
const nums = (d) => d.match(/-?\d*\.?\d+(e-?\d+)?/g).map(Number);
const pairs = (d) => { const n = nums(d), o = []; for (let i = 0; i + 1 < n.length; i += 2) o.push([n[i], n[i + 1]]); return o; };
const avg = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1);

// measures in head units (screen y grows downward)
function measure(f) {
  const pose = { ...defaultPose(), ...f }, { items } = c.draw(pose), S = Math.hypot(...[0, 3, 6].map((i) => skeleton(pose).head.Hm[i]));
  const get = (id) => items.find((it) => it.id === "z." + id && it.kind === "path");
  const pts = (id) => { const it = get(id); return it ? pairs(it.d) : null; };
  const out = {};
  const eyes = ["R", "L"].map((s) => { const p = pts(`eye${s}.sclera`); return p ? Math.max(...p.map((q) => q[1])) - Math.min(...p.map((q) => q[1])) : 0; });
  out.eyeOpen = avg(eyes) / S;
  const eyeY = avg(["R", "L"].map((s) => { const p = pts(`eye${s}.lash`); return p ? avg(p.map((q) => q[1])) : 0; }));
  const brows = ["R", "L"].map((s) => {
    const p = pts(`brow${s}`); if (!p) return null;
    const xs = p.map((q) => q[0]), x0 = Math.min(...xs), x1 = Math.max(...xs), w = x1 - x0, innerRight = s === "R";
    const seg = (a, b) => avg(p.filter((q) => q[0] >= x0 + a * w && q[0] <= x0 + b * w).map((q) => q[1]));
    const inner = innerRight ? seg(0.7, 1) : seg(0, 0.3), outer = innerRight ? seg(0, 0.3) : seg(0.7, 1);
    return { y: avg(p.map((q) => q[1])), tilt: inner - outer }; // tilt > 0: inner end lower than outer (angry)
  }).filter(Boolean);
  out.browUp = -avg(brows.map((b) => b.y)) / S; // absolute: the head does not move between expressions
  out.browTilt = avg(brows.map((b) => b.tilt)) / S;
  const ml = pts("mouth.line"), mi = pts("mouth.interior"), mp = ml || mi || [];
  if (mp.length) {
    const ys = mp.map((q) => q[1]), xs = mp.map((q) => q[0]), x0 = Math.min(...xs), w = Math.max(...xs) - x0;
    const end = (a, b) => avg(mp.filter((q) => q[0] >= x0 + a * w && q[0] <= x0 + b * w).map((q) => q[1]));
    const mid = avg(mp.filter((q) => q[0] > x0 + 0.4 * w && q[0] < x0 + 0.6 * w).map((q) => q[1]));
    out.mouthOpen = mi ? (Math.max(...ys) - Math.min(...ys)) / S : 0;
    out.cornerLift = (mid - (end(0, 0.15) + end(0.85, 1)) / 2) / S; // corners above the middle -> positive
  } else { out.mouthOpen = 0; out.cornerLift = 0; }
  return out;
}

// expected sign of change vs neutral: +1 up/more, -1 down/less
const EXPECT = {
  happy: { cornerLift: 1, eyeOpen: -1, mouthOpen: 1, browUp: 1 }, laughing: { cornerLift: 1, eyeOpen: -1, mouthOpen: 1 },
  sad: { browTilt: -1, cornerLift: -1, eyeOpen: -1 }, crying: { browTilt: -1, cornerLift: -1, eyeOpen: -1 },
  angry: { browUp: -1, browTilt: 1, cornerLift: -1 }, furious: { browUp: -1, browTilt: 1, mouthOpen: 1 }, disgusted: { browTilt: 1, eyeOpen: -1 }, suspicious: { eyeOpen: -1 },
  surprised: { browUp: 1, eyeOpen: 1, mouthOpen: 1 }, fearful: { browUp: 1, browTilt: -1, eyeOpen: 1, mouthOpen: 1 },
  curious: { browUp: 1, eyeOpen: 1 }, worried: { browTilt: -1, cornerLift: -1 }, sleepy: { eyeOpen: -1, browUp: -1 },
  smug: { cornerLift: 1, eyeOpen: -1 }, determined: { browTilt: 1, eyeOpen: -1 }, excited: { browUp: 1, eyeOpen: 1, cornerLift: 1, mouthOpen: 1 },
  shy: { cornerLift: 1, eyeOpen: -1 }, embarrassed: { eyeOpen: -1, browTilt: -1 },
};
const TH = { browUp: 1.5, browTilt: 2.5, eyeOpen: 2.5, mouthOpen: 2, cornerLift: 0.5 };
const rows = []; let hit = 0, tot = 0;
for (const yaw of [0, 35]) {
  const n = measure({ "body.yaw": yaw });
  for (const e of EXPRESSION_NAMES) {
    const m = measure({ ...expressionParams(e), "body.yaw": yaw }), d = {};
    for (const k in TH) d[k] = m[k] - n[k];
    const ok = Object.entries(EXPECT[e] || {}).map(([k, s]) => { tot++; const g = s * d[k] > TH[k]; if (g) hit++; return `${k}${g ? "+" : "!"}`; });
    rows.push(`yaw${String(yaw).padStart(2)} ${e.padEnd(12)} brow ${d.browUp.toFixed(3)} tilt ${d.browTilt.toFixed(3)} eye ${d.eyeOpen.toFixed(3)} mouth ${d.mouthOpen.toFixed(3)} corner ${d.cornerLift.toFixed(3)}  ${ok.join(" ")}`);
  }
}
console.log(rows.join("\n"));
console.log(`INTENT ${hit}/${tot} = ${((100 * hit) / tot).toFixed(1)}%`);

// blend: max per-frame step of any param during 0.5 s transitions at 60 Hz
let jump = 0;
for (const [a, b] of [["neutral", "happy"], ["happy", "angry"], ["surprised", "sad"], ["laughing", "neutral"]]) {
  const ev = [{ at: 0, name: a, intensity: 1, dur: 0.001 }, { at: 1, name: b, intensity: 1, dur: 0.5 }];
  let prev = exprAt(ev, 1);
  for (let t = 1; t <= 1.5; t += 1 / 60) { const q = exprAt(ev, t); for (const k in q) jump = Math.max(jump, Math.abs(q[k] - prev[k])); prev = q; }
}
console.log(`BLEND max per-frame param step ${jump.toFixed(3)}`);
// blink inside each expression: eye height at blink 1 under 15% of the expression's own
let blinkOk = 0;
for (const e of EXPRESSION_NAMES) { const a = measure({ ...expressionParams(e) }).eyeOpen, b = measure({ ...expressionParams(e), "eye.blink": 1 }).eyeOpen; if (b <= 0.15 * a + 1e-6) blinkOk++; }
console.log(`BLINK closes ${blinkOk}/${EXPRESSION_NAMES.length} expressions`);

if (process.argv.includes("--grid")) {
  const inside = (pt, poly) => { let r = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) r = !r; } return r; };
  const segD = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
  let cells = 0, good = 0; const bad = [];
  for (let yaw = -90; yaw <= 90; yaw += 15) for (const pitch of [-20, 0, 25]) for (const roll of [-10, 0, 10]) {
    const pose = { ...defaultPose(), "body.yaw": yaw, "head.pitch": pitch, "head.roll": roll }, { items } = c.draw(pose), S = Math.hypot(...[0, 3, 6].map((i) => skeleton(pose).head.Hm[i]));
    const poly = pairs(items.find((it) => it.id === "z.face").d); let worst = 0, who = "";
    for (const it of items) {
      if (it.kind !== "path" || !/^z\.(eye[LR]\.|brow[LR]|mouth\.)/.test(it.id) || (it.opacity ?? 1) < 0.05 || it.clip) continue;
      for (const p of pairs(it.d)) if (!inside(p, poly)) { const d = Math.min(...poly.map((a, i) => segD(p, a, poly[(i + 1) % poly.length]))) / S; if (d > worst) { worst = d; who = it.id; } }
    }
    cells++; if (worst <= 0.5) good++; else bad.push(`${yaw}/${pitch}/${roll}:${worst.toFixed(1)}${who.slice(2)}`);
  }
  console.log(`GRID features inside face ${good}/${cells} = ${((100 * good) / cells).toFixed(1)}%`, [...new Set(bad.map((b) => b.split(":")[1].replace(/[0-9.]+/, "")))].map((w) => w + "x" + bad.filter((b) => b.endsWith(w)).length).join(" "));
}
