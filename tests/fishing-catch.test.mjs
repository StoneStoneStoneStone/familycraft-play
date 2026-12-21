// Fishing, the last three features (final3-brief 2026-12-10): fish shadows, odd finds (junk catches), the catch reveal screen.
// Server for this worktree: BASE (default http://192.168.1.179:8790/, already running). Run: node tests/fishing-catch.test.mjs
// Screenshots at 844x390 go to tests/out/.
import assert from 'node:assert/strict';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const BASE = process.env.BASE || 'http://192.168.1.179:8790/';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal'] });
const W = ms => new Promise(r => setTimeout(r, ms)), C = {}, errs = [], OUT = f => new URL('./out/' + f, import.meta.url).pathname;
const p = await b.newPage(); await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 2 });
p.on('pageerror', e => errs.push(String(e))); p.on('response', r => { if (r.status() >= 400 && !/favicon|audio\/bgm/.test(r.url())) errs.push(r.status() + ' ' + r.url()); });
const ready = async () => { await p.waitForFunction(() => window.__g && window.__g.player && window.__g.player.model && window.__g.room && window.__g.room.fishSpots && window.__g.room.fishing, { timeout: 60000 }); await W(2500); };
const shot = (f, q = 88) => p.screenshot({ path: OUT(f), type: 'jpeg', quality: q });
try {
  await p.goto(BASE + 'game.html?debug&fresh', { waitUntil: 'networkidle0', timeout: 90000 }); await ready();
  await p.evaluate(() => { const g = window.__g, W = g.world, I = g.inv;
    window.T = {
      F: () => g.room.fishing,
      place(i){ const s = g.room.fishSpots[i], B = g.player.body, [x, z] = s.stand; B.x = W.wx(x); B.z = W.wx(z); B.y = W.top(x, z) + .01; B.vx = B.vz = B.vy = 0; },
      rod(d = 30, id = 'rod_wood'){ let k = I.slots.findIndex((s, i) => i < 8 && s && s.id === id); if (k < 0){ k = I.slots.findIndex((s, i) => i < 8 && !s); if (k < 0) k = 7; I.slots[k] = { id, n: 1, d }; } I.slots[k].d = d; I.select(k); return k; },
      reset(rnd = .99, junk = null){ const F = g.room.fishing; F.reelIn(); F.manual = true; F.debugRnd = () => rnd; F.debugJunk = junk; F.reveal && F.reveal.clear();
        for (const s of I.slots.map((s, i) => s && /^(fish_|bait_|junk_)/.test(s.id) ? i : -1).filter(i => i >= 0)) I.slots[s] = null; document.querySelectorAll('#set, #craftP, #bagP').forEach(e => e.classList.remove('on')); g.talking = false; },
      toBite(){ const F = g.room.fishing; F.skip(F.state === 'cast' ? .4 : 0); F.skip(F.wait - F.t + .05); return F.state; },
      land(){ const F = g.room.fishing; F.skip(.4); return F.state; },
      /* the camera turned so world point v sits near the middle of the screen, looking down at pitch */
      async aim(v, pitch = 1.0){ g.cam.pitch = pitch; let best = 0, bd = 9; for (let k = 0; k < 16; k++){ g.cam.yaw = k * Math.PI / 8; await new Promise(r => setTimeout(r, 120)); const q = v.clone().project(g.camera), c = g.camera.position; let hit = 0;   /* blocks (tree leaves) between the camera and the point count against that view */
        for (let k2 = 1; k2 < 60; k2++){ const t2 = k2 / 60, x = c.x + (v.x - c.x) * t2, y = c.y + (v.y - c.y) * t2, z = c.z + (v.z - c.z) * t2; if (y > .9 && W.get(Math.round(x + W.H0), Math.floor(y), Math.round(z + W.H0))) hit++; }
        const d = q.z > 1 ? 9 : Math.abs(q.x) + Math.abs(q.y) + hit * .2; if (d < bd){ bd = d; best = g.cam.yaw; } } g.cam.yaw = best; },
    }; });

  /* ---- Part 1: fish shadows ---- */
  C.shadowIdle = await p.evaluate(() => { const g = window.__g, S = T.F().shadows, by = {}; for (const s of S.idle) by[s.spot] = (by[s.spot] || 0) + 1;
    const fit = S.idle.every(s => [-1, 1].every(k => S.fits(s.x + Math.cos(s.h) * s.L * k, s.z + Math.sin(s.h) * s.L * k, s.h, s.len, s.y - .015)));
    return g.room.fishSpots.every(sp => by[sp.i] >= 1 && by[sp.i] <= 3) && fit && S.idle.length <= 15 && S.idle.every(s => s.m.material.map === S.idle[0].m.material.map); });
  C.idleNoRandom = await p.evaluate(() => { const F = T.F(), r = Math.random; let n = 0; Math.random = () => { n++; return r(); }; F.shadows.update(.016, 1); Math.random = r; return n === 0; });
  await p.evaluate(() => { const g = window.__g; g.day.set(11); T.place(0); g.player.model.visible = true; }); await p.evaluate(() => T.aim(window.__g.room.fishing.shadows.idle.find(s => s.spot === 0).m.position, 1.0));
  await W(1500); await shot('shadow-idle.jpg');
  /* the approach: stop 3 (pond) at noon with a rnd of 0 reserves the snakehead (L); stop 1 with .99 the mackerel (S) */
  const approach = async (i, rnd, file, expect, hour = 12) => {
    await p.evaluate((i, rnd, hour) => { const g = window.__g, F = T.F(); g.day.set(hour); T.reset(rnd); T.rod(); T.place(i); F.tapCast(); T.land(); }, i, rnd, hour);
    await p.evaluate(pt => T.aim(T.F().to, pt), 1.15); await W(1400);
    const r = await p.evaluate(exp => { const F = T.F(), S = F.shadows, a = S.active, TU = window.__g.room.fishing.constructor && null;
      if (!a) return { ok: false, why: 'no active' }; const nose = { x: a.x + Math.cos(a.h) * a.len * .45, z: a.z + Math.sin(a.h) * a.len * .45 };
      return { ok: F.fish.id === exp.id && S.size === F.fish.size && ['S', 'M', 'L'].includes(F.fish.size) &&   /* each catch now rolls its own size (owner pick A, 2026-12-16): the shadow shows that size */ a.state === 'hold' && Math.hypot(nose.x - F.to.x, nose.z - F.to.z) < .12 && a.m.material.opacity > .3, id: F.fish.id, size: S.size, st: a.state }; }, expect);
    await shot(file); return r;
  };
  const L0 = await approach(2, 0, 'shadow-approach-L-pond.jpg', { id: 'snakehead', size: 'L' }); C.approachL = L0.ok; if (!L0.ok) console.log('approach L pond', L0);
  await p.evaluate(() => T.reset());
  /* the squid at night (stop 1, glow-free rnd 0): the same big fish shape, no teal rim, no eyes */
  const L = await approach(0, 0, 'shadow-approach-L.jpg', { id: 'squid', size: 'L' }, 21); C.approachLNight = L.ok; if (!L.ok) console.log('approach L', L);
  C.noRim = await p.evaluate(() => { const a = T.F().shadows.active, c = a.m.material.color, n = new c.constructor('#173B4C'); return a.m.children.length === 0 && c.r <= n.r + 1e-6 && c.g <= n.g + 1e-6 && c.b <= n.b + 1e-6 && c.b < .2; });   /* one plain quad, the night ink dimmed with the night: no teal rim, no glow */
  await p.evaluate(() => { T.reset(); window.__g.day.set(12); }); await p.evaluate(() => { const F = T.F(); T.rod(); T.place(2); F.tapCast(); T.land(); });
  /* a nibble nudges it, the bite dims it, a miss sends it off and away */
  C.missFlees = await p.evaluate(async () => { const F = T.F(), S = F.shadows, st = F.state; T.toBite(); await new Promise(r => setTimeout(r, 200)); const dim = S.active.m.material.opacity < .3;
    F.skip(F.window + .1); const flee = S.active && S.active.state === 'flee'; await new Promise(r => setTimeout(r, 700)); const r = dim && flee && !S.active; return r || [st, dim, flee, S.active && S.active.state, F.state].join(); });
  const S2 = await approach(0, .99, 'shadow-approach-S.jpg', { id: 'mackerel', size: 'S' }); C.approachS = S2.ok; if (!S2.ok) console.log('approach S', S2);
  C.catchFades = await p.evaluate(async () => { const F = T.F(), S = F.shadows; T.toBite(); F.tapCast(); const fade = S.active && S.active.state === 'fade'; for (let i = 0; i < 20 && S.active; i++) await new Promise(r => setTimeout(r, 100));   /* up to 2 s: a busy machine runs fewer frames */ window.__cf = [fade, !!S.active, F.state, S.active && S.active.state]; return fade && !S.active; });
  if (!C.catchFades) console.log('catchFades', JSON.stringify(await p.evaluate(() => window.__cf)));
  C.scaredFlees = await p.evaluate(async () => { const F = T.F(), S = F.shadows; T.reset(.99); T.rod(); T.place(0); F.tapCast(); T.land(); const had = !!S.active; F.tapCast(); return had && F.state === 'idle' && S.active.state === 'flee'; });
  await p.evaluate(() => { T.reset(); T.F().shadows.drop(); });

  /* ---- Part 2: odd finds (design/fishing/junk/junk.md, Option 1) ---- */
  await p.evaluate(() => { T.one = (spot, rnd, junk) => { const F = T.F(); F.reveal && F.reveal.clear(); F.debugRnd = () => rnd; F.debugJunk = junk; T.rod(30); T.place(spot); F.tapCast(); T.land(); const f = F.fish; T.toBite(); const w = F.window; F.tapCast(); F.reveal && F.reveal.clear(); return { id: f.id, junk: !!f.junk, size: F.shadows.size, w }; }; });
  /* in the game: the first 3 real bites are animals; without bait never two odd finds in a row (fix6, owner 2026-12-10: no bait = 25%, junkMinFishBitesBetweenNone 1),
     with bait never closer than 5 animal bites (debugJunk 0 = junk whenever allowed) */
  const seqW = await p.evaluate(() => { const F = T.F(), I = window.__g.inv; T.reset(.99); I.add('bait_worm', 20, true); localStorage.setItem('fc-bait', JSON.stringify('worm'));   /* the child picks the bait now (bait row, 2026-12-20): pick the worm */ F.stats = { bites: 0, since: null }; F.oddData = {}; const keep = JSON.stringify(F.bookData), out = [];
    for (let k = 0; k < 10; k++) out.push(T.one(1, .99, 0)); F.bookData = JSON.parse(keep); localStorage.setItem('fc-bait', JSON.stringify('none')); T.reset(.99); return out.map(o => o.junk ? 'J' : 'A').join(''); });
  C.junkGapWithBait = seqW === 'AAAJAAAAAJ'; if (!C.junkGapWithBait) console.log('junk seq with bait', seqW);
  const seq = await p.evaluate(() => { const F = T.F(), I = window.__g.inv; T.reset(.99); F.stats = { bites: 0, since: null }; F.oddData = {}; const keep = JSON.stringify(F.bookData), out = [];
    for (let k = 0; k < 10; k++) out.push(T.one(1, .99, 0)); const r = { kinds: out.map(o => o.junk ? 'J' : 'A').join(''), out, stats: F.stats, odd: F.oddBook(), bookJunk: Object.keys(F.bookData).some(id => out.some(o => o.junk && o.id === id)),
      bag: out.filter(o => o.junk).every(o => I.count('junk_' + o.id) >= 1), save: F.save() }; F.bookData = JSON.parse(keep); return r; });
  C.junkFirst3AndGap = seq.kinds === 'AAAJAJAJAJ'; if (!C.junkFirst3AndGap) console.log('junk seq', seq.kinds);
  const creek = ['boot', 'underpants', 'sock', 'mug', 'comb'], sizes = { boot: 'L', underpants: 'M', sock: 'S', mug: 'M', comb: 'S' };
  C.junkCreekAndShadow = seq.out.filter(o => o.junk).every(o => creek.includes(o.id) && o.size === sizes[o.id]);
  C.junkWindowEasy = seq.out.filter(o => o.junk).every(o => Math.abs(o.w - 5.8) < 1e-6);   /* the reel bar's time limit (owner pick A, 2026-12-16); an odd find gets the easiest gate */
  C.junkBookApart = !seq.bookJunk && Object.values(seq.odd).reduce((a, b) => a + b, 0) === 4 && seq.bag && seq.save.odd && seq.save.bites === 10 && seq.save.since === 0;
  /* old saves (no odd / bites) load unchanged: empty odd finds, counters from zero */
  C.junkOldSave = await p.evaluate(async () => { const { Fishing } = await import(new URL('engine/rooms/fishing.js', location.href).href), o = Fishing.readSave({ book: { mackerel: 2 }, freeRod: true }), n = Fishing.readSave({ book: {}, odd: { boot: 1 }, bites: 7, since: 2 });
    return JSON.stringify(o) === JSON.stringify({ bookData: { mackerel: 2 }, freeRod: true, oddData: {}, stats: { bites: 0, since: null } }) && n.oddData.boot === 1 && n.stats.bites === 7 && n.stats.since === 2 && JSON.stringify(Fishing.readSave(null).stats) === '{"bites":0,"since":null}'; });
  /* telemetry: the bite and the catch say junk, eligibility and the shadow size */
  C.junkTelemetry = await p.evaluate(() => { const g = window.__g, F = T.F(), keep = g.track, ev = []; g.track = (k, o) => { if (k === 'fish') ev.push(o); };
    F.stats = { bites: 5, since: null }; const r = T.one(1, .99, 0); g.track = keep; const b = ev.find(e => e.ev === 'bite'), c = ev.find(e => e.ev === 'catch');
    return r.junk && !!b && b.junk === true && b.eligible === true && b.size === r.size && b.water === 'creek' && !!c && c.junk === true && c.first !== undefined; });
  /* the Fishy Cat buys odd finds for 1 coin each, in the same sell list as the fish ('/ ชิ้น') */
  await p.waitForFunction(() => window.__g.room.kradokShop, { timeout: 30000 });
  await p.evaluate(() => { const g = window.__g, I = g.inv, S = g.room.kradokShop; T.reset(); g.coins.n = 7; g.coins.save();
    I.add('junk_boot', 2, true); I.add('fish_squid', 1, true); I.add('junk_rubber_duck', 1, true); S.open('sell');
    const P = document.getElementById('kradokP'), cards = [...P.querySelectorAll('.kItem.kFish')], boot = P.querySelector('.kItem[data-id="boot"]');
    const look = cards.map(e => e.dataset.id).join() === 'squid,boot,rubber_duck' && boot.classList.contains('kJunk') && boot.querySelector('.kQty').textContent === '×2' && boot.querySelector('.kOne').textContent.includes('1') && boot.querySelector('.kOne').textContent.includes('/ ชิ้น');
    window.__look = look; });
  await W(900); await shot('shop-sell-junk.jpg');
  C.junkSells1 = await p.evaluate(() => { const g = window.__g, I = g.inv, S = g.room.kradokShop, c0 = g.coins.get(), n = S.sell('junk_boot', 1), paid = g.coins.get() - c0; return window.__look && n === 1 && paid === 1 && I.count('junk_boot') === 1; });
  C.junkSellAll = await p.evaluate(async () => { const { TUNING } = await import(new URL('engine/data/tuning.js', location.href).href); const g = window.__g, I = g.inv, S = g.room.kradokShop, c0 = g.coins.get(), t = S.sellAll();
    S.close(); return t === 1 + 1 + TUNING.fishing.sellSquid && g.coins.get() - c0 === t && I.count('junk_boot') === 0 && I.count('junk_rubber_duck') === 0; });
  /* the fish book's Odd finds page: 10 blank-first tiles (a ? and its waters), landed finds show the render, both names, the joke and the fact */
  await p.evaluate(() => { const F = T.F(); T.reset(); F.oddData = {}; F.bookUI.open('odd'); }); await W(300);
  C.oddBlankFirst = await p.evaluate(() => { const P = document.getElementById('fishBookP'), t = [...P.querySelectorAll('.fbGrid.odd .fbT')];
    return t.length === 10 && t.every(e => e.classList.contains('blank') && e.querySelector('.fbQ')) && /0\/10/.test(P.querySelector('.fbTabs [data-page="odd"]').textContent) && P.querySelector('.fbTabs [data-page="odd"]').classList.contains('on'); });
  await p.evaluate(() => { const F = T.F(); F.oddData = { boot: 2, rubber_duck: 1, mug: 1, bowl: 3 }; F.bookUI.oddSel = 'boot'; F.bookUI.draw(); }); await W(900);
  C.oddPage = await p.evaluate(() => { const P = document.getElementById('fishBookP'), caught = [...P.querySelectorAll('.fbT.caught')], d = P.querySelector('.fbDetail').textContent;
    return caught.length === 4 && caught.every(e => e.querySelector('img').naturalWidth > 0) && /รองเท้าบูต/.test(d) && /Boot/.test(d) && /อีกข้างไปไหนนะ/.test(d) && /บูตยางช่วยให้เท้าแห้ง/.test(d)
      && /4\/10/.test(P.querySelector('.fbTabs [data-page="odd"]').textContent) && /\/20/.test(P.querySelector('.fbTabs [data-page="fish"]').textContent); });
  C.oddNoClip = await p.evaluate(() => { const P = document.getElementById('fishBookP'), bad = [];
    for (const e of P.querySelectorAll('.card *')){ if (e instanceof SVGElement || !e.clientWidth || e.tagName === 'IMG') continue; if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) bad.push(e.className + ':' + e.textContent.slice(0, 12) + ' ' + e.scrollWidth + '/' + e.clientWidth + ' ' + e.scrollHeight + '/' + e.clientHeight); }
    window.__oddBad = bad; return bad.length === 0; });
  if (!C.oddNoClip) console.log('odd clip', await p.evaluate(() => window.__oddBad));
  await shot('book-oddfinds.jpg'); await shot('premium-book-oddfinds.jpg', 90);
  /* premium A: found odd finds show the painted clay icon on the cream item card; one Leaf ring marks the selected one (no Berry borders on every find) */
  C.premiumOddBook = await p.evaluate(() => { const P = document.getElementById('fishBookP'), caught = [...P.querySelectorAll('.fbT.caught')], cs = e => getComputedStyle(e);
    return caught.every(e => /img\/fishing\/items\/junk_/.test(e.querySelector('img').src) && /fishing_item_card_9s\.png/.test(cs(e).borderImageSource)) && caught.filter(e => cs(e).outlineStyle !== 'none').length === 1
      && /fishing_oak_frame_9s\.png/.test(cs(P.querySelector('.card')).borderImageSource) && /fishing_book_paper\.jpg/.test(cs(P.querySelector('.card')).backgroundImage); });
  C.fishPageBack = await p.evaluate(() => { const P = document.getElementById('fishBookP'); P.querySelector('.fbTabs [data-page="fish"]').click(); const ok = P.querySelectorAll('.fbT').length === 12 && !P.querySelector('.fbGrid.odd'); T.F().bookUI.close(); return ok; });

  /* ---- Part 3: the catch reveal, design A Spotlight (design/fishing/junk/reveal.md) ---- */
  await p.evaluate(() => { T.tap = () => { const go = T.F().reveal.go; go.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); go.dispatchEvent(new MouseEvent('click', { bubbles: true })); };
    T.land1 = (spot, rnd, hour, junk = null) => { const g = window.__g, F = T.F(); T.reset(rnd, junk); g.day.set(hour); T.rod(30); T.place(spot); F.tapCast(); T.land(); const f = F.fish; T.toBite(); F.tapCast(); return f; }; });
  /* a first squid at night: TH + EN names, the animal badge, NEW!, the fact in both languages on the paper, its sell value; the tap is locked for 1 s */
  const R1 = await p.evaluate(async () => { const F = T.F(), R = F.reveal, el = R.el; delete F.bookData.squid; const evs = []; window.__g.bus.on('fish_catch', e => evs.push(JSON.stringify(e))); const f = T.land1(0, 0, 21); window.__r1ev = evs; const on = el.classList.contains('on') && R.active;
    R.skip(.5); T.tap(); const locked05 = R.cur && R.cur.out < 0; const kd = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }); R.go.dispatchEvent(kd); const lockedKey = R.cur && R.cur.out < 0;
    const recast = F.tapCast() === true && F.state === 'idle';   /* no recasting while the reveal is open */
    R.go.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));   /* held from before the gate opened */
    R.skip(.6); const ready = !R.go.disabled && el.classList.contains('ready'); R.go.dispatchEvent(new MouseEvent('click', { bubbles: true })); const heldIgnored = R.cur && R.cur.out < 0;
    const $ = s => el.querySelector(s), vis = s => getComputedStyle($(s)).display !== 'none' && +getComputedStyle($(s)).opacity > .9;
    await new Promise(r => setTimeout(r, 700));
    return { id: f.id, on, locked05, lockedKey, recast, ready, heldIgnored, th: $('.crTh').textContent, en: $('.crEn').textContent, type: $('.crType').textContent, newShown: vis('.crNew'),
      factTh: $('.crFactTh').textContent, factEn: $('.crFactEn').textContent, coin: $('.crCoin b').textContent, sell: f.sell, jokeHidden: getComputedStyle($('.crJoke')).display === 'none', paper: vis('.crPaper'), font: getComputedStyle($('.crTh')).fontFamily }; });
  C.revealFish = R1.id === 'squid' && R1.on && R1.th === 'หมึกกล้วย' && R1.en === 'Squid' && /สัตว์น้ำ/.test(R1.type) && R1.newShown && /[\u0E00-\u0E7F]/.test(R1.factTh) && /^[\x20-\x7E]+$/.test(R1.factEn) && R1.coin === String(R1.sell) && R1.jokeHidden && R1.paper && /Mitr/.test(R1.font);
  if (!C.revealFish) console.log('R1', JSON.stringify(R1), await p.evaluate(() => window.__r1ev));
  C.revealTapLocked = R1.locked05 && R1.lockedKey && R1.ready && R1.heldIgnored; C.revealNoRecast = R1.recast;
  if (!C.revealFish || !C.revealTapLocked) console.log('reveal 1', R1);
  C.revealNoClip = await p.evaluate(() => { const el = T.F().reveal.el, bad = []; for (const e of el.querySelectorAll('.crBoard *')){ if (e instanceof SVGElement || !e.clientWidth || e.tagName === 'CANVAS' || e.closest('.crScene')) continue; const cs = getComputedStyle(e); if (cs.display === 'none') continue;
      if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) bad.push(e.className + ':' + e.textContent.slice(0, 12) + ' ' + e.scrollWidth + '/' + e.clientWidth + ' ' + e.scrollHeight + '/' + e.clientHeight); }
    const r = el.querySelector('.crBoard').getBoundingClientRect(), paper = el.querySelector('.crPaper').getBoundingClientRect(), go = el.querySelector('.crGo').getBoundingClientRect();
    window.__rbad = bad; return bad.length === 0 && r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1 && paper.bottom <= go.top && Math.abs(r.width - 844) < 2; });
  if (!C.revealNoClip) console.log('reveal clip', await p.evaluate(() => window.__rbad));
  /* fix7 (owner): the clay icon (the shop's PNG) stands on the pedestal instead of a 3D model; it is loaded, bobs (crBob), and no model canvas is left */
  C.revealIconShown = await p.evaluate(async () => { const el = T.F().reveal.el, i = el.querySelector('img.crIcon'); await (i.decode ? i.decode().catch(() => {}) : 0);
    return i.naturalWidth > 0 && /img\/fishing\/items\/fish_squid\.png/.test(i.src) && getComputedStyle(i).animationName === 'crBob' && !el.querySelector('canvas.crModel'); });
  await shot('reveal-fish-new.jpg'); await shot('fix8-reveal-fish.jpg', 90);
  /* premium (owner pick "A mixed with B"): B in the centre (the live model standing on the lit pedestal, rays turning behind with a screen blend, the glow on top),
     A around it (oak frame, teal wash, painted type plate, NEW! ribbon, oak-and-cream plaque) */
  C.revealPremium = await p.evaluate(() => { const el = T.F().reveal.el, $ = s => el.querySelector(s), cs = (s, k) => getComputedStyle($(s))[k];
    const ped = $('.crStage'), rays = $('.crRays'), glow = $('.crGlow'), imgs = [ped, rays, glow].every(i => i.tagName === 'IMG' && i.naturalWidth > 0);
    const ic = $('.crIcon'), cr = ic.getBoundingClientRect(), pr = ped.getBoundingClientRect(), br = $('.crBoard').getBoundingClientRect(), k = br.width / 844, bottom = cr.bottom;   /* fix7: the icon's foot on the pedestal's top, clear space above it */
    const stands = ic.naturalWidth > 0 && bottom >= pr.top - pr.height * .2 && bottom <= pr.top + pr.height * .4 && cr.top - br.top >= 30 * k && cr.height >= 120 * k;
    window.__stand = { bottom, top: cr.top - br.top, h: cr.height, pedTop: pr.top, pedH: pr.height };
    return imgs && /reveal_pedestal/.test(ped.src) && /reveal_rays/.test(rays.src) && /reveal_glow/.test(glow.src) && cs('.crRays', 'mixBlendMode') === 'screen' && cs('.crRays', 'animationName') === 'crSpin'
      && /fishing_oak_frame_9s\.png/.test(cs('.crBoard', 'borderImageSource')) && /fishing_reveal_animal\.jpg/.test(cs('.crBoard', 'backgroundImage')) && /fishing_badge_animal\.png/.test(cs('.crType', 'backgroundImage'))
      && /fishing_reveal_plaque_9s\.png/.test(cs('.crPlaque', 'borderImageSource')) && /fishing_coin\.png/.test($('.crCoin img').src) && stands; });
  if (!C.revealPremium) console.log('reveal premium', await p.evaluate(() => window.__stand));
  /* fix8 Panel A "Collector's Plaque" (owner pick): small NEW! ribbon over the plaque's top edge inside the board, carved name plaque (Thai big, English under),
     fact on the pinned paper sprite, round teal Listen beside a wide Sun Continue on one row, no teal focus ring */
  C.revealPanelA = await p.evaluate(() => { const el = T.F().reveal.el, $ = s => el.querySelector(s), R = s => $(s).getBoundingClientRect(), br = R('.crBoard'), k = br.width / 844;
    const nw = R('.crNew'), q = R('.crPlaque'), inf = R('.crInfo'), th = R('.crTh'), en = R('.crEn'), sp = R('.crSpeak'), go = R('.crGo');
    const ribbon = nw.top >= br.top + 4 * k && nw.top < q.top && nw.bottom > q.top && nw.width <= 130 * k && nw.height <= 40 * k && Math.abs((nw.left + nw.right) / 2 - (q.left + q.right) / 2) < 3 * k
      && Math.abs($('.crNew b').getBoundingClientRect().top - $('.crNew span').getBoundingClientRect().top) < 8 * k;
    const plaque = th.top >= inf.top && en.bottom <= inf.bottom && en.top >= th.bottom - 2 && parseFloat(getComputedStyle($('.crTh')).fontSize) >= 28 && Math.abs(inf.height - 83 * k) < 3 * k;
    const paper = /fishing_pinned_fact_paper\.png/.test(getComputedStyle($('.crPaper')).borderImageSource) && getComputedStyle($('.crFactTh')).textWrap.includes('balance');
    const foot = $('.crSpeak').hidden || (Math.abs(sp.top - go.top) < 2 && Math.abs(sp.width - 44 * k) < 2 * k && sp.right < go.left && go.width >= 200 * k && getComputedStyle($('.crSpeak')).borderRadius === '50%');
    $('.crGo').disabled = false; $('.crGo').focus(); const ring = getComputedStyle($('.crGo')), noTeal = ring.outlineStyle === 'none' || ring.outlineWidth === '0px'; $('.crGo').blur();
    window.__panelA = { ribbon, plaque, paper, foot, noTeal }; return ribbon && plaque && paper && foot && noTeal; });
  if (!C.revealPanelA) console.log('panel A', await p.evaluate(() => window.__panelA));
  /* continue with a fresh press: it closes; the same animal again has no NEW! */
  C.revealContinue = await p.evaluate(() => { const R = T.F().reveal; T.tap(); R.skip(.2); return !R.active && !R.el.classList.contains('on'); });
  C.revealNewOnce = await p.evaluate(() => { const R = T.F().reveal; T.land1(0, 0, 21); R.skip(1.1); const shown = getComputedStyle(R.el.querySelector('.crNew')).display !== 'none'; R.clear(); return !shown; });
  /* two catches in a row queue: the second opens after the first with its own fresh 1 s gate */
  C.revealQueue = await p.evaluate(async () => { const { FISH, JUNK } = await import(new URL('engine/rooms/fishing-rules.js', location.href).href), R = T.F().reveal; R.clear();
    R.push({ f: FISH[0], first: false }); R.push({ f: JUNK[1], first: true }); R.push({ f: FISH[0], first: false, key: 'dup' }); const dup = R.push({ f: FISH[0], first: false, key: 'dup' }) === false;
    R.skip(1.05); T.tap(); R.skip(.2); const second = R.cur && R.cur.f.id === 'underpants' && R.cur.t < .3 && R.go.disabled; R.skip(.5); T.tap(); const locked = R.cur && R.cur.f.id === 'underpants' && R.cur.out < 0;
    R.skip(.6); T.tap(); R.skip(.2); const third = R.cur && R.cur.f.id === 'mackerel'; R.clear(); return dup && second && locked && third && !R.active; });
  /* an odd find: the painted Odd find plate (Berry, shell stamp) on the warm riverbed wash, NEW!, the joke under the name, the fact, 1 coin */
  const R2 = await p.evaluate(async () => { const F = T.F(), R = F.reveal, el = R.el; F.stats = { bites: 5, since: null }; delete F.oddData.boot; const f = T.land1(1, .99, 12, 0); R.skip(1.1); await new Promise(r => setTimeout(r, 700));   /* the CSS fades run on real time */
    const $ = s => el.querySelector(s), joke = $('.crJoke').getBoundingClientRect(), paper = $('.crPaper').getBoundingClientRect();
    return { id: f.id, odd: el.classList.contains('odd'), type: $('.crType').textContent, trim: getComputedStyle($('.crType')).backgroundImage, newShown: getComputedStyle($('.crNew')).display !== 'none', jokeTh: $('.crJokeTh').textContent, jokeEn: $('.crJokeEn').textContent,
      jokeFirst: joke.bottom <= paper.top + 1 && joke.top >= el.querySelector('.crEn').getBoundingClientRect().bottom - 1 && joke.height > 20, bg: getComputedStyle($('.crBoard')).backgroundImage, coin: $('.crCoin b').textContent, th: $('.crTh').textContent, en: $('.crEn').textContent, factEn: $('.crFactEn').textContent, jokeFont: getComputedStyle($('.crJokeTh')).fontSize + '/' + getComputedStyle($('.crJokeEn')).fontSize }; });
  C.revealJunk = R2.id === 'boot' && R2.odd && /ของแปลก/.test(R2.type) && /fishing_badge_odd_find\.png/.test(R2.trim) && /fishing_reveal_odd_find\.jpg/.test(R2.bg) && R2.newShown && R2.jokeTh === 'อีกข้างไปไหนนะ?' && /other one/.test(R2.jokeEn) && R2.jokeFirst && R2.coin === '1' && R2.th === 'รองเท้าบูต' && R2.en === 'Boot' && /keep feet dry/.test(R2.factEn) && R2.jokeFont === '13px/12px';   /* fix8 Panel A: the speech tag at Mitr 13 / Fredoka 12 (reveal-panel.md); premium: the joke reads first, right under the name, the fact below it */
  if (!C.revealJunk) console.log('reveal junk', R2);
  C.revealJunkNoClip = await p.evaluate(() => { const el = T.F().reveal.el, bad = []; for (const e of el.querySelectorAll('.crBoard *')){ if (e instanceof SVGElement || !e.clientWidth || e.tagName === 'CANVAS' || e.closest('.crScene') || getComputedStyle(e).display === 'none') continue; if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) bad.push(e.className); } window.__rbad = bad; return bad.length === 0; });
  if (!C.revealJunkNoClip) console.log('reveal junk clip', await p.evaluate(() => window.__rbad));
  await shot('reveal-junk-boot.jpg'); await shot('fix8-reveal-junk.jpg', 90);
  /* fix4: the coin pill's word follows the language: ขายได้ in Thai mode, SELL in English mode (and back) */
  C.revealSellWord = await p.evaluate(async () => { const { i18n } = await import(new URL('engine/core/i18n.js', location.href).href), w = T.F().reveal.el.querySelector('.crCoin span'), was = i18n.lang;
    i18n.set('th'); const th = w.textContent, thLang = w.lang; i18n.set('en'); const en = w.textContent; i18n.set(was); return th === 'ขายได้' && thLang === 'th' && en === 'SELL' && !/SELL/.test(th); });
  /* fix4 shots: the duck (the longest joke) and the underpants */
  for (const id of ['rubber_duck', 'underpants']){
    await p.evaluate(async id => { const { JUNK } = await import(new URL('engine/rooms/fishing-rules.js', location.href).href), R = T.F().reveal; R.clear(); R.push({ f: JUNK.find(j => j.id === id), first: true }); R.skip(1.1); }, id);
    await W(900); await shot('reveal-junk-' + id.replace('rubber_', '') + '.jpg'); }
  await p.evaluate(() => T.F().reveal.clear());
  /* the speaker shows only when the device has a voice; a bag-full catch uses the same screen with the release line */
  C.revealSpeaker = await p.evaluate(() => { const R = T.F().reveal; return R.el.querySelector('.crSpeak').hidden === (R.voices().length === 0); });
  /* every odd find and every animal: the joke (odd finds) sits above the paper, the paper ends above Continue inside the plaque, nothing clips
     (the stage .crScene clips its light art on purpose: the rays are bigger than the wash) */
  C.revealAllFit = await p.evaluate(async () => { const { FISH, JUNK } = await import(new URL('engine/rooms/fishing-rules.js', location.href).href), R = T.F().reveal, el = R.el, bad = [];
    for (const f of [...FISH, ...JUNK]){ R.clear(); R.push({ f, first: true }); R.skip(1.05); await new Promise(r => setTimeout(r, 260)); const go = el.querySelector('.crGo').getBoundingClientRect(), P = el.querySelector('.crPaper').getBoundingClientRect(), J = el.querySelector('.crJoke').getBoundingClientRect();
      const Q = el.querySelector('.crPlaque').getBoundingClientRect(); if (P.bottom > go.top - 2 || el.querySelector('.crNew').getBoundingClientRect().top < el.querySelector('.crBoard').getBoundingClientRect().top || go.bottom > Q.bottom - 8 || f.junk && J.bottom > P.top + 1) bad.push(f.id + ' ' + Math.round(P.bottom) + '/' + Math.round(go.top));
      for (const e of el.querySelectorAll('.crBoard *')){ if (e instanceof SVGElement || !e.clientWidth || e.tagName === 'CANVAS' || e.closest('.crScene') || getComputedStyle(e).display === 'none') continue; if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) bad.push(f.id + ':' + e.className); } }
    R.clear(); window.__fitbad = bad; return bad.length === 0; });
  if (!C.revealAllFit) console.log('reveal fit', await p.evaluate(() => window.__fitbad));
  C.revealBagFull = await p.evaluate(async () => { const { FISH } = await import(new URL('engine/rooms/fishing-rules.js', location.href).href), R = T.F().reveal; R.clear(); R.push({ f: FISH[0], first: false, full: true }); R.skip(1.1);
    const ok = getComputedStyle(R.el.querySelector('.crFull')).display !== 'none' && /กระเป๋าเต็ม/.test(R.el.querySelector('.crFull').textContent); R.clear(); return ok; });
  C.oldCardGone = await p.evaluate(() => !document.getElementById('fishCard') && !('card' in T.F()) && !T.F().showCard && ![...document.styleSheets].some(ss => { try { return [...ss.cssRules].some(r => /fishCard/.test(r.cssText)); } catch (e){ return false; } }));
} finally {
  console.log(JSON.stringify(C, null, 1)); console.log('errors', errs.slice(0, 5)); await b.close();
}
const failed = Object.entries(C).filter(([, v]) => !v).map(([k]) => k);
console.log(failed.length || errs.length ? 'FAILED: ' + failed.join(', ') : 'passed ' + Object.keys(C).length);
assert.equal(failed.length, 0); assert.equal(errs.length, 0);
