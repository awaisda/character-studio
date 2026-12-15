import { writeFileSync, readFileSync } from "node:fs";
import { createCharacter } from "../../engine/character.js";
import { toSvg } from "../../adapters/svg/svg.js";
const dir = `characters/${process.env.CHAR || "zara"}`;
const spec = JSON.parse(readFileSync(`${dir}/spec.json`)), pal = JSON.parse(readFileSync(`${dir}/palette.json`)), REF = JSON.parse(readFileSync(`${dir}/reference.json`));
const relaxed = { "hand.L.pose": "relaxed", "hand.R.pose": "relaxed" };
const views = [
  [{ ...relaxed, "arm.R.x": -70, "arm.R.y": 150, "arm.R.z": 30, "hand.R.pose": "open", "hand.R.roll": -60, "body.yaw": 10, "head.yaw": 5 }, 0],
  [{ ...relaxed, "body.yaw": 75, "head.yaw": 10 }, 1],
  [{ ...relaxed, "body.yaw": 180, "arm.L.x": 60, "arm.L.y": 160, "arm.L.z": -10 }, 2],
];
const L = views.map(([p, i]) => createCharacter(spec, pal, { id: `c${i}` }).draw(p, { camera: { x: 0, y: -330, zoom: 0.9, cx: 760 + i * 190, cy: 370 } }));
const ref = new URL(`../../${REF.image}`, import.meta.url).href;
writeFileSync("output/dev/compare.svg", toSvg(L, { background: "#ffffff", extra: `<image href="${ref}" x="0" y="80" width="640" height="383"/><text x="20" y="40" font-size="20" font-family="Segoe UI">reference (${REF.image.split("/").pop()})</text><text x="660" y="40" font-size="20" font-family="Segoe UI">${spec.name} rig (SVG)</text><line x1="645" y1="0" x2="645" y2="720" stroke="#ccc"/>` }));
