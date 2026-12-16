// Human movement for figures (spec.figure): standing, breathing, looking at people, gestures with their whole travel, nods,
// steps, walks and turns on planted feet, and an age manner. Everything is a pure function of t, so frames can be drawn in any order.
// Data events (docs/character-data.md, "Movement"): move, watch, act, nod, hop.
import { clamp, lerp, rng, noise1, DEG } from "../engine/math.js";
import { REST } from "./body.js";

const side = (s) => (s === "L" ? 1 : -1);
const q5 = (x) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); }; // zero speed and acceleration at both ends
const bump = (x) => (x <= 0 || x >= 1 ? 0 : 64 * x ** 3 * (1 - x) ** 3);
/** Ground depth shows as screen height: one unit toward the viewer is this much lower on the picture. */
export const DEPTH = 0.3;

// pace: speed of arms, head and turns; cadence: steps per second; stride and lift relative to the leg; sway: weight shift in units
const MANNERS = {
  child: { pace: 1.3, breath: 2.7, sway: 7, swayRate: 1, fidget: 9, cadence: 2.9, stride: 0.44, lift: 0.1, swing: 34, lean: -2, wait: 0.12, overshoot: 0.2, nod: 1.25 },
  adult: { pace: 1, breath: 3.6, sway: 9, swayRate: 0.62, fidget: 3, cadence: 1.9, stride: 0.46, lift: 0.055, swing: 26, lean: -2, wait: 0.22, overshoot: 0.1, nod: 1 },
  elder: { pace: 0.72, breath: 4.2, sway: 6, swayRate: 0.45, fidget: 2, cadence: 1.6, stride: 0.3, lift: 0.03, swing: 12, lean: -3, wait: 0.4, overshoot: 0.03, nod: 0.8 },
};
export const mannerOf = (spec) => MANNERS[spec.age < 13 ? "child" : spec.age >= 60 ? "elder" : "adult"];

/** Movement state of one character. size = its world units per body unit, leg = thigh + shin, headY = head height above its ground point. */
export function createHuman(spec, { base, seed, size, leg, hipW, headY }) {
  return { m: mannerOf(spec), seed, size, leg, hipW, headY, start: { x: base["root.x"] || 0, y: base["root.y"] || 0, yaw: base["body.yaw"] || 0 }, moves: [], watch: [], acts: [], nods: [], hops: [], path: null };
}

// ---------------------------------------------------------------- walking and turning
const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 3;
/** Plans body travel and footfalls. The stance foot stays on its ground point; a foot moves only in a step. */
function plan(h) {
  const legs = [], steps = { L: [], R: [] };
  let { x, y, yaw } = h.start, free = -1;
  for (const mv of h.moves.slice().sort((a, b) => a.at - b.at)) {
    const at = Math.max(mv.at, free), to = { x: mv.x ?? x, y: mv.y ?? y, yaw: mv.yaw ?? yaw }, dx = to.x - x, dz = (to.y - y) / DEPTH, d = Math.hypot(dx, dz);
    const m = h.m, go = d > 12, way = go ? clamp((Math.atan2(dx, dz) / DEG), -72, 72) : to.yaw, rate = 210 * m.pace;
    const turn = clamp(Math.abs(way - yaw) / rate, 0.3, 0.8), v = m.stride * h.leg * h.size * m.cadence * (mv.speed ?? 1), ramp = Math.min(0.42 / m.pace, d / v || 1);
    const t0 = at + (go ? 0.3 * turn : 0), vv = go ? Math.min(v, d / ramp) : 0, T = go ? d / vv + ramp : turn, end = go ? t0 + T : at + turn;
    legs.push({ at, from: { x, y, yaw }, to, way, go, turn, t0, T, ramp, v: vv, d, end, back: go ? clamp(Math.abs(to.yaw - way) / rate, 0.3, 0.7) : 0 });
    x = to.x; y = to.y; yaw = to.yaw; free = end;
  }
  const body = (t) => {
    let s = h.start, act = 0;
    for (const g of legs) {
      if (t < g.at) break;
      if (!g.go) { const u = q5((t - g.at) / g.turn); s = { ...g.to, yaw: lerp(g.from.yaw, g.to.yaw, u) }; act = 0; continue; }
      // speed ramps up, holds and ramps down; its integral is the distance
      const tau = clamp(t - g.t0, 0, g.T), I = (u) => u ** 3 - u ** 4 / 2, r = g.ramp, done = tau <= r ? r * I(tau / r) : tau <= g.T - r ? r / 2 + tau - r : g.T - r - r * I((g.T - tau) / r);
      const u = (g.v * done) / g.d, sp = clamp(Math.min(tau, g.T - tau) / r);
      const a = lerp(g.from.yaw, g.way, q5((t - g.at) / g.turn)), yaw2 = lerp(a, g.to.yaw, q5((t - (g.end - 0.55 * g.back)) / g.back));
      s = { x: lerp(g.from.x, g.to.x, u), y: lerp(g.from.y, g.to.y, u), yaw: yaw2 }; act = sp * sp * (3 - 2 * sp);
    }
    return { ...s, act };
  };
  const home = (s, k) => { const c = Math.cos(s.yaw * DEG), n = Math.sin(s.yaw * DEG), fx = side(k) * (h.hipW + 2.5), fz = REST_Z + (k === "L" ? 3 : -3); return [s.x + (fx * c + fz * n) * h.size, s.y / DEPTH + (-fx * n + fz * c) * h.size]; };
  const at0 = { L: home(h.start, "L"), R: home(h.start, "R") }, cur = { ...at0 };
  let last = -1;
  for (const g of legs) {
    const period = g.go ? 1 / h.m.cadence : Math.min(0.5, g.turn * 0.62), fin = { L: home({ ...g.to }, "L"), R: home({ ...g.to }, "R") };
    let t = Math.max(g.at + 0.04, last), k = g.go ? (g.way > 0 ? "L" : "R") : g.to.yaw > g.from.yaw ? "R" : "L";
    for (let i = 0; i < 80 && !(near(cur.L, fin.L) && near(cur.R, fin.R)); i++) {
      const sw = 0.8 * period, land = t + sw, s = body(land + 0.6 * period), over = land + 0.6 * period >= g.end;
      const to = over ? fin[k] : home(s, k);
      if (!near(cur[k], to)) { steps[k].push({ t0: t, t1: land, from: cur[k], to }); cur[k] = to; last = land; t += period; }
      k = k === "L" ? "R" : "L";
    }
  }
  const foot = (t, k) => {
    let p = at0[k], lift = 0, sw = 0;
    for (const s of steps[k]) { if (t < s.t0) break; const u = clamp((t - s.t0) / (s.t1 - s.t0)), e = lerp(u, q5(u), 0.75); p = [lerp(s.from[0], s.to[0], e), lerp(s.from[1], s.to[1], e)]; sw = bump(u); lift = sw * clamp(Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]) / (0.5 * h.leg * h.size), 0.35, 1.2); }
    return { p, lift, sw };
  };
  return { body, foot, legs, steps };
}
const REST_Z = -12;
const pathOf = (h) => (h.path ||= plan(h));
export const bodyAt = (h, t) => pathOf(h).body(t);
export const stepsOf = (h) => pathOf(h).steps;
export const travelsOf = (h) => pathOf(h).legs;

const local = (h, b, p) => { const dx = (p[0] - b.x) / h.size, dz = (p[1] - b.y / DEPTH) / h.size, c = Math.cos(b.yaw * DEG), n = Math.sin(b.yaw * DEG); return [dx * c - dz * n, dx * n + dz * c, dz]; };
/** How far the left foot is ahead of the right one, in strides: the arms, the shoulders and the hips follow it. */
const gait = (h, t) => { const p = pathOf(h), b = p.body(t), z = ["L", "R"].map((k) => local(h, b, p.foot(t, k).p)[1]); return clamp((z[0] - z[1] - 6) / (h.m.stride * h.leg), -1.2, 1.2); };

// the sole: heel 12 behind, toe 28 in front of the ankle; a foot far behind rolls over the toe, one far ahead lands on the heel
const SOLE = 12, roll = (pitch) => { const c = Math.cos(pitch * DEG), n = Math.sin(pitch * DEG); return pitch < 0 ? { z: 28 - SOLE * n - 28 * c, y: SOLE * c - 28 * n } : { z: -12 - SOLE * n + 12 * c, y: SOLE * c + 12 * n }; };
/** Puts both feet on their ground points in the finished pose and sets the pelvis as high as the legs allow. */
export function plantFeet(pose, h, t) {
  const p = pathOf(h), b = p.body(t), L = h.leg, E = L - 0.8, H0 = L + 10, low = [];
  for (const k of ["L", "R"]) {
    const f = p.foot(t, k), [fx, fz, depth] = local(h, b, f.p), pitch = clamp(-34 * q5((-fz - 0.06 * L) / (0.22 * L)) + 16 * q5((fz - 0.1 * L) / (0.2 * L)) * (0.3 + 0.7 * b.act) - 10 * f.sw * b.act, -45, 30), o = roll(pitch);
    const x = fx - pose["body.hipShift"] - side(k) * h.hipW, z = fz - REST_Z + o.z, y = o.y + f.lift * h.m.lift * L * 1.6 - depth * DEPTH;
    Object.assign(pose, { [`leg.${k}.x`]: x, [`leg.${k}.y`]: y, [`leg.${k}.z`]: z, [`foot.${k}.pitch`]: pitch });
    low.push(H0 - y - Math.sqrt(Math.max(0, E * E - x * x - z * z)));
  }
  // the pelvis rides on the straighter leg: a soft maximum, so the change from leg to leg has no corner
  const w = 3, mx = Math.max(...low, 0);
  pose["body.crouch"] += mx + w * Math.log([...low, 0].reduce((s, v) => s + Math.exp((v - mx) / w), 0));
  pose["root.x"] = b.x; pose["root.y"] = b.y; pose["body.yaw"] = b.yaw;
}

// ---------------------------------------------------------------- standing
function standing(h, t) {
  const { m, seed } = h, cyc = t / m.breath + (seed % 10) / 10, br = Math.sin(2 * Math.PI * (cyc + 0.06 * Math.sin(2 * Math.PI * cyc))), act = bodyAt(h, t).act, still = 1 - 0.8 * act;
  const wt = (d) => Math.tanh(2 * Math.sin((t - d) * m.swayRate + seed)), n = (i, f) => noise1(seed * 7 + i, t * f);
  const hip = (m.sway * wt(0) + 2.5 * n(1, 0.5)) * still, g = gait(h, t - 0.06), g0 = gait(h, t - 0.03);
  const out = {
    "body.breath": br, "body.hipShift": hip, "body.lean": -2.6 * wt(0.3) * still + 0.8 * n(2, 0.4), "body.leanFwd": m.lean * 0.5 * (1 + act) - 0.7 * br + 1 * n(3, 0.35),
    "body.twist": 3 * wt(0.2) * still + 1.5 * n(4, 0.3) + 7 * g0 * act, "body.crouch": 1.6 * Math.abs(wt(0)) * still,
    "head.roll": 1.8 * wt(0.55) * still + 1.6 * n(5, 0.4), "head.pitch": 0.6 * br + 1.2 * n(6, 0.45), "head.yaw": -5 * g0 * act,
  };
  for (const s of ["L", "R"]) {
    const k = side(s), f = -k * g * act, i = k > 0 ? 10 : 20;
    // loose arms: a soft elbow, a slow drift, and the swing against the legs while walking
    Object.assign(out, {
      [`shoulder.${s}`]: 1.5 * br - 1.2 * k * wt(0.35) * still, [`arm.${s}.x`]: k * (-1 + 1.2 * br) + 1.5 * n(i, 0.4), [`arm.${s}.y`]: -6 - 12 * Math.max(0, f) - 1.5 * Math.abs(n(i + 1, 0.4)),
      [`arm.${s}.z`]: 9 + m.fidget * n(i + 2, 0.55) * still + m.swing * f, [`arm.${s}.elbowOut`]: 0.1, [`hand.${s}.bend`]: 5 * n(i + 3, 0.5) + 6 * f, [`hand.${s}.side`]: 4 * n(i + 4, 0.4),
    });
  }
  return out;
}

// ---------------------------------------------------------------- looking
/** World point a target is looked at: { x, y } as it is, a character = its head where it is at t. */
export const pointOf = (T, t) => { if (!T.start) return T; const b = bodyAt(T, t); return { x: b.x, y: b.y + T.headY }; };
function looking(h, t) {
  if (!h.watch.length) return {};
  const b = bodyAt(h, t), me = { x: b.x, y: b.y + h.headY };
  // people on a stage look past each other a little toward the viewer, so both faces stay readable
  const want = (w) => { if (!w.target) return { yaw: w.yaw ?? b.yaw * 0.4, pitch: w.pitch ?? 0 }; const q = pointOf(w.target, t), dx = q.x - me.x, dy = q.y - me.y; return { yaw: clamp(Math.sign(dx) * (24 + Math.abs(dx) / 11), -64, 64), pitch: clamp((Math.atan2(dy, Math.abs(dx) + 130) / DEG) * 0.6, -20, 13) }; };
  let eye = { yaw: b.yaw * 0.4, pitch: 0 }, head = eye, chest = eye;
  const to = (a, c, u) => ({ yaw: lerp(a.yaw, c.yaw, u), pitch: lerp(a.pitch, c.pitch, u) });
  for (const w of h.watch) {
    if (t < w.at) break;
    const c = want(w), k = 1 / h.m.pace;
    eye = to(eye, c, q5((t - w.at) / 0.13)); head = to(head, c, q5((t - w.at - 0.07) / (0.42 * k))); chest = to(chest, c, q5((t - w.at - 0.16) / (0.7 * k)));
  }
  const turn = clamp((chest.yaw - b.yaw) * 0.3, -16, 16), hy = clamp(head.yaw - b.yaw - turn, -52, 52);
  return { "body.twist": turn, "head.yaw": hy, "head.pitch": head.pitch, "gaze.x": clamp((eye.yaw - head.yaw) / 28 + Math.sign(eye.yaw - b.yaw) * 0.22 * clamp(Math.abs(eye.yaw - b.yaw) / 25), -0.75, 0.75), "gaze.y": clamp((eye.pitch - head.pitch) / 25 + eye.pitch / 60, -0.7, 0.6) };
}

// ---------------------------------------------------------------- gestures
// A gesture is a chain of hand targets: the first is reached in the preparation, the next ones on the stressed syllables
// (beats), the last is the rest. Units: x away from the body's middle, y down from the shoulder, z forward; arm = 198 long.
const HANG = { x: 21, y: 188, z: 17, elbowOut: 0.45, roll: -65, bend: 0, pose: "relaxed" };
const K = (x, y, z, roll, bend, pose, elbowOut = 0.3) => ({ x, y, z, roll, bend, pose, elbowOut });
/** arms: "one" = the given side, "both" = the second arm follows a moment later and a little lower; body = what the trunk does with it. */
export const ACTS = {
  explain: { arms: "one", keys: [K(34, 84, 92, 42, -12, "expressive"), K(62, 100, 84, 70, -4, "expressive"), K(44, 70, 92, 30, -16, "open")], lean: -2 },
  ask: { arms: "both", keys: [K(58, 104, 72, 78, -10, "open"), K(72, 92, 66, 86, -2, "expressive")], shoulder: 8, roll: 6, lean: 1 },
  invite: { arms: "both", keys: [K(40, 92, 88, 40, -8, "expressive"), K(88, 84, 68, 76, 0, "open"), K(56, 74, 86, 52, -10, "expressive")], lean: -3 },
  scold: { arms: "one", keys: [K(72, -48, 36, 60, -4, "point", 0.4), K(82, -34, 46, 50, 8, "point", 0.4)], lean: -2, wag: 13 },
  scratch: { arms: "one", keys: [K(-6, -112, 26, 60, 26, "relaxed", 0.9), K(62, 96, 78, 74, -6, "expressive")], rub: 5, roll: -5, lean: 1 },
  show: { arms: "one", keys: [K(0, 0, 0, -20, 0, "point", 0.2), K(0, 0, 0, -20, -6, "point", 0.2)], lean: -4, shoulder: 4 }, // aimed at a target
  cheer: { arms: "both", keys: [K(34, 62, 72, 20, 0, "fist", 0.6), K(62, -132, 34, 20, 0, "fist", 0.6), K(74, -92, 44, 20, 6, "fist", 0.6)], shoulder: 5, lean: 2 },
  clap: { arms: "both", keys: [K(26, 40, 112, 10, -6, "wave"), K(-9, 36, 112, 0, -6, "wave")], lean: -2 },
  wave: { arms: "one", keys: [K(88, -66, 44, 95, -4, "wave", 0.5)], wag: 16, shoulder: 3 },
  heart: { arms: "one", keys: [K(-14, 46, 62, -30, 6, "faceTouch", 0.5), K(50, 92, 84, 66, -4, "expressive")], lean: -2 },
  hip: { arms: "one", keys: [K(10, 128, -4, -95, 25, "handOnHip", 1)], lean: 0 },
};
export const ACT_NAMES = Object.keys(ACTS);

/** Hand targets with their times: preparation, one per beat, release. A longer way takes a longer time. */
function strokes(a, h) {
  const A = ACTS[a.name], p = h.m.pace, far = (q, r) => (a.name === "show" ? (q === HANG ? 260 : 40) : Math.hypot(q.x - r.x, q.y - r.y, q.z - r.z)) / (560 * p), prep = Math.max(clamp(0.5 / p, 0.36, 0.62), far(HANG, A.keys[0])), rest = clamp(0.62 / p, 0.45, 0.85), off = a.at + a.duration - rest, out = [{ k: A.keys[0], t0: a.at, d: prep }];
  let i = 1, free = a.at + prep * 0.9, last = A.keys[0];
  for (const b of a.beats ?? Array.from({ length: 12 }, (_, j) => a.at + prep + 0.5 + j * 0.75)) {
    const k = A.keys[i % A.keys.length], d = Math.max(clamp(0.38 / p, 0.28, 0.5), far(last, k)), t0 = b - d * 0.75;
    if (t0 < free || t0 + d > off) continue;
    out.push({ k, t0, d }); i++; last = k; free = t0 + d * 1.05;
  }
  return { list: [...out, { k: HANG, t0: off, d: rest, release: true }], prep, off };
}
function gesture(a, h, t, out) {
  const A = ACTS[a.name], { m } = h, b = bodyAt(h, t);
  if (t < a.at || t > a.at + a.duration + 0.15) return;
  const { list, prep, off } = (a.plan ||= strokes(a, h)), lead = a.s ?? "R", hands = A.arms === "both" ? [lead, lead === "L" ? "R" : "L"] : [lead];
  let sum = 0;
  hands.forEach((s, n) => {
    const k = side(s), late = n * 0.07, v = { ...HANG }, T = t - late; let arcX = 0, arcZ = 0, from = null, to = HANG.pose, mix = 1;
    list.forEach((st, i) => {
      if (T < st.t0) return;
      let q = st.k;
      if (a.name === "show" && !st.release) {
        // along the line from the shoulder to the target, short of a straight arm; the second stroke pushes a little further
        const c = pointOf(a.target, t), dx = c.x - b.x, dy = c.y - (b.y + h.headY + 60), l = Math.hypot(dx, dy, 60), r = i % 2 ? 182 : 168, cs = Math.cos(b.yaw * DEG), sn = Math.sin(b.yaw * DEG), X = (dx / l) * r, Z = (70 / l) * r + 25;
        q = { ...q, x: k * (X * cs - Z * sn), y: (dy / l) * r + 18, z: X * sn + Z * cs };
      }
      const u = (T - st.t0) / st.d, o = st.release ? 0 : m.overshoot;
      // overlap: the hand leaves the body first (z), the sideways part and the wrist come after
      const e = (lag, ov = 0) => { const x = (u - lag) / (1 - lag); return q5(x) + ov * bump(clamp((x - 0.6) / 0.8)) * 0.5; };
      const ch = { z: e(st.release ? 0.12 : 0, o), y: e(st.release ? 0 : 0.08, o), x: e(0.14, o), elbowOut: e(0.05), roll: e(0.2), bend: e(0.28, o) };
      // the hand swings out and forward round the body, never in a straight line through it
      const far = Math.abs(q.y - v.y), up = Math.sin(Math.PI * q5((u - 0.04) / 0.96)); arcX += 0.14 * far * up; arcZ += 0.2 * far * up;
      for (const c in ch) v[c] = lerp(v[c], n && c === "y" && !st.release ? q[c] + 8 : q[c], ch[c]);
      if (i === 0) v.y += 2.5 * bump(clamp(u / 0.3)); // the arm sinks a little before it lifts
      if (q.pose !== to) { from = to; to = q.pose; mix = 0; }
      if (to === q.pose) mix = Math.max(mix, e(0.15));
    });
    v.x += arcX; v.z += arcZ;
    const up = clamp((HANG.y - v.y) / 120), live = q5((T - a.at - prep * 0.8) / 0.3) * (1 - q5((T - off + 0.1) / 0.35)), nz = (i, f) => noise1(h.seed * 13 + i + n * 5, t * f);
    // a held hand never freezes: it drifts with the breath and the voice
    v.x += live * 3.5 * nz(1, 0.9); v.y += live * 4 * nz(2, 0.8); v.z += live * 3 * nz(3, 0.7); v.bend += live * 6 * nz(4, 1.1);
    const wag = A.wag ? Math.sin((t - a.at) * 2 * Math.PI * 2 * Math.sqrt(m.pace)) * live : 0, wag2 = A.wag ? Math.sin((t - 0.07 - a.at) * 2 * Math.PI * 2 * Math.sqrt(m.pace)) * live : 0;
    if (A.rub) { const on = live * (1 - q5((T - (list[1]?.t0 ?? off)) / 0.25)); v.y += A.rub * Math.sin(t * 19) * on; v.bend += 8 * Math.sin(t * 19 - 0.8) * on; }
    const w = q5((T - a.at) / 0.12) * (1 - q5((T - a.at - a.duration) / 0.15 + 0.2));
    const put = (key, val, rest) => { out[key] = (out[key] ?? 0) + w * (val - rest); };
    put(`arm.${s}.x`, k * (v.x + wag * (A.wag ?? 0) * 0.8), k * 22); put(`arm.${s}.y`, v.y, 194); put(`arm.${s}.z`, v.z, 8); put(`arm.${s}.elbowOut`, v.elbowOut, 0.35);
    put(`hand.${s}.roll`, v.roll, -65); put(`hand.${s}.bend`, v.bend, 0); put(`hand.${s}.side`, wag2 * (A.wag ?? 0), 0);
    // the shoulder and the chest go with the arm
    put(`shoulder.${s}`, Math.min(11, 3.5 * up + (A.shoulder ?? 0) * clamp(up * 1.6) + 5 * clamp((20 - v.y) / 80)), 0);
    put("body.twist", -k * 5 * up * (hands.length > 1 ? 0.3 : 1), 0);
    out[`hand.${s}.pose`] = to; if (from) { out[`hand.${s}.pose.from`] = from; out[`hand.${s}.mix`] = mix - 1; }
    out[`quiet.${s}`] = Math.max(out[`quiet.${s}`] ?? 0, w * clamp(up * 2));
    sum = Math.max(sum, up * w);
  });
  out["body.leanFwd"] = (out["body.leanFwd"] ?? 0) + (A.lean ?? 0) * sum; out["head.roll"] = (out["head.roll"] ?? 0) + (A.roll ?? 0) * sum * side(lead);
}

// ---------------------------------------------------------------- nods, hops
function nods(h, t, out) {
  for (const n of h.nods) for (const b of n.times) {
    const u = (t - b + 0.12) * h.m.pace; // the dip lands on the syllable
    if (u < 0 || u > 0.7) continue;
    const d = bump(clamp(u / 0.42)) - 0.35 * bump(clamp((u - 0.24) / 0.46));
    const add = (k, v) => { out[k] = (out[k] ?? 0) + v; };
    add("head.pitch", n.amp * h.m.nod * d); add("body.leanFwd", -0.28 * n.amp * d); if (n.shake) add("head.yaw", n.shake * Math.sin(u * 2 * Math.PI / 0.35) * q5(u / 0.1) * (1 - q5((u - 0.5) / 0.2)));
    if (n.brow) { add("brow.raise.L", n.brow * bump(clamp(u / 0.5))); add("brow.raise.R", n.brow * bump(clamp(u / 0.5))); }
  }
  for (const p of h.hops) {
    // bend, push, fly under constant gravity, land soft
    const u = t - p.at, T = 0.16 + 0.0032 * p.height; if (u < 0 || u > 0.2 + T + 0.3) continue;
    const add = (k, v) => { out[k] = (out[k] ?? 0) + v; };
    if (u < 0.2) add("body.crouch", 26 * Math.sin((Math.PI * u) / 0.2) ** 2 * (u < 0.1 ? 1 : 1)); else if (u < 0.2 + T) { const x = (u - 0.2) / T; add("body.lift", 4 * p.height * x * (1 - x)); } else add("body.crouch", 20 * bump(clamp((u - 0.2 - T) / 0.5 + 0.12)));
  }
}

/** Layers for scene.layersAt: standing (idle), then looking, gestures and nods on top. All additive to the rest pose. */
export function humanPose(h, t) {
  const idle = standing(h, t), out = {};
  for (const a of h.acts) gesture(a, h, t, out);
  for (const [k, v] of Object.entries(looking(h, t))) out[k] = (out[k] ?? 0) + v;
  nods(h, t, out);
  // an arm in a gesture stops hanging and swinging
  for (const s of ["L", "R"]) { const w = 1 - (out[`quiet.${s}`] ?? 0); delete out[`quiet.${s}`]; for (const k of [`arm.${s}.x`, `arm.${s}.y`, `arm.${s}.z`, `hand.${s}.bend`, `hand.${s}.side`]) idle[k] *= w; }
  return { idle, act: out };
}

/** Stressed syllables without sound data: long open mouth shapes, at least `gap` apart. */
export function beatsFromCues(cues, gap = 0.5) {
  const open = cues.filter((c) => "CDEH".includes(c.value)).map((c) => ({ t: (c.start + c.end) / 2, w: (c.end - c.start) * (c.value === "D" ? 1.5 : 1) })).sort((a, b) => b.w - a.w), out = [];
  for (const c of open) if (out.every((x) => Math.abs(x - c.t) >= gap)) out.push(c.t);
  return out.sort((a, b) => a - b);
}
