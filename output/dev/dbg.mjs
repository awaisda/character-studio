import { writeFileSync, readFileSync } from "node:fs";
import { createCharacter } from "../../engine/character.js";
import { toSvg } from "../../adapters/svg/svg.js";
const spec = JSON.parse(readFileSync("characters/zara/spec.json")), pal = JSON.parse(readFileSync("characters/zara/palette.json"));
const hides = [[], ["v1.hair.cap"], ["v2.hair.back"], ["v3.hair.side", "v3.hair.strand"]];
const layers = hides.map((h, i) => createCharacter(spec, pal, { id: `v${i}` }).draw({}, { camera: { x: 0, y: -555, zoom: 2.6, cx: 160 + i * 320, cy: 330 } }));
writeFileSync("output/dev/dbg.svg", toSvg(layers, { background: "#EEF2F4", hidden: new Set(hides.flat()) }));
