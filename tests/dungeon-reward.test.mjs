import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerHooks } from 'node:module';

// Tuning reads world and entity tables at runtime. Reward logic needs only the defaults.
const hooks = registerHooks({
  resolve(specifier, context, nextResolve){
    if (specifier === '../world/voxel.js')
      return { url: 'data:text/javascript,export const BLOCKS = []; export const BLOCK = {};', shortCircuit: true };
    if (specifier === '../entity/things.js')
      return { url: 'data:text/javascript,export const KINDS = {};', shortCircuit: true };
    return nextResolve(specifier, context);
  }
});
const { bossLoot, recordBossWin, secretLoot } = await import('../engine/rooms/dungeon/rewards.js')
  .finally(() => hooks.deregister());

test('first and repeat Bone Bud rewards', () => {
  assert.deepEqual(bossLoot(true), [
    { id: 'bone_bud_bone', n: 3 }, { id: 'apple', n: 3 }, { id: 'coins', n: 20 }, { id: 'card_bonebud', n: 1 }, { id: 'ore_lucky_kernel', n: 1 }
  ]);   /* + the lucky kernel ore for the first win (Uncle Buffy's forge, 2026-12-10) */
  for (const [roll, n] of [[0, 1], [.999, 2]]) {
    assert.deepEqual(bossLoot(false, () => roll), [{ id: 'bone_bud_bone', n }, { id: 'coins', n: 15 }]);
  }
});

test('first win and best time are preserved in the home save', () => {
  const save = { world: 'keep' };
  assert.equal(recordBossWin(save, 71.2), true);
  assert.equal(recordBossWin(save, 73), false);
  assert.deepEqual(save, { world: 'keep', bonebud_won: true, bonebud_best: 71.2 });
  recordBossWin(save, 58);
  assert.equal(save.bonebud_best, 58);
});

test('secret chest gives a plain Lv0 sword once (loot is always Lv0, owner Q9) and coins on subsequent visits', () => {
  assert.deepEqual(secretLoot(false), [{ id: 'sword', n: 1 }]);
  assert.deepEqual(secretLoot(true), [{ id: 'coins', n: 5 }]);
});
