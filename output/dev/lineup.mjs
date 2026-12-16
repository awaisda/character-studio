// Several characters side by side: full figures, faces, and the same faces small. usage: node output/dev/lineup.mjs <out.svg> <id> <id> ...
import { writeFileSync } from "node:fs";
import { loadCharacter } from "../../tools/character.mjs";
import { createCharacter } from "../../engine/character.js";
import { toSvg } from "../../adapters/svg/svg.js";
import { expressionParams } from "../../systems/expressions.js";
const [out, ...ids] = process.argv.slice(2), n = ids.length, close = n > 4 ? 1.1 : 1.28, w = 1260 / n, hip = { "hand.L.pose": "relaxed", "hand.R.pose": "relaxed" };
let k = 0, s = "";
ids.forEach((id, i) => {
  const { spec, palette } = loadCharacter(id, {}), mk = () => createCharacter(spec, palette, { id: `c${k++}` }), x = 10 + i * w;
  const hy = mk().setup({}).skel.head.center[1], cell = (pose, x, y, w, h, camera) => toSvg([mk().draw({ ...hip, ...pose }, { camera: { x: 0, cx: w / 2, ...camera } })], { width: w, height: h }).replace("<svg ", `<svg x="${x}" y="${y}" `);
  const f = Math.min(w * 0.62, 230);
  s += cell({ "body.yaw": 10 }, x, 0, w, 480, { y: 0, zoom: 0.66, cy: 462 });
  s += cell({ ...expressionParams("happy", 0.8), "head.yaw": 8 }, x + w / 2 - f * 0.66, 486, f, 176, { y: hy, zoom: close, cy: 88 });
  s += cell({ ...expressionParams("happy", 0.8) }, x + w / 2 + f * 0.36, 600, 48, 56, { y: hy, zoom: 0.36, cy: 24 });
  s += `<text x="${x + w / 2}" y="698" font-family="Segoe UI, Arial" font-size="18" font-weight="600" fill="#22222a" text-anchor="middle">${spec.name}</text>`;
});
writeFileSync(out, `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720"><rect width="1280" height="720" fill="#FAFAF8"/><line x1="10" x2="1270" y1="462" y2="462" stroke="#0002"/>${s}</svg>`);
