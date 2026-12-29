// Warp cube (owner 2026-12-10): where it stands, how it glows, where you wake up (node --test tests/warp-cube.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { LAYOUT, isPath, locked, treeCells } from '../engine/rooms/island-layout.js';
import { glowNear, respawnCell } from '../engine/world/warp-logic.js';

const W = LAYOUT.warpCube;
const plotCells = () => { const out = []; for (let x = W.plot[0]; x <= W.plot[1]; x++) for (let z = W.plot[2]; z <= W.plot[3]; z++) out.push([x, z]); return out; };

test('the cube stands on its own protected plot beside the centre crossroads', () => {
  assert.deepEqual(W.at, [54, 59]);   // v6: 8 rows south like the rest of the island
  for (const [x, z] of plotCells()){ assert.ok(locked(x, z), `locked ${x},${z}`); assert.ok(!isPath(x, z), `not path ${x},${z}`); }
  assert.ok(isPath(Math.floor(W.spawn[0]), Math.floor(W.spawn[1])), 'spawn is on the path');
  const inPlot = ([x, z]) => x >= W.plot[0] && x <= W.plot[1] && z >= W.plot[2] && z <= W.plot[3];
  assert.equal(treeCells().filter(t => inPlot(Array.isArray(t) ? t : [t.x, t.z])).length, 0, 'no tree on the plot');
});

test('glow rises from the edge of the glow radius to full at touching distance', () => {
  const T = { glowRadiusBlocks: 6, interactRadiusBlocks: 2.5 };
  assert.equal(glowNear(0, T), 1); assert.equal(glowNear(2.5, T), 1);
  assert.equal(glowNear(6, T), 0); assert.equal(glowNear(9, T), 0);
  const mid = glowNear(4.25, T); assert.ok(mid > 0 && mid < 1, String(mid));
  assert.ok(glowNear(3, T) > glowNear(5, T), 'nearer is brighter');
});

test('new players start at the cube unless the admin turns it off', () => {
  assert.deepEqual(respawnCell(LAYOUT, { startAtCube: 1 }), [54, 62.5]);
  assert.deepEqual(respawnCell(LAYOUT, { startAtCube: 0 }), [54, 102]);
});
