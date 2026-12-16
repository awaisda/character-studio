// Quick look at one character: turnaround, heads and expressions on one picture. usage: node output/dev/look.mjs <id> <out.svg>  (CHAR_HAIR / CHAR_OUTFIT work)
import { writeFileSync } from "node:fs";
import { loadCharacter } from "../../tools/character.mjs";
import { createCharacter } from "../../engine/character.js";
import { toSvg } from "../../adapters/svg/svg.js";
import { expressionParams } from "../../systems/expressions.js";
const [id, out] = process.argv.slice(2), { spec, palette } = loadCharacter(id);
let n = 0; const mk = () => createCharacter(spec, palette, { id: `c${n++}` }), hip = { "hand.L.pose": "relaxed", "hand.R.pose": "relaxed" };
const { center } = createCharacter(spec, palette).setup({}).skel.head, cell = (p, x, y, w, h, z, dy) => toSvg([mk().draw({ ...hip, ...p }, { camera: { x: 0, y: center[1] + dy, zoom: z, cx: w / 2, cy: h / 2 } })], { width: w, height: h, background: "#FFFFFF" }).replace("<svg ", `<svg x="${x}" y="${y}" `);
let s = [0, 40, 90, -90, 180].map((y, i) => cell({ "body.yaw": y }, 10 + i * 162, 10, 160, 440, 0.62, 260)).join("");
s += [0, 45, 90, -90, 135, 180].map((y, i) => cell({ "body.yaw": y }, 10 + i * 212, 460, 208, 250, 1.35, 22)).join("");
s += ["happy", "smug", "sad", "angry"].map((e, i) => cell(expressionParams(e, 1), 830 + (i % 2) * 220, 10 + Math.floor(i / 2) * 222, 215, 218, 1.6, 8)).join("");
writeFileSync(out, `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><rect width="1280" height="720" fill="#E9EBEE"/>${s}</svg>`);
