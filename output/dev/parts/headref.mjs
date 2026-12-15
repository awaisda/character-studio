// Head vs reference: for front / side / back, the reference crop, our head at the same scale, and our outlines over the
// reference (red). Row below: our head turning 0..180. Usage: node output/dev/parts/headref.mjs [out.svg]
import { writeFileSync } from "node:fs";
import { headParts, checkHead, useHead } from "../../../parts/head.js";
import { loadCharacter } from "../../../tools/character.mjs";
const { spec, palette: pal } = loadCharacter("zara");
useHead(spec.head);
checkHead(pal);
let defs = "", n = 0;
const draw = (items, outlineOnly = false) => items.map((it) => {
  const st = outlineOnly ? `fill="none" stroke="#E0203A" stroke-width="0.9" opacity="0.9"` : `fill="${it.fill || "none"}" stroke="${it.stroke || "none"}" stroke-width="${it.sw || 0}" stroke-linecap="round" stroke-linejoin="round" opacity="${it.opacity ?? 1}"`;
  let clip = "";
  if (it.clip && !outlineOnly) { const id = `c${n++}`; defs += `<clipPath id="${id}"><path d="${it.clip}" clip-rule="${it.clipRule || "nonzero"}"/></clipPath>`; clip = ` clip-path="url(#${id})"`; }
  if (it.ellipse) { const [cx, cy, rx, ry] = it.ellipse; return `<ellipse cx="${cx}" cy="${cy}" rx="${Math.abs(rx)}" ry="${ry}" ${st}${clip}/>`; }
  return `<path d="${it.d}" ${st}${clip}/>`;
}).join("");
// placeholder shoulders so layers read like on the body (designed later)
const body = (yaw) => { const s = Math.abs(Math.cos((yaw * Math.PI) / 180)) * 0.62 + 0.38; return `<path d="M ${-26 * s} 66 C ${-70 * s} 70 ${-95 * s} 78 ${-100 * s} 100 L ${-100 * s} 190 L ${100 * s} 190 L ${100 * s} 100 C ${95 * s} 78 ${70 * s} 70 ${26 * s} 66 Z" fill="${pal.shirt}" stroke="#8a7a70" stroke-width="0.8"/>`; };
const head = (yaw, withBody = true, outlineOnly = false) => { const h = headParts(yaw, pal); return draw(h.filter((i) => i.layer === "behind"), outlineOnly) + (withBody && !outlineOnly ? body(yaw) : "") + draw(h.filter((i) => i.layer === "front"), outlineOnly); };
// reference crop window in image px, with where our origin sits (px) for that view; 1 px = 2.43 units
const K = 2.43, views = [["front", 0, 193.5, 56.3], ["side", -90, 291, 55.6], ["back", 180, 384.3, 56.3]];
let out = "";
views.forEach(([name, yaw, ox, oy], i) => {
  const vb = `${ox - 30} ${oy - 36} 60 72`, img = `<image href="../ref-imgzara2.jpg" width="640" height="384"/>`;
  const ours = `<g transform="translate(${ox} ${oy}) scale(${1 / K})">`;
  const x = 10 + i * 420, w = 130, h = 156;
  out += `<text x="${x}" y="16" font-family="Segoe UI" font-size="13" font-weight="700">${name}: reference | ours | overlay</text>`;
  out += `<svg x="${x}" y="22" width="${w}" height="${h}" viewBox="${vb}">${img}</svg>`;
  out += `<svg x="${x + w + 4}" y="22" width="${w}" height="${h}" viewBox="${vb}"><rect x="0" y="0" width="640" height="384" fill="#fff"/>${ours}${head(yaw)}</g></svg>`;
  out += `<svg x="${x + 2 * w + 8}" y="22" width="${w}" height="${h}" viewBox="${vb}">${img}${ours}${head(yaw, false, true)}</g></svg>`;
});
[0, 30, 60, 90, 135, 180, -45].forEach((y, i) => {
  out += `<text x="${20 + i * 180}" y="205" font-family="Segoe UI" font-size="12">yaw ${y}</text><svg x="${i * 180}" y="210" width="180" height="300" viewBox="-110 -95 220 367">${head(y)}</svg>`;
});
if (process.argv[3] === "face") {
  out = `<svg x="0" y="0" width="420" height="420" viewBox="163.5 21.3 60 60"><image href="../ref-imgzara2.jpg" width="640" height="384"/></svg>`;
  out += `<svg x="430" y="0" width="420" height="420" viewBox="-72.9 -85 145.8 145.8">${head(0)}</svg>`;
  out += `<svg x="860" y="0" width="420" height="420" viewBox="-72.9 -85 145.8 145.8">${head(-90)}</svg>`;
  writeFileSync(process.argv[2], `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="420" viewBox="0 0 1280 420"><rect width="100%" height="100%" fill="#fff"/><defs>${defs}</defs>${out}</svg>`);
  process.exit(0);
}
if (process.argv[3] === "close") {
  out = "";
  [0, 35, 90, 180].forEach((y, i) => { out += `<svg x="${i * 320}" y="0" width="320" height="400" viewBox="-75 -90 150 187">${head(y)}</svg>`; });
  writeFileSync(process.argv[2], `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="400" viewBox="0 0 1280 400"><rect width="100%" height="100%" fill="#fff"/><defs>${defs}</defs>${out}</svg>`);
  process.exit(0);
}
writeFileSync(process.argv[2] || "output/dev/parts/headref.svg", `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="515" viewBox="0 0 1280 515"><rect width="100%" height="100%" fill="#fff"/><defs>${defs}</defs>${out}</svg>`);
console.log("ok");
