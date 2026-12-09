// Daily trading boat at the home pier: in at dawn, docked by day, away at night, waits for riders, day counter, save/load.
// Needs the local server: node serve.mjs (port 8787). Run: node tests/trade-boat-day.test.mjs [arrive.jpg]
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const W = ms => new Promise(r => setTimeout(r, ms)), C = {}, errs = [];
const p = await b.newPage(); await p.setViewport({ width: 1180, height: 560, deviceScaleFactor: 1.5 });
p.on('pageerror', e => errs.push(String(e))); p.on('response', r => { if (r.status() >= 400 && !/favicon|audio\/bgm/.test(r.url())) errs.push(r.status() + ' ' + r.url()); });
const ready = async () => { await p.waitForFunction(() => window.__g && window.__g.player && window.__g.player.model && window.__g.room.trade, { timeout: 90000 }); await W(2000); };
const at = h => p.evaluate(h => { window.__g.day.set(h); }, h);
const state = () => p.evaluate(async () => { const { TRADE_BOAT: T } = await import('/engine/rooms/home-island.js'); const g = window.__g, R = g.room.trade, m = R.mesh, W = g.world;
  return { day: R.day, phase: R.phase, visible: m.visible, atDock: Math.abs(m.position.x - W.wx(T.cx)) < .3 && Math.abs(m.position.z - W.wx(T.cz)) < .3, deck: W.get(T.cx, T.deckY - 1, T.cz) === 26, plank: R.plank.visible, z: m.position.z }; });
try {
  await p.goto('http://localhost:8787/game.html?debug&fresh', { waitUntil: 'networkidle0', timeout: 90000 }); await ready();
  await at(2); await W(600); let s = await state(); C.awayAtNight = !s.visible && !s.deck && !s.plank;
  await at(12); await W(600); s = await state(); C.dockedAtNoon = s.visible && s.atDock && s.deck && s.plank;
  const d = s.day; await at(20); await W(300); await at(12); await W(300); s = await state(); C.dayUpAfterSleep = s.day === d + 1;
  await p.evaluate(() => { const R = window.__g.room.trade; R.horns = 0; const h = R.horn.bind(R); R.horn = () => { R.horns++; h(); }; });
  await at(5.9); await W(300); await at(6.1); await W(400); C.hornOnArrive = await p.evaluate(() => window.__g.room.trade.horns === 1);
  await at(12); await W(300); C.noHornWhileDocked = await p.evaluate(() => window.__g.room.trade.horns === 1);
  await at(18.6); await W(400); C.hornOnLeave = await p.evaluate(() => window.__g.room.trade.horns === 2);
  await at(18.45); await W(400); C.jitterKeepsLeaving = await p.evaluate(() => { const R = window.__g.room.trade; return R.leaveU > 0 && R.horns === 2; }) && !(await state()).deck;
  await at(6.25); await W(400); s = await state(); C.arrivingOutAtSea = s.visible && !s.deck && s.z > (await p.evaluate(() => window.__g.room.trade.home.z)) + 3;
  if (process.argv[2]){ await p.evaluate(async () => { const g = window.__g, P = g.player.body, W = g.world; P.x = W.wx(54); P.z = W.wx(86); P.y = W.top(54, 86) + .01; g.cam.yaw = Math.PI - .25; g.cam.pitch = .3; }); await W(1200); await p.screenshot({ path: process.argv[2], type: 'jpeg', quality: 85 }); }
  /* a rider on deck at leaving time: the boat waits; once off, it sails */
  await at(12); await W(500);
  await p.evaluate(async () => { const { TRADE_BOAT: T } = await import('/engine/rooms/home-island.js'); const g = window.__g, P = g.player.body, W = g.world; P.x = W.wx(T.cx); P.z = W.wx(T.cz + 1); P.y = T.deckY + .02; P.vy = 0; });
  await W(500); await at(18.6); await W(3000); s = await state(); C.waitsForRider = s.atDock && s.deck;
  await p.evaluate(async () => { const g = window.__g, P = g.player.body, W = g.world; P.x = W.wx(54); P.z = W.wx(90); P.y = W.top(54, 90) + .02; P.vy = 0; g.day.set(18.6); });
  await p.waitForFunction(() => { const R = window.__g.room.trade; return R.leaveU > .5; }, { timeout: 30000 }).catch(() => {});
  s = await state(); C.leavesWhenOff = !s.deck && s.z > (await p.evaluate(() => window.__g.room.trade.home.z)) + 4;
  /* save/load at night and at day */
  await at(2); await W(400); await p.evaluate(() => window.__g.save()); await p.goto('http://localhost:8787/game.html?debug', { waitUntil: 'networkidle0' }); await ready();
  s = await state(); C.loadNight = !s.visible && !s.deck;
  await at(13); await W(400); const dSaved = (await state()).day; await p.evaluate(() => window.__g.save()); await p.goto('http://localhost:8787/game.html?debug', { waitUntil: 'networkidle0' }); await ready();
  s = await state(); C.loadDay = s.visible && s.deck && s.day === dSaved;
  /* review fixes: a rider who stays aboard all night keeps the deck at dawn; a rider saved at dusk reloads on a deck, not in the sea */
  const onDeck = () => p.evaluate(async () => { const { TRADE_BOAT: T } = await import('/engine/rooms/home-island.js'); const g = window.__g, P = g.player.body, W = g.world; P.x = W.wx(T.cx); P.z = W.wx(T.cz + 1); P.y = T.deckY + .02; P.vy = 0; });
  const offDeck = () => p.evaluate(() => { const g = window.__g, P = g.player.body, W = g.world; P.x = W.wx(54); P.z = W.wx(90); P.y = W.top(54, 90) + .02; P.vy = 0; });
  await at(12); await W(400); await onDeck(); await W(400); await at(18.6); await W(600); await at(2); await W(600); await at(6.2); await W(800);
  s = await state(); C.riderKeptOvernight = s.deck && s.atDock; await offDeck(); await W(300);
  await at(12); await W(400); await onDeck(); await W(400); await at(18.6); await W(800); await p.evaluate(() => window.__g.save());
  await p.goto('http://localhost:8787/game.html?debug', { waitUntil: 'networkidle0' }); await ready(); await W(1000);
  s = await state(); C.riderSafeOnReload = s.deck && await p.evaluate(async () => { const { TRADE_BOAT: T } = await import('/engine/rooms/home-island.js'); return window.__g.player.body.y > T.deckY - .3; });
} catch (e) { errs.push('test: ' + e.message); }
C.noErrors = errs.length === 0;
console.log(JSON.stringify(C), errs.slice(0, 5).join('\n'));
await b.close(); process.exit(Object.values(C).every(Boolean) ? 0 : 1);
