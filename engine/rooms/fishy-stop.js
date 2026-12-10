// Fishy Cat's waterside stop (owner 2026-12-10, design/fishing/ad/stall-spots.png): pure cell maths, no three.js, no DOM (node tests it).
// Along the water, in this order: stall - cat - post - child, each on its own cell, with the lane behind them left clear.
// Driven only by one fishing spot ({ stand, pad, cast, post } from home.js buildFishSpots) and an env of cell tests, so it works
// for any spot (the Sea Pier stop will move to a new fishing deck: the same rule applies there).
//   env.dry(x, z)    land the cat may stand on (not water, not the pier deck, berth, trade boat or boardwalk)
//   env.water(x, z)  open water (not the pier deck, berth or trade boat)
//   env.top(x, z)    ground height
//   env.path(x, z)   a walkway cell (never the stall or his rest spot: the lane stays clear)
//   env.keep(x, z)   a cell a prop stands on (bench, seat, lamp, pot, rail): never used
// planStop returns { stall, rest, stroll, stallFace, restFace } or null when the spot has no fitting water edge.
const cheb = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/* the yaw (three.js: 0 = +z) that turns a front (+z) away from the water next to c, snapped to the 4 grid directions */
export function faceFromWater(c, water){
  let vx = 0, vz = 0; for (const [dx, dz] of N8) if (water(c[0] + dx, c[1] + dz)){ const w = dx && dz ? .5 : 1; vx -= dx * w; vz -= dz * w; }
  if (!vx && !vz) return 0;
  return Math.abs(vx) >= Math.abs(vz) ? (vx > 0 ? Math.PI / 2 : -Math.PI / 2) : (vz > 0 ? 0 : Math.PI);
}

export function planStop(spot, env, reach = 5){
  if (!spot || !spot.stand || !spot.cast || !spot.post) return null;
  const S = spot.stand, Pp = spot.post, half = spot.pad && spot.pad[0] === S[0] && spot.pad[1] === S[1] ? 1 : 0, top0 = env.top(S[0], S[1]);
  const edge = c => N8.some(([dx, dz]) => env.water(c[0] + dx, c[1] + dz)), edge4 = c => N8.slice(0, 4).some(([dx, dz]) => env.water(c[0] + dx, c[1] + dz));
  /* a bank or shelf below the child is fine (the cat stands down by the water); never up on a rise above the child's level */
  const ok = c => env.dry(c[0], c[1]) && env.top(c[0], c[1]) <= top0 + 1.01 && !env.path(c[0], c[1]) && !env.keep(c[0], c[1])
    && cheb(c, S) > half && cheb(c, S) <= half + reach && !(c[0] === Pp[0] && c[1] === Pp[1]);
  const cells = []; for (let x = S[0] - half - reach; x <= S[0] + half + reach; x++) for (let z = S[1] - half - reach; z <= S[1] + half + reach; z++){ const c = [x, z]; if (ok(c) && edge(c)) cells.push(c); }
  if (!cells.length) return null;
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), dh = c => Math.abs(env.top(c[0], c[1]) - top0);
  /* order along the water: the farther from the child, the farther along: child - post - cat - stall. His rest spot is the edge cell nearest the post
     and the child, level with the child where possible; the stall is next to him, one step farther from both */
  const score = c => d(c, Pp) + .5 * d(c, S) + .35 * dh(c) + (edge4(c) ? 0 : .3);   /* near the post and the child; where the post's side has no water edge he takes the child's other side */
  const byScore = list => list.slice().sort((a, b) => (score(a) - score(b)) || (a[0] - b[0]) || (a[1] - b[1]));
  for (const rest of byScore(cells)){
    const far = c => d(c, S) > d(rest, S) + .2 && d(c, Pp) > d(rest, Pp) - .01;
    const stall = byScore(cells.filter(c => cheb(c, rest) === 1 && far(c) && Math.abs(env.top(c[0], c[1]) - env.top(rest[0], rest[1])) <= 1.01))[0]
      || byScore(cells.filter(c => cheb(c, rest) === 2 && far(c) && Math.abs(env.top(c[0], c[1]) - env.top(rest[0], rest[1])) <= 1.01))[0];
    if (!stall) continue;
    const stroll = byScore(cells.filter(c => cheb(c, stall) <= 2 && cheb(c, rest) >= 2 && d(c, S) > d(stall, S) && Math.abs(env.top(c[0], c[1]) - env.top(stall[0], stall[1])) <= 1.01))[0] || null;   /* a second place to stand, past his basket */
    return { stall, rest, stroll, stallFace: faceFromWater(stall, env.water), restFace: faceFromWater(rest, env.water) };
  }
  return null;
}
