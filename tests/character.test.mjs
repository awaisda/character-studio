import { test } from "node:test";
import assert from "node:assert/strict";
import { zara, spec, palette, paths } from "./helpers.mjs";
import { validateDrawList } from "../engine/drawlist.js";
import { defaultPose, clampPose, compose, SCHEMA } from "../engine/pose.js";
import { EXPRESSION_NAMES, expressionParams } from "../systems/expressions.js";
import { VISEME_NAMES } from "../systems/mouth.js";
import { HAND_POSE_NAMES } from "../systems/hands.js";

const REQUIRED = ["face", "eyeL.sclera", "eyeR.sclera", "eyeL.pupil", "eyeR.iris", "browL", "browR", "mouth.line", "hair.shell", "hair.curtain", "hair.fringe0", "hair.side0", "hair.side2", "vest", "shirt", "sleeveL", "sleeveR", "armL", "armR", "legL", "legR", "sockL", "sockR", "skirt", "tie", "shoeL", "shoeR", "handL.palm", "handR.index", "handR.thumb", "neck"];

test("spec and palette: uniform colours from the imgzara2 reference", () => {
  assert.equal(spec.id, "zara_001");
  const want = { skin: "#FBD8C2", hair: "#3E3A3A", iris: "#3B2620", eyeHighlight: "#FFFFFF", vest: "#EFE2BC", shirt: "#FBFBF8", tie: "#6FA9D8", skirt: "#5E626C", socks: "#26262B", shoes: "#6E3B2C" };
  for (const [k, v] of Object.entries(want)) assert.equal(palette[k]?.toUpperCase(), v, k);
});

test("required layers exist with stable ids across frames", () => {
  const a = paths(zara().draw({}, {})).map((i) => i.id), b = paths(zara().draw({ "head.pitch": 6, "body.breath": 1, "arm.L.z": 20 }, {})).map((i) => i.id);
  for (const r of REQUIRED) assert.ok(a.some((id) => id === `zara_001.${r}` || id.startsWith(`zara_001.${r}.`)), `missing ${r}`);
  assert.deepEqual([...a].sort(), [...b].sort(), "same layer ids when only motion changes");
});

test("DrawList valid in every view, expression, viseme and hand pose", () => {
  const poses = [];
  for (const y of [0, 30, 45, 90, 135, 180, -90]) poses.push({ "body.yaw": y });
  for (const y of [-60, 60]) poses.push({ "head.yaw": y, "head.pitch": 20, "head.roll": -15 });
  for (const e of EXPRESSION_NAMES) poses.push(expressionParams(e));
  for (const v of VISEME_NAMES) poses.push({ "mouth.open": 1 });
  for (const h of HAND_POSE_NAMES) poses.push({ "hand.L.pose": h, "hand.R.pose": h, "hand.R.roll": 90 });
  poses.forEach((p, i) => {
    const r = zara(`t${i}`).draw(p, {});
    assert.deepEqual(validateDrawList(r.items), [], `pose ${i}`);
    assert.ok(paths(r).length < 700, "node budget");
  });
});

test("pupils and irises are clipped to the sclera (cannot leave the eye)", () => {
  for (const g of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) {
    const r = zara().draw({ "gaze.x": g[0] * 3, "gaze.y": g[1] * 3 }, {});
    for (const it of paths(r).filter((i) => /eye[LR]\.(iris|pupil|hl\d)$/.test(i.id))) assert.match(String(it.clip), /eye[LR]\.clip$/, it.id);
  }
});

test("pose schema clamps out-of-range values and reports them", () => {
  const { pose, corrections } = (() => { const p = { ...defaultPose(), "head.yaw": 500, "eye.open.L": -3 }; const c = clampPose(p); return { pose: p, corrections: c }; })();
  assert.ok(pose["head.yaw"] <= SCHEMA["head.yaw"][2]);
  assert.ok(pose["eye.open.L"] >= SCHEMA["eye.open.L"][1]);
  assert.ok(corrections.length >= 2);
});

test("compose: higher priority overrides lower; additive adds", () => {
  const p = compose(defaultPose(), [
    { priority: 7, mode: "override", weight: 1, pose: { "head.yaw": 10 } },
    { priority: 2, mode: "override", weight: 1, pose: { "head.yaw": 40 } },
    { priority: 6, mode: "additive", weight: 1, pose: { "head.pitch": 3 } },
  ]);
  assert.equal(p["head.yaw"], 40);
  assert.equal(p["head.pitch"], SCHEMA["head.pitch"][0] + 3);
});

test("expressions: 20 presets, intensity interpolates linearly", () => {
  assert.equal(EXPRESSION_NAMES.length, 20);
  const half = expressionParams("happy", 0.5), full = expressionParams("happy", 1), none = expressionParams("happy", 0);
  for (const k in full) assert.ok(Math.abs(half[k] - (none[k] + full[k]) / 2) < 1e-9, k);
  assert.throws(() => expressionParams("nope"));
});

test("proportions: about 7.9 heads tall from the chin (accept 7.6-8.2)", () => {
  const L = zara().landmarks(defaultPose());
  assert.ok(L.heightHeads > 7.6 && L.heightHeads < 8.2, `heightHeads ${L.heightHeads}`);
});

test("draw is deterministic", () => {
  const p = { "body.yaw": 33, "mouth.open": 0.4, "hand.R.pose": "peace" };
  assert.equal(JSON.stringify(zara().draw(p, {}).items), JSON.stringify(zara().draw(p, {}).items));
});

test("face opening clip never jumps to the back of the head near profile (walk t=1.3 spike)", async () => {
  const { headParts, useHead } = await import("../parts/head.js");
  useHead(spec.head);
  let prev = null;
  for (let yaw = 80; yaw <= 100; yaw += 2) {
    const xs = headParts(yaw, palette).find((o) => o.id === "face").clip.match(/-?\d+(\.\d+)?/g).map(Number).filter((_, i) => i % 2 === 0);
    const lo = Math.min(...xs);
    if (prev !== null) assert.ok(Math.abs(lo - prev) < 5, `clip min x jumps ${prev} -> ${lo} at yaw ${yaw}`);
    prev = lo;
  }
});
