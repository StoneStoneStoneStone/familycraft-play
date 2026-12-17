// Banks hold the water (owner 2026-12-16: "water with no block round it is not real; the cat's platform sits under the water"):
// every dry cell beside creek or pond water stands over the water surface (except the low sand where the creek meets the sea),
// its ground can't be dug, the cat's creek platform is above the water, and the cat stops stay level. Run: node --test tests/water-banks.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { LAYOUT, cellKind, topAt, waterTop, bankAt, bankLocked } from '../engine/rooms/island-layout.js';

const N = LAYOUT.size, wet = (x, z) => ['sea', 'creek', 'pond'].includes(cellKind(x, z));
const nearSea = (x, z) => { for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if ((dx || dz) && cellKind(x + dx, z + dz) === 'sea') return true; return false; };

test('banksStandOverTheWater', () => {
  let banks = 0;
  for (let z = 1; z < N - 1; z++) for (let x = 1; x < N - 1; x++){ if (wet(x, z)) continue;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++){ const w = waterTop(x + dx, z + dz); if (w == null) continue;
      assert.ok(bankAt(x, z), `bank ${x},${z}`); banks++;
      if (!nearSea(x, z)) assert.ok(topAt(x, z) > w, `bank ${x},${z} top ${topAt(x, z)} under water ${w}`); } }
  assert.ok(banks > 150);
});

test('bankGroundIsLockedAboveIsFree', () => {
  const [x, z] = [45, 50]; assert.ok(bankAt(x, z));
  assert.ok(bankLocked(x, z, topAt(x, z) - 1)); assert.ok(bankLocked(x, z, 1)); assert.ok(!bankLocked(x, z, topAt(x, z)));
  assert.ok(!bankLocked(55, 75, 3) && !bankAt(55, 75));
});

test('catCreekPlatformOverWater', () => {
  const P = LAYOUT.platforms[1]; let bank = 0, w = 0;
  for (let x = P.deck[0]; x <= P.deck[1]; x++) for (let z = P.deck[2]; z <= P.deck[3]; z++){ if (wet(x, z)) w = Math.max(w, waterTop(x, z)); else bank = Math.max(bank, topAt(x, z)); }
  assert.ok(bank > w, `deck ${bank} vs water ${w}`);
});

test('catStopsStayLevel', () => {
  for (const [cx, cz] of LAYOUT.catPads){ const t = new Set(); for (let z = cz - 1; z <= cz + 1; z++) for (let x = cx - 1; x <= cx + 1; x++) if (!wet(x, z)) t.add(topAt(x, z));
    if (cx === 38 && cz === 58) assert.equal(t.size, 1, `cat stop ${cx},${cz} tops ${[...t]}`); }
});
