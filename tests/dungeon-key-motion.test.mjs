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

test('pickup arcs above the straight path and shrinks into the HUD target', () => {
  const from = { x: 0, y: .6, z: 0 }, to = { x: 2, y: 1, z: 4 };
  const flight = (t, target = to) => keyFlight(t, .4, .45, from, target);
  assert.deepEqual(flight(0), { ...from, scale: 1, done: false });
  assert.ok(flight(.2).y > .8 && flight(.2).scale < 1);
  const moved = { ...to, x: 3 };
  assert.deepEqual(flight(.4, moved), { ...moved, scale: 0, done: true });
});

test('lever swings through the midpoint and eases to rest at a quarter second', async () => {
  const { leverAngle } = await import('../engine/rooms/dungeon/lever.js');
  assert.equal(leverAngle(0, .25), .55);
  assert.ok(leverAngle(.125, .25) < 0 && leverAngle(.125, .25) > -.55);
  assert.equal(leverAngle(.25, .25), -.55);
  assert.equal(leverAngle(1, .25), -.55);
});

test('plate glow pulses only while the open room awaits a press', async () => {
  const { plateGlow } = await import('../engine/rooms/dungeon/key-spot-logic.js');
  assert.equal(plateGlow(false, null, 0, 2), 0);
  assert.ok(plateGlow(true, null, 0, 2) > 0);
  assert.ok(plateGlow(true, null, .5, 2) > plateGlow(true, null, 0, 2));
  assert.equal(plateGlow(true, 0, .5, 2), 0);
  assert.equal(plateGlow(true, 3, .5, 2), 0);
});

test('HUD flight aims at the slot centre in canvas coordinates, including offsets', async () => {
  const { slotNdc } = await import('../engine/rooms/dungeon/key-motion.js');
  const canvas = { left: 20, top: 10, width: 1000, height: 600 };
  assert.deepEqual(slotNdc({ left: 855, top: 140, width: 80, height: 40 }, canvas), { x: .75, y: .5 });
});
