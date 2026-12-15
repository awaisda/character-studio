// Dump face-related draw items (id, z, opacity) for one pose. Usage: node output/dev/face/dbg.mjs '{"body.yaw":60}'
import { readFileSync } from "node:fs";
import { createCharacter } from "../../../engine/character.js";
import { defaultPose } from "../../../engine/pose.js";
const spec = JSON.parse(readFileSync("characters/zara/spec.json")), pal = JSON.parse(readFileSync("characters/zara/palette.json"));
const c = createCharacter(spec, pal, { id: "z" });
const { items } = c.draw({ ...defaultPose(), ...JSON.parse(process.argv[2] || "{}") });
for (const it of items) if (/^z\.(face|eye|brow|mouth|hair\.side|hair\.fringe|nose)/.test(it.id)) console.log(it.id, it.z?.toFixed(2), it.opacity, it.clip || "", (it.d || "").slice(0, 50));
