import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LOOK, dungeonPalette } from '../engine/rooms/dungeon/palette.js';

test('the dungeon defaults to warm grey and supports a cool preview', () => {
  assert.equal(LOOK, 'warm');
  const warm = dungeonPalette();
  const cool = dungeonPalette('?debug&look=cool');
  assert.deepEqual([warm.wall, warm.floor, warm.ground, warm.fog, warm.background, warm.sky, warm.dust],
    ['#5E5A55', '#6E6862', '#4A4642', '#26231F', '#1E1B18', '#E9E4DC', '#BDB3A6']);
  assert.deepEqual([cool.wall, cool.floor, cool.fog, cool.sky], ['#5A5D62', '#6A6D72', '#222428', '#DDE1E6']);
  assert.equal(dungeonPalette('?look=cool'), warm);
  assert.equal(dungeonPalette('?debug&look=ice'), warm);
  assert.equal(dungeonPalette('?debug&look=warm'), warm);
});

test('the two looks give textured structure distinct grey tints', () => {
  assert.equal(dungeonPalette().structure, '#B9B2AA');
  assert.equal(dungeonPalette('?debug&look=cool').structure, '#A9AEB4');
});
