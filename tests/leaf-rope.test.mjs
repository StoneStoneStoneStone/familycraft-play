// Leaves give leaves (2026-12-17): a broken leaf block drops a leaf (unless an apple fell), so "twist leaves into rope" works.
// Needs the local server: PORT=8901 HOST=127.0.0.1 node serve.mjs. Run: URL=http://127.0.0.1:8901/game.html?debug&fresh node tests/leaf-rope.test.mjs
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const URL = process.env.URL || 'http://127.0.0.1:8901/game.html?debug&fresh';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e))); await p.setViewport({ width: 844, height: 390 });
await p.goto(URL, { waitUntil: 'networkidle0', timeout: 90000 }); await p.waitForFunction(() => window.__g?.player?.model, { timeout: 60000 });
const r = await p.evaluate(async () => {
  const g = window.__g, W = g.world, { TUNING } = await import('./engine/data/tuning.js'), { BLOCK, BLOCKS } = await import('./engine/world/voxel.js');
  let cell = null; for (let i = 0; i < W.cells.length && !cell; i++) if (W.cells[i] === BLOCK.leaves) { const y = Math.floor(i / (W.N * W.N)), r = i % (W.N * W.N); cell = { x: r % W.N, y, z: Math.floor(r / W.N) }; }
  if (!cell) { // fall back: idx layout unknown, search by get()
    outer: for (let x = 0; x < W.N; x++) for (let z = 0; z < W.N; z++) for (let y = 0; y < 40; y++) if (W.get(x, y, z) === BLOCK.leaves) { cell = { x, y, z }; break outer; } }
  if (!cell) return { err: 'no leaves' };
  TUNING.leaves.drop = 1; const rnd = Math.random; Math.random = () => .5;   // no apple (needs < .2), leaf drop certain
  const before = [...g.drops.list ?? g.drops.items ?? []].length; const ids = [];
  const orig = g.drops.spawn.bind(g.drops); g.drops.spawn = (id, ...a) => { ids.push(id); return orig(id, ...a); };
  g.player.breakBlock(cell, BLOCKS[W.get(cell.x, cell.y, cell.z)], true);
  Math.random = rnd; g.drops.spawn = orig;
  const rope = (await import('./engine/items/items.js')).RECIPES.find(r => r.out === 'rope');
  return { cell, ids, ropeNeeds: rope?.need };
});
console.log(JSON.stringify(r), 'errors', errs.length);
const ok = r.ids?.includes('leaves') && r.ropeNeeds?.leaves === 3 && !errs.length;
console.log(ok ? 'PASS leaf drops a leaf' : 'FAIL'); await b.close(); process.exit(ok ? 0 : 1);
