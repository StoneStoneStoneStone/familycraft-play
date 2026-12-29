// A drawn fence on the half-cell lines round a rectangle of cells holds like a wall (owner 2026-12-18: the corn field fence let everyone
// walk through it). Pure: cell coordinates in (world + H0), so cell c spans c-.5 .. c+.5 and the fence of rect [x0,x1,z0,z1] stands on
// x0-.5, x1+.5, z0-.5, z1+.5. gates: rects of edge cells with no rail. (ox, oz) = where the body was last frame, (x, z) = where it wants to be.
// Returns [x, z]: unchanged, or pushed back to its own side of a rail it touched or stepped over. r = how close a body may come to a rail.
export function holdFence(ox, oz, x, z, rect, gates = [], r = .32){
  const [x0, x1, z0, z1] = rect, W = x0 - .5, E = x1 + .5, N = z0 - .5, S = z1 + .5;
  const open = (cx, cz) => gates.some(g => cx >= g[0] && cx <= g[1] && cz >= g[2] && cz <= g[3]);
  // one rail on the line at `at` (along the other axis from lo to hi). Returns the held value on this axis, or null when it does not touch.
  const rail = (o, v, along, at, lo, hi, gateAt) => {
    if (along < lo - r || along > hi + r) return null;
    const crossed = (o - at) * (v - at) < 0, near = Math.abs(v - at) < r;
    if (!crossed && !near) return null;
    if (gateAt(along)) return null;
    const side = o === at ? Math.sign(v - at) || 1 : Math.sign(o - at);
    return at + side * r;
  };
  const cellAlong = a => Math.round(a);
  let hx = rail(ox, x, z, W, N, S, a => open(x0, cellAlong(a))) ?? rail(ox, x, z, E, N, S, a => open(x1, cellAlong(a)));
  if (hx !== null) x = hx;
  const hz = rail(oz, z, x, N, W, E, a => open(cellAlong(a), z0)) ?? rail(oz, z, x, S, W, E, a => open(cellAlong(a), z1));
  if (hz !== null) z = hz;
  return [x, z];
}
