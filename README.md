# Character Studio

A 2.5D vector character rig and animation engine in plain JavaScript (ES modules, no npm dependencies). All art is procedural SVG drawn by the rig; the model sheets are real renders of it.

## Characters

| Folder | What is its own |
|---|---|
| `characters/zara/` | internal test character, fitted to a reference picture of unknown licence: long black hair, school uniform. Do not sell or publish her |
| `characters/mira/` | made from Zara with own face and hair tables: shoulder-length brown hair, green eyes, school uniform |
| `characters/sana/` | original design: round face, auburn side ponytail, amber eyes, teal hoodie, trousers, sneakers |
| `characters/bilal/` | a man, made from a filled form: short black hair, t-shirt, sneakers |
| `characters/nani/` | an old woman, from a form: white bun, glasses, face lines, bent back, cardigan |
| `characters/nana/` | an old man, from a form: grey hair combed back, beard, kurta |

The last three come from `examples/forms/`. Hairstyles, faces and outfits that any character can use are in `styles/`.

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
| Check the character data | `node tools/check.mjs` |
| New character from a description | fill a copy of `docs/character-form.md`, then `node tools/describe.mjs my-character.md` |
| One character in other outfits and hairstyles | `node tools/variants.mjs sana own,casual own,bun` (no arguments: lists the names) |
| New character from a picture | PowerShell: `powershell -ExecutionPolicy Bypass -File tools\build.ps1 <image> <id> "<Name>"`; sh: `sh tools/build.sh <image> <id> "<Name>"` |
| Model sheets (SVG and PNG) | `npm run sheets` |
| Lip-sync cues | `python lipsync/lipsync.py --out DIR --roman "..." --script "..." --lang ur` |
| 15 s demo video | `npm run demo` (writes `output/zara-demo/`) |

Data files, their checks, the form and what it cannot do yet: [docs/character-data.md](docs/character-data.md).

`npm test` takes about a minute. `npm run sheets` makes Zara's sheets; for another character set `CHAR` first (PowerShell: `$env:CHAR="mira"`, sh: `export CHAR=mira`).

## Reference pictures

The picture Zara was fitted to has an unknown licence, so it is not in the GitHub copy. Without it one test is skipped, and the tools that compare against it (`bodyscore`, `facereview`, `fit`) cannot run. The `image` field in `characters/<id>/reference.json` says where a picture is expected.

## Layout

| Path | Role |
|---|---|
| `engine/` | math, IK (`solveTwoBone`), spring physics (`bakeLag`), pose schema and composer, DrawList builders and validator, character data schema and checks, character, scene, autopilot |
| `systems/` | body skeleton, head, eyes, mouth (visemes), effects, hair, clothing, hands (14 poses), expressions (20), gestures and actions |
| `parts/` | how head, hair and shoes are drawn; the head and hair measurements are in `characters/<id>/head.json` |
| `styles/` | shared hairstyles, face shapes and outfits, as data |
| `characters/<id>/` | `spec.json`, `palette.json`, `head.json`, `style.json`, `landmarks.json`, `reference.json`, `model-sheet/` |
| `adapters/svg/` | `toSvg` string renderer and keyed `DomRenderer` for the browser |
| `lipsync/` | speech → phonemes → visemes → editable cue timeline |
| `preview/` | the local preview studio |
| `tools/` | model sheets, render, score tools, `check.mjs`, `describe.mjs` (form → character), `build.ps1` / `build.sh` (picture → character) |
| `output/dev/` | debug and score scripts; some are used by the Claude Code skill |
| `skill/character-studio/` | the Claude Code skill that drives the engine (GitHub copy only; copy it to `~/.claude/skills/`) |
| `gallery/` | rendered pictures and videos, with an index |
| `specs/` | what each phase had to do, plan and tasks |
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
- No age under 4 or from 13 to 15, curly or braided hair, hijab, jacket, hat or prints; the form says so and makes nothing.
- Two sets of bodies. Characters with `spec.figure` (woman, man, child; t-shirt, shirt, kurta, frock, trousers, shalwar, shorts, waistcoat, open cardigan, dupatta) use the newer one. Vest, hoodie, skirt and tie are only on the older one, for adults.
- All characters share one skeleton and one hand design; the new bodies change its proportions. The body was first tuned on the picture Zara was fitted to.
- Sad and worried look alike when the face is small; see the sheet `expressions-large`.
- The preview studio shows Zara only.
- Walking, turning and the living gestures (`move`, `watch`, `act`, `nod`, `hop`; docs/character-data.md) work for characters with `spec.figure` only.
- A conversation (`python tools/talk.py examples/patang.scene.json <folder>`) has only four Urdu base voices; children and old people are the same voices moved in pitch.
- From behind, past about 100 degrees, the cheek shows no beard.
- Age shows as face lines from 40 and a bent back from about 55. Personality in `spec.json` does not change the picture or the video yet; the voice is used by `tools/talk.py`.
- Walk, run, sit and jump exist as actions but have not been checked in video.
