# Feature Specification: Data foundation (Phase 1A)

**Created**: 2026-12-15 | **Status**: Approved by Awais | **Input**: Phase 1A prompt

## User Scenarios
1. **Wrong data is caught (P1).** Given a spec, palette or head table with a mistake, when a character is made, then it stops and names the file field and the problem. At least 5 kinds of wrong spec are tested.
2. **Descriptions are true (P1).** Given `hair.colour` "black" and a brown palette, when the data is checked, then the mismatch is reported. Same for hair length and eye colour.
3. **Head shape is data (P1).** Given the head tables in `characters/<id>/head.json`, then all three characters draw byte-identical SVG to before.
4. **Description form (P2).** Given a filled form in Roman Urdu, then a valid character folder is made with no code edit. Answers the engine cannot draw yet are refused or listed, not ignored.
5. **Windows reference flow (P2).** Given a local picture, `build.ps1` and `build.sh` give the same files.
6. **Sheet crops (P3).** Expression crops show the sleeves.

## Success Criteria
- 0 differences over the fingerprint cases (yaw, pitch, expressions, anchors, three characters in one physics scene).
- Tests: 0 fail in the engine and in a new export copy.

## Out of scope (Phase 1B or later)
New Sana, outfit and hair variants, male and elder/child bodies, using `voice` in the render.
