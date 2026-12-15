// Gestures (arms + hands, priority 5) and body actions (priority 2). Each returns a partial pose for
// normalised progress u in [0,1] and seconds since start; the scene fades them in/out.
import { lerp, clamp } from "../engine/math.js";
import { armK, REST as BODY } from "./body.js";

const side = (s) => (s === "L" ? 1 : -1);
// quintic ease: zero velocity and acceleration at both ends, so a move starts and stops without a jolt
const q5 = (x) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };
// spline through [time, value] keys; every key is a hold or an extreme (anticipation, overshoot), so each eases in and out
const keys = (x, k) => {
  if (x <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (x <= k[i][0]) return lerp(k[i - 1][1], k[i][1], q5((x - k[i - 1][0]) / (k[i][0] - k[i - 1][0])));
  return k[k.length - 1][1];
};
// reach progress as one smooth curve (no stops on the way): the bump term pulls back first (anticipation, ~0.22a)
// and carries past the target before settling (overshoot, ~0.22a); zero velocity and acceleration at both ends
const reach = (x, a = 0.25) => (x <= 0 ? 0 : x >= 1 ? 1 : q5(x) - a * Math.sin(2 * Math.PI * x) * 16 * x * x * (1 - x) * (1 - x));
// overlapping action: each link starts a little after the one that drives it (reach-phase units, 0.05 ~ 1 frame at 24 fps).
// Everything waits 0.15 so the pull-back lands after the scene's 0.35 s fade-in instead of being blended away.
const LAG = { body: 0.15, shoulder: 0.18, z: 0.21, y: 0.25, x: 0.27, elbowOut: 0.3, roll: 0.1, bend: 0.15, head: 0.37 };
const REST = { x: 22, y: 194, z: 8, elbowOut: 0.35, roll: -65, bend: 0, shoulder: 0 };

/**
 * One arm reaching a target from rest. x = reach phase (1 = arrived). The z channel leads x/y so the hand travels on an arc
 * in front of the body; y never anticipates past the hanging length (the arm is already straight there).
 * sync: x, y, z travel together (default; a lagged x crossed the torso on the way to the face), wrist and elbow still trail.
 * tgt: { x, y, z, elbowOut, roll, bend, shoulder } (x signed for the L side; mirrored for R). a = anticipation/overshoot size; still: keys with a = 0.
 */
function arm(x, s, tgt, { a = 0.25, still = [], sync = true, zLead = 0.05, xLag = 0.1, contact = false } = {}) {
  const m = side(s), out = {};
  // contact targets are body landmarks (hip, cheek, chin): undo the skeleton's arm-length scaling so the hand lands there
  if (contact) { const k = armK(); tgt = { ...tgt, x: tgt.x / k, y: tgt.y / k, z: tgt.z / k }; }
  // sync: x, y, z, elbowOut start together; zLead / xLag bring the hand forward before it crosses the body
  const lag = (k) => (sync && (k === "x" || k === "z" || k === "elbowOut") ? LAG.y + (k === "x" ? xLag : k === "z" ? -zLead : 0) : LAG[k]);
  for (const k in tgt) {
    const from = k === "x" ? REST.x * m : REST[k], to = k === "x" ? tgt.x * m : tgt[k];
    // y pull-back capped at under 1 unit (lower pulls the thumb into the skirt): the hanging arm can only drop ~5 before it is out of reach
    const ak = still.includes(k) ? 0 : k === "y" ? Math.min(a, 0.8 / (0.22 * Math.max(1, Math.abs(to - from)))) : k === "z" ? a * 0.3 : a;
    out[k === "shoulder" ? `shoulder.${s}` : k === "roll" || k === "bend" ? `hand.${s}.${k}` : `arm.${s}.${k}`] = lerp(from, to, reach(x - lag(k), ak));
  }
  // visible anticipation: the shoulder sinks ~1 unit before the arm lifts (a smooth early bump, zero speed at both ends)
  const b = clamp((x - LAG.shoulder) / 0.4);
  out[`shoulder.${s}`] = (out[`shoulder.${s}`] ?? 0) - 3 * a * 64 * b ** 3 * (1 - b) ** 3;
  return out;
}

export const GESTURES = {
  // raised hand near the head, palm to camera, wrist waves
  wave({ u, t, s = "L" }) {
    const m = side(s), x = u * 4.2;
    // release: the arm comes back down over the last 20%, the wrist trailing the forearm
    const down = (lag) => 1 - q5((u - 0.8) / 0.2 - lag), dn = down(0), ramp = q5(u * 5 - 0.5) * q5((1 - u) * 6);
    const osc = (tt) => Math.sin(tt * Math.PI * 2 * 2.2) * ramp;
    // follow-through: the hand flaps a few frames behind the forearm swing
    const w = osc(t), wHand = osc(t - 0.07);
    const A = arm(x, s, { x: 60, y: -40, z: 34, elbowOut: 0.4, shoulder: 3, roll: 95, bend: -8 });
    const back = (k, a, lag = 0) => lerp(a, A[k], down(lag));
    const up = reach(x - LAG.body) * dn, hd = reach(x - LAG.head) * down(0.1);
    return {
      [`arm.${s}.x`]: back(`arm.${s}.x`, 22 * m) + w * 22 * m * dn, [`arm.${s}.y`]: back(`arm.${s}.y`, 194), [`arm.${s}.z`]: back(`arm.${s}.z`, 8),
      [`arm.${s}.elbowOut`]: back(`arm.${s}.elbowOut`, 0.35), [`shoulder.${s}`]: back(`shoulder.${s}`, 0),
      [`hand.${s}.pose`]: "wave", [`hand.${s}.roll`]: back(`hand.${s}.roll`, -65, 0.15), [`hand.${s}.side`]: wHand * 12, [`hand.${s}.bend`]: back(`hand.${s}.bend`, 0, 0.2),
      // whole body answers the wave: the body leads, the head follows
      "head.roll": 3 * hd * m, "body.lean": -1.5 * up * m, [`arm.${s === "L" ? "R" : "L"}.z`]: 8 + 4 * up,
    };
  },
  // explaining: palm-up open hand in front of the chest, small beats
  talk({ u, t, s = "R" }) {
    const m = side(s), x = u * 3, beat = Math.sin(t * 5.2) * 0.5 + Math.sin(t * 2.3) * 0.5;
    // z leads and x waits (lag 0.45) so the hand comes forward before it crosses: never passes through the skirt
    const A = arm(x, s, { y: 70, z: 80, elbowOut: 0.4, roll: -60, bend: -25 }, { a: 0.18, sync: false, still: ["z"] });
    const ax = lerp(22 * m, 4 * m, reach(x - 0.6, 0.18)), on = q5(x - 0.6), py = reach(x - LAG.y, 0);
    return {
      ...A, [`arm.${s}.x`]: ax, [`arm.${s}.y`]: A[`arm.${s}.y`] + beat * 7 * py,
      "head.pitch": 2.5 * beat * q5(x - 0.45 - LAG.head), [`shoulder.${s}`]: 2 * beat * on,
      [`hand.${s}.pose`]: "expressive", [`hand.${s}.bend`]: A[`hand.${s}.bend`] + beat * 6 * on,
    };
  },
  point({ u, s = "R", dir = 1 }) {
    // near full reach, forward: reads as pointing at something, not at herself
    return { ...arm(u * 3, s, { x: 95 * dir, y: -10, z: 140, roll: 10 }, { a: 0.3 }), [`hand.${s}.pose`]: "point" };
  },
  thumbsUp({ u, s = "R" }) {
    return { ...arm(u * 3, s, { x: 30, y: 70, z: 90, roll: 0, bend: -20 }), [`arm.${s}.elbowOut`]: 0.6, [`hand.${s}.pose`]: "thumbsUp" };
  },
  thumbsDown({ u, s = "R" }) {
    // roll ends at the +180 limit: no overshoot there
    return { ...arm(u * 3, s, { x: 30, y: 95, z: 90, roll: 180 }, { still: ["roll"] }), [`hand.${s}.pose`]: "thumbsDown" };
  },
  peace({ u, s = "R" }) {
    return { ...arm(u * 3, s, { x: 50, y: -50, z: 30, roll: 95 }), [`arm.${s}.elbowOut`]: 0.9, [`hand.${s}.pose`]: "peace" };
  },
  // contact gestures (hip, cheek, chin): the hand arrives softly, no overshoot into the body
  handOnHip({ u, s = "L" }) {
    return { ...arm(u * 3, s, { x: 10, y: 128, z: -4, elbowOut: 1, roll: -95, bend: 25 }, { a: 0, contact: true }), [`hand.${s}.pose`]: "handOnHip" };
  },
  faceTouch({ u, s = "R" }) { // fingers on her own cheek, forearm clear of the mouth
    return { ...arm(u * 3, s, { x: -20, y: -28, z: 46, roll: 60 }, { a: 0, contact: true, zLead: 0.1, xLag: 0.2 }), [`arm.${s}.elbowOut`]: 0.3, [`hand.${s}.pose`]: "faceTouch" };
  },
  think({ u, s = "R" }) {
    return { ...arm(u * 3, s, { x: -40, y: -20, z: 62, roll: 40, bend: -20 }, { a: 0, contact: true, zLead: 0.1, xLag: 0.2 }), [`arm.${s}.elbowOut`]: 0.35, [`hand.${s}.pose`]: "point" };
  },
  // startle: a tiny dip (anticipation), both hands snap up past the pose, shoulders rise, lean back, then relax 35%
  surprise({ u }) {
    const P = (lag, a) => reach((u - lag) / 0.24, a) * (1 - 0.35 * q5((u - 0.4) / 0.6));
    const body = P(0.04, 0.35), armP = P(0.05, 0.1), hand = P(0.07, 0.35), x = u / 0.16;
    // no head pitch here: tilting the head back flips the back-hair layer over the torso
    const out = { "body.leanFwd": -7 * body, "shoulder.L": 8 * body, "shoulder.R": 8 * body, "body.crouch": x < 1 ? 64 * x * x * (1 - x) * (1 - x) : 0 };
    for (const s of ["L", "R"]) {
      const m = side(s);
      Object.assign(out, { [`arm.${s}.x`]: lerp(22 * m, 14 * m, armP), [`arm.${s}.y`]: lerp(194, -5, armP), [`arm.${s}.z`]: lerp(8, 72, armP), [`arm.${s}.elbowOut`]: lerp(0.35, 0.05, armP), [`hand.${s}.pose`]: "open", [`hand.${s}.roll`]: lerp(-65, -95, hand), [`hand.${s}.bend`]: -15 * hand });
    }
    return out;
  },
  // shoulders dip, pop up past the top, hold, drop; arms, hands and head follow a few frames later
  shrug({ u }) {
    const P = (lag, a) => reach((u - lag) / 0.42, a) * (1 - q5((u - 0.62 - lag) / 0.36));
    const sh = P(0.04, 0.3), ar = P(0.07, 0), hd = P(0.1, 0.3), rl = P(0.1, 0), out = { "shoulder.L": 11 * sh, "shoulder.R": 11 * sh, "head.roll": 6 * hd };
    for (const s of ["L", "R"]) { const m = side(s); Object.assign(out, { [`arm.${s}.x`]: lerp(22 * m, 54 * m, ar), [`arm.${s}.y`]: lerp(194, 120, ar), [`arm.${s}.z`]: lerp(8, 56, ar), [`hand.${s}.pose`]: "open", [`hand.${s}.roll`]: lerp(-65, 90, rl) }); }
    return out;
  },
};

// Body actions: locomotion and big moves. `distance` is in body units travelled along root.x.
const STRIDE = 150;
// heel and toe of the loafer sit 12 behind / 28 in front of the ankle, sole 12 below it (systems/clothing.js)
const HEEL = 12, TOE = 28, SOLE = 12;
const D2R = Math.PI / 180;
// ankle offset (forward, height) that keeps the heel (pivot -1) or the toe (pivot +1) on its ground point at a foot pitch
function pivot(pitch, onToe) {
  const c = Math.cos(pitch * D2R), sn = Math.sin(pitch * D2R);
  return onToe ? { z: TOE - SOLE * sn - TOE * c, y: SOLE * c - TOE * sn } : { z: -HEEL - SOLE * sn + HEEL * c, y: SOLE * c + HEEL * sn };
}

export const ACTIONS = {
  /**
   * Footprint walk: footprints are planned along the path (step h, feet together at both ends), and the stance foot stays
   * on its footprint while the body moves, so it never slides. Contact -> down -> passing -> up: the pelvis is lowest just
   * after each heel strike and highest just after passing. Heel strike rolls over the heel, toe-off over the toe.
   * Shoulders counter-rotate against the legs, arms swing opposite the legs a few frames late, the pelvis shifts over the stance foot.
   */
  walk({ u, from = 0, to = 300, run = false }) {
    const total = Math.abs(to - from), dir = Math.sign(to - from) || 1;
    const N = Math.max(1, Math.round(total / ((run ? STRIDE * 1.5 : STRIDE) / 2))), h = total / N || 1;
    const dist = total * q5(u), fp = (i) => clamp(i * h, 0, total);
    // swing j moves its foot from footprint j-2 to j while the body travels [(j-1.5)h, (j-0.5)h]; odd j = left foot
    const j = Math.min(N + 1, Math.floor(dist / h + 1.5));
    const amp = q5(Math.min(dist, total - dist) / h), cyc = dist / h / 2, lift = run ? 40 : 18;
    const out = { "root.x": from + dir * dist, "body.yaw": 90 * dir * q5(u * 8), "body.leanFwd": run ? 12 : 3 };
    const heelP = 15, toeP = -25;
    const stance = (i) => {
      // foot planted on footprint i (landed by swing i): heel roll after landing, toe roll before the next lift
      const F = fp(i), land = clamp((i - 0.5) * h, 0, total), next = i + 2 <= N + 1 ? (i + 0.5) * h : Infinity;
      const kIn = (F - fp(i - 2)) / (2 * h), kOut = next < Infinity ? (fp(i + 2) - F) / (2 * h) : 0;
      const eH = q5((dist - land) / (0.22 * h)), eT = q5(1 - (next - dist) / (0.38 * h));
      const onToe = eT > 0, pitch = onToe ? toeP * kOut * eT : heelP * kIn * (1 - eH), o = pivot(pitch, onToe);
      return { z: F + o.z, y: o.y, pitch };
    };
    for (const s of ["L", "R"]) {
      const odd = s === "L", swinging = (j % 2 === 1) === odd;
      let f;
      if (swinging) {
        const a = Math.max(0, (j - 1.5) * h), b = Math.min(total, (j - 0.5) * h), p = clamp((dist - a) / (b - a || 1));
        // the very first swing (left, at once) lifts a flat foot; later ones leave from the toe-off roll; the closing step lands flat
        const kOut = (fp(j) - fp(j - 2)) / (2 * h), p0 = j >= 2 ? toeP * kOut : 0, p1 = j <= N ? heelP * kOut : 0;
        const c0 = pivot(p0, true), c1 = pivot(p1, false), e = q5(p);
        // smooth bump: zero vertical speed at lift-off and at heel strike
        f = { z: lerp(fp(j - 2) + c0.z, fp(j) + c1.z, e), y: lerp(c0.y, c1.y, e) + lift * kOut * 16 * p * p * (1 - p) * (1 - p), pitch: lerp(p0, p1, e) };
      } else f = stance(j - 1);
      Object.assign(out, { [`leg.${s}.z`]: f.z - dist, [`leg.${s}.y`]: f.y, [`foot.${s}.pitch`]: f.pitch });
    }
    // L leg forward at cyc 0.25: shoulders twist the other way, L arm swings back; arms lag the legs (overlap)
    const sw = Math.sin(2 * Math.PI * (cyc - 0.03)), tw = Math.sin(2 * Math.PI * (cyc - 0.015)), A = run ? 40 : 26;
    const shift = -(run ? 2 : 3) * Math.cos(2 * Math.PI * (cyc - 0.02)) * amp;
    Object.assign(out, {
      "body.twist": (run ? 10 : 6) * tw * amp, "body.hipShift": shift,
      "arm.L.z": 8 - A * sw * amp, "arm.R.z": 8 + A * sw * amp, "arm.L.y": run ? 120 : 192 + 4 * sw * amp, "arm.R.y": run ? 120 : 192 - 4 * sw * amp,
      // feet stay on their footprints while the pelvis shifts sideways
      "leg.L.x": 2 - shift, "leg.R.x": -2 - shift,
      // down just after each contact (cyc 0.25 / 0.75 = heel strikes), up just after passing; near-straight knees otherwise
      "body.crouch": run ? 12 + 10 * amp * (0.5 + 0.5 * Math.cos(4 * Math.PI * (cyc - 0.25 - 0.05))) : 0,
    });
    if (!run) {
      // upright walk: the pelvis sits as high as the lower foot allows with that knee bent ~6 deg (near-straight stance,
      // bob from the leg geometry, lowest at double support), plus a small dip just after each heel strike
      const E = BODY.thigh + BODY.shin - 0.5, H0 = -(BODY.pelvisY - BODY.legExtra + 5);
      const need = (k) => H0 - out[`leg.${k}.y`] - Math.sqrt(Math.max(0, E * E - out[`leg.${k}.z`] ** 2 - out[`leg.${k}.x`] ** 2));
      out["body.crouch"] = Math.max(0, need("L"), need("R")) + 1.5 * amp * (0.5 + 0.5 * Math.cos(4 * Math.PI * (cyc - 0.25 - 0.05)));
    }
    return out;
  },
  /**
   * Jump: anticipation crouch with a squash, an accelerating push, a ballistic flight (constant gravity, stretch with speed),
   * a landing that absorbs the same speed into a squash, then a settle. Pelvis height has continuous velocity throughout.
   */
  jump({ u }) {
    const T = 0.46, t0 = 0.32, H = 130, v0 = (4 * H) / T, C1 = 55, C2 = 45;
    const tp = (2 * C1) / v0, tl = (2 * C2) / v0, ps = t0 - tp, le = t0 + T + tl;
    let crouch = 0, lift = 0, speed = 0;
    if (u < ps) crouch = C1 * q5((u - 0.04) / (ps - 0.06));
    else if (u < t0) { const x = (u - ps) / tp; crouch = C1 * (1 - x * x); speed = x; }
    else if (u < t0 + T) { const x = u - t0; lift = v0 * x * (1 - x / T); speed = Math.abs(1 - (2 * x) / T); }
    else if (u < le) { const x = (u - t0 - T) / tl; crouch = C2 * (1 - (1 - x) * (1 - x)); speed = 1 - x; }
    else crouch = C2 * (1 - q5((u - le) / (1 - le - 0.02)));
    // squash with the crouch, stretch with vertical speed (subtle: larger squash read as a rubber body)
    const sq = 0.07 * (crouch / C1) - 0.08 * speed;
    // arms: swing back in the crouch, forward-and-up on an arc through take-off (leading the body), down for balance on landing
    const ay = keys(u, [[0, 194], [0.2, 194], [0.38, 20], [0.68, 40], [0.86, 150], [1, 194]]);
    const az = keys(u, [[0, 8], [0.04, 8], [0.2, -30], [0.3, 60], [0.4, 20], [0.68, 20], [0.86, 40], [1, 8]]);
    const lean = keys(u, [[0, 0], [0.2, 10], [0.34, -2], [0.6, 0], [0.84, 8], [1, 0]]);
    return { "body.crouch": crouch, "body.lift": lift, "body.squash": sq, "body.leanFwd": lean, "arm.L.y": ay, "arm.R.y": ay, "arm.L.z": az, "arm.R.z": az, "leg.L.y": 12 + lift * 0.25, "leg.R.y": 12 + lift * 0.25 };
  },
  // sit on an implied chair (seat at knee height): weight goes forward first, the pelvis follows back and down to the
  // seat (thighs level, shins vertical, feet flat, knees together), dips a little and settles upright with a slight lean;
  // hands slide from the sides onto the thighs. stand = this reversed (lean forward, then rise)
  // note: positive body.leanFwd tips the torso toward -z (backward), so the forward lean is negative here
  sit({ u }) {
    const seat = BODY.pelvisY - BODY.legExtra + 5 + BODY.shin + 12;
    const crouch = keys(u, [[0, 0], [0.12, 0], [0.8, -seat + 4], [1, -seat]]), lean = keys(u, [[0, 0], [0.45, -20], [0.85, -2], [1, -3]]);
    // hips travel back over the seat (feet stay planted), knees close together
    const back = keys(u, [[0, 0], [0.1, 0], [0.7, BODY.thigh - 4], [1, BODY.thigh - 6]]), lx = keys(u, [[0, 2], [0.3, 2], [0.9, -11], [1, -11]]);
    const ax = keys(u, [[0, 22], [0.3, 24], [1, 16]]), ay = keys(u, [[0, 194], [0.2, 190], [0.85, 136], [1, 138]]), az = keys(u, [[0, 8], [0.2, 14], [0.85, 90], [1, 88]]);
    const out = { "body.crouch": crouch, "body.leanFwd": lean, "leg.L.y": 12, "leg.R.y": 12, "body.back": back, "leg.L.x": lx, "leg.R.x": -lx };
    for (const s of ["L", "R"]) Object.assign(out, { [`arm.${s}.x`]: side(s) * ax, [`arm.${s}.y`]: ay, [`arm.${s}.z`]: az, [`arm.${s}.elbowOut`]: 0.25, [`hand.${s}.pose`]: "relaxed" });
    return out;
  },
  stand({ u }) { return ACTIONS.sit({ u: 1 - u }); },
  /**
   * Turn: eyes lead, then head, then shoulders, then hips. Each link follows the same eased curve a little later;
   * the gaps become gaze, head yaw and torso twist (soft-limited inside the joint ranges). Hips wind up, overshoot and settle.
   */
  turn({ u, from = 0, to = 90 }) {
    const d = to - from, link = (lag) => q5((u - lag) / 0.62);
    const eyes = link(0), head = link(0.07), chest = link(0.16), hips = keys((u - 0.3) / 0.7, [[0, 0], [0.15, -0.03], [0.8, 1.04], [1, 1]]);
    return { "body.yaw": from + d * hips, "body.twist": 30 * Math.tanh((d * (chest - hips)) / 30), "head.yaw": 50 * Math.tanh((d * (head - chest)) / 50), "gaze.x": 0.6 * Math.tanh((d * (eyes - head)) / 25) };
  },
};
