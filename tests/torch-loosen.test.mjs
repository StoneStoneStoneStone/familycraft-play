// Digging the block a torch stands on drops the torch with no page error (bug hunt 2: the render pass read the material of a mesh
// whose material had not arrived yet and threw, losing the frame).
import { launch, run, wait, finish } from './hunt2-lib.mjs';
const { b, errs, open } = await launch(); const C = {};
try {
  const p = await open('game.html?debug&fresh');
  const r = await run(p, `const V = await import('./engine/world/voxel.js'); const z = 48; for (let x = 40; x < 90; x++){ const y = W.top(x, z); if (W.get(x, y, z) || !W.set(x, y, z, V.BLOCK.torch)) continue;
    g.bus.emit('block_place', { x, y, z, b: V.BLOCK.torch, n: [0, 1, 0] }); B.x = W.wx(x) + 3; B.z = W.wx(z); B.y = W.top(x + 3, z) + .01; await wait(500);
    const lit = g.lights.list.has(x + ',' + y + ',' + z); P.breakBlock({ x, y: y - 1, z, n: [0, 1, 0] }, V.BLOCKS[W.get(x, y - 1, z)], true); await wait(1500);
    return { lit, gone: !g.lights.list.has(x + ',' + y + ',' + z) && !W.get(x, y, z), torches: g.drops.list.filter(d => d.id === 'torch').length }; }`);
  C.torchWasLit = r.lit || r; C.torchComesLoose = r.gone || r; C.oneTorchDrops = r.torches === 1 || r;
} catch (e){ C.script = String(e).slice(0, 300); }
await finish(b, errs, C);
