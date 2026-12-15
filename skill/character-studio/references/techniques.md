# Techniques (production + animation), and where they apply

## Production (do more with less)
1. Mirror-instance symmetric parts: one eye, brow, lip half, lock pair, mirrored.
2. Control rigs, not redraws: a few parameters (open, smile, squint, gaze, spread, curl) blend between key shapes; visemes, expressions and hand poses are parameter sets; corrective shapes for extremes.
3. Shade from geometry: surface normals from the section model, one fixed light direction, cel threshold on dot(normal, light). Shade stays right at every yaw without hand-placed shapes per view. (A shared engine/toon.js is planned for hair and clothes.)
4. Section model for volumes: a stack of measured cross-sections (half-width, front z, back z per height) for head, hair, torso, skirt; outlines at any yaw are the rotated sections' extremes, so views agree by construction.
5. Hair as clumps: guide curves, ribbon strips with a tonal ramp (base, shade, brown-tinted shine), clumped procedurally and driven by the lock chains. Texture comes from the clump pattern, not from many black lines.
6. Cloth: parametric pleats and fold lines from tension points (bust, hip, elbow, knee); loose garments hang from the widest point (vest from the bust), they do not wrap the waist.
7. Line art: thin tonal lines (a darker tone of the fill, e.g. vestLine), not one black outline everywhere; heavier only on the outer silhouette.
8. Automatic fitting: evolution strategy over parameters against the score (tools/fit.py) before hand-tuning.
9. Batch QA: yaw x pitch x pose grids, reference-beside-ours pictures, diff images, numeric scores, a reviewer agent.

## Animation (measured, see output/dev/motion/motionscore.mjs)
- Quintic ease (zero velocity and acceleration at holds); anticipation before big moves; overshoot and settle.
- Overlap along the chain: hips, chest, shoulder, elbow, wrist, fingers a few frames apart.
- Walk: footprint-planned, planted foot does not slide (target < 3 cm per stance), heel-toe roll, hip bob lowest after contact, shoulders counter-rotate the hips.
- Jump: squash on take-off and landing, ballistic flight.
- Turn: eyes, then head, then shoulders, then hips.
- Idle: contrapposto weight shift, breathing, eased saccades, blinks 2-6 s apart.
- Secondary motion: hair and skirt from verlet chains with collision against shoulders, chest, back; tips lag 1-2 frames and settle within ~0.5 s; watch overshoot (jump hit 57%, too high).

## Hands: construction method (user reference, 2026-12-14; technique only, art not copied)
1. Big shapes: palm = a soft "potato sack" box, thumb pad = an oval on the palm, wrist = short cylinder. In a fist the palm reads shorter (fingers curl in).
2. Knuckle arcs: 3-4 parallel curves across the hand (base knuckles, middle, tip joints). They bend with the view, like rings around a cylinder; middle finger highest.
3. Joints sit ON those arcs (small circles); the thumb has its own 2 joints off the palm, never on the arcs.
4. Fingers = chains of cylinders between joints, each one shorter and thinner than the last (taper to the tip); bent fingers show the joint circle as a bump.
5. Lineart over the construction: draw the outer contour plus a few inner lines only (knuckle creases, the thumb-palm fold, finger separations); skin with 1 cel shadow on the side away from light.
In the engine: build each finger from joint points on the arcs (hand-local), draw tapered capsules per segment, union into one outline, then add the 2-4 inner crease lines.

## One-piece silhouettes (user feedback 2026-12-14: hands looked "broken pieces joined", shoes "spoiled")
Never draw a hand, foot or shoe as separate capsules/ellipses stacked together: the seams read as broken toys.
- Build ONE closed outline: sample the part's skeleton (bones + radii), take the union as a smooth field (sum of capsule distance fields, metaball / smooth-min with k ~ 0.3 x finger width), trace the 0-contour once, then smooth it (Catmull-Rom). Fingers join the palm with soft webbing, knuckles are slight bumps on the outline, not circles.
- Only inner lines that a draughtsman would draw: 1-2 knuckle creases, thumb fold, finger gaps where fingers overlap. Overlapping fingers get one dark gap line, not full outlines.
- Shoes = a section model like the head: a measured side profile (toe spring, vamp, heel, sole) and a top-view footprint, extruded as cross-sections and rotated with the foot; outline drawn once; sole as one lighter band; strap as one inner line.
- Check at the size it is SEEN (full body at 720p) as well as 4x close-up.
