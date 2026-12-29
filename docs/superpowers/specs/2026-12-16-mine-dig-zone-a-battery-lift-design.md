# Mine dig zone A + battery lift (design, owner-approved 2026-12-16)

## Why
Owner picked dig zone A ("hard rock + fixed layout, ore pockets regrow day by day") and asked for the battery that powers the mine lift (D5B, recipe decided 2026-12-10: 1 coal + 1 raw copper ore). Owner then chose "Fixed, keep it": one mine the family builds up and keeps, instead of a new random map each day (overrides D1A for the layout; bats and lift power still reset at 00:00 Bangkok).

## Goals
- One fixed F1-F2 map for everyone (the existing tested generator, locked to one seed).
- Hard rock: walls, floor and everything under them cannot be dug. Only coal pockets and rubble can.
- Coal pockets: coal cells set into the walls (F1 ~10, F2 ~14, TUNING.mine.coalF1/F2). A dug pocket cell comes back at the first sunrise (00:00 Bangkok) at least `TUNING.mine.pocketNights` (1) nights later.
- Rubble: a plug of loose cracked stone across the tunnel into each side room off the main entry->exit route. Dug once, open for good. The main route to F2 is never blocked.
- Permanent: dug rubble and placed lights stay (saved per device under one key, no date).
- Battery: item `battery_small`, recipe from `TUNING.mine.battery.tiers` (only tier 1: coal_ore 1 + copper_ore 1).
- Lift: a cage in the central shaft with a landing on F1 and on F2 and a control panel on F1. Put a battery in the panel -> the lift runs for everyone in that world until 00:00 Bangkok. Stand in the cage -> it rides to the other landing.

## Non-goals (this round)
F3+, boss, copper ore inside the mine (comes on F3-4), lift power shared to online guests (host device only for now), battery tiers 2+.

## Approaches considered
- Layout: (picked) lock the existing generator to a fixed seed - already proven reachable, cheap. / Hand-drawn map - more control, more work, no tests. 
- Hard rock: (picked) new unbreakable blocks `mine_rock` (warm dark grey, no purple/blue) and `mine_floor` (pebble look). / Keep stone and block digging by rule - rules system has no per-block dig veto.
- Lift look: owner already picked D5B from design/mine/img/lift-b.jpg (grey panel with battery slot, yellow lamp, iron cage). Built stand-ins first; sculpts from that picture via the proven gen3d + paint3d + glb_webp route load over them through propInto.

## Left to the builder
Exact lift z position, rubble thickness, stand-in shapes, battery icon (GPT image like the other item icons).
