# Skull Island Journey Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal** — Give Captain Walrus a day-one boat quest, let any family member build from their bag, then let each player steer a Pocket Tug through the Sea Gate in both directions.

**Architecture** — Home owns one shared unlock. Each player owns their quest prompt, inventory and driving input. Both shores use one voyage controller, existing peer state and the host-led room reload.

**Tech stack** — Three.js ES modules, DOM HUD, canvas minimap, Puppeteer with local Chrome.

**Spec** — Owner decisions of 2026-12-17 take precedence over earlier options in `/private/tmp/claude-501/s/906345287072/scratchpad/HARBOUR-SPEC.md`. Read that file and the sibling `pocket-tug.js` and `sea-gate.js` before porting. Below, `HARBOUR` means `../fc-harbour-design/design/harbour`. Line references use the pre-change checkout at `94f7115` including local edits.

## Global Constraints

- Ship Phase 1 separately with the existing round trip working. No waiting for a quest, conversation, day change, harbour repair, paint or second kit. Keep `TUNING.boat.planks=12` and `rope=3` (engine/data/tuning.js:134). Leave trade, fishing, leaf drops and the sea shader alone.
- Landscape only. Every visible string, hint, button and accessible name has Thai and English. Use existing i18n for dialogue and bilingual labels where the board already does. Never purple.
- **T** in a Files list means both `engine/data/tuning.js` beside line 134 and `admin.html` beside line 166. Put every new number there, including offsets, timing, FX, HUD sizing and ported model parameters. Use flat `TUNING.harbour` keys and `TUNE_TH.harbour='ท่าเรือผจญภัย'` with `TUNE_TH.harbourFields` (renderer lines 356–363). Give each key a specific Thai label with units. Use CSS variables for tuned dimensions. Defaults below are proposed where the owner gave none.
- Start once from repo root with `PORT=8901 HOST=127.0.0.1 node serve.mjs`. In a second shell set `export URL='http://127.0.0.1:8901/game.html?debug&fresh'`. Strip `fresh` for reloads and joins. Adapt hardcoded 8787 URLs in the listed legacy tests to this base.
- Follow `tests/leaf-rope.test.mjs:3–7` and `tests/water-can.test.mjs:6–16` for puppeteer-core, Chrome flags, 844×390, pageerror capture, `window.__g?.player?.model` readiness and page.evaluate. Wait for asynchronous NPCs explicitly. Use `g=window.__g`, `R=g.room`, `P=g.player`, `H=TUNING.harbour`. Use node:assert/strict on the returned observation object `r` in Node, require zero page errors, close browsers in finally and exit nonzero on failure.
- Each red run must fail on the stated behavior. Each green run must print PASS and exit 0. In each test also check every numeric harbour key has a nonempty Thai field label by reading admin.html, following its group structure. At commit steps stage only listed changes with `git add -p` and explicitly add new files. Preserve unrelated local edits.

## Review Focus

1. A guest disappears while gathering or during reload. Remove stale tugs, count live peers and allow one host departure (Tasks 7, 10).
2. Two tugs spawn together or overlap a swimmer. Separate hulls deterministically without moving the walker, damage or sinking (Tasks 5, 7).
3. An old save has a built boat, plank deck or offshore player. Preserve the unlock and bag, clear only legacy deck blocks and recover dry on ordinary reload (Tasks 2, 9).
4. A phone loses pointer capture while steering and boosting. Release only the affected hold and restore walking controls ashore (Task 6).
5. Sunset, dawn and a night crossing must leave both towers, buoys and every cabin readable without duplicate lights (Tasks 5, 8, 9).

## Phase 1 — Captain, first quest and shared build

### Task 1 — Put Captain Walrus beside the frame and on both maps

**Files** — Add `models/npc-walrus.glb`, `img/npc/walrus/smug.webp`, `engine/rooms/quest-walrus.js`, `tests/walrus.test.mjs`. Edit `engine/rooms/home.js:144–172,308–313` and T.

**Interfaces** — Export `WALRUS` and `class WalrusQuest` with `constructor(game,npc,saved)`, `script(): Card[]`, `onCard(index)`, `update(dt,t)`. Consume `registerNpc(def,props={})`, `game.npcs.add(id,x,z,{face})` (engine/entity/npc.js:154,170–178) and `face(c,def,x,y,r)` (engine/ui/minimap.js:149–151,195–200).

- [ ] **Test** — Wait for the existing beaver and fox. Assert exactly one walrus, dry feet at `W.wx(81),W.wx(83)`, one decoded dialogue bust and `g.minimap.faces.walrus.naturalWidth>0`. Spy on face() on mini and expanded draws. Assert sorted clip keys equal `['Fuss','Idle','Talk','Waddle']`, Idle advances and NPC position stays fixed.
- [ ] **Assert** — `assert.deepEqual(r.clips, ['Fuss','Idle','Talk','Waddle'])`.
- [ ] **Red** — `node tests/walrus.test.mjs` fails on missing walrus.
- [ ] **Implement** — Copy `HARBOUR/img/npc-walrus.glb` byte-for-byte (1.6 MB). Never re-rig with rig3 or decimate the one-piece coat. Produce a transparent head-and-shoulders crop from the supplied front art `HARBOUR/img/cap-front.png` framed for the existing bust crop. Set `id:'walrus'`, `th:'กัปตันวอลรัส'`, `en:'Captain Walrus'`, `bust:'img/npc/walrus/'`, `ext:'.webp'`, `ownAnim:true`, localized words and a greeting card.
- [ ] **Wire** — Register before add, then assign `R.walrus` and `npc.quest` like Fox and Beaver. Use `LAYOUT.yard.frame` (engine/rooms/island-layout.js:85) + `captainDx=3,captainDz=1,captainSize=1.6`, facing the approach. Check frame, poles and board (engine/rooms/home-island.js:106,559–572). The character loader retains only gl.scene (engine/entity/character.js:27–37). Follow `RobotsQuest.clips()/mix(n,list)` (quest-robots.js:114–125) to bind GLTF animations to `npc.m.children[0]`. Advance one mixer, skip procedural waves (npc.js:205–209), play Talk on dialogue and Idle after closing. Keep Waddle available.
- [ ] **Green** — `node tests/walrus.test.mjs`. Inspect the coat and portrait at phone size.
- [ ] **Commit** — `git commit -m "Place Captain Walrus and his portrait at the boatyard"`

### Task 2 — Offer the quest without gating the recipe

**Files** — Edit `engine/rooms/quest-walrus.js`, `engine/rooms/home.js:149–150,224–258,312,334–347`, `tests/walrus.test.mjs`, `tests/boat.test.mjs:13–33`.

**Interfaces** — Extend `WalrusQuest.script()`, add `save(): {accepted:boolean}`. Consume `Npcs.talk(n,cards)`, `showCard()`, `end()` (npc.js:232–242,261–268,306,325), `R.tryBuildBoat(game): boolean`, `R.showBoat(game)`, `R.drawBoard(game)` and `R.save(game)`.

- [ ] **Test** — In each language click through real cards. Assert `.later` closes with accepted false, `.next` on Help sets true, reload retains it, and neither spends. In fresh games build before talking and after declining. With 12/2 expect false and unchanged counts, with 12/3 expect true, 0/0, one boat and no repeat debit. Load `fc-save2-home` with `boat:true` and no walrus data, then with legacy `boatBuilt:true` alone. Both must show ready dialogue.
- [ ] **Assert** — `assert.deepEqual(r.afterBuild, {planks:0,rope:0,boats:1})`.
- [ ] **Red** — `node tests/walrus.test.mjs` fails on the offer.
- [ ] **Implement** — Mirror `BeaverQuest` (engine/rooms/quest-beaver.js:34–55,99) and `FoxQuest` (engine/rooms/quest-fox.js:50–76,176). Start with a Fuss card about the storm, then Talk with “ช่วยต่อเรือไปเกาะหัวกะโหลกกันเถอะ / Build the boat to go to Skull Island.” Use `{face:'smug',text,note,ok,later,onOk}`, “ช่วย / Help”, “ไว้ก่อน / Not now”. Show live recipe counts on acceptance and revisit. Keep the build button accessible beside the talk prompt.
- [ ] **Persist** — Use `saved.boat ?? saved.boatBuilt` for runtime `R.boatBuilt`. Write canonical `boat` plus `walrus:R.walrus?.save() ?? R.saved?.walrus`. Derive completion from the shared flag on every visit, including snapshots and builds before model load. Phase 1 ready copy says “ยืนบนเรือเพื่อออกเดินทาง / Stand on the boat to sail”. Preserve `placeBoat(game)`, `setSail(game,lead)`, `updateSail(game,dt)` and `dockBoat(game)` at home.js:251–283.
- [ ] **Green** — `node tests/walrus.test.mjs && node tests/boat.test.mjs` including the old return trip.
- [ ] **Commit** — `git commit -m "Offer a bilingual day-one Skull Island boat quest"`

### Task 3 — Point each player to the captain once

**Files** — Edit `engine/rooms/quest-walrus.js`, `engine/rooms/home.js:161–172,313,347`, `engine/ui/minimap.js:117,149–151` and T. Add `tests/captain-nudge.test.mjs`.

**Interfaces** — Add `WalrusQuest.updateNudge(t)`, `faceScale(t): number` (seconds), extend `save()` with `nudged,met` booleans. Consume `g.hud.say(text,ms)` (engine/ui/hud.js:242) and existing quest states.

- [ ] **Test** — Three fresh runs. Set accepted and partial progress, expect zero hints. Finish each first in turn, close cards, expect one matching hint, two different sampled face radii and unchanged beaver radius. Finish another and reload without fresh, expect no repeated hint. Talk and decline, assert scale returns to 1. Repeat with an already built boat and with a slow walrus load.
- [ ] **Assert** — `assert.deepEqual(r.hintsByFirstQuest, {fox:1,beaver:1,robots:1})`.
- [ ] **Red** — `node tests/captain-nudge.test.mjs` fails on missing hint.
- [ ] **Implement** — Count the first completed construction quest. Fox kart `fox.s.stage >= 3` (quest-fox.js:86–100), Beaver workshop `beaver.s.stage >= 3` (quest-beaver.js:64–80), or both robots assembled `robots.s.done` (quest-robots.js:197–213). Robot stage 3 alone only finishes Robobit. Race wins, bridge jobs and `RobotsQuest.finished()` at line 160 are later activities. Reuse existing stage thresholds. Poll after quest updates, including existing completed saves missing the latch.
- [ ] **Display** — Wait out dialogue and `hud.holdUntil`. Once eligible and still unmet/unbuilt, say “ไปหากัปตันวอลรัสที่อู่เรือ / Meet Captain Walrus at the boatyard”, set nudged and saveSoon. Pulse only his radius before edge clamping until met or built. Use elapsed time, since minimap.t counts down. Tune `nudgeMs=5000,pulseSec=1.2,pulseGain=.18`. Keep progress local. Respect the guest save guard (engine/game.js:134–144), using sessionStorage scoped to the joined room code for guest latches across trips.
- [ ] **Green** — `node tests/captain-nudge.test.mjs && node tests/walrus.test.mjs`.
- [ ] **Commit** — `git commit -m "Nudge first-time quest finishers toward Captain Walrus"`

### Task 4 — Let a guest pay for the family unlock

**Files** — Edit `engine/rooms/home.js:240–258,312,334–347`, `engine/net/net.js:30–31,142–155,228–236,331`, `tests/boat-review.test.mjs:7–44` and T. Add `tests/boat-build-coop.test.mjs`.

**Interfaces** — Keep `tryBuildBoat(game): boolean` (true for submitted or built), extract `commitBoat(game,builder,q)`, `onBoatBuild(game,m)`, `settleBoatBuild(game,m)`. Use `Net.send(m)` (adds f), `recv(m)`, `snapshot()`. Request `{k:'bbuild',q,planks,rope}`, receipt `{k:'bbok',to,q,ok}`, broadcast `{k:'boat',builder,q}`. Keep numeric `snap.boat` and include winning `builder,q` for reconciliation.

- [ ] **Test** — Use separate Chrome profiles, `net.make()`, `?net=wifi&join=CODE` and wait for shared state like boat-review:30–38. Give only the guest 12/3, move to boardAt and click the visible button twice. Assert guest 0/0, host bag unchanged, host save boat true, both frames hidden, one ring each and late join built. Assert guest travel count zero.
- [ ] **Test races** — With two funded guests race requests, replay both packets, drop the winner’s first receipt, inject wrong sender/target and join again. Assert one total kit spent, loser refunded once, one host build event. Repeat with host racing guest, insufficient rope, mismatched recipe and a pending disconnect.
- [ ] **Assert** — `assert.deepEqual(r.totalSpent, {planks:12,rope:3})`.
- [ ] **Red** — `node tests/boat-build-coop.test.mjs` fails on hidden guest button.
- [ ] **Implement** — Remove `!game.net.guest` from proximity visibility after initial sync. Today tryBuildBoat spends locally but only hosts broadcast at line 247. Guests cannot save the island. The separate `engine/rooms/trade-shop.js:38–39,62,77–82` block protects buying/selling. Leave it intact. Borrow its delivery pattern (87–96,113–116 and net.js:228–230). Keep `partyRing` guest guard at engine/rooms/party-ring.js:38 for departures.
- [ ] **Settle** — Check both counts before removing either, reserve once in the submitting bag, emit inv and disable repeat while pending. Host validates home, live sender, positive safe request ID, exact tuned costs and unbuilt state. Serialize host and guest wins through one synchronous commit, call showBoat once, save immediately, then broadcast. Never debit host for guest. Cache decisions by sender and q. Retry identical q after `buildRetrySec=1` until reconciled. Accept replies only from hostId for matching pending request. Refund losing reservation once, retain overflow until bag space exists (engine/items/items.js:152–166). Clear pending session state on leave. Preserve guest-local save isolation.
- [ ] **Green / Phase 1 release** — `for t in walrus captain-nudge boat-build-coop boat boat-review; do node tests/$t.test.mjs || exit 1; done`. Verify both old deck trips, Wi-Fi POST retry and guest build without Phase 2 assets. Ship this checkpoint independently.
- [ ] **Commit** — `git commit -m "Allow one host-confirmed boat build from any player's bag"`

## Phase 2 — Pocket Tugs and Sea Gates

Keep these commits together for release. Exercise the new controller directly from Puppeteer until the room cutover in Task 9. After cutover, use the room instance in those fixtures.

### Task 5 — Port the tug and drive it on the sea plane

**Files** — Add `engine/world/pocket-tug.js`, `engine/rooms/voyage.js`, `tests/tug-drive.test.mjs`. Edit `engine/entity/player.js:31–36,430–482`, `engine/game.js:94–96,153–158`, `engine/entity/npc.js:182,234–235` and T.

**Interfaces** — Export `tugColour(av): string`, `buildPocketTug(spot): THREE.Group` with `userData.update(t,speed,boost)`, `setNight(night)`, `body` and `hull`. Export `class Voyage` with `constructor(game,{dock,target})`, `board(): boolean`, `drive(dt,t)`, `ashore(): boolean`, `dispose()`. Set `R.voyage` to this instance. Use a world-space `dock:{x,y,z}`, `target:"home"|"skull"` and `P.mode='walk'|'boat'`.

- [ ] **Test** — Attach a Voyage at a clear test dock in page.evaluate. Assert board twice yields one tug, hidden avatar and no held tool. Check all four hull material hex values, no driver/flag/wheel meshes. Drive with fixed stick and dt, assert forward displacement, bounded turn, unchanging body.y at SEA and no idle auto-sail. Cross W.H0, turn back, approach solid land and verify no penetration or HP loss. Ashore away from berth fails.
- [ ] **Assert** — `assert.equal(r.bodyY, r.sea)`.
- [ ] **Red** — `node tests/tug-drive.test.mjs` fails importing the tug.
- [ ] **Port** — Copy scratch pocket-tug.js:7–113, fix clay import to `../fx/materials.js`. Preserve the entire spot-coloured hull (66–67), remove obsolete helm/wheel metadata (106–112). Use `OLD_AVATAR` and ids (engine/entity/character.js:18–24) with `HARBOUR/proto/tug.html:100` colours boy #FFC94D, girl4 #E8513F, man #3B8FE0, woman #4DBA5A. Add a warm cabin lamp per tug. Use `smokeBase=.3,boostSmokeRate=1.1` in smoke() lines 55–60, retaining speed scaling. Assert rates .3 and 1.4 within float tolerance.
- [ ] **Drive** — Branch early in Player.update before walking physics. Use input.move and camera-relative heading (player.js:436–439), smooth acceleration, shortest turn and release to stop. Convert local +X bow to player +Z facing. Tune `boatSpeed=5,boatTurn=3,boatAccel=8,camBack=10,hullRadius=1.6,seaLimit=82`. Use SEA (engine/physics/body.js:4) and stay inside the radius-90 water mesh (game.js:52). Check swept hull against shore and solids, treat out-of-grid sea as water. Hide root and held gear, cancel tool actions, guard input and NPC interactions. Save/restore camera distance and yaw (engine/camera/follow.js:42–51). Restore normal spawn and input on exit.
- [ ] **Green** — `node tests/tug-drive.test.mjs`.
- [ ] **Commit** — `git commit -m "Drive a player-coloured Pocket Tug beyond the voxel shoreline"`

### Task 6 — Fit HUD A around the existing joystick

**Files** — Add `engine/ui/tug-hud.js`, `css/tug.css`, `img/ui/ic-slow.png`, `img/ui/ic-boost.png`, `img/ui/ic-horn.png`, `tests/tug-touch.test.mjs`. Edit `game.html:11,157–163`, `engine/rooms/voyage.js`, `engine/fx/fx.js:235` and T.

**Interfaces** — Export `createTugHud(game): {slow,boost,show(active),reset(),dispose()}`. Consume `g.input.move` (engine/core/input.js:8–15), `g.sound.play('horn')`, `Voyage.drive(dt,t)` and tug update.

- [ ] **Test** — Emulate touch at 844×390 and 667×375. Assert loaded original icon URLs, slow.x < boost.x, horn.y above both, boost.width > slow.width > horn.width, no intersections with #joy. Hold stick and boost with different pointer IDs, tap horn and assert exactly one sound, speed above cruise and longer smoke trail. Cancel boost, retain steering, hold slow below cruise, blur and verify both holds false. Disembark and verify #act and #bar work again.
- [ ] **Assert** — `assert.ok(r.boostWidth > r.slowWidth && r.slowWidth > r.hornWidth)`.
- [ ] **Red** — `node tests/tug-touch.test.mjs` fails on missing controls.
- [ ] **Implement** — Copy the three original `HARBOUR/page/i/ic-{slow,boost,horn}.png` files. Leave #joy live, swap land actions for teal “ชะลอ / Slow” left, larger yellow “เร่ง / Boost” right and small red “แตร / Horn” above. Respect safe areas and existing button scaling. Capture each pointer, release on up/cancel/lost capture, reset on blur/exit. Add a short synthesized horn through Sound and respect mute.
- [ ] **Tune** — `slowPx=64,boostPx=84,hornPx=52,buttonGap=12,boostMul=1.8,boostSec=.4,slowMul=.4`. Ramp over boostSec and sustain while held. Slow wins simultaneous holds. Pass normalized speed and boost to the tug. Show a bilingual top direction cue tracking the gate bearing when outbound and berth bearing inbound.
- [ ] **Green** — `node tests/tug-touch.test.mjs && node tests/tug-drive.test.mjs`.
- [ ] **Commit** — `git commit -m "Add landscape tug controls, horn and sustained boost"`

### Task 7 — Replicate tugs and resolve bumper collisions

**Files** — Edit `engine/net/net.js:92–114,193–196,311–325,332–340`, `engine/rooms/voyage.js`, `engine/world/pocket-tug.js`, `engine/fx/fx.js:235` and T. Add `tests/tug-coop.test.mjs`.

**Interfaces** — Extend `st` and `Remote.set(s)` with `mode:'boat'|'walk'` and `boost:number`. Keep `x,y,z,fa,sp,av`. Add `Voyage.bump(otherId,state,dt): boolean`, `Voyage.freeBerth(): {x,z}|null` and tug `userData.bump(t)`. Use `Remote.update(dt,t)` and `remove()`.

- [ ] **Test** — With two Wi-Fi browsers attach controllers, board independently and steer opposite ways. Assert each page sees matching hull colours by avatar, one mesh per driver and no visible rider. Replay a walk packet, missing mode, invalid numbers and delayed avatar load. Assert no phantom tug. Disconnect one peer and verify its hull and lamp disappear.
- [ ] **Test impacts** — Start at exactly equal x/z, then try head-on, glancing, rock, stationary swimmer and repeated contact. Assert finite positions, increasing separation, reversed closing velocity, unchanged HP, one boing per impact, temporary squash then unit scale. Occupy the launch point with a walker and assert a different clear spawn or a bilingual busy hint.
- [ ] **Assert** — `assert.ok(r.afterDistance > r.beforeDistance && r.hpDelta === 0)`.
- [ ] **Red** — `node tests/tug-coop.test.mjs` fails on missing remote boat state.
- [ ] **Implement** — Extend the existing 10 Hz send and sanitized receive together. Accept boat mode only in a voyage room with finite pose and shared access, otherwise default to walk. Clamp boost to [0,1]. Interpolate as today, orient the child for +X, hide character and held gear even after async load. Reuse tug until mode/avatar changes. Dispose owned geometry, materials and lights without disposing shared resources.
- [ ] **Resolve** — Search clear water slots spaced by hull diameter, considering walkers and boats. Each client corrects only its own pose against latest peer state. Use opposite normals by stable net.id ordering at zero distance, split penetration, reflect only closing velocity and apply full separation against fixed obstacles. Tune `bumpBounce=.65,bumpSquash=.14,bumpSec=.25`. Deform visual body only, play boing with stars and spray on contact entry. No damage, sinking or rocks in the lane.
- [ ] **Green** — `node tests/tug-coop.test.mjs && node tests/tug-touch.test.mjs`.
- [ ] **Commit** — `git commit -m "Sync individual tugs and bounce safely on contact"`

### Task 8 — Build the lit gate and protect the approach

**Files** — Add `engine/world/sea-gate.js`, `tests/sea-gate.test.mjs`. Edit `engine/rooms/voyage.js`, `engine/rooms/home.js:110`, `engine/rooms/skull.js:21–22,30–38`, `engine/net/net.js:199` and T.

**Interfaces** — Export `buildSeaGate({halfWidth,night}={}): THREE.Group` with `userData.{boatOnly,radius,update(t),setNight(night)}`. Add `Voyage.gateLocked(x,z): boolean` for cell coordinates, `insideGate(p,mode): boolean` for world coordinates, `update(dt,t)` for lights and berth guidance.

- [ ] **Test** — Instantiate at both docks. Assert boatOnly true, two towers, two crossed fading beams, six lanterns per side, adjacent approach-axis delta 2.6, first lateral offset beyond tower and each next farther out. At noon, midnight, noon compare windows, buoy emissive intensity, cabin lights and constant light count. Check gate centre inside for boat only, just outside radius false.
- [ ] **Test locks** — Sample in-bounds approach cells at multiple heights. Assert `W.set(...)` returns false, replayed blk changes neither cell nor decoration, neighbouring legal home construction still works and skull building stays disabled. Verify the entire lane can be driven within seaLimit, including its far edge.
- [ ] **Assert** — `assert.deepEqual(r.buoysBySide, [6,6])`.
- [ ] **Red** — `node tests/sea-gate.test.mjs` fails importing the gate.
- [ ] **Port** — Copy scratch sea-gate.js:8–115 with the local materials import. Keep painted brick, mossy plinths, rail, arched windows, alphaMap beams, luminous pool and buoy bob. Name tower/buoy groups for tests. Set `gateHalfWidth=6.5,gateNightGlow=1,gateRadius=.9,gateDistance=28,buoyCount=6,buoySpacing=2.6,buoyStart=4.5,buoyOffset=3.6,buoyFlare=.7,towerOffset=1.2`. gateRadius is the prototype fraction of halfWidth. Use the same world transform and radius for the glow and trigger.
- [ ] **Place** — Point both lanes east from their docks at SEA. Derive bounds from W.wx, W.N and dock data (home is 104×104, skull 32×32). Keep the pool beyond walkable grid, inside rendered water. Reserve the flared approach from the berth through the pool at all heights, including the in-grid launch channel. Compose W.lock with existing protections. Check the reservation before remote blk side effects (voxel set already checks locks at engine/world/voxel.js:174, player placement at engine/entity/player.js:71).
- [ ] **Light** — Drive gate and cabin lights from `g.day.on ? g.day.night : 0` (engine/world/clock.js:67,81). Allocate lights once and vary intensity, brighten lanterns, windows and warm additive beams at night. Keep the channel free of obstacles and the horizon free of island and dome.
- [ ] **Green** — `node tests/sea-gate.test.mjs && node tests/tug-coop.test.mjs`.
- [ ] **Commit** — `git commit -m "Add twin lighthouse gates and reserve their water lanes"`

### Task 9 — Switch both rooms to boarding and safe arrivals

**Files** — Edit `engine/rooms/home.js:20–25,110,149–159,221–283,311–313,334–347`, `engine/rooms/quest-walrus.js`, `engine/rooms/skull.js:15,30–59,105–112`, `engine/rooms/voyage.js`, `engine/game.js:77–83,126–132`, `engine/net/net.js:30–31,231–236`, `tests/skull.test.mjs:6–20`, `tests/boat-build-coop.test.mjs` and T. Add `tests/tug-berth.test.mjs`.

**Interfaces** — Add `Voyage.arrive(from): boolean`, `Voyage.canDock(): boolean`, `R.afterSpawn(game)` and home `removeLegacyDeck(game,saved)`. Consume `R.jetty(game)`, `SKULL.landing`, `SKULL.boat` (engine/rooms/skull-layout.js:5–11) and `g.player.spawn(x,z)`.

- [ ] **Test** — Build first, talk to Captain and board independently as host and guest. Assert no deck mesh, automatic motion or sail packet. Simulate each fc-arrive direction, assert moving controls offshore, dry landing only after tapping near a glowing pad, then reboard. Refresh a snapshot while driving and assert same pose. Direct skull loads and dungeon returns stay on foot at landing and forecourt respectively.
- [ ] **Test migration** — Load a Phase 1 save containing the ten deck columns, adjacent player planks and an offshore player. Assert jetty recovery, boat still unlocked, only legacy planks removed, unchanged inventory and no further changes on second reload. Verify an unbuilt host snapshot overrides a guest’s built home.
- [ ] **Assert** — `assert.deepEqual(r.modes, ['boat','walk','boat'])`.
- [ ] **Red** — `node tests/tug-berth.test.mjs` fails on old deck boarding.
- [ ] **Implement** — Replace placeBoat, boatRing, setSail, updateSail, dockBoat, sail handlers and skullProxy invocation. Keep `showBoat(game)` idempotent for unlock, frame, board, pads and quest. Anchor build particles at the yard. Remove stand-on-deck copy. Captain’s ready card offers “ขึ้นเรือ / Board” and launches only the speaker. At skull use the dock pad. Both show “ขึ้นฝั่ง / Go ashore” only in range. Use `dockReach=3,berthGlow=1,arrivalOffset=7` and clear water slots outside the gate. Leave trade pier and dungeon arch intact.
- [ ] **Recover** — Before installing locks, clear only matching legacy plank stacks using `boatCells(cx,cz)` (engine/world/boat.js:41) and old deckY bounds. Mark migration in the home save. Keep off-grid/deck recovery and save jetty coordinates while driving. Replace skull deck with a walkable berth adjoining the existing landing. Keep skull.rules.build false. Update Phase 1 ring assertions to a single ready berth.
- [ ] **Spawn** — Consume fc-arrive once in room build. Apply home↔skull boat arrivals after normal spawn, defer joining guests until the matching snapshot, and preserve active voyage poses on later snapshots. Enable skull clock alongside home (game.js:77), initialize from the home clock, sync via existing host hr/dy. Leave dungeon return suppression, arch, finds and mine return on foot. Keep walkers out of boat triggers and boats out of walking rings.
- [ ] **Green** — `for t in tug-berth skull boat-build-coop walrus; do node tests/$t.test.mjs || exit 1; done`.
- [ ] **Commit** — `git commit -m "Replace both family decks with personal boarding and berth arrivals"`

### Task 10 — Let the host lead one boat-only crossing each way

**Files** — Edit `engine/net/net.js:170,224–227`, `engine/rooms/home.js`, `engine/rooms/skull.js`, `engine/rooms/party-ring.js:8–46`, `engine/rooms/voyage.js`, `engine/rooms/dungeon/travel.js:3–42`, `css/tug.css`, `tests/boat.test.mjs:15–33`, `tests/boat-review.test.mjs:12–44` and T. Add `tests/gate-party.test.mjs`.

**Interfaces** — Extend `partyRing(game,{x,y,z,radius,returnedKey,label,onGo,ring,eligible})` with optional `eligible(p,mode): boolean` defaulting true. Add `Voyage.startGate()`. Reuse `leadTravel(game,room)`, `travel(game,room,role)` and trusted go handling (engine/net/net.js:224–227).

- [ ] **Test** — Stub ring.onGo to count and set net.leavingRoom as leadTravel would. A walker at centre, guest alone, missing peer state, connecting or departing host must each produce zero. Put host afloat inside with one peer outside. Assert first.hidden before `TUNING.dungeon.goFirstSec`, then visible only to host, zero automatic departures at timeout, one after click. Leaving resets elapsed and hides button. All boats inside or last missing peer disconnected triggers once. A forged go from a peer must do nothing.
- [ ] **Assert** — `assert.deepEqual(r.goCounts, {beforeTimeout:0,atTimeout:0,afterClick:1,guest:0})`.
- [ ] **Red** — `node tests/gate-party.test.mjs` fails on missing mode-aware gathering.
- [ ] **Implement** — Create the gate ring once with `ring:false` at the luminous pool. Call startGate() after mounting the voyage in each room, update the ring each tick and dispose it with the voyage. Check `game.player.mode === 'boat'` with local body and `r.s?.mode === 'boat'` with each remote pose. Require finite in-pool x/z and SEA height. Apply eligibility everywhere including click recheck. Preserve default walking-ring behavior, awaitParty, returnedKey, guest and travel guards. Use the existing 20-second “ออกเรือก่อน / Sail first” threshold (engine/data/tuning.js:129), with no separate gate timer. Timeout lets the host take the whole family along.
- [ ] **Travel** — Wire home→skull and skull→home to leadTravel. Keep one `{k:'go',room}`, Wi-Fi keepalive POST before unload, other transport send, failure unlock and retry. For this pair only add a `wipeSec=1.5` wave transition around the existing save, fc-arrive and location.assign. Preserve host/join code, join from, travel latch and dungeon audio fade. Do not freeze steering on failed POST. Distinguish cross-room snapshot redirects (net.js:170) from actual gate trips by passing a new optional `redirect=false` fourth argument to travel and setting it true there. Skip the wipe and boat arrival on redirects.
- [ ] **Exercise real reloads** — Replace obsolete auto-sail checks in both boat tests with driving from the captain, gate entry, steer to berth, ashore, reboard and return. Retain recipe, jetty save, dungeon return, failed POST retry and persistent failure recovery. Run two browsers at night with a guest-built unlock. Assert same room/code after both reloads, distinct tugs, lamps lit, host alone issues go and no immediate return loop.
- [ ] **Green / Phase 2 release** — `for t in walrus captain-nudge boat-build-coop tug-drive tug-touch tug-coop sea-gate tug-berth gate-party boat boat-review skull; do node tests/$t.test.mjs || exit 1; done`. Inspect landscape screenshots at noon and night in both languages. Confirm mine and dungeon rings still work on foot.
- [ ] **Commit** — `git commit -m "Lead round-trip Sea Gate travel with host party readiness"`
