// Tied-hair motion test. usage: node output/dev/tailmotion.mjs <id> <dir>  -> one SVG per frame (24 fps, 6 s) and strip.svg; prints how far the tail tip moves
import { writeFileSync, mkdirSync } from "node:fs";
import { loadCharacter } from "../../tools/character.mjs";
import { createCharacter } from "../../engine/character.js";
import { createScene } from "../../engine/scene.js";
import { toSvg } from "../../adapters/svg/svg.js";
const [id, dir] = process.argv.slice(2), { spec, palette } = loadCharacter(id), c = createCharacter(spec, palette, { id });
mkdirSync(dir, { recursive: true });
const s = createScene({ duration: 6, fps: 24 }).addCharacter(c, { seed: 4 });
s.setExpression(id, "happy", 0.8, 0.3, { at: 0.2 });
s.lookAt(id, { at: 0.3, yaw: 32 }); s.lookAt(id, { at: 1.0, yaw: -32 }); s.lookAt(id, { at: 1.8, yaw: 0 });
s.action(id, "jump", { at: 2.3, duration: 1.1 });
s.key(id, "body.yaw", [[3.8, 0], [4.5, 180], [5.0, 180], [5.6, 25]]);
s.bake();
const cam = { x: 0, y: -400, zoom: 1.05, cx: 360, cy: 400 }, tip = [];
for (let f = 0; f < 144; f++) {
  const t = f / 24, n = spec.head.tails?.[0].pts.length - 1, o = s.physAt(id, t).hair(`tail0.${n}`);
  tip.push(Math.hypot(...o));
  writeFileSync(`${dir}/f${String(f).padStart(4, "0")}.svg`, toSvg([c.draw(s.poseAt(id, t), { camera: cam, time: t, phys: s.physAt(id, t) })], { width: 720, height: 720, background: "#EAF1F2" }));
}
const jump = tip.slice(1).map((v, i) => Math.abs(v - tip[i])), step = Math.max(...jump), when = jump.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, 5).map(([v, i]) => `${(i / 24).toFixed(2)}s ${v.toFixed(1)}`).join(", ");
console.log(`tail tip: max offset ${Math.max(...tip).toFixed(1)}, largest change between two frames ${step.toFixed(1)} (head units); fastest: ${when}`);
const at = [0, 0.5, 0.75, 1.25, 1.5, 2.6, 2.9, 3.25, 4.1, 4.5, 5.3, 5.9];
const strip = at.map((t, i) => toSvg([c.draw(s.poseAt(id, t), { camera: { ...cam, zoom: 0.5, cx: 105, cy: 190 }, time: t, phys: s.physAt(id, t) })], { width: 208, height: 345, background: "#EAF1F2" }).replace("<svg ", `<svg x="${6 + (i % 6) * 212}" y="${8 + Math.floor(i / 6) * 355}" `).replace("</svg>", `<text x="8" y="20" font-family="Segoe UI" font-size="13">${t}s</text></svg>`));
writeFileSync(`${dir}/strip.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><rect width="1280" height="720" fill="#fff"/>${strip.map((x, i) => x.replaceAll(`${id}.`, `${id}${i}.`)).join("")}</svg>`);
