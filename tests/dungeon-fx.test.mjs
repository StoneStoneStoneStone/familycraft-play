import assert from 'node:assert/strict';
import puppeteer from '/Users/familyjourney/.agents/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist']
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1180, height: 620 });
  await page.goto((process.env.BASE || 'http://localhost:8787/') + 'game.html?room=dungeon&debug&fresh');
  await page.waitForFunction(() => window.__g && !document.getElementById('load'));
  await page.mouse.click(5, 5);
  await page.waitForFunction(() => window.__g.sound.ctx?.state === 'running');
  const result = await page.evaluate(async () => {
    const g = window.__g, room = g.room, calls = [];
    await room.ready;
    g.sound.play = (name, options) => calls.push([name, options?.cue]);
    room.pullLever();
    room.receiveDoor('key');
    room.keySpot.press();
    room.keySpot.update(room.keySpot.state.duration);
    const key = room.keyView;
    key.arrivedAt = 0;
    key.update(0, 0);
    const idle = room.keyModel.position.y, yaw = room.keyModel.rotation.y;
    key.update(0, .4);
    const animated = Math.abs(room.keyModel.position.y - idle - .08) < .001 &&
      room.keyModel.rotation.y !== yaw && key.halo.visible && key.ring.visible;
    room.give(g.net.id);
    room.receiveKey(g.net.id, room.key.x, room.key.z);
    const flying = room.keyModel.visible && key.slot.hidden;
    key.update(.4, .8);
    const collected = !room.keyModel.visible && !key.slot.hidden && key.carried.visible;
    room.receiveKey(null, room.key.x + 1, room.key.z);
    const dropped = room.keyModel.visible && key.ring.visible && key.slot.hidden && !key.carried.visible;
    const chest = room.secretChest;
    room.open('chest');   // the code door guards the chest room since 2026-12-09
    g.player.spawn(chest.position.x, chest.position.z);
    chest.open();
    chest.open();
    const boss = room.boss;
    room.fight = 'on';
    boss.receiveAttack('bone', boss.x, boss.z, 0, 1, 1);
    boss.receiveAttack('bone', boss.x, boss.z, 0, 1, 1);
    const { openReward } = await import('./engine/ui/reward.js');
    openReward(g, { items: [{ id: 'coins', n: 1 }], title: 'Test', reason: 'bonebud_win' });
    const next = document.querySelector('.reward-next');
    next.click();
    next.click();
    next.click();
    const { audio } = room;
    audio.update(.016);
    const started = !!audio.bed;
    g.sound.set(false);
    audio.update(.016);
    await new Promise(resolve => setTimeout(resolve, 120));   // AudioParam.value updates on the audio thread
    const muted = audio.bed?.out.gain.value === 0;
    audio.stop();
    return { calls, animated, flying, collected, dropped, started, muted, stopped: !audio.bed };
  });
  for (const [sound, cue] of [['place', 'lever'], ['place', 'keyPlate'], ['pickup', 'key'], ['star', 'key'], ['place', 'chest'], ['slash', 'throwOut'], ['star', 'rewardBurst']])
    assert.equal(result.calls.filter(call => call[0] === sound && call[1] === cue).length, 1, cue);
  assert.ok(result.animated && result.flying && result.collected && result.dropped);
  assert.ok(result.started && result.muted && result.stopped);
  console.log('Dungeon cues and ambient lifecycle OK');
} finally {
  await browser.close();
}
