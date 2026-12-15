// Motion score: samples every gesture and action at 60 fps and reports smoothness and animation-principle numbers.
// Usage: node output/dev/motion/motionscore.mjs [out.json]   (run from the repo root)
// jerk = 3rd finite difference (deg/s^3 for joint angles, units/s^3 for the wrist screen path); lower is smoother.
// ease% = share of motion starts/stops (raw gesture/action output) whose first/last frame speed is < 20% of the move's peak.
// anticipation = opposite-direction travel of the main channel before the main move; overshoot = travel past the settle value.
// cm assume Zara is 160 cm tall (ground to head top).
import { writeFileSync, readFileSync } from "node:fs";
import { createCharacter } from "../../../engine/character.js";
import { createScene } from "../../../engine/scene.js";
import { skeleton, REST } from "../../../systems/body.js";
import { GESTURES, ACTIONS } from "../../../systems/gestures.js";
import { add, sub, mv, rotY, len, dot, norm } from "../../../engine/math.js";

const spec = JSON.parse(readFileSync("characters/zara/spec.json")), pal = JSON.parse(readFileSync("characters/zara/palette.json"));
const FPS = 60, dt = 1 / FPS, AT = 0.1, DUR = 2.6;
const deg = (a, b) => (Math.acos(Math.max(-1, Math.min(1, dot(norm(a), norm(b))))) * 180) / Math.PI;
const ANGLE_KEYS = ["body.yaw", "body.twist", "body.lean", "body.leanFwd", "head.yaw", "head.pitch", "head.roll", "hand.L.roll", "hand.R.roll", "hand.L.bend", "hand.R.bend", "foot.L.pitch", "foot.R.pitch"];

function scene(kind, name, params = {}, dur = DUR) {
  const c = createCharacter(spec, pal, { id: "z" }), s = createScene({ duration: dur + 0.4, fps: 24 }).addCharacter(c, { seed: 3 });
  // state-changing actions are held at their end pose (as a scene would use them); without hold the fade-out snaps root/yaw back
  if (kind === "gesture") s.gesture("z", name, { at: AT, duration: dur, ...params }); else s.action("z", name, { at: AT, duration: dur, hold: name !== "jump", ...params });
  return s;
}
// world-space frame: joints rotated by body yaw and moved by root.x
function frame(p) {
  const sk = skeleton(p), M = rotY(p["body.yaw"]), W = (q) => { const r = mv(M, q); return [r[0] + p["root.x"], r[1] + p["root.y"], r[2]]; };
  const ang = ANGLE_KEYS.map((k) => p[k]);
  for (const s of ["L", "R"]) {
    const up = sub(sk[`elbow${s}`], sk[`shoulder${s}`]), fo = sub(sk[`wrist${s}`], sk[`elbow${s}`]);
    ang.push(deg(up, fo), deg(up, [0, 1, 0]), (Math.atan2(up[2], up[1]) * 180) / Math.PI);
    ang.push(deg(sub(sk[`knee${s}`], sk[`hip${s}`]), sub(sk[`ankle${s}`], sk[`knee${s}`])));
  }
  // heel and toe sole points, same construction as the loafer in systems/clothing.js
  const foot = {};
  for (const s of ["L", "R"]) {
    const pt = (p[`foot.${s}.pitch`] * Math.PI) / 180, c = Math.cos(pt), sn = Math.sin(pt), m = s === "L" ? 1 : -1;
    const fp = (zz) => W(add(sk[`ankle${s}`], mv(rotY(m * 6), [0, 12 * c - zz * sn, 12 * sn + zz * c])));
    foot[s] = { heel: fp(-12), toe: fp(28) };
  }
  return { ang, wrist: { L: W(sk.wristL), R: W(sk.wristR) }, pelvis: W(sk.pelvis), foot, p };
}
const sample = (s, t0, t1) => { const out = []; for (let t = t0; t <= t1 + 1e-9; t += dt) out.push(frame(s.poseAt("z", t))); return out; };
function jerk(series) {
  // series: array of number[]; returns [mean |j|, peak |j|] over all channels
  let sum = 0, n = 0, peak = 0;
  for (let i = 1; i + 2 < series.length; i++) for (let c = 0; c < series[i].length; c++) {
    const j = Math.abs(series[i + 2][c] - 3 * series[i + 1][c] + 3 * series[i][c] - series[i - 1][c]) / dt ** 3;
    sum += j; n++; peak = Math.max(peak, j);
  }
  return [sum / n, peak];
}
function wristJerk(F) {
  let sum = 0, n = 0, peak = 0;
  for (const s of ["L", "R"]) for (let i = 1; i + 2 < F.length; i++) {
    const j = Math.hypot(...[0, 1].map((c) => F[i + 2].wrist[s][c] - 3 * F[i + 1].wrist[s][c] + 3 * F[i].wrist[s][c] - F[i - 1].wrist[s][c])) / dt ** 3;
    sum += j; n++; peak = Math.max(peak, j);
  }
  return [sum / n, peak];
}
// ease%: from the raw function output (keys), not through the scene fade
function easePct(fn, params, dur) {
  const ch = {};
  for (let t = 0; t <= dur + 1e-9; t += dt) { const o = fn({ u: t / dur, t, ...params }); for (const k in o) if (typeof o[k] === "number") (ch[k] ||= []).push(o[k]); }
  let ok = 0, all = 0;
  for (const k in ch) {
    const v = ch[k].slice(1).map((x, i) => (x - ch[k][i]) / dt), vmax = Math.max(...v.map(Math.abs));
    if (vmax < 1e-6) continue;
    // a hold = at least 3 still frames; a smooth direction reversal (one frame near zero) is not a hold
    const slow = v.map((x) => Math.abs(x) <= 0.01 * vmax), run = (i) => { let a = i, b = i; while (a > 0 && slow[a - 1]) a--; while (b + 1 < v.length && slow[b + 1]) b++; return b - a + 1; };
    const moving = v.map((x, i) => !slow[i] || run(i) < 3);
    for (let i = 0; i < v.length; i++) {
      if (!moving[i] || (i > 0 && moving[i - 1])) continue;
      let e = i; while (e + 1 < v.length && moving[e + 1]) e++;
      const pk = Math.max(...v.slice(i, e + 1).map(Math.abs));
      if (pk < 0.05 * vmax) { i = e; continue; } // ignore noise-level drifts
      if (i > 0) { all++; if (Math.abs(v[i]) < 0.2 * pk) ok++; }
      if (e < v.length - 1) { all++; if (Math.abs(v[e]) < 0.2 * pk) ok++; }
      i = e;
    }
  }
  return all ? (100 * ok) / all : 100;
}
// anticipation / overshoot of a 1D main channel d(t), oriented so the main move is positive
function antiOver(d, iStart, iHoldEnd) {
  const seg = d.slice(iStart, iHoldEnd), d0 = seg[0];
  const iPk = seg.reduce((b, x, i) => (Math.abs(x - d0) > Math.abs(seg[b] - d0) ? i : b), 0), sgn = Math.sign(seg[iPk] - d0) || 1;
  const rel = seg.map((x) => (x - d0) * sgn), range = Math.max(...rel);
  const i10 = rel.findIndex((x) => x > 0.1 * range), settle = rel.at(-1);
  const anti = -Math.min(0, ...rel.slice(0, Math.max(1, i10)));
  const over = Math.max(...rel) - settle;
  return { anticipation: +((100 * anti) / range).toFixed(1), overshoot: +((100 * over) / range).toFixed(1) };
}

const restSk = skeleton(Object.fromEntries(Object.entries((await import("../../../engine/pose.js")).defaultPose())));
const CM = 160 / -(restSk.head.center[1] - 47 * REST.headScale);
const report = {};
const items = [...Object.keys(GESTURES).map((g) => ["gesture", g]), ...["walk", "jump", "sit", "stand", "turn"].map((a) => ["action", a])];
for (const [kind, name] of items) {
  const params = name === "walk" ? { from: 0, to: 450 } : name === "turn" ? { from: 0, to: 150 } : {};
  const dur = name === "walk" ? 4 : DUR;
  const F = sample(scene(kind, name, params, dur), 0, dur + 0.4);
  const [jm, jp] = jerk(F.map((f) => f.ang)), [wm, wp] = wristJerk(F);
  const r = { jointJerkMean: Math.round(jm), jointJerkPeak: Math.round(jp), wristJerkMean: Math.round(wm), wristJerkPeak: Math.round(wp), easePct: +easePct((kind === "gesture" ? GESTURES : ACTIONS)[name], params, dur).toFixed(0) };
  const i0 = Math.round(AT / dt), iH = Math.round((AT + 0.6 * dur) / dt);
  if (kind === "gesture") {
    const s = ["L", "R"].reduce((b, s) => (len(sub(F[iH].wrist[s], F[i0].wrist[s])) > len(sub(F[iH].wrist[b], F[i0].wrist[b])) ? s : b), "L");
    const dir = norm([...sub(F[iH].wrist[s], F[i0].wrist[s]).slice(0, 2), 0]);
    Object.assign(r, antiOver(F.map((f) => dot(sub(f.wrist[s], F[i0].wrist[s]), dir)), i0, iH));
  } else if (name === "jump" || name === "sit" || name === "stand") {
    // end before the scene fade-out (0.2 s) so the fade is not read as overshoot
    const iE = name === "jump" ? Math.round((AT + 0.5 * dur) / dt) : Math.round((AT + dur - 0.25) / dt);
    Object.assign(r, antiOver(F.map((f) => (name === "sit" ? f.pelvis[1] : -f.pelvis[1])), name === "stand" ? i0 + 15 : i0, iE)); // stand alone fades in from standing: start after the 0.2 s fade
  } else if (name === "turn") {
    Object.assign(r, antiOver(F.map((f) => f.p["body.yaw"]), i0, Math.round((AT + dur - 0.25) / dt)));
    // world facing of each link; eyes add gaze (assumed 30 deg per gaze unit)
    const chans = { eyes: (p) => p["body.yaw"] + p["body.twist"] + p["head.yaw"] + 30 * p["gaze.x"], head: (p) => p["body.yaw"] + p["body.twist"] + p["head.yaw"], shoulders: (p) => p["body.yaw"] + p["body.twist"], hips: (p) => p["body.yaw"] };
    r.onset = {};
    for (const k in chans) { const i = F.findIndex((f) => chans[k](f.p) > 15); r.onset[k] = +(i * dt).toFixed(3); }
  }
  if (name === "walk") {
    // foot sliding: horizontal travel of the contact point (lowest of heel/toe) while it is on the ground
    let slide = 0, stances = 0;
    for (const s of ["L", "R"]) {
      let inC = false;
      for (let i = 1; i < F.length; i++) {
        const pick = (f) => (f.foot[s].heel[1] >= f.foot[s].toe[1] ? "heel" : "toe");
        const a = F[i - 1].foot[s], b = F[i].foot[s], ka = pick(F[i - 1]), kb = pick(F[i]);
        const ground = Math.max(b.heel[1], b.toe[1]) > -1.5 && Math.max(a.heel[1], a.toe[1]) > -1.5;
        if (ground && !inC) stances++;
        inC = ground;
        if (ground && ka === kb) slide += Math.abs(b[kb][0] - a[ka][0]);
      }
    }
    const mid = F.slice(Math.round((AT + 0.3 * dur) / dt), Math.round((AT + 0.7 * dur) / dt));
    const py = mid.map((f) => f.pelvis[1]), tw = mid.map((f) => f.p["body.twist"]);
    Object.assign(r, { footSlideCmTotal: +(slide * CM).toFixed(1), footSlideCmPerStance: +((slide * CM) / stances).toFixed(2), stances, hipBobCm: +((Math.max(...py) - Math.min(...py)) * CM).toFixed(2), shoulderCounterRotDeg: +(Math.max(...tw) - Math.min(...tw)).toFixed(1) });
  }
  report[name] = r;
}
// idle: weight shift range and contrapposto (lean opposite to the hip shift)
{
  const s = scene("gesture", "wave", {}, 0.01), P = [];
  for (let t = 1; t < 20; t += dt) P.push(s.poseAt("z", t));
  const hs = P.map((p) => p["body.hipShift"]), ln = P.map((p) => p["body.lean"]), m = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const mh = m(hs), ml = m(ln), cov = m(hs.map((h, i) => (h - mh) * (ln[i] - ml))), corr = cov / Math.sqrt(m(hs.map((h) => (h - mh) ** 2)) * m(ln.map((l) => (l - ml) ** 2)));
  const F = P.map((p) => frame(p)), [jm, jp] = jerk(F.map((f) => f.ang));
  report.idle = { hipShiftRange: +(Math.max(...hs) - Math.min(...hs)).toFixed(1), hipLeanCorr: +corr.toFixed(2), jointJerkMean: Math.round(jm), jointJerkPeak: Math.round(jp) };
}
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(report, null, 1));
console.table(Object.fromEntries(Object.entries(report).map(([k, v]) => [k, { ...v, onset: v.onset ? Object.values(v.onset).join("/") : undefined }])));
