// Scaffold a new character (or a variation) from an existing one: copies characters/<from>/ data, sets id and name,
// merges optional overrides. The engine is shared; a character is data.
// Usage: node tools/newchar.mjs <from> <to> "<Name>" [overrides.json]
//   overrides.json: { "palette": {key: "#hex"}, "shape": {slider: n}, "proportions": {...}, "reference": {...} }
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, copyFileSync, statSync } from "node:fs";
const [from, to, name, ov] = process.argv.slice(2);
if (!from || !to || !name) { console.error('usage: node tools/newchar.mjs <from> <to> "<Name>" [overrides.json]'); process.exit(1); }
if (!/^[a-z][a-z0-9_]*$/.test(to)) { console.error("id must be lowercase letters, digits, _"); process.exit(1); }
const src = `characters/${from}`, dst = `characters/${to}`;
if (!existsSync(src)) { console.error(`no ${src}`); process.exit(1); }
if (existsSync(dst)) { console.error(`${dst} exists: not overwriting`); process.exit(1); }
mkdirSync(dst, { recursive: true });
// data files only (no rendered sheets)
for (const f of readdirSync(src)) if (statSync(`${src}/${f}`).isFile() && f.endsWith(".json")) copyFileSync(`${src}/${f}`, `${dst}/${f}`);
const o = ov ? JSON.parse(readFileSync(ov, "utf8")) : {};
const rw = (f, fn) => { const p = `${dst}/${f}`; if (!existsSync(p)) return; const j = JSON.parse(readFileSync(p, "utf8")); fn(j); writeFileSync(p, JSON.stringify(j, null, 2) + "\n"); };
rw("spec.json", (s) => { s.id = `${to}_001`; s.name = name; if (o.shape) s.shape = { ...s.shape, ...o.shape }; if (o.proportions) s.proportions = { ...s.proportions, ...o.proportions }; });
rw("palette.json", (p) => Object.assign(p, o.palette || {}));
rw("reference.json", (r) => Object.assign(r, o.reference || {}));
console.log(`made ${dst} from ${src}; next: CHAR=${to} node tools/sheets.mjs  (and set reference.json if there is a reference sheet)`);
