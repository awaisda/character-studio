// Two-bone IK in 3D with a pole vector and a bend limit.
import { add, sub, mul, dot, cross, len, norm, clamp } from "./math.js";

/**
 * root, target, pole: [x,y,z]. l1, l2: bone lengths.
 * limits.minBend / maxBend: allowed joint bend in degrees (0 = straight).
 * Returns { mid, end, reached, bend, clampedBy } — never stretches a bone.
 */
export function solveTwoBone(root, target, l1, l2, pole, limits = {}) {
  const minBend = limits.minBend ?? 0, maxBend = limits.maxBend ?? 150;
  let d = sub(target, root), dist = len(d);
  const dir = dist > 1e-6 ? mul(d, 1 / dist) : [0, 1, 0];
  // distance range allowed by the bend limits (law of cosines on the inner angle)
  const reachAt = (bendDeg) => Math.sqrt(l1 * l1 + l2 * l2 + 2 * l1 * l2 * Math.cos(bendDeg * Math.PI / 180));
  const maxD = reachAt(minBend) - 1e-6, minD = reachAt(maxBend) + 1e-6;
  let clampedBy = null;
  if (dist > maxD) clampedBy = "reach";
  else if (dist < minD) clampedBy = "bend";
  const dd = clamp(dist, minD, maxD);
  // bend plane from the pole vector
  let side = sub(pole, mul(dir, dot(pole, dir)));
  if (len(side) < 1e-6) side = Math.abs(dir[2]) < 0.9 ? cross(dir, [0, 0, 1]) : cross(dir, [1, 0, 0]);
  side = norm(side);
  const cosA = clamp((l1 * l1 + dd * dd - l2 * l2) / (2 * l1 * dd), -1, 1);
  const a = Math.acos(cosA);
  const mid = add(root, add(mul(dir, l1 * Math.cos(a)), mul(side, l1 * Math.sin(a))));
  const end = add(root, mul(dir, dd));
  const inner = Math.acos(clamp((l1 * l1 + l2 * l2 - dd * dd) / (2 * l1 * l2), -1, 1));
  return { mid, end, reached: clampedBy === null, bend: 180 - inner * 180 / Math.PI, clampedBy };
}
