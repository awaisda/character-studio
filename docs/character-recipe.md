# Recipe: a new character (or a variation) fast, with few tokens

Learned building Zara. The rig is procedural (no neural nets, no per-frame image generation): one engine, and a character is
data on top of it. So a new character should be mostly data, not new code.

## What is shared, what is per character
- Shared engine (do not fork): engine/ (painter, IK, pose, physics, scene), systems/ (body, clothing, hands, eyes, mouth,
  gestures, hair physics), tools/ (score, fit, shot, serve), tests.
- Per character (data): characters/<id>/spec.json (proportions in head units, shape sliders), palette.json (all colours),
  landmarks.json, and the head part tables in parts/head.js (HEAD, CROWN, CURTAIN, NECK, FRINGE, SIDE, EYE: measured
  rows `[y, halfWidth, frontZ, backZ, ridge]`). Next step to make this fully data-driven: move those tables into
  characters/<id>/head.json so a new head needs no code edit.
- Per-character face and review tools: `spec.head.face` (same rows as HEAD) replaces the face shape, like
  `spec.hair.tables` replaces the hair; the eyes and mouth follow the active table. The head review tools read
  characters/<CHAR>/reference.json (image, "head" unitsPerPx and front/side/back [x, y, yaw]), so run them per character:
  `CHAR=<id> node tools/facereview.mjs && python tools/facereview.py`, `CHAR=<id> node output/dev/parts/headscore.mjs`,
  `CHAR=<id> node output/dev/compare.mjs` (default zara).

## Steps (in this order, one part at a time)
1. Reference sheet: front / side / back of the character on one image. Read it first, measure before drawing: grid crops,
   1 reference px = k units (Zara 2.43), origin on the neck axis at the eye line. Write the numbers down, do not eyeball.
2. Sample colours from the image into palette.json (do not guess hex values).
3. Head: fill the section tables from the grid measurements; check the outline at yaw 0 / 90 / 180 against the reference
   (IoU, `output/dev/parts/headscore.mjs`). Aim 90%+ silhouette before touching details.
4. Body: set spec proportions, then run `node tools/bodyscore.mjs && python tools/fit.py` — an evolution strategy tunes
   the 9 shape sliders against the whole-figure score in ~2 minutes (Zara 38.7 -> 42.2). Sliders are limited; volume
   tables (systems/volumes.js) carry the rest.
5. Clothes, hands, face expressions, hair physics, motion: one agent per part, each in its own git worktree, each told
   which files it owns and which score it must raise; merge only after before/after numbers.
6. Always: measure before and after, keep only changes that raise the score AND look right in the picture, log the fix in
   docs/visual-fixes.md, commit.

## Variations (same technique, few changes)
A variation = copy characters/zara -> characters/<new>, then change: palette (hair / skin / clothes colours), spec.shape
(sliders), spec.proportions (height, limb lengths), and a few head-table rows (jaw width, hairline, hair length rows in
CURTAIN, fringe list). Re-run bodyscore with the new reference if there is one; with no reference, skip the fit and judge
by the picture. Eyes, expressions, lip-sync, gestures, hair physics and tests are reused unchanged.

## Token savers learned
- Build the measuring tool first; then every later change is a number, not a long visual discussion.
- Put comments on their own line (an inline `//` mid-line swallowed code several times).
- Ask for one short picture per change; read PNG diffs (red = reference only, blue = ours only) instead of long dumps.
- Agents resume with their context (SendMessage) — cheaper than fresh ones. Give each a score and a file list.

## Production techniques animators use (apply to every part, user order 2026-12-10)
Goal: more work in less time with fewer resources. Do not redraw; rig once and reuse.
1. Mirror-instance symmetric parts (one eye, one brow, one lip half, one lock pair), never draw left and right separately.
2. Control rigs, not redraws: a few parameters (open, smile, squint, gaze, spread, curl) blend between key shapes; presets (visemes, expressions, hand poses) are just parameter sets; add corrective shapes for extremes.
3. Shade from geometry: derive a surface normal from the section model and cel-shade with ONE fixed light direction (threshold on dot(normal, light)), so shade is right at every yaw/pose without hand-placed shade shapes per view. Build this as one shared helper before the hair and clothes parts (planned: engine/toon.js).
4. Hair as clumps: guide curves with ribbon strips and a tonal ramp (base, shade, brown-tinted shine), clumped procedurally, driven by the lock chains; texture comes from the clump pattern, not from many black lines.
5. Cloth as parametric pleats and fold lines from tension points (hip, bust, elbow), not drawn folds.
6. Pose-to-pose with easing curves, overlapping action and a pose library; secondary motion (hair, skirt, tie) from the same spring/verlet baker.
7. Automate QA: batch grids (yaw x pitch x pose), reference-beside-ours pictures, diff images, and a numeric score per part; a read-only reviewer agent with a PASS/FAIL checklist; fit parameters with the evolution strategy before hand-tuning.
8. Work top to bottom, one part at a time, 5 agents on that one part (4 workers + 1 reviewer), each in its own worktree; merge only with before/after numbers.
