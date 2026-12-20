// No building on a planted plot (bug hunt 2: a block placed on a young crop deleted the crop and its seed without a word,
// while the placement guide said "ok"). Giant plots were already protected.
import { launch, run, wait, finish } from './hunt2-lib.mjs';
const { b, errs, open } = await launch(); const C = {};
try {
  const p = await open('game.html?debug&fresh');
  const r = await run(p, `const L = await import('./engine/rooms/island-layout.js'); const V = await import('./engine/world/voxel.js'); const F = await import('./engine/world/farm.js');
    let s = null; for (let x = 30; x < 80 && !s; x++) for (let z = 30; z < 80 && !s; z++){ let ok = !(W.lock && W.lock(x, z)); for (let dx = -3; dx <= 3 && ok; dx++) for (let dz = -3; dz <= 3; dz++) if (L.isWater(x + dx, z + dz)) ok = false; if (ok && !W.get(x, W.top(x, z), z)) s = { x, z, y: W.top(x, z) - 1 }; }
    W.set(s.x, s.y, s.z, V.BLOCK.farmland); const crop = Object.keys(F.CROPS)[0]; g.farm.plant ? g.farm.plant(s.x, s.y, s.z, crop) : null;
    const planted = !!g.farm.at(s.x, s.y, s.z); const t = { x: s.x, y: s.y, z: s.z, n: [0, 1, 0] };
    B.x = W.wx(s.x) + 2; B.z = W.wx(s.z); B.y = s.y + 1.01;
    const onCrop = P.placeCell(t); const beside = P.placeCell({ x: s.x + 1, y: s.y, z: s.z, n: [0, 1, 0] });
    return { planted, onCrop: onCrop.ok, beside: beside.ok, still: !!g.farm.at(s.x, s.y, s.z) }`);
  C.cropPlanted = r.planted || r; C.refusedOnTheCrop = r.onCrop === false || r; C.allowedBeside = r.beside === true || r; C.cropStillThere = r.still || r;
} catch (e){ C.script = String(e).slice(0, 300); }
await finish(b, errs, C);
