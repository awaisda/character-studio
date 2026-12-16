// One character in several outfits and hairstyles from styles/, on one sheet. Data only: nothing in characters/ changes.
// usage: node tools/variants.mjs <id> [outfits] [hairstyles] [out.svg]    names separated by commas; "own" = what the character has
//   node tools/variants.mjs sana own,casual own,bun     (then: python tools/shot.py <out.svg> <out.png> 1.5)
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { createCharacter } from "../engine/character.js";
import { toSvg } from "../adapters/svg/svg.js";
import { loadCharacter, library } from "./character.mjs";

const [id, outfits = "own", hairs = "own", out = `output/variants/${id}.svg`] = process.argv.slice(2);
if (!id) { console.error(`usage: node tools/variants.mjs <id> [outfits] [hairstyles] [out.svg]\noutfits: own, ${Object.keys(library("outfits")).join(", ")}\nhairstyles: own, ${Object.keys(library("hair")).join(", ")}`); process.exit(1); }
try {
  const looks = outfits.split(",").flatMap((outfit) => hairs.split(",").map((hair) => ({ outfit, hair }))), n = looks.length, w = Math.min(300, 1260 / n), own = (k) => (k === "own" ? undefined : k);
  const cells = looks.map(({ outfit, hair }, i) => {
    const { spec, palette } = loadCharacter(id, { outfit: own(outfit), hair: own(hair) }), zoom = Math.min(0.84, w / 300);
    const r = createCharacter(spec, palette, { id: `v${i}` }).draw({ "body.yaw": 18, "hand.L.pose": "relaxed", "hand.R.pose": "relaxed" }, { camera: { x: 0, y: -330, zoom, cx: w / 2, cy: 370 } });
    return toSvg([r], { width: w, height: 660 }).replace("<svg ", `<svg x="${10 + i * w}" y="20" `) + `<text x="${10 + (i + 0.5) * w}" y="700" font-family="Segoe UI, Arial" font-size="14" fill="#22222a" text-anchor="middle">${outfit} + ${hair}</text>`;
  });
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720"><rect width="1280" height="720" fill="#F3F5F7"/>${cells.join("")}</svg>`);
  console.log(`wrote ${out}`);
} catch (e) { console.error(e.message); process.exit(1); }
