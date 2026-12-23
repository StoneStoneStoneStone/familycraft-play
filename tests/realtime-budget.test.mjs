// node --test tests/realtime-budget.test.mjs. No network, browser, keys or package install.
// Execute the real Net class. Stub rendering, imports, time and Supabase Broadcast at the edges.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useLocalRelay } from './use-local-relay.mjs';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../engine/net/net.js', import.meta.url), 'utf8')
  .replace(/^import .*$/gm, '').replace(/^export /gm, '');
function setup(ms = 1000){
  let now = 0;
  const wire = [], channels = [], tuning = { realtime: { idleRefreshMs: ms } };
  const timers = [], closed = [], reloads = [];
  const env = {
    URL, console: { warn(){} },
    netSaver: ({ onMsg, raw }) => ({ send: raw, receive: onMsg, close(){} }),   // Net alone here; the saver has its own tests (net-saver.test.mjs)
    MAX_IDLE_REFRESH_MS: 1000, TUNING: tuning, ITEMS: { hand: {} }, i18n: { lang: 'en' }, isSchoolYear: () => false,
    location: { href: 'http://localhost:8787/game.html?join=TEST', replace: url => reloads.push(url), origin: 'http://localhost:8787', hostname: 'localhost', pathname: '/game.html', search: '' },
    window: { FC_CONFIG: { supabaseUrl: 'mock', supabaseAnonKey: 'mock' },
      supabase: { createClient: () => ({
        channel(topic, opts){
          assert.equal(opts.config.broadcast.self, false);
          const ch = {
            on(_, filter, fn){ ch.receive = fn; },
            subscribe(fn){ fn('SUBSCRIBED'); },
            send({ payload }){ wire.push(JSON.parse(JSON.stringify(payload))); }
          };
          channels.push(ch);
          return ch;
        }, removeChannel(ch){ closed.push(ch); }
      }) }
    },
    performance: { now: () => now }, setTimeout(fn, delay){
      const timer = { fn, delay, active: true };
      timers.push(timer); return timer;
    }, clearTimeout(timer){ if (timer) timer.active = false; },
    addEventListener(){}, removeEventListener(){}, URLSearchParams,
    THREE: { Group: class {}, Vector3: class { set(){} } }, Animator: class {},
    document: { createElement: () => ({}), body: { appendChild(){} } }
  };
  const Net = vm.runInNewContext(src + '\nNet', env);
  async function open(host, id){
    const mob = { body: { x: 1, y: 2, z: 3 }, g: { rotation: { y: 0 } }, hp: 2, maxHp: 2 };
    const g = {
      player: { face: 0, speed: 0, body: { x: 0, y: 1, z: 0, ground: true, vy: 0 } },
      mobs: { list: [mob], follow(l){ this.last = l; } }, room: { id: 'home' },
      day: { h: 6, d: 1, sync(h){ this.h = h; } }, scene: { add(){} }, sound: { play(){} },
      world: { save: () => [] }, farm: { save: () => [] }, drops: { list: [] },
      applySnapshot: () => true, track(){}, holding: () => 'hand'
    };
    const n = new Net(g);
    n.id = id;
    assert.ok(await n.start('TEST', host));
    const peer = n.peer.bind(n);
    n.peer = f => {
      const r = peer(f);
      r.update = r.remove = r.avatar = () => {};
      return r;
    };
    return n;
  }
  const drain = () => wire.splice(0);
  async function pair(){
    const h = await open(true, 'H');
    drain();
    const g = await open(false, 'G');
    channels[0].receive({ payload: drain()[0] });
    channels[1].receive({ payload: drain()[0] });
    assert.equal(g.shared, true);
    return [h, g];
  }
  return { open, drain, pair, timers, closed, reloads, channels, env, advance(dt){ now += dt; } };
}

test('waiting and unsynced clients omit periodic poses only, hello/snap still succeed', async () => {
  const s = setup(), h = await s.open(true, 'H'), g = await s.open(false, 'G');
  assert.deepEqual(s.drain().map(x => x.k), ['hello','hello']);
  for (let i = 0; i < 50; i++){
    h.update(.1); g.update(.1); h.send({ k: 'boss', st: 'on' }); s.advance(100);
  }
  assert.deepEqual(s.drain(), []);
  h.recv({ k: 'hello', f: 'G' });
  g.recv(s.drain()[0]);
  h.update(.01); g.update(.01);
  assert.deepEqual(s.drain().map(x => x.k), ['st','mobs','st']);
  h.recv({ k: 'bye', f: 'G' });
  h.update(.1);
  assert.equal(s.drain().length, 0);
});

test('only consenting rooms pair, and only the host can supply a packed mob list', async () => {
  const s = setup(), [h,g] = await s.pair();
  g.update(.01); h.recv(s.drain()[0]);
  h.update(.01);
  const frames = s.drain();
  assert.equal(frames.length, 1);
  assert.ok(frames[0].mobList);
  g.recv({ ...frames[0], f: 'OTHER' });
  assert.equal(g.g.mobs.last, undefined);
  g.recv(frames[0]);
  assert.deepEqual(g.g.mobs.last, frames[0].mobList);
  h.recv({ k: 'hello', f: 'OLD' });
  h.recv({ k: 'st', f: 'OLD' });
  h.update(.01);
  assert.deepEqual(s.drain().map(x => x.k), ['snap','st','mobs']);
  h.recv({ k: 'bye', f: 'OLD' });
  h.recv({ k: 'hello', f: 'G' });
  h.update(.01);
  assert.deepEqual(s.drain().map(x => x.k), ['snap','st','mobs']);
});

test('idle refresh stays inside timeout, resends after loss, and preserves clock and HP changes', async () => {
  const s = setup(90000), [h,g] = await s.pair();
  for (let i = 0; i < 300; i++){
    s.advance(100); g.update(.1); h.update(.1);
    for (const m of s.drain()) if (i % 7) (m.f === 'H' ? g : h).recv(m);
    assert.ok(h.remotes.has('G') && g.remotes.has('H'));
  }
  h.g.day.h = 6.01; h.g.day.d = 2;
  h.g.mobs.list[0].hp = 1;
  h.update(.1);
  const [m] = s.drain();
  assert.equal(m.hr, 6.01); assert.equal(m.dy, 2);
  assert.equal(m.mobList[0][6], .5);
  h.update(.1); assert.ok(s.drain()[0].mobList); // repeat stop
  h.g.mobs.list[0].dead = true; h.update(.1);
  assert.equal(s.drain()[0].l[0][4], 1);
  h.g.mobs.list[0].dead = false; h.update(.1);
  assert.equal(s.drain()[0].l[0][4], 0);
});

test('new swing goes out immediately, airborne and quiz samples persist, one-offs are never filtered', async () => {
  const s = setup(), [h,g] = await s.pair();
  g.update(.1); s.drain();
  g.g.player.action = { id: 1, type: 'slash', phase: .2, t: .02 };
  g.update(.001); assert.equal(s.drain()[0].sw.i, 1);
  g.g.player.action = null;
  for (const ground of [false, true]){
    g.g.player.body.ground = ground;
    if (ground) g.g.room.boss = { talk: { pendingAnswer: { seq: 7, choice: 2 } } };
    for (let i = 0; i < 10; i++) g.update(.1);
    assert.equal(s.drain().length, 10);
  }
  const events = ['hit','reward','reward','blk','farm','fish','drop','go','bye'];
  for (const k of events) h.send({ k });
  assert.deepEqual(s.drain().map(m => m.k), events);
  for (let i = 0; i < 10; i++) h.send({ k: 'boss', st: 'wait' });
  assert.equal(s.drain().length, 2);
  for (let i = 0; i < 10; i++) h.send({ k: 'boss', st: 'on' });
  assert.equal(s.drain().length, 10);
});

test('Wi-Fi, window and rollback keep separate frames. Wi-Fi invitations pin the relay', async () => {
  for (const via of ['wifi','window','supabase']){
    const s = setup(via === 'supabase' ? 0 : 1000), [h,g] = await s.pair();
    h.tx.via = h.via = g.tx.via = via;
    h.remotes.get('G').pairMobs = true;
    for (let i = 0; i < 10; i++){ h.update(.1); g.update(.1); }
    assert.equal(s.drain().length, 30);
    assert.equal(h.joinUrl().includes('&net=wifi'), via === 'wifi');
  }
});

async function run(ms, mode, fps = 20){
  const s = setup(ms), [h,g] = await s.pair();
  let sends = 0;
  const samples = [];
  for (let i = 0; i < fps * 60; i++){
    s.advance(1000/fps);
    if (mode !== 'idle') h.g.day.h += .02/fps;
    if (mode === 'play'){
      h.g.player.body.x += 3/fps; g.g.player.body.z -= 2/fps;
      h.g.mobs.list[0].body.z += 1/fps;
    }
    h.update(1/fps); g.update(1/fps);
    for (const m of s.drain()){
      sends++;
      (m.f === 'H' ? g : h).recv(m);
    }
    assert.ok(h.remotes.has('G') && g.remotes.has('H'));
    samples.push([g.remotes.get('H').s.x, h.remotes.get('G').s.z, g.g.mobs.last[0][2], g.g.day.h]);
  }
  return { sends, samples };
}
for (const mode of ['idle','clock','play']) test('60s, two clients, ' + mode, async () => {
  const before = await run(0, mode), after = await run(1000, mode);
  assert.deepEqual(after.samples, before.samples);
  assert.equal(before.sends, 1800);
  assert.ok(after.sends <= ({ idle: 130, clock: 670, play: 1201 })[mode]);
  console.log(mode, 'Broadcast units (send + one recipient)', before.sends*2, '->', after.sends*2);
});
test('moving at 60 fps preserves the original sampled positions and clock', async () => {
  assert.deepEqual((await run(1000, 'play', 60)).samples, (await run(0, 'play', 60)).samples);
});

test('a swing brings the mobs along at once, and the next mob update is never more than 0.1 s later', async () => {
  const s = setup(), [h,g] = await s.pair();
  g.update(.01); h.recv(s.drain()[0]);
  h.update(.01); s.drain();
  h.g.player.action = { id: 8, type: 'slash', phase: .1, t: .01 };
  h.update(.05);
  const [swing] = s.drain();
  assert.equal(swing.k, 'st'); assert.equal(swing.mobList[0][6], 1);
  h.g.mobs.list[0].hp = 1;
  h.update(.05); h.update(.05);
  const [next] = s.drain();
  assert.equal(next.mobList[0][6], .5);
});

test('a lost stop is repaired next tick, then a changed held item is sent on its first sample', async () => {
  const s = setup(), [h,g] = await s.pair();
  g.g.player.speed = 2;
  g.update(.1); h.recv(s.drain()[0]);
  g.g.player.speed = 0; g.update(.1); s.drain();
  g.update(.1); h.recv(s.drain()[0]);
  assert.equal(h.remotes.get('G').s.sp, 0);
  g.update(.1); assert.equal(s.drain().length, 0);
  g.g.holding = () => 'hoe'; g.update(.1);
  assert.equal(s.drain()[0].h, 'hoe');
});

test('no host after 9s releases the guest, stops traffic and ignores stale messages', async () => {
  const s = setup(), g = await s.open(false, 'G');
  g.recv({ k: 'hello', f: 'OTHER' });
  assert.equal(g.status, 'joining');
  s.timers.find(t => t.delay === 9000 && t.active).fn();
  assert.equal(g.status, 'nohost');
  assert.equal(g.on, false); assert.equal(g.g.guest, false);
  assert.equal(s.closed.length, 1);
  s.drain();
  for (let i = 0; i < 3600; i++) g.update(1/60);
  assert.equal(s.drain().length, 0);
  await g.join('NEWW');
  s.channels[0].receive({ payload: { k: 'snap', f: 'OLD', room: 'home' } });
  assert.equal(g.status, 'joining');
  g.recv({ k: 'hello', f: 'NEW' });
  g.recv({ k: 'snap', f: 'NEW', room: 'home' });
  assert.equal(g.status, 'together');
  assert.equal(s.timers.some(t => t.active && t.delay === 9000), false);
});

test('overlapping joins close the superseded channel and an old timer cannot disconnect the winner', async () => {
  const s = setup(), g = await s.open(false, 'G');
  const old = s.timers.find(t => t.delay === 9000);
  const results = await Promise.all([g.join('AAAA'), g.join('BBBB')]);
  assert.deepEqual(results, [false, true]);
  assert.equal(s.closed.length, 2);
  old.fn();
  assert.equal(g.code, 'BBBB'); assert.equal(g.on, true);
  s.channels[1].receive({ payload: { k: 'snap', f: 'OLD', room: 'home' } });
  assert.equal(g.shared, undefined);
});

test('failed subscription is removed before fallback, and stale callback cannot inject data', async () => {
  const s = setup(), h = await s.open(true, 'H');
  let late;
  const sb = s.env.window.supabase;
  const old = sb.createClient;
  sb.createClient = () => {
    const client = old(), make = client.channel;
    client.channel = (...args) => {
      late = make(...args);
      late.subscribe = cb => cb('CHANNEL_ERROR');
      return late;
    };
    return client;
  };
  s.env.BroadcastChannel = s.env.window.BroadcastChannel = class { postMessage(){} close(){} };
  assert.ok(await h.make());
  assert.equal(h.via, 'window');
  assert.equal(s.closed.at(-1), late);
  late.receive({ payload: { k: 'hello', f: 'OLD' } });
  assert.equal(h.remotes.size, 0);
});

test('a malformed repeat or a throwing snapshot never enables local saves over guest data', async () => {
  const s = setup(), [,g] = await s.pair();
  g.g.applySnapshot = () => false;
  g.recv({ k: 'snap', f: 'H', room: 'home' });
  assert.ok(g.on && g.shared && g.g.guest);
  const t = setup(), bad = await t.open(false, 'B');
  bad.g.hud = { say(){} }; bad.g.t = k => k;
  bad.g.applySnapshot = () => { throw Error('partial load'); };
  bad.recv({ k: 'snap', f: 'H', room: 'home' });
  assert.equal(bad.on, false); assert.equal(bad.g.guest, true);
  assert.deepEqual(t.reloads, ['http://localhost:8787/game.html']);
});

test('test hook selects Wi-Fi before app boot and clears the project config, including reloads', async () => {
  let hook;
  await useLocalRelay({ evaluateOnNewDocument: fn => { hook = fn; } });
  for (const path of ['game.html?debug&fresh','game.html?join=ABCD&net=supabase','game.html?debug']){
    const url = new URL('http://localhost:8787/' + path);
    const ctx = { URL, location: url, window: {}, history: { replaceState(_, __, value){ url.href = value; } } };
    vm.runInNewContext('(' + hook.toString() + ')()', ctx);
    assert.equal(url.searchParams.get('net'), 'wifi');
    assert.equal(url.searchParams.has('join'), path.includes('join='));
    assert.deepEqual(Object.keys(ctx.window.FC_CONFIG), []);
  }
});
