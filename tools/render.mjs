// Render the demo timeline to SVG frames + scene.json/timeline.json + perf numbers.
// usage: node tools/render.mjs <timeline.json> <outDir> [--every N] [--only t1,t2]
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { createCharacter } from "../engine/character.js";
import { createScene, applyTimeline } from "../engine/scene.js";
import { toSvg } from "../adapters/svg/svg.js";
import { validateDrawList } from "../engine/drawlist.js";
import { loadCharacter } from "./character.mjs";
import { BACKDROPS } from "./backdrops.mjs";

const [tlPath, out] = process.argv.slice(2);
const every = +(process.argv.find((a) => a.startsWith("--every="))?.split("=")[1] ?? 1);
const only = process.argv.find((a) => a.startsWith("--only="))?.split("=")[1]?.split(",").map(Number);
const [shard, shards] = (process.argv.find((a) => a.startsWith("--shard="))?.split("=")[1] ?? "0/1").split("/").map(Number); // frames f with f % shards == shard, to run several at once
const tl = JSON.parse(readFileSync(tlPath, "utf8"));
const CHAR = process.env.CHAR || "zara";
const cueFile = existsSync(`${out}/cues.edit.json`) ? `${out}/cues.edit.json` : `${out}/cues.json`;
const cues = existsSync(cueFile) ? JSON.parse(readFileSync(cueFile, "utf8")).cues : [];
mkdirSync(`${out}/svg`, { recursive: true });

const t0 = performance.now();
const scene = createScene({ duration: tl.duration, fps: tl.fps });
for (const ch of tl.characters) { const { spec, palette } = loadCharacter(ch.char || CHAR); scene.addCharacter(createCharacter(spec, palette, { id: ch.id }), { seed: ch.seed, base: ch.base || {} }); }
applyTimeline(scene, tl, { cues: tl.cues || { dialogue: cues } });
scene.bake();
const bakeMs = performance.now() - t0;

// backdrop: soft studio wall + floor; floor line follows the camera so the ground stays put
const backdrop = (cam) => {
  const fy = cam.cy + (0 - cam.y) * cam.zoom;
  return `<defs><linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E4EEF1"/><stop offset="1" stop-color="#F4F1EA"/></linearGradient>` +
    `<radialGradient id="spot" cx=".5" cy=".45" r=".6"><stop offset="0" stop-color="#FFFFFF" stop-opacity=".7"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient></defs>` +
    `<rect width="1280" height="720" fill="url(#wall)"/><rect width="1280" height="720" fill="url(#spot)"/>` +
    `<rect x="0" y="${fy}" width="1280" height="${Math.max(0, 720 - fy)}" fill="#D9D2C6"/><rect x="0" y="${fy}" width="1280" height="2" fill="#C2B9AB"/>`;
};

const n = Math.round(tl.duration * tl.fps), times = [], errors = [], poses = [];
for (let f = 0; f < n; f += every) {
  const t = f / tl.fps;
  if (f % shards !== shard) continue;
  if (only && !only.some((x) => Math.round(x * tl.fps) === f)) continue;
  const a = performance.now();
  const layers = scene.drawAt(t);
  const svg = toSvg(layers, { width: tl.width, height: tl.height, extra: (BACKDROPS[tl.backdrop] || backdrop)(scene.cameraAt(t), t) });
  times.push(performance.now() - a);
  for (const L of layers) for (const e of validateDrawList(L.items)) errors.push(`f${f}: ${e}`);
  for (const L of layers) if (L.diag?.length) errors.push(`f${f} diag: ${L.diag.join("; ")}`);
  writeFileSync(`${out}/svg/${String(f).padStart(4, "0")}.svg`, svg);
  if (f % 24 === 0) poses.push({ t, pose: scene.poseAt(tl.characters[0].id, t) });
}
const s = [...times].sort((a, b) => a - b), q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
const perf = { frames: times.length, bake_ms: +bakeMs.toFixed(1), frame_ms_median: +q(0.5).toFixed(2), frame_ms_p95: +q(0.95).toFixed(2), frame_ms_max: +s[s.length - 1].toFixed(2), heap_mb: +(process.memoryUsage().heapUsed / 2 ** 20).toFixed(1), rss_mb: +(process.memoryUsage().rss / 2 ** 20).toFixed(1) };
writeFileSync(`${out}/scene.json`, JSON.stringify({ title: tl.title, duration: tl.duration, fps: tl.fps, width: tl.width, height: tl.height, frames: n, scenes: tl.scenes, dialogue: tl.dialogue, characters: tl.characters.map((c) => ({ id: c.id, spec: `characters/${c.char || CHAR}/spec.json`, seed: c.seed })), cues: cueFile.split("/").pop() }, null, 1));
writeFileSync(`${out}/timeline.json`, JSON.stringify({ ...tl, visemeCues: cues, poseSamples: poses }, null, 1));
writeFileSync(`${out}/perf.json`, JSON.stringify({ ...perf, drawlist_errors: errors.length, first_errors: errors.slice(0, 20) }, null, 1));
console.log(JSON.stringify({ ...perf, drawlist_errors: errors.length, first_errors: errors.slice(0, 5) }));
