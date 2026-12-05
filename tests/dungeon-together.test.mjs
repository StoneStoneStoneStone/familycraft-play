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
const wait = async (page, predicate, timeout = 15000) => {
  const end = Date.now() + timeout;
  while (Date.now() < end){
    try { if (await page.evaluate(predicate)) return; } catch (e){ /* page is navigating */ }
    await sleep(150);
  }
  throw new Error('Waiting failed: ' + timeout + 'ms exceeded');
};
async function open(query){
  const page = await browsers[opened++ % 2].newPage();
  await page.setViewport({ width: 1180, height: 620 });
  await page.goto(base + 'game.html?debug&net=wifi&' + query);
  await wait(page, () => window.__g?.player?.body && document.querySelector('#load') === null);
  return page;
}
async function check(name, fn){
  try { await fn(); C[name] = true; }
  catch (error){ C[name] = false; console.error(name, error.message); }
}
try {
  const host = await open('room=home&fresh');
  const code = await host.evaluate(async () => { await __g.net.make(); return __g.net.code; });
  const guest = await open('room=home&join=' + code);
  await wait(host, () => __g.net.via === 'wifi' && [...__g.net.remotes.values()].some(r => r.s));
  await check('ringMovesBoth', async () => {
    for (const page of [guest, host]) await page.evaluate(() => {
      const { x, z } = __g.room.caveRing;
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
  await wait(host, () => window.__g?.room.boss && __g.net.on && __g.net.remotes.size === 1);
  await wait(guest, () => window.__g?.room.boss && __g.net.on && __g.net.remotes.size === 1);
  await check('bossSynced', async () => {
    const p = await host.evaluate(() => { const b = __g.room.boss; b.x += 2; return { x: b.x, z: b.z }; });
    await sleep(300);
    assert.ok(await guest.evaluate(p => Math.hypot(__g.room.boss.x - p.x, __g.room.boss.z - p.z) < .5, p));
  });
  await check('guestBackHit', async () => {
    const before = await host.evaluate(() => {
      const b = __g.room.boss; b.face = 0; b.brain.step = () => []; b.brain.state = 'dizzy';
      b.finishIntro(__g.clock.elapsedTime); __g.room.fight = 'on';
      return b.brain.hp;
    });
    await wait(guest, () => __g.room.fight === 'on');
    await guest.evaluate(() => {
      const g = __g, b = g.room.boss;
      g.player.spawn(b.x, b.z - b.hitRadius - .35);
      b.hitFrom(1, g.player.body, g.net.id, 1);
    });
    await sleep(300);
    assert.equal(await host.evaluate(() => __g.room.boss.brain.hp), before - 2);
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
      const remote = [...g.net.remotes.values()][0];
      Object.assign(r.key, { x: remote.s.x, z: remote.s.z });
      r.give(remote.id);
    });
    await wait(guest, () => __g.room.key.carrier === __g.net.id);
    await guest.close();
    await wait(host, () => __g.room.key.carrier === null && __g.room.keyModel.visible);
    assert.deepEqual(await host.evaluate(() => ({ x: __g.room.key.x, z: __g.room.key.z })), spot);
  });
  await check('hostLeaves', async () => {
    if (!guest.isClosed()) await guest.close();
    opened = 1; // the late joiner takes the guest's browser, so the host's tab stays visible and keeps running
    const late = await open('room=home&join=' + code);
    await wait(late, () => window.__g?.room.id === 'dungeon' && __g.room.fightingSign.visible);
    assert.equal(await late.evaluate(() => __g.room.currentRoom), 'mouth');
    await host.close();
    await wait(late, () => new URLSearchParams(location.search).get('room') === 'home', 5000);
  });
} finally {
  console.log(JSON.stringify(C, null, 2));
  await browser.close();
}
assert.equal(Object.values(C).filter(Boolean).length, 6);
