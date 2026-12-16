// Conversation script + spoken lines -> a normal timeline (tools/render.mjs draws it). The script says who walks where, who says
// what with which gesture and how the others take it; the small human things (turning, glancing, nodding, blinking, being
// a moment late) are added here for everybody, from each character's age and seed.
// usage: node tools/talk.mjs <scene.json> <outDir>   reads <outDir>/lines.json (written by talk.py), writes <outDir>/talk.timeline.json
import { readFileSync, writeFileSync } from "node:fs";
import { createCharacter } from "../engine/character.js";
import { createScene } from "../engine/scene.js";
import { rng } from "../engine/math.js";
import { mannerOf, beatsFromCues } from "../systems/human.js";
import { loadCharacter } from "./character.mjs";
import { KITE } from "./backdrops.mjs";

const [src, out] = process.argv.slice(2), sc = JSON.parse(readFileSync(src, "utf8")), spoken = JSON.parse(readFileSync(`${out}/lines.json`, "utf8"));
const end = spoken.at(-1).at + spoken.at(-1).duration + sc.tail, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const stage = createScene({ duration: end }); // only its walking plans are used here
const people = sc.stage.map((p, i) => {
  const { spec, palette } = loadCharacter(p.char), base = { "root.x": p.x, "root.y": p.y ?? 0, "body.yaw": p.yaw }, seed = 11 + i * 7;
  stage.addCharacter(createCharacter(spec, palette, { id: p.char }), { base, seed });
  return { id: p.char, seed, base, m: mannerOf(spec), r: rng(seed * 101), events: [], busy: [] };
});
const who = (id) => people.find((p) => p.id === id) || (() => { throw new Error(`"${id}" is not on the stage`); })();
const target = (id) => (id === "kite" ? { x: KITE.x, y: KITE.y } : who(id).id);
const at = (id, t) => (id === "kite" ? { x: KITE.x, headY: KITE.y, yaw: 0 } : stage.placeAt(id, t));
const put = (p, e) => p.events.push({ ...e, at: +e.at.toFixed(3) });
const face = (p, t, text, dur = 0.4 / p.m.pace) => { const [name, k] = text.split(":"); put(p, { type: "expression", name, intensity: +(k ?? 1), duration: +dur.toFixed(2), at: t }); };
const move = (p, t, m) => { const { who: _, at: __, ...q } = m; stage.move(p.id, { ...q, at: t }); put(p, { type: "move", ...q, at: t }); p.busy.push([t - 0.1, t + 3]); };
const free = (p, t, d = 0.6) => p.busy.every(([a, b]) => t + d < a || t > b);
/** Turns the body with steps when the person to look at is behind the shoulder. */
const turnTo = (p, id, t) => { if (!free(p, t)) return; const b = at(p.id, t), q = at(id, t), want = Math.sign(q.x - b.x) * 26; if (Math.abs(want - b.yaw) > 34) move(p, t, { yaw: want }); };
const watch = (p, id, t) => put(p, { type: "watch", target: target(id), at: Math.max(0, t) });
const act = (p, name, t, duration, s, beats, tgt) => put(p, { type: "act", name, at: t, duration: +duration.toFixed(2), s, ...(beats && { beats: beats.map((b) => +b.toFixed(2)) }), ...(tgt && { target: target(tgt) }) });
// the arm on the side a turned body faces stands clear of the trunk: the whole movement of the hand can be seen
const lead = (p, t, id) => ((id ? at(id, t).x < at(p.id, t).x : at(p.id, t).yaw < 0) ? "R" : "L");

for (const p of people) { face(p, 0, sc.start?.[p.id] || "neutral", 0.01); put(p, { type: "key", key: "hair.wind", keys: [[0, 0.22], [end, 0.22]], at: 0 }); }
// walks first: shots, turns and gestures read where people are
const rel = (v, i) => { const L = spoken[i]; if (typeof v !== "string") return L.at + v; const m = v.match(/^end([+-][\d.]+)?$/); return L.at + L.duration + +(m?.[1] ?? 0); };
for (const m of sc.opening || []) move(who(m.who), m.at, m);
// who comes in first is noticed, by one after the other
if (sc.opening?.[0]) people.filter((p) => p.id !== sc.opening[0].who).forEach((p, i) => watch(p, sc.opening[0].who, sc.opening[0].at + 0.35 + i * 0.27 + p.m.wait));
sc.lines.forEach((L, i) => { for (const m of L.moves || []) move(who(m.who), rel(m.at, i), m); });

const cam = { x: [], y: [], zoom: [] }, cues = {}, WIDE = { x: 20, y: -292, zoom: 0.95 };
const frame = (shot, t, max = 2) => {
  if (shot === "wide") return WIDE;
  const g = shot.map((id) => at(id, t)), l = Math.min(...g.map((p) => p.x)) - 120, r = Math.max(...g.map((p) => p.x)) + 120;
  // everybody who stands in the frame keeps the head, and the shortest one in the shot is seen down to the waist
  const inside = people.map((p) => at(p.id, t)).filter((p) => p.x > l - 60 && p.x < r + 60), top = Math.min(...inside.map((p) => p.headY)) - 95, low = Math.max(...g.map((p) => p.headY)) + 190;
  const zoom = clamp(Math.min(1280 / (r - l + 60), 720 / (low - top)), 1, max);
  return { x: (l + r) / 2, y: top + 360 / zoom, zoom };
};
// one camera that glides from shot to shot and keeps creeping: nobody jumps to another place between two frames
const glide = (t, shot, max, d = 0.95) => { const f = frame(shot, t + 1.2, max); for (const k in cam) { const v = cam[k], last = v.at(-1); if (last) { const t0 = Math.max(last[0] + 0.05, t); v.push([t0, last[1] * (k === "zoom" ? 1.025 : 1)], [t0 + d, f[k]]); } else v.push([t, f[k]]); } };
glide(0, "wide");


sc.lines.forEach((L, i) => {
  const { at: t0, duration } = spoken[i], p = who(L.who), t1 = t0 + duration, beats = (spoken[i].beats ?? beatsFromCues(spoken[i].cues)).map((b) => b + t0), s = L.side || lead(p, t0, L.act === "show" && L.to);
  if (i) glide(t0 - 0.75, L.shot, L.zoom);
  cues[`line${i}`] = spoken[i].cues;
  put(p, { type: "line", cues: `line${i}`, at: t0 });
  // the speaker: looks, turns, breathes in, speaks with the hand on the stresses, and lets the hand sink after the last word
  face(p, t0 - 0.25, L.face); watch(p, L.to, t0 - 0.45 / p.m.pace); turnTo(p, L.to === "kite" ? "kite" : L.to, t0 - 0.4);
  act(p, L.act, t0 - 0.3 / p.m.pace, duration + (L.act === "show" ? 1.3 : 0.75) / p.m.pace, s, beats, L.act === "show" ? L.to : null);
  put(p, { type: "nod", at: t0, times: beats.filter((_, j) => j % 2 === 0 || duration < 2).map((b) => +b.toFixed(2)), amp: 6, brow: 0.35 });
  if (L.hop) put(p, { type: "hop", at: Math.max(t0 + 0.15, (beats[0] ?? t0) - 0.3), height: 26 });
  // a glance aside in a long line, as people do while they think
  if (duration > 2.6) { watch(p, people.filter((q) => q !== p && q.id !== L.to)[i % 4].id, t0 + duration * 0.5); watch(p, L.to, t0 + duration * 0.5 + 0.75); }
  for (const q of people) if (q !== p) {
    const R = L.react?.[q.id] || {}, d = (q.m.wait + 0.45 * q.r()) * (L.to === q.id ? 0.4 : 1) + (R.late ?? 0) * 0.5, seen = t0 + (L.all ? duration * 0.4 : 0) + d;
    watch(q, L.all || L.who, seen); turnTo(q, L.all || L.who, seen + 0.25);
    // listeners do not stare: some check another face for a moment and come back
    if (!L.all && duration > 1.9 && q.r() < 0.6) { const others = people.filter((x) => x !== q && x !== p), o = L.to !== q.id && L.to !== "kite" ? L.to : others[Math.floor(q.r() * others.length)].id, g = t0 + duration * (0.45 + 0.25 * q.r()); watch(q, o, g); watch(q, L.who, g + 0.6 + 0.4 * q.r()); }
    if (R.face) face(q, t0 + duration * 0.4 + d * 1.2, R.face);
    if (R.act) act(q, R.act, t0 + duration * 0.45 + d, 1.9 / Math.sqrt(q.m.pace), lead(q, t0 + duration * 0.5));
    if (R.hop) put(q, { type: "hop", at: t0 + duration * 0.5 + d, height: 22 });
    const n = R.nod ?? (q.r() < 0.35 ? 1 : 0);
    if (n) put(q, { type: "nod", at: t0, times: Array.from({ length: n }, (_, j) => +(t0 + duration * (0.5 + 0.12 * q.r()) + d + j * 0.36 / q.m.pace).toFixed(2)), amp: 7 });
  }
  if (L.after) glide(L.gap ? t1 - 0.2 : t0 + duration * 0.4, L.after);

});
const tail = end - sc.tail + 0.15;
for (const E of sc.ending || []) {
  const p = who(E.who), t = tail + (E.late ?? 0);
  if (E.act) act(p, E.act, t, Math.min(2.6, end - t + 0.6), lead(p, t, E.target), null, E.target);
  if (E.target) watch(p, E.target, t - 0.1);
  if (E.hop) for (const k of [0.35, 1.05]) put(p, { type: "hop", at: t + k, height: 24 });
  if (E.nod) put(p, { type: "nod", at: t, times: Array.from({ length: E.nod }, (_, j) => +(t + 0.4 + j * 0.45).toFixed(2)), amp: 7 });
}
for (const p of people) p.events.sort((a, b) => a.at - b.at);
for (const k in cam) cam[k].push([Math.max(end, cam[k].at(-1)[0] + 0.1), cam[k].at(-1)[1] * (k === "zoom" ? 1.03 : 1)]);
writeFileSync(`${out}/talk.timeline.json`, JSON.stringify({ title: sc.title, duration: +end.toFixed(3), fps: sc.fps, width: sc.width, height: sc.height, backdrop: sc.backdrop, dialogue: sc.lines.map((L, i) => ({ who: L.who, at: spoken[i].at, roman: L.roman, script: L.script })), camera: cam, cues, characters: people.map(({ id, seed, base, events }) => ({ id, char: id, seed, base, events })) }, null, 1));
console.log(`timeline ${end.toFixed(1)} s, ${sc.lines.length} lines, ${people.length} characters`);
