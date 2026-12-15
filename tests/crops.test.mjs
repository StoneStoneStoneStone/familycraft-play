// Start with node serve.mjs, then run node tests/crops.test.mjs.
import assert from 'node:assert/strict';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';

const url = process.env.URL || 'http://localhost:8787/game.html?debug&fresh&skin=c';
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
try {
  const page = await browser.newPage();
  const open = async () => {
    await page.goto(url, { waitUntil: 'networkidle0', timeout: 90000 });
    await page.waitForFunction(() => window.__g?.player?.model || window.__g?.roomTime > 0);
  };
  await open();
  const results = await page.evaluate(async () => {
    const { TUNING } = await import('./engine/data/tuning.js');
    const { Farm, CROPS } = await import('./engine/world/farm.js');
    const { ITEMS } = await import('./engine/items/items.js');
    const { BLOCK } = await import('./engine/world/voxel.js');
    const g = window.__g, P = g.player, F = g.farm, I = g.inv;
    const crops = [['waterspinach', 'quick', 180, 'seeds_waterspinach'], ['carrot', 'garden', 480, 'seeds'], ['tomato', 'garden', 480, 'seeds_tomato'], ['corn', 'field', 900, 'seeds_corn']];
    const checks = {
      data: Object.keys(CROPS).length === 4 && crops.every(([id, group, time]) => CROPS[id]?.group === group && TUNING.crops?.[group] === time),
      startKit: crops.every(([id,,, seed]) => I.count(seed) === (id === 'carrot' ? 6 : 3))
    };
    if (!checks.data) return checks;
    const plant = (i, seed) => {
      const t = { x: 15 + i, y: 2, z: 16, n: [0, 1, 0] };
      g.world.set(t.x, t.y, t.z, BLOCK.farmland);
      g.world.set(t.x, t.y + 1, t.z, 0);
      I.slots[0] = { id: seed, n: 1 }; I.select(0);
      P.farmUse(I.item, t);
      return F.at(t.x, t.y, t.z);
    };
    const plants = crops.map(([,,, seed], i) => plant(i, seed));
    checks.planting = plants.every((c, i) => c?.type === crops[i][0] && ITEMS[crops[i][3]].farm === 'plant');
    if (!checks.planting) return checks;
    const [spinach, carrot, tomato, corn] = plants;
    for (const c of [spinach, carrot, tomato]) F.water(c.x, c.y, c.z);
    Object.assign(TUNING.crops, { quick: 3, garden: 6, field: 9 });
    F.update(3, 0);
    checks.wetGrowth = F.ripe(spinach) && carrot.stage === 1;
    checks.dryPauses = corn.stage === 0 && corn.t === 0;
    F.update(3, 0);
    const harvest = c => {
      const before = g.drops.list.length;
      P.harvest(c);
      return g.drops.list.slice(before).map(d => [d.id, d.n]);
    };
    checks.carrotHarvest = JSON.stringify(harvest(carrot)) === JSON.stringify([['carrot', 2], ['seeds', 1]]) && !F.at(carrot.x, carrot.y, carrot.z);
    checks.tomatoHarvest = JSON.stringify(harvest(tomato)) === JSON.stringify([['tomato', 1]]) && tomato.stage === 2;
    F.update(239, 0);
    checks.regrowTiming = tomato.stage === 2 && tomato.t === 234;
    const roundTrip = new Farm(g);
    roundTrip.load(F.save());
    const regrowingTomato = roundTrip.at(tomato.x, tomato.y, tomato.z);
    checks.regrowSave = regrowingTomato?.regrowing && regrowingTomato.stage === 2 && regrowingTomato.t === 234;
    for (const c of roundTrip.crops.values()) roundTrip.remove(c);
    F.water(tomato.x, tomato.y, tomato.z);
    F.update(6, 0);
    checks.regrowTiming &&= F.ripe(tomato);

    const eat = id => {
      P.action = null; P.target = null; P.hp = P.maxHp;
      I.slots[0] = { id, n: 1 }; I.select(0); P.use();
      if (P.action?.type !== 'eat') return false;
      P.strike(P.action); P.action = null;
      return !I.slots[0];
    };
    checks.guardReplaces = eat('carrot') && P.buff?.id === 'nightEyes' && eat('tomato') && P.buff?.id === 'guard';
    for (let i = 0; i < 4; i++){ P.safe = 0; P.hurt(1, 'test'); }
    checks.guardCarry = P.hp === P.maxHp - 3;
    P.sp = 40;
    checks.energy = eat('corn') && P.maxSp === TUNING.player.stamina + 30 && P.sp === 70;
    P.sleep();
    checks.sleepClears = !P.buff && P.maxSp === TUNING.player.stamina;
    g.day.set(22);
    const fog = g.day.sample().far;
    checks.nightEyesFog = eat('carrot') && g.day.sample().far === fog * 1.8;
    checks.swim = eat('waterspinach');
    P.safe = 0; P.hurt(1, 'water');
    checks.swim &&= P.hp === P.maxHp;
    g.day.set(5.99); eat('carrot');
    g.day.update(.02 * Math.max(1, TUNING.clock.dayMinutes) * 60 / 24);
    checks.sunriseClears = g.day.h >= 6 && !P.buff;

    const old = new Farm(g);
    old.load({ crops: [[carrot.x, carrot.y, carrot.z, 'carrot', 2, 13]], wet: [] });
    const restored = old.at(carrot.x, carrot.y, carrot.z);
    checks.oldCrop = restored?.stage === 2 && restored.t === 13;
    g.save();
    const saved = JSON.parse(localStorage.getItem('fc-save2-home'));
    checks.learnedCropsSaved = saved.learnedCrops?.includes('carrot') && saved.learnedCrops?.includes('tomato');
    delete saved.cropSeedsGift;
    saved.inv = [{ id: 'seeds', n: 6 }];
    localStorage.setItem('fc-save2-home', JSON.stringify(saved));
    // Keep pagehide from overwriting the old-save fixture when we reload.
    g.save = () => {};
    return checks;
  });
  for (const [name, passed] of Object.entries(results)) assert.ok(passed, name);

  for (let visit = 0; visit < 2; visit++){
    await open();
    assert.deepEqual(await page.evaluate(() => {
      const g = window.__g;
      g.save();
      return ['seeds_waterspinach', 'seeds_tomato', 'seeds_corn'].map(id => g.inv.count(id));
    }), [3, 3, 3], 'old saves receive the seed gift once');
  }
  console.log('Crops phase 1 passed');
} finally {
  await browser.close();
}
