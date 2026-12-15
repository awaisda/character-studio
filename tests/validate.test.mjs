import { test } from "node:test";
import assert from "node:assert/strict";
import { dataErrors, lookErrors } from "../engine/validate.js";
import { createCharacter } from "../engine/character.js";
import { loadCharacter } from "../tools/character.mjs";

const good = () => structuredClone(loadCharacter("zara"));
for (const id of ["zara", "mira", "sana"]) test(`data: ${id} is valid and described truly`, () => {
  const { spec, palette } = loadCharacter(id);
  assert.deepEqual([...dataErrors(spec, palette), ...lookErrors(spec, palette)], []);
});

// [what is wrong, how to break a good character, what the message must name]
const BAD = [
  ["a missing field", (c) => delete c.spec.name, /^spec\.name: missing/],
  ["a misspelled field", (c) => (c.spec.shap = {}), /^spec\.shap: unknown field/],
  ["a misspelled slider", (c) => (c.spec.shape.hieght = 1), /^spec\.shape\.hieght: unknown field/],
  ["a slider out of range", (c) => (c.spec.shape.height = 3), /^spec\.shape\.height: 3 is outside 0\.75\.\.1\.25/],
  ["a wrong type", (c) => (c.spec.age = "22"), /^spec\.age: expected integer, got "22"/],
  ["a garment the rig cannot draw", (c) => (c.spec.outfit = { top: "kurta" }), /^spec\.outfit\.top: "kurta" is not one of: vest, shirt, cardigan/],
  ["a bad id", (c) => (c.spec.id = "Zara 1"), /^spec\.id:/],
  ["no personality", (c) => (c.spec.personality = []), /^spec\.personality: has 0 items/],
  ["a bad colour", (c) => (c.palette.hair = "brown"), /^palette\.hair: "brown" does not match/],
  ["a missing colour", (c) => delete c.palette.skirt, /^palette\.skirt: missing/],
  ["no head tables", (c) => delete c.spec.head, /^head: missing/],
  ["a short head row", (c) => c.spec.head.face[3].pop(), /^head\.face\[3\]: has 4 items, needs 5/],
  ["a head number that is not a number", (c) => (c.spec.head.crown[2][1] = null), /^head\.crown\[2\]\[1\]: expected number/],
  ["head rows out of order", (c) => c.spec.head.face.reverse(), /^head\.face\[1\]: rows must go down/],
];
for (const [what, spoil, message] of BAD) test(`data: ${what} is refused`, () => {
  const c = good(); spoil(c);
  const e = dataErrors(c.spec, c.palette);
  assert.ok(e.some((m) => message.test(m)), e.join("\n") || "no error");
  assert.throws(() => createCharacter(c.spec, c.palette, { id: "x" }), /problem\(s\)/);
});

test("looks: a description that does not match the colours or the hair length is reported", () => {
  const c = good();
  c.spec.hair.colour = "auburn"; c.spec.hair.length = "shoulder"; c.spec.face.eyeColour = "green";
  assert.deepEqual(dataErrors(c.spec, c.palette), []);
  assert.deepEqual(lookErrors(c.spec, c.palette), [
    'spec.hair.colour: says "auburn", but the data draws "black"',
    'spec.hair.length: says "shoulder", but the data draws "waist"',
    'spec.face.eyeColour: says "green", but the data draws "dark brown"',
  ]);
});

test("form: the example answers of docs/character-form.md make a valid character, bad answers are all listed", async () => {
  const { readFileSync } = await import("node:fs");
  const { readForm, formToCharacter } = await import("../tools/describe.mjs");
  const blank = readFileSync(new URL("../docs/character-form.md", import.meta.url), "utf8");
  assert.throws(() => formToCharacter(readForm(blank)), /18 jawab theek karein/); // all but the optional voice
  const a = readForm(blank.replace(/Misaal: (.*?)(\r?\n)Jawab:/g, "Misaal: $1$2Jawab: $1"));
  const { id, overrides: o } = formToCharacter(a), z = good();
  assert.equal(id, "hina");
  const spec = { ...z.spec, ...o.spec, shape: { ...z.spec.shape, ...o.shape }, head: { ...z.spec.head, ...o.head } }, palette = { ...z.palette, ...o.palette };
  assert.deepEqual(dataErrors(spec, palette), []);
  assert.throws(() => formToCharacter({ ...a, Jins: "mard", "Neeche ka rang": "#12" }), /Jins: "mard"[\s\S]*Neeche ka rang: "#12"/);
});
