# Character Studio skill: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ek nayi skill `character-studio` jo ek character ko poori detail ke saath animate kare: chehra (aankhen, palkein, bhaven, naak, munh, daant, zubaan), baal jo hilte hain, 15+ expressions, paanch ungliyon wale haath, awaaz se lip-sync, aur jism ki acting. Pehle ek character, phir (Phase 9) kai characters jo apne aap alag alag chalein aur react karein.

**Architecture:** Character = data (`spec.json`: shakal, rang, naap) + rig engine (JS, SVG banata hai) + pose (har frame ka ek object) + director (script se timeline) + autopilot (blink, saans, nazar, idle khud daalta hai). Har frame `poseAt(t)` ka pure function hai (HyperFrames seek contract); baal aur kapdon ki physics pehle se "bake" hoti hai taake seek karne par bhi frame wahi rahe.

**Tech Stack:** Plain JavaScript (ES modules) + SVG, HyperFrames 0.10.6 (render), Node 24 (`node --test` tests), Python 3 (audio tools), edge-tts (awaaz), Rhubarb Lip Sync (phoneme se munh, download aap ki ijazat se), ffmpeg, Playwright (sheets ke screenshot).

**Spec:** Yahi file (Sections A-D design spec hain; tasks Section F mein).

---

## A. "10/10" ka matlab: napne wala scorecard

Plan tab kamyab hai jab yeh 10 cheezein pass hon. Har phase ki gate inhi par hai.

| # | Kasauti | Kaise naapenge |
|---|---|---|
| 1 | Chehra 720p wide shot mein bhi saaf: aankh (safedi, putli, chamak, upar/neeche palak), bhaven, naak, kaan, munh | Model sheet par aap approve karein |
| 2 | Aankhein zinda: blink har 2-6 s (random, seeded), nazar pehle chalti hai phir sar, palak putli ke saath neeche aati hai | QA script blink ginti + aap dekhein |
| 3 | 15 expressions alag pehchane jayein | **Blind test**: main bina naam 15 chehre dikhaunga, aap kam az kam 12 sahi pehchanein |
| 4 | Lip-sync | Munh ki shakal awaaz se 40 ms (1 frame) ke andar; "ma/ba/pa" par honth band, "o/u" par gol |
| 5 | Haath: 5 ungliyan, 14 haath ki shaklein (mutthi, ishara, wave, thumbs-up, ginti 1-5 waghera) | Hand sheet approve |
| 6 | Baal aur kapde jism ke baad hilein (follow-through), rukne par jhool kar ruk jayein | Frame strip mein dikhe |
| 7 | Acting: anticipation, squash/stretch, overlap, weight shift; dono taraf ek jaisi "twin" pose nahi | Frame strip + aap ka review |
| 8 | Sar ka mudna (front, 3/4, profile) kaghaz ki cutout jaisa na toote | Turnaround sheet + 3 s head-turn clip |
| 9 | Koi technical ghalti nahi: haddi ki lambai badle nahi, paon slide na kare, haath sar mein ghuse nahi, frame se bahar nahi, NaN nahi | `qa.js` 0 errors |
| 10 | Har shot mein character ek jaisa (on-model) | Sab shots ka contact sheet |

**Aakhri gate:** 15 s hero film par aap ki rating **8/10 ya zyada**. Kam ho to wajah likh kar wohi phase dobara, aage nahi.

## B. Abhi ke characters mein kya kami hai (Tree Palace / Sheru Bhai rigs dekh kar)

- Haath sirf gola (`oval`), ungliyan nahi. Baazu aur taangein moti lakeer (stroke) hain, shape nahi; kohni/ghutna nahi dikhta.
- Aankh = safed oval + putli; palkein sirf "khuli ya band", aadhi band nahi. Neeche ki palak nahi.
- Munh = ek curve ya ek gola; daant, zubaan, honth ki shaklein (visemes) nahi. Lip-sync sirf awaaz ki oonchai (loudness) se.
- Bhaven sirf upar neeche; andar/bahar ka hissa alag nahi uthta, is liye gussa/dukh/hairani alag nahi lagte.
- Sar kabhi nahi mudta, hamesha saamne. Baal ek sakht tukda.
- Har cheez haath se `key()` frames mein; koi expression library, pose library ya autopilot nahi. Is liye har video mein acting phir se likhni padti hai.

## C. Bade faisle (aur kyun)

| Faisla | Kyun |
|---|---|
| **2D vector "puppet" rig (SVG), 2.5D head turn** (Live2D / Rive jaisa tareeqa, code apna) | Laptop: i5-5200U, 7.7 GB RAM, Intel HD 5500, GPU nahi. Rigged 3D (skin + blendshapes) is par render mein bohat dheema aur assets chahiye. SVG mein har ungli aur palak hamare control mein |
| AI video generators (Kling, Veo) is skill ka hissa **nahi** | Har shot mein character badal jata hai, control nahi; skill ka maqsad hi control hai |
| Expressions = **FACS-lite Action Units** (12 controls), presets in ka mix | 15 fixed chehron ke bajaye mix se hazaron chehre; asymmetry (ek bhaun upar) bhi |
| Munh = **9 visemes** (Preston Blair set: A,B,C,D,E,F,G,H,X), har ek mein honth + daant + zubaan | Animation industry ka standard; Rhubarb yahi shaklein deta hai |
| Lip-sync = **Rhubarb, phonetic mode** (zabaan se azaad, is liye Urdu/Hindi par bhi chalta hai), fallback: edge-tts word timing + loudness | Offline, free (MIT, download se pehle license dobara check) |
| Haath = **hybrid**: 14 drawn hand shapes x 3 views (saamne, side, peeche) + har ungli ka `curl` 0..1 beech ki shakal ke liye | Sirf IK se ungliyan 2D mein toot jaati hain; sirf drawings se beech ki harkat jhatke wali. Dono milkar smooth |
| Sar mudna = `yaw`, `pitch`, `roll` (-1..1). Naak/aankh/munh chehre ke ellipse par slide; kaan aur baal parallax; profile ke liye alag silhouette jo 0.6 yaw ke baad blend ho | Cutout jaisa tootna yahi rokta hai |
| Physics (baal, kapde, kaan) = spring-damper, **60 Hz par pehle se bake** | Seek contract: `t` par frame hamesha wahi |
| Shuru se **multi-ready**: koi global nahi, har character ka `id` prefix aur apna `seed` | Phase 9 mein dobara likhna na pade |
| Style: saaf cartoon (modern 2D series jaisa): 3 px ink outline, ek cel shadow, ek rim light, gradients static | Fast render, 720p par saaf. **Aakhri style aap Phase 1 mein 3 still options se chunenge** |

## D. Character spec aur Pose (sab tasks inhi par chalte hain)

`spec.json` (ek character):
```json
{ "id": "zara", "seed": 7, "height": 300,
  "proportions": { "headRatio": 0.28, "shoulder": 1.0, "hip": 0.9, "armLen": [62, 58], "legLen": [70, 68] },
  "colors": { "skin": "#e8b48f", "skinShade": "#c98f6c", "hair": "#2a1d1a", "iris": "#5a3b1e", "cloth": {"top": "#3c6fd1", "bottom": "#2b2f3a"}, "ink": "#2b1d2e" },
  "face": { "eyeShape": "almond", "browThickness": 5, "nose": "button", "lips": "soft" },
  "hair": { "style": "ponytail", "locks": 9 },
  "outfit": { "top": "kurta", "sleeve": "long", "bottom": "trousers", "shoes": "sneakers" } }
```

`Pose` (har frame, sab numbers; jo na diya ho woh default/autopilot):
```js
{ root: { x, y, scale, facing /* 1 | -1 */ },
  body: { lean, twist, crouch, breathe, hipShift },
  head: { yaw, pitch, roll },                       // -1..1
  gaze: { x, y },                                   // -1..1, aankh ke andar
  lids: { L, R },                                   // 0 khuli .. 1 band
  au:   { browInnerUp, browOuterUp, browDown, lidTight, cheekRaise, noseWrinkle,
          lipCornerUp, lipCornerDown, lipStretch, lipPucker, jawOpen, lipPress }, // 0..1, L/R alag: { browOuterUp: [l, r] } bhi chalega
  mouth: { viseme /* 'A'..'H','X' */, next, mix },  // lip-sync se
  arms:  { L: { target: [x, y], bend }, R: {...} },
  hands: { L: { shape: 'point', view: 'front', curl: [t, i, m, r, p], spread, rot }, R: {...} },
  legs:  { L: { target: [x, y], planted }, R: {...} } }
```

## E. File structure

```
D:/claude/character-studio/            (git repo; skill ka source aur test bench)
  PLAN.md                              yeh file
  engine/
    math.js        clamp, lerp, ease, seeded rng (mulberry32)
    ik.js          solveTwoBone()
    springs.js     bakeSpring(), bakeChain()
    body.js        torso, arms, legs, shapes (tapered limbs, joint caps)
    hands.js       HAND_SHAPES, drawHand(), poseHand()
    head.js        head turn, ears, nose, silhouette blend
    eyes.js        eyes, lids, gaze, highlights
    face.js        AU -> brows/cheeks/nose; expressions mix
    expressions.js EXPRESSIONS table, blendExpressions()
    mouth.js       VISEMES, drawMouth() (honth, daant, zubaan)
    hair.js        back/mid/fringe layers, locks as spring chains
    outfit.js      sleeves, hem, collar
    character.js   createCharacter() — sab jodta hai
    autopilot.js   blinks, saccades, breathing, idle, listening nods, gesture beats
    director.js    compile(script) -> timeline.poseAt()
    poses.js       POSES library (wave, point, shrug, think, facepalm, clap, arms-crossed, hands-on-hips ...)
    locomotion.js  walk/run/sit/stand-up with foot lock
  lipsync/
    rhubarb.py     run_rhubarb(), loudness_cues() fallback
  tools/
    sheet.html     model/expression/hand/viseme/turnaround sheets
    sheets.py      sheet.html -> PNG (Playwright)
    qa.js          automated defect checks
    strip.py       video -> frame strip PNG
  characters/zara/spec.json
  tests/*.test.js, tests/test_lipsync.py
  examples/hero-15s/  (HyperFrames project)
~/.claude/skills/character-studio/     (Task 12 mein copy: SKILL.md + references/ + engine/ + tools/)
```

## Global Constraints

- Output 1280x720, 24 fps, standard quality (1080p nahi).
- Har frame pure function of `t`; `Math.random()` aur `Date` mana; random sirf `rng(seed)` se.
- Ek character: zyada se zyada 700 SVG nodes, frame update 15 ms se kam (Chromium, is laptop par). Per-frame SVG filter (blur) mana.
- Ink outline 3 px @ 720p; ek cel shadow layer; gradients sirf `<defs>` mein, static.
- Bahar ka koi code copy nahi; sirf khayalat, source likh kar.
- Download (Rhubarb) sirf aap ki "haan" ke baad. ElevenLabs/paid kuch nahi.
- Original characters; kisi real insaan ya mashhoor cartoon jaisa nahi.
- Har tool istemal ke baad `D:\claude\TOOLS_PERFORMANCE.md` mein ek line.
- Har gate par: chhota sample (10-15 s ya ek sheet) pehle, poora kaam baad mein.

## Review Focus

1. **Seek ya ulta chalana** (render `t=5` phir `t=2`): frame bilkul wahi jo seedha chalane par. Test Task 2 mein (`bakeSpring` determinism) aur Task 11 (`qa.js` seek check).
2. **Bohat tez ya lamba dialogue** (7+ syllables/s): munh "flutter" na kare; viseme kam az kam 2 frames rahe. Test Task 7.
3. **Haath ka target pahunch se bahar**: baazu seedha ho, lambi na ho, jhatka na de. Test Task 2.
4. **Sar profile (yaw ±1) ke paas**: doosri aankh/kaan chhupein, naak silhouette se bahar na nikle. Test Task 5.
5. **Khamosh audio / sirf music**: munh `X` (rest) par rahe, honth na hilein. Test Task 7.

---

## F. Phases aur Tasks

Har phase ke aakhir mein **gate**: main sheet/clip bhejta hoon, aap approve karein. Approve se pehle agla phase nahi.

### Phase 0 — Style lock (aap ke saath)

### Task 0: Repo aur 3 style still
**Files:** Create `D:/claude/character-studio/` (git init), `style/option-a.png`, `option-b.png`, `option-c.png`
- [ ] Step 1: `git init`, `package.json` (`"type": "module"`, `"test": "node --test tests/"`).
- [ ] Step 2: Ek hi character ke 3 still (haath se SVG): A) saaf modern cartoon, B) anime-jaisa bari aankhein, C) storybook soft. Har still mein: chehra close-up + poora jism + ek haath close-up.
- [ ] Step 3: Aap ko bhejna. **Gate:** aap ek style + character ka brief (umar, larka/larki, kapde) chunein. Agar aap ke paas reference video/tasveer hai to yahin dein.
- [ ] Step 4: Commit `chore: style options`.

### Phase 1 — Engine core

### Task 1: math + IK
**Files:** `engine/math.js`, `engine/ik.js`, `tests/ik.test.js`
**Interfaces:** Produces `clamp(v,a,b)`, `lerp(a,b,u)`, `ease.inOut(u)`, `rng(seed) -> () => number in [0,1)`, `solveTwoBone(root:[x,y], target:[x,y], l1, l2, bend:1|-1) -> { mid:[x,y], end:[x,y], reached:boolean }`.
- [ ] Test: `bone lengths constant` — 1000 random targets, `|root-mid|==l1` aur `|mid-end|==l2` (±0.01).
- [ ] Test: `out of reach` — target 2x door: `reached=false`, `end` seedha line par `l1+l2-0.1` door; target ko 1 px aage karne par `end` 1 px se zyada na hile.
- [ ] Test: `rng deterministic` — `rng(7)` ki pehli 5 values do dafa same.
- [ ] Run `npm test` → FAIL; implement; → PASS; commit.

### Task 2: Baked springs
**Files:** `engine/springs.js`, `tests/springs.test.js`
**Interfaces:** `bakeSpring(drive:(t)=>number, {k=120, d=12, hz=60, duration}) -> (t)=>number`; `bakeChain(drive:(t)=>[x,y], {links, len, k, d, gravity, hz, duration}) -> (t)=>Array<[x,y]>`.
- [ ] Test: `seek determinism` — values at t=5 then t=2 then t=5 equal to forward pass.
- [ ] Test: `settles` — step input 0→1 at t=0: value at t=2 within 0.01 of 1; overshoot between 1.02 and 1.25 (jhool dikhe magar paagal na ho).
- [ ] Test: `chain link length` — har link `len` ±2%.
- [ ] Interpolate between baked samples (linear), bake once per drive.
- [ ] PASS; commit.

### Task 3: Body + character shell
**Files:** `engine/body.js`, `engine/character.js`, `tools/sheet.html`, `tools/sheets.py`, `characters/zara/spec.json`, `tests/character.test.js`
**Interfaces:** `createCharacter(parent:SVGElement, spec, {id}) -> { apply(pose:Pose):void, nodeCount():number, bones():Record<string,[[x,y],[x,y]]> }`. Limbs = tapered closed paths (stroke nahi), kohni/ghutne par round joint cap; torso do hisse (chest, pelvis) taake twist/lean ho.
- [ ] Test (jsdom): `apply` default pose ke baad koi attribute mein `NaN` nahi; `nodeCount() <= 700`.
- [ ] Test: `ids prefixed` — har element ki id `zara-` se shuru (multi-ready).
- [ ] `sheets.py body` → `out/body-sheet.png` (5 poses: T, khara, baitha, jhuka, baazu upar).
- [ ] Main sheet khud dekhunga (Read image), phir commit.

### Phase 2 — Haath aur ungliyan

### Task 4: Hands
**Files:** `engine/hands.js`, `tests/hands.test.js`
**Interfaces:** `HAND_SHAPES` = `relaxed, fist, point, peace, count3, count4, open, wave, grip, pinch, thumbsUp, okSign, cupped, flat` (14; ginti 1-5 = point, peace, count3, count4, open), har shape: `{ curl:[5], spread, thumb }`. `poseHand(handState, t) -> drawable`; view `front|side|back`. Har ungli 3 segments, ungli ki lambai ratio (index 1.0, middle 1.08, ring 1.0, pinky 0.8, thumb 0.75), nakhun sirf close-up (scale > 1.5).
- [ ] Test: shape `fist` ka `curl` sab ≥0.9; `point` index ≤0.1 aur baaqi ≥0.8.
- [ ] Test: do shapes ke beech blend (`mix 0.5`) mein koi ungli segment ulta na mude (angle 0..110°).
- [ ] `sheets.py hands` → 14 x 3 view grid. **Gate:** aap hand sheet approve karein.
- [ ] Commit.

### Phase 3 — Chehra

### Task 5: Head turn, eyes, lids, gaze
**Files:** `engine/head.js`, `engine/eyes.js`, `tests/head.test.js`
**Interfaces:** `head.apply({yaw,pitch,roll}, au)`; feature x-position = `cx + R*sin(yaw*1.2 + baseAngle)`, door wali aankh ki width `cos` se patli; `|yaw|>0.6` par profile silhouette blend; door wala kaan/aankh `|yaw|>0.85` par chhupa. Eyes: safedi, iris, putli, 2 highlights, upar palak (aankh ke upar curve), neeche palak; `lids` 0..1 aur upar palak putli ke saath `gaze.y` follow kare.
- [ ] Test: `yaw=1` par door aankh `opacity 0`, naak silhouette ke bahar ki taraf 0-6 px.
- [ ] Test: `lids=0.5` → aankh ki khuli oonchai 45-55%.
- [ ] `sheets.py turnaround` → yaw -1, -0.5, 0, 0.5, 1 x pitch -0.5, 0, 0.5.
- [ ] Commit.

### Task 6: Expressions
**Files:** `engine/face.js`, `engine/expressions.js`, `tests/expressions.test.js`
**Interfaces:** `EXPRESSIONS`: `neutral, happy, laugh, sad, cry, angry, surprised, fear, disgust, thinking, confused, smug, shy, sleepy, determined` → AU weights. `blendExpressions([{name, w}], asym?) -> au`. Bhaven 3 points (andar, beech, bahar) har AU se alag hilte; cheekRaise se neeche palak upar (asli muskurahat); noseWrinkle se naak par 2 lakeerein; cry par aansu (drop path).
- [ ] Test: `blend` weights ka sum 0 ho to `neutral`; har AU 0..1 mein clamp.
- [ ] Test: har 2 expressions ke AU vectors ka fasla ≥0.35 (alag pehchane jayein).
- [ ] `sheets.py expressions` → 15 chehre, naam ke saath, aur ek **bina naam, shuffled** sheet.
- [ ] **Gate (blind test):** aap shuffled sheet par naam likhein; ≥12/15 sahi. Kam ho to ghalat wale dobara design.
- [ ] Commit.

### Task 7: Mouth + lip-sync
**Files:** `engine/mouth.js`, `lipsync/rhubarb.py`, `tests/mouth.test.js`, `tests/test_lipsync.py`
**Interfaces:** `VISEMES` A(band M/B/P), B(halka khula, daant), C(E jaisa khula), D(AA bada), E(O gol), F(U/W chhota gol), G(F/V daant honth par), H(L zubaan upar), X(aaram). `drawMouth({viseme, next, mix}, au)` — honth upar/neeche, daant ki patti, zubaan, munh ka andar ka gehra rang; AU `lipCornerUp/Down` munh ki shakal par asar. `run_rhubarb(wav, text=None) -> [{start, end, value}]` (`-r phonetic`, `--extendedShapes GHX`); `loudness_cues(wav) -> same format` fallback. `mouthAt(cues, t) -> {viseme, next, mix}` 50 ms coarticulation blend, min 2 frames per viseme.
- [ ] Ijazat: Rhubarb ki Windows zip (naam, GitHub releases ka source, size) aap ko bataunga; **aap ki haan ke baad** apne folder `tools/rhubarb/` mein.
- [ ] Test (py): khamosh 2 s wav → sirf `X`. Test: 8 syllables/s synthetic cues → koi viseme 2 frames se chhota nahi.
- [ ] Test (js): `viseme A` par honthon ka fasla 0; `D` par sab se zyada.
- [ ] Clip: 10 s Urdu line (edge-tts Uzma/Asad) close-up. **Gate:** aap sunein aur dekhein.
- [ ] Commit.

### Task 8: Hair + outfit secondary motion
**Files:** `engine/hair.js`, `engine/outfit.js`, `tests/hair.test.js`
**Interfaces:** Baal 3 layers: back (sar ke peeche), mid, fringe (maathe par). Har lock = `bakeChain` (3-4 links), sar ki position/rotation drive; lock ribbon = closed bezier jo jad par mota, sire par patla; shine ek static highlight path. Outfit: sleeve baazu ke segments follow, hem/dupatta `bakeChain`.
- [ ] Test: sar 30° tezi se ghume → lock ka sira 2-6 frames baad peak (lag), 1.5 s mein settle.
- [ ] Test: lock jad (root) hamesha khopri ke andar ±2 px.
- [ ] 3 s clip: sar "na" mein hilana + chhalang. Commit.

### Phase 4 — Acting

### Task 9: Poses + locomotion
**Files:** `engine/poses.js`, `engine/locomotion.js`, `tests/locomotion.test.js`
**Interfaces:** `POSES`: `idle, wave, point, shrug, think, facepalm, clap, armsCrossed, handsOnHips, celebrate, bow, listen` → partial `Pose` (haath ki shape bhi). `blendPoses(a, b, u)`; har pose transition mein anticipation (ulti taraf 10-15% chhota move) aur overshoot. `walk(path, speed) / run / sit / standUp -> (t)=>partial Pose` ; qadam ki phase tay kiye fasle se, planted paon ka zameen par x fix.
- [ ] Test: walk mein planted paon frame-to-frame slide < 0.5 px.
- [ ] Test: `blendPoses(a,a,0.5)` == `a`; transition ke beech mein anticipation ka sign ulta.
- [ ] Commit.

### Task 10: Autopilot + director
**Files:** `engine/autopilot.js`, `engine/director.js`, `tests/director.test.js`
**Interfaces:** Script (JSON):
```json
{ "fps": 24, "duration": 15, "characters": ["characters/zara/spec.json"],
  "beats": [
    { "at": 0.0, "who": "zara", "do": "walk", "to": [640, 600] },
    { "at": 2.5, "who": "zara", "say": "audio/l1.wav", "emotion": "happy", "gesture": "wave", "look": "camera" },
    { "after": "prev", "who": "zara", "emotion": [["confused", 0.7], ["sad", 0.3]], "gesture": "shrug" } ] }
```
`compile(script) -> { poseAt(id, t):Pose, length }`. Autopilot (`seed` se): blink (2-6 s, aur har bade sar ke mudne par), saccade (0.3-1 s chhoti nazar ki chhalang), saans, idle weight shift har 4-7 s, bolte hue stressed words par haath/sar ki chhoti "beat", dusre ki baat par sun-ne wale ki nod. Priority: script > autopilot.
- [ ] Test: same script do dafa → har `t` par same Pose (deterministic).
- [ ] Test: 60 s idle mein blinks 10-30, koi do blink 1.5 s se kam faasle par nahi.
- [ ] Test: emotion change 0.25-0.4 s mein ease ho (kabhi 1 frame mein jump nahi).
- [ ] Commit.

### Phase 5 — QA aur hero film

### Task 11: QA tool
**Files:** `tools/qa.js`, `tools/strip.py`, `tests/qa.test.js`
**Interfaces:** `node tools/qa.js <project>` → JSON report: bone length drift, foot slide, hand inside head/body (bbox overlap with z check), out-of-frame, NaN, seek mismatch (t forward vs random order hash), node count, frame time, viseme/audio offset. Exit 1 if koi error.
- [ ] Test: jaan-boojh kar kharab pose (haddi lambi) → qa error pakde.
- [ ] Commit.

### Task 12: 15 s hero film + gate
**Files:** `examples/hero-15s/` (HyperFrames project, index.html, script.json, audio)
- [ ] Scene: character chal kar aata hai, camera dekh kar ruk kar wave, ek Urdu line khushi se, phir sawal par confused + shrug, aakhir mein hans kar thumbs-up. (Isi mein sab 10 kasautiyan aati hain.)
- [ ] `qa.js` 0 errors; `strip.py` frame strip; main har frame dekhta hoon.
- [ ] Render 720p. **Gate:** aap ki rating ≥ 8/10, warna kami wale task dobara.
- [ ] Commit.

### Task 13: Skill package
**Files:** `~/.claude/skills/character-studio/SKILL.md` (chhota: kab use karna, workflow, rules), `references/face.md, hands.md, lipsync.md, acting.md, qa.md`, `engine/`, `tools/`, `templates/hyperframes/`; `character-animation/SKILL.md` mein ek line: "nayi detail wali characters ke liye character-studio".
- [ ] `writing-skills` skill ke tareeqe se test: ek fresh subagent ko sirf skill de kar "Zara ko 10 s mein hairaan ho kar bolte dikhao" — output scorecard par check.
- [ ] TOOLS_PERFORMANCE.md line, memory update, commit.

### Phase 6 (baad mein) — Multi-character upgrade

### Task 14+: (alag plan, Phase 5 approve hone ke baad)
- Character instances: har ek apna `id`, `seed`, autopilot; ek scene mein 2-5.
- Behaviour layer: har character ka chhota state machine (idle / talk / listen / walk / react), "look-at" target dusra character, baat ki baari (turn-taking), takraana nahi (simple avoidance), reaction rules (koi gire to doosra chaunke).
- Depth: z-order by y, saaye, haath se cheez lena dena (prop handoff).
- Doosri skin/characters: spec.json badal kar naya character (larka, buzurg, bachcha, janwar ke liye alag body template).
- Gate: 20 s, do characters ki baat-cheet.

### Optional (aap chahein to): performance capture
Aap webcam par acting record karein, MediaPipe (chehra + haath + jism landmarks, CPU par chalta hai) se Pose banayein. Download aur license check aap ki ijazat se. Is se acting aur bhi asli ho sakti hai.

---

## G. Sach aur hadein

- Yeh 2D cartoon hoga, photoreal nahi. Asli insaan jaisi video sirf AI video tools se, aur unmein control/consistency nahi.
- Is laptop par ek detailed character ka render andaza: ~15 s clip ke liye 1-3 minute; 3+ characters par zyada (Task 3 aur 11 mein naap kar likhunga).
- Urdu lip-sync phonetic hai: achha hoga, magar har harf 100% nahi; "ma/pa/o/ee" jaisi wazeh awaazein sahi aayengi.
- Ungliyan wide shot mein chhoti hoti hain; asli detail close-up mein dikhegi.
- Waqt: Phase 0-1 ek session, Phase 2-3 do-teen sessions, Phase 4-5 do sessions. Kul ~6-8 sessions, har gate par aap ka review.

## H. Aap se chahiye

1. Phase 0 mein style chunna (A/B/C) aur pehle character ka brief.
2. Reference video/tasveer (agar hai) — sab se faidemand cheez.
3. Task 7 par Rhubarb download ki ijazat.
4. Har gate par rating aur saaf feedback (kya bura laga).
