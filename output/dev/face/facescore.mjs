// Face-feature match vs the reference front head crop (imgzara2, 1 ref px = 2.43 head units, eye-line centre at ref
// (193.5, 56.3)). The rig head at yaw 0 is rendered into the same 60x60 ref-px crop; both images get the SAME colour
// thresholds and are compared (IoU) inside feature windows: eyes (dark lash/iris), brows (dark), mouth (darker than skin).
// Usage: node output/dev/face/facescore.mjs && python tools/score.py output/dev/face/facescore.html
import { writeFileSync, readFileSync } from "node:fs";
import { createCharacter } from "../../../engine/character.js";
import { toSvg } from "../../../adapters/svg/svg.js";
import { skeleton } from "../../../systems/body.js";
import { defaultPose } from "../../../engine/pose.js";
import { mv, add } from "../../../engine/math.js";

const K = 2.43, OX = 193.5, OY = 56.3, PX = 4; // canvas px per ref px (240 px canvas = 60 ref px)
const spec = JSON.parse(readFileSync("characters/zara/spec.json")), pal = JSON.parse(readFileSync("characters/zara/palette.json"));
const c = createCharacter(spec, pal, { id: "z" });
const pose = { ...defaultPose(), ...JSON.parse(process.argv[2] || "{}") };
const { Hm, center } = skeleton(pose).head, S = Math.hypot(Hm[0], Hm[3], Hm[6]);
const eye = add(center, mv(Hm, [0, 6, 0]));
const cam = { x: eye[0], y: eye[1], zoom: PX / (K * S), cx: 30 * PX, cy: 36 * PX };
const ours = toSvg([c.draw(pose, { camera: cam })], { width: 240, height: 240, background: "#fff" });
writeFileSync("output/dev/face/ours.svg", ours);
// windows in head units around the eye-line centre (x right, y down) -> canvas px
const W = { eyes: [-34, -12, 34, 12], brows: [-34, -27, 34, -12], mouth: [-10, 24, 10, 42] };
const win = Object.fromEntries(Object.entries(W).map(([k, [x0, y0, x1, y1]]) => [k, [x0, y0, x1, y1].map((v, i) => Math.round((i % 2 ? 36 : 30) * PX + (v * PX) / K))]));
const html = `<!doctype html><body><script>
const OURS = ${JSON.stringify(ours)}, WIN = ${JSON.stringify(win)}, OX = ${OX}, OY = ${OY};
const load = (src) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = src; });
const px = (img, crop) => { const c = document.createElement("canvas"); c.width = c.height = 240; const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 240, 240); crop ? g.drawImage(img, OX - 30, OY - 36, 60, 60, 0, 0, 240, 240) : g.drawImage(img, 0, 0); return g.getImageData(0, 0, 240, 240).data; };
const lum = (d, k) => 0.3 * d[4 * k] + 0.59 * d[4 * k + 1] + 0.11 * d[4 * k + 2];
// eyes/brows: dark (lash, iris, hair); mouth: darker or redder than the skin around it
const TEST = { eyes: (d, k) => lum(d, k) < 105, brows: (d, k) => lum(d, k) < 105, mouth: (d, k) => lum(d, k) < 205 || d[4 * k] - d[4 * k + 2] > 85 };
window.run = async () => {
  const R = px(await load("../ref-imgzara2.jpg"), true), O = px(await load("data:image/svg+xml," + encodeURIComponent(OURS))), out = {};
  const cv = document.createElement("canvas"); cv.width = cv.height = 240; const g = cv.getContext("2d"), im = g.createImageData(240, 240);
  for (let k = 0; k < 240 * 240; k++) { const v = lum(O, k) * 0.25 + 190; im.data.set([v, v, v, 255], 4 * k); }
  let si = 0, n = 0;
  for (const [name, [x0, y0, x1, y1]] of Object.entries(WIN)) {
    let i = 0, u = 0, ca = [0, 0, 0], cb = [0, 0, 0];
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const k = y * 240 + x, a = TEST[name](R, k), b = TEST[name](O, k);
      i += a && b; u += a || b;
      if (a) ca = [ca[0] + x, ca[1] + y, ca[2] + 1]; if (b) cb = [cb[0] + x, cb[1] + y, cb[2] + 1];
      im.data.set(a && b ? [90, 90, 90, 255] : a ? [230, 40, 40, 255] : b ? [40, 90, 230, 255] : [255, 255, 255, 255], 4 * k);
    }
    // centroid offset ours - ref, in head units
    const dc = ca[2] && cb[2] ? Math.hypot(cb[0] / cb[2] - ca[0] / ca[2], cb[1] / cb[2] - ca[1] / ca[2]) * ${K / PX} : null;
    out[name] = { iou: +(100 * i / u).toFixed(1), centroidErr: dc && +dc.toFixed(2) };
    si += 100 * i / u; n++;
  }
  g.putImageData(im, 0, 0); out.face = { mean: +(si / n).toFixed(1), diff: cv.toDataURL() };
  return out;
};
</script></body>`;
writeFileSync("output/dev/face/facescore.html", html);
console.log("ok");
