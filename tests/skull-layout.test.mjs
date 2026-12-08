// The skull island shape (engine/rooms/skull-layout.js): pure data, so node runs it. Shapes from design/island-v5/island-design.md "Skull island and landing".
import assert from 'node:assert/strict';
import { SKULL, skullTop, skullKind } from '../engine/rooms/skull-layout.js';

assert.equal(skullKind(11, 12), 'lagoon'); assert.equal(skullTop(11, 12), 1);
assert.equal(skullKind(21, 12), 'lagoon'); assert.equal(skullKind(16, 15), 'lagoon');
for (const x of [11, 15, 19]) assert.equal(skullKind(x, 24), 'sea', `tooth notch at ${x},24`);
assert.equal(skullKind(13, 24), 'tooth');
assert.equal(skullTop(16, 7), 5, 'cranium top'); assert.ok(skullTop(16, 4) >= 6, 'brow');
assert.equal(skullKind(0, 0), 'sea'); assert.equal(skullKind(31, 31), 'sea'); assert.equal(skullTop(0, 0), 0);
for (const [x, z] of SKULL.route) assert.ok(skullTop(x, z) >= 2, `route cell ${x},${z} is dry`);
for (let x = 10; x <= 12; x++) assert.ok(skullTop(x, 26) >= 2, 'landing is dry');

/* walk from the landing to the arch forecourt over dry cells, climbing at most 1 per step */
const bfs = (a, b) => {
  const seen = new Map([[a.join(), 0]]), q = [a];
  while (q.length){ const [x, z] = q.shift(), d = seen.get(x + ',' + z); if (x === b[0] && z === b[1]) return d;
    for (const [nx, nz] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]){ const k = nx + ',' + nz;
      if (seen.has(k) || skullTop(nx, nz) < 2 || Math.abs(skullTop(nx, nz) - skullTop(x, z)) > 1) continue; seen.set(k, d + 1); q.push([nx, nz]); } }
  return Infinity; };
const steps = bfs(SKULL.landing, SKULL.forecourt);
assert.ok(steps >= 15 && steps <= 26, 'walk landing -> arch is ' + steps + ' steps');
assert.ok(skullTop(...SKULL.coin) >= 2 && skullTop(...SKULL.shell) >= 2, 'pickups on dry land');
assert.ok([-2,-1,0,1,2].every(dx => [0,1].every(dz => skullTop(SKULL.boat[0] + dx, SKULL.boat[1] + dz) === 0)), "boat deck cells are open sea");
console.log('passed');
