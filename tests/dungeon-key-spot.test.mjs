import assert from 'node:assert/strict';
import puppeteer from '/Users/familyjourney/.agents/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';

const base = process.env.BASE || 'http://localhost:8787/';
const browsers = [];
async function open(query){
  const browser = await puppeteer.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist']
  });
  browsers.push(browser);
  const page = await browser.newPage();
  await page.setViewport({ width: 1180, height: 620 });
  await page.goto(base + 'game.html?debug&room=dungeon&' + query);
  await page.waitForFunction(() => window.__g?.room?.id === 'dungeon' && !document.querySelector('#load'), { polling: 200, timeout: 45000 });
  await page.evaluate(async () => { await __g.room.ready; });
  return page;
}

try {
  for (const style of ['kit', 'voxel', 'hybrid']){
    const page = await open('fresh&style=' + style);
    await page.evaluate(style => {
      const { room, player } = __g;
      player.spawn(room.lever.x - (style === 'kit' ? 0 : 2.5), room.lever.z);
    }, style);
    if (style !== 'kit'){
      await page.waitForSelector('[data-target="lever"]', { visible: true });
      if (style === 'hybrid') await page.keyboard.press('e');
      else await page.click('[data-target="lever"]');
    }
    await page.waitForSelector('.journal[data-goal="plate"]', { visible: true });
    await page.evaluate(() => {
      const { room, player } = __g;
      player.spawn(room.key.x, room.key.z);
    });
    assert.equal(await page.evaluate(() => __g.room.give('me')), false);
    await page.evaluate(() => {
      const { room, player } = __g;
      player.spawn(room.keySpot.plate.x, room.keySpot.plate.z);
    });
    await page.waitForFunction(() => __g.room.keySpot.state.elapsed !== null, { polling: 200, timeout: 45000 });
    assert.equal(await page.evaluate(() => __g.room.give('me')), false);
    await page.waitForFunction(() => __g.room.keySpot.state.ready, { polling: 200, timeout: 45000 });
    await page.waitForSelector('.journal[data-goal="grab"]', { visible: true });
    assert.ok(await page.evaluate(() => {
      const { room, player } = __g;
      player.spawn(room.key.x, room.key.z);
      return room.keySpot.plateModel.position.y < room.keySpot.restY && room.keyView.ring.visible;
    }));
    await page.waitForFunction(() => __g.room.key.carrier === 'me' && !__g.room.keyView.slot.hidden, { polling: 200, timeout: 45000 });
    await page.browser().close();
    console.log(style + ' solo pressure plate and pickup OK');
  }

  const host = await open('fresh&net=wifi');
  const code = await host.evaluate(async () => {
    const { net, room, player } = __g;
    await net.make();
    room.pullLever();
    player.spawn(room.keySpot.plate.x, room.keySpot.plate.z);
    return net.code;
  });
  await host.waitForFunction(() => __g.net.host && __g.room.keySpot.state.ready, { polling: 200, timeout: 45000 });
  assert.equal(await host.evaluate(() => __g.room.keySpot.press()), false);
  const guest = await open('net=wifi&join=' + code);
  await guest.waitForFunction(() => __g.net.guest && __g.room.keySpot.state.ready && __g.room.doors.key.open, { polling: 200, timeout: 45000 });
  assert.ok(await guest.evaluate(() => {
    const { room, player } = __g;
    player.spawn(room.key.x, room.key.z);
    return room.keySpot.plateModel.position.y < room.keySpot.restY && room.keyView.ring.visible;
  }));
  await guest.waitForFunction(() => __g.room.key.carrier === __g.net.id, { polling: 200, timeout: 45000 });
  console.log('Host latch, late-join snapshot and co-op pickup OK');
} finally {
  await Promise.all(browsers.filter(browser => browser.connected).map(browser => browser.close()));
}
