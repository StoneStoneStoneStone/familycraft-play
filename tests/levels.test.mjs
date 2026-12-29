// Item levels Lv0-7 (Uncle Buffy's forge, familycraft-home/upgrade-system/SPEC.md sections 2-4, 8): the level lives on the bag slot,
// old tier ids (sword_gold, bare pickaxe = stone, can = wood) migrate once with identical power.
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
const { ITEMS, RECIPES, Inventory } = await import('../engine/items/items.js');
const L = await import('../engine/items/levels.js');
const { maxLevelFor } = await import('../engine/entity/charge.js');
hooks.deregister();

let failed = 0;
const check = (name, fn) => { try { fn(); console.log('ok  ', name); } catch (err){ failed++; console.error('FAIL', name, '\n    ', err.message); } };
const bus = { emit(){} };
const TIER_IDS = ['sword', 'sword_stone', 'sword_iron', 'sword_copper', 'sword_silver', 'sword_gold', 'sword_diamond',
  ...['pickaxe', 'axe', 'shovel', 'hoe'].flatMap(t => [t + '_wood', t, ...['iron', 'copper', 'silver', 'gold', 'diamond'].map(m => t + '_' + m)]),
  'can', ...['stone', 'iron', 'copper', 'silver', 'gold', 'diamond'].map(m => 'can_' + m)];

check('legacy power is identical', () => {
  for (const id of TIER_IDS){ const old = ITEMS[id], [b, lv] = L.LEGACY_TIER[id], v = L.itemAt(b, lv);
    assert.ok(old, id); assert.equal(v.melee?.dmg, old.melee?.dmg, id + ' dmg'); assert.equal(v.dig, old.dig, id + ' dig'); assert.equal(v.dur, old.dur, id + ' dur');
    assert.equal(maxLevelFor(v), maxLevelFor(old), id + ' charge'); assert.equal(v.mat, old.mat, id + ' mat'); }
});
check('migrateSlots maps ids and keeps uses and positions', () => {
  assert.deepEqual(L.migrateSlots([{ id: 'sword_gold', n: 1, d: 100 }, { id: 'pickaxe', n: 1 }, { id: 'planks', n: 5 }, null, { id: 'mystery', n: 2 }]),
    [{ id: 'sword', n: 1, d: 100, lv: 6 }, { id: 'pickaxe', n: 1, lv: 2 }, { id: 'planks', n: 5 }, null, { id: 'mystery', n: 2 }]);
  assert.deepEqual(L.migrateSlots([{ id: 'sword_bone', n: 1, d: 9 }]), [{ id: 'sword_bone', n: 1, d: 9 }]);
});
check('v2 save untouched, v1 save migrated once', () => {
  const v1 = { inv: [{ id: 'sword', n: 1 }] }, v2 = { invV: 2, inv: [{ id: 'sword', n: 1 }] };
  assert.deepEqual(L.loadInv(v1), [{ id: 'sword', n: 1, lv: 1 }]);
  assert.deepEqual(L.loadInv(v2), [{ id: 'sword', n: 1 }]);
  assert.equal(L.loadInv(null), null);
});
check('room copy keeps lv, d and pity', () => {
  const s = { id: 'sword', n: 1, d: 3, lv: 5, pity: { 6: 1 } };
  assert.deepEqual(new Inventory(bus, [s]).save()[0], s);
});
check('held item stats follow the slot level', () => {
  const inv = new Inventory(bus, [{ id: 'sword', n: 1, lv: 6 }]);
  assert.equal(inv.item.melee.dmg, 7); assert.equal(inv.item.mat, 'gold'); assert.equal(inv.item.lv, 6);
  inv.slots[0] = { id: 'sword', n: 1 }; assert.equal(inv.item.melee.dmg, 1); assert.equal(inv.item.dur, 40); assert.equal(inv.item.mat, 'plain');
});
check('crafting gives Lv0 and no tier recipe is left', () => {
  const inv = new Inventory(bus, { planks: 5 }); const r = RECIPES.find(x => x.out === 'sword');
  assert.deepEqual(r.need, { planks: 1 }); assert.ok(inv.craft(r)); const s = inv.slots.find(x => x && x.id === 'sword');
  assert.equal(s.lv, undefined); assert.equal(s.d, 40);
  for (const t of ['pickaxe', 'axe', 'shovel', 'hoe', 'can']) assert.deepEqual(RECIPES.find(x => x.out === t).need, { planks: 2 }, t);
  assert.ok(!RECIPES.some(x => /^(sword|pickaxe|axe|shovel|hoe|can)_(wood|stone|iron|copper|silver|gold|diamond|plain)$/.test(x.out)), RECIPES.map(x => x.out).join());   /* rods and sickles (added on main after the levels) are not levelled yet: they keep their tier recipes */
});
check('saved recipes from the back office cannot bring tier recipes back', () => {
  apply({ recipes: [{ out: 'sword_gold', n: 1, need: { planks: 1 } }, { out: 'planks', n: 4, need: { log: 1 } }] });
  assert.ok(!RECIPES.some(x => x.out === 'sword_gold'));
  assert.ok(RECIPES.some(x => x.out === 'sword'));
});
check('old admin damage on a tier id moves to its level', () => {
  const was = TUNING.upgrade.swordAtk[6]; apply({ items: { sword_gold: { dmg: 8 } } });
  assert.equal(TUNING.upgrade.swordAtk[6], 8); TUNING.upgrade.swordAtk[6] = was;
});
check('levelled items never stack; add keeps a level', () => {
  const inv = new Inventory(bus, []); inv.add('sword', 1, true, 3); inv.add('sword', 1, true);
  const ss = inv.slots.filter(Boolean); assert.equal(ss.length, 2); assert.equal(ss[0].lv, 3); assert.equal(ss[0].d, 160); assert.equal(ss[1].lv, undefined);
});
check('starter kit keeps the old power', () => {
  const inv = new Inventory(bus, { pickaxe: { n: 1, lv: 2 }, sword: { n: 1, lv: 1 } });
  assert.equal(inv.slots[0].lv, 2); assert.equal(inv.slots[1].lv, 1);
});
check('visual ids', () => {
  assert.equal(L.visualId('sword', 3), 'sword_iron'); assert.equal(L.visualId('sword', 1), 'sword');
  assert.equal(L.visualId('pickaxe', 2), 'pickaxe'); assert.equal(L.visualId('pickaxe', 1), 'pickaxe_wood');
  assert.equal(L.visualId('can', 1), 'can'); assert.equal(L.visualId('can', 0), 'can_plain'); assert.equal(L.visualId('sword_bone', 4), 'sword_bone');
  assert.equal(L.visualId('planks', 0), 'planks');
});
check('levels clamp 0..7', () => {
  assert.equal(L.levelOf({ lv: 9 }), 7); assert.equal(L.levelOf({ lv: -1 }), 0); assert.equal(L.levelOf({}), 0); assert.equal(L.levelOf(null), 0);
});
check('bone sword gains the sword steps, capped at 9', () => {
  assert.equal(L.itemAt('sword_bone', 0).melee.dmg, 3); assert.equal(L.itemAt('sword_bone', 0).dur, 140);
  assert.equal(L.itemAt('sword_bone', 3).melee.dmg, 6); assert.equal(L.itemAt('sword_bone', 7).melee.dmg, 9);
  assert.equal(L.itemAt('sword_bone', 7).backBonus, TUNING.items.swordBoneBackBonus);
});
check('diamond grip has no purple', () => {
  const { MATS } = L; assert.equal(MATS.diamond.grip, '#184B52'); assert.equal(MATS.diamond.wrap, '#2AA69B');
});
check('an old tier id picked up arrives as base + level', () => {
  const inv = new Inventory(bus, []); inv.add('pickaxe_gold', 1, true); assert.deepEqual(inv.slots[0], { id: 'pickaxe', n: 1, d: Math.round(120 * 3.2), lv: 6 });
});
if (failed){ console.error(failed + ' failed'); process.exit(1); } else console.log('all passed');
