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
    await p.evaluate((i, rnd, hour) => { const g = window.__g, F = T.F(); g.day.set(hour); T.reset(rnd); T.rod(); T.place(i); F.press(); T.land(); }, i, rnd, hour);
    await p.evaluate(pt => T.aim(T.F().to, pt), 1.15); await W(1400);
    const r = await p.evaluate(exp => { const F = T.F(), S = F.shadows, a = S.active, TU = window.__g.room.fishing.constructor && null;
      if (!a) return { ok: false, why: 'no active' }; const nose = { x: a.x + Math.cos(a.h) * a.len * .45, z: a.z + Math.sin(a.h) * a.len * .45 };
      return { ok: F.fish.id === exp.id && S.size === exp.size && a.state === 'hold' && Math.hypot(nose.x - F.to.x, nose.z - F.to.z) < .12 && a.m.material.opacity > .3, id: F.fish.id, size: S.size, st: a.state }; }, expect);
    await shot(file); return r;
  };
  const L0 = await approach(2, 0, 'shadow-approach-L-pond.jpg', { id: 'snakehead', size: 'L' }); C.approachL = L0.ok; if (!L0.ok) console.log('approach L pond', L0);
  await p.evaluate(() => T.reset());
  /* the squid at night (stop 1, glow-free rnd 0): the same big fish shape, no teal rim, no eyes */
  const L = await approach(0, 0, 'shadow-approach-L.jpg', { id: 'squid', size: 'L' }, 21); C.approachLNight = L.ok; if (!L.ok) console.log('approach L', L);
  C.noRim = await p.evaluate(() => { const a = T.F().shadows.active, c = a.m.material.color, n = new c.constructor('#173B4C'); return a.m.children.length === 0 && c.r <= n.r + 1e-6 && c.g <= n.g + 1e-6 && c.b <= n.b + 1e-6 && c.b < .2; });   /* one plain quad, the night ink dimmed with the night: no teal rim, no glow */
  await p.evaluate(() => { T.reset(); window.__g.day.set(12); }); await p.evaluate(() => { const F = T.F(); T.rod(); T.place(2); F.press(); T.land(); });
  /* a nibble nudges it, the bite dims it, a miss sends it off and away */
  C.missFlees = await p.evaluate(async () => { const F = T.F(), S = F.shadows, st = F.state; T.toBite(); await new Promise(r => setTimeout(r, 200)); const dim = S.active.m.material.opacity < .3;
    F.skip(F.window + .1); const flee = S.active && S.active.state === 'flee'; await new Promise(r => setTimeout(r, 700)); const r = dim && flee && !S.active; return r || [st, dim, flee, S.active && S.active.state, F.state].join(); });
  const S2 = await approach(0, .99, 'shadow-approach-S.jpg', { id: 'mackerel', size: 'S' }); C.approachS = S2.ok; if (!S2.ok) console.log('approach S', S2);
  C.catchFades = await p.evaluate(async () => { const F = T.F(), S = F.shadows; T.toBite(); F.press(); const fade = S.active && S.active.state === 'fade'; await new Promise(r => setTimeout(r, 500)); return fade && !S.active; });
  C.scaredFlees = await p.evaluate(async () => { const F = T.F(), S = F.shadows; T.reset(.99); T.rod(); T.place(0); F.press(); T.land(); const had = !!S.active; F.press(); return had && F.state === 'idle' && S.active.state === 'flee'; });
  await p.evaluate(() => { T.reset(); T.F().shadows.drop(); });

  /* ---- Part 2: odd finds (design/fishing/junk/junk.md, Option 1) ---- */
  await p.evaluate(() => { T.one = (spot, rnd, junk) => { const F = T.F(); F.reveal && F.reveal.clear(); F.debugRnd = () => rnd; F.debugJunk = junk; T.rod(30); T.place(spot); F.press(); T.land(); const f = F.fish; T.toBite(); const w = F.window; F.press(); F.reveal && F.reveal.clear(); return { id: f.id, junk: !!f.junk, size: F.shadows.size, w }; }; });
  /* in the game: the first 3 real bites are animals, then never two odd finds closer than 5 animal bites (debugJunk 0 = junk whenever allowed) */
  const seq = await p.evaluate(() => { const F = T.F(), I = window.__g.inv; T.reset(.99); F.stats = { bites: 0, since: null }; F.oddData = {}; const keep = JSON.stringify(F.bookData), out = [];
    for (let k = 0; k < 10; k++) out.push(T.one(1, .99, 0)); const r = { kinds: out.map(o => o.junk ? 'J' : 'A').join(''), out, stats: F.stats, odd: F.oddBook(), bookJunk: Object.keys(F.bookData).some(id => out.some(o => o.junk && o.id === id)),
      bag: out.filter(o => o.junk).every(o => I.count('junk_' + o.id) >= 1), save: F.save() }; F.bookData = JSON.parse(keep); return r; });
  C.junkFirst3AndGap = seq.kinds === 'AAAJAAAAAJ'; if (!C.junkFirst3AndGap) console.log('junk seq', seq.kinds);
  const creek = ['boot', 'underpants', 'sock', 'mug', 'comb'], sizes = { boot: 'L', underpants: 'M', sock: 'S', mug: 'M', comb: 'S' };
  C.junkCreekAndShadow = seq.out.filter(o => o.junk).every(o => creek.includes(o.id) && o.size === sizes[o.id]);
  C.junkWindowEasy = seq.out.filter(o => o.junk).every(o => Math.abs(o.w - .85) < 1e-6);   /* wood rod: max(normal diff-1 window .65, junkWindowMin .85) */
  C.junkBookApart = !seq.bookJunk && Object.values(seq.odd).reduce((a, b) => a + b, 0) === 2 && seq.bag && seq.save.odd && seq.save.bites === 10 && seq.save.since === 0;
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
    return caught.length === 4 && caught.every(e => e.querySelector('img').naturalWidth > 0) && /รองเท้าบูต/.test(d) && /Boot/.test(d) && /อีกข้างไปไหนนะ/.test(d) && /รองเท้าบูตยาง/.test(d)
      && /4\/10/.test(P.querySelector('.fbTabs [data-page="odd"]').textContent) && /\/12/.test(P.querySelector('.fbTabs [data-page="fish"]').textContent); });
  C.oddNoClip = await p.evaluate(() => { const P = document.getElementById('fishBookP'), bad = [];
    for (const e of P.querySelectorAll('.card *')){ if (e instanceof SVGElement || !e.clientWidth || e.tagName === 'IMG') continue; if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) bad.push(e.className + ':' + e.textContent.slice(0, 12)); }
    window.__oddBad = bad; return bad.length === 0; });
  if (!C.oddNoClip) console.log('odd clip', await p.evaluate(() => window.__oddBad));
  await shot('book-oddfinds.jpg');
  C.fishPageBack = await p.evaluate(() => { const P = document.getElementById('fishBookP'); P.querySelector('.fbTabs [data-page="fish"]').click(); const ok = P.querySelectorAll('.fbT').length === 12 && !P.querySelector('.fbGrid.odd'); T.F().bookUI.close(); return ok; });
} finally {
  console.log(JSON.stringify(C, null, 1)); console.log('errors', errs.slice(0, 5)); await b.close();
}
const failed = Object.entries(C).filter(([, v]) => !v).map(([k]) => k);
console.log(failed.length || errs.length ? 'FAILED: ' + failed.join(', ') : 'passed ' + Object.keys(C).length);
assert.equal(failed.length, 0); assert.equal(errs.length, 0);
