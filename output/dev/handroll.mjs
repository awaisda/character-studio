import { writeFileSync, readFileSync } from "node:fs";
import { createCharacter } from "../../engine/character.js";
import { toSvg } from "../../adapters/svg/svg.js";
import { skeleton } from "../../systems/body.js";
import { defaultPose } from "../../engine/pose.js";
import { handBasis } from "../../systems/hands.js";
const spec = JSON.parse(readFileSync("characters/zara/spec.json")), pal = JSON.parse(readFileSync("characters/zara/palette.json"));
const rolls = [-160, -80, 0, 80, 160], arms = [[-28, -150, 18], [-40, -120, 40]];
const L = [];
arms.forEach((a, j) => rolls.forEach((r, i) => {
  const pose = { "arm.R.x": a[0], "arm.R.y": a[1], "arm.R.z": a[2], "arm.R.elbowOut": 0.6, "hand.R.pose": "open", "hand.R.roll": r };
  const p = { ...defaultPose(), ...pose }, sk = skeleton(p), B = handBasis(sk, p, "R");
  L.push(createCharacter(spec, pal, { id: `h${i}${j}` }).draw(pose, { camera: { x: sk.wristR[0] + B.Y[0] * 24, y: sk.wristR[1] + B.Y[1] * 24, zoom: 2.6, cx: 130 + i * 250, cy: 180 + j * 330 } }));
}));
writeFileSync("output/dev/handroll.svg", toSvg(L, { background: "#fff", only: new Set(["handR"]), overlay: rolls.map((r, i) => `<text x="${130 + i * 250}" y="30" font-size="18">${r}</text>`).join("") }));
