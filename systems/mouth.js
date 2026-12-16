// Mouth: closed line or open shape with lips, teeth, tongue and interior. Expression-aware via corner lift.
import { clamp, lerp } from "../engine/math.js";
import { smoothClosed, ribbon, ellipsePts, smoothOpen } from "../engine/drawlist.js";
import { surfaceFrame, headSpace } from "./frame.js";
import { onFace } from "./eyes.js";
import { FEATURES } from "../parts/head.js";

// Viseme -> mouth parameters (Preston Blair / Rhubarb set). Smile comes from the expression layer.
export const VISEMES = {
  X: { "mouth.open": 0, "mouth.width": 1, "mouth.round": 0, "mouth.teethU": 0, "mouth.teethL": 0, "mouth.tongue": 0, "mouth.press": 0 },
  A: { "mouth.open": 0, "mouth.width": 0.95, "mouth.round": 0, "mouth.teethU": 0, "mouth.teethL": 0, "mouth.tongue": 0, "mouth.press": 1 },
  B: { "mouth.open": 0.2, "mouth.width": 1.05, "mouth.round": 0, "mouth.teethU": 0.9, "mouth.teethL": 0.7, "mouth.tongue": 0, "mouth.press": 0 },
  C: { "mouth.open": 0.4, "mouth.width": 1.15, "mouth.round": 0, "mouth.teethU": 0.8, "mouth.teethL": 0.3, "mouth.tongue": 0.1, "mouth.press": 0 },
  D: { "mouth.open": 0.78, "mouth.width": 1.08, "mouth.round": 0.15, "mouth.teethU": 0.5, "mouth.teethL": 0, "mouth.tongue": 0.25, "mouth.press": 0 },
  E: { "mouth.open": 0.55, "mouth.width": 0.72, "mouth.round": 0.8, "mouth.teethU": 0.2, "mouth.teethL": 0, "mouth.tongue": 0.15, "mouth.press": 0 },
  F: { "mouth.open": 0.28, "mouth.width": 0.5, "mouth.round": 1, "mouth.teethU": 0, "mouth.teethL": 0, "mouth.tongue": 0, "mouth.press": 0 },
  G: { "mouth.open": 0.14, "mouth.width": 1, "mouth.round": 0, "mouth.teethU": 1, "mouth.teethL": 0, "mouth.tongue": 0, "mouth.press": 0 },
  H: { "mouth.open": 0.45, "mouth.width": 0.95, "mouth.round": 0.1, "mouth.teethU": 0.6, "mouth.teethL": 0, "mouth.tongue": 1, "mouth.press": 0 },
};
export const VISEME_NAMES = Object.keys(VISEMES);

/** Mouth outline in mouth-local space. Returns { closed, line|upper/lower, hw }. */
export function mouthShape(p) {
  const o = p["mouth.open"], r = p["mouth.round"], press = p["mouth.press"];
  const sR = p["mouth.smile.R"], sL = p["mouth.smile.L"];
  const hw = 3.1 * p["mouth.width"] * (1 - 0.35 * r) * (1 - 0.12 * press) * (1 + 0.08 * Math.max(0, (sR + sL) / 2)) * (FEATURES.mouth ? 1 + r : 1); // a larger mouth rounds to an O, not to a slit
  const cR = [-hw, -sR * 3.4 + Math.max(0, -sR) * 0.6], cL = [hw, -sL * 3.4 + Math.max(0, -sL) * 0.6];
  const n = 9, vol = clamp((3.1 / hw) ** 0.7, 0.8, 2.2); // narrower mouth opens taller (volume kept)
  if (o < 0.04) {
    const line = [];
    for (let i = 0; i < n; i++) {
      const s = i / (n - 1), x = lerp(-hw, hw, s), cv = lerp(cR[1], cL[1], s);
      const dip = (0.9 - press * 0.5) * Math.sin(Math.PI * s) * (1 - Math.max(-0.6, (sR + sL) / 2) * 0.6);
      line.push([x, cv * (1 - Math.sin(Math.PI * s)) + dip + (cR[1] + cL[1]) * 0.15 * Math.sin(Math.PI * s)]);
    }
    return { closed: true, line, hw };
  }
  const upper = [], lower = [];
  for (let i = 0; i < n; i++) {
    const s = i / (n - 1), x = lerp(-hw, hw, s), cv = lerp(cR[1], cL[1], s), e = 1 - (2 * s - 1) ** 2;
    const bowl = Math.pow(Math.max(e, 0), 0.75 - 0.35 * r);
    upper.push([x, cv * (1 - e) - o * vol * (1.6 + 2.4 * r) * bowl + (cR[1] + cL[1]) * 0.25 * e]);
    lower.push([x, cv * (1 - e) + o * vol * (9 + 3 * r) * bowl + (cR[1] + cL[1]) * 0.1 * e]);
  }
  return { closed: false, upper, lower, hw };
}

export function drawMouth(ctx) {
  const { pose: p, P, pal, k } = ctx, hs = headSpace(ctx);
  // reference mouth: small, centre at y 34.5 (rig head-local y = sheet y + 6), 0.8 right of the face centre
  const fr = surfaceFrame([0.8, 40.5, 44.5], [0, 0.12, 1]);
  const vis = hs.facing(fr.n);
  if (vis < 0.05) return;
  const z = hs.toScreen(fr.pos)[2] + 1, mw = FEATURES.mouth ?? 1, map = (pts) => onFace(hs, fr, mw === 1 ? pts : pts.map(([u, v]) => [u * mw, v * (v > 0 ? (1 + mw) / 2 : mw)]) /* full growth downward would run into the chin */, 0), op = clamp((vis - 0.05) / 0.2);
  const sh = mouthShape(p);
  if (sh.closed && FEATURES.mouth) {
    // a drawn lip line: the corners carry the expression
    const w = p["mouth.press"], n = sh.line.length - 1;
    P.path("mouth.line", ribbon(map(sh.line), sh.line.map((_, i) => (0.35 + (0.75 + 0.3 * w) * Math.sin((Math.PI * i) / n)) * k)), { fill: pal.mouthLine, z, parent: "head", opacity: op });
  } else if (sh.closed) {
    // rest: soft tonal lens (the reference mouth is a small rounded, faintly open mark) plus the lip line
    // taller tonal oval with a faint dark core: reads as "a little open" like the reference
    // facereview 2026-12-14: lens 8 -> 10.4 tall, raised 1.2 (mouth_h 0.071 -> 0.100, ref 0.132)
    const lens = ellipsePts(0, -0.8, sh.hw * 0.7 * (1 - 0.5 * p["mouth.press"]), 5.2 * (1 - 0.8 * p["mouth.press"]), 14);
    P.path("mouth.rest", smoothClosed(map(lens), 1), { fill: pal.mouthRest || "#CCA093", z: z - 0.01, parent: "head", opacity: op });
    P.path("mouth.restCore", smoothClosed(map(ellipsePts(0, -0.4, sh.hw * 0.4, 2.8, 12)), 1), { fill: pal.mouthInside, z: z - 0.005, parent: "head", opacity: 0.35 * (1 - p["mouth.press"]) * op });
    const showLine = p["mouth.press"] > 0.15 || Math.abs(p["mouth.smile.R"] + p["mouth.smile.L"]) > 0.2;
    P.path("mouth.line", ribbon(map(sh.line), sh.line.map((_, i) => (i === 0 || i === sh.line.length - 1 ? 0.15 : 0.6 - 0.2 * Math.abs(i / 4 - 1)) * k)), { fill: pal.skinLine, z, parent: "head", opacity: (showLine ? 0.9 : 0) * op });
  } else {
    const outline = map(sh.upper.concat(sh.lower.slice().reverse()));
    const d = smoothClosed(outline, 0.75);
    P.clip("mouth.clip", d, "head");
    P.path("mouth.interior", d, { fill: pal.mouthInside, stroke: pal.mouthLine, sw: 0.9 * k, z, parent: "head", opacity: op });
    const o = p["mouth.open"], low = Math.max(...sh.lower.map((q) => q[1])), up = Math.min(...sh.upper.map((q) => q[1]));
    const tongueUp = clamp((p["mouth.tongue"] - 0.6) / 0.4);
    if (o > 0.12 || p["mouth.tongue"] > 0.2) {
      const ty = lerp(low - 1.2, up + 4.5, tongueUp);
      P.path("mouth.tongue", smoothClosed(map(ellipsePts(0, ty, sh.hw * 0.62, 2.5 + o * 3.5, 14)), 1), { fill: pal.tongue, z: z + 0.01, parent: "head", clip: "mouth.clip", opacity: op });
    }
    if (p["mouth.teethU"] > 0.05) {
      const t = sh.upper.map(([x, y]) => [x, y + 2.6 * p["mouth.teethU"]]);
      P.path("mouth.teethU", smoothClosed(map(sh.upper.map(([x, y]) => [x, y - 2]).concat(t.reverse())), 0.6), { fill: pal.teeth, z: z + 0.02, parent: "head", clip: "mouth.clip", opacity: op });
    }
    if (p["mouth.teethL"] > 0.05) {
      const t = sh.lower.map(([x, y]) => [x * 0.85, y - 2.0 * p["mouth.teethL"]]);
      P.path("mouth.teethL", smoothClosed(map(sh.lower.map(([x, y]) => [x, y + 2]).concat(t.reverse())), 0.6), { fill: pal.teeth, z: z + 0.02, parent: "head", clip: "mouth.clip", opacity: op });
    }
  }
  // lower-lip shade under the mouth
  const lowY = sh.closed ? 5.4 : Math.max(...sh.lower.map((q) => q[1])) + 2.6;
  const lip = [[-sh.hw * 0.35, lowY], [0, lowY + 0.5], [sh.hw * 0.35, lowY]];
  P.path("mouth.lip", smoothOpen(map(lip)), { fill: "none", stroke: pal.skinLine, sw: 0.7 * k, z: z - 0.01, parent: "head", opacity: 0.45 * op });
}
