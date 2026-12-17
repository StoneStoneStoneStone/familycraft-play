// Start with node serve.mjs, then: URL=http://127.0.0.1:PORT/game.html?debug&fresh node tests/rain.test.mjs
// A rainy island day turns the rain on, keeps every crop wet without the can, and shows the morning sign; a dry day stays dry.
import assert from 'node:assert/strict';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';

const url = process.env.URL || 'http://localhost:8787/game.html?debug&fresh';
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
try {
  const page = await browser.newPage(); await page.setViewport({ width: 844, height: 390 });
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.__g?.player?.body && window.__g?.day?.on && window.__g?.rain, { timeout: 90000 });
  const r = await page.evaluate(async () => {
    const { rainy } = await import('./engine/world/weather.js'); const { TUNING } = await import('./engine/data/tuning.js'); const { BLOCK } = await import('./engine/world/voxel.js');
    const g = window.__g, C = TUNING.rain; let wet = 5, dry = 5; while (!rainy(wet, C)) wet++; while (rainy(dry, C)) dry++;
    const wait = ms => new Promise(f => setTimeout(f, ms)), out = {};
    g.day.d = dry; await wait(600); out.dryWant = g.rain.want;
    const W = g.world; let spot = null;
    for (let x = 30; x < 75 && !spot; x++) for (let z = 30; z < 75 && !spot; z++){ if (W.lock && W.lock(x, z)) continue; const t = W.topBlock(x, z); if (t && t.b === BLOCK.grass && !g.farm.at(x, t.y, z)) spot = { x, y: t.y, z }; }
    out.planted = !!spot; if (!spot) return out; const { x, y, z } = spot;
    W.set(x, y, z, BLOCK.farmland); W.set(x, y + 1, z, 0); out.planted = g.farm.plant(x, y, z, 'carrot') !== false && !!g.farm.at(x, y, z); await wait(1500);
    const B = g.player.body; B.x = W.wx(x) + 1.5; B.z = W.wx(z) + 1.5; B.y = y + 3; B.vy = 0; await wait(800);
    out.beforeRain = g.world.get(x, y, z) === BLOCK.farmland;
    g.day.d = wet; const h = document.getElementById('hint'), up = () => /ฝน|rain|รดน้ำ|water/i.test(h.textContent) && +getComputedStyle(h).opacity > .5; for (let i = 0; i < 60 && !up(); i++) await wait(500); let seen = 0; for (let i = 0; i < 8; i++){ await wait(500); if (up()) seen++; } out.signShownHalfSec = seen; await wait(2500);
    out.wetWant = g.rain.want; out.w = +g.rain.w.toFixed(2); out.mesh = !!g.rain.mesh; out.soaked = g.world.get(x, y, z) === BLOCK.farmwet;
    out.sign = document.getElementById('hint')?.textContent || '';
    return out; });
  console.log(r);
  assert.equal(r.dryWant, 0, 'dry day must not rain');
  assert.ok(r.planted && r.beforeRain, 'test crop planted on dry farmland');
  assert.equal(r.wetWant, 1, 'rainy day turns rain on'); assert.ok(r.w > .9 && r.mesh, 'rain is drawn');
  assert.ok(r.soaked, 'rain waters the crop'); assert.ok(r.signShownHalfSec >= 7, 'rain sign stays on screen at least ~4 s');
  console.log('rain ok');
} finally { await browser.close(); }
