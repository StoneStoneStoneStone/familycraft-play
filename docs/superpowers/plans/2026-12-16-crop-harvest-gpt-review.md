## High severity

1. **The big phone button will not reliably harvest.** Task 1, lines 57, 65–66. `bMine` is the main button. `bUse` opens the bag. Empty hands and the proposed sickle route to mining or punching because `mainUses` excludes them. The icon also follows the held item, not the target.  
   **Evidence:** `engine/game.js:53,91`, `engine/ui/hud.js:118–124`, `engine/entity/player.js:99–120`.  
   **Fix:** Resolve the contextual action from the aimed crop/tree and held item every frame. Use that same result for the icon and input dispatch. Test actual touchscreen presses.

2. **Players can bypass the sickle requirement and giant minigame.** Tasks 1 and 3, lines 65, 108. Both digging implementations call `harvest()` directly. Charged area digging can also destroy a giant by breaking its soil.  
   **Evidence:** `engine/entity/player.js:169,178–179,248,280,313–315`, `engine/world/farm.js:273–274`.  
   **Fix:** Centralise harvest eligibility across all entry points. Protect giant plots from collateral digging and obstructing block placement.

3. **The giant multiplayer protocol is incomplete.** Task 3, lines 111, 123, 132, 136–137. `{x,y,z,on}` communicates participation but cannot communicate a timed press, synchronise zones or identify a particular growing round. Independent random bars will disagree.  
   **Evidence:** `engine/net/net.js:141,152,197–199,313,321,325–326`.  
   **Fix:** Give each pull session an ID, host-generated zones and shared timing. Send press requests, validate participation and timing, resolve once, broadcast the result, and clean up disconnected or distant helpers.

4. **Guest sickle cuts can duplicate produce.** Task 1, line 66. Every client currently mutates crops and spawns its own networked drops. Two overlapping swings can harvest the same ripe cells before either receives the other's updates.  
   **Evidence:** `engine/entity/player.js:315–326`, `engine/world/farm.js:292`, `engine/net/net.js:194–199`, `engine/entity/things.js:19–29`.  
   **Fix:** Send one row-cut request to the host. Have it validate and resolve each cell once, then broadcast results. Charge durability once for an accepted swing.

5. **Fruit trees have the same duplication problem.** Task 4, line 155. `blk` communicates leaf changes, without recording who successfully shook the tree or its remaining regrowth time. Two guests could both receive apples.  
   **Evidence:** `engine/net/net.js:194–196,321`, `engine/rooms/home.js:236–241,285–298`.  
   **Fix:** Make shaking host-authoritative. Synchronise tree identity, fruit availability and regrowth state through snapshots and updates. Test simultaneous shakes and late joins.

6. **One networked drop does not guarantee one reward.** Task 3, lines 123, 132. Each device independently adds nearby drops to inventory before broadcasting `took`. A racing pickup can credit multiple players. A partially full stack can also discard the remaining carrots. Guest inventories are not persisted.  
   **Evidence:** `engine/entity/things.js:35–40`, `engine/items/items.js:132–137`, `engine/game.js:133–139`.  
   **Fix:** Define the reward recipient, arbitrate pickup once, retain inventory overflow, and test actual inventory totals across devices. Award discovery on the appropriate device.

7. **The proposed lift and sickle animations will play incorrectly.** Tasks 1–2, lines 66, 70, 97. `FC_Tap` exists inside `assets/anim/FC_Charge.glb`, but `type:'mine'` selects legacy motion. The proposed sickle lacks `tool`, so it resolves as a hand. `beginSwing({type:'raise',deg:150})` ignores `deg`, selects a swing profile and retains the equipped item.  
   **Evidence:** `engine/entity/player.js:139–157,445`, `engine/entity/charge.js:24–35`, `engine/entity/character.js:667–676,696`, `engine/entity/kayanim.js:26–30`.  
   **Fix:** Implement explicit sickle and crop-lift actions, attach the harvested crop overhead, and register any new clips in `engine/net/net.js:39–42`.

8. **Long sickle rows will leave produce behind.** Task 1, lines 54, 66. The magnet reaches only 1.8 cells. A diamond sickle cuts up to 15. Most drops will remain in the field, contradicting the agreed flying-produce behaviour.  
   **Evidence:** `engine/data/tuning.js:33`, `engine/entity/things.js:36–40`, `engine/entity/player.js:316,325–326`.  
   **Fix:** Give harvested drops a targeted flight toward the cutter, then use normal pickup handling. Test the farthest cell and a full bag.

9. **The old-save sickle gift is underspecified.** Task 1, lines 37–45, 59, 67. The starter kit is in `home.js`, omitted from Task 1. `game.js` reconstructs saves explicitly, so setting `saved.gotSickle` alone will not persist it. A full bag can silently reject the gift.  
   **Evidence:** `engine/rooms/home.js:40–46`, `engine/game.js:66–87,142–144`, `engine/items/items.js:132–137`.  
   **Fix:** Follow the existing seed-gift migration, including overflow drops, persistent flag, version carry and fresh-save handling. Test full bags, reloads and broken sickles.

10. **Existing admin data can erase all seven recipes.** Task 1, lines 53, 63. Loading a previously published recipe list replaces the entire `RECIPES` array. The game already protects the bone sword against this issue.  
    **Evidence:** `engine/data/tuning.js:163–165,196–198`, `engine/items/items.js:86–90`.  
    **Fix:** Restore missing sickle recipes after applying older data, preserving deliberate overrides. Test with a pre-harvest admin snapshot.

11. **Fruit-tree migration could break existing islands.** Task 4, lines 148–151. Worlds store numeric block IDs. Inserting `fruit_leaves` beside ordinary leaves shifts existing IDs. Existing islands load saved blocks directly, so changing terrain generation alone gives them no apple trees.  
    **Evidence:** `engine/world/voxel.js:9–47,269–270`, `engine/rooms/home.js:66–82`.  
    **Fix:** Append the block ID. Convert eligible intact existing crowns once, preserve player structures and felled trees, and integrate the same identity into mature-tree regrowth.

## Medium severity

12. **The co-op difficulty calculation is off by one.** Task 3, lines 124, 129, 137. The algorithm treats `helpers` as total players, while Step 3 defines it as other players. Two children would receive 20% instead of 40%. Four would receive 60% instead of 75%.  
    **Evidence:** `engine/net/net.js:117,325–326` tracks remote players separately. Spec §3 explicitly counts players.  
    **Fix:** Use `participants = 1 + eligibleRemotes`. Confirm how random individual zone widths interact with fixed total coverage. Use bounded placement so two wide zones cannot cause an endless retry.

13. **The required quick hand-pick motion is missing.** Tasks 1–2, lines 58, 65, 97. The plan preserves ordinary harvesting and adds a first-find lift, but never implements the agreed 0.25–0.35-second keyed twist/pull. Sickle harvesting also happens before the swing starts.  
    **Evidence:** `engine/entity/player.js:135–138,313–331,435–447`.  
    **Fix:** Add the hand-pick clip and execute harvest effects at animation contact. Queue the first-find lift after the action finishes.

14. **First-find ownership and popup sequencing are ambiguous.** Task 2, lines 86–97. `learnedCrops` is room-save history. `cards` is device-local. The plan does not define migration between them, distinguish pending discoveries, or prevent multiple first finds from a mixed row overwriting each other.  
    **Evidence:** `engine/game.js:67,132–144`, `engine/data/cards.js:1–24`, `engine/entity/player.js:327–330`, `tests/crops.test.mjs:90–92`.  
    **Fix:** Define legacy discovery policy, use distinct normal/giant IDs, deduplicate pending cards, and queue complete lift-plus-popup sequences. Keep legacy save compatibility.

15. **Fertiliser has no complete guest or lifecycle handling.** Task 3, lines 107–120, 127–133. The existing network handler recognises only till, water, dry and crop. The plan omits sack consumption, repeated application, removed crops, destroyed soil and snapshot cleanup.  
    **Evidence:** `engine/entity/player.js:301–311`, `engine/net/net.js:197–199`, `engine/world/farm.js:241,273–274,292–300`, `engine/rooms/home.js:289`.  
    **Fix:** Define host-confirmed application, consume exactly one sack on success, synchronise rounds and flecks, and clear stale state. Preserve the optional seventh crop-save field for regrowing plants.

16. **Wild corn needs an explicit regression test.** Task 1, lines 27–28, 54–55. The review focus mentions wild cells, but `rowSkipsOthers` contains none. Island corn is on locked ground and must return to stage 1. Water spinach returns to stage 2 with `regrowing=true`. Ordinary corn disappears from the map.  
    **Evidence:** `engine/rooms/island-zones.js:27,64–77`, `engine/entity/player.js:317–323`, `engine/world/farm.js:245–250`.  
    **Fix:** Test all three behaviours in a mixed row on host and guest. Check map absence for removed corn instead of expecting a stored stage of −1.

17. **The pull bar and card can trap or confuse young players.** Tasks 2–3, lines 94, 100, 130, 136–140. There is no cancellation rule, movement handling, zero-stamina policy, modal input blocking or protection against accidental repeated taps. Existing movement blocking covers the fishing reveal only.  
    **Evidence:** `engine/game.js:90–91,117,149–150`, `engine/rooms/fishing.js:82–93`, `engine/entity/player.js:76`.  
    **Fix:** Add a visible cancel control, clear tap guidance, input capture, safe interruption and retry behaviour. Test Thai and English at 844×390 and a smaller landscape viewport with XL controls.

18. **The fertiliser shop integration is incomplete.** Task 3, line 112. The trading boat exists, but its three daily offers are drawn from a seeded pool. Guests cannot buy. `harvest.fertiliser.price` will not automatically enter that pool.  
    **Evidence:** `engine/world/trade-day.js:24–30`, `engine/rooms/trade-shop.js:38,62–69,81–85`, `engine/data/tuning.js:47`.  
    **Fix:** Specify guaranteed versus rotating availability, connect the price to the stock calculation, and test refunds, full bags and guest behaviour.

19. **The referenced art sources are missing from this worktree.** Tasks 1–2, lines 69, 79, 98. `design/harvest/`, its approved mockup, generated frames and the referenced `gen.sh` are absent here.  
    **Evidence:** `.gitignore:3` excludes `design/`. The current `design/` contains only `family-v4`.  
    **Fix:** Locate and stage the approved source assets before implementation. Document reproducible paths and include production assets in version control.

20. **The existing crop test becomes nondeterministic.** Tasks 1–5, lines 71, 101, 141, 169. A randomly generated giant carrot can invalidate the existing normal-carrot assertion. Direct calls also bypass the real animation and input paths.  
    **Evidence:** `tests/crops.test.mjs:39–50,90–92`.  
    **Fix:** Disable giant chance in ordinary regression fixtures. Add deterministic giant fixtures and real-input integration tests, including disconnects and late joins.

## Low severity

21. **The wood sickle icon filename is wrong.** Task 1, lines 44, 48, 69. `PAINTED` exists and automatically includes items with `line` and `mat`. The wood ID requires `sickle.png`, not `sickle_wood.png`. Fertiliser needs separate registration.  
    **Evidence:** `engine/ui/hud.js:61–67`, `engine/items/items.js:104–107`.  
    **Fix:** Match filenames to actual item IDs and verify every icon loads.

22. **The proposed fanfare sound is unavailable.** Task 2, line 97. `harvest`, `star` and `pop` exist. There is no `fanfare` sound case.  
    **Evidence:** `engine/fx/fx.js:232,258–261`.  
    **Fix:** Implement the agreed three-note cue explicitly. Check that giant press, miss and success sounds are distinct.

23. **Admin auto-rows need appropriate precision.** Lines 7, 19, 21. Nested arrays are supported, but the ordinary numeric step is 0.1, unsuitable for a 0.005 giant probability. Array indices also need meaningful tier and player labels.  
    **Evidence:** `admin.html:272,328–337`, `engine/data/tuning.js:166–168`.  
    **Fix:** Use probability steps of 0.001, integer steps for counts, explicit Thai labels and validation for zone widths and positive timing.

24. **Several gameplay decisions require owner confirmation.** Lines 63, 107, 112, 124, 137, 149–151. The agreed spec does not establish sickle recipe costs or durability, three-coin fertiliser, 2.2× giant scale, three-cell helper range, mandatory open helper bars, three apple trees, three apples or two nights.  
    **Evidence:** Existing balance and availability are defined in `engine/items/items.js:94–107`, `engine/data/tuning.js:33–47`, `engine/world/trade-day.js:24–30`.  
    **Fix:** Present these as proposed defaults. Also confirm guest reward ownership and whether a first giant unlocks the ordinary card.

**Verified references:** `engine/core/i18n.js:21–27`, `engine/data/cards.js:9–24`, `islandTrees()` in `engine/rooms/home-island.js:41`, `crossed()` in `engine/world/regrow.js:11`, and `FC_Tap` are genuine. Their integration needs the corrections above.

## Verdict

**Do not implement the plan unchanged.** The touch controls, multiplayer authority and save migration need revision first.  
**Keep the agreed design.** Its main mechanics fit the existing engine once those integration gaps are addressed.  
**Review scope:** Read-only plan and source inspection completed. No files edited or tests executed.
