# Changelog

## Unreleased
- Character data has a schema and a check (`node tools/check.mjs`); wrong data stops with a message.
- Breaking: head tables are in `characters/<id>/head.json`; `spec.hair.tables`, `spec.head.face`, `layers` and `proportions` are gone from `spec.json`.
- New: a character from a filled form (`docs/character-form.md`, `tools/describe.mjs`); a character from a picture on Windows (`tools/build.ps1`).
- New: a man's body, old age (face lines, glasses, bent back), beard and moustache; example characters Bilal, Nani Amma and Nana Jaan from forms.
- New: nine hairstyles (tied, short, long), hoodie, t-shirt, kurta, sneakers; shared in `styles/`, shown with `tools/variants.mjs`.
- Changed: Sana is a new, original design.
- New: model sheet with the key expressions large and at video size.
- New: bodies for a woman, a man and a child (`spec.figure`, `systems/figure.js`), with frock, shalwar, shorts, waistcoat, open cardigan, dupatta, stripes and border (`systems/wardrobe.js`); six more hairstyles.
- New: six characters from forms: Hania, Daniyal, Dadi Zubaida, Dada Rasheed, Minal, Zayan.
- New: contact sheets (`tools/contact.mjs`), a check of which expressions look alike when small (`tools/readable.mjs`, `.py`).
- New: human movement for the new bodies (`systems/human.js`): standing, walking and turning on planted feet, looking at people, gestures on the beats of the voice, nods, hops, manners by age; `tools/motion.mjs` measures it.
- New: conversation videos with several characters, each with its own voice (`tools/talk.py`, `examples/patang.scene.json`).
- Fixed: in a scene with several characters, gestures that touch the body used another character's arm length.
- Fixed: the Urdu question mark did not end a phrase in lip-sync.
- Fixed for the new bodies only: an old back bent backwards instead of forwards.
- Fixed: moving hair used another character's hair shape when several characters were loaded.
- Fixed: sheets named garments and colours that were not drawn.

## 0.1.0 (2026-12-10)
- Engine: math, two-bone IK with reach and bend limits, 60 Hz baked spring physics, pose schema with clamps, layered composer, DrawList builders and validator.
- Zara rig: body, head (2.5D hull), anime eyes (clipped iris and pupil), 9 visemes, brows, blush and effects, layered hair with physics and shoulder collision, clothing (jacket, shirt, trousers, sneakers, watch, clip), 14 hand poses with five jointed fingers.
- 20 expression presets, gestures (wave, talk, point, thumbs, peace, hand on hip, face touch, think, surprise, shrug), actions (walk, run, jump, sit, stand, turn), autopilot (4 blink types, saccades, breathing, idle sway).
- Scene API with JSON timelines; deterministic `poseAt`/`drawAt`.
- Model sheets A–J rendered from the rig.
- Preview studio (browser, real time).
- Lip-sync pipeline: edge-tts, RMS speech detection, roman phoneme to viseme mapping (ur/hi/en), editable cues, offset measurement.
- 15 s demo video with Urdu dialogue; report with scores.
- Tests: 21 node tests + Python lipsync tests.
