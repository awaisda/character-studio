// Objective match score for the head: overlap (IoU) of our silhouette and our hair against masks taken from the
// reference crops (front / side / back, above the collar). Writes headscore.html; tools/score.py runs it in Chrome.
// Usage: node output/dev/parts/headscore.mjs && python tools/score.py output/dev/parts/headscore.html
import { writeFileSync, readFileSync } from "node:fs";
import { K, REF, YAW, CHAR, IMG, HAVE } from "../../../tools/refanchor.mjs";
import { headParts, useHair, useFace } from "../../../parts/head.js";
const spec = JSON.parse(readFileSync(`characters/${CHAR}/spec.json`)), pal = JSON.parse(readFileSync(`characters/${CHAR}/palette.json`));
useHair(spec.hair?.tables);
useFace(spec.head?.face);
const views = HAVE.map((v) => [v, YAW[v], ...REF[v]]);
// painter's order (behind, then front), each filled item black or white: color(item) picks which parts count
const svgOf = (items, ox, oy, color) => {
  // color === null: paint real fills (used to measure the visible skin front edge)
  const vb = `${ox - 30} ${oy - 36} 60 60`; let defs = "", n = 0;
  const body = items.filter((it) => it.fill).map((it) => {
    let clip = ""; if (it.clip) { defs += `<clipPath id="k${n}"><path d="${it.clip}" clip-rule="${it.clipRule || "nonzero"}"/></clipPath>`; clip = ` clip-path="url(#k${n++})"`; }
    const f = ` fill="${color ? (color(it) ? "#000" : "#fff") : it.fill}"${it.opacity != null && !color ? ` opacity="${it.opacity}"` : ""}${clip}`;
    return it.ellipse ? `<ellipse cx="${it.ellipse[0]}" cy="${it.ellipse[1]}" rx="${Math.abs(it.ellipse[2])}" ry="${it.ellipse[3]}"${f}/>` : `<path d="${it.d}"${f}/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="${vb}"><defs>${defs}</defs><g transform="translate(${ox} ${oy}) scale(${1 / K})">${body}</g></svg>`;
};
const cases = views.map(([name, yaw, ox, oy]) => {
  const h = headParts(yaw, pal), items = [...h.filter((i) => i.layer === "behind"), ...h.filter((i) => i.layer === "front")];
  return { name, ox, oy, all: svgOf(items, ox, oy, () => true), real: svgOf(items, ox, oy, null), hair: svgOf(items, ox, oy, (i) => i.id.startsWith("hair.") || /lash|iris|pupil/.test(i.id)) };
});
const html = `<!doctype html><body><script>
const cases = ${JSON.stringify(cases)};
const load = (src) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = src; });
const px = (img, sx, sy, sw, sh) => { const c = document.createElement("canvas"); c.width = c.height = 240; const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 240, 240); sw ? g.drawImage(img, sx, sy, sw, sh, 0, 0, 240, 240) : g.drawImage(img, 0, 0); return g.getImageData(0, 0, 240, 240).data; };
// face-front x (head units from the eye point, same definition as facereview side_face_front_x_units): leftmost skin px, rows -10..+51 units around the eye line
const isSkin = (R, G, B) => R > 175 && G > 140 && R - B > 22 && R - B < 120 && R >= G && 0.3 * R + 0.59 * G + 0.11 * B > 150;
const front = (d) => { let x0 = 240; for (let y = 144 - 16; y < 144 + 84; y++) for (let x = 0; x < 240; x++) { const k = 4 * (y * 240 + x); if (isSkin(d[k], d[k + 1], d[k + 2])) { x0 = Math.min(x0, x); break; } } return +((x0 - 120) * ${K} / 4).toFixed(1); };
const iou = (a, b) => { let i = 0, u = 0; for (let k = 0; k < a.length; k++) { i += a[k] && b[k]; u += a[k] || b[k]; } return +(100 * i / u).toFixed(1); };
window.run = async () => {
  const ref = await load(${JSON.stringify("../../../" + IMG)}), out = {};
  for (const c of cases) {
    const r = px(ref, c.ox - 30, c.oy - 36, 60, 60), A = px(await load("data:image/svg+xml," + encodeURIComponent(c.all))), H = px(await load("data:image/svg+xml," + encodeURIComponent(c.hair)));
    const m = (d, f) => { const o = new Uint8Array(240 * 240); for (let k = 0; k < o.length; k++) o[k] = f(d[4 * k], d[4 * k + 1], d[4 * k + 2]) ? 1 : 0; return o; };
    const refAll = m(r, (R, G, B) => Math.min(R, G, B) < 222), refHair = m(r, (R, G, B) => 0.3 * R + 0.59 * G + 0.11 * B < 105);
    const RL = px(await load("data:image/svg+xml," + encodeURIComponent(c.real)));
    out[c.name] = { face_front_ref: front(r), face_front_ours: front(RL), silhouette: iou(refAll, m(A, (R) => R < 128)), hair: iou(refHair, m(H, (R) => R < 128)) };
    // diff picture: red = reference only, blue = ours only, grey = both (hair masks)
    const oh = m(H, (R) => R < 128), cv = document.createElement("canvas"); cv.width = cv.height = 240; const g = cv.getContext("2d"), im = g.createImageData(240, 240);
    for (let k = 0; k < oh.length; k++) { const a = refHair[k], b = oh[k]; im.data.set(a && b ? [120, 120, 120, 255] : a ? [230, 40, 40, 255] : b ? [40, 90, 230, 255] : [255, 255, 255, 255], 4 * k); }
    g.putImageData(im, 0, 0); out[c.name].diff = cv.toDataURL();
  }
  return out;
};
</script></body>`;
writeFileSync("output/dev/parts/headscore.html", html);
console.log("ok");
