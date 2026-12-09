import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerHooks } from 'node:module';
import { BossAuraParticles, auraAttack } from '../engine/rooms/dungeon/boss-aura-logic.js';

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

test('smoke and ember edges stay below the waist at every age', () => {
  for (const random of [0, .5, 1]){
    const aura = make(random);
    for (let i = 0; i < 240; i++){
      aura.step(.02, true, false);
      for (const pool of [aura.smoke, aura.embers]) for (const p of pool){
        assert.ok(p.y + p.size / Math.SQRT2 <= .4 + Number.EPSILON);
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
