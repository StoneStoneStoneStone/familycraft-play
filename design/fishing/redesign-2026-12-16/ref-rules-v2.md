# Fishing rules v2 (owner 2026-12-09)

Owner: rods are crafted like the other tools, level 0 (wood) up by ore. The cat sells **bait**, which makes harder fish show up. The **rod** widens the tap window for landing the fish: good bait + poor rod = a good fish you will often lose (owner pick 2026-12-10: timing, not luck).
Cat look: **A, Kradok** (owner pick 2026-12-09). His basket stall now sells bait and buys fish.

## Rods (crafted, `rod_<mat>`, same tiers as tools)
| Rod | Level | Recipe | Rod power |
|---|---:|---|---:|
| Wood | 0 | planks 2 + rope 1 | 1 |
| Stone | 1 | planks 1 + rope 1 + stone 2 | 2 |
| Iron | 2 | planks 1 + rope 1 + iron 2 | 3 |
| Copper | 3 | planks 1 + rope 1 + copper 2 | 4 |
| Silver | 4 | planks 1 + rope 1 + silver 2 | 5 |
| Gold | 5 | planks 1 + rope 1 + gold 2 | 6 |
| Diamond | 6 | planks 1 + rope 1 + diamond 2 | 7 |
- Rope is already craftable (3 leaves -> 2 rope), so the line reads as real.
- Claude call: rods wear like other tools: uses = `fishing.rodBites` (60) x TOOL_TIERS uses (wood .6 = 36 ... diamond 5 = 300); a use = one real bite. Kradok gives the first wood rod free so a child can try at once.

## Real fish and sea animals (owner 2026-12-09: "base them on real fish, so kids learn about fish and sea animals")
The 12 made-up joke fish are dropped. Each catch shows one short true fact (TH/EN) in the catch card and the fish book. The book also shows where it lives and when it feeds, which fits UK science (habitats, adaptations, Y2-Y6).
| # | Animal (TH / EN) | Where / when | Diff. | Sells | True fact for kids |
|---|---|---|---:|---:|---|
| 1 | ปลาทู / Indian Mackerel | Sea, both | 1 | 1 | Swims in huge schools; many fish together are safer. |
| 2 | ปลาปักเป้า / Pufferfish | Sea, day | 4 | 6 | Gulps water to blow up into a spiky ball when scared. |
| 3 | หมึกกล้วย / Squid | Sea, night | 5 | 10 | 8 arms + 2 long tentacles; squirts ink to escape; comes to light at night. |
| 4 | ปลาตะเพียน / Silver Barb | Creek, both | 1 | 1 | Lives in groups in flowing water and eats water plants. |
| 5 | ปลาหมอ / Climbing Perch | Creek, day | 3 | 4 | Breathes air and can wriggle over land to another pond. |
| 6 | ปลาดุก / Walking Catfish | Creek, night | 4 | 6 | Its whiskers feel and taste food in dark water. |
| 7 | ปลานิล / Nile Tilapia | Pond, both | 2 | 2 | The mother keeps her eggs and babies safe in her mouth. |
| 8 | ปลาช่อน / Striped Snakehead | Pond, day | 3 | 4 | Comes up to gulp air; both parents guard their babies. |
| 9 | ปลาไหลนา / Swamp Eel | Pond, night | 4 | 6 | Almost no fins; hides in mud by day and hunts at night. |
| 10 | ปลากระบอก / Mullet | Mouth, both | 2 | 2 | Sifts tiny food from mud and often leaps out of the water. |
| 11 | ปลาตีน / Mudskipper | Mouth, day | 3 | 4 | Walks on mud with its fins and breathes through its skin. |
| 12 | ปูทะเล / Mud Crab | Mouth, night | 5 | 10 | Walks sideways, hides in mangrove mud, comes out at night. |
- Night animals are the hardest (difficulty 4-5), so night fishing is the big goal.
- Later spots (skull island, deep sea) can add: seahorse, starfish, octopus, barramundi, sea turtle (look only, released, never sold).
- Looks: still chunky toy-clay, but true to the real animal's shape, colours and markings so kids can recognise it in real life. Needs a new concept sheet (Codex) in Kradok style A.

## Bait (Kradok sells it)
| Bait | Price | Chance the harder animal of this spot and time bites (instead of the easy one) |
|---|---:|---:|
| None | free | 10% |
| Worm | 1 coin | 30% |
| Shrimp | 3 coins | 55% |
| Glow lure | 6 coins | 80% |
- Fishing without bait always works (mostly the easy fish).
- Bait is used up when the real bite comes. A nibble scare or an early tap keeps it.

## Landing the fish
Timing only (see option 2 below). On a lost fish the line snaps with a funny splash and the fish waves; the bait is used and the rod loses 1 use (every real bite costs 1 use, caught or lost).

## Two ways to show it (owner picks)
- **1. Tug gauge (rejected 2026-12-10).** After the tap, a short tug-of-war bar shows fish strength vs rod strength for 1.2 s, then the result. Luck decides, so a 4-year-old with a weak thumb is treated the same as a 12-year-old. The 12-year-old plays by choosing bait, rod, spot and time.
- **2. Shorter window (OWNER PICK 2026-12-10, replaces option 1: "looks like it takes skill").** Harder fish shrink the tap window: window = 0.6 s + 0.25 s x rod power - 0.2 s x difficulty (min 0.35 s). Pure timing skill; fast kids win, small kids struggle on hard fish. With this pick the window replaces the luck roll above: tap inside the window = caught, miss = fish gets away (bait still used). Examples: wood rod (power 1) on mackerel (1) = 0.65 s; wood rod on squid (5) = 0.35 s; silver rod (power 5) on squid = 0.85 s.

All numbers go to `TUNING.fishing` and admin.html with Thai labels.

## Fish art (Codex imagegen, 2026-12-10)
`fish-sheet.png`, `fish-01..12.png` (catch cards, Thai typeset after imagegen), `fish-style.md` (features, colours, low-poly parts, biology check). Route: `fish-brief.md` -> codex exec -> zoom check by Claude.
Fix in the 3D build: squid image shows about 9 short arms, model exactly 8 + 2 long tentacles; climbing perch more greenish-silver, less yellow.
