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

/* ---- the Fishy Cat's waterside stop (owner 2026-12-10, design/fishing/ad/stall-spots.png): fishy-stop.js planStop ---- */
const { planStop, faceFromWater } = await import(new URL('../engine/rooms/fishy-stop.js', import.meta.url).href);
const cheb = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));

test('planStop on a straight shore: stall - cat - post - child along the water, the lane behind them clear', () => {
  /* water is z <= 9, land z >= 10, a walkway along z = 13; the child's 3x3 pad at (10, 11), post at (12, 10), casting north */
  const env = { water: (x, z) => z <= 9, dry: (x, z) => z >= 10, top: () => 4, path: (x, z) => z === 13, keep: () => false };
  const spot = { stand: [10, 11], pad: [10, 11], cast: [10, 7], post: [12, 10] }, P = planStop(spot, env);
  assert.ok(P, 'a plan');
  const nearWater = c => [-1, 0, 1].some(dx => [-1, 0, 1].some(dz => env.water(c[0] + dx, c[1] + dz)));
  assert.ok(nearWater(P.stall) && nearWater(P.rest), 'stall and rest spot at the water edge');
  assert.ok(P.rest[0] > 12 && P.stall[0] > P.rest[0], `order stall - cat - post - child along x: ${P.stall} ${P.rest}`);
  assert.ok(cheb(P.stall, P.rest) <= 2 && cheb(P.rest, spot.post) <= 2, 'the cat beside the post, the stall beside the cat');
  assert.ok(!env.path(...P.stall) && !env.path(...P.rest), 'never on the walkway');
  assert.equal(P.stallFace, 0, 'the stall faces the lane (+z), its back to the water');
});

test('planStop skips keep-out props, posts and the child cells, takes the child side when the post side has no edge', () => {
  const env = { water: (x, z) => z <= 9, dry: (x, z) => z >= 10, top: () => 4, path: () => false, keep: (x, z) => x >= 13 };   /* benches and lamps east of the post */
  const spot = { stand: [10, 11], pad: [10, 11], cast: [10, 7], post: [12, 10] }, P = planStop(spot, env);
  assert.ok(P && P.stall[0] < 9 && P.rest[0] < 9 && P.stall[0] < P.rest[0], `the child's other side: ${P && P.stall} ${P && P.rest}`);
  for (const c of [P.stall, P.rest]) assert.ok(!env.keep(...c) && cheb(c, spot.stand) > 1 && !(c[0] === 12 && c[1] === 10));
});

test('planStop: no water edge on dry land near the stand (the pier deck) gives no plan, so that stop is skipped', () => {
  const env = { water: () => false, dry: (x, z) => !(x >= 8 && x <= 12), top: () => 3, path: () => false, keep: () => false };
  assert.equal(planStop({ stand: [10, 20], pad: [4, 4], cast: [10, 23], post: [11, 20] }, env), null);
  assert.equal(faceFromWater([5, 5], (x, z) => x === 6), -Math.PI / 2, 'water to the east: the front faces west');
});

test('planStop on the real island layout: every non-pier stop has a waterside plan off the walkways', async () => {
  const { LAYOUT, isWater, isPath } = await import(new URL('../engine/rooms/island-layout.js', import.meta.url).href);
  const inR = ([x0, x1, z0, z1], x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1, boat = [46, 51, 88, 95];
  const blocked = (x, z) => inR(LAYOUT.pier, x, z) || inR(LAYOUT.berth, x, z) || inR(boat, x, z) || LAYOUT.boardwalk.some(r => inR(r, x, z));
  const env = { dry: (x, z) => !isWater(x, z) && !blocked(x, z), water: (x, z) => isWater(x, z) && !blocked(x, z), top: () => 4, path: isPath, keep: () => false };
  const spots = [{ stand: [53, 95], pad: [50, 86], cast: [54, 97], post: [54, 95] }, { stand: [38, 50], pad: [38, 50], cast: [41, 48], post: [37, 48] },
    { stand: [62, 46], pad: [62, 46], cast: [65, 48], post: [61, 48] }, { stand: [34, 74], pad: [34, 74], cast: [31, 72], post: [35, 72] }, { stand: [85, 70], pad: [85, 70], cast: [87, 73], post: [83, 71] }];
  assert.equal(planStop(spots[0], env), null, 'the Sea Pier stand is on the deck: no waterside cell, so day 0 never puts him by the trade boat');
  for (const s of spots.slice(1)){ const P = planStop(s, env); assert.ok(P, 'plan for ' + s.pad);
    for (const c of [P.stall, P.rest]){ assert.ok(env.dry(...c) && !isPath(...c), 'dry, off the walkway ' + c); assert.ok([-1, 0, 1].some(dx => [-1, 0, 1].some(dz => env.water(c[0] + dx, c[1] + dz))), 'at the water ' + c); } }
});

test('the cat is called เหมียวฟิชชี่ / Fishy Cat everywhere a player or parent reads it (owner 2026-12-10)', async () => {
  const { readFileSync, readdirSync, statSync } = await import('node:fs'), root = new URL('../', import.meta.url).pathname, files = [];
  const walk = d => { for (const f of readdirSync(root + d)){ const p = d + '/' + f; if (statSync(root + p).isDirectory()) walk(p); else if (/\.(js|html)$/.test(f)) files.push(p); } };
  walk('engine'); for (const f of readdirSync(root)) if (/\.html$/.test(f)) files.push(f);
  const bad = [];
  for (const f of files){ const src = readFileSync(root + f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');   /* comments are not UI */
    for (const m of src.matchAll(/(['"`])((?:\\.|(?!\1).)*)\1/g)) if (/กระดก|Kradok/.test(m[2])) bad.push(f + ': ' + m[2].slice(0, 40)); }
  assert.deepEqual(bad, []);
  const k = readFileSync(root + 'engine/rooms/kradok.js', 'utf8');
  assert.ok(k.includes("'ร้านเหมียวฟิชชี่'") && k.includes(`"Fishy Cat's Shop"`) && /th: 'เหมียวฟิชชี่'/.test(k) && /en: 'Fishy Cat'/.test(k));
});
