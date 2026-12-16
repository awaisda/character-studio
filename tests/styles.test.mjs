import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createCharacter } from "../engine/character.js";
import { createScene } from "../engine/scene.js";
import { validateDrawList } from "../engine/drawlist.js";
import { dataErrors, lookErrors } from "../engine/validate.js";
import { expressionParams } from "../systems/expressions.js";
import { loadCharacter, readCharacter, library } from "../tools/character.mjs";
import { readForm, formToCharacter } from "../tools/describe.mjs";

const POSES = [0, 45, 90, -90, 135, 180].map((y) => ({ "body.yaw": y })).concat([{ "head.pitch": 25, "head.yaw": -50 }, expressionParams("surprised"), expressionParams("smug")]);
const drawsWell = ({ spec, palette }, name) => {
  assert.deepEqual([...dataErrors(spec, palette), ...lookErrors(spec, palette)], [], name);
  const c = createCharacter(spec, palette, { id: "x" });
  for (const p of POSES) assert.deepEqual(validateDrawList(c.draw(p).items), [], `${name} ${JSON.stringify(p)}`);
};

test("styles: every hairstyle and every outfit can be worn and draws cleanly from all sides", () => {
  for (const hair of Object.keys(library("hair"))) drawsWell(loadCharacter("sana", { hair }), hair);
  for (const outfit of Object.keys(library("outfits"))) drawsWell(loadCharacter("sana", { outfit }), outfit);
});
test("styles: a variant changes the picture, not the stored character; a wrong name lists the choices", () => {
  const draw = (style) => JSON.stringify(createCharacter(...Object.values(loadCharacter("sana", style)), { id: "x" }).draw({}).items), own = draw({});
  const before = JSON.stringify(readCharacter("sana"));
  const all = [own, draw({ hair: "bun" }), draw({ outfit: "casual" }), draw({ hair: "bun", outfit: "casual" })];
  assert.equal(new Set(all).size, 4);
  assert.equal(JSON.stringify(readCharacter("sana")), before);
  assert.throws(() => loadCharacter("sana", { hair: "mohawk" }), /no "mohawk" \(have: side-ponytail/);
});
test("form: the filled example forms give the characters in characters/, with no code", () => {
  for (const f of readdirSync(new URL("../examples/forms/", import.meta.url))) {
    const { overrides: o } = formToCharacter(readForm(readFileSync(new URL(`../examples/forms/${f}`, import.meta.url), "utf8"))), c = readCharacter(f.replace(".md", ""));
    // bilal, nani and nana were made before the figures existed: the same form now gives the newer body, their saved files stay as they are
    if (!c.spec.figure) { assert.ok(["bilal.md", "nani.md", "nana.md"].includes(f), f); drawsWell(c, f); continue; }
    assert.deepEqual(c.spec.head, o.head, f); assert.equal(c.spec.body, o.spec.body, f); assert.equal(c.palette.hair, o.palette.hair, f);
    drawsWell(c, f);
  }
});
test("form: a man and an old person differ from a young woman in body, face and back", () => {
  const blank = readFileSync(new URL("../docs/character-form.md", import.meta.url), "utf8"), a = readForm(blank.replace(/Misaal: (.*?)(\r?\n)Jawab:/g, "Misaal: $1$2Jawab: $1"));
  const woman = formToCharacter(a).overrides, man = formToCharacter({ ...a, Jins: "mard", Daarhi: "moonch" }).overrides, old = formToCharacter({ ...a, Umar: "70" }).overrides;
  assert.equal(man.spec.body, "male"); assert.equal(man.spec.face.beard, "moustache");
  assert.equal(woman.spec.face.wrinkles, 0); assert.equal(woman.spec.stoop, undefined);
  assert.equal(old.spec.face.wrinkles, 1); assert.equal(old.spec.stoop, 1); assert.ok(old.shape.height < woman.shape.height);
});
test("tied hair swings when the head turns and comes back to rest", () => {
  const { spec, palette } = loadCharacter("sana", {}), s = createScene({ duration: 4, fps: 24 }).addCharacter(createCharacter(spec, palette, { id: "s" }), { seed: 2 });
  s.key("s", "head.yaw", [[0, 0], [0.5, 0], [0.8, 50], [4, 50]]); s.bake();
  const tip = (t) => Math.hypot(...s.physAt("s", t).hair(`tail0.${spec.head.tails[0].pts.length - 1}`));
  assert.ok(Math.max(tip(0.75), tip(0.85), tip(0.95)) > 6, "the tip lags behind the turn");
  assert.ok(tip(3.8) < 8, `settled, got ${tip(3.8)}`);
});
