# Mine dig zone A + battery lift - plan
Spec: docs/superpowers/specs/2026-12-16-mine-dig-zone-a-battery-lift-design.md. Executor: native (inline), final fresh review at the end.

## Task 1 - fixed layout, hard rock, pockets, rubble, lift shaft (engine/rooms/mine-layout.js, tests/mine-layout.test.mjs)
- `MINE.fixedKey = 'family-1'`; mine.js builds `mineLayout(MINE.fixedKey, ...)`.
- NAMES gain `mine_rock`, `mine_floor`, `rubble`. Every solid cell that is not bedrock shell, coal or rubble becomes mine_rock; the floor cell under each open column becomes mine_floor.
- Rubble: for each room not on the entry->exit tree path, a 1-thick plug, full wall height, across the tunnel cell(s) where the tunnel leaves the main-path room. Floor result `rubble: [[x,y,z]...]`.
- Lift: `liftZ` chosen from the seed away from the stair (|liftZ - exitZ| >= 4); shaft cells x 26..27 open from F2.y to top; F1 landing tunnel to (25, liftZ) at F1.y, F2 landing tunnel from (28, liftZ) at F2.y. Result `lift: { x:[26,27], z:[liftZ, liftZ+1], top:F1.y, bottom:F2.y, panel:[24, liftZ] }`.
- Tests: noStoneLeft (only bedrock/mine_rock/mine_floor/coal_ore/rubble/air), mainRouteHasNoRubble (reachable with rubble treated as solid), sideRoomsBehindRubble, liftLandingsReachable (both landings reachable from that floor's entry), fixedKeyIsStable. Existing tests keep passing.

## Task 2 - blocks + persistence + pocket regrowth (engine/world/voxel.js, engine/rooms/mine.js, engine/rooms/mine-save.js new, tests/mine-save.test.mjs)
- Blocks `mine_rock` (tool none, hard Infinity, warm dark grey textured tile), `mine_floor` (tool none, pebble-look tile), `rubble` (pickaxe, hard 1.5, drop stone, cracked light stone tile). Appended after the light blocks.
- mine-save.js (pure): `loadMine(raw)`, `recordDig(state, key, cell, date)`, `regrow(state, today, nights)` -> keys that come back; state `{ dug: {key: date}, coal: {key: 1}, lit: [...], power: date }`. Coal keys regrow when daysBetween(dugDate, today) >= nights; rubble never.
- mine.js uses store key `fc-mine-v1`, drops the per-date keys (deletes old `MINED`/`LIT` date keys once).
- Tests: regrowAfterOneNight, notSameDay, rubbleNeverRegrows, oldKeysIgnored.

## Task 3 - battery item + lift (engine/items/items.js, engine/data/tuning.js, admin.html, engine/rooms/mine-lift.js new, engine/rooms/mine.js)
- `TUNING.mine.battery = { tiers: [{ id: 'battery_small', coal_ore: 1, copper_ore: 1, lasts: 'day' }] }`, `TUNING.mine.pocketNights = 1`, `liftSec = 2.2`; admin.html mine tab shows them.
- RECIPES gains battery_small from tier 1; i18n แบตเตอรี่ / Battery.
- mine-lift.js: stand-in cage (iron frame, hazard stripe), panel (grey box, battery slot, lamp dark/yellow). propInto 'prop-lift-cage' / 'prop-lift-panel'. Panel ring: with battery and unpowered -> take 1, power = today, lamp on, sound. Cage: powered and player inside -> ride to the other landing over liftSec, player carried.
- Verify in browser: craft battery (debug bag), power, ride both ways; screenshot.

## Task 4 - sculpts + icon (tools route), merge main, QC
- GPT icon for battery (codex image), sculpts of cage/panel from lift-b.jpg via gen3d/paint3d/glb_webp.
- Merge origin/main into ore-regrow (ask owner before push), full tests, fresh reviewer + playtest agent.

## Review focus
Saves from yesterday's per-date keys; a light placed in a pocket hole when coal regrows (skip regrow if the cell is occupied); player standing in a pocket cell at regrow (regrow only at build); guest device (no saving, like today); lift ride while a bat attacks (player moves with cage, no fall damage).
