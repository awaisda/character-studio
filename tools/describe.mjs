// Description -> character: reads a filled docs/character-form.md and makes characters/<id>/ (data only, no code edit).
// usage: node tools/describe.mjs <form.md> [id]     answers the rig cannot draw are refused with the list of choices
import { readFileSync, rmSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { newCharacter } from "./newchar.mjs";
import { library, withHair } from "./character.mjs";
import { HAIR_COLOURS, EYE_COLOURS } from "../engine/schema.js";
import { looks } from "../engine/validate.js";

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** hex moved toward another hex by u (0..1) */
const mix = (a, b, u) => "#" + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * u).toString(16).padStart(2, "0")).join("").toUpperCase();
const dark = (c, u) => mix(c, "#000000", u), light = (c, u) => mix(c, "#FFFFFF", u);

const CLOTH = { safed: "#FBFBF8", cream: "#EFE2BC", kaala: "#2B2B30", grey: "#8E929C", navy: "#1F2A4A", neela: "#3F6FA8", laal: "#B8383A", maroon: "#6E2433", hara: "#3F6B4C", peela: "#E3BE4F", gulabi: "#E3A0AE", jamni: "#6A4A86", bhoora: "#7A5640" };
const SKIN = { gori: "#FBD8C2", gandumi: "#E8B894", sanwli: "#C68E68", gehri: "#8E5B40" };
const HAIR = { kaale: "black", "gehre bhoore": "dark brown", bhoore: "brown", "halke bhoore": "light brown", auburn: "auburn", laal: "red", sunehre: "blonde", grey: "grey", safed: "white" };
const EYES = { "gehri bhoori": "dark brown", bhoori: "brown", hazel: "hazel", shehad: "amber", hari: "green", neeli: "blue", grey: "grey" };
// the choices of the shared wardrobe (styles/): a new entry there is a new answer here
const byLabel = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [v.label, k]));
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
  if (a.Umar?.trim() && (age < 4 || (age > 12 && age < 16))) bad.push(`Umar: ${age} saal ka jism abhi nahi hai. Chune: 4 se 12 (bacha), ya 16 aur zyada`);
  const child = age >= 4 && age <= 12;
  /** A question that may stay empty. */
  const maybe = (q, map, empty) => (a[q] ? pick(q, map) : empty);
  const FACES = library("faces"), HAIRS = library("hair"), sex = pick("Jins", { aurat: "female", mard: "male" }), man = sex === "male", hairStyle = pick("Baalon ka style", byLabel(HAIRS));
  const height = pick("Qad", { chhota: 0.9, darmiyana: 1, lamba: 1.1 });
  const body = pick("Jism", man
    ? { dubla: { weight: 0.92, waist: 0.95, hips: 1, thighs: 0.95, arms: 1.02 }, darmiyana: { weight: 1.06, waist: 1, hips: 1, thighs: 1, arms: 1.12 }, bhara: { weight: 1.26, waist: 1.18, hips: 1.05, thighs: 1.05, arms: 1.1 } }
    : { dubla: { weight: 0.9, waist: 0.95, hips: 1, bust: 0.75 }, darmiyana: { weight: 1.02, waist: 1, hips: 1.05, bust: 0.85 }, bhara: { weight: 1.3, waist: 1.2, hips: 1.15, bust: 1 } });
  const face = pick("Chehra", { ...byLabel(FACES.shapes), baizvi: "oval" });
  const beard = maybe("Daarhi", { nahi: "none", moonch: "moustache", daarhi: "full" }, "none"), glasses = maybe("Chashma", { nahi: false, haan: true }, false);
  if (beard && beard !== "none" && (sex === "female" || child)) bad.push("Daarhi: sirf mard ke liye hai. Chune: nahi");
  const skin = colour("Jild", SKIN), iris = colour("Aankhein", named(EYES, EYE_COLOURS)), hair = colour("Baalon ka rang", named(HAIR, HAIR_COLOURS));
  const top = pick("Oopar ka kapda", { vest: "vest", shirt: "shirt", cardigan: "cardigan", "t-shirt": "tshirt", hoodie: "hoodie", kurta: "kurta", frock: "frock" }), topColour = colour("Oopar ka rang", CLOTH);
  const bottom = pick("Neeche ka kapda", { skirt: { bottom: "skirt", skirtPattern: "plain" }, "check skirt": { bottom: "skirt", skirtPattern: "plaid" }, pants: { bottom: "pants" }, shalwar: { bottom: "shalwar" }, shorts: { bottom: "shorts" }, "kuch nahi": { bottom: "none" } }), low = colour("Neeche ka rang", CLOTH);
  const overKind = maybe("Upar ki layer", { nahi: "none", waistcoat: "waistcoat", "khula cardigan": "cardigan" }, "none"), scarf = maybe("Dupatta", { nahi: false, haan: true }, false);
  const layer = overKind !== "none" || scarf ? colour("Layer ka rang", CLOTH) : null, sleeves = maybe("Aasteen", { chhoti: "short", "kohni tak": "elbow", poori: "long" }, top === "kurta" || top === "shirt" ? "long" : "short");
  const pattern = maybe("Design", { saada: "plain", dhaariyan: "stripes", border: "border" }, "plain"), trim = a["Design ka rang"] ? colour("Design ka rang", CLOTH) : "#FBFBF8", sockColour = a["Mozon ka rang"] ? colour("Mozon ka rang", CLOTH) : null;
  const tie = colour("Tie", { nahi: "nahi", ...CLOTH }), socks = pick("Mozay", { ghutne: "knee", takhne: "ankle" });
  const shoes = maybe("Jootay", { loafers: "loafers", sneakers: "sneakers" }, "loafers"), shoeColour = a["Jooton ka rang"] ? colour("Jooton ka rang", CLOTH) : shoes === "sneakers" ? "#F1EFEA" : "#4A2E1F";
  if (tie && tie !== "nahi" && ["tshirt", "hoodie", "kurta", "frock"].includes(top)) bad.push(`Tie: ${a["Oopar ka kapda"]} ke saath tie nahi banti. Chune: nahi`);
  // the figures (systems/wardrobe.js) wear these; the school clothes, hoodie and skirts still sit on the first rig body, adults only
  const figure = ["tshirt", "shirt", "kurta", "frock"].includes(top) && ["pants", "shalwar", "shorts", "none"].includes(bottom?.bottom) && tie === "nahi" ? (child ? "child" : "adult") : null;
  if (!figure && top && bottom) {
    if (child) bad.push("Kapde: bachay ke liye t-shirt / shirt / kurta / frock, pants / shalwar / shorts ke saath, tie ke baghair");
    else if (["frock"].includes(top) || ["shalwar", "shorts", "none"].includes(bottom.bottom) || overKind !== "none" || scarf || pattern !== "plain") bad.push(`Kapde: ${a["Oopar ka kapda"]} aur ${a["Neeche ka kapda"]} is layer ya design ke saath abhi nahi bante`);
    if (face === "oval") bad.push("Chehra: baizvi sirf t-shirt / shirt / kurta / frock wale jism ke saath hai. Chune: gol / lamba / chaura");
  }
  if (bottom?.bottom === "none" && top !== "frock") bad.push("Neeche ka kapda: \"kuch nahi\" sirf frock ke saath chalta hai");
  const personality = need("Personality").split(",").map((s) => s.trim()).filter(Boolean);
  const VOICES = { "aurat ki urdu awaz": "ur-PK-UzmaNeural", "mard ki urdu awaz": "ur-PK-AsadNeural", "buzurg aurat ki urdu awaz": "ur-IN-GulNeural", "buzurg mard ki urdu awaz": "ur-IN-SalmanNeural", "bachi ki urdu awaz": "ur-IN-GulNeural", "bachay ki urdu awaz": "ur-PK-UzmaNeural", "english awaz": "en-US-AriaNeural" };
  // tone moves the whole voice (pitch and throat size) up for a child, down for an old person
  const HOW = { "buzurg aurat ki urdu awaz": { rate: "-8%", tone: 0.92 }, "buzurg mard ki urdu awaz": { rate: "-10%", tone: 0.9 }, "bachi ki urdu awaz": { rate: "+4%", tone: 1.3 }, "bachay ki urdu awaz": { rate: "+4%", tone: 1.2 } };
  const v = a.Awaz ?? "", tts = VOICES[v.toLowerCase()] ?? v;
  if (v && !/^[a-z]{2}-[A-Z]{2}-\w+Neural$/.test(tts)) bad.push(`Awaz: "${v}" maloom nahi. Chune: ${Object.keys(VOICES).join(" / ")} / ur-PK-UzmaNeural jaisa naam`);
  if (bad.length) throw new Error(`Form mein ${bad.length} jawab theek karein:\n  ${bad.join("\n  ")}`);

  // age shows on the face and in the back: first lines from 40, an old person from 60
  const old = Math.max(0, Math.min(1, (age - 40) / 25)), features = { ...FACES.features[man ? "mard" : "aurat"] };
  if (old) Object.assign(features, { tall: +(features.tall * (1 - 0.2 * old)).toFixed(2), lash: +Math.max(0.8, features.lash * (1 - 0.4 * old)).toFixed(2) });
  const shape = { height: +(height * (1 - 0.04 * old)).toFixed(3), head: 1.02, shoulders: +((man ? 1.2 : 1) * (1 - 0.05 * old)).toFixed(3), thighs: 1, arms: 1, bust: 1, ...body };
  if (figure) Object.assign(features, FACES.figureFeatures[child ? "bacha" : man ? "mard" : "aurat"], child && { lash: man ? 1.15 : 1.75, brow: man ? 3.8 : 2.8 }), old && Object.assign(features, { eye: +(features.eye * (1 - 0.1 * old)).toFixed(2), lash: +(features.lash * (1 - 0.35 * old)).toFixed(2), nose: +((features.nose ?? 1) * (1 + 0.15 * old)).toFixed(2) });
  if (figure && !child) Object.assign(shape, man ? { size: 1, arms: 1, bust: 1 } : { size: 0.97, arms: 1 }, { height: +((1 + (height - 1) * 0.6) * (1 - 0.04 * old)).toFixed(3), head: man ? 1.12 : 1.13, shoulders: +(1 - 0.05 * old).toFixed(3) });
  if (child) { const u = (age - 4) / 8, f = { dubla: 0.9, darmiyana: 1, bhara: 1.22 }[a.Jism?.toLowerCase()]; for (const k in shape) delete shape[k]; Object.assign(shape, { size: +((0.62 + 0.24 * u) * (0.6 + 0.4 * height)).toFixed(3), head: +(1.46 - 0.2 * u).toFixed(3), height: +(0.86 + 0.2 * u).toFixed(3), weight: f, waist: f > 1 ? 1.1 : 1 }); }
  const palette = {
    skin, skinShadow: mix(skin, "#8A4A34", 0.28), skinHighlight: light(skin, 0.5), skinLine: mix(skin, "#6E3325", 0.45), faceLine: mix(skin, "#6E3325", 0.5), skinShade: mix(skin, "#8A4A34", 0.16), blush: mix(skin, "#E0605A", 0.4),
    hair, hairShadow: dark(hair, 0.35), hairHighlight: light(hair, 0.3), hairLine: dark(hair, 0.55), hairRim: light(hair, 0.15), hairCastShadow: mix(skin, dark(hair, 0.35), 0.4), brow: dark(hair, Math.max(...rgb(hair)) > 150 ? 0.4 : 0.25), mouthLine: mix(skin, "#6A1F22", 0.62), mouthRest: mix(skin, "#8A3A34", 0.4), crease: mix(skin, "#6E3325", 0.35), lowerLash: mix(skin, "#3A1F18", 0.6),
    shoe: shoeColour, shoeSole: shoes === "sneakers" ? (Math.min(...rgb(shoeColour)) > 170 ? low : "#F1EFEA") : dark(shoeColour, 0.45),
    iris, irisTop: dark(iris, 0.45), irisBottom: light(iris, 0.25), irisDark: dark(iris, 0.6), irisGlow: light(iris, 0.42), irisLine: dark(iris, 0.7),
    skirt: low, skirtShadow: dark(low, 0.25), skirtLine: dark(low, 0.5), skirtStripe: light(low, 0.4),
  };
  if (sockColour) Object.assign(palette, { socks: sockColour, socksShadow: dark(sockColour, 0.2), socksLight: light(sockColour, 0.35) });
  if (figure) Object.assign(palette, { vest: topColour, vestShadow: mix(topColour, "#2A2048", 0.2), vestLine: mix(topColour, "#241A38", 0.5), shirt: trim, shirtShadow: dark(trim, 0.14), skirtShadow: mix(low, "#2A2048", 0.2) }, layer && { tie: layer, tieShadow: mix(layer, "#2A2048", 0.24) });
  // a shirt or t-shirt takes the colour itself; the other tops use the knit colours
  else if (top === "shirt" || top === "tshirt") Object.assign(palette, { shirt: topColour, shirtShadow: dark(topColour, 0.14) });
  else Object.assign(palette, { vest: topColour, vestShadow: dark(topColour, 0.22), vestLine: dark(topColour, 0.45) });
  if (tie !== "nahi") Object.assign(palette, { tie, tieShadow: dark(tie, 0.28) });
  // the bones and cheeks of each age. child: short face, full low cheeks, round chin, small nose; man: cheekbones and a long jaw;
  // old: hollow temples and cheeks, loose flesh along the jaw, a longer lower face, a bigger nose
  const hump = (y, c, s) => Math.exp(-(((y - c) / s) ** 2));
  const shapeOf = () => FACES.figures[face].face.map(([y, w, zf, zb, r]) => {
    const jaw = Math.max(0, Math.min(1, (y - 20) / 15)) * (y < 48 ? 1 : 0.6), tipW = w > 0.5 ? 1 : 0;
    const age = child ? 1.04 + 0.09 * hump(y, 25, 15) + 0.12 * hump(y, 44, 7) : (man ? 1 + 0.06 * jaw + 0.02 * hump(y, 9, 8) - 0.02 * hump(y, 27, 6) : 1 + 0.015 * hump(y, 8, 9) - 0.035 * hump(y, 31, 8)) - old * (0.06 * hump(y, -14, 14) + 0.06 * hump(y, 22, 8) - 0.13 * hump(y, 42, 8));
    return [y > 0 ? +(y * (child ? 0.88 : (man ? 1.04 : 1) * (1 + 0.035 * old))).toFixed(2) : y, +(w * age * tipW).toFixed(2), +(zf - 2.5 * old * hump(y, 24, 7)).toFixed(2), zb, +(r * (child ? 0.5 : man ? 1.15 : 1) * (1 + 0.2 * old)).toFixed(2)];
  });
  const head = withHair({ face: figure ? shapeOf() : FACES.shapes[face].face, neck: FACES.neck, features }, hairStyle), real = looks(palette, head);
  return {
    name, id: name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, ""),
    overrides: {
      palette, shape, head,
      spec: { age, personality, body: sex, ...(figure && { figure }), ...(old > 0.6 && { stoop: +old.toFixed(2) }), face: { shape: (figure ? FACES.figures : FACES.shapes)[face].shape, eyes: man ? "medium" : "big", ...real.face, nose: "small anime", blush: !man, beard, glasses, wrinkles: +old.toFixed(2) }, hair: { texture: "straight", ...real.hair }, outfit: { top, ...bottom, ...(figure && { over: overKind, sleeves, pattern, scarf }), tie: tie !== "nahi", socks, shoes }, ...(tts && { voice: { tts, ...HOW[v.toLowerCase()] } }) },
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [form, id] = process.argv.slice(2);
  if (!form) { console.error("usage: node tools/describe.mjs <form.md> [id]   (form: docs/character-form.md)"); process.exit(1); }
  try {
    const c = formToCharacter(readForm(readFileSync(form, "utf8"))), dst = newCharacter("sana", id || c.id, c.name, c.overrides);
    rmSync(`${dst}/reference.json`, { force: true }); // no picture behind this character
    console.log(`ban gaya: ${dst}\nAbhi tasveer ya video par asar nahi: Personality, Awaz.\nSheet (PowerShell): $env:CHAR="${id || c.id}"; npm run sheets`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
