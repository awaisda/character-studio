// Designed-part helpers: hand-placed anchor points -> smooth SVG path (Catmull-Rom), with sharp corners where marked.
// A point is [x, y] or [x, y, 1] (1 = sharp tip/corner). Point lists of the same length morph by lerp.

const f = (v) => +v.toFixed(2);

/** Smooth path through anchors. closed: wraps around. t: tension (0.5 = soft, lower = tighter). */
export function smoothPath(pts, closed = true, t = 0.5) {
  const n = pts.length, P = (i) => pts[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  let d = `M ${f(pts[0][0])} ${f(pts[0][1])}`;
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    // a sharp anchor has no tangent: its handles collapse onto it, so the outline makes a corner/tip there
    const k1 = p1[2] ? 0 : t / 3, k2 = p2[2] ? 0 : t / 3;
    const c1 = [p1[0] + (p2[0] - p0[0]) * k1, p1[1] + (p2[1] - p0[1]) * k1];
    const c2 = [p2[0] - (p3[0] - p1[0]) * k2, p2[1] - (p3[1] - p1[1]) * k2];
    d += ` C ${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return closed ? d + " Z" : d;
}

/** Lerp two anchor lists (same length); sharp flags come from a. */
export function lerpPts(a, b, u) {
  if (a.length !== b.length) throw new Error(`morph needs equal anchor counts (${a.length} vs ${b.length})`);
  return a.map((p, i) => [p[0] + (b[i][0] - p[0]) * u, p[1] + (b[i][1] - p[1]) * u, p[2] || 0]);
}

/** Key-view table {0: pts, 45: pts, 90: pts} at |yaw|, mirrored in x for negative yaw. */
export function atYaw(tbl, yaw) {
  const t = Math.min(90, Math.abs(yaw)), lo = t >= 45 ? 45 : 0, u = (t - lo) / 45;
  const pts = u === 0 || !tbl[lo + 45] ? tbl[lo] : lerpPts(tbl[lo], tbl[lo + 45], u);
  return yaw < 0 ? pts.map(([x, y, s]) => [-x, y, s]) : pts;
}

export const mapPts = (pts, fn) => pts.map(([x, y, s]) => [...fn(x, y), s || 0]);
