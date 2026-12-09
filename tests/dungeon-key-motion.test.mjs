import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keyIdle, keyFlight } from '../engine/rooms/dungeon/key-motion.js';

test('the key bobs one cycle in 1.6 seconds while continuing to spin', () => {
  const idle = t => keyIdle(t, .6, .08, 1.6, .7);
  assert.ok(Math.abs(idle(.4).y - .68) < 1e-9);
  assert.ok(Math.abs(idle(1.2).y - .52) < 1e-9);
  assert.equal(idle(1.6).y, idle(0).y);
  assert.ok(idle(1.6).yaw > idle(.8).yaw);
});

test('pickup arcs above the straight path and shrinks into the moving player', () => {
  const from = { x: 0, y: .6, z: 0 }, to = { x: 2, y: 1, z: 4 };
  const flight = (t, target = to) => keyFlight(t, .4, .45, from, target);
  assert.deepEqual(flight(0), { ...from, scale: 1, done: false });
  assert.ok(flight(.2).y > .8 && flight(.2).scale < 1);
  const moved = { ...to, x: 3 };
  assert.deepEqual(flight(.4, moved), { ...moved, scale: 0, done: true });
});
