# Night Hunters Part 2 — door, window, fence, gate, Hard mode

**Goal:** players place door / lattice window / fence / gate pieces (owner pick: option A "cozy cottage") into the block world; skeletons can't get past closed ones, pace around a house and knock (never break); Hard mode appears.

**Architecture:** every piece is a block id (Uint8 cell) so saving, co-op ('blk' messages via the `block_place`/`block_break` bus) and undo come for free. Facing and open/closed live in the id (door lower/upper × open × 4 facings, gate × open × 4, window × 2 axes, fence × 1). The pieces have no `tex`, so the instanced cube renderer skips them; `engine/world/pieces.js` draws a low-poly model per piece cell (built from boxes, palette from `design/night-hunters/part2/lowpoly.md` A) and swings leaves open/closed.

**Spec:** `docs/superpowers/specs/2026-12-16-night-hunters-design.md` (Part 2) + `design/night-hunters/part2/part2-design.md` (owner decisions 2026-12-17).

## Global constraints
- Option A look; no purple; TH+EN words; numbers in `TUNING.night` + admin labels; GPT icons only; sounds from real recordings (tools/night).
- Doors never break. Players can always open their own door from either side. Skeletons never open anything.
- Landscape only; zoom-check at 844x390 at night.

## Tasks
1. **Piece ids + collision** (`voxel.js`, `pieces.js` pure helpers): ids registered at the end of BLOCKS; `pieceOf(id) -> {kind, f, open, upper}` and `pieceId(kind, f, open, upper)`; closed door/gate/window/fence solid, open door/gate not solid; `boxHits` treats the cell above a fence or closed gate as solid (1.5 tall, can't be jumped); raycast also stops on open door/gate cells (so you can tap them shut); neighbour faces next to pieces stay drawn. Test: node test of pieceOf/pieceId round trip and solid flags.
2. **Models + Pieces manager** (`pieces.js`): Option A models; sync with the world on load and on every `world.set`; door/gate leaf animates to its state; `wobble(x,y,z)` for knocks. Removing one door half removes the other.
3. **Player** (`player.js`): placing (door needs 2 free cells, faces the player, window axis from facing), tap on screen or main button on a door/gate toggles it (axe in hand digs it out instead), share both cells, sounds. Breaking drops the piece item.
4. **Items, recipes, icons, words**: door 4 planks -> 1, window 4 -> 2, fence 2 -> 3, gate 4 -> 1; GPT icon sheet cut by `tools/night/icons-p2.py`.
5. **Skeletons** (`hunters.js`): when a hunter stops getting closer to its target for `prowlStuck` s, it prowls: walks to the front of the nearest closed door/gate near the target, knocks `knockN` times every `knockEvery` s (attack clip, door wobble, knock sound), then walks to a random point `prowlR` cells around the target, and repeats. Never changes a cell.
6. **Hard**: `hardOn: 1`, Settings shows Hard.
7. **Sounds**: door open/shut, knock, gate latch, piece place (`tools/night/build-night.py` + mob-voices `door` kind).
8. **Tests + check**: extend `tests/night-browser.test.mjs` (place door, toggle, skeleton blocked by closed door, can walk through open one, fence can't be jumped, knock happens, Hard shows); night screenshots; owner review before push.
