// Face stability: head close-ups over the yaw/pitch/roll range that gestures and idle produce.
// Usage: node output/dev/facetest.mjs [dir] -> output/dev/<dir>/face.svg (render with tools/shot.py)
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { createCharacter } from "../../engine/character.js";
import { toSvg } from "../../adapters/svg/svg.js";
import { skeleton } from "../../systems/body.js";
import { defaultPose } from "../../engine/pose.js";
import { EXPRESSIONS } from "../../systems/expressions.js";

const OUT = `output/dev/${process.argv[2] || "ft"}`; mkdirSync(OUT, { recursive: true });
const spec = JSON.parse(readFileSync(`characters/${process.env.CHAR || "zara"}/spec.json`)), pal = JSON.parse(readFileSync(`characters/${process.env.CHAR || "zara"}/palette.json`));
const c = createCharacter(spec, pal, { id: "z" });
const ROWS = [
  ["body yaw", [0, 15, 30, 45, 60, 90].map((v) => ({ "body.yaw": v }))],
  ["head yaw", [-30, -15, 0, 15, 30, 45].map((v) => ({ "head.yaw": v }))],
  ["head pitch", [-15, -8, 0, 8, 15, 22].map((v) => ({ "head.pitch": v }))],
  ["roll + 3/4", [-10, -5, 0, 5, 10, 0].map((v, i) => ({ "head.roll": v, "body.yaw": i === 5 ? 30 : 0, "head.pitch": i === 5 ? 10 : 0 }))],
  ["expressions", ["happy", "sad", "surprised", "angry", "thinking", "neutral"].map((e) => ({ expr: e }))],
];
let body = "";
ROWS.forEach(([label, cells], r) => cells.forEach((pose, i) => {
  const { expr, ...p } = pose, full = { ...defaultPose(), ...p };
  if (expr) Object.assign(full, EXPRESSIONS[expr]);
  const hc = skeleton(full).head.center;
  const cam = { x: hc[0], y: hc[1] + 20, zoom: 3.2, cx: 150, cy: 150 };
  const f = `f${r}_${i}.svg`;
  writeFileSync(`${OUT}/${f}`, toSvg([c.draw(full, { camera: cam })], { width: 300, height: 300, background: "#fff" }));
  body += `<image href="${f}" x="${110 + i * 200}" y="${10 + r * 205}" width="200" height="200"/><text x="${115 + i * 200}" y="${24 + r * 205}" font-size="11" font-family="Segoe UI">${JSON.stringify(pose).replace(/[{}"]/g, "")}</text>`;
  if (i === 0) body += `<text x="6" y="${110 + r * 205}" font-size="13" font-family="Segoe UI" font-weight="700">${label}</text>`;
}));
writeFileSync(`${OUT}/face.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="1320" height="${ROWS.length * 205 + 10}"><rect width="100%" height="100%" fill="#fff"/>${body}</svg>`);
console.log("wrote", `${OUT}/face.svg`);
