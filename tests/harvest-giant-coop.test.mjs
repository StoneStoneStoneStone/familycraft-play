import { useLocalRelay } from './use-local-relay.mjs';
// Crop harvest Task 3 (co-op): two pages (host A + guest B) pull one giant carrot together. The host owns the pull session: the gold grows
// with the players (1 = 1-2 zones of 10-25%, 2 = 40% in total), a hit resolves once, leaving shrinks it back.
// Start with `PORT=8817 HOST=127.0.0.1 node serve.mjs`, then run BASE=http://127.0.0.1:8817/ node tests/harvest-giant-coop.test.mjs
import assert from 'node:assert/strict';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';

const BASE = process.env.BASE || 'http://127.0.0.1:8817/';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const errs = [], W = ms => new Promise(r => setTimeout(r, ms));
async function open(url){ const ctx = await b.createBrowserContext(), p = await ctx.newPage(); await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 1 });
  await useLocalRelay(p);
  p.on('pageerror', e => errs.push(String(e)));
  await p.goto(url, { waitUntil: 'load', timeout: 90000 });
  await p.waitForFunction(() => window.__g?.player?.model && window.__g?.roomTime > 0, { timeout: 90000 }); await W(1500); return p; }
const run = (p, code) => p.evaluate(new Function('return (async()=>{const g=window.__g, N=g.net, P=g.player, F=g.farm, Wd=g.world; const wait=ms=>new Promise(r=>setTimeout(r,ms)); ' + code + '})()'));
try {
  const A = await open(BASE + 'game.html?debug&fresh&skin=c'), B = await open(BASE + 'game.html?debug&fresh&skin=c');
  const C = {}, D = {};
  /* the same sky platform on both pages; both players stand beside the giant cell (12, Y, 10) */
  const SETUP = `const { BLOCK } = await import(new URL('engine/world/voxel.js', location.href).href); const { cards } = await import(new URL('engine/data/cards.js', location.href).href);
    for (const id of ['carrot','corn','tomato','waterspinach']) for (const k of ['','_giant']) cards.own('crop_' + id + k);
    g.mobs.list.forEach(m => { g.mobs.kill?.(m); m.wait = 1e9; }); Wd.lock = null; P.aim = () => {};
    const Y = Wd.H - 2; window.Y = Y; for (let x = 6; x <= 18; x++) for (let z = 6; z <= 14; z++){ Wd.set(x, Y, z, BLOCK.soil); for (let y = Y + 1; y < Y + 5; y++) Wd.set(x, y, z, 0); }
    window.standAt = (x, z) => { const c = Wd.center(x, Y + 1, z); P.body.x = c.x; P.body.y = c.y - .5; P.body.z = c.z; P.body.vx = P.body.vz = P.body.vy = 0; };`;
  await run(A, SETUP); await run(B, SETUP);
  const code = await run(A, `await N.make(); return N.code`); await run(B, `await N.join('${code}')`); await W(3000);
  await run(A, SETUP); await run(B, SETUP);   /* the snapshot replaced B's world: build the platform again */
  /* a background page throttles CSS animations: zone sizes are read from layout (offsetWidth), not from the animated box */
  C.connected = (await run(A, `return N.status`)) === 'together' && (await run(B, `return N.status`)) === 'together';
  const giant = x => `const { BLOCK } = await import(new URL('engine/world/voxel.js', location.href).href); Wd.set(${x}, Y, 10, BLOCK.farmland); const o = F.at(${x}, Y, 10); if (o) F.remove(o); F.plant(${x}, Y, 10, 'carrot', 3); const c = F.at(${x}, Y, 10); c.giant = true; F.draw(c); F.share(${x}, Y, 10, 'crop', c);`;
  await run(B, `const { BLOCK } = await import(new URL('engine/world/voxel.js', location.href).href); Wd.set(12, Y, 10, BLOCK.farmland);`);   /* the plot itself (block edits made by the test are not shared) */
  await run(A, giant(12)); await run(A, `standAt(11, 10)`); await run(B, `standAt(13, 10)`); await W(1200);
  C.guestSeesGiant = await run(B, `return !!F.at(12, Y, 10)?.giant`);
  const total = p => run(p, `const v = g.pullBar.view; if (!v || !document.getElementById('pullBar').classList.contains('on')) return null; return JSON.stringify({ n: v.players.length, sum: +v.zones.reduce((a, [s, e]) => a + e - s, 0).toFixed(4), z: v.zones.length,
    dom: +[...document.querySelectorAll('#pullBar .pbZone')].reduce((a, e) => a + e.offsetWidth, 0).toFixed(1), track: +document.querySelector('#pullBar .pbTrack').offsetWidth.toFixed(1), hands: document.querySelectorAll('#pullBar .pbHands img').length })`);

  // A opens: one player, 1-2 zones of 10-25%
  await run(A, `g.pulls.request(12, Y, 10)`); await W(500);
  const a1 = JSON.parse(await total(A) || 'null');
  C.oneAlone = !!a1 && a1.n === 1 && a1.z >= 1 && a1.z <= 2 && a1.sum >= .1 * a1.z - 1e-6 && a1.sum <= .25 * a1.z + 1e-6;
  // widerTogether: B joins -> both bars show .40 gold (and one helper hand)
  await run(B, `g.pulls.request(12, Y, 10)`); await W(1200);
  const a2 = JSON.parse(await total(A) || 'null'), b2 = JSON.parse(await total(B) || 'null');
  D.wider = JSON.stringify([a1, a2, b2]);
  C.widerTogether = !!a2 && !!b2 && a2.n === 2 && b2.n === 2 && Math.abs(a2.sum - .4) < .001 && Math.abs(b2.sum - .4) < .001 && Math.abs(a2.dom / a2.track - .4) < .02 && Math.abs(b2.dom / b2.track - .4) < .02 && a2.hands === 1 && b2.hands === 1;
  // leaveShrinks: B cancels -> A is back to one player
  await run(B, `document.querySelector('#pullBar .pbCancel').click()`); await W(1200);
  const a3 = JSON.parse(await total(A) || 'null'), b3 = await total(B);
  D.leave = JSON.stringify([a3, b3]);
  C.leaveShrinks = !!a3 && a3.n === 1 && a3.sum <= .25 * a3.z + 1e-6 && b3 === null && a3.hands === 0;
  // raceOnce: B back in, gold everywhere, A and B press in the same tick -> one yield of 5
  await run(B, `g.pulls.request(12, Y, 10)`); await W(1200);
  await run(A, `window.spawned = []; const sp0 = g.drops.spawn.bind(g.drops); g.drops.spawn = (id, x, y, z, o = {}) => { window.spawned.push([id, o.n, o.to]); return sp0(id, x, y, z, o); };
    const s = Object.values(g.pulls.sessions)[0]; s.zones = [[0, 1]]; g.pulls.share(s);`); await W(900);
  await run(B, `window.c0 = g.inv.count('carrot')`);
  await Promise.all([run(A, `g.pullBar.press()`), run(B, `g.pullBar.press()`)]); await W(3500);
  const sp = JSON.parse(await run(A, `return JSON.stringify(window.spawned)`)), aId = await run(A, `return N.id`);
  const after = await run(A, `return [!!F.at(12, Y, 10), Object.keys(g.pulls.sessions).length, document.getElementById('pullBar').classList.contains('on')].join(',')`);
  const bAfter = await run(B, `return [!!F.at(12, Y, 10), document.getElementById('pullBar').classList.contains('on'), g.inv.count('carrot') - window.c0].join(',')`);
  D.race = JSON.stringify(sp) + ' A:' + after + ' B:' + bAfter + ' starter ' + aId;
  C.raceOnce = sp.length === 1 && sp[0][0] === 'carrot' && sp[0][1] === 5 && sp[0][2] === aId && after === 'false,0,false' && bAfter === 'false,false,0';
  // guestFert: B fertilises a plot: the host applies it, B's sack goes only when the host's answer comes back; again on that plot uses nothing
  const plot = `const { BLOCK } = await import(new URL('engine/world/voxel.js', location.href).href); Wd.set(14, Y, 9, BLOCK.farmland);`;
  await run(A, plot); await run(B, plot); await run(B, `standAt(13, 9); g.inv.slots[0] = { id: 'fertiliser', n: 2 }; g.inv.select(0); P.target = { x: 14, y: Y, z: 9, n: [0, 1, 0] }; P.action = null; P.use();`); await W(1500);
  const gf1 = await run(B, `return [g.inv.count('fertiliser'), F.fert.get(F.key(14, Y, 9)) || 0, !!F.flecks.get(F.key(14, Y, 9))].join(',')`), hf = await run(A, `return F.fert.get(F.key(14, Y, 9)) || 0`);
  await run(B, `P.action = null; P.use();`); await W(1200);
  const gf2 = await run(B, `return g.inv.count('fertiliser')`);
  D.guestFert = gf1 + ' host ' + hf + ' again ' + gf2;
  C.guestFert = gf1 === '1,1,true' && hf === 1 && gf2 === 1;
  console.log(D); console.log(C); if (errs.length) console.log('page errors', errs);
  for (const [k, v] of Object.entries(C)) assert.equal(v, true, k);
  assert.equal(errs.length, 0, 'page errors');
  console.log('Harvest giant coop passed');
} finally { await b.close(); }
