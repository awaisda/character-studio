// Viseme row x yaw grid (head close-ups). Usage: node output/dev/face/visemes.mjs -> output/dev/face/visemes.svg
import { writeFileSync, readFileSync } from "node:fs";
import { createCharacter } from "../../../engine/character.js";
import { toSvg } from "../../../adapters/svg/svg.js";
import { skeleton } from "../../../systems/body.js";
import { defaultPose } from "../../../engine/pose.js";
import { VISEMES, VISEME_NAMES } from "../../../systems/mouth.js";
const spec = JSON.parse(readFileSync("characters/zara/spec.json")), pal = JSON.parse(readFileSync("characters/zara/palette.json"));
const c = createCharacter(spec, pal, { id: "z" });
let body = "";
[0, 30, 55].forEach((yaw, r) => VISEME_NAMES.forEach((v, i) => {
  const pose = { ...defaultPose(), "head.yaw": yaw, ...VISEMES[v] }, hc = skeleton(pose).head.center;
  const f = `v${r}_${i}.svg`;
  writeFileSync(`output/dev/face/${f}`, toSvg([c.draw(pose, { camera: { x: hc[0], y: hc[1] + 26, zoom: 4.5, cx: 75, cy: 75 } })], { width: 150, height: 150, background: "#fff" }));
  body += `<image href="${f}" x="${i * 150}" y="${r * 150}" width="150" height="150"/><text x="${i * 150 + 4}" y="${r * 150 + 12}" font-size="11">${v} ${yaw}</text>`;
}));
writeFileSync("output/dev/face/visemes.svg", `<svg xmlns="http://www.w3.org/2000/svg" width="1350" height="450"><rect width="100%" height="100%" fill="#fff"/>${body}</svg>`);
