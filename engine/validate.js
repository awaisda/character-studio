// Data checks: wrong character data stops with a list of problems instead of drawing something quietly wrong.
import { SPEC, PALETTE, HEAD_TABLES, HAIR_COLOURS, EYE_COLOURS, HAIR_LENGTHS } from "./schema.js";

const typeOf = (v) => (Array.isArray(v) ? "array" : v === null ? "null" : typeof v);
const isType = (v, t) => (t === "integer" ? Number.isInteger(v) : t === "number" ? Number.isFinite(v) : typeOf(v) === t);

/** Problems of `v` against a schema, as "path: problem" strings. Covers only the keywords schema.js uses. */
export function schemaErrors(s, v, path) {
  const types = [s.type].flat();
  if (!types.some((t) => isType(v, t))) return [`${path}: expected ${types.join(" or ")}, got ${v === undefined ? "nothing" : JSON.stringify(v)?.slice(0, 40)}`];
  const e = [], say = (m) => e.push(`${path}: ${m}`);
  if (typeof v === "string") {
    if (s.enum && !s.enum.includes(v)) say(`"${v}" is not one of: ${s.enum.join(", ")}`);
    if (s.pattern && !new RegExp(s.pattern).test(v)) say(`"${v}" does not match ${s.pattern}`);
    if (v.trim().length < (s.minLength ?? 0)) say("must not be empty");
  }
  if (typeof v === "number" && (v < s.minimum || v > s.maximum)) say(`${v} is outside ${s.minimum ?? "-"}..${s.maximum ?? "-"}`);
  if (Array.isArray(v)) {
    if (v.length < (s.minItems ?? 0) || v.length > (s.maxItems ?? Infinity)) say(`has ${v.length} items, needs ${s.minItems === s.maxItems ? s.minItems : `at least ${s.minItems}`}`);
    v.forEach((x, i) => e.push(...schemaErrors(s.items, x, `${path}[${i}]`)));
  } else if (typeof v === "object") {
    for (const k of s.required ?? []) if (v[k] === undefined) e.push(`${path}.${k}: missing`);
    for (const k in v) {
      if (s.properties && Object.hasOwn(s.properties, k)) e.push(...schemaErrors(s.properties[k], v[k], `${path}.${k}`));
      else if (s.additionalProperties === false) e.push(`${path}.${k}: unknown field (known: ${Object.keys(s.properties).join(", ")})`);
    }
  }
  return e;
}

/** Problems that would break or bend the drawing. spec.head holds head.json. */
export function dataErrors(spec, palette) {
  const e = [...schemaErrors(SPEC, spec, "spec"), ...schemaErrors(PALETTE, palette, "palette")];
  if (!spec?.head) return [...e, "head: missing (load characters/<id>/head.json into spec.head, see tools/character.mjs)"];
  const h = schemaErrors(HEAD_TABLES, spec.head, "head");
  if (!h.length) for (const k of ["face", "crown", "curtain"]) spec.head[k].forEach((r, i, t) => { if (i && !(r[0] > t[i - 1][0])) h.push(`head.${k}[${i}]: rows must go down, y ${r[0]} comes after ${t[i - 1][0]}`); });
  if (!h.length) (spec.head.tails ?? []).forEach((t, i) => { if (t.pts.length !== t.w.length) h.push(`head.tails[${i}]: ${t.pts.length} points but ${t.w.length} widths`); });
  return [...e, ...h];
}

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const nearest = (names, dist) => Object.keys(names).reduce((a, b) => (dist(names[b]) < dist(names[a]) ? b : a));
const colourName = (names, hex) => { const c = rgb(hex); return nearest(names, (n) => Math.hypot(...rgb(n).map((v, i) => v - c[i]))); };

/** What the data really shows, in the spec's own words. */
export const looks = (palette, head) => ({
  hair: { colour: colourName(HAIR_COLOURS, palette.hair), length: nearest(HAIR_LENGTHS, (y) => Math.abs(y - Math.max(head.curtain.at(-1)[0], ...(head.tails ?? []).map((t) => t.pts.at(-1)[1] + (t.bun ? 0 : 2 * t.w.at(-1)))))), fringe: head.fringe.length ? "side-swept" : "none", ...(head.tails && { tied: true }) },
  face: { eyeColour: colourName(EYE_COLOURS, palette.iris) },
});

/** Descriptions in the spec that do not match the palette or the head tables. Call after dataErrors found nothing. */
export function lookErrors(spec, palette) {
  const real = looks(palette, spec.head), e = [];
  if (spec.hair.tied && !spec.head.tails) e.push("spec.hair.tied: says tied, but head.json has no tails");
  for (const part in real) for (const k in real[part]) if (spec[part][k] !== real[part][k]) e.push(`spec.${part}.${k}: says "${spec[part][k]}", but the data draws "${real[part][k]}"`);
  return e;
}

/** Throws one Error that lists every problem. */
export function assertData(id, errors) {
  if (errors.length) throw new Error(`character "${id}": ${errors.length} problem(s)\n  ${errors.join("\n  ")}`);
}
