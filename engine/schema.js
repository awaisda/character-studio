// What a character's data may contain (JSON Schema keywords, read by validate.js). Enums list only what the rig can draw.
import { SHAPE_KEYS } from "../systems/body.js";

const hex = { type: "string", pattern: "^#[0-9A-Fa-f]{6}$" }, text = { type: "string", minLength: 1 };
const object = (required, properties) => ({ type: "object", required, properties, additionalProperties: false });
const row = (n) => ({ type: "array", minItems: n, maxItems: n, items: { type: "number" } });
const scale = { type: "number", minimum: 0.5, maximum: 2.5 };
const rows = (n, minItems = 2) => ({ type: "array", minItems, items: row(n) });

// names for a colour or a length: a description must be the nearest name to the real value
export const HAIR_COLOURS = { black: "#3E3A3A", "dark brown": "#4A3226", brown: "#6B4A35", "light brown": "#9A7250", auburn: "#8A3B22", red: "#B5432A", blonde: "#D9B36C", grey: "#9A9A9E", white: "#E8E6E4" };
export const EYE_COLOURS = { "dark brown": "#3B2620", brown: "#6A4326", hazel: "#7A6A3A", amber: "#A8702C", green: "#3E5A2E", blue: "#3F6FA8", grey: "#6E767E" };
export const HAIR_LENGTHS = { short: 24, chin: 52, shoulder: 92, chest: 150, waist: 236 }; // y where the hair ends (curtain or tail)

export const SPEC = object(["id", "name", "age", "personality", "face", "hair", "outfit"], {
  id: { type: "string", pattern: "^[a-z][a-z0-9_]*$" }, name: text, version: { type: "integer" },
  style: text, palette: text, landmarks: text,
  age: { type: "integer", minimum: 1, maximum: 110 },
  figure: { type: "string", enum: ["adult", "child"] }, // the body drawn by systems/wardrobe.js; missing = the first rig body
  body: { type: "string", enum: ["female", "male"] }, stoop: { type: "number", minimum: 0, maximum: 1.5 }, // missing = female, upright
  personality: { type: "array", minItems: 1, items: text },
  face: object(["shape", "eyes", "eyeColour"], { shape: text, eyes: text, eyeColour: { type: "string", enum: Object.keys(EYE_COLOURS) }, nose: text, blush: { type: "boolean" },
    beard: { type: "string", enum: ["none", "moustache", "full"] }, glasses: { type: "boolean" }, wrinkles: { type: "number", minimum: 0, maximum: 1 } }),
  hair: object(["colour", "length", "texture", "fringe"], {
    colour: { type: "string", enum: Object.keys(HAIR_COLOURS) }, length: { type: "string", enum: Object.keys(HAIR_LENGTHS) },
    texture: { type: "string", enum: ["straight"] }, fringe: { type: "string", enum: ["side-swept", "none"] }, tied: { type: "boolean" },
  }),
  // a list is only a description of the default school uniform; an object picks the garments
  outfit: {
    type: ["array", "object"], minItems: 1, items: text, additionalProperties: false,
    properties: {
      top: { type: "string", enum: ["vest", "shirt", "cardigan", "tshirt", "hoodie", "kurta", "frock"] }, bottom: { type: "string", enum: ["skirt", "pants", "shalwar", "shorts", "none"] },
      over: { type: "string", enum: ["none", "waistcoat", "cardigan"] }, sleeves: { type: "string", enum: ["short", "elbow", "long"] }, pattern: { type: "string", enum: ["plain", "stripes", "border"] }, scarf: { type: "boolean" },
      skirtPattern: { type: "string", enum: ["plain", "plaid"] }, tie: { type: "boolean" }, socks: { type: "string", enum: ["knee", "ankle"] },
      shoes: { type: "string", enum: ["loafers", "sneakers"] },
    },
  },
  shape: object([], Object.fromEntries(Object.entries(SHAPE_KEYS).map(([k, [, minimum, maximum]]) => [k, { type: "number", minimum, maximum }]))),
  voice: object(["tts"], { tts: { type: "string", pattern: "^[a-z]{2}-[A-Z]{2}-\\w+Neural$" }, rate: { type: "string", pattern: "^[+-]\\d+%$" }, pitch: { type: "string", pattern: "^[+-]\\d+Hz$" }, tone: { type: "number", minimum: 0.8, maximum: 1.4 } }),
  head: { type: "object" }, // the loader puts head.json here; checked against HEAD_TABLES
});

const COLOURS = ("skin skinShadow skinHighlight skinLine line hairLine hair hairShadow hairHighlight sclera scleraShadow iris irisTop irisBottom irisDark irisGlow irisLine " +
  "pupil eyeHighlight lash lowerLash crease brow mouthLine mouthInside tongue teeth blush blushLine tear tearLine sweat anger gloom vest vestShadow vestLine shirt shirtShadow " +
  "tie tieShadow skirt skirtShadow skirtLine skirtStripe socks socksShadow socksLight shoes shoesShadow sole accent accentLight strap").split(" ");
const OPTIONAL = ["faceLine", "skinShade", "hairCastShadow", "hairRim", "mouthRest", "shoe", "shoeSole", "glasses"]; // the rig has a fallback for these
export const PALETTE = object(COLOURS, Object.fromEntries([...COLOURS, ...OPTIONAL].map((k) => [k, hex])));

// head.json, part space (parts/head.js): origin on the neck axis at the eye line, y down, z toward the viewer
export const HEAD_TABLES = object(["face", "crown", "curtain", "neck", "fringe", "side"], {
  face: rows(5, 8), // [y, half-width, front z, back z, nose/lip ridge]
  crown: rows(4, 4), curtain: rows(4), // [y, half-width, front z, back z]
  neck: object(["y0", "y1", "z0", "z1", "rx", "rz"], Object.fromEntries(["y0", "y1", "z0", "z1", "rx", "rz"].map((k) => [k, { type: "number" }]))),
  fringe: rows(5, 0), // [root x, tip x, tip y, half-width, sway]
  side: { type: "array", items: object(["pts", "w"], { pts: rows(3), w: { type: "number", minimum: 0 } }) },
  // optional: tied hair (centre line from inside the crown to the tip, a half-width per point, band place 0..1 along it)
  tails: { type: "array", minItems: 1, items: object(["pts", "w", "band"], { bun: { type: "boolean" }, coil: { type: "boolean" }, pts: rows(3, 3), w: { type: "array", minItems: 3, items: { type: "number", minimum: 0 } }, band: { type: "number", minimum: 0, maximum: 1 } }) },
  tufts: { type: "array", items: { type: "array", minItems: 3, maxItems: 3, items: { type: ["array", "number"], minItems: 3, maxItems: 3, items: { type: "number" } } } }, // spikes: [root, direction, half-width]
  bald: { type: "number", minimum: -60, maximum: 0 }, // the scalp is bare above this height
  ears: object(["y", "z", "h"], { y: { type: "number" }, z: { type: "number" }, h: { type: "number", minimum: 1 } }), // only where the hair leaves them free
  // sizes of eyes, brows and mouth, 1 = Zara's; apart = eye centre from the middle of the face
  features: object([], { eye: scale, nose: scale, mouthY: { type: "number", minimum: 24, maximum: 40 }, tall: scale, low: scale, iris: scale, lash: scale, brow: { type: "number", minimum: 0.5, maximum: 6 }, browMove: scale, mouth: { type: "number", minimum: 0.5, maximum: 3 }, apart: { type: "number", minimum: 16, maximum: 28 } }),
});
