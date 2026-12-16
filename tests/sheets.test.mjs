import { test } from "node:test";
import assert from "node:assert/strict";
import { createCharacter } from "../engine/character.js";
import { loadCharacter } from "../tools/character.mjs";
import { garments } from "../tools/garments.mjs";

const worn = (outfit) => {
  const { spec, palette } = loadCharacter("zara"), s = { ...spec, outfit: outfit ?? spec.outfit };
  return { palette, list: garments(createCharacter(s, palette, { id: "x" }).draw({}).items, s.outfit) };
};
const names = (o) => worn(o).list.map((g) => g.name);

test("sheet: the garment list is what the figure wears", () => {
  assert.deepEqual(names(), ["Sweater vest", "Shirt", "Ribbon tie", "Pleated skirt", "Knee socks", "Loafers"]);
  assert.deepEqual(names({ top: "cardigan", bottom: "pants", tie: false, socks: "ankle" }), ["Cardigan", "Shirt", "Trousers", "Loafers"]);
  assert.deepEqual(names({ top: "shirt", bottom: "skirt", skirtPattern: "plaid", socks: "ankle" }), ["Shirt", "Ribbon tie", "Plaid skirt", "Ankle socks", "Loafers"]);
});
test("sheet: the garments added in Phase 1B are named as drawn", () => {
  assert.deepEqual(names({ top: "hoodie", bottom: "pants", tie: false, socks: "ankle", shoes: "sneakers" }), ["Hoodie", "Trousers", "Sneakers"]);
  assert.deepEqual(names({ top: "kurta", bottom: "pants", tie: false }), ["Kurta", "Trousers", "Loafers"]);
  assert.deepEqual(names({ top: "tshirt", bottom: "skirt", tie: false, socks: "ankle", shoes: "sneakers" }), ["T-shirt", "Pleated skirt", "Ankle socks", "Sneakers"]);
});
test("sheet: garment colours come from the drawing", () => {
  const { list, palette } = worn({ top: "cardigan", bottom: "pants", tie: false }), c = Object.fromEntries(list.map((g) => [g.name, g.colour]));
  assert.equal(c.Cardigan, palette.vest); assert.equal(c.Trousers, palette.skirt); assert.equal(c.Shirt, palette.shirt);
});
