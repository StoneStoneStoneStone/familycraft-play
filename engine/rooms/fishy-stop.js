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
  const S = spot.stand, Pp = spot.post, half = spot.pad && spot.pad[0] === S[0] && spot.pad[1] === S[1] ? 1 : 0, top0 = spot.top ?? env.top(S[0], S[1]);   /* spot.top: the deck height when the child stands on a platform over the water */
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

/* ---- his round (owner 2026-12-10): two moves per island day, never at night ----
   The island day d counts up at dawn (05:00, clock.js). He moves at dawn and again at hour2 (TUNING.fishing.catMoveHour2, default 13).
   A second move hour that falls at night (before dawn or from nightFrom on) is skipped: he then moves only at dawn.
   moveAt(day, hour) gives the last move m (stop index = m % stops) and how many game hours ago it started: the same on host and guests,
   since guests take the day and the hour from the host. */
export const DAWN = 5;
export function moveAt(day, hour, { hour2 = 13, nightFrom = 19, dawn = DAWN } = {}){   /* dawn: the end of night (TUNING.fishing.nightTo), when the day turns (clock.js) */
  const d = Math.max(0, day | 0), h = ((+hour % 24) + 24) % 24, two = hour2 > dawn && hour2 < nightFrom;
  if (!two) return { m: 2 * d, ago: (h - dawn + 24) % 24, two };   /* before dawn the day has not turned yet: still the last dawn move */
  if (h >= dawn && h < hour2) return { m: 2 * d, ago: h - dawn, two };
  return { m: 2 * d + 1, ago: (h - hour2 + 24) % 24, two };
}
/* the stop for a move: (2 * day + half) % n with half 0 at dawn, 1 in the afternoon */
export const stopIndex = (day, hour, opt, n = 5) => { const { m } = moveAt(day, hour, opt); return ((m % n) + n) % n; };

/* ---- his walk between stops: the cheapest 4-way route over walkable cells, each step at most one block up or down ----
   env.walk(x, z) a cell he may cross (dry land as the island laid it, the jetty deck, a built bridge; never water, plots, the pier or a player's build)
   env.top(x, z)  its height; env.path(x, z) a walkway (cheap, so he keeps to the island's real walk routes)
   returns the cells from a to b inclusive, or null */
export function findRoute(a, b, env, N = 96){
  const key = (x, z) => z * N + x, dist = new Float64Array(N * N).fill(Infinity), from = new Int32Array(N * N).fill(-1), heap = [];
  const push = (d, i) => { heap.push([d, i]); let k = heap.length - 1; while (k){ const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length){ heap[0] = last; let k = 0; for (;;){ const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  const s = key(a[0], a[1]), t = key(b[0], b[1]); dist[s] = 0; push(0, s);
  while (heap.length){ const [d, i] = pop(); if (d > dist[i]) continue; if (i === t) break; const x = i % N, z = (i / N) | 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue; const j = key(nx, nz);
      if (j !== t && !env.walk(nx, nz)) continue; if (Math.abs(env.top(nx, nz) - env.top(x, z)) > 1.01) continue;
      const c = d + (env.path(nx, nz) ? 1 : (env.offPath ?? 2.5));   /* off the brick paths costs more: env.offPath (the Fishy Cat keeps to the paths, owner 2026-12-16) */ if (c < dist[j]){ dist[j] = c; from[j] = i; push(c, j); } } }
  if (!isFinite(dist[t])) return null; const out = []; for (let i = t; i >= 0; i = from[i]) out.unshift([i % N, (i / N) | 0]); return out;
}
/* the walk's timing: length L cells at speed v, capped at cap seconds. A long walk shows its first and last `ends` seconds at walking pace;
   the middle is covered in between (Kradok only skips it while no player can see him). Returns the distance along the route at t seconds. */
export function walkPlan(L, v, cap = 60, ends = 25){
  const full = L / Math.max(.1, v); if (full <= cap) return { dur: full, at: t => Math.min(L, Math.max(0, t) * v) };
  const e = Math.min(ends, cap / 2), mid = cap - 2 * e, a = e * v, b = L - e * v;
  return { dur: cap, at: t => t <= 0 ? 0 : t < e ? t * v : t < e + mid ? a + (b - a) * (t - e) / mid : Math.min(L, b + (t - e - mid) * v) };
}
