// Which expressions can be told apart at video size. usage: node tools/readable.mjs <out folder> <id> [id ...] && python tools/readable.py <out folder>
// Writes one 64 px face per character and expression; readable.py compares every pair and names the ones that look alike.
import { writeFileSync, mkdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { createCharacter } from "../engine/character.js";
import { toSvg } from "../adapters/svg/svg.js";
import { expressionParams, EXPRESSION_NAMES } from "../systems/expressions.js";
import { loadCharacter } from "./character.mjs";

/** The expressions a sheet may show and count: each one passes readable.py against all the others, for every figure tested. */
export const READABLE = ["neutral", "happy", "laughing", "sad", "angry", "surprised", "fearful", "sleepy", "smug"];

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [out, ...ids] = process.argv.slice(2);
  mkdirSync(out, { recursive: true });
  for (const id of ids) {
    const { spec, palette } = loadCharacter(id, {}), c = createCharacter(spec, palette), q = c.setup({}), zoom = 0.4 / (q.s * 0.7 * spec.shape.head);
    const cells = EXPRESSION_NAMES.map((e, i) => toSvg([c.draw(expressionParams(e, 1, !!spec.figure), { camera: { x: 0, y: (q.skel.head.center[1] + 4) * q.s, zoom, cx: 32, cy: 32 } })], { width: 64, height: 64, background: "#FFFFFF" }).replaceAll(`${spec.id}.`, `e${i}.`).replace("<svg ", `<svg x="${(i % 10) * 64}" y="${Math.floor(i / 10) * 64}" `));
    writeFileSync(`${out}/${id}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="128">${cells.join("")}</svg>`);
  }
  writeFileSync(`${out}/names.json`, JSON.stringify({ names: EXPRESSION_NAMES, readable: READABLE }));
}
