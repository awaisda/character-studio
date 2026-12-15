// Contact sheet of hair motion frames (turn, jump, walk) for a visual check. Usage: node output/dev/hair/frames.mjs [yaw]
// -> output/dev/hair/<action>_<i>.svg + sheet.svg (rasterize: python tools/shot.py output/dev/hair/sheet.svg out.png)
import { writeFileSync, readFileSync } from "node:fs";
import { createCharacter } from "../../../engine/character.js";
import { createScene } from "../../../engine/scene.js";
import { toSvg } from "../../../adapters/svg/svg.js";

const spec = JSON.parse(readFileSync("characters/zara/spec.json")), pal = JSON.parse(readFileSync("characters/zara/palette.json"));
const OUT = "output/dev/hair", yaw = +(process.argv[2] || 0), T = [0.4, 0.9, 1.3, 1.7, 2.1, 2.5, 2.8, 3.1];
let body = "";
["turn", "jump", "walk"].forEach((name, row) => {
  const c = createCharacter(spec, pal, { id: "z" });
  const s = createScene({ duration: 4, fps: 24 }).addCharacter(c, { seed: 3, base: { "body.yaw": yaw } });
  const opts = { at: 0.1, duration: 2.6 };
  s.action("z", name, name === "walk" ? { ...opts, from: -60, to: 60, hold: true } : name === "turn" ? { ...opts, from: yaw, to: yaw + 150, hold: true } : opts);
  s.camera({ x: [[0, 0]], y: [[0, name === "jump" ? -380 : -318]], zoom: [[0, name === "jump" ? 0.8 : 0.95]] }).bake();
  T.forEach((t, i) => {
    const f = `${name}_${i}.svg`;
    writeFileSync(`${OUT}/${f}`, toSvg(s.drawAt(t), { width: 1280, height: 720, background: "#fff" }).replace(/viewBox="[^"]*"/, `viewBox="440 20 400 680"`));
    body += `<image href="${f}" x="${i * 160}" y="${row * 272}" width="160" height="272"/><text x="${4 + i * 160}" y="${14 + row * 272}" font-size="12" font-family="Segoe UI">${name} t=${t}</text>`;
  });
});
writeFileSync(`${OUT}/sheet.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="816"><rect width="100%" height="100%" fill="#fff"/>${body}</svg>`);
console.log("wrote", `${OUT}/sheet.svg`);
