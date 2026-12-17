# Mine portal + floors 1–2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A timber mine portal next to Uncle Buffy's lot leads to a new `mine` room with two playable floors: stone and coal to mine, Coal Bats, lanterns where you come back after a defeat, and a way home that keeps what you mined.

**Architecture:** A pure layout module (`mine-layout.js`) builds the day's floors from a Bangkok date seed, so node tests can check it. The room (`mine.js`) follows `skull.js`: it is rebuilt every visit (`persist: false`), uses the home bag, and travels with `leadTravel`. The floors are terraces around one central shaft: F1 in the north-west quadrant is high, F2 in the north-east is 4 blocks lower. F3 and F4 go in the other two quadrants later, around the lift. Nothing overlaps, so the open-top camera always sees the floor you are on. The island gets a flat pad and a short trail. Saved islands get them once, through a `minePad` flag (same pattern as `ores` / `field3`).

**Tech Stack:** Plain ES modules, three.js, node test files (`node tests/x.test.mjs`), puppeteer-core for the browser check.

**Spec:** `familycraft-play/design/mine/MINE-SPEC.md` (owner decisions at the end override the picks), mockups `design/mine/img/entrance-a.jpg`, `floors-b.jpg`, `critters.jpg`.

## Global Constraints
- Landscape only; QA at 844×390.
- TH + EN for every player-facing word.
- Never purple. Use the CI colours: Cream #F5E6D3, Ink #3A1F08, Teal #2FB39E, Sun #FFC94D, Grass #6BAF5D.
- Daily reset at 00:00 Asia/Bangkok (D1A).
- F1–2 hold only stone and coal (D4 depth table), so no pickaxe gate is needed yet (D2A starts at iron).
- Every new number goes in `TUNING.mine` with an admin label (`admin.html` TUNE_TH); `tests/boss-logic.test.mjs` checks the labels.
- Player-facing pictures come from GPT image gen or real assets, never hand-drawn SVG icons.
- No paid generation.

## Review Focus
1. **Re-entering the same day does not refill mined nodes.** Mined cells are stored per Bangkok date and put back on build. Test in Task 2.
2. **A generated floor can always be walked from its entry to its exit.** If a seed fails the check, the fixed fallback layout is used. Test in Task 2.
3. **Leaving the mine never adds an item twice and never removes one.** Only gains are staged (positive deltas against the starting bag). Test in Task 3.
4. **A guest and a host build the same floors.** Same date gives the same seed. The host's mined cells reach a guest through the world snapshot. Test in Task 2 (same seed gives the same cells).
5. **Coming back from the mine lands you in front of the portal, not at the island start.** Covered by the browser check in Task 5.

---

### Task 1: Portal pad, trail and arch on the island

**Files:**
- Modify: `engine/rooms/island-layout.js`: add `LAYOUT.mine = { pad: [46, 49, 27, 30], h: 5, trail: [47, 48, 31, 33], ring: [47.5, 31] }`. In `columnAt`, the pad and trail cells get top 5: grass on the pad, `packed_trail` on the trail. Add pad + trail to `PROTECTED`.
- Modify: `engine/rooms/home.js`: on load of a saved island without `minePad`, carve the pad and trail to the layout heights, then save `minePad: 1`. Build the arch (`buildMinePortal(game)` in `home-island.js`) and a `partyRing` with label `เข้าก่อน / Go in first`; `onGo` calls `leadTravel(game, 'mine')`. When `fc-arrive === 'mine'`, spawn on the trail at z32 facing north.
- Modify: `engine/rooms/home-island.js`: `buildMinePortal(game) -> THREE.Group`. It is a timber arch modelled on `entrance-a.jpg`:
  - two oak posts and a lintel;
  - a slate opening;
  - a hanging lantern (Sun emissive);
  - a mine cart prop beside it;
  - sign `เหมือง / Mine` made with `islandSign`.
- Test: `tests/island-layout.test.mjs` (add cases).

**Interfaces:** Produces `LAYOUT.mine`. The room id `'mine'` is used by Task 2.

- [ ] Step 1: Add the test `minePadFlatAndLocked`: every pad cell has `columnAt(x,z).top === 5`, `locked(x,z)` is true, and the trail cells are `packed_trail`. Add `minePadNextToBuffyLot`: pad x starts at 46 (Buffy lot ends x45).
- [ ] Step 2: Run `node tests/island-layout.test.mjs` and check it FAILS.
- [ ] Step 3: Implement the layout and lock changes.
- [ ] Step 4: Run it again; it PASSES. `node tests/island-v6-migrate.test.mjs` still passes.
- [ ] Step 5: Implement the carve-once, arch, ring and arrive spawn in `home.js` / `home-island.js`.
- [ ] Step 6: Commit `Mine portal pad, trail and timber arch beside Uncle Buffy's lot (D7A)`.

### Task 2: Day layout for F1–F2 (pure)

**Files:**
- Create: `engine/rooms/mine-layout.js`
- Test: `tests/mine-layout.test.mjs`

**Interfaces:**
- `bangkokDate(now = Date.now()) -> 'YYYY-MM-DD'`: date in UTC+7.
- `mineLayout(date: string, floors = [1, 2]) -> { size: 56, height: 20, cells: Uint8Array-like getter, floors: [{ n, rect: [x0,x1,z0,z1], y, entry: [x,z], exit: [x,z], lanterns: [[x,z]], bats: [[x,z]] }], seed, fallback: bool }`
  - Block names in the output are strings (`'stone'`, `'coal_ore'`, `'pebble_bed'`, `'bedrock'`, `'air'`). The room maps them to ids.
  - Use `cellAt(x, y, z)` to read a cell.
- `reachable(layout, floorN) -> boolean`: flood fill on the walkable floor from entry to exit, steps of at most 1 block up.

**Rules:**
- F1 sits in the NW quadrant `[2,26,2,26]` with floor y 14. F2 sits in the NE quadrant `[30,54,2,26]` with floor y 10. The central shaft is `[26,30,2,30]`.
- F1's exit is a 4-step stair down through the shaft into F2's entry.
- Each floor is carved as 5–7 rooms joined by a spanning tree of 2-wide tunnels, walls 4 high, using an RNG seeded from the date.
- The shell and the slabs under the floors are bedrock, so you cannot dig out.
- Wall faces hold coal at `TUNING.mine.coalPerFloor` (F1 10, F2 14). Everything else is stone.
- Each floor has a lantern at its entry, plus 1 more at its middle room.
- Bats per floor: `TUNING.mine.batsF1` 1 and `batsF2` 2 (spec `encounter.earlyBase` 1).

- [ ] Step 1: Write the tests:
  - `sameDateSameCells`
  - `differentDateDifferentCells`
  - `bangkokRollsAt17UTC`: `bangkokDate(Date.UTC(2026,11,14,17,0))` is `'2026-12-15'`, one minute earlier is `'2026-12-14'`
  - `everyFloorReachable` for 200 dates
  - `fallbackWhenBroken`: force `reachable` false through the test hook `mineLayout(date, floors, { breakSeed: true })` and expect `fallback === true` with the floor still reachable
  - `coalCountsMatchTuning`
  - `shellIsBedrock`
  - `nothingOverlapsVertically`: no walkable cell of F1 sits above a walkable cell of F2
- [ ] Step 2: Run `node tests/mine-layout.test.mjs` and check it FAILS.
- [ ] Step 3: Implement it. The RNG is mulberry32 from a hash of the date string. The fallback is a fixed hand-written room chain inside the same rects.
- [ ] Step 4: Run it again; it PASSES.
- [ ] Step 5: Commit `Mine day layout: F1-F2 terraces from the Bangkok date, reachable or fallback`.

### Task 3: The mine room

**Files:**
- Create: `engine/rooms/mine.js` (follow `engine/rooms/skull.js`)
- Modify: `engine/main.js`: add `mine` to `ROOMS`.
- Modify: `engine/data/tuning.js`: add `mine: { coalPerFloor: [10, 14], batsF1: 1, batsF2: 2, ringSec: 10 }`. Number arrays are not admin-editable yet, so also add `coalF1: 10, coalF2: 14` and use those.
- Modify: `admin.html`: add the labels.
- Create: `engine/rooms/mine-bag.js` with `mineGains(start, now) -> [{id, n}]`: positive deltas only, coins excluded. On leaving, its result goes through `carryLoot(save, items)` from `dungeon/rewards.js`.
- Test: `tests/mine-bag.test.mjs`

**Room behaviour:**
- `id: 'mine', persist: false`, size and height from the layout, `rules: { build: false, harvest: true, damage: true }`.
- `start` is the home bag, same as skull.
- `build` writes the layout cells, then clears the cells in `localStorage['fc-mine-mined-' + date]`.
- A `block_break` listener appends to that list (host or lone player only).
- Lanterns: a small post with a Sun emissive cube and a point light. Walking within 1.5 cells sets `this.spawn` there and says `ถึงตะเกียงแล้ว / Lantern reached` once. `player.js` already respawns at `room.spawn`.
- Bats spawn with `game.mobs.add(x, z, { kind: 'coalbat', respawn: Infinity })`. Until Task 4 lands, kind `'moss'` stands in.
- At F1 entry there is a ladder up with `partyRing` label `กลับบ้าน / Back home`. `onGo` stages `mineGains` with `carryLoot`, then calls `leadTravel(game, 'home')`.
- Light: ambient dimmed to 0.55; the lanterns carry the scene.

- [ ] Step 1: Write the `mine-bag` tests:
  - `gainsOnlyPositive`
  - `coinsNotStaged`
  - `usedItemsNotNegative`: pickaxe wear and an eaten apple give nothing
  - `newStackCounted`: 0 coal_ore at the start and 7 now gives `[{id:'coal_ore',n:7}]`
- [ ] Step 2: Run them and check they FAIL. Implement `mineGains`. Run them and check they PASS.
- [ ] Step 3: Implement `mine.js`, the ROOMS entry, tuning and admin. Run `bash tests/syntax.sh` and `node tests/boss-logic.test.mjs`; both pass.
- [ ] Step 4: Commit `Mine room: F1-F2, lanterns as respawn points, mined cells kept for the day, gains carried home`.

### Task 4: Coal Bat critter

**Files:**
- Modify: `engine/entity/critter-looks.js`: add a `coalbat` entry generated the same way as the other looks. Codex writes the parts from `design/mine/img/critters.jpg` (F1–2 Coal Bat: ink body, oak wings, cream eyes) following `design/critters/critters-spec.md`. Claude reviews.
- Modify: `engine/entity/things.js` `KINDS`: `coalbat: { ...gearMobDefaults('coalbat'), hop: true, drop: 'coal_ore', r: .25, h: .45, sight: 5, respawn: 1e9, roam: 4, top: '#3A1F08', base: '#F5E6D3', dark: '#8a5a34', look: 'coalbat' }`. Add `coalbat` defaults where `gearMobDefaults` reads them, and a ~1% card drop the same way the zone critters do.
- Modify: `engine/rooms/mine.js`: swap the `'moss'` stand-in for `'coalbat'`.

- [ ] Step 1: Codex draws the parts. Render a still with the existing critter preview route and zoom-check it against the concept (no purple, readable eyes, cute but not too cute).
- [ ] Step 2: Add the KINDS entry. Run `node tests/gear.test.mjs` and `tests/syntax.sh`; both pass.
- [ ] Step 3: Commit `Coal Bat: the first mine critter (rounded cube look, drops coal, ~1% card)`.

### Task 5: Browser check and hand-over

- [ ] Start this worktree's server: `HOST=127.0.0.1 PORT=8823 node serve.mjs`.
- [ ] Run puppeteer at 844×390:
  - open `game.html?debug&fresh`, walk to the portal ring, and check the room becomes `mine`;
  - mine a coal block and check `fc-mine-mined-<date>` holds it;
  - take a bat hit to 0 HP and check you respawn at the last lantern;
  - go home through the ladder ring and check the room is `home`, you stand at z32 in front of the arch, and the coal is in the bag.
- [ ] Zoom-check screenshots of the arch, F1, F2 and the bat. Look for no clipped text, TH+EN signs, warm lantern light, and no purple.
- [ ] Run all non-browser tests: `for f in tests/*.test.mjs; do node $f; done`. Leave out the ones that need port 8787.
- [ ] Update the shared note `mine-dungeon-pitch.md` and `docs/marketing/story-log.md`. Ask the owner before pushing.
