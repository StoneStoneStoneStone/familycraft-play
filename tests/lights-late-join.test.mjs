// A guest who joins late sees the host's torches and campfires, and none of its own island's (bug hunt 2: the lights list was built
// once from the guest's own world, so the host's torch was a block with no torch and no light, and the guest's own lights floated).
import { launch, run, wait, finish } from './hunt2-lib.mjs';
const { b, errs, open } = await launch(); const C = {};
// put a light on the first free, unlocked cell from (x, z) eastwards; returns its key
const place = `const V = await import('./engine/world/voxel.js'); const put = (x, z, id) => { for (; x < W.N - 2; x++){ const y = W.top(x, z); if (W.get(x, y, z) || !W.set(x, y, z, V.BLOCK[id])) continue; g.bus.emit('block_place', { x, y, z, b: V.BLOCK[id], n: [0, 1, 0] }); return x + ',' + y + ',' + z; } };`;
try {
  const A = await open('game.html?debug&fresh&net=wifi', 'host');
  const hostKeys = await run(A, place + `const k = [put(40, 40, 'torch'), put(40, 44, 'campfire')]; await N.make(); return k`);
  C.hostHasItsLights = await run(A, `return ${JSON.stringify(hostKeys)}.every(k => g.lights.list.has(k)) || [...g.lights.list.keys()]`);
  const code = await run(A, 'return N.code');
  // the guest has a torch of its own somewhere else, saved on its own island
  const G = await open('game.html?debug&fresh&net=wifi', 'guest'); const own = await run(G, place + `const k = put(50, 50, 'torch'); g.save(); return k`);
  await G.goto(new URL('game.html?debug&net=wifi&join=' + code, (await import('./hunt2-lib.mjs')).BASE).href, { waitUntil: 'domcontentloaded' }); await (await import('./hunt2-lib.mjs')).ready(G); await wait(3000);
  C.guestIn = await run(G, `return N.status === 'together' || N.status`);
  const keys = await run(G, `return [...g.lights.list.keys()]`);
  const blocks = await run(G, `return ${JSON.stringify(hostKeys)}.map(k => W.get(...k.split(',').map(Number)))`);
  C.guestSeesHostLights = blocks.some(v => !v) ? { blocks, hostKeys, keys } : hostKeys.every(k => keys.includes(k)) || { hostKeys, keys };
  C.noGhostOfItsOwnTorch = !keys.includes(own) || { own, keys };
  // a light placed after the join still arrives the usual way
  const late = await run(A, place + `const k = put(40, 48, 'torch'); const [x, y, z] = k.split(',').map(Number); N.send({ k: 'blk', x, y, z, b: V.BLOCK.torch, n: [0, 1, 0] }); return k`); await wait(1200);
  C.laterLightArrives = await run(G, `return g.lights.list.has('${late}') || [...g.lights.list.keys()]`);
  // a torch on a wall keeps its face through the snapshot (only non-floor faces are sent)
  C.snapshotCarriesFaces = await run(A, `const k = [...g.lights.list.keys()][0], l = g.lights.list.get(k); l.n = [1, 0, 0]; const s = N.snapshot(); l.n = [0, 1, 0]; return (s.lights && s.lights[k] && s.lights[k].join() === '1,0,0') || s.lights`);
  // the guest digs the block a torch stands on: one torch drops on each screen, not two (GPT review: a rebuilt lights object ran after the block-sharing listener)
  const [tx, ty, tz] = late.split(',').map(Number); const drops = pg => run(pg, `return g.drops.list.filter(d => d.id === 'torch').length`);
  const d0 = [await drops(G), await drops(A)];
  await run(G, `const V = await import('./engine/world/voxel.js'); P.breakBlock({ x: ${tx}, y: ${ty - 1}, z: ${tz}, n: [0, 1, 0] }, V.BLOCKS[W.get(${tx}, ${ty - 1}, ${tz})], true)`); await wait(1500);
  const d1 = [await drops(G), await drops(A)];
  C.loosenedTorchDropsOnce = (d1[0] - d0[0] === 1 && d1[1] - d0[1] === 1) || { d0, d1 };
} catch (e){ C.script = String(e).slice(0, 300); }
await finish(b, errs, C);
