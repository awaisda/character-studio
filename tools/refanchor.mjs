// Shared reference anchors per character (CHAR env, default zara), from characters/<CHAR>/reference.json "head":
// [x, y] ref px of the eye point (eye line, neck axis) per view, its head yaw, head units per ref px, and the image.
// facereview.mjs and output/dev/parts/headscore.mjs both import these so the views agree.
import { readFileSync } from "node:fs";
export const CHAR = process.env.CHAR || "zara";
const R = JSON.parse(readFileSync(`characters/${CHAR}/reference.json`));
export const K = R.head.unitsPerPx, IMG = R.image;
// only the views the picture has (a front-only reference has no side/back entries)
export const HAVE = ["front", "side", "back"].filter((v) => R.head[v]);
export const REF = Object.fromEntries(HAVE.map((v) => [v, R.head[v].slice(0, 2)]));
export const YAW = Object.fromEntries(HAVE.map((v) => [v, R.head[v][2]]));
