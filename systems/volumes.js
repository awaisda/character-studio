// Body volumes shared by drawing (clothing.js) and the collision constraint (body.js skeleton).
// Sections: [y, halfWidth, backDepth, spine weight, frontDepth] in rest (torso-local) coordinates.
import { SHAPE } from "./body.js";
import { FIG, figureTorso } from "./figure.js";

/** Which torso is active ("female" | "male"); set with the sliders by applyShape (body.js). */
export const BODY = { type: "female" };

// adult female torso: sloped shoulders, bust, narrow waist, hips
export const TORSO0 = [[-447, 10.5, 9.5, 1, 9.5], [-438, 41, 19, 1, 20], [-418, 41, 32, 1, 34], [-401, 40, 40, 0.9, 41], [-386, 37, 37, 0.8, 37], [-370, 33, 30, 0.7, 30], [-352, 29, 24, 0.45, 24], [-328, 33, 21, 0.2, 20], [-306, 40, 26, 0, 22], [-290, 42, 28, 0, 23]];
// pleated A-line skirt, waist to mid-thigh: [y, halfWidth, backDepth (seat), frontDepth]
// reference: straight knife-pleat trapezoid, hem ~1.25x the hip width, no bell
export const SKIRT0 = [[-345, 27, 21, 21], [-322, 37, 27, 26], [-296, 46, 33, 32], [-255, 56, 37, 39], [-205, 63, 39, 44]];

// adult male torso, drawn from general proportions (no picture): wide flat chest, little waist, narrow hips
const TORSO_M = [[-447, 12, 11, 1, 11], [-438, 43, 21, 1, 20], [-418, 46, 31, 1, 30], [-401, 45.5, 33, 0.9, 32], [-386, 43.5, 32, 0.8, 30.5], [-370, 41, 30, 0.7, 28.5], [-352, 38.5, 27, 0.45, 27], [-328, 38, 25, 0.2, 25], [-306, 38.5, 26.5, 0, 24], [-290, 38.5, 27.5, 0, 23.5]];
const SKIRT_M = [[-345, 36, 25, 25], [-322, 38, 27, 26], [-296, 40, 30, 28], [-255, 48, 34, 35], [-205, 54, 37, 40]];
// kurta below the hips: [y, extra half-width over the hips, extra depth]; straight, to just above the knee
const KURTA = [[-296, 3, 3], [-262, 5, 6], [-225, 6, 8], [-186, 7, 9]];

/** Torso and skirt tables with the body-shape sliders applied. */
export function shapedVolumes() {
  if (FIG.now) {
    const TORSO = figureTorso(SHAPE), [, a, b, , bf] = TORSO.at(-1), w = FIG.wide;
    return { TORSO, SKIRT: [[-345, a * 0.8, b * 0.8, bf * 0.8], [-300, a + w * 0.4, b + w * 0.3, bf + w * 0.3], [-205, a + w, b + w * 0.8, bf + w * 0.8]] };
  }
  const S = SHAPE, W = S.weight;
  const male = BODY.type === "male";
  const TORSO = (male ? TORSO_M : TORSO0).map(([y, a, b, w, bf]) => {
    const band = y > -440 && y < -375 ? S.bust : 1, wa = y >= -372 && y <= -340 ? S.waist : 1, h = y > -320 ? S.hips : y > -340 ? 1 + (S.hips - 1) * 0.6 : 1, /* ramp: a hard step made vest 'wings' on wide hips */ sh = y <= -430 && y > -446 ? S.shoulders : 1;
    const m = W * wa * h;
    return [y, a * m * sh, b * m, w, (b + (bf - b) * band) * m];
  });
  // the skirt grows by what the hips grow (same W*hips as the torso and rib, else the vest tents out past it), not by a multiplier (bell)
  const g = W * S.hips - 1, grow = (v, cap) => v + g * Math.min(v, cap);
  const SKIRT = (male ? SKIRT_M : SKIRT0).map(([y, a, b, bf]) => [y, grow(a, 42), grow(b, 28), grow(bf, 23)]);
  // the kurta falls from the widest of belly and hips
  const w = (i) => Math.max(...TORSO.slice(2).map((r) => r[i])), KURTA_T = KURTA.map(([y, a, b]) => [y, w(1) + a, w(2) + b, w(4) + b]);
  return { TORSO, SKIRT, KURTA: KURTA_T };
}

/** Elliptical radius of rest point q in a section table (with margin added to the radii): < 1 = inside. */
export function sectionDepth(tbl, q, margin = 0) {
  if (q[1] < tbl[0][0] || q[1] > tbl[tbl.length - 1][0]) return Infinity;
  let i = tbl.findIndex((l) => l[0] >= q[1]); if (i <= 0) i = 1;
  const A = tbl[i - 1], B = tbl[i], u = (q[1] - A[0]) / (B[0] - A[0] || 1);
  const a = A[1] + (B[1] - A[1]) * u + margin, back = A[2] + (B[2] - A[2]) * u + margin, front = A.at(-1) + (B.at(-1) - A.at(-1)) * u + margin;
  return Math.hypot(q[0] / a, q[2] / (q[2] > 0 ? front : back));
}

/** Push a rest-space point radially out of the torso and skirt until it sits `margin` outside. */
export function pushOutOfBody(q, margin) {
  const { TORSO, SKIRT } = shapedVolumes();
  let r = q;
  for (const tbl of [TORSO, SKIRT]) {
    const d = sectionDepth(tbl, r, margin);
    if (d < 1) r = [r[0] / Math.max(d, 0.05), r[1], r[2] / Math.max(d, 0.05)];
  }
  return r;
}
