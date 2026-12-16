// The one Node loader of a character: spec.json (with head.json as spec.head) + palette.json, checked.
import { readFileSync } from "node:fs";
import { dataErrors, lookErrors, looks, assertData } from "../engine/validate.js";

const root = new URL("../characters/", import.meta.url);
export function readCharacter(id) {
  const read = (f) => {
    try { return JSON.parse(readFileSync(new URL(`${id}/${f}.json`, root), "utf8")); }
    catch (err) { throw new Error(`characters/${id}/${f}.json: ${err.code === "ENOENT" ? "file not found" : err.message}`); }
  };
  return { spec: { ...read("spec"), head: read("head") }, palette: read("palette") };
}

/** The shared wardrobe, styles/hair.json | faces.json | outfits.json: new entries there need no code. */
export const library = (name) => JSON.parse(readFileSync(new URL(`../styles/${name}.json`, import.meta.url), "utf8"));
const entry = (name, key) => { const all = library(name); if (!Object.hasOwn(all, key)) throw new Error(`styles/${name}.json has no "${key}" (have: ${Object.keys(all).join(", ")})`); return all[key]; };
/** head.json tables with another hairstyle: face, neck and features stay. */
export const withHair = ({ face, neck, features }, key) => { const { label, ...hair } = entry("hair", key); return { face, neck, ...(features && { features }), ...hair }; };
/** The same person in another outfit and/or hairstyle from styles/. Nothing is written. */
export function wear({ spec, palette }, { outfit, hair } = {}) {
  if (outfit) { const o = entry("outfits", outfit); spec = { ...spec, outfit: o.outfit }; palette = { ...palette, ...o.palette }; }
  if (hair) { const head = withHair(spec.head, hair); spec = { ...spec, head, hair: { texture: spec.hair.texture, ...looks(palette, head).hair } }; }
  return { spec, palette };
}
/** Optional style = { outfit, hair }: names in styles/; default from CHAR_OUTFIT and CHAR_HAIR, so every tool can use them. */
export function loadCharacter(id = process.env.CHAR || "zara", style = { outfit: process.env.CHAR_OUTFIT, hair: process.env.CHAR_HAIR }) {
  const c = wear(readCharacter(id), style), e = dataErrors(c.spec, c.palette);
  assertData(id, e.length ? e : lookErrors(c.spec, c.palette));
  return c;
}
