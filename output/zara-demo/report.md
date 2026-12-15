# Zara animation demo: report

| | |
|---|---|
| File | `output/zara-demo/zara-demo.mp4` (1.3 MB) |
| Length | 15.000 s, 360 frames (ffprobe) |
| Format | 1280x720, 24 fps, H.264 (CRF 18, yuv420p) + AAC 160 kbps |
| Audio | Real speech from 3.0 to 5.96 s (Microsoft edge-tts voice `ur-PK-UzmaNeural`); silent elsewhere (measured: −91 dB outside, −20 dB mean inside) |
| Source | `examples/zara-demo.timeline.json` (data only) → `engine/scene.js` → `tools/render.mjs` → `tools/raster.py` → ffmpeg |
| Rebuild | `python tools/render.py` |

## What happens

| Time | Scene | Content |
|---|---|---|
| 0–3 s | Idle | Full-body shot. Breathing, hip sway, seeded blinks, eye saccades, a glance to the side and back, hair sway in a light wind |
| 3–6 s | Greeting | Camera pushes to waist-up. She says "Hello! Mera naam Zara hai. Aap se mil kar khushi hui!" in Urdu with lip-sync, a happy face, nods and tilts, two blinks at phrase breaks and a talking hand |
| 6–9 s | Wave | Camera widens. Excited face, left-hand wave with five articulated fingers, slight lean |
| 9–12 s | Surprise | Half-blink anticipation, then a snap to wide eyes, raised brows and a round mouth. Both hands come up palms-out, shoulders rise, head pulls back, then settles to curious |
| 12–15 s | Turn and smile | Head and torso turn about 64° to her right; hair locks lag and settle. She comes back to camera with a smug-to-happy confident smile, puts a hand on her hip and holds |

## Checks run

| Check | Result |
|---|---|
| `npm test` (node --test, 21 tests: rig, layers, DrawList, eye clipping, clamps, composer priority, expressions, proportions, determinism, IK reach and limits, physics, blinks, visemes, scene seek, hair follow-through) | 21 / 21 pass |
| `python tests/test_lipsync.py` (phoneme and viseme rules, cue merge) | pass |
| DrawList validation on all 360 frames | 0 errors, 0 rig warnings |
| ffprobe | 360 video frames, 15.000 s video and audio |
| Lip-sync measure (mouth openness vs audio energy, `cues.json` meta) | best lag −20 ms (half a frame); correlation 0.43; mouth open in 89 % of voiced 10 ms frames; mouth at rest in 86 % of silent frames |
| Frame review | contact sheet every 12th frame plus close crops of the talk, surprise and head-turn frames (`output/dev/`) |

### Performance (i5-5200U, integrated graphics, no GPU work)

| Stage | Time |
|---|---|
| Physics bake (26 hair locks + jacket hem, 60 Hz over 15.5 s) | 0.40 s |
| Pose + DrawList + SVG per frame (Node) | median 5.3 ms, p95 10.8 ms, max 54 ms (first frame) |
| Node memory | 52 MB heap, 160 MB RSS |
| Rasterise 360 frames (Chrome via Playwright) | 96 s (0.27 s/frame), the slowest step |
| Encode | 14 s |
| Browser preview, render per frame | about 11 ms median (fast enough for real time) |

## Scores (out of 10)

These are my own scores from the frames and numbers above, not from a viewer test.

| # | Category | Score | Evidence | Problems | Fix |
|---|---|---|---|---|---|
| 1 | Character consistency | 8 | Every frame is drawn by the same rig; palette and proportions are tested (5.74 heads) | Back-view hair is a flat bob shape | More back-lock variation |
| 2 | Art quality | 6 | Clean cel shading, anime eyes, readable silhouette | Pure SVG vector art, with no image model available. Neck reads long and thin in close shots, and shoes are simple. A far-side ear spike shows through the hair at about 60° head turn | Shorter/thicker neck, ear occlusion fix, more shading passes |
| 3 | Facial expressions | 7 | 20 rig presets; happy/excited/surprised/smug clearly differ in the video | Subtle presets (worried vs sad) are close; no cheek squash on smiles | Cheek and lower-lid push, stronger brow shapes |
| 4 | Eyes and blinks | 7 | Seeded natural/half/double/long blinks, saccades, gaze leads the head by about 0.1 s, pupils clipped to the eye | Blink frames are short at 24 fps (1–2 closed frames); no lid follow on vertical gaze | Lid follow, ease the blink close |
| 5 | Lip-sync | 5 | Real audio; cues at about −20 ms offset; closures on m/b/p; rest in pauses | Visemes come from romanised text, not from the audio. Correlation is only 0.43, the Urdu pronunciation estimate is rough, and the voice says "Hello" with an Urdu accent | Audio-based phoneme recogniser (for example Rhubarb, which needs your approval to download), or hand-tune `cues.edit.json` |
| 6 | Hands and fingers | 6 | 14 poses with 5 jointed fingers; the wave and palms-out startle read clearly | The talking hand is small and partly hidden; finger shading is flat | Larger talk gesture, knuckle shading |
| 7 | Body motion and acting | 6 | Breathing, anticipation before the surprise, settle afterwards, hip shift, hand on hip | Legs stay planted all the time (no weight shift steps); the wave arm path is a little mechanical | Add weight-shift and step actions, arcs on the wave |
| 8 | Hair and secondary motion | 6 | Baked spring hair with shoulder collision; visible lag in the head turn; jacket hem lag | Lock motion is subtle at this camera distance; there is no hair-to-hair collision | Higher gain on locks, per-lock stiffness variety |
| 9 | Camera and staging | 6 | Each scene has its own framing with eased push-ins | Plain studio backdrop; no cuts or reframing on the head turn | Simple set, one cut per scene change |
| 10 | Technical quality | 8 | Deterministic and seekable, 0 DrawList errors, real-time preview, 15 s rebuilds in about 2 minutes | Rasterising is slow (0.27 s/frame) | Render in-browser with canvas capture, or reuse one page with DomRenderer |

**Overall: 6.5 / 10.** It is a working, honest demo of the rig and pipeline. It is not yet at the polish of a hand-animated anime clip.

## Known defects

- The lip-sync is a phonetic estimate from romanised text plus TTS word timings. It is not phoneme recognition from the audio.
- At large head turns a small piece of the far ear shows through the hair as a sharp skin wedge.
- The neck looks long in waist-up framing.
- The talk gesture is small, and the right hand faces partly away from the camera.

## Missing features

- No walking or running in this demo. The actions exist in `systems/gestures.js` but were not checked visually in video.
- No multi-character scene yet. The scene engine already takes several characters, but only Zara exists.
- There are no clothing physics beyond the jacket hem.

## Next improvements

1. Audio-based visemes: Rhubarb Lip Sync (MIT licence) would replace the text estimate. It needs your approval to download.
2. Fix the ear occlusion and neck length, then re-render the head turn.
3. Make the talk and wave gestures bigger, with arcs and finger overlap.
4. Speed up rendering with in-page frame capture.
