// Close-up heads at several yaws. usage: node tools/quickhead.mjs out.svg [pose-json]
import { writeFileSync, readFileSync } from "node:fs";
import { createCharacter } from "../engine/character.js";
import { toSvg } from "../adapters/svg/svg.js";
const spec = JSON.parse(readFileSync(new URL(`../characters/${process.env.CHAR || "zara"}/spec.json`, import.meta.url)));
const pal = JSON.parse(readFileSync(new URL(`../characters/${process.env.CHAR || "zara"}/palette.json`, import.meta.url)));
const zara = createCharacter(spec, pal);
const extra = process.argv[3] ? JSON.parse(process.argv[3]) : {};
const yaws = [0, 30, 55, 90];
const layers = yaws.map((y, i) => createCharacter(spec, pal, { id: `v${i}` }).draw({ "head.yaw": y > 70 ? 0 : y, "body.yaw": y > 70 ? 90 : 0, ...extra }, { camera: { x: 0, y: -555, zoom: 2.6, cx: 160 + i * 320, cy: 330 } }));
writeFileSync(process.argv[2], toSvg(layers, { background: "#EEF2F4" }));
