// The corn field fence holds (owner 2026-12-18: "รั้วที่ฟาม ข้าวโพด ตัวละครเดินทะลุได้"): nobody walks through the rails, only through the two gates.
// The fence is a drawn mesh on the half-cell lines round LAYOUT.field.rect, so it is held by a check, like the pier's rope rails.
// Run: node --test tests/field-fence.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { holdFence } from '../engine/rooms/fence-hold.js';

const rect = [67, 84, 42, 49], gates = [[75, 76, 42, 42], [75, 76, 49, 49]];   // the island's corn field (cell coords)
const step = (ox, oz, x, z) => holdFence(ox, oz, x, z, rect, gates);

test('walking into the west, east, north or south rail stops at the rail, on your own side', () => {
  let p = step(65.9, 45, 66.6, 45); assert.ok(p[0] < 66.5, 'west from outside ' + p);
  p = step(67.1, 45, 66.4, 45); assert.ok(p[0] > 66.5, 'west from inside ' + p);
  p = step(85.1, 46, 84.4, 46); assert.ok(p[0] > 84.5, 'east from outside ' + p);
  p = step(70, 40.9, 70, 41.7); assert.ok(p[1] < 41.5, 'north from outside ' + p);
  p = step(80, 49.1, 80, 49.8); assert.ok(p[1] < 49.5, 'south from inside ' + p);
});

test('a fast step that jumps right over the rail line is still held', () => {
  const p = step(66.2, 45, 66.9, 45); assert.ok(p[0] < 66.5, String(p));
});

test('the gates stay open, and walking along the outside or far away is untouched', () => {
  assert.deepEqual(step(75.5, 41, 75.5, 42.2), [75.5, 42.2], 'north gate');
  assert.deepEqual(step(76, 50, 76, 48.8), [76, 48.8], 'south gate');
  assert.deepEqual(step(60, 45, 60.2, 45), [60.2, 45], 'far away');
  assert.deepEqual(step(65.5, 44, 65.5, 44.3), [65.5, 44.3], 'along the outside, clear of the rail');
});

test('the corners hold too', () => {
  const p = step(66, 41, 66.7, 41.7); assert.ok(p[0] < 66.5 || p[1] < 41.5, String(p));
});
