// Sample colours from a reference image at named points (median of a 5x5 patch), to fill palette.json from the
// reference instead of guessing. Usage: node tools/samplecolors.mjs <image> <points.json> && python tools/score.py output/dev/samplecolors.html
//   points.json: { "skin": [x, y], "hair": [x, y], ... }  (image pixel coordinates; look at a gridded crop first)
import { readFileSync, writeFileSync } from "node:fs";
import { relative } from "node:path";
const [img, pts] = process.argv.slice(2);
if (!img || !pts) { console.error("usage: node tools/samplecolors.mjs <image> <points.json>"); process.exit(1); }
const P = JSON.parse(readFileSync(pts, "utf8")), rel = relative("output/dev", img).replace(/\\/g, "/");
writeFileSync("output/dev/samplecolors.html", `<!doctype html><body><script>
const P = ${JSON.stringify(P)};
window.run = () => new Promise((res) => { const i = new Image(); i.onload = () => {
  const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d"); g.drawImage(i, 0, 0);
  const out = {}; for (const [k, [x, y]] of Object.entries(P)) { const d = g.getImageData(x - 2, y - 2, 5, 5).data, ch = [[], [], []];
    for (let n = 0; n < 25; n++) for (let q = 0; q < 3; q++) ch[q].push(d[4 * n + q]);
    out[k] = "#" + ch.map((a) => a.sort((u, v) => u - v)[12].toString(16).padStart(2, "0")).join("").toUpperCase(); }
  res(out); }; i.src = ${JSON.stringify(rel)}; });
</script></body>`);
console.log("wrote output/dev/samplecolors.html");
