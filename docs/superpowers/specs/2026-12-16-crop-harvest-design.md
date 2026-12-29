# FamilyCraft crop harvest: spec (owner picks 2026-12-16)

Status: ALL agreed 2026-12-16. Card = A oak frame (monster-card family, sprout badge); giant = gold card with the smiling giant crop. No game code yet.
Decision page: https://claude.ai/artifact/AM7KgMKMjxDiGAgofJqVo5 (round 3)

## 1. Two crop groups
| Group | How | Crops now | Later |
|---|---|---|---|
| Sickle | Sickle in 7 tiers cuts a row, produce flies to the player | corn, water spinach | rice, wheat |
| Hand | Walk close, the big button turns into a hand, tap: twist/pull, produce flies in | carrot, tomato | potato, pumpkin, strawberry |

- Sickle cells per swing by tier: wood 1, stone 2, iron 3, copper 4, silver 6, gold 9, diamond 15 (same 7-tier order as the watering can).
- No scissors. One harvest tool.
- Hand picking reuses the ground-drop magnet (engine/entity/things.js, TUNING.pickup.magnet).
- Motion: keyed Blender FC clips, 0.25–0.35 s for hand moves; the sickle swing follows the tool-motion rule (frame-by-frame check).

## 2. Fruit trees (apple)
- Tap the trunk with an empty hand (or anything but an axe): the tree shakes, ripe fruit drops and rolls to the player.
- New fruit-tree block type with visible fruit; fruit regrows after N nights (reuse the tree-regrow system).
- Leaves keep their current 20% apple drop for now.

## 3. Giant crops (jackpot)
- Only some crops: carrot now; pumpkin and watermelon later.
- Chance: 0.5% without fertiliser, 3% with special fertiliser (TUNING, admin).
- Special fertiliser: a sack item, 1 sack = 1 plot for 1 growing round; soil shows gold-green flecks (vertex colour only).
- Giant crops only: a pull bar.
  - The marker is the crop itself (carrot, pumpkin, watermelon icons).
  - Gold zones are random every time: 1 or 2 zones, centre or ends, each 10–25% wide.
  - Marker sweeps back and forth, 1.4 s per lap.
  - Tap on gold = it comes out. Miss = it does not come out, costs 8 stamina, try again; the crop never disappears.
  - Co-op: everyone nearby can press. The gold grows a lot and visibly:
    1 player 20%, 2 players 40%, 3 players 60%, 4 players 75%. The helpers' hand icons sit above the bar.
- Sounds: "oomph" on each press, a deep "pop" + dirt burst + small camera shake on gold, a rubber-band "boing" + stagger on a miss.
- Yield: a giant carrot = 5 carrots (tuning).

## 4. First-find card
- The first time a device harvests a crop type (and the first giant of a type): the character lifts the crop overhead (0.8 s, short 3-note fanfare), then a "New card!" popup.
- After that, harvest is the quick tap. No random repeat cards.
- Card content (TH+EN): crop name, the part we eat (root / fruit / leaf-stem / seed), real days to grow (TUNING.crops.realDays), main vitamin, and the benefit fact (already in CROPS[].fact).
- Giant crops get a gold card.
- Button: "Put in the book". Save ownership like engine/data/cards.js (device-local).

## 5. Later / separate jobs
- Harvest party / count-the-crate minigame: a future event.
- One in-game collection book for everything (crops, fish, monsters), opened mid-screen with tabs: a separate job extending design/cards/cards-spec.md. Harvest only records "discovered".

## 6. Tuning keys (tuning.js + admin.html)
`harvest.sickleCells [1,2,3,4,6,9,15]`, `harvest.giantChance 0.005`, `harvest.giantChanceFert 0.03`, `harvest.giantYield 5`,
`harvest.bar.lapSec 1.4`, `harvest.bar.zoneMin 0.10`, `harvest.bar.zoneMax 0.25`, `harvest.bar.coopWidth [0.20,0.40,0.60,0.75]`, `harvest.bar.missStamina 8`,
`harvest.fertiliser.rounds 1`, `fruitTree.regrowNights`.

## Art made (design/harvest/gen, all GPT)
h1-quick, h2-lift, giant-bar, apple-tree, lp-fert, bar, markers, card-a, card-b, card-gold, plus round-1 art.
Owner OK'd the smiling face on giant crops only; regular crops have no face.

## UI rule for the popup
Use the game's real dialog kit, never CSS pills: title = img/ui/dlg/name-plate.svg, fact box = panel-v2.svg + paper-tile.svg, button = btn-primary.svg + next-arrow.svg (same as css/npc.css). Mockup: design/harvest/card.html.
