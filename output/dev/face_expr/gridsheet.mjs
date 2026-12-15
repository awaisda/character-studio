// View grid: body yaw -90..90 step 15 (rows) x pitch/roll variants (columns). node output/dev/face_expr/gridsheet.mjs [dir] -> output/dev/<dir>/grid${process.argv[3] ?? ""}.svg
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { createCharacter } from "../../../engine/character.js";
import { toSvg } from "../../../adapters/svg/svg.js";
import { skeleton } from "../../../systems/body.js";
import { defaultPose } from "../../../engine/pose.js";

const OUT = `output/dev/${process.argv[2] || "fx"}`; mkdirSync(OUT, { recursive: true });
const c = createCharacter(JSON.parse(readFileSync("characters/zara/spec.json")), JSON.parse(readFileSync("characters/zara/palette.json")), { id: "z" });
const COLS = [[-20, 0], [0, 0], [25, 0], [0, -10], [0, 10]], W = 170;
let body = "";
for (let r = 0, yaw = +(process.argv[3] ?? -90); r < 4 && yaw <= 90; yaw += 15, r++) COLS.forEach(([pitch, roll], i) => {
  const pose = { ...defaultPose(), "body.yaw": yaw, "head.pitch": pitch, "head.roll": roll }, hc = skeleton(pose).head.center;
  const f = `g${r}_${i}.svg`;
  writeFileSync(`${OUT}/${f}`, toSvg([c.draw(pose, { camera: { x: hc[0], y: hc[1] + 20, zoom: 1.7, cx: W / 2, cy: W / 2 } })], { width: W, height: W, background: "#fff" }));
  body += `<image href="${f}" x="${i * W}" y="${r * W}" width="${W}" height="${W}"/><text x="${i * W + 4}" y="${r * W + 12}" font-size="11" font-family="Segoe UI">${yaw} p${pitch} r${roll}</text>`;
});
writeFileSync(`${OUT}/grid${process.argv[3] ?? ""}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="${COLS.length * W}" height="${4 * W}"><rect width="100%" height="100%" fill="#fff"/>${body}</svg>`);
