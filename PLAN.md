# Character Studio v2: Implementation Plan (merged)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax. A phase is done only when its tests pass AND its human gate is approved.

**Goal:** A reusable 2D character animation engine and Claude Code skill `character-studio` that animates original characters with full facial anatomy (eyes, lids, brows, nose, ears, lips, teeth, tongue), 15+ expressions, five-finger hands, hair and clothing follow-through, phoneme lip-sync (Urdu/Hindi/English), full-body acting and locomotion, consistent looks across scenes, deterministic seeking, and automated QA. One character first; multiple independent characters in Phase 10.

**Architecture:** Character = data (`spec.json`). The engine turns `(spec, Pose)` into a renderer-independent **DrawList** (plain shape data, no DOM). Adapters (HyperFrames, standalone SVG preview) turn the DrawList into SVG. A director compiles a script into layered tracks; the pose composer merges them by priority; constraints correct the result. Secondary motion is baked at 60 Hz, so `poseAt(id, t)` is a pure function.

**Tech Stack:** Plain JavaScript ES modules, Node 24 (`node --test`, no test dependencies because the engine needs no DOM), SVG, HyperFrames 0.10.6 (pinned), Python 3 (`unittest`) for audio, edge-tts, Rhubarb Lip Sync (optional backend, download only with the user's yes), ffmpeg, Playwright (sheet screenshots).

**Spec:** this file, sections A-E. Previous version: `PLAN_v1.md`.

**Core principle:** build a reusable engine, not hardcoded cartoons.

---

## A. Quality scorecard

| # | Criterion | Acceptance test | Checked by |
|---|---|---|---|
| 1 | Facial detail | Face sheet approved at 720p, readable in a full-body wide shot | Human |
| 2 | Eye animation | Seeded blinks 2-6 s apart, partial lids, gaze leads head by 2-4 frames | Test + human |
| 3 | Expressions | Blind test: user names ≥12 of 15 shuffled faces | Human |
| 4 | Lip-sync | Viseme change within 42 ms (one 24 fps frame) of the cue; lips closed on M/B/P; X on silence | Test + human |
| 5 | Hands | 5 fingers, 14 shapes, 3 views, no finger inversion in any blend | Test + human |
| 6 | Secondary motion | Hair/cloth tip peaks 2-6 frames after the head; settles within 1.5 s | Test + human |
| 7 | Acting | Anticipation, arcs, overlap, weight shifts; no mirrored "twin" poses | Heuristic report + human |
| 8 | Head rotation | Yaw -1..1 with no geometry pop (feature position jump < 3 px per 0.05 yaw) | Test + human |
| 9 | Technical QA | Zero critical errors from `qa.js` | Test |
| 10 | Consistency | Landmarks within tolerance of the approved model sheet in every shot | `consistency.js` + human |
| 11 | Performance | Median and p95 frame-update time, render time, peak memory reported | `benchmark.js` |
| 12 | Production quality | 15 s hero film rated ≥8/10 | Human |

Automated QA cannot judge art. Human approval stays mandatory at every gate.

## B. What is wrong with the current rigs (Tree Palace, Sheru Bhai)

Ball hands with no fingers; limbs drawn as thick strokes, no elbow or knee shape; lids only open or shut, no lower lid; mouth is one curve, no teeth/tongue, lip-sync from loudness only; brows move as one piece; head never turns; hair is one rigid shape; every motion is hand-keyed, no pose or expression library, no autopilot.

## C. Key decisions

| Decision | Why |
|---|---|
| 2D vector puppet rig, three-stage head (front, 3/4, profile, plus back view for sheets) | The laptop (i5-5200U, 7.7 GB, HD 5500, no GPU) cannot render detailed skinned 3D at usable speed; SVG gives control of every finger and lid |
| No AI video generation in the skill | No control and no shot-to-shot consistency, which is the whole point |
| Engine outputs a DrawList, not DOM | Renderer independence, and tests run under plain `node --test` with no jsdom |
| 12 FACS-lite action units with L/R values; presets are mixes | Thousands of faces from one control set, asymmetry included |
| 9 visemes (A B C D E F G H X), each with lips, teeth, tongue | Industry standard; Rhubarb uses the same set |
| Lip-sync pipeline split in 5 stages: audio timing → phoneme estimate → viseme cues → mouth shape → expression interaction | Each stage testable; cues stay hand-editable; Rhubarb is optional |
| Hybrid hands: 14 drawn shapes × 3 views + per-finger curl | Pure 2D IK breaks fingers; pure drawings snap |
| Physics: spring-damper chains with simple collision (circle for skull, capsules for torso/arms), baked at 60 Hz | Deterministic seeking; cheap enough for this laptop |
| Pose composer with layers and constraints applied last | Autopilot can never override intended acting |
| Every instance has `id` and `seed`, no globals | Multi-character without a rewrite |
| Style: clean modern cartoon by default, 3 px ink, one cel shadow, one rim light, static gradients | Fast render, readable at 720p. Final style chosen by the user in Phase 0 |

## D. Data contracts

### spec.json
```json
{ "id": "zara", "seed": 7, "height": 300,
  "proportions": { "headRatio": 0.28, "shoulder": 1.0, "hip": 0.9, "armLen": [62, 58], "legLen": [70, 68] },
  "colors": { "skin": "#e8b48f", "skinShade": "#c98f6c", "hair": "#2a1d1a", "iris": "#5a3b1e",
              "cloth": { "top": "#3c6fd1", "bottom": "#2b2f3a" }, "ink": "#2b1d2e" },
  "face": { "eyeShape": "almond", "browThickness": 5, "nose": "button", "lips": "soft" },
  "hair": { "style": "ponytail", "locks": 9 },
  "outfit": { "top": "kurta", "sleeve": "long", "bottom": "trousers", "shoes": "sneakers" },
  "landmarks": null }
```
`landmarks` is filled from the approved model sheet in Phase 0 and used by the consistency validator.

### Pose (one frame; every field optional, missing = default)
```js
{ root:  { x, y, scale, facing },                 // facing 1 | -1
  body:  { lean, twist, crouch, breathe, hipShift, squash },
  head:  { yaw, pitch, roll },                    // -1..1
  gaze:  { L: [x, y], R: [x, y], focus },         // focus: point the eyes converge on, optional
  lids:  { L: [upper, lower], R: [upper, lower] },// 0 open .. 1 closed
  au:    { browInnerUp, browOuterUp, browDown, lidTight, cheekRaise, noseWrinkle,
           lipCornerUp, lipCornerDown, lipStretch, lipPucker, jawOpen, lipPress }, // each n or [l, r], 0..1
  mouth: { viseme, next, mix },
  arms:  { L: { target: [x, y], bend }, R: {...} },
  hands: { L: { shape, view, curl: [t, i, m, r, p], spread, rot, grip }, R: {...} },
  legs:  { L: { target: [x, y], planted }, R: {...} },
  extras:{ tears, sweat, blush } }
```

### DrawList
`Array<{ id: string, kind: 'path'|'ellipse'|'group', d?, cx?, cy?, rx?, ry?, fill, stroke?, sw?, opacity?, z: number, parent?: string }>` — ids prefixed with the character id (`zara-eyeL-iris`). Adapters create nodes once and then update only changed attributes.

### Layers (pose composer, highest priority first)
| Priority | Layer | May write | Blend |
|---|---|---|---|
| 1 | Constraints (applied last, always win) | anything, as correction | override |
| 2 | Scripted actions | root, body, arms, legs, hands | override |
| 3 | Dialogue / lip-sync | mouth, au.jawOpen | override on mouth; jawOpen additive |
| 4 | Explicit expression | au, lids, extras | weighted |
| 5 | Gestures / acting | arms, hands, body, head | additive on top of 2 when 2 is idle |
| 6 | Autopilot | lids (blink), gaze, head (small), body.breathe | additive, scaled down while 2-5 active |
| 7 | Idle | body, arms, head | weighted, fills gaps |

## E. File structure

```
D:/claude/character-studio/          git repo; source + test bench
  PLAN.md  PLAN_v1.md  package.json  README.md
  engine/    math.js ik.js springs.js constraints.js body.js hands.js head.js eyes.js face.js
             expressions.js mouth.js hair.js outfit.js character.js pose-composer.js poses.js
             locomotion.js autopilot.js director.js
  lipsync/   audio.py rhubarb.py visemes.js timeline.js
  quality/   technical-qa.js consistency.js performance.js acting-report.js
  adapters/  svg.js (shared DrawList→SVG)  hyperframes/template/  standalone/preview.html
  tools/     sheets.py strip.py qa.js benchmark.js
  characters/zara/  spec.json  reference/
  tests/     *.test.js  test_*.py
  examples/hero-15s/
  docs/      architecture.md facial-system.md hand-system.md lipsync.md acting.md quality-standards.md
~/.claude/skills/character-studio/   packaged in Phase 9
```
`docs/*.md` are written in the phase that builds each system, not up front.

## Global Constraints

- Output 1280×720, 24 fps, standard quality.
- `poseAt(id, t)` is pure; no `Math.random()`, `Date` or `performance.now()` in animation code; randomness only via `rng(seed)`.
- Initial budget per character: ≤700 SVG nodes, frame update target <15 ms (median). If missed, optimize or document the real number; never hide it.
- No per-frame SVG filters; gradients static in `<defs>`; ink 3 px at 720p.
- No copied external code; ideas only, with the source named.
- No downloads, paid APIs or new dependencies without the user's yes; verify licences first.
- Original characters only.
- One line per tool use in `D:/claude/TOOLS_PERFORMANCE.md`.
- Every phase ships: unit tests, a visual sample, a perf number where relevant, a "known limitations" list in its doc, a human gate.

## Review Focus

1. **Random-order seek** (`t=5`, `t=2`, `t=5`) must give identical frames to a forward pass. Tests: Task 2 (`bakeSpring`), Task 14 (`qa.js` seek check).
2. **Fast dialogue** (≥8 syllables/s): no viseme shorter than 2 frames, no flutter. Test: Task 9.
3. **Unreachable hand target**: arm straightens, never stretches, no jump when target moves 1 px. Test: Task 1.
4. **Yaw near ±1**: far eye/ear hidden, nose stays on the silhouette, no pop between stages. Test: Task 6.
5. **Silence or music-only audio**: mouth stays X. Test: Task 9.

---

## F. Phases and tasks

Each task: write failing test → run (FAIL) → implement → run (PASS) → commit. Only tests and interfaces are listed below.

### Phase 0 — Style and character approval

#### Task 0: Repo, style options, model sheet
**Files:** `package.json` (`"type":"module"`, `"test":"node --test tests/"`), `characters/zara/reference/style-a.svg|b|c`, `model-sheet.svg`
- [ ] `git init`; check `node -v` (24.x) and `npx hyperframes --version` (0.10.6); record both in README.
- [ ] Draw one character in 3 styles (A clean modern cartoon, B anime-style large eyes, C soft storybook). Each still: face close-up, full body, one hand close-up.
- [ ] **Gate 0a:** user picks a style and gives the brief (age, gender, outfit) or a reference image/video.
- [ ] Model sheet in the chosen style: front, 3/4, side, back, 6 key expressions, 4 hands, outfit, palette, proportion landmarks. Save landmark numbers into `spec.json.landmarks`.
- [ ] **Gate 0b:** user approves the full design. Commit.

### Phase 1 — Math, constraints, body rig

#### Task 1: math + IK
**Files:** `engine/math.js`, `engine/ik.js`, `tests/ik.test.js`
**Produces:** `clamp, lerp, ease.inOut, rng(seed) -> () => [0,1)`, `solveTwoBone(root, target, l1, l2, bend) -> { mid, end, reached }`.
- [ ] `bone lengths constant`: 1000 random targets, both lengths ±0.01.
- [ ] `out of reach`: target 2× away → `reached=false`, end at `l1+l2-0.1`; moving target 1 px moves end ≤1 px.
- [ ] `rng deterministic`: `rng(7)` first 5 values equal across two runs.

#### Task 2: baked springs
**Files:** `engine/springs.js`, `tests/springs.test.js`
**Produces:** `bakeSpring(drive:(t)=>number, {k=120, d=12, hz=60, duration}) -> (t)=>number`; `bakeChain(drive:(t)=>{x,y,rot}, {links, len, k, d, gravity, colliders, hz, duration}) -> (t)=>Array<[x,y]>`. Colliders: `{circle:[cx,cy,r]}` or `{capsule:[ax,ay,bx,by,r]}` in drive-local space.
- [ ] `seek determinism`: t=5, 2, 5 equal to forward pass.
- [ ] `settles`: step 0→1 → |v(2)-1| < 0.01; overshoot in [1.02, 1.25].
- [ ] `link length`: each link `len` ±2%.
- [ ] `collision`: no chain point inside any collider by more than 1 px.

#### Task 3: constraints
**Files:** `engine/constraints.js`, `tests/constraints.test.js`
**Produces:** `JOINT_LIMITS` (elbow 0-150°, knee 0-150° bending backward only, neck yaw ±1 / pitch ±0.6, wrist ±70°, finger segments 0-110°), `applyConstraints(pose, spec) -> { pose, corrections: string[] }`.
- [ ] Elbow at 170° is clamped to 150° and logged in `corrections`.
- [ ] Squash limited to ±0.25 (anatomy limit).

#### Task 4: body rig + character shell + SVG adapter
**Files:** `engine/body.js`, `engine/character.js`, `adapters/svg.js`, `adapters/standalone/preview.html`, `tools/sheets.py`, `characters/zara/spec.json`, `tests/character.test.js`
**Produces:** `createCharacter(spec, {id, seed}) -> { draw(pose): DrawList, bones(pose): Record<string,[[x,y],[x,y]]> }`; `mountSvg(svgEl, drawList)` / `updateSvg(drawList)` (create once, set only changed attributes). Limbs are closed tapered paths with joint caps; chest and pelvis separate.
- [ ] `no NaN` in default pose DrawList; `nodes <= 700`.
- [ ] `ids prefixed` with `zara-`.
- [ ] `updateSvg` on an unchanged pose sets 0 attributes (spy counter).
- [ ] `sheets.py body` → 5-pose body sheet PNG. Benchmark baseline with `tools/benchmark.js` (median, p95 of `draw()` + `updateSvg()` over 500 frames in Chromium).
- [ ] **Gate 1:** body sheet + numbers. Commit.

### Phase 2 — Hands

#### Task 5: hand rig
**Files:** `engine/hands.js`, `tests/hands.test.js`, `docs/hand-system.md`
**Produces:** `HAND_SHAPES`: `relaxed, fist, point, peace, count3, count4, open, wave, grip, pinch, thumbsUp, okSign, cupped, flat` (counting 1-5 = point, peace, count3, count4, open). `drawHand(state, spec) -> DrawList`. Finger length ratios index 1.0, middle 1.08, ring 1.0, pinky 0.8, thumb 0.75; 3 segments each; thumb has an opposition axis; palm bends with curl average; nails only when scale > 1.5; `grip: {radius}` wraps curls around a prop.
- [ ] `fist`: all curls ≥0.9; `point`: index ≤0.1, others ≥0.8.
- [ ] `no inversion`: every pair of shapes blended at 0.25/0.5/0.75 keeps segment angles in 0-110°.
- [ ] `no finger overlap`: adjacent fingertip distance ≥ 0.6 × finger width in `open`/`spread`.
- [ ] `grip radius 20` → fingertips within 3 px of the circle.
- [ ] **Gate 2:** 14 × 3 hand sheet. Commit.

### Phase 3 — Head and face

#### Task 6: head turn + eyes
**Files:** `engine/head.js`, `engine/eyes.js`, `tests/head.test.js`
**Produces:** head drawn from three key geometries (front, 3/4, profile) blended by `|yaw|`; features placed on the face ellipse with perspective spacing; ear and hair parallax; far eye/ear fade out from |yaw| 0.8 to 0.9; mouth moves to profile placement. Eyes: sclera, iris, pupil, 2 highlights, upper and lower lids that deform the eye shape; upper lid follows `gaze.y`; eye squash/stretch on blink.
- [ ] yaw sweep -1..1 in 0.05 steps: no feature jumps >3 px between steps.
- [ ] yaw ±1: far eye opacity 0; nose tip within 0-6 px outside the silhouette.
- [ ] `lids 0.5` → open height 45-55%.
- [ ] `sheets.py turnaround` at yaw -1, -0.75, -0.5, 0, 0.5, 0.75, 1 × pitch -0.5, 0, 0.5.

#### Task 7: action units + expressions
**Files:** `engine/face.js`, `engine/expressions.js`, `tests/expressions.test.js`, `docs/facial-system.md`
**Produces:** `AU_SCHEMA` (each: default 0, range 0..1, L/R), `resolveAU(au) -> au` with interaction rules: `cheekRaise` lifts lower lid by 0.4×; `jawOpen > 0.7` caps `lipStretch` at 0.5; `lipPress` and `jawOpen` cannot both exceed 0.5. `EXPRESSIONS`: neutral, happy, laugh, sad, cry, angry, surprised, fear, disgust, thinking, confused, smug, shy, sleepy, determined, each with optional modifiers (`blush`, `tears`, `sweat`, `asym`). `blendExpressions([{name, w}]) -> au`. Brows have 3 points (inner, middle, outer).
- [ ] Empty blend → neutral; every AU clamped.
- [ ] Every pair of presets: AU vector distance ≥0.35.
- [ ] Interaction rules above each have one test.
- [ ] Sheets: 15 labelled faces + one shuffled, unlabelled sheet.
- [ ] **Gate 3:** turnaround + expression sheets approved; blind test ≥12/15 (failures redesigned and retested). Commit.

#### Task 8: mouth geometry
**Files:** `engine/mouth.js`, `tests/mouth.test.js`
**Produces:** `VISEMES` A (closed M/B/P), B (slightly open, teeth), C (open E), D (wide AA), E (rounded O), F (small round U/W), G (F/V teeth on lip), H (L, tongue up), X (rest). `drawMouth({viseme, next, mix}, au, yaw) -> DrawList` with upper/lower lip, teeth strip, tongue, dark interior; AUs bend the corners.
- [ ] A: lip gap 0; D: largest gap of all.
- [ ] `happy` + D keeps corners up; `jawOpen 1` never pushes lips outside the jaw outline.

### Phase 4 — Audio and secondary motion

#### Task 9: lip-sync pipeline
**Files:** `lipsync/audio.py`, `lipsync/rhubarb.py`, `lipsync/visemes.js`, `lipsync/timeline.js`, `tests/test_lipsync.py`, `tests/timeline.test.js`, `docs/lipsync.md`
**Produces:** `audio.py`: `normalize(wav) -> wav` (mono 16 kHz), `silences(wav, db=-40, min=0.15) -> [(start,end)]`. `rhubarb.py`: `run_rhubarb(wav, text=None) -> [{start,end,value}]` (`-r phonetic`), `loudness_cues(wav)` fallback, both write `cues.json`. `timeline.js`: `loadCues(json)`, `applyEdits(cues, edits)` where edits are `[{at, value}]` from a hand-edited `cues.edit.json`, `enforceMin(cues, frames=2)`, `forceSilence(cues, silences)`, `shift(cues, ms)`; `mouthAt(cues, t) -> {viseme, next, mix}` with 50 ms coarticulation.
- [ ] Silent 2 s wav → only X. Music-only wav (no speech energy in 300-3400 Hz band) → only X.
- [ ] 8 syllables/s synthetic cues → no viseme under 2 frames.
- [ ] Manual edit replaces the cue at that time.
- [ ] `measure_offset(wav, cues)` reports onset-to-viseme offset; must be ≤42 ms on the test clip.
- [ ] **Download gate:** tell the user the Rhubarb file name, source (official GitHub releases), size and licence; download only after yes. Without it, the loudness + edge-tts word-timing path still works.

#### Task 10: hair + outfit
**Files:** `engine/hair.js`, `engine/outfit.js`, `tests/hair.test.js`
**Produces:** hair in back/mid/fringe layers; each lock a `bakeChain` (3-4 links) anchored inside the skull, colliding with skull circle and shoulder capsules; ribbon path thick at root, thin at tip; static shine. Outfit: sleeves follow arm segments; hem/dupatta chains anchored at cloth points, colliding with legs.
- [ ] 30° fast head turn → lock tip peaks 2-6 frames later, settles in 1.5 s.
- [ ] Lock roots stay within ±2 px of the anchor.
- [ ] **Gate 4:** 10 s Urdu lip-sync close-up (edge-tts ur-PK) + 3 s secondary-motion clip (head shake + jump). Commit.

### Phase 5 — Acting and locomotion

#### Task 11: poses, gestures, composer
**Files:** `engine/poses.js`, `engine/pose-composer.js`, `tests/composer.test.js`, `docs/acting.md`
**Produces:** `POSES`: idle, wave, point, shrug, think, facepalm, clap, armsCrossed, handsOnHips, celebrate, bow, listen, laugh, thumbsUp (partial Pose incl. hand shapes). `transition(a, b, {dur, anticipation=0.12, overshoot=0.08}) -> (u)=>Pose` along arcs (hand targets move on a curved path, not a straight line). `compose(layers: Array<{priority, mode:'override'|'additive'|'weighted', weight, pose}>) -> Pose` per Section D table, then `applyConstraints`.
- [ ] Same layer twice at 0.5 weighted == the layer.
- [ ] Autopilot gaze is ignored while a scripted `look` is active.
- [ ] Transition: first 12% moves opposite to the goal (anticipation); hand path midpoint is off the straight line.

#### Task 12: locomotion
**Files:** `engine/locomotion.js`, `tests/locomotion.test.js`
**Produces:** `walk(path, speed)`, `run(path, speed)`, `sit(at)`, `standUp()` → `(t)=>partial Pose`; step phase from distance; planted foot locked; hips shift over the planted foot; centre of mass (approx: pelvis x) stays between the feet when standing.
- [ ] Planted foot slide <0.5 px/frame.
- [ ] Standing idle: pelvis x within the feet span.
- [ ] **Gate 5:** 8 s acting demo (walk in, stop, shrug, think, laugh). Commit.

### Phase 6 — Autopilot and director

#### Task 13: autopilot + director
**Files:** `engine/autopilot.js`, `engine/director.js`, `tests/director.test.js`
**Produces:** script format:
```json
{ "fps": 24, "duration": 15, "characters": ["characters/zara/spec.json"],
  "beats": [
    { "at": 0.0, "who": "zara", "do": "walk", "to": [640, 600] },
    { "at": 2.5, "who": "zara", "say": "audio/l1.wav", "emotion": "happy", "gesture": "wave", "look": "camera" },
    { "after": "prev", "who": "zara", "emotion": [["confused", 0.7], ["sad", 0.3]], "gesture": "shrug" } ] }
```
`compile(script) -> { poseAt(id, t): Pose, length }`. Autopilot (seeded): blinks 2-6 s plus one on big head turns, saccades every 0.3-1 s, breathing, weight shift every 4-7 s, gesture beats on stressed words (energy peaks), nods while another speaker talks, "thinking" gaze up-side, "listening" gaze on speaker.
- [ ] Same script twice → identical Pose at 200 sampled times.
- [ ] 60 s idle: 10-30 blinks, none closer than 1.5 s.
- [ ] Emotion change eases over 0.25-0.4 s, never in one frame.
- [ ] **Gate 6:** deterministic 60 s autopilot-only clip looks alive. Commit.

### Phase 7 — QA and performance

#### Task 14: QA suite
**Files:** `quality/technical-qa.js`, `quality/consistency.js`, `quality/performance.js`, `quality/acting-report.js`, `tools/qa.js`, `tools/strip.py`, `tools/benchmark.js`, `tests/qa.test.js`, `docs/quality-standards.md`
**Produces:** `node tools/qa.js <project>` → `qa-report.json`, exit 1 on any critical error.
- Critical: bone length drift >1%, planted foot slide >0.5 px, hand inside head/torso (capsule test), part out of frame unintentionally, NaN, seek mismatch (hash of DrawList forward vs shuffled order), node count >700.
- Consistency: head/body ratio, eye spacing (scaled by yaw), limb ratios, outfit colours, feature placement vs `spec.landmarks`, ±5% (pose deformation excluded by comparing in rig space).
- Performance: median/p95 frame update, total render time, peak memory (`process.memoryUsage().rss` for Node, `performance.memory.usedJSHeapSize` in the page), node count, dropped frames.
- Acting heuristics (report only, never pass/fail): ease-in/out present in velocity curves, arc curvature of hand paths, overlap lag of hair tips, mirrored-pose detector, gaze-before-head lead.
- [ ] A deliberately broken pose (stretched bone) is caught; a clean one passes.
- [ ] **Gate 7:** zero critical errors on all previous demo clips; performance table written. Commit.

### Phase 8 — Hero film

#### Task 15: 15 s hero film
**Files:** `examples/hero-15s/` (HyperFrames project from `adapters/hyperframes/template/`, `script.json`, audio)
- [ ] Beats: walk in → look at camera → wave → happy Urdu line → confused at a question → shrug → laugh → thumbs-up.
- [ ] `qa.js` 0 critical; frame strip reviewed frame by frame; consistency report clean.
- [ ] Render 1280×720, 24 fps.
- [ ] **Gate 8:** user rating ≥8/10. Below 8: write the reasons, redo the owning task, re-render.

### Phase 9 — Skill packaging

#### Task 16: package and fresh-agent test
**Files:** `~/.claude/skills/character-studio/SKILL.md`, `references/` (from `docs/`), `engine/`, `lipsync/`, `quality/`, `adapters/`, `tools/`, `characters/zara/`, `examples/`; one line added to `character-animation/SKILL.md` pointing to the new skill.
- [ ] Follow the `writing-skills` skill: baseline run without the skill, then with it.
- [ ] Fresh subagent, skill only, in an empty folder: "make Zara say this line surprised for 10 s". Output passes `qa.js` and the scorecard rows 1-9.
- [ ] Update memory and TOOLS_PERFORMANCE.md. **Gate 9:** user tries it once. Commit.

### Phase 10 — Multi-character (separate plan after Gate 9)

Independent instances with own seeds and autopilots; look-at targets; dialogue turn-taking; listening reactions; simple collision avoidance; depth ordering by y; prop handoff; independent expression and gesture timelines; new characters from new `spec.json` (child, elder, animal body templates). Gate: 20 s two-character conversation with independent acting.

---

## G. Honest limits

- Cartoon, not photoreal.
- Urdu/Hindi lip-sync is phonetic: clear sounds (m/b/p, o, ee) will be right; not every letter.
- Fingers are small in wide shots; detail shows in close-ups.
- Collision is simple (circles/capsules); hair can still pass through hands in rare poses — QA flags it, then we fix by hand.
- Performance targets are first guesses until Task 4 measures them.
- Time: about 9-12 sessions for Phases 0-9, with a review at each gate.

## H. Needed from the user

1. Style choice and character brief (Gate 0a); a reference image or video helps most.
2. Yes/no for the Rhubarb download (Task 9).
3. Rating and concrete feedback at every gate.
