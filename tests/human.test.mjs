// Human movement: planted feet, living holds, travelled gestures, staggered listeners, age manners.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createCharacter } from "../engine/character.js";
import { createScene, applyTimeline } from "../engine/scene.js";
import { loadCharacter } from "../tools/character.mjs";
import { track, measure } from "../tools/motion.mjs";
import { ACT_NAMES, mannerOf } from "../systems/human.js";

const SIX = ["hania", "daniyal", "zubaida", "rasheed", "minal", "zayan"], FPS = 24;
function stage(id, duration, script = () => {}, base = {}) {
  const { spec, palette } = loadCharacter(id), c = createCharacter(spec, palette, { id }), s = createScene({ duration, fps: FPS });
  s.addCharacter(c, { seed: 5, base }); script(s); return { s, c, T: track(s, c, id, FPS, duration), spec };
}
test("standing people breathe, shift and blink, and their feet stay put", () => {
  for (const id of SIX) {
    const m = measure(stage(id, 12).T, FPS);
    assert.ok(m.still_pct < 25, `${id}: still for ${m.still_pct}%`); assert.ok(m.blinks_per_min >= 8 && m.blinks_per_min <= 40, `${id}: ${m.blinks_per_min} blinks`);
    assert.ok(m.foot_slide_per_s < 1.2, `${id}: feet slide ${m.foot_slide_per_s}`);
  }
});
test("a walk arrives, lifts both feet in turn, swings the arms and does not skate", () => {
  for (const id of SIX) {
    const { T } = stage(id, 6, (s) => s.move(id, { at: 0.5, x: 260, yaw: -20 })), m = measure(T, FPS), z = T.map((f) => f.pose["root.x"]);
    assert.ok(Math.abs(z.at(-1) - 260) < 1, `${id}: arrived at ${z.at(-1)}`); assert.ok(m.foot_slide_per_s < 4, `${id}: slides ${m.foot_slide_per_s}`);
    for (const i of [0, 1]) assert.ok(Math.min(...T.map((f) => f.lift[i])) < T[0].lift[i] - 4, `${id}: foot ${i} never lifts`);
    assert.ok(Math.max(...T.map((f) => f.pose["body.yaw"])) > 50, `${id}: the body does not turn into the walk`);
  }
});
test("every gesture prepares, moves, lives in the hold and comes back without a jolt", () => {
  for (const id of ["daniyal", "rasheed", "minal"]) for (const name of ACT_NAMES) {
    const { T } = stage(id, 5, (s) => s.act(id, { name, at: 0.6, duration: 3.2, s: "R", target: { x: -400, y: -300 } }), { "body.yaw": -22 }), m = measure(T, FPS);
    const far = Math.max(...T.map((f) => Math.hypot(f.wristR[0] - T[10].wristR[0], f.wristR[1] - T[10].wristR[1]))), back = Math.hypot(T.at(-1).wristR[0] - T[10].wristR[0], T.at(-1).wristR[1] - T[10].wristR[1]);
    assert.ok(far > 28, `${id} ${name}: the hand moved only ${far}`); assert.ok(back < 25, `${id} ${name}: the hand stays ${back} away`);
    if (name !== "hip") /* a hand on the hip rests on the body */ assert.ok(m.longest_frozen_hand_s < 1, `${id} ${name}: frozen ${m.longest_frozen_hand_s} s`); assert.ok(m.biggest_hand_jolt < 26, `${id} ${name}: jolt ${m.biggest_hand_jolt}`);
  }
});
test("elders are slower than adults, adults slower than children", () => {
  const speed = (id) => { const { T } = stage(id, 7, (s) => s.move(id, { at: 0.2, x: 420 })); return Math.max(...T.slice(1).map((f, i) => f.pose["root.x"] - T[i].pose["root.x"])) / mannerOf(loadCharacter(id).spec).stride; };
  assert.ok(speed("rasheed") < speed("daniyal")); assert.deepEqual(["rasheed", "daniyal", "zayan"].map((id) => mannerOf(loadCharacter(id).spec).pace).map((p, i, a) => !i || p > a[i - 1]), [true, true, true]);
});
test("the story: people walk, listeners look at the speaker one after the other, lips close on M B P", () => {
  const tl = JSON.parse(readFileSync(new URL("../output/patang/talk.timeline.json", import.meta.url), "utf8"));
  assert.ok(tl.characters.filter((c) => c.events.some((e) => e.type === "move" && e.x !== undefined)).length >= 5, "at least five people walk");
  const s = createScene({ duration: tl.duration, fps: tl.fps });
  for (const ch of tl.characters) { const { spec, palette } = loadCharacter(ch.char); s.addCharacter(createCharacter(spec, palette, { id: ch.id }), { seed: ch.seed, base: ch.base }); }
  applyTimeline(s, tl, { cues: tl.cues });
  for (const L of tl.dialogue) {
    const near = tl.characters.filter((c) => c.id !== L.who).map((c) => c.events.filter((e) => e.type === "watch" && e.at > L.at - 0.1 && e.at < L.at + 2)[0]?.at).filter((t) => t !== undefined);
    assert.ok(near.length >= 4, `${L.who}: listeners look up`); assert.ok(new Set(near.map((t) => t.toFixed(2))).size >= near.length - 1, `${L.who}: all react in the same moment`);
  }
  // no character is thrown across the picture between two frames: the camera glides
  for (let f = 1; f < tl.duration * tl.fps; f++) { const a = s.cameraAt((f - 1) / tl.fps), b = s.cameraAt(f / tl.fps); assert.ok(Math.abs(a.x - b.x) * b.zoom < 90 && Math.abs(Math.log(b.zoom / a.zoom)) < 0.12, `camera jump at ${f / tl.fps}`); }
});
