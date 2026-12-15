// Quick look: render a few poses of Zara into one SVG (no browser needed to build it).
// usage: node tools/quick.mjs out.svg
import { writeFileSync, readFileSync } from "node:fs";
import { createCharacter } from "../engine/character.js";
import { toSvg } from "../adapters/svg/svg.js";
import { validateDrawList } from "../engine/drawlist.js";

const spec = JSON.parse(readFileSync(new URL(`../characters/${process.env.CHAR || "zara"}/spec.json`, import.meta.url)));
const pal = JSON.parse(readFileSync(new URL(`../characters/${process.env.CHAR || "zara"}/palette.json`, import.meta.url)));
const zara = createCharacter(spec, pal);
const views = [
  [{ "body.yaw": 0 }, { x: 0, y: -320, zoom: 1.05, cx: 160, cy: 360 }],
  [{ "body.yaw": 45 }, { x: 0, y: -320, zoom: 1.05, cx: 480, cy: 360 }],
  [{ "body.yaw": 90 }, { x: 0, y: -320, zoom: 1.05, cx: 800, cy: 360 }],
  [{ "body.yaw": 180 }, { x: 0, y: -320, zoom: 1.05, cx: 1120, cy: 360 }],
];
const layers = views.map(([pose, camera], i) => createCharacter(spec, pal, { id: `v${i}` }).draw(pose, { camera }));
for (const L of layers) { const e = validateDrawList(L.items); if (e.length) console.log("ERR", e.slice(0, 5)); if (L.diag.length) console.log("diag", L.diag); }
console.log("nodes per view", layers.map((l) => l.items.filter((i) => i.kind === "path").length));
writeFileSync(process.argv[2] || "out.svg", toSvg(layers, { background: "#EEF2F4" }));
