// Skull island room (engine/rooms/skull.js): landing spawn, no critters, the arch ring, arriving back from the dungeon.
// Needs the local server: node serve.mjs (port 8901). Run: node tests/skull.test.mjs [landing.jpg] [above.jpg]
import assert from 'node:assert/strict';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { SKULL } from '../engine/rooms/skull-layout.js';
import { readFileSync } from 'node:fs';
const BASE = new URL(process.env.URL || 'http://127.0.0.1:8901/game.html?debug&fresh');
BASE.searchParams.set('room','skull');
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal'] });
const W = ms => new Promise(r => setTimeout(r, ms)), C = {}, errs = [];
const open = async (arrive) => { const p = await b.newPage(); await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 1 });
  p.on('pageerror', e => errs.push(String(e))); p.on('response', r => { if (r.status() >= 400 && !/favicon|audio\/bgm|supabase\.co/.test(r.url())) errs.push(r.status() + ' ' + r.url()); });
  if (arrive) await p.evaluateOnNewDocument(a => sessionStorage.setItem('fc-arrive', a), arrive);
  const url = new URL(BASE); if (arrive) url.searchParams.delete('fresh');
  await p.goto(url.href, { waitUntil: 'networkidle0', timeout: 90000 });
  await p.waitForFunction(() => window.__g?.player?.model && __g.player.body.ground, { timeout:60000 }); return p; };
const cellDist = (p, [cx, cz]) => p.evaluate(([cx, cz]) => { const g = window.__g, B = g.player.body, W = g.world; return Math.hypot(B.x - W.wx(cx), B.z - W.wx(cz)); }, [cx, cz]);
try {
  const p = await open(null);
  C.isSkull = await p.evaluate(() => window.__g.room.id === 'skull');
  C.atLanding = (await cellDist(p, SKULL.landing)) <= 1.5;
  C.noCritters = await p.evaluate(() => window.__g.mobs.list.length === 0);
  C.archAtArch = await p.evaluate(([ax, az]) => { const g = window.__g, R = g.room.archRing, W = g.world; return !!R && Math.abs(R.x - W.wx(ax)) <= 1.01 && Math.abs(R.z - W.wx(az)) <= 1.01; }, SKULL.arch);
  C.readyBerth = await p.evaluate(() => {
    const g = window.__g, R = g.room;
    return g.player.mode === 'walk' && !!R.voyage?.dock && !R.voyage.tug && !R.boatRing && !g.scene.getObjectByName('family boat') && R.rules.build === false;
  });
  const H = await p.evaluate(async () => (await import('./engine/data/tuning.js')).TUNING.harbour);
  const admin = readFileSync('admin.html','utf8'), fields = admin.match(/\bharbourFields\s*:\s*\{([^}]*)\}/)?.[1];
  assert.match(admin, /\bharbour\s*:\s*['"]ท่าเรือผจญภัย['"]/); assert.ok(fields);
  for (const [key,v] of Object.entries({ ...H, ...H.camp })) if (typeof v === 'number')
    assert.match(fields, new RegExp(`(?:^|,)\\s*['"]?${key}['"]?\\s*:\\s*['"][^'"]*[ก-๙]`), 'Thai label for harbour.' + key);
  C.standsOnLand = await p.evaluate(() => { const B = window.__g.player.body; return B.ground && B.y >= 2; });
  if (process.argv[2]) await p.screenshot({ path: process.argv[2], type: 'jpeg', quality: 85 });
  if (process.argv[3]){ await p.evaluate(() => { const c = window.__g.cam; c.pitch = 1.25; c.dist = c.cur = 30; c.yaw = 0; }); await W(800); await p.screenshot({ path: process.argv[3], type: 'jpeg', quality: 85 }); }
  await p.close();
  const q = await open('dungeon');
  C.backOnFoot = await q.evaluate(() => __g.player.mode === 'walk' && !__g.room.voyage.tug);
  C.backAtForecourt = (await cellDist(q, SKULL.forecourt)) <= 1.5;
  C.arriveKeyCleared = await q.evaluate(() => sessionStorage.getItem('fc-arrive') === null);
  /* the arch must not send the player straight back: it stays quiet until they step out and in again */
  C.archQuietOnReturn = await q.evaluate(async () => { const g = window.__g; let went = 0; const R = g.room.archRing, go = R.onGo; R.onGo = () => { went++; };
    await new Promise(r => setTimeout(r, 1500)); const quiet = went === 0 && R.returned;
    const B = g.player.body; B.z += 3; await new Promise(r => setTimeout(r, 400)); B.x = R.x; B.z = R.z; B.y = R.y + .01; B.vy = 0; await new Promise(r => setTimeout(r, 600)); R.onGo = go; return quiet && went > 0; });
  await q.close();
} finally {
  console.log(JSON.stringify(C, null, 1)); console.log('errors', errs.slice(0, 5)); await b.close();
}
const failed = Object.entries(C).filter(([, v]) => !v).map(([k]) => k);
console.log(failed.length || errs.length ? 'FAILED: ' + failed.join(', ') : 'PASS ' + Object.keys(C).length);
assert.equal(failed.length, 0); assert.equal(errs.length, 0);
