import { writeFileSync, readFileSync } from "node:fs";
import { createCharacter } from "../../engine/character.js";
import { toSvg } from "../../adapters/svg/svg.js";
const spec = JSON.parse(readFileSync("characters/zara/spec.json")), base = JSON.parse(readFileSync("characters/zara/palette.json"));
// example of "Zara's own" parts: hair colour and eye colour differ, everything general stays as the reference
const pal = { ...base, hair: "#4A2A22", hairShadow: "#2E1914", hairHighlight: "#7A4A3A", hairLine: "#1A0C09", iris: "#3E6B4E", irisTop: "#1F3A28", irisBottom: "#7FA36A", irisGlow: "#9CC08A", irisDark: "#14261A" };
const relaxed = { "hand.L.pose": "relaxed", "hand.R.pose": "relaxed" };
const views = [{ ...relaxed, "body.yaw": 10 }, { ...relaxed, "body.yaw": 75 }, { ...relaxed, "body.yaw": 180 }];
const L = views.map((p, i) => createCharacter(spec, pal, { id: `u${i}` }).draw(p, { camera: { x: 0, y: -318, zoom: 0.6, cx: 760 + i * 160, cy: 252 } }));
const ref = new URL("./ref-imgzara2.jpg", import.meta.url).href;
const t = (x, y, s, size = 15, w = 400, c = "#22222a") => `<text x="${x}" y="${y}" font-family="Segoe UI, Arial" font-size="${size}" font-weight="${w}" fill="${c}">${s}</text>`;
const same = ["Qad (height) — ~6.7 sir", "Jism / wazan — patla, same build", "Proportions — taangein, baazu, kandhe", "Kapde — vest, shirt, tie, skirt, socks, loafers", "Kapdon ke rang", "Skin tone", "Pose aur overall look"];
const diff = ["Aankhen — Zara ki apni (shape / rang)", "Baal — Zara ka apna style / rang"];
const panel = `<rect x="20" y="470" width="1240" height="235" rx="12" fill="#ffffff" stroke="#ddd"/>` +
  t(40, 502, "✔ SAME (reference jaisa)", 18, 700, "#1d7a3a") + same.map((s, i) => t(48, 532 + i * 24, "• " + s, 15)).join("") +
  t(660, 502, "✎ ALAG (Zara ka apna)", 18, 700, "#b0452c") + diff.map((s, i) => t(668, 532 + i * 24, "• " + s, 15)).join("") +
  t(668, 600, "Is example mein: baal dark brown, aankhen hari (sirf misaal —", 13, 400, "#666") + t(668, 620, "aap jo style / rang batayein wahi lagega).", 13, 400, "#666");
writeFileSync("output/dev/understand.svg", toSvg(L, { background: "#F6F6F4", extra: `<image href="${ref}" x="20" y="70" width="600" height="359"/>` + t(20, 45, "Reference (imgzara2)", 20, 700) + t(660, 45, "Zara — jo main samjha", 20, 700) + `<line x1="640" y1="20" x2="640" y2="450" stroke="#ccc"/>`, overlay: panel }));
