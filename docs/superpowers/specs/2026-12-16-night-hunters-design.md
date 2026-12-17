# Night hunters — design (owner-approved 2026-12-16)

Review page: https://claude.ai/artifact/AFx1iN8sbdZHUPprUzRVZw (round 1 + round 2). Pictures (git-ignored): design/night-hunters/.

## Why
Owner: nights should be fun-scary. Ordinary monsters only turn red-eyed, bigger and keener-sighted but stay home; random **skeletons** come looking for you wherever you are, moaning. Families choose how hard nights are; on Hard they must build a house and hide (Minecraft-style).

## Decided (owner picks)
- Skeleton hunter = **Night Minion**: KayKit `Skeleton_Minion` (CC0) on Rig_Medium, shirt recoloured moss green, red glowing eye sockets, code-built clay bone club (same style as every held item).
- **No bats** in the first version.
- Approach cue = **wooden skull chip at the screen edge** pointing at an off-screen hunter hunting you + hunters' **minimap dots pulse and stay on the map edge**. Always with 3D moan sound.
- Settings row **Night monsters: Off / Easy / Normal / Hard** (default Normal). The host's mode rules the room.
  - Off: no hunters; ordinary monsters only red-eyed, never chase at night.
  - Easy: hunters trickle in one at a time, walk-and-swing.
  - Normal: you must fight and want a house.
  - Hard: nearly unbeatable; build a house, shut the door, hide. **Hard stays hidden until Part 2 (doors) lands.**
- Hunters only **21:00–04:30** (red eyes from dusk).
- **No lit safe circles.** Hunters never *spawn* within 7 cells of the home spawn (they may walk in); after a knock-out respawn the player is shielded 3 s.
- **Dawn exit act**: skeleton's eyes go out, it shivers, collapses into a bone pile (Skeletons_Death clip + pose), pile sinks into the ground with a cream dust puff; bone clatter sound. Owner wants to see the clip + hear it before ship.
- **Random big one**: 1.5x size, KayKit `Skeleton_Axe` instead of the club, HP x2.5, +1 damage, better loot.
- **Drops (random)**: skeleton: bone 85% (1-2), coin 40% (1-2), bone bundle 5%, night card 1%; big one: bone 100% (3-5), coins 100% (4-6), bundle 30%, card 5%. Hard: loot x1.5. New items `bone` (icon cropped from GPT drops sheet), `bone_meal` (1 bone -> 2; sprinkle on a crop = +1 stage), `bone_bundle` (opens/counts as 3 bones). Card id `nightbone` (owned via cards.own; card art comes with the card-book job).
- **Co-op fix (all monsters, day and night)**: the host steers every monster at the *nearest* player in the room (host + remotes), not only the host's own player; hunters spawn per player with their own quota; every player can be bitten.

## Numbers (TUNING.night + admin.html)
| key | Off | Easy | Normal | Hard |
|---|---|---|---|---|
| perPlayer | 0 | 1 | 2 | 4 |
| max (room) | 0 | 3 | 5 | 10 |
| every (s per player) | - | 30 | 18 | 8 |
| hp | - | 4 | 8 | 30 |
| atk (hearts of 10) | - | .5 | 1 | 2 |
| atkEvery (s) | - | 2.5 | 1.5 | 1.1 |
| speed (walk 3.6) | - | 2.0 | 2.6 | 3.4 |
| bigChance | - | 0 | .1 | .25 |
| mobSight x (ordinary) | calm | 1.5 | 2.0 | 2.4 |
| mobSpeed x | - | 1.1 | 1.25 | 1.4 |
| mobAtk x | - | 1 | 1 | 1.5 |
| loot x | 1 | 1 | 1 | 1.5 |
Shared: from 21, to 4.5, near 16, far 22 (Hard 14-20), homeSafe 7, respawnShield 3, bigScale 1.25 (owner 2026-12-17: 1.5 looked too boss-like), skelHeight 1.1 (child is about 1.44), bigHp 2.5, bigAtk 1, cueRange 18, moanMin 4, moanMax 7, moanRange 16, dawnSec 2.5 (was 1.5, too quick to read on screen 2026-12-17), mobLeash 1.8 (ordinary chase up to roam x this).

## Part 2 (after Part 1 ships)
Door (tap open/close, 1x2, skeletons cannot open; 4 planks -> 1), lattice window (4 planks -> 2, see-through, blocks mobs), fence 1.5 tall (2 planks -> 3) + gate (4 planks -> 1); low-poly check of the GPT sheet first; then the Hard button appears.

## Not doing
Bats, lit safe circles, glass/furnace, card art.
