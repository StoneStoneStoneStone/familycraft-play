import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

// Tuning imports browser rendering modules; stub them like tests/boss-logic.test.mjs.
const tuningUrl = new URL('../engine/data/tuning.js', import.meta.url).href;
const itemsUrl = new URL('../engine/items/items.js', import.meta.url).href;
const browserModules = {
  '../core/core.js': 'export const store = {};',
  '../entity/things.js': 'export const KINDS = {};',
};
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if ((context.parentURL === tuningUrl || context.parentURL === itemsUrl) && specifier === '../world/voxel.js') {
      return { url: 'data:text/javascript,export const BLOCKS = []; export const BLOCK = {};', shortCircuit: true };
    }
    if (context.parentURL === tuningUrl && Object.hasOwn(browserModules, specifier)) {
      return { url: 'data:text/javascript,' + encodeURIComponent(browserModules[specifier]), shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
const { TUNING } = await import(tuningUrl);
const { FISH, BAIT, ROD_POWER, SPOT_HABITAT, isNight, tapWindow, pickAnimal, rollWait } =
  await import(new URL('../engine/rooms/fishing-rules.js', import.meta.url).href);
const { ITEMS, RECIPES, toolTier } = await import(itemsUrl);
const { apply } = await import(tuningUrl).finally(() => hooks.deregister());

test('window', () => {
  assert.equal(tapWindow(1, 1).toFixed(2), '0.65');
  assert.equal(tapWindow(1, 5), 0.35);
  // 0.6 + 0.25 x 5 - 0.2 x 5 = 0.85 (rules-v2 example text says 1.05, which does not match its own formula)
  assert.equal(tapWindow(5, 5).toFixed(2), '0.85');
  assert.equal(tapWindow(7, 5).toFixed(2), '1.35');
});

test('night', () => {
  assert.ok(isNight(19)); assert.ok(isNight(4.9)); assert.ok(isNight(0));
  assert.ok(!isNight(5)); assert.ok(!isNight(12)); assert.ok(!isNight(18.9));
});

test('pick', () => {
  assert.equal(pickAnimal('sea', 22, 'glow', () => .79).id, 'squid');
  assert.equal(pickAnimal('sea', 22, 'glow', () => .81).id, 'mackerel');
  assert.equal(pickAnimal('sea', 10, 'none', () => .05).id, 'puffer');
  assert.equal(pickAnimal('mouth', 2, 'worm', () => .29).id, 'mudcrab');
});

test('table', () => {
  assert.equal(FISH.length, 12);
  for (const h of ['sea', 'creek', 'pond', 'mouth']) for (const t of ['both', 'day', 'night'])
    assert.equal(FISH.filter(f => f.habitat === h && f.time === t).length, 1);
  assert.deepEqual(FISH.find(f => f.id === 'squid').sell, 10);
  for (const f of FISH) for (const k of ['th', 'en', 'factTh', 'factEn']) assert.ok(f[k], f.id + ' ' + k);
});

test('sell is a live getter on TUNING', () => {
  const old = TUNING.fishing.sellSquid;
  TUNING.fishing.sellSquid = 99;
  assert.equal(FISH.find(f => f.id === 'squid').sell, 99);
  TUNING.fishing.sellSquid = old;
});

test('constants', () => {
  assert.deepEqual(ROD_POWER, { wood: 1, stone: 2, iron: 3, copper: 4, silver: 5, gold: 6, diamond: 7 });
  assert.deepEqual(SPOT_HABITAT, ['sea', 'creek', 'pond', 'mouth', 'sea']);
  assert.equal(BAIT.worm.item, 'bait_worm');
  assert.equal(BAIT.none.chanceKey, 'baitChanceNone');
});

test('rollWait', () => {
  assert.deepEqual(rollWait(() => 0), { wait: 3, nibbles: 1 });
  const hi = rollWait(() => .999999);
  assert.ok(hi.wait < 8 && hi.wait > 7.9 && hi.nibbles === 3);
});

test('tuning keys', () => {
  for (const k of ['windowBase', 'windowPerPower', 'windowPerDiff', 'windowMin', 'rodBites', 'nightFrom', 'nightTo', 'baitChanceWorm', 'baitPriceGlow', 'sellSquid', 'cheerRange', 'catchCardHold'])
    assert.ok(k in TUNING.fishing, k);
});

test('fishing items', () => {
  assert.equal(ITEMS.rod_silver.power, 5);
  assert.equal(ITEMS.rod_wood.dur, 36);
  assert.equal(ITEMS.rod_diamond.dur, 300);
  assert.equal(ITEMS.rod_iron.kind, 'rod');
  assert.equal(ITEMS.rod_iron.stack, 1);
  for (const [mat, p] of Object.entries(ROD_POWER)) assert.equal(ITEMS['rod_' + mat].power, p);
  assert.deepEqual(RECIPES.find(r => r.out === 'rod_iron').need, { planks: 1, rope: 1, iron: 2 });
  assert.deepEqual(RECIPES.find(r => r.out === 'rod_wood').need, { planks: 2, rope: 1 });
  assert.equal(toolTier(ITEMS.rod_gold), 'gold');
  for (const { id } of FISH) assert.deepEqual([ITEMS['fish_' + id].fish, ITEMS['fish_' + id].stack], [id, 16]);
  assert.equal(ITEMS.fish_squid.stack, 16);
  for (const k of ['worm', 'shrimp', 'glow']) assert.deepEqual([ITEMS['bait_' + k].bait, ITEMS['bait_' + k].stack], [k, 32]);
  assert.ok(!RECIPES.some(r => r.out.startsWith('bait_')));
});

test('rod dur follows rodBites; admin saves leave rods out (final review I2)', async () => {
  const old = TUNING.fishing.rodBites, { snapshot } = await import(tuningUrl);
  try {
    TUNING.fishing.rodBites = 30;
    assert.equal(ITEMS.rod_diamond.dur, 150);
    assert.ok(!Object.keys(snapshot().items).some(id => id.startsWith('rod_') && 'dur' in snapshot().items[id]), 'snapshot must not write rod dur');
    assert.doesNotThrow(() => apply({ items: { rod_wood: { dur: 50 } } }));   /* an old saved row is ignored */
    assert.equal(ITEMS.rod_wood.dur, 18);
    TUNING.fishing.rodBites = 60;
    assert.equal(ITEMS.rod_wood.dur, 36);
    assert.equal(ITEMS.rod_diamond.dur, 300);
  } finally { TUNING.fishing.rodBites = old; delete ITEMS.rod_wood._dur; }
});

test('easy fish get at least windowEasyMin (controller ruling, final review I6)', () => {
  assert.equal(TUNING.fishing.windowEasyMin, .6);
  const win = id => { const f = FISH.find(x => x.id === id); return tapWindow(ROD_POWER.wood, f.diff, f.time === 'both'); };
  assert.ok(win('tilapia') >= .6, 'tilapia ' + win('tilapia'));
  assert.ok(win('mullet') >= .6, 'mullet ' + win('mullet'));
  assert.equal(win('mackerel').toFixed(2), '0.65');   /* the formula already beats the floor */
  assert.equal(win('squid'), 0.35);                   /* harder fish keep the formula */
  assert.equal(tapWindow(1, 2).toFixed(2), '0.45');   /* the formula itself is unchanged */
});

test('sell prices are whole coins (final review I8)', () => {
  const old = TUNING.fishing.sellSquid;
  try { TUNING.fishing.sellSquid = 10.5; assert.ok(Number.isInteger(FISH.find(f => f.id === 'squid').sell)); }
  finally { TUNING.fishing.sellSquid = old; }
});
