---
name: character-studio
description: Build, vary and update 2D/2.5D SVG animation characters with the Character Studio engine (D:\claude\character-studio) - new character from a reference sheet, a variation of an existing one (colours, body shape), or improving one part (face, hair, shoulders, arms, hands, clothes, legs, socks, shoes, motion) until it matches the reference. Use it whenever the user wants a character made, redesigned, matched to a reference image, given expressions, lip-sync, hair or cloth motion, or several characters in one scene, even if they only say "make her look like the picture" or name a character such as Zara. For video shot and acting rules use character-animation alongside it.
---

# Character Studio

One engine, many characters. A character is **data** (`characters/<id>/`), the engine draws it from any angle and pose.
The engine lives in `D:\claude\character-studio` (plain JS ES modules, Node 24, Python + Playwright for pictures and
scores; no ML, no per-frame AI images). Read its `CLAUDE.md` if present (it is untracked, so worktrees lack it: read
`D:\claude\character-studio\CLAUDE.md`). Spec Kit steps it asks for apply to new engine features; data-only work
(a variation, palette, sliders, hair tables) does not need them.

Why this shape: hand-drawing each character and view is slow and drifts off-model. Rig once, keep everything as numbers,
measure against the reference, and let tools and agents do the repetitive work. That is how studios get more characters
out of the same people.

## Pick the job

| User wants | Do | Read |
|---|---|---|
| A new character from a reference image | Full build, top to bottom | `references/new-character.md` |
| A variation ("same but brown hair, shorter, green eyes") | `tools/newchar.mjs` + overrides, sheet, check | "Variation" below |
| One part better ("hair looks flat", "hands childish") | Part team: 4 workers + 1 reviewer | `references/agent-team.md` |
| Know which file does what, data formats, commands | | `references/engine-map.md` |
| How to make it look professional | Production + animation techniques | `references/techniques.md` |
| Avoid repeating old mistakes | | `references/lessons.md` (read before editing engine code) |

## The loop for every change (non-negotiable, it is what made progress measurable)

1. **Look first.** Put the reference crop beside our render at the same scale (`python tools/shot.py in.svg out.png scale [x,y,w,h]`, then read the PNG). Write down concrete differences ("vest hangs loose, ours is tight at the waist").
2. **Measure before.** `CHAR=<id> node tools/bodyscore.mjs && python tools/score.py output/dev/bodyscore.html` (whole figure: silhouette + per-garment IoU per view) the head score `node output/dev/parts/headscore.mjs && python tools/score.py output/dev/parts/headscore.html`, and the face/hair
   review `CHAR=<id> node tools/facereview.mjs && python tools/facereview.py` (74 items over front/side/back, region IoU per
   view, "110% gate" = all items pass and every view >= 80). Add a small score script for the part you touch if none fits.
3. **Change data or the one part's code.** Prefer data (palette, sliders, tables) over code.
4. **Measure after, look again.** Keep a change only if the number goes up AND the picture looks right; numbers alone can be gamed by a bad shape.
5. **Test and record.** `npm test`; for motion `node output/dev/motiontest.mjs <dir>` (collisions must not get worse). Log the fix with before/after numbers in `docs/visual-fixes.md`, commit.

Report to the user with the numbers (before -> after) and one picture: reference | before | after.

## Token budget (user's order 2026-12-12: fewest tokens, accurate, no wasted work)

A 5-agent round cost ~550k tokens (each agent ~110k re-reading the project), and stopped agents wasted it all. So:
- Before starting, write the task as: one numeric gate (e.g. "side face IoU 56 -> 70"), at most 2 rounds, the files touched. No open targets like "110%" without a number and a round limit; if the user gives one, translate it to a gate and say so.
- Default team = 1 worker agent + the score SCRIPT as reviewer (facereview.py, bodyscore, headscore cost no tokens). Add a 2nd worker only for disjoint files. A reviewer AGENT only when a new measuring tool must be built.
- Cheap model (sonnet/haiku) for mechanical work (recolour, slider fit, renders, merges); the session model for design choices.
- One part per session; the skill and memory carry the context, so briefs stay short. Ask agents for reports under 150 words.
- Numbers first, pictures last: crop and read PNGs at scale 0.5, only for the final check.
- Log to TOOLS_PERFORMANCE.md once per task, not per tool call.

## Work order and teams (user's standing order)

Work **top to bottom, one part at a time**: face, hair, shoulders, arms, hands, clothes, legs, socks, shoes, then motion.
For a part that needs real work, use the smallest team that fits the token budget above (default: 1 worker + score
script; up to 4 workers on separate files plus 1 read-only reviewer agent only when the user asks for a big round).
The reviewer (script or agent) measures the reference and ours and gives a PASS/FAIL checklist. Merge, re-run the reviewer, repeat until it passes. "110%" = every checklist item passes and the picture looks
better than the reference, not just equal. Brief templates and the merge procedure: `references/agent-team.md`.

## Variation (cheapest path, minutes)

```
node tools/newchar.mjs zara mira "Mira" overrides.json   # keys: palette, shape, spec, head, reference
CHAR=mira node tools/sheets.mjs                            # model sheet from the live rig
python tools/shot_batch.py characters/mira/model-sheet    # sheets are SVG; this makes PNGs to look at
```
Hairstyle per character: `characters/<id>/head.json` tables crown, curtain, fringe, side (e.g. a shorter `curtain` ending at y 92 gives shoulder-length hair). Check with a picture.

**From a description:** the user fills a copy of `docs/character-form.md` (Roman Urdu, with examples), then
`node tools/describe.mjs form.md`. It refuses answers the rig cannot draw and lists the choices; pass those on honestly.
**Other outfit or hairstyle on the same character:** `node tools/variants.mjs <id> own,casual own,bun` (no arguments lists the names).
The looks are data in `styles/`; add one there instead of writing code, and add its label to the choices in the form.
A man (`spec.body: "male"`), old age (face lines from 40, bent back from about 55), beard and glasses come from the form too.
**People of any age (2026-12-16, start here for new characters):** woman, man, old woman, old man, girl, boy come from the same form.
1. Requirements: fill the form completely (age, build, face, hair, clothes, personality, voice). Filled examples: `examples/forms/{hania,daniyal,zubaida,rasheed,minal,zayan}.md`.
2. `node tools/describe.mjs form.md <id>`; a missing part (garment, hairstyle, body) becomes a shared part in `styles/` or `systems/`, never code for one character.
3. Sketch and design check: `node tools/contact.mjs output/<set> <ids...> && python tools/shot_batch.py output/<set> 1.5`, look at every side, the neck and collar in side view, hands, hair over and under.
4. Scripts before eyes: `node --test tests/figures.test.mjs` (add the new id there) and `tools/readable.mjs` + `.py`; count only expressions that pass.
5. At most 2 fix rounds per fault, then write the fault down for the user.
**Conversation video:** write a scene like `examples/patang.scene.json` (stage, lines with roman and Urdu script of equal word count, face, gesture, shot, reactions), then `python tools/talk.py <scene> <outDir>` (about 20 to 30 min for 26 s on this laptop, run in the background). Voices come from each `spec.json`. Make people move: `opening`, `moves`, `react`, `ending` in the scene (walk, turn, come closer, act, nod, hop; `docs/character-data.md`, "Movement"), never a row of standing people. Before the long render run `python tools/talk.py <scene> <outDir> --audio-only`, then `node tools/motion.mjs <outDir>/talk.timeline.json`, and look at about 20 frames (`tools/render.mjs ... --only=t1,t2`).

**Check after every data edit:** `node tools/check.mjs [id]` (`--sync` corrects the written hair and eye names). Formats, limits
and what is not possible yet: `docs/character-data.md`.

**No reference (a variation from words):** there is nothing to score against. Judge by pictures: the new character
beside the base, all views (`output/dev/_two.mjs` pattern renders several characters in one scene), `npm test`, and
`node output/dev/motiontest.mjs <dir>` for collisions if the body shape changed. Do not report bodyscore against another
character's reference: its colour classes use this character's palette, so a recolour scores garments as 0.
Sample colours from a reference instead of guessing hex: `node tools/samplecolors.mjs <image> points.json && python tools/score.py output/dev/samplecolors.html`.
With a reference sheet, write `characters/<id>/reference.json` (image, views with poses and x-ranges) and tune the body
sliders automatically: `CHAR=<id> node tools/bodyscore.mjs && python tools/fit.py 250` (evolution strategy, ~2 min;
`--apply` writes the sliders into spec.json - look at the picture first, a +0.5 gain with big slider jumps is noise).

Face shape per character: the `face` table in `head.json` (eyes and mouth follow it). All score
tools take `CHAR=<id>` and read `characters/<id>/reference.json` (image, views, head crop centres).

**New picture -> character (start here):** `powershell -ExecutionPolicy Bypass -File tools\build.ps1 <image> <id> "<Name>" [from=zara]` on Windows or `sh tools/build.sh` with the same arguments (~4.5 min, same result): auto reference.json + palette (tools/newref.py: finds front/side/back figures, head centres, scale, colours), fits sliders, makes sheets, prints scores. Front-only pictures work (side/back skipped). Then look at the sheet and continue with the part-by-part loop (references/new-character.md 7b-7d).
Status (2026-12-15, Zara): face 67/74 items, region IoU 80.3/84.6/82.6, body 46.1, 53 tests.
Outfit: set `spec.outfit` = {"top":"vest|shirt|cardigan|tshirt|hoodie|kurta","bottom":"skirt|pants","skirtPattern":"plain|plaid","tie":true|false,"socks":"knee|ankle","shoes":"loafers|sneakers"} (all optional; missing = school uniform; colours from palette.json, plaid uses `skirtStripe`).
With `spec.figure` ("adult" | "child") the outfit is instead {"top":"tshirt|shirt|kurta|frock","over":"none|waistcoat|cardigan","bottom":"pants|shalwar|shorts|none","sleeves":"short|elbow|long","pattern":"plain|stripes|border","scarf":true|false,"socks","shoes"}.
Current limits (say so to the user, do not hide them): only the garments above (no jackets, hats, prints, hijab), no age under 4 or 13 to 15, no curly or braided hair, four Urdu base voices; `landmarks.json` is copied
as-is by newchar. Several characters in one scene work: sliders and hair tables are applied per character on every draw.

## House rules learned the hard way

- Reply to this user in Roman Urdu; keep reports short, with numbers and what was not checked.
- Code comments on their own line or at the end of a line. A `//` comment in the middle of a line swallowed code several times.
- No downloads, paid APIs or new dependencies without the user's yes; original characters only; do not copy external code.
- Commit only in the engine repo; end commit messages with the attribution line the session gives.
- A subagent report is not proof: open its picture or rerun its score before telling the user it is done.
