import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Keep the production tuning, catalogs and combat methods. Stub browser rendering only.
globalThis.document = { createElement: () => ({ getContext: () => ({ createRadialGradient: () => ({ addColorStop(){} }), fillRect(){} }) }) };
const browser = {
  three: 'export class CanvasTexture {} export class SpriteMaterial {} export class MeshStandardMaterial {} export class Raycaster {} export class Vector2 {} export class Vector3 { constructor(x,y,z){ Object.assign(this,{x,y,z}); } }',
  'three/addons/geometries/RoundedBoxGeometry.js': 'export class RoundedBoxGeometry {}',
  'three/addons/loaders/GLTFLoader.js': 'export class GLTFLoader {}',   // things.js (island v6 scarecrow / props)
  '../world/voxel.js': 'export const BLOCK = {}, BLOCKS = [];',
  './voxel.js': 'export const BLOCK = {}, BLOCKS = [];',   // farm.js (player.js reads its CROPS)
  'three/addons/utils/BufferGeometryUtils.js': 'export const mergeGeometries = null;',
  '../core/core.js': 'export const store = {}, angDiff = (a,b) => b-a;',
  './critter-models.js': 'export const critterModel = null, upgrade = null;',
  '../fx/materials.js': 'export const clay = null, shadowAll = null;',
  './character.js': 'export const heldMesh = null;'
};
const hooks = registerHooks({ resolve(spec, ctx, next){
  return Object.hasOwn(browser, spec) ? { url: 'data:text/javascript,' + encodeURIComponent(browser[spec]), shortCircuit: true } : next(spec, ctx);
} });
const { TUNING, apply, snapshot } = await import('../engine/data/tuning.js');
const { ITEMS } = await import('../engine/items/items.js');
const { Mobs } = await import('../engine/entity/things.js');
const { Player } = await import('../engine/entity/player.js');
const { hitDamage, bossHp } = await import('../engine/rooms/dungeon/boss-logic.js');
const { SLOTS, STATS, currentWear, gearBonus, playerStats, mobStats, applyDef, rollDodge, critChance, speedMul, maxStamina } = await import('../engine/data/gear.js');
hooks.deregister();

const checks = {};
const check = (name, fn) => { try { fn(); checks[name] = true; } catch (err){ checks[name] = false; console.error(name, err.message); } };
const noop = () => {};
const wear = currentWear();

check('empty wear and missing keys', () => {
  assert.equal(SLOTS.length, 10);
  assert.ok(SLOTS.includes('glasses'));
  assert.deepEqual(wear, {});
  assert.deepEqual(gearBonus({ hat: 'missing' }), Object.fromEntries(STATS.map(stat => [stat, 0])));
  assert.deepEqual(playerStats(undefined, wear), { atk: 1, def: 0, spd: 1, dodge: 0, sta: 0, luk: 0 });
});
check('DEF preserves raw values at zero', () => {
  for (const raw of [0, .49, 1.5, 100.75]) assert.equal(applyDef(raw, 0), raw);
});
check('zero dodge skips RNG', () => {
  assert.equal(rollDodge(0, () => assert.fail('RNG called')), false);
});
check('speed and stamina identity', () => {
  assert.equal(speedMul(0), 1);
  assert.equal(maxStamina(100, 0), 100);
});
check('crit chance identity, including an override above cap', () => {
  for (const base of [.1, .3, .7]) assert.equal(critChance(base, 0, 0), base);
});

const g = { inv: {}, mobs: {}, room: {}, net: {}, rules: { damage: true }, cam: { yaw: 0 },
  sound: { play: noop, charge: noop, mobHit: noop, mobCry: noop }, hud: { say: noop, hurt: noop, hearts: noop, stamina: noop },
  particles: { burst: noop }, floaters: { add: noop }, track: noop, hitStop: noop, swordFx: { begin: noop, hit: noop } };   // swordFx: sword trail + hit ring (origin 2026-12-09)
const p = Object.assign(Object.create(Player.prototype), { g, sp: 100, face: 0, body: { x: 0, y: 2, z: 0, ground: true } });
const mob = { kind: 'jelly', body: { x: 0, y: 2, z: 1 } };
g.mobs.list = [mob];
p.wearTool = noop;
const meleeValues = { hand: 1, shovel: 1, axe: 2, pickaxe: 2, hoe: 1, sword: 2, sword_stone: 3, sword_iron: 4, sword_copper: 5, sword_silver: 6, sword_gold: 7, sword_diamond: 9, sword_bone: 3 };
check('tap, charge and fixed ground/air crits for hands, tools and every sword', () => {
  const random = Math.random;
  let actual;
  g.mobs.hit = (m, dmg) => { actual = dmg; return false; };
  try {
    for (const [id, dmg] of Object.entries(meleeValues)){
      g.inv.item = ITEMS[id];
      for (const lv of [0, 1, 2, 3]){
        p.action = null;
        p.sp = 100;
        p.body.ground = true;
        if (lv && id === 'hoe') continue;
        if (lv) p.release(lv); else assert.equal(p.strikeMob(), true);
        const raw = lv && id !== 'hand' ? Math.max(1, Math.round(dmg * [1, 2, 2.5, 3][lv])) : dmg;
        assert.equal(p.action.melee.dmg, raw, id);
        for (const [jump, roll, mult] of [[false,.09,2], [false,.1,1], [true,.29,2], [true,.3,1]]){
          Math.random = () => roll;
          p.strike({ ...p.action, jump });
          assert.equal(actual, raw * mult, id);
        }
      }
    }
  } finally { Math.random = random; }
});
check('hostile and hazard damage keep HP and cooldown values', () => {
  assert.equal(TUNING.player.hp, 10);
  for (const [cause, raw] of [['critter', 1], ['boss_touch', 1], ['boss_bone', 1], ['boss_spin', 2], ['fall', 4], ['water', 1]]){
    p.hp = 10; p.safe = 0;
    p.hurt(raw, cause);
    assert.equal(p.hp, 10 - raw);
    assert.equal(p.safe, 1.1);
    p.hurt(raw, cause);
    assert.equal(p.hp, 10 - raw);
  }
});
check('walk, run, tired movement and stamina drain', () => {
  const mesh = { position: { set: noop }, rotation: {} };
  Object.assign(g, { input: { move: { x: 0, y: -.5 } }, world: { H0: 20, cellOf: () => [0,0,0], top: () => 2 }, anim: { update: noop }, holding: noop, t: () => '' });
  Object.assign(p, { root: mesh, shadow: mesh, aim: noop, feet: noop, feetOK: true, action: null, phase: 0, safe: 0, maxSp: 100 });
  p.body.step = () => ({ landed: 0 });
  for (const [stick, stamina, speed, drain] of [[.5, 100, 1.8, TUNING.stamina.runPerSec * .5], [1, 100, 5.4, TUNING.stamina.sprintPerSec], [.5, 0, 1, 0]]){
    g.input.move.y = -stick; p.sp = stamina;
    p.update(.1, 0);
    assert.equal(p.body.vz, speed);
    assert.equal(p.sp, stamina - drain * .1);
  }
});
check('critter defaults and legacy overrides round-trip', () => {
  assert.deepEqual(mobStats('jelly'), { atk: 1, def: 0, spd: 2.2, dodge: 0, sta: 2, luk: 0 });
  assert.equal(mobStats('bonelet').sta, 1);
  const before = snapshot();
  try {
    apply({ items: { sword: { dmg: 123.75 }, axe: { dmg: 0 } }, critters: { jelly: { hp: 6, speed: .75 } }, tuning: { boss: { minionHp: 4 }, bossFx: { minionSpeed: 2.75 }, crit: { chance: .7 } } });
    const saved = snapshot();
    apply(before);
    apply(JSON.parse(JSON.stringify(saved)));
    assert.equal(p.activeMelee(ITEMS.sword).dmg, 123.75);
    assert.equal(p.activeMelee(ITEMS.axe).dmg, 0);
    assert.equal(critChance(TUNING.crit.chance, 0, 0), .7);
    assert.equal(mobStats('jelly').sta, 6);
    assert.equal(mobStats('jelly').spd, .75);
    assert.equal(mobStats('bonelet').sta, 4);
    assert.equal(mobStats('bonelet').spd, 2.75);
  } finally { apply(before); }
});
check('critter spawn, damage and respawn use resolved stats', () => {
  const g = { world: { top: () => 2, wx: n => n }, scene: { add: noop, remove: noop }, particles: { burst: noop } };
  const mobs = new Mobs(g);
  mobs.mesh = () => ({ userData: {} });
  const jelly = mobs.add(2, 3, { kind: 'jelly' });
  assert.equal(jelly.hp, 2);
  assert.equal(mobs.hit(jelly, .75, { x: 2, z: 2 }), false);
  assert.equal(jelly.hp, 1.25);
  assert.equal(mobs.hit(jelly, 2, { x: 2, z: 2 }), true);
  assert.equal(jelly.K.drop, 'gel');
  mobs.revive(jelly);
  assert.equal(jelly.hp, 2);
});
check('boss back hit, scaling and guest caps', () => {
  assert.equal(hitDamage(TUNING.boss, p.activeMelee(ITEMS.sword_bone).dmg, true, ITEMS.sword_bone.backBonus, 'dizzy'), 5.625);   // 3 atk x backMult 1.5 x bone sword 1.25   // the back bonus counts only while the boss is dizzy (dungeon rule)
  assert.equal(bossHp(TUNING.boss, 1), TUNING.boss.hp);   // boss HP lives in tuning (dungeon chat moved it to 96)
  assert.equal(bossHp(TUNING.boss, 2), Math.round(TUNING.boss.hp * (1 + TUNING.boss.hpPerExtra)));
  assert.equal(TUNING.boss.guestDamageCap, 9);
  assert.equal(TUNING.gear.guestMobDamageCap, 5);
});
check('starter gear exercises each bonus', () => {
  const equipped = { hat: 'explorer_sky', top: 'acorn_vest', shield: 'duckling_shield', pants: 'sprout_shorts',
    shoes: 'puddle_boots', accessory1: 'honey_pin', accessory2: 'oat_charm', bag: 'toast_pack', weapon: 'test' };
  TUNING.gearItems.test = { atk: 3 };
  try {
    const stats = playerStats(4, equipped), bonus = gearBonus(equipped);
    assert.deepEqual(stats, { atk: 7, def: 2, spd: 1.08, dodge: .05, sta: 10, luk: 2 });
    assert.equal(applyDef(5.6, stats.def), 4);
    assert.equal(rollDodge(stats.dodge, () => .049), true);
    assert.equal(rollDodge(stats.dodge, () => .05), false);
    assert.equal(maxStamina(100, stats.sta), 110);
    assert.ok(Math.abs(critChance(.1, stats.luk, bonus.critChance) - .15) < 1e-12);
    assert.equal(bonus.bagExtra, 4);
  } finally { delete TUNING.gearItems.test; }
});
check('upper and lower clamps', () => {
  TUNING.gearItems.test = { atk: 200, def: 20, spd: 2, dodge: .9, sta: 100, luk: 20 };
  try {
    assert.deepEqual(playerStats(4, { hat: 'test' }), { atk: 99, def: 10, spd: 1.25, dodge: .2, sta: 50, luk: 10 });
    assert.equal(applyDef(4, 999), 1);
    assert.equal(applyDef(20, 999), 10);
    assert.equal(rollDodge(.9, () => .21), false);
    assert.equal(critChance(.3, 100, .5), .45);
    assert.equal(critChance(.7, 100, .5), .7);
    assert.equal(critChance(.1, -1, -.2), 0);
    assert.equal(speedMul(-1), 1);
    assert.equal(maxStamina(100, -1), 100);
    assert.equal(maxStamina(100, 99), 150);
    TUNING.gearItems.test.atk = -100;
    assert.equal(playerStats(4, { hat: 'test' }).atk, 1);
  } finally { delete TUNING.gearItems.test; }
});

const passed = Object.values(checks).filter(Boolean).length;
const total = Object.keys(checks).length;
console.log(`passed ${passed} of ${total}`);
process.exitCode = passed === total ? 0 : 1;
