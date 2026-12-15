// DrawList: renderer-independent shape list. Builders produce SVG path data in screen space.
import { dist2 } from "./math.js";

const f = (n) => (Math.round(n * 10) / 10).toString();
const P = (p) => `${f(p[0])},${f(p[1])}`;

// Closed Catmull-Rom spline through points -> cubic Beziers
export function smoothClosed(pts, k = 1) {
  const n = pts.length;
  if (n < 3) return "";
  let d = `M${P(pts[0])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const c1 = [p1[0] + ((p2[0] - p0[0]) / 6) * k, p1[1] + ((p2[1] - p0[1]) / 6) * k];
    const c2 = [p2[0] - ((p3[0] - p1[0]) / 6) * k, p2[1] - ((p3[1] - p1[1]) / 6) * k];
    d += `C${P(c1)} ${P(c2)} ${P(p2)}`;
  }
  return d + "Z";
}
// Open Catmull-Rom through points
export function smoothOpen(pts, k = 1) {
  const n = pts.length;
  if (n < 2) return "";
  let d = `M${P(pts[0])}`;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
    const c1 = [p1[0] + ((p2[0] - p0[0]) / 6) * k, p1[1] + ((p2[1] - p0[1]) / 6) * k];
    const c2 = [p2[0] - ((p3[0] - p1[0]) / 6) * k, p2[1] - ((p3[1] - p1[1]) / 6) * k];
    d += `C${P(c1)} ${P(c2)} ${P(p2)}`;
  }
  return d;
}
// Shape with sharp corners at indexes listed in `corners`, smooth elsewhere (closed)
export function mixedClosed(pts, corners = []) {
  const n = pts.length, sharp = new Set(corners);
  let d = `M${P(pts[0])}`;
  for (let i = 0; i < n; i++) {
    const i2 = (i + 1) % n;
    const p0 = sharp.has(i) ? pts[i] : pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[i2];
    const p3 = sharp.has(i2) ? pts[i2] : pts[(i + 2) % n];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${P(c1)} ${P(c2)} ${P(p2)}`;
  }
  return d + "Z";
}
export const polyline = (pts) => "M" + pts.map(P).join("L");
export const polygon = (pts) => "M" + pts.map(P).join("L") + "Z";

// Tapered capsule between screen points a, b with radii ra, rb
export function capsule(a, b, ra, rb) {
  let dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
  if (L < 0.01) { dx = 0; dy = 1; L = 1; }
  const n = [-dy / L, dx / L];
  const a1 = [a[0] + n[0] * ra, a[1] + n[1] * ra], a2 = [a[0] - n[0] * ra, a[1] - n[1] * ra];
  const b1 = [b[0] + n[0] * rb, b[1] + n[1] * rb], b2 = [b[0] - n[0] * rb, b[1] - n[1] * rb];
  return `M${P(a1)}L${P(b1)}A${f(rb)},${f(rb)} 0 0 0 ${P(b2)}L${P(a2)}A${f(ra)},${f(ra)} 0 0 0 ${P(a1)}Z`;
}
// Two-segment tapered limb (no seam at the joint): a-b-c with radii ra, rb, rc; round ends
export function limb(a, b, c, ra, rb, rc) {
  const nrm = (p, q) => { const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1; return [-dy / L, dx / L]; };
  const n1 = nrm(a, b), n2 = nrm(b, c);
  let nb = [n1[0] + n2[0], n1[1] + n2[1]]; const L = Math.hypot(nb[0], nb[1]) || 1; nb = [nb[0] / L, nb[1] / L];
  // end caps sweep outward, away from the limb
  const cap = (p, n, r, steps = 5) => { const out = []; for (let i = 1; i < steps; i++) { const t = Math.PI * i / steps, c0 = Math.cos(t), s0 = Math.sin(t); out.push([p[0] + (n[0] * c0 + n[1] * s0) * r, p[1] + (n[1] * c0 - n[0] * s0) * r]); } return out; };
  const pts = [[a[0] + n1[0] * ra, a[1] + n1[1] * ra], [b[0] + nb[0] * rb, b[1] + nb[1] * rb], [c[0] + n2[0] * rc, c[1] + n2[1] * rc],
    ...cap(c, n2, rc), [c[0] - n2[0] * rc, c[1] - n2[1] * rc], [b[0] - nb[0] * rb, b[1] - nb[1] * rb], [a[0] - n1[0] * ra, a[1] - n1[1] * ra],
    ...cap(a, [-n1[0], -n1[1]], ra)];
  return smoothClosed(pts, 0.55);
}
// n-point tapered tube with round ends (fingers): one outline, no joint seams
export function tube(pts, radii) {
  const n = pts.length, L = [], R = [];
  const nrm = (p, q) => { const dx = q[0] - p[0], dy = q[1] - p[1], m = Math.hypot(dx, dy) || 1; return [-dy / m, dx / m]; };
  for (let i = 0; i < n; i++) {
    const a = nrm(pts[Math.max(0, i - 1)], pts[Math.min(n - 1, Math.max(1, i))]), b = nrm(pts[Math.min(n - 2, i)], pts[Math.min(n - 1, i + 1)]);
    let m = [a[0] + b[0], a[1] + b[1]]; const l = Math.hypot(m[0], m[1]) || 1; m = [m[0] / l, m[1] / l];
    L.push([pts[i][0] + m[0] * radii[i], pts[i][1] + m[1] * radii[i]]); R.push([pts[i][0] - m[0] * radii[i], pts[i][1] - m[1] * radii[i]]);
  }
  const e = nrm(pts[n - 2], pts[n - 1]), s0 = nrm(pts[0], pts[1]), rt = radii[n - 1], r0 = radii[0];
  const tip = [pts[n - 1][0] + e[1] * rt, pts[n - 1][1] - e[0] * rt], base = [pts[0][0] - s0[1] * r0, pts[0][1] + s0[0] * r0];
  return smoothClosed(L.concat([tip], R.reverse(), [base]), 0.6);
}
// global line weight: thin, even anime model-sheet lines
export const LINE = 0.62;
export function circle(c, r) {
  return `M${f(c[0] - r)},${f(c[1])}A${f(r)},${f(r)} 0 1 0 ${f(c[0] + r)},${f(c[1])}A${f(r)},${f(r)} 0 1 0 ${f(c[0] - r)},${f(c[1])}Z`;
}
// ellipse as points (for affine mapping)
export function ellipsePts(cx, cy, rx, ry, n = 16, rot = 0) {
  const out = [], c = Math.cos(rot), s = Math.sin(rot);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, x = Math.cos(a) * rx, y = Math.sin(a) * ry;
    out.push([cx + x * c - y * s, cy + x * s + y * c]);
  }
  return out;
}
// Ribbon along a centerline with per-point half widths; tip ends pointed when last width is 0
export function ribbonPts(center, widths) {
  const n = center.length, L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = center[Math.max(0, i - 1)], b = center[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1];
    const m = Math.hypot(dx, dy) || 1; dx /= m; dy /= m;
    const w = widths[i];
    L.push([center[i][0] - dy * w, center[i][1] + dx * w]);
    R.push([center[i][0] + dy * w, center[i][1] - dx * w]);
  }
  return L.concat(R.reverse());
}
export function ribbon(center, widths) {
  const pts = ribbonPts(center, widths), n = center.length;
  // sharp corners at the tip (index n-1 of L and the first of reversed R) and the root corners
  return mixedClosed(pts, [0, n - 1, n, 2 * n - 1]);
}
export const pathLength = (pts) => pts.slice(1).reduce((s, p, i) => s + dist2(p, pts[i]), 0);

// ---- Painter: collects draw items, then produces the sorted, validated DrawList ----
export class Painter {
  constructor(prefix) { this.prefix = prefix; this.list = []; this.n = 0; }
  id(name) { return `${this.prefix}.${name}`; }
  group(name, parent = null) {
    this.list.push({ id: this.id(name), kind: "group", parent: parent ? this.id(parent) : null, z: 0, order: this.n++ });
  }
  clip(name, d, parent) { this.list.push({ id: this.id(name), kind: "clip", d, parent: this.id(parent), z: 0, order: this.n++ }); }
  path(name, d, s) {
    if (!d) return;
    const it = { id: this.id(name), kind: "path", d, fill: s.fill ?? "none", z: s.z ?? 0, order: this.n++, parent: this.id(s.parent) };
    if (s.stroke) { it.stroke = s.stroke; it.sw = (s.sw ?? 1) * LINE; }
    if (s.opacity !== undefined && s.opacity < 1) it.opacity = Math.max(0, Math.round(s.opacity * 1000) / 1000);
    if (s.clip) it.clip = this.id(s.clip);
    if (s.cap) it.cap = s.cap;
    this.list.push(it);
  }
  items() {
    const g = this.list.filter((x) => x.kind !== "path"), p = this.list.filter((x) => x.kind === "path");
    p.sort((a, b) => a.z - b.z || a.order - b.order);
    return g.concat(p);
  }
}

// ---- contract validation ----
const COLOR = /^(#[0-9a-fA-F]{3}|#[0-9a-fA-F]{6}|none|url\(#[\w.-]+\))$/;
const ARITY = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 }; // numbers per SVG path command
export function validateDrawList(list) {
  const errors = [], ids = new Map();
  for (const it of list) {
    if (ids.has(it.id)) errors.push(`duplicate id ${it.id}`);
    ids.set(it.id, it);
  }
  for (const it of list) {
    if (!Number.isFinite(it.z)) errors.push(`${it.id}: z not finite`);
    if (it.parent && !ids.has(it.parent)) errors.push(`${it.id}: missing parent ${it.parent}`);
    if (it.kind === "path" || it.kind === "clip") {
      const nums = it.d.match(/-?\d*\.?\d+(e-?\d+)?|NaN|Infinity/g) || [];
      if (!nums.length || nums.some((x) => !Number.isFinite(+x))) errors.push(`${it.id}: bad geometry`);
      // browsers silently cut a path at the first command with a wrong number count
      for (const [cmd, c, args] of it.d.matchAll(/([a-df-z])([^a-df-z]*)/gi)) {
        const n = (args.match(/-?\d*\.?\d+(e-?\d+)?/g) || []).length, per = ARITY[c.toUpperCase()];
        if (per ? !n || n % per : n || per === undefined) { errors.push(`${it.id}: malformed path at "${cmd.trim().slice(0, 40)}"`); break; }
      }
    }
    if (it.kind === "path") {
      if (!COLOR.test(it.fill)) errors.push(`${it.id}: bad fill ${it.fill}`);
      if (it.stroke && !COLOR.test(it.stroke)) errors.push(`${it.id}: bad stroke ${it.stroke}`);
      if (it.opacity !== undefined && !(it.opacity >= 0 && it.opacity <= 1)) errors.push(`${it.id}: bad opacity`);
      if (it.clip && !ids.has(it.clip)) errors.push(`${it.id}: missing clip ${it.clip}`);
    }
    // parent chain must end without revisiting a node
    const seen = new Set([it.id]);
    for (let p = it.parent; p; p = ids.get(p)?.parent) {
      if (seen.has(p)) { errors.push(`${it.id}: parent cycle`); break; }
      seen.add(p);
    }
  }
  return errors;
}
