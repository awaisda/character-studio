// Contact sheet: one character from every side, with expressions, mouth shapes, hands and real garment names; and one sheet of several together.
// usage: node tools/contact.mjs <out folder> <id> [id ...]   -> <id>.svg each + all.svg (pictures: python tools/shot_batch.py <out folder> 2)
import { writeFileSync, mkdirSync } from "node:fs";
import { createCharacter } from "../engine/character.js";
import { toSvg } from "../adapters/svg/svg.js";
import { validateDrawList } from "../engine/drawlist.js";
import { expressionParams } from "../systems/expressions.js";
import { VISEMES } from "../systems/mouth.js";
import { GESTURES } from "../systems/gestures.js";
import { createScene } from "../engine/scene.js";
import { handBasis } from "../systems/hands.js";
import { loadCharacter } from "./character.mjs";
import { garments } from "./garments.mjs";
import { READABLE } from "./readable.mjs";

const [out, ...ids] = process.argv.slice(2);
if (!ids.length) { console.error("usage: node tools/contact.mjs <out folder> <id> [id ...]"); process.exit(1); }
mkdirSync(out, { recursive: true });
let n = 0; const bad = [];
const W = 1280, H = 720, INK = "#22222a", esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
const text = (x, y, t, size = 11, anchor = "middle", weight = 400, fill = INK) => `<text x="${x}" y="${y}" font-family="Segoe UI, Arial" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${esc(t)}</text>`;
const strip = (svg) => svg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
const body = /hand|leg|sock|shoe|short|pants|groundShadow/;
const actor = (id) => {
  const c = loadCharacter(id, {}), at = () => createCharacter(c.spec, c.palette, { id: `k${n++}` }), s0 = createCharacter(c.spec, c.palette).setup({});
  const draw = (pose, camera) => { const r = at().draw(pose, { camera }); bad.push(...validateDrawList(r.items).map((e) => `${id}: ${e}`)); return r; };
  return { ...c, id, draw, size: s0.s, headY: s0.skel.head.center[1] * s0.s, top: (s0.skel.head.center[1] - 78 * 0.7 * (c.spec.shape.head ?? 1)) * s0.s, setup: (p) => createCharacter(c.spec, c.palette).setup(p) };
};
const cell = (layers, x, y, w, h, only) => toSvg(layers, { width: w, height: h, background: "#FFFFFF", ...(only && { only }) }).replace("<svg ", `<svg x="${x}" y="${y}" `) + `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="none" stroke="#0002"/>`;
const bust = (a, pose, w, h, zoom) => { const r = a.draw(pose, { x: pose["body.yaw"] ? middle(a.draw(pose, zero), /^[^.]*\.?face$/)[0] : 0, y: a.headY + 4, zoom, cx: w / 2, cy: h * 0.5 }); return { ...r, items: r.items.filter((i) => i.kind !== "path" || !body.test(i.id)) }; };
/** Middle of a drawn part on screen, for a camera that must land on it whatever the age, size or stoop. */
const middle = (r, re) => { const n = r.items.filter((i) => i.kind === "path" && re.test(i.id)).flatMap((i) => i.d.match(/-?\d+(\.\d+)?/g).map(Number)), X = n.filter((_, i) => i % 2 === 0), Y = n.filter((_, i) => i % 2); return [(Math.min(...X) + Math.max(...X)) / 2, (Math.min(...Y) + Math.max(...Y)) / 2]; };
const zero = { x: 0, y: 0, zoom: 1, cx: 0, cy: 0 };
const VIEWS = [["saamne", 0], ["teen-chauthai", 40], ["side", 90], ["peeche se teen-chauthai", 140], ["peeche", 180]];
/** A moment of real movement: the pose of the running character at t, put back to x 0. */
const moment = (a, t, script, base = {}) => { const s = createScene({ duration: 4 }); s.addCharacter(createCharacter(a.spec, a.palette, { id: "m" }), { seed: 3, base }); script(s); return { ...s.poseAt("m", t), "root.x": 0, "eye.blink": 0 }; };
const held = (name, s = "R") => GESTURES[name]({ u: 0.6, t: 1.4, s });

for (const id of ids) {
  const a = actor(id), { spec, palette: pal } = a, Z = 372 / -a.top;
  const SX = (i) => 78 + i * 130 + (i > 5 ? 62 : 0), fig = !!spec.figure;
  const walking = fig ? moment(a, 1.25, (s) => s.move("m", { at: 0, x: 900 })) : held("wave", "L"), waving = { ...(fig ? moment(a, 1.6, (s) => s.act("m", { name: "wave", at: 0.2, duration: 3, s: "R" }), { "body.yaw": -20 }) : held("wave", "R")), ...expressionParams("happy", 1, true) };
  const front = a.draw({}, { x: 0, y: 0, zoom: 1, cx: 0, cy: 0 }), worn = garments(front.items, spec.outfit, spec.figure);
  const figures = VIEWS.map(([, y], i) => a.draw({ "body.yaw": y }, { x: 0, y: 0, zoom: Z, cx: SX(i), cy: 430 })).concat([a.draw(walking, { x: 0, y: 0, zoom: Z, cx: SX(5), cy: 430 }), a.draw(waving, { x: 0, y: 0, zoom: Z, cx: SX(6), cy: 430 })]);
  const face = READABLE.map((e, i) => cell([bust(a, expressionParams(e, 1, !!spec.figure), 114, 120, 1.12 * (0.78 / (a.size * 0.7 * spec.shape.head)))], 24 + i * 123.5, 462, 114, 120) + text(81 + i * 123.5, 596, e, 11));
  const heads = [0, 40, 90].map((y, i) => cell([bust(a, { "head.yaw": Math.min(y, 40), "body.yaw": y - Math.min(y, 40) }, 78, 84, 0.8 * (0.78 / (a.size * 0.7 * spec.shape.head)))], 24 + i * 84, 608, 78, 84)).join("") + text(148, 706, "sar: saamne, teen-chauthai, side", 10);
  const mouth = [["X", "aaram"], ["A", "M / B / P"], ["C", "E / I"], ["D", "AA"], ["E", "O"], ["F", "U"]].map(([v, t], i) => { const z = 2.6 * (0.78 / (a.size * 0.7 * spec.shape.head)), r = a.draw(VISEMES[v], { x: 0, y: middle(a.draw({}, zero), /mouth/)[1] + 1, zoom: z, cx: 36, cy: 42 }); return cell([{ ...r, items: r.items.filter((q) => q.kind !== "path" || !body.test(q.id)) }], 290 + i * 78, 608, 72, 84) + text(326 + i * 78, 706, t, 10); }).join("");
  const hands = ["relaxed", "open", "wave", "point", "fist"].map((h, i) => {
    const pose = h === "relaxed" ? { "body.yaw": 25, "arm.R.z": 24, "arm.R.y": 186 } : { "arm.R.x": -28, "arm.R.y": -150, "arm.R.z": 18, "arm.R.elbowOut": 0.6, "hand.R.pose": h, "hand.R.roll": -80 }, q = a.setup(pose), B = handBasis(q.skel, q.p, "R"), o = q.toScreen([0, 1, 2].map((j) => q.skel.wristR[j] + B.Y[j] * 22)), c = [o[0] - 640, o[1] - 360 - 320];
    return cell([a.draw(pose, { x: c[0], y: c[1], zoom: 1.2 / a.size, cx: 32, cy: 46 })], 770 + i * 86, 608, 80, 84, new Set(["handR"])) + text(810 + i * 86, 706, h, 10);
  }).join("");
  const keys = [["Baal", pal.hair], ["Aankhein", pal.iris], ["Jild", pal.skin], ...worn.map((g) => [g.name, g.colour])];
  const info = text(1010, 62, `${spec.age} saal, ${{ female: "female", male: "male" }[spec.body]}`, 14, "start", 600) + text(1010, 82, spec.personality.join(", "), 11, "start", 400, "#555") +
    text(1010, 112, "Rang aur kapde (jo waqai bane hain)", 12, "start", 600) + keys.map(([k, c], i) => `<rect x="1010" y="${124 + i * 26}" width="30" height="18" rx="3" fill="${c}" stroke="#0004"/>` + text(1050, 137 + i * 26, k, 12, "start") + text(1250, 137 + i * 26, c, 10, "end", 400, "#888")).join("");
  writeFileSync(`${out}/${id}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#F6F6F3"/><rect x="16" y="46" width="974" height="402" rx="8" fill="#FFFFFF"/>` + text(24, 34, spec.name, 24, "start", 700) +
    figures.map((r) => strip(toSvg([r], { width: W, height: H }))).join("") + VIEWS.map(([t], i) => text(SX(i), 444, t, 11)).join("") + text(SX(5), 444, fig ? "chalte hue" : "harkat: wave", 11) + text(SX(6), 444, "haath hilana", 11) + info + face.join("") + heads + mouth + hands + `</svg>`);
}

// everybody on one floor at their real sizes, and the faces in a row, large and at video size
const cast = ids.map(actor), step = 1240 / cast.length, zoom = Math.min(0.8, 410 / Math.max(...cast.map((a) => -a.top)));
const row = cast.map((a, i) => a.draw(a.spec.figure ? moment(a, 0.9 + i * 0.4, () => {}, { "body.yaw": i % 2 ? -14 : 12 }) : { "hand.L.pose": "relaxed" }, { x: 0, y: 0, zoom, cx: 20 + step * (i + 0.5), cy: 476 }));
writeFileSync(`${out}/all.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#F6F6F3"/><line x1="20" x2="1260" y1="476" y2="476" stroke="#0002"/>` + text(24, 34, `${cast.length} characters, asal qad ka farq`, 20, "start", 700) +
  row.map((r) => strip(toSvg([r], { width: W, height: H }))).join("") + cast.map((a, i) => { const x = 20 + step * (i + 0.5), z = 0.78 / (a.size * 0.7 * a.spec.shape.head); return text(x, 508, `${a.spec.name}, ${a.spec.age}`, 14, "middle", 600) + cell([bust(a, expressionParams("happy", 0.8, true), 130, 150, 1.4 * z)], x - 92, 524, 130, 150) + cell([bust(a, expressionParams("happy", 0.8, true), 48, 48, 0.46 * z)], x + 46, 626, 48, 48); }).join("") + text(640, 700, "Neeche: chehra bara, aur 48 px par", 11) + `</svg>`);
console.log(bad.length ? `DrawList errors: ${bad.slice(0, 6).join("; ")}` : `${ids.length + 1} sheets ok`);
process.exit(bad.length ? 1 : 0);
