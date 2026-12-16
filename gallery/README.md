# Gallery

Pictures and videos rendered by this engine. Every character's full model sheets are in `characters/<id>/model-sheet/`.

| File | Shows |
|---|---|
| `lineup-zara-mira-sana.png`, `lineup-all-six.png` | characters side by side, faces large and small |
| `sana-all-views.png` | Sana: five body views, four expressions, six head views |
| `sana-before-after.png` | top: first sketch of the new Sana beside Zara and Mira; bottom: now |
| `sana-ponytail-motion.mp4`, `sana-ponytail-strip.png` | ponytail physics: head turns, jump, full turn (6 s, no sound) |
| `variants-sana-1.png`, `variants-sana-2.png` | one character, several outfits and hairstyles, data only |
| `actions-new-bodies.png` | walk, sit, jump, wave, think on Sana, Bilal, Nani Amma, Nana Jaan; one moment each, quick check picture: neighbours overlap and some figures are cut at the edge |
| `zara-demo-15s.mp4`, `zara-demo-15s-grid.png` | Urdu speech with lip-sync and gestures, rendered 2026-12-15, before the hair physics fix |
| `patang.mp4` | Urdu conversation of six characters, 31 s, with walking and gestures (second version) |
| `patang-first-version.mp4`, `patang-before-after.png` | the first version, and eight moments of both side by side |
| `six-characters/` | contact sheet of each of the six, and `all.png` with their real heights |

## Known faults of `patang.mp4` (not fixed, not approved)

- Heads tilt the wrong way: looking up bends the head down and the other way round (Minal points up at the kite with her face down). Nods are reversed too. Cause: the sign of `head.pitch` in `systems/human.js`.
- Arms do not sit right in the shoulder when they are raised; Dada's sleeve breaks at 10.6 s and 14.6 s; Dadi's arm starts from the chest.
- Dada and Dadi: the body reads as a box and a bag, without a clear chest and waist.
- Hands land on other people (Daniyal on Hania at 16.6 s, Zayan on Hania at 28.8 s); Dada and Dadi overlap at 25 to 26 s; clapping hands do not meet; cheering looks like holding the head.
- The tests measure movement, not whether a pose is right; they pass with these faults.

## State on 2026-12-16 (Phase 1B)

Known weak points: sad and worried look alike when small; smug is weak at 32 px; Zara and Mira wear similar uniforms;
this list is from before the six characters; the newer faults are above.
Limits: `README.md` and `docs/character-data.md`. Log of visual fixes: `docs/visual-fixes.md`. Specs: `specs/`.

Zara was fitted to a picture of unknown licence. The picture is not in this repository.
