// Hair motion score over the turn / jump / walk actions (rendered as in output/dev/motiontest.mjs).
// Per action, over the curtain + side lock tips: lag (24 fps frames, cross-correlation of tip velocity vs the rigid
// head-driven tip velocity), overshoot % (swing past the settled state after the peak, vs the peak), settle time (s after the head
// stops until the tip offset stays inside 10% of its peak, min 1 unit; turn and walk hold their end pose), peak tip offset, and % of frames with any hair point inside a body sphere
// (deeper than its rest pose). Usage: node output/dev/hair/motionscore.mjs   (STATIC=1: offsets zero = old static hair)
import { readFileSync } from "node:fs";
import { createCharacter } from "../../../engine/character.js";
import { createScene } from "../../../engine/scene.js";
import { mv, rotY } from "../../../engine/math.js";
import { hairColliders } from "../../../systems/hair.js";

const spec = JSON.parse(readFileSync("characters/zara/spec.json")), pal = JSON.parse(readFileSync("characters/zara/palette.json"));
const STATIC = !!process.env.STATIC, HZ = 60, DUR = 4;
const TIPS = ["curtainN", "curtainC", "curtainP", "side0", "side1", "side2", "side3"];
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(...a);

const result = {};
for (const name of ["turn", "jump", "walk"]) {
  const c = createCharacter(spec, pal, { id: "z" });
  const s = createScene({ duration: DUR, fps: 24 }).addCharacter(c, { seed: 3, base: { "body.yaw": 0 } });
  const opts = { at: 0.1, duration: 2.6 };
  s.action("z", name, name === "walk" ? { ...opts, from: -60, to: 60, hold: true } : name === "turn" ? { ...opts, from: 0, to: 150, hold: true } : opts).bake();
  const n = DUR * HZ, frames = [];
  for (let f = 0; f <= n; f++) {
    const t = f / HZ, p = s.poseAt("z", t), an = c.anchors(p), ph = s.physAt("z", t), M = rotY(p["body.yaw"]);
    const W = (v) => { const q = mv(M, v); return [q[0] + p["root.x"], q[1] + p["root.y"], q[2]]; };
    const rest = {}, pos = {};
    for (const k in an) if (k !== "hem") { const o = STATIC ? [0, 0, 0] : ph.hair(k); rest[k] = W(an[k]); pos[k] = W(an[k].map((v, i) => v + o[i])); }
    // penetration: a hair point deeper into a body sphere than its rest point is
    const col = hairColliders(c.setup(p).skel).map(([q, r]) => [W(q), r]);
    const pen = Object.keys(pos).some((k) => col.some(([q, r]) => len(sub(pos[k], q)) < Math.min(r, len(sub(rest[k], q))) - 0.5));
    frames.push({ rest, pos, pen });
  }
  const vel = (key, k) => frames.slice(1).map((fr, i) => sub(fr[key][k], frames[i][key][k]));
  const per = TIPS.map((ch) => {
    const k = `${ch}.${Object.keys(frames[0].rest).filter((q) => q.startsWith(ch + ".")).length - 1}`;
    const vr = vel("rest", k), vp = vel("pos", k), sp = vr.map(len), vmax = Math.max(...sp);
    const stop = sp.findLastIndex((v) => v > 0.05 * vmax) + 1;
    let best = 0, bl = 0;
    for (let L = 0; L <= 0.6 * HZ; L++) { let sum = 0; for (let i = 0; i + L < vp.length; i++) sum += dot(vr[i], vp[i + L]); if (sum > best) { best = sum; bl = L; } }
    // offsets measured from the settled end state (gravity hang under a tilted head is a held offset, not motion)
    const end = sub(frames.at(-1).pos[k], frames.at(-1).rest[k]), off = frames.map((fr) => sub(sub(fr.pos[k], fr.rest[k]), end)), mag = off.map(len);
    const ip = mag.slice(0, stop + 1).reduce((b, m, i) => (m > mag[b] ? i : b), 0), pk = off[ip], pm = mag[ip] || 1e-9;
    const over = pm < 0.5 ? 0 : Math.max(0, ...off.slice(ip).map((o) => -dot(o, pk) / pm)) / pm * 100;
    const settle = Math.max(0, (mag.findLastIndex((m) => m > Math.max(1, 0.1 * pm)) - stop) / HZ);
    return { lag: (bl * 24) / HZ, over, settle, peak: Math.max(...mag) };
  });
  const mean = (f) => +(per.reduce((a, q) => a + f(q), 0) / per.length).toFixed(2);
  result[name] = { tipLagFrames24: mean((q) => q.lag), overshootPct: mean((q) => q.over), settleS: +Math.max(...per.map((q) => q.settle)).toFixed(2), peakTipOffset: mean((q) => q.peak), penetratingFramesPct: +((frames.filter((f) => f.pen).length / frames.length) * 100).toFixed(1) };
}
console.log(JSON.stringify({ mode: STATIC ? "static" : "physics", ...result }));
