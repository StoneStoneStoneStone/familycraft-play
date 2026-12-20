// The bait row (owner pick B, 2026-12-20): while a rod is held the child picks the bait; the game never puts bait on by itself.
// Buying a bait at the Fishy Cat picks it; when the picked bait runs out the row goes back to "none". Bait prices 1 / 2 / 3.
import { launch, run, wait, finish } from './hunt2-lib.mjs';
const { b, errs, open } = await launch(); const C = {};
try {
  const p = await open('game.html?debug&fresh');
  await p.waitForFunction(() => window.__g.room.fishing && window.__g.room.fishSpots?.length, { timeout: 60000 });
  const row = () => run(p, `const r = document.getElementById('baitRow'); return { on: r.classList.contains('on') && getComputedStyle(r).display !== 'none', pick: r.querySelector('.bslot.on')?.dataset.k, off: [...r.querySelectorAll('.bslot:disabled')].map(x => x.dataset.k), n: [...r.querySelectorAll('.bslot b.n')].map(x => x.textContent), none: r.querySelector('.bslot.none')?.textContent }`);
  const tap = k => run(p, `document.querySelector('#baitRow button[data-k=${k}]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await wait(250)`);
  await run(p, `I.add('bait_worm', 5); I.add('bait_shrimp', 2); I.add('bait_glow', 1); g.bus.emit('inv', {}); await wait(400)`);
  C.hiddenWithoutRod = (await row()).on === false || await row();
  await run(p, `const S = g.room.fishSpots[0]; I.add('rod_wood', 1); I.sel = I.slots.findIndex(s => s && s.id === 'rod_wood'); g.bus.emit('inv', {});
    const [x, z] = S.stand; B.x = W.wx(x); B.z = W.wx(z); B.y = W.top(x, z) + .01; B.vy = 0; await wait(800)`);
  const r1 = await row();
  C.shownWithRod = r1.on === true || r1;
  C.startsOnNone = r1.pick === 'none' || r1;
  C.countsShown = r1.n.join() === '5,2,1' || r1;
  C.thaiNone = r1.none === 'ไม่ใส่' || r1;
  // the old rule put the glow lure on by itself; now nothing goes on until the child picks
  C.noBaitWithoutPick = await run(p, `return g.room.fishing.hookBait() === 'none' || g.room.fishing.hookBait()`);
  await tap('worm'); const r2 = await row();
  C.pickWorm = (r2.pick === 'worm' && await run(p, `return g.room.fishing.hookBait()`) === 'worm') || r2;
  C.castUsesPickedBait = await run(p, `const F = g.room.fishing, S = g.room.fishSpots[0]; F.cast(S, I.slots[I.sel]); const k = F.bait; return k === 'worm' || k`);
  await wait(300); await tap('none');
  C.lockedWhileLineOut = await run(p, `const F = g.room.fishing, r = document.getElementById('baitRow'); const ok = r.classList.contains('locked') && F.hookBait() === 'worm'; F.reelIn(); await wait(300); return (ok && !r.classList.contains('locked')) || { locked: r.classList.contains('locked'), hook: F.hookBait() }`);
  C.pickKeptAfterReload = await run(p, `return localStorage.getItem('fc-bait') === '"worm"' || localStorage.getItem('fc-bait') === 'worm' || localStorage.getItem('fc-bait')`);
  // run out of the picked bait: back to none, never the next dearest
  await tap('shrimp'); await run(p, `I.remove('bait_shrimp', 2); g.bus.emit('inv', {}); await wait(300)`); const r3 = await row();
  C.emptyBaitGreyedOut = r3.off.includes('shrimp') || r3;
  C.runOutGoesToNone = (r3.pick === 'none' && await run(p, `return g.room.fishing.hookBait()`) === 'none') || r3;
  // buying at the Fishy Cat picks what was bought
  await p.waitForFunction(() => window.__g.room.kradokShop, { timeout: 30000 }).catch(() => {}); C.buyPicksIt = await run(p, `g.coins.add(10, 'test'); const ok = g.room.kradokShop.buy('glow'); await wait(300); return (ok && g.room.fishing.hookBait() === 'glow') || { ok, hook: g.room.fishing.hookBait() }`);
  C.prices = await run(p, `const { TUNING } = await import('./engine/data/tuning.js'); const f = TUNING.fishing; return [f.baitPriceWorm, f.baitPriceShrimp, f.baitPriceGlow].join() === '1,2,3' || [f.baitPriceWorm, f.baitPriceShrimp, f.baitPriceGlow]`);
  // hidden while the bag is open; English label
  await run(p, `document.getElementById('bagP').classList.add('on'); await wait(300)`); C.hiddenUnderBag = (await row()).on === false || await row();
  await run(p, `document.getElementById('bagP').classList.remove('on'); const { i18n } = await import('./engine/core/i18n.js'); i18n.set('en'); await wait(300)`);
  C.englishNone = (await row()).none === 'None' || await row();
  await run(p, `const { i18n } = await import('./engine/core/i18n.js'); i18n.set('th')`);
  // fits the 844x390 screen, above the hotbar and clear of it
  C.fitsAboveHotbar = await run(p, `const a = document.getElementById('baitRow').getBoundingClientRect(), h = document.getElementById('bar').getBoundingClientRect(); return (a.left >= 0 && a.right <= innerWidth && a.top >= 0 && a.bottom <= h.top) || { a: [a.left, a.top, a.right, a.bottom], h: [h.top] }`);
} catch (e){ C.ran = String(e).slice(0, 300); }
await finish(b, errs, C);
