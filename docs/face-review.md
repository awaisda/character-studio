# Face review (reviewer: measured, not eyeballed)

Tool: `node tools/facereview.mjs && python tools/facereview.py` -> `output/dev/facereview/` (`sheet.png`: reference front / ours yaw 0 / overlay, reference side / ours yaw 90 / overlay, back row (reference tall crop | ours yaw 180 | hair overlay), hair close-up row (ref vs ours, 4x, green boxes mark the patches), ours yaw 35 between both references; `extremes.png`: ours at yaw 0/35/-35/60/90, pitch -15/+22, roll +-10, yaw30+pitch10; `result.json`). Both images are cropped 60 x 66 ref px around the eye-line origin at the same scale (1 ref px = 2.43 head units) and run through the same classifiers; every length is a ratio to face width (widest skin row), so scale cancels. Skin = light peach pixels (flood fill from below the eye line, largest component); face region = that component, filled per row, hairline to chin. The reference is only about 20 px wide on the face, so values are +-0.02 noisy; the tolerances reflect that.

Baseline run on the pre-rebuild state (2026-12-12): `headscore`: front silhouette 92.9 / hair 76.9, side 94.8 / 88.8, back 93.8 / 89.3. Face-region IoU: front 80.9, side 49.6, mean 65.3 (saved in `tools/facereview_baseline.json`).

## What "110%" means (checkable)
1. Every checklist item PASS (`RESEMBLANCE: n/n`).
2. EVERY view's region IoU (front, side, back; not the mean) >= 80. Front/side = face region, back = head+hair silhouette. Printed as the "110% gate" line by `tools/facereview.py`.
3. `headscore` silhouette and hair values do not drop below the baseline above.
4. No visual defect in `sheet.png` and `extremes.png` (manual look): no stray shapes or grey slivers outside the head, no spikes at the jaw or ear, no hair ragged at yaw 60, no flipped or detached features at pitch/roll extremes, no feature outside the skin. "Better than the reference" is judged on that picture check (cleaner linework, no JPEG blur, consistent shading), not by a number.

## Checklist (current state, 3 views, run 2026-12-13)
| group | item | reference | ours | tol | result |
|---|---|---|---|---|---|
| front | faceH_over_W | 1.44 | 1.306 | 0.12 | FAIL |
| front | jaw_w_33 | 0.975 | 0.941 | 0.07 | PASS |
| front | jaw_w_66 | 0.899 | 0.835 | 0.08 | PASS |
| front | jaw_w_90 | 0.61 | 0.612 | 0.1 | PASS |
| front | eye_w | 0.264 | 0.362 | 0.06 | FAIL |
| front | eye_h | 0.226 | 0.218 | 0.05 | PASS |
| front | iris_d | 0.134 | 0.102 | 0.04 | PASS |
| front | iris_over_eye_h | 0.591 | 0.471 | 0.2 | PASS |
| front | eye_spacing | 0.528 | 0.603 | 0.08 | PASS |
| front | eye_y_over_chin | 0.726 | 0.612 | 0.1 | FAIL |
| front | eye_y_below_hairline | 0.714 | 0.694 | 0.12 | PASS |
| front | brow_visible | 0.119 | 0.317 | 0.3 | PASS |
| front | hair_over_forehead | 0.853 | 0.966 | 0.15 | PASS |
| front | nose_w | 0.138 | 0.041 | 0.05 | FAIL |
| front | nose_h | 0.182 | 0.118 | 0.06 | FAIL |
| front | mouth_w | 0.094 | 0.047 | 0.06 | PASS |
| front | mouth_h | 0.132 | 0.053 | 0.04 | FAIL |
| front | mouth_y_over_chin | 0.214 | 0.159 | 0.06 | PASS |
| front | line_lum | 57 | 59 | 45 | PASS |
| front | col_cheek | 247,217,192 | 249,207,186 | 20 | PASS |
| front | col_forehead | 185,160,146 | 237,204,184 | 20 | FAIL |
| front | col_jaw | 241,203,180 | 241,203,183 | 20 | PASS |
| front | col_blush | 253,215,194 | 251,216,194 | 20 | PASS |
| front | col_nosebridge | 246,217,195 | 251,216,194 | 20 | PASS |
| front | blush_delta_RminusB | 7.7 | 0 | 5 | FAIL |
| side | side_visible_w_over_h | 0.426 | 0.524 | 0.12 | PASS |
| side | side_nose_protrusion | 0 | 0.075 | 0.05 | FAIL |
| side | side_eye_y_below_top_over_h | 0.187 | 0.143 | 0.1 | PASS |
| side | side_face_front_x_units | -46.6 | -44.6 | 5 | PASS |
| side | side_nose_tip_y | 0.323 | 0.252 | 0.05 | FAIL |
| side | side_subnasal_depth | 0 | 0.082 | 0.04 | FAIL |
| side | side_lip_y | 0.323 | 0.483 | 0.05 | FAIL |
| side | side_lip_back | 0 | 0.082 | 0.04 | FAIL |
| side | side_chin_back | 0 | 0.088 | 0.05 | FAIL |
| side | side_chin_bottom_y | 0.773 | 0.876 | 0.06 | FAIL |
| side | side_bridge_back | 0.013 | 0.082 | 0.05 | FAIL |
| side | side_forehead_slope | -0.045 | -0.095 | 0.06 | PASS |
| side | side_eye_x_from_nose | 0.258 | 0.211 | 0.05 | PASS |
| side | side_eye_y | 0.048 | 0.024 | 0.05 | PASS |
| side | side_eye_w_over_h | 0.5 | 0.77 | 0.35 | PASS |
| side | side_depth_eye | 0.323 | 0.068 | 0.06 | FAIL |
| side | side_depth_lip | 0.419 | 0.435 | 0.06 | PASS |
| front | hair_p10 | 42 | 50 | 10 | PASS |
| front | hair_p50 | 59 | 59 | 10 | PASS |
| front | hair_p90 | 81 | 65 | 10 | FAIL |
| front | hair_grad | 6.96 | 3.1 | ratio | FAIL |
| front | hair_streaks | 0.61 | 0.49 | ratio | PASS |
| front | hair_warm | 10.8 | 4.9 | 6 | PASS |
| front | hair_edge | 26 | 2 | 8 | FAIL |
| front | hair_band | 23.4 | 21.1 | 8 | PASS |
| front | hair_bandSharp | 0.52 | 0.65 | 0.25 | PASS |
| side | hair_p10 | 42 | 59 | 10 | FAIL |
| side | hair_p50 | 59 | 59 | 10 | PASS |
| side | hair_p90 | 75 | 63 | 10 | FAIL |
| side | hair_grad | 5 | 1.58 | ratio | FAIL |
| side | hair_streaks | 0.58 | 0.02 | ratio | FAIL |
| side | hair_warm | 10.1 | 4.6 | 6 | PASS |
| side | hair_edge | 25 | 7 | 8 | FAIL |
| side | hair_band | 24.7 | 22.6 | 8 | PASS |
| side | hair_bandSharp | 0.43 | 0.58 | 0.25 | PASS |
| back | hair_p10 | 38 | 59 | 10 | FAIL |
| back | hair_p50 | 58 | 59 | 10 | PASS |
| back | hair_p90 | 62 | 59 | 10 | PASS |
| back | hair_grad | 3.32 | 0.84 | ratio | FAIL |
| back | hair_streaks | 0.17 | 0 | ratio | FAIL |
| back | hair_warm | 6.1 | 4.3 | 6 | PASS |
| back | hair_edge | 50 | 24 | 8 | FAIL |
| back | hair_band | 27.3 | 23.2 | 8 | PASS |
| back | hair_bandSharp | 0.42 | 0.56 | 0.25 | PASS |
| back | hem_len_over_w | 2.667 | 2.86 | 0.25 | PASS |
| back | hem_w85_over_max | 1 | 0.8 | 0.08 | FAIL |
| back | hem_w95_over_max | 0.815 | 0.68 | 0.08 | FAIL |
| back | hem_spread_over_len | 0.078 | 0.308 | 0.04 | FAIL |
| back | hair_maxw_over_eyew | 1.125 | 1 | 0.08 | FAIL |

RESEMBLANCE: 41/74 items pass. Region IoU: front 80.3, side 56.3, back (head+hair silhouette) 81.7. 110% gate: FAIL (side 56.3 < 80; items failing).

Hair texture (ref vs ours, at ref px size): gradient front 6.96 vs 3.10, side 5.00 vs 1.58, back 3.32 vs 0.84; streaks per 10 hair px front 0.61 vs 0.49, side 0.58 vs 0.02, back 0.17 vs 0; outline edge (ring minus interior lum) front 26 vs 2, side 25 vs 7, back 50 vs 24. Ours is a flat mass: gradient is 2 to 4 times too low.

Measurement limits (be aware before trusting a PASS): the outline-luminance item picks up neighbouring hair and passes although the pictures differ (ours has a distinct dark-brown outline, the reference is tonal and soft); nose/mouth values depend on a colour-deviation threshold on a blurry JPEG; the yaw 35 view has no reference, so it is judged by eye only.

## Prioritised differences (for the workers)
1. Eyes are the wrong kind: ours has a large white sclera, a hard white highlight pair and a spiky lash flick, width 0.374 of face width vs 0.264 in the reference; the reference eye is mostly a dark brown iris with a soft thin upper lash, no visible white, slightly drooping outer corner. Make the eye narrower (about -30%), iris filling the eye, no sclera.
2. Hair over the face: the reference bangs are a soft side-swept mass with a parting to the viewer's right of centre (about 0.1 face width) that exposes a narrow forehead wedge and the right brow; ours has a central V-gap, many hard vertical strand lines and a pale horizontal highlight band that looks like a stripe. Forehead hair coverage 0.97 vs 0.85. Remove the stripe, shift the parting, drop most hard strand lines.
3. Line work: ours uses a heavy dark outline on jaw and hair (yaw 0 and 90), the reference is soft and tonal (brown on skin, no black on the jaw). Use skinLine-toned thin strokes, no black.
4. Skin shading: ours is one flat peach; the reference has a darker jaw/neck shade (jaw 241,203,180), shade under the bangs on the forehead (185,160,146) and a visible soft blush (R-B +7.7 vs 0). Add a forehead shade under hair, a jaw shade, a stronger blush.
5. Mouth: reference mouth is a tiny pursed dot-like shape (0.094 wide, 0.132 high); ours is a wide thin line (0.159 x 0.065). Nose: reference has a small shaded nose with bridge (0.138 wide); ours is a thin curved stroke only 0.047 wide.
6. Jaw: width at 66% of eye-to-chin is 0.81 vs 0.90, so ours tapers too early and looks pointed; the reference cheek is fuller and the chin rounder. Face is also 8% shorter relative to width (1.33 vs 1.44) and the eye sits too low relative to the chin (0.64 vs 0.73).
7. Side view: the whole head sits about 4 units too far back, nose protrudes with a hard stepped profile (nose, lip, chin notches) where the reference profile is a smooth gentle slope; the side face region IoU is only 49.6; the jaw underside is a dark outline while the reference has none, and the ear region is hidden/unreadable.
8. Defects seen in the pictures: a grey sliver at the top of every crop (above the crown, all yaws); a skin spike/ear triangle at the jaw edge at yaw 35 and 60; hair ends ragged and a dark smudge at the brow at yaw 60 and 90; crown frizz at pitch +22; the neck shade patch is a hard-edged blob under the chin.

## Result line
RESEMBLANCE: 41/74 items pass

- Side-view anchor fix: facereview centred its camera on the un-rotated eye point, so at yaw 90 ours sat ~7 units too far back vs headscore; the camera now uses the yaw-rotated eye and both tools share tools/refanchor.mjs (K, REF); side face front now reads ref -46.6/-46.8, ours -53.1/-53.5.
