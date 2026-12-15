// Expression sheet at yaw 0 and 35: node output/dev/face_expr/sheet.mjs [dir] -> output/dev/<dir>/expr.svg
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { createCharacter } from "../../../engine/character.js";
import { toSvg } from "../../../adapters/svg/svg.js";
import { skeleton } from "../../../systems/body.js";
import { defaultPose } from "../../../engine/pose.js";
import { EXPRESSION_NAMES, expressionParams } from "../../../systems/expressions.js";

const OUT = `output/dev/${process.argv[2] || "fx"}`; mkdirSync(OUT, { recursive: true });
const c = createCharacter(JSON.parse(readFileSync("characters/zara/spec.json")), JSON.parse(readFileSync("characters/zara/palette.json")), { id: "z" });
let body = "";
for (const yaw of [0, 35]) EXPRESSION_NAMES.forEach((e, i) => {
  const pose = { ...defaultPose(), ...expressionParams(e), "body.yaw": yaw }, hc = skeleton(pose).head.center;
  const f = `e${yaw}_${i}.svg`;
  writeFileSync(`${OUT}/${f}`, toSvg([c.draw(pose, { camera: { x: hc[0], y: hc[1] + 20, zoom: 2.4, cx: 100, cy: 100 } })], { width: 200, height: 200, background: "#fff" }));
  const col = i % 10, row = Math.floor(i / 10) + (yaw ? 2 : 0);
  body += `<image href="${f}" x="${col * 200}" y="${row * 200}" width="200" height="200"/><text x="${col * 200 + 6}" y="${row * 200 + 14}" font-size="12" font-family="Segoe UI">${e} ${yaw}</text>`;
});
writeFileSync(`${OUT}/expr.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="800"><rect width="100%" height="100%" fill="#fff"/>${body}</svg>`);
