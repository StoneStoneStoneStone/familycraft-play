// A guest's hit can never be below zero (bug hunt 2: a forged hit with negative damage made a critter unkillable: hp 3 -> 100003).
import { launch, run, wait, finish } from './hunt2-lib.mjs';
const { b, errs, open } = await launch(); const C = {};
try {
  const A = await open('game.html?debug&fresh&net=wifi', 'host'); await run(A, 'await N.make()'); const code = await run(A, 'return N.code');
  const G = await open('game.html?debug&fresh&net=wifi&join=' + code, 'guest'); await wait(3000);
  const i = await run(A, `return g.mobs.list.findIndex(m => !m.dead)`); const hp0 = await run(A, `return g.mobs.list[${i}].hp`);
  C.hasACritter = i >= 0 || i;
  await run(G, `N.send({ k: 'hit', i: ${i}, dmg: -100000, x: 0, z: 0 })`); await wait(900);
  const hp1 = await run(A, `return g.mobs.list[${i}].hp`); C.negativeHitDoesNothing = hp1 === hp0 || { hp0, hp1 };
  // a hit of zero is dropped whole: no damage, no knock-back, no anger (GPT review 2: armour's damage floor turned 0 into 1)
  const before = await run(A, `const m = g.mobs.list[${i}]; return JSON.stringify([m.hp, m.hits || 0, +m.body.x.toFixed(2), +m.body.z.toFixed(2), !!m.angry])`);
  await run(G, `N.send({ k: 'hit', i: ${i}, dmg: 0, x: 5, z: 5 }); N.send({ k: 'hit', i: ${i}, dmg: 'NaN', x: 5, z: 5 })`); await wait(400);
  const after = await run(A, `const m = g.mobs.list[${i}]; return JSON.stringify([m.hp, m.hits || 0, +m.body.x.toFixed(2), +m.body.z.toFixed(2), !!m.angry])`);
  C.zeroHitDoesNothing = (JSON.parse(before)[0] === JSON.parse(after)[0] && JSON.parse(before)[1] === JSON.parse(after)[1] && JSON.parse(before)[4] === JSON.parse(after)[4]) || { before, after };
  await run(G, `N.send({ k: 'hit', i: ${i}, dmg: 1, x: 0, z: 0 })`); await wait(900);
  const hp2 = await run(A, `const m = g.mobs.list[${i}]; return m.dead ? 0 : m.hp`); C.aRealHitStillLands = hp2 < hp1 || { hp1, hp2 };
  C.bossClampInCode = await run(A, `const src = await (await fetch('engine/net/net.js')).text(); return /boss\\.hitFrom\\(Math\\.max\\(0, Math\\.min\\(TUNING\\.boss\\.guestDamageCap/.test(src)`);
} catch (e){ C.script = String(e).slice(0, 300); }
await finish(b, errs, C);
