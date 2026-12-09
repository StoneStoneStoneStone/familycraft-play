// Fishing (owner 2026-12-09): spot markers, cast cells, rod button. Tasks 4-6 add more checks here.
// Server for this worktree: http://192.168.1.179:8790/ (already running; localhost:8790 is a stale server of another folder). Run: node tests/fishing.test.mjs
import assert from 'node:assert/strict';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const BASE = process.env.BASE || 'http://192.168.1.179:8790/';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal'] });
const W = ms => new Promise(r => setTimeout(r, ms)), C = {}, errs = [];
const p = await b.newPage(); await p.setViewport({ width: 1180, height: 560, deviceScaleFactor: 1.5 });
p.on('pageerror', e => errs.push(String(e))); p.on('response', r => { if (r.status() >= 400 && !/favicon|audio\/bgm|img\/items\/(rod|bait|fish)_/.test(r.url())) errs.push(r.status() + ' ' + r.url()); });
/* the painted rod, bait and fish bag icons are not drawn yet (hud PAINTED lists every item with line + mat): their 404s are known missing art, not a fishing bug */
const ready = async () => { await p.waitForFunction(() => window.__g && window.__g.player && window.__g.player.model && window.__g.room && window.__g.room.fishSpots, { timeout: 60000 }); await W(2500); };
try {
  await p.goto(BASE + 'game.html?debug&fresh', { waitUntil: 'networkidle0', timeout: 90000 }); await ready();
  C.markers = await p.evaluate(() => { const g = window.__g, S = g.room.fishSpots, W = g.world; return S.length === 5 && S.every(s => s.marker && s.marker.parent === g.scene && s.marker.visible && Math.abs(s.marker.position.x - W.wx(s.stand[0])) <= 2 && Math.abs(s.marker.position.z - W.wx(s.stand[1])) <= 2); });
  C.castCellWater = await p.evaluate(() => { const g = window.__g, R = g.room, r = 2.5, half = i => i === 0 ? 0 : 1; return R.fishSpots.every(s => { const dx = Math.max(Math.abs(s.cast[0] - s.stand[0]) - half(s.i), 0), dz = Math.max(Math.abs(s.cast[1] - s.stand[1]) - half(s.i), 0); return R.isWater(s.cast[0], s.cast[1]) && Math.hypot(dx, dz) <= r && typeof s.habitat === 'string'; }); });
  /* isWater calls the pier deck and the trade boat's berth 'sea': check the cast cells by hand against the real rectangles */
  C.castNotBlocked = await p.evaluate(() => { const R = window.__g.room, inR = (c, [x0, x1, z0, z1]) => c[0] >= x0 && c[0] <= x1 && c[1] >= z0 && c[1] <= z1; return R.fishSpots.every(s => !inR(s.cast, [52, 55, 88, 95]) && !inR(s.cast, [56, 59, 89, 93]) && !inR(s.cast, [46, 51, 88, 95]) && !inR(s.cast, [54, 55, 82, 87])); });
  C.seaPierStand = await p.evaluate(() => { const g = window.__g, s = g.room.fishSpots[0], W = g.world; return s.pad.join() === '50,86' && s.stand.join() === '53,95' && s.cast[1] > 95 && Math.abs(s.marker.position.y - (W.top(s.post[0], s.post[1]) + .05)) < .01 && W.top(s.post[0], s.post[1]) >= 3; });
  /* fix round 1 (C1): the cast cell is the farthest unblocked water cell within castRange, so it is 2+ cells out wherever the water allows */
  C.castFar = await p.evaluate(() => { const g = window.__g, R = g.room, r = 2.5; return R.fishSpots.every(s => { const h = s.i === 0 ? 0 : 1, D = (x, z) => Math.hypot(Math.max(Math.abs(x - s.stand[0]) - h, 0), Math.max(Math.abs(z - s.stand[1]) - h, 0));
    let max = 0; for (let x = s.stand[0] - 5; x <= s.stand[0] + 5; x++) for (let z = s.stand[1] - 5; z <= s.stand[1] + 5; z++) if (R.isWater(x, z) && !R.fishBlocked(x, z) && D(x, z) <= r) max = Math.max(max, D(x, z));
    const d = D(...s.cast); return Math.abs(d - max) < 1e-6 && (max < 2 || d >= 2); }); });
  /* (C2): the post stands beside the stand (off the stand cell / pad), on ground at the stand's height, its board facing the stand */
  C.markerBeside = await p.evaluate(() => { const g = window.__g, W = g.world; return g.room.fishSpots.every(s => { const h = s.i === 0 ? 0 : 1, cheb = Math.max(Math.abs(s.post[0] - s.stand[0]), Math.abs(s.post[1] - s.stand[1])), face = Math.atan2(s.stand[0] - s.post[0], s.stand[1] - s.post[1]);
    return cheb >= (s.i === 0 ? 2 : h + 1) && cheb <= h + 3 && Math.abs(W.top(...s.post) - W.top(...s.stand)) <= 1.01 && Math.abs(Math.atan2(Math.sin(s.marker.rotation.y - face), Math.cos(s.marker.rotation.y - face))) < 1e-3; }); });
  C.habitats = await p.evaluate(() => window.__g.room.fishSpots.map(s => s.habitat).join() === 'sea,creek,pond,mouth,sea');
  await p.evaluate(() => { const g = window.__g, I = g.inv; I.add('rod_wood', 1, true); I.sel = I.slots.findIndex(s => s && s.id === 'rod_wood'); g.bus.emit('inv', { gained: 0, slot: I.sel }); });
  await W(400);
  C.rodButton = await p.evaluate(() => document.getElementById('bMine').dataset.kind === 'rod' && window.__g.hud.mainUses === true);
  /* a rod press away from a spot must not use up the rod */
  C.rodPressKeeps = await p.evaluate(() => { const g = window.__g; g.player.use(); g.player.mineDown(); g.player.mineUp(); return g.inv.count('rod_wood') === 1; });
  /* ---- Task 4: the fishing loop. Time is driven by hand: F.manual stops real time, F.skip(sec) runs the loop, F.debugRnd fixes the rolls ---- */
  await p.evaluate(() => { const g = window.__g, W = g.world, I = g.inv;
    window.T = {
      F: () => g.room.fishing,
      place(i, dz = 0){ const s = g.room.fishSpots[i], B = g.player.body, x = s.stand[0], z = s.stand[1] + dz; B.x = W.wx(x); B.z = W.wx(z); B.y = W.top(x, z) + .01; B.vx = B.vz = B.vy = 0; },
      rod(d, id = 'rod_wood'){ let k = I.slots.findIndex((s, i) => i < 8 && s && s.id === id); if (k < 0){ k = I.slots.findIndex((s, i) => i < 8 && !s); if (k < 0) k = 7; I.slots[k] = { id, n: 1, d }; } I.slots[k].d = d; I.select(k); return k; },
      reset(rnd = .99){ const F = g.room.fishing; F.reelIn(); F.manual = true; F.debugRnd = () => rnd; for (const s of I.slots.map((s, i) => s && /^(fish_|bait_)/.test(s.id) ? i : -1).filter(i => i >= 0)) I.slots[s] = null; document.querySelectorAll('#set, #craftP, #bagP').forEach(e => e.classList.remove('on')); g.talking = false; },
      toBite(){ const F = g.room.fishing; F.skip(F.state === 'cast' ? .4 : 0); F.skip(F.wait - F.t + .05); return F.state; },
      d(){ const s = I.slots[I.sel]; return s && s.d; },
      hint(){ return document.getElementById('hint').textContent; },
    }; });
  C.castNeedsSpot = await p.evaluate(() => { const g = window.__g, F = T.F(); T.reset(); T.rod(36); T.place(0, -8); g.player.use(); const far = F.state === 'idle' && T.hint() === g.t('fish_far') && F.press() === false;
    T.place(0); g.player.use(); const ok = F.state === 'cast' && F.bob.visible; F.reelIn(); return far && ok; });
  C.nibbleKeepsBait = await p.evaluate(() => { const g = window.__g, F = T.F(), I = g.inv; T.reset(); T.rod(36); T.place(0); I.add('bait_worm', 2, true);
    F.press(); F.skip(.4); const wait = F.state === 'wait', n = F.nibbles.length; F.skip(F.nibbles[0] - F.t + .05); const nib = F.ring.visible && F.nibbles.length === n - 1;
    const pressed = F.press(); return wait && nib && pressed && F.state === 'idle' && I.count('bait_worm') === 2 && T.d() === 36 && !F.bob.visible; });
  C.catchInWindow = await p.evaluate(() => { const g = window.__g, F = T.F(), I = g.inv; T.reset(); T.rod(36); T.place(0); F.press(); window.__ev = []; g.bus.on('fish_catch', e => window.__ev.push(e));
    const bite = T.toBite() === 'bite' && F.ring.visible && F.ring.scale.x > 1.2 && document.getElementById('bMine').classList.contains('bite') && F.fish.id === 'mackerel' && Math.abs(F.window - .65) < .001;
    return bite; });
  if (C.catchInWindow){ await p.evaluate(() => { const g = window.__g; g.cam.yaw = -Math.PI / 2; g.cam.pitch = 1.05; }); await W(1200);   /* from the pier's west side, looking down: ring, bobber, line and the rod in hand */
    await p.screenshot({ path: new URL('./out/fishing-bite-ring.jpg', import.meta.url).pathname, type: 'jpeg', quality: 85 }); }
  C.catchInWindow = C.catchInWindow && await p.evaluate(() => { const g = window.__g, F = T.F(), I = g.inv; F.skip(.3); F.press();
    return I.count('fish_mackerel') === 1 && F.book().mackerel === 1 && T.d() === 35 && F.state === 'idle' && !document.getElementById('bMine').classList.contains('bite') && !F.card.hidden && F.card.textContent.includes('ปลาทู') && window.__ev.length === 1 && window.__ev[0].id === 'mackerel'; });
  if (C.catchInWindow){ await W(400); await p.screenshot({ path: new URL('./out/fishing-catch-card.jpg', import.meta.url).pathname, type: 'jpeg', quality: 85 }); }
  C.missLate = await p.evaluate(() => { const g = window.__g, F = T.F(), I = g.inv; T.reset(); T.rod(20); T.place(0); I.add('bait_worm', 2, true); F.press(); T.toBite(); F.skip(F.window + .1);
    return F.state === 'idle' && I.count('fish_mackerel') === 0 && I.count('bait_worm') === 1 && T.d() === 19 && T.hint() === g.t('fish_miss'); });
  /* Review 1: the bite comes while the bag is full: book +1, "bag full" line, the animal is released, nothing lost or duplicated */
  C.bagFull = await p.evaluate(() => { const g = window.__g, F = T.F(), I = g.inv; T.reset(); const keep = JSON.stringify(I.slots), sel = I.sel; T.rod(20); T.place(0);
    for (let i = 0; i < I.slots.length; i++) if (!I.slots[i] || I.slots[i].id !== 'rod_wood' || i !== I.sel) I.slots[i] = { id: 'planks', n: 64 };
    const planks = I.count('planks'), book = F.book().mackerel || 0; F.press(); T.toBite(); F.press();
    const ok = F.book().mackerel === book + 1 && I.count('fish_mackerel') === 0 && I.count('planks') === planks && T.d() === 19 && T.hint() === g.t('fish_full') && F.state === 'idle';
    I.slots = JSON.parse(keep); I.select(sel); return ok; });
  /* Review 2: the rod's last use is this bite: the catch still lands, the rod is gone, the button goes back to the hand */
  C.rodBreaks = await p.evaluate(async () => { const g = window.__g, F = T.F(), I = g.inv; T.reset(); const k = T.rod(1), rods = I.count('rod_wood'); T.place(0); F.press(); T.toBite(); F.press();
    await new Promise(r => setTimeout(r, 100));
    return I.count('fish_mackerel') === 1 && I.slots[k] === null && I.count('rod_wood') === rods - 1 && document.getElementById('bMine').dataset.kind === 'hand' && F.state === 'idle' && T.hint() === g.t('tool_broke'); });
  /* Review 3: switching item, walking away or opening a panel mid-cast reels in, bait kept, no stuck state */
  C.cancelOnSwitch = await p.evaluate(async () => { const g = window.__g, F = T.F(), I = g.inv, tick = () => new Promise(r => setTimeout(r, 150)); T.reset(); const k = T.rod(10); T.place(0); I.add('bait_worm', 2, true);
    const r = [];
    F.press(); F.skip(.4); I.select((k + 1) % 8); await tick(); r.push(F.state === 'idle' && !F.bob.visible); I.select(k);
    F.press(); await tick(); T.place(0, -8); await tick(); r.push(F.state === 'idle'); T.place(0);
    F.press(); T.toBite(); document.getElementById('bagP').classList.add('on'); await tick(); r.push(F.state === 'idle' && !F.ring.visible && !document.getElementById('bMine').classList.contains('bite')); document.getElementById('bagP').classList.remove('on');
    F.press(); r.push(F.state === 'cast'); F.reelIn();
    return r.every(Boolean) && I.count('bait_worm') === 2 && T.d() === 10 && I.count('fish_mackerel') === 0; });
  /* Review 4: night starts during the wait: the animal is rolled from the hour at the bite (glow + rnd 0 at sea: day = puffer, night = squid) */
  C.nightRollAtBite = await p.evaluate(() => { const g = window.__g, F = T.F(), I = g.inv; T.reset(.0); T.rod(30); T.place(0); I.add('bait_glow', 1, true);
    g.day.set(18.99); F.press(); F.skip(.4); F.skip(F.wait - .1); const before = F.state === 'wait'; g.day.set(19.5); F.skip(.2);
    const squid = F.state === 'bite' && F.fish.id === 'squid' && Math.abs(F.window - .35) < .001; F.press();
    return before && squid && I.count('fish_squid') === 1 && I.count('bait_glow') === 0 && F.book().squid === 1; });
  /* fix round 1 (Important 1): a rod in hand away from a spot still sleeps in a bed and harvests a ripe crop; the "walk to a post" line only when nothing else happened */
  C.rodBedCrop = await p.evaluate(async () => { const { BLOCK } = await import(new URL('engine/world/voxel.js', location.href).href); const g = window.__g, P = g.player, W = g.world, F = T.F(); T.reset(); T.rod(30); T.place(0, -8); const r = [];
    const sl = P.sleep, hv = P.harvest, at = g.farm.at, ripe = g.farm.ripe, get = W.get; let slept = 0, cut = 0; P.sleep = () => slept++; P.harvest = () => cut++;
    P.target = { x: 40, y: 5, z: 40, n: [0, 1, 0] }; W.get = (x, y, z) => x === 40 && y === 5 && z === 40 ? 0 : get.call(W, x, y, z); g.farm.at = () => ({ type: 'carrot' }); g.farm.ripe = () => true; P.use(); r.push(cut === 1 && slept === 0 && F.state === 'idle');
    g.farm.at = at; g.farm.ripe = ripe; W.get = (x, y, z) => x === 40 && y === 5 && z === 40 ? BLOCK.bed : get.call(W, x, y, z); P.use(); r.push(slept === 1);
    W.get = get; P.sleep = sl; P.harvest = hv; P.target = null; document.getElementById('hint').textContent = ''; P.use(); r.push(T.hint() === g.t('fish_far'));
    document.getElementById('bagP').classList.add('on'); document.getElementById('hint').textContent = ''; P.use(); r.push(T.hint() === ''); document.getElementById('bagP').classList.remove('on');
    return r.every(Boolean); });
  /* (M2) a press during the bite with another rod selected reels in, no catch, no wear on either rod; (M3) the reel-in clears a nibble ring; (M4) bait gone by the bite: roll with what is left */
  C.minors = await p.evaluate(() => { const g = window.__g, F = T.F(), I = g.inv, r = []; T.reset(); const k = T.rod(30); T.place(0);
    const k2 = (k + 1) % 8, keep = I.slots[k2]; I.slots[k2] = { id: 'rod_stone', n: 1, d: 72 }; F.press(); T.toBite(); I.sel = k2; F.press(); r.push(F.state === 'idle' && I.count('fish_mackerel') === 0 && I.slots[k2].d === 72 && I.slots[k].d === 30); I.slots[k2] = keep; I.select(k);
    F.press(); F.skip(.4); F.skip(F.nibbles[0] - F.t + .05); F.reelIn(); r.push(F.nibT === 0);
    T.reset(.0); T.rod(30); T.place(0); I.add('bait_glow', 1, true); I.add('bait_worm', 1, true); g.day.set(12); F.press(); I.remove('bait_glow', 1); T.toBite(); r.push(F.bait === 'worm' && F.fish.id === 'puffer'); F.press(); r.push(I.count('bait_worm') === 0);
    return r.every(Boolean); });
  C.telemetry = await p.evaluate(() => { const g = window.__g, F = T.F(), I = g.inv, got = []; const tr = g.track; g.track = (type, d) => { if (type === 'fish') got.push(d); tr.call(g, type, d); };
    T.reset(); T.rod(30); T.place(0); F.press(); T.toBite(); F.press(); g.track = tr; const c = got.find(d => d.ev === 'catch');
    return got[0].ev === 'cast' && c && c.id === 'mackerel' && c.rod === 'rod_wood' && c.bait === 'none' && c.window === .65 && c.spot === 0; });
  /* two shots: stand near a marker, hide the player, turn the camera until the marker is nearest the middle of the screen */
  const shot = async (i, dx, dz, file, pitch = .3) => {
    await p.evaluate((i, dx, dz, pitch) => { const g = window.__g, W = g.world, s = g.room.fishSpots[i], B = g.player.body, x = s.stand[0] + dx, z = s.stand[1] + dz; B.x = W.wx(x); B.z = W.wx(z); B.y = W.top(x, z) + .01; g.cam.pitch = pitch; g.player.model.visible = false; }, i, dx, dz, pitch);
    let best = 0, bestD = 9; for (let k = 0; k < 8; k++){ const yaw = k * Math.PI / 4, d = await p.evaluate(async (yaw, i) => { const g = window.__g; g.cam.yaw = yaw; g.player.face = yaw; await new Promise(r => setTimeout(r, 350)); const v = g.room.fishSpots[i].marker.position.clone().project(g.camera); return v.z > 1 ? 9 : Math.abs(v.x) + Math.abs(v.y + .1); }, yaw, i); if (d < bestD){ bestD = d; best = yaw; } }
    await p.evaluate(yaw => { window.__g.cam.yaw = yaw; }, best); await W(1200); await p.screenshot({ path: new URL('./out/' + file, import.meta.url).pathname, type: 'jpeg', quality: 85 });
  };
  await shot(0, 1, -3, 'fishing-marker-pier.jpg'); await shot(2, 0, 3, 'fishing-marker-pond.jpg', .75);
  /* the fish book survives a save and a reload; a save from before fishing (no fishing key) loads with an empty book */
  const book = await p.evaluate(() => { const g = window.__g; g.save(); return JSON.stringify(g.room.fishing.book()); });
  await p.reload({ waitUntil: 'networkidle0', timeout: 90000 }); await ready();
  C.keptAfterReload = await p.evaluate(b => { const F = window.__g.room.fishing; return JSON.stringify(F.book()) === b && F.book().mackerel >= 1; }, book);
  await p.evaluate(() => { window.__g.save = () => {}; const s = JSON.parse(localStorage.getItem('fc-save2-home')); delete s.fishing;   /* no save on the way out, so the old-style save is what loads */ localStorage.setItem('fc-save2-home', JSON.stringify(s)); });
  await p.reload({ waitUntil: 'networkidle0', timeout: 90000 }); await ready();
  C.oldSaveLoads = await p.evaluate(() => { const g = window.__g, F = g.room.fishing; return !!F && Object.keys(F.book()).length === 0 && F.save().freeRod === false && F.state === 'idle'; });
} finally {
  console.log(JSON.stringify(C, null, 1)); console.log('errors', errs.slice(0, 5)); await b.close();
}
const failed = Object.entries(C).filter(([, v]) => !v).map(([k]) => k);
console.log(failed.length || errs.length ? 'FAILED: ' + failed.join(', ') : 'passed ' + Object.keys(C).length);
assert.equal(failed.length, 0); assert.equal(errs.length, 0);
