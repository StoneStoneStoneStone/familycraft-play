// Friends help fix Zoomy Fox's kart (owner 2026-12-20): the host's kart is the one quest on its island. A guest fits parts from its own bag; the host
// checks the guest is at the kart and the part is the next one, fits it once, and every screen shows it. A refused or repeated request never fits
// twice, the guest gets its things back when refused, and its own home save learns what it spent. When the lamps come on, a friend who fitted a part
// earns the same apples as the host. A ninth device gets 'room full'. Needs the local server (BASE, default http://127.0.0.1:8901/).
import { launch, run, wait, finish } from './hunt2-lib.mjs';
const { b, errs, open } = await launch(); const C = {};
try {
  const A = await open('game.html?debug&fresh&net=wifi', 'host'); await run(A, 'await N.make()'); const code = await run(A, 'return N.code');
  await run(A, `for (let i = 0; i < 100 && !g.room.fox; i++) await wait(100)`);
  const G = await open('game.html?debug&fresh&net=wifi&join=' + code, 'guest'); await wait(3500);
  await run(G, `for (let i = 0; i < 100 && !g.room.fox; i++) await wait(100)`);
  C.together = await run(G, `return N.shared === true || N.status`);
  const st = p => run(p, `const s = g.room.fox.s; return [s.stage, s.accepted, s.lit].join()`);
  C.guestSeesHostKart = (await st(G)) === (await st(A)) || { host: await st(A), guest: await st(G) };
  // only the island owner takes the job: a friend's talk sends it to the owner, and its accept does nothing
  C.guestToldHostFirst = await run(G, `const c = g.room.fox.script(); return (c.length === 2 && !c.some(x => x.ok)) || c.map(x => x.text)`);
  await run(G, `g.room.fox.accept(); await wait(1200)`);
  C.guestCannotAccept = await run(A, `return g.room.fox.s.accepted === false || 'host took it from a friend'`);
  await run(A, `g.room.fox.accept(); await wait(1500)`);
  C.hostAcceptShows = await run(G, `return g.room.fox.s.accepted === true || g.room.fox.s`);
  const atKart = `const K = g.room.fox.kart.position; B.x = K.x + 1; B.z = K.z; B.y = W.top(W.cellOf(K.x + 1, 0, K.z)[0], W.cellOf(K.x + 1, 0, K.z)[2]) + .01; B.vx = B.vz = 0;`;
  // far from the kart: refused, the planks come back
  const pl0 = await run(G, `return I.count('planks')`);
  await run(G, `I.add('planks', 6); const K = g.room.fox.kart.position; B.x = K.x + 12; B.z = K.z; await wait(800); g.room.fox.ask('frame', [['planks', 6]]); await wait(2000)`);
  C.farRefused = await run(A, `return g.room.fox.s.stage === 0 || g.room.fox.s.stage`);
  C.farPlanksBack = await run(G, `return I.count('planks') === ${pl0} + 6 || I.count('planks')`);
  // at the kart: the frame goes on, on both screens, the guest's planks gone and remembered at its own home
  await run(G, `${atKart} await wait(800)`);
  await run(G, `g.talking = false; g.room.fox.fit(); await wait(2500)`);
  C.frameOnHost = await run(A, `return g.room.fox.s.stage === 1 || g.room.fox.s.stage`);
  C.frameOnGuest = await run(G, `return g.room.fox.s.stage === 1 || g.room.fox.s.stage`);
  C.guestPlanksSpent = await run(G, `return I.count('planks') === ${pl0} || I.count('planks')`);
  C.guestHomeLearns = await run(G, `const s = JSON.parse(localStorage.getItem('fc-save2-home') || '{}'); return s.guestTrade?.take?.planks === 6 || s.guestTrade`);
  // a repeat of the same request (a resend) never fits twice
  await run(G, `N.send({ k: 'fox', ev: 'fit', q: g.room.fox.q, part: 'wheels', stage: 1 }); await wait(1500)`);
  C.repeatNotTwice = await run(A, `return g.room.fox.s.stage === 1 || g.room.fox.s.stage`);
  // a wrong part (the rear before the wheels) is refused
  await run(G, `g.talking = false; I.add('planks', 4); g.room.fox.ask('rear', [['planks', 4]]); await wait(2000)`);
  C.wrongPartRefused = await run(A, `return g.room.fox.s.stage === 1 || g.room.fox.s.stage`);
  // the host fits the wheels itself, the guest fits the rear: the kart is built on both screens
  await run(A, `${atKart} I.add('stone', 1); await wait(500); g.room.fox.fit(); await wait(1200); g.talking = false; document.querySelectorAll('.npc-card,.dialog').forEach(e => e.remove())`);
  await run(G, `g.talking = false; await wait(800); g.room.fox.fit(); await wait(2500)`);
  C.kartBuiltBoth = (await run(A, `return g.room.fox.s.stage`)) === 3 && (await run(G, `return g.room.fox.s.stage`)) === 3 || { host: await st(A), guest: await st(G) };
  // the guest makes a battery from its own metals and lights the lamps (the circuit game is skipped by asking directly)
  const applesA0 = await run(A, `return I.count('apple')`), applesG0 = await run(G, `return I.count('apple')`);
  /* the battery is made here from the friend's own metals (the bench books it), then fitted: at home nothing is taken before it is added */
  await run(G, `const { guestLedger } = await import('./engine/rooms/trade-shop.js'); guestLedger('add', 'battery_small', 1); I.add('battery_small', 1); g.talking = false; g.room.fox.ask('lamp', [['battery_small', 1]]); await wait(3000)`);
  C.batteryNetsOut = await run(G, `const L = JSON.parse(localStorage.getItem('fc-save2-home') || '{}').guestTrade || {}; return (!(L.add || {}).battery_small && !(L.take || {}).battery_small) || L`);
  C.lampsLitHost = await run(A, `return g.room.fox.s.lit === true || g.room.fox.s`);
  C.lampsLitGuest = await run(G, `return g.room.fox.s.lit === true || g.room.fox.s`);
  C.hostGetsApples = (await run(A, `return I.count('apple')`)) - applesA0 >= 1 || 'none';
  const n = await run(A, `const { TUNING } = await import('./engine/data/tuning.js'); return TUNING.fox.rewardApples`);
  C.helperGetsSameApples = (await run(G, `return I.count('apple')`)) - applesG0 === n || { before: applesG0, after: await run(G, `return I.count('apple')`), n };
  C.helperApplesWaitAtHome = await run(G, `const s = JSON.parse(localStorage.getItem('fc-save2-home') || '{}'); return s.guestTrade?.add?.apple === ${n} || s.guestTrade`);
  C.guestOwnFoxUntouched = await run(G, `const s = JSON.parse(localStorage.getItem('fc-save2-home') || '{}'); return !s.fox || s.fox.stage === 0 || s.fox`);
  // the room cap: the host already counts one friend; with the cap at 2 a third device is turned away
  await run(A, `const { TUNING } = await import('./engine/data/tuning.js'); TUNING.net.maxPlayers = 2`);
  const X = await open('game.html?debug&fresh&net=wifi&join=' + code, 'third'); await wait(4000);
  await X.waitForFunction(() => !location.search.includes('join=') && window.__g?.player?.model, { timeout: 60000 }); await wait(5500);
  C.thirdToldFull = await run(X, `return (N.status === 'full' && !N.shared && !g.guest) || [N.status, N.shared, g.guest, location.search]`);
  C.hostStillTwo = await run(A, `return N.remotes.size === 1 || N.remotes.size`);
} catch (e){ C.ran = String(e).slice(0, 300); }
await finish(b, errs, C);
