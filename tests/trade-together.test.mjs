// Boss Otter's family order with two devices (home Wi-Fi relay in serve.mjs): a guest's hand-in counts on the host, each player gets the reward once.
// Run: node tests/trade-together.test.mjs
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const BASE = 'http://localhost:8787/';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const errs = [], C = {}, W = ms => new Promise(r => setTimeout(r, ms));
async function open(url){ const ctx = await b.createBrowserContext(); const p = await ctx.newPage(); await p.setViewport({ width: 900, height: 560 });
  p.on('pageerror', e => errs.push(String(e))); p.on('response', r => { if (r.status() >= 400 && !/favicon|audio\/bgm/.test(r.url())) errs.push(r.status() + ' ' + r.url()); });
  await p.goto(url, { waitUntil: 'networkidle0', timeout: 90000 }); await p.waitForFunction(() => window.__g?.room?.shop?.n, { timeout: 90000 }); await W(1500); return p; }
const run = (p, code) => p.evaluate(new Function('return (async()=>{const g=window.__g, S=g.room.shop, R=g.room.trade, I=g.inv, N=g.net; const put=(id,n)=>{const h=I.count(id); if(h>n) I.remove(id,h-n); else if(h<n) I.add(id,n-h,true);}; ' + code + '})()'));
try {
  const A = await open(BASE + 'game.html?debug&fresh'), B = await open(BASE + 'game.html?debug&fresh');
  await run(A, `g.day.set(12)`);
  const code = await run(A, `await N.make(); return N.code`); await run(B, `await N.join('${code}')`); await W(3000);
  C.connected = (await run(B, `return N.status`)) === 'together';
  C.sameOrder = (await run(A, `return JSON.stringify(R.order.need)`)) === (await run(B, `return JSON.stringify(R.order.need)`));
  const need = JSON.parse(await run(A, `return JSON.stringify(R.order.need)`)), ids = Object.keys(need), first = ids[0];
  for (const id of ids){ await run(A, `put('${id}',0)`); await run(B, `put('${id}',0)`); }
  await run(A, `g.coins.add(0)`); const a0 = await run(A, `return g.coins.get()`), b0 = await run(B, `return g.coins.get()`);
  /* the host only takes a guest's hand-in at the boat (economy fix 2026-12-20): the guest walks up to Boss Otter first */
  await run(B, `const n = S.n, P = g.player.body; P.x = n.p.x - 1.5; P.z = n.p.z; P.y = n.p.y + .2; P.vy = 0`); await W(1500);
  /* guest hands in 1 of the first crop */
  await run(B, `put('${first}',1); S.give()`); await W(1500);
  C.guestCountsOnHost = await run(A, `return R.order.got['${first}']===1`);
  C.guestBagTaken = await run(B, `return I.count('${first}')===0 && R.order.got['${first}']===1`);
  /* host finishes the rest */
  await run(A, `${JSON.stringify(ids)}.forEach(id=>put(id,10)); S.give()`); await W(1500);
  C.doneBoth = await run(A, `return R.order.done`) && await run(B, `return R.order.done`);
  C.sameDay = (await run(A, `return R.day`)) === (await run(B, `return R.day`));
  const T = await run(A, `const { orderPay } = await import('/engine/world/trade-day.js'); return orderPay(R.order)`);   /* economy fix 2026-12-20: an order pays the boat's price of its crops + bonus, never under 15 */
  C.hostPaidOnce = (await run(A, `return g.coins.get()`)) === a0 + T;
  C.guestPaidOnce = (await run(B, `return g.coins.get()`)) === b0 + T;
  await run(A, `S.afterOrder()`); await W(1200);
  C.noDouble = (await run(A, `return g.coins.get()`)) === a0 + T && (await run(B, `return g.coins.get()`)) === b0 + T;
  /* review fixes */
  const bNow = await run(B, `return g.coins.get()`);
  await B.goto(BASE + 'game.html?debug', { waitUntil: 'load', timeout: 90000 });   /* 'load' + the shop check below: with the v6 island loading in two contexts, networkidle0 sometimes never fired (no request open, 2026-12-10) */ await B.waitForFunction(() => window.__g?.room?.shop?.n, { timeout: 90000 }); await W(1500);
  await run(B, `await N.join('${code}')`); await W(3500);
  C.guestReloadNoRepay = (await run(B, `return g.coins.get()`)) === bNow;
  await run(A, `R.newDay()`); await W(1500);
  C.newDayToGuest = (await run(A, `return R.day + JSON.stringify([Object.entries(R.order.need).sort(), Object.entries(R.order.got).sort(), R.order.done])`)) === (await run(B, `return R.day + JSON.stringify([Object.entries(R.order.need).sort(), Object.entries(R.order.got).sort(), R.order.done])`));
  const f2 = Object.keys(JSON.parse(await run(A, `return JSON.stringify(R.order.need)`)))[0];
  await run(B, `const n = S.n, P = g.player.body; P.x = n.p.x - 1.5; P.z = n.p.z; P.y = n.p.y + .2; P.vy = 0`); await W(1500);   /* back at the boat after the reload */
  await run(B, `put('${f2}',1); S.give(); S.give()`); await W(1500);
  C.noPhantomHandIn = (await run(A, `return R.order.got['${f2}']`)) === 1 && (await run(B, `return I.count('${f2}')`)) === 0;
  const bc = await run(B, `return g.coins.get()`); await run(B, `put('corn',3); S.sell('corn',3); S.buy('rope',1)`);
  C.guestNoSellBuy = (await run(B, `return g.coins.get()`)) === bc && (await run(B, `return I.count('corn')`)) === 3;
} catch (e) { errs.push('test: ' + e.message); }
C.noErrors = errs.length === 0;
console.log(JSON.stringify(C), errs.slice(0, 5).join('\n'));
await b.close(); process.exit(Object.values(C).every(Boolean) ? 0 : 1);
