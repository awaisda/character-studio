# Spec: six characters from the skill (2026-12-16)

Written by hand in the Spec Kit structure; the `/speckit-*` commands were not run.

## Goal
The skill makes a woman, a man, an old woman, an old man, a girl and a boy from filled forms, each different at first sight, with no code per character.

## Requirements per character
The filled forms are the full requirements: `examples/forms/<id>.md`.

| id | Who | Shape | Hair | Clothes | Personality | Voice |
|---|---|---|---|---|---|---|
| hania | woman, 25 | medium, slim, oval face | long, wavy, dark brown | teal kurta with border, dupatta, trousers | cheerful, quick, caring | Uzma |
| daniyal | man, 33 | tall, broad, square face, full beard | black, brushed up | blue shirt, elbow sleeves, trousers | calm, joking, responsible | Asad |
| zubaida | old woman, 68 | short, heavy, round face, glasses | grey, low bun | kurta, open cardigan, shalwar | kind, talkative, stubborn | Gul, lower and slower |
| rasheed | old man, 74 | lean, bent back, long face, moustache | bald top, white sides | white kurta, waistcoat, shalwar | serious, forgetful, soft | Salman, lower and slower |
| minal | girl, 6 | small, round face | black, two pigtails | yellow frock, knee socks | playful, curious | Gul, higher |
| zayan | boy, 10 | slim, long face | brown, spiky | striped t-shirt, shorts, sneakers | eager, hasty, friendly | Uzma, higher |

## Must hold (each has a check in `tests/figures.test.mjs`)
1. Mouth closed at rest and on M, B, P.
2. Only expressions that a script can tell apart at 64 px are shown and counted (`tools/readable.mjs`, `tools/readable.py`).
3. An open hand shows five fingertips.
4. A profile has an eye, a nose and a mouth.
5. A label names a garment that is drawn.
6. The neck is short and not thin; arms and legs change width.
7. No two outlines are alike.

## Out of scope
Bodies under 4 and from 13 to 15 years, the older clothes (vest, hoodie, skirt, tie) on the new bodies, pushing to GitHub.
