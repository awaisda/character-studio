import { readFileSync } from "node:fs";
import { createCharacter } from "../engine/character.js";
export const spec = JSON.parse(readFileSync(new URL("../characters/zara/spec.json", import.meta.url)));
export const palette = JSON.parse(readFileSync(new URL("../characters/zara/palette.json", import.meta.url)));
export const zara = (id = "zara_001") => createCharacter(spec, palette, { id });
export const paths = (r) => r.items.filter((i) => i.kind === "path");
