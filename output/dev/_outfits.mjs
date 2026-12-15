// Outfit line-up: zara + 3 spec.outfit variants at front and 3/4 (top row), cardigan+pants walk/sit frames (bottom row).
// Usage: node output/dev/_outfits.mjs -> output/dev/outfits.svg (then python tools/shot.py output/dev/outfits.svg output/dev/outfits.png)
import { readFileSync, writeFileSync } from "node:fs";
import { createCharacter } from "../../engine/character.js";
import { createScene } from "../../engine/scene.js";
import { toSvg } from "../../adapters/svg/svg.js";
const spec = JSON.parse(readFileSync("characters/zara/spec.json")), pal = JSON.parse(readFileSync("characters/zara/palette.json"));
const V = [null, { top: "shirt", skirtPattern: "plaid", socks: "ankle" }, { top: "cardigan", bottom: "pants" }, { top: "shirt", bottom: "pants", tie: false }];
const mk = (o, i) => createCharacter(o ? { ...spec, outfit: o } : spec, pal, { id: `c${i}` });
const cam = (cx, cy) => ({ camera: { x: 0, y: -330, zoom: 0.42, cx, cy } });
const L = [];
V.forEach((o, i) => [0, 40].forEach((yaw, j) => L.push(mk(o, i).draw({ "body.yaw": yaw, "head.yaw": yaw / 2 }, cam(90 + (i * 2 + j) * 150, 190)))));
// motion: walk (3 frames) and sit (2 frames) of the cardigan + pants variant
for (const [name, ts] of [["walk", [0.6, 1.0, 1.4]], ["sit", [1.6, 2.5]]]) {
  const c = mk(V[2], 9), s = createScene({ duration: 3, fps: 24 }).addCharacter(c, { seed: 3, base: { "body.yaw": 40 } });
  s.action("c9", name, name === "walk" ? { at: 0.1, duration: 2.6, from: -60, to: 60 } : { at: 0.1, duration: 2.6 });
  s.bake();
  for (const t of ts) L.push(c.draw(s.poseAt("c9", t), { ...cam(90 + (L.length - 8) * 220, 530), time: t, phys: s.physAt("c9", t) }));
}
writeFileSync("output/dev/outfits.svg", toSvg(L, { background: "#ffffff" }));
console.log("NaN:", toSvg(L).includes("NaN"));
