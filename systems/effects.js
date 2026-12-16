// Anime modifiers: blush (with hatch lines), tears, sweat drop, anger mark, gloom lines.
import { clamp } from "../engine/math.js";
import { smoothClosed, ribbon, ellipsePts, polyline } from "../engine/drawlist.js";
import { surfaceFrame, headSpace, mapPts } from "./frame.js";

export function drawEffects(ctx) {
  const { pose: p, P, pal, k } = ctx, hs = headSpace(ctx);
  const blush = ctx.spec.face.blush === false ? Math.max(0, p["fx.blush"] - 0.3) * 0.6 : p["fx.blush"];
  for (const side of ["R", "L"]) {
    const m = side === "R" ? -1 : 1;
    const fr = surfaceFrame([m * 22, 32, 36], [m * 0.5, 0.1, 1], m), vis = hs.facing(fr.n);
    if (vis < 0.1) continue;
    const z = hs.toScreen(fr.pos)[2] + 0.5, op = clamp((vis - 0.1) / 0.25);
    if (blush > 0.02) {
      // soft falloff: three stacked ellipses, a low warm patch under the eyes; the rest pose (fx.blush 0.15) already shows it like the reference
      [[11, 8.5, 0.16], [8, 6.5, 0.18], [4.5, 3.5, 0.2]].forEach(([rx, ry, a], i) => P.path(`blush${side}${i ? "." + i : ""}`, smoothClosed(mapPts(hs, fr, ellipsePts(0, 0, rx, ry, 14)), 1), { fill: pal.blush, z: z + i * 0.001, parent: "head", opacity: a * Math.min(1, 0.3 + blush * 3) * op }));
      if (blush > 0.45) for (let i = 0; i < 3; i++) {
        const u = -4 + i * 3.6;
        P.path(`blush${side}.line${i}`, polyline(mapPts(hs, fr, [[u + 1.6, -2.2], [u - 0.6, 2.2]])), { stroke: pal.blushLine, sw: 0.8 * k, z: z + 0.01, parent: "head", opacity: clamp((blush - 0.45) * 2) * op });
      }
    }
    if (p["fx.tears"] > 0.02) {
      const tf = surfaceFrame([m * 30, 14, 33], [m * 0.6, 0.1, 1], m), t = p["fx.tears"];
      const stream = [[0, 0], [0.8, 6 * t], [0.2, 13 * t], [1, 20 * t]];
      P.path(`tears${side}`, ribbon(mapPts(hs, tf, stream), [1.4 * k, 1.8 * k, 1.6 * k, 0.2 * k]), { fill: pal.tear, stroke: pal.tearLine, sw: 0.6 * k, z: z + 1.5, parent: "head", opacity: 0.85 * op });
      P.path(`tears${side}.drop`, smoothClosed(mapPts(hs, tf, [[-1.8, 22 * t], [0.9, 19 * t], [3.4, 22.5 * t], [0.9, 25.8 * t]]), 1), { fill: pal.tear, stroke: pal.tearLine, sw: 0.6 * k, z: z + 1.6, parent: "head", opacity: 0.9 * op });
    }
  }
  if (p["fx.sweat"] > 0.02) {
    const fr = surfaceFrame([33, -16, 38], [0.6, -0.1, 1]), s = p["fx.sweat"];
    const drop = [[0, -6], [2.6, 0], [2.4, 3.4], [0, 5], [-2.4, 3.4], [-2.6, 0]];
    P.path("sweat", smoothClosed(mapPts(hs, fr, drop), 0.8), { fill: pal.sweat, stroke: pal.tearLine, sw: 0.8 * k, z: hs.toScreen(fr.pos)[2] + 40, parent: "head", opacity: s });
  }
  if (p["fx.anger"] > 0.02) {
    const fr = surfaceFrame([-30, -36, 38], [-0.5, -0.4, 1]);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4, c = Math.cos(a), s = Math.sin(a);
      const arc = [[c * 2, s * 2], [c * 4.5 + s * 1.2, s * 4.5 - c * 1.2], [c * 7, s * 7]];
      P.path(`anger${i}`, ribbon(mapPts(hs, fr, arc), [0.6 * k, 1.2 * k, 0.3 * k]), { fill: pal.anger, z: hs.toScreen(fr.pos)[2] + 40, parent: "head", opacity: p["fx.anger"] });
    }
  }
  if (p["fx.gloom"] > 0.02) {
    const fr = surfaceFrame([0, -22, 44], [0, -0.2, 1]);
    for (let i = 0; i < 7; i++) {
      const u = -21 + i * 7;
      P.path(`gloom${i}`, polyline(mapPts(hs, fr, [[u, -8], [u, 4 + (i % 2) * 3]])), { stroke: pal.gloom, sw: 1.1 * k, z: hs.toScreen(fr.pos)[2] + 35, parent: "head", opacity: 0.7 * p["fx.gloom"] });
    }
  }
}
