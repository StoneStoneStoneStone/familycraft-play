# Crop Harvest Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Harvest the FamilyCraft way. The sickle (7 tiers) cuts a row of corn or water spinach. Carrot and tomato are picked by hand. The first find of each crop lifts it overhead and shows a teaching card. Special fertiliser can grow a giant carrot, which is pulled out with a gold-zone bar that gets easier when friends help. Apple trees are shaken for fruit.

**Architecture:** Crop data (`CROPS` in `engine/world/farm.js`) gains `cut`, `part`, `vitamin` and `giant`. The sickle is a new tool line, built like the watering-can tiers in `engine/items/items.js`, with a code-made held mesh in `engine/entity/character.js`. New UI lives in two new files: `engine/ui/card-popup.js` (first-find card) and `engine/ui/pull-bar.js` (giant pull bar). Both use the real dialog kit `img/ui/dlg/*` the same way `css/npc.css` does, with CSS in `css/harvest.css`. Fruit trees are a small module, `engine/world/fruit-trees.js`, driven by the home room's night clock from `engine/world/regrow.js`. Every number lives in `TUNING.harvest` / `TUNING.fruitTree`, and admin.html shows them through its existing auto-rows.

**Tech Stack:** Vanilla ES modules and three.js. Tests use puppeteer-core against `node serve.mjs` (port 8787), the same pattern as `tests/crops.test.mjs`. Art comes from GPT through codex (`gen.sh`, chroma green, then keyed).

**Spec:** `docs/superpowers/specs/2026-12-16-crop-harvest-design.md` (copy of the agreed `design/harvest/HARVEST-SPEC.md`). Decision page: https://claude.ai/artifact/AM7KgMKMjxDiGAgofJqVo5

## Global Constraints
- Player text is TH + EN through `i18n` keys.
- Landscape only; QA at 844x390.
- No purple.
- All player-facing pictures (icons, card frames, bar, giant crop picture) are GPT images. No SVG or line icons.
- Buttons, titles and panels use the real `img/ui/dlg` kit (`btn-primary.svg` + `next-arrow.svg`, `name-plate.svg`, `panel-v2.svg` + `paper-tile.svg`), never CSS pills.
- Every new number goes into `engine/data/tuning.js` and shows in admin.html (TH label in `TUNE_TH`).
- Sickle cells per swing: `[1,2,3,4,6,9,15]` for wood, stone, iron, copper, silver, gold, diamond (the same tier order as `TOOL_TIERS`).
- Giant chance: `.005` plain, `.03` with fertiliser. Giant yield: `5`. Bar: `lapSec 1.4`, `zoneMin .10`, `zoneMax .25`, 1–2 zones, `coopWidth [.20,.40,.60,.75]`, `missStamina 8`. Fertiliser lasts `rounds 1`.
- Tool motion: keyed Blender FC clips, checked frame by frame before showing the owner.
- The smiling face appears on giant crops only.
- Work only in worktree `fc-harvest-build` (branch `harvest-build`, from origin/main 443a718). Never touch `familycraft-play`.

## Review Focus
1. **Old saves with ripe sickle crops and no sickle** (including island v6 wild corn): the player must still be able to harvest. Every save gets one wood sickle the first time it loads after this change (Task 1 test `oldSaveGetsSickle`).
2. **Sickle row across mixed cells** (an unripe crop, a hand crop or a wild cell in the row): cut only the ripe sickle-group cells, and leave the others untouched (Task 1 test `rowSkipsOthers`).
3. **A giant crop when the farmer leaves mid-pull, or a guest pulls it:** the crop must never vanish or duplicate. Only the room owner resolves the pull and shares it once (Task 3 test `guestPullOnce`).
4. **The first-find card while another panel is open** (craft, NPC talk, fishing): the card waits until that panel closes, and it shows once per device (Task 2 test `cardQueuesBehindPanel`).
5. **Shaking a fruit tree that has no fruit, or shaking it with an axe:** an empty tree gives a small "no fruit yet" hint and no drop. An axe still chops (Task 4 test `axeStillChops`).

---

### Task 1: Crop groups + the sickle (7 tiers)

**Files:**
- Modify: `engine/world/farm.js` (CROPS fields)
- Modify: `engine/items/items.js` (sickle line + recipes, after the can tiers)
- Modify: `engine/entity/character.js` (held mesh `sickle`, `GRIP.sickle`)
- Modify: `engine/entity/player.js` (`harvest`, `use`, new `cutRow`)
- Modify: `engine/data/tuning.js`, `admin.html` (`harvest.sickleCells`, TH labels)
- Modify: `engine/core/i18n.js` (sickle names, `need_sickle`)
- Create: `img/items/sickle_{wood,stone,iron,copper,silver,gold,diamond}.png` (GPT, 7 icons in the `can_*` icon style)
- Test: `tests/harvest-sickle.test.mjs`

**Interfaces:**
- Produces: `CROPS[id].cut: 'sickle'|'hand'` (corn, waterspinach → sickle; carrot, tomato → hand). Item ids `sickle` (the wood tier, like `can`) and `sickle_<mat>`, each with `{ line:'sickle', harvest:'sickle', mat, tier, dur }`. `player.cutRow(c: crop) -> number` (cells cut). `player.harvest(c, opts?: { quiet?: boolean })` unchanged for one cell.

- [ ] **Step 1: Write the failing test** `tests/harvest-sickle.test.mjs` (copy the boot block of `tests/crops.test.mjs`). Checks:
  - `groups`: `CROPS.corn.cut==='sickle' && CROPS.waterspinach.cut==='sickle' && CROPS.carrot.cut==='hand' && CROPS.tomato.cut==='hand'`
  - `tiers`: `['sickle','sickle_stone',…,'sickle_diamond'].map(id=>TUNING.harvest.sickleCells[ITEMS[id].tier])` deep-equals `[1,2,3,4,6,9,15]`
  - `recipe`: `RECIPES.some(r=>r.out==='sickle' && r.need.planks===3)`
  - `rowCut`: 6 ripe corn in a line in front of the player, holding `sickle_iron` → `P.use()` leaves exactly 3 cut (stage -1 or wild stage 1), cut nearest first along the facing direction
  - `rowSkipsOthers`: the row is ripe corn, unripe corn, ripe carrot, ripe corn → the diamond sickle cuts only the 2 ripe corn
  - `needSickle`: empty hand on ripe corn → no drop, `hud` says the `need_sickle` text
  - `buttonIcon`: aiming at a ripe carrot, the big use button shows the hand icon; at ripe corn, the held sickle's icon
  - `handPick`: empty hand on a ripe carrot → drops `carrot` (and `seeds`), exactly as before
  - `oldSaveGetsSickle`: load a save without any sickle → the inventory holds `sickle` once; reload → still once (flag `gotSickle` in the save)
- [ ] **Step 2: Run** `node serve.mjs &` then `node tests/harvest-sickle.test.mjs`. Expected: FAIL (`groups` false).
- [ ] **Step 3: Implement.**
  - CROPS: add `cut`.
  - items.js: a sickle line mirroring the can loop, using `TOOL_TIERS` for `dur`. Wood recipe `{planks:3}`, others `{planks:2, [mat]:2}`.
  - tuning: `harvest: { sickleCells:[1,2,3,4,6,9,15] }`.
  - player.js `use()`: on a ripe crop, if `cut==='sickle'`, then with a sickle held call `cutRow`, otherwise `say(need_sickle)` + `nope()`; hand crops call `harvest` as now.
  - `cutRow` walks cells from the target along the nearest axis of `this.face` (up to `sickleCells[tier]`, same y). It harvests each ripe `cut==='sickle'` crop with `quiet:true` and skips the rest. Then one sound/particle burst, `wearTool()` once, and `beginSwing({type:'mine', kind:'tap'})`.
  - Start kit and old saves: add `sickle` to the starter kit where `can` is given, and once per save behind `saved.gotSickle`.
  - Held mesh: a code-made curved blade like the hoe in `character.js:127` (handle `T.H`, blade `T.A` recoloured per material through the existing material swap).
  - Icons: write `design/harvest/prompts/icon-sickle-<mat>.txt` matching the can icons and run codex `gen.sh`. Key out the green, save 7 PNGs to `img/items/`, and add the ids to `PAINTED` in hud.js.
- [ ] **Step 4: Swing motion.** First try the existing `FC_Tap` clip with the sickle held. Screenshot 6 frames through the swing at 844x390 and zoom-check that the blade passes low in front over the row. If it reads wrong, key `FC_Sickle` in Blender, the same way as `FC_Hoe` (export into the clip list at `kayanim.js:29`), and check again frame by frame.
- [ ] **Step 5: Run** `node tests/harvest-sickle.test.mjs` and `node tests/crops.test.mjs`. Expected: all checks true.
- [ ] **Step 6: Commit** `feat(harvest): sickle tiers cut a row of corn/water spinach; carrot and tomato picked by hand`

### Task 2: First-find lift + teaching card

**Files:**
- Modify: `engine/world/farm.js` (CROPS `part`, `vitamin`; text in i18n)
- Create: `engine/ui/card-popup.js`, `css/harvest.css` (linked from game.html)
- Create: `img/cards/frame-oak.png`, `img/cards/frame-gold.png` (GPT blank frames from `design/harvest/gen/card-a.png` / `card-gold.png`: no text baked in, sprout badge), `img/cards/crop-{carrot,tomato,corn,waterspinach,carrot-giant}.png` (GPT crop pictures; the giant has the smiling face)
- Modify: `engine/entity/player.js` (`harvest` first-find path), `engine/ui/hud.js` (`cropCard` → popup)
- Modify: `engine/data/cards.js` usage only (ids `crop_<id>`, `crop_<id>_giant`)
- Test: `tests/harvest-card.test.mjs`

**Interfaces:**
- Consumes: `CROPS[id]` with `realDays`, `fact`.
- Produces: `CROPS[id].part: 'root'|'fruit'|'leafstem'|'seed'`, `CROPS[id].vitamin: string` (carrot `'A'`, tomato `'C'`, corn `'B1'`, waterspinach `'A'`). `cardPopup.show(id: string, { giant?: boolean }) -> Promise<void>` resolves when the player presses "Put in the book" / "เก็บเข้าสมุด". `cardPopup.busy(): boolean`.

- [ ] **Step 1: Write the failing test.** Checks:
  - `firstLift`: the first harvest of a carrot sets `P.action.type==='raise'` for about `TUNING.harvest.liftSec` (.8)
  - `popup`: the popup then opens with the TH name, part, `75` days, vitamin `A` and the `fact.th` text
  - `kit`: the popup's title computed `border-image-source` contains `name-plate.svg` and the button's contains `btn-primary.svg`
  - `owned`: pressing the button → `cards.has('crop_carrot')`; a second carrot harvest → no lift and no popup
  - `giantGold`: `cardPopup.show('carrot',{giant:true})` uses `frame-gold.png`
  - `cardQueuesBehindPanel`: with the craft panel open the popup waits, and it shows after the panel closes
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - In `harvest()`, replace the `learnedCrops` say-box with: `beginSwing({type:'raise', deg:150})` for `liftSec`, a 3-note fanfare (`g.sound.play('fanfare')`, reusing an existing jingle if one exists), then `cardPopup.show`. Keep `learnedCrops` for old saves, and also `cards.own('crop_'+id)`.
  - Layout: copy it from `design/harvest/card.html` (the card on the left, the fact panel and button on the right), which the owner approved.
  - Add `harvest.liftSec: .8` to tuning.
- [ ] **Step 4: Zoom-check** screenshots of the popup for all 4 crops plus the giant at 844x390: no clipped or overlapping text, and Thai fits in each slot.
- [ ] **Step 5: Run** the card test, the sickle test and crops.test.mjs. Expected: PASS.
- [ ] **Step 6: Commit** `feat(harvest): first-find lift and teaching card popup`

### Task 3: Special fertiliser, giant carrot, pull bar, co-op

**Files:**
- Modify: `engine/world/farm.js`: `fert` map (key → rounds left) with save/load; `c.giant` with save/load/share; giant draw (scale `TUNING.harvest.giantScale` 2.2, plus the smiling face on the ripe carrot mesh); the giant roll when a crop ripens
- Modify: `engine/items/items.js` (`fertiliser` item, `farm:'fert'`); `engine/entity/player.js` (`farmUse` fert branch; a giant opens the bar instead of harvesting)
- Create: `engine/ui/pull-bar.js` (bar + marker + zones + helper hands), with styles in `css/harvest.css`
- Create: `img/ui/harvest/bar.png`, `img/ui/harvest/hand.png`, `img/items/fertiliser.png` (GPT). The marker is `img/items/<crop>.png`.
- Modify: `engine/net/net.js` (`farm` message carries `gi:1`; new `pull` message `{x,y,z,on}`; the owner resolves)
- Modify: trade boat shop: `fertiliser` sold at `TUNING.harvest.fertiliser.price` (3 coins)
- Modify: `engine/data/tuning.js`, `admin.html`
- Test: `tests/harvest-giant.test.mjs` (logic in puppeteer; zones as a pure function, so they are tested without the clock)

**Interfaces:**
- Produces:
  - `CROPS[id].giant: boolean` (carrot only)
  - `farm.fertilise(x,y,z) -> boolean`
  - `farm.rollGiant(c) -> boolean` (owner only, called once when the crop ripens; chance `giantChanceFert` if the plot is fertilised, else `giantChance`; fertiliser rounds -1 when the crop is harvested)
  - `pullZones(rand: () => number, helpers: number) -> Array<[start,end]>` (pure, exported from pull-bar.js)
  - `pullBar.open(crop) / close()`
  - `farm.pullOut(c, by: peerId)` (owner: spawns `giantYield` of `give`, a gold card for the first giant, removes the crop, shares)
- Zones algorithm (`pullZones`): count = 1 or 2 (50/50); each width = `zoneMin + rand*(zoneMax-zoneMin)`; with helpers ≥1 the width becomes `coopWidth[min(helpers,4)-1]` total, split across the zones; centres are random in [w/2, 1-w/2] and do not overlap.

- [ ] **Step 1: Write the failing test.** Checks:
  - `fertSack`: using `fertiliser` on farmland → `farm.fert.get(key)===1`, and the fleck mesh shows
  - `chance`: with `Math.random` stubbed to `.02`, a fertilised carrot that ripens → `c.giant===true`; unfertilised → false; corn → never giant
  - `zones`: `pullZones(seeded, 1)` gives 1–2 zones, each .10–.25 wide; with 2, 3 and 4 helpers the total width is .40/.60/.75 (±.001)
  - `miss`: tapping outside gold → stamina -8, the crop stays, the bar stays open
  - `hit`: tapping inside gold → 5 carrots drop, the crop is gone, the gold card fires the first time
  - `guestPullOnce`: simulate a guest `pull` hit and the owner's own hit in the same tick → exactly 5 carrots
  - `saveGiant`: save/load keeps `giant` and `fert`
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement** the files and interfaces above.
  - The marker sweeps on a sine of `lapSec`. A tap is the use button while the bar is open.
  - Helpers = other players within 3 cells whose bar is open on the same crop (from `pull` messages).
  - Sounds: an "oomph" on press, a "pop" plus dirt burst and `cam.shake` on hit, a "boing" plus a small stagger on miss. Reuse existing sounds first and add new ones only if none fit.
  - The fertiliser flecks are a baked mesh of tiny vertex-coloured boxes on the plot top (no new texture).
- [ ] **Step 4: Zoom-check** the bar at 844x390 for 1 player and for 4 helpers (the gold must look clearly wider), and the giant carrot in the field.
- [ ] **Step 5: Run** this test, the Task 1–2 tests and crops.test.mjs. Expected: PASS.
- [ ] **Step 6: Commit** `feat(harvest): special fertiliser, giant carrot and the co-op pull bar`

### Task 4: Shake apple trees

**Files:**
- Create: `engine/world/fruit-trees.js` (`FruitTrees` class)
- Modify: `engine/world/voxel.js` (block `fruit_leaves`: leaves with red apple cubes in the code texture; the `leaves` 20% apple drop stays)
- Modify: `engine/rooms/home.js`: pick `TUNING.fruitTree.count` (3) trees from `islandTrees()` by a fixed seed; build them with `fruit_leaves` on top; tick `regrow` at sunrise with the same `crossed()` check
- Modify: `engine/entity/player.js` (`use()`: a `log` target belonging to a fruit tree, not holding an axe → `fruitTrees.shake`)
- Modify: tuning + admin (`fruitTree.count`, `fruitTree.regrowNights 2`, `fruitTree.apples 3`)
- Test: `tests/fruit-trees.test.mjs`

**Interfaces:**
- Produces: `fruitTrees.shake(x,y,z) -> number` (apples dropped, 0 if none); `fruitTrees.save()/load(s)`; net: reuse the `blk` messages for the leaf swap, so guests see the fruit go.

- [ ] **Step 1: Write the failing test.** Checks:
  - `shake`: an empty hand on a fruit-tree trunk → 3 `apple` drops that roll toward the player (the magnet), and the `fruit_leaves` turn into `leaves`
  - `emptyHint`: shaking again → 0 drops, and the hint `tree_no_fruit` shows
  - `regrow`: after 2 sunrises the fruit is back
  - `axeStillChops`: holding an axe on the trunk chops as before
  - `save`: picked state survives save/load
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement.** The shake is a short trunk wobble (the same `wobble` look as a dig chop) plus leaf particles and the `harvest` rustle sound.
- [ ] **Step 4: Run** this test and `tests/regrow.test.mjs`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(harvest): shake apple trees for fruit that grows back`

### Task 5: Whole check + owner review page
- [ ] Run every `tests/*.test.mjs` the touched files affect: crops, regrow, quest, trade/boat, the fishing-coop net tests, plus the 4 new ones. All pass.
- [ ] Play it once in the browser at 844x390: cut a corn row with each of 2 tiers, pick a carrot (lift + card), fertilise and force a giant (`?debug`), pull it, shake a tree. Zoom-check screenshots.
- [ ] Two-device check (two tabs, `fishing-coop.test.mjs` style): a helper widens the gold, and one giant gives one yield.
- [ ] Send the screenshots to the owner. Do not merge into main or deploy until they say so. Hand-over note goes to the shared notes folder.
