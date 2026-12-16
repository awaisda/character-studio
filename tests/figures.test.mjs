// The six figures: each fault named in the order (open resting mouth, missing fingers, empty profile, false labels, thin neck, tube limbs, open lips on M/B/P) has its own check.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createCharacter } from "../engine/character.js";
import { createScene, applyTimeline } from "../engine/scene.js";
import { validateDrawList } from "../engine/drawlist.js";
import { GESTURES } from "../systems/gestures.js";
import { VISEMES, mouthShape } from "../systems/mouth.js";
import { EXPRESSION_NAMES, expressionParams } from "../systems/expressions.js";
import { defaultPose } from "../engine/pose.js";
import { handBasis } from "../systems/hands.js";
import { FIGURES } from "../systems/figure.js";
import { garments } from "../tools/garments.mjs";
import { loadCharacter } from "../tools/character.mjs";

const IDS = ["hania", "daniyal", "zubaida", "rasheed", "minal", "zayan"], zero = { x: 0, y: 0, zoom: 1, cx: 0, cy: 0 };
const make = (id) => { const { spec, palette } = loadCharacter(id, {}); return { spec, palette, c: createCharacter(spec, palette, { id }) }; };
const nums = (d) => { const n = d.match(/-?\d+(\.\d+)?/g).map(Number); return n.flatMap((x, i) => (i % 2 ? [] : [[x, n[i + 1]]])); };
const draw = (c, pose = {}) => c.draw(pose, { camera: zero });
const item = (r, id) => r.items.find((i) => i.kind === "path" && i.id.slice(i.id.indexOf(".") + 1) === id);

test("figures: every side, expression and gesture draws without bad geometry or out-of-reach limbs", () => {
  for (const id of IDS) {
    const { c } = make(id), poses = [];
    for (let y = -180; y < 180; y += 30) poses.push({ "body.yaw": y });
    for (const e of EXPRESSION_NAMES) poses.push(expressionParams(e));
    for (const g in GESTURES) { c.setup({}); for (const u of [0.1, 0.5, 0.9]) poses.push(GESTURES[g]({ u, t: u * 2 })); }
    for (const p of poses) { const r = draw(c, p), at = `${id} ${JSON.stringify(p).slice(0, 80)}`; assert.deepEqual(validateDrawList(r.items), [], at); assert.deepEqual(r.diag.filter((d) => !/body.yaw/.test(d)), [], at); }
  }
});
test("figures: the mouth is closed at rest and on M, B, P, and open on AA", () => {
  for (const p of [defaultPose(), { ...defaultPose(), ...expressionParams("neutral") }, { ...defaultPose(), ...VISEMES.A }, { ...defaultPose(), ...VISEMES.X }]) assert.equal(mouthShape(p).closed, true);
  assert.equal(mouthShape({ ...defaultPose(), ...VISEMES.D }).closed, false);
});
test("figures: a profile keeps its eye, nose and mouth, and the mouth goes when the face has turned away", () => {
  for (const id of IDS) for (const y of [90, -90]) {
    const ids = draw(make(id).c, { "body.yaw": y }).items.filter((i) => i.opacity === undefined || i.opacity > 0.4).map((i) => i.id).join(" ");
    for (const part of ["mouth", "nose", "eye"]) assert.match(ids, new RegExp(part), `${id} ${y}: ${part}`);
    assert.doesNotMatch(draw(make(id).c, { "body.yaw": y * 1.3 }).items.map((i) => i.id).join(" "), /mouth/, id);
  }
});
test("figures: an open hand shows five fingertips", () => {
  for (const id of IDS) {
    const { c } = make(id), pose = { "arm.R.x": -28, "arm.R.y": -150, "arm.R.z": 18, "arm.R.elbowOut": 0.6, "hand.R.pose": "open", "hand.R.roll": -80 }, q = c.setup(pose, zero), wrist = q.toScreen(q.skel.wristR);
    const r = draw(c, pose), hand = r.items.filter((i) => i.kind === "path" && /\.handR/.test(i.id) && i.fill).sort((a, b) => b.d.length - a.d.length)[0];
    const D = nums(hand.d).map(([x, y]) => Math.hypot(x - wrist[0], y - wrist[1])), n = D.length, size = Math.max(...D);
    let tips = 0; // a tip: the farthest point on its stretch, with a clear drop on both sides
    for (let i = 0; i < n; i++) {
      const fall = (s) => { for (let j = 1; j < n; j++) { const v = D[(i + s * j + n) % n]; if (v > D[i] || (v === D[i] && s < 0)) return false; if (v < D[i] - size * 0.06) return true; } return false; };
      if (D[i] > size * 0.4 && fall(1) && fall(-1)) tips++;
    }
    assert.equal(tips, 5, `${id}: ${tips} fingertips`);
  }
});
test("figures: labels name the garments that are drawn", () => {
  const want = { hania: ["Kurta (border)", "Dupatta", "Trousers", "Loafers"], daniyal: ["Shirt", "Trousers", "Loafers"], zubaida: ["Kurta", "Open cardigan", "Shalwar", "Loafers"], rasheed: ["Kurta", "Waistcoat", "Shalwar", "Loafers"], minal: ["Frock", "Knee socks", "Loafers"], zayan: ["T-shirt (striped)", "Shorts", "Ankle socks", "Sneakers"] };
  for (const id of IDS) { const { c, spec } = make(id); assert.deepEqual(garments(draw(c).items, spec.outfit, spec.figure).map((g) => g.name), want[id], id); }
});
test("figures: the neck is short and not thin, arms and legs are no tubes", () => {
  for (const id of IDS) {
    const r = draw(make(id).c), box = (i) => { const q = nums(i.d), X = q.map((p) => p[0]), Y = q.map((p) => p[1]); return { w: Math.max(...X) - Math.min(...X), top: Math.min(...Y), bottom: Math.max(...Y) }; };
    const face = box(item(r, "face")), top = box(item(r, "top")), L = nums(item(r, "neck.sideL").d), Q = nums(item(r, "neck.sideR").d), mid = Math.floor(L.length / 2);
    assert.ok((top.top - face.bottom) / (face.bottom - face.top) < 0.2, `${id}: neck length`);
    assert.ok(Math.abs(L[mid][0] - Q[mid][0]) / face.w > 0.25, `${id}: neck width ${(Math.abs(L[mid][0] - Q[mid][0]) / face.w).toFixed(2)}`);
  }
  for (const f in FIGURES) for (const limb of ["arm", "leg"]) { const R = FIGURES[f][limb].map((q) => q[1]); assert.ok(Math.max(...R) / Math.min(...R) > 1.35, `${f} ${limb}`); }
});
test("figures: all six have different outlines", () => {
  const outline = (id) => { const w = Array(34).fill(0); for (const i of draw(make(id).c).items) if (i.kind === "path" && i.fill && !/groundShadow/.test(i.id)) for (const [x, y] of nums(i.d)) { const b = Math.floor(-y / 20); if (b >= 0 && b < 34) w[b] = Math.max(w[b], Math.abs(x)); } return w; };
  const O = IDS.map(outline);
  for (let i = 0; i < 6; i++) for (let j = 0; j < i; j++) { const d = O[i].reduce((s, v, k) => s + Math.abs(v - O[j][k]), 0) / 34; assert.ok(d > 5, `${IDS[i]} / ${IDS[j]}: ${d.toFixed(1)}`); }
});
test("scene: a gesture in company is the same as alone", () => {
  const add = (s, id) => { const { c } = make(id); s.addCharacter(c, { seed: 3 }).gesture(id, "faceTouch", { at: 0, duration: 2 }); return s; };
  const alone = add(createScene({ duration: 2 }), "minal"), both = add(add(createScene({ duration: 2 }), "daniyal"), "minal");
  make("minal").c.setup({}); const a = alone.poseAt("minal", 1); make("daniyal").c.setup({}); both.poseAt("daniyal", 1);
  assert.deepEqual(both.poseAt("minal", 1), a);
});
const TL = new URL("../output/patang/talk.timeline.json", import.meta.url);
test("conversation: everyone speaks and reacts; on every M, B, P a drawn frame has closed lips", { skip: !existsSync(TL) }, () => {
  const tl = JSON.parse(readFileSync(TL, "utf8")), s = createScene({ duration: tl.duration, fps: tl.fps });
  for (const ch of tl.characters) s.addCharacter(make(ch.id).c, { seed: ch.seed, base: ch.base });
  applyTimeline(s, tl, { cues: tl.cues });
  let closures = 0; const open = [];
  for (const ch of tl.characters) {
    const lines = ch.events.filter((e) => e.type === "line"); assert.ok(lines.length > 0, `${ch.id} never speaks`);
    assert.ok(new Set(ch.events.filter((e) => e.type === "expression").map((e) => e.name)).size > 1, `${ch.id} never changes face`);
    for (const l of lines) for (const q of tl.cues[l.cues]) if (q.value === "A") {
      closures++; let min = 1;
      for (let f = Math.ceil((l.at + q.start) * tl.fps); f / tl.fps <= l.at + q.end; f++) min = Math.min(min, s.poseAt(ch.id, f / tl.fps)["mouth.open"]);
      if (min >= 0.04) open.push(`${ch.id} ${(l.at + q.start).toFixed(2)} s (${q.ph}): ${min.toFixed(2)}`);
    }
  }
  assert.ok(closures > 15); assert.deepEqual(open, []);
});
