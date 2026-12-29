import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerHooks } from 'node:module';
import { BossAuraParticles, auraAttack, smokeRearShift } from '../engine/rooms/dungeon/boss-aura-logic.js';

const hooks = registerHooks({
  resolve(specifier, context, nextResolve){
    if (['../world/voxel.js', '../entity/things.js'].includes(specifier))
      return { url: 'data:text/javascript,export const BLOCKS = []; export const BLOCK = {}; export const KINDS = {};', shortCircuit: true };
    return nextResolve(specifier, context);
  }
});
const { TUNING: { bossAura: tuning } } = await import('../engine/data/tuning.js').finally(() => hooks.deregister());
const make = (random = .5) => new BossAuraParticles(tuning, () => random);

test('idle pools recycle at the configured counts and lifetimes', () => {
  for (const [random, smokeCount, emberCount, smokeLife, emberLife] of [[0, 18, 6, 2, .6], [1, 24, 8, 3, 1.1]]){
    const aura = make(random);
    aura.step(0, true, false);
    assert.equal(aura.smoke.length, smokeCount);
    assert.equal(aura.embers.length, emberCount);
    assert.equal(aura.smoke[0].life, smokeLife);
    assert.equal(aura.embers[0].life, emberLife);
    const puff = aura.smoke[0];
    aura.step(smokeLife + .01, true, false);
    assert.equal(aura.smoke[0], puff);
    assert.ok(puff.age < puff.life);
  }
});

test('smoke and ember edges stay below the height limit at every age', () => {
  for (const random of [0, .5, 1]){
    const aura = make(random);
    for (let i = 0; i < 240; i++){
      aura.step(.02, true, false);
      for (const pool of [aura.smoke, aura.embers]) for (const p of pool){
        assert.ok(p.y + p.size / Math.SQRT2 <= tuning.auraWaist + Number.EPSILON);
      }
    }
  }
});

test('fight smoke stays visible through attack and clears on defeat', () => {
  const aura = make();
  aura.step(0, true, false);
  aura.step(tuning.auraDimSec, true, true);
  assert.equal(aura.smokeOpacity, .4);
  for (let i = 0; i < 150; i++) aura.step(.02, true, true);
  assert.ok(aura.smoke.some(p => p.opacity > 0));
  assert.ok(aura.embers.some(p => p.opacity > 0));
  aura.step(tuning.auraDimSec, true, false);
  assert.equal(aura.smokeOpacity, 1);
  assert.ok(aura.smoke.some(p => p.opacity > 0));
  aura.step(0, false, false);
  assert.ok(aura.smoke.every(p => p.opacity === 0));
  assert.ok(aura.embers.every(p => p.opacity === 0));
  const disabled = new BossAuraParticles({ ...tuning, on: 0 });
  disabled.step(1, true, false);
  assert.equal(disabled.smoke.length, 0);
  assert.equal(disabled.embers.length, 0);
  for (const state of ['telegraph', 'bone', 'boneReturn', 'spin', 'dizzy', 'summon'])
    assert.equal(auraAttack(state), true);
  for (const state of ['chase', 'hold']) assert.equal(auraAttack(state), false);
});

test('fight smoke stays below the knees, outside the body, and lightly translucent', () => {
  const aura = make(.5);
  const height = 1.6, bodyHalfWidth = .76;
  aura.step(0, true, false, height, bodyHalfWidth);
  for (const puff of aura.smoke){
    assert.ok(puff.radius * height >= bodyHalfWidth + .15);
    assert.ok(puff.opacity <= .16);
    assert.ok((puff.y + puff.size / Math.SQRT2) * height <= .275);
  }
});

test('rear placement clears the whole quad while preserving lateral drift', () => {
  const puff = { x: -.55, z: .23, size: .1 };
  assert.equal(smokeRearShift(puff, 1, 0, .45), 0);
  assert.equal(smokeRearShift(puff, -1, 0, .45), 1.1);
  const larger = { ...puff, size: .19 };
  const shift = smokeRearShift(larger, 1, 0, .45);
  assert.ok(shift > 0);
  assert.ok(larger.x - shift + larger.size / Math.SQRT2 <= -.45 + Number.EPSILON);
});

test('the wide Bone Bud model retains visible rear smoke after three fight seconds', () => {
  let seed = 29;
  const aura = new BossAuraParticles(tuning, () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  });
  const height = 7.744, bodyHalfWidth = 3.69;
  const clearance = (bodyHalfWidth + tuning.auraBodyGap) / height;
  for (let i = 0; i < 180; i++) aura.step(1 / 60, true, true, height, bodyHalfWidth);
  const visible = aura.smoke.filter(puff => puff.opacity > 0);
  assert.ok(visible.length > 0);
  for (let side = 0; side < 36; side++){
    const angle = side * Math.PI / 18, x = Math.cos(angle), z = Math.sin(angle);
    for (const puff of visible){
      const shift = smokeRearShift(puff, x, z, clearance);
      const depth = (puff.x - x * shift) * x + (puff.z - z * shift) * z;
      assert.ok(depth + puff.size / Math.SQRT2 <= -clearance + Number.EPSILON,
        'smoke crosses the rear boundary at camera bearing ' + angle);
    }
  }
});
