// Motion contact sheet: 4 rows (idle, wave, talk+nod, walk-turn) x 6 frames, full body, for reviewing movement
import { writeFileSync, readFileSync } from "node:fs";
import { createCharacter } from "../../engine/character.js";
import { createScene } from "../../engine/scene.js";
import { toSvg } from "../../adapters/svg/svg.js";
const spec = JSON.parse(readFileSync("characters/zara/spec.json")), pal = JSON.parse(readFileSync("characters/zara/palette.json"));
const ROWS = [
  ["idle", (s) => s],
  ["wave", (s) => s.gesture("z", "wave", { at: 0.2, duration: 2.5 })],
  ["talk", (s) => s.gesture("z", "talk", { at: 0.2, duration: 2.5 }).setExpression("z", "happy", 0.8, 0.3, { at: 0.2 })],
  ["surprise", (s) => s.gesture("z", "surprise", { at: 0.2, duration: 2.5 }).setExpression("z", "surprised", 1, 0.2, { at: 0.2 })],
];
const T = [0.2, 0.6, 1.0, 1.4, 1.8, 2.4], W = 200, H = 340;
let body = "", n = 0; const sheets = [];
ROWS.forEach(([name, fn], r) => {
  const c = createCharacter(spec, pal, { id: "z" });
  const s = createScene({ duration: 3, fps: 24 }).addCharacter(c, { seed: 3 });
  fn(s); s.camera({ x: [[0, 0]], y: [[0, -318]], zoom: [[0, 0.95]] }); s.bake();
  T.forEach((t, i) => {
    const f = `mframe${n++}.svg`;
    writeFileSync(`output/dev/${f}`, toSvg(s.drawAt(t), { width: 1280, height: 720, background: "#fff" }).replace(/viewBox="[^"]*"/, `viewBox="440 20 400 680"`));
    body += `<image href="${f}" x="${110 + i * W}" y="${10 + (r % 2) * H}" width="${W}" height="${H}"/><text x="${115 + i * W}" y="${28 + (r % 2) * H}" font-size="12" font-family="Segoe UI">t=${t}s</text>`;
  });
  const rr = r % 2;
  body += `<text x="8" y="${rr * H + H / 2}" font-size="18" font-family="Segoe UI" font-weight="700">${name}</text>`;
  if (rr === 1) { sheets.push(body); body = ""; }
});
sheets.forEach((b, i) => writeFileSync(`output/dev/motion${i}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="${110 + 6 * W}" height="${2 * H + 20}"><rect width="100%" height="100%" fill="#fff"/>${b}</svg>`));
