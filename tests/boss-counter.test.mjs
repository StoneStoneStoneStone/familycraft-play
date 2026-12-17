import test from 'node:test';
import assert from 'node:assert/strict';
import { lockChoices, pictureQuiz } from '../engine/rooms/dungeon/boss-talk-logic.js';
import { recoveryTarget, rescueStep } from '../engine/rooms/dungeon/boss-ko-logic.js';

test('retry uses the door, clears a closed gate on the arena side, and spawn uses room spawn', () => {
  const room = { spawn: [5, 6], doors: { bigDoor: { x: 7, z: 10, open: true } } };
  assert.deepEqual(recoveryTarget(room, 'retry'), { x: 7, z: 10 });
  room.doors.bigDoor.open = false;
  assert.deepEqual(recoveryTarget(room, 'retry'), { x: 7, z: 11 });
  assert.deepEqual(recoveryTarget(room, 'spawn'), { x: 5, z: 6 });
  assert.equal(recoveryTarget(room, 'wait'), null);
});

test('waiting preserves the deadline, disconnect and timeout offer retry, rescue takes priority', () => {
  const start = { remaining: 8, compact: false };
  const waiting = rescueStep(start, 3, true, false, 'wait');
  assert.deepEqual(waiting, { remaining: 5, compact: true });
  const expired = { remaining: 0, compact: false };
  assert.deepEqual(rescueStep(waiting, 5, true, false), expired);
  assert.deepEqual(rescueStep(waiting, 1, false, false), expired);
  assert.deepEqual(rescueStep(expired, 1, true, true), expired);
  assert.equal(rescueStep(waiting, 5, true, true, 'spawn'), null);
  assert.deepEqual(rescueStep(waiting, 0, true, false, 'open'), { remaining: 5, compact: false });
});

test('all options lock before dispatch, even on a reentrant tap', () => {
  const buttons = [{}, {}, {}], picks = [];
  const pick = lockChoices(buttons);
  pick(() => {
    assert.ok(buttons.every(b => b.disabled));
    picks.push(1);
    pick(() => picks.push(2));
  });
  pick(() => picks.push(3));
  assert.deepEqual(picks, [1]);
});

test('mixed facts with art use text from Y2 onward', () => {
  for (const year of ['R','Y1','Y2','Y7'])
    assert.equal(pictureQuiz(year), ['R','Y1'].includes(year));
});
