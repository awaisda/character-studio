# Engine map (D:\claude\character-studio)

## Data per character: `characters/<id>/`
| File | What | Notes |
|---|---|---|
| spec.json | id (`<id>_001`), name, age, personality, `shape` sliders, face/hair/outfit descriptions, voice; schema in engine/schema.js | sliders: height 0.75-1.25, head 0.75-1.3, shoulders 0.8-1.25, weight 0.75-1.5, bust 0.3-1.8, waist 0.8-1.4, hips 0.8-1.4, thighs 0.8-1.5, arms 0.8-1.5 (SHAPE_KEYS in systems/body.js; keep tools/serve.py LIMITS in step) |
| palette.json | every colour: skin, skinShadow, line, hair, hairShadow, hairHighlight, hairLine, iris*, lash, brow, mouth*, blush, vest*, shirt*, tie*, skirt*, socks*, shoes*, ... | sample from the reference (tools/samplecolors.mjs) |
| head.json | shape tables face, crown, curtain, neck, fringe, side; optional tails (tied hair), ears, features (eye, brow, mouth size) | loaded into `spec.head` by tools/character.mjs |
| reference.json | `image` (repo-relative path), `views`: [name, pose, [x0, x1] px range of that figure on the sheet], `head`: unitsPerPx and crop centres | drives tools/bodyscore.mjs and fit.py |
| style.json, landmarks.json | style flags, landmark points | |

Shared looks for any character: `styles/hair.json`, `styles/faces.json`, `styles/outfits.json` (`loadCharacter(id, { outfit, hair })`, or env CHAR_OUTFIT, CHAR_HAIR).

## Engine (shared by all characters)
| Path | Controls |
|---|---|
| engine/character.js | `createCharacter(spec, palette, {id})` -> `{draw(pose, {camera, phys, time}), anchors, landmarks, setup}`; draw order: clothing, neck, hands, head, eyes, mouth, effects. Applies the character's sliders on every setup (multi-character safe). |
| engine/schema.js, validate.js | allowed fields, values, limits; `dataErrors`, `lookErrors`; createCharacter throws on bad data |
| engine/drawlist.js | Painter: paths sorted by z (higher = nearer); `P.path(name, d, {fill, stroke, sw, z, parent, opacity, clip})`, `P.clip` |
| engine/pose.js | pose schema, limits, clampPose, compose by priority |
| engine/scene.js | multi-character timeline: setExpression, setViseme, gesture, key; bakes physics (hair chains, hem) at 60 Hz; `poseAt(id, t)` is pure |
| engine/physics.js | bakeLag (spring), bakeChain (verlet lock chains), pushOutSphere |
| engine/autopilot.js | blinks, saccades, idle weight shift |
| engine/ik.js, math.js | two-bone IK, vectors/matrices |
| systems/body.js | skeleton, REST proportions, sliders (applyShape), head matrix (headScale 0.70, headOffset) |
| systems/volumes.js | torso and skirt cross-section tables (shape of the body and garments) |
| systems/clothing.js | vest, shirt, sleeves, collar, tie, skirt, socks, shoes, and bare arm/leg skin (drawArm, drawLeg) |
| systems/hands.js | hand poses (string names), finger chains, drawing |
| systems/head.js | places parts/head.js in the rig (yaw/pitch/roll from the head matrix), neck capsule |
| parts/head.js | how the head is drawn from the active head.json tables (`useHead`); face opening clip; shine. `headParts(yaw, pal, {pitch, rig, offsets})`; `checkHead`. Units: origin on the neck axis at the eye line, y down, z to viewer; chin y 52 |
| systems/eyes.js | eyes, lids, blink, gaze, brows on the face surface (FACE rows derived from parts/head.js HEAD, y + 6) |
| systems/mouth.js, lipsync/ | mouth shapes, 9 visemes (A-H, X); lipsync.py: text -> phonemes -> viseme cues (edge-tts timing) |
| systems/expressions.js | expression presets = parameter sets |
| systems/gestures.js | gestures and actions (walk, jump, sit, turn) |
| adapters/svg/svg.js | `toSvg(layers, {background, width, height})` |

## Tools (run from the repo root; `CHAR=<id>` picks the character, default zara)
| Command | Gives |
|---|---|
| `node tools/newchar.mjs <from> <to> "<Name>" [overrides.json]` | new character folder (data copy + overrides) |
| `node tools/samplecolors.mjs <img> <points.json> && python tools/score.py output/dev/samplecolors.html` | hex colours at named points |
| `node tools/bodyscore.mjs && python tools/score.py output/dev/bodyscore.html [--show]` | whole-figure score: silhouette + hair, skin, vest, skirt, socks, shoes IoU per view, `overall`; diff_<view>.png (red ref only, blue ours only, orange wrong class, grey match); --show writes the aligned pair images |
| `python tools/fit.py [evals] [--apply]` | evolution strategy over the 9 sliders against bodyscore (needs bodyscore.mjs run first) |
| `node output/dev/parts/headscore.mjs && python tools/score.py output/dev/parts/headscore.html` | head silhouette + hair IoU front/side/back (Zara head crops) |
| `node tools/facereview.mjs && python tools/facereview.py` | face + hair reviewer, 3 views: sheet.png (ref / ours / overlay for front, side, back, plus hair 4x close-ups), extremes.png, 74-item PASS/FAIL checklist (face ratios, side profile, hair tone/gradient/streaks/edge, back hem), region IoU per view, "110% gate" (docs/face-review.md). Anchors shared with headscore in tools/refanchor.mjs |
| `node output/dev/face_expr/exprscore.mjs [--grid]` | expression intent hits; --grid: features inside the face outline over yaw x pitch x roll |
| `node output/dev/parts/headref.mjs [out.svg] [close\|face]` | reference / ours / overlay head sheets |
| `node output/dev/compare.mjs` | reference + three views (output/dev/compare.svg) |
| `node output/dev/facetest.mjs <dir>` | head grid: yaw, pitch, roll, expressions |
| `node output/dev/motiontest.mjs <dir>` | every gesture/action at 6 times, front + 3/4, collisions.json (hands/arms vs body) |
| `node tools/sheets.mjs` | model sheets |
| `node tools/variants.mjs <id> [outfits] [hairstyles] [out.svg]` | one character in several looks |
| `node output/dev/tailmotion.mjs <id> <dir>` | tied hair in motion: frames, strip, tip travel |
| `node output/dev/lineup.mjs <out.svg> <id> ...` | characters side by side |
| `python tools/shot.py in.svg out.png scale [x,y,w,h]` | PNG of an SVG (viewport 1280x720; read it to look) |
| `python tools/score.py page.html` | runs window.run() in Chrome, prints JSON, saves `diff` fields as PNGs |
| `npm test` | engine + character tests (23) |
