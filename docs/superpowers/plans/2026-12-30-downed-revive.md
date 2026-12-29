# Downed + Revive Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A child who runs out of hearts can wait for a friend or get up alone and return for a private, permanent pouch.

**Architecture:** Each device runs a pure reducer for its own player. A game adapter applies each terminal result once. The host serializes room pouches separately from Drops. DownedUI observes local and replicated state, with Animator, FollowCamera and Minimap retaining their rendering responsibilities.

**Tech Stack:** Vanilla JS ES modules, existing three.js and DOM/CSS, Node strict assertions, Puppeteer Core and the local Wi-Fi relay. No build step.

**Spec:** [Owner-approved downed + revive design](../specs/2026-12-30-downed-revive-design.md)

## Global Constraints

- Keep `engine/rooms/dungeon/balloon.js`, the `ball` protocol and boss recovery unchanged. Respect damage-disabled rooms. No warp cube or manual drop button.
- Keep `engine/entity/downed.js` free of browser, three.js, catalog and tuning imports. Pass plain data and seconds. Read live defaults from `TUNING.downed` at the boundary.
- Use `i18n.add({th,en})` with the spec's exact strings. Cozy gold, teal and orange at 844×390. No purple, red damage flash on falling, grey overlay or death clips. Use the existing art and audio, no paid generation.
- Use `node:assert/strict` as `assert`. Run commands from repo root. Before browser tasks start `HOST=127.0.0.1 PORT=8761 node serve.mjs` in another terminal and export `BASE=http://127.0.0.1:8761/` in the test shell. Also export `URL="${BASE}game.html?debug&fresh&skin=c"` for engine and night-browser.
- **Simplification (coordinator 2026-12-30, overrides Task 6/8 where they differ):** pouch sync mirrors the existing `drop`/`took` pattern: the owner's client sends `pouchPut{uid,owner,x,y,z,items}` / `pouchTake{uid,items}` (items = what is left, empty = gone), every client applies them, the host saves the rows and includes them in `snap`. No revisions, no host arbitration, no owner-key/hello binding checks: `owner` is the stable `g.ownerKey` string and a client only ever takes pouches whose owner equals its own key. Family game: no anti-cheat.
- Warp cube is not on main: `getUpSpot` is bed → room spawn; the button reads "ลุกที่แท่นวาป / Get up at the warp" only when `room.warp` exists, else "ลุกที่จุดเริ่ม / Get up at the start" with the same warp icon slot left for later.
- Each commit below includes only that task's listed changes. Leave unrelated files and the design document alone.

## Review Focus

1. Two helpers and a timeout in one frame → Task 2 `graceBoundary` checks one clock, inclusive completion and late rejection.
2. Full bag, another owner and a second fall → Task 3 `partialReturn` checks conservation across serialization.
3. Lethal water tick followed by the old last-safe teleport → Task 4 `waterFall` checks the fifth cell and immediate fallback.
4. Last standing guest leaves during a hold → Task 6 `helperLeft` checks immediate cancellation, ≤4 seconds left and stale packet rejection.
5. Late join during a second fall, followed by reconnect → Task 8 `lateJoin` checks both falls' data, stable ownership and one collection.

---

### Task 1 — Tuning and administration

**Files:** Modify `engine/data/tuning.js`, `admin.html`. Create `tests/downed-data.test.mjs`.

**Interfaces:** Consume `snapshot()`, `apply(data)` from tuning. Produce `TUNING.downed`, `TUNE_TH.downed` and `TUNE_TH.downedFields`.

- [ ] Add `defaults` using the rendering-only registerHooks setup and dynamic imports from `tests/gear.test.mjs`. Read admin with `readFileSync('admin.html','utf8')`.

```js
const expected = { dazeSec:1.5, waitSec:45, soloSec:5, allDownSec:4,
  helpRange:2.5, holdSec:3, holdGrace:2, reviveHp:5, reviveShield:3,
  bankCells:5, starCount:5, starSpin:.5, camPush:.08, confetti:12,
  cheerSec:.8, thanksSec:2, pinPx:22 };
assert.deepEqual(TUNING.downed, expected);
assert.deepEqual(snapshot().tuning.downed, expected);
const fields = admin.match(/downedFields\s*:\s*\{([^}]+)\}/)?.[1] || '';
for (const k of Object.keys(expected)) assert.match(fields, new RegExp(k+"\\s*:\\s*['\"][ก-๙]"));
const data = snapshot(); data.tuning.downed.holdSec = 4; apply(data);
assert.equal(TUNING.downed.holdSec, 4);
```

- [ ] Run `node tests/downed-data.test.mjs` and confirm the missing group.
- [ ] Add the flat group beside night with exactly the defaults above. Give every field a Thai label with units via the existing group override. Use a .01 input step for camPush so .08 survives editing. Keep `night.respawnShield` for self recovery.
- [ ] Run `node tests/downed-data.test.mjs && bash tests/syntax.sh` and verify green.
- [ ] Commit `feat: expose downed timing and effects in tuning and admin`.

### Task 2 — Pure fall, help and recovery rules

**Files:** Create `engine/entity/downed.js`, `tests/downed.test.mjs`.

**Interfaces:** Export `fall(friends,T) → state`, `stepDown(s,dt,{friends,helpers,getUp},T) → state`, `canHelp(a,b,T) → boolean`, `getUpSpot(room,player) → [x,z]`, `nearestBank(cx,cz,isDry,T) → [cx,cz] | null`. Friends exclude self. Rows are `{id,room,x,z,down}`. Helpers are ordered eligible held IDs for this fall. State is `{phase,elapsed,left,helper,held,graceLeft,hadCompany}` with phases daze, wait, grace, revived, self. Standing has no active state.

- [ ] Use the Task 1 literals as plain fixture T and the named-test pattern in `tests/night.test.mjs`. Add `timers`, `graceBoundary`, `spots`.

```js
const a = {id:'a',room:'home',x:0,z:0,down:false};
const b = {...a,id:'b',x:2.5,down:true}, c = {...a,id:'c'};
const tick = (s,dt,helpers=[],friends=[a,c],getUp=false) =>
  stepDown(s,dt,{friends,helpers,getUp},T);
const start = () => fall([a,c],T);
assert.equal(canHelp(a,b,T),true);
for (const bad of [{down:true},{x:-.01},{room:'mine'},{id:'b'}])
  assert.equal(canHelp({...a,...bad},b,T),false);
assert.equal(tick(start(),1,[],[a],true).phase,'daze');
assert.equal(tick(start(),1.5).phase,'wait');
assert.equal(tick(start(),1.5,[],[a],true).phase,'self');
assert.equal(tick(fall([],T),5,[],[]).phase,'self');
assert.equal(tick(start(),45).phase,'self');
assert.equal(tick(start(),4,[],[b]).phase,'self');
const two = tick(start(),2,['a','c']);
assert.equal(two.held,2); assert.equal(tick(two,0,[]).held,0);
assert.equal(tick(two,0,['c']).held,0);
const edge = tick(tick(start(),44),1,['a']);
assert.equal(edge.phase,'grace'); assert.equal(tick(edge,2,['a']).phase,'revived');
assert.equal(tick(edge,.1,[]).phase,'self');
assert.equal(tick(tick(start(),44.1),3,['a']).phase,'self');
assert.equal(tick(tick(start(),44),1,[]).phase,'self');
assert.equal(tick(tick(start(),45),1,['a']).phase,'self');
const room = {id:'home',spawn:[0,1]}, p = {bed:{room:'home',at:[3,4]}};
assert.deepEqual(getUpSpot(room,p),[3,4]);
assert.deepEqual(getUpSpot(room,{}),[0,1]);
assert.deepEqual(getUpSpot({...room,id:'mine'},p),[0,1]);
assert.deepEqual(nearestBank(10,10,(x,z)=>x===13 && z===14,T),[13,14]);
assert.equal(nearestBank(10,10,x=>x===16,T),null);
```

- [ ] Run `node tests/downed.test.mjs` and confirm missing exports.
- [ ] Implement the five exports. Count from impact including daze. Unlock self choice at 1.5 s. Wait is the default and never restarts time. Start at 5 s alone or 45 s with peers. Cap remaining time once at 4 s when all peers are down or the last standing friend leaves, regardless of distance. Never extend a deadline.
- [ ] Require distinct same-room standing helper and downed target at XZ distance ≤2.5. Lock first valid helper, reset on absence or switch, never sum. Permit help during daze. Compare event times within dt. Only an existing hold may cross expiry, for ≤2 s, with success at equality. Cancellation in grace resolves self. Terminal states are inert.
- [ ] Resolve a matching bed, leave one insertion point for future warp, then copy room.spawn. Mine always uses entrance. Search in-bounds safe dry cell centers by squared distance ≤25, breaking ties by x then z. Caller supplies terrain predicate.
- [ ] Run `node tests/downed.test.mjs && node tests/night.test.mjs`.
- [ ] Commit `feat: define deterministic downed recovery rules`.

### Task 3 — Inventory split and owner-only pouches

**Files:** Modify `engine/entity/downed.js`, `tests/downed-data.test.mjs`. Create `engine/entity/pouches.js`.

**Interfaces:** Export `pouchable(it) → boolean`, `splitBag(slots,items) → {slots,items}` from downed. Export `new Pouches(items,rows=[])` with `.list`, `.put(uid,owner,pos,inv) → row|null`, `.take(uid,owner,inv) → count`, `.save() → rows`. Rows contain `{uid,owner,x,y,z,items:[{id,n}]}`. Consume `Inventory.add(id,n,quiet)` and `Inventory.save()`.

- [ ] Add `catalog` and `partialReturn` after restoring tuning. Use real ITEMS and Inventory from the data test. For catalog tests give the voxel stub numeric BLOCK values for every property so placeables behave like the browser.

```js
for (const id of ['log','iron','bone','bone_bundle','apple','corn','gel','rope','seeds','bone_meal'])
  assert.equal(pouchable(ITEMS[id]),true,id);
for (const id of ['hand','coin','plan_beaver','can','sickle','rod_wood','sword_bone','pickaxe_iron'])
  assert.equal(pouchable(ITEMS[id]),false,id);
const inv = new Inventory({emit(){}});
inv.slots[0]={id:'apple',n:4}; inv.slots[8]={id:'log',n:7};
inv.slots[9]={id:'can',n:1,d:12,w:2};
const pos={x:1,y:2,z:3}, bags=new Pouches(ITEMS);
bags.put('one','a',pos,inv);
assert.deepEqual(inv.slots[9],{id:'can',n:1,d:12,w:2});
assert.equal(inv.count('apple')+inv.count('log'),0);
inv.add('bone',1); bags.put('two','a',pos,inv);
const copy=new Pouches(ITEMS,JSON.parse(JSON.stringify(bags.save())));
assert.equal(copy.list.length,2); assert.equal(copy.take('one','b',inv),0);
inv.slots=inv.slots.map(()=>({id:'stone',n:64})); inv.slots[0]={id:'apple',n:15};
assert.equal(copy.take('one','a',inv),1);
assert.deepEqual(copy.list[0].items,[{id:'apple',n:3},{id:'log',n:7}]);
inv.slots.fill(null); assert.equal(copy.take('one','a',inv),10);
assert.equal(copy.take('one','a',inv),0); assert.equal(copy.list[0].uid,'two');
```

- [ ] Run `node tests/downed-data.test.mjs` and confirm the new assertions fail.
- [ ] Implement the interfaces. Protect quest, tool, melee, dur, line can, kinds sword/rod, hand and coin first. Include food, kind mat, ore icons, stackable placeables, farm plant/fert/grow and gel, straw, rope, battery_small. Treat fish, junk, bait, single beds and unclassified IDs as retained unless tagged food/material. Never infer from mat alone or touch separate wear/coin stores.
- [ ] Split all 8+22 slots immutably, preserving holes, selection, d and w. Create one unique nonempty pouch per self recovery. Reject duplicate UIDs before debiting. Subtract only accepted counts, remove only empty rows, emit one inv refresh per change. Deep-copy saves and default missing rows to [].
- [ ] Run `node tests/downed-data.test.mjs && node tests/gear.test.mjs`.
- [ ] Commit `feat: transfer materials and food through private pouches`.

### Task 4 — Player lifecycle, water, beds and world persistence

**Files:** Create `engine/entity/recovery.js`, `tests/downed-browser.test.mjs`. Modify `engine/game.js`, `engine/entity/player.js`, `engine/rooms/mine.js`, `engine/rooms/mine-save.js`, `engine/rooms/skull.js`, `engine/rooms/home.js`.

**Interfaces:** Produce `g.recovery = new Recovery(g)`, `.begin(cause)`, `.update(dt)`, `.chooseSelf()`, `.finish(how,helperId)`, `.collect()`, `.savePouches()`, `g.pouches: Pouches`, `g.ownerKey: string`, `P.down: state|null`, `P.bed: {room,at}|null`. Consume `Player.hurt(n,cause,from)`, `sleep()`, `spawn(x,z)`, `update(dt,t,impactPaused=false)`, `Game.enter(room)`, `save()`, `loop()`.

- [ ] Adapt the 844×390 launch, dry grass positioning and debug readiness from `tests/night-browser.test.mjs`. Use `run(page,code) → Promise<value>` like `tests/together.test.mjs`, binding g,P,B,W,I,N and D=g.recovery. Propagate exceptions. Run each case on a fresh dry page p with no ambient attackers. Each separate assertion using a new fall below starts with a new page and an empty material/food inventory. Add `waterFall` and `bedReload`.

```js
assert.deepEqual(await run(p,`
  const [x,,z]=W.cellOf(B.x,0,B.z), at=W.wx(x+5);
  g.room.isWater=(i,j)=>i!==x+5 || j!==z; g.room.wades=()=>false;
  g.room.waterHeight=()=>B.y+1; B.vx=B.vy=B.vz=0; P.lastSafe=[99,99]; B.ground=true;
  P.wetT=.71; P.hp=1; P.safe=0; P.update(.02,1);
  return [P.hp,!!P.down,B.x===at,B.kx,B.vy]`),[0,true,true,0,0]);
assert.deepEqual(await run(p,`
  g.room.isWater=()=>true; I.add('apple',2); P.hp=1; P.safe=0;
  P.hurt(1,'water'); return [!!P.down,P.hp,P.safe,P.shieldT,I.count('apple'),
    g.pouches.list.length,B.x===g.room.spawn[0] && B.z===g.room.spawn[1]]`),
  [false,10,3,3,0,1,true]);
const bed=await run(p,'P.sleep(); return [B.x,B.z]');
await p.waitForFunction(()=>!!window.__g.player.bed);
await run(p,'g.save()');
await p.goto(process.env.BASE+'game.html?debug&skin=c');
await p.waitForFunction(()=>window.__g?.player?.model);
assert.deepEqual(await run(p,'return P.bed.at'),bed);
```

- [ ] Run `node tests/downed-browser.test.mjs` and confirm the old instant respawn or absent bed fails. For the bank case select a dry, clear fifth cell before masking the other cells.
- [ ] After dodge/defense/guard and before knockback or hurt feedback, route lethal non-balloon damage to begin. Preserve tracking and existing dungeon path. Clear charge before releasing mine, swing, seat, held crop, velocity including kx/kz, cursor and resting heals. Show zero hearts. Ignore further hurt. Freeze simulation while continuing pose/root updates. Advance recovery once per loop, independent of movement.
- [ ] Detect wet ground using room.isWater/waterHeight or SEA and W.cellOf. Check bounds, support and headroom, convert bank via W.wx. Capture the sitting position for the pouch, original fall position if no bank. Immediately finish self on no bank. Exit the current update on lethal fall/water even if already back up. Preserve nonlethal lastSafe behavior.
- [ ] On friend recovery stay put, keep inventory, set HP to min(maxHp,reviveHp), safe and shieldT to reviveShield. On button/timeout transfer once before spawn at getUpSpot, restore maxHp and both shield counters to night.respawnShield (3). Clear down, update hearts and save. Collect only while standing at distance <.55 and vertical gap <1.9 as in Drops, never via magnet.
- [ ] Save bed/hay coordinates in sleep's fade callback, preserving existing spawn behavior. Store bed separately from temporary arrival overrides. Capture Mine's original entrance before lantern checkpoints change spawn and pass that as the resolver's mine spawn.
- [ ] Persist a random owner key once per local profile via store, independent of avatar and Net.id. Load/save home pouches, bed and active fall (position and remaining time, clear helpers on load) alongside inv in fc-save2-home. Preserve fields across Home.save overrides. Resume zero HP safely, including legacy saves. Keep guest world writes disabled.
- [ ] Mine and Skull use persist:false and copy home inventory. Round-trip Mine rows through loadMine/MINE_KEY and call stage(game) immediately on transfers. Persist Skull rows in a room-specific host record. Reconcile Skull and visiting guest pouch debits/returns against their own home inventory by actual deltas only, preserving unrelated local data. Track copied versus session-earned quantities so reload cannot duplicate or erase a stack. Never save a host world into a guest slot.
- [ ] Run `node tests/downed-browser.test.mjs && node tests/mine-save.test.mjs && node tests/mine-bag.test.mjs && node tests/engine.test.mjs` with engine's URL on port 8761.
- [ ] Commit `feat: integrate falls, beds and persistent recovery in damage rooms`.

### Task 5 — Input, drops and monster exclusion

**Files:** Modify `engine/game.js`, `engine/core/input.js`, `engine/entity/player.js`, `engine/entity/things.js`, `engine/entity/hunters.js`, `tests/downed-browser.test.mjs`.

**Interfaces:** Consume `Input.fire(action,arg)`, `Player.jump()`, `mineDown()`, `mineUp()`, `use()`, `tap(sx,sy)`, `sit()`, `Drops.update(dt,t)`, `Mobs.players()`, `hunt(dt)`, `huntStep(m,dt,guest)`, `update(dt)`, `bite(m)`. Add `Input.resetHeld()`.

- [ ] Add `ignoredAtNight` on dry ground. Keep one live ordinary critter for this case. Use the real hunter factory and force the critter angry.

```js
assert.deepEqual(await run(p,`
  g.day.set(22); const [x,,z]=W.cellOf(B.x,0,B.z);
  const h=g.mobs.makeHunter(x+1,z,{target:'me'}); h.riseT=0; h.swingT=.01;
  const m=g.mobs.list.find(v=>!v.hunter&&!v.dead&&!v.K.dummy);
  m.angry=4; m.chasing=true; const pos=[B.x,B.y,B.z], n=I.count('apple');
  P.safe=0; P.hurt(99,'test',m.body); P.jump(); P.mineDown(); P.use();
  g.input.keys.KeyW=true; g.drops.spawn('apple',B.x,B.y,B.z,{wait:0,pop:false});
  g.mobs.bite(m); g.mobs.hunt(0); g.mobs.update(.02); g.drops.update(.05,1);
  P.update(.05,1); return [g.mobs.players().length,h.target,!!m.chasing,
    P.hp,B.kx,B.kz,!!P.mining,I.count('apple')-n,[B.x,B.y,B.z].every((v,i)=>v===pos[i])]`),
  [0,null,false,0,0,0,false,0,true]);
```

- [ ] Run `node tests/downed-browser.test.mjs` and observe the failed exclusion checks.
- [ ] Reset joystick and held inputs on entry. Guard touch, keyboard, mouse, direct player actions and held releases. Stop room-specific controls moving the body. Keep camera, world, network and hotbar rendering live. Suppress local and addressed pulls toward downed recipients including pending hand holds, preserve physics and delivery to standing peers.
- [ ] Filter local and remote down flags in players(). Remove ordinary nearest fallback to P and raider tracking when empty. Clear chase, stale hunter target/path and queued local swing, retarget standing peers and use actual local ID for shield checks instead of ps[0]. Gate bite effects and damage on each device. Preserve guest interpolation, dungeon targeting and dawn cleanup.
- [ ] Run `node tests/downed-browser.test.mjs && node tests/night-browser.test.mjs && node tests/night-path.test.mjs`.
- [ ] Commit `fix: exclude downed players from actions, pickups and pursuit`.

### Task 6 — Co-op state, helper input and pouch authority

**Files:** Modify `engine/net/net.js`, `engine/entity/recovery.js`, `engine/entity/pouches.js`, `engine/game.js`, `engine/entity/player.js`, `tests/downed.test.mjs`. Create `tests/downed-net.test.mjs`.

**Interfaces:** Consume `Net.send(m)`, `recv(m)`, `snapshot()`, `update(dt,t)`, `leave()`, `Remote.set(s)`, `Game.applySnapshot(m)`. Produce `Recovery.target() → remote|null`, `press() → boolean`, `release()`, `receive(m)`, `left(id)`, `frame() → row`, `Pouches.applyChange(change) → boolean`.

- [ ] Add `helperLeft` to the pure suite. In the network suite reuse Task 4's run helper with two isolated contexts A (host), Bp (guest), useLocalRelay, N.make()/N.join(code) and wait for both peers' first st as in `tests/together.test.mjs`. Place them one cell apart. Add `staleHelp`.

```js
const lost=tick(tick(start(),2,['a']),0,[],[]);
assert.equal(lost.held,0); assert.equal(lost.left,4);
assert.equal(tick(lost,4,[],[]).phase,'self');
assert.equal(tick(tick(start(),43),0,[],[]).left,2);
```
```js
await run(A,"P.safe=0; P.hurt(99,'test')");
await Bp.waitForFunction(()=>!!window.__g.recovery.target());
assert.equal(await run(Bp,'return D.press()'),true);
await A.waitForFunction(()=>window.__g.player.down?.held>.2);
assert.deepEqual(await run(A,`
  const f=P.down.helper, epoch=P.down.epoch;
  N.recv({k:'bye',f}); N.recv({k:'help',f,to:N.id,epoch,on:true,seq:99,room:g.room.id});
  D.update(0); return [P.down.held,P.down.left<=4,N.remotes.has(f)]`),[0,true,false]);
```

- [ ] Run `node tests/downed.test.mjs && node tests/downed-net.test.mjs`. Confirm missing co-op behavior.
- [ ] Give mainDown/mineDown first refusal to press before mainUses, harvest or attack. Pick nearest eligible target, tie by ID, lock until release. Route mainUp/mineUp, cancel, blur, actual HP loss, range exit, own fall and leave to release. Require a new press after interruption. Owner clocks validated holds, echoes progress and names the winner.
- [ ] Extend the message table and send/receive together. Add `down{room,id,epoch,seq,phase,elapsed,left,helper,held,x,y,z}` including standing clear and `help{room,to,epoch,seq,on}`. Mirror current state and held intent on st for repair, including room and ownerKey. Send transitions immediately. Validate sender id against f, known same-room peer, finite bounds, monotonic epoch/sequence and matching fall. Recheck position and standing every tick. Clear on bye, 12 s peer expiry and leave. Never accept a peer's recovery verdict for self.
- [ ] Bind ownerKey to sender on hello, reject conflicting live bindings. Host serializes `pouchReq{room,op,uid,rev,kind,items,x,y,z}` (put/take) and broadcasts `pouchChange{room,op,uid,rev,owner,row}` (null row deletes). Derive owner from f. Validate fall location for put, standing proximity for take, IDs, stack counts and remaining quantities. Accept changes only from hostId. Use unique fall IDs, revision checks, retained deletion revisions and idempotent acknowledgements. Reserve proposed guest transfers until acknowledged, retry same op and reconcile pending receipts on reconnect. Commit inventory once with actual accepted counts. Route host-local changes through the same revision path.
- [ ] Add `downs` (array of active frame rows), `pouches` and revision to non-balloon snap. Apply after normal validation on both snapshot paths, including Skull. Seed remotes with positions and elapsed states, skip self, reject stale rows and wrong hosts. Target join snapshots to the newcomer so existing guests never respawn or lose progress on another hello. Preserve st pairing, ball and guest save guards.
- [ ] Run `node tests/downed.test.mjs && node tests/downed-net.test.mjs && node tests/together.test.mjs`.
- [ ] Commit `feat: synchronize owner-driven rescues and host-confirmed pouches`.

### Task 7 — Recovery controls, poses, feedback and navigation

**Files:** Create `engine/ui/downed-ui.js`, `css/downed.css`, `tools/downed/chip.py`, `img/ui/downed/{hand,cloud,warp,bed,badge,pin,pouch}.png`. Modify `game.html`, `engine/game.js`, `engine/ui/hud.js`, `engine/ui/minimap.js`, `engine/ui/night-cue.js`, `engine/entity/character.js`, `engine/entity/recovery.js`, `engine/entity/player.js`, `engine/net/net.js`, `engine/camera/follow.js`, `tests/downed-browser.test.mjs`.

**Interfaces:** Produce `new DownedUI(g)`, `.update(dt)`, `.dispose()`, `.feedback(kind,pos)`, `.pins() → [{kind,x,z}]`, `edgePoint(camera,p,W,H,pad) → {x,y,a}|null`, `recoveryPose(player,clips) → action|null`. Expose `g.downedUI.stars: Map<player,THREE.Group>` and `g.cam.push: number` as the requested distance reduction. Consume `NightCue.place(p,W,H,pad)`, `Minimap.markers(c,tf,u,big,S)`, `Hud.mainButton()`, `ring(m)`, `say(text,ms,options)`, `Animator.update(dt,s)`, `Remote.update(dt,t)`, `FollowCamera.update(dt,target,h,look,push=0)`.

- [ ] Add `soloControls` in the real browser. Wait for Simulation clips and set English before the first fall. Record actual KayRetarget.play calls through the transition.

```js
assert.deepEqual(await run(p,`
  document.querySelector('#lEn').click(); P.safe=0; P.hurt(99,'test');
  g.downedUI.update(0); const visible=s=>!!document.querySelector(s)?.getClientRects().length;
  return ['#joy','#act','#bar','#downSelf','#downWait'].map(visible)`),
  [false,false,true,false,false]);
await p.waitForSelector('#downSelf',{visible:true});
assert.deepEqual(await run(p,`
  return [document.querySelector('#downSelf').textContent.trim(),
    !!document.querySelector('#downWait')?.getClientRects().length,
    g.downedUI.stars.get(P).children.length,g.cam.push]`),
  ['Get up at the warp',false,5,.08]);
await p.waitForFunction(()=>window.__g.anim.kayKey==='Sit_Floor_Idle');
assert.equal(await run(p,'return g.anim.kayKey'),'Sit_Floor_Idle');
await p.click('#downSelf');
await p.waitForSelector('#joy',{visible:true});
assert.equal(await run(p,'return !P.down && P.hp===P.maxHp && P.safe>0'),true);
```

- [ ] Run `node tests/downed-browser.test.mjs` and confirm missing UI.
- [ ] Adapt the unmix, trim and resize pipeline from `tools/night/chip.py` for green instead of cyan. Cut hand/cloud from icons.png, warp/badge/pin from icons2.png, pouch and temporary bed from pouch.png and bed.png under `design/downed/gen/`. Link CSS beside night-cue. Mount once and dispose stale DOM, scene nodes, timers and listeners.
- [ ] Hide #joy and #act immediately, leave #bar visible, show right-side controls after daze. Match spec §2 in TH/EN, including bed/warp label and icon, co-op Wait and top-center cloud with ceil(seconds) m:ss. Wait leaves the deadline unchanged. Give #bMine help priority over mainUses and actRing, show the green held/holdSec ring and restore normal art on cancel.
- [ ] Prefer recoveryPose over swing, jump and sit on local and remote models. Use stable action objects, clip durations and elapsed time for Hit_B → Sit_Floor_Down → looping Sit_Floor_Idle. Play Interact while helping, Sit_Floor_StandUp once on rescue and Cheering for .8 s on the winner. Late joins enter the current phase. Avoid replay on each st.
- [ ] Orbit five golden stars per downed head at .5 rev/s. Ease third-person distance to 92% using push before collision checks, preserving zoom and restoring on exit. Warm gold edges only for local down. On rescue show 12 confetti pieces, helper heart and Thanks! for 2 s. Bed save shows teal ring and the spec §8 sign.
- [ ] Trigger once per transition with existing sound.play/tone and `cue(game,'revive')` from `engine/rooms/dungeon/audio.js`. Wooden bonk, two quiet bells, three rising beats using balloon's 380/450 Hz +120 per beat, bubble pop on cancel, bright revive chime plus cheer and self whoosh. Respect mute.
- [ ] Extract edgePoint from NightCue.place without changing hunter range. Draw a warm-orange .downBadge.on per offscreen fallen peer, including behind camera at any distance, with localized name via textContent. Draw 22 CSS px hand pins on both maps, clamp mini edges. World pouch sprites for everyone, pouch pins only for owner. Remove on recovery, departure or empty pouch.
- [ ] Run `/usr/bin/python3 tools/downed/chip.py && node tests/downed-browser.test.mjs && node tests/night-browser.test.mjs`. Inspect TH and EN screenshots at 844×390 for clipping and overlap.
- [ ] Commit `feat: show recovery controls, friend directions and rescue feedback`.

### Task 8 — Multiplayer and reload regressions

**Files:** Modify `tests/downed-net.test.mjs`, `tests/downed-browser.test.mjs`, `engine/net/net.js`, `engine/entity/recovery.js`, `engine/ui/downed-ui.js`.

**Interfaces:** Exercise `Net.make()`, `join(code)`, `recv(m)`, `snapshot()`, `Recovery.press()`, `release()`, `DownedUI.pins()`. Add test helpers `joinPeer(code,context) → Promise<Page>`, `fallAt(page,x,z) → Promise<void>`, `moveTo(page,x,z) → Promise<void>` using actual dry terrain and waiting for replicated positions. Use fresh pages only on initial setup, never on reconnect. Keep browser background throttling disabled as in `tests/dungeon-together.test.mjs`.

- [ ] Add `lateJoin` on a fresh relay. Guest Bp leaves one apple pouch via the real self button, then falls again far behind A's camera. Keep A standing. Open C in a third isolated context. Wrap Net.recv in joinPeer before joining to capture the first accepted snapshot as g.firstSnap. For C only, block st until snapshot assertions finish, then resume delivery. Use an array of down rows keyed by id within each row.

```js
const owner=await run(Bp,'return g.ownerKey');
const id=await run(Bp,'return N.id');
await Bp.waitForFunction(()=>window.__g.player.down?.phase==='wait');
const C=await joinPeer(code,await b.createBrowserContext());
assert.deepEqual(await run(C,`
  return [g.firstSnap.downs.some(r=>r.id==='${id}' && r.phase==='wait'),
    g.firstSnap.pouches.length]`),[true,1]);
assert.deepEqual(await run(C,`
  return [!!N.remotes.get('${id}')?.down,g.pouches.list.length,
    g.downedUI.pins().filter(v=>v.kind==='pouch').length,
    g.downedUI.pins().filter(v=>v.kind==='hand').length]`),[true,1,0,1]);
assert.equal(await run(A,"return document.querySelectorAll('.downBadge.on').length"),1);
const [x,z]=await run(Bp,'return [B.x,B.z]');
await moveTo(A,x+1,z);
await A.waitForFunction(()=>!!window.__g.recovery.target());
await run(A,"g.input.fire('mainDown')");
await Bp.waitForFunction(()=>!window.__g.player.down,{timeout:6000});
assert.deepEqual(await run(Bp,'return [P.hp,P.safe>0,g.pouches.list.length]'),[5,true,1]);
const ctx=Bp.browserContext(); await Bp.close();
await A.waitForFunction(old=>!window.__g.net.remotes.has(old),{},id);
const back=await joinPeer(code,ctx);
assert.equal(await run(back,'return g.ownerKey'),owner);
assert.notEqual(await run(back,'return N.id'),id);
const row=await run(A,'return g.pouches.list[0]');
await moveTo(C,row.x,row.z);
assert.equal(await run(A,'return g.pouches.list.length'),1);
const before=await run(back,"return I.count('apple')");
await moveTo(back,row.x,row.z);
await A.waitForFunction(()=>!window.__g.pouches.list.length);
await back.waitForFunction(()=>!window.__g.pouches.list.length);
assert.equal(await run(back,"return I.count('apple')"),before+1);
assert.deepEqual(errs,[]);
```

- [ ] Run `node tests/downed-net.test.mjs` and reproduce any snapshot, reconnect or receipt failures. Inject a duplicate committed change and a stale snapshot after removal. Assert the count stays before+1 and the list empty.
- [ ] Finish integration at the named interfaces. Preserve guest ownership across new transport IDs, suppress duplicate inventory credit and stale badge/pose replay. Exercise a real release, hurt, range exit and peer disconnect mid-hold, checking zero progress after each. Verify first snapshot state, host and guest rescue directions, all-down timeout and recovery without item loss on friend help.
- [ ] Add save/reopen cases without fresh for Home, Mine and Skull. Assert two distinct UIDs survive, partial counts survive reload, mine returns to entrance after a lantern, and an old save without rows starts empty. In dungeon assert `P.balloon === true && !P.down` on lethal damage. Inspect 844×390 night and day screenshots for both languages and helper ring.
- [ ] Run the final matrix with the local server. Require every process to pass and no browser page errors.

```sh
export BASE=http://127.0.0.1:8761/
export URL="${BASE}game.html?debug&fresh&skin=c"
bash tests/syntax.sh || exit 1
for suite in downed-data downed downed-browser downed-net gear mine-save mine-bag night night-path night-browser engine together dungeon dungeon-together
do
  node "tests/$suite.test.mjs" || exit 1
done
git diff --check
```

- [ ] Commit `test: cover rescue races, persistent ownership and dungeon isolation`.
