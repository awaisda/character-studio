// Movement in numbers: how still, how sudden and how planted the people of a timeline are. usage: node tools/motion.mjs <timeline.json>
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { createCharacter } from "../engine/character.js";
import { createScene, applyTimeline } from "../engine/scene.js";
import { mv, rotY } from "../engine/math.js";
import { loadCharacter } from "./character.mjs";

/** World points of one character at every frame: { wristL, wristR, head, chest, ankleL, ankleR, pose }. */
export function track(scene, character, id, fps, duration) {
  return Array.from({ length: Math.floor(duration * fps) }, (_, f) => {
    const pose = scene.poseAt(id, f / fps), { skel, p } = character.setup(pose), M = rotY(p["body.yaw"]), k = character.spec.shape?.size ?? 1;
    const W = (q) => { const r = mv(M, q); return [r[0] * k + p["root.x"], r[1] * k + p["root.y"], r[2] * k]; };
    return { wristL: W(skel.wristL), wristR: W(skel.wristR), head: W(skel.head.center), chest: W(skel.chest), ankleL: W(skel.ankleL), ankleR: W(skel.ankleR), lift: [skel.ankleL[1], skel.ankleR[1]], shoulder: [W(skel.shoulderL), W(skel.shoulderR)], pose };
  });
}
const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function measure(T, fps) {
  let still = 0, frozen = 0, run = 0, jolt = 0, slide = 0, slideN = 0, walked = 0, blinks = 0;
  for (let f = 1; f < T.length; f++) {
    const a = T[f - 1], b = T[f];
    if (["head", "chest", "wristL", "wristR"].every((k) => d(a[k], b[k]) < 0.12)) still++;
    // a raised hand that stays on one spot
    const up = ["L", "R"].map((s, i) => b[`wrist${s}`][1] < b.shoulder[i][1] + 130 * (b.shoulder[i][1] / -420)), hold = ["L", "R"].some((s, i) => up[i] && d(a[`wrist${s}`], b[`wrist${s}`]) < 0.25);
    run = hold ? run + 1 : 0; frozen = Math.max(frozen, run);
    if (f > 1) for (const k of ["wristL", "wristR"]) jolt = Math.max(jolt, Math.abs(d(a[k], b[k]) - d(T[f - 2][k], a[k])));
    // at every moment one flat foot carries the weight and must not travel (a foot that rolls over heel or toe moves its ankle)
    const flat = ["L", "R"].filter((s) => Math.abs(b.pose[`foot.${s}.pitch`]) < 0.5 && Math.abs(a.pose[`foot.${s}.pitch`]) < 0.5);
    if (flat.length) { slide += Math.min(...flat.map((s) => (flat.length < 2 && b.lift[s === "L" ? 0 : 1] < Math.max(...b.lift) - 1 ? 0 : Math.abs(a[`ankle${s}`][0] - b[`ankle${s}`][0])))); slideN++; }
    walked += Math.abs(b.pose["root.x"] - a.pose["root.x"]);
    if (a.pose["eye.blink"] < 0.5 && b.pose["eye.blink"] >= 0.5) blinks++;
  }
  return { still_pct: +(100 * still / T.length).toFixed(1), longest_frozen_hand_s: +(frozen / fps).toFixed(2), biggest_hand_jolt: +jolt.toFixed(1), foot_slide_per_s: +(slide / Math.max(1, slideN) * fps).toFixed(2), walked: Math.round(walked), blinks_per_min: +(blinks / T.length * fps * 60).toFixed(1) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const tl = JSON.parse(readFileSync(process.argv[2], "utf8")), scene = createScene({ duration: tl.duration, fps: tl.fps }), cast = [];
  for (const ch of tl.characters) { const { spec, palette } = loadCharacter(ch.char), c = createCharacter(spec, palette, { id: ch.id }); cast.push([ch.id, c]); scene.addCharacter(c, { seed: ch.seed, base: ch.base || {} }); }
  applyTimeline(scene, tl, { cues: tl.cues });
  console.table(Object.fromEntries(cast.map(([id, c]) => [id, measure(track(scene, c, id, tl.fps, tl.duration), tl.fps)])));
}
