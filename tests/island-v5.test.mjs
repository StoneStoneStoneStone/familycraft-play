// Island v5+ (104 x 104 since v6): nothing silently dropped at load, a guest gets the same world, rebuild cost under throttling.
// Run: node tests/island-v5.test.mjs   (URL=... or BASE=http://localhost:8790/ to point it at another server)
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const BASE = process.env.BASE || 'http://localhost:8787/', URL = process.env.URL || BASE + 'game.html?debug&fresh&skin=c';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const errs = [];
async function open(url){ const ctx = await b.createBrowserContext(); const p = await ctx.newPage(); await p.setViewport({ width: 900, height: 560, deviceScaleFactor: 1 });
  p.on('pageerror', e => errs.push(String(e))); p.on('response', r => { if (r.status() >= 400 && !/favicon|audio\/bgm/.test(r.url())) errs.push(r.status() + ' ' + r.url()); });
  await p.goto(url, { waitUntil: 'networkidle0', timeout: 90000 }); await new Promise(r => setTimeout(r, 4000)); return p; }
const W = ms => new Promise(r => setTimeout(r, ms));
const run = (p, code) => p.evaluate(new Function('return (async()=>{const g=window.__g, P=g.player, B=P.body, W=g.world, N=g.net, BL=Object.fromEntries((await import("./engine/world/voxel.js")).BLOCKS.map((b,i)=>[b.id,i])); const wait=ms=>new Promise(r=>setTimeout(r,ms)); ' + code + '})()'));
const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const C = {}, info = {};
const A = await open(URL);
await W(5000);   // the islanders load after the island is playing

// 1. noBlockDropsAtLoad: count the cells that rebuild() would draw (same open-face rule, same mesh key) and compare with each mesh's capacity.
// Also check that what was actually drawn equals what we count, and the dark core layer fits.
const load = await run(A, `
  const { BLOCKS } = await import('./engine/world/voxel.js');
  const hash = (x, y, z) => { let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return (h ^ (h >>> 16)) >>> 0; };
  const leafy = b2 => !b2 || b2 === BL.leaves || b2 === BL.lava; const need = {}; let core = 0;   // same rule as voxel.js rebuild(): lava is drawn as a liquid
  for (let y = 0; y < W.H; y++) for (let z = 0; z < W.N; z++) for (let x = 0; x < W.N; x++){
    const b = W.get(x, y, z); if (!b || !W.nv[b]) continue;
    const open = leafy(W.get(x+1,y,z)) || leafy(W.get(x-1,y,z)) || leafy(W.get(x,y+1,z)) || leafy(W.get(x,y,z+1)) || leafy(W.get(x,y,z-1)) || (y > 0 && leafy(W.get(x,y-1,z)));
    if (!open) continue;
    const key = b + '_' + (W.nv[b] > 1 ? hash(x, y, z) & 3 : 0); need[key] = (need[key] || 0) + 1; if (b !== BL.leaves) core++;
  }
  W.dirty = true; W.rebuild();
  const over = [], mismatch = [];
  for (const k in need){ const m = W.meshes[k]; if (!m) { over.push(k + ' has no mesh'); continue; } if (need[k] > m.instanceMatrix.count) over.push(k + ' needs ' + need[k] + ' cap ' + m.instanceMatrix.count); if (m.count !== need[k]) mismatch.push(k + ' drew ' + m.count + ' of ' + need[k]); }
  for (const k in W.meshes) if (!need[k] && W.meshes[k].count) mismatch.push(k + ' drew ' + W.meshes[k].count + ' but none counted');
  if (core > W.core.instanceMatrix.count) over.push('core needs ' + core + ' cap ' + W.core.instanceMatrix.count);
  return { over, mismatch, kinds: Object.keys(need).length, total: Object.values(need).reduce((a, c) => a + c, 0), core, coreCap: W.core.instanceMatrix.count };`);
C.noBlockDropsAtLoad = load.over.length === 0 && load.mismatch.length === 0 && load.kinds > 0;
info.load = load;

// 2. guestGetsV5World: host + guest, room-code flow as in together.test.mjs
const base = URL.replace(/game\.html.*$/, '');
const G = await open(base + 'game.html?debug&fresh&skin=c');
const marker = await run(A, `
  const x = 59, z = 60, y = W.top(x, z) + 1;
  if (W.set(x, y, z, BL.basalt) !== true) throw new Error('Host snapshot marker edit failed');
  return [x, y, z];`);
const hasMarker = `return W.get(...${JSON.stringify(marker)}) === BL.basalt`;
if (await run(G, hasMarker)) throw new Error('Guest already has the snapshot marker before joining');
const code = await run(A, `await N.make(); return N.code`);
const ownSave = await run(G, `g.save(); return localStorage.getItem('fc-save2-home')`);
const invalid = await run(G, `
  const before = W.save().join(), m = N.snapshot(), size = W.N * W.N * W.H;
  const cases = [{ N: W.N - 1 }, { saveVer: m.saveVer + 1 }, { world: [0, size - 1] }, { world: [0, size + 1] }, { world: [Object.keys(BL).length, size] }];
  return cases.every(patch => g.applySnapshot({ ...m, ...patch }) === false && W.save().join() === before);`);
await run(A, `const snapshot = N.snapshot.bind(N); N.snapshot = () => { const m = snapshot(); return { ...m, saveVer: m.saveVer + 1 }; }`);
await run(G, `await N.join('${code}')`);
await G.waitForFunction(() => window.__g.net.status === 'off');
C.snapshotRejectsWrongVersion = invalid && await run(G, `return !g.guest && document.getElementById('hint').textContent === g.t('together_bad_snapshot') && W.save().join() === JSON.parse(localStorage.getItem('fc-save2-home')).world.join()`);
await run(A, `delete N.snapshot`);
await run(G, `await N.join('${code}')`); await W(4000);
const sum = `let a = 0, c = 0; for (const v of W.cells){ a = (a * 31 + v) >>> 0; c += v; } return [W.N, W.cells.length, a, c, W.top(30,30), N.status, N.via]`;
const hs = await run(A, sum), gs = await run(G, sum);
info.host = hs; info.guest = gs;
C.guestGetsV5World = gs[0] === 104 && gs[4] >= 13 && gs[5] === 'together' && hs[1] === gs[1] && hs[2] === gs[2] && hs[3] === gs[3] && await run(G, hasMarker);
await Promise.all([G.waitForNavigation({ waitUntil: 'domcontentloaded' }), run(G, `setTimeout(() => { N.leave(); g.save(); }, 0)`)]);
await G.waitForFunction(() => window.__g?.player?.avatar && document.getElementById('load') === null);
const restored = await run(G, `return { solo: N.status === 'off' && !g.guest, world: W.save().join(), saved: localStorage.getItem('fc-save2-home') }`);
C.guestLeaveKeepsOwnSave = !!ownSave && restored.solo && restored.saved === ownSave && restored.world === JSON.parse(ownSave).world.join() && !(await run(G, hasMarker));
await G.close();

// 3. rebuildCost: CPU x4, 10 rebuilds each preceded by a block change
const bench = async () => run(A, `
  const t = [], x = 60, z = 60, y = W.top(x, z);
  for (let i = 0; i < 10; i++){
    if (W.set(x, y, z, i % 2 ? 0 : BL.planks) !== true) throw new Error('Rebuild benchmark edit failed at iteration ' + i);
    const s = performance.now(); W.rebuild(); t.push(performance.now() - s);
  }
  return t;`);
const fresh = await bench();
const cl = A._client ? A._client() : A.createCDPSession && await A.createCDPSession();
await cl.send('Emulation.setCPUThrottlingRate', { rate: 4 });
const slow = await bench();
const walk = await run(A, `
  const t = [], px = W.px, pz = W.pz;
  for (let i = 0; i < 10; i++){ const s = performance.now(); W.setFocus(px + i + 1, pz); W.rebuild(); t.push(performance.now() - s); }
  W.setFocus(px, pz); W.rebuild(); return t;`);
await cl.send('Emulation.setCPUThrottlingRate', { rate: 1 });
const mSlow = median(slow), mFast = median(fresh);
info.rebuildMsThrottled4x = slow.map(v => +v.toFixed(2)); info.rebuildMsUnthrottled = fresh.map(v => +v.toFixed(2));
console.log('rebuild median ms  throttled x4:', mSlow.toFixed(2), ' unthrottled:', mFast.toFixed(2));
C.rebuildCost = mSlow < 8;
console.log('walk median ms  throttled x4:', median(walk).toFixed(2));

// Compare sorted entries so duplicates count and instance order can change.
const chunks = await run(A, `
  const snapshot = () => Object.entries({ ...W.meshes, core: W.core }).map(([key, m]) => {
    const a = m.instanceMatrix.array, c = m.instanceColor?.array, entries = [];
    for (let i = 0; i < m.count; i++){
      const j = i * 16 + 12, k = i * 3, tint = c ? [c[k].toFixed(3), c[k + 1].toFixed(3), c[k + 2].toFixed(3)] : [];
      entries.push([a[j], a[j + 1], a[j + 2], ...tint].join(','));
    }
    return [key, entries.sort().join('|')];
  });
  const mismatch = [];
  const check = label => {
    W.rebuild(); const partial = snapshot(); W.rebuildFull(); const full = snapshot();
    for (let i = 0; i < full.length; i++) if (partial[i][1] !== full[i][1]) mismatch.push(label + ': ' + full[i][0]);
  };
  const before = W.cells.slice(), px = W.px, pz = W.pz, hidden = W.hiddenIdx, edges = [15, 16, 31, 32];
  let seed = 1741;
  const pick = n => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 8) % n;
  const leaf = W.cells.findIndex((b, i) => b === BL.leaves && !W.lock(i % W.N, Math.floor(i / W.N) % W.N));
  if (leaf < 0) throw new Error('No editable leaf for chunk test');
  const lx = leaf % W.N, ly = Math.floor(leaf / (W.N * W.N)), lz = Math.floor(leaf / W.N) % W.N;
  try {
    W.hide(lx, ly, lz); check('hide leaf'); W.hide(); check('unhide leaf');
    if (!W.set(lx, ly, lz, 0)) throw new Error('Leaf edit failed'); check('dig leaf');
    for (let i = 0; i < 40; i++){
      const place = i % 2 === 0, edge = edges[(i % 8) >> 1], onZ = i >= 8 && i < 16;
      let x, y, z;
      // Each edge gets a place and a dig on both axes.
      for (let attempt = 0; attempt < 1000; attempt++){
        x = i < 8 ? edge : pick(W.N); z = onZ ? edge : pick(W.N);
        y = W.top(x, z) - (place ? 0 : 1);
        if (!W.lock(x, z) && W.inside(x, y, z) && (place || y > 0)) break;
        y = -1;
      }
      if (!W.set(x, y, z, place ? BL.planks : 0)) throw new Error('Chunk edit failed at iteration ' + i);
      check('edit ' + i);
    }
    const focus = [];
    for (let z = 0; z < W.N; z++) for (let x = 0; x < W.N; x++) if (W.lock(x, z) && W.top(x, z)) focus.push([x, z]);
    for (const [x, z] of [focus[0], focus[focus.length - 1]]){ W.setFocus(x, z); check('focus ' + x + ',' + z); }
    return mismatch;
  } finally {
    W.cells.set(before); W.hiddenIdx = hidden; W.setFocus(px, pz); W.rebuildFull();
  }`);
C.chunkedMatchesFull = chunks.length === 0;
info.chunkMismatches = chunks;

// 4. carryInventoryOnRebuild: an old-island save (rv 3) is kept aside, the world starts fresh, the inventory and Fox progress carry over.
// The old save is planted before any script runs (a reload would overwrite it on pagehide).
{
  const ctx = await b.createBrowserContext(); const p = await ctx.newPage(); await p.setViewport({ width: 900, height: 560, deviceScaleFactor: 1 });
  p.on('pageerror', e => errs.push(String(e)));
  const old = { v: 2, rv: 3, world: 'AAAA', inv: [{ id: 'planks', n: 7 }, { id: 'sword_iron', n: 1, d: 40 }], fox: { stage: 3, won: true } };
  await p.evaluateOnNewDocument(o => { if (!localStorage.getItem('fc-test-planted')){ localStorage.setItem('fc-test-planted', '1'); localStorage.setItem('fc-save2-home', JSON.stringify(o)); } }, old);
  await p.goto(base + 'game.html?debug&skin=c', { waitUntil: 'networkidle0', timeout: 90000 }); await W(8000);
  const r = await run(p, `return { planks: g.inv.count('planks'), sword: g.inv.count('sword_iron'), N: W.N, top: W.top(30,30), won: g.room.fox && g.room.fox.s.won, old3: !!localStorage.getItem('fc-save2-home-old3'), oldHasWorld: (JSON.parse(localStorage.getItem('fc-save2-home-old3') || '{}')).world === 'AAAA', x: P.body.x, z: P.body.z }`);
  info.carry = r;
  C.carryInventoryOnRebuild = r.planks === 7 && r.sword === 1 && r.N === 104 && r.top >= 13 && r.won === true && r.old3 && r.oldHasWorld;
  await p.close();
}
// 5. carryNoInvGetsStarter: a rebuilt save without inventory gets the fresh starter counts and keeps Fox progress.
{
  const freshPage = await open(base + 'game.html?debug&fresh&skin=c');
  const counts = `const { ITEMS } = await import('./engine/items/items.js'); return Object.fromEntries(Object.keys(ITEMS).map(id => [id, g.inv.count(id)]))`;
  const starter = await run(freshPage, counts);
  await freshPage.close();

  const ctx = await b.createBrowserContext(); const p = await ctx.newPage(); await p.setViewport({ width: 900, height: 560, deviceScaleFactor: 1 });
  p.on('pageerror', e => errs.push(String(e)));
  const old = { v: 2, rv: 3, world: 'AAAA', fox: { stage: 3, won: true } };
  await p.evaluateOnNewDocument(o => { if (!localStorage.getItem('fc-test-planted')){ localStorage.setItem('fc-test-planted', '1'); localStorage.setItem('fc-save2-home', JSON.stringify(o)); } }, old);
  await p.goto(base + 'game.html?debug&skin=c', { waitUntil: 'networkidle0', timeout: 90000 }); await W(8000);
  const carried = await run(p, counts);
  const won = await run(p, `return g.room.fox && g.room.fox.s.won`);
  info.carryNoInv = { starter, carried, won };
  C.carryNoInvGetsStarter = Object.values(starter).some(n => n > 0) && Object.keys(starter).every(id => carried[id] === starter[id]) && won === true;
  await ctx.close();
}
const failed = Object.keys(C).filter(k => !C[k]);
console.log(JSON.stringify(C, null, 1)); console.log(JSON.stringify(info)); console.log('passed', Object.keys(C).length - failed.length, 'of', Object.keys(C).length, failed.length ? 'FAILED: ' + failed.join(', ') : ''); console.log('errors', errs);
await b.close(); process.exit(failed.length || errs.length ? 1 : 0);
