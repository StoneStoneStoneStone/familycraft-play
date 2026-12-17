// Skeleton path finding (owner 2026-12-17: "find a way in to the player first; only when there is truly no way in, walk, hit, walk, hit").
// Run: node tests/night-path.test.mjs
import assert from 'node:assert/strict';
import { plan } from '../engine/entity/night-path.js';
let pass = 0; const t = (name, f) => { f(); pass++; console.log('ok', name); };

/* a tiny world: ground at y = 0 (solid) everywhere in 30 x 30, blocks set by hand; tall = fence ids */
function world(){ const cells = new Map(), K = (x, y, z) => x + ',' + y + ',' + z;
  const w = { set(x, y, z, v){ if (v) cells.set(K(x, y, z), v); else cells.delete(K(x, y, z)); },
    solid: (x, y, z) => y === 0 ? x >= 0 && z >= 0 && x < 30 && z < 30 : cells.get(K(x, y, z)) === 'block' || cells.get(K(x, y, z)) === 'fence',
    tall: (x, y, z) => cells.get(K(x, y, z)) === 'fence' };
  return w; }
/* a closed 5 x 5 hut (walls 3 high) with its inside at x 11..13, z 11..13 */
function hut(w, door = false){ for (let x = 10; x <= 14; x++) for (let z = 10; z <= 14; z++) for (let y = 1; y <= 3; y++){ if (x > 10 && x < 14 && z > 10 && z < 14) continue; if (door && x === 12 && z === 14 && y <= 2) continue; w.set(x, y, z, 'block'); } }

t('openField', () => { const r = plan(world(), { x: 2, y: 1, z: 2 }, { x: 8, y: 1, z: 5 }); assert.ok(r.path); assert.equal(r.path.at(-1).x, 8); assert.equal(r.path.length, 9); });
t('closedHutNoPath', () => { const w = world(); hut(w); const r = plan(w, { x: 2, y: 1, z: 2 }, { x: 12, y: 1, z: 12 }); assert.equal(r.path, null); assert.ok(r.spots.length > 4); });
t('openDoorPathGoesIn', () => { const w = world(); hut(w, true); const r = plan(w, { x: 2, y: 1, z: 2 }, { x: 12, y: 1, z: 12 }); assert.ok(r.path); assert.ok(r.path.some(c => c.x === 12 && c.z === 14), 'through the doorway'); });
t('stepsUpOneBlock', () => { const w = world(); for (let z = 0; z < 30; z++) w.set(5, 1, z, 'block'); const r = plan(w, { x: 2, y: 1, z: 2 }, { x: 8, y: 1, z: 2 }); assert.ok(r.path); assert.ok(r.path.some(c => c.x === 5 && c.y === 2)); });
t('twoHighWallBlocks', () => { const w = world(); for (let z = 0; z < 30; z++){ w.set(5, 1, z, 'block'); w.set(5, 2, z, 'block'); } const r = plan(w, { x: 2, y: 1, z: 2 }, { x: 8, y: 1, z: 2 }); assert.equal(r.path, null); });
t('fenceCantBeClimbed', () => { const w = world(); for (let z = 0; z < 30; z++) w.set(5, 1, z, 'fence'); const r = plan(w, { x: 2, y: 1, z: 2 }, { x: 8, y: 1, z: 2 }); assert.equal(r.path, null); });
t('spotsFaceTheHouse', () => { const w = world(); hut(w); const r = plan(w, { x: 2, y: 1, z: 2 }, { x: 12, y: 1, z: 12 });
  for (const s of r.spots){ assert.ok(!w.solid(s.x, s.y, s.z), 'stands in air'); assert.ok(w.solid(s.wall.x, s.wall.y, s.wall.z), 'hits a block'); assert.equal(Math.abs(s.wall.x - s.x) + Math.abs(s.wall.z - s.z), 1); }
  assert.ok(r.spots.every(s => Math.hypot(s.wall.x - 12, s.wall.z - 12) <= 6)); });
t('pathToSpot', () => { const w = world(); hut(w); const r = plan(w, { x: 2, y: 1, z: 2 }, { x: 12, y: 1, z: 12 }); const p = r.pathTo(r.spots[0]); assert.ok(p.length > 3); assert.deepEqual(p.at(-1), { x: r.spots[0].x, y: r.spots[0].y, z: r.spots[0].z }); });
t('nodeCapGivesUp', () => { const r = plan(world(), { x: 0, y: 1, z: 0 }, { x: 29, y: 1, z: 29 }, { maxNodes: 20, range: 40 }); assert.equal(r.path, null); assert.ok(r.capped); });
console.log(pass, 'passed');
