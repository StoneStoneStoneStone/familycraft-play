// Boat order with a guest, made safe (economy fix review, 2026-12-20):
// the host only takes a guest's hand-in at the docked boat and once per request; what the order took and gave is settled in the guest's own
// home save (crops gone, seeds kept); the host's done-and-paid mark is saved before its coins.
import { launch, run, wait, finish } from './hunt2-lib.mjs';
const { b, errs, open } = await launch(); const C = {};
try {
  const A = await open('game.html?debug&fresh&net=wifi', 'host'); await run(A, 'await N.make()'); const code = await run(A, 'return N.code');
  const G = await open('game.html?debug&fresh', 'guest'); await run(G, `g.save()`);   /* the guest has its own island save first */
  await G.goto(G.url().replace('&fresh', '') + '&net=wifi&join=' + code, { waitUntil: 'domcontentloaded' }); await G.waitForFunction(() => window.__g?.net?.shared, { timeout: 90000 }); await wait(2500);
  await A.waitForFunction(() => window.__g.room.shop?.n, { timeout: 60000 }); await G.waitForFunction(() => window.__g.room.shop?.n, { timeout: 60000 });
  await run(A, `g.day.h = 10; await wait(1500)`);
  C.boatHere = await run(A, `return g.room.shop.here || g.room.trade.phase`);
  // a fixed order on the host: 4 corn
  await run(A, `const S = g.room.shop; S.trade.paid = -1; S.trade.order = { day: S.trade.day, need: { corn: 4 }, got: { corn: 0 }, done: false }; S.afterOrder(); await wait(800)`);
  C.guestSeesOrder = await run(G, `return g.room.trade.order.need.corn === 4 || g.room.trade.order`);
  const stand = async (page, d) => run(page, `const n = g.room.shop.n; B.x = n.p.x - ${d}; B.z = n.p.z; B.y = n.p.y + .2; B.vy = 0; await wait(1500)`);
  // far from the boat: refused, and the corn comes back
  const farAt = await run(A, `const m = g.mobs.list.find(m => m.boss); return [m.body.x + 2, m.body.y, m.body.z]`);
  await run(G, `I.add('corn', 3); B.x = ${farAt[0]}; B.z = ${farAt[2]}; B.y = ${farAt[1]} + .5; B.vy = 0; await wait(1500)`);
  C.guestIsFar = await run(A, `const r = [...N.remotes.values()][0].pos, n = g.room.shop.n.p; const d = Math.hypot(r.x - n.x, r.z - n.z); return d > 8 || d`);
  await run(G, `g.room.shop.give(); await wait(1500)`);
  C.farHandInRefused = (await run(A, `return g.room.trade.order.got.corn`)) === 0;
  C.refusedCornComesBack = await run(G, `return I.count('corn') === 3 || I.count('corn')`);
  // at the boat: taken
  await stand(G, 1.5); await run(G, `g.room.shop.give(); await wait(1500)`);
  C.nearHandInTaken = await run(A, `return g.room.trade.order.got.corn === 3 || g.room.trade.order.got`);
  C.guestBagEmptied = await run(G, `return I.count('corn') === 0 || I.count('corn')`);
  // the same request sent again is not counted twice
  const q = await run(G, `return g.room.shop.q`);
  await run(G, `N.send({ k: 'tdel', id: 'corn', n: 3, q: ${q} }); await wait(1200)`);
  C.repeatedRequestNotCounted = await run(A, `return g.room.trade.order.got.corn === 3 || g.room.trade.order.got`);
  const seeds0 = await run(G, `return ['seeds_corn', 'seeds_tomato', 'seeds_waterspinach', 'seeds'].reduce((a, id) => a + I.count(id), 0)`);
  // host finishes: its paid mark is saved at once (before the save timer)
  await stand(A, 1.5); await run(A, `I.add('corn', 1); g.room.shop.give(); await wait(200)`);
  C.hostPaidMarkSavedAtOnce = await run(A, `const s = JSON.parse(localStorage.getItem('fc-save2-home') || '{}'); const t = s.trade || {}; return (t.order?.done === true && t.paid === g.room.trade.day) || t`);
  await wait(1500);
  C.guestSeedsNotInFriendsBag = await run(G, `const n = ['seeds_corn', 'seeds_tomato', 'seeds_waterspinach', 'seeds'].reduce((a, id) => a + I.count(id), 0); return n === ${seeds0} || n`);
  C.guestToldSeedsWaitHome = await run(G, `return /รออยู่ที่เกาะของเรา/.test(document.body.innerText) || document.getElementById('hint')?.textContent`);
  // a late answer: the host took it, the guest's first wait ran out; the repeat gets the same answer, so the crops do not come back
  C.repeatGetsSameAnswer = await run(A, `const S = g.room.shop, key = [...S.seenQ.keys()].find(k => S.seenQ.get(k) === 3); return !!key || [...S.seenQ]`);
  // the guest's own save remembers: 3 corn taken, seeds given
  const L = await run(G, `return JSON.parse(localStorage.getItem('fc-save2-home') || '{}').guestTrade || null`);
  C.guestLedgerTake = (L && L.take?.corn === 3) || L;
  const seedId = L && Object.keys(L.add || {})[0];
  C.guestLedgerSeeds = (L && seedId && L.add[seedId] === 5) || L;
  // the guest goes home alone: its own bag loses 3 corn and gets the seeds
  await run(G, `const s = JSON.parse(localStorage.getItem('fc-save2-home') || '{}'); s.inv = [{ id: 'corn', n: 5 }]; localStorage.setItem('fc-save2-home', JSON.stringify(s))`);
  await run(G, `N.leave?.()`); await G.goto(G.url().replace(/&?net=wifi&join=[A-Z]+/, ''), { waitUntil: 'domcontentloaded' });
  await G.waitForFunction(() => window.__g?.room?.id === 'home' && !document.getElementById('load'), { timeout: 90000 }); await wait(2500);
  const home = await run(G, `return { corn: I.count('corn'), seeds: I.count('${seedId}'), ledger: !!JSON.parse(localStorage.getItem('fc-save2-home') || '{}').guestTrade }`);
  C.homeCornTaken = home.corn === 2 || home;
  C.homeSeedsKept = home.seeds >= 5 || home;   /* (the save had none of them before) */
  await wait(2500); C.ledgerClearedAfterSave = (await run(G, `return !JSON.parse(localStorage.getItem('fc-save2-home') || '{}').guestTrade`)) || 'still there';
} catch (e){ C.ran = String(e).slice(0, 300); }
await finish(b, errs, C);
