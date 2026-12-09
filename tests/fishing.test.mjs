// Fishing (owner 2026-12-09): spot markers, cast cells, rod button. Tasks 4-6 add more checks here.
// Server for this worktree: http://192.168.1.179:8790/ (already running; localhost:8790 is a stale server of another folder). Run: node tests/fishing.test.mjs
import assert from 'node:assert/strict';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const BASE = process.env.BASE || 'http://192.168.1.179:8790/';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal'] });
const W = ms => new Promise(r => setTimeout(r, ms)), C = {}, errs = [];
const p = await b.newPage(); await p.setViewport({ width: 1180, height: 560, deviceScaleFactor: 1.5 });
p.on('pageerror', e => errs.push(String(e))); p.on('response', r => { if (r.status() >= 400 && !/favicon|audio\/bgm/.test(r.url())) errs.push(r.status() + ' ' + r.url()); });
const ready = async () => { await p.waitForFunction(() => window.__g && window.__g.player && window.__g.player.model && window.__g.room && window.__g.room.fishSpots, { timeout: 60000 }); await W(2500); };
try {
  await p.goto(BASE + 'game.html?debug&fresh', { waitUntil: 'networkidle0', timeout: 90000 }); await ready();
  C.markers = await p.evaluate(() => { const g = window.__g, S = g.room.fishSpots, W = g.world; return S.length === 5 && S.every(s => s.marker && s.marker.parent === g.scene && s.marker.visible && Math.abs(s.marker.position.x - W.wx(s.stand[0])) <= 2 && Math.abs(s.marker.position.z - W.wx(s.stand[1])) <= 2); });
  C.castCellWater = await p.evaluate(() => { const g = window.__g, R = g.room, r = 2.5, half = i => i === 0 ? 0 : 1; return R.fishSpots.every(s => { const dx = Math.max(Math.abs(s.cast[0] - s.stand[0]) - half(s.i), 0), dz = Math.max(Math.abs(s.cast[1] - s.stand[1]) - half(s.i), 0); return R.isWater(s.cast[0], s.cast[1]) && Math.hypot(dx, dz) <= r && typeof s.habitat === 'string'; }); });
  /* isWater calls the pier deck and the trade boat's berth 'sea': check the cast cells by hand against the real rectangles */
  C.castNotBlocked = await p.evaluate(() => { const R = window.__g.room, inR = (c, [x0, x1, z0, z1]) => c[0] >= x0 && c[0] <= x1 && c[1] >= z0 && c[1] <= z1; return R.fishSpots.every(s => !inR(s.cast, [52, 55, 88, 95]) && !inR(s.cast, [56, 59, 89, 93]) && !inR(s.cast, [46, 51, 88, 95]) && !inR(s.cast, [54, 55, 82, 87])); });
  C.seaPierStand = await p.evaluate(() => { const g = window.__g, s = g.room.fishSpots[0], W = g.world; return s.pad.join() === '50,86' && s.stand.join() === '53,95' && s.cast[1] > 95 && Math.abs(s.marker.position.y - (W.top(54, 95) + .05)) < .01 && W.top(54, 95) >= 3; });
  C.habitats = await p.evaluate(() => window.__g.room.fishSpots.map(s => s.habitat).join() === 'sea,creek,pond,mouth,sea');
  await p.evaluate(() => { const g = window.__g, I = g.inv; I.add('rod_wood', 1, true); I.sel = I.slots.findIndex(s => s && s.id === 'rod_wood'); g.bus.emit('inv', { gained: 0, slot: I.sel }); });
  await W(400);
  C.rodButton = await p.evaluate(() => document.getElementById('bMine').dataset.kind === 'rod' && window.__g.hud.mainUses === true);
  /* a rod press away from a spot must not use up the rod */
  C.rodPressKeeps = await p.evaluate(() => { const g = window.__g; g.player.use(); g.player.mineDown(); g.player.mineUp(); return g.inv.count('rod_wood') === 1; });
  /* two shots: stand near a marker, hide the player, turn the camera until the marker is nearest the middle of the screen */
  const shot = async (i, dx, dz, file, pitch = .3) => {
    await p.evaluate((i, dx, dz, pitch) => { const g = window.__g, W = g.world, s = g.room.fishSpots[i], B = g.player.body, x = s.stand[0] + dx, z = s.stand[1] + dz; B.x = W.wx(x); B.z = W.wx(z); B.y = W.top(x, z) + .01; g.cam.pitch = pitch; g.player.model.visible = false; }, i, dx, dz, pitch);
    let best = 0, bestD = 9; for (let k = 0; k < 8; k++){ const yaw = k * Math.PI / 4, d = await p.evaluate(async (yaw, i) => { const g = window.__g; g.cam.yaw = yaw; g.player.face = yaw; await new Promise(r => setTimeout(r, 350)); const v = g.room.fishSpots[i].marker.position.clone().project(g.camera); return v.z > 1 ? 9 : Math.abs(v.x) + Math.abs(v.y + .1); }, yaw, i); if (d < bestD){ bestD = d; best = yaw; } }
    await p.evaluate(yaw => { window.__g.cam.yaw = yaw; }, best); await W(1200); await p.screenshot({ path: new URL('./out/' + file, import.meta.url).pathname, type: 'jpeg', quality: 85 });
  };
  await shot(0, 1, -3, 'fishing-marker-pier.jpg'); await shot(2, 0, 3, 'fishing-marker-pond.jpg', .75);
} finally {
  console.log(JSON.stringify(C, null, 1)); console.log('errors', errs.slice(0, 5)); await b.close();
}
const failed = Object.entries(C).filter(([, v]) => !v).map(([k]) => k);
console.log(failed.length || errs.length ? 'FAILED: ' + failed.join(', ') : 'passed ' + Object.keys(C).length);
assert.equal(failed.length, 0); assert.equal(errs.length, 0);
