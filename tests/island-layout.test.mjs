// Island v6 layout (v5 + monster zones, 104 x 104): pure data + terrain checks (node --test tests/island-layout.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { LAYOUT, cellKind, topAt, columnAt, isPath, isWater, PROTECTED, locked, treeCells, TREE_CANOPY_RADIUS, lavaAt, coalAt, fieldRow, zoneCells, waterTop } from '../engine/rooms/island-layout.js';

const inRect = (r, x, z) => x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3];
const SIZE = LAYOUT.size;
const inSpan = (x, z) => inRect(LAYOUT.bridge.span, x, z);
const cells = (fn) => { const out = []; for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) if (fn(x, z)) out.push([x, z]); return out; };
const nearKind = (x, z, r, kind) => { for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if ((dx || dz) && cellKind(x + dx, z + dz) === kind) return true; return false; };
// walk a route's centre line, one cell at a time, along its right-angle legs
const walk = (pts) => {
  const out = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
    const dx = Math.sign(x1 - x0), dz = Math.sign(z1 - z0);
    let x = x0, z = z0;
    for (;;) { if (!out.length || out[out.length - 1][0] !== x || out[out.length - 1][1] !== z) out.push([x, z]); if (x === x1 && z === z1) break; x += dx; z += dz; }
  }
  return out;
};
// every cell of a route: 2 wide across each leg, the leg's own length along it, plus a 2 x 2 at each turn and at the end
const legCells = (pts) => {
  const out = [];
  for (let i = 0; i + 1 < pts.length; i++) for (const [x, z] of walk([pts[i], pts[i + 1]])) out.push([x, z], pts[i][0] === pts[i + 1][0] ? [x + 1, z] : [x, z + 1]);
  pts.slice(1).forEach(([x, z]) => out.push([x, z], [x + 1, z], [x, z + 1], [x + 1, z + 1]));
  return out;
};
const routeEntries = Object.entries(LAYOUT.routes);

test('mapIs26x26', () => {
  assert.ok(LAYOUT.map.length === 26 && LAYOUT.map.every(r => r.length === 26));
});

test('lookoutNearTop', () => {
  const t = topAt(30, 30);
  let max = 0; for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) max = Math.max(max, topAt(x, z));
  assert.ok(t >= 13, 'lookout top ' + t);
  assert.ok(t >= max - 2, 'lookout ' + t + ' vs max ' + max);
});

test('meadowIsFlat5', () => {
  const [x0, x1, z0, z1] = LAYOUT.meadow;
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (!isPath(x, z)) assert.equal(topAt(x, z), 5, `meadow ${x},${z}`);
});

test('waterBeds', () => {
  const creek = cells((x, z) => cellKind(x, z) === 'creek'), pond = cells((x, z) => cellKind(x, z) === 'pond');
  assert.ok(creek.length > 100 && pond.length === 8 * 8 - 1);   // one pond corner is the step out of the pond (island v5 fix)
  const s0 = LAYOUT.bridge.span[2];
  for (const [x, z] of creek) { assert.equal(topAt(x, z), z < s0 - 4 ? 4 : z < s0 - 3 ? 3 : z < s0 - 2 ? 2 : 1, `creek ${x},${z}`); assert.ok(isWater(x, z)); assert.equal(waterTop(x, z), topAt(x, z) + .6); }
  assert.ok(creek.filter(([x, z]) => topAt(x, z) === 4).length > 80, 'a long knee-deep upper creek');
  for (const [x, z] of pond) { assert.equal(topAt(x, z), 2, `pond ${x},${z}`); assert.ok(isWater(x, z)); }
});

test('pondHasExit', () => {
  const queue = [[65, 46]], seen = new Set(['65,46']);
  for (const [x, z] of queue) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = x + dx, nz = z + dz, key = nx + ',' + nz;
    if (seen.has(key) || Math.abs(topAt(x, z) - topAt(nx, nz)) > 1) continue;
    if (!isWater(nx, nz) && !inRect(LAYOUT.pond, nx, nz)) return;
    if (inRect(LAYOUT.pond, nx, nz)) { seen.add(key); queue.push([nx, nz]); }
  }
  assert.fail('pond bed has no route to shore with steps of at most one block');
});

test('routesAreWalkable', () => {
  assert.ok(routeEntries.length >= 6);
  for (const [name, pts] of routeEntries) {
    const w = walk(pts);
    let lastRise = -99;
    for (const [cx, cz] of legCells(pts)) if (!inSpan(cx, cz)) assert.ok(!isWater(cx, cz), `${name}: water at ${cx},${cz}`);
    for (let i = 0; i < w.length; i++) {
      const [x, z] = w[i];
      if (i === 0) continue;
      const [px, pz] = w[i - 1];
      if (inSpan(x, z) || inSpan(px, pz)) continue;   // the bridge deck carries the walk over the span
      const d = topAt(x, z) - topAt(px, pz);
      assert.ok(Math.abs(d) <= 1, `${name}: step ${px},${pz}->${x},${z} is ${d}`);
      if (d > 0) { assert.ok(i - lastRise >= 3, `${name}: rises too close at ${x},${z}`); lastRise = i; }
    }
  }
});

test('longWayStaysLow', () => {
  assert.ok(LAYOUT.routes.longWay, 'long way route');
  for (const [x, z] of walk(LAYOUT.routes.longWay)) for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) assert.ok(topAt(x + dx, z + dz) <= 9, `long way ${x + dx},${z + dz} = ${topAt(x + dx, z + dz)}`);
});

// v6 host decks sit level at a fixed top and main keeps the beach beside them at 3-4 (island-layout.js): the fishing coast feather gives way within 2 cells of a deck (merge 2026-12-11)
const nearDeck = (x, z) => Object.values(LAYOUT.hosts).some(h => h.deck && x >= h.deck[0] - 2 && x <= h.deck[1] + 2 && z >= h.deck[2] - 2 && z <= h.deck[3] + 2);
test('coastIsFeathered', () => {
  // every 8-touching pair of dry cells (beach or land) that are both within 3 cells of a beach differs by at most 1
  const dry = (x, z) => inB(x, z) && !isWater(x, z);
  const inB = (x, z) => x >= 0 && z >= 0 && x < SIZE && z < SIZE;
  const nearBeach = (x, z) => { for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) if (inB(x + dx, z + dz) && cellKind(x + dx, z + dz) === 'beach') return true; return false; };
  let pairs = 0;
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    if (cellKind(x, z) === 'beach' && !nearDeck(x, z) && !inRect(LAYOUT.beachPlaza, x, z) && !LAYOUT.boardwalk.some(r => inRect(r, x, z))) {
      const expected = nearKind(x, z, 1, 'meadow') ? 4 : nearKind(x, z, 1, 'sea') ? 1 : nearKind(x, z, 2, 'sea') ? 2 : 3;
      assert.equal(topAt(x, z), expected, `beach top ${x},${z}`);
    }
    if (!dry(x, z) || !nearBeach(x, z) || nearDeck(x, z)) continue;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, nz = z + dz; if ((!dx && !dz) || !dry(nx, nz) || !nearBeach(nx, nz) || nearDeck(nx, nz)) continue;
      pairs++; assert.ok(Math.abs(topAt(x, z) - topAt(nx, nz)) <= 1, `coast ${x},${z} (${topAt(x, z)}) vs ${nx},${nz} (${topAt(nx, nz)})`);
    }
  }
  assert.ok(pairs > 1000);
});

test('beachMeetsWater', () => {
  for (const [x, z] of cells((x, z) => !isWater(x, z) && !locked(x, z) && nearKind(x, z, 1, 'sea'))) {
    if (['c', 'M', 'k'].includes(LAYOUT.map[z >> 2][x >> 2]) || nearDeck(x, z)) continue;   // cliffs and (v6) the volcano flank may stand over the sea
    assert.ok(topAt(x, z) <= 1, `coast over sea at ${x},${z}`);
  }
  for (const [x, z] of cells((x, z) => LAYOUT.boardwalk.some(r => inRect(r, x, z)))) {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, nz = z + dz;
      if (inRect(LAYOUT.pier, nx, nz)) assert.ok(Math.abs(topAt(x, z) - 3) <= 1, `pier join at ${x},${z}`);
      else if (!isWater(nx, nz)) assert.ok(Math.abs(topAt(x, z) - topAt(nx, nz)) <= 1, `boardwalk join at ${x},${z} to ${nx},${nz}`);
    }
  }
});

test('wideBeachPlaza', () => {
  const r = LAYOUT.beachPlaza;
  assert.deepEqual(r, [62, 79, 92, 100]);
  const trees = new Set(treeCells(7).map(([x, z]) => `${x},${z}`));
  for (const [x, z] of cells((x, z) => inRect(r, x, z))) {
    assert.equal(cellKind(x, z), 'beach');
    assert.equal(columnAt(x, z).surface, 'sand');
    assert.ok(!locked(x, z) && !trees.has(`${x},${z}`) && !LAYOUT.spawners.some(s => s.x === x && s.z === z));
  }
  const [x0, x1, z0, z1] = r;
  assert.ok(cells((x, z) => x >= x0 && x + 13 <= x1 && z >= z0 && z + 5 <= z1).some(([x, z]) =>
    cells((nx, nz) => inRect([x, x + 13, z, z + 5], nx, nz)).every(([nx, nz]) => topAt(nx, nz) === 1)));
  for (const [a, b, c, d] of [LAYOUT.berth, LAYOUT.pier]) {
    assert.ok(x0 > b + 1 || x1 < a - 1 || z0 > d + 1 || z1 < c - 1, 'plaza must clear the berth and pier');
  }
});

test('hostFloorsAreFlatLand', () => {
  for (const [name, h] of Object.entries(LAYOUT.hosts)) {
    const tops = new Set();
    for (let z = h.floor[2]; z <= h.floor[3]; z++) for (let x = h.floor[0]; x <= h.floor[1]; x++) { assert.ok(!isWater(x, z), `${name} floor water ${x},${z}`); tops.add(topAt(x, z)); }
    assert.equal(tops.size, 1, `${name} floor tops ${[...tops]}`);
  }
});

test('protectedCells', () => {
  const L = LAYOUT, yes = [[54, 98], [37, 66], ...L.catPads, [42, 78], [26, 49], [26, 52]];
  assert.equal(cellKind(15, 16), 'sea');
  assert.equal(cellKind(16, 16), 'beach');
  for (const r of [L.hosts.sing.plot, L.hosts.beaver.plot, ...Object.values(L.sites), L.rabbitTurtle.plot]) yes.push([r[0], r[2]], [r[1], r[2]], [r[0], r[3]], [r[1], r[3]]);
  for (const [x, z] of yes) assert.ok(locked(x, z), `locked ${x},${z}`);
  assert.equal(locked(55, 76), false);
  assert.equal(locked(15, 16), false, 'open sea is buildable');
  assert.ok(Array.isArray(PROTECTED) && PROTECTED.every(r => r.length === 4));
});

test('zonesAreFair', () => {
  const L = LAYOUT, plots = [L.hosts.sing.plot, L.hosts.beaver.plot, ...Object.values(L.sites), L.rabbitTurtle.plot];
  const dist = (r, x, z) => Math.max(r[0] - x, 0, x - r[1]) + Math.max(r[2] - z, 0, z - r[3]);
  for (const k of ['moss', 'lava', 'corn', 'water']) {
    const C = zoneCells(k); assert.ok(C.length >= 30, `${k} cells ${C.length}`);
    assert.ok(C.some(c => inRect(L.zones[k].lair, ...c)), `${k} lair has room`);
    for (const [x, z] of C) {
      assert.ok(!isPath(x, z) && !lavaAt(x, z), `${k} on path/lava ${x},${z}`);
      assert.ok(dist(L.pier, x, z) >= 12, `pier distance ${x},${z}`);
      for (const p of plots) assert.ok(dist(p, x, z) >= 4, `plot distance ${k} ${x},${z}`);
      if (k === 'water') assert.equal(topAt(x, z), L.shallow.bed); else assert.ok(!isWater(x, z), `${k} in water ${x},${z}`);
    }
  }
});

test('volcano', () => {
  const V = LAYOUT.volcano, lava = cells(lavaAt);
  assert.ok(lava.length >= 20, 'lava cells ' + lava.length);
  for (const [x, z] of lava) { assert.equal(cellKind(x, z), 'volcano'); assert.equal(columnAt(x, z).surface, 'lava'); assert.ok(locked(x, z));
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!lavaAt(x + dx, z + dz)) assert.ok(topAt(x + dx, z + dz) >= topAt(x, z), `lava spills at ${x},${z}`); }
  assert.ok(topAt(...V.peak) >= 12, 'a real cone');
  for (const c of V.coal) { assert.ok(coalAt(...c)); assert.equal(columnAt(...c).surface, 'coal_ore'); }
});

const inR = (r, x, z) => x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3];
test('cornFieldRows', () => {
  const F = LAYOUT.field, rows = cells(fieldRow), xs = [...new Set(rows.map(c => c[0]))].sort((a, b) => a - b);
  assert.ok(rows.length >= 70, 'plants ' + rows.length);
  for (const [x, z] of rows) for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) assert.notEqual(cellKind(x + dx, z + dz), 'beach', 'grass between the corn and the beach');
  for (const x of xs) assert.notEqual((x - F.rows[0]) % F.every, F.every - 1, 'two rows, then an aisle');
  assert.ok(xs.length >= 10, 'rows ' + xs.length);
  for (const [x, z] of rows) { assert.equal(topAt(x, z), 5); assert.equal(columnAt(x, z).surface, 'farmland'); }
  assert.ok(!fieldRow(...F.scarecrow) && cellKind(...F.scarecrow) === 'field');
  for (let z = F.clear[2]; z <= F.clear[3]; z++) for (let x = F.clear[0]; x <= F.clear[1]; x++) assert.ok(!fieldRow(x, z), 'clearing round the scarecrow');
  for (const [x, z] of zoneCells('corn')) assert.ok(!inR(F.clear, x, z), 'no critter spawns in the clearing');
});

test('foxOnLand', () => {
  assert.notEqual(cellKind(22, 74), 'sea');
  assert.ok(topAt(22, 74) >= 3);
});

test('treesStayOff', () => {
  const trees = treeCells();
  assert.deepEqual(trees, treeCells(7), 'deterministic');
  assert.ok(trees.length > 0);
  let inForest = 0;
  for (const [x, z, h] of trees) {
    assert.ok(!isPath(x, z) && !locked(x, z), `tree on path/protected ${x},${z}`);
    assert.ok(!inRect(LAYOUT.meadow, x, z), `tree in meadow ${x},${z}`);
    assert.notEqual(cellKind(x, z), 'beach');
    assert.ok(['hill', 'land'].includes(cellKind(x, z)), `tree kind ${cellKind(x, z)}`);   // the forest is a rectangle of land and hill cells
    assert.ok(h >= 3);
    if (inRect(LAYOUT.forest, x, z)) inForest++;
  }
  assert.ok(inForest >= 12, 'forest trees with canopy clearance ' + inForest);
});

test('treesLeaveHeadroom', () => {
  for (const [x, z] of treeCells()) for (let dz = -TREE_CANOPY_RADIUS; dz <= TREE_CANOPY_RADIUS; dz++) for (let dx = -TREE_CANOPY_RADIUS; dx <= TREE_CANOPY_RADIUS; dx++) {
    assert.ok(!isPath(x + dx, z + dz), `canopy at ${x},${z} over path at ${x + dx},${z + dz}`);
  }
});

test('columnBlocks', () => {
  let n = 0;
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    if (cellKind(x, z) !== 'rock' || isPath(x, z) || topAt(x, z) < 14) continue;
    n++; assert.equal(columnAt(x, z).surface, 'shell_limestone', `${x},${z}`);
  }
  assert.ok(n > 0);
  assert.equal(columnAt(55, 76).surface, 'grass');
  assert.equal(columnAt(54, 91).surface, 'packed_trail');
  const c = columnAt(55, 76); assert.equal(c.top, 5); assert.equal(c.under, 'soil');
});

test('sitesAreLevel', () => {
  for (const [id, r] of [...Object.entries(LAYOUT.sites), ['rabbitTurtle', LAYOUT.rabbitTurtle.plot]]) {
    const tops = new Set();
    for (let z = r[2]; z <= r[3]; z++) for (let x = r[0]; x <= r[1]; x++) { assert.ok(!isWater(x, z), `${id} has water at ${x},${z}`); tops.add(topAt(x, z)); }
    assert.equal(tops.size, 1, `${id} tops ${[...tops]}`);
  }
});

test('minePadLockedAndWalkable', () => {
  const M = LAYOUT.mine; assert.ok(M, 'LAYOUT.mine');
  const step = (a, b) => Math.abs(columnAt(...a).top - columnAt(...b).top) <= 1;
  for (let z = M.pad[2]; z <= M.pad[3]; z++) for (let x = M.pad[0]; x <= M.pad[1]; x++) {
    assert.equal(columnAt(x, z).surface, 'grass', `pad ${x},${z}`); assert.ok(locked(x, z), `pad ${x},${z} locked`);
    if (x < M.pad[1]) assert.ok(step([x, z], [x + 1, z])); if (z < M.pad[3]) assert.ok(step([x, z], [x, z + 1])); }
  for (let z = M.trail[2]; z <= M.trail[3] + 1; z++) assert.ok(step([47, z - 1], [47, z]), `trail step at z${z}`);
  for (let z = M.trail[2]; z <= M.trail[3]; z++) for (let x = M.trail[0]; x <= M.trail[1]; x++) { assert.equal(columnAt(x, z).surface, 'packed_trail'); assert.ok(locked(x, z)); }
  assert.ok(isPath(M.trail[0], M.trail[3] + 1), 'the trail meets the Long Way');
});
test('minePadNextToBuffyLot', () => { assert.equal(LAYOUT.mine.pad[0], 46); assert.ok(!treeCells().some(([x, z]) => x >= 46 && x <= 49 && z >= 28 && z <= 33), 'no tree on the pad or trail'); });
test('beachPlazaJoinsTheShore', () => {   // owner 2026-12-16: the plaza was a square of sand in the sea, cut off from the east beach by an inlet
  for (let z = 84; z <= 100; z++) assert.ok(!isWater(79, z), `sand runs from the east beach down the plaza's east side at 79,${z}`);
  for (let x = 62; x <= 79; x++) for (let z = 88; z <= 91; z++) assert.ok(!isWater(x, z), `no inlet north of the plaza at ${x},${z}`);
  const [x0, x1, z0] = LAYOUT.jetty.deck;
  for (const x of [x0 - 1, x1 + 1]) assert.ok(cellKind(x, z0) === 'beach' && topAt(x, z0) === 1, `sand beside the jetty's foot at ${x},${z0}`);
  for (let x = x0; x <= x1; x++) assert.ok(topAt(x, z0 - 1) === 1, `level sand onto the jetty at ${x}`);
  for (const [a, b, c, d] of [LAYOUT.berth, LAYOUT.pier, LAYOUT.yard.slip]) for (let z = c - 1; z <= d + 1; z++) for (let x = a - 1; x <= b + 1; x++)
    if (inRect(LAYOUT.berth, x, z) || inRect(LAYOUT.yard.slip, x, z) && cellKind(x, z) === 'sea') assert.ok(!LAYOUT.beachShore.some(r => inRect(r, x, z)), `shore clear of the berth and slip at ${x},${z}`);
});
