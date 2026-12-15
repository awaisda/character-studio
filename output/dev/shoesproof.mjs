// Shoe proof sheet: left loafer at 4x from front, 3/4, side, back and top-ish (part only), plus full-body front / 3/4 / side at 1x.
// usage: node output/dev/shoesproof.mjs -> output/dev/shoes.svg + shoes.png
import { writeFileSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createCharacter } from "../../engine/character.js";
import { toSvg } from "../../adapters/svg/svg.js";
import { shoeShape } from "../../parts/shoe.js";
import { smoothClosed, smoothOpen } from "../../engine/drawlist.js";
const spec = JSON.parse(readFileSync("characters/zara/spec.json")), pal = JSON.parse(readFileSync("characters/zara/palette.json"));
const CW = 380, CH = 300, BH = 640, W = CW * 5, H = CH + BH;
const cells = [];
[["front", 0, 35], ["3/4", 40, 39], ["side", 90, 16], ["back", 180, -35]].forEach(([, yaw, ax], i) => {
  const c = createCharacter(spec, pal, { id: `c${i}` });
  // camera x: screen x of the viewer-right shoe in that view
  cells.push(`<svg x="${i * CW}" y="0" width="${CW}" height="${CH}" viewBox="0 0 ${CW} ${CH}">` + toSvg([c.draw({ "body.yaw": yaw }, { camera: { x: ax, y: -14, zoom: 4, cx: CW / 2, cy: CH / 2 } })], { width: CW, height: CH, background: "#fff" }) + "</svg>");
});
// top-ish: the part alone, camera 55 deg above, toe pointing up-right
const t = (55 * Math.PI) / 180, Z = 4, SL = 80, yawT = (25 * Math.PI) / 180;
const fp = (x, h, z) => {
  const X = x * SL * Math.cos(yawT) + z * SL * Math.sin(yawT), Zf = -x * SL * Math.sin(yawT) + z * SL * Math.cos(yawT), Y = h * SL;
  return [4 * CW + CW / 2 + X * Z, CH / 2 + 40 - (Zf * Math.sin(t) + Y * Math.cos(t)) * Z, Y * Math.sin(t) - Zf * Math.cos(t)];
};
const S = shoeShape(fp), op = (r, st, sw, o = 1) => `<path d="${smoothOpen(r, 0.6)}" fill="none" stroke="${st}" stroke-width="${sw}" opacity="${o}"/>`;
const top = `<path d="${smoothClosed(S.outline, 1)}" fill="#4A2E1F"/><path d="${smoothClosed(S.sole, 1)}" fill="#2A1A12"/>`
  + S.welt.map((r) => op(r, "#8A6048", 2.8, 0.85)).join("") + S.ridge.map((r) => op(r, "#7A5240", 9, 0.5)).join("") + S.strap.map((r) => op(r, pal.line, 2.8, 0.8)).join("")
  + `<path d="${smoothClosed(S.collar, 0.8)}" fill="#1A100B"/><path d="${smoothClosed(S.outline, 1)}" fill="none" stroke="${pal.line}" stroke-width="4.8"/>`;
const full = [0, 40, 90].map((yaw, i) => toSvg([createCharacter(spec, pal, { id: `b${i}` }).draw({ "body.yaw": yaw }, { camera: { x: 0, y: -300, zoom: 1, cx: W / 6 + (i * W) / 3, cy: BH / 2 } })], { width: W, height: BH }));
const labels = ["front", "3/4", "side", "back", "top-ish (part)"].map((l, i) => `<text x="${i * CW + 8}" y="20" font-size="16">${l}</text>`).join("");
writeFileSync("output/dev/shoes.svg", `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#fff"/>${cells.join("")}${top}${labels}`
  + full.map((s) => `<svg x="0" y="${CH}" width="${W}" height="${BH}">${s}</svg>`).join("") + "</svg>");
execFileSync("python", ["-c", `
import pathlib
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome"); pg = b.new_page(viewport={"width": ${W}, "height": ${H}})
    pg.goto(pathlib.Path("output/dev/shoes.svg").resolve().as_uri()); pg.screenshot(path="output/dev/shoes.png"); b.close()
`], { stdio: "inherit" });
console.log("wrote output/dev/shoes.svg/png");
