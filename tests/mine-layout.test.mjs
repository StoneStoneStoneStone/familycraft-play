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

// dig zone A (owner 2026-12-16): one fixed map, hard rock, coal pockets, rubble in front of side rooms, a lift landing on each floor
const FX = () => mineLayout(MINE.fixedKey, [1, 2], opts);
const ALLOWED = new Set(['air', 'bedrock', 'mine_rock', 'mine_floor', 'coal_ore', 'rubble']);
const blocked = L => ({ ...L, surface: (x, z) => L.floors.some(f => f.rubble.some(([rx, rz]) => rx === x && rz === z)) ? -1 : L.surface(x, z) });
function canReach(L, n, from, to){ const F = L.floors.find(f => f.n === n); return reachable({ ...L, floors: [{ ...F, entry: from, exit: to }] }, n); }
test('fixedKeyIsStable', () => assert.equal(snapshot(FX()), snapshot(FX())));
test('onlyHardRockPocketsAndRubble', () => { const L = FX();
  for (let y = 0; y < L.height; y++) for (let z = 0; z < L.size; z++) for (let x = 0; x < L.size; x++) assert.ok(ALLOWED.has(L.cellAt(x, y, z)), `${x},${y},${z} ${L.cellAt(x, y, z)}`); });
test('floorUnderEveryOpenColumn', () => { const L = FX();
  for (const f of L.floors) for (let z = f.rect[2]; z <= f.rect[3]; z++) for (let x = f.rect[0]; x <= f.rect[1]; x++) if (L.surface(x, z) === f.y) assert.equal(L.cellAt(x, f.y - 1, z), 'mine_floor', `${x},${z}`); });
test('mainRouteHasNoRubble', () => { for (const key of [MINE.fixedKey, ...dates(40)]){ const L = mineLayout(key, [1, 2], opts), B = blocked(L);
  for (const f of L.floors) assert.ok(reachable(B, f.n), `${key} F${f.n}`); } });
test('fixedMapHasRubble', () => { const L = FX(); assert.ok(L.floors.reduce((s, f) => s + f.rubble.length, 0) >= 2);
  for (const f of L.floors) for (const [x, z] of f.rubble) for (let dy = 0; dy < MINE.wall; dy++) assert.equal(L.cellAt(x, f.y + dy, z), 'rubble'); });
test('rubbleGuardsSomething', () => { for (const key of [MINE.fixedKey, ...dates(40)]){ const L = mineLayout(key, [1, 2], opts), B = blocked(L);
  for (const f of L.floors) for (const r of f.sideRooms){ const c = [Math.floor((r[0] + r[1]) / 2), Math.floor((r[2] + r[3]) / 2)];
    assert.ok(canReach(L, f.n, f.entry, c), `${key} open`); assert.ok(!canReach(B, f.n, f.entry, c), `${key} F${f.n} side room ${c} not behind rubble`); } } });
test('liftLandingsReachable', () => { for (const key of [MINE.fixedKey, ...dates(40)]){ const L = mineLayout(key, [1, 2], opts), B = blocked(L), { f1, f2 } = L.lift;
  assert.ok(canReach(B, 1, L.floors[0].entry, f1.cage), `${key} F1 cage`); assert.ok(canReach(B, 1, L.floors[0].entry, f1.panel), `${key} panel`);
  assert.ok(canReach(B, 2, L.floors[1].entry, f2.cage), `${key} F2 cage`); assert.equal(f1.y, 14); assert.equal(f2.y, 10); } });
import { mineFrames } from '../engine/rooms/mine-layout.js';
test('framesSpacedAndFew', () => { for (const key of [MINE.fixedKey, ...dates(30)]){ const L = mineLayout(key, [1, 2], opts), F = mineFrames(L);
  for (const f of L.floors) assert.ok(F.filter(c => c.n === f.n && c.kind).length <= 4, `${key} F${f.n} cap`);
  F.forEach((a, i) => F.forEach((b, j) => { if (i < j && a.kind && b.kind) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 7, `${key} frames ${i},${j} too close`); })); } });
test('everyRubbleFramed', () => { const L = FX(), F = mineFrames(L);
  for (const f of L.floors){ const plugs = f.rubble.length / 2; assert.ok(F.filter(c => c.n === f.n && c.kind === 0).length >= Math.min(1, plugs), `F${f.n}`); } });
test('framePostsAgainstRock', () => { for (const key of [MINE.fixedKey, ...dates(30)]){ const L = mineLayout(key, [1, 2], opts);
  for (const c of mineFrames(L)){ const lo = (c.along === 'x' ? c.x : c.z) - (c.w - 1) / 2 - 1, hi = (c.along === 'x' ? c.x : c.z) + (c.w - 1) / 2 + 1, e = c.along === 'x' ? c.z : c.x;
    const rock = k => [Math.floor(e), Math.ceil(e)].some(r => L.surface(...(c.along === 'x' ? [Math.round(k), r] : [r, Math.round(k)])) < 0);
    assert.ok(rock(lo) && rock(hi), `${key} F${c.n} frame at ${c.x},${c.z} has a post in the open`); } } });
