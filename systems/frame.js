// Surface frames: map flat 2D feature designs (u, v) onto a 3D surface point of the head.
import { add, mul, cross, norm, mv } from "../engine/math.js";

/** pos, n in head-local space. mirror = -1 flips u (right-side features are mirrored designs). */
export function surfaceFrame(pos, n, mirror = 1) {
  n = norm(n);
  const T = mul(norm(cross([0, 1, 0], n)), mirror), B = cross(n, mul(T, mirror));
  return { pos, n, T, B, at: (u, v, w = 0) => add(add(add(pos, mul(T, u)), mul(B, v)), mul(n, w)) };
}

/** Head transform helper: head-local point -> body-local -> screen. */
export function headSpace(ctx) {
  const { Hm, center } = ctx.headXf;
  const toBody = (hp) => add(center, mv(Hm, hp));
  const toScreen = (hp) => ctx.toScreen(toBody(hp));
  // how much a head-local normal faces the camera (1 = straight at camera)
  const facing = (n) => mv(ctx.viewM, norm(mv(Hm, norm(n))))[2];
  return { toBody, toScreen, facing };
}

/** Map a list of [u, v] (or [u, v, w]) design points through a frame to screen [x, y]. */
export function mapPts(hs, frame, pts) {
  return pts.map((p) => { const s = hs.toScreen(frame.at(p[0], p[1], p[2] || 0)); return [s[0], s[1]]; });
}
