// Island v5 -> v6 save migration (node --test tests/island-v6-migrate.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { V5, LAYOUT, columnAt } from '../engine/rooms/island-layout.js';
import { migrateSave, overlayV5, shiftWorld } from '../engine/rooms/island-migrate.js';

const N5 = 96, H5 = 22, N6 = LAYOUT.size, H6 = LAYOUT.height;
const rle = cells => { const out = []; let i = 0; while (i < cells.length){ let j = i; while (j < cells.length && cells[j] === cells[i]) j++; out.push(cells[i], j - i); i = j; } return out; };

test('saveIsShifted', () => {
  const s = { rv: 4, world: [0, 1], inv: { a: 1 }, player: { x: 0, z: 0, hp: 5 }, drops: [['apple', 2, 1, 5, 1]], farm: { crops: [[10, 5, 20, 'carrot', 2, 0]], wet: [['10,4,20', 3]] }, regrow: { '30,40': { t: 1 } }, fox: { stage: 2 } };
  const m = migrateSave(s, 5);
  assert.equal(m.rv, 5); assert.deepEqual(m.v5world, [0, 1]); assert.equal(m.world, undefined);
  assert.deepEqual(m.inv, s.inv); assert.deepEqual(m.fox, s.fox);
  assert.deepEqual([m.player.x, m.player.z, m.player.hp], [-4, 4, 5]);
  assert.deepEqual(m.drops[0], ['apple', 2, -3, 5, 5]);
  assert.deepEqual(m.farm.crops[0], [10, 5, 28, 'carrot', 2, 0]); assert.deepEqual(m.farm.wet[0], ['10,4,28', 3]);
  assert.deepEqual(Object.keys(m.regrow), ['30,48']);
  const v6 = { rv: 5 }; assert.equal(migrateSave(v6), v6, 'a v6 save is left alone');
  assert.deepEqual(shiftWorld(0, 0), [-4, 4]);
});

test('builtBlocksAreKept', () => {
  const old = new Uint8Array(N5 * N5 * H5), put = (x, y, z, b) => old[(y * N5 + z) * N5 + x] = b;
  put(55, 9, 60, 7); put(10, 3, 85, 4);   // something built on the meadow (v6 55,68) and in the far south-west
  const cells6 = new Uint8Array(N6 * N6 * H6).fill(2), changed = V5.changed();
  const n = overlayV5(cells6, N6, H6, rle(old), changed);
  assert.ok(n > 5500, 'copied columns ' + n);   // the fishing beach plaza and pond step rebuild a few hundred more columns fresh (merge 2026-12-11)
  const at = (x, y, z) => cells6[(y * N6 + z) * N6 + x];
  assert.equal(changed[68 * N6 + 55], 0); assert.equal(at(55, 9, 68), 7); assert.equal(at(55, 23, 68), 0);
  // the new rows, the volcano and the corn field stay fresh
  for (const [x, z] of [[30, 2], [32, 14], [70, 45], [100, 60]]) { assert.equal(changed[z * N6 + x], 1, `fresh ${x},${z}`); assert.equal(at(x, 5, z), 2); }
  assert.equal(columnAt(70, 44).surface === 'farmland' || columnAt(70, 44).top === 5, true);
});
