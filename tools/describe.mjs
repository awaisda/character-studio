// Description -> character: reads a filled docs/character-form.md and makes characters/<id>/ (data only, no code edit).
// usage: node tools/describe.mjs <form.md> [id]     answers the rig cannot draw are refused with the list of choices
import { readFileSync, rmSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { newCharacter } from "./newchar.mjs";
import { readCharacter } from "./character.mjs";
import { HAIR_COLOURS, EYE_COLOURS } from "../engine/schema.js";

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** hex moved toward another hex by u (0..1) */
const mix = (a, b, u) => "#" + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * u).toString(16).padStart(2, "0")).join("").toUpperCase();
const dark = (c, u) => mix(c, "#000000", u), light = (c, u) => mix(c, "#FFFFFF", u);

const CLOTH = { safed: "#FBFBF8", cream: "#EFE2BC", kaala: "#2B2B30", grey: "#8E929C", navy: "#1F2A4A", neela: "#3F6FA8", laal: "#B8383A", maroon: "#6E2433", hara: "#3F6B4C", peela: "#E3BE4F", gulabi: "#E3A0AE", jamni: "#6A4A86", bhoora: "#7A5640" };
const SKIN = { gori: "#FBD8C2", gandumi: "#E8B894", sanwli: "#C68E68", gehri: "#8E5B40" };
const HAIR = { kaale: "black", "gehre bhoore": "dark brown", bhoore: "brown", "halke bhoore": "light brown", auburn: "auburn", laal: "red", sunehre: "blonde", grey: "grey", safed: "white" };
const EYES = { "gehri bhoori": "dark brown", bhoori: "brown", hazel: "hazel", hari: "green", neeli: "blue", grey: "grey" };
const named = (map, hexes) => Object.fromEntries(Object.entries(map).map(([k, v]) => [k, hexes[v]]));

/** Form text -> { heading: answer } */
export function readForm(md) {
  const out = {};
  for (const part of md.split(/^## /m).slice(1)) {
    const answer = part.match(/^Jawab:[ \t]*(.*)$/m);
    out[part.split(/\r?\n/)[0].trim()] = answer ? answer[1].trim() : "";
  }
  return out;
}

/** Answers -> newCharacter arguments; throws one Error that lists every answer to fix. */
export function formToCharacter(a) {
  const bad = [];
  const need = (q) => { const v = a[q] ?? ""; if (!v) bad.push(`${q}: jawab khaali hai`); return v; };
  const pick = (q, map) => {
    const v = need(q).toLowerCase(); if (!v) return undefined;
    if (!Object.hasOwn(map, v)) { bad.push(`${q}: "${a[q]}" abhi nahi ban sakta. Chune: ${Object.keys(map).join(" / ")}`); return undefined; }
    return map[v];
  };
  const colour = (q, map) => (/^#[0-9a-f]{6}$/i.test(a[q] ?? "") ? a[q].toUpperCase() : pick(q, map));
  const name = need("Naam"), age = Number(need("Umar"));
  if (a.Umar && !(Number.isInteger(age) && age >= 1 && age <= 110)) bad.push(`Umar: "${a.Umar}" 1 se 110 tak ka poora number nahi`);
  pick("Jins", { aurat: 1 }); pick("Baalon ka style", { seedhe: 1 });
  const height = pick("Qad", { chhota: 0.9, darmiyana: 1, lamba: 1.1 });
  const body = pick("Jism", { dubla: { weight: 0.9, waist: 0.95, hips: 1, bust: 0.85 }, darmiyana: { weight: 1.05, waist: 1, hips: 1.08, bust: 1 }, bhara: { weight: 1.3, waist: 1.2, hips: 1.2, bust: 1.2 } });
  const face = pick("Chehra", { lamba: "zara", gol: "mira" }), length = pick("Baalon ki lambai", { kandhe: "mira", kamar: "zara" });
  const skin = colour("Jild", SKIN), iris = colour("Aankhein", named(EYES, EYE_COLOURS)), hair = colour("Baalon ka rang", named(HAIR, HAIR_COLOURS));
  const top = pick("Oopar ka kapda", { vest: "vest", shirt: "shirt", cardigan: "cardigan" }), topColour = colour("Oopar ka rang", CLOTH);
  const bottom = pick("Neeche ka kapda", { skirt: { bottom: "skirt", skirtPattern: "plain" }, "check skirt": { bottom: "skirt", skirtPattern: "plaid" }, pants: { bottom: "pants" } }), low = colour("Neeche ka rang", CLOTH);
  const tie = colour("Tie", { nahi: "nahi", ...CLOTH }), socks = pick("Mozay", { ghutne: "knee", takhne: "ankle" });
  const personality = need("Personality").split(",").map((s) => s.trim()).filter(Boolean);
  const VOICES = { "aurat ki urdu awaz": "ur-PK-UzmaNeural", "english awaz": "en-US-AriaNeural" };
  const v = a.Awaz ?? "", tts = VOICES[v.toLowerCase()] ?? v;
  if (v && !/^[a-z]{2}-[A-Z]{2}-\w+Neural$/.test(tts)) bad.push(`Awaz: "${v}" maloom nahi. Chune: ${Object.keys(VOICES).join(" / ")} / ur-PK-UzmaNeural jaisa naam`);
  if (bad.length) throw new Error(`Form mein ${bad.length} jawab theek karein:\n  ${bad.join("\n  ")}`);

  const zara = readCharacter("zara").spec, from = { zara: zara.head, mira: readCharacter("mira").spec.head };
  const palette = {
    skin, skinShadow: mix(skin, "#8A4A34", 0.28), skinHighlight: light(skin, 0.5), skinLine: mix(skin, "#6E3325", 0.45), faceLine: mix(skin, "#6E3325", 0.5), skinShade: mix(skin, "#8A4A34", 0.16), blush: mix(skin, "#E0605A", 0.4),
    hair, hairShadow: dark(hair, 0.35), hairHighlight: light(hair, 0.3), hairLine: dark(hair, 0.55), hairRim: light(hair, 0.15), hairCastShadow: mix(skin, dark(hair, 0.35), 0.4), brow: dark(hair, 0.25),
    iris, irisTop: dark(iris, 0.45), irisBottom: light(iris, 0.25), irisDark: dark(iris, 0.6), irisGlow: light(iris, 0.42), irisLine: dark(iris, 0.7),
    skirt: low, skirtShadow: dark(low, 0.25), skirtLine: dark(low, 0.5), skirtStripe: light(low, 0.4),
  };
  // a shirt without a vest takes the colour; a vest or cardigan is worn over the white shirt
  if (top === "shirt") Object.assign(palette, { shirt: topColour, shirtShadow: dark(topColour, 0.14) });
  else Object.assign(palette, { vest: topColour, vestShadow: dark(topColour, 0.22), vestLine: dark(topColour, 0.45) });
  if (tie !== "nahi") Object.assign(palette, { tie, tieShadow: dark(tie, 0.28) });
  return {
    name, id: name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, ""),
    overrides: {
      palette, shape: { height, ...body }, head: { face: from[face].face, curtain: from[length].curtain, side: from[length].side },
      spec: { age, personality, face: { ...zara.face, shape: face === "zara" ? "long soft oval, tapered jaw" : "short and wide, soft jaw" }, outfit: { top, ...bottom, tie: tie !== "nahi", socks }, ...(tts && { voice: { tts } }) },
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [form, id] = process.argv.slice(2);
  if (!form) { console.error("usage: node tools/describe.mjs <form.md> [id]   (form: docs/character-form.md)"); process.exit(1); }
  try {
    const c = formToCharacter(readForm(readFileSync(form, "utf8"))), dst = newCharacter("zara", id || c.id, c.name, c.overrides);
    rmSync(`${dst}/reference.json`); // Zara's picture says nothing about this character
    console.log(`ban gaya: ${dst}\nAbhi tasveer ya video par asar nahi: Umar, Personality, Awaz.\nSheet (PowerShell): $env:CHAR="${id || c.id}"; npm run sheets`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
