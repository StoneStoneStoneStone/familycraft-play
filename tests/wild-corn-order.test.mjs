// Economy fix (owner 2026-12-20): free field corn is "wild corn" (1 per pick, no seed, slower regrow, the boat does not buy it),
// it still fills a family order; an order pays the boat price of what it asked for + orderBonus (never under orderCoins), wild corn adds no price.
import { launch, run, wait, finish } from './hunt2-lib.mjs';
const { b, errs, open } = await launch(); const C = {};
try {
  const p = await open('game.html?debug&fresh');
  await p.waitForFunction(() => window.__g.room.shop && window.__g.farm && [...window.__g.farm.crops.values()].some(c => window.__g.farm.wild(c)), { timeout: 60000 });
  const T = await run(p, `const { TUNING } = await import('./engine/data/tuning.js'); return { z: TUNING.zone, tb: TUNING.tradeBoat, cr: TUNING.crops }`);
  C.wildRegrowIs3Min = (T.z.cornStageSec * 2 === 180) || T.z.cornStageSec;
  // pick one ripe wild plant with my own hands' harvest path
  const got = await run(p, `const F = g.farm, c = [...F.crops.values()].find(c => F.wild(c)); c.stage = 3; c.t = 0; F.draw(c);
    B.x = c.m.position.x + .8; B.z = c.m.position.z; B.y = c.m.position.y + .5; B.vy = 0;
    const before = { w: I.count('corn_wild'), c: I.count('corn'), s: I.count('seeds_corn') }; P.harvest(c); await wait(3500);
    return { w: I.count('corn_wild') - before.w, c: I.count('corn') - before.c, s: I.count('seeds_corn') - before.s, stage: c.stage }`);
  C.wildPickGivesOneWildCorn = (got.w === T.z.wildCornYield && got.w === 1) || got;
  C.wildPickGivesNoPlantedCorn = got.c === 0 || got;
  C.wildPickGivesNoSeed = got.s === 0 || got;
  C.wildPlantGoesBackYoung = got.stage === 1 || got;
  // it grows back by itself (the field soil cannot be watered): not ripe before 3 minutes, ripe by just after
  const grow = await run(p, `const F = g.farm, c = [...F.crops.values()].find(c => F.wild(c)); c.stage = 1; c.t = 0; F.draw(c);
    for (let k = 0; k < 340; k++) F.update(.5, k * .5); const at170 = F.ripe(c); for (let k = 0; k < 40; k++) F.update(.5, 170 + k * .5); return { at170, at190: F.ripe(c) }`);
  C.wildRegrowsAlone3Min = (grow.at170 === false && grow.at190 === true) || grow;
  C.wildCornIsFood = await run(p, `const { ITEMS } = await import('./engine/items/items.js'); return !!ITEMS.corn_wild?.food && ITEMS.corn_wild.food.heal === ITEMS.corn.food.heal || ITEMS.corn_wild`);
  C.wildCornHasThaiAndEnglishName = await run(p, `const { i18n } = await import('./engine/core/i18n.js'); const th = i18n.t('corn_wild', null, 'th'), en = i18n.t('corn_wild', null, 'en'); return (th === 'ข้าวโพดป่า' && en === 'Wild corn') || { th, en }`);
  /* its own painted picture (owner pick A, 2026-12-20): mixed-colour cob, dry husk; it loads and is not the farm corn picture */
  C.wildCornPicture = await run(p, `const { iconOf } = await import('./engine/ui/hud.js'); const h = iconOf('corn_wild'); if (!/img\\/items\\/corn_wild\\.png/.test(h)) return h;
    const i = new Image(); i.src = new URL('img/items/corn_wild.png', location.href).href; await i.decode(); return (i.naturalWidth === 128 && i.naturalHeight === 128) || [i.naturalWidth, i.naturalHeight]`);
  // the boat: dock it, open the sell tab, wild corn is not on it
  await run(p, `g.day.h = 10; await wait(800)`);
  C.boatDocked = await run(p, `return g.room.shop.here || g.room.trade.phase`);
  const sellRows = await run(p, `const S = g.room.shop; S.open(); S.tab = 'sell'; S.draw(); await wait(200); const t = [...S.el.querySelectorAll('.trow .nm b')].map(x => x.textContent); S.close?.(); return t`);
  C.sellTabHasNoWildCorn = (!sellRows.includes('ข้าวโพดป่า') && !sellRows.includes('Wild corn') && sellRows.length >= 4) || sellRows;
  C.sellWildCornGivesNothing = await run(p, `const c0 = g.coins.get(); I.add('corn_wild', 3); g.room.shop.sell('corn_wild', 3); return (g.coins.get() === c0 && I.count('corn_wild') >= 3) || { c0, c1: g.coins.get() }`);
  // an order of 4 corn + 2 carrot, handed in with 1 wild corn + planted corn + carrots
  const o = await run(p, `const S = g.room.shop; I.remove('corn_wild', I.count('corn_wild')); I.remove('corn', I.count('corn'));
    I.add('corn_wild', 1); I.add('corn', 5); I.add('carrot', 2);
    S.trade.paid = -1; S.trade.order = { day: S.trade.day, need: { corn: 4, carrot: 2 }, got: { corn: 0, carrot: 0 }, done: false };
    const c0 = g.coins.get(); S.give(); await wait(300);
    return { paid: g.coins.get() - c0, wild: I.count('corn_wild'), corn: I.count('corn'), carrot: I.count('carrot'), done: S.trade.order.done, w: S.trade.order.wild }`);
  const want = 4 * T.cr.sellPrice.corn + 2 * T.cr.sellPrice.carrot - 1 * T.cr.sellPrice.corn + T.tb.orderBonus;
  C.orderDone = o.done === true || o;
  C.wildCornGoesInFirst = (o.wild === 0 && o.corn === 2 && o.w === 1) || o;
  C.orderPaysPriceMinusWildPlusBonus = (o.paid === want && want === 29) || { o, want };
  C.orderNeverPaysLessThanSelling = o.paid > 3 * T.cr.sellPrice.corn + 2 * T.cr.sellPrice.carrot || o;
  // the order card's reward counts the wild corn the next hand-in will use
  const pv = await run(p, `const S = g.room.shop; I.remove('corn', I.count('corn')); I.add('corn_wild', 5); S.trade.paid = -1; S.trade.order = { day: S.trade.day, need: { corn: 5 }, got: { corn: 0 }, done: false };
    S.open(); S.tab = 'order'; S.draw(); await wait(200); const t = S.el.querySelector('.tfoot')?.textContent || ''; S.close?.(); I.remove('corn_wild', I.count('corn_wild')); return t`);
  C.previewCountsWildCorn = (/15/.test(pv) && !/35/.test(pv)) || pv;
  // a tiny order still pays the floor
  C.smallOrderPaysFloor = await run(p, `const { orderPay } = await import('./engine/world/trade-day.js'); const n = orderPay({ need: { waterspinach: 3 } }); return n === 15 || n`);
  C.allWildOrderPaysFloor = await run(p, `const { orderPay } = await import('./engine/world/trade-day.js'); const n = orderPay({ need: { corn: 2 }, wild: 2 }); return n === 15 || n`);
  C.baitPrices = await run(p, `const { TUNING } = await import('./engine/data/tuning.js'); const f = TUNING.fishing; return (f.baitPriceWorm === 1 && f.baitPriceShrimp === 2 && f.baitPriceGlow === 3) || [f.baitPriceWorm, f.baitPriceShrimp, f.baitPriceGlow]`);
  C.adminLabels = await run(p, `const t = await (await fetch('admin.html')).text(); return ['bossAssistSec', 'bossAssistRange', 'wildCornYield', 'wildCornSeeds', 'orderBonus'].filter(k => !new RegExp(k + ":'[^']+'").test(t)).join() || true`);
} catch (e){ C.ran = String(e).slice(0, 300); }
await finish(b, errs, C);
