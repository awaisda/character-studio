// Model sheets for Zara, all drawn by the live rig (same character in every view).
// usage: node tools/sheets.mjs [outDir]   -> SVG files; tools/shot_batch.py turns them into PNG.
import { writeFileSync, readFileSync, readdirSync, mkdirSync } from "node:fs";
import { createCharacter } from "../engine/character.js";
import { toSvg } from "../adapters/svg/svg.js";
import { EXPRESSION_NAMES, expressionParams } from "../systems/expressions.js";
import { VISEMES, VISEME_NAMES } from "../systems/mouth.js";
import { HAND_POSE_NAMES } from "../systems/hands.js";
import { validateDrawList } from "../engine/drawlist.js";
import { skeleton, SHAPE } from "../systems/body.js";
import { defaultPose } from "../engine/pose.js";
import { handBasis } from "../systems/hands.js";
import { loadCharacter } from "./character.mjs";
import { garments, fitCamera } from "./garments.mjs";

const root = new URL("../", import.meta.url);
const CHAR = process.env.CHAR || "zara";
const { spec, palette: pal } = loadCharacter(CHAR);
const variant = process.env.CHAR_OUTFIT || process.env.CHAR_HAIR;
if (variant && !process.argv[2]) { console.error("CHAR_OUTFIT / CHAR_HAIR is set: give an output folder, or the sheets of the normal look are overwritten"); process.exit(1); }
const out = process.argv[2] || `characters/${CHAR}/model-sheet`;
mkdirSync(out, { recursive: true });
let n = 0;
const inst = () => createCharacter(spec, pal, { id: `s${n++}` });
const BG = "#F3F5F7";
// head cameras follow this character's own height: making it applies its body sliders before the skeleton is read
createCharacter(spec, pal);
const HC = skeleton(defaultPose()).head.center[1] * SHAPE.size, DY = HC + 561;
const label = (x, y, t, size = 15) => `<text x="${x}" y="${y}" font-family="Segoe UI, Arial" font-size="${size}" fill="#3a3a44" text-anchor="middle">${t}</text>`;
const NAME = spec.name.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
const title = (t) => `<text x="24" y="34" font-family="Segoe UI, Arial" font-size="22" font-weight="600" fill="#22222a">${t}</text><text x="1256" y="34" font-family="Segoe UI, Arial" font-size="13" fill="#6a6a78" text-anchor="end">${NAME} · ${spec.id} · rig-rendered</text>`;
const errors = [];
const draw = (pose, camera) => { const r = inst().draw(pose, { camera }); errors.push(...validateDrawList(r.items)); return r; };
// the crops end at the chest: no legs, hands or ground, but the shirt and sleeves stay, or the shoulders look bare
const BODY = ["hand", "leg", "sock", "shoe", "short", "skirt", "pants", "groundShadow"];
const headOnly = (r) => ({ ...r, items: r.items.filter((it) => it.kind !== "path" || !BODY.some((b) => it.id.includes(b))) });
const save = (name, layers, extra = "", opts = {}) => writeFileSync(`${out}/${name}.svg`, toSvg(layers, { background: BG, overlay: extra, ...opts }));

// A-D: turnaround (front, 3/4, profile, back) in a neutral A-pose
const apose = { "arm.L.x": 34, "arm.R.x": -34, "arm.L.y": 168, "arm.R.y": 168, "hand.L.pose": "open", "hand.R.pose": "open", "hand.L.roll": 0, "hand.R.roll": 0 };
const views = [["front", 0], ["three-quarter", 45], ["profile", 90], ["back", 180]];
save("turnaround", views.map(([, y], i) => draw({ ...apose, "body.yaw": y }, { x: 0, y: -318, zoom: 0.95, cx: 170 + i * 313, cy: 370 })),
  title("A–D · Turnaround (A-pose)") + views.map(([nm], i) => label(170 + i * 313, 712, nm)).join(""));
for (const [nm, y] of views) save(`view-${nm}`, [draw({ ...apose, "body.yaw": y }, { x: 0, y: -360, zoom: 0.95, cx: 640, cy: 372 })], title(`${nm} view`));

// grid of clipped cells: each cell is its own nested <svg>, so neighbours never overlap
const cell = (layers, x, y, w, h, name) => toSvg(layers, { width: w, height: h, background: "#FFFFFF" }).replace("<svg ", `<svg x="${x}" y="${y}" `) +
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="none" stroke="#0001"/>` + (name ? `<rect x="${x + w / 2 - Math.min(62, w / 2 - 6)}" y="${y + h - 27}" width="${Math.min(124, w - 12)}" height="22" rx="11" fill="#fffffff0"/>` + label(x + w / 2, y + h - 11, name, 14) : "");
const grid = (items, cols, w, h, cam, opts = {}) => items.map(([name, pose], i) => {
  const x = 20 + (i % cols) * (w + 10), y = 50 + Math.floor(i / cols) * (h + 10);
  let r = draw(pose, { ...cam, cx: w / 2, cy: cam.cy });
  if (opts.headOnly) r = headOnly(r);
  if (opts.filter) { const f = opts.filter[i]; r = { ...r, items: r.items.filter((it) => it.kind !== "path" || !it.id.includes("hoodie") && f.some((x) => it.id.includes(x))) }; }
  return cell([r], x, y, w, h, name);
}).join("");
const sheet = (name, t, body) => writeFileSync(`${out}/${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720"><rect width="1280" height="720" fill="${BG}"/>${title(t)}${body}</svg>`);

// E: 20 expressions (5 x 4)
sheet("expressions", "E · Expressions (20, rig-driven)", grid(EXPRESSION_NAMES.map((e) => [e, expressionParams(e, 1)]), 5, 240, 155, { x: 0, y: -545 + DY, zoom: 0.95, cy: 72 }, { headOnly: true }));

// E2: the expressions that carry a story, large, and each one again at the size of a face in a wide shot
{
  const keys = ["happy", "smug", "angry", "sad", "surprised", "worried"], small = [72, 48, 32];
  const face = (e, w, h, zoom) => toSvg([headOnly(draw(expressionParams(e, 1), { x: 0, y: HC, zoom, cx: w / 2, cy: h * 0.48 }))], { width: w, height: h, background: "#FFFFFF" });
  const at = (svg, x, y) => svg.replace("<svg ", `<svg x="${x}" y="${y}" `);
  sheet("expressions-large", "E2 · Key expressions, large and at video size", keys.map((e, i) => {
    const x = 20 + (i % 3) * 418, y = 50 + Math.floor(i / 3) * 332;
    return at(face(e, 300, 296, 2.6), x, y) + label(x + 150, y + 316, e, 17) + small.map((s, j) => at(face(e, s, s, s / 125), x + 310, y + [0, 90, 156][j]) + label(x + 310 + s / 2, y + [0, 90, 156][j] + s + 11, `${s} px`, 9)).join("");
  }).join(""));
}

// F: 12 eye states (4 x 3), close on the eyes
const eyes = [["neutral", {}], ["happy", expressionParams("happy")], ["angry", expressionParams("angry")], ["sad", expressionParams("sad")], ["surprised", expressionParams("surprised")], ["sleepy", expressionParams("sleepy")],
  ["closed", { "eye.blink": 1 }], ["squinting", { "eye.lower.L": 0.9, "eye.lower.R": 0.9, "eye.open.L": 0.6, "eye.open.R": 0.6 }], ["look left", { "gaze.x": -1 }], ["look right", { "gaze.x": 1 }], ["look up", { "gaze.y": -1 }], ["look down", { "gaze.y": 1 }]];
sheet("eyes", "F · Eyes (12 states)", grid(eyes, 4, 300, 205, { x: 0, y: -556 + DY, zoom: 2.6, cy: 92 }, { headOnly: true }));

// G: 9 visemes (5 x 2), close on the mouth
const visLabel = { X: "X rest", A: "A  M/B/P", B: "B  consonants", C: "C  E / I", D: "D  AA", E: "E  O", F: "F  U / W", G: "G  F / V", H: "H  L" };
sheet("mouth-visemes", "G · Mouth visemes (9)", grid(VISEME_NAMES.map((v) => [visLabel[v], { ...VISEMES[v] }]), 5, 240, 300, { x: 0, y: -528 + DY, zoom: 3.0, cy: 130 }, { headOnly: true }));

// H: hands — 14 poses; forearm raised, palm toward the camera; camera follows each wrist
const ROLL = { thumbsUp: 0, thumbsDown: 180, pinch: -40, holding: -20, handOnHip: -40 };
const fwd = (h) => h.startsWith("thumbs");
const handPose = (h) => ({ "arm.R.x": fwd(h) ? -10 : -28, "arm.R.y": fwd(h) ? 50 : -150, "arm.R.z": fwd(h) ? 85 : 18, "arm.R.elbowOut": 0.6, "hand.R.pose": h, "hand.R.roll": ROLL[h] ?? -80, "hand.R.bend": 0 });
const hands = HAND_POSE_NAMES.map((h, i) => {
  const p = { ...defaultPose(), ...handPose(h) }, sk = skeleton(p), B = handBasis(sk, p, "R");
  const c = [sk.wristR[0] + B.Y[0] * 26, sk.wristR[1] + B.Y[1] * 26];
  return draw(handPose(h), { x: c[0], y: c[1], zoom: 3.2, cx: 100 + (i % 7) * 180, cy: 200 + Math.floor(i / 7) * 290 });
});
save("hands", hands, title("H · Hand poses (14, five articulated fingers)") + HAND_POSE_NAMES.map((h, i) => label(100 + (i % 7) * 180, 330 + Math.floor(i / 7) * 290, h)).join(""), { only: new Set(["handR"]) });

// I: hair construction — each layer group alone (hair ids only), then combined
const hairParts = [[spec.head.tails ? "tied hair" : "hanging hair", spec.head.tails ? ["hair.tail"] : ["hair.curtain"]], ["side locks", ["hair.side"]], ["crown", ["hair.shell"]], ["fringe", ["hair.fringe"]],
  ["crown + fringe", ["hair.shell", "hair.fringe"]], ["shine", ["hair.shine"]], ["combined", ["hair.", "face", "eye", "brow", "mouth", "nose", "ear", "neck", "blush"]], ["combined, back", ["hair.", "face", "ear", "neck"]]];
const hairCam = { x: 0, y: -545 + DY, zoom: 1.55, cy: 140 };
sheet("hair-construction", "I · Hair construction (independent layers)", grid(hairParts.map(([n], i) => [n, { "body.yaw": i === 7 ? 160 : 30 }]), 4, 300, 320, hairCam, { filter: hairParts.map(([, f]) => f) }));

// J: clothing construction — one cell per garment that is really worn, then all of them
const unit = { x: 0, y: 0, zoom: 1, cx: 0, cy: 0 };
const worn = garments(draw({}, unit).items, spec.outfit, spec.figure);
/** One cell showing only the items `has` accepts, framed to fill it. */
const wornCell = (has, pose, x, y, w, h, name) => {
  const pick = (cam) => { const r = draw(pose, cam); return { ...r, items: r.items.filter(has) }; };
  return cell([pick(fitCamera(pick(unit).items, w, h))], x, y, w, h, name);
};
sheet("clothing-construction", "J · Clothing construction (separate garments)", [...worn, { name: "All garments", has: (it) => worn.some((g) => g.has(it)) }]
  .map((g, i) => wornCell(g.has, { ...apose, "body.yaw": 20 }, 20 + (i % 4) * 310, 50 + Math.floor(i / 4) * 330, 300, 320, g.name)).join(""));

// Character sheet in the classic anime settei layout: 3-view, colour key, expressions, details
{
  const W = 1280, H = 720, natural = { "hand.L.pose": "relaxed", "hand.R.pose": "relaxed" };
  const front = draw({ ...natural, "arm.L.x": 6, "arm.L.y": 150, "arm.L.z": -10, "arm.L.elbowOut": 1, "hand.L.pose": "handOnHip", "hand.L.roll": -95, "hand.L.bend": 25, ...expressionParams("happy", 0.45) }, { x: 0, y: -318, zoom: 0.9, cx: 420, cy: 372 });
  const side = draw({ ...natural, "body.yaw": 90 }, { x: 0, y: -318, zoom: 0.9, cx: 610, cy: 372 });
  const back = draw({ ...natural, "body.yaw": 180, "arm.R.x": -6, "arm.R.y": 150, "arm.R.z": -10, "arm.R.elbowOut": 1, "hand.R.pose": "handOnHip", "hand.R.roll": -95, "hand.R.bend": 25 }, { x: 0, y: -318, zoom: 0.9, cx: 805, cy: 372 });
  const head = (pose, cx, cy, z = 1.25) => headOnly(draw(pose, { x: 0, y: HC, zoom: z, cx, cy }));
  const box = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#3a3a44" stroke-width="1"/>`;
  const txt = (x, y, t, size = 13, anchor = "start", weight = 400) => `<text x="${x}" y="${y}" font-family="Segoe UI, Arial" font-size="${size}" font-weight="${weight}" fill="#22222a" text-anchor="${anchor}">${t}</text>`;
  const keys = [["Hair", pal.hair], ["Eyes", pal.iris], ["Skin", pal.skin], ...worn.map((g) => [g.name, g.colour])];
  const swatches = keys.map(([n, c], i) => `<rect x="26" y="${262 + i * 30}" width="34" height="20" fill="${c}" stroke="#0004"/>` + txt(70, 277 + i * 30, `${n} <tspan fill="#777" font-size="11">${c}</tspan>`, 12)).join("");
  const exprs = [["happy", 0.9], ["smug", 0.9], ["surprised", 1], ["angry", 0.9]];
  const exprCells = exprs.map(([e, v], i) => cell([head({ ...expressionParams(e, v), "head.yaw": 12 }, 130, 58, 0.85)], 1000, 60 + i * 152, 260, 146, e)).join("");
  // shoes, the tie (or the top when there is none) and the skirt or trousers
  const by = (re) => worn.find((g) => re.test(g.name)), shown = [by(/Loafers|Sneakers/), by(/tie/) ?? worn[0], by(/skirt|Trousers/)];
  const details = shown.map((g, i) => wornCell(g.has, { "body.yaw": i ? 0 : 70 }, 26 + i * 102, 560, 95, 140, g.name)).join("");
  const portrait = cell([head({ ...expressionParams("happy", 0.6), "head.yaw": 18, "gaze.x": -0.3 }, 105, 76, 1.05)], 26, 64, 210, 170, "");
  const body = [front, side, back].map((r) => toSvg([r], { width: W, height: H })).map((svg) => svg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "")).join("");
  writeFileSync(`${out}/character-sheet.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#FAFAF8"/>` +
    txt(26, 44, `${NAME}<tspan dx="14" font-size="14" font-weight="400">${spec.id} · 3-view</tspan>`, 30, "start", 700) +
    portrait + txt(26, 252, "Colour key", 13, "start", 600) + swatches +
    [["FRONT", 420], ["SIDE", 610], ["BACK", 805]].map(([t, x]) => txt(x, 696, t, 14, "middle", 600)).join("") +
    `<line x1="320" y1="${372 + 318 * 0.9}" x2="900" y2="${372 + 318 * 0.9}" stroke="#0002"/>` + body +
    txt(1000, 50, "Expressions", 13, "start", 600) + exprCells + txt(26, 552, "Details", 13, "start", 600) + details + `</svg>`);
}

// palette strip: only colours that some sheet above really draws
const drawn = readdirSync(out).filter((f) => f.endsWith(".svg") && f !== "palette.svg").map((f) => readFileSync(`${out}/${f}`, "utf8")).join("").toUpperCase();
const sw = Object.entries(pal).filter(([, v]) => drawn.includes(v.toUpperCase())).slice(0, 50).map(([k, v], i) => `<rect x="${30 + (i % 10) * 124}" y="${70 + Math.floor(i / 10) * 125}" width="100" height="70" rx="8" fill="${v}" stroke="#0002"/>` + label(80 + (i % 10) * 124, 160 + Math.floor(i / 10) * 125, k, 12) + label(80 + (i % 10) * 124, 176 + Math.floor(i / 10) * 125, v, 11)).join("");
writeFileSync(`${out}/palette.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><rect width="1280" height="720" fill="${BG}"/>${title("Palette")}${sw}</svg>`);
console.log(errors.length ? `DrawList errors: ${errors.slice(0, 8).join("; ")}` : "all sheets valid");
