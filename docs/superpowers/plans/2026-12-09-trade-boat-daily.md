# Daily Trading Boat + Boss Otter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The trading boat at the home pier comes every morning and leaves every evening; Boss Otter (เถ้าแก่นาก) buys crops, sells 3 daily items and gives one family order a day.

**Architecture:** Pure rules (schedule, daily stock, order, prices) live in one new module with no DOM, tested by plain node. The home room drives the boat from the clock and swaps the deck blocks; Boss Otter is a normal NPC in `engine/entity/npc.js`; one new shop panel module draws sell/buy/order. The host owns trade day + order progress and sends them to guests.

**Tech Stack:** three.js ES modules, no build step; node `assert` tests; puppeteer in-game tests against `node serve.mjs` on :8787 (already running — never start it from Bash); Blender 5.3 + `kaykit-chibi-rig` skill for the 3D model.

**Spec:** `docs/superpowers/specs/2026-12-08-trade-boat-daily-design.md` (approved 2026-12-09). Lines: `design/trade-boat/merchant/boss-otter-dialogue.md`. Art: `design/trade-boat/merchant/poses2/*.png`, `story2-turnaround.png`.

## Global Constraints

- Every number lives in `TUNING.tradeBoat` (`engine/data/tuning.js`) with a Thai label in `admin.html` `TUNE_TH`.
- Engine JS: no `//` comment in the middle of a code line (use `/* */`); run `zsh tests/syntax.sh` after every engine edit → `syntax ok`.
- Names: Thai "เถ้าแก่นาก", English "Boss Otter", NPC id `otter`. All player text TH + EN.
- No voice this round (no ElevenLabs). Lines have no voice clip (`null`).
- No pushy selling: "not enough coins" line is gentle, nothing is lost.
- No purple in any UI.
- Many files (`admin.html`, `tuning.js`, `home.js`…) carry other sessions' uncommitted edits: commit only my own hunks (`git diff <file>` → write my hunks to a patch → `git apply --cached patch`), never `git add` a whole shared file, never stash/reset.
- Commit only when the owner orders it; the "Commit" steps below stage + commit locally only after that order (until then, stop at "staged ready").
- QA in landscape only (viewport 1180×560).

## Review Focus

1. Player standing on the deck at 18:30 → the boat must wait (message "รอทุกคนลงจากเรือก่อนนะ"), never sail off and drop them in the sea. Test in Task 2.
2. Loading a save made at night (boat away) or mid-afternoon (boat docked) → deck blocks match the phase at load, no walking on water, no missing floor. Test in Task 2.
3. Guest delivers to the order while the host's packet is late, or two players finish the order at the same moment → reward given once per player, count never goes above the need. Test in Task 3 (`applyDelivery` clamps) and Task 4.
4. Selling with 0 of a crop / buying with exactly the price / buying with one coin short → no negative coins, no item without paying. Test in Task 1.
5. Day counter after a long sleep (clock jumps 18:00 → 7:00 across the 6:00 arrival) → trade day still goes up by one, new stock shows. Test in Task 2.

---

### Task 1: Trade rules module + tuning

**Files:**
- Create: `engine/world/trade-day.js`
- Modify: `engine/data/tuning.js` (add `tradeBoat` block), `admin.html` (TUNE_TH labels)
- Test: `tests/trade-day.test.mjs` (plain node, no browser)

**Interfaces:**
- Produces:
  - `boatPhase(h: number, T = TUNING.tradeBoat) -> 'away'|'arriving'|'docked'|'leavingSoon'|'leaving'`
  - `dailyStock(day: number, T) -> [{ id: string, price: number }] (length T.stockCount)`
  - `newOrder(day: number, T) -> { day, need: {cropId: n}, got: {cropId: n}, done: false }`
  - `applyDelivery(order, cropId, have: number) -> number` (how many were taken; mutates `order.got`, sets `done`)
  - `sellValue(cropId, n, T) -> number`
  - `canBuy(coins: number, price: number) -> boolean`
- `TUNING.tradeBoat` default values (spec "Claude's call 4"):
  `{ arrive: 6, docked: 6.5, warn: 18, leave: 18.5, gone: 19, sailSec: 20, sell: { carrot: 2, waterspinach: 2, tomato: 3, corn: 4 }, stock: { seeds: 3, seeds_waterspinach: 3, seeds_tomato: 4, seeds_corn: 5, apple: 3, rope: 4, planks: 5 }, stockCount: 3, stockMul: 1, orderMin: 4, orderMax: 8, orderKinds: [1, 2], orderCoins: 15, orderSeeds: 5 }`

- [ ] **Step 1: Write the failing test** `tests/trade-day.test.mjs`:
```js
import assert from 'node:assert/strict';
import { boatPhase, dailyStock, newOrder, applyDelivery, sellValue, canBuy } from '../engine/world/trade-day.js';
import { TUNING } from '../engine/data/tuning.js';
const T = TUNING.tradeBoat;
assert.equal(boatPhase(3, T), 'away'); assert.equal(boatPhase(6.2, T), 'arriving'); assert.equal(boatPhase(12, T), 'docked');
assert.equal(boatPhase(18.2, T), 'leavingSoon'); assert.equal(boatPhase(18.7, T), 'leaving'); assert.equal(boatPhase(20, T), 'away');
assert.deepEqual(dailyStock(7, T), dailyStock(7, T));                          /* same day, same stock on every device */
assert.notDeepEqual(dailyStock(7, T), dailyStock(8, T));
assert.equal(new Set(dailyStock(7, T).map(s => s.id)).size, 3);
const o = newOrder(5, T), total = Object.values(o.need).reduce((a, b) => a + b, 0);
assert.ok(total >= 4 && total <= 8); assert.ok(Object.keys(o.need).every(id => id in T.sell));
const id = Object.keys(o.need)[0];
assert.equal(applyDelivery(o, id, 100), o.need[id]);                           /* never takes more than needed */
assert.equal(applyDelivery(o, id, 5), 0);
assert.equal(applyDelivery(o, 'gel', 5), 0);
assert.equal(sellValue('corn', 3, T), 12); assert.equal(sellValue('corn', 0, T), 0); assert.equal(sellValue('gel', 3, T), 0);
assert.equal(canBuy(5, 5), true); assert.equal(canBuy(4, 5), false);
console.log('trade-day ok');
```
- [ ] **Step 2:** Run `node tests/trade-day.test.mjs` → FAIL (module not found).
- [ ] **Step 3:** Add `tradeBoat` to `TUNING` with the values above and a `/* */` comment; add TUNE_TH labels (`tradeBoat:'เรือค้าขายรายวัน', arrive:'เรือโผล่ (โมง)', docked:'เรือจอดเทียบท่า (โมง)', warn:'บอกใกล้ออกเรือ (โมง)', leave:'เรือออก (โมง)', gone:'เรือหายลับ (โมง)', sailSec:'เวลาแล่นเข้า/ออก (วินาที)', sell:'ราคารับซื้อผลผลิต (เหรียญ/ชิ้น)', stock:'ของในร้านและราคา (เหรียญ)', stockCount:'ของในร้านกี่อย่างต่อวัน', stockMul:'คูณราคาของในร้าน', orderMin:'ใบสั่ง: ผลผลิตน้อยสุด (ชิ้น)', orderMax:'ใบสั่ง: ผลผลิตมากสุด (ชิ้น)', orderKinds:'ใบสั่ง: ผลผลิตกี่ชนิด [น้อย, มาก]', orderCoins:'รางวัลใบสั่ง (เหรียญ)', orderSeeds:'รางวัลใบสั่ง (ถุงเมล็ด)'`) — check each key is not already labelled differently; reuse if same meaning.
- [ ] **Step 4:** Write `engine/world/trade-day.js`. Seeded random from `day` (mulberry32 of `day * 7919 + 13`), pick without repeats; `docked` = `[T.docked, T.warn)`, `arriving` = `[T.arrive, T.docked)`, `leavingSoon` = `[T.warn, T.leave)`, `leaving` = `[T.leave, T.gone)`, else `away`. Prices `Math.round(T.stock[id] * T.stockMul)`.
- [ ] **Step 5:** Run `node tests/trade-day.test.mjs` → `trade-day ok`; `zsh tests/syntax.sh` → `syntax ok`.
- [ ] **Step 6: Commit** (only my hunks of tuning.js/admin.html) `feat: daily trading boat rules (schedule, daily stock, family order)`.

### Task 2: Boat comes and goes on the clock

**Files:**
- Modify: `engine/rooms/home-island.js` (export `tradeBoatCells`, deck fill/clear helpers), `engine/rooms/home.js` (state, update, save/load), `engine/world/trade-boat.js` (smoke puff while sailing only if it has none — reuse existing funnel smoke)
- Test: `tests/trade-boat-day.test.mjs` (puppeteer)

**Interfaces:**
- Consumes: `boatPhase` (Task 1).
- Produces on the home room `R`:
  - `R.trade = { day: number, order, phase, onDeck: boolean }` (saved under `trade` in the home save: `{ day, order }`)
  - `R.setTradeDeck(game, on: boolean)` — places / removes the `boat_deck` floor + wall cells from `tradeBoatCells()`; removes nothing that is not `boat_deck`.
  - `R.tradeUpdate(game, dt)` — called from the room `update`; moves `pier.userData.trade` mesh: away = hidden, arriving/leaving = slides along -x from `TRADE_BOAT.cx - 30` over `T.sailSec`, docked/leavingSoon = at the dock; deck blocks on only when docked/leavingSoon; on each new `arriving` (or a phase jump from away straight to docked, e.g. sleep) `day += 1` and if `order.done` → `newOrder(day)`; bus event `game.bus.emit('trade', { phase, day })`.
  - Leaving while any local or remote player stands inside `TRADE_BOAT.area` at deck height → stay docked, `hud.say` TH "รอทุกคนลงจากเรือก่อนนะ" / EN "Waiting for everyone to step off the boat" every 6 s.

- [ ] **Step 1: Write the failing test** `tests/trade-boat-day.test.mjs` (pattern of `tests/boat.test.mjs`, url `game.html?debug&fresh`), checks:
  - `C.awayAtNight`: `g.day.set(2)`, wait 600 ms → trade mesh `visible === false` and no `boat_deck` at `(TRADE_BOAT.cx, 1, TRADE_BOAT.cz)`.
  - `C.dockedAtNoon`: `g.day.set(12)` → mesh visible at dock (±0.3) and `boat_deck` back at that cell.
  - `C.dayUp`: day at 12 = d; `g.day.set(20)` then `g.day.set(12)` (sleep jump) → `R.trade.day === d + 1`.
  - `C.waitsForRider`: put player on deck cell at y 2.01, `g.day.set(18.6)`, wait 3 s → still docked, deck block present; move player to pier → within `sailSec + 2` s mesh moved > 5 cells west.
  - `C.loadNight` / `C.loadDay`: save at 2 and reload → no deck; save at 13 and reload → deck present.
  - `errs.length === 0`.
- [ ] **Step 2:** Run `node tests/trade-boat-day.test.mjs` → FAIL (`R.trade` undefined).
- [ ] **Step 3:** Implement in home-island.js / home.js as in Interfaces. `W.lock` keeps locking the area always (blocks or not). Use `game.world.set` + the same remesh call buildPier uses.
- [ ] **Step 4:** Run the test → all `C.*` true; `zsh tests/syntax.sh`; `node tests/boat.test.mjs` still passes (family boat untouched).
- [ ] **Step 5:** Screenshot `design/trade-boat/qa/arrive-1.jpg` (boat half-way in at 6:10) and look at it.
- [ ] **Step 6: Commit** `feat: trading boat sails in at dawn and leaves at dusk`.

### Task 3: Boss Otter NPC, portraits and lines

**Files:**
- Create: `img/npc/otter/{greet,story,wink,point,order,joy,sorry,wow,far,bye,laugh}.webp` (from `design/trade-boat/merchant/poses2/*.png`: flood-fill white → transparent, trim, height 600, `cwebp -q 82`)
- Modify: `engine/entity/npc.js` (`NPCS.otter`), `engine/rooms/home.js` (add NPC at `TRADE_BOAT.trader` facing +x when docked; hide when away)
- Test: extend `tests/trade-boat-day.test.mjs`

**Interfaces:**
- `NPCS.otter = { id: 'otter', file: 'models/npc-otter.glb', size: 1.3, th: 'เถ้าแก่นาก', en: 'Boss Otter', bust: 'img/npc/otter/', ext: '.webp', voice: null, subjects: [], levels: [], shop: true, lines: {th, en}, words: {...} }` — lines from `boss-otter-dialogue.md` grouped by key: `first` (4), `morning` (2), `open`, `sold`, `bought`, `poor`, `orderNew`, `orderPart`, `orderDone` (2), `orderAlready`, `soon`, `bye`, `chat` (5). Each entry `[pose, null, text]`.
- Until Task 6 delivers the glb, `file` points to `models/npc-otter.glb` and `Npcs.add` must not throw when it is missing: fall back to a flat bust billboard (the `greet` webp on a sprite at the counter). Check how `add` handles a 404 first; add the fallback only if it throws.
- `npc.js` `talk(n)` for a def with `shop: true` → plays `first` lines once (flag `R.trade.met` saved), otherwise one `morning` (or `soon` if phase is leavingSoon) line plus one random `chat` line at most once per day, then calls `game.tradeShop.open(n)` (Task 4).

- [ ] **Step 1:** Add test checks: `C.otterAt` (NPC exists near `TRADE_BOAT.trader` at noon, hidden at 2), `C.firstTalk` (talk → dialog shows "หวัดดี! ฉันเถ้าแก่นาก" with bust `img/npc/otter/greet.webp`), `C.busts200` (all 11 webp return 200).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Make the webps (scratch script in the scratchpad, not in the repo), add `NPCS.otter`, hook talk.
- [ ] **Step 4:** Run → pass; syntax ok; zoom screenshot of the dialog `design/trade-boat/qa/talk-1.jpg`: no clipped Thai text, bust not cut at the cap.
- [ ] **Step 5: Commit** `feat: Boss Otter on the trading boat, with portraits and lines`.

### Task 4: Shop panel (sell, buy, order) + online sync + telemetry

**Files:**
- Create: `engine/ui/trade-shop.js`, `css/trade-shop.css` (link it where the other panel css is linked in `game.html`)
- Modify: `engine/game.js` (create `game.tradeShop`), `engine/net/net.js` (`case 'trade'`, `case 'tdel'`), `engine/rooms/home.js` (host broadcast)
- Test: extend `tests/trade-boat-day.test.mjs`; `tests/together.test.mjs` pattern for a 2-page host/guest check

**Interfaces:**
- Consumes: Task 1 functions, `R.trade` (Task 2), `NPCS.otter` lines (Task 3), `game.coins.add/spend`, `game.inv.count/add/remove`.
- Produces `class TradeShop { open(npcNode), close(), refresh() }` with three tabs in one wooden panel (same look as the craft panel, `css/wood.css` vars): **ขาย/Sell** (4 crops: icon, have, price, buttons "ขาย 1" / "ขายหมด"), **ซื้อ/Buy** (today's 3 items, price, button greyed with `poor` line when short), **ใบสั่ง/Order** (clipboard: each crop `got/need` with a tick when full, button "ส่งของ"). Each action makes Boss Otter say the matching line in the dialog strip with its pose.
- Order finished → every player on the island gets `orderCoins` coins + `orderSeeds` seed packs (`seeds` of the crop with the fewest owned) in their own save, once per order (`order.paid` set of player ids kept by host; guest pays itself when it receives `done` with an id it has not paid).
- Net: guest delivery sends `{ k: 'tdel', id, n }`; host runs `applyDelivery` with `n` as `have` and broadcasts `{ k: 'trade', day, order }`; guest takes items out of its own bag only for the count the host accepted (host replies `{ k: 'tdok', to, id, n }`). Host also sends `trade` on join (`snap`).
- Telemetry: `game.track('trade_sell', { id, n, coins })`, `trade_buy { id, price }`, `trade_order_done { day, together }`.

- [ ] **Step 1:** Test checks: `C.sell` (3 corn → coins +12, corn 0), `C.sellNone` (0 corn → button disabled, coins same), `C.buy` (coins = price → item +1, coins 0), `C.poor` (price-1 → no change, dialog text contains "เหรียญยังไม่พอ"), `C.orderPart` (deliver half → got shows, items removed), `C.orderDone` (deliver rest → coins +15, seeds +5, `done`), `C.noDouble` (deliver again → 0 taken, no reward), 2-page: `C.guestSees` (guest delivery shows on host order within 2 s), `C.bothPaid` (each page +15 coins once).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement panel, net cases (validate types like the other cases: `int()`, `typeof id === 'string' && id in T.sell`), telemetry.
- [ ] **Step 4:** Run → pass; syntax ok; `node tests/together.test.mjs` still passes.
- [ ] **Step 5:** Screenshots at 1180×560 of each tab, zoom-check Thai text, button sizes, no overlap (`design/trade-boat/qa/shop-{sell,buy,order}.jpg`).
- [ ] **Step 6: Commit** `feat: Boss Otter's shop: sell crops, three daily items and the family order`.

### Task 5: Admin + parents' page check

**Files:** Modify `admin.html` only if Task 1 labels need grouping; check the parents' page lists the new `trade_*` events (grep the telemetry consumer; add TH names `ขายผลผลิต`, `ซื้อของ`, `ส่งใบสั่งครบ` where event names are mapped).
- [ ] **Step 1:** Open `http://localhost:8787/admin.html`, find the เรือค้าขายรายวัน group, change `orderCoins` to 20, reload game, finish an order → +20. Reset to 15.
- [ ] **Step 2: Commit** `feat: trade boat numbers and events in admin and parents' page`.

### Task 6: Boss Otter 3D on the KayKit rig

**Files:** Create `models/npc-otter.glb`; Blender work files in `design/trade-boat/merchant/3d/` (gitignored).
- [ ] **Step 1:** Invoke the `kaykit-chibi-rig` skill and follow it (rigid pieces + KayKit hand mesh): body from `story2-turnaround.png` — light oak fur, cream belly/muzzle, red flat cap, cream shirt sleeves, dark green waistcoat with buttons, red neckerchief, dark brown shorts, closed oak satchel with brass clasp on a right-shoulder→left-hip strap, long round tail. No coins, bell or book. Free route only (no paid generators).
- [ ] **Step 2:** Render front/side/back + idle and wave clip frames, zoom-check against the turnaround (cap, waistcoat, satchel, hands clean), send the sheet to the owner and wait for OK.
- [ ] **Step 3:** Export glb (size close to `models/npc-beaver.glb`), remove the sprite fallback use, check in game at the counter: `design/trade-boat/qa/otter-3d.jpg`.
- [ ] **Step 4: Commit** `feat: Boss Otter 3D model on the KayKit rig`.

### Task 7: Final check

- [ ] `zsh tests/syntax.sh`, `node tests/trade-day.test.mjs`, `node tests/trade-boat-day.test.mjs`, `node tests/engine.test.mjs`, `node tests/boat.test.mjs`, `node tests/together.test.mjs` → all pass (note machine-load timing failures separately, as before).
- [ ] One full in-game day at fast clock in landscape: arrive, talk, sell, buy, order, leave; contact sheet to the owner.
- [ ] Update the shared notes file `trade-boat.md` and `docs/marketing/story-log.md` (one tellable moment).
