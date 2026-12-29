import assert from 'node:assert/strict';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';

const launch = () => puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows']
});
// two separate browsers (a hidden tab in one browser pauses its game loop), talking through the serve.mjs relay (net=wifi)
const browsers = [await launch(), await launch()]; let opened = 0;
const browser = { close: () => Promise.all(browsers.map(b => b.close())) };
const base = process.env.BASE || 'http://localhost:8787/';
const C = {};
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
// polls through page reloads (the ring and host-leaving both navigate the page, which kills waitForFunction)
const wait = async (page, predicate, timeout = 15000, ...args) => {
  const end = Date.now() + timeout;
  while (Date.now() < end){
    try { if (await page.evaluate(predicate, ...args)) return; } catch (e){ /* page is navigating */ }
    await sleep(150);
  }
  throw new Error('Waiting failed: ' + timeout + 'ms exceeded');
};
async function open(query){
  const page = await browsers[opened++ % 2].newPage();
  await page.setViewport({ width: 1180, height: 620 });
  await page.goto(base + 'game.html?debug&net=wifi&' + query, { timeout: 45000 });
  await wait(page, async () => {
    if (!window.__g?.player?.body || document.querySelector('#load')) return false;
    await window.__g.room.ready;
    return true;
  }, 45000);
  return page;
}
async function check(name, fn){
  try { await fn(); C[name] = true; }
  catch (error){ C[name] = false; console.error(name, error.message); }
}
try {
  let host, guest, code;
  await check('firstLoad', async () => {
    host = await open('room=skull&fresh');   /* the dungeon arch is on the skull island since 2026-12-05 */
    code = await host.evaluate(async () => { await __g.net.make(); return __g.net.code; });
    guest = await open('room=skull&join=' + code);
    await wait(host, () => __g.net.via === 'wifi' && [...__g.net.remotes.values()].some(r => r.s), 45000);
  });
  assert.ok(C.firstLoad);
  await check('ringMovesBoth', async () => {
    for (const page of [guest, host]) await page.evaluate(() => {
      const { x, z } = __g.room.archRing;
      __g.player.spawn(x, z);
    });
    for (const page of [host, guest]){
      await wait(page, () => window.__g?.room.id === 'dungeon' && __g.net.on);
      assert.equal(await page.evaluate(() => __g.net.code), code);
    }
  });
  if (!C.ringMovesBoth){
    await host.goto(base + 'game.html?debug&net=wifi&room=dungeon&host=' + code);
    await guest.goto(base + 'game.html?debug&net=wifi&room=dungeon&join=' + code);
  }
  await check('dungeonPeersReady', async () => {
    await Promise.all([host, guest].map(page => wait(page, async () => {
      const g = window.__g;
      if (!g?.room.ready || !g.net.on || ![...g.net.remotes.values()].some(r => r.s)) return false;
      await g.room.ready;
      return true;
    }, 45000)));
  });
  assert.ok(C.dungeonPeersReady);
  await check('guestSeesDungeonWave', async () => {
    for (const page of [host, guest]) await page.evaluate(async () => {   // the strips are hidden in play since 2026-12-09; this check is about their sync
      (await import('/engine/data/tuning.js')).TUNING.dungeonFx.floorWarn = 1;
    });
    await host.evaluate(() => {
      const g=window.__g;
      Object.assign(g.player.body,{x:g.world.wx(6),z:g.world.wx(27),y:2.01});
    });
    await wait(guest, () => window.__g?.room.waves.slots.some(slot=>
      slot.mob.kind==='beetle' && !slot.mob.dead && slot.mob.mad && slot.strip.visible));
    const hostLine = await host.evaluate(() => __g.room.waves.slots.find(s=>s.mob.kind==='beetle' && !s.mob.dead).line);
    assert.deepEqual(await guest.evaluate(() => __g.room.waves.slots.find(s=>s.mob.kind==='beetle' && !s.mob.dead).line), hostLine);
    await wait(guest, () => window.__g?.room.waves.slots.some(slot=>
      slot.mob.kind==='beetle' && !slot.mob.dead && slot.event==='land' && !slot.strip.visible));
    await host.evaluate(() => {
      const g=window.__g;
      Object.assign(g.player.body,{x:g.world.wx(20),z:g.world.wx(9),y:2.01});
    });
  });
  await check('exploreReplicatesAndHandsOff', async () => {
    const move = async (page, x, z) => {
      await page.evaluate(([x,z]) => __g.player.spawn(__g.world.wx(x), __g.world.wx(z)), [x,z]);
    };
    const remoteAt = async (x,z) => {
      await host.waitForFunction(([x,z]) => [...__g.net.remotes.values()].some(r => r.s &&
        Math.hypot(r.s.x-__g.world.wx(x),r.s.z-__g.world.wx(z))<.35), { polling: 200 }, [x,z]);
    };
    const tap = page => page.evaluate(() => document.querySelector(':is(.journal-task,.journal-bubble)[data-target]')?.click());
    const ready = (page, id) => page.waitForFunction(id =>
      document.querySelector(':is(.journal-task,.journal-bubble)[data-target]')?.dataset.target===id, { polling: 200 }, id);
    await host.evaluate(() => { __g.room.receiveDoor('m1'); __g.room.receiveDoor('m2'); });
    await move(host,23,23); await move(guest,23,23); await remoteAt(23,23);
    await Promise.all([ready(host,'m1-crest'),ready(guest,'m1-crest')]);
    await Promise.all([tap(host),tap(guest)]);
    for(const page of [host, guest]){
      await wait(page, () => __g.room.explore.snapshot.found.length===1 && __g.room.explore.view.mode==='spot');
      await page.evaluate(() => __g.room.explore.close());
    }
    for(const [x,z,id] of [[4,27,'m2-note'],[16,30,'lever-note']]){
      await move(host,x,z); await ready(host,id); await tap(host);
      await host.evaluate(() => __g.room.explore.close());
    }
    await move(host,24,18); await move(guest,24,18); await remoteAt(24,18);
    for(const page of [host,guest]) await ready(page,'chest');
    await host.evaluate(() => { __g.profileYear = 'Y5'; });
    // Queue the guest first, then attempt to take the occupied lease from the host.
    await tap(guest);
    await wait(guest, () => __g.room.explore.lease!==null);
    assert.equal(await guest.evaluate(() => __g.room.explore.door.band), 'c');
    await tap(host);
    await wait(host, () => __g.room.explore.view.mode==='clues');
    await host.evaluate(() => __g.room.explore.close());
    await guest.evaluate(() => {
      const e=__g.room.explore;
      const wrong=e.door.options[0].id; // Every band requires distinct answers.
      const m={ k:'dPuzzle', run:e.snapshot.run, req:++e.req, door:'chest', op:'submit', lease:e.lease,
        input:Array(e.door.slots).fill(wrong) };
      __g.net.send(m); __g.net.send(m);
    });
    await wait(host, () => __g.room.explore.door.tries===1);
    await guest.close();
    await wait(host, () => __g.room.explore.door.solver===null);
    opened=1;
    guest=await open('room=dungeon&join='+code);
    await wait(guest, () => __g.room.explore.snapshot?.found.length===3);
    assert.deepEqual(await guest.evaluate(() => ({
      open: __g.room.doors.chest.open, band: __g.room.explore.door.band, tries: __g.room.explore.door.tries
    })), { open: false, band: 'c', tries: 1 });
    await ready(host,'chest'); await tap(host);
    await wait(host, () => __g.room.explore.lease !== null);
    assert.ok(await host.evaluate(async () => {
      const e=__g.room.explore;
      const { EXPLORE }=await import('/engine/rooms/dungeon/explore-data.js');
      const { clueCode }=await import('/engine/rooms/dungeon/puzzles/clue-code.js');
      const band=e.door.band, level=EXPLORE.secretDoors[0].puzzle.bands[band];
      if(e.door.tries!==1) return false;
      e.puzzle('submit',{ input:clueCode(band,level).answer });
      return e.door.open;
    }), 'The new solver can open the door using the retained band and attempt count');
    await wait(guest, () => __g.room.doors.chest.open && __g.room.doors.chest.cells.every(c=>__g.world.get(...c)===0));
    await guest.close();
    opened=1;
    guest=await open('room=dungeon&join='+code);
    await wait(guest, () => __g.room.doors.chest.open && !__g.room.doors.chest.model.visible &&
      __g.room.explore.snapshot.found.length===3);
    await move(host,20,9);
  });
  await check('bossSynced', async () => {
    const p = await host.evaluate(() => { const b = __g.room.boss; b.x += 2; return { x: b.x, z: b.z }; });
    await wait(guest, p => Math.hypot(__g.room.boss.x - p.x, __g.room.boss.z - p.z) < .5, 15000, p);
  });
  await check('guestBackHit', async () => {
    const { hp: before, mult, cap } = await host.evaluate(async () => {
      const b = __g.room.boss; b.face = 0; b.brain.step = () => []; b.brain.state = 'dizzy';
      b.finishIntro(__g.clock.elapsedTime); __g.room.fight = 'on';
      const { TUNING } = await import('./engine/data/tuning.js');
      return { hp: b.brain.hp, mult: TUNING.boss.backMult, cap: TUNING.boss.hitDamageCap };
    });
    await wait(guest, () => __g.room.fight === 'on');
    await guest.evaluate(() => {
      const g = __g, b = g.room.boss;
      g.player.spawn(b.x, b.z - b.hitRadius - .35);
      b.hitFrom(1, g.player.body, g.net.id, 1);
    });
    await wait(host, hp => __g.room.boss.brain.hp === hp, 15000, before - mult);
    await guest.evaluate(() => {
      const { boss } = __g.room;
      __g.player.spawn(boss.x, boss.z - boss.hitRadius - .35);
      boss.hitFrom(9, __g.player.body, __g.net.id, 1);
    });
    await wait(host, hp => __g.room.boss.brain.hp === hp, 15000, before - mult * (1 + Math.min(9, cap)));   // back hits count only while dizzy; the host caps each hit
  });
  await check('balloonSynced', async () => {
    const spot = await guest.evaluate(() => {
      const g = __g, { x, z } = g.room.arrival;
      g.player.spawn(x, z);
      g.room.balloon(g, g.player);
      return { x, z };
    });
    await wait(host, () => [...__g.net.remotes.values()].some(r => r.balloon));
    await host.evaluate(({ x, z }) => __g.player.spawn(x, z), spot);
    const reviveMs = await host.evaluate(async () => (await import('./engine/data/tuning.js')).TUNING.boss.reviveSec * 1000);
    await wait(guest, () => !__g.player.balloon && __g.player.hp > 0, reviveMs + 6000);
  });
  await check('guestMinionHurts', async () => {
    await guest.evaluate(() => {
      const g = __g, b = g.room.boss;
      g.player.spawn(b.center.x, b.center.z);
    });
    await wait(host, () => __g.room.boss.party().some(p => p.id !== __g.net.id && __g.room.boss.inRoom(p)));
    await host.evaluate(() => {
      const g = __g, b = g.room.boss;
      if (!b.minions.length) b.handle({ type: 'summon', n: b.T.minions }, []);
    });
    await wait(guest, () => __g.room.boss.minions.some(m => m.bossTarget?.id === __g.net.id));
    assert.ok(await guest.evaluate(() => {
      const g = __g, m = g.room.boss.minions.find(m => m.bossTarget?.id === g.net.id);
      g.player.spawn(m.body.x, m.body.z);
      g.player.safe = 0;
      const hp = g.player.hp;
      g.mobs.update(0);
      return g.player.hp < hp;
    }));
  });
  await check('wifiCoalescesAndKeepsEventsInOrder', async () => {
    const sent = await guest.evaluate(async () => {
      const { openTransport } = await import('./engine/net/net.js');
      const transport = await openTransport('ZZZZ', 'QUEUETST', () => {});
      const fetchReal = window.fetch;
      const sent = [], release = [];
      window.fetch = (url, options) => String(url).endsWith('/ZZZZ')
        ? new Promise(resolve => {
          const body = JSON.parse(options.body);
          sent.push({ messages: body.messages || [body], keepalive: options.keepalive });
          release.push(() => resolve(new Response(null, { status: 204 })));
        }) : fetchReal(url, options);
      const tick = () => new Promise(resolve => setTimeout(resolve, 50));
      try {
        transport.send({ k: 'hello', f: 'QUEUETST' });
        await tick();
        for (const k of ['st', 'mobs', 'boss']) transport.send({ k, n: 1, f: 'QUEUETST' });
        transport.send({ k: 'hit', f: 'QUEUETST' });
        transport.send({ k: 'reward', f: 'QUEUETST' });
        for (const k of ['st', 'mobs', 'boss']) transport.send({ k, n: 2, f: 'QUEUETST' });
        transport.send({ k: 'key', f: 'QUEUETST' });
        transport.send({ k: 'bye', f: 'QUEUETST' });
        await tick();
        if (sent.length !== 1) throw new Error('More than one POST in flight');
        release.shift()();
        await tick();
        release.shift()();
        transport.unload();
        return sent.slice();
      } finally {
        transport.close();
        window.fetch = fetchReal;
        release.forEach(done => done());
      }
    });
    assert.equal(sent.length, 3);
    assert.equal(sent[1].keepalive, true);
    assert.equal(sent[2].keepalive, true);
    assert.deepEqual(sent[2].messages.map(m => m.k), ['bye']);
    const messages = sent[1].messages;
    assert.deepEqual(messages.filter(m => !m.n).map(m => m.k), ['hit', 'reward', 'key', 'bye']);
    assert.deepEqual(messages.filter(m => m.n).map(m => [m.k, m.n]), [['st', 2], ['mobs', 2], ['boss', 2]]);
  });
  await check('keyDropOnBye', async () => {
    const spot = await guest.evaluate(() => {
      const g = __g, { x, z } = g.room.key;
      g.room.open('key');
      g.player.spawn(x, z);
      return { x, z };
    });
    await wait(host, () => [...__g.net.remotes.values()][0]?.s?.z > __g.room.arrival.z);
    await host.evaluate(() => {
      const g = __g, r = g.room;
      r.open('m1'); r.open('key');
      r.keySpot.press();
      r.keySpot.update(r.keySpot.state.duration);
      const remote = [...g.net.remotes.values()][0];
      r.receiveKey(null, remote.s.x, remote.s.z);
      r.give(g.net.id);
    });
    await wait(guest, () => {
      const g = __g, room = g.room, carrier = g.net.remotes.get(room.key.carrier);
      return carrier && room.keyView.slot.hidden && !room.keyModel.visible &&
        !!carrier.tag.querySelector('.vault-carrier svg');
    });
    await host.evaluate(() => {
      const g = __g, r = g.room, remote = [...g.net.remotes.values()][0];
      r.receiveKey(null, remote.s.x, remote.s.z);
      r.give(remote.id);
    });
    await wait(guest, () => __g.room.key.carrier === __g.net.id);
    await guest.close();
    await wait(host, () => __g.room.key.carrier === null && __g.room.keyModel.visible);
    const key = await host.evaluate(() => ({ x: __g.room.key.x, z: __g.room.key.z }));
    assert.ok(Math.hypot(key.x - spot.x, key.z - spot.z) < .5);
  });
  await check('hostLeaves', async () => {
    if (!guest.isClosed()) await guest.close();
    opened = 1; // the late joiner takes the guest's browser, so the host's tab stays visible and keeps running
    const late = await open('room=home&join=' + code);
    await wait(late, () => window.__g?.room.id === 'dungeon' && __g.room.fightingSign.visible);
    assert.equal(await late.evaluate(() => __g.room.currentRoom), 'mouth');
    await check('balloonWinsAndGetsLocalCardOnRepeat', async () => {
      await late.evaluate(() => {
        localStorage.removeItem('fc-cards');
        const g = __g, b = g.room.boss;
        g.player.spawn(b.center.x, b.center.z);
        g.room.balloon(g, g.player);
      });
      await host.evaluate(() => {
        const g = __g, key = 'fc-save2-home';
        const save = JSON.parse(localStorage.getItem(key)) || {};
        localStorage.setItem(key, JSON.stringify({ ...save, bonebud_won: true }));
        g.room.boss.handle({ type: 'dead' }, []);
      });
      await wait(host, () => !!document.querySelector('#victory[open]'));
      await wait(late, () => document.querySelector('#victory[data-beat=continue]') && !__g.player.balloon);
      assert.ok(await late.evaluate(() => {
        const g = __g;
        const panel = document.querySelector('#victory');
        const before = g.coins.get();
        g.room.boss.receivePose(g.room.boss.hostPose);
        panel.querySelector('button').click();
        return panel.querySelector('.v-shine') && g.room.rewardClosed && g.coins.get() === before &&
          g.room.rewardFirst === false && g.player.hp === Math.ceil(g.player.maxHp / 2) &&
          JSON.parse(localStorage.getItem('fc-cards')).includes('bonebud');
      }));
    });
    await late.close();
    opened = 1;
    const afterWin = await open('room=dungeon&join=' + code);
    await check('lateWinnerGetsNoChest', async () => {
      await wait(afterWin, () => __g.room.fight === 'won');
      assert.equal(await afterWin.evaluate(() => !!document.querySelector('#victory') || __g.room.victoryStarted === true), false);
    });
    await check('hostTimeoutReturnsBalloonHome', async () => {
      await afterWin.evaluate(() => {
        const g = __g, net = g.net, id = net.hostId, recv = net.recv.bind(net);
        g.room.rewardClosed = false;
        g.room.balloon(g, g.player);
        net.recv = m => { if (m.f !== id || m.k === 'bye') recv(m); };
        net.remotes.get(id).seen = performance.now() - 13000;
      });
      await wait(afterWin, () => __g.room.id === 'home', 10000);
    });
    await afterWin.close();
    opened = 1;
    const witness = await open('room=dungeon&join=' + code);
    await wait(witness, () => __g.room.fight === 'won');
    await host.close();
    await wait(witness, () => __g.room.id === 'home', 5000);
  });
} finally {
  console.log(JSON.stringify(C, null, 2));
  await browser.close();
}
assert.equal(Object.keys(C).length, 15);
assert.ok(Object.values(C).every(Boolean));
