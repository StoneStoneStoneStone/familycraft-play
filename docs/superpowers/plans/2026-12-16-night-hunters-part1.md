# Night Hunters Part 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Skeleton night hunters with Off/Easy/Normal modes, edge-chip + minimap cues, dawn crumble, random big ones, random loot, and monsters that target every player in co-op.

**Architecture:** Pure rules in a new `engine/entity/night.js` (no three.js; node-tested). The skeleton look lives in `engine/entity/skeleton-model.js` (KayKit Minion + Rig_Medium clips, cloned per hunter). `Mobs` in `things.js` gains a `nightbone` kind that uses these, replaces the old critter raiders, and steers every monster at the nearest player. UI cue in `engine/ui/night-cue.js`.

**Tech Stack:** three.js (existing), plain ES modules, node `assert` tests with module stubs (tests/gear.test.mjs pattern), puppeteer browser test (tests/engine.test.mjs pattern) on this worktree's port 8761.

**Spec:** docs/superpowers/specs/2026-12-16-night-hunters-design.md

## Global Constraints
- All numbers in `TUNING.night` (engine/data/tuning.js) with Thai labels in admin.html; no magic numbers in code.
- All player-facing text TH + EN via i18n.add.
- No purple anywhere. Player-facing pictures = GPT images or real assets (chip art, item icons), never hand-drawn SVG.
- Sounds made from real recordings via tools/mob-voices (earshot + ffmpeg); no copied game assets.
- Landscape 844x390 check at night before showing the owner.
- Do not touch the main checkout; commit on branch night-hunters; ask the owner before pushing to main (fast-forward only).

## Review Focus
- Guest alone near a hunter while the host is far away: hunter must chase and bite the guest (test in Task 2).
- Mode switched to Off mid-night: live hunters leave with the dawn act at once, none spawn (Task 3 test).
- Hunter count with 2 players on Easy never exceeds room max 3 and per-player 1 (Task 3 test).
- Hour wrap: 23:59 and 00:30 are hunter hours, 04:31 and 20:59 are not (Task 3 test).
- Respawn after a knock-out at night: 3 s shield, no hunter spawns within 7 cells of home (Task 3 test).

---

### Task 1: TUNING.night + admin labels
**Files:** Modify `engine/data/tuning.js` (after `mob:`), `admin.html` (fields + TUNE_TH labels).
**Produces:** `TUNING.night = { from: 21, to: 4.5, near: 16, far: 22, hardNear: 14, hardFar: 20, homeSafe: 7, respawnShield: 3, bigScale: 1.5, bigHp: 2.5, bigAtk: 1, cueRange: 18, moanMin: 4, moanMax: 7, moanRange: 16, dawnSec: 1.5, mobLeash: 1.8, modes: { off:{...}, easy:{...}, normal:{...}, hard:{...} }, loot: {...} }` with the spec table values (keys perPlayer, max, every, hp, atk, atkEvery, speed, bigChance, mobSight, mobSpeed, mobAtk, lootK; off.mobSight = 0 means calm).
- [ ] Add, run `bash tests/syntax.sh`, commit.

### Task 2: Nearest-player targeting (co-op fix, all monsters)
**Files:** Create `engine/entity/night.js`; modify `engine/entity/things.js` update()/bite; `engine/net/net.js` (guest bite path stays local). Test: `tests/night.test.mjs`.
**Produces:** `nearest(pos:{x,z,y}, players:Array<{id,x,y,z}>) -> {p, d}`; `Mobs.players()` returns host player + remotes with `r.pos`.
- [ ] Test `nearestPicksGuest`: players host (0,0) and guest (10,0), mob at (9,0) -> guest, d=1.
- [ ] Wire: in host branch of update(), dx/dz/d use `nearest(m.body, this.players())`; bites stay per-device (each client checks its own player), so guests are hurt by monsters steering at them.
- [ ] Browser check in Task 7 (two pages, guest bitten). Commit.

### Task 3: Night rules (pure)
**Files:** `engine/entity/night.js`; test `tests/night.test.mjs`.
**Produces:** `nightMode(): 'off'|'easy'|'normal'|'hard'` (store key `fc-night`, default 'normal'; 'hard' falls back to 'normal' until `NIGHT_HARD` flag true); `modeOf(mode) -> numbers`; `huntHour(h, from, to) -> bool`; `needHunter(players, hunters, mode) -> playerId|null` (per-player quota, room max); `okSpawn(cell, home, homeSafe) -> bool`; `rollLoot(big:boolean, lootK:number, rnd:()=>number) -> Array<[id,n]>`.
- [ ] Tests: hour wrap (23.99, .5 true; 4.51, 20.99 false); quotas (2 players Easy -> max 1 each, 3 room); Off -> never; homeSafe 7; loot with fixed rnd (rnd=0 -> bone 1, coin 1, bundle, card for normal; big -> bone 3, coins 4); lootK 1.5 multiplies counts (ceil).
- [ ] Implement, pass, commit.

### Task 4: Skeleton model + hunter kind
**Files:** Create `engine/entity/skeleton-model.js`; copy `assets/free/night/Skeleton_Minion.glb`, `skeleton_moss.png` (shirt recoloured, tools/night/recolour.py), `Skeleton_Axe.gltf/.bin`; modify `things.js` (KINDS.nightbone, mesh(), raid() -> hunt()).
**Produces:** `loadSkeleton(): Promise`, `makeSkeleton({big}) -> THREE.Group` with `userData.{inner, mixer, play(name), eyes[], night[]}`; clips idle/walk/attack(`Unarmed_Melee_Attack_Punch_A` or CombatMelee 1H)/dead(Skeletons_Death)/fallen; `Mobs.hunt(dt, players, h)` replaces raid(); hunter fields `m.hunter = true`, `m.big`, `m.target`.
- [ ] Browser test in tests/night-browser.test.mjs: `?debug&fresh&hour=22` + forced mode normal -> within 40 s a `nightbone` hunter exists, its mixer plays walk, it moves toward the player; at hour 5 it plays dead and is removed after dawnSec.
- [ ] Zoom-check screenshots (scratchpad shoot.mjs) at 844x390 night; commit.

### Task 5: Cues
**Files:** Create `engine/ui/night-cue.js`, `css/night-cue.css`, `img/ui/night-chip.png` (GPT image, background removed); modify `engine/ui/minimap.js` (hunter dots pulse + clamp to edge), `game.js` (create + update).
**Produces:** `NightCue.update(dt)`: one chip per hunter targeting me, off-screen and within cueRange, placed on the screen edge along the direction, rotated tip.
- [ ] Browser test: hunter behind camera at 12 cells -> one `.nightChip` visible on the correct side; on screen -> none. Commit.

### Task 6: Loot, items, bone meal, sounds
**Files:** `engine/items/items.js` (bone, bone_meal, bone_bundle; recipe bone_meal 2 <- bone 1), `img/items/bone.png|bone_meal.png|bone_bundle.png` (cropped from design/night-hunters/img/drops.png), player.js + net.js kill paths call `rollLoot` for hunters, card `nightbone` via cards.own, farm bone-meal use (+1 stage, shared), `engine/fx/mob-voices.js` (kind nightbone: move/attack/ouch/die + moan + crumble), `audio/sfx/mob/nightbone-*.wav` via tools/mob-voices.
- [ ] Tests in night.test.mjs for recipe and bone meal stage+1 (farm stub). Commit.

### Task 7: Settings row, Off mode for ordinary monsters, verification
**Files:** game.html (row `#nightMode` after sound, buttons off/easy/normal/hard[hidden]), hud.js wiring, things.js night sight/speed from mode, sounds.html listening entries.
- [ ] engine.test.mjs + new tests pass on port 8761; two-page co-op check; night screenshots 844x390; dawn clip (puppeteer screencast frames -> mp4) for the owner. Commit; ask owner before push.
