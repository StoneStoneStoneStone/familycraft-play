// A wrong room code or an old join link must not stop the child's own island from saving (bug hunt 2: the "I am a guest" flag was
// set when the join started and never cleared when nobody answered, so nothing saved until Leave room).
// After 9 s with no host's world the join is dropped altogether (own island: saves, crops, critters as usual); Join again works.
import { launch, run, go, wait, finish } from './hunt2-lib.mjs';
const { b, errs, open } = await launch(); const C = {};
try {
  const G = await open('game.html?debug&fresh&net=wifi'); await run(G, 'g.save()');
  await go(G, 'game.html?debug&net=wifi&join=QQQQ');
  C.guestWhileJoining = await run(G, `return (N.status === 'joining' && g.guest === true) || [N.status, g.guest]`);
  await wait(9800);
  C.ownIslandAfterNoHost = await run(G, `return (N.status === 'nohost' && g.guest === false && !N.shared && !N.guest && !N.on) || [N.status, g.guest, N.shared, N.guest, N.on]`);
  const s0 = await G.evaluate(() => localStorage.getItem('fc-save2-home'));
  const cell = await run(G, `const V = await import('./engine/world/voxel.js'); for (let x = 40; x < 70; x++) for (let z = 40; z < 70; z++) if (!(W.lock && W.lock(x, z)) && W.top(x, z) > 1 && W.top(x, z) + 2 < W.H){ const y = W.top(x, z); W.set(x, y, z, V.BLOCK.planks); g.saveSoon(); return { x, y, z }; }`);
  await wait(2600); const s1 = await G.evaluate(() => localStorage.getItem('fc-save2-home'));
  C.savesAgain = s0 !== s1;
  await go(G, 'game.html?debug&net=wifi'); C.blockThereNextTime = await run(G, `return W.get(${cell.x}, ${cell.y}, ${cell.z}) !== 0`);

  // a host who turns up after "nobody is hosting" does not pull the child in; pressing Join again does, and from then on the own save is not written
  const A = await open('game.html?debug&fresh&net=wifi'); await run(A, 'await N.make()'); const code = await run(A, 'return N.code');
  await run(A, `N.send({ k: 'hello' })`); await wait(1500);
  C.aLateHostDoesNotPullIn = await run(G, `return (N.status !== 'together' && !g.guest && !N.on) || [N.status, g.guest, N.on]`);
  const own = await G.evaluate(() => localStorage.getItem('fc-save2-home'));
  await run(G, `N.join('${code}')`); await wait(3500);
  const st = await run(G, 'return [N.status, g.guest, !!N.shared]'); C.joinAgainWorks = (st[0] === 'together' && st[1] === true && st[2] === true) || st;
  await run(G, `const V = await import('./engine/world/voxel.js'); W.set(${cell.x}, ${cell.y} + 1, ${cell.z}, V.BLOCK.planks); g.saveSoon()`); await wait(2600);
  C.guestSaveUntouchedOnceIn = (await G.evaluate(() => localStorage.getItem('fc-save2-home'))) === own;
  // a bad repeat snapshot is ignored: the guest stays a guest (it used to be un-guested with the host's world in memory, and the next save wrote that over its own island)
  await run(G, `N.recv({ k: 'snap', f: N.hostId, room: g.room.id, saveVer: g.room.saveVer, N: W.N, world: [1, 2, 3] })`); await run(G, 'g.save()'); await wait(300);
  const st2 = await run(G, 'return [N.status, g.guest, !!N.shared]'); C.badRepeatSnapshotIgnored = (st2[1] === true && st2[2] === true) || st2;
  C.ownSaveStillUntouched = (await G.evaluate(() => localStorage.getItem('fc-save2-home'))) === own;
  await G.close();   // pages that are done are closed: six 3D pages at once were too much for one machine
  // two Joins pressed one after the other: the older one is dropped whole, its 9 s timer never closes the newer room (GPT review 2)
  const H = await open('game.html?debug&fresh&net=wifi'); await run(H, 'g.save()');
  await run(H, `N.join('ZZZY'); N.join('${code}'); await wait(3500)`);
  const two = await run(H, 'return [N.status, N.code, !!N.shared]'); C.newerJoinWins = (two[0] === 'together' && two[1] === code && two[2]) || two;
  await wait(7000); const two2 = await run(H, 'return [N.status, !!N.shared, g.guest]'); C.olderJoinTimerLeavesItAlone = (two2[0] === 'together' && two2[1] && two2[2] === true) || two2;
  await H.close();
  // a first snapshot that breaks half way (good world, broken rest) never becomes the child's own island: the page goes back to its own save (GPT review 2)
  const K = await open('game.html?debug&fresh&net=wifi'); await run(K, 'g.save()'); const mine = await K.evaluate(() => localStorage.getItem('fc-save2-home'));
  const snap = await run(A, `const V = await import('./engine/world/voxel.js'); for (let x = 30; x < 70; x++){ const y = W.top(x, 60); if (y > 1 && y + 2 < W.H){ const lk = W.lock; W.lock = null; W.set(x, y, 60, V.BLOCK.brick); W.lock = lk; break; } } const s = N.snapshot(); s.f = N.id; s.stars = 7; return s`);
  await run(K, `N.join('ZZZX'); await wait(1500)`);
  await Promise.all([K.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => 'no reload'), K.evaluate(m => { window.__g.net.recv(m); }, snap)]);
  await (await import('./hunt2-lib.mjs')).ready(K); await wait(2500);
  const k = await run(K, 'return [g.guest === true, !!N.shared, N.on]'); C.brokenSnapshotGoesBackToOwnIsland = (!k[0] && !k[1] && !k[2]) || k;
  await run(K, 'g.save()'); const mine2 = await K.evaluate(() => JSON.parse(localStorage.getItem('fc-save2-home')).world.join());
  C.ownIslandNotOverwritten = mine2 === JSON.parse(mine).world.join();
  await K.close();
  // the first snapshot loads the host's world and then something after it breaks (GPT review 3): still back to the own island, never saved over
  const K2 = await open('game.html?debug&fresh&net=wifi'); await run(K2, 'g.save()'); const mine3 = JSON.parse(await K2.evaluate(() => localStorage.getItem('fc-save2-home'))).world.join();
  const good = await run(A, `const s = N.snapshot(); s.f = N.id; return s`);
  await run(K2, `N.join('ZZZW'); await wait(1500); P.spawn = () => { throw new Error('test: spawn broke') }`);
  await Promise.all([K2.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => 'no reload'), K2.evaluate(m => { window.__g.net.recv(m); }, good)]);
  await (await import('./hunt2-lib.mjs')).ready(K2); await wait(2500); await run(K2, 'g.save()');
  const k2 = await run(K2, 'return [g.guest === true, !!N.shared, N.on]');
  C.breakAfterWorldLoadGoesBackToo = (!k2[0] && !k2[1] && !k2[2] && JSON.parse(await K2.evaluate(() => localStorage.getItem('fc-save2-home'))).world.join() === mine3) || k2;
  await K2.close(); await A.close();
  // loot staged by the mine and the dungeon survives a join that finds no host and the saves made after it (GPT review 3: the next home save dropped it)
  const S = await open('game.html?debug&fresh&net=wifi'); await run(S, 'g.save()');
  await S.evaluate(() => { const s = JSON.parse(localStorage.getItem('fc-save2-home')); s.mineLoot = { iron: 2 }; s.dungeonBag = { rope: 3 }; localStorage.setItem('fc-save2-home', JSON.stringify(s)); window.__g.save = () => {}; });
  await go(S, 'game.html?debug&net=wifi&join=QQQR'); const b0 = await run(S, `return [I.count('iron'), I.count('rope')]`);
  await wait(9800); await run(S, 'g.save()'); const kept = await S.evaluate(() => { const s = JSON.parse(localStorage.getItem('fc-save2-home')); return [s.mineLoot?.iron, s.dungeonBag?.rope]; });
  C.stagedLootKeptAfterNoHost = (kept[0] === 2 && kept[1] === 3) || kept;
  await go(S, 'game.html?debug&net=wifi'); const b1 = await run(S, `return [I.count('iron'), I.count('rope')]`);
  C.stagedLootArrivesAtHomeAlone = (b1[0] - b0[0] === 2 && b1[1] - b0[1] === 3) || { b0, b1 };
} catch (e){ C.script = String(e).slice(0, 300); }
await finish(b, errs, C);
