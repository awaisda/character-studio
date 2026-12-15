// Sketch pass: the same rig drawn as line art only (no fills), front / side / back, to judge shapes before colour.
// Usage: node output/dev/sketch.mjs [dir] -> output/dev/<dir>/sketch.svg
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { createCharacter } from "../../engine/character.js";
import { toSvg } from "../../adapters/svg/svg.js";
const OUT = `output/dev/${process.argv[2] || "sk"}`; mkdirSync(OUT, { recursive: true });
const spec = JSON.parse(readFileSync("characters/zara/spec.json")), pal = JSON.parse(readFileSync("characters/zara/palette.json"));
const c = createCharacter(spec, pal, { id: "z" });
const views = [0, 90, 180], cam = { x: 0, y: -318, zoom: 0.95, cx: 640, cy: 360 };
let body = "";
views.forEach((yaw, i) => {
  const svg = toSvg([c.draw({ "body.yaw": yaw }, { camera: cam })], { width: 1280, height: 720, background: "#fff" })
    .replace(/fill="(?!none)[^"]*"/g, 'fill="#fff"').replace(/stroke="[^"]*"/g, 'stroke="#222"').replace(/viewBox="[^"]*"/, 'viewBox="440 20 400 680"');
  writeFileSync(`${OUT}/sketch${i}.svg`, svg);
  body += `<image href="sketch${i}.svg" x="${i * 400}" y="0" width="400" height="680"/>`;
});
writeFileSync(`${OUT}/sketch.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="680"><rect width="100%" height="100%" fill="#fff"/>${body}</svg>`);
console.log("wrote", `${OUT}/sketch.svg`);
