// Coming back puts the player where they stood, not on the highest block of the column (bug hunt 2: under a roof or a tree a reload,
// a knock-out after sleeping, or the sea rescue left the child on the roof / tree top, 3-4 hearts of fall away).
import { launch, run, go, wait, finish } from './hunt2-lib.mjs';
const { b, errs, open } = await launch(); const C = {};
try {
  const p = await open('game.html?debug&fresh');
  // a dry, unlocked, flat spot inland; a roof 3 blocks over the player's head
  const spot = await run(p, `const L = await import('./engine/rooms/island-layout.js'); const V = await import('./engine/world/voxel.js');
    for (let x = 30; x < 80; x++) for (let z = 30; z < 80; z++){ if (W.lock && W.lock(x, z)) continue; let ok = !L.isWater(x, z); const t = W.top(x, z); for (let dx = -1; dx <= 1 && ok; dx++) for (let dz = -1; dz <= 1; dz++) if (W.top(x + dx, z + dz) !== t || L.isWater(x + dx, z + dz) || (W.lock && W.lock(x + dx, z + dz))) ok = false;
      if (ok && t > 1 && t + 5 < W.H){ W.set(x, t + 3, z, V.BLOCK.planks); stand(x, z); B.y = t + .01; return { x, z, t, roof: W.top(x, z) }; } } return null`);
  C.roofBuilt = (spot && spot.roof === spot.t + 4) || spot;
  // pure rule
  C.rule = await run(p, `const { standLevel } = await import('./engine/entity/player.js'); const x = ${spot.x}, z = ${spot.z}, t = ${spot.t};
    return (standLevel(W, x, z, t) === t && standLevel(W, x, z, t + .5) === t && standLevel(W, x, z, t + 4) === t + 4 && standLevel(W, x, z, t + 2.4) === t + 4 && standLevel(W, x, z, t + 1.6) === t && standLevel(W, x, z) === t + 4 && standLevel(W, x, z, NaN) === t + 4) || [standLevel(W, x, z, t), standLevel(W, x, z, t + 4), standLevel(W, x, z)]`);
  // reload (same profile, no ?fresh)
  await wait(400); await run(p, 'g.save()'); await go(p, 'game.html?debug');
  const back = await run(p, 'return [B.x, B.y, B.z]');
  C.reloadUnderRoof = (Math.abs(back[1] - spot.t) < .2) || { back, spot };
  // sleep sets the wake-up point with its height; a knock-out comes back there, under the roof
  await run(p, `stand(${spot.x}, ${spot.z}); B.y = ${spot.t} + .01; P.sleep(); await wait(1500); stand(${spot.x} + 6, ${spot.z}); P.hurt(99, 'test'); await wait(300)`);
  const ko = await run(p, 'return [B.x, B.y, B.z, g.room.spawn]');
  C.knockOutWakesByBed = (Math.abs(ko[1] - spot.t) < .2 && Math.abs(ko[0] - (spot.x - 51.5)) < .6) || { ko, spot };
  // the sea rescue goes to the last dry step at its own height
  await run(p, `P.lastSafe = [W.wx(${spot.x}), W.wx(${spot.z}), ${spot.t} + .01]; P.spawn(...P.lastSafe)`);
  const res = await run(p, 'return B.y'); C.rescueUnderRoof = Math.abs(res - spot.t) < .2 || res;
  // with no height known nothing changes: the top of the column
  C.noHeightIsTop = await run(p, `P.spawn(W.wx(${spot.x}), W.wx(${spot.z})); return Math.abs(B.y - (${spot.t} + 4)) < .2 || B.y`);
} catch (e){ C.script = String(e).slice(0, 300); }
await finish(b, errs, C);
