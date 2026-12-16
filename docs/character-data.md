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
| a child under 16 | no; the body has an adult's proportions |
| curly or braided hair, a scarf or hijab | no; nine straight hairstyles, loose, tied or short |
| dress, jacket, hat, jewellery, prints | no; vest, shirt, cardigan, t-shirt, hoodie, kurta, skirt, trousers, ribbon tie, socks |
| shoes other than loafers and sneakers | no; their colour is free |

Personality and voice are saved but do not change the picture or the video yet.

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
