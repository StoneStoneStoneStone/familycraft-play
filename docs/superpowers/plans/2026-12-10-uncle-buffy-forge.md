# Uncle Buffy + item levels (playable-first) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Swords, tools and the watering can get levels Lv0–7, which Uncle Buffy raises at a forge stall on the volcano shoulder (Refine · Upgrade · Repair, three hammer taps, chance, luck ore, miss rule Y).

**Architecture:** The level lives on the bag slot (`{id, n, d?, lv?}`); `id` is always the base item (`sword`, `pickaxe`, `axe`, `shovel`, `hoe`, `can`). One pure module turns `(id, lv)` into stats and a *visual id* (the old tier id, e.g. sword Lv3 → `sword_iron`), so meshes, painted icons, `tierTint` and the network `h` field keep working unchanged. Forge rules are a second pure module; the forge screen is a DOM overlay opened from the NPC talk card, like the trade shop.

**Tech Stack:** plain ES modules + three.js, DOM/CSS overlays, node tests (`node tests/x.test.mjs`, three stubbed via `registerHooks` as in `tests/gear.test.mjs`).

**Spec:** `familycraft-home/upgrade-system/SPEC.md` (rev 3), `FORGE-SCREEN.md` (Claude review numbers override the Codex ones), `ITEM-CARD.md`, `SMITH3.md`, `wardrobe/MATERIAL-LOOKS.md`; missing list `upgrade-system/MISSING.md`.

## Global Constraints
- Landscape 844×390; touch targets ≥ 44 px; Thai above English in every label; Mitr / Fredoka / Prompt.
- Ink `#3A1F08`, Cream `#F5E6D3`, Paper `#FFF8EC`, Sun `#FFC94D`, Oak `#B57A4E`, basalt `#302D2B/#53504A`. No purple anywhere; drawn icons, no emoji.
- Diamond sword grip `#184B52`, wrap `#2AA69B` (replaces the purple in `MATS.diamond`).
- Every new number lives in `TUNING.upgrade` / `TUNING.forge` and shows in `admin.html`.
- Crafting, chests and monster drops give Lv0 only. Never lose or downgrade an item.
- Ladder `['plain','wood','stone','iron','copper','silver','gold','diamond']`, index = level.
- Scope of this plan: swords (incl. `sword_bone`), pickaxe, axe, shovel, hoe, can. Gear forging waits until worn gear gives stats in play (`currentWear()` returns `{}` today).

## Review Focus
1. A v1 save (`sword_gold`, bare `pickaxe` = stone, `can` = wood) loads with identical ATK/dig/uses/charge → Task 1 test `legacy power is identical`.
2. A save already migrated is never migrated twice (bare `sword` would become Lv1 again) → Task 1 test `v2 save untouched`.
3. Entering the dungeon/skull rooms and coming back keeps `lv` and `d` → Task 1 test `room copy keeps lv`.
4. Closing the forge after tap 1 or 2 costs nothing and keeps pity → Task 4 test `cancel before tap 3`.
5. A cracked Lv1+ item in hand does nothing (no dig, no water, hand damage) but stays in the bag → Task 2 test `cracked is inert`.

---

### Task 1: Item levels, migration and the Lv0 recipes

**Files:**
- Create: `engine/items/levels.js`
- Modify: `engine/items/items.js` (Inventory constructor/add/save/wear, `item` getter, RECIPES, MATS.diamond, `MATS.plain`), `engine/game.js:62-68,127` (migrate + `invV: 2`), `engine/rooms/home.js:38-40` (starter kit), `engine/entity/things.js` (drop carries `lv`), `engine/net/net.js:189` (drop msg forwards `lv`), `engine/entity/charge.js:7`, `engine/entity/player.js:377` (`?kit`)
- Test: `tests/levels.test.mjs`

**Interfaces — Produces (from `engine/items/levels.js`):**
- `LADDER: string[]` (8 materials above)
- `LEVELLED: Set<string>` = `sword, sword_bone, pickaxe, axe, shovel, hoe, can`
- `LEGACY_TIER: Record<string,[string,number]>` — exact table SPEC §3 (`sword`→[sword,1] only for v1 saves, `sword_stone`→2 … `sword_diamond`→7, `<tool>_wood`→1, bare tool→2, `<tool>_iron…_diamond`→3…7, `can`→[can,1], `can_stone`→2 …)
- `migrateSlots(slots: Array<Slot|null>): Array<Slot|null>` — maps every id via LEGACY_TIER, keeps `n`, `d`, positions, unknown ids untouched
- `levelOf(slot): number` (0–7, clamps)
- `itemAt(id: string, lv: number, cracked?: boolean): ItemView` — cached per `id|lv|c`; spreads `ITEMS[id]` and overrides `lv`, `mat: LADDER[lv]`, `melee.dmg`, `dig`, `dur`, `chargeMax`; cracked → `tool, farm, melee, dig` removed, `cracked: true`
- `visualId(id, lv): string` — the old tier id for lv≥1 (`sword`,3 → `sword_iron`; `pickaxe`,2 → `pickaxe`; `can`,1 → `can`), `<base>_plain` for lv0, `sword_bone` always itself
- `durAt(id, lv): number`
- Stats: swords `TUNING.upgrade.swordAtk/swordUses[lv]`; tools `digSpeed[lv]`, `dur = round(baseDur × usesMul[lv])` with base 120 (hoe 80, can 150); `chargeMax[lv]`; bone sword ATK = `min(9, 3 + swordAtk[lv] − swordAtk[0])`, uses `round(140 × usesMul[lv] / usesMul[0])` … keep 140 at lv0.

Inventory changes (`items.js`): slot keeps `lv` when > 0 in constructor, `add(id, n, quiet, lv = 0)` (levelled items never stack), `save()` writes `lv`; `get item()` returns `itemAt(s.id, levelOf(s), isCracked(s))` for LEVELLED ids; new `slotItem(i)` same for any index. Starter kit: pickaxe/axe/shovel/hoe Lv2, sword Lv1, can Lv1 (constructor object form accepts `{ n, lv }` values). RECIPES: remove every tier recipe; `sword {planks:1}`, `pickaxe/axe/shovel/hoe {planks:2}`, `can {planks:2}`, bone sword unchanged. Register visual-only ids `sword_plain`, `pickaxe_plain`, `axe_plain`, `shovel_plain`, `hoe_plain`, `can_plain` (mat `plain`, not craftable, not in bag) and `MATS.plain = { blade:'#CDBFAE', guard:'#B9AC9A', grip:'#B57A4E', wrap:'#C98B5A', metal:0 }`. `charge.maxLevelFor(item)` reads `item.chargeMax ?? tierMax[...]`. `game.holding()` returns `visualId`.

- [ ] **Step 1: Write the failing tests** in `tests/levels.test.mjs` (stub three like `gear.test.mjs`):
  - `legacy power is identical`: for each old id in SWORDS/TOOL_TIERS/cans, `[b,l]=LEGACY_TIER[id]`, `itemAt(b,l)` has the same `melee.dmg`, `dig`, `dur`, and `maxLevelFor` as `ITEMS[id]` before (snapshot the old values from `ITEMS[id]` and `TUNING.charge.tierMax`).
  - `migrateSlots([{id:'sword_gold',n:1,d:100},{id:'pickaxe',n:1},{id:'planks',n:5},null])` → `[{id:'sword',n:1,d:100,lv:6},{id:'pickaxe',n:1,lv:2},{id:'planks',n:5},null]`.
  - `v2 save untouched`: a `Game`-free helper `loadInv(saved)` (export from `levels.js`) migrates only when `saved.invV !== 2`.
  - `room copy keeps lv`: `new Inventory(bus,[{id:'sword',n:1,d:3,lv:5}]).save()[0]` deep-equals `{id:'sword',n:1,d:3,lv:5}`.
  - `crafting gives Lv0`: craft sword with 1 plank → slot has no `lv`; `RECIPES` has no out matching `/_(stone|iron|copper|silver|gold|diamond|wood)$/`.
  - `visualId('sword',3)==='sword_iron'`, `visualId('can',0)==='can_plain'`, `visualId('pickaxe',2)==='pickaxe'`.
  - levels clamp: `levelOf({lv:9})===7`, `levelOf({lv:-1})===0`.
- [ ] **Step 2:** `node tests/levels.test.mjs` → fails (module missing).
- [ ] **Step 3:** Implement `levels.js` and the edits above.
- [ ] **Step 4:** `node tests/levels.test.mjs` passes; re-run `charge`, `gear`, `sword-fx`, `island-v5`, `engine` tests and update only assertions that named removed tier recipes.
- [ ] **Step 5:** Commit `feat: item levels Lv0-7 on bag slots, v1 tier migration, Lv0 recipes`.

### Task 2: Cracked items and repair at the craft panel

**Files:** Modify `engine/items/items.js` (`wear`), `engine/ui/hud.js` (`slotHtml` bar uses `durAt`, crack overlay class, repair row), `engine/entity/player.js:345` (`wearTool` messages), `css/` hud stylesheet. Test: `tests/levels.test.mjs`.

**Interfaces — Produces:** `keepsOnBreak(slot): boolean` (`lv>=1 || ITEMS[id].keepOnBreak`), `isCracked(slot)` (`keeps && d <= 0`), `repairSlot(inv, i): boolean` (needs `ingot_iron` × `TUNING.upgrade.repair.ironByLevel[lv]`, restores `ceil(max × .5)` capped at max), `ITEMS.sword_bone.keepOnBreak = true`.

- [ ] Step 1 tests: `plain Lv0 breaks` (slot null after wear to 0); `cracked is inert` (Lv1 sword at 0 uses stays, `inv.item.melee` undefined, `inv.item.cracked`; pickaxe Lv3 cracked has no `tool`); `bone sword cracks at Lv0`; `repair restores half` (max 160, d 0 → 80, one ingot gone); `repair refused without ingot`.
- [ ] Step 2 run → fail. Step 3 implement: `wear` keeps cracked slots at `d=0` and emits `inv {cracked:id}`; warn once per slot at ≤ `TUNING.upgrade.durability.warnFraction` with TH/EN toast "ใกล้แตกแล้ว เอาแท่งเหล็กไปซ่อมนะ / Almost cracked. Repair it with an iron ingot." (Lv0: "ใกล้หักแล้ว / Almost broken"); slot icon gets `.cracked` (drawn ink crack SVG overlay); craft panel shows a "ซ่อม · แท่งเหล็ก 1 / Repair · 1 iron ingot" row for the selected cracked/worn levelled item.
- [ ] Step 4 run → pass. Step 5 commit `feat: Lv1+ and boss items crack instead of breaking; repair with an iron ingot`.

### Task 3: Refined materials, luck ore and their sources

**Files:** Modify `engine/items/items.js` (new items), `engine/ui/hud.js` (drawn SVG icons), `engine/entity/player.js:226-227` (luck-ore roll), `engine/rooms/dungeon/rewards.js:14-22` (boss first win), `engine/rooms/island-layout.js` (export `isVolcano(x,z)` if not already reachable). Test: `tests/forge.test.mjs` (new).

**Produces:** items `cut_stone`, `ingot_iron`, `ingot_copper`, `ingot_silver`, `ingot_gold`, `cut_diamond`, `ore_lucky_kernel` (all `stack:64`, `kind:'mat'`, TH/EN names in i18n: หินตัด/Cut stone, แท่งเหล็ก/Iron ingot, แท่งทองแดง/Copper ingot, แท่งเงิน/Silver ingot, แท่งทอง/Gold ingot, เพชรเจียระไน/Cut diamond, แร่เมล็ดเฮง/Lucky Kernel Ore). `luckOreDrop(blockId, x, z, rng): boolean` in `forge-logic.js` = `blockId==='coal_ore' && isVolcano(x,z) && rng() < TUNING.upgrade.luckOre.dropProbability`.

- [ ] Step 1 tests: `luck ore only from volcano coal` (coal in volcano with rng .01 → true, rng .03 → false, stone → false, coal outside → false); `boss first win gives one luck ore` (bossLoot first time includes `ore_lucky_kernel:1`, second time not).
- [ ] Steps 2–4 run fail / implement (icons as drawn SVG in hud `SVG` map; luck ore uses the luck-ore colours from SPEC §2b) / pass.
- [ ] Step 5 commit `feat: refined forge materials and the lucky kernel ore`.

### Task 4: Forge rules (pure)

**Files:** Create `engine/items/forge-logic.js`. Test: `tests/forge.test.mjs`.

**Produces:**
- `chancePct({target, luckOre, luk, fails}) -> number` = clamp(`basePct[target-1] + luckOre×12 + clamp(luk,0,lukCap)×2 + min(fails×10,30)`, 0, `capPct[target-1]`); `fails >= hardPityFails` → 100.
- `gauge(pct) -> {heads:1..4, th, en, tone}` (≥85 ง่าย/Easy 4 Leaf, ≥65 มีลุ้น/Good chance 3 Sun, ≥45 ต้องลุ้น/Tricky 2 Oak, else ยาก/Hard 1 Ink; 100 → สำเร็จแน่/Certain 4).
- `quote(inv, slotIndex, target, {luckOre, luk, tutorial}) -> {ok, reason, cost:{id,n}, refund, chance, ...}`; reasons `'low'` (target ≤ lv), `'max'`, `'short'`, `'notItem'`.
- `commit(inv, quote, rng, profile) -> {success, lv, refunded, spentLuck}` — re-validates the quote; on success sets `lv`, rescales `d` (spent uses kept), clears `pity[target]` and lower targets; on miss debits `cost − floor(cost×.5)`, `pity[target]++`; luck ore spent either way; tutorial: needs 1 coal (`coal_ore`), target 1, chance 100, sets `profile.forgeTutorial = true`.
- `refine(inv, recipeId, fuel: 'coal'|'planks', batch: number|'all') -> number made` — recipes from `TUNING.upgrade.refine` (stone 2→1 cut_stone; raw iron/copper/silver/`gold` block + 1 coal or 2 planks → ingot; diamond + 1 cut_stone → cut_diamond).
- Pity map on the slot: `slot.pity = {[target]: fails}`, saved with the slot.

- [ ] Step 1 tests: `chance table` (Lv0→3 no bonus = 85; Lv3→7 luck 1 LUK 6 = 69; same with 2 fails = 89; 3 fails → 100; Lv0→2 + luck = 100 cap; LUK 20 clamps to 10); `cost only on tap 3` (quote does not change counts); `miss refunds half` (diamond job cost 2, miss → 1 cut diamond left of 2, item lv unchanged, pity[7]=1); `success clears pity and lower`; `cancel before tap 3` (quote then nothing → counts and pity same); `no level above 7`; `material at or below current refused`; `uses spent are kept` (sword Lv1 d 30 of 60 → Lv3 d 130 of 160); `refine batch all` (5 stone → 2 cut stone, 1 stone left); `refine ingot with planks`; `tutorial once`.
- [ ] Steps 2–4 fail / implement / pass. Step 5 commit `feat: forge rules — chance, pity, miss rule Y, refine, tutorial`.

### Task 5: Tuning and admin

**Files:** Modify `engine/data/tuning.js` (groups `upgrade`, `forge`; SPEC §9 values, Claude-review chance `basePct [95,90,85,75,65,55,45]`, `hardPityFails 3`, `luckOre.bossFirstWin 1`, palette from MATERIAL-LOOKS), `admin.html` (Forge tab: one input per level for every array, colour inputs for `palette`, Thai labels from FORGE-SCREEN §D). Test: `tests/forge.test.mjs` `admin keys exist` (every key path in the plan's tables exists in `TUNING` and `apply()` overrides an array entry by index).

- [ ] Steps: test → fail → implement → pass → commit `feat: TUNING.upgrade/forge with admin forge tab`.

### Task 6: Looks by level on icons and held items

**Files:** Modify `engine/ui/hud.js` (`iconOf(id, lv)` uses `visualId`; ★n badge top-right for lv ≥ 1, drawn star + numeral), `engine/entity/character.js` (`swordPaint`/`tierTint` accept `plain`; diamond teal grip), `img/items/*_plain.png` (made by `tools/tool_tier_icons.py` style recolour of the stone icon to raw clay `#CDBFAE`). Test: `tests/levels.test.mjs` `icon of levelled slot` (`iconOf('sword',6)` contains `sword_gold.png` and `★6`; lv0 has no badge).

- [ ] Steps: test → fail → implement → pass → browser zoom check of bag at 844×390 → commit `feat: level badge and level colours on icons and held tools`.

### Task 7: Forge screen (layout A) and sounds

**Files:** Create `engine/ui/forge.js`, `css/forge.css`; modify `engine/fx/fx.js` (synth `forge_clang_low/mid/ring`, `hearth`, soft fail). Art: cut `familycraft-home/art/forge-chips.png`, `forge-gauge.png`, `forge-button.png`, `forge-bg.png` into `img/forge/` (chips 9, gauge heads empty/filled, button, background).

**Consumes:** Task 4 API. **Produces:** `openForge(game, tab = 'upgrade')`, `closeForge()`.

Boxes from FORGE-SCREEN §B layout A (tabs, bag 3 columns, anvil stage, tray of 7 chips, gauge, luck slot, cost/return, Show numbers, ตี!/Forge!), the three-tap stage (beats from `TUNING.forge.beat`), success/miss results and lines, Refine and Repair tabs, blockers. Reduced motion → static. Back closes the foremost layer first.

- [ ] Step 1 test (`tests/forge.test.mjs`, DOM-free): `forge flow state machine` — export `ForgeFlow` (`select`, `target`, `tap()`, `result`); taps 1–2 don't commit, tap 3 commits once, a 4th tap does nothing.
- [ ] Steps 2–4 fail / implement / pass.
- [ ] Step 5 browser check at 844×390 (`node serve.mjs`, open `game.html?kit`): every state screenshot zoomed (no clipped Thai, buttons ≥ 44 px). Commit `feat: Uncle Buffy's forge screen with three hammer taps`.

### Task 8: The stall, Uncle Buffy on the map, and how players find him

**Files:** Create `engine/world/forge-stall.js` (stall meshes: basalt base + pillars `#302D2B/#53504A`, sloped oak roof, off-centre chimney with glow + cream smoke, anvil, coal bin, quench barrel, sign with a drawn anvil, rack of 8 swords Lv0–7 using `heldMesh(visualId)`), `engine/rooms/forge-room.js` (adds NPC, quest script cards → `openForge`); modify `engine/entity/npc.js` (`NPCS.buffy`: `th 'ลุงบัฟฟี่'`, `en 'Uncle Buffy'`, `bust 'img/npc/buffy/'`, `size 1.6`, no `file` until the 3D model is approved → flat bust stand-in; `near` lines from SMITH3), `engine/rooms/island-layout.js` (`LAYOUT.forge = {lot:[40,45,27,30], smith:[42,29], spur:[42,43,31,34]}`), `engine/rooms/home.js` (level the lot once per world: flatten to the median top, basalt under, clear above, trail spur; flag `forgeLot` in room save), `engine/rooms/quest-beaver.js` (hint line once the player holds a raw ore). Busts: cut the four poses from `familycraft-home/art/smith-leather-a.png` into `img/npc/buffy/{wave,oh,hammer,laugh}.webp`.

- [ ] Step 1 test `tests/forge.test.mjs`: `lot levelled once` (fake world with uneven tops → all lot columns equal top, second call no change); `lot clear of lava/lair/coal` (no lot or spur cell is lava, coal, lair, or locked in `LAYOUT`).
- [ ] Steps 2–4 fail / implement / pass; first-visit flow (1 coal lights the hearth, free wood forge) wired through `forge-logic` tutorial.
- [ ] Step 5 browser check: walk from home to the stall, talk within 2.6 cells, minimap face shows. Commit `feat: Uncle Buffy's forge stall on the volcano shoulder`.

### Task 9: Item card "i" (layout A)

**Files:** Create `engine/ui/item-card.js`, `css/item-card.css`; modify `engine/ui/hud.js` (bag "i" button beside the picked item), `engine/ui/forge.js` (i beside the item name). Frame: iron frame art `familycraft-home/art/card-frame-iron.png` for every level until the other frames exist, tinted rim per level; art = `card.byLevel[lv].art` or the item icon. Stats in kid words with Show numbers. Test: `item card text` (Lv3 sword → "เลเวล 3 · เหล็ก", hint "แท่งทองแดง 2" for target 4; cracked → ribbon text).

- [ ] Steps: test → fail → implement → pass → zoom check → commit `feat: item info card`.

### Task 10: Uncle Buffy 3D model (after the owner approves the pictures)

**Files:** `tools/out/mv-buffy*.glb` → `models/npc-buffy.glb` (paint3d texture → 1024 WEBP, `tools/rig3.py`), `NPCS.buffy.file`. Route as Boss Otter: `gen3d_mv.py mv-buffy front back-crop left` → `paint3d.py` → `rig3.py`; turntable renders + zooms shown to the owner first; `still: true` if the arm wave tears the apron.

- [ ] Steps: render 4 angles + face zoom → owner OK → rig → in-game screenshot → commit `feat: Uncle Buffy 3D model`.

### Task 11: Whole-branch QA

- [ ] All `tests/*.test.mjs` pass (compare with the baseline list), `tests/syntax.sh` ok.
- [ ] 844×390 browser pass: old v1 save loads (copy a v1 `fc-save2-home` into localStorage), craft a plain sword, refine, forge with a miss and a success, crack + repair, co-op guest sees the held level colour.
- [ ] Hand-over note in the shared notes folder; ask the owner before commit to main or push.
