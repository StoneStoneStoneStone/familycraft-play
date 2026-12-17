// Family boat (owner 2026-12-05): build it at the yard from 12 planks + 3 rope, sail to the skull island, sail back.
// Needs the local server: node serve.mjs (port 8787). Run: node tests/boat.test.mjs [built.jpg] [sailing.jpg]
import assert from 'node:assert/strict';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal'] });
const W = ms => new Promise(r => setTimeout(r, ms)), C = {}, errs = [];
const p = await b.newPage(); await p.setViewport({ width: 1180, height: 560, deviceScaleFactor: 1.5 });
p.on('pageerror', e => errs.push(String(e))); p.on('response', r => { if (r.status() >= 400 && !/favicon|audio\/bgm/.test(r.url())) errs.push(r.status() + ' ' + r.url()); });
const ready = async () => { await p.waitForFunction(() => window.__g && window.__g.player && window.__g.player.model, { timeout: 60000 }); await W(2500); };
const roomIs = async id => { try { await p.waitForFunction(id => window.__g && window.__g.room && window.__g.room.id === id && window.__g.player.model, { timeout: 30000 }, id); await W(2000); return true; } catch { return false; } };
const put = (id, n) => p.evaluate((id, n) => { const I = window.__g.inv, have = I.count(id); if (have > n) I.remove(id, have - n); else if (have < n) I.add(id, n - have, true); }, id, n);
try {
  const fresh = new URL(process.env.URL || 'http://127.0.0.1:8901/game.html?debug&fresh'), reload = new URL(fresh);
  reload.searchParams.delete('fresh');
  await p.goto(fresh.href, { waitUntil: 'networkidle0', timeout: 90000 }); await ready();
  C.noCaveRing = await p.evaluate(() => window.__g.room.caveRing === undefined);
  C.notBuiltAtStart = await p.evaluate(() => window.__g.room.boatBuilt === false);
  await put('planks', 11); await put('rope', 3);
  C.shortSpendsNothing = await p.evaluate(() => { const g = window.__g; g.room.tryBuildBoat(g); return g.room.boatBuilt === false && g.inv.count('planks') === 11 && g.inv.count('rope') === 3; });
  await put('planks', 12);
  C.builds = await p.evaluate(async () => { const g = window.__g; g.room.tryBuildBoat(g); return g.room.boatBuilt === true && g.inv.count('planks') === 0 && g.inv.count('rope') === 0; });
  C.boatAtDock = await p.evaluate(() => { const g = window.__g, W = g.world, R = g.room, m = R.boat; return !!m && Math.abs(m.position.x - W.wx(90)) < .6 && Math.abs(m.position.z - (W.wx(82) + .5)) < .6 && !!R.boatRing; });
  if (process.argv[2]){ await p.evaluate(() => { const g = window.__g, W = g.world, B = g.player.body; B.x = W.wx(83); B.z = W.wx(82) + .5; B.y = W.top(83, 82) + .01; g.cam.yaw = -Math.PI / 2 - .5; g.player.face = Math.PI / 2; }); await W(1200); await p.screenshot({ path: process.argv[2], type: 'jpeg', quality: 85 }); }
  await p.evaluate(() => window.__g.save()); await p.goto(reload.href, { waitUntil: 'networkidle0' }); await ready();
  C.keptAfterReload = await p.evaluate(() => window.__g.room.boatBuilt === true && !!window.__g.room.boat);
  /* step onto the deck: the boat sails east-southeast, then the skull island loads */
  const x0 = await p.evaluate(() => { const g = window.__g, R = g.room.boatRing, B = g.player.body; B.x = R.x; B.z = R.z; B.y = R.y + .01; B.vy = 0; return g.room.boat.position.x; });
  await W(2200);
  C.sails = await p.evaluate(x0 => { const g = window.__g, m = g.room.boat; return m.position.x > x0 + 4 && m.position.z > (g.world.wx(82) + .5) && Math.abs(g.player.body.x - m.position.x) < 2.5; }, x0);
  if (process.argv[3]) await p.screenshot({ path: process.argv[3], type: 'jpeg', quality: 85 });
  C.reachesSkull = await roomIs('skull');
  /* and back: stand on the skull boat's deck */
  await p.evaluate(() => { const g = window.__g, R = g.room.boatRing, B = g.player.body; B.x = R.x; B.z = R.z; B.y = R.y + .01; B.vy = 0; });
  C.backHome = await roomIs('home');
  C.besideDock = await p.evaluate(() => { const g = window.__g, W = g.world, B = g.player.body; return Math.hypot(B.x - W.wx(85), B.z - (W.wx(82) + .5)) < 3 && !g.room.boatRing.inside(B); });
} finally {
  console.log(JSON.stringify(C, null, 1)); console.log('errors', errs.slice(0, 5)); await b.close();
}
const failed = Object.entries(C).filter(([, v]) => !v).map(([k]) => k);
console.log(failed.length || errs.length ? 'FAILED: ' + failed.join(', ') : 'passed ' + Object.keys(C).length);
assert.equal(failed.length, 0); assert.equal(errs.length, 0);
