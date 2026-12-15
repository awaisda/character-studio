import test from "node:test";
import assert from "node:assert/strict";
import { HAND_POSE_NAMES } from "../systems/hands.js";
import { validateDrawList } from "../engine/drawlist.js";
import { zara } from "./helpers.mjs";

const draw = (h, roll) => zara().draw({ "arm.R.x": -28, "arm.R.y": -150, "arm.R.z": 18, "hand.R.pose": h, "hand.R.roll": roll });

test("hands: every pose draws valid at palm/back/side/3-4 views", () => {
  for (const h of ["relaxed", "open", "fist", "point", "peace", "thumbsUp", "holding", "grab"]) assert.ok(HAND_POSE_NAMES.includes(h), h);
  for (const h of HAND_POSE_NAMES) for (const roll of [-80, 100, 10, -35]) {
    const items = draw(h, roll).items;
    assert.deepEqual(validateDrawList(items), [], `${h} ${roll}`);
    assert.ok(!items.some((it) => /NaN/.test(it.d || "")), `${h} ${roll} NaN`);
  }
});

test("hands: every pose is ONE silhouette (one clip, one outer loop) at every view", () => {
  for (const h of ["open", "fist", "point", "peace", "thumbsUp", "pinch", "holding"]) for (const roll of [-80, 100, 10, -35]) {
    const it = draw(h, roll).items.filter((x) => x.id.includes("handR"));
    assert.equal(it.filter((x) => x.kind === "clip").length, 1, `${h} ${roll} clips`);
    const outline = it.find((x) => x.id.endsWith("handR.outline"));
    // outer loop drawn CCW plus at most a round hole (pinch ring): every other subpath is a hole
    assert.ok(outline && (outline.d.match(/M/g) || []).length <= 2, `${h} ${roll} pieces`);
  }
});
