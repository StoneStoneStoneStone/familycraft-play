# Crop Harvest Implementation Plan (rev 2, after GPT + Claude review)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Harvest the FamilyCraft way. The sickle (7 tiers) cuts a row of corn or water spinach. Carrot and tomato are picked by hand. The first find of each crop lifts it overhead and shows a teaching card. Special fertiliser can grow a giant carrot, which is pulled out with a gold-zone bar that gets easier when friends help. Apple trees are shaken for fruit.

**Architecture:** One resolver, `harvestAction(player)`, decides what the big main button does when it is aimed at a crop or tree. The button picture, touch input, `use()` and both dig paths all ask it, so no path can skip the sickle or the giant bar. Every harvest that creates produce (row cut, hand pick, giant pull, tree shake) is **host-authoritative**: a guest sends a request, the host checks it and resolves each cell once, then spawns drops addressed to the harvester. Addressed drops fly to that player whatever the distance, and only that player picks them up. New UI: `engine/ui/card-popup.js`, `engine/ui/pull-bar.js` and `css/harvest.css`, built from the real `img/ui/dlg` kit.

**Tech Stack:** Vanilla ES modules and three.js. Tests use puppeteer-core against `node serve.mjs` (port 8787), following `tests/crops.test.mjs`; two-page co-op tests follow `tests/fishing-coop.test.mjs`. Art: GPT through codex `gen.sh` (source and prompts in worktree `fc-harvest-design/design/harvest/`; finished PNGs are committed under `img/`).

**Spec:** `docs/superpowers/specs/2026-12-16-crop-harvest-design.md`. Decision page: https://claude.ai/artifact/AM7KgMKMjxDiGAgofJqVo5

## Global Constraints
- Player text is TH + EN in the word tables in `engine/ui/hud.js` (where `crop_days` lives).
- Landscape only; QA at 844x390 and at a smaller landscape size with XL buttons.
- No purple.
- Pictures (icons, button faces, card frames, bar, giant crop) are GPT images. No SVG or line icons.
- Buttons, titles and panels use the real `img/ui/dlg` kit (`btn-primary.svg` + `next-arrow.svg`, `name-plate.svg`, `panel-v2.svg` + `paper-tile.svg`).
- New numbers go into `engine/data/tuning.js` and admin.html, with TH labels in `TUNE_TH`. Probabilities use step .001; counts use step 1.
- Values from the spec:
  - Sickle cells `[1,2,3,4,6,9,15]` (wood..diamond)
  - Giant chance `.005` plain, `.03` fertilised; giant yield `5`
  - Bar `lapSec 1.4`, zones 1–2, each `.10–.25` wide, miss costs `8` stamina
  - Co-op total gold by players **including yourself** `[.20,.40,.60,.75]`
  - Fertiliser `rounds 1`; lift `.8 s`; hand pull motion `.25–.35 s`
- Tool and hand motion: keyed Blender FC clips, registered in `SWING_CLIP_OK` (`engine/net/net.js:39`), checked frame by frame.
- The smiling face appears on giant crops only.
- Block ids are appended, never inserted (saves store numeric ids).
- Work only in worktree `fc-harvest-build` (branch `harvest-build`). Never touch `familycraft-play`. Merge and deploy only on the owner's word.

## Proposed defaults the owner confirms before Task 1
These are not in the spec. Each will be a TUNING value, so it can change later.
- **Sickle:** corn and water spinach need it. Everyone gets one wood sickle, including old saves. Recipes and durability are the same as the watering cans.
- **Fertiliser:** always sold on the trading boat (not part of the random 3 daily), 3 coins a sack.
- **Giant:** 2.2x size. A helper counts within 3 cells and only while their own bar is open on the same crop. Whoever starts the pull gets the 5 carrots.
- **Apple trees:** 3 trees, 3 apples per shake, fruit regrows after 2 nights.
- **Cards:** crops already learned in old saves count as owned silently (no popup). The first giant gives the gold card, and the ordinary card too if it's missing.

## Review Focus
1. **Two children harvesting the same cells or tree at once:** exactly one reward (Tasks 0, 1, 4: `raceOnce` tests).
2. **Old saves:** wild corn, a full bag when the free sickle is given, numeric block ids, old admin recipe data (Tasks 1 and 4 migration tests).
3. **The pull bar with a 4–6 year old:** a visible cancel button, walking away closes it, no stamina left still lets them try (min 0), repeat taps within 150 ms are ignored (Task 3 `kidSafe`).
4. **The diamond sickle cuts 15 cells:** every produce reaches the cutter. A full bag leaves the rest on the ground as normal drops (Task 1 `farRow`, `fullBag`).
5. **First finds from a mixed row:** each new crop shows its own lift and card one after another; none overwrites another (Task 2 `queue`).

---

### Task 0: One harvest resolver, addressed drops, host requests

**Files:**
- Create: `engine/world/harvest.js`
- Modify:
  - `engine/entity/player.js` (`use`, `dig` at 248, charged area dig at 169–179, `harvest`)
  - `engine/ui/hud.js:120` (main button kind)
  - `engine/entity/things.js` (drops `to`)
  - `engine/net/net.js` (`reap` message)
  - `engine/world/farm.js` (protect giant plots)
- Create: `img/ui/b/sickle.png` (GPT, the same series as the other `img/ui/b/` button faces)
- Test: `tests/harvest-core.test.mjs`

**Interfaces:**
- Produces:
  - `harvestAction(player) -> { kind: 'sickle'|'hand'|'giant'|'shake'|'need_sickle'|null, cells?, tree? }` (`cells` and `tree` are target coordinates)
  - `game.reap(req: { kind, cells:[[x,y,z]], tree?, by: peerId })`: on the host it resolves; on a guest it sends `{k:'reap', ...}` to the host
  - `drops.spawn(id, x, y, z, { n, to: peerId })`: the drop flies to `to` with no magnet limit, and only `to` may pick it up. Without `to` it behaves as today.
  - Main button kinds `'sickle'` and `'hand'` when `harvestAction` says so. Both act once per press (`mainUses`).
  - Charged area digs and `breakBlock` skip any cell that holds a crop the resolver would gate (an unripe-giant or giant plot), so a giant cannot be destroyed by digging around it.

- [ ] **Step 1: Write the failing test.** Checks:
  - `resolver`: ripe carrot + empty hand → `hand`; ripe corn + sickle → `sickle`; ripe corn + hand → `need_sickle`; giant carrot → `giant`
  - `allPaths`: holding a pickaxe on ripe corn, both `dig()` and `use()` refuse (no drop), and a charged area dig does not harvest crops
  - `button`: `$('bMine').dataset.kind` is `hand` at a ripe carrot and `sickle` at ripe corn with a sickle held
  - `addressed`: `drops.spawn('carrot',…,{to:'peerB'})` is never picked up by the local player (peer A) and flies toward B's position
  - `raceOnce`: the host receives two `reap` requests for the same cell in one tick → exactly one set of drops
- [ ] **Step 2: Run** `node serve.mjs &` then `node tests/harvest-core.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.** On a guest, the crop/tree state changes only when the host's `farm`/`blk` messages arrive (no local guess). Drops already sync by `uid`; add `to` to the `drop` message.
- [ ] **Step 4: Run** this test and `tests/crops.test.mjs` (set `TUNING.harvest.giantChance = 0` in that test's setup). Expected: PASS.
- [ ] **Step 5: Commit** `feat(harvest): one resolver for the main button, host-resolved reaping, drops addressed to the harvester`

### Task 1: Crop groups + the sickle (7 tiers) + hand pull motion

**Files:**
- Modify:
  - `engine/world/farm.js` (`CROPS[].cut`)
  - `engine/items/items.js` (sickle line after the can tiers; `restoreSickleRecipes()` modelled on `restoreBoneSwordRecipe` at 86–90, called where that is called in `tuning.js:165`)
  - `engine/entity/character.js` (code-made held mesh, `GRIP.sickle`)
  - `engine/entity/charge.js` (`tool==='sickle'` → clip `FC_Sickle`)
  - `engine/entity/player.js` (actions `reap` and `pick`, harvested at the clip contact)
  - `engine/rooms/home.js:46` (`sickle: 1` in the starter kit)
  - `engine/game.js:82` (the free sickle for old saves, the same route as `newCropSeeds`, behind save flag `gotSickle`, a dropped item when the bag is full)
  - `engine/net/net.js:39` (`FC_Sickle`, `FC_Pick`)
  - `engine/data/tuning.js`, `admin.html`, `hud.js` words (`sickle*`, `need_sickle`)
- Create:
  - `img/items/sickle.png` (wood) and `sickle_{stone,iron,copper,silver,gold,diamond}.png` (GPT). `PAINTED` adds them automatically through `line` + `mat`.
  - `assets/anim/FC_Sickle.glb` and `FC_Pick.glb` (Blender keys, the same tool route as `FC_Hoe`), loaded in `kayanim.js:29`
- Test: `tests/harvest-sickle.test.mjs`

**Interfaces:**
- Consumes: Task 0 `harvestAction`, `game.reap`, `drops.spawn(...,{to})`.
- Produces: `CROPS[id].cut`; items `sickle` (wood, like `can`) and `sickle_<mat>` with `{ tool:'sickle', line:'sickle', mat, tier, dur }`; `sickleCells(item) -> number`.

- [ ] **Step 1: Write the failing test.** Checks:
  - `groups`: corn and waterspinach `'sickle'`, carrot and tomato `'hand'`
  - `tiers`: `[1,2,3,4,6,9,15]` by tier
  - `recipesSurviveAdmin`: apply an old admin `recipes` list without sickles → the 7 sickle recipes are back
  - `rowCut`: 6 ripe corn ahead with `sickle_iron` → 3 cut, nearest first along the facing axis, one durability used
  - `rowSkipsOthers`: a row of ripe corn, unripe corn, ripe carrot, ripe corn → the diamond sickle cuts 2
  - `wildRow`: in a mixed row, wild corn goes back to stage 1, water spinach to stage 2 regrowing, plain corn is gone from `farm.crops`
  - `farRow`: diamond on 15 ripe corn → every produce ends in the cutter's bag
  - `fullBag`: with a full bag the rest stays on the ground as plain drops
  - `oldSaveGetsSickle`: load an old save → one `sickle`; reload → still one; with a full bag it drops beside the player
  - `pickMotion`: an empty hand on a ripe carrot → action `pick`, about .3 s, and the drops appear at its contact frame (not at the press)
  - `guestRow`: a guest's row cut gives the guest the produce and changes the host's farm once
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement** the items, meshes, actions and migration above.
- [ ] **Step 4: Motion.**
  - Key `FC_Sickle`: a low sweep across the front row.
  - Key `FC_Pick`: crouch, twist and pull, .3 s.
  - Export both and load them.
  - Screenshot 6 frames of each at 844x390 and zoom-check: the blade stays low, the hands reach the crop, nothing clips through the head.
- [ ] **Step 5: Art.**
  - 7 sickle icons in the `can_*` style.
  - The `img/ui/b/sickle.png` button face.
  - Key the green and zoom-check each icon at slot size.
- [ ] **Step 6: Run** this test, the Task 0 test and crops.test.mjs. Expected: PASS.
- [ ] **Step 7: Commit** `feat(harvest): sickle tiers cut a row of corn/water spinach; hand pull for carrot and tomato`

### Task 2: First-find lift + teaching card

**Files:**
- Modify: `engine/world/farm.js` (`part`, `vitamin`), `engine/entity/player.js` (`lift` action), `engine/entity/character.js` (`lift` pose holding a copy of the crop mesh overhead; the held tool is hidden during it), `engine/ui/hud.js` (`cropCard` → the queue; words)
- Create: `engine/ui/card-popup.js`, `css/harvest.css` (link from game.html)
- Create:
  - `img/cards/frame-oak.png`, `frame-gold.png` (GPT frames with no text, sprout badge, from approved `card-a.png` / `card-gold.png`)
  - `img/cards/crop-{carrot,tomato,corn,waterspinach,carrot-giant}.png` (GPT; the face on the giant only)
- Modify: `engine/fx/fx.js` (new case `'find'`: a short 3-note rising cue, tones like `pop`)
- Test: `tests/harvest-card.test.mjs`

**Interfaces:**
- Produces:
  - `CROPS[id].part: 'root'|'fruit'|'leafstem'|'seed'`
  - `CROPS[id].vitamin` (carrot `'A'`, tomato `'C'`, corn `'B1'`, waterspinach `'A'`)
  - `discover(id, { giant }) -> void` queues lift + card. It is deduped by card id (`crop_<id>` / `crop_<id>_giant`) and runs only on the harvesting player's device.
  - `cardPopup.show(id, { giant }) -> Promise<void>`
  - `cardPopup.busy()`
- Legacy: on load, every id in `learnedCrops` that is not owned is marked owned silently (`cards.own` without a popup).

- [ ] **Step 1: Write the failing test.** Checks:
  - `firstLift`: the first carrot → action `lift` for `liftSec`, the crop mesh above the head, sound `find`
  - `popup`: the popup shows the TH name, part, 75 days, vitamin A and `fact.th`
  - `kit`: the title uses `name-plate.svg` and the button `btn-primary.svg`
  - `owned`: press the button → `cards.has('crop_carrot')`; a second carrot → no lift and no popup
  - `legacyQuiet`: a save with `learnedCrops:['tomato']` → owned, no popup
  - `queue`: one diamond-row cut finding corn first, and a carrot right after → two lift+card sequences in order
  - `cardQueuesBehindPanel`: with the craft panel open, the card waits
  - `giantGold`: the giant uses `frame-gold.png`
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement.** The popup layout copies the approved `fc-harvest-design/design/harvest/card.html`. While the popup is open, input is captured (no movement or swings underneath).
- [ ] **Step 4: Zoom-check** the popup for 4 crops plus the giant, in TH and EN, at 844x390 and the small landscape size.
- [ ] **Step 5: Run** the card test plus Tasks 0–1 and crops.test.mjs. Expected: PASS.
- [ ] **Step 6: Commit** `feat(harvest): first-find lift and teaching card popup`

### Task 3: Special fertiliser, giant carrot, co-op pull bar

**Files:**
- Modify:
  - `engine/world/farm.js`:
    - `fert` map (plot key → rounds) and `c.giant`
    - Both in save/load, appended so the optional 7th regrowing field stays where it is
    - Both in snapshot and `farm` messages (`fr`, `gi`)
    - Cleared when the soil or crop is removed
    - Giant draw at `giantScale` with the face
  - `engine/items/items.js` (`fertiliser`, `farm:'fert'`), `engine/ui/hud.js` (`PAINTED.add('fertiliser')`)
  - `engine/world/trade-day.js` + `engine/rooms/trade-shop.js`: fertiliser is always on offer, priced from `TUNING.harvest.fertiliser.price`; a guest's purchase goes through the existing shop route
  - `engine/net/net.js`: `fert` request (host applies it, the sack is used only on success) and the pull session messages below
- Create: `engine/ui/pull-bar.js` + styles in `css/harvest.css`
- Create: `img/ui/harvest/bar.png`, `hand.png`, `cancel.png`, `img/items/fertiliser.png`, `img/cards/` giant picture (from Task 2) (GPT)
- Test: `tests/harvest-giant.test.mjs`, `tests/harvest-giant-coop.test.mjs` (two pages)

**Interfaces:**
- Produces:
  - `farm.fertilise(x,y,z) -> boolean` (host only)
  - `farm.rollGiant(c)`: host only, once when the crop ripens, carrot only; fertiliser rounds -1 when that crop is harvested or pulled
  - `pullZones(rand, players) -> [[start,end],…]`: pure, exported. `players` counts **everyone pulling, yourself included**. 1 player: 1–2 zones, each `zoneMin..zoneMax`. 2+ players: total width `coopWidth[min(players,4)-1]`, split over the zones. Placement walks left to right with random gaps, so it never retries forever.
  - Pull session, host-authoritative:
    - A pull starts with `{k:'pullOpen', id, x,y,z, by}`.
    - The host keeps `session = { id, t0, zones, players:Set }` and broadcasts `{k:'pull', id, t0, zones, players}` whenever players join or leave.
    - Every bar draws the marker from the host `t0` (`lapSec`).
    - A press sends `{k:'pullHit', id, at}`; the host checks the marker position at `at` against the zones. A hit resolves once (5 `give` addressed to the starter, the gold card on that device); a miss costs that presser 8 stamina (min 0).
    - Leaving (cancel, more than 3 cells away, disconnect) removes you from `players`.
  - `pullBar.open(session) / close()`

- [ ] **Step 1: Write the failing test.** Checks:
  - `fertSack`: one sack used, rounds 1, flecks shown; using it again on the same plot uses no sack
  - `chance`: with random stubbed to .02, a fertilised carrot → giant; unfertilised → not; corn → never
  - `zones`: 1 player → 1–2 zones, each .10–.25; 2/3/4 players → total .40/.60/.75 (±.001); `players=9` → .75
  - `miss`: stamina -8, the crop stays, the bar stays
  - `hit`: 5 carrots in the starter's bag, the crop is gone
  - `kidSafe`:
    - the cancel button closes the bar
    - walking 3 cells away closes it
    - at 0 stamina you can still press
    - two taps within 150 ms count as one
  - `digProtected`: a charged shovel area dig next to the giant leaves it and its soil
  - `saveGiant`: save/load keeps `giant` and `fert`
  - (coop file) `widerTogether`: page B opens the bar on A's giant → both bars show .40 gold. `raceOnce`: A and B hit in the same tick → one yield. `leaveShrinks`: B closes → back to 1 player.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Sounds: "oomph" on press (`hit-soft` pitched low), "pop" + dirt burst + `cam.shake` on a hit (`crit-pop`), "boing" + a small stagger on a miss (new tone case `'boing'`).
- [ ] **Step 4: Zoom-check** the bar for 1 and 4 players (the gold clearly wider) and the giant in the field, at both screen sizes.
- [ ] **Step 5: Run** both tests plus Tasks 0–2 and crops.test.mjs. Expected: PASS.
- [ ] **Step 6: Commit** `feat(harvest): special fertiliser, giant carrot and the co-op pull bar`

### Task 4: Shake apple trees

**Files:**
- Create: `engine/world/fruit-trees.js` (`FruitTrees`: tree ids, `ripe`, nights left; save/load/snapshot)
- Modify:
  - `engine/world/voxel.js`: **append** block `fruit_leaves` at the end of `BLOCKS` (leaves with red apple cubes, same hardness and drop as `leaves`)
  - `engine/rooms/home.js`:
    - pick `fruitTree.count` trees from `islandTrees()` by a fixed seed
    - on load, convert those crowns once if they are still intact (flag `fruitTreesV1` in the save; a felled tree is skipped and becomes fruit when it regrows)
    - tick at sunrise with `crossed()`
  - `engine/world/regrow.js` (a regrown fruit tree gets `fruit_leaves`)
  - `engine/net/net.js` (`shake` goes to the host through `game.reap` kind `shake`; the fruit state is in the snapshot)
- Test: `tests/fruit-trees.test.mjs` (plus a two-page `raceOnce` check)

**Interfaces:**
- Consumes: Task 0 `harvestAction` (`shake` when aiming at a fruit-tree trunk with anything but an axe) and `game.reap`.
- Produces: `fruitTrees.shake(treeId, by) -> number` (host).

- [ ] **Step 1: Write the failing test.** Checks:
  - `idsStable`: every pre-existing block keeps its numeric id
  - `migrate`: an old island save gets 3 fruit trees once; reload → no second conversion
  - `shake`: 3 apples addressed to the shaker; `fruit_leaves` → `leaves`
  - `emptyHint`: shaking again → 0 apples and hint `tree_no_fruit`
  - `regrow`: after 2 sunrises the fruit is back
  - `axeStillChops`
  - `raceOnce`: two players shake together → 3 apples total
  - `lateJoin`: a guest joining after a shake sees the bare tree
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement.** The shake shows as the trunk wobble (like a dig chop), leaf particles and the `harvest` rustle.
- [ ] **Step 4: Run** this test, `tests/regrow.test.mjs` and `tests/island-v6-migrate.test.mjs`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(harvest): shake apple trees, host-resolved, fruit grows back`

### Task 5: Whole check + owner review
- [ ] Run the 6 new test files plus crops, regrow, quest, boat, trade, fishing-coop, island-v6-migrate and engine. All pass.
- [ ] Play once at 844x390, TH and EN:
  - cut a corn row with 2 tiers
  - pick a carrot (pull motion → lift → card)
  - fertilise and force a giant (`?debug`), pull it alone and with a second tab
  - shake a tree
  - Zoom-check every screenshot.
- [ ] Send the pictures to the owner and write the hand-over note in the shared notes folder. No merge or deploy until the owner says so.
