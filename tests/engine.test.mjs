import { test } from "node:test";
import assert from "node:assert/strict";
import { zara } from "./helpers.mjs";
import { solveTwoBone } from "../engine/ik.js";
import { bakeLag, pushOutSphere } from "../engine/physics.js";
import { createScene, mouthAt, exprAt } from "../engine/scene.js";
import { blinkValue, planAutopilot } from "../engine/autopilot.js";
import { VISEMES } from "../systems/mouth.js";
import { dist2 } from "../engine/math.js";
import { skeleton, LIMITS } from "../systems/body.js";
import { defaultPose } from "../engine/pose.js";

const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test("IK: reachable target is hit, bones keep length", () => {
  const r = solveTwoBone([0, 0, 0], [60, 80, 10], 95, 88, [0, 0, -1]);
  assert.ok(r.reached && D(r.end, [60, 80, 10]) < 1e-6);
  assert.ok(Math.abs(D([0, 0, 0], r.mid) - 95) < 1e-6 && Math.abs(D(r.mid, r.end) - 88) < 1e-6);
});
test("IK: unreachable target is reported, not silently accepted", () => {
  const r = solveTwoBone([0, 0, 0], [0, 400, 0], 95, 88, [0, 0, -1]);
  assert.equal(r.reached, false); assert.equal(r.clampedBy, "reach");
  assert.ok(Math.abs(D([0, 0, 0], r.end) - 183) < 1e-3);
  const sk = skeleton({ ...defaultPose(), "arm.L.y": 300 });
  assert.ok(sk.diag.some((m) => m.includes("arm.L")));
});
test("IK: joint limits enforced", () => {
  const r = solveTwoBone([0, 0, 0], [1, 2, 0], 95, 88, [0, 0, -1], LIMITS.elbow);
  assert.ok(r.bend <= LIMITS.elbow.maxBend + 1e-6); assert.equal(r.clampedBy, "bend");
});

test("physics: spring lags a step, settles, and is pure in t", () => {
  const s = bakeLag((t) => [t < 1 ? 0 : 50, 0, 0], { duration: 4 });
  assert.ok(Math.abs(s(1.05)[0]) > 5, "lags behind the step");
  assert.ok(Math.abs(s(3.9)[0]) < 1, "settles");
  assert.deepEqual(s(2.345), s(2.345));
});
test("physics: collision pushes points out of the shoulder sphere", () => {
  const p = pushOutSphere([1, 0, 0], [0, 0, 0], 10);
  assert.ok(Math.hypot(...p) >= 10 - 1e-9);
});

test("blinks: all types start and end open, natural reaches closed", () => {
  for (const t of ["natural", "half", "double", "long"]) { assert.equal(blinkValue(t, 0), 0); assert.equal(blinkValue(t, 5), 0); }
  assert.ok(blinkValue("natural", 0.08) > 0.95);
  assert.ok(blinkValue("half", 0.1) < 0.6);
  const plan = planAutopilot(7, 20);
  assert.ok(plan.blinks.length >= 3 && plan.blinks.length <= 12, `${plan.blinks.length} blinks in 20 s`);
  assert.deepEqual(planAutopilot(7, 20), plan);
});

test("visemes: cue lookup and smooth transitions (no pops)", () => {
  const cues = [{ start: 0, end: 0.1, value: "A" }, { start: 0.1, end: 0.25, value: "D" }, { start: 0.25, end: 0.4, value: "E" }];
  assert.deepEqual(mouthAt(cues, 0.17), { ...VISEMES.D, ...mouthAt(cues, 0.17) });
  for (let t = 0; t < 0.5; t += 1 / 240) assert.ok(Math.abs(mouthAt(cues, t)["mouth.open"] - mouthAt(cues, t + 1 / 240)["mouth.open"]) < 0.35, `jump at ${t}`);
  assert.equal(mouthAt(cues, 1)["mouth.open"], VISEMES.X["mouth.open"]);
});

test("expression track: blends from current state", () => {
  const ev = [{ at: 0, name: "happy", intensity: 1, dur: 0.01 }, { at: 1, name: "sad", intensity: 1, dur: 0.5 }];
  const mid = exprAt(ev, 1.25)["mouth.smile.L"];
  assert.ok(mid < 0.75 && mid > -0.55);
});

function demoScene() {
  const sc = createScene({ duration: 4, fps: 24 }).addCharacter(zara(), { seed: 3 });
  sc.setExpression("zara_001", "happy", 1, 0.3, { at: 0.5 }).gesture("zara_001", "wave", { at: 1, duration: 2 }).setViseme("zara_001", "D", 0.2, { at: 1.2 });
  return sc;
}
test("scene: poseAt deterministic and seekable", () => {
  const a = demoScene(), b = demoScene();
  for (const t of [3.1, 0.2, 1.7, 3.1]) assert.deepEqual(a.poseAt("zara_001", t), b.poseAt("zara_001", t));
  const seq = [0, 1, 2, 3].map((t) => JSON.stringify(a.drawAt(t)[0].items)), rev = [3, 2, 1, 0].map((t) => JSON.stringify(b.drawAt(t)[0].items)).reverse();
  assert.deepEqual(seq, rev);
});
test("scene: priority — dialogue mouth beats expression mouth; gesture drives the hand", () => {
  const sc = demoScene(), p = sc.poseAt("zara_001", 1.3);
  assert.ok(Math.abs(p["mouth.open"] - VISEMES.D["mouth.open"]) < 0.05);
  assert.equal(p["hand.L.pose"], "wave");
});
test("scene: unknown names are rejected", () => {
  const sc = demoScene();
  assert.throws(() => sc.setExpression("zara_001", "zzz"));
  assert.throws(() => sc.setViseme("zara_001", "Q"));
  assert.throws(() => sc.gesture("zara_001", "dance"));
  assert.throws(() => sc.key("zara_001", "nope.key", [[0, 1]]));
});
test("scene: hair lags behind a fast head turn then settles", () => {
  const sc = createScene({ duration: 4 }).addCharacter(zara(), { seed: 1, autopilot: { saccades: false } });
  sc.key("zara_001", "body.yaw", [[0, 0], [1, 0], [1.3, 60], [4, 60]]).bake();
  const lag = (t) => Math.hypot(...sc.physAt("zara_001", t).hair("side.L") ?? [0, 0, 0]);
  const names = Object.keys(zara().anchors(defaultPose())).filter((n) => n !== "hem");
  const mag = (t) => Math.max(...names.map((n) => Math.hypot(...sc.physAt("zara_001", t).hair(n))));
  assert.ok(mag(1.35) > 1, `hair moves during the turn (${mag(1.35)})`);
  assert.ok(mag(3.9) < mag(1.35), "and settles afterwards");
});
test("every pose key has a numeric default (a stray // comment once dropped defs)", () => {
  for (const [k, v] of Object.entries(defaultPose())) if (typeof v !== "string") assert.ok(Number.isFinite(v), `${k} = ${v}`);
  const sk = skeleton(defaultPose());
  for (const j of ["wristL", "wristR", "elbowL", "ankleL"]) assert.ok(sk[j].every(Number.isFinite), j);
});

test("two characters with different shape sliders keep their own shape in one scene", async () => {
  const { createCharacter } = await import("../engine/character.js");
  const { spec, palette } = await import("./helpers.mjs");
  const wide = createCharacter({ ...spec, id: "wide", shape: { ...spec.shape, weight: 1.5, hips: 1.4 } }, palette);
  const thin = createCharacter({ ...spec, id: "thin", shape: { ...spec.shape, weight: 0.75, hips: 0.8 } }, palette);
  const width = (c) => { const xs = c.draw({}, {}).items.filter((i) => i.id.endsWith(".skirt")).flatMap((i) => (i.d.match(/-?\d+(\.\d+)?/g) || []).filter((_, k) => k % 2 === 0).map(Number)); return Math.max(...xs) - Math.min(...xs); };
  const w1 = width(wide), t1 = width(thin), w2 = width(wide);
  assert.ok(w1 > t1 + 5, `wide ${w1} vs thin ${t1}`);
  assert.equal(w1, w2, "drawing the other character in between must not change this one");
});

test("hair tables are per character (head.json) and do not leak to others", async () => {
  const { createCharacter } = await import("../engine/character.js");
  const { spec, palette } = await import("./helpers.mjs");
  const short = { ...spec, id: "short", head: { ...spec.head, curtain: [[-62, 0, -20, -20], [-50, 40, 20, -55], [-20, 61, 30, -64], [10, 63, 18, -66], [40, 58, -6, -60]] } };
  const lowest = (c) => Math.max(...c.draw({}, {}).items.filter((i) => i.id.includes("hair.curtain")).flatMap((i) => (i.d.match(/-?\d+(\.\d+)?/g) || []).filter((_, k) => k % 2 === 1).map(Number)));
  const z = createCharacter(spec, palette), s = createCharacter(short, palette);
  const z1 = lowest(z), s1 = lowest(s), z2 = lowest(z);
  assert.ok(s1 < z1 - 20, `short hair ends at ${s1}, long at ${z1}`);
  assert.equal(z1, z2);
});

test("face shape is per character (head.json) and does not leak to others", async () => {
  const { createCharacter } = await import("../engine/character.js");
  const { spec, palette } = await import("./helpers.mjs");
  const wide = { ...spec, id: "wide", head: { ...spec.head, face: spec.head.face.map(([y, w, ...r]) => [y * 1.1, w * 1.15, ...r]) } };
  const svg = (c) => JSON.stringify(c.draw({}, {}).items);
  const z = createCharacter(spec, palette), w = createCharacter(wide, palette);
  const z1 = svg(z), w1 = svg(w), z2 = svg(z);
  assert.notEqual(w1, z1);
  assert.equal(z1, z2);
});

test("outfit: zara (no spec.outfit object) renders byte-identical to the uniform baseline", async () => {
  const { createHash } = await import("node:crypto");
  const { toSvg } = await import("../adapters/svg/svg.js");
  const h = (y) => createHash("sha1").update(toSvg([zara().draw({ "body.yaw": y })])).digest("hex");
  assert.equal(h(0), "f0153d0fcaa75f085cf0b0a1db9a19f1f6b25b02");
  assert.equal(h(90), "7f1bc337ac73fb00b1838b0f0bab49bb57c3dfa6");
});
test("outfit: cardigan + pants + no tie renders without NaN and differs from the uniform", async () => {
  const { toSvg } = await import("../adapters/svg/svg.js");
  const { createCharacter } = await import("../engine/character.js");
  const { spec, palette } = await import("./helpers.mjs");
  const c = createCharacter({ ...spec, outfit: { top: "cardigan", bottom: "pants", tie: false } }, palette, { id: "zara_001" });
  for (const y of [0, 40]) {
    const r = c.draw({ "body.yaw": y }), svg = toSvg([r]);
    assert.ok(!svg.includes("NaN"));
    assert.notEqual(svg, toSvg([zara().draw({ "body.yaw": y })]));
    assert.ok(!r.items.some((i) => i.id?.includes("tie")) && r.items.some((i) => i.id?.includes("pants")));
  }
});

test("scene: hair physics uses the character's own hair, whoever was drawn last", async () => {
  const { createCharacter } = await import("../engine/character.js");
  const { loadCharacter } = await import("../tools/character.mjs");
  const make = (id) => { const { spec, palette } = loadCharacter(id); return createCharacter(spec, palette, { id }); };
  const tip = (last, ...ids) => {
    const s = createScene({ duration: 2, fps: 24 });
    for (const id of ids) s.addCharacter(make(id), { seed: 3 }).key(id, "body.yaw", [[0, 0], [0.5, 60]]);
    make(last).draw({});
    return s.bake().physAt("mira", 0.6).hair("curtainC.5");
  };
  const own = tip("mira", "mira");
  assert.ok(Math.hypot(...own) > 0.5);
  assert.deepEqual(tip("sana", "mira"), own);
  assert.deepEqual(tip("mira", "zara", "mira"), own);
});
