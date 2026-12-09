import assert from 'node:assert/strict';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu']
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1180, height: 620 });
  page.on('pageerror', error => console.error(error));
  await page.goto((process.env.BASE || 'http://localhost:8787/') + 'game.html?room=dungeon&debug&fresh',
    { waitUntil: 'networkidle0', timeout: 90000 });
  await page.waitForFunction(() => !document.getElementById('load'));
  await page.evaluate(async () => {
    const { room, player } = window.__g;
    await room.ready;
    room.open('bigDoor');
    Object.assign(player.body, { ...room.boss.center, y: 2.01, vy: 0 });
  });
  await page.waitForFunction(() => window.__g.room.fight === 'on');
  await new Promise(resolve => setTimeout(resolve, 3000));
  const result = await page.evaluate(() => {
    const { fight, boss } = window.__g.room;
    const { root, smoke, embers } = boss.aura;
    const visible = sprites => sprites.filter(sprite => sprite.visible && sprite.material.opacity > 0).length;
    return { fight, root: root.visible, smoke: visible(smoke), embers: visible(embers),
      state: boss.brain.state, height: boss.auraHeight, hp: boss.brain.hp };
  });
  assert.ok(result.fight === 'on' && result.root && result.smoke > 0 && result.embers > 0,
    JSON.stringify(result));
  console.log('Fight aura:', result);
  if (process.env.AURA_SHOT) await page.screenshot({ path: process.env.AURA_SHOT });
} finally {
  await browser.close();
}
