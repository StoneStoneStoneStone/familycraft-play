// Review fixes for the family boat (2026-12-05 final review). Needs: node serve.mjs (port 8901). Run: node tests/boat-review.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const launch = () => puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new',
  args: ['--mute-audio', '--use-angle=metal', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const B = [await launch(), await launch()], C = {}, errs = [], W = ms => new Promise(r => setTimeout(r, ms));
const url = new URL(process.env.URL || 'http://127.0.0.1:8901/game.html?debug&fresh');
url.searchParams.delete('fresh'); const base = url.href;
const wait = async (page, fn, ms = 30000, ...a) => { const end = Date.now() + ms; while (Date.now() < end){ try { if (await page.evaluate(fn, ...a)) return true; } catch {} await W(200); } return false; };
async function open(i, q){ const p = await B[i].newPage(); await p.setViewport({ width: 844, height: 390 }); p.on('pageerror', e => errs.push(String(e)));
  await p.goto(base + q, { timeout: 90000 }); await wait(p, async () => { const g = window.__g; if (!g?.player?.model || document.querySelector('#load')) return false; await g.room.ready; return true; }, 90000); await W(1500); return p; }
const give = p => p.evaluate(() => { const I = window.__g.inv; I.add('planks', 12, true); I.add('rope', 3, true); });
async function board(p){
  await p.waitForFunction(() => __g.room.walrus?.npc.act);
  await p.evaluate(() => {
    const g = __g, n = g.room.walrus.npc; g.player.spawn(n.p.x,n.p.z); g.npcs.tryTalk(n);
    const btn = g.npcs.dlg.querySelector('.next'); if (g.npcs.tw) btn.click(); btn.click();
    if (!g.room.voyage.tug) throw Error('Captain did not launch the tug');
  });
}
// Request the existing handoff explicitly. Boarding itself never sends a travel packet.
const cross = p => p.evaluate(async () => (await import('./engine/rooms/dungeon/travel.js')).leadTravel(__g,'skull'));
try {
  /* 1. the home save after a trip puts the player on the jetty, not out at sea */
  let p = await open(0, '&fresh'); await give(p); await p.evaluate(() => __g.room.tryBuildBoat(__g)); await board(p);
  const H = await p.evaluate(async () => (await import('./engine/data/tuning.js')).TUNING.harbour);
  const fields = readFileSync('admin.html','utf8').match(/\bharbourFields\s*:\s*\{([^}]*)\}/)?.[1];
  for (const [key,v] of Object.entries({ ...H, ...H.camp })) if (typeof v === 'number')
    assert.match(fields,new RegExp(`(?:^|,)\\s*['"]?${key}['"]?\\s*:\\s*['"][^'"]*[ก-๙]`),'Thai label for harbour.' + key);
  const jetty = await p.evaluate(() => __g.room.jetty(__g));
  await cross(p); assert.ok(await wait(p, () => __g.room.id === 'skull' && __g.player.mode === 'boat'));
  C.savedOnJetty = await p.evaluate(j => { const { x, z } = JSON.parse(localStorage.getItem('fc-save2-home')).player; return x === j.x && z === j.z; },jetty);
  /* 1b. an old save already out at sea is moved to the jetty on load */
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('fc-save2-home')); s.player.x = 60; s.player.z = 40; localStorage.setItem('fc-save2-home', JSON.stringify(s)); sessionStorage.clear(); });
  await p.goto(base, { timeout: 90000 }); await wait(p, () => __g?.room?.id === 'home' && __g.player.model, 60000); await W(1500);
  C.seaSaveMovedToJetty = await p.evaluate(() => { const b = __g.player.body, j = __g.room.jetty(__g); return Math.hypot(b.x-j.x,b.z-j.z) < .1; });
  C.noDeck = await p.evaluate(() => !__g.room.boatRing && !__g.room.voyage.tug && __g.player.mode === 'walk');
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
  C.guestSeesNewBoat = await wait(guest, () => __g.room.boatBuilt && __g.room.voyage.pad.visible && !__g.room.boatRing, 8000);
  await host.evaluate(() => { const f = window.fetch; let n = 0; window.fetch = (u, o) => /fc\/room\//.test(String(u)) && o?.method === 'POST' && JSON.parse(o.body).k === 'go' && n++ < 2 ? Promise.resolve(new Response(null, { status: 500 })) : f(u, o); });
  for (const g of [guest, host]) await board(g);
  for (let i = 0; i < 2; i++){
    await cross(host);
    assert.ok(await host.evaluate(() => !__g.net.leavingRoom && !__g.net.traveling && __g.player.mode === 'boat'));
  }
  await cross(host);
  C.retriesAfterFailedPost = await wait(host, () => __g.room.id === 'skull', 30000) && await wait(guest, () => __g.room.id === 'skull', 30000);
  /* A failed handoff leaves the driver in control. */
  await host.evaluate(() => { __g.net.leave?.(); });
  const solo = await open(0, '&net=wifi&fresh'); await solo.evaluate(async () => { await __g.net.make(); }); await give(solo); await solo.evaluate(() => __g.room.tryBuildBoat(__g));
  await solo.evaluate(() => { const f = window.fetch; window.fetch = (u, o) => /fc\/room\//.test(String(u)) && o?.method === 'POST' && JSON.parse(o.body).k === 'go' ? Promise.resolve(new Response(null, { status: 500 })) : f(u, o); });
  await board(solo); await cross(solo);
  C.controlComesBack = await solo.evaluate(() => {
    const g = __g, P = g.player, x = P.body.x;
    g.input.move.y = -1; P.update(.1,0); g.input.move.y = 0;
    return !g.net.traveling && !g.net.leavingRoom && !g.talking && P.body.x > x && P.mode === 'boat';
  });
} finally { console.log(JSON.stringify(C, null, 1)); console.log('errors', errs.slice(0, 5)); await Promise.all(B.map(b => b.close())); }
const failed = Object.entries(C).filter(([, v]) => !v).map(([k]) => k);
console.log(failed.length || errs.length ? 'FAILED: ' + failed.join(', ') : 'PASS ' + Object.keys(C).length);
assert.equal(failed.length, 0); assert.equal(errs.length, 0);
