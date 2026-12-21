// Friends follow into the mine (account 2 job 1, 2026-12-20): the host leads, the guest comes along through the host's link and plays in the
// HOST's mine (its dug cells, lights, drops and Coal Bats, in the host's order); digging shows on both sides; leaving brings both home;
// the guest's own mine save is left exactly as it was. Needs the local server (BASE, default http://127.0.0.1:8901/).
import { launch, run, wait, finish, ready } from './hunt2-lib.mjs';
const { b, errs, open } = await launch(); const C = {};
const inMine = async p => { await p.waitForFunction(() => window.__g?.room?.id === 'mine' && !document.getElementById('load'), { timeout: 90000, polling: 250 }); await ready(p); };
const inHome = async p => { await p.waitForFunction(() => window.__g?.room?.id === 'home' && !document.getElementById('load'), { timeout: 90000, polling: 250 }); await ready(p); };
try {
  const A = await open('game.html?debug&fresh&net=wifi', 'host'); await run(A, 'await N.make()'); const code = await run(A, 'return N.code');
  const G = await open('game.html?debug&fresh&net=wifi&join=' + code, 'guest'); await wait(3500);
  C.together = await run(G, `return N.shared === true || N.status`);
  // two coal pockets on floor 1 (from the fixed map): the host's save has dug the first, the guest's own save the second
  const cells = await run(A, `const { mineLayout, MINE } = await import('./engine/rooms/mine-layout.js'); const { TUNING } = await import('./engine/data/tuning.js'); const T = TUNING.mine;
    const L = mineLayout(MINE.fixedKey, [1, 2], { coal: [T.coalF1, T.coalF2], bats: [T.batsF1, T.batsF2] }), out = [];
    for (let y = 0; y < L.height && out.length < 5; y++) for (let z = 0; z < L.size && out.length < 5; z++) for (let x = 0; x < L.size && out.length < 5; x++) if (L.cellAt(x, y, z) === 'coal_ore') out.push([x, y, z]);
    return out`);
  const key = c => c.join(','), [c1, c2, c3] = cells, today = await run(A, `return (await import('./engine/rooms/mine-layout.js')).bangkokDate()`);
  /* different histories: the host beat bat 1:0 today and dug c1; the guest dug c2 and beat nothing */
  await run(A, `localStorage.setItem('fc-mine-v1', JSON.stringify({ dug: { '${key(c1)}': '${today}' }, lit: [], bats: { date: '${today}', k: ['1:0'] } }))`);
  const guestSave = JSON.stringify({ dug: { [key(c2)]: today }, lit: [], sig: null });
  await run(G, `localStorage.setItem('fc-mine-v1', ${JSON.stringify(guestSave)})`);
  // the host goes down the ladder; the guest follows
  await run(A, `const { leadTravel } = await import('./engine/rooms/dungeon/travel.js'); leadTravel(g, 'mine')`);
  await inMine(A); await inMine(G); await wait(4000);
  C.bothInMine = (await run(A, `return g.room.id`)) === 'mine' && (await run(G, `return g.room.id`)) === 'mine';
  C.guestShared = await run(G, `return (N.shared === true && N.host === false) || { shared: N.shared, status: N.status }`);
  const cell = (p, c) => run(p, `return W.get(${c.join(',')})`);
  C.guestSeesHostDug = (await cell(G, c1)) === 0 || await cell(G, c1);
  C.guestOwnDugNotShown = (await cell(G, c2)) !== 0 || 'guest saw its own dug cell';
  C.sameOre = (await run(A, `return W.save().join()`)) === (await run(G, `return W.save().join()`));
  const bats = p => run(p, `return g.mobs.list.filter(m => m.kind === 'coalbat').map(m => m.spawn.join(':') + (m.dead ? 'x' : '')).join()`);
  const ba = await bats(A), bg = await bats(G); C.sameBatsSameOrder = (ba.length > 0 && ba === bg) || { host: ba, guest: bg };
  C.firstTimeGuestHasNoHomeSave = await run(G, `return !localStorage.getItem('fc-save2-home') || 'has one'`);
  // the lift: the guest's is off until the host puts a battery in; then it is on for everyone; the guest cannot spend one
  C.guestLiftOffAtFirst = await run(G, `return (g.room.lift && g.room.lift.guest && !g.room.lift.on) || { lift: !!g.room.lift, on: g.room.lift?.on }`);
  await run(G, `I.add('battery_small', 1); g.room.lift.btn.hidden = false; g.room.lift.putBattery(); await wait(300)`);
  C.guestCannotSpendBattery = await run(G, `return (I.count('battery_small') === 1 && !g.room.lift.on) || { n: I.count('battery_small'), on: g.room.lift.on }`);
  await run(G, `I.remove('battery_small', 1)`);
  await run(A, `I.add('battery_small', 1); const L = g.room.lift; L.startBag = g.room.startBag; g.player.body.x = L.panelP.x; g.player.body.z = L.panelP.z; L.btn.hidden = false; L.putBattery();   /* the button only works standing at the panel */ await wait(1500)`);
  C.hostBatteryLightsGuestLift = await run(G, `return g.room.lift.on === true || g.room.lift.st`);
  // an angry bat next to the guest in the host's game bites the guest
  const bitten = await (async () => { const pos = await run(G, `return [B.x, B.y, B.z]`);
    const hp0 = await run(G, `P.safe = 0; return P.hp`);
    await run(A, `const m = g.mobs.list.find(m => m.kind === 'coalbat' && !m.dead); if (!m) return; m.angry = 5; for (let i = 0; i < 20; i++){ m.body.x = ${pos[0]}; m.body.y = ${pos[1]}; m.body.z = ${pos[2]}; await wait(100); }`);
    await wait(800); const hp1 = await run(G, `return P.hp`); return hp1 < hp0 || { hp0, hp1 }; })();
  C.angryBatBitesGuest = bitten;
  // a real dig: the guest breaks a coal pocket with the pickaxe; the lump flies to the guest only, and goes home with it
  const c4 = cells[3] || null;
  if (c4){ await run(G, `const { BLOCKS } = await import('./engine/world/voxel.js'); const b = BLOCKS[W.get(${c4.join(',')})]; B.x = W.wx(${c4[0]}); B.z = W.wx(${c4[2]} + 1); B.y = ${c4[1]} + .01;
      const k = I.slots.findIndex(s => s && s.id === 'pickaxe'); if (k >= 0) I.select(k); await wait(800); P.breakBlock({ x: ${c4[0]}, y: ${c4[1]}, z: ${c4[2]} }, b, true); await wait(2500)`);
    C.digLumpGoesToDigger = await run(A, `return !g.drops.list.some(d => (d.id === 'coal' || d.id === 'coal_ore') && !d.to) || g.drops.list.map(d => [d.id, d.to])`);
    C.guestGotCoal = await run(G, `return I.count('coal_ore') + I.count('coal') >= 1 || 0`);
    // both dig the same coal at the same moment: the host decides, so only one lump comes out in all
    const c5 = cells[4];
    if (c5){ const before = (await run(A, `return I.count('coal_ore')`)) + (await run(G, `return I.count('coal_ore')`));
      await run(G, `B.x = W.wx(${c5[0]}); B.z = W.wx(${c5[2]} + 1); B.y = ${c5[1]} + .01; await wait(800)`);
      await Promise.all([run(G, `const { BLOCKS } = await import('./engine/world/voxel.js'); P.breakBlock({ x: ${c5[0]}, y: ${c5[1]}, z: ${c5[2]} }, BLOCKS[W.get(${c5.join(',')})], true)`),
        run(A, `const { BLOCKS } = await import('./engine/world/voxel.js'); B.x = W.wx(${c5[0]}); B.z = W.wx(${c5[2]} + 1); B.y = ${c5[1]} + .01; P.breakBlock({ x: ${c5[0]}, y: ${c5[1]}, z: ${c5[2]} }, BLOCKS[W.get(${c5.join(',')})], true)`)]);
      await wait(3000); const after = (await run(A, `return I.count('coal_ore')`)) + (await run(G, `return I.count('coal_ore')`));
      C.sameDigOneLump = after - before === 1 || { before, after }; }
    await run(G, `g.room.stage(g)`);
    C.guestCoalStagedForHome = await run(G, `const s = JSON.parse(localStorage.getItem('fc-save2-home') || '{}'); return ((s.mineLoot?.coal_ore || 0) + (s.mineLoot?.coal || 0) >= 1) || s`); }
  // digging on one side shows on the other
  await run(A, `W.set(${c3.join(',')}, 0); g.bus.emit('block_break', { x: ${c3[0]}, y: ${c3[1]}, z: ${c3[2]}, b: 0, was: 0 }); await wait(1500)`);
  C.hostDigShowsOnGuest = (await cell(G, c3)) === 0 || await cell(G, c3);
  /* a plain block change from the guest is refused by the host; its dig request is what counts */
  await run(G, `W.set(${c2.join(',')}, 0); g.bus.emit('block_break', { x: ${c2[0]}, y: ${c2[1]}, z: ${c2[2]}, b: 0, was: 0 }); await wait(1200)`);
  C.hostRefusesPlainGuestBreak = (await cell(A, c2)) !== 0 || 'host took a plain break';
  await run(G, `const { BLOCKS } = await import('./engine/world/voxel.js'); W.set(${c2.join(',')}, await (async () => 0)()); B.x = W.wx(${c2[0]}); B.z = W.wx(${c2[2]} + 1); B.y = ${c2[1]} + .01; await wait(800);
    P.breakBlock({ x: ${c2[0]}, y: ${c2[1]}, z: ${c2[2]} }, BLOCKS[${await cell(A, c2)}], true); await wait(1500)`);
  C.guestDigShowsOnHost = (await cell(A, c2)) === 0 || await cell(A, c2);
  // a third player joins: the guest's mine is not rolled back to the host's older snapshot
  const L3 = await open('game.html?debug&fresh&net=wifi&join=' + code, 'late'); await wait(5000);
  C.lateJoinNoRollback = (await cell(G, c2)) === 0 || await cell(G, c2);
  await L3.close();
  C.hostRemembersGuestDig = await run(A, `return '${key(c2)}' in JSON.parse(localStorage.getItem('fc-mine-v1')).dug || localStorage.getItem('fc-mine-v1')`);
  // the guest's own mine save is untouched
  C.guestOwnMineSaveKept = await run(G, `const s = JSON.parse(localStorage.getItem('fc-mine-v1') || '{}'); return (Object.keys(s.dug || {}).join() === '${key(c2)}') || s`);
  // the host leaves by the ladder: both go home
  await run(A, `g.room.leave(g)`);
  await inHome(A); await inHome(G); await wait(2500);
  C.bothBackHome = (await run(A, `return g.room.id`)) === 'home' && (await run(G, `return g.room.id`)) === 'home';
  C.stillTogether = await run(G, `return N.shared === true || N.status`);
} catch (e){ C.ran = String(e).slice(0, 300); }
await finish(b, errs, C);
