import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOORS, ROOMS, BOSS_RADIUS, footprint } from '../engine/rooms/dungeon/layout.js';
import { LAYOUT } from '../engine/rooms/island-layout.js';

test('Map A keeps the branches and routes M1 through M2 before the lever', () => {
  const cells = footprint();
  assert.equal(BOSS_RADIUS, 10);
  assert.deepEqual(ROOMS.find(r => r.id === 'm2')?.box, [2, 25, 11, 32]);
  for (let x = 6; x <= 16; x++) for (let z = 17; z <= 19; z++) assert.ok(cells(x, z));
  for (let z = 18; z <= 25; z++) for (let x = 5; x <= 7; x++) assert.ok(cells(x, z));
  for (let x = 11; x <= 16; x++) for (let z = 27; z <= 29; z++) assert.ok(cells(x, z));
  assert.equal(cells(20, 24), false);
  assert.deepEqual(DOORS.find(d => d.id === 'm1').joins, ['m1', 'm2']);
  assert.deepEqual(DOORS.find(d => d.id === 'm2').joins, ['m2', 'lever']);
  assert.deepEqual(DOORS.find(d => d.id === 'chest').joins, ['m1', 'chest']);
  assert.deepEqual(DOORS.find(d => d.id === 'key').joins, ['lever', 'key']);
});

test('the island has no fixed spawners (v6 monster zones place the critters, island-zones.js)', () => {
  assert.deepEqual(LAYOUT.spawners, []);
});


test('a locked charge reaches at most three cells and stops at the first room edge', async () => {
  const { lineTo, pointOnRun } = await import('../engine/rooms/dungeon/wave-geometry.js');
  const box = [0, 0, 9, 7];
  assert.deepEqual(lineTo({ x: 2, z: 1 }, { x: 2, z: 7 }, 3, box), [2, 1, 2, 4, 0]);
  const [x, z, endX, endZ] = lineTo({ x: 8, z: 2 }, { x: 10, z: 4 }, 3, box);
  assert.equal(endX, 9);
  assert.equal(endZ, 3);
  assert.ok(pointOnRun({ x: 8.5, z: 2.5 }, x, z, endX, endZ, .4));
  assert.ok(!pointOnRun({ x: 9.7, z: 3.7 }, x, z, endX, endZ, .4));
});
