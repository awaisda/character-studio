// Hand proof sheet: every pose at 4 views (palm, back, side, 3/4), ~150 px each, plus a full-body front.
// usage: node output/dev/handsproof.mjs  -> output/dev/hands.svg + hands.png
import { writeFileSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createCharacter } from "../../engine/character.js";
import { toSvg } from "../../adapters/svg/svg.js";
import { skeleton } from "../../systems/body.js";
import { defaultPose } from "../../engine/pose.js";
import { handBasis, HAND_POSE_NAMES } from "../../systems/hands.js";
const spec = JSON.parse(readFileSync("characters/zara/spec.json")), pal = JSON.parse(readFileSync("characters/zara/palette.json"));
const VIEWS = [["palm", -80], ["back", 100], ["side", 10], ["3/4", -35]], CELL = 170, X0 = 110;
const L = [];
HAND_POSE_NAMES.forEach((h, r) => VIEWS.forEach(([, roll], c) => {
  const pose = { "arm.R.x": -28, "arm.R.y": -150, "arm.R.z": 18, "arm.R.elbowOut": 0.6, "hand.R.pose": h, "hand.R.roll": roll, "hand.R.bend": 0 };
  const p = { ...defaultPose(), ...pose }, sk = skeleton(p), B = handBasis(sk, p, "R");
  L.push(createCharacter(spec, pal, { id: `h${r}_${c}` }).draw(pose, { camera: { x: sk.wristR[0] + B.Y[0] * 26, y: sk.wristR[1] + B.Y[1] * 26, zoom: 3.4, cx: X0 + c * CELL + CELL / 2, cy: 40 + r * CELL + CELL / 2 } }));
}));
const W = X0 + 4 * CELL, H = 50 + HAND_POSE_NAMES.length * CELL;
const labels = HAND_POSE_NAMES.map((h, r) => `<text x="8" y="${40 + r * CELL + CELL / 2}" font-size="16">${h}</text>`).join("")
  + VIEWS.map(([v], c) => `<text x="${X0 + c * CELL + 60}" y="26" font-size="16">${v}</text>`).join("");
const grid = toSvg(L, { width: W, height: H, background: "#fff", only: new Set(["handR"]), overlay: labels });
const poseB = { "arm.L.x": 34, "arm.R.x": -34, "arm.L.y": 168, "arm.R.y": 168, "hand.L.pose": "relaxed", "hand.R.pose": "peace", "hand.L.roll": 0, "hand.R.roll": 0 };
const BW = 560, full = toSvg([createCharacter(spec, pal, { id: "fb" }).draw(poseB, { camera: { x: 0, y: -360, zoom: 2.2, cx: BW / 2, cy: H / 2 } })], { width: BW, height: H, background: "#fff" });
const nest = (s, x) => s.replace("<svg ", `<svg x="${x}" y="0" `);
writeFileSync("output/dev/hands.svg", `<svg xmlns="http://www.w3.org/2000/svg" width="${W + BW}" height="${H}">${nest(grid, 0)}${nest(full, W)}</svg>`);
execFileSync("python", ["-c", `
import pathlib
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome"); pg = b.new_page(viewport={"width": ${W + BW}, "height": ${H}})
    pg.goto(pathlib.Path("output/dev/hands.svg").resolve().as_uri()); pg.screenshot(path="output/dev/hands.png"); b.close()
`], { stdio: "inherit" });
console.log("wrote output/dev/hands.svg/png");
