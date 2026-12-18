// Crop harvest Task 4: shaking apple trees (engine/world/fruit-trees.js). One page for the island checks, then host A + guest B (+ late guest C)
// for raceOnce and lateJoin. Start with `PORT=8819 HOST=127.0.0.1 node serve.mjs`, then run
// URL='http://127.0.0.1:8819/game.html?debug&fresh&skin=c' node tests/fruit-trees.test.mjs
import assert from 'node:assert/strict';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';

const URL0 = process.env.URL || 'http://127.0.0.1:8819/game.html?debug&fresh&skin=c';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const errs = [], W = ms => new Promise(r => setTimeout(r, ms));
async function open(){ const ctx = await b.createBrowserContext(), p = await ctx.newPage(); await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 1 });
  p.on('pageerror', e => errs.push(String(e)));
  await p.goto(URL0, { waitUntil: 'load', timeout: 120000 });
  await p.waitForFunction(() => window.__g?.player?.model && window.__g?.roomTime > 0, { timeout: 120000 }); await W(1500); return p; }
const run = (p, code) => p.evaluate(new Function('return (async()=>{const g=window.__g, N=g.net, P=g.player, Wd=g.world, R=g.room; const wait=ms=>new Promise(r=>setTimeout(r,ms)); ' + code + '})()'));
/* helpers on every page: the fruit trees, a count of fruit blocks in a crown, standing next to a trunk */
const HELP = `const { BLOCK, BLOCKS } = await import(new URL('engine/world/voxel.js', location.href).href); window.BLOCK = BLOCK; window.BLOCKS = BLOCKS;
  window.FT = () => g.room.fruitTrees;
  window.fruitIn = id => { const T = FT(), [x, z] = T.trees[id], t = T.top(id); let n = 0; for (let y = t - 2; y <= t + 1; y++) for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) if (Wd.get(x + dx, y, z + dz) === BLOCK.fruit_leaves) n++; return n; };
  window.trunk = id => { const T = FT(), [x, z] = T.trees[id]; return [x, T.base(id) + 1, z]; };
  window.standBy = id => { const T = FT(), [x, z] = T.trees[id], y0 = T.base(id); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ if (Wd.get(x + dx, y0, z + dz) || Wd.get(x + dx, y0 + 1, z + dz)) continue;
    const c = Wd.center(x + dx, y0, z + dz); P.body.x = c.x; P.body.y = y0; P.body.z = c.z; P.body.vx = P.body.vz = P.body.vy = 0; P.face = Math.atan2(-dx, -dz); return true; } return false; };
  window.spy = () => { window.spawned = []; if (!g.drops.__spy){ const sp0 = g.drops.spawn.bind(g.drops); g.drops.spawn = (id, x, y, z, o = {}) => { window.spawned?.push([id, o.n, o.to]); return sp0(id, x, y, z, o); }; g.drops.__spy = 1; } };
  window.said = []; if (!g.hud.__spy){ const s0 = g.hud.say.bind(g.hud); g.hud.say = (t, ...a) => { window.said.push(t); return s0(t, ...a); }; g.hud.__spy = 1; }
  g.mobs.list.forEach(m => { g.mobs.kill?.(m); m.wait = 1e9; }); P.aim = () => {};`;
const C = {}, D = {};
try {
  const A = await open(); await run(A, HELP);

  // idsStable: every block that existed keeps its number; fruit_leaves is appended at the end
  const OLD = ['air', 'grass', 'soil', 'stone', 'log', 'planks', 'leaves', 'sand', 'brick', 'gold', 'bedrock', 'bed', 'farmland', 'farmwet', 'iron_ore', 'copper_ore', 'silver_ore', 'diamond_ore',
    'packed_trail', 'ochre_clay', 'moss_turf', 'pebble_bed', 'basalt', 'shell_limestone', 'chalk_sand', 'ripple_sand', 'boat_deck', 'coal_ore', 'lava', 'hay',
    'torch', 'lantern', 'campfire', 'candle', 'mine_rock', 'mine_floor', 'rubble',
    'door_lc0', 'door_lc1', 'door_lc2', 'door_lc3', 'door_lo0', 'door_lo1', 'door_lo2', 'door_lo3',
    'door_uc0', 'door_uc1', 'door_uc2', 'door_uc3', 'door_uo0', 'door_uo1', 'door_uo2', 'door_uo3',
    'gate_c0', 'gate_c1', 'gate_c2', 'gate_c3', 'gate_o0', 'gate_o1', 'gate_o2', 'gate_o3', 'window_0', 'window_1', 'fence'];
  const ids = JSON.parse(await run(A, `return JSON.stringify(BLOCKS.map(b => b.id))`));
  D.ids = ids.slice(OLD.length).join(',');
  C.idsStable = ids.length === OLD.length + 1 && OLD.every((id, i) => ids[i] === id) && ids.at(-1) === 'fruit_leaves'
    && await run(A, `const f = BLOCKS[BLOCK.fruit_leaves], l = BLOCKS[BLOCK.leaves]; return f.hard === l.hard && f.tool === l.tool && f.drop === l.drop && f.solid`);

  // migrate: a fresh island has 3 ripe apple trees; an old island (no flag) gets them once; reloading the saved island converts nothing again
  const fresh = JSON.parse(await run(A, `const T = FT(); return JSON.stringify({ n: T?.trees.length, ripe: T?.state.map(s => s.r), fruit: T?.trees.map((t, i) => fruitIn(i)), flag: R.save(g).fruitTreesV1 })`));
  D.fresh = JSON.stringify(fresh);
  const mig = JSON.parse(await run(A, `const T = FT(); for (let i = 0; i < T.trees.length; i++) T.setFruit(i, false);   /* the island as saved before apple trees */
    const old = R.save(g); delete old.fruitTreesV1; delete old.fruitTrees; R.setupFruit(g, old);
    const a = FT().trees.map((t, i) => fruitIn(i)), saved = JSON.parse(JSON.stringify(R.save(g)));
    FT().shake(0, N.id); const bare = fruitIn(0); R.setupFruit(g, JSON.parse(JSON.stringify(R.save(g))));   /* reload: tree 0 stays bare */
    const b2 = FT().trees.map((t, i) => fruitIn(i));
    /* a felled apple tree is skipped by the migration and grows back with fruit */
    const T2 = FT(), [x, z, h] = T2.trees[1], y0 = T2.base(1), logs = []; for (let y = y0; y < T2.top(1); y++){ logs.push(y); Wd.set(x, y, z, 0); } R.regrow.felled(x, y0, z);   /* as block_break does on the host */
    const old2 = R.save(g); delete old2.fruitTreesV1; delete old2.fruitTrees; R.setupFruit(g, old2); const felledRipe = FT().ripe(1), same = FT().trees[1].join() === [x, z, h].join();
    for (let k = 0; k < 2; k++){ R.regrow.dusk(); R.regrow.dawn(); R.regrow.grow(() => false); } const grown = [FT().ripe(1), fruitIn(1), Wd.get(x, y0 + 2, z) === BLOCK.log];
    return JSON.stringify({ a, flag: saved.fruitTreesV1, bare, b2, felledRipe, same, grown })`));
  D.migrate = JSON.stringify(mig);
  C.migrate = fresh.n === 3 && fresh.ripe.every(r => r === 1) && fresh.fruit.every(n => n >= 3) && fresh.flag === 1
    && mig.a.every(n => n >= 3) && mig.flag === 1 && mig.bare === 0 && mig.b2[0] === 0 && mig.b2[1] >= 3 && mig.b2[2] >= 3 && mig.felledRipe === false && mig.same === true && mig.grown[0] === true && mig.grown[1] >= 3 && mig.grown[2] === true;

  // shake: tree 2, through the main button (a shovel held): 3 apples addressed to me, the crown back to plain leaves
  const sh = JSON.parse(await run(A, `const { harvestAction } = await import(new URL('engine/world/harvest.js', location.href).href);
    const I = g.inv; I.slots[0] = { id: 'shovel', n: 1, u: 99 }; I.select(0); standBy(2); const [x, y, z] = trunk(2); P.target = { x, y, z, n: [1, 0, 0] };
    const kind = harvestAction(P).kind; g.hud.mainButton?.(); const face = document.getElementById('bMine')?.dataset.kind;
    await wait(2500); for (const d of g.drops.list.filter(d => d.id === 'apple')) g.drops.remove(d.uid);   /* the migrate step's tree-0 apples can still be flying in on a slow game clock: only this shake's apples count */
    spy(); const leaves0 = fruitIn(2), old = new Set(g.drops.list.map(d => d.uid)); const a0 = g.inv.count('apple'); P.action = null; P.use();
    /* the apples fall, bounce and roll in sight before they fly in: sample them every 50 ms */
    const t0 = performance.now(), seen = { firstSpawn: null, landed: 0, gone: null, minDrop: 9 }; let ys = {};
    while (performance.now() - t0 < 3500){ const ap = g.drops.list.filter(d => d.id === 'apple' && d.to === N.id && !old.has(d.uid)), ms = performance.now() - t0;
      if (ap.length && seen.firstSpawn === null) seen.firstSpawn = ms;
      for (const d of ap){ ys[d.uid] = Math.max(ys[d.uid] ?? -9, d.body.y); if (d.landT != null && !d.pull) seen.landed++; if (d.landT != null) seen.landT = Math.max(seen.landT || 0, d.landT); }
      if (seen.firstSpawn !== null && !ap.length && seen.gone === null) seen.gone = ms; await wait(50); }
    seen.fall = Math.min(...Object.values(ys).map(y => y - g.room.fruitTrees.base(2))); seen.got = g.inv.count('apple') - a0;
    return JSON.stringify({ kind, face, leaves0, spawned: window.spawned, after: fruitIn(2), ripe: FT().ripe(2), me: N.id, seen })`));
  D.shake = JSON.stringify(sh);
  C.shake = sh.kind === 'shake' && sh.face === 'hand' && sh.leaves0 >= 3 && sh.spawned.length === 3 && sh.spawned.every(s => s[0] === 'apple' && s[1] === 1 && s[2] === sh.me) && sh.after === 0 && sh.ripe === false;
  C.fallRoll = sh.seen.firstSpawn !== null && sh.seen.fall > 2.5 && sh.seen.landed > 0 && sh.seen.gone !== null && sh.seen.gone - sh.seen.firstSpawn >= 700 && sh.seen.got === 3;   /* seen falling from under the crown, lying on the ground, then taken (all 3) */

  // emptyHint: shaking the bare tree again gives nothing and says so (TH/EN words exist)
  const eh = JSON.parse(await run(A, `spy(); window.said = []; P.action = null; P.use(); await wait(1200);
    const { i18n } = await import(new URL('engine/core/i18n.js', location.href).href);
    return JSON.stringify({ spawned: window.spawned.length, said: window.said, want: g.t('tree_no_fruit', { n: 2 }), th: i18n.t('tree_no_fruit', { n: 2 }, 'th'), en: i18n.t('tree_no_fruit', { n: 2 }, 'en') })`));
  D.hint = JSON.stringify(eh);
  C.emptyHint = eh.spawned === 0 && eh.said.includes(eh.want) && eh.th !== 'tree_no_fruit' && eh.en !== 'tree_no_fruit' && eh.en.includes('2') && eh.th.includes('2');

  // regrow: two sunrises (the island clock crossing 6:00) bring the fruit back
  const rg = JSON.parse(await run(A, `const dawn = () => { R.lastHour = 5.9; g.day.h = 6.1; R.updateRegrow(g, .1); };
    dawn(); const one = [FT().ripe(2), fruitIn(2)]; dawn(); const two = [FT().ripe(2), fruitIn(2)]; return JSON.stringify({ one, two })`));
  D.regrow = JSON.stringify(rg);
  C.regrow = rg.one[0] === false && rg.one[1] === 0 && rg.two[0] === true && rg.two[1] >= 3;

  // axeStillChops: with the axe the trunk is not a shake; the dig breaks the log as before
  const ax = JSON.parse(await run(A, `const { harvestAction } = await import(new URL('engine/world/harvest.js', location.href).href);
    const I = g.inv; I.slots[0] = { id: 'axe', n: 1, u: 99 }; I.select(0); standBy(2); const [x, y, z] = trunk(2); P.target = { x, y, z, n: [1, 0, 0] };
    const kind = harvestAction(P).kind; let asked = 0; const r0 = g.reap.bind(g); g.reap = q => { asked++; return r0(q); };
    P.use(); P.breakBlock({ x, y, z, n: [1, 0, 0] }, BLOCKS[BLOCK.log], true); g.reap = r0; return JSON.stringify({ kind, asked, log: Wd.get(x, y, z) === BLOCK.log })`));
  D.axe = JSON.stringify(ax);
  C.axeStillChops = ax.kind === null && ax.asked === 0 && ax.log === false;

  // raceOnce: host A + guest B shake tree 0 in the same tick -> 3 apples in total
  const Bp = await open(); await run(Bp, HELP);
  const code = await run(A, `await N.make(); return N.code`); await run(Bp, `await N.join('${code}')`); await W(3500); await run(Bp, HELP);
  C.connected = (await run(A, `return N.status`)) === 'together' && (await run(Bp, `return N.status`)) === 'together';
  await run(A, `const T = FT(); T.state[0] = { r: 1, n: 0 }; const cells = T.setFruit(0, true); for (const [x, y, z, b] of cells) N.send({ k: 'blk', x, y, z, b }); N.send({ k: 'fruit', id: 0, r: 1 }); standBy(0);`);
  await run(Bp, `standBy(0);`); await W(1500);
  const bSees = await run(Bp, `return [FT().ripe(0), fruitIn(0)].join(',')`);
  await run(A, `spy();`);
  const bId = await run(Bp, `return N.id`), aId = await run(A, `return N.id`);
  await Promise.all([run(A, `g.reap({ kind: 'shake', tree: trunk(0), by: N.id })`), run(Bp, `g.reap({ kind: 'shake', tree: trunk(0), by: N.id })`)]); await W(2500);
  const race = JSON.parse(await run(A, `return JSON.stringify({ spawned: window.spawned, fruit: fruitIn(0), ripe: FT().ripe(0) })`));
  const bAfter = await run(Bp, `return [FT().ripe(0), fruitIn(0)].join(',')`);
  D.race = JSON.stringify(race) + ' B before ' + bSees + ' after ' + bAfter + ' A ' + aId + ' B ' + bId;
  C.raceOnce = bSees.startsWith('true,') && race.spawned.length === 3 && race.spawned.every(s => s[0] === 'apple' && (s[2] === aId || s[2] === bId)) && new Set(race.spawned.map(s => s[2])).size === 1 && race.fruit === 0 && bAfter === 'false,0';

  // guestShakes: B alone shakes the ripe tree through the main button -> the host gives 3 apples addressed to B, and B sees the wobble
  await run(A, `const T = FT(); T.state[0] = { r: 1, n: 0 }; const cells = T.setFruit(0, true); for (const [x, y, z, b] of cells) N.send({ k: 'blk', x, y, z, b }); N.send({ k: 'fruit', id: 0, r: 1 }); spy();`); await W(1200);
  const gs = JSON.parse(await run(Bp, `const I = g.inv; I.slots[0] = null; I.select(0); standBy(0); const [x, y, z] = trunk(0); P.target = { x, y, z, n: [1, 0, 0] }; P.action = null; P.use(); await wait(500); const wob = !!FT().wob || !!FT().wobSeen; await wait(2000);
    return JSON.stringify({ wob, ripe: FT().ripe(0), fruit: fruitIn(0) })`));
  const gsA = JSON.parse(await run(A, `return JSON.stringify(window.spawned)`));
  D.guest = JSON.stringify(gs) + ' ' + JSON.stringify(gsA);
  C.guestShakes = gsA.length === 3 && gsA.every(s => s[0] === 'apple' && s[2] === bId) && gs.ripe === false && gs.fruit === 0 && gs.wob;
  await run(A, `standBy(1)`);   /* the late guest's check: tree 0 bare again, tree 2 ripe */
  // lateJoin: guest C joins after the shake and sees the bare tree (world blocks and the fruit state come in the snapshot)
  const Cp = await open(); await run(Cp, HELP); await run(Cp, `await N.join('${code}')`); await W(3500); await run(Cp, HELP);
  const late = await run(Cp, `return [N.status, FT().ripe(0), fruitIn(0), FT().ripe(2)].join(',')`);
  D.late = late;
  C.lateJoin = late === 'together,false,0,true';
  // capCount: admin asks for 20 apple trees -> at most 12 are drawn; a reload keeps the list and never re-ripens a bare tree
  const cap = JSON.parse(await run(A, `const T0 = FT(); for (let i = 0; i < T0.trees.length; i++) T0.setFruit(i, false);
    const { TUNING } = await import(new URL('engine/data/tuning.js', location.href).href); const was = TUNING.fruitTree.count; TUNING.fruitTree.count = 20;
    const old = R.save(g); delete old.fruitTreesV1; delete old.fruitTrees; R.setupFruit(g, old); const n1 = FT().trees.length, list1 = JSON.stringify(FT().trees);
    FT().shake(0, N.id); const s1 = JSON.parse(JSON.stringify(R.save(g))); R.setupFruit(g, s1);
    const res = { n1, same: JSON.stringify(FT().trees) === list1, ripe0: FT().ripe(0), fruit0: fruitIn(0), flag: s1.fruitTreesV1, saved: s1.fruitTrees.t.length };
    TUNING.fruitTree.count = was; return JSON.stringify(res)`));
  D.cap = JSON.stringify(cap);
  C.capCount = cap.n1 > 3 && cap.n1 <= 12 && cap.saved === cap.n1 && cap.same && cap.ripe0 === false && cap.fruit0 === 0 && cap.flag === 1;
  // heldFull: an addressed apple (wait 1.2) reaching an owner whose bag is full stays addressed for 3 s at the owner (hold timer is not the start delay)
  const hf = JSON.parse(await run(A, `const B = g.player.body, add = g.inv.add; g.inv.add = () => false;
    const d = g.drops.spawn("apple", B.x + 1.5, B.y + 2, B.z, { n: 1, to: N.id, pop: false, wait: 1.2 });
    // Use the same clock as Drops.update, sampling each frame even with three game tabs open.
    const start = g.roomTime, deadline = performance.now() + 30000; let at = null, lost = null;
    while (g.roomTime - start < 7 && performance.now() < deadline){
      const ms = (g.roomTime - start) * 1000;
      if (at === null && Math.hypot(B.x - d.body.x, B.z - d.body.z) < .55) at = ms;
      if (d.to === null){ lost = ms; break; }
      await new Promise(requestAnimationFrame);
    }
    g.inv.add = add; g.drops.remove(d.uid); return JSON.stringify({ at, lost })`));
  D.held = JSON.stringify(hf);
  C.heldFull = hf.at !== null && hf.lost !== null && hf.lost - hf.at >= 2900;
} finally {
  console.log(C); console.log(D); if (errs.length) console.log('page errors', errs.slice(0, 5));
  await b.close();
}
for (const [k, v] of Object.entries(C)) assert.equal(v, true, k + ' ' + (D[k.replace(/Stable|Hint|Once|Join|StillChops|Count/, '').replace('fallRoll', 'shake').replace('guestShakes', 'guest')] || ''));
assert.equal(errs.length, 0, 'page errors: ' + errs.join(' | '));
console.log('Fruit trees passed');
