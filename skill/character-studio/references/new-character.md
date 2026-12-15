Fast path: `sh tools/build.sh <image> <id> "<Name>"` (Windows: `tools\build.ps1`) does steps 1-6 automatically (tested on imgzara2 with no hand edits: head centres within 1.5 px, scale within 2.1%, body 44.5, face 57/74). Use the steps below to check or fix what it guessed.

# New character from a reference sheet

Goal: a character that matches the reference in every view, then reads better than it. Work in this order; each step has
a number to beat. Budget tokens by building the measuring tool first, then every later change is a number, not a debate.

1. **Reference.** Front, side and back on one image is ideal (a turnaround). Put it in the repo (e.g. `output/dev/ref-<id>.jpg`). Note which way the side view faces: our yaw -90 faces left. Ask the user for missing views rather than inventing them.
2. **Scaffold.** `node tools/newchar.mjs zara <id> "<Name>"` (closest existing character as the base).
3. **reference.json.** Image path; for each view a pose that copies the reference pose (arms, yaw) and the x-range of that figure on the sheet; head crop centres (eye line on the neck axis) and units per pixel (measure: face width in px vs head units).
4. **Measure on a grid.** Crop each view, draw a grid over it (see output/dev/parts/grid*.svg for the pattern), read the PNG and write down: head width at several heights, eye line, eye spacing and size, chin, neck width and position (neck sits in front of the head axis), shoulder width, waist, hips, leg lengths in head units, garment hems. Eyeballing cost us many rounds; measuring fixed it in one.
5. **Colours.** Pick points for every palette key on the reference, `tools/samplecolors.mjs`, write palette.json.
6. **Head.** Fill the tables in characters/<id>/head.json (face, crown hair top, curtain hanging hair, neck, fringe locks, side locks) from the grid. The outline at any yaw comes from rotating the sections, so front, side and back agree by construction. Target: head silhouette IoU 90%+ in all three views before details.
7. **Body.** `bodyscore` + `fit.py 250` for the sliders. Sliders have limits; when the reference is fuller or slimmer than any slider allows, the volume tables (systems/volumes.js) and limb profiles carry the rest.
7b. **Face and hair, in this order (proven on Zara 2026-12-13: 39 -> 53/74 items, all views >= 80 region IoU, ~1 agent each):**
   1. Check the tools first: facereview and headscore must agree on one landmark (side face-front x) within 1 unit.
   2. Side profile (HEAD rows, nose): longer lower face, small upturned nose from eye-corner level, set-back "3" lips, round chin.
   3. Eyes, mouth, blush (eyes.js, mouth.js, effects.js): eye width ~0.26 of face width, mostly iris, profile eye a wedge.
   4. Fringe + forehead cast shadow (FRINGE, face.castShadow): side-swept, off-centre parting; eye visible in profile.
   5. Hair texture (clumps from CROWN/CURTAIN, brown tonal outline, warm streaks): gate = hair items in facereview.
   6. Visual pass on the sheet: shine as one soft band (not blobs), no flat patch in the parting, seeded uneven hem.
   Each step: one worker, numeric gate, 2 rounds, then look at sheet.png before merging.
7c. **Body, in this order (proven on Zara 2026-12-13/14: body 44.6 -> 47.8, collisions 8 -> 0):** arms (shorter forearm, thicker limbs, wide sleeve) -> vest hangs from the bust, rounded hem, side drape -> socks/shoes sized to the reference, slim loafers -> gestures scale with arm length (`contact: true` on landmark gestures), pelvis height from leg geometry for an upright walk. Gate each with bodyscore + motiontest collisions.
7d. **Before tuning any failing face item, overlay the tool's REFERENCE points on the reference at 4x.** On Zara 3 tool bugs were found this way (side profile missed the nose, front and side eye boxes took fringe hair); fixing them took the face 54 -> 67/74 honestly.
8. **Parts, top to bottom**, each with a team (agent-team.md): face (eyes, brows, nose, mouth, blush, expressions), hair (shape, clumps, shine, physics), shoulders, arms, hands, clothes (fit, folds, pleats, hems, layering), legs, socks, shoes, motion.
9. **Final check.** Sheet + compare picture (reference | first | now), bodyscore, headscore and facereview table, motiontest collisions, `npm test`, log in docs/visual-fixes.md, commit, report.

Variation instead of a new character: steps 2, 5 (or overrides), 7 and a visual check are enough.
