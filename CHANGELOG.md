# Changelog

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
