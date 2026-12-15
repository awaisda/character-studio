// Motion test: every gesture/action rendered at 6 frames from the front and from 3/4 (yaw 40),
// plus a numeric collision report (hands, fingers, elbows, forearms vs torso, skirt, head, thighs).
// Usage: node output/dev/motiontest.mjs [dir]  -> output/dev/<dir>/<name>.svg + collisions.json (dir default mt)
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { createCharacter } from "../../engine/character.js";
import { createScene } from "../../engine/scene.js";
import { toSvg } from "../../adapters/svg/svg.js";
import { skeleton, REST } from "../../systems/body.js";
import { handBasis, fingerChains, resolvePose } from "../../systems/hands.js";
import { shapedVolumes } from "../../systems/volumes.js";
import { GESTURES, ACTIONS } from "../../systems/gestures.js";
import { add, sub, mul, mv, lerp } from "../../engine/math.js";

const spec = JSON.parse(readFileSync(`characters/${process.env.CHAR || "zara"}/spec.json`)); if (process.env.SHAPE) spec.shape = JSON.parse(process.env.SHAPE); // e.g. SHAPE='{"weight":1.5}'
const pal = JSON.parse(readFileSync(`characters/${process.env.CHAR || "zara"}/palette.json`));
const OUT = `output/dev/${process.argv[2] || "mt"}`; // separate folder per run so a review in progress is not overwritten
mkdirSync(OUT, { recursive: true });
const DUR = 3, T = [0.15, 0.5, 0.9, 1.3, 1.8, 2.5];
const ITEMS = [...Object.keys(GESTURES).map((g) => ["gesture", g]), ...["walk", "jump", "sit", "turn"].map((a) => ["action", a])];
const transpose = (m) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];

// inside-ness of a body-local point vs an elliptical section table: < 1 means inside
function sectionDepth(tbl, q) {
  if (q[1] < tbl[0][0] || q[1] > tbl[tbl.length - 1][0]) return Infinity;
  let i = tbl.findIndex((l) => l[0] >= q[1]); if (i <= 0) i = 1;
  const A = tbl[i - 1], B = tbl[i], u = (q[1] - A[0]) / (B[0] - A[0] || 1);
  const a = lerp(A[1], B[1], u), back = lerp(A[2], B[2], u), front = lerp(A.at(-1), B.at(-1), u);
  const d = q[2] > 0 ? front : back;
  return Math.hypot(q[0] / a, q[2] / d);
}
function probes(p, sk) {
  const out = [];
  for (const s of ["L", "R"]) {
    const el = sk[`elbow${s}`], wr = sk[`wrist${s}`];
    out.push([`elbow${s}`, el]);
    for (const f of [0.5]) out.push([`forearm${s}`, add(el, mul(sub(wr, el), f))]);
    out.push([`wrist${s}`, wr]);
    const B = handBasis(sk, p, s), J = resolvePose(p[`hand.${s}.pose`], p[`hand.${s}.pose.from`], p[`hand.${s}.mix`]);
    const toBody = ([u, v, w]) => add(B.origin, add(add(mul(B.T, u), mul(B.Y, v)), mul(B.Z, w)));
    for (const ch of fingerChains(J)) out.push([`${ch.name}${s}`, toBody(ch.pts.at(-1))]);
  }
  return out;
}
function collisions(p) {
  const sk = skeleton(p), Mi = transpose(sk.Mu), hits = [];
  const toRest = (q) => add(mv(Mi, sub(q, sk.pelvis)), [0, REST.pelvisY, 0]);
  const headR = 47 * REST.headScale;
  for (const [name, q] of probes(p, sk)) {
    const r = toRest(q);
    const V = shapedVolumes(), torso = sectionDepth(V.TORSO, r), skirt = sectionDepth(V.SKIRT, r); // the slider shape, not the authored one
    const head = Math.hypot(...sub(q, sk.head.center)) / headR;
    let thigh = Infinity;
    for (const s of ["L", "R"]) {
      const a = sk[`hip${s}`], b = sk[`knee${s}`], ab = sub(b, a), t = Math.max(0, Math.min(1, (sub(q, a)[0] * ab[0] + sub(q, a)[1] * ab[1] + sub(q, a)[2] * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2)));
      thigh = Math.min(thigh, Math.hypot(...sub(q, add(a, mul(ab, t)))) / 23);
    }
    for (const [vol, d] of [["torso", torso], ["skirt", skirt], ["head", head], ["thigh", thigh]])
      if (d < 0.92) hits.push({ part: name, into: vol, depth: +(1 - d).toFixed(2) }); // depth: 0 = surface, 1 = centre
  }
  return hits;
}

const report = {};
for (const [kind, name] of ITEMS) {
  let body = "", n = 0;
  report[name] = [];
  for (const [row, yaw] of [[0, 0], [1, 40]]) {
    const c = createCharacter(spec, pal, { id: "z" });
    const s = createScene({ duration: DUR, fps: 24 }).addCharacter(c, { seed: 3, base: { "body.yaw": yaw } });
    const opts = { at: 0.1, duration: 2.6 };
    if (kind === "gesture") s.gesture("z", name, opts); else s.action("z", name, name === "walk" ? { ...opts, from: -60, to: 60 } : name === "turn" ? { ...opts, from: yaw, to: yaw + 150 } : name === "sit" ? { ...opts, duration: 2.2, hold: true } : opts);
    s.camera({ x: [[0, 0]], y: [[0, name === "jump" ? -380 : -318]], zoom: [[0, name === "jump" ? 0.8 : 0.95]] }); s.bake();
    for (const t of T) {
      const f = `${name}_${n++}.svg`;
      writeFileSync(`${OUT}/${f}`, toSvg(s.drawAt(t), { width: 1280, height: 720, background: "#fff" }).replace(/viewBox="[^"]*"/, `viewBox="440 20 400 680"`));
      body += `<image href="${f}" x="${90 + T.indexOf(t) * 200}" y="${10 + row * 340}" width="200" height="340"/><text x="${95 + T.indexOf(t) * 200}" y="${26 + row * 340}" font-size="12" font-family="Segoe UI">t=${t}s</text>`;
      if (row === 0 || true) for (const h of collisions(s.poseAt("z", t))) report[name].push({ t, yaw, ...h });
    }
    body += `<text x="6" y="${row * 340 + 170}" font-size="14" font-family="Segoe UI" font-weight="700">${yaw ? "3/4" : "front"}</text>`;
  }
  writeFileSync(`${OUT}/${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="1290" height="700"><rect width="100%" height="100%" fill="#fff"/><text x="6" y="22" font-size="18" font-family="Segoe UI" font-weight="700">${name}</text>${body}</svg>`);
}
writeFileSync(`${OUT}/collisions.json`, JSON.stringify(report, null, 1));
const worst = Object.entries(report).map(([k, v]) => [k, v.length, Math.max(0, ...v.map((h) => h.depth))]);
console.log("item  hits  maxDepth\n" + worst.map((w) => w.join("  ")).join("\n"));
