# Implementation Plan: Data foundation

- `engine/schema.js`: schemas as plain JS objects, so Node and the browser share them without fetch or a dependency.
- `engine/validate.js`: a small interpreter for the schema keywords used, plus table-order checks (`dataErrors`) and description checks (`lookErrors`). `createCharacter` calls `dataErrors`; the loader also calls `lookErrors`.
- `parts/head.js`: tables move out; `useHead(tables)` sets them. No default: a missing head.json is an error.
- `tools/character.mjs`: `loadCharacter(id)` is the one Node loader. `tools/check.mjs` is the command line.
- `tools/describe.mjs` + `docs/character-form.md`: form to character through `newchar.mjs`.
- `tools/build.py`: the one flow; `build.sh` and `build.ps1` only call it, so they cannot drift.

**Constitution check**: data only (II), fingerprints before and after (III), log (IV). Pass.
