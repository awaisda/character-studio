// Check character data. usage: node tools/check.mjs [--sync] [id ...]   (no id = every character)
// --sync: first write the hair and eye names the data really shows into spec.json (after colours were sampled from a picture)
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { loadCharacter, readCharacter } from "./character.mjs";
import { dataErrors, looks, assertData } from "../engine/validate.js";

const args = process.argv.slice(2), sync = args.includes("--sync"), given = args.filter((a) => a !== "--sync");
const ids = given.length ? given : readdirSync("characters").filter((d) => existsSync(`characters/${d}/spec.json`));
let bad = 0;
for (const id of ids) {
  try {
    if (sync) {
      const { spec, palette } = readCharacter(id), f = `characters/${id}/spec.json`, raw = JSON.parse(readFileSync(f, "utf8"));
      assertData(id, dataErrors(spec, palette));
      for (const [part, v] of Object.entries(looks(palette, spec.head))) Object.assign(raw[part], v);
      writeFileSync(f, JSON.stringify(raw, null, 2) + "\n");
    }
    loadCharacter(id);
    console.log(`ok ${id}`);
  } catch (e) { bad++; console.error(e.message); }
}
process.exit(bad ? 1 : 0);
