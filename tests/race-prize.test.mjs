// Winning Zoomy Fox's race really hands over the prizes its result card shows (wood, stone, seeds; the lucky box pays coins).
// Before: the card showed them and the bag stayed the same. Each finished race pays once; a lost race, a message that is not from
// the open game page and silly amounts give nothing extra; with a full bag the rest lies at the child's feet.
import { launch, run, wait, finish, BASE } from './hunt2-lib.mjs';
const { b, errs, open } = await launch(); const C = {};
try {
  const p = await open('game.html?debug&fresh');
  await p.waitForFunction(() => window.__g.room.fox && window.__g.npcs.list.length >= 2, { timeout: 60000 });
  const bag = () => run(p, `return { log: I.count('log'), stone: I.count('stone'), seeds: I.count('seeds'), diamond: I.count('diamond'), coins: g.coins.n, drops: g.drops.list.filter(d => d.id === 'log').reduce((a, d) => a + d.n, 0) }`);
  // the race page sends what its card shows, by item id
  const src = await (await fetch(BASE + 'home/race.html')).text();
  C.racePageSendsItsPrizes = /postMessage\(\{type:'fc-race-result',round:[^}]*rewards:rw\.map/.test(src) && ['log', 'stone', 'seeds', 'box'].every(id => src.includes("'" + id + "'"));
  C.unseenGhostTakesNoPlaceInASoloRace = src.includes("(e[0]!=='gh'||st.mode==='duo')");   // GPT review 3: the hidden ghost could finish first and turn a win into 2nd, no prize
  await run(p, `const n = g.room.fox.npc; g.npcs.talk(n); await wait(600); g.npcs.pick = { s: 0, l: 0 }; g.npcs.openGame(n, 'math', 0)`);
  await p.waitForFunction(() => document.querySelector('iframe.npc-game')?.contentWindow?.__race, { timeout: 60000 }); await wait(1000);
  // the game page's own message, as its finish() sends it
  const post = (msg, w = 300) => run(p, `document.querySelector('iframe.npc-game').contentWindow.eval('parent.postMessage(' + ${JSON.stringify(JSON.stringify(msg))} + ', location.origin)'); await wait(${w})`);
  const a = await bag();
  await run(p, `window.postMessage({ type: 'fc-race-result', round: 'x0', place: 1, rewards: [['log', 9]] }, location.origin); await wait(300)`);
  const f = await bag(); C.messageNotFromTheGamePageGivesNothing = (f.log === a.log && await run(p, 'return g.npcs.result === null')) || { a, f };
  const win = { type: 'fc-race-result', round: 'r1', place: 1, right: 5, total: 5, seconds: 42, theme: 'math', level: 0, rewards: [['log', 5], ['stone', 3], ['seeds', 2], ['box', 1]] };
  await post(win); const w1 = await bag(); const T = await run(p, `return (await import('./engine/data/tuning.js')).TUNING.fox`);
  C.prizesArrive = (w1.log - a.log === 5 && w1.stone - a.stone === 3 && w1.seeds - a.seeds === 2) || { a, w1 };
  C.luckyBoxPaysCoins = (w1.coins - a.coins === T.raceBoxCoins) || { a, w1 };
  await post(win); const w2 = await bag(); C.sameRacePaysOnce = (w2.log === w1.log && w2.coins === w1.coins) || { w1, w2 };
  await post({ ...win, round: 'r2', place: 2 }); const l = await bag(); C.lostRaceGivesNothing = (l.log === w2.log && l.coins === w2.coins) || { w2, l };
  await post({ ...win, round: 'r3', rewards: [['log', 9999], ['diamond', 5], ['stone', -4], ['log', 3]] }); const s = await bag();
  C.sillyAmountsCapped = (s.log - l.log === T.racePrizeMax && s.stone === l.stone && s.diamond === 0) || { l, s };
  // a full bag: the wood lies on the ground instead of vanishing
  await run(p, `const M = await import('./engine/items/items.js'); const ids = Object.keys(M.ITEMS).filter(id => !M.ITEMS[id].dur && id !== 'log' && (M.ITEMS[id].stack || 1) > 1); for (let i = 0; i < I.slots.length; i++) I.slots[i] = { id: ids[i % ids.length], n: M.ITEMS[ids[i % ids.length]].stack }`);
  const fb = await bag(); await post({ ...win, round: 'r4', rewards: [['log', 4]] }, 200); const fa = await bag();
  C.fullBagDropsTheRest = (fa.log === fb.log && fa.drops - fb.drops === 4) || { fb, fa };
} catch (e){ C.ran = String(e); }
await finish(b, errs, C);
