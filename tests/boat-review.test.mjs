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
// Keep the driver on the stick until the pool or berth is in reach. Aim back from either arrival slot.
async function drive(p,inbound = false){
  const r = await p.evaluate(inbound => {
    const g = __g, V = g.room.voyage, P = g.player, B = P.body, stick = g.input.move;
    if (!V.tug || V.inbound !== inbound) return false;
    const target = inbound ? V.dock : V.gate.position;
    // The guest pulls through to the centre so the host can enter behind them.
    const there = () => inbound ? V.canDock() : V.insideGate(B,P.mode) &&
      (!g.net.guest || Math.hypot(B.x-target.x,B.z-target.z) < 1);
    for (let i = 0; i < 900 && !there(); i++){
      const a = Math.atan2(target.x-B.x,target.z-B.z) - g.cam.yaw;
      stick.x = -Math.sin(a); stick.y = -Math.cos(a); P.update(1/60,i/60);
    }
    stick.x = stick.y = 0;
    if (!there()) return false;
    V.update(0,g.clock.elapsedTime);
    if (inbound && !V.button.hidden) V.button.click();
    return !inbound || P.mode === 'walk';
  },inbound);
  assert.ok(r,inbound ? 'steer to berth and go ashore' : 'enter the pool');
}
// Record attempts across both reloads. Only successful requests should reach the relay.
async function watch(p,failures){
  await p.evaluate(failures => {
    const send = window.fetch, N = __g.net, packet = N.send.bind(N);
    N.send = m => { if (m.k === 'go') sessionStorage.setItem('queued-go',m.room); return packet(m); };
    window.fetch = (u,o) => {
      if (/fc\/room\//.test(String(u)) && o?.method === 'POST'){
        const m = JSON.parse(o.body);
        if (m.k === 'go'){
          const attempts = JSON.parse(sessionStorage.getItem('test-go') || '[]');
          attempts.push([m.room,o.keepalive,m.f === __g.net.id]); sessionStorage.setItem('test-go',JSON.stringify(attempts));
          if (failures-- > 0) return Promise.resolve(new Response(null,{ status:500 }));
        }
      }
      return send(u,o);
    };
  },failures);
}
async function arrived(p,room,role,code){
  assert.ok(await wait(p,(room,role,code) => {
    const g = window.__g, N = g?.net, V = g?.room?.voyage;
    if (!g?.player?.model || g.room.id !== room || document.querySelector('#load') || !V?.inbound) return false;
    const a = [...N.remotes.values()][0];
    return N.code === code && new URL(location.href).searchParams.get(role) === code && (role === 'host' ? N.host : N.shared && N.guest) &&
      a?.s?.mode === 'boat' && a.tug && V.tug && a.tug !== V.tug && a.tug.userData.lamp.intensity > 0 && V.tug.userData.lamp.intensity > 0 &&
      Math.hypot(a.s.x-g.player.body.x,a.s.z-g.player.body.z) > 1;
  },60000,room,role,code),role + ' arrives at night in ' + room);
  await W(2000);
  const r = await p.evaluate(() => {
    const g = __g, V = g.room.voyage;
    return { room:g.room.id, mode:g.player.mode, queued:sessionStorage.getItem('queued-go'), loop:!!(g.net.traveling || g.net.leavingRoom || V.insideGate(g.player.body,g.player.mode)),
      attempts:JSON.parse(sessionStorage.getItem('test-go') || '[]') };
  });
  const rooms = room === 'skull' ? ['skull','skull','skull'] : ['skull','skull','skull','home'];
  assert.deepEqual(r,{ room,mode:'boat',queued:null,loop:false,attempts:role === 'host' ? rooms.map(id => [id,true,true]) : [] });
}
try {
  /* 1. the home save after a trip puts the player on the jetty, not out at sea */
  let p = await open(0, '&fresh'); await give(p); await p.evaluate(() => __g.room.tryBuildBoat(__g)); await board(p);
  const H = await p.evaluate(async () => (await import('./engine/data/tuning.js')).TUNING.harbour);
  const fields = readFileSync('admin.html','utf8').match(/\bharbourFields\s*:\s*\{([^}]*)\}/)?.[1];
  for (const [key,v] of Object.entries({ ...H, ...H.camp })) if (typeof v === 'number')
    assert.match(fields,new RegExp(`(?:^|,)\\s*['"]?${key}['"]?\\s*:\\s*['"][^'"]*[ก-๙]`),'Thai label for harbour.' + key);
  const jetty = await p.evaluate(() => __g.room.jetty(__g));
  await drive(p); assert.ok(await wait(p, () => __g.room.id === 'skull' && __g.player.mode === 'boat'));
  C.savedOnJetty = await p.evaluate(j => { const { x, z } = JSON.parse(localStorage.getItem('fc-save2-home')).player; return x === j.x && z === j.z; },jetty);
  /* 1b. an old save already out at sea is moved to the jetty on load */
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('fc-save2-home')); s.player.x = 60; s.player.z = 40; localStorage.setItem('fc-save2-home', JSON.stringify(s)); sessionStorage.clear(); });
  await p.goto(base, { timeout: 90000 }); await wait(p, () => __g?.room?.id === 'home' && __g.player.model, 60000); await W(1500);
  C.seaSaveMovedToJetty = await p.evaluate(() => { const b = __g.player.body, j = __g.room.jetty(__g); return Math.hypot(b.x-j.x,b.z-j.z) < .1; });
  C.noDeck = await p.evaluate(() => !__g.room.boatRing && !__g.room.voyage.tug && __g.player.mode === 'walk');
  /* 5. a solo player coming out of the dungeon is not told they are on a partner's island */
  await p.evaluate(() => sessionStorage.setItem('fc-arrive', 'dungeon')); await p.goto(base + '&room=skull', { timeout: 90000 });
  assert.ok(await wait(p, () => __g?.room?.id === 'skull' && !!__g.player.model, 60000));
  C.soloSkullMessage = await p.evaluate(() => !document.getElementById('hint').textContent.includes(__g.t('together_in')));
  await p.close();
  /* The guest pays once. Even at night the host leads both trips under the same family code. */
  const host = await open(0,'&net=wifi&fresh');
  const code = await host.evaluate(async () => { __g.day.set(22); await __g.net.make(); return __g.net.code; });
  const guest = await open(1,'&net=wifi&join=' + code);
  assert.ok(await wait(host,() => [...__g.net.remotes.values()].some(r => r.s),45000));
  assert.ok(await wait(guest,() => __g.net.shared && __g.net.hostId));
  await give(guest); assert.ok(await guest.evaluate(() => __g.room.tryBuildBoat(__g)));
  for (const page of [host,guest]) assert.ok(await wait(page,() => __g.room.boatBuilt && __g.room.voyage.pad.visible && !__g.room.boatPending));
  for (const room of ['skull','home']){
    await watch(host,room === 'skull' ? 2 : 0); await watch(guest,0);
    for (const page of [guest,host]){
      if (room === 'skull') await board(page);
      else assert.ok(await page.evaluate(() => {
        const V = __g.room.voyage; V.update(0,0); if (!V.button.hidden) V.button.click(); return !!V.tug && !V.inbound;
      }));
      await drive(page);
      if (page === guest) assert.ok(await wait(host,() => {
        const s = [...__g.net.remotes.values()][0]?.s; return __g.room.voyage.insideGate(s,s?.mode);
      }));
    }
    await Promise.all([arrived(host,room,'host',code),arrived(guest,room,'join',code)]);
    // Let the nearer driver land first so the other hull has a clear approach.
    const pages = [host,guest], xs = await Promise.all(pages.map(page => page.evaluate(() => __g.player.body.x)));
    if (xs[0] > xs[1]) pages.reverse();
    await drive(pages[0],true);
    assert.ok(await wait(pages[1],() => [...__g.net.remotes.values()][0]?.s?.mode === 'walk'));
    await drive(pages[1],true);
  }
  await guest.close(); await host.close();
  /* A persistent relay failure must leave the driver in control. */
  const solo = await open(0,'&net=wifi&fresh'); await solo.evaluate(async () => { await __g.net.make(); }); await give(solo); await solo.evaluate(() => __g.room.tryBuildBoat(__g));
  await watch(solo,Infinity); await board(solo); await drive(solo);
  assert.ok(await wait(solo,() => JSON.parse(sessionStorage.getItem('test-go') || '[]').length >= 2 && !__g.net.leavingRoom));
  C.controlComesBack = await solo.evaluate(() => {
    const g = __g, P = g.player, x = P.body.x;
    P.speed = 0; g.input.move.y = -1; P.update(.1,0); g.input.move.y = 0;
    return !g.net.traveling && !g.net.leavingRoom && !g.talking && P.body.x > x && P.mode === 'boat';
  });
} finally { console.log(JSON.stringify(C, null, 1)); console.log('errors', errs.slice(0, 5)); await Promise.all(B.map(b => b.close())); }
const failed = Object.entries(C).filter(([, v]) => !v).map(([k]) => k);
console.log(failed.length || errs.length ? 'FAILED: ' + failed.join(', ') : 'PASS ' + Object.keys(C).length);
assert.equal(failed.length, 0); assert.equal(errs.length, 0);
