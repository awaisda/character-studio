import { writeFileSync } from "node:fs";
import { createCharacter } from "../../engine/character.js";
import { toSvg } from "../../adapters/svg/svg.js";
import { loadCharacter } from "../../tools/character.mjs";
const load = (c) => { const { spec, palette } = loadCharacter(c); return [spec, palette]; };
const z = createCharacter(...load("zara")), m = createCharacter(...load("mira")), n = createCharacter(...load("sana"));
const L = [z.draw({ "body.yaw": 20, "head.yaw": 10 }, { camera: { x: 0, y: -330, zoom: 0.9, cx: 330, cy: 370 } }),
           m.draw({ "body.yaw": -20, "head.yaw": -10, "arm.R.x": -40 }, { camera: { x: 0, y: -330, zoom: 0.9, cx: 640, cy: 370 } }),
  n.draw({ "body.yaw": -30, "head.yaw": -15 }, { camera: { x: 0, y: -330, zoom: 0.9, cx: 950, cy: 370 } })];
writeFileSync("output/dev/two.svg", toSvg(L, { background: "#ffffff" }));
