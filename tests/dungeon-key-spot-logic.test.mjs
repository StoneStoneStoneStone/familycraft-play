import assert from 'node:assert/strict';
import test from 'node:test';
import { KeySpotState, revealPose } from '../engine/rooms/dungeon/key-spot-logic.js';

const phases = { pressSec: .3, splitSec: .5, riseSec: .8, glideSec: 1.4 };

test('the pressure plate latches once and the key unlocks only on arrival', () => {
  const spot = new KeySpotState(phases);
  assert.equal(spot.ready, false);
  assert.equal(spot.press(), true);
  spot.advance(1);
  assert.equal(spot.press(), false);
  assert.equal(spot.elapsed, 1);
  spot.advance(1.99);
  assert.equal(spot.ready, false);
  spot.advance(.01);
  assert.equal(spot.ready, true);
});

test('late snapshots restore arrival and old snapshots cannot rewind the latch', () => {
  const guest = new KeySpotState(phases);
  guest.receive(guest.duration);
  guest.receive(0);
  guest.receive(null);
  assert.equal(guest.ready, true);
  assert.deepEqual(revealPose(guest), { press: 1, split: 1, rise: 1, glide: 1 });
});

test('the key rises over the pedestal before gliding to the ring', () => {
  const spot = new KeySpotState(phases);
  spot.press();
  spot.advance(.8);
  assert.deepEqual(revealPose(spot), { press: 1, split: 1, rise: 0, glide: 0 });
  spot.advance(.4);
  const midway = revealPose(spot);
  assert.ok(midway.rise > 0 && midway.rise < 1);
  assert.equal(midway.glide, 0);
});
