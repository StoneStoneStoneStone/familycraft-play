// Placeable lights (torch, lantern, campfire, candle; owner 2026-12-15): how each one mounts and which ones get the few real lights. Run: node tests/light-rules.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { mountOf, nearest, LIGHT_KINDS } from '../engine/world/light-rules.js';

test('fourKinds', () => assert.deepEqual(Object.keys(LIGHT_KINDS).sort(), ['campfire', 'candle', 'lantern', 'torch']));
test('topFaceStandsOnFloor', () => assert.deepEqual(mountOf('torch', [0, 1, 0]), { on: 'floor', yaw: 0 }));
test('sideFaceTorchGoesOnWall', () => { const m = mountOf('torch', [1, 0, 0]); assert.equal(m.on, 'wall'); assert.ok(Math.abs(m.yaw - Math.PI / 2) < 1e-9); });
test('wallFacingMinusZ', () => { const m = mountOf('torch', [0, 0, -1]); assert.equal(m.on, 'wall'); assert.ok(Math.abs(Math.abs(m.yaw) - Math.PI) < 1e-9); });
test('campfireNeverOnWall', () => assert.equal(mountOf('campfire', [1, 0, 0]).on, 'floor'));
test('lanternHangsUnderCeiling', () => assert.equal(mountOf('lantern', [0, -1, 0]).on, 'ceiling'));
test('candleUnderCeilingFallsToFloor', () => assert.equal(mountOf('candle', [0, -1, 0]).on, 'floor'));
test('badFaceIsFloor', () => assert.deepEqual(mountOf('torch', undefined), { on: 'floor', yaw: 0 }));
test('nearestPicksClosestK', () => {
  const L = [{ x: 9, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 3 }, { x: 0, y: 5, z: 0 }];
  assert.deepEqual(nearest(L, { x: 0, y: 0, z: 0 }, 2), [L[1], L[2]]);
  assert.equal(nearest(L, { x: 0, y: 0, z: 0 }, 9).length, 4);
  assert.deepEqual(nearest([], { x: 0, y: 0, z: 0 }, 3), []);
});
