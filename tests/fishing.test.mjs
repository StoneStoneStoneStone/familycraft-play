// Fishing (owner 2026-12-09): spot markers, cast cells, rod button. Tasks 4-6 add more checks here.
// Server for this worktree: http://192.168.1.179:8790/ (already running; localhost:8790 is a stale server of another folder). Run: node tests/fishing.test.mjs
import assert from 'node:assert/strict';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const BASE = process.env.BASE || 'http://192.168.1.179:8790/';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal'] });
const W = ms => new Promise(r => setTimeout(r, ms)), C = {}, errs = [];
const p = await b.newPage(); await p.setViewport({ width: 1180, height: 560, deviceScaleFactor: 1.5 });
p.on('pageerror', e => errs.push(String(e))); let catGlb = 0; p.on('request', r => { if (/models\/npc-kradok\.glb/.test(r.url())) catGlb++; }); p.on('response', r => { if (r.status() >= 400 && !/favicon|audio\/bgm/.test(r.url())) errs.push(r.status() + ' ' + r.url()); });
/* every rod, bait and fish bag icon is painted: a missing icon (404) fails the test (final review I1) */
const ready = async () => { await p.waitForFunction(() => window.__g && window.__g.player && window.__g.player.model && window.__g.room && window.__g.room.fishSpots, { timeout: 60000 }); await W(2500); };
try {
  await p.goto(BASE + 'game.html?debug&fresh', { waitUntil: 'networkidle0', timeout: 90000 }); await ready();
  await p.evaluate(() => { window.g0 = () => window.__g; });
  /* fix7: the fish signs (design A): two on the jetty, one on each platform, in the scene, each within 6 cells of the child's stand */
  C.markers = await p.evaluate(() => { const g = window.__g, S = g.room.fishSpots, W = g.world; return S.length === 5 && S.every(s => s.signs && s.signs.length === (s.i ? 1 : 2) && s.marker === s.signs[0] && s.signs.every(m => m.parent === g.scene && m.visible && Math.abs(m.position.x - W.wx(s.stand[0])) <= 6 && Math.abs(m.position.z - W.wx(s.stand[1])) <= 2)); });
  C.castCellWater = await p.evaluate(() => { const g = window.__g, R = g.room, r = 2.5, half = i => 0; return R.fishSpots.every(s => { const dx = Math.max(Math.abs(s.cast[0] - s.stand[0]) - half(s.i), 0), dz = Math.max(Math.abs(s.cast[1] - s.stand[1]) - half(s.i), 0); return R.isWater(s.cast[0], s.cast[1]) && Math.hypot(dx, dz) <= r && typeof s.habitat === 'string'; }); });
  /* isWater calls the pier deck and the trade boat's berth 'sea': check the cast cells by hand against the real rectangles */
  C.castNotBlocked = await p.evaluate(() => { const R = window.__g.room, inR = (c, [x0, x1, z0, z1]) => c[0] >= x0 && c[0] <= x1 && c[1] >= z0 && c[1] <= z1; return R.fishSpots.every(s => !inR(s.cast, [52, 55, 96, 103]) && !inR(s.cast, [56, 59, 97, 101]) && !inR(s.cast, [46, 51, 96, 103]) && !inR(s.cast, [54, 55, 90, 95])); });
  /* stops-brief 2026-12-10: stop 1 is on the beach jetty (deck y=1, casting east), not the arrival pier */
  C.jettyStand = await p.evaluate(() => { const g = window.__g, s = g.room.fishSpots[0], W = g.world; return s.stand.join() === '73,103' && s.post.join() === '72,103' && s.cast[0] > 73 && s.cast[1] === 103 && Math.abs(s.marker.position.y - 1) < .01 && W.top(73, 103) === 1 && W.top(70, 102) === 1; });
  /* the arrival pier keeps no fishing sign or spot: no marker, stand, post, cast or pad on the pier, berth or trade boat */
  C.pierClean = await p.evaluate(() => { const g = window.__g, R = g.room, W = g.world, inR = (c, [x0, x1, z0, z1]) => c[0] >= x0 && c[0] <= x1 && c[1] >= z0 && c[1] <= z1, bad = [[52, 55, 96, 103], [56, 59, 97, 101], [46, 51, 96, 103]];
    return R.fishSpots.every(s => [s.stand, s.post, s.cast, s.pad, [Math.round(s.marker.position.x + W.H0), Math.round(s.marker.position.z + W.H0)]].every(c => !bad.some(r => inR(c, r)))); });
  /* jetty and platform decks: protected from digging/building, and the jetty deck walkable (solid at y=0, clear above) */
  C.decksProtected = await p.evaluate(() => { const g = window.__g, W = g.world, L = g.room.fishJetty.userData.bounds; let ok = !!L;
    for (let x = 68; x <= 73; x++) for (let z = 101; z <= 103; z++) ok = ok && W.lock(x, z) && W.solid(x, 0, z) && !W.solid(x, 1, z) && !W.solid(x, 2, z);
    for (const p of g.room.platforms.filter(Boolean)) ok = ok && !!p.parent; return ok; });
  /* fix round 1 (C1): the cast cell is the farthest unblocked water cell within castRange, so it is 2+ cells out wherever the water allows */
  C.castFar = await p.evaluate(() => { const g = window.__g, R = g.room, r = 2.5; return R.fishSpots.every(s => { const h = 0, D = (x, z) => Math.hypot(Math.max(Math.abs(x - s.stand[0]) - h, 0), Math.max(Math.abs(z - s.stand[1]) - h, 0));
    let max = 0; for (let x = s.stand[0] - 5; x <= s.stand[0] + 5; x++) for (let z = s.stand[1] - 5; z <= s.stand[1] + 5; z++) if (R.isWater(x, z) && !R.fishBlocked(x, z) && D(x, z) <= r) max = Math.max(max, D(x, z));
    const d = D(...s.cast); return d <= max + 1e-6 && (max < 2 || d >= 2); }); });   /* stops-brief: out ahead of the deck, 2+ cells where the water allows (not always the very farthest) */
  /* fix7: the signs stand on the deck's edge (the jetty: its side rims outside the walkable bounds; a platform: the water lip of the cell that is not the child's),
     never on the stall, cat or child cell, about 0.7 tall, at deck height, the post on the deck and the board looking out over the water */
  C.markerBeside = await p.evaluate(() => { const g = window.__g, W = g.world, J = g.room.fishJetty.userData.bounds, cell = m => [Math.round(m.position.x + W.H0), Math.round(m.position.z + W.H0)];
    return g0().room.fishSpots.every(s => s.signs.every(m => { const c = cell(m), b = new THREE_Box(m); if (Math.abs(m.position.y - (s.top + (s.i ? .05 : 0))) > .01 || b.h < .6 || b.h > .8) return false;
      if (c[0] === s.stand[0] && c[1] === s.stand[1]) return false;
      if (s.i === 0) return (m.position.x < J.x0 || m.position.x > J.x1) && c[1] === 102 && c[0] >= 68 && c[0] <= 73;
      const [x0, x1, z0, z1] = s.deck; return c[0] >= x0 && c[0] <= x1 && c[1] >= z0 && c[1] <= z1 && g.room.isWater(c[0], c[1]) && Math.abs(Math.atan2(Math.sin(m.rotation.y - Math.atan2(s.out[0], s.out[1])), Math.cos(m.rotation.y - Math.atan2(s.out[0], s.out[1])))) < 1e-3; }));
    function THREE_Box(m){ let y0 = 1e9, y1 = -1e9; m.updateMatrixWorld(true); m.traverse(o => { if (o.isMesh){ o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); y0 = Math.min(y0, bb.min.y); y1 = Math.max(y1, bb.max.y); } }); return { h: y1 - y0 }; } });
  /* fix7: no rope rail on the beach jetty (posts and ropes gone), the lantern stays */
  C.jettyNoRail = await p.evaluate(() => { const J = window.__g.room.fishJetty, loose = J.children.filter(o => o.isMesh && !o.isInstancedMesh).length; let lamp = 0; J.traverse(o => { if (/lantern/.test(o.name)) lamp++; }); return loose === 0 && lamp >= 1;   /* rail posts and rope spans were plain meshes straight on the jetty group */ });
  /* the signs never stand on a pier bench, seat, pot or lamp (owner 2026-12-10) */
  C.markerClearOfPier = await p.evaluate(() => { const g = window.__g, P = g.room.pier.userData, pts = [...P.seats, ...P.lamps.map(l => l.position), P.pot, { x: g.world.wx(54.85), z: g.world.wx(98) }, { x: g.world.wx(54.85), z: g.world.wx(101.65) }];
    return pts.length >= 10 && g.room.fishSpots.every(s => pts.every(q => Math.hypot(s.marker.position.x - q.x, s.marker.position.z - q.z) >= 0.6)); });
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
      reset(rnd = .99){ const F = g.room.fishing; F.reelIn(); F.manual = true; F.debugRnd = () => rnd; F.reveal.clear(); for (const s of I.slots.map((s, i) => s && /^(fish_|bait_)/.test(s.id) ? i : -1).filter(i => i >= 0)) I.slots[s] = null; document.querySelectorAll('#set, #craftP, #bagP').forEach(e => e.classList.remove('on')); g.talking = false; },
      toBite(){ const F = g.room.fishing; F.skip(F.state === 'cast' ? .4 : 0); F.skip(F.wait - F.t + .05); return F.state; },
      d(){ const s = I.slots[I.sel]; return s && s.d; },
      hint(){ return document.getElementById('hint').textContent; },
    }; });
  C.castNeedsSpot = await p.evaluate(() => { const g = window.__g, F = T.F(); T.reset(); T.rod(36); T.place(0, -8); g.player.use(); const far = F.state === 'idle' && T.hint() === g.t('fish_far') && F.tapCast() === false;
    T.place(0); g.player.use(); const aim = F.state === 'aim' && F.aimMark.visible; g.player.mineUp(); const ok = aim && F.state === 'cast' && F.bob.visible && !F.aimMark.visible; F.reelIn(); return far && ok; });   /* hold the rod button = aim, lift = cast (owner 2026-12-16) */
  C.nibbleKeepsBait = await p.evaluate(() => { const g = window.__g, F = T.F(), I = g.inv; T.reset(); T.rod(36); T.place(0); I.add('bait_worm', 2, true); localStorage.setItem('fc-bait', '"worm"');
    F.tapCast(); F.skip(.4); const wait = F.state === 'wait', n = F.nibbles.length; F.skip(F.nibbles[0] - F.t + .05); const nib = F.ring.visible && F.nibbles.length === n - 1;
    const pressed = F.tapCast(); return wait && nib && pressed && F.state === 'idle' && I.count('bait_worm') === 2 && T.d() === 36 && !F.bob.visible; });
  C.catchInWindow = await p.evaluate(() => { const g = window.__g, F = T.F(), I = g.inv; T.reset(); T.rod(36); T.place(0); F.tapCast(); window.__ev = []; g.bus.on('fish_catch', e => window.__ev.push(e));
    const bite = T.toBite() === 'bite' && F.ring.visible && F.ring.scale.x > 1.2 && document.getElementById('bMine').classList.contains('bite') && F.fish.id === 'mackerel' && F.reel.on && F.window === 5.8;   /* the reel bar is up (owner pick A, 2026-12-16): no short tap window any more */
    return bite; });
  if (C.catchInWindow){ await p.evaluate(() => { const g = window.__g; g.cam.yaw = -Math.PI / 2; g.cam.pitch = 1.05; }); await W(1200);   /* from the pier's west side, looking down: ring, bobber, line and the rod in hand */
    await p.screenshot({ path: new URL('./out/fishing-bite-ring.jpg', import.meta.url).pathname, type: 'jpeg', quality: 85 }); }
  C.catchInWindow = C.catchInWindow && await p.evaluate(() => { const g = window.__g, F = T.F(), I = g.inv; F.skip(.3); F.tapCast();
    return I.count('fish_mackerel') === 1 && F.book().mackerel === 1 && T.d() === 35 && F.state === 'idle' && !document.getElementById('bMine').classList.contains('bite') && F.reveal.active && F.reveal.el.classList.contains('on') && F.reveal.el.textContent.includes('ปลาทู') && window.__ev.length === 1 && window.__ev[0].id === 'mackerel'; });
  if (C.catchInWindow){ await W(400); await p.screenshot({ path: new URL('./out/fishing-catch-card.jpg', import.meta.url).pathname, type: 'jpeg', quality: 85 }); }
  C.missLate = await p.evaluate(() => { const g = window.__g, F = T.F(), I = g.inv; T.reset(); T.rod(20); T.place(0); I.add('bait_worm', 2, true); localStorage.setItem('fc-bait', '"worm"'); F.tapCast(); T.toBite(); F.skip(F.window + .1);
    return F.state === 'idle' && I.count('fish_mackerel') === 0 && I.count('bait_worm') === 1 && T.d() === 19 && T.hint() === g.t('fish_miss'); });
  /* Review 1: the bite comes while the bag is full: book +1, "bag full" line, the animal is released, nothing lost or duplicated */
  C.bagFull = await p.evaluate(() => { const g = window.__g, F = T.F(), I = g.inv; T.reset(); const keep = JSON.stringify(I.slots), sel = I.sel; T.rod(20); T.place(0);
    for (let i = 0; i < I.slots.length; i++) if (!I.slots[i] || I.slots[i].id !== 'rod_wood' || i !== I.sel) I.slots[i] = { id: 'planks', n: 64 };
    const planks = I.count('planks'), book = F.book().mackerel || 0; F.tapCast(); T.toBite(); F.tapCast();
    const ok = F.book().mackerel === book + 1 && I.count('fish_mackerel') === 0 && I.count('planks') === planks && T.d() === 19 && T.hint() === g.t('fish_full') && F.state === 'idle';
    I.slots = JSON.parse(keep); I.select(sel); return ok; });
  /* Review 2: the rod's last use is this bite: the catch still lands, the rod is gone, the button goes back to the hand */
  C.rodBreaks = await p.evaluate(async () => { const g = window.__g, F = T.F(), I = g.inv; T.reset(); const k = T.rod(1), rods = I.count('rod_wood'); T.place(0); F.tapCast(); T.toBite(); F.tapCast();
    await new Promise(r => setTimeout(r, 100));
    return I.count('fish_mackerel') === 1 && I.slots[k] === null && I.count('rod_wood') === rods - 1 && document.getElementById('bMine').dataset.kind === 'hand' && F.state === 'idle' && !!T.hint() && g.t('tool_broke').startsWith(T.hint()); });   /* the sign shows the message's first part (main 2026-12-17 made it longer) */
  /* Review 3: switching item, walking away or opening a panel mid-cast reels in, bait kept, no stuck state */
  C.cancelOnSwitch = await p.evaluate(async () => { const g = window.__g, F = T.F(), I = g.inv, tick = () => new Promise(r => setTimeout(r, 400)); T.reset(); const k = T.rod(10);   /* 400 ms: a busy machine runs fewer frames */ T.place(0); I.add('bait_worm', 2, true); localStorage.setItem('fc-bait', '"worm"');
    const r = [];
    F.tapCast(); F.skip(.4); I.select((k + 1) % 8); await tick(); r.push(F.state === 'idle' && !F.bob.visible); I.select(k);
    F.tapCast(); const s1 = F.state; await tick(); const s2 = F.state; T.place(0, -8); await tick(); r.push(F.state === 'idle'); window.__cosS = [s1, s2, F.state, F.spotHere() === F.spot, g.inv.sel, k]; T.place(0);
    F.tapCast(); T.toBite(); document.getElementById('bagP').classList.add('on'); await tick(); r.push(F.state === 'idle' && !F.ring.visible && !document.getElementById('bMine').classList.contains('bite')); document.getElementById('bagP').classList.remove('on');
    F.tapCast(); r.push(F.state === 'cast'); F.reelIn();
    window.__cos = [window.__cosS, r, I.count('bait_worm'), T.d(), I.count('fish_mackerel')]; return r.every(Boolean) && I.count('bait_worm') === 2 && T.d() === 10 && I.count('fish_mackerel') === 0; });
  if (!C.cancelOnSwitch) console.log('cancelOnSwitch', JSON.stringify(await p.evaluate(() => window.__cos)));
  /* Review 4: night starts during the wait: the animal is rolled from the hour at the bite (glow + rnd 0 at sea: day = puffer, night = squid) */
  C.nightRollAtBite = await p.evaluate(() => { const g = window.__g, F = T.F(), I = g.inv; T.reset(.0); T.rod(30); T.place(0); I.add('bait_glow', 1, true); localStorage.setItem('fc-bait', '"glow"');
    g.day.set(18.99); F.tapCast(); F.skip(.4); F.skip(F.wait - .1); const before = F.state === 'wait'; g.day.set(19.5); F.skip(.2);
    const squid = F.state === 'bite' && F.fish.id === 'squid' && F.reel.on && F.reel.spec.beats === 2;   /* a hard night animal: two hits on the reel bar */ F.tapCast();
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
    const k2 = (k + 1) % 8, keep = I.slots[k2]; I.slots[k2] = { id: 'rod_stone', n: 1, d: 72 }; F.tapCast(); T.toBite(); I.sel = k2; F.tapCast(); r.push(F.state === 'idle' && I.count('fish_mackerel') === 0 && I.slots[k2].d === 72 && I.slots[k].d === 30); I.slots[k2] = keep; I.select(k);
    F.tapCast(); F.skip(.4); F.skip(F.nibbles[0] - F.t + .05); F.reelIn(); r.push(F.nibT === 0);
    T.reset(.0); T.rod(30); T.place(0); I.add('bait_glow', 1, true); I.add('bait_worm', 1, true); localStorage.setItem('fc-bait', '"glow"'); g.day.set(12); F.tapCast(); I.remove('bait_glow', 1); T.toBite(); r.push(F.bait === 'none'); F.tapCast(); r.push(I.count('bait_worm') === 1);   /* bait row 2026-12-20: the glow lure gone mid-cast leaves the hook bare, it never takes the worm instead */
    return r.every(Boolean); });
  C.telemetry = await p.evaluate(() => { const g = window.__g, F = T.F(), I = g.inv, got = []; const tr = g.track; g.track = (type, d) => { if (type === 'fish') got.push(d); tr.call(g, type, d); };
    T.reset(); T.rod(30); T.place(0); F.tapCast(); T.toBite(); F.tapCast(); g.track = tr; const c = got.find(d => d.ev === 'catch');
    return got[0].ev === 'cast' && c && c.id === 'mackerel' && c.rod === 'rod_wood' && c.bait === 'none' && c.window === 5.8 && c.spot === 0; });
  /* ---- Task 5: fish book (4x3) and the catch card with the shared fish render ---- */
  const OUT = f => new URL('./out/' + f, import.meta.url).pathname;
  const vp = (w, h) => p.setViewport({ width: w, height: h, deviceScaleFactor: w < 1000 ? 2 : 1.5 });
  const lang = l => p.evaluate(async l => { const { i18n } = await import(new URL('engine/core/i18n.js', location.href).href); i18n.set(l); }, l);
  const noClip = () => p.evaluate(() => { const P = document.getElementById('fishBookP'), card = P.querySelector('.card'), r = card.getBoundingClientRect(), bad = [];
    for (const e of P.querySelectorAll('.card *')){ if (e instanceof SVGElement || e.clientWidth === 0) continue; if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) bad.push(e.className + ':' + e.textContent.slice(0, 12) + ' ' + e.scrollWidth + '/' + e.clientWidth + ' ' + e.scrollHeight + '/' + e.clientHeight); }
    const tiles = [...P.querySelectorAll('.fbT')].map(t => t.getBoundingClientRect()), inside = tiles.every(t => t.left >= r.left - 1 && t.right <= r.right + 1 && t.bottom <= r.bottom + 1 && t.top >= r.top - 1);
    const tx = [...P.querySelectorAll('.fbT .fbTx')].every(e => { const t = e.closest('.fbT').getBoundingClientRect(), b = e.getBoundingClientRect(); return b.right <= t.right + 1 && b.bottom <= t.bottom + 1 && b.left >= t.left - 1 && b.top >= t.top - 1; });
    return { ok: bad.length === 0 && inside && tx && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, bad }; });
  const realBook = await p.evaluate(() => JSON.stringify(T.F().book()));
  await p.evaluate(() => { const F = T.F(); T.reset(); F.bookData = {}; F.bookUI.open(); });
  C.bookGrid12 = await p.evaluate(() => { const P = document.getElementById('fishBookP'), t = [...P.querySelectorAll('.fbT')], H = ['sea', 'creek', 'pond', 'mouth'], Tm = ['both', 'day', 'night'];   /* page 1 keeps the first 12 as they were; the 8 new neighbours are on page 2 (owner pick A, 2026-12-16) */
    const p2 = (P.querySelector('.fbNext').click(), [...P.querySelectorAll('.fbT')]), back = (P.querySelector('.fbPrev').click(), P.querySelectorAll('.fbT').length === 12);
    return P.classList.contains('on') && t.length === 12 && p2.length === 8 && p2.every(e => e.dataset.time === 'both') && back && t.every((e, i) => e.dataset.h === H[i % 4] && e.dataset.time === Tm[Math.floor(i / 4)]) && getComputedStyle(P.querySelector('.fbGrid')).gridTemplateColumns.split(' ').length === 4; });
  C.blankHint = await p.evaluate(() => { const P = document.getElementById('fishBookP'), L = { sea: 'ทะเล', creek: 'ลำธาร', pond: 'บ่อ', mouth: 'ปากแม่น้ำ' };
    return [...P.querySelectorAll('.fbT')].every(e => e.classList.contains('blank') && e.querySelector('.fbIc img') && e.textContent.includes(L[e.dataset.h]) && !/[\u{1F300}-\u{1FAFF}☀-➿]/u.test(e.textContent) && !e.querySelector('img.fbImg')); });
  C.bookEmptyNoClip = (await noClip()).ok;
  await vp(844, 390); await W(500); C.noClipEmpty844 = (await noClip()).ok; await p.screenshot({ path: OUT('book-empty.jpg'), type: 'jpeg', quality: 88 });
  /* five caught, one of them a night animal: the painted clay icon (premium A, img/fishing/items) shows, a tap opens the true fact */
  await p.evaluate(() => { const F = T.F(); F.bookData = { mackerel: 3, puffer: 1, squid: 2, tilapia: 7, eel: 1 }; F.bookUI.draw(); });
  await W(400);
  C.caughtShowsFact = await p.evaluate(async () => { const P = document.getElementById('fishBookP'), { FISH } = await import(new URL('engine/rooms/fishing-rules.js', location.href).href), f = FISH.find(x => x.id === 'squid'), caught = [...P.querySelectorAll('.fbT.caught')];
    const tile = P.querySelector('.fbT[data-id="squid"]'); tile.click(); const d = P.querySelector('.fbDetail');
    return caught.length === 5 && P.querySelectorAll('.fbT.blank').length === 7 && caught.every(e => /img\/fishing\/items\/fish_[a-z]+\.png$/.test(e.querySelector('img').src) && e.querySelector('img').naturalWidth > 0) && d.textContent.includes(f.factTh) && d.textContent.includes('หมึกกล้วย') && tile.textContent.includes('2 ตัว') && !/×/.test(P.textContent) && !!tile.querySelector('.fbIc img'); });
  C.noClip844 = (await noClip()).ok; await p.screenshot({ path: OUT('book.jpg'), type: 'jpeg', quality: 88 }); await p.screenshot({ path: OUT('premium-book-animals.jpg'), type: 'jpeg', quality: 90 });
  await p.evaluate(() => { document.querySelector('#fishBookP .fbT[data-id="eel"]').click(); }); await W(150); C.noClipFact844 = (await noClip()).ok;
  /* premium pass (2026-12-10): one painted icon per animal, odd find and bait, all present (cut to the visible box, so a long fish is wider than tall),
     the same file in the bag (hud iconOf) as in the shop and the book; the old model snapshots are gone */
  C.premiumIcons = await p.evaluate(async () => { const { FISH, JUNK } = await import(new URL('engine/rooms/fishing-rules.js', location.href).href), { iconUrl } = await import(new URL('engine/ui/fish-icons.js', location.href).href),
      { iconOf } = await import(new URL('engine/ui/hud.js', location.href).href), fb = await import(new URL('engine/ui/fishbook.js', location.href).href);
    const ids = [...FISH.map(f => 'fish_' + f.id), ...JUNK.map(j => 'junk_' + j.id), 'bait_worm', 'bait_shrimp', 'bait_glow'];
    const load = id => new Promise(r => { const i = new Image(); i.onload = () => r([i.naturalWidth, i.naturalHeight]); i.onerror = () => r([0, 0]); i.src = iconUrl(id); });
    const sz = await Promise.all(ids.map(load)), long = ['fish_catfish', 'fish_snakehead', 'fish_mullet', 'fish_eel', 'fish_mudskipper'].every(id => { const [w, h] = sz[ids.indexOf(id)]; return w > h * 1.5; });
    return ids.length === 33 && sz.every(([w, h]) => w >= 120 && h >= 60) && long && ids.every(id => iconOf(id).includes('img/fishing/items/' + id + '.png')) && !('fishSnapshot' in fb) && !('modelSnapshot' in fb); });
  await vp(1180, 560); await W(500); C.noClip1180 = (await noClip()).ok; await p.screenshot({ path: OUT('book-1180.jpg'), type: 'jpeg', quality: 88 });
  await lang('en'); await vp(844, 390); await W(400); const ncE = await noClip(); if (!ncE.ok) console.log('noClipEn844', JSON.stringify(ncE.bad)); C.noClipEn844 = ncE.ok && await p.evaluate(() => document.querySelector('#fishBookP .fbT[data-id="squid"]').textContent.includes('Squid')); await lang('th');
  /* the book counts as an open panel: opening it mid-bite reels in at no cost, and a cast is refused while it is open */
  C.bookReelsIn = await p.evaluate(async () => { const g = window.__g, F = T.F(), I = g.inv; F.bookUI.close(); T.reset(); T.rod(30); T.place(0); I.add('bait_worm', 1, true); localStorage.setItem('fc-bait', '"worm"'); F.tapCast(); T.toBite(); const bite = F.state === 'bite';
    F.bookUI.open(); await new Promise(r => setTimeout(r, 150)); const idle = F.state === 'idle' && !F.ring.visible && !document.getElementById('bMine').classList.contains('bite');
    const refused = F.tapCast() === false && F.state === 'idle'; F.bookUI.close(); return bite && idle && refused && I.count('bait_worm') === 1 && T.d() === 30 && !document.getElementById('fishBookP').classList.contains('on'); });
  /* the book opens from the bag panel and closes back to play */
  C.bookFromBag = await p.evaluate(() => { const g = window.__g, B = document.getElementById('bagFish'); g.hud.bag(true); const shown = !!B && !B.hidden; B.click(); const open = document.getElementById('fishBookP').classList.contains('on') && !document.getElementById('bagP').classList.contains('on');
    document.querySelector('#fishBookP .fbX').click(); return shown && open && !document.getElementById('fishBookP').classList.contains('on'); });
  /* the catch card shows the same render, name, the new badge, the fact and the count */
  C.catchCardImg = await p.evaluate(async () => { const g = window.__g, F = T.F(); T.reset(); F.bookData = {}; T.rod(30); T.place(0); F.tapCast(); T.toBite(); F.tapCast(); await new Promise(r => setTimeout(r, 700));
    const c = F.reveal.el, cv = c.querySelector('img.crIcon'); F.reveal.skip(1); return c.classList.contains('on') && !!cv && /fish_mackerel\.png/.test(cv.src) && c.textContent.includes('ปลาทู') && c.textContent.includes('NEW!') && getComputedStyle(c.querySelector('.crNew')).display !== 'none' && c.querySelector('.crFactTh').textContent.length > 10; });   /* final3: the catch reveal replaced the catch card */
  await W(300); await p.screenshot({ path: OUT('catch-card.jpg'), type: 'jpeg', quality: 88 });
  C.cardInside844 = await p.evaluate(() => { const c = window.__g.room.fishing.reveal.el.querySelector('.crBoard'), r = c.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1; });
  await vp(1180, 560);
  await p.evaluate(rb => { const F = T.F(); F.bookData = JSON.parse(rb); F.reveal.clear(); T.reset(); }, realBook);
  /* ---- Task 6, reworked 2026-12-10: the Fishy Cat (code name kradok). Each day his stall stands at a waterside stop beside one fishing spot's post
     (fishy-stop.js planStop: stall - cat - post - child along the water), never on a walkway, prop, pier, berth, boat or boardwalk; day 0 is never the trade-boat pier ---- */
  await p.waitForFunction(() => window.__g.room.kradok && window.__g.room.kradokShop, { timeout: 30000 });
  await p.evaluate(() => { window.K = { k: () => window.__g.room.kradok, s: () => window.__g.room.kradokShop,
    cell(v){ const W = window.__g.world; return [Math.round(v.x + W.H0), Math.round(v.z + W.H0)]; },
    dry(c){ const R = window.__g.room; return !R.isWater(c[0], c[1]) && !R.fishBlocked(c[0], c[1]); },
    wet(c){ const R = window.__g.room; return R.isWater(c[0], c[1]) && !R.fishBlocked(c[0], c[1]); },
    byWater(c){ return [-1, 0, 1].some(dx => [-1, 0, 1].some(dz => K.wet([c[0] + dx, c[1] + dz]))); },
    cheb: (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) }; });
  C.kradokAtStop = await p.evaluate(() => { const g = window.__g, k = K.k(), n = k.npc, stall = K.cell(n.prop.position), P = k.plans[k.pad];
    return k.pad === k.stopFor(g.day.d) && !!P && stall[0] === P.stall[0] && stall[1] === P.stall[1] && n.def.th === 'เหมียวฟิชชี่' && n.def.en === 'Fishy Cat' && n.prop.name === 'basket stall'
      && (n.tag.textContent === '' || (n.tag.textContent.includes('เหมียวฟิชชี่') && !/กระดก|Kradok/.test(n.tag.textContent))); });   /* the tag is filled only while on screen: the name itself is checked above */
  /* day 0 (a new island) is not the Sea Pier: the stall is far from the trade boat */
  C.day0NotBoat = await p.evaluate(() => { const k = K.k(); return k.stops.length === 5 && k.stops.every(i => { const P = k.plans[i]; return !!P && Math.min(...[P.stall, P.rest].map(c => K.cheb(c, [48, 99]))) > 10; }); });
  /* he waits at his rest spot (and walks to a second spot when there is one), never on water, the berth, the trade boat or the stall's cell */
  C.dryLoop = await p.evaluate(() => { const g = window.__g, k = K.k(), n = k.npc, B = g.player.body, keep = [B.x, B.z]; B.x += 40; let wet = 0, paused = 0;
    for (let s = 0; s < 600; s++){ k.update(.05); const c = K.cell(n.p), onJ = c[0] >= 68 && c[0] <= 73 && c[1] >= 101 && c[1] <= 103; if (!K.dry(c) && !onJ) wet++; if (k.wait > 0) paused++; }
    B.x = keep[0]; B.z = keep[1]; return wet === 0 && paused > 100 && Math.abs(k.pauseSec - 3) < 1e-6; });
  /* every planned stop: stall and rest spot within 1 cell of open water, off walkways and keep-out props, not the post or the child's cells; 200 s of walking stays dry */
  C.allPadsDry = await p.evaluate(() => { const g = window.__g, R = g.room, k = K.k(), n = k.npc, B = g.player.body, keep = [B.x, B.z], bad = [], env = k.env(); B.x += 60;
    if (k.stops.length < 3) bad.push('stops ' + k.stops);
    for (const i of k.stops){ const P = k.plans[i], s = R.fishSpots[i], half = 0, onJ = c => i === 0 && c[0] >= 68 && c[0] <= 73 && c[1] >= 101 && c[1] <= 103; k.place(i);
      for (const c of [P.stall, P.rest]) if (!onJ(c) && (!K.byWater(c) || !K.dry(c) || env.keep(c[0], c[1])) || env.path(c[0], c[1]) || (c[0] === s.post[0] && c[1] === s.post[1]) || K.cheb(c, s.stand) <= half) bad.push(i + ' cell ' + c);
      if (K.cheb(P.rest, s.post) > 5 || K.cheb(P.stall, P.rest) > 2) bad.push(i + ' far ' + P.rest);
      let wet = 0, onStall = 0; for (let t = 0; t < 4000; t++){ k.update(.05); const c = K.cell(n.p); if (!K.dry(c) && !onJ(c)) wet++; if (c[0] === k.stall[0] && c[1] === k.stall[1]) onStall++; }
      if (wet || onStall || !k.loop.every(c => K.dry(c) || onJ(c)) || !k.route.every(r => K.dry(r.at) || onJ(r.at))) bad.push([i, wet, onStall].join(':')); }
    k.place(k.stopFor(g.day.d)); B.x = keep[0]; B.z = keep[1]; window.__badPads = bad; return bad.length === 0; });
  if (!C.allPadsDry) console.log('bad stops', await p.evaluate(() => window.__badPads));
  /* 3D bait (fishing-look.js baitModel): a model for every bait, one sample per stall tray, the bag's best bait on the hook under the hanging float */
  C.baitModel = await p.evaluate(async () => { const g = window.__g, F = T.F(), I = g.inv, L = await import(new URL('engine/rooms/fishing-look.js', location.href).href);
    const models = ['worm', 'shrimp', 'glow', 'bait_worm'].every(id => { const m = L.baitModel(id); let meshes = 0; m.traverse(o => { if (o.isMesh) meshes++; }); return m.isObject3D && meshes > 0; });
    let trays = 0; K.k().npc.prop.traverse(o => { if (/^bait (worm|shrimp|glow)$/.test(o.name)) trays++; });
    T.reset(); const keep = JSON.stringify(I.slots); I.add('bait_shrimp', 2, true); localStorage.setItem('fc-bait', '"shrimp"'); T.rod(30); await new Promise(r => setTimeout(r, 300)); F.updateHang(0);
    const hook = F.hangRig.children.find(c => /rig bait shrimp/.test(c.name)), hung = !F.hang.visible || (!!hook && hook.visible && F.hookBait() === 'shrimp');
    I.slots = JSON.parse(keep); return models && trays === 3 && hung; });
  /* dawn while his shop is open: the panel and the talk close as he moves */
  C.dawnClosesShop = await p.evaluate(() => { const g = window.__g, k = K.k(), d0 = g.day.d; K.s().open(); const open = document.getElementById('kradokP').classList.contains('on');
    g.day.d = d0 + 1; g.room.update(g, .016, 1); k.finish(); const shut = !document.getElementById('kradokP').classList.contains('on') && k.pad === k.stopFor(d0 + 1);
    g.day.d = d0; g.room.update(g, .016, 1); k.finish(); return open && shut && k.pad === k.stopFor(d0); });
  /* a guest's dawn comes only from the host: the local clock passing 05:00 does not move the stall */
  C.guestDayFromHost = await p.evaluate(() => { const g = window.__g, d0 = g.day.d, h0 = g.day.h; g.guest = true; g.day.set(4.995); g.day.update(1); const same = g.day.d === d0;
    g.net.hour(7, d0 + 1); const host = g.day.d === d0 + 1; g.guest = false; g.day.d = d0; g.day.set(12); g.room.update(g, .016, 1); return same && host; });
  C.movesNextDay = await p.evaluate(() => { const g = window.__g, k = K.k(), d0 = g.day.d; g.day.set(4.995); g.day.update(1); const d1 = g.day.d; g.room.update(g, .016, 1); const away = k.away && !!k.trip; k.finish(); const i = k.stopFor(d1), P = k.plans[i], st = K.cell(k.npc.prop.position);
    const ok = away && d1 === d0 + 1 && k.pad === i && st[0] === P.stall[0] && st[1] === P.stall[1] && (k.stops.length < 2 || k.stopFor(d0) !== i) && k.loop.every(K.dry);
    g.day.d = d0; g.day.set(12); g.room.update(g, .016, 1); k.finish(); return ok && k.pad === k.stopFor(d0); });
  /* stops-brief 2026-12-10: the afternoon move. He shuts the shop, packs the stall into his back basket and walks a route of walkable dry cells;
     while a player is near he walks at catWalkSpeed (never jumps); only unseen does a long walk skip ahead; the talk is one TH/EN "on my way" card */
  C.walkTrip = await p.evaluate(async () => { const g = window.__g, k = K.k(), n = k.npc, B = g.player.body, d0 = g.day.d, keep = [B.x, B.z], H2 = TUNING_H2();
    function TUNING_H2(){ return 13; }
    k.finish(); g.day.set(H2 - .0005); g.room.update(g, .016, 1); const from = k.pad; g.day.set(H2 + .0001); g.room.update(g, .016, 1);
    const T = k.trip, started = !!T && k.away && n.travel && T.to === k.stopFor(d0) && T.to !== from;
    const talk = g.room.kradokShop.script(), awayCard = talk.length === 1 && /ร้านปิด|closed/.test(talk[0].text); g.room.kradokShop.open(); const shut = !document.getElementById('kradokP').classList.contains('on');
    const routeOk = !!T && T.route.every(([x, z]) => k.walkable(x, z) || (x === T.route[T.route.length - 1][0] && z === T.route[T.route.length - 1][1]));
    for (let i = 0; i < 40; i++){ B.x = n.p.x + 2; B.z = n.p.z; g.day.set(g.day.h + .05 / 50); k.update(.05); }   /* packing, watched (the shared clock runs: 1 game hour = 50 s) */
    const packed = k.basket.visible && !n.prop.visible; const p0 = n.p.clone(); let maxStep = 0;
    for (let i = 0; i < 100; i++){ B.x = n.p.x + 2; B.z = n.p.z; const q = n.p.clone(); g.day.set(g.day.h + 60 / 3000); k.update(.05); maxStep = Math.max(maxStep, q.distanceTo(n.p)); }
    const walked = n.p.distanceTo(p0) > 1 && maxStep < T.v * .05 * 1.6 + .02 && n.walking;
    const before = T.p; B.x = n.p.x + 70; B.z = n.p.z + 70; g.day.set(H2 + 1.2); k.update(.05); const skipped = T.L / T.v <= 60 ? true : T.p > before + 5;
    const noteTag = n.note === g.t('kr_away');
    k.finish(); const home = k.pad === k.stopFor(d0) && !k.away && !n.travel && n.prop.visible && !k.basket.visible;
    B.x = keep[0]; B.z = keep[1]; g.day.d = d0; g.day.set(12); g.room.update(g, .016, 1); k.finish();
    window.__walk = { started, awayCard, shut, routeOk, packed, walked, maxStep, skipped, noteTag, home, L: T && T.L };
    return started && awayCard && shut && routeOk && packed && walked && skipped && noteTag && home; });
  if (!C.walkTrip) console.log('walk', await p.evaluate(() => window.__walk));
  /* his drawn map face (mapIcon) stays on the def; with the busts in, the minimap crops his smug bust like the other islanders (minimap.js) */
  C.minimapFace = await p.evaluate(async () => { const g = window.__g, d = K.k().npc.def; const im = new Image(); im.src = d.mapIcon; await im.decode().catch(() => {}); return d.mapIcon === 'img/ui/fishy-cat-face.svg' && im.naturalWidth > 0; });
  /* talking: first talk gives one wood rod (once per player), the last card opens his shop */
  C.freeRodOnce = await p.evaluate(async () => { const g = window.__g, F = T.F(), I = g.inv, n = K.k().npc, tick = () => new Promise(r => setTimeout(r, 60)); T.reset(); F.freeRod = false; const r0 = I.count('rod_wood'), tr = [], gt = g.track; g.track = (e, d) => { tr.push(e); gt.call(g, e, d); };
    g.npcs.talk(n); await tick(); const got = I.count('rod_wood') === r0 + 1 && F.freeRod === true && F.save().freeRod === true; g.npcs.end();
    g.npcs.talk(n); await tick(); const again = I.count('rod_wood') === r0 + 1; g.npcs.end(); g.track = gt; return got && again && tr.filter(e => e === 'kradok_free_rod').length === 1; });
  C.freeRodBagFull = await p.evaluate(async () => { const g = window.__g, F = T.F(), I = g.inv, n = K.k().npc; T.reset(); F.freeRod = false; const keep = JSON.stringify(I.slots);
    for (let i = 0; i < I.slots.length; i++) if (!I.slots[i]) I.slots[i] = { id: 'planks', n: 64 }; const r0 = I.count('rod_wood');
    g.npcs.talk(n); await new Promise(r => setTimeout(r, 60)); const txt = g.npcs.cards.map(c => c.text).join(' ');
    const ok = I.count('rod_wood') === r0 && F.freeRod === false && /กระเป๋าเต็ม/.test(txt); g.npcs.end(); I.slots = JSON.parse(keep); F.freeRod = true; return ok; });
  C.talkOpensShop = await p.evaluate(async () => { const g = window.__g, n = K.k().npc; g.npcs.talk(n); await new Promise(r => setTimeout(r, 600));
    const b = document.querySelector('.npc-dlg .bust'); window.__bustOk = !!b && (b.naturalWidth > 0 || getComputedStyle(b).visibility === 'hidden'); for (let k = 0; k < 12 && g.npcs.talking; k++){ g.npcs.next(); g.npcs.next(); }
    const P = document.getElementById('kradokP'), open = !!P && P.classList.contains('on') && !g.npcs.talking; K.s().close(); return open && !P.classList.contains('on') && window.__bustOk; });
  /* fix round 1 (Important 1): a guest's bag is never saved but coins are, so guests cannot trade: buttons off, a TH/EN line, no free rod, nothing changes */
  C.guestNoTrade = await p.evaluate(async () => { const g = window.__g, I = g.inv, S = K.s(), F = T.F(), n = K.k().npc; T.reset(); g.coins.n = 30; g.coins.save(); I.add('fish_squid', 2, true); const r0 = I.count('rod_wood'), fr = F.freeRod; F.freeRod = false; g.guest = true;
    const keep = JSON.stringify(I.slots), buy = S.buy('worm') === false, sell = S.sell('squid', 1) === 0; S.open('sell'); const P = document.getElementById('kradokP');
    const off = [...P.querySelectorAll('.kItem button')].length > 0 && [...P.querySelectorAll('.kItem button')].every(b => b.disabled) && /^ซื้อขายได้ที่เกาะของตัวเองนะ/.test(P.querySelector('.kMsg').textContent);
    P.querySelector('.kItem[data-id="squid"] .kOne').click(); P.querySelector('.kItem[data-id="squid"]').click(); P.querySelector('.kSellAll').click(); const offAll = P.querySelector('.kSellAll').disabled; S.tab('bait'); const offB = [...P.querySelectorAll('.kBuy')].every(b => b.disabled); P.querySelector('.kBuy').click(); S.close();
    g.npcs.talk(n); await new Promise(r => setTimeout(r, 60)); const noRod = I.count('rod_wood') === r0 && F.freeRod === false && !g.npcs.cards.some(c => /คันเบ็ด/.test(c.text)); g.npcs.end();
    const same = g.coins.get() === 30 && JSON.stringify(I.slots) === keep; g.guest = false; F.freeRod = fr; I.remove('fish_squid', 2); return buy && sell && off && offAll && offB && noRod && same; });
  /* bait: coins down by the TUNING price, +1 bait; refused when short, nothing changes */
  C.buyBait = await p.evaluate(() => { const g = window.__g, I = g.inv, S = K.s(); T.reset(); g.coins.n = 3; g.coins.save();   /* prices 1 / 2 / 3 (economy 2026-12-20); buying picks that bait */
    const P = { worm: 1, shrimp: 2, glow: 3 }, w0 = I.count('bait_worm'), ok1 = S.buy('worm') === true && g.coins.get() === 3 - P.worm && I.count('bait_worm') === w0 + 1 && localStorage.getItem('fc-bait') === '"worm"';
    const c = g.coins.get(), g0 = I.count('bait_glow'), no = S.buy('glow') === false && g.coins.get() === c && I.count('bait_glow') === g0;
    return ok1 && no; });
  C.buyBagFull = await p.evaluate(() => { const g = window.__g, I = g.inv, S = K.s(); T.reset(); const keep = JSON.stringify(I.slots); g.coins.n = 20; for (let i = 0; i < I.slots.length; i++) if (!I.slots[i]) I.slots[i] = { id: 'planks', n: 64 };
    const ok = S.buy('shrimp') === false && g.coins.get() === 20 && I.count('bait_shrimp') === 0; I.slots = JSON.parse(keep); return ok; });
  /* fish: coins up by the TUNING sell price, fish removed; never more than owned */
  C.sellFish = await p.evaluate(async () => { const { TUNING } = await import(new URL('engine/data/tuning.js', location.href).href); const g = window.__g, I = g.inv, S = K.s(); T.reset(); g.coins.n = 0; I.add('fish_squid', 2, true); I.add('fish_tilapia', 3, true);
    const a = S.sell('squid', 1) === 1 && g.coins.get() === TUNING.fishing.sellSquid && I.count('fish_squid') === 1;
    const b = S.sell('squid', 5) === 1 && g.coins.get() === 2 * TUNING.fishing.sellSquid && I.count('fish_squid') === 0 && S.sell('squid', 1) === 0;
    return a && b; });
  C.shopTelemetry = await p.evaluate(() => { const g = window.__g, I = g.inv, S = K.s(), got = [], gt = g.track; g.track = (e, d) => { got.push([e, d]); gt.call(g, e, d); }; g.coins.n = 9; S.buy('worm'); S.sell('tilapia', 1); g.track = gt;
    const b = got.find(x => x[0] === 'kradok_buy'), s = got.find(x => x[0] === 'kradok_sell'); return !!b && b[1].bait === 'worm' && b[1].price === 1 && !!s && s[1].fish === 'tilapia' && s[1].n === 1; });
  /* the shop is an open panel: a line in the water reels in for free */
  C.shopReelsIn = await p.evaluate(async () => { const g = window.__g, F = T.F(), I = g.inv, S = K.s(); T.reset(); T.rod(30); T.place(0); I.add('bait_worm', 1, true); localStorage.setItem('fc-bait', '"worm"'); F.tapCast(); T.toBite(); const bite = F.state === 'bite';
    S.open(); await new Promise(r => setTimeout(r, 150)); const idle = F.state === 'idle' && F.tapCast() === false; S.close(); return bite && idle && I.count('bait_worm') === 1 && T.d() === 30; });
  /* the panel at phone and tablet size (Shop C, design/fishing/shop2/shop-C.png): nothing clipped or overlapping, painted icons, one label per thing (Thai only in Thai), big buttons */
  const kNoClip = () => p.evaluate(() => { const P = document.getElementById('kradokP'), card = P.querySelector('.kCard'), r = card.getBoundingClientRect(), bad = [];
    for (const e of P.querySelectorAll('.kCard *')){ if (e instanceof SVGElement || e.clientWidth === 0 || getComputedStyle(e).overflowY === 'auto') continue; if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) bad.push(e.className + ':' + e.textContent.slice(0, 14) + ' ' + e.scrollWidth + '/' + e.clientWidth + ' ' + e.scrollHeight + '/' + e.clientHeight); }
    const boxes = [...P.querySelectorAll('.kItem')].map(e => e.getBoundingClientRect()), list = P.querySelector('.kList').getBoundingClientRect();
    const overlap = boxes.some((a, i) => boxes.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
    const inside = boxes.every(b => b.left >= list.left - 1 && b.right <= list.right + 1);
    return { ok: bad.length === 0 && !overlap && inside && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, bad, overlap, inside }; });
  const kOut = f => new URL('./out/' + f, import.meta.url).pathname;
  await p.evaluate(() => { const g = window.__g, I = g.inv; T.reset(); g.coins.n = 23; g.coins.save(); I.add('bait_worm', 3, true); localStorage.setItem('fc-bait', '"worm"'); I.add('fish_squid', 2, true); I.add('fish_mackerel', 4, true); I.add('fish_tilapia', 1, true); I.add('fish_mudcrab', 1, true); I.add('fish_eel', 2, true); K.s().open('bait'); });
  await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 2 }); await W(600);
  C.baitTab = await p.evaluate(() => { const P = document.getElementById('kradokP'), it = [...P.querySelectorAll('.kItem.kBait')], f = P.querySelector('.kFace');
    return it.length === 3 && it.every(e => { const im = e.querySelector('.kStage img.kPic'), b = e.querySelector('.kBuy'); return im && /img\/fishing\/items\/bait_/.test(im.src) && im.naturalWidth > 0 && e.querySelector('svg.kMeter') && b && b.getBoundingClientRect().height >= 48; }) && !/[\u{1F300}-\u{1FAFF}☀-➿]/u.test(P.textContent)
      && it.map(e => e.querySelectorAll('svg.kMeter .on').length).join() === '2,3,4' && P.textContent.includes('ร้านเหมียวฟิชชี่') && !/Fishy Cat|Buy|Own|Harder|Sell/.test(P.textContent) && !/กระดก|Kradok/.test(P.textContent)
      && [...P.querySelectorAll('.kTabs img')].every(i => i.naturalWidth > 0) && P.querySelector('.kX img').naturalWidth > 0 && P.querySelector('.kX').getBoundingClientRect().height >= 48
      && !!f && !f.hidden && f.naturalWidth > 0 && P.querySelector('.kPurse').textContent.includes('23'); });
  /* fix6 (final review 2, M6): the header face is the baked picture (img/npc/kradok/face.png); opening the shop loads no second copy of his model */
  C.shopFacePng = await p.evaluate(() => { const f = document.querySelector('#kradokP .kFace'); return /img\/npc\/kradok\/face\.png$/.test(f.src) && f.naturalWidth === 256 && f.naturalHeight === 256; }) && catGlb === 1;
  if (!C.shopFacePng) console.log('cat glb requests', catGlb);
  await p.screenshot({ path: kOut('fix6-shop-header.jpg'), type: 'jpeg', quality: 90 });
  const nb = await kNoClip(); C.panelNoClip = nb.ok; if (!nb.ok) console.log('bait 844', nb); await p.screenshot({ path: kOut('shop2-bait.jpg'), type: 'jpeg', quality: 88 }); await p.screenshot({ path: kOut('premium-shop-bait.jpg'), type: 'jpeg', quality: 90 });
  /* premium A (owner pick 2026-12-10): the painted oak frame and cream inset, cream item cards, the clay icon on the water wash, the painted coin and count chips */
  C.premiumShop = await p.evaluate(() => { const P = document.getElementById('kradokP'), cs = (e, k) => getComputedStyle(e)[k], card = P.querySelector('.kCard');
    return /fishing_oak_frame_9s\.png/.test(cs(card, 'borderImageSource')) && /fishing_cream_panel_9s\.png/.test(getComputedStyle(card, '::after').borderImageSource)
      && [...P.querySelectorAll('.kItem')].every(e => /fishing_item_card_9s\.png/.test(cs(e, 'borderImageSource')) && /fishing_shop_card_water\.jpg/.test(cs(e.querySelector('.kStage'), 'backgroundImage')))
      && [...P.querySelectorAll('.kCoin')].every(i => i.tagName === 'IMG' && /fishing_coin\.png/.test(i.src) && i.naturalWidth > 0) && /fishing_badge_count_9s\.png/.test(cs(P.querySelector('.kPurse'), 'borderImageSource')); });
  /* pressed: the button sinks 3 px and loses its lip (pointerdown, as on a touch screen) */
  C.buyPressed = await p.evaluate(async () => { const b = document.querySelector('#kradokP .kBuy'); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    await new Promise(r => setTimeout(r, 200)); const cs = getComputedStyle(b); return b.classList.contains('down') && /,\s*3\)$/.test(cs.transform) && !/ 5px 0px/.test(cs.boxShadow); });
  await W(200); await p.screenshot({ path: kOut('shop2-pressed.jpg'), type: 'jpeg', quality: 88 }); await p.evaluate(() => dispatchEvent(new PointerEvent('pointerup')));
  /* short of coins: Buy is grey with no lip but still answers a tap with a shake and the "not enough coins" line; nothing is bought */
  await p.evaluate(() => { const g = window.__g; g.coins.n = 1; g.coins.save(); g.bus.emit('coins', { n: 1, delta: 0 }); }); await W(300);   /* 1 coin: only the worm (1) can be bought; shrimp is 2 and glow 3 since the bait row (2026-12-20) */
  C.poorButtons = await p.evaluate(() => { const g = window.__g, P = document.getElementById('kradokP'), B = [...P.querySelectorAll('.kBuy')], s0 = g.inv.count('bait_shrimp');
    const look = !B[0].classList.contains('poor') && B[1].classList.contains('poor') && B[2].classList.contains('poor') && !B[1].disabled && B[1].getAttribute('aria-disabled') === 'true' && getComputedStyle(B[1]).boxShadow.indexOf(' 5px 0px') < 0;
    B[1].click(); return look && B[1].classList.contains('kNo') && /เหรียญไม่พอ/.test(P.querySelector('.kMsg').textContent) && g.coins.get() === 1 && g.inv.count('bait_shrimp') === s0; });
  await W(450); await p.screenshot({ path: kOut('shop2-poor.jpg'), type: 'jpeg', quality: 88 });
  await p.evaluate(() => { const g = window.__g; g.coins.n = 23; g.coins.save(); K.s().tab('sell'); }); await W(400);
  /* sell: 3 fish cards a page (5 kinds = 2 pages, book order), the render, the xN badge, the name, Sell-one with the price per fish; one Sell-all for every page */
  C.sellTab = await p.evaluate(async () => { const { TUNING } = await import(new URL('engine/data/tuning.js', location.href).href); const P = document.getElementById('kradokP'), it = [...P.querySelectorAll('.kItem.kFish')], sq = P.querySelector('.kItem[data-id="squid"]');
    return it.length === 3 && it.map(e => e.dataset.id).join() === 'mackerel,squid,tilapia' && !!sq && sq.querySelector('.kQty').textContent === '×2' && sq.querySelector('.kOne').textContent.includes(String(TUNING.fishing.sellSquid)) && sq.querySelector('.kOne').textContent.includes('/ ตัว')
      && sq.querySelectorAll('button').length === 1 && !!sq.querySelector('img.kPic') && sq.querySelector('img.kPic').naturalWidth > 0 && P.querySelector('.kPage').textContent === '1 / 2' && P.querySelector('.kPrev').disabled && !P.querySelector('.kNext').disabled
      && P.querySelector('.kSellAll .kTotal').textContent === String(2 * 10 + 4 * 1 + 2 + 10 + 2 * 6) && P.querySelector('.kSellAll').getBoundingClientRect().height >= 48 && !/กระดก|Kradok|Sell/.test(P.textContent); });
  /* fix6 (owner 2026-12-10): the Sell tab is ขายของ (fish and odd finds), Sell in English mode */
  C.sellTabLabel = await p.evaluate(async () => { const { i18n } = await import(new URL('engine/core/i18n.js', location.href).href), lab = () => document.querySelector('#kradokP .kTabs button[data-tab="sell"] span').textContent, was = i18n.lang;
    i18n.set('th'); const th = lab(); i18n.set('en'); const en = lab(); i18n.set(was); return th === 'ขายของ' && en === 'Sell' && !/ขายปลา/.test(document.getElementById('kradokP').textContent); });
  await p.screenshot({ path: kOut('fix6-sell-tab.jpg'), type: 'jpeg', quality: 90 });
  const ns = await kNoClip(); C.panelNoClip = C.panelNoClip && ns.ok; if (!ns.ok) console.log('sell 844', ns); await p.screenshot({ path: kOut('shop2-sell.jpg'), type: 'jpeg', quality: 88 }); await p.screenshot({ path: kOut('premium-shop-sell.jpg'), type: 'jpeg', quality: 90 });
  /* the clay icon is cut to its visible box, so a long animal fills most of the stage width (not a small strip in a square file) */
  C.premiumLongFish = await p.evaluate(() => { const P = document.getElementById('kradokP'), sq = P.querySelector('.kItem[data-id="squid"] .kPic'), st = sq.closest('.kStage').getBoundingClientRect(), r = sq.getBoundingClientRect();
    const k = Math.min(r.width / sq.naturalWidth, r.height / sq.naturalHeight), shown = sq.naturalWidth * k; return /fish_squid\.png$/.test(sq.src) && shown >= st.width * .6 && P.querySelector('.kItem[data-id="squid"] .kQty').getBoundingClientRect().height >= 30; });
  /* page 2 by the arrow, back by a swipe */
  await p.evaluate(() => document.querySelector('#kradokP .kNext').click()); await W(400);
  C.sellPage2 = await p.evaluate(() => { const P = document.getElementById('kradokP'); return [...P.querySelectorAll('.kItem.kFish')].map(e => e.dataset.id).join() === 'eel,mudcrab' && P.querySelector('.kPage').textContent === '2 / 2' && P.querySelector('.kNext').disabled; });
  const n2p = await kNoClip(); C.panelNoClip = C.panelNoClip && n2p.ok; if (!n2p.ok) console.log('sell p2', n2p); await p.screenshot({ path: kOut('shop2-sell-page2.jpg'), type: 'jpeg', quality: 88 }); await p.screenshot({ path: kOut('premium-shop-sell-p2.jpg'), type: 'jpeg', quality: 90 });
  C.sellSwipe = await p.evaluate(() => { const L = document.querySelector('#kradokP .kList'), g = window.__g, n = g.inv.count('fish_eel'); L.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 200 })); L.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: 330 }));
    return K.s().page === 0 && g.inv.count('fish_eel') === n; });
  /* tapping a card's own button sells one, tapping the card sells one, Sell all empties every page; then the cat's empty line, no grid */
  C.sellButtons = await p.evaluate(() => { const g = window.__g, I = g.inv, P = document.getElementById('kradokP'), c0 = g.coins.get(); K.s().swiped = false; P.querySelector('.kItem[data-id="mackerel"] .kOne').click(); const one = I.count('fish_mackerel') === 3 && g.coins.get() === c0 + 1 && !!P.querySelector('.kMsg img.kMsgIc[src*="fishing/items/fish_mackerel.png"]');   /* the sell toast shows the icon */
    P.querySelector('.kItem[data-id="mackerel"]').click(); const card = I.count('fish_mackerel') === 2 && g.coins.get() === c0 + 2;
    P.querySelector('.kSellAll').click(); const all = ['mackerel', 'squid', 'tilapia', 'eel', 'mudcrab'].every(f => I.count('fish_' + f) === 0) && g.coins.get() === c0 + 48 && P.querySelector('.kPurse').textContent.includes(String(c0 + 48));
    return one && card && all && !P.querySelector('.kItem') && !P.querySelector('.kSellAll') && !!P.querySelector('.kEmpty img.kPic') && /ยังไม่มีปลา/.test(P.querySelector('.kEmpty').textContent); });
  const ne0 = await kNoClip(); C.panelNoClip = C.panelNoClip && ne0.ok; if (!ne0.ok) console.log('empty', ne0); await W(300); await p.screenshot({ path: kOut('shop2-empty.jpg'), type: 'jpeg', quality: 88 }); await p.screenshot({ path: kOut('premium-shop-empty.jpg'), type: 'jpeg', quality: 90 });
  await p.evaluate(() => { const I = window.__g.inv; for (const [f, n] of [['squid', 2], ['tilapia', 1], ['mudcrab', 1], ['eel', 2]]) I.add('fish_' + f, n, true); });
  await p.evaluate(() => { window.__g.inv.add('fish_mackerel', 4, true); K.s().tab('bait'); });
  await p.setViewport({ width: 1180, height: 560, deviceScaleFactor: 1.5 }); await W(600);
  const n1 = await kNoClip(); await p.evaluate(() => K.s().tab('sell')); await W(300); const n2 = await kNoClip(); C.panelNoClip = C.panelNoClip && n1.ok && n2.ok; if (!n1.ok || !n2.ok) console.log('1180', n1, n2);
  await p.evaluate(() => K.s().tab('bait')); await W(300); await p.screenshot({ path: kOut('shop2-1180.jpg'), type: 'jpeg', quality: 88 });
  await lang('en'); await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 2 }); await W(400); const ne = await kNoClip(); await p.evaluate(() => K.s().tab('sell')); await W(300); const ne2 = await kNoClip();
  C.panelNoClipEn = ne.ok && ne2.ok && await p.evaluate(() => { const t = document.getElementById('kradokP').textContent; return t.includes("Fishy Cat's Shop") && !/กระดก|Kradok/.test(t); }); if (!ne.ok || !ne2.ok) console.log('en', ne, ne2); await lang('th');
  await p.evaluate(() => { K.s().close(); T.reset(); }); await p.setViewport({ width: 1180, height: 560, deviceScaleFactor: 1.5 });
  /* him and his stall at a waterside stop, in the game view */
  await p.evaluate(() => { const g = window.__g, k = K.k(), i = k.stops[Math.min(2, k.stops.length - 1)], s = g.room.fishSpots[i]; k.place(i); k.hold = 99; const W = g.world, B = g.player.body, [x, z] = s.stand; B.x = W.wx(x); B.z = W.wx(z); B.y = W.top(x, z) + .01; g.player.model.visible = false;
    g.cam.pitch = .45; const F = T.F(); F.reveal.clear(); });
  { let best = 0, bestD = 9; for (let j = 0; j < 16; j++){ const yaw = j * Math.PI / 8, d = await p.evaluate(async yaw => { const g = window.__g; g.cam.yaw = yaw; await new Promise(r => setTimeout(r, 250)); const v = K.k().npc.prop.position.clone().project(g.camera), u = K.k().npc.p.clone().project(g.camera); return v.z > 1 || u.z > 1 ? 9 : Math.abs(v.x) + Math.abs(v.y + .15) + Math.abs(u.x) + Math.abs(u.y + .15); }, yaw); if (d < bestD){ bestD = d; best = yaw; } }
    await p.evaluate(yaw => { window.__g.cam.yaw = yaw; }, best); }
  await W(1500); await p.screenshot({ path: kOut('fishy-stall.jpg'), type: 'jpeg', quality: 88 });
  C.stallInView = await p.evaluate(() => { const g = window.__g, v = K.k().npc.prop.position.clone().project(g.camera), u = K.k().npc.p.clone().project(g.camera); g.player.model.visible = true; K.k().hold = 0; K.k().place(K.k().stopFor(g.day.d)); return v.z < 1 && Math.abs(v.x) < .8 && Math.abs(v.y) < .8 && u.z < 1 && Math.abs(u.x) < .9; });
  /* fix6 (owner 2026-12-10, final review 2 M1): a small protected ring round each stop (stop-ring.js): the stall, cat, post, child, the cast lane and a 1-cell lane.
     On a fresh island every ring cell is locked; a new block or a dig there is refused with the islanders' "can't build here" line; cells just outside stay free */
  C.ringAllLocked = await p.evaluate(() => { const g = window.__g, R = g.room, W = g.world, has = c => R.stopRing.has(c[0] + ',' + c[1]);
    return R.stopRing.size >= 30 && R.stopRing.size <= 60 && [...R.stopRing].every(k => { const [x, z] = k.split(',').map(Number); return W.lock(x, z); })
      && R.fishSpots.every(s => [s.stand, s.post, s.cast, s.plans[0].stall, s.plans[0].rest].every(has)) && R.fishSpots.every(s => s.plans.length >= 2); });
  C.ringTight = await p.evaluate(() => { const g = window.__g, R = g.room, W = g.world; return R.fishSpots.filter(s => s.i).every(s => { let n = 0, free = 0;
    for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++){ const x = s.stand[0] + dx, z = s.stand[1] + dz; if (R.stopRing.has(x + ',' + z)) n++; else if (!R.isWater(x, z) && !W.lock(x, z)) free++; }
    return n <= 12 && free > 0; }); });
  await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 2 });
  await p.evaluate(() => { const g = window.__g, W = g.world, B = g.player.body, k = K.k(); k.place(2); k.hold = 99; B.x = W.wx(65); B.z = W.wx(61); B.y = W.top(65, 61) + .01; B.vx = B.vz = B.vy = 0; g.player.model.visible = true; g.cam.pitch = .95; T.F().reveal.clear(); });
  { let best = 0, bestD = 9; for (let j = 0; j < 16; j++){ const yaw = j * Math.PI / 8, d = await p.evaluate(async yaw => { const g = window.__g, W = g.world; g.cam.yaw = yaw; await new Promise(r => setTimeout(r, 200));
      const v = K.k().npc.p.clone().project(g.camera), c = new (g.camera.position.constructor)(W.wx(66), W.top(66, 61), W.wx(61)).project(g.camera); return v.z > 1 || c.z > 1 ? 9 : Math.abs(v.x + c.x) / 2 + Math.abs((v.y + c.y) / 2 + .05); }, yaw); if (d < bestD){ bestD = d; best = yaw; } }
    await p.evaluate(yaw => { window.__g.cam.yaw = yaw; }, best); await W(900); }
  C.ringRefuse = await p.evaluate(() => { const g = window.__g, R = g.room, W = g.world, P = g.player, B = P.body, I = g.inv, x = 66, z = 61, top = W.top(x, z);
    B.x = W.wx(65); B.z = W.wx(61); B.y = W.top(65, 61) + .01; B.vx = B.vz = B.vy = 0;
    let k = I.slots.findIndex((s, i) => i < 8 && s && s.id === 'planks'); if (k < 0){ k = I.slots.findIndex((s, i) => i < 8 && !s); if (k < 0) k = 7; I.slots[k] = { id: 'planks', n: 8 }; } I.select(k);
    const said = [], say = g.hud.say; g.hud.say = function(t, ms){ said.push(t); return say.call(this, t, ms); };
    const t = () => ({ x, y: top - 1, z, n: [0, 1, 0], b: W.get(x, top - 1, z) }), b0 = W.get(x, top - 1, z);
    P.lockT = 0; P.target = t(); P.use(); const notPlaced = !W.get(x, top, z) && said[0] === g.t('home_locked');
    P.lockT = 0; P.digStrike({ target: t(), level: 0, face: P.face }); const notDug = W.get(x, top - 1, z) === b0 && said[1] === g.t('home_locked');
    g.hud.say = say; P.lockT = 0; P.lockedSay(); return R.stopRing.has(x + ',' + z) && notPlaced && notDug && /[฀-๿]/.test(said[0]); });
  await W(250); await p.screenshot({ path: kOut('fix6-ring-refuse.jpg'), type: 'jpeg', quality: 88 });
  await p.evaluate(() => { const g = window.__g; K.k().hold = 0; K.k().place(K.k().stopFor(g.day.d)); }); await p.setViewport({ width: 1180, height: 560, deviceScaleFactor: 1.5 });
  /* two shots: stand near a marker, hide the player, turn the camera until the marker is nearest the middle of the screen */
  const shot = async (i, dx, dz, file, pitch = .3) => {
    await p.evaluate((i, dx, dz, pitch) => { const g = window.__g, W = g.world, s = g.room.fishSpots[i], B = g.player.body, x = s.stand[0] + dx, z = s.stand[1] + dz; B.x = W.wx(x); B.z = W.wx(z); B.y = W.top(x, z) + .01; g.cam.pitch = pitch; g.player.model.visible = false; }, i, dx, dz, pitch);
    let best = 0, bestD = 9; for (let k = 0; k < 8; k++){ const yaw = k * Math.PI / 4, d = await p.evaluate(async (yaw, i) => { const g = window.__g; g.cam.yaw = yaw; g.player.face = yaw; await new Promise(r => setTimeout(r, 350)); const v = g.room.fishSpots[i].marker.position.clone().project(g.camera); return v.z > 1 ? 9 : Math.abs(v.x) + Math.abs(v.y + .1); }, yaw, i); if (d < bestD){ bestD = d; best = yaw; } }
    await p.evaluate(yaw => { window.__g.cam.yaw = yaw; }, best); await W(1200); await p.screenshot({ path: new URL('./out/' + file, import.meta.url).pathname, type: 'jpeg', quality: 85 });
  };
  await shot(0, 1, -3, 'fishing-marker-pier.jpg'); await shot(2, 0, 3, 'fishing-marker-pond.jpg', .75);
  /* the fish book survives a save and a reload; a save from before fishing (no fishing key) loads with an empty book */
  const book = await p.evaluate(() => { const g = window.__g; g.save(); return JSON.stringify(g.room.fishing.book()); });
  await p.goto(BASE + 'game.html?debug', { waitUntil: 'networkidle0', timeout: 90000 })   /* no ?fresh: since 2026-12-17 it really clears the save */; await ready();
  C.keptAfterReload = await p.evaluate(b => { const F = window.__g.room.fishing; return JSON.stringify(F.book()) === b && F.book().mackerel >= 1; }, book);
  await p.evaluate(() => { window.__g.save = () => {}; const s = JSON.parse(localStorage.getItem('fc-save2-home')); delete s.fishing;   /* no save on the way out, so the old-style save is what loads */ localStorage.setItem('fc-save2-home', JSON.stringify(s)); });
  await p.goto(BASE + 'game.html?debug', { waitUntil: 'networkidle0', timeout: 90000 }); await ready();
  C.oldSaveLoads = await p.evaluate(() => { const g = window.__g, F = g.room.fishing; return !!F && Object.keys(F.book()).length === 0 && F.save().freeRod === false && F.state === 'idle'; });
  /* final review 2, I1: a save from before the jetty and platforms keeps a player's builds and holes on deck cells (never deleted, still diggable); the rest of each deck is laid and locked */
  const deckCells = () => { const out = [], L = [[68, 73, 101, 103], [39, 40, 57, 58], [65, 66, 59, 60], [31, 32, 81, 82], [87, 88, 77, 78]]; L.forEach(([x0, x1, z0, z1], k) => { for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) out.push([x, z, k]); }); return out; };
  C.allDecksLocked = await p.evaluate(cells => cells.every(([x, z]) => window.__g.world.lock(x, z)), deckCells());
  const old = await p.evaluate(async () => { const g = window.__g, W = g.world, { BLOCK } = await import(new URL('engine/world/voxel.js', location.href).href), R = g.room, lk = W.lock; W.lock = null;
    const land = i => { const P = R.platforms[i] && R.fishSpots.find(s => s.i === i), d = P.deck, out = []; for (let x = d[0]; x <= d[1]; x++) for (let z = d[2]; z <= d[3]; z++) if (!R.isWater(x, z)) out.push([x, z]); return out; };
    const wet = i => { const d = R.fishSpots.find(s => s.i === i).deck; for (let x = d[0]; x <= d[1]; x++) for (let z = d[2]; z <= d[3]; z++) if (R.isWater(x, z)) return [x, z]; };
    W.set(69, 1, 102, BLOCK.stone); W.set(69, 2, 102, BLOCK.stone);   /* a hut wall built on the sand/sea before the jetty */
    W.set(70, 0, 101, BLOCK.planks);                                  /* a sea floor build where the deck block now goes */
    W.set(68, 0, 103, 0);                                             /* an untouched cell from before the jetty: no deck block yet */
    const [hx, hz] = land(2)[0], ht = W.top(hx, hz); W.set(hx, ht - 1, hz, 0);   /* a hole dug in the pond bank */
    const [bx, bz] = land(3)[0], bt = W.top(bx, bz); W.set(bx, bt, bz, BLOCK.planks);   /* a block on the river-mouth bank */
    const [sx, sz] = wet(4), sy = R.fishSpots.find(s => s.i === 4).top - 1; W.set(sx, sy, sz, BLOCK.stone);   /* a sea build where the outer-beach deck block goes */
    const s2 = R.fishSpots.find(s => s.i === 2), [qx, qz] = s2.plans[0].stall, qt = W.top(qx, qz); W.set(qx, qt, qz, BLOCK.stone);   /* fix6: a block from before the ring on the pond stop's stall cell */
    const s4 = R.fishSpots.find(s => s.i === 4), ln = [s4.stand[0] + s4.out[0], s4.stand[1] + s4.out[1]], lt = W.top(ln[0], ln[1]); W.set(ln[0], lt, ln[1], BLOCK.planks);   /* and one in the outer-beach cast lane */
    W.lock = lk; g.save(); return { B: { stone: BLOCK.stone, planks: BLOCK.planks, deck: BLOCK.boat_deck }, hole: [hx, ht - 1, hz], bank: [bx, bt, bz], sea: [sx, sy, sz],
      ring: { stall: [qx, qt, qz], lane: [ln[0], lt, ln[1]], plans: s2.plans.map(P => [P.stall, P.rest]) } }; });
  await p.goto(BASE + 'game.html?debug', { waitUntil: 'networkidle0', timeout: 90000 }); await ready();
  C.oldSaveBuildsKept = await p.evaluate(o => { const W = window.__g.world, B = o.B;
    return W.get(69, 1, 102) === B.stone && W.get(69, 2, 102) === B.stone && W.get(70, 0, 101) === B.planks && !W.get(...o.hole) && W.get(...o.bank) === B.planks && W.get(...o.sea) === B.stone; }, old);
  C.oldSaveBuildsFree = await p.evaluate(o => { const W = window.__g.world; return [[69, 102], [70, 101], [o.hole[0], o.hole[2]], [o.bank[0], o.bank[2]], [o.sea[0], o.sea[2]]].every(([x, z]) => !W.lock(x, z)); }, old);
  C.oldSaveRestLocked = await p.evaluate((o, cells) => { const W = window.__g.world, skip = [[69, 102], [70, 101], [o.hole[0], o.hole[2]], [o.bank[0], o.bank[2]], [o.sea[0], o.sea[2]]].map(c => c.join());
    return W.get(68, 0, 103) === o.B.deck && cells.filter(([x, z]) => !skip.includes(x + ',' + z)).every(([x, z]) => W.lock(x, z)); }, old, deckCells());
  /* fix6: the blocks from before the ring are kept and free to dig (no "can't build" line, the dig starts); the stall takes the pond stop's first fallback (the same on every machine);
     every other ring cell stays locked */
  await p.waitForFunction(() => window.__g.room.kradok, { timeout: 30000 });
  C.ringOldKept = await p.evaluate(o => { const W = window.__g.world, r = o.ring; return W.get(...r.stall) === o.B.stone && W.get(...r.lane) === o.B.planks && !W.lock(r.stall[0], r.stall[2]) && !W.lock(r.lane[0], r.lane[2]); }, old);
  C.ringOldDiggable = await p.evaluate(o => { const g = window.__g, W = g.world, P = g.player, B = P.body, [x, y, z] = o.ring.stall, said = [], say = g.hud.say;
    B.x = W.wx(x); B.z = W.wx(z + 1); B.y = y + .01; B.vx = B.vz = B.vy = 0; g.inv.select(Math.max(0, g.inv.slots.findIndex((s, i) => i < 8 && s && s.id === 'pickaxe')));   /* on the bank beside it (a tree's leaves can hang high over that cell) */
    g.hud.say = function(t, ms){ said.push(t); return say.call(this, t, ms); }; P.lockT = 0; P.digStrike({ target: { x, y, z, n: [0, 0, 1], b: W.get(x, y, z) }, level: 0, face: P.face }); g.hud.say = say;
    const ok = !said.includes(g.t('home_locked')) && (P.mineT > 0 || W.get(x, y, z) === 0); P.stopDig && P.stopDig(); return ok; }, old);
  C.ringFallback = await p.evaluate(o => { const g = window.__g, R = g.room, k = R.kradok, P = k.plan(2), want = o.ring.plans[1], E = R.stopEnv; k.place(2); const st = [Math.round(k.npc.prop.position.x + g.world.H0), Math.round(k.npc.prop.position.z + g.world.H0)];
    const ok = P.stall.join() === want[0].join() && P.rest.join() === want[1].join() && st.join() === want[0].join() && [P.stall, P.rest].every(c => E.dry(...c) && !E.keep(...c) && !E.path(...c));
    k.place(k.stopFor(g.day.d)); return ok; }, old);
  C.ringRestLocked = await p.evaluate(o => { const R = window.__g.room, W = window.__g.world, skip = [o.ring.stall, o.ring.lane].map(c => c[0] + ',' + c[2]);
    return [...R.stopRing].filter(k => !skip.includes(k)).every(k => { const [x, z] = k.split(',').map(Number); return W.lock(x, z) || [[69, 102], [70, 101], [o.hole[0], o.hole[2]], [o.bank[0], o.bank[2]], [o.sea[0], o.sea[2]]].some(c => c.join() === k); }); }, old);
} finally {
  console.log(JSON.stringify(C, null, 1)); console.log('errors', errs.slice(0, 5)); await b.close();
}
const failed = Object.entries(C).filter(([, v]) => !v).map(([k]) => k);
console.log(failed.length || errs.length ? 'FAILED: ' + failed.join(', ') : 'passed ' + Object.keys(C).length);
assert.equal(failed.length, 0); assert.equal(errs.length, 0);
