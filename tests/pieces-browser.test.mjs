// Door, window, fence, gate in the real game (night hunters Part 2, docs/superpowers/plans/2026-12-17-night-hunters-part2.md).
// Needs the local server: PORT=8761 HOST=127.0.0.1 node serve.mjs. Run: node tests/pieces-browser.test.mjs (URL=... for another server)
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const URL = process.env.URL || 'http://127.0.0.1:8761/game.html?debug&fresh&skin=c';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const errs = []; const p = await b.newPage(); await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 1 });
p.on('pageerror', e => errs.push(String(e)));
await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 0 }); await p.waitForFunction(() => window.__g?.player?.model, { timeout: 60000 }); await new Promise(r => setTimeout(r, 1500));
const C = {};
const run = async code => p.evaluate(new Function('return (async()=>{const g=window.__g, P=g.player, B=P.body, W=g.world, h=window.__hut; const wait=ms=>new Promise(r=>setTimeout(r,ms)); const V=await import("./engine/world/voxel.js"), K=V.BLOCK, M=await import("./engine/items/items.js"), H=await import("./engine/entity/hunters.js"), TUNING=(await import("./engine/data/tuning.js")).TUNING; const id=(x,y,z)=>V.BLOCKS[W.get(x,y,z)].id; ' + code + '})()')).catch(e => 'ERR ' + String(e).slice(0, 300));

// a closed plank hut on flat grass with a 1x2 door gap in its front wall (z = Z-1) and a window hole; the player stands outside
C.setup = await run(`H.setNightMode('off'); g.day.set(12); const c0 = W.N >> 1, topY = (x, z) => { for (let k = 40; k > 0; k--) if (W.get(x, k, z)) return k; return -1; };
  let s = null; out: for (let r = 0; r < 30; r++) for (let dx = -r; dx <= r; dx++) for (const dz of [-r, r]){ const x = c0 + dx, z = c0 + dz, y = topY(x, z); if (W.get(x, y, z) !== K.grass || (W.lock && W.lock(x, z))) continue;
    let ok = true; for (let i = -4; i <= 4 && ok; i++) for (let j = -6; j <= 4 && ok; j++) if (topY(x + i, z + j) !== y || (W.lock && W.lock(x + i, z + j))) ok = false; if (ok){ s = { X: x, Y: y, Z: z }; break out; } }
  if (!s) return 'no flat spot'; const { X, Y, Z } = s;
  for (let i = -4; i <= 4; i++) for (let j = -6; j <= 4; j++){ g.deco.clear(X + i, Z + j); for (let k = 1; k < 6; k++) W.set(X + i, Y + k, Z + j, 0); }
  for (let i = -2; i <= 2; i++) for (let j = -5; j <= -1; j++) for (let k = 1; k <= 3; k++){ if (!(i === -2 || i === 2 || j === -5 || j === -1)) continue; if (j === -1 && i === 0 && k <= 2) continue; if (j === -1 && i === 1 && k === 2) continue; W.set(X + i, Y + k, Z + j, K.planks); }
  for (let i = -3; i <= 3; i++) for (let j = -6; j <= 0; j++) W.set(X + i, Y + 4, Z + j, K.planks);
  window.__hut = s; B.x = W.wx(X); B.z = W.wx(Z + 2); B.y = Y + 1.05; B.vx = B.vz = 0; for (const m of g.mobs.list.filter(m => m.hunter)) g.mobs.kill(m); return true`);
// 1. recipes: door 4 planks -> 1, window 4 -> 2, fence 2 -> 3, gate 4 -> 1, with GPT icons
C.recipes = await run(`const r = id => M.RECIPES.find(q => q.out === id); const ok = r('door').n === 1 && r('door').need.planks === 4 && r('window').n === 2 && r('window').need.planks === 4 && r('fence').n === 3 && r('fence').need.planks === 2 && r('gate').n === 1 && r('gate').need.planks === 4;
  const imgs = await Promise.all(['door', 'window', 'fence', 'gate'].map(n => fetch('img/items/' + n + '.png').then(x => x.ok))); return ok && imgs.every(Boolean) ? true : JSON.stringify([ok, imgs])`);
// 2. building a door in the gap: 2 cells, facing me (front +z), closed; one door item used
C.placeDoor = await run(`g.inv.slots[0] = { id: 'door', n: 2 }; g.inv.sel = 0; P.placePiece(M.ITEMS.door, { x: h.X, y: h.Y, z: h.Z - 1, n: [0, 1, 0] });
  return id(h.X, h.Y + 1, h.Z - 1) === 'door_lc0' && id(h.X, h.Y + 2, h.Z - 1) === 'door_uc0' && g.inv.slots[0].n === 1 ? true : id(h.X, h.Y + 1, h.Z - 1) + '/' + id(h.X, h.Y + 2, h.Z - 1) + ' n' + g.inv.slots[0]?.n`);
C.doorDrawn = await run(`await wait(300); return g.pieces.map.has(W.idx(h.X, h.Y + 1, h.Z - 1)) && !g.pieces.map.has(W.idx(h.X, h.Y + 2, h.Z - 1))`);
// 3. a door needs 2 free cells: under a roof it is refused
C.doorNeedsRoom = await run(`W.set(h.X + 3, h.Y + 2, h.Z + 3, K.planks); g.inv.slots[0] = { id: 'door', n: 1 }; P.placePiece(M.ITEMS.door, { x: h.X + 3, y: h.Y, z: h.Z + 3, n: [0, 1, 0] }); const r = id(h.X + 3, h.Y + 1, h.Z + 3); W.set(h.X + 3, h.Y + 2, h.Z + 3, 0); return r === 'air' || W.get(h.X + 3, h.Y + 1, h.Z + 3) === 0 ? true : r`);
// 4. closed: nobody walks through (a body pushed at it stops); tap opens both halves; then a body walks in
C.closedBlocks = await run(`const { Body } = await import('./engine/physics/body.js'); const t = new Body({ x: W.wx(h.X), y: h.Y + 1, z: W.wx(h.Z) + .2 }); t.ground = true;
  for (let i = 0; i < 60; i++){ t.vz = -3; t.step(W, 1 / 30); } return t.z > W.wx(h.Z - 1) + .4 ? true : 'z ' + (t.z - W.wx(h.Z)).toFixed(2)`);
C.tapOpens = await run(`P.toggle({ x: h.X, y: h.Y + 2, z: h.Z - 1 }); return id(h.X, h.Y + 1, h.Z - 1) === 'door_lo0' && id(h.X, h.Y + 2, h.Z - 1) === 'door_uo0' ? true : id(h.X, h.Y + 1, h.Z - 1)`);
C.openLetsIn = await run(`const { Body } = await import('./engine/physics/body.js'); const t = new Body({ x: W.wx(h.X), y: h.Y + 1, z: W.wx(h.Z) + .2 }); t.ground = true;
  for (let i = 0; i < 60; i++){ t.vz = -3; t.step(W, 1 / 30); } return t.z < W.wx(h.Z - 2) ? true : 'z ' + (t.z - W.wx(h.Z)).toFixed(2)`);
C.swings = await run(`await wait(600); const e = g.pieces.map.get(W.idx(h.X, h.Y + 1, h.Z - 1)); return e && Math.abs(e.cur - Math.PI / 2) < .05 ? true : e && e.cur`);
// 5. it never shuts on someone standing in the doorway
C.noShutOnMe = await run(`B.x = W.wx(h.X); B.z = W.wx(h.Z - 1); B.y = h.Y + 1; P.toggle({ x: h.X, y: h.Y + 1, z: h.Z - 1 }); const r = id(h.X, h.Y + 1, h.Z - 1); B.z = W.wx(h.Z + 2); return r === 'door_lo0' ? true : r`);
C.shut = await run(`P.toggle({ x: h.X, y: h.Y + 1, z: h.Z - 1 }); return id(h.X, h.Y + 1, h.Z - 1) === 'door_lc0' && id(h.X, h.Y + 2, h.Z - 1) === 'door_uc0'`);
// 6. window in the hole; a fence line with a gate in front; fence + shut gate can't be jumped (the cell above blocks too)
C.windowFence = await run(`P.placePiece(M.ITEMS.window, { x: h.X + 1, y: h.Y + 1, z: h.Z - 1, n: [0, 1, 0] }); B.z = W.wx(h.Z + 4);
  for (const i of [-1, 1]) P.placePiece(M.ITEMS.fence, { x: h.X + i, y: h.Y, z: h.Z + 1, n: [0, 1, 0] }); P.placePiece(M.ITEMS.gate, { x: h.X, y: h.Y, z: h.Z + 1, n: [0, 1, 0] });
  return id(h.X + 1, h.Y + 2, h.Z - 1) === 'window_0' && id(h.X - 1, h.Y + 1, h.Z + 1) === 'fence' && id(h.X, h.Y + 1, h.Z + 1) === 'gate_c0' ? true : [id(h.X + 1, h.Y + 2, h.Z - 1), id(h.X - 1, h.Y + 1, h.Z + 1), id(h.X, h.Y + 1, h.Z + 1)].join()`);
C.tallFence = await run(`const H0 = W.H0, x = W.wx(h.X - 1), z = W.wx(h.Z + 1); return W.boxHits(x - .2, h.Y + 2, z - .2, x + .2, h.Y + 2.9, z + .2) && W.boxHits(W.wx(h.X) - .2, h.Y + 2, z - .2, W.wx(h.X) + .2, h.Y + 2.9, z + .2)`);
C.gateOpens = await run(`P.toggle({ x: h.X, y: h.Y + 1, z: h.Z + 1 }); const r = id(h.X, h.Y + 1, h.Z + 1); const open = !W.boxHits(W.wx(h.X) - .2, h.Y + 2, W.wx(h.Z + 1) - .2, W.wx(h.X) + .2, h.Y + 2.9, W.wx(h.Z + 1) + .2); P.toggle({ x: h.X, y: h.Y + 1, z: h.Z + 1 }); return r === 'gate_o0' && open ? true : r`);
// 7. breaking one half of a door with an axe removes both halves and drops one door
C.breakDoor = await run(`const n0 = g.drops.list.length; W.set(h.X - 3, h.Y + 1, h.Z + 3, K.door_lc2); W.set(h.X - 3, h.Y + 2, h.Z + 3, K.door_uc2);
  P.breakBlock({ x: h.X - 3, y: h.Y + 2, z: h.Z + 3 }, V.BLOCKS[K.door_uc2], true); const ids = g.drops.list.slice(n0).map(d => d.id);
  return W.get(h.X - 3, h.Y + 1, h.Z + 3) === 0 && W.get(h.X - 3, h.Y + 2, h.Z + 3) === 0 && ids.join() === 'door' ? true : ids.join() + ' ' + W.get(h.X - 3, h.Y + 1, h.Z + 3)`);
// 8. night: me inside with the door shut; a skeleton outside can't reach me, prowls to the door and knocks (door wobbles), never changes a block round the house (the trade boat far off moves on its own); I keep my hearts
C.knocks = await run(`B.x = W.wx(h.X); B.z = W.wx(h.Z - 3); B.y = h.Y + 1.05; P.safe = 0; P.shieldT = 0; const hp0 = P.hp; H.setNightMode('normal'); g.day.set(22); g.mobs.huntT = 1e9;
  const before = W.cells.slice(); const kn = []; const k0 = g.mobs.knock.bind(g.mobs); g.mobs.knock = (m, c, r) => { kn.push(c); const out = k0(m, c, r), e = g.pieces.map.get(W.idx(h.X, h.Y + 1, h.Z - 1)); if (e && e.wob > 0) wob++; return out; };   /* the door rocks at the moment of each knock */
  const m = g.mobs.makeHunter(h.X + 5, h.Z - 3, { target: g.net && g.net.on ? g.net.id : 'me' }); m.riseT = 0; let wob = 0;
  for (let i = 0; i < 70 && kn.length < 2; i++)await wait(500);
  g.mobs.knock = k0; g.mobs.kill(m); const diff = []; for (let i = 0; i < before.length; i++) if (before[i] !== W.cells[i] && Math.abs(i % W.N - h.X) <= 8 && Math.abs(Math.floor(i / W.N) % W.N - h.Z) <= 8) diff.push([i % W.N - h.X, Math.floor(i / (W.N * W.N)) - h.Y, Math.floor(i / W.N) % W.N - h.Z, V.BLOCKS[before[i]]?.id, V.BLOCKS[W.cells[i]]?.id]); const same = diff.length === 0;
  return kn.length >= 2 && kn[0].x === h.X && kn[0].z === h.Z - 1 && wob > 0 && same && P.hp === hp0 ? true : JSON.stringify({ kn: kn.length, wob, diff: diff.slice(0, 6), hp: P.hp, hp0 })`);
// 8b. no way in: after knocking it walks, hits the wall, walks, hits again somewhere else (owner 2026-12-17 "เดิน ตี เดิน ตี"), no block changes
C.siege = await run(`B.x = W.wx(h.X); B.z = W.wx(h.Z - 3); B.y = h.Y + 1.05; P.safe = 0; P.shieldT = 0; const hp0 = P.hp; H.setNightMode('normal'); g.day.set(22); g.mobs.huntT = 1e9;
  for (const o of g.mobs.list.filter(o => o.hunter)) g.mobs.kill(o);
  const before = W.cells.slice(), hits = [], b0 = g.mobs.bash.bind(g.mobs); g.mobs.bash = (m, c, r, f) => { hits.push(c.x + ',' + c.y + ',' + c.z); return b0(m, c, r, f); };
  const m = g.mobs.makeHunter(h.X - 5, h.Z + 4, { target: g.net && g.net.on ? g.net.id : 'me' }); m.riseT = 0;
  for (let i = 0; i < 90 && new Set(hits).size < 2; i++) await wait(500);
  g.mobs.bash = b0; g.mobs.kill(m); let changed = 0; for (let i = 0; i < before.length; i++) if (before[i] !== W.cells[i] && Math.abs(i % W.N - h.X) <= 8 && Math.abs(Math.floor(i / W.N) % W.N - h.Z) <= 8) changed++;
  return new Set(hits).size >= 2 && !changed && P.hp === hp0 ? true : JSON.stringify({ hits, changed, hp: P.hp })`);
// 8c. a way in (the door left open): a skeleton round the back finds it and walks in to me
C.wayIn = await run(`B.x = W.wx(h.X); B.z = W.wx(h.Z - 3); B.y = h.Y + 1.05; P.safe = 0; P.shieldT = 0; H.setNightMode('normal'); g.day.set(22); g.mobs.huntT = 1e9;
  for (const o of g.mobs.list.filter(o => o.hunter)) g.mobs.kill(o);
  W.set(h.X, h.Y + 1, h.Z - 1, K.door_lo0); W.set(h.X, h.Y + 2, h.Z - 1, K.door_uo0);
  const m = g.mobs.makeHunter(h.X + 4, h.Z - 6, { target: g.net && g.net.on ? g.net.id : 'me' }); m.riseT = 0; let best = 99, t = 0;
  for (let i = 0; i < 60 && best > 1.6; i++){ await wait(500); t += .5; P.hp = P.maxHp || P.hp; best = Math.min(best, Math.hypot(m.body.x - B.x, m.body.z - B.z)); }
  g.mobs.kill(m); W.set(h.X, h.Y + 1, h.Z - 1, K.door_lc0); W.set(h.X, h.Y + 2, h.Z - 1, K.door_uc0);
  return best <= 1.6 ? true : 'closest ' + best.toFixed(2) + ' after ' + t + ' s'`);
// 8d. it can break in (owner 2026-12-17: "everything breaks if hit long enough"): with very few hits needed, a wall block shows a crack,
//     gives way first (drops as an item), the one above goes too (even a window: it finishes its hole) and the skeleton walks in. Walls before the door. The hut is rebuilt after.
C.breaksIn = await run(`B.x = W.wx(h.X); B.z = W.wx(h.Z - 3); B.y = h.Y + 1.05; P.safe = 0; P.shieldT = 0; H.setNightMode('normal'); g.day.set(22); g.mobs.huntT = 1e9;
  for (const o of g.mobs.list.filter(o => o.hunter)) g.mobs.kill(o); const keep = W.cells.slice(), wh = TUNING.night.wallHits; TUNING.night.wallHits = 1.2;
  let cracked = 0, broke = [], drops0 = g.drops.list ? g.drops.list.length : 0; const b0 = g.mobs.breakWall.bind(g.mobs); g.mobs.breakWall = (c, b) => { broke.push(b.id); return b0(c, b); };
  const m = g.mobs.makeHunter(h.X - 5, h.Z + 4, { target: g.net && g.net.on ? g.net.id : 'me' }); m.riseT = 0; let best = 99, dropped = 0;
  for (let i = 0; i < 120 && best > 1.6; i++){ await wait(500); P.hp = P.maxHp || P.hp; if (g.mobs.cracks && g.mobs.cracks.map.size) cracked++; if (g.drops.list && g.drops.list.length > drops0) dropped = 1; best = Math.min(best, Math.hypot(m.body.x - B.x, m.body.z - B.z)); }
  g.mobs.breakWall = b0; TUNING.night.wallHits = wh; g.mobs.kill(m); for (let i = 0; i < keep.length; i++) if (W.cells[i] !== keep[i]){ const x = i % W.N, z = Math.floor(i / W.N) % W.N, y = Math.floor(i / (W.N * W.N)); W.set(x, y, z, keep[i]); }
  return cracked && broke.length >= 2 && !/door|window|gate|fence/.test(broke[0]) && best <= 1.6 && (dropped || !g.drops.list) ? true : JSON.stringify({ cracked, broke, best, dropped })`);
// 9. co-op: a friend's 'blk' of an open door shows it open here; a 'knock' rocks the door
C.coop = await run(`const n = g.net; const msg = { k: 'blk', f: 'friend', x: h.X, y: h.Y + 1, z: h.Z - 1, b: K.door_lo0 };
  const W0 = W.get(h.X, h.Y + 1, h.Z - 1); W.set(h.X, h.Y + 1, h.Z - 1, K.door_lo0); W.set(h.X, h.Y + 2, h.Z - 1, K.door_uo0); await wait(100);
  const e = g.pieces.map.get(W.idx(h.X, h.Y + 1, h.Z - 1)); const okOpen = e && e.want > 1; g.mobs.knock(null, { x: h.X, y: h.Y + 2, z: h.Z - 1 }, true); const okWob = e && e.wob > 0;
  W.set(h.X, h.Y + 1, h.Z - 1, K.door_lc0); W.set(h.X, h.Y + 2, h.Z - 1, K.door_uc0); return okOpen && okWob ? true : JSON.stringify({ okOpen, okWob })`);
// 10. saved and loaded: the world RLE keeps pieces, and a reload draws them again
C.saveLoad = await run(`const rle = W.save(); W.load(rle); await wait(300); return id(h.X, h.Y + 1, h.Z - 1) === 'door_lc0' && g.pieces.map.has(W.idx(h.X, h.Y + 1, h.Z - 1)) && g.pieces.map.has(W.idx(h.X - 1, h.Y + 1, h.Z + 1))`);
C.noErrors = errs.length === 0 || errs.slice(0, 3).join(' | ');
console.log(JSON.stringify(C, null, 1)); await b.close();
process.exit(Object.values(C).every(v => v === true) ? 0 : 1);
