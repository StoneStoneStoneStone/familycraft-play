// Economy fix (owner 2026-12-20): every player who helped beat a mini-boss gets its coins, not only the host's last hit.
// Helped = hit it within bossAssistSec and stands within bossAssistRange cells when it falls. A forged coins message is ignored.
import { launch, run, wait, finish } from './hunt2-lib.mjs';
const { b, errs, open } = await launch(); const C = {};
try {
  const A = await open('game.html?debug&fresh&net=wifi', 'host'); await run(A, 'await N.make()'); const code = await run(A, 'return N.code');
  const G = await open('game.html?debug&fresh&net=wifi&join=' + code, 'guest'); await wait(3500);
  C.joined = await run(G, `return N.shared === true || N.shared`);
  const T = await run(A, `const { TUNING } = await import('./engine/data/tuning.js'); return TUNING.zone`);
  const bosses = await run(A, `return g.mobs.list.map((m, i) => m.boss && !m.dead ? i : -1).filter(i => i >= 0)`);
  C.fourBosses = bosses.length === 4 || bosses;
  const coins = async () => ({ a: await run(A, 'return g.coins.get()'), g: await run(G, 'return g.coins.get()') });
  // stand a player by a mob (host side coords are the same on both screens); keep the mob still
  const by = async (page, i, dx = 1) => { const at = await run(A, `const m = g.mobs.list[${i}]; m.speedK = 0; return [m.body.x, m.body.y, m.body.z]`);
    await run(page, `B.x = ${at[0] + dx}; B.z = ${at[2]}; B.y = ${at[1]} + .3; B.vy = 0`); };
  const far = async (page, i) => { await run(page, `const S = g.room.spawn; B.x = S[0]; B.z = S[1]; B.y = W.top(...W.cellOf(S[0], 0, S[1]).filter((_, k) => k !== 1)) + .01; B.vy = 0`);
    return run(A, `const m = g.mobs.list[${i}], p = ${page === A ? 'P.body' : '[...N.remotes.values()][0].pos'}; return Math.hypot(p.x - m.body.x, p.z - m.body.z)`); };
  const guestKill = async i => { for (let k = 0; k < 40; k++){ const dead = await run(A, `return g.mobs.list[${i}].dead`); if (dead) return true;
      const at = await run(A, `const m = g.mobs.list[${i}]; return [m.body.x, m.body.z]`); await run(G, `N.send({ k: 'hit', i: ${i}, dmg: 1, x: ${at[0] + 1}, z: ${at[1]} })`); await wait(250); } return false; };

  // 1. the guest beats boss 1 alone, the host is far away and never hit it: guest +bossCoins, host nothing
  const i1 = bosses[0]; await by(G, i1); const dA1 = await far(A, i1); await wait(1500); const c0 = await coins();
  C.hostIsFar = dA1 > T.bossAssistRange || dA1;
  C.guestKilledBoss1 = await guestKill(i1); await wait(1200); const c1 = await coins();
  C.guestAloneGetsCoins = (c1.g - c0.g === T.bossCoins) || { c0, c1 };
  C.farHostWhoDidNotHelpGetsNone = (c1.a === c0.a) || { c0, c1 };

  // 2. both hit boss 2 and stand by it: both get the coins
  const i2 = bosses[1]; await by(A, i2, -1); await by(G, i2, 1); await wait(1500);
  await run(A, `const m = g.mobs.list[${i2}]; g.mobs.hit(m, 1, P.body)`);
  const c2 = await coins(); C.guestKilledBoss2 = await guestKill(i2); await wait(1200); const c3 = await coins();
  C.bothHelpersGetCoins = (c3.a - c2.a === T.bossCoins && c3.g - c2.g === T.bossCoins) || { c2, c3 };

  // 3. the host hits boss 3 and walks away before the guest finishes it: the host gets nothing (out of range), the guest does
  const i3 = bosses[2]; await by(A, i3, -1); await by(G, i3, 1); await wait(1200);
  await run(A, `const m = g.mobs.list[${i3}]; g.mobs.hit(m, 1, P.body)`); const dA3 = await far(A, i3); await wait(800);
  const c4 = await coins(); C.guestKilledBoss3 = await guestKill(i3); await wait(1200); const c5 = await coins();
  C.helperWhoLeftGetsNone = (dA3 > T.bossAssistRange && c5.a === c4.a && c5.g - c4.g === T.bossCoins) || { dA3, c4, c5 };

  // 4. the host alone (solo-style local kill) still gets its coins
  const i4 = bosses[3]; await by(A, i4, -1); await far(G, i4); await wait(1200); const c6 = await coins();
  await run(A, `const m = g.mobs.list[${i4}]; for (let k = 0; k < 30 && !m.dead; k++) g.mobs.hit(m, 1, P.body)`); await wait(1200); const c7 = await coins();
  C.hostAloneGetsCoins = (c7.a - c6.a === T.bossCoins && c7.g === c6.g) || { c6, c7 };

  // 5. a guest's hit message from far away earns no share (boss 1 is back after its respawn? use a live critter boss if any, else skip by forcing one back)
  const i5 = bosses[0]; await run(A, `const m = g.mobs.list[${i5}]; if (m.dead) g.mobs.revive(m); m.hp = m.maxHp; m.dead = false; m.helpers = null; m.speedK = 0`); await wait(600);
  const dG5 = await far(G, i5); await by(A, i5, -1); await wait(1500); const c10 = await coins();
  const at5 = await run(A, `const m = g.mobs.list[${i5}]; return [m.body.x, m.body.z]`);
  await run(G, `N.send({ k: 'hit', i: ${i5}, dmg: 1, x: ${at5[0] + 1}, z: ${at5[1]} })`); await wait(500);
  await run(A, `const m = g.mobs.list[${i5}]; for (let k = 0; k < 30 && !m.dead; k++) g.mobs.hit(m, 1, P.body)`); await wait(1200); const c11 = await coins();
  C.farGuestHitEarnsNothing = (dG5 > 6 && c11.g === c10.g && c11.a - c10.a === T.bossCoins) || { dG5, c10, c11 };
  // 6. forged: a guest cannot pay itself or the host by sending coins messages
  const c8 = await coins(); const hostId = await run(A, 'return N.id'), guestId = await run(G, 'return N.id');
  await run(G, `N.send({ k: 'coins', to: '${hostId}', n: 5, why: 'miniboss_moss' })`); await wait(600);
  await run(A, `N.recv({ k: 'coins', f: 'someone', to: N.id, n: 5, why: 'miniboss_moss' })`);
  await run(G, `N.recv({ k: 'coins', f: 'someone', to: N.id, n: 5, why: 'miniboss_moss' }); N.recv({ k: 'coins', f: N.hostId, to: N.id, n: 999, why: 'shop_refund', uid: 'x1' })`); await wait(300);
  const c9 = await coins(); C.forgedCoinsIgnored = (c9.a === c8.a && c9.g === c8.g) || { c8, c9 };
  C.hostPayIsCapped = await run(G, `const c = g.coins.get(); N.recv({ k: 'coins', f: N.hostId, to: N.id, n: 999, why: 'miniboss_moss', uid: 'award-1' }); return (g.coins.get() - c) === ${T.bossCoins} || g.coins.get() - c`);
  C.sameAwardPaysOnce = await run(G, `const c = g.coins.get(); N.recv({ k: 'coins', f: N.hostId, to: N.id, n: 5, why: 'miniboss_moss', uid: 'award-1' }); N.recv({ k: 'coins', f: N.hostId, to: N.id, n: 5, why: 'miniboss_moss' }); return g.coins.get() === c || g.coins.get() - c`);
} catch (e){ C.ran = String(e).slice(0, 300); }
await finish(b, errs, C);
