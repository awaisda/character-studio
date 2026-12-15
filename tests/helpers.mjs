import { createCharacter } from "../engine/character.js";
import { loadCharacter } from "../tools/character.mjs";
export const { spec, palette } = loadCharacter("zara");
export const zara = (id = "zara_001") => createCharacter(spec, palette, { id });
export const paths = (r) => r.items.filter((i) => i.kind === "path");
