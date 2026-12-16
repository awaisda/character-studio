# Character data: files, checks, form, Windows build

A character is a folder of data, `characters/<id>/`. The engine code is the same for all of them.

| File | Holds |
|---|---|
| `spec.json` | name, age, personality, what the face, hair and outfit are called, body sliders, voice |
| `palette.json` | every colour, as `#RRGGBB` |
| `head.json` | shape tables: `face`, `crown`, `curtain`, `neck`, `fringe`, `side`; optional `tails` (tied hair), `ears` (hair leaves them open), `features` (eye, brow and mouth size) |
| `reference.json` | only for a character made from a picture: where the picture is and how it is cut up |
| `style.json`, `landmarks.json` | style flags and landmark points |

The allowed fields, values and limits are in `engine/schema.js`.

## Check your data

    node tools/check.mjs            every character
    node tools/check.mjs mira       one character
    node tools/check.mjs --sync     also correct the written hair and eye names to what is drawn

Every problem names the field, what is wrong and what is allowed:

    spec.shape.height: 3 is outside 0.75..1.25
    spec.hair.colour: says "auburn", but the data draws "black"

The engine makes the first kind of check itself, so a broken file stops with a message instead of drawing something wrong.
The second kind (name against picture) runs in `check.mjs`, `newchar.mjs` and the tests.

## Make a character from a description

Copy `docs/character-form.md`, fill it in and run `node tools/describe.mjs my-character.md`. Then draw its sheet
(PowerShell; use your own id):

    $env:CHAR="hina"; npm run sheets

The questions are in Roman Urdu, each with choices and an example answer.

### What the form refuses today

Nothing is written when an answer is refused; the message lists every answer to fix and its choices.

| Asked for | Today |
|---|---|
| a child | 4 to 12 years, with t-shirt, shirt, kurta or frock; not under 4 or 13 to 15 |
| curly or braided hair, hijab | no; fifteen hairstyles, loose, tied, short or bald on top; a dupatta on the shoulders is possible |
| jacket, hat, jewellery, prints | no; frock, vest, shirt, cardigan, t-shirt, hoodie, kurta, waistcoat, dupatta, skirt, trousers, shalwar, shorts, ribbon tie, socks; stripes or a border as pattern |
| shoes other than loafers and sneakers | no; their colour is free |

Personality is saved but does not change the picture or the video yet. The voice is used by `tools/talk.py`.

### Filled examples

`examples/forms/bilal.md` (a man), `nani.md` (an old woman) and `nana.md` (an old man) made the characters with the same names.

## Other outfits and hairstyles

`styles/hair.json`, `styles/outfits.json` and `styles/faces.json` hold looks that any character can use. A new entry there needs
no code: it becomes an answer in the form and a name for the commands below. Update the choices written in the form too.

    node tools/variants.mjs                              lists the names
    node tools/variants.mjs sana own,casual own,bun      one sheet: 2 outfits x 2 hairstyles

For every sheet of one variant, set `CHAR_OUTFIT` and/or `CHAR_HAIR` and give `tools/sheets.mjs` an output folder. The character's own
files do not change. Hairstyles in `styles/` are fitted to the faces in `styles/`; on Zara and Mira look at the picture first.

## Make a character from a picture

The picture must show the whole figure on a white background, front view first (side and back too, if you have them).
Put it inside the project, for example in `output/dev/`, which Git ignores. Use only a picture you have the right to use.

Windows PowerShell:

    powershell -ExecutionPolicy Bypass -File tools\build.ps1 output\dev\my-picture.jpg hina "Hina"

sh (Git Bash):

    sh tools/build.sh output/dev/my-picture.jpg hina "Hina"

Both only start `tools/build.py`. Run on the same picture, they gave the same 32 files, byte for byte (2026-12-15).
It took about four and a half minutes on the test laptop. The result copies colours and body shape; face and hair shape
stay those of the base character until you edit `head.json`.

To try again, delete the new `characters/<id>/` folder yourself first: the tools never overwrite a character.

## Movement
For characters with `spec.figure` (`systems/human.js`). The age decides the manner: under 13 quick and bouncy, 60 and over slow and careful, others between. Standing, breathing, weight shift, small arm drift and blinking need no data. Events in a timeline:

| Event | Fields | What happens |
|---|---|---|
| `move` | `x`, `y`, `yaw`, `speed` (all optional) | turns, walks there in steps on planted feet, turns to `yaw`. `y` is depth: larger = nearer to the viewer. Only `yaw` = a turn on the spot |
| `watch` | `target` (character id or `{x, y}`) | eyes first, then the head, then the chest; keeps following a walking person |
| `act` | `name`, `duration`, `s` (`L`/`R`), `beats` (seconds), `target` (for `show`) | explain, ask, invite, scold, scratch, show, cheer, clap, wave, heart, hip: preparation, strokes on the beats, living hold, way back |
| `nod` | `times`, `amp`, `brow`, `shake` | the dip lands on each time |
| `hop` | `height` | bend, jump, soft landing |

`tools/talk.mjs` adds the rest to a conversation: gestures on the loud syllables of the voice (`beats` in `lines.json`), listeners who look up one after the other, glances aside, nods. In the scene file: `opening`, `lines[].moves`, `lines[].react`, `ending`.
`node tools/motion.mjs <timeline.json>` measures still time, frozen hands, jolts, foot slide and blinks per character.
