// Review fixes for the family boat (2026-12-05 final review). Needs: node serve.mjs (port 8901). Run: node tests/boat-review.test.mjs
import assert from 'node:assert/strict';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const launch = () => puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new',
  args: ['--mute-audio', '--use-angle=metal', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const B = [await launch(), await launch()], C = {}, errs = [], W = ms => new Promise(r => setTimeout(r, ms));
const url = new URL(process.env.URL || 'http://127.0.0.1:8901/game.html?debug&fresh');
url.searchParams.delete('fresh'); const base = url.href;
const wait = async (page, fn, ms = 30000, ...a) => { const end = Date.now() + ms; while (Date.now() < end){ try { if (await page.evaluate(fn, ...a)) return true; } catch {} await W(200); } return false; };
async function open(i, q){ const p = await B[i].newPage(); await p.setViewport({ width: 1180, height: 560 }); p.on('pageerror', e => errs.push(String(e)));
  await p.goto(base + q, { timeout: 90000 }); await wait(p, async () => { const g = window.__g; if (!g?.player?.model || document.querySelector('#load')) return false; await g.room.ready; return true; }, 90000); await W(1500); return p; }
const give = p => p.evaluate(() => { const I = window.__g.inv; I.add('planks', 12, true); I.add('rope', 3, true); });
const board = p => p.evaluate(() => { const g = window.__g, R = g.room.boatRing, P = g.player.body; P.x = R.x; P.z = R.z; P.y = R.y + .01; P.vy = 0; });
const jetty = 'Math.hypot(x - __g.world.wx(82), z - (__g.world.wx(82) + .5)) < 3';
try {
  /* 1. the home save after a trip puts the player on the jetty, not out at sea */
  let p = await open(0, '&fresh'); await give(p); await p.evaluate(() => __g.room.tryBuildBoat(__g)); await board(p);
  await wait(p, () => __g.room.id === 'skull');
  C.savedOnJetty = await p.evaluate(() => { const { x, z } = JSON.parse(localStorage.getItem("fc-save2-home")).player; return Math.hypot(x - (82 - 51.5), z - (82 - 51.5 + .5)) < 3; });   /* home cells: wx(c) = c - 51.5 (v6 island is 104 wide; the dock moved 8 rows south with the new north rows) */
  /* 1b. an old save already out at sea is moved to the jetty on load */
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('fc-save2-home')); s.player.x = 60; s.player.z = 40; localStorage.setItem('fc-save2-home', JSON.stringify(s)); sessionStorage.clear(); });
  await p.goto(base, { timeout: 90000 }); await wait(p, () => __g?.room?.id === 'home' && __g.player.model, 60000); await W(1500);
  C.seaSaveMovedToJetty = await p.evaluate(j => { const { x, z } = __g.player.body; return eval(j); }, jetty);
  /* 4. setSail with no ring does not throw */
  C.sailWithoutRing = await p.evaluate(() => { const g = __g, R = g.room, ring = R.boatRing; R.boatRing = null; try { R.setSail(g, false); return true; } catch { return false; } finally { R.boatRing = ring; R.sail = null; } });
  /* 5. a solo player coming out of the dungeon is not told they are on a partner's island */
  await p.evaluate(() => sessionStorage.setItem('fc-arrive', 'dungeon')); await p.goto(base + '&room=skull', { timeout: 90000 });
  await wait(p, () => __g?.room?.id === 'skull' && __g.player.model, 60000);
  C.soloSkullMessage = await p.evaluate(() => !document.getElementById('hint').textContent.includes(__g.t('together_in')));
  await p.close();
  /* 2 + 3. host and guest: the guest sees the boat as soon as the host builds it; a failed travel POST is retried */
  const host = await open(0, '&net=wifi&fresh'); const code = await host.evaluate(async () => { await __g.net.make(); return __g.net.code; });
  const guest = await open(1, '&net=wifi&join=' + code);
  await wait(host, () => [...__g.net.remotes.values()].some(r => r.s), 45000); await wait(guest, () => !!__g.net.hostId, 30000); await W(1500);
  await give(host); await host.evaluate(() => __g.room.tryBuildBoat(__g));
  C.guestSeesNewBoat = await wait(guest, () => __g.room.boatBuilt && !!__g.room.boatRing && __g.room.boat.visible, 8000);
  await host.evaluate(() => { const f = window.fetch; let n = 0; window.fetch = (u, o) => /fc\/room\//.test(String(u)) && o?.method === 'POST' && JSON.parse(o.body).k === 'go' && n++ < 2 ? Promise.resolve(new Response(null, { status: 500 })) : f(u, o); });
  for (const g of [guest, host]) await board(g);
  C.retriesAfterFailedPost = await wait(host, () => __g.room.id === 'skull', 30000) && await wait(guest, () => __g.room.id === 'skull', 30000);
  /* 3b. if travel never happens, the boat stops and control comes back */
  await host.evaluate(() => { __g.net.leave?.(); });
  const solo = await open(0, '&net=wifi&fresh'); await solo.evaluate(async () => { await __g.net.make(); }); await give(solo); await solo.evaluate(() => __g.room.tryBuildBoat(__g));
  await solo.evaluate(() => { const f = window.fetch; window.fetch = (u, o) => /fc\/room\//.test(String(u)) && o?.method === 'POST' && JSON.parse(o.body).k === 'go' ? Promise.resolve(new Response(null, { status: 500 })) : f(u, o); });
  await board(solo); const sailed = await wait(solo, () => !!__g.room.sail, 10000);
  C.controlComesBack = sailed && await wait(solo, () => __g.room.id === 'home' && !__g.room.sail && !__g.talking && __g.room.boat.position.x < __g.world.wx(91), 25000);
} finally { console.log(JSON.stringify(C, null, 1)); console.log('errors', errs.slice(0, 5)); await Promise.all(B.map(b => b.close())); }
const failed = Object.entries(C).filter(([, v]) => !v).map(([k]) => k);
console.log(failed.length || errs.length ? 'FAILED: ' + failed.join(', ') : 'passed ' + Object.keys(C).length);
assert.equal(failed.length, 0); assert.equal(errs.length, 0);
