// Fishing stops planned from the island layout only, and the small protected ring round each stop (owner 2026-12-10, fix6).
// Pure cell maths: no three.js, no DOM (node tests it).
// Host and guests plan every stop from the layout (heights, water, walkways, the island's own trees, the deck props), never from live
// world edits, so both always put the stall and the cat on the same cells (final review 2, M1). Each stop keeps a plan and up to two
// fallbacks in a fixed order; the room takes the first whose stall and rest cells are free (a block from an older save can sit there).
// The ring: only what a stop needs. The stall, the cat's rest and stroll cells and the steps between them, the post, the child's cell,
// the cast lane out to the cast cell, and the one-cell lane behind a platform's bank row. Nobody builds or digs anew there (home.js W.lock);
// a player's block or hole already there from an older save stays theirs to dig (the same rule as the decks, final review 2 I1).
import { LAYOUT, columnAt, isWater, isPath, topAt, islandTrees } from './island-layout.js';
import { planStop } from './fishy-stop.js';

const N = LAYOUT.size, key = (x, z) => x + ',' + z, inB = (x, z) => x >= 0 && z >= 0 && x < N && z < N;
const inRect = (r, x, z) => x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3];
const TREE_GROUND = ['grass', 'moss_turf', 'ochre_clay'];   /* home-island.js TREE_GROUND: a tree only grows on these */
let shade = null;
/* the cells on or under a tree the island grows: the trunk and its canopy (radius 2, home.js tree) */
export function treeShade(){
  if (shade) return shade; shade = new Set();
  for (const [x, z] of islandTrees()) if (TREE_GROUND.includes(columnAt(x, z).surface)) for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) shade.add(key(x + dx, z + dz));
  return shade;
}
/* planStop's cell tests from the layout. blocked(x, z): decks, the pier, berth, trade boat and boardwalk; keep(x, z): a prop's cell (bench, seat, lamp, pot, rail) */
export function layoutEnv(blocked, keep = () => false){
  const sh = treeShade();
  return { dry: (x, z) => inB(x, z) && !isWater(x, z) && !blocked(x, z) && !sh.has(key(x, z)), water: (x, z) => isWater(x, z) && !blocked(x, z), top: topAt, path: isPath, keep };
}
/* the cast cell: open water ahead of the stand (the jetty: along its south row), as far as castRange allows and close to the straight line out; ties go to the
   more open water. free(x, z) is an extra test (the room skips water a player has built in); without it the cell comes from the layout alone */
export function castCell({ stand, out, castRow }, blocked, R, free = () => true){
  const [sx, sz] = stand, ceil = Math.ceil(R) + 2, wet = (x, z) => isWater(x, z) && !blocked(x, z);
  const open = (x, z) => { let n = 0; for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) if (wet(x + dx, z + dz)) n++; return n; };
  let best = null;
  for (let x = sx - ceil; x <= sx + ceil; x++) for (let z = sz - ceil; z <= sz + ceil; z++){ if (!wet(x, z) || !free(x, z)) continue;
    const dx = x - sx, dz = z - sz, d = Math.hypot(dx, dz), ahead = dx * out[0] + dz * out[1], side = Math.abs(dx * out[1] - dz * out[0]);
    if (d > R || ahead < 1 || (castRow && side)) continue; const sc = d - .6 * side, o = open(x, z);
    if (!best || sc > best.sc + 1e-6 || (Math.abs(sc - best.sc) < 1e-6 && o > best.o)) best = { x, z, sc, o }; }
  return best ? [best.x, best.z] : null;
}
/* the water cells a stop can aim at (owner 2026-12-16, aim A): open water within reach of the stand, ahead of it (inside the fan round the
   straight line out), not under a tree, not a deck. free(x, z) is the room's extra test (no water a player built in) */
export function aimCells({ stand, out }, blocked, reach, fanDeg, free = () => true){
  const [sx, sz] = stand, R = Math.ceil(reach), a0 = Math.atan2(out[0], out[1]), fan = fanDeg * Math.PI / 180, sh = treeShade(), cells = [];
  for (let x = sx - R; x <= sx + R; x++) for (let z = sz - R; z <= sz + R; z++){ const dx = x - sx, dz = z - sz, d = Math.hypot(dx, dz);
    if (d < 1 || d > reach || !isWater(x, z) || blocked(x, z) || sh.has(key(x, z)) || !free(x, z)) continue;
    let da = Math.atan2(dx, dz) - a0; da = Math.atan2(Math.sin(da), Math.cos(da)); if (Math.abs(da) > fan + .35) continue; cells.push([x, z]); }
  return cells;
}
/* a platform stop: the plan, then up to two fallbacks (each leaves out the stall and rest cells of the ones before) */
export function stopPlans(spot, env, n = 3){
  const out = [], used = new Set();
  for (let k = 0; k < n; k++){ const P = planStop(spot, { ...env, dry: (x, z) => env.dry(x, z) && !used.has(key(x, z)) }); if (!P) break;
    out.push(P); used.add(key(...P.stall)); used.add(key(...P.rest)); }
  return out;
}
/* stop 1, the beach jetty: the hand-laid line along its south edge, then one row in (the lamp stands on the south-west corner) */
export function jettyPlans(keep = () => false){
  const J = LAYOUT.jetty, f = Math.PI, P = (stall, rest) => ({ stall, rest, stroll: null, stallFace: f, restFace: f });
  return [P(J.stall.slice(), J.cat.slice()), P([J.stall[0], J.stall[1] - 1], [J.cat[0], J.cat[1] - 1]), P([J.cat[0], J.cat[1] - 1], [J.cat[0] + 1, J.cat[1] - 1])]
    .filter((p, k) => !k || ![p.stall, p.rest].some(c => keep(c[0], c[1])));
}
/* the 4-way steps from a to b over cells the cat may stand on (one block up or down), within the box round both; [] when there is none */
function steps(a, b, env){
  const x0 = Math.min(a[0], b[0]) - 1, x1 = Math.max(a[0], b[0]) + 1, z0 = Math.min(a[1], b[1]) - 1, z1 = Math.max(a[1], b[1]) + 1, from = new Map([[key(...a), null]]), q = [a];
  while (q.length){ const c = q.shift(); if (c[0] === b[0] && c[1] === b[1]){ const out = []; for (let k = key(...c); k; k = from.get(k)) out.unshift(k.split(',').map(Number)); return out; }
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const n = [c[0] + dx, c[1] + dz];
      if (from.has(key(...n)) || n[0] < x0 || n[0] > x1 || n[1] < z0 || n[1] > z1 || !env.dry(n[0], n[1]) || Math.abs(env.top(n[0], n[1]) - env.top(c[0], c[1])) > 1.01) continue;
      from.set(key(...n), key(...c)); q.push(n); } }
  return [];
}
/* the ring of one stop: a Set of 'x,z'. spot: { i, stand, post, deck, out }; P: its first plan; cast: the layout cast cell */
export function stopRing(spot, P, cast, env){
  const S = new Set(), add = c => { if (c && inB(c[0], c[1])) S.add(key(c[0], c[1])); };
  if (P){ add(P.stall); add(P.rest); add(P.stroll); if (P.stroll) steps(P.rest, P.stroll, env).forEach(add); }
  add(spot.stand); add(spot.post);
  if (cast){ const [ax, az] = spot.stand, [bx, bz] = cast, n = Math.ceil(Math.hypot(bx - ax, bz - az) * 4); for (let k = 1; k <= n; k++) add([Math.round(ax + (bx - ax) * k / n), Math.round(az + (bz - az) * k / n)]); }
  if (spot.i && spot.deck && spot.out){ const [x0, x1, z0, z1] = spot.deck;   /* the child's way on: the cells right behind the platform's bank row */
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++){ if (isWater(x, z)) continue; const c = [x - spot.out[0], z - spot.out[1]]; if (!inRect(spot.deck, c[0], c[1]) && !isWater(c[0], c[1])) add(c); } }
  return S;
}
