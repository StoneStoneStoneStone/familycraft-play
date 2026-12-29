// The mine under Uncle Buffy's forge: the day's floors (owner picks 2026-12-10, design/mine/MINE-SPEC.md: D1A new layout at 00:00 Bangkok,
// D4B two terraces of four floors around one lift shaft). Pure data, no browser: every player builds the same mine from the same date.
// The room is 56 x 56. Floors are terraces, never stacked: F1 (NW quadrant) is highest, F2 (NE) 4 blocks lower, F3/F4 will take SE/SW around
// the central shaft. Each floor is 5-7 rooms joined by 2-wide tunnels (a spanning tree), walls 4 high, the top open so the camera sees in.
// F1's exit is a stair down through the shaft into F2's entry. A seed whose floor cannot be walked end to end uses the fixed fallback layout.

export const NAMES = ['air', 'stone', 'coal_ore', 'pebble_bed', 'bedrock', 'mine_rock', 'mine_floor', 'rubble'];
const COAL = 2, BED = 4, ROCK = 5, MFLOOR = 6, RUBBLE = 7;   /* dig zone A (owner 2026-12-16): hard rock everywhere, only coal pockets and rubble dig */
export const MINE = {
  size: 56, height: 20, wall: 3,   /* walls 3 high: too tall to jump, low enough for the camera to look over */
  floors: { 1: { rect: [2, 25, 2, 26], y: 14 }, 2: { rect: [30, 53, 2, 26], y: 10 } },
  shaft: [26, 29],   /* x range of the stair between F1 and F2 */
  fixedKey: 'family-1'   /* owner 2026-12-16 "Fixed, keep it": one mine the family builds up and keeps; the room builds from this key, not the date */
};

export const bangkokDate = (now = Date.now()) => new Date(now + 7 * 3600e3).toISOString().slice(0, 10);

function mulberry32(a){ return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hash(s){ let h = 2166136261; for (let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

// columns: open[x,z] = the walkable surface y (first air), or -1 for solid rock up to top[x,z]
function grid(){ const N = MINE.size, open = new Int16Array(N * N).fill(-1), top = new Int16Array(N * N);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) top[z * N + x] = x >= MINE.shaft[1] - 1 && z <= MINE.floors[2].rect[3] + 1 ? MINE.floors[2].y + MINE.wall : MINE.floors[1].y + MINE.wall;
  return { open, top, at: (x, z) => z * N + x }; }

function carveRect(G, [x0, x1, z0, z1], y){ for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) G.open[G.at(x, z)] = y; }
// a 2-wide L tunnel from a to b, first along x then along z
function tunnel(G, [ax, az], [bx, bz], y){
  const sx = Math.sign(bx - ax) || 1, sz = Math.sign(bz - az) || 1;
  for (let x = ax; x !== bx + sx; x += sx) carveRect(G, [x, x, az, az + 1], y);
  for (let z = az; z !== bz + sz; z += sz) carveRect(G, [bx, bx + 1, z, z], y);
}
const centre = r => [Math.floor((r[0] + r[1]) / 2), Math.floor((r[2] + r[3]) / 2)];
const inside = (r, x, z) => x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3];

// one floor's rooms: room 0 holds the entry, room 1 touches the exit edge, then 3-5 more where they fit
function rooms(rnd, F, entry, exit){
  const [x0, x1, z0, z1] = F.rect, inner = [x0 + 1, x1 - 1, z0 + 1, z1 - 1], list = [];
  const box = ([cx, cz], w, d) => [Math.max(inner[0], Math.min(inner[1] - w + 1, cx - (w >> 1))), 0, Math.max(inner[2], Math.min(inner[3] - d + 1, cz - (d >> 1))), 0].map((v, i, a) => i === 1 ? a[0] + w - 1 : i === 3 ? a[2] + d - 1 : v);
  list.push(box(entry, 5, 5), box(exit, 4, 4));
  const want = 5 + Math.floor(rnd() * 3);
  for (let tries = 0; list.length < want && tries < 200; tries++){
    const w = 4 + Math.floor(rnd() * 4), d = 4 + Math.floor(rnd() * 4), cx = inner[0] + Math.floor(rnd() * (inner[1] - inner[0])), cz = inner[2] + Math.floor(rnd() * (inner[3] - inner[2])), r = box([cx, cz], w, d);
    if (list.every(o => r[0] > o[1] + 1 || r[1] < o[0] - 1 || r[2] > o[3] + 1 || r[3] < o[2] - 1)) list.push(r); }
  return list;
}
// join the rooms with a spanning tree (nearest unjoined room each time)
function join(G, list, y){ const done = [0], left = list.map((_, i) => i).slice(1), edges = [];
  while (left.length){ let best = null;
    for (const a of done) for (const b of left){ const [ax, az] = centre(list[a]), [bx, bz] = centre(list[b]), d = Math.abs(ax - bx) + Math.abs(az - bz); if (!best || d < best[2]) best = [a, b, d]; }
    tunnel(G, centre(list[best[0]]), centre(list[best[1]]), y); edges.push([best[0], best[1]]); done.push(best[1]); left.splice(left.indexOf(best[1]), 1); }
  return edges; }
// the 2-wide cell pairs of tunnel(a, b), in order
function tunnelPairs([ax, az], [bx, bz]){ const out = [], sx = Math.sign(bx - ax) || 1, sz = Math.sign(bz - az) || 1;
  for (let x = ax; x !== bx + sx; x += sx) out.push([[x, az], [x, az + 1]]);
  for (let z = az; z !== bz + sz; z += sz) out.push([[bx, z], [bx + 1, z]]);
  return out; }
// rooms on the tree path from room 0 (entry) to room 1 (exit)
function mainPath(n, edges){ const nb = Array.from({ length: n }, () => []); for (const [a, b] of edges){ nb[a].push(b); nb[b].push(a); }
  const prev = new Array(n).fill(-1), q = [0], seen = new Set([0]); while (q.length){ const a = q.shift(); for (const b of nb[a]) if (!seen.has(b)){ seen.add(b); prev[b] = a; q.push(b); } }
  const on = new Set(); for (let c = 1; c !== -1; c = prev[c]) on.add(c); on.add(0); return on; }

// the fixed layout: three rooms on one straight 2-wide hall from entry to exit
function fallbackFloor(G, F, entry, exit){ const y = F.y, mid = [Math.floor((entry[0] + exit[0]) / 2), Math.floor((entry[1] + exit[1]) / 2)];
  const list = [entry, mid, exit].map(([cx, cz]) => [cx - 2, cx + 2, cz - 2, cz + 2].map((v, i) => Math.max(F.rect[i < 2 ? 0 : 2] + 1, Math.min(F.rect[i < 2 ? 1 : 3] - 1, v))));
  list.forEach(r => carveRect(G, r, y)); tunnel(G, entry, mid, y); tunnel(G, mid, exit, y); return list; }

// walls next to open floor at the floor's own level and one above: where coal shows
function wallFaces(G, F){ const out = [], N = MINE.size, [x0, x1, z0, z1] = F.rect;
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++){ if (G.open[G.at(x, z)] >= 0) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => { const nx = x + dx, nz = z + dz; return nx >= 0 && nz >= 0 && nx < N && nz < N && G.open[G.at(nx, nz)] === F.y; }))
      for (let dy = 0; dy < 2; dy++) out.push([x, F.y + dy, z]); }
  return out; }

// can the floor be walked from its entry to its exit? (steps of at most one block, on open columns)
export function reachable(L, n){
  const F = L.floors.find(f => f.n === n); if (!F) return false;
  const N = L.size, seen = new Uint8Array(N * N), q = [F.entry], key = (x, z) => z * N + x, h = (x, z) => L.surface(x, z);
  if (h(...F.entry) < 0) return false; seen[key(...F.entry)] = 1;
  while (q.length){ const [x, z] = q.pop(); if (x === F.exit[0] && z === F.exit[1]) return true;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= N || nz >= N || seen[key(nx, nz)]) continue; const a = h(x, z), b = h(nx, nz);
      if (b >= 0 && Math.abs(a - b) <= 1){ seen[key(nx, nz)] = 1; q.push([nx, nz]); } } }
  return false;
}

// the day's mine. opts: coal [per floor], bats [per floor], breakSeed (tests: wreck the tunnels so the fallback must take over)
export function mineLayout(date, floors = [1, 2], opts = {}){
  const coal = opts.coal || [10, 14], bats = opts.bats || [1, 2], seed = hash('mine:' + date);
  const build = useFallback => {
    const rnd = mulberry32(seed), G = grid(), out = [];
    const exitZ = 6 + Math.floor(rnd() * 14);   /* where the F1 -> F2 stair crosses the shaft */
    for (const n of floors){ const F = MINE.floors[n]; if (!F) continue;
      const entry = n === 1 ? [F.rect[0] + 3 + Math.floor(rnd() * 6), F.rect[2] + 3 + Math.floor(rnd() * 18)] : [F.rect[0], exitZ];
      const exit = n === 1 ? [F.rect[1], exitZ] : [F.rect[0] + 4 + Math.floor(rnd() * 16), F.rect[3]];
      const list = useFallback ? fallbackFloor(G, F, entry, exit) : rooms(rnd, F, entry, exit); let edges = [];
      if (!useFallback){ list.forEach(r => carveRect(G, r, F.y)); edges = join(G, list, F.y); }
      carveRect(G, [entry[0], entry[0] + 1, entry[1], entry[1] + 1].map((v, i) => Math.min(v, F.rect[i < 2 ? 1 : 3])), F.y);
      tunnel(G, centre(list[1]), exit, F.y); tunnel(G, centre(list[0]), entry, F.y);
      if (opts.breakSeed && !useFallback) carveRect(G, [list[0][1] + 1, F.rect[1], F.rect[2], F.rect[3]], -1);   /* cut every way out of the entry room */
      out.push({ n, rect: F.rect, y: F.y, entry, exit, rooms: list, edges, rnd });
    }
    /* the stair between F1 and F2 through the shaft: one block lower each column */
    let lift = null;
    if (floors.includes(1) && floors.includes(2)){ const a = MINE.floors[1].y, [s0, s1] = MINE.shaft; for (let x = s0; x <= s1; x++) carveRect(G, [x, x, exitZ, exitZ + 1], a - 1 - (x - s0));
      /* the lift (D5B): a landing beside the shaft on each floor, at least 4 cells from the stair, joined to the nearest room */
      /* a landing is 4 rows deep (owner 2026-12-17 QC: a 2-row nook boxed the camera in), the cage on its 2 middle rows; a rock row between it and the stair */
      const zs = []; for (let z = 5; z <= 19; z++) if (z + 2 < exitZ - 1 || z - 1 > exitZ + 2) zs.push(z); const lz = zs[Math.floor(rnd() * zs.length)];
      const land = (f, rect, door) => { carveRect(G, [...rect.slice(0, 2), lz - 1, lz + 2], f.y); const near = f.rooms.reduce((a, r) => { const c = centre(r), d = Math.abs(c[0] - door[0]) + Math.abs(c[1] - door[1]); return !a || d < a[1] ? [c, d] : a; }, null)[0]; tunnel(G, near, door, f.y); };
      land(out[0], [21, 25], [22, lz]); land(out[1], [30, 33], [31, lz]);
      lift = { z: lz, f1: { cage: [24, lz], panel: [22, lz], y: out[0].y }, f2: { cage: [30, lz], y: out[1].y } }; }
    /* rubble (dig zone A): a plug across the tunnel into each side room off the entry -> exit route; kept only if the route and the lift stay open */
    const rub = new Set(), surf = (x, z) => rub.has(x + ',' + z) ? -1 : G.open[G.at(x, z)];
    const walk = (f, a, b) => reachable({ size: MINE.size, floors: [{ ...f, entry: a, exit: b }], surface: surf }, f.n);
    const fine = f => walk(f, f.entry, f.exit) && (!lift || (f.n === 1 ? walk(f, f.entry, lift.f1.cage) && walk(f, f.entry, lift.f1.panel) : f.n !== 2 || walk(f, f.entry, lift.f2.cage)));
    for (const f of out){ f.rubble = []; f.sideRooms = []; const on = mainPath(f.rooms.length, f.edges);
      for (const [a0, b0] of f.edges){ const [a, b] = on.has(a0) ? [a0, b0] : [b0, a0]; if (!on.has(a) || on.has(b)) continue;
        const target = centre(f.rooms[b]); if (!walk(f, f.entry, target)) continue;
        for (const pair of tunnelPairs(centre(f.rooms[a]), target)){
          if (pair.some(([x, z]) => f.rooms.some(r => inside(r, x, z)) || G.open[G.at(x, z)] !== f.y)) continue;
          pair.forEach(([x, z]) => rub.add(x + ',' + z));
          if (fine(f) && !walk(f, f.entry, target)){ f.rubble.push(...pair); f.sideRooms.push(f.rooms[b]); break; }
          pair.forEach(([x, z]) => rub.delete(x + ',' + z)); } } }
    return { G, out, lift };
  };
  let fallback = false, { G, out, lift } = build(false);
  const probe = { size: MINE.size, floors: out, surface: (x, z) => G.open[G.at(x, z)] };
  if (!out.every(f => reachable(probe, f.n))){ fallback = true; ({ G, out, lift } = build(true)); }

  /* blocks: bedrock floor and shell, stone, packed pebble floor under every open column, coal on wall faces, then lanterns and bats */
  const N = MINE.size, H = MINE.height, cells = new Uint8Array(N * N * H), idx = (x, y, z) => (y * N + z) * N + x;
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++){ const o = G.open[G.at(x, z)], t = o >= 0 ? o : G.top[G.at(x, z)], shell = x === 0 || z === 0 || x === N - 1 || z === N - 1;
    for (let y = 0; y < t; y++) cells[idx(x, y, z)] = y === 0 || shell ? BED : o >= 0 && y === o - 1 ? MFLOOR : ROCK; }
  for (const f of out) for (const [x, z] of f.rubble) for (let dy = 0; dy < MINE.wall; dy++) cells[idx(x, f.y + dy, z)] = RUBBLE;
  const floorsOut = out.map((f, i) => {
    const rnd = f.rnd, faces = wallFaces(G, f);
    for (let k = 0; k < Math.min(coal[i] ?? 0, faces.length); k++){ const j = k + Math.floor(rnd() * (faces.length - k)); [faces[k], faces[j]] = [faces[j], faces[k]]; const [x, y, z] = faces[k]; cells[idx(x, y, z)] = COAL; }
    const roomCells = f.rooms.slice(1).flatMap(r => { const c = []; for (let z = r[2] + 1; z < r[3]; z++) for (let x = r[0] + 1; x < r[1]; x++) if (G.open[G.at(x, z)] === f.y) c.push([x, z]); return c; });
    const pick = () => roomCells.splice(Math.floor(rnd() * roomCells.length), 1)[0];
    const mid = f.rooms[Math.min(2, f.rooms.length - 1)];
    return { n: f.n, rect: f.rect, y: f.y, entry: f.entry, exit: f.exit, rooms: f.rooms, rubble: f.rubble, sideRooms: f.sideRooms,
      lanterns: [f.entry, centre(mid)], bats: Array.from({ length: Math.min(bats[i] ?? 0, roomCells.length) }, pick) };
  });
  return { size: N, height: H, seed, date, fallback, floors: floorsOut, lift,
    cellAt: (x, y, z) => x < 0 || z < 0 || y < 0 || x >= N || z >= N || y >= H ? 'air' : NAMES[cells[idx(x, y, z)]],
    surface: (x, z) => G.open[G.at(x, z)] };
}

// Timber frames over tunnel mouths (owner 2026-12-17: they stood too close together and oddly). A mouth is a 2-3 cell opening in a room's edge
// whose tunnel runs straight away from the room, with rock either side for the posts. Every rubble plug gets one (it marks "dig here"), then the
// lift landings, then the rest, never closer than `gap` cells to another frame or to F1's entry, at most `cap` per floor.
export function mineFrames(L, { gap = 7, cap = 4 } = {}){
  const out = [], solid = (x, z) => L.surface(x, z) < 0, at = []; for (const f of L.floors) if (f.n === 1) at.push(f.entry.map(v => v + .5));
  const far = (c, d) => [...at, ...out.map(o => [o.x, o.z])].every(([x, z]) => Math.hypot(x - c.x, z - c.z) >= d);
  for (const f of L.floors){ const rub = new Set(f.rubble.map(([x, z]) => x + ',' + z)), cand = [];
    /* each rubble plug: a frame on its open side, posts against the tunnel walls */
    for (let i = 0; i < f.rubble.length; i += 2){ const [a, b] = [f.rubble[i], f.rubble[i + 1]], along = a[1] === b[1] ? 'x' : 'z', m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      /* the frame goes on the open side whose row has rock either side of the pair, so both posts stand against rock (a plug at a room corner
         otherwise got a post floating in the room, owner 2026-12-17) */
      const lo = along === 'x' ? [Math.min(a[0], b[0]) - 1, a[1]] : [a[0], Math.min(a[1], b[1]) - 1], hi = along === 'x' ? [Math.max(a[0], b[0]) + 1, a[1]] : [a[0], Math.max(a[1], b[1]) + 1];
      const sides = [-1, 1].map(s => { const nb = c => along === 'x' ? [c[0], c[1] + s] : [c[0] + s, c[1]];
        return { s, open: [a, b].every(c => L.surface(...nb(c)) === f.y && !rub.has(nb(c).join(','))), walled: solid(...nb(lo)) && solid(...nb(hi)) }; }).filter(o => o.open);
      const pick = sides.find(o => o.walled);   /* no such side: no frame, the pale rubble marks it alone */
      if (pick) cand.push({ x: along === 'x' ? m[0] : m[0] + pick.s * .5, z: along === 'x' ? m[1] + pick.s * .5 : m[1], along, w: 2, n: f.n, y: f.y, kind: 0 }); }
    /* room mouths: a 2-3 cell opening whose tunnel runs straight away, rock either side */
    for (const r of f.rooms) for (const [a0, a1, fixed, along, dir] of [[r[0], r[1], r[2] - 1, 'x', -1], [r[0], r[1], r[3] + 1, 'x', 1], [r[2], r[3], r[0] - 1, 'z', -1], [r[2], r[3], r[1] + 1, 'z', 1]]){
      const cell = (k, o) => along === 'x' ? [k, fixed + dir * o] : [fixed + dir * o, k]; let run = [];
      const flush = () => { const ok = run.length >= 2 && run.length <= 3 && solid(...cell(run[0] - 1, 0)) && solid(...cell(run[run.length - 1] + 1, 0)) && run.every(k => L.surface(...cell(k, 1)) === f.y && !rub.has(cell(k, 0).join(',')));
        if (ok){ const mid = (run[0] + run[run.length - 1]) / 2, edge = fixed - dir * .5, c = along === 'x' ? [mid, edge] : [edge, mid];
          const lift = L.lift && Math.abs(c[1] - L.lift.z - .5) < 3 && Math.abs(c[0] - (f.n === 1 ? 22 : 32)) < 5;
          cand.push({ x: c[0], z: c[1], along, w: run.length, n: f.n, y: f.y, kind: lift ? 1 : 2 }); } run = []; };
      for (let k = a0; k <= a1 + 1; k++){ const [x, z] = cell(k, 0); if (k <= a1 && L.surface(x, z) === f.y) run.push(k); else flush(); } }
    cand.sort((a, b) => a.kind - b.kind); let n = 0;
    for (const c of cand){ if (c.kind && n >= cap) continue; if (!far(c, c.kind ? gap : 2)) continue; out.push(c); if (c.kind) n++; } }
  return out;
}
