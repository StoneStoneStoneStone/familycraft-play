// How a night skeleton gets to its player (owner 2026-12-17: "find a way in first; only when there is truly no way in, walk, hit,
// walk, hit"). A breadth-first search over the cells a skeleton can stand in: 2 free cells (it is about 1.1 blocks tall), a solid
// block under its feet that is not a fence or a shut gate (those are 1.5 tall: nobody stands on them). It steps up at most one
// block (with headroom) and drops down at most three. No three.js: node tests use it (tests/night-path.test.mjs).
//   plan(w, from, to, { maxNodes, range }) -> { path, spots, pathTo(spot), capped }
//   w: { solid(x, y, z), tall(x, y, z) }, from / to: standing cells { x, y, z }
//   path : cells from the first step to `to`, or null when there is no way in
//   spots: when there is no way: free standing cells (reachable) next to a block close to the player, each with the block it
//          would hit ({ x, y, z, wall: { x, y, z } }), nearest the player first. pathTo(spot) walks there.
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function standable(w, x, y, z){ return !w.solid(x, y, z) && !w.solid(x, y + 1, z) && w.solid(x, y - 1, z) && !w.tall(x, y - 1, z); }

/* a standing cell near (x, y, z): the cell itself, else a little below (a player in mid-jump) or above (on a half block) */
export function standCell(w, x, y, z){ for (const dy of [0, -1, -2, 1]) if (standable(w, x, y + dy, z)) return { x, y: y + dy, z }; return null; }

export function plan(w, from, to, { maxNodes = 6000, range = 28, wallR = 6 } = {}){
  const K = (x, y, z) => x + ',' + y + ',' + z, prev = new Map(), seen = [], q = [from]; prev.set(K(from.x, from.y, from.z), null);
  let found = false, capped = false;
  for (let h = 0; h < q.length; h++){ const c = q[h]; seen.push(c);
    if (c.x === to.x && c.y === to.y && c.z === to.z){ found = true; break; }
    if (seen.length >= maxNodes){ capped = true; break; }
    for (const [dx, dz] of DIRS){ const nx = c.x + dx, nz = c.z + dz;
      if (Math.abs(nx - to.x) > range || Math.abs(nz - to.z) > range) continue;
      for (const dy of [0, 1, -1, -2, -3]){ const ny = c.y + dy;
        if (dy === 1 && w.solid(c.x, c.y + 2, c.z)) continue;   /* no headroom to climb */
        if (dy < 0){ let clear = true; for (let y = ny + 1; y <= c.y + 1; y++) if (w.solid(nx, y, nz)){ clear = false; break; } if (!clear) continue; }   /* step out over the edge first */
        if (!standable(w, nx, ny, nz)) continue;
        const k = K(nx, ny, nz); if (!prev.has(k)){ prev.set(k, c); q.push({ x: nx, y: ny, z: nz }); }
        break; } } }
  const pathTo = t => { const out = []; let c = t, k = K(t.x, t.y, t.z); if (!prev.has(k)) return null;
    while (c && !(c.x === from.x && c.y === from.y && c.z === from.z)){ out.push({ x: c.x, y: c.y, z: c.z }); c = prev.get(K(c.x, c.y, c.z)); }
    return out.reverse(); };
  if (found) return { path: pathTo(to), spots: [], pathTo, capped: false };
  /* no way in: the blocks beside reachable cells, near the player, are where it hits */
  const spots = [], used = new Set();
  for (const c of seen) for (const [dx, dz] of DIRS){ const wx = c.x + dx, wz = c.z + dz;
    for (const wy of [c.y, c.y + 1]){ if (!w.solid(wx, wy, wz)) continue; const d = Math.hypot(wx - to.x, wz - to.z), k = K(wx, wy, wz);
      if (d > wallR || used.has(k)) break; used.add(k); spots.push({ x: c.x, y: c.y, z: c.z, wall: { x: wx, y: wy, z: wz }, d }); break; } }
  spots.sort((a, b) => a.d - b.d);
  return { path: null, spots, pathTo, capped }; }
