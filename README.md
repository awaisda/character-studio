# Character Studio

A 2.5D vector character rig and animation engine in plain JavaScript (ES modules, no npm dependencies). All art is procedural SVG drawn by the rig; the model sheets are real renders of it.

## Characters

All three wear the same garments: sweater vest, short-sleeve shirt, ribbon tie, pleated skirt, knee socks, loafers.

| Folder | What is its own |
|---|---|
| `characters/zara/` | the base character, fitted to a reference picture: black hair, cream vest, blue tie |
| `characters/mira/` | own face table and hair tables, colours and body sliders: brown hair, green eyes, grey vest, red tie |
| `characters/sana/` | colours and body sliders only; face and hair shape are Zara's: auburn hair, grey eyes, navy vest |

## Setup

Tested on Windows 10 with Node 24.22, Python 3.15 and ffmpeg 9.1. Other versions and systems are not tested.

1. Install Node 24 or newer, Python 3, Google Chrome and ffmpeg. `ffmpeg` and `ffprobe` must both be on PATH. pip does not install them.
2. `pip install -r requirements.txt`. The tools use the installed Chrome, so `playwright install` is not needed.
3. Run every command from the repo root.

There is no `npm install` step. Speech (`edge-tts`) needs internet and sends the dialogue text to Microsoft's service. If it closes the connection, try again.

## Run

| Task | Command |
|---|---|
| Tests | `npm test` and `python tests/test_lipsync.py` |
| Preview studio (Zara only) | `python tools/serve.py`, then open http://localhost:8765/preview/ |
| Model sheets, step 1 (SVG) | `node tools/sheets.mjs` |
| Model sheets, step 2 (PNG) | `python tools/shot_batch.py characters/zara/model-sheet 1` |
| Lip-sync cues | `python lipsync/lipsync.py --out DIR --roman "..." --script "..." --lang ur` |
| 15 s demo video | `python tools/render.py` (writes `output/zara-demo/`) |

`npm test` takes about a minute. For another character's sheets, set `CHAR` first (PowerShell: `$env:CHAR="mira"`, sh: `export CHAR=mira`) and change the folder in step 2.

## Reference pictures

The picture Zara was fitted to has an unknown licence, so it is not in the GitHub copy. Without it one test is skipped, and the tools that compare against it (`bodyscore`, `facereview`, `fit`) cannot run. The `image` field in `characters/<id>/reference.json` says where a picture is expected.

## Layout

| Path | Role |
|---|---|
| `engine/` | math, IK (`solveTwoBone`), spring physics (`bakeLag`), pose schema and composer, DrawList builders and validator, character, scene, autopilot |
| `systems/` | body skeleton, head, eyes, mouth (visemes), effects, hair, clothing, hands (14 poses), expressions (20), gestures and actions |
| `parts/` | measured head, hair and shoe shapes |
| `characters/<id>/` | `spec.json`, `palette.json`, `style.json`, `landmarks.json`, `reference.json`, `model-sheet/` |
| `adapters/svg/` | `toSvg` string renderer and keyed `DomRenderer` for the browser |
| `lipsync/` | speech → phonemes → visemes → editable cue timeline |
| `preview/` | the local preview studio |
| `tools/` | model sheets, render, score tools, `build.sh` (picture → character, needs sh) |
| `output/dev/` | debug and score scripts; some are used by the Claude Code skill |
| `skill/character-studio/` | the Claude Code skill that drives the engine (GitHub copy only; copy it to `~/.claude/skills/`) |
| `examples/zara-demo.timeline.json` | the demo, as data |

## API (engine/scene.js)

```js
const scene = createScene({ duration: 15, fps: 24 }).addCharacter(createCharacter(spec, palette), { seed: 5 });
scene.setExpression("zara_001", "happy", 0.8, 0.3, { at: 2 });   // rig-driven, blends from the current face
scene.setViseme("zara_001", "D", 0.12, { at: 3.1 });              // or setVisemeTrack(id, cues, offset)
scene.gesture("zara_001", "wave", { at: 6, duration: 3, s: "L" });
scene.action("zara_001", "jump", { at: 9, duration: 1.2 });
scene.lookAt("zara_001", { at: 1, yaw: 10, gx: 0.3 });
scene.key("zara_001", "body.yaw", [[12, 0], [12.5, -20]]);
scene.bake();                     // hair and hem springs, 60 Hz
scene.poseAt("zara_001", 7.25);   // deterministic and seekable
scene.drawAt(7.25);               // [{ items, defs, diag }] -> toSvg / DomRenderer
```

Layer priority, highest first: constraints (schema clamps) > scripted keys and actions > dialogue > expression > gesture > autopilot > idle.

## Known limitations

- Lip-sync reads romanised text plus TTS word timings. It does not recognise phonemes from audio, and Urdu and Hindi spelling makes it an estimate. Rhubarb was not downloaded, because that needs your approval.
- It is 2.5D: features are flat shapes placed on a 3D head frame. Extreme angles (above about 70°) show small occlusion errors, such as the ear through the hair.
- The three characters share one outfit design and are all young women. The `outfit` list in each `spec.json` is out of date and does not describe what is drawn.
- The nose line is drawn incomplete, and the browser console reports a malformed SVG path for it.
- The preview studio shows Zara only.
- Walk, run, sit and jump exist as actions but have not been checked in video.
