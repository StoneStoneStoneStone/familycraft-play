// Rope, gel and seeds picked up from the dungeon's crates reach home (bug hunt 2: the dungeon bag is temporary, so they were lost at the exit).
// Counted once: a reload inside the dungeon keeps the earlier finds, home adds them one time only. Apples stay a dungeon snack.
import { launch, run, go, wait, finish } from './hunt2-lib.mjs';
const { b, errs, open } = await launch(); const C = {};
try {
  const p = await open('game.html?debug&fresh'); await run(p, 'g.save()');
  const home0 = await run(p, `return { rope: I.count('rope'), gel: I.count('gel'), seeds: I.count('seeds'), apple: I.count('apple') }`);
  const saved = () => p.evaluate(() => { const s = JSON.parse(localStorage.getItem('fc-save2-home')); return { bag: s.dungeonBag || {}, loot: s.dungeonLoot || {} }; });
  await go(p, 'game.html?debug&room=dungeon');
  await run(p, `I.add('rope', 1); I.add('gel', 2); I.add('apple', 1)`); await wait(1800);
  const s1 = await saved(); C.stagedAfterPickup = (s1.bag.rope === 1 && s1.bag.gel === 2 && !s1.bag.apple) || s1;
  await go(p, 'game.html?debug&room=dungeon');   // the tab reloads inside the dungeon: the bag is new, the finds are kept
  const s2 = await saved(); C.reloadKeepsFinds = (s2.loot.rope === 1 && s2.loot.gel === 2 && !s2.bag.rope) || s2;
  await run(p, `I.add('seeds', 3); I.add('rope', 1)`); await wait(1800);
  await go(p, 'game.html?debug&room=dungeon'); await go(p, 'game.html?debug&room=dungeon');   // two more reloads add nothing twice
  const s3 = await saved(); C.notDoubled = (s3.loot.rope === 2 && s3.loot.gel === 2 && s3.loot.seeds === 3) || s3;
  await run(p, `I.add('gel', 1)`);   // leaves at once: the page-hide save stages it
  await go(p, 'game.html?debug&room=home');
  const h1 = await run(p, `return { rope: I.count('rope'), gel: I.count('gel'), seeds: I.count('seeds'), apple: I.count('apple') }`);
  C.reachesHome = (h1.rope - home0.rope === 2 && h1.gel - home0.gel === 3 && h1.seeds - home0.seeds === 3) || { home0, h1 };
  C.applesStayBehind = h1.apple === home0.apple || { home0, h1 };
  await run(p, 'g.save()'); await go(p, 'game.html?debug&room=home');
  const h2 = await run(p, `return { rope: I.count('rope'), gel: I.count('gel'), seeds: I.count('seeds') }`);
  C.onceOnlyAtHome = (h2.rope === h1.rope && h2.gel === h1.gel && h2.seeds === h1.seeds) || { h1, h2 };
} catch (e){ C.script = String(e).slice(0, 300); }
await finish(b, errs, C);
