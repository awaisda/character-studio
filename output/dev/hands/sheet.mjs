// Hand-pose sheet: every HAND_POSE_NAME (rows) x roll angles x front/side (columns), right hand only, each cell
// framed on the hand's own bounding box. Usage: node output/dev/hands/sheet.mjs [tag] && python tools/shot.py output/dev/hands/sheet_<tag>.svg out.png 1
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { createCharacter } from "../../../engine/character.js";
import { toSvg } from "../../../adapters/svg/svg.js";
import { HAND_POSE_NAMES } from "../../../systems/hands.js";

const tag = process.argv[2] || "now", DIR = "output/dev/hands", CELLS = `${DIR}/cells_${tag}`;
mkdirSync(CELLS, { recursive: true });
const spec = JSON.parse(readFileSync("characters/zara/spec.json")), pal = JSON.parse(readFileSync("characters/zara/palette.json"));
const COLS = [[0, -60], [0, 0], [0, 90], [-75, -60], [-75, 90]];
const arm = { "arm.R.x": -40, "arm.R.y": 140, "arm.R.z": 30 };
const S = 95, BW = 90 + 5 * S; // two blocks of 7 poses side by side (fits the 1280x720 shot viewport)
let body = "";
HAND_POSE_NAMES.forEach((h, r) => {
  const ox = Math.floor(r / 7) * BW, ry = r % 7;
  body += `<text x="${ox + 4}" y="${ry * S + S / 2 + 20}" font-size="13" font-family="Segoe UI">${h}</text>`;
  COLS.forEach(([yaw, roll], c) => {
    const p = { ...arm, "hand.R.pose": h, "hand.R.roll": roll, "body.yaw": yaw };
    const svg = toSvg([createCharacter(spec, pal, { id: "s" }).draw(p, {})], { background: "#fff", only: new Set(["handR"]) });
    // joint covers are arcs: their flags would break the x,y pairing
    const nums = [...svg.matchAll(/<path id="[^"]*handR\.(?![^"]*joint)[^"]*"[^>]* d="([^"]*)"/g)].flatMap((m) => m[1].match(/-?\d+(\.\d+)?/g).map(Number));
    const xs = nums.filter((_, i) => i % 2 === 0), ys = nums.filter((_, i) => i % 2 === 1);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), m = Math.max(x1 - x0, y1 - y0) * 0.6 + 4;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, f = `${h}_${c}.svg`;
    writeFileSync(`${CELLS}/${f}`, svg.replace(/viewBox="[^"]*"/, `viewBox="${cx - m} ${cy - m} ${2 * m} ${2 * m}"`).replace(/width="[^"]*" height="[^"]*"/, `width="${S}" height="${S}"`));
    body += `<image href="cells_${tag}/${f}" x="${ox + 90 + c * S}" y="${20 + ry * S}" width="${S}" height="${S}"/>`;
  });
});
const head = [0, BW].map((ox) => COLS.map(([y, r], c) => `<text x="${ox + 92 + c * S}" y="14" font-size="11" font-family="Segoe UI">${y ? "side" : "front"} roll ${r}</text>`).join("")).join("");
writeFileSync(`${DIR}/sheet_${tag}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="${2 * BW}" height="${20 + 7 * S}"><rect width="100%" height="100%" fill="#fff"/>${head}${body}</svg>`);
console.log(`wrote ${DIR}/sheet_${tag}.svg`);
