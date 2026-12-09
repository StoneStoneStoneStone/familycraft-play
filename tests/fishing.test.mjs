// Fishing (owner 2026-12-09): spot markers, cast cells, rod button. Tasks 4-6 add more checks here.
// Server for this worktree: http://localhost:8790/ (already running). Run: node tests/fishing.test.mjs
import assert from 'node:assert/strict';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const BASE = process.env.BASE || 'http://localhost:8790/';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal'] });
const W = ms => new Promise(r => setTimeout(r, ms)), C = {}, errs = [];
const p = await b.newPage(); await p.setViewport({ width: 1180, height: 560, deviceScaleFactor: 1.5 });
p.on('pageerror', e => errs.push(String(e))); p.on('response', r => { if (r.status() >= 400 && !/favicon|audio\/bgm/.test(r.url())) errs.push(r.status() + ' ' + r.url()); });
const ready = async () => { await p.waitForFunction(() => window.__g && window.__g.player && window.__g.player.model && window.__g.room && window.__g.room.fishSpots, { timeout: 60000 }); await W(2500); };
try {
  await p.goto(BASE + 'game.html?debug&fresh', { waitUntil: 'networkidle0', timeout: 90000 }); await ready();
  C.markers = await p.evaluate(() => { const g = window.__g, S = g.room.fishSpots, W = g.world; return S.length === 5 && S.every(s => s.marker && s.marker.parent === g.scene && s.marker.visible && Math.abs(s.marker.position.x - W.wx(s.pad[0])) <= 2 && Math.abs(s.marker.position.z - W.wx(s.pad[1])) <= 2); });
  C.castCellWater = await p.evaluate(() => { const g = window.__g, R = g.room, r = g.TUNING ? g.TUNING.fishing.castRange : 2.5; return R.fishSpots.every(s => { const dx = Math.max(Math.abs(s.cast[0] - s.pad[0]) - 1, 0), dz = Math.max(Math.abs(s.cast[1] - s.pad[1]) - 1, 0); return R.isWater(s.cast[0], s.cast[1]) && Math.hypot(dx, dz) <= r && typeof s.habitat === 'string'; }); });
  C.habitats = await p.evaluate(() => window.__g.room.fishSpots.map(s => s.habitat).join() === 'sea,creek,pond,mouth,sea');
  await p.evaluate(() => { const g = window.__g, I = g.inv; I.add('rod_wood', 1, true); I.sel = I.slots.findIndex(s => s && s.id === 'rod_wood'); g.bus.emit('inv', { gained: 0, slot: I.sel }); });
  await W(400);
  C.rodButton = await p.evaluate(() => document.getElementById('bMine').dataset.kind === 'rod' && window.__g.hud.mainUses === true);
  /* stand west of the Sea Pier marker and turn the camera until the marker is nearest the middle of the screen */
  await p.evaluate(() => { const g = window.__g, W = g.world, s = g.room.fishSpots[0], B = g.player.body, x = s.pad[0] + 1, z = s.pad[1] - 2; B.x = W.wx(x); B.z = W.wx(z); B.y = W.top(x, z) + .01; g.cam.pitch = .3; g.cam.yaw = 0; });
  let best = 0, bestD = 9; for (let k = 0; k < 8; k++){ const yaw = k * Math.PI / 4, d = await p.evaluate(async yaw => { const g = window.__g; g.cam.yaw = yaw; g.player.face = yaw; await new Promise(r => setTimeout(r, 350)); const v = g.room.fishSpots[0].marker.position.clone().project(g.camera); return v.z > 1 ? 9 : Math.abs(v.x) + Math.abs(v.y); }, yaw); if (d < bestD){ bestD = d; best = yaw; } }
  await p.evaluate(yaw => { window.__g.cam.yaw = yaw; window.__g.player.face = yaw; window.__g.player.model.visible = false; }, best);   /* hide the player so the post is not covered */
  await W(1500); await p.screenshot({ path: new URL('./out/fishing-marker.jpg', import.meta.url).pathname, type: 'jpeg', quality: 85 });
} finally {
  console.log(JSON.stringify(C, null, 1)); console.log('errors', errs.slice(0, 5)); await b.close();
}
const failed = Object.entries(C).filter(([, v]) => !v).map(([k]) => k);
console.log(failed.length || errs.length ? 'FAILED: ' + failed.join(', ') : 'passed ' + Object.keys(C).length);
assert.equal(failed.length, 0); assert.equal(errs.length, 0);
