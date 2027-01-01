// One family boat, paid for by one bag. Run against serve.mjs with node tests/boat-build-coop.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';

const base = new URL(process.env.URL || 'http://127.0.0.1:8901/game.html?debug&fresh');
base.searchParams.set('net', 'wifi');
const browsers = [], errs = [], kit = { planks:12, rope:3 }, empty = { planks:0, rope:0 };
async function open(code){
  const b = await puppeteer.launch({ executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless:'new',
    args:['--mute-audio','--use-angle=metal','--ignore-gpu-blocklist','--enable-gpu','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'] });
  browsers.push(b);
  const p = await b.newPage(), url = new URL(base);
  if (code){ url.searchParams.delete('fresh'); url.searchParams.set('join', code); }
  p.on('pageerror', e => errs.push(String(e)));
  await p.setViewport({ width:844, height:390, deviceScaleFactor:1 });
  await p.goto(url.href, { timeout:90000 });
  await p.waitForFunction(() => window.__g?.player?.model && !document.querySelector('#load'), { timeout:90000 });
  await p.evaluate(async () => { await window.__g.room.ready; });
  if (code) await p.waitForFunction(() => __g.net.shared && __g.net.hostId, { timeout:45000 });
  await p.evaluate(() => {
    const g = window.__g, N = g.net, send = N.send.bind(N), recv = N.recv.bind(N), track = g.track.bind(g);
    const t = window.probe = { requests:[], receipts:[], builds:0, travel:0, dropped:0, send };
    t.bag = () => ({ planks:g.inv.count('planks'), rope:g.inv.count('rope') });
    g.track = (k, ...args) => { if (k === 'boat_build') t.builds++; return track(k, ...args); };
    // Hold just the requests so both children can press before either sees a result.
    N.send = m => {
      if (m.k === 'bbuild'){ t.requests.push({ ...m }); if (t.hold) return; }
      if (m.k === 'bbok' && m.ok && t.drop && !t.dropped){ t.dropped++; return; }
      if (m.k === 'go' || m.k === 'sail') t.travel++;
      return send(m);
    };
    N.recv = m => {
      if (m.k === 'bbok' && m.f === N.hostId && m.to === N.id) t.receipts.push({ ...m });
      return recv(m);
    };
  });
  return p;
}
async function join(host){
  const p = await open(await host.evaluate(() => __g.net.code)), id = await p.evaluate(() => __g.net.id);
  await host.waitForFunction(id => !!__g.net.remotes.get(id)?.s, { timeout:45000 }, id);
  assert.equal(await p.evaluate(() => __g.net.via), 'wifi');
  return p;
}
async function start(){
  await Promise.all(browsers.splice(0).map(b => b.close()));
  const host = await open();
  assert.ok(await host.evaluate(() => __g.net.make()));
  return [host, await join(host)];
}
const bag = p => p.evaluate(() => window.probe ? probe.bag() : { planks:__g.inv.count('planks'), rope:__g.inv.count('rope') });   /* after a reload the probe is gone */
async function fund(p, rope = 3){
  await p.evaluate(rope => {
    const g = window.__g, R = g.room, P = g.player.body, I = g.inv;
    for (const [id,n] of Object.entries({ planks:12, rope })){
      const d = n - I.count(id); if (d > 0) I.add(id, d, true); else if (d < 0) I.remove(id, -d);
    }
    Object.assign(P, R.boardAt, { vy:0 });
    R.update(g, 0, g.clock.elapsedTime);
  }, rope);
  assert.deepEqual(await bag(p), { planks:12, rope });
}
async function reserve(p){
  const r = await p.evaluate(() => {
    const g = window.__g; probe.hold = true;
    return { submitted:g.room.tryBuildBoat(g), bag:probe.bag(), request:probe.requests.at(-1) };
  });
  assert.equal(r.submitted, true); assert.deepEqual(r.bag, empty);
  assert.ok(Number.isSafeInteger(r.request.q) && r.request.q > 0);
  assert.deepEqual({ planks:r.request.planks, rope:r.request.rope }, kit);
  return r.request;
}
const replay = (p, m) => p.evaluate(m => probe.send(m), m);
async function built(p){
  await p.waitForFunction(() => __g.room.boatBuilt);
  const r = await p.evaluate(async () => {
    const { TUNING } = await import('./engine/data/tuning.js');
    const g = window.__g, R = g.room, pads = new Set();
    const { dock,gate } = R.voyage;
    g.scene.traverseVisible(o => {
      if (!/berth|dock[ -]?pad/i.test(o.name) && !/^(Ring|Circle)Geometry$/.test(o.geometry?.type)) return;
      const q = o.getWorldPosition(gate.position.clone());
      if (Math.hypot(q.x-dock.x,q.z-dock.z) > TUNING.harbour.dockReach) return;
      // A pad may have both a lit centre and a rim. Count the scene object once.
      while (o.parent && o.parent !== g.scene) o = o.parent;
      pads.add(o);
    });
    return { frame:R.yard.getObjectByName('boat frame').visible,
      berths:pads.size,
      deck:!!(R.boatRing || g.scene.getObjectByName('family boat')),
      travel:probe.travel, sailing:!!(R.sail || g.net.traveling || R.voyage.tug) };
  });
  assert.deepEqual(r, { frame:false, berths:1, deck:false, travel:0, sailing:false });
}
async function race(hostWins){
  const [host, a] = await start(), b = hostWins ? host : await join(host);
  await Promise.all([fund(a), fund(b)]);
  const qa = await reserve(a), qb = hostWins ? null : await reserve(b);
  // A forged rejection must neither refund nor clear a live reservation.
  await a.evaluate(q => {
    const N = __g.net, m = { k:'bbok', q, ok:false, to:N.id, f:N.hostId };
    N.recv({ ...m, f:'stranger' }); N.recv({ ...m, to:'another' });
  }, qa.q);
  assert.deepEqual(await bag(a), empty);
  await a.waitForFunction(() => probe.requests.length >= 2);
  assert.deepEqual(await a.evaluate(() => probe.requests[1]), qa, 'retry the same reservation');
  if (hostWins){
    assert.equal(await host.evaluate(() => __g.room.tryBuildBoat(__g)), true);
    await replay(a, qa);
  } else {
    await host.evaluate(() => { probe.drop = true; });
    await Promise.all([replay(a, qa), replay(b, qb)]);
  }
  const players = [...new Set([host,a,b])];
  await Promise.all(players.map(built));
  const snap = await host.evaluate(() => { const { boat,builder,q } = __g.net.snapshot(); return { boat,builder,q }; });
  assert.equal(snap.boat, 1);
  const guests = hostWins ? [[a,qa]] : [[a,qa],[b,qb]];
  if (hostWins) assert.equal(snap.builder, await host.evaluate(() => __g.net.id));
  else {
    const winner = await a.evaluate(() => __g.net.id) === snap.builder ? a : b;
    assert.equal(snap.builder, await winner.evaluate(() => __g.net.id));
    assert.equal(snap.q, winner === a ? qa.q : qb.q);
    assert.equal(await host.evaluate(() => probe.dropped), 1);
  }
  for (const [p,m] of guests){
    const won = snap.builder === await p.evaluate(() => __g.net.id);
    // Re-deliver after the result. A duplicate loss must never mint another kit.
    await replay(p,m);
    await p.waitForFunction((q,n) => probe.receipts.filter(x => x.q === q).length >= n, {}, m.q, won ? 1 : 2);
    assert.deepEqual(await p.evaluate(q => probe.receipts.filter(x => x.q === q).map(x => !!x.ok), m.q), won ? [true] : [false,false]);
    assert.deepEqual(await bag(p), won ? empty : kit);
  }
  await built(await join(host));
  const [x,y] = await Promise.all([bag(a),bag(b)]);
  const r = { totalSpent:{ planks:24-x.planks-y.planks, rope:6-x.rope-y.rope } };
  assert.deepEqual(r.totalSpent, {planks:12,rope:3});
  assert.equal(await host.evaluate(() => probe.builds), 1);
  await Promise.all(players.map(built));
}
try {
  const [host,guest] = await start(), before = await host.evaluate(() => __g.inv.slots);
  await fund(guest);
  const r = await guest.evaluate(() => {
    const btn = window.__g.room.buildBtn;
    return { visible:!btn.hidden && !!btn.getClientRects().length && getComputedStyle(btn).visibility === 'visible' };
  });
  assert.equal(r.visible, true, 'a synced guest beside the frame must see Build the boat');
  await guest.evaluate(() => { const btn = __g.room.buildBtn; btn.click(); btn.click(); });
  await Promise.all([built(host),built(guest)]);
  assert.deepEqual(await bag(guest), empty);
  assert.deepEqual(await host.evaluate(() => __g.inv.slots), before);
  assert.equal(await host.evaluate(() => JSON.parse(localStorage.getItem('fc-save2-home'))?.boat), true);
  assert.equal(await guest.evaluate(() => new Set(probe.requests.map(m => m.q)).size), 1);
  assert.equal(await host.evaluate(() => probe.builds), 1);
  await guest.evaluate(() => {
    // Even with the whole family at the berth, nobody leaves without tapping Board.
    const g = window.__g, R = g.room, { x,z } = R.voyage.dock;
    g.player.spawn(x,z);
    for (const remote of g.net.remotes.values()) remote.s = { ...remote.s, x,z, y:g.player.body.y };
    R.update(g,0,g.clock.elapsedTime); g.save();
  });
  await built(guest);
  assert.equal(await guest.evaluate(() => !!JSON.parse(localStorage.getItem('fc-save2-home'))?.boat), false);
  await built(await join(host));

  await race(false); await race(true);
  const [h,p] = await start();
  await fund(p,2);
  assert.equal(await p.evaluate(() => __g.room.tryBuildBoat(__g)), false);
  assert.deepEqual(await bag(p), { planks:12, rope:2 });
  assert.equal(await p.evaluate(() => probe.requests.length), 0);
  await fund(p);
  const m = await reserve(p);
  await replay(p, { ...m, rope:2 });
  await p.waitForFunction(q => probe.receipts.some(x => x.q === q && !x.ok), {}, m.q);
  assert.deepEqual(await bag(p), kit);
  const pending = await reserve(p);
  assert.notEqual(pending.q, m.q);
  // Leaving a shared island reloads the child's own save. No old request may follow them back.
  const id = await p.evaluate(() => __g.net.id);
  await Promise.all([p.waitForNavigation({ timeout:90000 }), p.evaluate(() => __g.net.leave())]);
  await h.waitForFunction(id => !__g.net.remotes.has(id), {}, id);
  await p.waitForFunction(() => window.__g?.player?.model && !document.querySelector('#load'));
  assert.equal(await p.evaluate(() => !!(__g.room.boatBuilt || __g.net.on)), false);
  assert.ok(await p.evaluate(code => __g.net.join(code), await h.evaluate(() => __g.net.code)));
  await p.waitForFunction(() => __g.net.shared && __g.net.hostId);
  assert.equal(await h.evaluate(() => __g.room.boatBuilt), false);
  await fund(p);
  assert.equal(await p.evaluate(() => __g.room.tryBuildBoat(__g)), true);
  await Promise.all([built(h),p.waitForFunction(() => __g.room.boatBuilt)]);
  assert.deepEqual(await p.evaluate(() => ({ planks:__g.inv.count('planks'), rope:__g.inv.count('rope') })), empty);
  const H = await h.evaluate(async () => (await import('./engine/data/tuning.js')).TUNING.harbour);
  const admin = readFileSync('admin.html','utf8'), fields = admin.match(/\bharbourFields\s*:\s*\{([^}]*)\}/)?.[1];
  assert.match(admin, /\bharbour\s*:\s*['"]ท่าเรือผจญภัย['"]/); assert.ok(fields, 'TUNE_TH.harbourFields');
  for (const [key,v] of Object.entries({ ...H, ...H.camp })) if (typeof v === 'number')
    assert.match(fields, new RegExp(`(?:^|,)\\s*['"]?${key}['"]?\\s*:\\s*['"][^'"]*[ก-๙]`), 'Thai label for harbour.' + key);
  assert.deepEqual(errs, []); console.log('PASS one family boat from one player’s bag');
} finally { await Promise.all(browsers.map(b => b.close())); }
