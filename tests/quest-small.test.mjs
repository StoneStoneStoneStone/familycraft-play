// Four small islander fixes from bug hunt 2:
// 1. the Coding room takes the age band from the link, like the other four rooms (it ignored quests.html's 4-6 / 10-12 buttons)
// 2. E next to an islander only talks; E and C do not open the bag / craft panel over a talk
// 3. Zoomy Fox's English button reads "Fit Frame 6/6", not "FitFrame 6/6"
// 4. the robots' goal comes back on the sign after other messages, like Fox's and Beaver's; opening a talk plays its pop
import { launch, run, go, wait, finish } from './hunt2-lib.mjs';
const { b, errs, open } = await launch(); const C = {};
try {
  const p = await open('game.html?debug&fresh&room=code&band=a');
  C.codeBandA = await run(p, `return g.room.band === 'a' || g.room.band`);
  await go(p, 'game.html?debug&room=code&band=c'); C.codeBandC = await run(p, `return g.room.band === 'c' || g.room.band`);
  await p.evaluate(() => localStorage.setItem('fc-band', 'a')); await go(p, 'game.html?debug&room=code');
  C.codeBandStoredWhenNoneInLink = await run(p, `return g.room.band === 'a' || g.room.band`);

  await go(p, 'game.html?debug&fresh'); await p.waitForFunction(() => window.__g.room.fox && window.__g.room.robots && window.__g.npcs.list.length >= 2, { timeout: 60000 });
  const panels = () => p.evaluate(() => ({ bag: document.getElementById('bagP').classList.contains('on'), craft: document.getElementById('craftP').classList.contains('on'), talk: !!window.__g.npcs.talking }));
  // stand next to Zoomy Fox, press E
  await run(p, `const n = g.room.fox.npc; B.x = n.p.x + 1.2; B.z = n.p.z; B.y = W.top(...W.cellOf(B.x, 0, B.z).filter((_, i) => i !== 1)) + .01; let pops = 0; const o = g.sound.play.bind(g.sound); g.sound.play = (k, ...a) => { if (k === 'pop') pops++; return o(k, ...a); }; window.__pops = () => pops; await wait(700)`);
  C.foxIsNear = await run(p, `return !!g.npcs.near`);
  await p.keyboard.press('KeyE'); await wait(500); const e1 = await panels();
  C.eNearIslanderTalksOnly = (e1.talk && !e1.bag) || e1;
  C.talkPlaysItsPop = await run(p, `return window.__pops() >= 1 || window.__pops()`);
  await p.keyboard.press('KeyC'); await wait(300); await p.keyboard.press('KeyE'); await wait(300); const e2 = await panels();
  C.noBagOrCraftOverATalk = (e2.talk && !e2.bag && !e2.craft) || e2;
  await run(p, `g.npcs.end()`); await wait(400);
  // away from islanders E still opens and closes the bag
  await run(p, `B.x = g.room.spawn[0]; B.z = g.room.spawn[1]; B.y = 3.01; await wait(600)`);
  await p.keyboard.press('KeyE'); await wait(300); const e3 = await panels(); await p.keyboard.press('KeyE'); await wait(300); const e4 = await panels();
  C.eAwayOpensAndClosesTheBag = (e3.bag && !e4.bag) || { e3, e4 };

  C.foxFitHasASpace = await run(p, `const src = await (await fetch('engine/rooms/quest-fox.js')).text(); return /close: 'Close', fit: 'Fit ',/.test(src)`);
  C.robotsGoalOnTheSign = await run(p, `const R = g.room.robots, F = g.room.fox; R.s.accepted = true; const want = R.goal(); return (!!want && F.line() === want) || { want, line: F.line() }`);
  C.foxGoalStillFirst = await run(p, `const F = g.room.fox; F.s.accepted = true; const want = F.goal(); return (!!want && F.line() === want) || { want, line: F.line() }`);
} catch (e){ C.script = String(e).slice(0, 300); }
await finish(b, errs, C);
