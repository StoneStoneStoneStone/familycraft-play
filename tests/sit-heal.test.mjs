// Sitting heals 1 point each 6 s (bug hunt 2: the old check was true on every frame of a 0.1 s window, so 2-6 points came at once).
import { launch, run, wait, finish } from './hunt2-lib.mjs';
const { b, errs, open } = await launch(); const C = {};
try {
  const p = await open('game.html?debug&fresh');
  await run(p, 'P.hp = 2; g.hud.hearts(P.hp, P.maxHp); P.sit()');
  await wait(5000); const at5 = await run(p, 'return P.hp');
  await wait(2000); const at7 = await run(p, 'return P.hp');
  await wait(6000); const at13 = await run(p, 'return P.hp');
  C.noHealBefore6s = at5 === 2 || at5; C.onePointAt6s = at7 === 3 || at7; C.twoPointsAt12s = at13 === 4 || at13;
  // never past full
  await run(p, 'P.hp = P.maxHp; P.restT = 11.9'); await wait(600); C.neverPastFull = await run(p, 'return P.hp === P.maxHp');
} catch (e){ C.script = String(e).slice(0, 300); }
await finish(b, errs, C);
