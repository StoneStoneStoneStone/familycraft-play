import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BREAKABLES, rollLoot } from '../engine/rooms/dungeon/breakable-logic.js';
import { ROOMS, DOORS, doorFootprint } from '../engine/rooms/dungeon/layout.js';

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
  const tuning = { emptyChance: .45, coinChance: .35, appleChance: .12, coinMin: 1, coinMax: 3, gelShare: .5 };
  const roll = (...draws) => rollLoot(tuning, () => draws.shift());
  assert.equal(roll(.449), null);
  assert.deepEqual(roll(.45, 0), ['coin', 1]);
  assert.deepEqual(roll(.799, .999), ['coin', 3]);
  assert.deepEqual(roll(.80), ['apple', 1]);
  assert.deepEqual(roll(.93, .1), ['gel', 1]);
  assert.deepEqual(roll(.99, .9), ['seeds', 1]);
});
