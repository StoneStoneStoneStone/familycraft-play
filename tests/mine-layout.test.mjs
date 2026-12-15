// The mine's day layout (engine/rooms/mine-layout.js): pure, no browser. Run: node tests/mine-layout.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { mineLayout, bangkokDate, reachable, MINE } from '../engine/rooms/mine-layout.js';

const dates = n => Array.from({ length: n }, (_, i) => bangkokDate(Date.UTC(2026, 0, 1) + i * 864e5));
const opts = { coal: [10, 14], bats: [1, 2] };
const snapshot = L => { let s = ''; for (let y = 0; y < L.height; y++) for (let z = 0; z < L.size; z++) for (let x = 0; x < L.size; x++) s += L.cellAt(x, y, z)[0]; return s; };

test('bangkokRollsAt17UTC', () => {
  assert.equal(bangkokDate(Date.UTC(2026, 11, 14, 17, 0)), '2026-12-15');
  assert.equal(bangkokDate(Date.UTC(2026, 11, 14, 16, 59)), '2026-12-14');
});
test('sameDateSameCells', () => assert.equal(snapshot(mineLayout('2026-12-15', [1, 2], opts)), snapshot(mineLayout('2026-12-15', [1, 2], opts))));
test('differentDateDifferentCells', () => assert.notEqual(snapshot(mineLayout('2026-12-15', [1, 2], opts)), snapshot(mineLayout('2026-12-16', [1, 2], opts))));
test('everyFloorReachable', () => { for (const d of dates(200)){ const L = mineLayout(d, [1, 2], opts); for (const f of L.floors) assert.ok(reachable(L, f.n), `${d} F${f.n}`); } });
test('fallbackWhenBroken', () => { const L = mineLayout('2026-12-15', [1, 2], { ...opts, breakSeed: true });
  assert.equal(L.fallback, true); for (const f of L.floors) assert.ok(reachable(L, f.n)); });
test('coalCountsMatchTuning', () => { for (const d of dates(30)){ const L = mineLayout(d, [1, 2], opts);
  L.floors.forEach((f, i) => { let n = 0; const [x0, x1, z0, z1] = f.rect;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) for (let y = 0; y < L.height; y++) if (L.cellAt(x, y, z) === 'coal_ore') n++;
    assert.equal(n, opts.coal[i], `${d} F${f.n}`); }); } });
test('shellIsBedrock', () => { const L = mineLayout('2026-12-15', [1, 2], opts), e = L.size - 1;
  for (let y = 0; y < L.height - 1; y++) for (let i = 0; i < L.size; i++) for (const [x, z] of [[0, i], [e, i], [i, 0], [i, e]]){
    const c = L.cellAt(x, y, z); assert.ok(c === 'bedrock' || c === 'air', `${x},${y},${z} ${c}`); }
  for (let z = 0; z < L.size; z++) for (let x = 0; x < L.size; x++) assert.equal(L.cellAt(x, 0, z), 'bedrock'); });
test('nothingOverlapsVertically', () => { const L = mineLayout('2026-12-15', [1, 2], opts);
  for (let z = 0; z < L.size; z++) for (let x = 0; x < L.size; x++){ let open = 0, air = false;
    for (let y = 1; y < L.height; y++){ const c = L.cellAt(x, y, z); if (c === 'air') air = true; else if (air){ open++; air = false; } }
    assert.equal(open, 0, `${x},${z} has air below a solid block`); } });
test('floorsAreTerraces', () => { const L = mineLayout('2026-12-15', [1, 2], opts); const [f1, f2] = L.floors;
  assert.deepEqual(f1.rect, MINE.floors[1].rect); assert.equal(f1.y, 14); assert.equal(f2.y, 10);
  assert.ok(f1.lanterns.length >= 2 && f2.lanterns.length >= 2); assert.equal(f1.bats.length, 1); assert.equal(f2.bats.length, 2);
  const [ex, ez] = f1.entry; assert.equal(L.cellAt(ex, f1.y, ez), 'air'); assert.notEqual(L.cellAt(ex, f1.y - 1, ez), 'air'); });
