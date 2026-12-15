// The one Node loader of a character: spec.json (with head.json as spec.head) + palette.json, checked.
import { readFileSync } from "node:fs";
import { dataErrors, lookErrors, assertData } from "../engine/validate.js";

const root = new URL("../characters/", import.meta.url);
export function readCharacter(id) {
  const read = (f) => {
    try { return JSON.parse(readFileSync(new URL(`${id}/${f}.json`, root), "utf8")); }
    catch (err) { throw new Error(`characters/${id}/${f}.json: ${err.code === "ENOENT" ? "file not found" : err.message}`); }
  };
  return { spec: { ...read("spec"), head: read("head") }, palette: read("palette") };
}
export function loadCharacter(id = process.env.CHAR || "zara") {
  const c = readCharacter(id), e = dataErrors(c.spec, c.palette);
  assertData(id, e.length ? e : lookErrors(c.spec, c.palette));
  return c;
}
