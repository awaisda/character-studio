// Scaffold a new character (or a variation) from an existing one: takes characters/<from>/ data, sets id and name,
// merges optional overrides, checks the result and only then writes it. The engine is shared; a character is data.
// Usage: node tools/newchar.mjs <from> <to> "<Name>" [overrides.json]
//   overrides.json: { "palette": {key: "#hex"}, "shape": {slider: n}, "spec": {field: value}, "head": {table: rows}, "reference": {...} }
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { dataErrors, lookErrors, looks, assertData } from "../engine/validate.js";

export function newCharacter(from, to, name, o = {}) {
  if (!/^[a-z][a-z0-9_]*$/.test(to)) throw new Error("id must be lowercase letters, digits, _");
  const src = `characters/${from}`, dst = `characters/${to}`;
  if (!existsSync(src)) throw new Error(`no ${src}`);
  if (existsSync(dst)) throw new Error(`${dst} exists: not overwriting`);
  for (const k in o) if (!["palette", "shape", "spec", "head", "reference"].includes(k)) throw new Error(`overrides: unknown key "${k}"`);
  // data files only (no rendered sheets)
  const data = Object.fromEntries(readdirSync(src).filter((f) => f.endsWith(".json")).map((f) => [f, JSON.parse(readFileSync(`${src}/${f}`, "utf8"))]));
  const spec = data["spec.json"], palette = data["palette.json"], head = data["head.json"];
  Object.assign(spec, o.spec, { id: `${to}_001`, name, shape: { ...spec.shape, ...o.shape } });
  Object.assign(palette, o.palette);
  // a hairstyle is a set of tables: the old one's tied hair and ears do not stay behind with new crown tables
  if (o.head?.crown) { delete head.tails; delete head.ears; if (!o.head.tails) delete spec.hair.tied; }
  Object.assign(head, o.head); Object.assign(data["reference.json"] ?? {}, o.reference);
  assertData(to, dataErrors({ ...spec, head }, palette));
  // the hair and eye names follow the new colours and tables
  for (const [part, v] of Object.entries(looks(palette, head))) Object.assign(spec[part], v);
  assertData(to, lookErrors({ ...spec, head }, palette));
  mkdirSync(dst, { recursive: true });
  for (const f in data) writeFileSync(`${dst}/${f}`, JSON.stringify(data[f], null, 2) + "\n");
  return dst;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [from, to, name, ov] = process.argv.slice(2);
  if (!from || !to || !name) { console.error('usage: node tools/newchar.mjs <from> <to> "<Name>" [overrides.json]'); process.exit(1); }
  try {
    const dst = newCharacter(from, to, name, ov ? JSON.parse(readFileSync(ov, "utf8")) : {});
    console.log(`made ${dst} from characters/${from}; next: CHAR=${to} node tools/sheets.mjs  (and set reference.json if there is a reference sheet)`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
