# Implementation Plan: Character factory

- Optional head tables `tails`, `ears`, `features`; absent = drawn exactly as before.
- `BODY.type` selects the torso tables; age gives `wrinkles` and `stoop`.
- Garments hoodie, tshirt, kurta and shoes sneakers are values of `spec.outfit`.
- `styles/{hair,faces,outfits}.json`: shared looks; the form and `loadCharacter(id, { outfit, hair })` read the same files.
- `tools/variants.mjs` shows variants on one sheet.

**Constitution check**: data only (II), fingerprints (III), log (IV). Pass.
