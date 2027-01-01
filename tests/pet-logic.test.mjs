// Pet dog rules (pure). Run: node tests/pet-logic.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict';
import { slotCount, followSpot, nextMode, pickIdle, moveSlot, overflow, pat, normalize, IDLES, trail, questStage } from '../engine/entity/pet-logic.js';
const T = { followDist: 2, teleportDist: 12, stuckSec: 3, slots6: 6, slots9: 9, slots12: 12, heartsLv2: 5, heartsLv3: 15, runAt: 5, idleAfter: 2.5 };
const stack = id => ({ log: 64, axe: 1, fish: 16 }[id] || 1);

test('slotsGrowWithHearts', () => {
  assert.equal(slotCount(0, T), 6); assert.equal(slotCount(4, T), 6);
  assert.equal(slotCount(5, T), 9); assert.equal(slotCount(14, T), 9);
  assert.equal(slotCount(15, T), 12); assert.equal(slotCount(999, T), 12);
});
test('followSpotIsBehindAndRight', () => {
  const a = followSpot({ x: 10, z: 10, face: 0 }, 2);       // facing +z: behind = -z
  assert.ok(a.z < 9 && a.x !== 10, JSON.stringify(a));
  assert.ok(Math.abs(Math.hypot(a.x - 10, a.z - 10) - 2) < 1e-6);
  const b = followSpot({ x: 10, z: 10, face: Math.PI / 2 }, 2);   // facing +x: behind = -x
  assert.ok(b.x < 9, JSON.stringify(b));
});
test('modes', () => {
  assert.equal(nextMode({ dist: 13, still: 0, stuck: 0 }, T), 'teleport');
  assert.equal(nextMode({ dist: 4, still: 0, stuck: 3 }, T), 'teleport');
  assert.equal(nextMode({ dist: 6, still: 0, stuck: 0 }, T), 'run');
  assert.equal(nextMode({ dist: 3, still: 0, stuck: 0 }, T), 'follow');
  assert.equal(nextMode({ dist: .3, still: 1, stuck: 0 }, T), 'wait');
  assert.equal(nextMode({ dist: .3, still: 2.5, stuck: 0 }, T), 'sit');
});
test('idleNeverRepeats', () => {
  for (const last of IDLES) for (let r = 0; r < 1; r += .05) assert.notEqual(pickIdle(r, last), last);
  assert.ok(IDLES.includes(pickIdle(.999, null)));
});
test('moveSwapsDifferentItems', () => {
  const a = [{ id: 'log', n: 3 }, null], b = [{ id: 'axe', n: 1, d: 7 }];
  moveSlot(a, 0, b, 0, stack);
  assert.deepEqual(a[0], { id: 'axe', n: 1, d: 7 }); assert.deepEqual(b[0], { id: 'log', n: 3 });
});
test('moveToEmptyAndMerge', () => {
  const a = [{ id: 'log', n: 60 }], b = [null, { id: 'log', n: 10 }];
  moveSlot(a, 0, b, 0, stack); assert.equal(a[0], null); assert.deepEqual(b[0], { id: 'log', n: 60 });
  moveSlot(b, 0, b, 1, stack);                 // 60 onto 10: fills to 64, 6 stay
  assert.deepEqual(b[1], { id: 'log', n: 64 }); assert.deepEqual(b[0], { id: 'log', n: 6 });
});
test('moveNothingLostWhenBothFull', () => {
  const a = [{ id: 'fish', n: 16 }], b = [{ id: 'fish', n: 16 }];
  moveSlot(a, 0, b, 0, stack);
  assert.equal(a[0].n + b[0].n, 32);
});
test('moveSameSlotIsNoop', () => { const a = [{ id: 'log', n: 2 }]; moveSlot(a, 0, a, 0, stack); assert.deepEqual(a[0], { id: 'log', n: 2 }); });
test('overflowRespectsOpenSlots', () => {
  const dog = Array(12).fill(null); dog[0] = { id: 'log', n: 63 };
  assert.equal(overflow(dog, 2, 'log', 70, stack), 65);      // 1 tops up slot 0, 64 into slot 1, slot 2+ locked
  assert.deepEqual(dog.slice(0, 3), [{ id: 'log', n: 64 }, { id: 'log', n: 64 }, null]);
  assert.equal(overflow(dog, 2, 'log', 5, stack), 0);
});
test('patOncePerDay', () => {
  const p = normalize(undefined);
  assert.equal(pat(p, 100), true); assert.equal(pat(p, 100), false); assert.equal(p.hearts, 1);
  assert.equal(pat(p, 101), true); assert.equal(p.hearts, 2);
});
test('normalizeOldSave', () => {
  const p = normalize(undefined); assert.equal(p.slots.length, 12); assert.equal(p.hearts, 0);
  const q = normalize({ slots: [{ id: 'log', n: 2 }], hearts: 7, patDay: 3 });
  assert.equal(q.slots.length, 12); assert.deepEqual(q.slots[0], { id: 'log', n: 2 }); assert.equal(q.hearts, 7);
  assert.equal(normalize({ slots: 'bad', hearts: -4 }).hearts, 0);
});

test('ownedFromSave', () => {
  assert.equal(normalize(undefined).owned, false);                       // a new player meets the lost puppy
  assert.equal(normalize({ slots: [], hearts: 0 }).owned, true);         // a save made while the dog was given at once keeps it
  assert.equal(normalize({ owned: false, slots: [] }).owned, false);
  assert.equal(normalize({ owned: true }).owned, true);
});
test('trailCells', () => {
  const t = trail([54, 89], [60, 72], 2);
  assert.ok(t.length >= 7 && t.length <= 10);
  assert.deepEqual(t[0].slice(0, 2), [55, 87]);                          // starts one step in, not on the start cell
  const last = t[t.length - 1]; assert.ok(Math.hypot(last[0] - 60, last[1] - 72) >= 1.5);   // stops short of the puppy
  for (const c of t) assert.ok(Number.isInteger(c[0]) && Number.isInteger(c[1]) && Number.isFinite(c[2]));
  assert.deepEqual(trail([5, 5], [5, 5], 2), []);
});
test('questStages', () => {
  assert.equal(questStage({ owned: true }, true, 3), 'done');
  assert.equal(questStage({ owned: false }, false, 3), 'find');
  assert.equal(questStage({ owned: false }, true, 0), 'hungry');
  assert.equal(questStage({ owned: false }, true, 1), 'feed');
});
