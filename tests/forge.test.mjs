// Uncle Buffy's forge rules (familycraft-home/upgrade-system/SPEC.md 1-2c, FORGE-SCREEN.md + Claude review numbers): refine, upgrade with a
// success chance, luck ore, LUK, pity and hard pity, miss rule Y (half back, item safe), repair, the free first wood forge.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

globalThis.document = { createElement: () => ({ getContext: () => ({ createRadialGradient: () => ({ addColorStop(){} }), fillRect(){} }) }) };
const browser = {
  three: 'export class CanvasTexture {} export class SpriteMaterial {} export class MeshStandardMaterial {} export class Raycaster {} export class Vector2 {} export class Vector3 { constructor(x,y,z){ Object.assign(this,{x,y,z}); } }',
  'three/addons/geometries/RoundedBoxGeometry.js': 'export class RoundedBoxGeometry {}',
  'three/addons/loaders/GLTFLoader.js': 'export class GLTFLoader {}',
  '../world/voxel.js': 'export const BLOCK = {}, BLOCKS = [];',
  './voxel.js': 'export const BLOCK = {}, BLOCKS = [];',
  'three/addons/utils/BufferGeometryUtils.js': 'export const mergeGeometries = null;',
  '../core/core.js': 'export const store = {}, angDiff = (a,b) => b-a;',
  './critter-models.js': 'export const critterModel = null, upgrade = null;',
  '../fx/materials.js': 'export const clay = null, shadowAll = null;',
  './character.js': 'export const heldMesh = null;',
  './hunters.js': 'export const HunterMethods = {}, NIGHTBONE = { hp: 6, speed: 1, dmg: 1 }, nightNow = () => ({ name: "off" });'
};
const hooks = registerHooks({ resolve(spec, ctx, next){
  return Object.hasOwn(browser, spec) ? { url: 'data:text/javascript,' + encodeURIComponent(browser[spec]), shortCircuit: true } : next(spec, ctx);
} });
const { TUNING, apply } = await import('../engine/data/tuning.js');
const { ITEMS, Inventory } = await import('../engine/items/items.js');
const F = await import('../engine/items/forge-logic.js');
hooks.deregister();

let failed = 0;
const check = (name, fn) => { try { fn(); console.log('ok  ', name); } catch (err){ failed++; console.error('FAIL', name, '\n    ', err.message); } };
const bus = { emit(){} };
const bag = (slots, extra = {}) => { const inv = new Inventory(bus, slots); for (const [id, n] of Object.entries(extra)) inv.add(id, n, true); return inv; };
const never = () => .999, always = () => 0;

check('new materials exist and stack', () => {
  for (const id of ['cut_stone', 'ingot_iron', 'ingot_copper', 'ingot_silver', 'ingot_gold', 'cut_diamond', 'ore_lucky_kernel']) assert.equal(ITEMS[id]?.stack, 64, id);
});
check('chance table (Claude review numbers)', () => {
  assert.equal(F.chancePct({ target: 3 }), 85);
  assert.equal(F.chancePct({ target: 7, luckOre: 1, luk: 6 }), 69);
  assert.equal(F.chancePct({ target: 7, luckOre: 1, luk: 6, fails: 2 }), 89);
  assert.equal(F.chancePct({ target: 7, fails: 3 }), 100);
  assert.equal(F.chancePct({ target: 2, luckOre: 1 }), 100);
  assert.equal(F.chancePct({ target: 7, luk: 20 }), 65);   // LUK clamps at TUNING.gear.lukCap 10
  assert.equal(F.chancePct({ target: 6, luckOre: 1, luk: 10, fails: 2 }), 95);   // cap
});
check('gauge words', () => {
  assert.deepEqual([100, 85, 84, 65, 45, 44].map(p => F.gauge(p).heads), [4, 4, 3, 3, 2, 1]);
  assert.equal(F.gauge(100).en, 'Certain'); assert.equal(F.gauge(70).th, 'มีลุ้น'); assert.equal(F.gauge(10).en, 'Hard');
});
check('quote blocks bad targets', () => {
  const inv = bag([{ id: 'sword', n: 1, lv: 3 }, { id: 'planks', n: 9 }]);
  assert.equal(F.quote(inv, 0, 2).reason, 'low'); assert.equal(F.quote(inv, 0, 3).reason, 'low');
  assert.equal(F.quote(inv, 0, 8).reason, 'max'); assert.equal(F.quote(inv, 1, 4).reason, 'notItem');
  assert.equal(F.quote(inv, 0, 4).reason, 'short'); assert.equal(F.quote(inv, 0, 4).need, 2);
  inv.slots[0].lv = 7; assert.equal(F.quote(inv, 0, 7).reason, 'top');
});
check('cost only on tap 3: a quote changes nothing', () => {
  const inv = bag([{ id: 'sword', n: 1 }], { planks: 3 }); const before = JSON.stringify(inv.save());
  const q = F.quote(inv, 0, 1); assert.equal(q.ok, true); assert.equal(q.cost.n, 3); assert.equal(JSON.stringify(inv.save()), before);
});
check('cancel before tap 3 keeps counts and pity', () => {
  const inv = bag([{ id: 'sword', n: 1, lv: 3, pity: { 7: 1 } }], { cut_diamond: 2 }); const before = JSON.stringify(inv.save());
  F.quote(inv, 0, 7); assert.equal(JSON.stringify(inv.save()), before);
});
check('success sets the level, keeps spent uses, clears pity at and below', () => {
  const inv = bag([{ id: 'sword', n: 1, lv: 1, d: 30, pity: { 2: 1, 3: 2, 7: 1 } }], { ingot_iron: 2 });
  const r = F.commit(inv, F.quote(inv, 0, 3), always);
  assert.equal(r.ok, true); assert.equal(r.success, true); const s = inv.slots[0];
  assert.equal(s.lv, 3); assert.equal(s.d, 130); assert.deepEqual(s.pity, { 7: 1 }); assert.equal(inv.count('ingot_iron'), 0);
});
check('miss (rule Y): item safe, half back rounded down, pity +1, luck ore spent', () => {
  const inv = bag([{ id: 'sword', n: 1, lv: 3, d: 100 }], { cut_diamond: 2, ore_lucky_kernel: 1 });
  const q = F.quote(inv, 0, 7, { luckOre: 1 }); assert.equal(q.refund, 1);
  const r = F.commit(inv, q, never);
  assert.equal(r.success, false); assert.equal(inv.slots[0].lv, 3); assert.equal(inv.slots[0].d, 100);
  assert.equal(inv.count('cut_diamond'), 1); assert.equal(inv.count('ore_lucky_kernel'), 0); assert.deepEqual(inv.slots[0].pity, { 7: 1 });
  inv.add('cut_diamond', 1, true); const q2 = F.quote(inv, 0, 7); assert.equal(q2.chance, 55);
});
check('three-unit miss returns one', () => {
  const inv = bag([{ id: 'sword', n: 1 }], { ingot_gold: 3 }); F.commit(inv, F.quote(inv, 0, 6), never); assert.equal(inv.count('ingot_gold'), 1);
});
check('hard pity: the 4th try always works', () => {
  const inv = bag([{ id: 'sword', n: 1, pity: { 7: 3 } }], { cut_diamond: 2 }); const q = F.quote(inv, 0, 7);
  assert.equal(q.chance, 100); assert.equal(F.commit(inv, q, never).success, true);
});
check('commit refuses a stale quote', () => {
  const inv = bag([{ id: 'sword', n: 1 }], { planks: 3 }); const q = F.quote(inv, 0, 1); inv.remove('planks', 1);
  assert.deepEqual(F.commit(inv, q, always), { ok: false, reason: 'changed' }); assert.equal(inv.count('planks'), 2);
  const q2 = F.quote(inv, 0, 1); assert.equal(q2.ok, false);
});
check('a committed quote cannot be committed twice', () => {
  const inv = bag([{ id: 'sword', n: 1 }], { planks: 6 }); const q = F.quote(inv, 0, 1);
  assert.equal(F.commit(inv, q, always).ok, true); assert.equal(F.commit(inv, q, always).ok, false); assert.equal(inv.count('planks'), 3);
});
check('cracked item can be forged and stays cracked', () => {
  const inv = bag([{ id: 'sword', n: 1, lv: 1, d: 0 }], { ingot_iron: 2 }); F.commit(inv, F.quote(inv, 0, 3), always);
  assert.equal(inv.slots[0].lv, 3); assert.equal(inv.slots[0].d, 0); assert.equal(inv.item.cracked, true);
});
check('bone sword can be forged', () => {
  const inv = bag([{ id: 'sword_bone', n: 1 }], { planks: 3 }); F.commit(inv, F.quote(inv, 0, 1), always); assert.equal(inv.slots[0].lv, 1);
});
check('refine: stone to cut stone, batch all', () => {
  const inv = bag([], { stone: 5 }); assert.equal(F.refineMax(inv, 'cut_stone'), 2);
  assert.equal(F.refine(inv, 'cut_stone', 'coal', 'all'), 2); assert.equal(inv.count('cut_stone'), 2); assert.equal(inv.count('stone'), 1);
});
check('refine: ingots with coal or planks, gold from the gold block', () => {
  const inv = bag([], { iron: 3, coal_ore: 1, planks: 4, gold: 1 });
  assert.equal(F.refine(inv, 'ingot_iron', 'coal', 5), 1); assert.equal(inv.count('coal_ore'), 0);
  assert.equal(F.refine(inv, 'ingot_iron', 'planks', 'all'), 2); assert.equal(inv.count('planks'), 0); assert.equal(inv.count('ingot_iron'), 3);
  assert.equal(F.refine(inv, 'ingot_gold', 'coal', 1), 0); assert.deepEqual(F.refineNeed('ingot_gold', 'planks'), { gold: 1, planks: 2 });
});
check('refine: diamond needs a cut stone', () => {
  const inv = bag([], { diamond: 2, cut_stone: 1 }); assert.equal(F.refine(inv, 'cut_diamond', 'coal', 'all'), 1); assert.equal(inv.count('diamond'), 1);
});
check('repair: one iron ingot gives back half, rounded up; refused when full or without an ingot', () => {
  const inv = bag([{ id: 'sword', n: 1, lv: 3, d: 0 }, { id: 'sword', n: 1, lv: 3 }], { ingot_iron: 1 });
  assert.equal(F.repairQuote(inv, 1).reason, 'full');
  assert.equal(F.repair(inv, 0), true); assert.equal(inv.slots[0].d, 80); assert.equal(inv.count('ingot_iron'), 0);
  inv.slots[0].d = 10; assert.equal(F.repair(inv, 0), false); assert.equal(F.repairQuote(inv, 0).reason, 'short');
});
check('repair caps at max uses', () => {
  const inv = bag([{ id: 'sword', n: 1, lv: 1, d: 50 }], { ingot_iron: 1 }); F.repair(inv, 0); assert.equal(inv.slots[0].d, 60);
});
check('first visit: 1 coal, free Lv0 -> Lv1, always works, once', () => {
  const inv = bag([{ id: 'sword', n: 1 }, { id: 'axe', n: 1 }], { coal_ore: 2 }), me = {};
  const q = F.quote(inv, 0, 1, { tutorial: true, profile: me }); assert.equal(q.ok, true); assert.equal(q.chance, 100); assert.deepEqual(q.cost, { id: 'coal_ore', n: 1 });
  assert.equal(F.commit(inv, q, never, me).success, true); assert.equal(inv.slots[0].lv, 1); assert.equal(inv.count('coal_ore'), 1); assert.equal(me.forgeTutorial, true);
  assert.equal(F.quote(inv, 1, 1, { tutorial: true, profile: me }).reason, 'tutorialUsed');
});
check('first visit without coal says so', () => {
  const inv = bag([{ id: 'sword', n: 1 }]); assert.equal(F.quote(inv, 0, 1, { tutorial: true, profile: {} }).reason, 'noCoal');
});
check('luck ore only from coal on the volcano', () => {
  assert.equal(F.luckOreDrop('coal_ore', true, () => .01), true); assert.equal(F.luckOreDrop('coal_ore', true, () => .03), false);
  assert.equal(F.luckOreDrop('stone', true, () => 0), false); assert.equal(F.luckOreDrop('coal_ore', false, () => 0), false);
});
check('admin can change the chance table', () => {
  apply({ tuning: { upgrade: { chance: { basePct: [50] } } } }); assert.equal(F.chancePct({ target: 1 }), 50); TUNING.upgrade.chance.basePct[0] = 95;
});
check('forge flow: taps 1-2 change nothing, tap 3 commits once, a 4th tap does nothing', () => {
  const inv = bag([{ id: 'sword', n: 1, lv: 2 }], { ingot_iron: 2 }), f = new F.ForgeFlow(inv, { rng: always });
  f.select(0); assert.equal(f.target, 3); assert.equal(f.quote.ok, true);
  assert.ok(f.start()); assert.equal(f.tap().beat, 1); assert.equal(f.tap().beat, 2);
  assert.equal(inv.count('ingot_iron'), 2); assert.equal(inv.slots[0].lv, 2);
  const r = f.tap(); assert.equal(r.beat, 3); assert.equal(r.result.success, true); assert.equal(inv.slots[0].lv, 3); assert.equal(inv.count('ingot_iron'), 0);
  assert.equal(f.tap(), null); assert.equal(inv.slots[0].lv, 3);
});
check('forge flow: back after tap 2 keeps everything', () => {
  const inv = bag([{ id: 'sword', n: 1, lv: 2, pity: { 3: 1 } }], { ingot_iron: 2 }), f = new F.ForgeFlow(inv, { rng: never });
  f.select(0); f.start(); f.tap(); f.tap(); f.cancel();
  assert.equal(inv.count('ingot_iron'), 2); assert.deepEqual(inv.slots[0].pity, { 3: 1 }); assert.equal(f.stage, 'pick'); assert.equal(f.tap(), null);
});
check('forge flow: picks the nearest affordable target, else the next one up; lists only levelled items', () => {
  const inv = bag([{ id: 'planks', n: 9 }, { id: 'pickaxe', n: 1, lv: 1 }], { ingot_iron: 2 }), f = new F.ForgeFlow(inv);
  assert.deepEqual(f.items(), [1]); f.select(1); assert.equal(f.target, 3);
  const g = new F.ForgeFlow(bag([{ id: 'pickaxe', n: 1, lv: 1 }])); g.select(0); assert.equal(g.target, 2);
});
check('forge flow: first visit is a free Lv0 -> Lv1 for one coal, once', () => {
  const profile = {}, inv = bag([{ id: 'axe', n: 1 }], { coal_ore: 1 }), f = new F.ForgeFlow(inv, { profile, rng: never });
  assert.equal(f.tutorial, true); f.select(0); assert.equal(f.target, 1); assert.equal(f.quote.chance, 100);
  f.start(); f.tap(); f.tap(); const r = f.tap(); assert.equal(r.result.success, true); assert.equal(inv.slots[0].lv, 1); assert.equal(inv.count('coal_ore'), 0);
  assert.equal(profile.forgeTutorial, true); assert.equal(new F.ForgeFlow(inv, { profile }).tutorial, false);
});
check('forge flow: luck ore slot holds one and clears after the result', () => {
  const inv = bag([{ id: 'sword', n: 1, lv: 2 }], { ingot_iron: 2, ore_lucky_kernel: 2 }), f = new F.ForgeFlow(inv, { rng: never });
  f.select(0); const c0 = f.quote.chance; f.setLuck(1); assert.equal(f.quote.chance, Math.min(95, c0 + 12)); f.setLuck(5); assert.equal(f.quote.luckOre, 1);
  f.start(); f.tap(); f.tap(); f.tap(); assert.equal(inv.count('ore_lucky_kernel'), 1); f.again(); assert.equal(f.luck, 0); assert.equal(f.stage, 'pick');
});
if (failed){ console.error(failed + ' failed'); process.exit(1); } else console.log('all passed');
