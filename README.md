# Character Studio: Zara (zara_001)

A 2.5D vector character rig and animation engine in plain JavaScript (ES modules, Node 24, no npm dependencies).
Zara is an original modern-anime character: a 22-year-old in a teal jacket, cream shirt, navy trousers and off-white sneakers, with a watch and a hair clip.

**Art limitation:** no image-generation tool is available on this machine, so all art is procedural SVG drawn by the rig. The model sheets are real renders of that rig, not placeholders.

## Run

| Task | Command |
|---|---|
| Tests | `npm test` and `python tests/test_lipsync.py` |
| Preview studio | `python tools/serve.py`, then open http://localhost:8765/preview/ |
| Model sheets | `node tools/sheets.mjs && python tools/shot_batch.py characters/zara/model-sheet 1` |
| Lip-sync cues | `python lipsync/lipsync.py --out DIR --roman "..." --script "..." --lang ur` |
| 15 s demo video | `python tools/render.py` (writes `output/zara-demo/`) |

Python needs `playwright` (system Chrome), `edge-tts` and `ffmpeg` on PATH. All three were already installed.

## Layout

| Path | Role |
|---|---|
| `engine/` | math, IK (`solveTwoBone`), spring physics (`bakeLag`), pose schema and composer, DrawList builders and validator, character, scene, autopilot |
| `systems/` | body skeleton, head, eyes, mouth (visemes), effects, hair, clothing, hands (14 poses), expressions (20), gestures and actions |
| `characters/zara/` | `spec.json`, `palette.json`, `style.json`, `landmarks.json`, `model-sheet/` (PNG + SVG) |
| `adapters/svg/` | `toSvg` string renderer and keyed `DomRenderer` for the browser |
| `lipsync/` | speech → phonemes → visemes → editable cue timeline |
| `preview/` | the local preview studio |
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
- There is one character, though the scene engine already takes many.
- Walk, run, sit and jump exist as actions but have not been checked in video.

## Repo layout (2026-12-15)
- `engine/ systems/ parts/ adapters/ lipsync/`: the 2.5D SVG character engine.
- `characters/`: per-character data (spec, palette, reference.json) and rendered model sheets.
- `tools/`: build.sh (picture -> character), render.py (timeline -> MP4), score tools.
- `skill/character-studio/`: the Claude Code skill that drives the engine (copy to `~/.claude/skills/`).
- Reference images are NOT included (unknown licence). `reference.json` files point to `output/dev/ref-*.jpg`; put your own reference there.
