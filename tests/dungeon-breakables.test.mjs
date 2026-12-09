import assert from 'node:assert/strict';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';

const browsers = [];
async function open(query){
  const browser = await puppeteer.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist']
  });
  browsers.push(browser);
  const page = await browser.newPage();
  await page.setViewport({ width: 1180, height: 620 });
  await page.goto((process.env.BASE || 'http://localhost:8787/') + 'game.html?debug&net=wifi&room=dungeon&' + query);
  await page.waitForFunction(() => !!window.__g?.room?.breakables?.props?.[0]?.model, { timeout: 45000, polling: 200 });
  return page;
}

const swing = (page, index, level) => page.evaluate((index, level) => {
  const g = __g, p = g.player, { x, y, z } = g.room.breakables.props[index].position;
  g.inv.slots[0] = { id: 'sword', n: 1, d: 100 };
  g.inv.select(0);
  p.spawn(x, z - 1.25);
  p.body.y = y;
  p.face = 0;
  p.action = null;
  p.release(level);
  if (p.action?.prop !== index) throw new Error('Sword did not aim at the prop');
}, index, level);

try {
  const host = await open('fresh');
  const look = await host.evaluate(() => {
    const { room } = __g;
    const material = model => {
      let found;
      model.traverse(o => { if (o.isMesh) found = o.material; });
      return found;
    };
    return {
      counts: room.rooms.map(({ id }) => room.breakables.props.filter(p => p.room === id).length),
      bright: material(room.breakables.props[0].model).color.getHSL({}).l,
      dark: material(room.group.children.find(o => o.name === 'Dungeon decor')).color.getHSL({}).l
    };
  });
  assert.deepEqual(look.counts, [3, 3, 3, 3, 3, 3, 0]);
  assert.ok(look.bright > look.dark);
  await host.evaluate(() => { __g.room.breakables.random = () => .1; });
  await swing(host, 0, 0);
  await host.waitForFunction(() => __g.room.breakables.props[0].hits === 1 && !__g.player.action);
  await swing(host, 0, 2);
  await host.waitForFunction(() => __g.room.breakables.props[0].model.parent === null);
  assert.equal(await host.evaluate(() => __g.drops.list.filter(d => d.uid.includes(':crate:')).length), 0);

  const code = await host.evaluate(async () => { await __g.net.make(); return __g.net.code; });
  const guest = await open('join=' + code);
  await guest.waitForFunction(() => __g.net.hostId && __g.room.breakables.props[0].hits === 2);
  for (const page of [host, guest]) await page.evaluate(async () => {
    const { TUNING } = await import('/engine/data/tuning.js');
    TUNING.pickup.magnet = 0;
  });
  await host.evaluate(() => { __g.room.breakables.random = () => .6; });
  await swing(host, 1, 0);
  await guest.waitForFunction(() => __g.room.breakables.props[1].hits === 1);
  // Publish the guest pose before the hit, as real swings do during their windup.
  await guest.evaluate(() => {
    const { x, y, z } = __g.room.breakables.props[1].position;
    __g.player.spawn(x, z - 1.25);
    __g.player.body.y = y;
    __g.inv.slots[0] = { id: 'sword', n: 1, d: 100 };
    __g.inv.select(0);
  });
  await host.waitForFunction(() => [...__g.net.remotes.values()].some(r =>
    r.s?.h === 'sword' && Math.abs(r.s.x - __g.room.breakables.props[1].position.x) < .2));
  await swing(guest, 1, 2);
  for (const page of [host, guest]) await page.waitForFunction(() =>
    __g.room.breakables.props[1].hits === 2 && __g.drops.list.some(d => d.id === 'coin' && d.n === 2));
  const pickup = await guest.evaluate(async () => {
    const { TUNING } = await import('/engine/data/tuning.js');
    const { x, z } = __g.drops.list.find(d => d.id === 'coin').body;
    const before = __g.coins.get();
    TUNING.pickup.magnet = 1.8;
    const floorY = __g.drops.list.find(d => d.id === 'coin').body.y;
    for (const [ox, oz] of [[.25, 0], [-.25, 0], [0, .25], [0, -.25]]){   // props sit against walls: stand on the open floor side, never on a wall top
      __g.player.spawn(x + ox, z + oz);
      await new Promise(r => setTimeout(r, 400));
      if (Math.abs(__g.player.body.y - floorY) < .3) break;
    }
    return before;
  });
  await guest.waitForFunction(before => __g.coins.get() === before + 2, {}, pickup);
  await host.waitForFunction(() => __g.drops.list.every(d => d.id !== 'coin'));
  await host.reload();
  await host.waitForFunction(() => {
    if (!window.__g?.room?.breakables) return false;
    return __g.room.breakables.props.every(p => p.hits === 0 && p.model?.parent);
  }, { polling: 200 });   // rAF polling stalls in a reloaded background browser
  console.log('Dungeon breakables passed');
} finally {
  await Promise.all(browsers.map(browser => browser.close()));
}
