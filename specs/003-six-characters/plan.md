# Plan: six characters

- Body: `systems/figure.js` holds three bodies (woman, man, child) as tables; `spec.figure` switches a character to them. Characters without it keep the first body, unchanged.
- Clothes: `systems/wardrobe.js`, drawn over those tables. Garments, sleeves, pattern, layer and dupatta are `spec.outfit` data.
- Head: `styles/faces.json` (`figures`, `figureFeatures`), six hairstyles in `styles/hair.json`, eye/nose/mouth size in `head.features`.
- Form: `tools/describe.mjs` + `docs/character-form.md`.
- Sheets: `tools/contact.mjs`. Conversation: `tools/talk.py` -> `tools/talk.mjs` -> `tools/render.mjs`, backdrop in `tools/backdrops.mjs`.

Sketch = the rig's own views (front, 3/4, side, back, faces) looked at before the parts were finished; at most two fix rounds per fault.
