# Monster zones: build plan (2026-12-09)

Owner picks: spawn zones A (Ragnarok style), mini-boss = same model 1.5x bigger, nothing added. Map 1B (bigger island), volcano 2B (crater + lava stream),
corn 3A (tall plants, even rows like a real field, scarecrow), creek 4B (wider shallow creek). The scarecrow is a training dummy: it can be hit, wobbles,
plays hit sounds and effects, shows damage, never dies. Design: design/zones/zones-spec.md (Codex pass) + mockups in design/zones/.

## Ground rules
- The island grows from 96 to 104 by adding 8 cells on the east and south edges. Nothing moves: every NPC plot, route, site and cat pad keeps its cells,
  so no other session's coordinates break. The volcano cone grows north into the old sea margin (row 0 stays sea; the sea plane reaches past the edge).
- Saved islands (rv 4) are migrated, not wiped: build the new world, then copy the saved blocks back for every column outside the changed zones
  (tiles whose MAP letter changed, widened by 3 cells for smoothing). Families keep their builds; the new zones replace whatever was inside them.
- Lava never hurts: touching it gives a warm puff and steps the player back. Shallow water is knee deep (bed y=4, water 4.6), no drowning.
- Every new number goes into TUNING (tuning.js) and admin.html TUNE_TH. No paid generators.

## Steps (each ends with tests + a look in the game)
1. Layout: new MAP letters (k volcanic ground, K crater lair, v lava, f corn field, T corn lair, s shallow creek, D creek lair, q shallow pond), size 104,
   heights for each (volcano cone around a new peak, shallow beds), protected cells for lava + rims. Keep the old spawner cells as a fixed list for treeCells
   so trees do not move. Update tests/island-layout.test.mjs + island-v5 tests.
2. Blocks: coal (basalt with black chips, mined with the pickaxe -> coal item), lava (glowing, harmless push), volcanic basalt top. Water quads for shallow cells.
3. Save migration rv 4 -> 5 in home.js (hook called from game.js before the rv check throws the world away).
4. Zones: TUNING.zone {counts per kind, respawn min/max, player gap, path gap, activity gap, pier gap, boss scale/hp/speed/respawn/reward}. home.js fills
   slots per zone; a dead resident respawns at a random free cell of its zone. Water drops spawn on shallow wet cells. One mini-boss per zone.
5. Corn: field plants in even rows (one row every 3 cells, a plant every cell), 4 stages, axe cut on a ripe plant -> corn + corn seeds, regrows from stubble.
   Corn seeds also grow in home farmland (farm.js crop 'corn'). New items: corn (food), corn_seeds, coal. Drawn icons, no emoji.
6. Scarecrow dummy: a Mobs entry kind 'dummy' that never moves, never dies (hp refills), wobbles on hit, uses the normal hit sound/flash/floaters.
7. Check in game (landscape, day + night, zoom shots), engine tests against this worktree's server, push, story-log line.
