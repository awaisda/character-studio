# Part team on ONE part

Default (token budget): 1 worker + the score script as gate, max 2 rounds. The full team below (4 workers + 1 reviewer
agent, ~550k tokens a round) only when the user asks for it.

Why a team: one agent on a whole part drifts or stops early (our clothes agent did 3 of 10 asked items and said so).
Splitting the part into sub-areas with separate files lets 4 work in parallel without overwriting each other, and a
reviewer that does not write code keeps everyone honest with numbers.

## Split
Give each worker a sub-area that maps to its own file or function. Face example: (1) face shape + skin + line art
(parts/head.js face items), (2) eyes + brows (systems/eyes.js), (3) nose + mouth + blush + visemes (mouth.js, effects.js,
the nose block), (4) expressions + view consistency (expressions.js, systems/head.js). Clothes: vest / skirt /
shirt+sleeves+collar+tie / arms+hands. Hair: shape tables / clumps+shine shading / physics / bangs+side locks.

## Worker brief (fill the brackets)
- Team context: 5 agents on ONE part ([part]); repo = your worktree (copy of D:\claude\character-studio); read docs/character-recipe.md and the last sections of docs/visual-fixes.md.
- The reference and where it is (image, crop centres, units per px), and what the lead saw: concrete differences, reference vs ours.
- YOUR sub-area, the files you own, the files you must not touch (name the other workers' files).
- Techniques to use (references/techniques.md items that apply).
- Measure before/after: which score command, which numbers; your own small score script in output/dev/<part>/ if needed.
- Look: reference beside ours at the same scale every iteration; read the PNG.
- Must pass: `npm test`; motiontest collisions no worse (for anything that moves).
- Rules: no downloads/new deps/copied code; comments on their own line; keep exports; commit on your branch with the attribution line; add a short docs/visual-fixes.md section.
- Report under 250 words: branch, commit, numbers before/after, pictures checked, what still differs, risks.

## Reviewer brief
Read-only on engine code. Builds `tools/<part>review.mjs`: the reference crops and ours at identical scale and alignment
(plus a red-outline overlay), and a numeric checklist measured by pixel analysis on both, as ratios so scale cancels
(e.g. eye width / face width, iris / eye height, line luminance, hem height / garment height). Each item: reference
value, ours, tolerance, PASS/FAIL. Writes docs/<part>-review.md with the table, prioritised differences and
"RESEMBLANCE: n/m pass". Strict: never pass an item to be nice. After the merge, resume the reviewer (SendMessage) to re-run
on master; it is the gate.

## Run and merge
- Launch all 5 in one message: Agent tool, `isolation: "worktree"`, `run_in_background: true`.
- Running agents can be steered with SendMessage (queued to their next tool round); a stopped agent resumes with its context when messaged - cheaper than a new one.
- Merge each branch into master as it reports: commit or delete generated files first (output/dev/*.html, diff_*.png block merges), `git merge --no-edit <branch>`, `npm test`, rescore. Same-file edits in different functions usually merge; resolve real conflicts by keeping both changes.
- Check the worker's claim yourself (open its picture or rerun its score) before reporting it to the user.
- Remove merged worktrees and branches: `git worktree remove --force .claude/worktrees/<name>`, `git branch -D <branch>`.
- Then resume the reviewer; anything FAIL goes into the next round's briefs.
