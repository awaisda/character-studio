# Visual fixes log (Zara rig)

Every visual defect found by the user or in a close-up, and the fix now built into the rig,
so it never has to be set again by hand. Check here before changing hands, feet, body or hair.

| Date | Part | Defect | Fix in code |
|---|---|---|---|
| 2026-12-10 | Hands | Hanging hand seen edge-on: big square palm, fingers stacked into one line | default `hand.*.roll` -30 → -65 (`engine/pose.js`): back of hand faces camera, fingers read as a row |
| 2026-12-10 | Hands | Thumb a long sausage sticking out sideways | `THUMB` shorter and lower (`systems/hands.js`); relaxed pose thumb spread -0.6 (lies along index) |
| 2026-12-10 | Hands | Palm a rectangle | palm hull tapers: narrow at the wrist, wide at the knuckles |
| 2026-12-10 | Feet | Loafer in side view twice too long, flat slab | foot scale x 1.6→1.2, length 1.75→1.22 (`drawLeg`, `systems/clothing.js`) |
| 2026-12-10 | Socks | Dark seam line down the middle; sock same width at the ankle | sheen moved to lit side in `socksLight`; ankle radius 8.8→7.4; width follows `weight` |
| 2026-12-10 | Legs | Knee drawn as a "U" glyph | single faint stroke under the kneecap |
| 2026-12-10 | Legs/arms | Straight tubes | width profiles `LEG0` / `ARM0` (thigh → knee → calf → ankle, elbow, wrist) |
| 2026-12-10 | Body | Fixed shape | `SHAPE` sliders (height, head, shoulders, weight, bust, waist, hips, thighs, arms); "Save to Zara" writes `shape` into `spec.json` |

Check tool: `node output/dev/closeup.mjs [handRoll]` → `output/dev/closeup.svg` (hands and feet close-ups).
| 2026-12-10 | Head | Head ~1.4x too big vs reference | `REST.headScale` 0.85 → 0.70 (7.9 heads from the chin) |
| 2026-12-10 | Sleeves | Round white capsules, covered the arm when raised | flared quad, round over the shoulder, flat hem at 40% of the upper arm (`drawArm`) |
| 2026-12-10 | Skirt | Narrow and straight; zig-zag poked outside the outline at the sides | A-line `SKIRT0` hem 67 wide; zig-zag scaled by how much each pleat faces the camera |
| 2026-12-10 | V-neck | Thin white slit (V started at neck height where the torso is 10 wide) | V top at y -439 (shoulder line), ±0.75; flat V tip; short bow tie |
| 2026-12-10 | Hands | Rake-like open hand, long pointing finger, fist ledge | open-hand curl/spread, shorter ring/pinky, lone straight finger ×0.8, tighter `FIST` |
| 2026-12-10 | Hair | Back hair drawn over the torso when the body leans (head moves toward camera) | back-hair z clamped behind the waist (`hair.js`) |
| 2026-12-10 | Motion | Idle frozen; wave from the wrist only; talk hand through the skirt; surprise hid the chest | stronger/faster idle noise + head yaw; wave elbow lower + head roll + body lean + other-arm counter; talk z leads, no downward dip; surprise hands beside the face |

Critic loop: a reviewer agent scores renders against the reference each round (round 1: appearance 45 / movement 35; round 2: 56 / 44).
Review renders: `output/dev/compare.mjs`, `output/dev/closeup.mjs`, `output/dev/motion.mjs`.
| 2026-12-10 | Brows | Near-black brows vanished on the black bangs; expressions looked alike | thin skin halo under each brow, `brow` #4A3A3A, brow motion ×1.5 (`eyes.js`) |
| 2026-12-10 | Nose | Long nose line in front view | edge shows only when turned (>0.4) and only the tip part of the bridge (`head.js`) |
| 2026-12-10 | Face | Jaw wide and U-shaped | `JAW` narrowed ~10%, chin 3 lower |
| 2026-12-10 | Legs | Thighs plain cylinders | `LEG0` tapers more into the knee |
| 2026-12-10 | Hair | Near front lock covers the face in profile | lock thins as its side turns to the camera |
| 2026-12-10 | Motion | Surprise "chicken wings"; wave ended sideways; talk palm hidden; skirt ignored lean; idle too still | surprise elbows in, palms to camera; wave arm drops in the last 20%; talk bend -25; hem trails `body.lean`; slow 6-unit weight shift in idle |

## Movement round 1 (movement-test agent, score 42/100 before fixes)
Test: `node output/dev/motiontest.mjs [dir]`: every gesture/action, front + 3/4, 6 frames, plus collisions.json (hands/fingers/elbows vs torso, skirt, head, thigh).
- Hands sank into the skirt/torso in every gesture -> `systems/volumes.js` (shared torso/skirt tables) + push-out loop in `body.js skeleton` arm IK; rest `arm.x` 16 -> 22. Collision probes: ~400 hits -> 6 (handOnHip, shallow, intended contact).
- Legs drawn over the skirt and vest in sit/jump -> leg z clamped under the waist; skirt front drapes forward to the knees.
- Neck capsule over the chin when the head tips -> neck z clamped below the face.
- Jump squash stretched the neck/face -> squash only below the neck (head rigid), amount 0.18 -> 0.08.
- Walk read as a crouch-walk -> crouch 3+5|sin| -> 0.5+1.5|sin|; yaw turns into the walk over ~0.3 s instead of snapping.
- point pointed at herself -> near-full reach forward. faceTouch covered the other eye -> hand to her own cheek.
- thumbsUp/Down pressed into the chest -> z 90.
- Skin patch above the hair when turned away -> forehead bang shadow skipped when the face looks away.
- Idle lean/head roll/yaw were dead (a `//` comment swallowed them) -> fixed; new test checks every pose default is numeric.
Open (next round): hip-led weight shift per gesture, overshoot/settle on holds, shrug/turn timing, skirt + hair follow-through on jump/turn/walk, heel-toe walk, jump airtime ~0.45 s, peace sign reads as one finger, talk palm faces inward.

## Shape-variation + appearance round (user: glitches with body variations, face changes when moving, hair too thick)
Tests: `SHAPE='{"weight":1.5,...}' node output/dev/motiontest.mjs <dir>`; `node output/dev/facetest.mjs <dir>` (head grid over yaw/pitch/roll/expressions); `node output/dev/sketch.mjs <dir>` (line-art pass).
- Vest rib band had fixed widths: stuck out on thin bodies, a box on heavy ones -> scaled by weight*hips.
- Skirt was multiplied by weight*hips (bell at max) -> grows by what the hips grow, flare stays constant.
- Thighs/arms at max sliders wider than the hips -> limb growth softened (1 + (m-1)*0.6).
- Collision test now measures against the shaped volumes (thin/heavy: 0 hits outside intended handOnHip contact).
- Nodding made the chin square -> jaw silhouette takes half the head pitch (anime V chin kept).
- Hair: warmer dark brown (#2E2628), line weights x0.72, inner strands faint, volume closer to the skull, bangs no longer arch into crown "horns", back locks taper to uneven tips, thin roots tucked under the cap.

## Part-by-part round 2 (critic brief: overall ~45/100; skirt 30, hands 30, neck 35, layering 35, hair 40, vest 40)
- Skirt: straight trapezoid (SKIRT0 hem 56 wide at -212), crisp corners (smooth 0.2), 28 knife pleats, grey stripe removed (not in the reference); heavy bodies scale by hips*sqrt(weight).
- Vest rib band flush with the vest (offset 3.1), 29 thin rib lines, faint vertical knit hatch on the vest body.
- Neck slim (capsule 8.2/7.4, ~1/4 face width) and shorter (headOffset y -46); drawn under the collar/tie (its rounded end showed on top); collar band ends tapered (no little boxes).
- Hair: crown dome lifted over the skull; back hair is one filled mass with thin strand shading on top (separate outlined locks looked like threads).
- Face: round cheeks + soft U chin; shadow rim only on the turned-away side (fixed x offset looked lopsided); finer hull.
- Brows: thin, under the bangs, skin halo removed.
- Fingers: slimmer (r ~2.0) and longer, stronger taper (mitten look).

## Part-by-part round 3 (critic r2: overall ~56; regressions: heavy vest tent, sit skirt box, stick fingers, tie at chin)
- Heavy bodies: torso, rib and skirt all scale by weight*hips (different rates tented the vest); hips ramp into the waist (no vest "wings").
- Seated skirt: corners soften and the hem hangs as the knees come forward (crisp corners read as a box).
- Hands: fingers 0.88x (sticks), fist first joint 80 (tips hung out), inset skin web over the palm + finger roots = one-piece hand, thinner stroke.
- Sleeve: longer (0.46 of the upper arm), gentle flare, hem bows down, two fold creases.
- Tie: smaller bow lower on the collar with long thin tails; collar points lower (bow touched the chin).
- Hair: higher crown, back-lock roots lower and tucked (back hump).
- Bust depth matches the reference side view; skirt hem a little lower.

## New approach (user, 2026-12-10): design every part as a drawing, then combine
Procedural primitives (hulls, tubes, ellipse sections) plateaued (critic 45 -> 59; user 1/10). Parts are now hand-authored bezier
drawings for key views (yaw 0 / 45 / 90) with the same anchor order, morphed by yaw and mirrored for negative yaw; the rig
places them. Each part gets a design sheet next to the reference before it is wired in.
- parts/face.js: face outline, cel shadow, eyes (one designed template placed per view), brows, nose tick, small open mouth.
  Sheet: `node output/dev/parts/facesheet.mjs`. checkFaceTables() asserts every morph key has the same anchor count.
- parts/curve.js: anchors -> Catmull-Rom path, [x,y,1] = sharp tip; atYaw morphs key views 0/45/90 and mirrors negative yaw.
- parts/hair.js: back mass (darker inside colour, uneven pointed ends), two side locks to the chest, crown cap with an uneven
  fringe (longest locks between the eyes), thin shine band, light strand lines. Far lock moves behind the face past 55 deg.
  Sheet: `node output/dev/parts/headsheet.mjs` (face + hair at yaw 0..90, head and full length, next to reference crops).

## Head rebuilt from reference measurements (2026-12-10, user: "head, face, neck not set; front/back not matching")
- Measured the reference front / side / back crops on a grid (output/dev/parts/grid*.svg; 1 ref px = 2.43 units, origin
  on the neck axis at the eye line). Key facts we had wrong: hair is +-61 wide vs face +-33 (ours was +-44), eyes at +-21
  (ours +-15.5), neck in front of the head axis (centre z ~9), shine band straight across at y -40..-32 in every view.
- parts/head.js replaces parts/face.js + parts/hair.js: face, crown, hanging hair and neck are stacks of measured sections;
  the outline at any yaw is the rotated sections' extremes, so front, side and back agree by construction. Fringe and
  side locks are strips on the hair surface (edge lines only, no rounded caps). The face is clipped to a face opening
  (hairline dips at the temples; hidden far side falls back to the silhouette) and the hair behind frames it.
- Colours sampled from the reference: skin #FBD8C2, hair #3E3A3A, inner hair #2B2727, shine #7A6C66.
- Score: `node output/dev/parts/headscore.mjs && python tools/score.py output/dev/parts/headscore.html` (IoU vs reference
  masks, diff_*.png: red = reference only, blue = ours only). Old parts -> new:
  front silhouette 76.7 -> 92.9, hair 51.7 -> 75.8; side 74.2 -> 94.8, 75.8 -> 89.3; back (none) -> 93.8, 89.3.
- Sheets: `node output/dev/parts/headref.mjs` (reference | ours | overlay, and yaw 0..180), `... headclose.svg close`.
- Bangs (2026-12-10, user: "bangs patli karo"): 8 wide locks -> 14 thin locks + 4 single wisps, uneven lengths (long beside
  the outer eye corners and between the eyes), slight sway; full width most of the way and pointed only near the tip, so
  the fringe stays solid and splits at its edge; narrower parting. Front hair IoU 75.8 -> 76.9.

## Head in the rig, whole-figure score, body sliders fitted (2026-12-10)
- parts/head.js now drives the rig head (systems/head.js drawHead): yaw/pitch/roll come from the head matrix, the part
  gets `{pitch, rig: true}` (no static eyes/brows/mouth: blink, gaze and lip-sync stay with systems/eyes.js, mouth.js).
  headOffset z 2 -> -9 (neck axis), neck capsule 8.2/7.4 -> 10.6/9.8, jaw shadow moved forward. Old drawHair is no longer
  called (lockRoots and LOCK_PHYS stay for the physics bake). Commit d9f2a79; head IoU unchanged, 22/22 tests.
- tools/bodyscore.mjs (+ tools/score.py): whole-figure score vs the reference, front/side/back. Same nearest-colour
  classifier on both images, figures scaled to one height, aligned on the largest blob's centroid; silhouette + hair, skin,
  vest, skirt, socks, shoes IoU, mean per view. Side reference faces LEFT (body.yaw -75). Baseline overall 38.7
  (front 39.9, side 38.3, back 38.0). `--show` also writes the aligned pair images.
- tools/fit.py: evolution strategy (no ML) over the 9 body sliders, scored in one browser page (output/dev/bodyfit.html,
  made by bodyscore.mjs, served by tools/serve.py). 250 evals, ~2 min: overall 38.7 -> 42.2 (front 44.8, side 41.2,
  back 40.6). Best shape saved in characters/zara/spec.json: height 1.001, head 0.983, shoulders 1.139, weight 1.201,
  bust 1.182, waist 1.06, hips 1.162, thighs 0.872, arms 0.976. Sliders alone are limited: the reference is fuller than
  any slider setting reaches; next is the volume tables (systems/volumes.js), one part at a time.

## Five part agents merged (2026-12-10)
Each ran in its own worktree on its own files, measured before and after, then merged into master (tests 22/22).
- Hair (engine/physics.js bakeChain, parts/head.js hairChains/offsets, systems/hair.js, scene bake): per-lock Verlet chains
  (25: curtain hem, 4 side locks, 18 fringe), spring falloff to the tip, bend coupling, damping vs head, gravity hang,
  shoulder/chest/back collision, idle sway. Static head scores unchanged (92.9/76.9, 94.8/88.8, 93.8/89.3). Motion:
  turn lag 0.9 frames, walk 1.3, overshoot 18-57%, 0% penetrating frames (static hair: all 0). Risk: jump overshoot 57%.
- Hands (systems/hands.js): spread sign bug fixed, joint limits + DIP/PIP coupling, metacarpal arch, round-capped
  two-piece fingers, wrist offset. Finger crossings 85.7% -> 100% of poses; hand silhouette IoU flat (42.3 -> 42.4).
- Face (systems/eyes.js, mouth.js): features wrapped on the measured face surface, lids follow gaze, smile lifts lower
  lid, blink squashes iris, narrower mouth. Features inside the face outline 14% -> 69% of frames; mean feature IoU
  46.8 -> 48.5; viseme area monotonic 62.5% -> 100%. Open: left brow 1-1.7 units outside at yaw >= 45; FACE table in
  eyes.js is a copy of parts/head.js rows (re-copy if the head is re-measured).
- Motion (systems/gestures.js, engine/autopilot.js): quintic ease, anticipation + overshoot, chain overlap, planted-foot
  walk with heel-toe, jump squash/stretch, turn order eyes > head > shoulders > hips. Jump jerk -89%, walk foot slide
  18.3 -> 2.1 cm; jerk rose on shrug, sit, turn, walk (more joints move).
- Body (systems/volumes.js, body.js REST.hipZ, clothing.js drawLeg): wider torso/bust/skirt, thigh +15% at the hip, legs
  set back 12 units. Whole-figure score 42.2 -> 42.7 (side silhouette 60.8 -> 75.2). Refit of sliders on the new body
  gave only +0.5, not applied.
- Whole-figure score after all merges: 42.6 (front 42.2, side 44.6, back 40.9); head scores unchanged.

## Clothes and feet pass (2026-12-12, systems/clothing.js)
- Loafers: 1.7x wider/longer than the old hull (reference shoes are large), toes turned out 24 deg, darker brown tones local to
  the shoe code (palette untouched). Socks: two rib lines under the cuff. Skirt: contact shadow under the vest hem.
- Tried and dropped: shortening the skirt hem (skirt IoU fell 39 -> 32), so the reference skirt length was already right.
- Score: overall 42.6 -> 44.1; shoes 23/41/13 -> 29/52/20, socks 37/48/32 -> 40/52/34; vest, skirt, silhouette flat.
- Not done: pleat/fold re-measure, tie/skirt secondary motion (no gain measurable in the score, left as is).

## Eyes and brows from the reference (2026-12-12, systems/eyes.js)
- Re-measured on a 28 px/ref-px grid (output/dev/face/eyegrid.mjs): iris ~11 wide x 14 tall, eye ~20.5 wide, eye centres at x +-22
  with the iris pulled toward the inner corner (white mostly at the outer side), eye centre ~1.7 units below the eye line,
  thin brownish lid line, no black lash, brows faint and under the fringe edge (y ~ -19).
- Ours before: eye 25.5 x 19, iris 16.8 x 20.8, black lash with flick + 2 spikes, iris outline, eye centre +-22.6, brows 0.85 wide dark.
  After: eye 20.5 x 15, iris 12.6 x 15.2, lid line #3A2520 0.55-1.5 thick, iris centres +-20.8, 0.35 outline, fainter
  crease / lower line, one smaller highlight on the screen-left (fixed light), brows 0.6 thick, #6A4B45, 75% opacity, y -17.5.
- Blink, gaze, lid-follow, squash, expression presets unchanged (same pose channels). Pictures: `node output/dev/facetest.mjs fe`,
  `node output/dev/face/facescore.mjs && node output/dev/face/eyecmp.mjs` (reference | ours). eyescore.py's iris mask also
  catches hair/lids, so treat its numbers as rough.
## Expressions + view consistency (2026-12-12, systems/expressions.js, systems/head.js)
- Score: `node output/dev/face_expr/exprscore.mjs [--grid]` (brow height/tilt, eye openness, mouth openness, corner lift vs intended sign at yaw 0 and 35; blend step; blink in each expression; grid placement). Sheets: face_expr/sheet.mjs, gridsheet.mjs.
- Presets retuned (happy: cheeks up + small open smile with teeth; surprised: small round mouth; curious/excited wider eyes; shy/worried/smug/determined/sleepy stronger). Intent hits 79/94 (84%) -> 94/94 (100%). Blend max step 0.062 -> 0.072 (no pops, exprAt eases); blink closes 20/20 expressions before and after.
- head.js: neck jaw shadow moved forward (z 11-17 -> 16-27) so it stays under the chin at yaw 45-75 instead of floating on the neck.
- Open (others files): grid yaw -90..90 x pitch -20/0/25 x roll -10/0/10: only 53/117 cells (45%) keep every feature inside the face outline: browR/browL (eyes.js, 20 cells each, 1-1.8 units out at |yaw| >= 45), lower lashes (10 each), mouth.line at yaw -75. Brows sit under the fringe at yaw 0 (z 0.32), so brow acting is only partly visible.
## Nose, mouth, blush vs the reference (2026-12-12, face team: mouth part)
- Measured on the reference (ref px dump, 1 px = 2.43 units): nose = faint short vertical mark x -0.5, y 11..19.5; mouth = tiny tan oval, centre x +1.2, y ~34 (head.js sheet units; the rig head-local y is sheet y + 6), width ~4, height ~9, lum 175-200 vs skin 224 (tonal, not red). Side: nose is a small bump at y 12..17, lips barely protrude, chin y 51.
- systems/mouth.js: base half-width 5.4 -> 3.1, frame (0.8, 40.5) rig = y 34.5 sheet (was 38), rest = soft tonal lens (#CCA093) instead of a dark line; the line only shows for press/smile. Open shapes keep the same volume rule (vol keyed to 3.1), visemeMono 100%.
- parts/head.js nose item: bridge-to-tip tonal stroke fading with cos(yaw), plus a nostril wing on the near side that appears from yaw ~12 deg to profile (R-rotated 3D points, so it stays on the surface).
- systems/effects.js blush: three stacked ellipses (soft falloff), at (+-22.5, 27) rig, opacity ~0.2 at the default 0.15.
- Numbers (output/dev/face/facescore.mjs, mouth window; threshold lum<190 -> <205 because the reference mouth is faint): mouth IoU 30.6 (old threshold, old code) -> 24.7 at <205 with 1.2 unit centroid error (was 1.93 at <190); facequality inside 69.2%, viseme area monotonic 100%. The IoU is dominated by ~10 reference pixels, so read the centroid and the pictures.
- Pictures: output/dev/parts/faceclose.png, output/dev/parts/mzoom.png (reference zoom), output/dev/face/visemes.png (`node output/dev/face/visemes.mjs`, 9 visemes x yaw 0/30/55).

## Eyes, mouth, blush vs ref-imgzara2 (2026-12-13)

Score: `node tools/facereview.mjs && python tools/facereview.py`.

| item | ref | before | after | tol |
|---|---|---|---|---|
| front eye_w | 0.264 | 0.362 FAIL | 0.303 PASS | 0.06 |
| front mouth_h | 0.132 | 0.053 FAIL | 0.071 FAIL | 0.04 |
| front blush_delta_RminusB | 7.7 | 0 FAIL | 8.6 PASS | 5 |
| side side_depth_eye | 0.323 | 0.074 FAIL | 0.308 PASS | 0.06 |
| side side_eye_x_from_nose | 0.258 | 0.203 FAIL | 0.162 FAIL | 0.05 |
| side side_eye_y_below_top_over_h | 0.187 | 0.149 PASS | 0.319 FAIL | 0.1 |

Region IoU front/side/back 80.3/80.5/81.7 -> 80.4/80.5/81.7. RESEMBLANCE 39 -> 43/74. exprscore 89/94 before and after
(clean HEAD already gives 89/94, not 94/94).

- eyes.js: opening narrowed (corners -8.6 / 9.2), bigger iris, smaller dark flick plus a mid-tone lash tail (#A87868)
  to the old outer corner. The tail matters: without it the forehead skin between the fringe tips joins the face
  component and front IoU fell to 75.8. Near eye in profile blends from the wrapped face surface to its own plane
  (narrow wedge, set 3 units back); sclera greyed there, so no white wedge at yaw 60-90.
- eye_w was not mis-measured: pixel check showed the extra width was our own white sclera and dark flick, not hair.
- mouth.js: rest lens taller (ry 4) with a faint dark core, lip shade lower. Still short of mouth_h.
- effects.js: blush moved down (y 32), larger, visible at rest (factor 0.3 + 3 x fx.blush).
- Open: in the side view the eye is now mostly hidden behind the forelock; eye_x and mouth_h still fail.

## Fringe: side-swept, cast shadow, profile eye (2026-12-13)
- FRINGE table redrawn: gap moved to x 6..20 (where the reference forehead shows in the face-region overlay), locks left of it sweep left, right of it sweep right, uneven tips, thin long lock toward the nose; outer locks swing out to the temples so the profile eye shows below the fringe.
- New item `face.castShadow` (palette `hairCastShadow` #B09484): fringe locks shifted (+1.5, +4) plus a band under the roots, clipped to the face opening.
- Numbers (before -> after, 2 rounds): col_forehead 237,204,184 -> 178,150,134 (ref 185,160,146) PASS; region IoU front 80.4 -> 79.4, side 80.5 -> 83.9, back 81.7; RESEMBLANCE 43 -> 42/74; headscore silhouette front 92.9, side 94.9 -> 94.7, back 93.8.
- Open: front IoU and RESEMBLANCE slipped (eye_w/eye_h/brow_visible now fail: fringe tips near the eyes merge into the measured eye box; brow too visible in the gap). Next: shorten the tips at x -29..-13 and 25..34 to y <= -10.
- Round 3: right-hand locks lengthened over the right eye (tips y -9..-3), the cast shadow stops at y -22 beside the centre (|x| > 7), so it does not reach the lids. Result: region IoU front 81.2, side 84.6, back 81.7; RESEMBLANCE 43/74; col_forehead PASS (178,150,134); brow_visible PASS 0.231; headscore front 92.9, side 94.7, back 93.8.
- Still failing: eye_w/eye_h (0.344/0.312). The thin lock toward the nose, tip at (4, 12), runs into the inner eye corner and widens the measured eye box. Moving it to x 1..2 makes the eye items pass, but col_forehead then fails (214,184,166), because that lock's pixels are what darken the sample box. A shadow wedge there did not change the sample.

## Hair texture: clumps instead of a glued-on mass (2026-12-13)
- `parts/head.js`: procedural clump ribbons on the CROWN and CURTAIN section stacks (`clumps()`: 18 crown / 14 curtain section angles, shadow ribbons along clump sides, warm streaks down every 3rd crown / 14th curtain clump), placed at fixed section angles so they turn with yaw and follow the curtain physics offsets; one path per kind (6 items, clipped to their mass). Side locks get a shadow down the inner side.
- Shine band broken into tapered pieces at the clumps (each a little higher/lower, thicker/thinner), still on the crown ring, so it follows the head curve; 2 stable ids `hair.shinea/b`.
- Tonal rim `hairRim` drawn under the curtain and the crown top (only the outer half shows), dark `hairLine` only on the lower crown edge. Palette: hairLine #2E2624, hairRim #8A7A72, hairShadow #1E1A19, hairHighlight #86736A (warm); base hair unchanged (test pins it).
- Hem fanned: CURTAIN widens to 70 at y 200, 7 pointed tips of uneven length, shallower at the corners.
- Numbers (before -> after): hair items of the 17 failing: 0 -> 11 pass (front warm; side p10, p90, grad 1.65->4.63, streaks, edge; back p10, grad 0.84->3.5, edge; hem_spread 0.308->0.056; maxw/eyew). Still failing: front p90/grad/edge, back streaks 0.24 (ref 0.17), hem_w85 0.9, hem_w95 0.933. front hair_streaks slipped 0.6 -> 0.48 (bound 0.49).
- RESEMBLANCE 43 -> 53/74; region IoU front 81.2, side 84.6, back 81.7 -> 82.2; headscore silhouettes 92.9/94.7/93.8, hair 76.7->76.8/89.8/89.3; motiontest collisions 8 -> 8.
- Learned: a light streak on the side locks costs 0.1 front silhouette (headscore); removing the dark line on the lower crown edge costs 0.1 side region IoU.
- Open: shine pieces near the top silhouette look toothy at pitch +22.

## Hair: shine band, parting patch, back hem (2026-12-13)
- Shine: one continuous band per visible run of the crown ring, parted only every 16..27 samples (seeded), height and thickness drift smoothly, each piece tapers to zero; no per-sample jitter (was toothy at pitch +22). A third wide faint halo layer `hair.shinec` (op 0.13) gives a soft vertical falloff (bandSharp 0.8 -> 0.6 vs ref 0.4..0.5).
- Parting patch: `face.castShadow` root band now ends at y -46 (was -24), so the fringe gap shows forehead skin with a thin shade under the roots instead of a flat brown patch.
- Back hem: 8 seeded clumps of uneven width, tips off-centre in their clump, uneven length plus two longer locks, fanned outward; tips still interpolate between the two edge chain outline points.
- Numbers: RESEMBLANCE 53 -> 53/74; region IoU front 81.2 -> 81.0, side 84.6 -> 84.6, back 82.2 -> 82.0; headscore silhouettes 92.9/94.7/93.8 and hair 76.8/89.8/89.3 unchanged; npm test 24/24.
- Learned: lowering shine opacity fails hair_band and hair_p90 (the reference band is brighter than it looks); a continuous band fails bandSharp unless a soft halo is added.

## Shoulders and arms: adult proportions (2026-12-13)
- Tool check: bodyscore front pair aligned (figure top/bottom 21/459 ref vs 22/459 ours); ref hanging-hand fingertips y 243 vs ours 288, so our arms hung ~45 px too low.
- `systems/body.js` REST foreArm 97 -> 94 (upperArm 104 kept); `systems/clothing.js` arm profile x1.15, sleeve radius 12/12.8 -> 13/14, sleeve hem at 55% of the upper arm (was 46%).
- Numbers (before -> after): skin IoU 39.2/33.0/29.7 -> 40.8/44.1/27.3 (mean 34.0 -> 37.4, gate 38 not met); silhouette 74.1/75.7/69.6 -> 74.0/75.7/70.2; vest 47.5/34.2/35.3 -> 47.8/35.8/35.7; overall 44.6 -> 45.2 (gate 46 not met); facereview 53/74, region IoU 81.0/84.6/82.0 -> 81.0/84.6/82.1 (sleeve enters the back crop); motiontest collisions 8 -> 8; npm test 25/25.
- Learned: shorter arms (96/85) reach skin mean 38.2 / overall 45.5 but collisions rise 8 -> 18 (think: elbow into torso; talk, thumbsUp, shrug: thumb into skirt), because gesture targets in systems/gestures.js were set for the long arm. Next step: re-target those gestures, then shorten to 96/85. Larger hands (HS 1.25-1.45) lower skin IoU (37.9-36.1).

## Clothes fit: loose sweater vest (2026-12-13)
- `systems/clothing.js` `vestTable()`: vest rows come from the shaped TORSO; from the bust row (-418) down every radius is the running max (hangs from the widest point, technique 6), +8% flare to the hem, hem extended 8 below the last torso row, front depth x1.12 (knit stands off the bust), back x0.9. Rib band, rib lines, knit hatch and 4 new drape folds are derived from that table (no hard-coded body rows). Vest outline now uses the front depth (old code dropped it). TORSO/SKIRT volumes unchanged.
- Numbers (before -> after): vest IoU 47.8/35.8/35.7 -> 49.3/45.2/40.8 (mean 39.8 -> 45.1, gate 45 met); skirt 39.2/32.7/42.7 -> 39.5/32.6/43.7; silhouette 74.0/75.7/70.2 -> 74.5/78.0/71.3; overall 45.2 -> 45.9 (gate 47 not met: vest is 1 of 6 classes per view); facereview 53/74 -> 54/74 (back hair-hem width now read against the vest); motiontest collisions 8 -> 8; npm test 25/25.
- Learned: shorter skirt (hem -211) or wider skirt rows lowered side/back skirt IoU and front silhouette, so the skirt table was kept; the longer vest hem already makes less skirt show. Collisions use the TORSO volume, so they cannot see the loose vest.

## Legs, socks, shoes (2026-12-13)
- `systems/clothing.js` `drawLeg`: sock top moved up to 6% of the shin below the knee (was 10%); loafer bigger (x2.4 wide, x1.6 long, x2.2 tall, was 1.7/1.3/1.7); feet turned out unevenly like the reference stance (left 70, right 35 deg, was 24 both). Fitted by a bodyscore sweep (2 rounds).
- Numbers (before -> after): socks 40.7/52.2/34.5 -> 46.9/53.1/40.1 (mean 42.5 -> 46.7, gate 46 met); shoes 29.2/47.9/19.5 -> 34.7/56.4/26.7 (mean 32.2 -> 39.3, gate 40 NOT met); silhouette 74.6 -> 74.8; vest 45.1 -> 45.4; skirt 38.6 -> 38.6; overall 45.9 -> 47.8. facereview 54/74; collisions 8 (think 4, shrug 4); npm test 25/25. Foot slide unchanged (skeleton not touched).
- Learned: shoes class = any dark pixel in the bottom 6.5% of the figure, so shoe size/turn-out moves it, colour does not (palette brown shoes dropped shoes to 21). Thigh/shin ratio, fuller thigh/calf and sock width did not help. Back view stays low: the reference back figure is mid-step. The bigger loafers read chunky by eye; a slimmer toe with the same footprint is the next step.

## Motion: arm-length-aware gestures, collisions, upright walk (2026-12-13)
- `systems/body.js`: pose `arm.*.x/y/z` targets are authored for a 198-long arm (`ARM0`); the skeleton scales them by
  `(upperArm + foreArm) / ARM0`, so every gesture/action/default keeps its bend at any arm length. Contact gestures
  (handOnHip, faceTouch, think) pass `contact: true` to `arm()` and stay on their body landmark.
- Arms 104/94 -> 102/82 (sweep 90-104 / 75-94: skin mean moves only 38.2-38.7; widening the rest-pose x is the bigger lever, not mine).
- Collisions (motiontest): think 4 -> 0 (z 48 -> 62, elbowOut 0.35), shrug 4 -> 0 (roll without anticipation, x 54, z 56),
  talk 0 -> 0 (z anticipation off; it was 2 with short arms). Total 8 -> 0.
- Walk: pelvis height from leg geometry (stance leg ~6 deg short of straight) + 1.5 dip after heel strike, instead of a
  1.5-8.5 crouch. Stance knee mean 24 -> 16 deg (12 = standing), swing 41 -> 36. Foot slide 2.5 cm/stance (unchanged), hip bob 1.9 -> 0.4 cm.
- Scores: skin 40.8/44.1/27.3 (37.4) -> 40.9/44.8/30.1 (38.6); overall 47.8 -> 47.9; face 54/74 unchanged; npm test 25/25.
  Gate misses: skin mean >= 39 and overall >= 48 not reached.

## Vest side drape + slim loafers (2026-12-13)
- Vest side view was a box (running-max depth held the bust depth down to a square hem). Width (front view) keeps the
  running max; depth now eases from the bust back toward the body: front `lerp(bust*1.12, bf+12, 0.5t)`, back
  `lerp(max*0.9, b+6, sqrt t)` (curves in at the waist). Rib band starts flush (top row interpolated at RIB_TOP) and its
  depth tucks in 0.88 -> 0.78, so it hugs the hips and the hem corners read round. HEM_DROP 8 -> 10.
- Loafers: foot scale width 2.4 -> 1.7, height 2.2 -> 1.8, length 1.6 -> 1.75 (slim, low); right turn-out 35 -> 45 deg.
  Shoe colours stay near-black: palette brown drops the shoes score to 24.
- Scores: vest 49.5/45.4/41.4 (45.4) -> 48.8/44.8/42.7 (45.4); shoes 34.3/56.5/26.4 (39.1) -> 35.7/60.2/23.8 (39.9);
  overall 47.9 -> 47.8; face 54/74 unchanged; npm test 25/25. Gate misses: overall >= 48, shoes mean >= 40 (best seen 40.1 with a boxier rib).
  Front-view loafers still read flat; a taller toe box hurt the front score.

## Face showing as a pointed "ear" behind the head near profile (walk t=1.3)
- Seen: walk grid, t=1.3, front and 3/4 rows: a skin-coloured wedge pointing back over the hair, like an elf ear.
- Item: not hair; `face`/`face.lit` showing through the face-opening clip (parts/head.js, step 5).
- Cause: a hidden opening point took the silhouette on the side of the axis it projected to. Past yaw ~90 the far cheek point (deg 95) crosses the axis, so it snapped to the back silhouette (clip min x -16 -> -39 between yaw 90 and 95).
- Fix: hidden points take the silhouette their edge crossed from the face centre, `sign(deg + yaw)`. Identical clip for |yaw| <= 90; smooth (max 1 px per degree) for -100..100.
- Test: tests/character.test.mjs "face opening clip never jumps...". Face review 54/74, IoU 81.0/84.6/82.6 and headscore unchanged; collisions 0; all 15 motiontest grids checked.

## 2026-12-14 Face resemblance pass (facereview 54 -> 60/74)
- parts/head.js: nose ridge 6.1 -> 4.5 (y 17.3), 5 -> 4 (y 14). Fixed 6 side items: nose protrusion, face-front x, subnasal depth, lip back, chin back, bridge back.
- systems/mouth.js: rest lens taller (8 -> 10.4) and raised 1.2: mouth_h 0.071 -> 0.100 (ref 0.132).
- systems/eyes.js: opening x0.85 wide, lids x0.8 tall. eye_w 0.344 -> 0.338 only: the eye box also catches fringe strands over the face, so lid size barely moves it.
- Region IoU 81.0/84.6/82.6 -> 80.3/85.2/82.6; headscore 92.9/94.7/93.8 unchanged; bodyscore 47.8; npm test passes.
- Suspect targets: side_subnasal_depth/lip_back/chin_back/nose_protrusion ref = 0 and nose_tip_y = lip_y = 0.323 on the reference (detector finds no nose bump on the ref); side_nose_tip_y and side_lip_y now fail because of that.

- 2026-12-14 review: nose ridge change reverted. facereview reports nose protrusion 0 on the reference side, but the reference picture clearly shows a nose bump: the profile detector misses it, so those 6 side passes were not real. Fix the detector before tuning side nose/lip/chin.

## facereview reference side profile (2026-12-14)
- Cause: the skin mask stops inside the thin dark outline of the 60 px wide reference, so the profile x was the flat cheek, not the nose/lip/chin edge (ref nose protrusion 0, nose tip y == lip y 0.323).
- Fix (tools/facereview.mjs metricsSide): per row step left from the first skin px to the first non-background px (lum < 225, max 6 units); profile() and nose protrusion use that edge. Same code on ours. Debug: `python tools/profdebug.py out.png`.
- Ref side after: nose protrusion 0.045, nose tip y 0.323, lip y 0.535, subnasal 0.058, lip back 0.058, chin back 0.09. Resemblance 55 -> 60 of 74. No character file changed.

## Face round: eye box strands, profile nose height (2026-12-14)
- Tool fix (tools/facereview.mjs, same code for ref and ours): eye boxes dropped fringe strands. Thin dark px (run < 0.05 face width) hanging from the fringe above the eye line, or reaching the window bottom, are hair, not eye. Proof: output/dev/facereview/eye_overlay_front.png (green = eye boxes) and debug.png (new, written each run). Ref values unchanged; ours eye_w 0.338 -> 0.259, eye_h 0.303 -> 0.235 (our right box had included a strand).
- Known limit: ref left eye box still holds a fringe patch and the ref right box misses the blurred sclera; they roughly cancel. Side eye box still holds our fringe tips (wide at the window top), so side_eye_* stay unfixed.
- Character fix (parts/head.js HEAD ridge column moved 6.5 units down): side_nose_tip_y 0.223 -> 0.325 (ref 0.323), side_lip_y 0.427 -> 0.535 (ref 0.535).
- facereview 60 -> 64/74, region IoU 80.3/84.6/82.6 unchanged; headscore 92.9/95.0/93.8; bodyscore 47.8; npm test ok.

## Face round: side eye box, profile eye squeeze (2026-12-14, facereview 64 -> 67/74)
- Tool: the side eye box still took fringe tips (too wide to count as thin strands). profile() now drops dark components that end above the eye line (an eye reaches it); same code for ref and ours. Proof: output/dev/facereview/eye_overlay_side.png (both boxes sit on the eye). side_eye_x 0.223 -> 0.309 (ref 0.348), side_eye_y -0.019 -> 0.051 (ref 0.048).
- Character: profile eye squeezed 40% toward the outer corner (systems/eyes.js map, profile weight w only): w/h 0.92 -> 0.80 (ref 0.5, tol 0.35). Front view unchanged.
- faceH: output/dev/facereview/faceH_overlay_front.png shows hairline/chin rows sit right on the ref. A rounder chin (HEAD rows 44-48 wider) passed faceH (1.324) but squared the chin and flipped nose_w/nose_h and front skin IoU 76.9 -> 67.1, so it was reverted. Needs a real lower-face lengthening (chin 52.6 is hard-coded in head.js outline/neck), not done.
- Gates: region IoU 80.3/84.6/82.6 (same), headscore 92.9/95.0/93.8 (same), bodyscore 47.8, npm test 26/26.

## Outfit options (2026-12-14)
- spec.outfit object (an array there stays a text description): top vest|shirt|cardigan, bottom skirt|pants, skirtPattern plain|plaid (palette skirtStripe), tie true|false, socks knee|ankle. Missing = school uniform.
- systems/clothing.js reuses the vest rows (shirt = tucked at RIB_TOP, cardigan = vest knit + open front strip + 3 buttons), skirt table rows 0-2 as the trouser seat, leg/arm tubes for trousers and long knit sleeves (follow IK in walk/sit). Trousers/plaid use the skirt colours.
- Proof: output/dev/outfits.png (node output/dev/_outfits.mjs). Zara SVG byte-identical (hash test), bodyscore 47.8, facereview 67/74, npm test 28/28.

## Hands redrawn with the construction method (2026-12-14)
- systems/hands.js: soft-box palm + thumb-pad ellipsoid, fingers as tapered per-phalanx capsules (radii 1/0.88/0.76/0.64). Pieces are drawn as unions ("clusters": hand, folded fingers, opposed thumb), each with one outline (doubled stroke under one fill), one cel shadow (lit copy shifted up-left, clipped to the union) and only inner lines clipped to it: finger separations, knuckle arc, thumb-palm fold. Folded fingers use one capsule per phalanx (a doubled-back capsule crossed itself into "teeth"). Thumbs-up keeps the metacarpal along the palm.
- Proof: output/dev/hands.png (node output/dev/handsproof.mjs; 14 poses x palm/back/side/3-4 + full body). Collisions 0, bodyscore 47.8, facereview 67/74. The zara hash test in tests/engine.test.mjs needs its 2 hashes updated (e0fee041..., 1db4b074...) since the hands render differently.
## Sit pose + loafers (2026-12-14)
- Sit (systems/gestures.js): real seated pose on an implied chair: pelvis drops to knee height (crouch = seat, ~180; pose limit 150 -> 200), new `body.back` (systems/body.js, engine/pose.js) moves the pelvis back over the seat while the feet stay planted, thighs level, shins vertical, knees together, forward lean on the way down, upright with -3 lean at rest, hands on the thighs (relaxed). Note: positive body.leanFwd tips the torso backward. Skirt rows below the hips fold onto the lap when seated (systems/clothing.js).
- Actions: `hold` may be a number of seconds (engine/scene.js). Preview sit = sit 2.2 s, hold, then stand eased in over the held pose (no pop). Before, the sit faded back to standing and looked like an air squat.
- Loafers (systems/clothing.js): 3D stations with rounded cross-sections (domed toe box from the front), heel block, sole + lighter welt line, saddle strap, throat line, toe highlight; vamp details hidden from the back; outturn 15/12 deg (was 70/45); dark brown #3E2519.
- Proof: output/dev/sitshoes.png (node output/dev/sitshoes.mjs), output/dev/mt/sit.png, walk.png. Collisions 0 in every action, facereview 67/74, npm test 29/29 (zara hash fixtures updated).
- GATE MISSED: bodyscore 47.8 -> 46.3, shoes 39.9 -> 33.3. The reference stance has wide turned-out, chunky near-black shoes; the old blob scored on that. Tried size x1.3-2.0, outturn up to 60/30, darker colours: best natural-ish 35.6 / 47.1, still under 38 / 47.5. Lighter brown cost ~4 more points (the scorer labels dark bottom pixels as shoes).

## Loafers as a section model (2026-12-14)
- User: shoes looked spoiled (blobby front, slab-like); the old shoe was a convex hull of stations, so every view became a blob.
- Fix: parts/shoe.js. Measured side profile (flat sole, 6 deg toe spring, heel L/12, vamp rising to the instep, collar dipping at the ankle) and footprint (almond toe, widest 0.38 L at the ball, narrower heel) as 14 rows; each row a flat-bottomed section, projected through the foot (turn-out, pitch). Outline = marching squares on the union of the slice hulls, traced once and stroked once. Sole band = sole slices minus nearer upper slices (heel block hides behind the toe from the front); welt, saddle strap and toe highlight are single lines kept only where no nearer slice covers them; dark collar opening with a clipped sock stub. Length 80 (~1.1 heads), colour #4A2E1F / sole #2A1A12 (palette shoe / shoeSole override).
- Numbers: bodyscore 46.3 -> 46.1 (shoes 27.4/54.6/18.0 -> 26.1/55.5/14.2; back reference is mid-step); facereview 67/74; collisions 0; npm test 30/31 (zara outfit hash only: yaw 0 3aeaa4465ffe71076855cc9d36ff8938d3895d37, yaw 90 f6bf0830ab2745afb00a47223514227eb7c1a77c).
- Proof: output/dev/shoes.png (node output/dev/shoesproof.mjs), output/dev/mt/walk.png, sit.png.
## Hands as one silhouette (2026-12-14)
User: gestures looked like broken pieces (capsule per phalanx, seams, "teeth" rows in fists). systems/hands.js now
builds a 2D distance field of the projected palm hull, thumb pad and tapered finger capsules, smooth-min union
(k = 0.3 x finger width), traces it once with marching squares (0.8 unit cells), 3 Laplacian passes, Catmull-Rom,
and draws ONE outline + one cel shadow clipped to it. Thin slits between touching fingers fill in; round holes
(pinch ring) stay. Inner lines only: finger gaps, short curved knuckle folds in a fist, thumb edge/fold, 1 palm
crease. Gates: collisions 0, bodyscore 46.3, facereview 67/74. Cost ~7 ms per frame for both hands (was ~2).
## Nose path (2026-12-15)
The nose `Q` had three points, so every browser cut the path there and the tip was never drawn (all characters, `parts/head.js`).
Now `Q` control = nD, end = the right side: a small round tip. `validateDrawList` rejects any path command with a wrong number count,
so tests, sheets and render report it. Scores before = after: Zara facereview 67/74, bodyscore 46.1; Mira 46/74, 29.2; Sana 52/74, 29.8
(Mira and Sana are measured against Zara's reference, so only their before/after matters).
## Phase 1A: head data, hair physics, sheets (2026-12-15)
- Head tables moved from parts/head.js to characters/<id>/head.json. 315 render fingerprints, old code against new: 0 differences.
- Hair physics used the tables of whichever character was set up last (Zara's at the start), not the character's own.
  Fix: engine/scene.js bake() sets up the character before it reads the hair chains. The new test fails on the old code and passes now.
  Render change: only the moving hair (and face shapes clipped by it) when a character with different tables came before;
  12 of the 315 fingerprints (the shared scene). Mira alone: 138-173 changed pixels per 1280x720 frame, 4 frames.
- Sheets: shirt and sleeves stay in the expression crops; cameras follow each character's own height; colour key, details and
  clothing cells come from the drawn garments (tools/garments.mjs); the loafer colour was written as #6E3B2C while #4A2E1F is drawn;
  the palette sheet lists only drawn colours; a long name no longer runs into the id.
- Scores before = after: Zara facereview 67/74, bodyscore 46.1; Mira 46/74, 29.2; Sana 52/74, 29.8.
- palette `shoes` stays the colour measured on the picture (newref, bodyscore use it); the drawn shoe is `shoe` / `shoeSole`.

## Phase 1B: new Sana, men, old people, garments (2026-12-16)
No reference picture and so no score for these; judged by picture, draw checks and fingerprints (Zara and Mira: 0 of their drawn cases changed).
Before/after picture of Sana: output/dev/phase1b/sana-before-after.png (on disk only).
- Hoodie: hood hangs as a bag behind the neck, two edges cross at the throat, bare throat in the opening (before: the hood's dark inside covered the neck and read as a closed collar), strings, pocket, sleeves 5 units slimmer at the shoulder.
- Tied hair: outline is the traced union of slices along a centre line, so no spikes when it points at the camera; strands on the head run to the tie; skin nape between jaw, hairline and neck (before: a gap).
- Open ears: no hair edge and no face edge down the cheek in side view; the neck ends under the collar from behind.
- Sneakers: thick sole in its own colour, laces; trouser hem raised off the sole.
- Eyes and mouth have per-character size. Rest mouth is a lip line, the large mouth rounds to an O; eyes drawn tall open 35% of the extra for surprise (before: a staring white ring).
- Bad geometry found by the sheet check at narrow mouth shapes and the lowest face line; both fixed (eyes.js guards the chin tip).
- Open: sad and worried are close at 32-48 px; smug reads by brow and mouth corner only. Phase 2.

## Six characters: new bodies (2026-12-16)
No reference picture; judged by picture and by `tests/figures.test.mjs`. Old characters: Zara and Mira 0 of 202 drawn cases changed.
- Bodies as smooth tables per woman, man, child: sloped shoulders, tapered limbs with calf and forearm, neck that widens into the shoulders (before: capsule neck, tube limbs, no child body).
- Profile: eye turns a little to the camera, lips run back along the cheek, nose has a bridge and a wing (before: an empty profile).
- Neck: base lay over the cloth in side view as a patch of skin; now under the cloth. The frock's sash goes round the whole visible side.
- Smug mouth was a hook: the stronger closed-mouth curve is now only for even smiles and frowns. Mouth goes when the face has turned past ~97 degrees (before: it floated beside the face).
- Trouser seat showed behind a long kurta in side view: the hips sit 6 units further forward under a kurta.
- Stoop: positive `leanFwd` bends back, so the old back leaned the wrong way. Fixed for figures; Nani and Nana keep the old one.
- Expressions counted only if they differ from every other counted one at 64 px on all six: neutral, happy, laughing, sad, angry, surprised, fearful, sleepy, smug. Not counted: crying, furious, confused, curious, embarrassed, shy, worried, determined, disgusted, suspicious, excited.
- Hands: the little finger was lost in the palm in open poses (4 tips counted, now 5): longer, and straight fingers spread more.
- Open: no beard on the cheek seen from behind. Thumbs up reads as a fist on Daniyal, Minal and Zayan, so no sheet or video uses it.

## Human movement and looks of the six (2026-12-16)
Judged by picture, `tests/human.test.mjs` and `tools/motion.mjs` (before -> after in the patang story). Old six characters: 43 poses each, 0 changed.
- Gestures jumped up and froze, a hand hung at the belly: every gesture has a preparation, strokes on the beats, a drifting hold and a way back; shoulder and chest follow.
- A hand stopped in one frame: its round path ended at the overshoot point, and a long way took as little time as a short one. The path has its own smooth clock; time grows with the way.
- Blinks came 40-57 a minute when each look added one: a look blinks only when no other blink is near (now 23-29).
- Elbow of a bent sleeve was a knot of lines: outline points inside the limb are dropped.
- Feet skated or never moved: steps are planned on the ground, the standing foot stays, the pelvis follows the legs.
- The camera cut, so people seemed to jump: one camera glides, heads of all in the frame stay in it. Kite, tail, leaves, plant and clouds move.
- Faces are shaped by age; lips at rest and pressed (M B P) differ; sad, fearful and smug are stronger; beard grows from the jaw; quiff, spiky hair and the bun redrawn.
- Open hand: thinner fingers that fan out, five tips on all six. Waist, knees, calves and folds; dupatta as a loop with two flowing ends; bent back visible from the front.
- Open: a fist is still a plain round shape; from far the relaxed hand reads as a mitten.
