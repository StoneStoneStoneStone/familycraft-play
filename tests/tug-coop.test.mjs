// Each child drives their own tug. Run against serve.mjs with node tests/tug-coop.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';

const base = new URL(process.env.URL || 'http://127.0.0.1:8901/game.html?debug&fresh');
base.searchParams.set('net', 'wifi');
const browsers = [], errs = [];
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
  return p;
}
async function attach(p, av){
  return p.evaluate(async av => {
    const { Voyage } = await import('/engine/rooms/voyage.js'), { SEA } = await import('/engine/physics/body.js');
    const { CHARACTERS } = await import('/engine/entity/character.js'), { TUNING } = await import('/engine/data/tuning.js');
    const g = window.__g, R = g.room, P = g.player, H = TUNING.harbour, W = g.world;
    const dock = { x:W.wx(95), y:SEA, z:W.wx(66) - .5 }, V = new Voyage(g, { dock, target:'skull' });
    P.avatar = CHARACTERS.find(c => c.id === av);
    g.inv.slots[0] = { id:'sword', n:1, d:6 }; g.inv.select(0);
    const tugs = () => { const a = []; g.scene.traverse(o => { if (o.name === 'pocketTug') a.push(o); }); return a; };
    const visible = o => { for (; o; o = o.parent){ if (!o.visible) return false; if (o === g.scene) return true; } return false; };
    const peer = () => g.net.remotes.values().next().value;
    window.probe = { V, H, dock, tugs, peer, visible, remote:() => tugs().find(o => o !== V.tug),
      rider:() => [P.root, peer().model, ...Object.values(g.anim.held), ...Object.values(peer().anim.held)].some(visible) };
    return { via:g.net.via, built:R.boatBuilt };
  }, av);
}
async function steer(p, sign){
  return p.evaluate(sign => {
    const g = window.__g, P = g.player, { V, dock, H } = probe;
    if (!V.board()) return false;
    // Start on separate sides of the berth so a late packet can't turn this into a collision test.
    P.body.x = dock.x + sign * H.hullRadius * 3; P.face = g.cam.yaw = sign * Math.PI / 2;
    const x = P.body.x;
    Object.assign(g.input.move, { x:0, y:-1 });
    for (let i = 0; i < 30; i++) V.drive(1 / 60, g.clock.elapsedTime + i / 60);
    g.input.move.y = 0;
    return (P.body.x - x) * sign > 0;
  }, sign);
}
async function observe(p, sign, av){
  // Wait for the new pose, not mode. An old sender must fail the assertion, not time out.
  await p.waitForFunction((sign,av) => {
    const s = probe.peer()?.s;
    return s?.av === av && (s.x - probe.dock.x) * sign > 3 * probe.H.hullRadius && Math.sin(s.fa) * sign > .99;
  }, { timeout:45000 }, sign, av);
  const r = await p.evaluate(() => probe.peer().s);
  assert.equal(r.mode, 'boat', 'remote boat state missing from st');
  assert.ok(Number.isFinite(r.boost) && r.boost >= 0 && r.boost <= 1);
  await p.waitForFunction(() => probe.peer().model && probe.remote());
  return p.evaluate(() => {
    const { V, tugs, visible, remote, rider } = probe, colour = o => o.userData.hull.material.color.getHex();
    return { count:tugs().length, visible:tugs().every(visible), local:colour(V.tug), remote:colour(remote()), rider:rider() };
  });
}
async function replay(p){
  const r = await p.evaluate(async () => {
    const g = window.__g, N = g.net, { peer, remote, rider, tugs } = probe, a = peer(), recv = N.recv.bind(N);
    // Keep live poses from winning the race while the new character is loading.
    N.recv = m => { if (m.k !== 'st') recv(m); };
    const packet = { ...a.s, k:'st', f:a.id, h:'sword' };
    const step = m => { recv(m); a.update(.1, g.clock.elapsedTime); };
    const first = remote(), out = {};
    step({ ...packet, boost:2 }); out.high = a.s.boost;
    step({ ...packet, boost:-1 }); out.low = a.s.boost; out.reused = remote() === first;
    const legacy = { ...packet }; delete legacy.mode;
    out.walk = [{ ...packet, mode:'walk' }, legacy, ...['x','y','z','fa','sp'].map(k => ({ ...packet, [k]:NaN }))].map(m => {
      step(packet); const aboard = !!remote(); step(m);
      return aboard && a.s.mode === 'walk' && tugs().length === 1 && [a.s.x,a.s.y,a.s.z,a.s.fa,a.s.sp].every(Number.isFinite);
    });
    // Complete a real avatar request after the driver has already boarded.
    const avatar = a.avatar.bind(a); let release, pending;
    const gate = new Promise(ok => release = ok);
    a.avatar = av => pending ??= gate.then(() => avatar(av));
    step({ ...packet, mode:'walk', av:'woman' });
    step({ ...packet, av:'woman' }); release(); await pending;
    a.avatar = avatar; a.update(.1, g.clock.elapsedTime);
    out.loaded = a.def?.id; out.hidden = !rider(); out.count = tugs().length;
    out.paint = remote()?.userData.hull.material.color.getHex();
    step(packet); N.recv = recv;
    return out;
  });
  assert.deepEqual([r.low,r.high,r.reused], [0,1,true]);
  assert.ok(r.walk.every(Boolean), 'walk, legacy and malformed poses remove the tug');
  assert.deepEqual([r.loaded,r.hidden,r.count,r.paint], ['woman',true,2,0x4DBA5A]);
}
async function impacts(p){
  return p.evaluate(() => {
    const g = window.__g, P = g.player, b = P.body, { V,H,dock,peer } = probe;
    const dt = 1 / 60, id = peer().id, play = g.sound.play.bind(g.sound);
    let boings = 0;
    g.sound.play = (k,...args) => { if (k === 'boing') boings++; return play(k,...args); };
    const rows = [];
    for (const kind of ['equal','head','glancing','rock','swimmer','head']){
      const fixed = kind === 'rock' || kind === 'swimmer', hp = P.hp, start = boings;
      const s = { ...dock, mode:fixed ? (kind === 'rock' ? 'rock' : 'walk') : 'boat',
        fa:-Math.PI / 2, sp:fixed ? 0 : H.boatSpeed, radius:H.hullRadius };
      const key = kind === 'rock' ? 'rock' : id;
      Object.assign(b, dock); b.x -= kind === 'equal' ? 0 : H.hullRadius;
      P.face = kind === 'glancing' ? Math.PI / 4 : Math.PI / 2; P.speed = H.boatSpeed;
      const dist = () => Math.hypot(b.x - s.x, b.z - s.z), beforeDistance = dist();
      const hit = V.bump(key,s,dt), afterDistance = dist(), dx = b.x - dock.x, dz = b.z - dock.z;
      const vx = Math.sin(P.face) * P.speed, vz = Math.cos(P.face) * P.speed;
      const { body,update } = V.tug.userData, t = g.clock.elapsedTime;
      update(t + H.bumpSec / 2);
      const squash = body.scale.toArray().some(n => n < 1), root = V.tug.scale.toArray();
      // Press back into the same bumper before breaking contact. Only entry should sound.
      Object.assign(b, dock); b.x -= beforeDistance; V.bump(key,s,dt);
      update(t + H.bumpSec * 2);
      rows.push({ kind, hit, beforeDistance, afterDistance, hpDelta:P.hp - hp, dx,dz,vx,vz,
        still:s.x === dock.x && s.z === dock.z, afloat:b.y === dock.y, boings:boings - start,
        squash, root, scale:body.scale.toArray(), min:fixed ? H.hullRadius + (kind === 'rock' ? s.radius : b.r) : 0 });
      V.bump(key,{ ...s, x:s.x + 10 * H.hullRadius },dt);
    }
    g.sound.play = play;
    return rows;
  });
}
try {
  const host = await open();
  await host.evaluate(() => __g.room.showBoat(__g));
  assert.ok(await host.evaluate(() => __g.net.make()));
  const guest = await open(await host.evaluate(() => __g.net.code)), pages = [host,guest];
  for (const p of pages) await p.waitForFunction(() => !!__g.net.remotes.values().next().value?.s);
  for (const r of await Promise.all([attach(host,'boy'),attach(guest,'girl4')])) assert.deepEqual(r,{ via:'wifi', built:true });
  assert.ok(await steer(host,1)); assert.equal(await guest.evaluate(() => __g.player.mode),'walk');
  assert.ok(await steer(guest,-1));
  const [a,b] = await Promise.all([observe(host,-1,'girl4'),observe(guest,1,'boy')]);
  assert.deepEqual(a,{ count:2, visible:true, local:0xFFC94D, remote:0xE8513F, rider:false });
  assert.deepEqual(b,{ ...a, local:a.remote, remote:a.local });
  await replay(host);
  const results = await Promise.all(pages.map(impacts));
  for (const rows of results) for (const r of rows){
    assert.ok(r.hit && r.still && r.afloat && [r.dx,r.dz,r.vx,r.vz].every(Number.isFinite), r.kind);
    assert.ok(r.afterDistance > r.beforeDistance && r.hpDelta === 0);
    assert.ok(r.afterDistance >= r.min - 1e-6, r.kind);
    if (r.kind !== 'equal') assert.ok(r.vx < 0, r.kind);
    if (r.kind === 'glancing') assert.ok(r.vz > 0);
    assert.equal(r.boings,1,r.kind); assert.ok(r.squash,r.kind);
    assert.deepEqual(r.root,[1,1,1]); assert.deepEqual(r.scale,[1,1,1]);
  }
  const [u,v] = results.map(rows => rows[0]);
  assert.ok(u.dx * v.dx + u.dz * v.dz < 0, 'opposite escape directions at identical positions');
  const berth = await host.evaluate(() => {
    const g = window.__g, { V,peer,dock,H } = probe, a = peer(), hints = [], say = g.hud.say.bind(g.hud);
    V.leave(); a.set({ ...a.s, ...dock, mode:'walk', sp:0 }); a.update(.1,g.clock.elapsedTime);
    g.hud.say = msg => hints.push(msg);
    const slot = V.freeBerth(), boarded = V.board(), b = g.player.body;
    const clear = o => Math.hypot(o.x-dock.x,o.z-dock.z) >= H.hullRadius + b.r;
    g.hud.say = say;
    return { boarded, clear:!!slot && clear(slot) && clear(b), hint:hints.join(' ') };
  });
  if (berth.boarded) assert.ok(berth.clear);
  else { assert.match(berth.hint,/[ก-๙]/); assert.match(berth.hint,/[a-z]/i); }
  await host.waitForFunction(() => probe.peer()?.s?.mode === 'boat' && probe.remote());
  assert.ok(await host.evaluate(() => {
    probe.last = probe.remote(); probe.lamp = probe.last.userData.lamp;
    return probe.lamp && !probe.lamp.isLight && !!__g.scene.getObjectById(probe.lamp.id);
  }));
  await Promise.all([guest.waitForNavigation({ timeout:90000 }),guest.evaluate(() => __g.net.leave())]);
  await host.waitForFunction(() => !__g.net.remotes.size);
  const r = await host.evaluate(() => {
    const { H,last,lamp,tugs,V } = probe;
    return { H, gone:!!lamp && !__g.scene.getObjectById(last.id) && !__g.scene.getObjectById(lamp.id) && tugs().length === +!!V.tug };
  });
  assert.ok(r.gone,'disconnect removes the other hull and lamp');
  const admin = readFileSync('admin.html','utf8'), fields = admin.match(/\bharbourFields\s*:\s*\{([^}]*)\}/)?.[1];
  assert.match(admin, /\bharbour\s*:\s*['"]ท่าเรือผจญภัย['"]/); assert.ok(fields, 'TUNE_TH.harbourFields');
  for (const [key,n] of Object.entries({ ...r.H, ...r.H.camp })) if (typeof n === 'number')
    assert.match(fields, new RegExp(`(?:^|,)\\s*['"]?${key}['"]?\\s*:\\s*['"][^'"]*[ก-๙]`), 'Thai label for harbour.' + key);
  assert.deepEqual(errs, []); console.log('PASS independent Wi-Fi tugs and harmless bumper collisions');
} finally { await Promise.all(browsers.map(b => b.close())); }
