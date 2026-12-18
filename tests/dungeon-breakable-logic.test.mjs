import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BREAKABLES, rollLoot } from '../engine/rooms/dungeon/breakable-logic.js';
import { ROOMS, DOORS, doorFootprint } from '../engine/rooms/dungeon/layout.js';

import { registerHooks } from 'node:module';

const hooks = registerHooks({
  resolve(specifier, context, nextResolve){
    if (specifier === '../world/voxel.js')
      return { url: 'data:text/javascript,export const BLOCKS = []; export const BLOCK = {};', shortCircuit: true };
    if (specifier === '../entity/things.js')
      return { url: 'data:text/javascript,export const KINDS = {};', shortCircuit: true };
    return nextResolve(specifier, context);
  }
});
const { TUNING } = await import('../engine/data/tuning.js').finally(() => hooks.deregister());

test('small props sit in unique wall cells away from the door lanes', () => {
  const rooms = ROOMS.filter(room => room.id !== 'boss');
  assert.deepEqual(Object.keys(BREAKABLES), rooms.map(room => room.id));
  for (const { id, box: [x0, z0, x1, z1] } of rooms){
    const props = BREAKABLES[id];
    assert.ok(props.length >= 3 && props.length <= 5, id);
    assert.equal(new Set(props.map(([, x, z]) => `${x},${z}`)).size, props.length);
    for (const [piece, x, z] of props){
      assert.match(piece, /^(box_small|box_small_decorated|barrel_small|keg)$/);
      assert.ok(x >= x0 && x <= x1 && z >= z0 && z <= z1);
      assert.ok(x === x0 || x === x1 || z === z0 || z === z1);
      for (const door of DOORS)
        assert.ok(doorFootprint(door).every(([dx, dz]) => Math.abs(dx - x) + Math.abs(dz - z) > 1));
    }
  }
});

test('seeded rolls cover the loot bands and both coin endpoints', () => {
  const tuning = { emptyChance: .2, emptyCap: .2, ropeChance: .03, coinChance: .6, appleChance: .12, coinMin: 1, coinMax: 3, gelShare: .5 };
  const roll = (...draws) => rollLoot(tuning, () => draws.shift());
  assert.equal(roll(.199), null);
  assert.deepEqual(roll(.2, 0), ['coin', 1]);
  assert.deepEqual(roll(.799, .999), ['coin', 3]);
  assert.deepEqual(roll(.80), ['apple', 1]);
  assert.deepEqual(roll(.93), ['rope', 1]);
  assert.deepEqual(roll(.96, .1), ['gel', 1]);
  assert.deepEqual(roll(.99, .9), ['seeds', 1]);
});

test('crate defaults favour coins, drop singles and cap empty rolls even for old saves', async () => {
  const tuning = TUNING.dungeonLoot;
  for (const emptyChance of [tuning.emptyChance, .45]){
    const counts = {};
    for (let i = 0; i < 10000; i++){
      let first = true;
      const [id, n] = rollLoot({ ...tuning, emptyChance }, () => {
        if (!first) return (i % 100) / 100;
        first = false;
        return (i + .5) / 10000;
      }) || ['empty', 0];
      counts[id] = (counts[id] || 0) + 1;
      if (id === 'coin') assert.ok(n >= 1 && n <= 3);
      else if (id !== 'empty') assert.equal(n, 1);
    }
    assert.ok(counts.empty <= 2000);
    assert.ok(counts.rope > 0 && counts.rope <= 500);
    for (const id of ['apple','seeds','gel']) assert.ok(counts.coin > counts[id] && counts[id] > counts.rope);
  }
});
