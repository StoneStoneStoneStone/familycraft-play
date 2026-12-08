// Island v5 layout: pure data + terrain checks (node --test tests/island-layout.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { LAYOUT, cellKind, topAt, columnAt, isPath, isWater, PROTECTED, locked, treeCells, TREE_CANOPY_RADIUS } from '../engine/rooms/island-layout.js';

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

test('mapIs24x24', () => {
  assert.ok(LAYOUT.map.length === 24 && LAYOUT.map.every(r => r.length === 24));
});

test('lookoutNearTop', () => {
  const t = topAt(30, 22);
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
  assert.ok(creek.length > 100 && pond.length === 8 * 8 - 1);
  for (const [x, z] of creek) { assert.equal(topAt(x, z), 1, `creek ${x},${z}`); assert.ok(isWater(x, z)); }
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

test('coastIsFeathered', () => {
  // every 8-touching pair of dry cells (beach or land) that are both within 3 cells of a beach differs by at most 1
  const dry = (x, z) => inB(x, z) && !isWater(x, z);
  const inB = (x, z) => x >= 0 && z >= 0 && x < SIZE && z < SIZE;
  const nearBeach = (x, z) => { for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) if (inB(x + dx, z + dz) && cellKind(x + dx, z + dz) === 'beach') return true; return false; };
  let pairs = 0;
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    if (cellKind(x, z) === 'beach' && !inRect(LAYOUT.beachPlaza, x, z) && !LAYOUT.boardwalk.some(r => inRect(r, x, z))) {
      const expected = nearKind(x, z, 1, 'meadow') ? 4 : nearKind(x, z, 1, 'sea') ? 1 : nearKind(x, z, 2, 'sea') ? 2 : 3;
      assert.equal(topAt(x, z), expected, `beach top ${x},${z}`);
    }
    if (!dry(x, z) || !nearBeach(x, z)) continue;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, nz = z + dz; if ((!dx && !dz) || !dry(nx, nz) || !nearBeach(nx, nz)) continue;
      pairs++; assert.ok(Math.abs(topAt(x, z) - topAt(nx, nz)) <= 1, `coast ${x},${z} (${topAt(x, z)}) vs ${nx},${nz} (${topAt(nx, nz)})`);
    }
  }
  assert.ok(pairs > 1000);
});

test('beachMeetsWater', () => {
  for (const [x, z] of cells((x, z) => !isWater(x, z) && !locked(x, z) && nearKind(x, z, 1, 'sea'))) {
    if (['c', 'M'].includes(LAYOUT.map[z >> 2][x >> 2])) continue;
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
  assert.deepEqual(r, [62, 79, 84, 92]);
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
  const L = LAYOUT, yes = [[54, 90], [37, 58], ...L.catPads, [42, 70], [26, 41], [26, 44]];
  assert.equal(cellKind(19, 8), 'sea');
  assert.equal(cellKind(20, 8), 'beach');
  for (const r of [L.hosts.sing.plot, L.hosts.beaver.plot, ...Object.values(L.sites), L.rabbitTurtle.plot]) yes.push([r[0], r[2]], [r[1], r[2]], [r[0], r[3]], [r[1], r[3]]);
  for (const [x, z] of yes) assert.ok(locked(x, z), `locked ${x},${z}`);
  assert.equal(locked(55, 68), false);
  assert.equal(locked(19, 8), false, 'open sea is buildable');
  assert.ok(Array.isArray(PROTECTED) && PROTECTED.every(r => r.length === 4));
});

test('spawnersAreFair', () => {
  const L = LAYOUT, sp = L.spawners;
  assert.deepEqual(sp.map(s => s.kind), ['jelly', 'beetle', 'spiky', 'moss', 'jelly']);
  const plots = [L.hosts.sing.plot, L.hosts.beaver.plot, ...Object.values(L.sites), L.rabbitTurtle.plot];
  const dist = (r, x, z) => Math.max(r[0] - x, 0, x - r[1]) + Math.max(r[2] - z, 0, z - r[3]);
  for (const s of sp) {
    assert.ok(topAt(s.x, s.z) >= 5 && !locked(s.x, s.z), `spawner ${s.x},${s.z}`);
    assert.ok(dist(L.pier, s.x, s.z) >= 12, `pier distance ${s.x},${s.z}`);
    for (const p of plots) assert.ok(dist(p, s.x, s.z) >= 5, `plot distance ${s.x},${s.z}`);
  }
  assert.ok(sp.some(s => s.x < 32) && sp.some(s => s.x >= 32 && s.x < 64) && sp.some(s => s.x >= 64));
});

test('foxOnLand', () => {
  assert.notEqual(cellKind(22, 66), 'sea');
  assert.ok(topAt(22, 66) >= 3);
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
  assert.equal(columnAt(55, 68).surface, 'grass');
  assert.equal(columnAt(54, 83).surface, 'packed_trail');
  const c = columnAt(55, 68); assert.equal(c.top, 5); assert.equal(c.under, 'soil');
});

test('sitesAreLevel', () => {
  for (const [id, r] of [...Object.entries(LAYOUT.sites), ['rabbitTurtle', LAYOUT.rabbitTurtle.plot]]) {
    const tops = new Set();
    for (let z = r[2]; z <= r[3]; z++) for (let x = r[0]; x <= r[1]; x++) { assert.ok(!isWater(x, z), `${id} has water at ${x},${z}`); tops.add(topAt(x, z)); }
    assert.equal(tops.size, 1, `${id} tops ${[...tops]}`);
  }
});
