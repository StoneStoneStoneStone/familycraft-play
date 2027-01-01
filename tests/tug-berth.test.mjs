// The unlock belongs to the island. Boarding, steering and going ashore belong to each child.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const base = new URL(process.env.URL || 'http://127.0.0.1:8901/game.html?debug&fresh'), browsers = [], errs = [];
base.searchParams.set('net','wifi');
async function open(){
  const b = await puppeteer.launch({ executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless:'new',
    args:['--mute-audio','--use-angle=metal','--ignore-gpu-blocklist','--enable-gpu','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'] });
  browsers.push(b);
  const p = await b.newPage(); p.on('pageerror', e => errs.push(String(e)));
  await p.setViewport({ width:844, height:390, deviceScaleFactor:1 });
  await load(p,'home',null,true); return p;
}
async function load(p,room,from,fresh = false){
  const url = new URL(base); url.searchParams.set('room',room);
  if (!fresh) url.searchParams.delete('fresh');
  if (from) await p.evaluate(from => sessionStorage.setItem('fc-arrive',from),from);
  await p.goto(url.href,{ timeout:90000 });
  await p.waitForFunction(() => window.__g?.player?.model && !document.querySelector('#load'),{ timeout:90000 });
  await p.evaluate(async () => {
    const g = window.__g, R = g.room, P = g.player, B = P.body, N = g.net, send = N.send.bind(N);
    await R.ready;
    const { TUNING } = await import('./engine/data/tuning.js'), { SEA } = await import('./engine/physics/body.js');
    const t = window.probe = { H:TUNING.harbour, SEA, travel:[], pose:() => [P.mode,B.x,B.y,B.z,P.face,P.speed],
      deck:() => !!(g.scene.getObjectByName('family boat') || R.boatRing),
      button:re => [...document.querySelectorAll('button')].find(b => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden' && re.test(b.textContent)),
      tick:() => R.update(g,0,g.clock.elapsedTime) };
    N.send = m => { if (m.k === 'sail' || m.k === 'go') t.travel.push(m.k); return send(m); };
    t.captain = () => {
      const n = R.walrus.npc; P.spawn(n.p.x,n.p.z); g.npcs.tryTalk(n);
      const btn = g.npcs.dlg.querySelector('.next'), label = btn.textContent;
      if (g.npcs.tw) btn.click();   // finish the line even when the recorded voice is still playing
      btn.click(); return label;
    };
  });
  if (room === 'home') await p.waitForFunction(() => __g.room.walrus?.npc?.act,{ timeout:60000 });
}
async function build(p){
  const r = await p.evaluate(() => {
    const g = window.__g, R = g.room;
    g.inv.add('planks',12,true); g.inv.add('rope',3,true);
    Object.assign(g.player.body,R.boardAt);
    const built = R.tryBuildBoat(g);
    return { built, deck:probe.deck(), mode:g.player.mode, travel:probe.travel };
  });
  assert.equal(r.built,true);
  assert.equal(r.deck,false,'building still installs the walk-on family boat or its departure ring');
  assert.equal(r.mode,'walk'); assert.deepEqual(r.travel,[]);
}
async function board(p){
  const r = await p.evaluate(() => {
    const g = window.__g, P = g.player, label = probe.captain(), start = probe.pose();
    for (let i = 0; i < 60; i++) P.update(1/60,i/60);
    return { label, start, end:probe.pose(), tug:!!g.room.voyage.tug, travel:probe.travel, deck:probe.deck() };
  });
  assert.match(r.label,/ขึ้นเรือ|\bBoard\b/i); assert.equal(r.start[0],'boat'); assert.ok(r.tug);
  assert.deepEqual(r.end,r.start,'hands off the stick means stay put'); assert.deepEqual(r.travel,[]); assert.equal(r.deck,false);
}
async function crossing(p,room,from){
  await load(p,room,from);
  const r = await p.evaluate(() => {
    const g = window.__g, R = g.room, P = g.player, B = P.body, V = R.voyage, W = g.world, H = probe.H;
    const modes = [P.mode], ashore = () => probe.button(/ขึ้นฝั่ง|Go ashore/i), out = { modes, deck:probe.deck(),
      consumed:sessionStorage.getItem('fc-arrive') === null, clock:g.day.on, day:g.day.d, hour:g.day.h,
      offshore:B.y === probe.SEA && B.x > W.H0 && !V.insideGate(B,P.mode), inbound:V.inbound };
    if (P.mode !== 'boat') return out;
    probe.tick(); out.blocked = !V.canDock() && !ashore() && !V.ashore();
    const x = B.x, z = B.z, stick = g.input.move;
    stick.x = 0; stick.y = -1;
    for (let i = 0; i < 30; i++) P.update(1/60,i/60);
    stick.y = 0; out.moved = Math.hypot(B.x-x,B.z-z) > .1 && B.y === probe.SEA;
    if (R.id === 'home'){
      g.save(); const s = JSON.parse(localStorage.getItem('fc-save2-home')), j = R.jetty(g);
      out.safeSave = s.player.x === j.x && s.player.z === j.z && s.boat;
    }
    // Crossing the reach boundary offers a choice. It must never pull the child out of the tug.
    P.speed = 0; B.z = V.dock.z; B.x = V.dock.x + H.dockReach + .1; P.update(0,0); probe.tick();
    out.far = !V.canDock() && !ashore();
    B.x = V.dock.x + H.dockReach - .1; P.update(0,0); probe.tick();
    out.near = V.canDock() && P.mode === 'boat' && !!ashore();
    out.glow = false;
    g.scene.traverseVisible(o => {
      if (!/berth|dock[ -]?pad/i.test(o.name) && !/^(Ring|Circle)Geometry$/.test(o.geometry?.type)) return;
      o.traverseVisible(m => {
        if (!m.isMesh) return;
        const q = m.getWorldPosition(V.gate.position.clone()), mat = m.material;
        if (Math.hypot(q.x-V.dock.x,q.z-V.dock.z) <= H.dockReach + 1 &&
          (mat.emissive?.getHex() && mat.emissiveIntensity > 0 || mat.isMeshBasicMaterial && mat.opacity > 0)) out.glow = true;
      });
    });
    ashore()?.click(); probe.tick(); modes.push(P.mode);
    const [cx,,cz] = W.cellOf(B.x,B.y,B.z);
    out.dry = Math.hypot(B.x-V.dock.x,B.z-V.dock.z) <= H.dockReach + 2 && !V.tug && W.top(cx,cz) > probe.SEA && Math.abs(B.y-W.top(cx,cz)) < .1 && !ashore();
    if (R.id === 'home') probe.captain();
    else probe.button(/ขึ้นเรือ|\bBoard\b/i)?.click();
    modes.push(P.mode); out.outbound = !!V.tug && !V.inbound; out.travel = probe.travel;
    return out;
  });
  assert.deepEqual(r.modes, ['boat','walk','boat']);
  for (const k of ['consumed','clock','offshore','inbound','blocked','moved','far','near','glow','dry','outbound']) assert.ok(r[k],room + ' ' + k);
  assert.equal(r.deck,false); assert.deepEqual(r.travel,[]);
  if (room === 'home') assert.ok(r.safeSave);
  else { assert.equal(r.day,4); assert.ok(Math.abs(r.hour-19) < 1,'Skull starts on the home clock'); }
}
async function migration(p){
  await load(p,'home',null,true);
  const fixture = await p.evaluate(async () => {
    const g = window.__g, W = g.world, { LAYOUT } = await import('./engine/rooms/island-layout.js');
    const { boatCells } = await import('./engine/world/boat.js'), { BLOCK } = await import('./engine/world/voxel.js');
    const [cx,cz] = LAYOUT.yard.dockEnd, height = W.top(cx-3,cz)+1, deck = boatCells(cx,cz), lock = W.lock;
    // Phase 1 already retired the slip. Keep the neighbouring construction, even at identical heights.
    const beside = [[cx+3,cz],[cx,cz-1],[cx,cz+2]], checks = [];
    W.lock = null;
    for (const [x,z] of [...deck,...beside]) for (let y = 0; y < height; y++){
      W.set(x,y,z,BLOCK.planks); checks.push([x,y,z,beside.some(([i,j]) => i === x && j === z) ? BLOCK.planks : 0]);
    }
    W.lock = lock; g.inv.add('rope',5,true); g.save(); g.save = () => {};
    const raw = JSON.parse(localStorage.getItem('fc-save2-home'));
    // Copy only fields that existed before the migration, so a new save marker cannot mask the bug.
    const s = {};
    for (const k of 'v rv world inv drops player farm lights learnedCrops cardsMigrated cropSeedsGift gotSickle clock day ores slip3 field3 beach2 banks1 minePad mineRoad fruitTreesV1 walrus'.split(' ')) s[k] = raw[k];
    s.boat = true; s.player.x = W.H0 + 8; s.player.z = W.wx(cz);
    localStorage.setItem('fc-save2-home',JSON.stringify(s));
    return { checks, inv:s.inv, columns:deck.length, slip:s.slip3 };
  });
  assert.equal(fixture.columns,10); assert.ok(fixture.slip);
  for (let pass = 1; pass <= 2; pass++){
    await load(p,'home');
    const r = await p.evaluate(checks => {
      const g = window.__g, R = g.room, W = g.world, P = g.player, B = P.body, j = R.jetty(g), [cx,,cz] = W.cellOf(B.x,B.y,B.z);
      g.save(); const s = JSON.parse(localStorage.getItem('fc-save2-home'));
      return { built:R.boatBuilt && s.boat, deck:probe.deck(), inv:g.inv.save(), saved:s.inv,
        dry:P.mode === 'walk' && W.top(cx,cz) > probe.SEA && Math.hypot(B.x-j.x,B.z-j.z) < .1,
        changed:checks.filter(([x,y,z,b]) => W.get(x,y,z) !== b) };
    },fixture.checks);
    assert.deepEqual(r.changed,[],'only the ten old deck stacks may disappear, pass ' + pass);
    assert.ok(r.dry && r.built && !r.deck); assert.deepEqual(r.inv,fixture.inv); assert.deepEqual(r.saved,fixture.inv);
  }
}
try {
  const guest = await open(); await build(guest); await load(guest,'home');
  assert.ok(await guest.evaluate(() => __g.room.boatBuilt),'guest starts on a built personal island');
  const host = await open();
  assert.ok(await host.evaluate(() => __g.net.make()));
  assert.ok(await guest.evaluate(code => __g.net.join(code),await host.evaluate(() => __g.net.code)));
  await guest.waitForFunction(() => __g.net.shared && __g.net.hostId,{ timeout:45000 });
  const local = await guest.evaluate(() => {
    const g = window.__g, R = g.room;
    return { built:R.boatBuilt, frame:R.yard.getObjectByName('boat frame').visible, deck:probe.deck(),
      owned:JSON.parse(localStorage.getItem('fc-save2-home')).boat, ready:R.walrus.script()[0].face === 'wink' };
  });
  assert.deepEqual(local,{ built:false, frame:true, deck:false, owned:true, ready:false });
  await build(host); await guest.waitForFunction(() => __g.room.boatBuilt);
  await board(host);
  await guest.waitForFunction(() => [...__g.net.remotes.values()].some(a => a.s?.mode === 'boat'));
  assert.equal(await guest.evaluate(() => __g.player.mode),'walk');
  await board(guest);
  await host.waitForFunction(() => [...__g.net.remotes.values()].some(a => a.s?.mode === 'boat'));
  assert.equal(await host.evaluate(() => __g.player.mode),'boat');
  const snap = await host.evaluate(() => ({ ...__g.net.snapshot(), f:__g.net.id }));
  const refresh = await guest.evaluate(m => {
    const g = window.__g, P = g.player, beforeLoads = g.world.loadCount || 0;
    g.input.move.y = -1; P.update(.1,0); g.input.move.y = 0;
    const before = probe.pose(); g.net.recv(m);
    return { before, after:probe.pose(), loaded:g.world.loadCount > beforeLoads, travel:probe.travel };
  },snap);
  assert.deepEqual(await host.evaluate(() => probe.travel),[]);
  assert.ok(refresh.loaded && refresh.before[5] > 0); assert.deepEqual(refresh.after,refresh.before); assert.deepEqual(refresh.travel,[]);
  await guest.close();
  await host.evaluate(() => { const g = window.__g; g.net.leave(); g.day.set(19); g.day.d = 4; g.save(); });
  await crossing(host,'skull','home'); await crossing(host,'home','skull');
  await migration(host);
  const H = await host.evaluate(() => probe.H);
  const admin = readFileSync('admin.html','utf8'), fields = admin.match(/\bharbourFields\s*:\s*\{([^}]*)\}/)?.[1];
  assert.match(admin, /\bharbour\s*:\s*['"]ท่าเรือผจญภัย['"]/); assert.ok(fields,'TUNE_TH.harbourFields');
  for (const [key,v] of Object.entries({ ...H, ...H.camp })) if (typeof v === 'number')
    assert.match(fields,new RegExp(`(?:^|,)\\s*['"]?${key}['"]?\\s*:\\s*['"][^'"]*[ก-๙]`),'Thai label for harbour.' + key);
  assert.deepEqual(errs,[]); console.log('PASS personal boarding, safe arrivals and Phase 1 deck recovery');
} finally { await Promise.all(browsers.map(b => b.close())); }
