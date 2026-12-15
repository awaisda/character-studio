// Deterministic spring-damper secondary motion, baked at a fixed rate before rendering.
// Baking makes random-order frame seeking return exactly the forward-pass result.
import { lerp, clamp, noise1 } from "./math.js";

/**
 * Verlet strand: drive(t) -> { rest, hang, colliders, wind } in world space. rest: the lock's points rigid with the head,
 * root first; hang: the same lock as if the head were upright (tips keep hanging under gravity when the head tilts);
 * colliders: [[centre, r]]. Root pinned; every other point is pulled to its target by a spring that softens toward the
 * tip, then follow-the-leader length constraints keep the lock inextensible. Returns sample(t) -> [[dx,dy,dz] per point].
 */
export function bakeChain(drive, { k = 200, kTip = 30, damp = 0.08, hang = 0.5, couple = 0.3, drag = 0.01, wind = 1, seed = 1, hz = 60, duration = 10, maxOffset = 40 } = {}) {
  const n = Math.ceil(duration * hz) + 2, dt = 1 / hz, d0 = drive(0), m = d0.rest.length;
  const p = d0.rest.map((q) => q.slice()), prev = d0.rest.map((q) => q.slice());
  const out = new Float64Array(n * m * 3);
  let D_prev = null;
  // stiffness falloff: stiff at the root, soft at the tip; tips also follow gravity (hang) more than roots
  const s = (i) => i / (m - 1), ks = p.map((_, i) => kTip + (k - kTip) * (1 - s(i)) ** 2), hw = p.map((_, i) => hang * s(i) ** 1.5);
  for (let f = 0; f < n; f++) {
    const t = f * dt, D = drive(t), R = D.rest, H = D.hang || R, Rp = f ? D_prev : R;
    D_prev = R;
    p[0] = R[0].slice(); prev[0] = R[0].slice();
    // idle sway: slow noise (breath) plus pose wind, strongest at the tip
    const gust = (0.3 + 6 * (D.wind || 0)) * wind * 40;
    // root to tip, so each point already sees its parent's new position: the motion travels down the lock (overlap)
    for (let i = 1; i < m; i++) {
      const w = s(i) ** 1.5 * gust, fx = w * noise1(seed * 31 + i, t * 0.6), fz = 0.5 * w * noise1(seed * 31 + 17, t * 0.45 + i * 0.1);
      const r = R[i], q = R[i - 1], a = p[i - 1];
      for (let c = 0; c < 3; c++) {
        // target: mostly the rest offset from the parent's current position (bend stiffness), plus gravity hang toward the tip
        const tgt = lerp(r[c], a[c] + r[c] - q[c], couple) + hw[i] * (H[i][c] - H[0][c] - r[c] + R[0][c]);
        const acc = ks[i] * (tgt - p[i][c]) + (c === 0 ? fx : c === 2 ? fz : 0);
        // damp the velocity relative to the head-carried rest point, so a steady move does not drag the hair like syrup
        const vr = r[c] - Rp[i][c], v = vr + (p[i][c] - prev[i][c] - vr) * (1 - damp) - (p[i][c] - prev[i][c]) * drag;
        prev[i][c] = p[i][c]; p[i][c] += v + acc * dt * dt;
      }
      // half-strength length constraint toward the parent: the lock stretches a little, never like rubber
      const b = p[i], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1, L = Math.hypot(r[0] - q[0], r[1] - q[1], r[2] - q[2]), u = (l + (L - l) * 0.5) / l;
      p[i] = [a[0] + dx * u, a[1] + dy * u, a[2] + dz * u];
      // collide with body spheres, never pushing past the rest pose (hair at rest may already lie on the body)
      for (const [c, rad] of D.colliders || []) p[i] = pushOutSphere(p[i], c, Math.min(rad, Math.hypot(r[0] - c[0], r[1] - c[1], r[2] - c[2])));
      // hard cap on the excursion (also bleeds speed): an extreme snap cannot whip the lock around the head
      const o = [p[i][0] - r[0], p[i][1] - r[1], p[i][2] - r[2]], mag = Math.hypot(o[0], o[1], o[2]);
      if (mag > maxOffset) p[i] = o.map((x, c) => r[c] + (x * maxOffset) / mag);
      out.set([p[i][0] - r[0], p[i][1] - r[1], p[i][2] - r[2]], (f * m + i) * 3);
    }
  }
  return (t) => {
    const g = clamp(t * hz, 0, n - 1.0001), f = Math.floor(g), u = g - f, r = [];
    for (let i = 0; i < m; i++) { const a = (f * m + i) * 3, b = a + m * 3; r.push([lerp(out[a], out[b], u), lerp(out[a + 1], out[b + 1], u), lerp(out[a + 2], out[b + 2], u)]); }
    return r;
  };
}

/**
 * drive(t) -> [x,y,z] anchor position. Returns sample(t) -> [dx,dy,dz] lag offset of a
 * point attached to the anchor by a spring (stiffness k, damping d), plus optional collider.
 * collide(offset, t) may return a corrected offset (hard constraint).
 */
export function bakeLag(drive, { k = 90, d = 11, hz = 60, duration = 10, gain = 1, maxOffset = 40, collide = null } = {}) {
  const n = Math.ceil(duration * hz) + 2, dt = 1 / hz;
  const out = new Float64Array(n * 3);
  let p = drive(0).slice(), v = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const t = i * dt, a = drive(t);
    for (let c = 0; c < 3; c++) {
      const acc = -k * (p[c] - a[c]) - d * v[c];
      v[c] += acc * dt; p[c] += v[c] * dt; // semi-implicit Euler: stable at 60 Hz
    }
    let off = [(p[0] - a[0]) * gain, (p[1] - a[1]) * gain, (p[2] - a[2]) * gain];
    const m = Math.hypot(off[0], off[1], off[2]);
    if (m > maxOffset) off = off.map((x) => (x * maxOffset) / m);
    if (collide) off = collide(off, t) || off;
    out[i * 3] = off[0]; out[i * 3 + 1] = off[1]; out[i * 3 + 2] = off[2];
  }
  return (t) => {
    const f = clamp(t * hz, 0, n - 1.0001), i = Math.floor(f), u = f - i;
    return [lerp(out[i * 3], out[i * 3 + 3], u), lerp(out[i * 3 + 1], out[i * 3 + 4], u), lerp(out[i * 3 + 2], out[i * 3 + 5], u)];
  };
}

// push a point out of a sphere (center c, radius r); returns corrected point
export function pushOutSphere(p, c, r) {
  const dx = p[0] - c[0], dy = p[1] - c[1], dz = p[2] - c[2], m = Math.hypot(dx, dy, dz);
  if (m >= r || m < 1e-9) return p;
  const s = r / m;
  return [c[0] + dx * s, c[1] + dy * s, c[2] + dz * s];
}
