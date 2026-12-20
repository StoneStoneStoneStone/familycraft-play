// Boss Otter's shop on the trading boat: talk, sell, buy, not enough coins, the family order (partly, done, no double reward).
// Needs the local server: node serve.mjs (port 8787). Run: node tests/trade-shop.test.mjs [shotPrefix]
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const W = ms => new Promise(r => setTimeout(r, ms)), C = {}, errs = [], SHOT = process.argv[2];
const p = await b.newPage(); await p.setViewport({ width: 1180, height: 560, deviceScaleFactor: 1.5 });
p.on('pageerror', e => errs.push(String(e))); p.on('response', r => { if (r.status() >= 400 && !/favicon|audio\/bgm/.test(r.url())) errs.push(r.status() + ' ' + r.url()); });
const put = (id, n) => p.evaluate((id, n) => { const I = window.__g.inv, have = I.count(id); if (have > n) I.remove(id, have - n); else if (have < n) I.add(id, n - have, true); }, id, n);
const coins = n => p.evaluate(n => { const c = window.__g.coins, h = c.get(); if (h > n) c.spend(h - n, 'test'); else if (h < n) c.add(n - h, 'test'); }, n);
const S = () => window.__g.room.shop;
try {
  await p.goto('http://localhost:8787/game.html?debug&fresh', { waitUntil: 'networkidle0', timeout: 90000 });
  await p.waitForFunction(() => window.__g?.room?.shop?.n && window.__g.player.model, { timeout: 90000 }); await W(1500);
  C.busts200 = await p.evaluate(async () => (await Promise.all(['greet','story','wink','point','order','joy','sorry','wow','far','bye','laugh'].map(f => fetch('img/npc/otter/' + f + '.webp').then(r => r.ok)))).every(Boolean));
  await p.evaluate(() => window.__g.day.set(2)); await W(500); C.hiddenAtNight = await p.evaluate(() => window.__g.room.shop.n.hidden === true);
  await p.evaluate(() => window.__g.day.set(6.2)); await W(400); C.noTalkWhileArriving = await p.evaluate(() => window.__g.room.shop.n.hidden === true && !window.__g.npcs.near);
  await p.evaluate(() => window.__g.day.set(18.7)); await W(400); C.noTalkWhileLeaving = await p.evaluate(() => window.__g.room.shop.n.hidden === true);
  await p.evaluate(() => window.__g.day.set(2)); await W(200);
  await p.evaluate(() => window.__g.day.set(12)); await W(500); C.shownByDay = await p.evaluate(() => window.__g.room.shop.n.hidden === false && Math.abs(window.__g.room.shop.n.p.y - 2.42) < .01);
  /* walk up and talk: first meeting */
  await p.evaluate(() => { const g = window.__g, n = g.room.shop.n, P = g.player.body; P.x = n.p.x + 1.2; P.z = n.p.z; P.y = 2.02; P.vy = 0; g.npcs.talk(n); });
  await W(900); C.firstTalk = await p.evaluate(() => { const d = document.querySelector('.npc-dlg'); return !!d && /otter\/greet\.webp$/.test(d.querySelector('.bust').src) && document.querySelector('.npc-dlg .who').textContent.length > 0; });
  if (SHOT) await p.screenshot({ path: SHOT + '-talk.jpg', type: 'jpeg', quality: 85 });
  for (let i = 0; i < 12 && await p.evaluate(() => !!document.querySelector('.npc-dlg')); i++){ await p.evaluate(() => window.__g.npcs.next()); await W(120); }
  await W(300); C.shopOpens = await p.evaluate(() => document.getElementById('tradeP').classList.contains('on') && window.__g.room.trade.met === true);
  /* sell */
  await put('corn', 3); await coins(0); const cp = await p.evaluate(() => (window.__TC = null, 0));
  C.sell = await p.evaluate(async () => { const { TUNING } = await import('/engine/data/tuning.js'); const s = window.__g.room.shop; s.sell('corn', 3); return window.__g.coins.get() === 3 * TUNING.crops.sellPrice.corn && window.__g.inv.count('corn') === 0 && /เหรียญ/.test(document.querySelector('#tradeP .line').textContent); });
  if (SHOT){ await p.evaluate(() => window.__g.room.shop.draw()); await W(200); await p.screenshot({ path: SHOT + '-sell.jpg', type: 'jpeg', quality: 85 }); }
  C.sellNone = await p.evaluate(() => { const c = window.__g.coins.get(); window.__g.room.shop.sell('corn', 1); return window.__g.coins.get() === c; });
  /* buy */
  const st = await p.evaluate(async () => { const { dailyStock } = await import('/engine/world/trade-day.js'); return dailyStock(window.__g.room.trade.day)[0]; });
  await coins(st.price); await put(st.id, 0);
  C.buy = await p.evaluate(st => { const s = window.__g.room.shop; s.buy(st.id, st.price); return window.__g.inv.count(st.id) === 1 && window.__g.coins.get() === 0; }, st);
  await coins(st.price - 1);
  C.poor = await p.evaluate(st => { const s = window.__g.room.shop; s.buy(st.id, st.price); return window.__g.inv.count(st.id) === 1 && window.__g.coins.get() === st.price - 1 && /เหรียญยังไม่พอ/.test(document.querySelector('#tradeP .line').textContent); }, st);
  if (SHOT){ await p.evaluate(() => { const s = window.__g.room.shop; s.tab = 'buy'; s.draw(); }); await W(200); await p.screenshot({ path: SHOT + '-buy.jpg', type: 'jpeg', quality: 85 }); }
  /* the family order: half, then the rest, then nothing more */
  const need = await p.evaluate(() => window.__g.room.trade.order.need); const ids = Object.keys(need); await coins(0);
  for (const id of ids) await put(id, Math.max(0, need[id] - 1));
  C.orderPart = await p.evaluate(ids => { const s = window.__g.room.shop, o = window.__g.room.trade.order; s.give(); return !o.done && ids.every(id => o.got[id] === o.need[id] - 1 && window.__g.inv.count(id) === 0); }, ids);
  for (const id of ids) await put(id, 5);
  if (SHOT){ await p.evaluate(() => { const s = window.__g.room.shop; s.tab = 'order'; s.draw(); }); await W(200); await p.screenshot({ path: SHOT + '-order.jpg', type: 'jpeg', quality: 85 }); }
  C.orderDone = await p.evaluate(async ids => { const { orderPay } = await import('/engine/world/trade-day.js'); const s = window.__g.room.shop, o = window.__g.room.trade.order; s.give(); return o.done && window.__g.coins.get() === orderPay(o) && orderPay(o) >= 15 &&   /* economy fix 2026-12-20: the boat's price of the order + bonus, never under 15 */ ids.every(id => window.__g.inv.count(id) === 4); }, ids);
  C.noDouble = await p.evaluate(ids => { const s = window.__g.room.shop, c = window.__g.coins.get(); s.give(); s.payIfDone(); return window.__g.coins.get() === c && ids.every(id => window.__g.inv.count(id) === 4); }, ids);
  C.carryUnfinishedOnly = await p.evaluate(() => { const R = window.__g.room.trade, d = R.day; R.newDay(); return R.day === d + 1 && R.order.day === d + 1 && !R.order.done; });
  /* review fixes: selling tells the hotbar (bus 'inv'); a full bag gives the coins back */
  C.sellRefreshesBag = await p.evaluate(() => { const g = window.__g, s = g.room.shop; let n = 0; const off = g.bus.on('inv', () => n++); g.inv.add('corn', 2, true); s.sell('corn', 2); off && off(); return n > 0; });
  C.fullBagRefund = await p.evaluate(() => { const g = window.__g, s = g.room.shop, I = g.inv; g.coins.add(20); const c = g.coins.get(), a = I.add; I.add = () => 0; s.buy('rope', 3); I.add = a; return g.coins.get() === c; });
  /* shop left open when the boat sails: the panel closes and nothing can be bought or sold after that */
  C.closesWhenSailing = await p.evaluate(async () => { const g = window.__g, S = g.room.shop, P = g.player.body, W = g.world; P.x = W.wx(54); P.z = W.wx(90); P.y = W.top(54, 90) + .02; P.vy = 0; g.day.set(17.9); await new Promise(r => setTimeout(r, 300)); S.open(); g.coins.add(50); g.inv.add('corn', 3, true);
    g.day.set(18.7); await new Promise(r => setTimeout(r, 400)); const c = g.coins.get(), k = g.inv.count('corn'); S.buy('rope', 3); S.sell('corn', 3); S.give();
    const ok = !S.isOpen && !S.el.classList.contains('on') && g.coins.get() === c && g.inv.count('corn') === k; return ok || JSON.stringify({ open: S.isOpen, ph: g.room.trade.phase, dc: g.coins.get() - c, dk: g.inv.count('corn') - k }); });
} catch (e) { errs.push('test: ' + e.message); }
C.noErrors = errs.length === 0;
console.log(JSON.stringify(C), errs.slice(0, 5).join('\n'));
await b.close(); process.exit(Object.values(C).every(Boolean) ? 0 : 1);
