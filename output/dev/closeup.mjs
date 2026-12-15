// Close-ups of hands and feet in several poses/views, for checking defects
import { writeFileSync, readFileSync } from "node:fs";
import { createCharacter } from "../../engine/character.js";
import { skeleton } from "../../systems/body.js";
import { defaultPose } from "../../engine/pose.js";
import { toSvg } from "../../adapters/svg/svg.js";
const spec = JSON.parse(readFileSync("characters/zara/spec.json")), pal = JSON.parse(readFileSync("characters/zara/palette.json"));
const cells = [];
const add = (label, extra, joint, zoom, i) => {
  const p = { ...defaultPose(), ...extra }, j = skeleton(p)[joint];
  const c = createCharacter(spec, pal, { id: `c${i}` });
  const col = i % 4, row = Math.floor(i / 4), cx = 160 + col * 320, cy = 180 + row * 360;
  const svg = toSvg([c.draw(extra, { camera: { x: j[0], y: j[1], zoom, cx: 160, cy: 190 } })], { width: 320, height: 360, background: "#fff" });
  writeFileSync(`output/dev/cell${i}.svg`, svg);
  cells.push({ label, cx, cy, i });
};
const hands = [["relaxed", {}], ["open", { "hand.R.pose": "open" }], ["fist", { "hand.R.pose": "fist" }], ["point", { "hand.R.pose": "point" }]];
const R = +(process.argv[2] ?? -30);
hands.forEach(([n, e], i) => add(`hand ${n} roll ${R}`, { "hand.R.pose": n === "relaxed" ? "relaxed" : e["hand.R.pose"], "hand.R.roll": R }, "wristR", 3, i));
add("hand relaxed (side 75°)", { "body.yaw": 75 }, "wristL", 4, 4);
add("feet front", {}, "ankleR", 3, 5);
add("feet side 75°", { "body.yaw": 75 }, "ankleL", 3, 6);
add("feet back", { "body.yaw": 180 }, "ankleR", 3, 7);
const lab = cells.map((c) => `<rect x="${c.cx - 158}" y="${c.cy - 178}" width="316" height="356" fill="none" stroke="#ccc"/><text x="${c.cx - 150}" y="${c.cy - 158}" font-family="Segoe UI" font-size="15">${c.label}</text>`).join("");
const img = cells.map((c) => `<image href="cell${c.i}.svg" x="${c.cx - 160}" y="${c.cy - 180}" width="320" height="360"/>`).join("");
writeFileSync("output/dev/closeup.svg", `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720"><rect width="1280" height="720" fill="#fff"/>${img}${lab}</svg>`);
