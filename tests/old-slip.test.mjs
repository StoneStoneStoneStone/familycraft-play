// Saved islands from before 2026-12-18 still hold the removed plank slip (x slip0..87, y2) and, if the boat was built, the old berth (x88-92, h0-1).
// One load clears both, keeps the boat unlock, and a player saved on the old pad lands dry.
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import assert from 'node:assert/strict';
const URL = process.env.URL || 'http://127.0.0.1:8901/game.html?debug&fresh', reload = URL.replace(/[&?]fresh\b/, '');
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
try {
  const p = await b.newPage(), errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.setViewport({ width: 844, height: 390 });
  const load = async u => { await p.goto(u, { timeout: 90000 }); await p.waitForFunction(() => window.__g?.player?.model && window.__g.room?.yard, { timeout: 90000 }); };
  await load(URL);
  await p.evaluate(async () => {
    const g = window.__g, W = g.world, { LAYOUT } = await import('./engine/rooms/island-layout.js'), { BLOCK } = await import('./engine/world/voxel.js');
    const [dx, dz] = LAYOUT.yard.dockEnd, lk = W.lock; W.lock = null;
    for (let x = LAYOUT.yard.slip[0]; x <= dx + 1; x++) for (let z = dz; z <= dz + 1; z++) if (!W.top(x, z)) W.set(x, 2, z, BLOCK.planks);   /* the old slip */
    for (let x = dx + 2; x <= dx + 6; x++) for (let z = dz; z <= dz + 1; z++) for (let h = 0; h < 2; h++) W.set(x, h, z, BLOCK.planks);   /* the old berth */
    W.lock = lk; g.save(); g.save = () => {};
    const s = JSON.parse(localStorage.getItem('fc-save2-home'));
    delete s.slip3; s.boat = s.boatBuilt = true; s.player = { ...s.player, x: W.wx(dx + 5) + .5, z: W.wx(dz) + .5, y: 2.1 };
    localStorage.setItem('fc-save2-home', JSON.stringify(s));
  });
  await load(reload);
  const r = await p.evaluate(async () => {
    const g = window.__g, W = g.world, { LAYOUT } = await import('./engine/rooms/island-layout.js'), { BLOCK } = await import('./engine/world/voxel.js');
    const [dx, dz] = LAYOUT.yard.dockEnd, R = g.room, B = g.player.body, stray = [];
    for (let x = LAYOUT.yard.slip[0]; x <= dx + 6; x++) for (let z = dz; z <= dz + 1; z++) for (let h = 0; h <= 3; h++)
      if (W.get(x, h, z) === BLOCK.planks && !R.deckCell(x, z)) stray.push([x, h, z]);
    const inBoat = []; for (let x = dx - 2; x <= dx + 2; x++) for (let z = dz; z <= dz + 1; z++) if (W.get(x, R.boatY, z)) inBoat.push([x, z]);
    const cx = Math.floor(B.x + W.H0), cz = Math.floor(B.z + W.H0);
    return { stray, inBoat, built: R.boatBuilt, dry: W.top(cx, cz) > 1 };
  });
  console.log(JSON.stringify(r));
  assert.deepEqual(r.stray, [], 'old slip and berth planks cleared');
  assert.deepEqual(r.inBoat, [], 'nothing pokes through the boat deck');
  assert.equal(r.built, true); assert.ok(r.dry, 'player saved on the old pad lands on dry ground');
  assert.deepEqual(errs, []); console.log('PASS old saves lose the removed slip and berth');
} finally { await b.close(); }
