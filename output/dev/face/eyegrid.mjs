// Reference eyes at 28 px per ref px with a grid every 2 head units; origin (0,0) = eye-line centre. Usage: node eyegrid.mjs
import { writeFileSync } from "node:fs";
const K = 2.43, S = 28, OX = 193.5, OY = 56.3;
let g = "";
for (let u = -36; u <= 36; u += 4) { const x = (u / K) * S + 36 * S / K * 0; g += `<line x1="${x}" y1="-400" x2="${x}" y2="400" stroke="${u === 0 ? "#f00" : "#0a0"}" stroke-width="${u % 12 === 0 ? 1.2 : 0.5}"/><text x="${x + 2}" y="-300" font-size="11" fill="#0a0">${u}</text>`; }
for (let v = -16; v <= 20; v += 4) { const y = (v / K) * S; g += `<line x1="-600" y1="${y}" x2="600" y2="${y}" stroke="${v === 0 ? "#f00" : "#0a0"}" stroke-width="${v % 12 === 0 ? 1.2 : 0.5}"/><text x="-290" y="${y - 2}" font-size="11" fill="#0a0">${v}</text>`; }
const w = 36 * 2 / K * S;
writeFileSync("output/dev/face/eyegrid.svg", `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${(30 / K) * S}" viewBox="${-w / 2} ${(-12 / K) * S} ${w} ${(30 / K) * S}"><g transform="scale(${S}) translate(${-OX} ${-OY})"><image href="../ref-imgzara2.jpg" width="640" height="384"/></g>${g}</svg>`);
