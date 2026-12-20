// A reload inside the mine keeps what was already dug in that visit (bug hunt 2: the staged loot was replaced by the gains made
// after the reload, so everything from before it never reached home).
import { launch, run, go, wait, finish } from './hunt2-lib.mjs';
const { b, errs, open } = await launch(); const C = {};
try {
  const p = await open('game.html?debug&fresh'); await run(p, 'g.save()');
  await go(p, 'game.html?debug&room=mine');
  await run(p, `I.add('coal_ore', 5, true); g.bus.emit('inv', {})`); await wait(2200);
  const staged = () => p.evaluate(() => JSON.parse(localStorage.getItem('fc-save2-home')).mineLoot || {});
  C.stagedAfterGain = (await staged()).coal_ore === 5 || await staged();
  await go(p, 'game.html?debug&room=mine');   // the tab reloads while still in the mine
  C.backInTheBag = await run(p, `return I.count('coal_ore') === 5 || I.count('coal_ore')`);
  await run(p, `I.add('stone', 1, true); g.bus.emit('inv', {})`); await wait(2200);
  const s2 = await staged(); C.stillStaged = (s2.coal_ore === 5 && s2.stone >= 1) || s2;
  await go(p, 'game.html?debug&room=mine'); await go(p, 'game.html?debug&room=mine');   // two more reloads add nothing twice
  C.notDoubled = await run(p, `return I.count('coal_ore') === 5 || I.count('coal_ore')`);
  await run(p, 'g.room.stage(g)'); await go(p, 'game.html?debug&room=home');
  C.coalReachesHome = await run(p, `return I.count('coal_ore') === 5 || I.count('coal_ore')`);
  await run(p, 'g.save()'); await go(p, 'game.html?debug&room=home');
  C.onceOnlyAtHome = await run(p, `return I.count('coal_ore') === 5 || I.count('coal_ore')`);
  // a full bag after the reload (GPT review): what does not fit is still staged and reaches home later
  await go(p, 'game.html?debug&fresh'); await run(p, `const M = await import('./engine/items/items.js'); const ids = Object.keys(M.ITEMS).filter(id => !M.ITEMS[id].dur && id !== 'coal_ore' && (M.ITEMS[id].stack || 64) > 1); for (let i = 0; i < I.slots.length; i++) I.slots[i] = { id: ids[i % ids.length], n: M.ITEMS[ids[i % ids.length]].stack || 64 }; g.save()`);
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('fc-save2-home')); s.mineLoot = { coal_ore: 5 }; localStorage.setItem('fc-save2-home', JSON.stringify(s)); window.__g.save = () => {}; });   // as if the tab reloaded inside the mine with 5 coal staged
  await go(p, 'game.html?debug&room=mine'); C.fullBagTakesNone = await run(p, `return I.count('coal_ore') === 0 || I.count('coal_ore')`);
  await run(p, `g.bus.emit('inv', {}); g.room.stage(g)`); await wait(300);
  const s3 = await staged(); C.fullBagLootStillStaged = s3.coal_ore === 5 || { s3, over: await run(p, 'return [g.room.over, g.room.id, I.slots.filter(s => !s).length]') };
} catch (e){ C.script = String(e).slice(0, 300); }
await finish(b, errs, C);
