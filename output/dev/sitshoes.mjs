// Sit pose (front, 3/4, side) on the top row + shoe close-ups (front, 3/4, side, back) on the bottom row.
// Usage: node output/dev/sitshoes.mjs -> output/dev/sitshoes.svg (python tools/shot.py output/dev/sitshoes.svg output/dev/sitshoes.png)
import { readFileSync, writeFileSync } from "node:fs";
import { createCharacter } from "../../engine/character.js";
import { createScene } from "../../engine/scene.js";
import { toSvg } from "../../adapters/svg/svg.js";
const spec = JSON.parse(readFileSync("characters/zara/spec.json")), pal = JSON.parse(readFileSync("characters/zara/palette.json"));
const L = [];
[0, 40, 90].forEach((yaw, i) => {
  const c = createCharacter(spec, pal, { id: `s${i}` }), s = createScene({ duration: 3, fps: 24 }).addCharacter(c, { seed: 3, base: { "body.yaw": yaw } });
  s.action(`s${i}`, "sit", { at: 0.1, duration: 2.2, hold: true }); s.bake();
  L.push(c.draw(s.poseAt(`s${i}`, 2.62), { camera: { x: 0, y: -260, zoom: 0.5, cx: 200 + i * 300, cy: 330 }, time: 2.62, phys: s.physAt(`s${i}`, 2.62) }));
});
const F = [];
[0, 40, 90, 180].forEach((yaw, i) => F.push(createCharacter(spec, pal, { id: `f${i}` }).draw({ "body.yaw": yaw }, { camera: { x: 0, y: -40, zoom: 1.6, cx: 150 + i * 280, cy: 520 } })));
writeFileSync("output/dev/_sit.svg", toSvg(L, { width: 1280, height: 720, background: "#ffffff" }));
writeFileSync("output/dev/_shoes.svg", toSvg(F, { width: 1280, height: 720, background: "#ffffff" }));
// shoe row: crop the bottom of the close-up render so the legs do not cover the sit row
writeFileSync("output/dev/sitshoes.svg", `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><rect width="1280" height="720" fill="#fff"/><image href="_sit.svg" x="0" y="-10" width="1280" height="720"/><svg x="0" y="470" width="1280" height="250" viewBox="0 420 1280 250"><image href="_shoes.svg" width="1280" height="720"/></svg></svg>`);
