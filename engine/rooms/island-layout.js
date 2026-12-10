// The home island, version 5 (96 x 96 cells), Layout A "Spoon-Tail Cove". Pure data and terrain maths: no three.js, no DOM, no file reads,
// so node can test it (tests/island-layout.test.mjs). Design: design/island-v5/island-design.md (+ island-review.md, which wins), spec
// docs/superpowers/specs/2026-12-04-home-island-v5-design.md. Cells are (x, z); north is -z. Rectangles are inclusive [x0, x1, z0, z1].
// Yaw convention as in home-island.js: 0 = +z (south), PI = north, PI / 2 = east.

// 24 x 24 tiles, each 4 x 4 cells (top left = x0, z0). ~ sea . beach g grass h hill M high rock c cliff m meadow w creek o pond
// S pier (reads as sea) Y boatyard B Beaver = bridge tile (creek) R Rabbit and Turtle F Fox N Nini I Bolt P Pip V view x wild ground, 1-5 cat stops.
const MAP = [
  '~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~....~~~~~~~~~~~~~~~',
  '~~~..hhhh..~~~~~~~~~~~~~',
  '~~.ghhMMMhh..~~~~~~~~~~~',
  '~~chxMMVMMhhg..~~~~~~~~~',
  '~.chMMMMMMhgggg...~~~~~~',
  '~.chhMMMMhhwgggghh..~~~~',
  '~.chhhMMNhhwggghhhhg.~~~',
  '~~.ghhRhhhwwggghhhhhgc~~',
  '~~.gghhhhgwgggghhhxhgc~~',
  '~~~.ggggggwgggg3ooPh.~~~',
  '~~~.ggggg2wgggggoohh.~~~',
  '~~~~.ggggwgggggggFI.~~~~',
  '~~~~.gggB=gmmmmmmgg.~~~~',
  '~~~~.gggwwgmmmmmmgg.~~~~',
  '~~~.gxggwggmmmmmmggg.~~~',
  '~~~.gggwwggmmmmmmgggg5~~',
  '~~~~..gw4ggmmmmmmggY.~~~',
  '~~~~~~wwgggmmmmmmg..~~~~',
  '~~~~~~~~...ggggg..~~~~~~',
  '~~~~~~~~~~~...1.~~~~~~~~',
  '~~~~~~~~~~~~~S~~~~~~~~~~',
  '~~~~~~~~~~~~~S~~~~~~~~~~'
];

export const LAYOUT = {
  size: 96, height: 22, ver: 4, summit: [30, 22], map: MAP,
  spawn: [54, 94], spawnFace: Math.PI,
  pier: [52, 55, 88, 95], berth: [56, 59, 89, 93], boardwalk: [[54, 55, 82, 87]],
  beachPlaza: [62, 79, 84, 92],
  meadow: [44, 67, 56, 79], forest: [18, 31, 34, 51], pond: [64, 71, 44, 51],
  bridge: { span: [36, 39, 58, 59], approaches: [[34, 35, 58, 59], [40, 41, 58, 59]] },
  hosts: {
    sing:   { plot: [18, 26, 62, 70], at: [22, 66], face: Math.PI / 2, kart: [24, 66], floor: [21, 23, 67, 69] },
    beaver: { plot: [30, 35, 55, 59], at: [33, 57], face: Math.PI / 2, floor: [33, 35, 57, 59] }
  },
  sites: { mole: [32, 35, 32, 35], pangolin: [74, 77, 52, 55], frog: [72, 75, 44, 47] },
  rabbitTurtle: { plot: [23, 29, 36, 41], arch: [26, 42] },
  yard: { slip: [75, 87, 73, 77], frame: [78, 74], dockEnd: [86, 74] },
  catPads: [[72, 94], [38, 50], [62, 46], [34, 74], [85, 70]],   // each is the centre of a protected 3 x 3 (stop 1 moved off the arrival pier onto the beach jetty, owner 2026-12-10)
  /* fishing stop 1 (owner 2026-12-10, option B, design/fishing/deck/deck.md): a timber jetty flush with the sand (deck top y 1), entered from the beach plaza
     across its whole north edge. Along its south water edge: basket stall, Fishy Cat, fish-board post, child; rows z93-94 stay clear; the child casts east. */
  jetty: { deck: [68, 73, 93, 95], stall: [69, 95], cat: [70, 95], post: [72, 95], stand: [73, 95], castRow: true },
  /* fishing stops 2-5 (owner 2026-12-10): a small 2 x 2 timber platform at the water edge, one row on the bank and one over the water, flush with the bank.
     The fish-board post stands on its land-side corner, the child on the water-side cell diagonal to it, facing open water. Index = fishing stop. */
  platforms: [null,
    { deck: [39, 40, 49, 50], post: [39, 49], stand: [40, 50] },    // creek: west bank, out over the creek
    { deck: [65, 66, 51, 52], post: [66, 52], stand: [65, 51] },    // pond: south bank, out over the pond (the north bank is under a tree)
    { deck: [31, 32, 73, 74], post: [32, 73], stand: [31, 74] },    // river mouth: east bank, out over the creek mouth
    { deck: [87, 88, 69, 70], post: [87, 69], stand: [88, 70] }],   // outer beach: out over the sea
  // turn points [x, z]; every leg is 2 cells wide (x..x+1, z..z+1). Routes stay on land: the pier deck and the dock end are built over water later.
  routes: {
    arrival:  [[54, 87], [54, 82]],
    westLeg:  [[54, 82], [42, 82], [42, 58], [34, 58]],             // over Beaver's bridge (the span cells stay water)
    forest:   [[34, 58], [30, 58], [30, 42], [26, 42]],
    loop:     [[26, 42], [22, 42], [22, 48], [30, 48], [30, 42], [26, 42]],
    longLink: [[42, 58], [42, 54], [50, 54]],
    longWay:  [[50, 54], [50, 26], [42, 26], [42, 32], [38, 32], [38, 40], [30, 40], [30, 42]],   // review fix 2: round the creek head through the hills
    lookout:  [[30, 42], [30, 34], [28, 34], [28, 30], [20, 30], [20, 24], [30, 24], [30, 22]],
    yard:     [[54, 82], [70, 82], [70, 74], [82, 74]],
    pondLink: [[70, 74], [70, 58], [62, 58], [62, 46]],
    join:     [[62, 54], [50, 54]]
  },
  // kinds in order jelly, beetle, spiky, moss, jelly: wild ground on the west shoulder, the central north, the east shelf and the east flank
  spawners: [
    { x: 16, z: 22, kind: 'jelly' }, { x: 56, z: 30, kind: 'beetle' }, { x: 74, z: 36, kind: 'spiky' },
    { x: 60, z: 36, kind: 'moss' }, { x: 74, z: 62, kind: 'jelly' }
  ]
};

const SIZE = LAYOUT.size;
const idx = (x, z) => z * SIZE + x;
const inB = (x, z) => x >= 0 && z >= 0 && x < SIZE && z < SIZE;
const inRect = (r, x, z) => x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3];
const inPlaza = (x, z) => inRect(LAYOUT.beachPlaza, x, z);
const inBoardwalk = (x, z) => LAYOUT.boardwalk.some(r => inRect(r, x, z));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// tile letter -> kind
const KIND_OF = {
  '~': 'sea', S: 'sea', '.': 'beach', 1: 'beach', 4: 'beach', 5: 'beach', Y: 'beach',
  g: 'land', x: 'land', B: 'land', F: 'land', P: 'land', 2: 'land', 3: 'land',
  h: 'hill', R: 'hill', N: 'hill', I: 'hill', M: 'rock', V: 'rock', c: 'cliff', m: 'meadow',
  w: 'creek', '=': 'creek', o: 'pond'
};
const tileChar = (x, z) => (inB(x, z) ? MAP[z >> 2][x >> 2] : '~');

const [pondStepX, pondStepZ] = [64, 46];

export function cellKind(x, z) {
  if (!inB(x, z) || inRect(LAYOUT.pier, x, z)) return 'sea';
  if (inPlaza(x, z)) return 'beach';
  if (x === pondStepX && z === pondStepZ) return 'land';
  return KIND_OF[tileChar(x, z)] || 'sea';
}
export const isWater = (x, z) => { const k = cellKind(x, z); return k === 'sea' || k === 'creek' || k === 'pond'; };

// ---- routes: the 2 x 2 blocks along every leg, and the centre-line walk used for grading ----
const SPAN = LAYOUT.bridge.span;
const inSpan = (x, z) => inRect(SPAN, x, z);
function walkRoute(pts) {
  const out = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], dx = Math.sign(x1 - x0), dz = Math.sign(z1 - z0);
    let x = x0, z = z0;
    for (;;) { const l = out[out.length - 1]; if (!l || l[0] !== x || l[1] !== z) out.push([x, z]); if (x === x1 && z === z1) break; x += dx; z += dz; }
  }
  return out;
}
// a leg is 2 cells wide across and runs its inclusive length along (the arrival leg is x54-55, z82-87); every turn and route end adds a 2 x 2
const routeRects = [];
Object.values(LAYOUT.routes).forEach(pts => {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]], vertical = a[0] === b[0];
    routeRects.push(vertical ? [a[0], a[0] + 1, Math.min(a[1], b[1]), Math.max(a[1], b[1])] : [Math.min(a[0], b[0]), Math.max(a[0], b[0]), a[1], a[1] + 1]);
  }
  pts.slice(1).forEach(([x, z]) => routeRects.push([x, x + 1, z, z + 1]));
});

// ---- protected cells: no digging, no placing ----
const wetRects = [];
for (let tz = 0; tz < MAP.length; tz++) for (let tx = 0; tx < MAP[0].length; tx++) { const k = KIND_OF[MAP[tz][tx]]; if (k === 'creek' || k === 'pond') wetRects.push([tx * 4, tx * 4 + 3, tz * 4, tz * 4 + 3]); }
const padRect = ([x, z]) => [x - 1, x + 1, z - 1, z + 1];
export const archFeet = ([x, z]) => [[x, z - 1], [x, z + 2]];
const DECKS = [LAYOUT.jetty.deck, ...LAYOUT.platforms.filter(Boolean).map(p => p.deck)];
const within = (a, b) => a[0] >= b[0] && a[1] <= b[1] && a[2] >= b[2] && a[3] <= b[3];
export const PROTECTED = [
  LAYOUT.pier, LAYOUT.berth, ...LAYOUT.boardwalk,
  ...routeRects,
  ...Object.values(LAYOUT.hosts).flatMap(h => [h.plot, h.floor]),
  ...Object.values(LAYOUT.sites), LAYOUT.rabbitTurtle.plot,
  ...archFeet(LAYOUT.rabbitTurtle.arch).map(([x, z]) => [x, x, z, z]),
  LAYOUT.bridge.span, ...LAYOUT.bridge.approaches,
  ...wetRects, LAYOUT.yard.slip, ...LAYOUT.catPads.map(padRect),
  ...DECKS   // the fishing jetty and platforms: walkable, never dug or built over (like the pier deck)
];
export const locked = (x, z) => PROTECTED.some(r => inRect(r, x, z));   // the open sea is free to build in (owner 2026-12-08); paths and key places stay protected
/* the cells protected before the fishing jetty and platforms came (2026-12-10). In a game the deck cells are locked one by one instead
   (home-island.js deckLocked): a player's build or hole from an older save stays theirs to dig, and the deck skips that cell (final review 2, I1) */
const BEFORE_DECKS = PROTECTED.filter(r => !DECKS.includes(r) && !DECKS.some(d => within(r, d)));
export const lockedBase = (x, z) => BEFORE_DECKS.some(r => inRect(r, x, z));

// ---- heights, built once ----
const N = SIZE * SIZE;
const TOP = new Uint8Array(N), PATH = new Uint8Array(N), RIPPLE = new Uint8Array(N);
const KIND = new Array(N);

(function build() {
  const [sx, sz] = LAYOUT.summit;
  const raw = new Uint8Array(N);
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    const k = cellKind(x, z); KIND[idx(x, z)] = k;
    const d = Math.abs(x - sx) + Math.abs(z - sz);
    raw[idx(x, z)] = k === 'land' || k === 'meadow' ? 5 : k === 'hill' ? clamp(10 - Math.floor(d / 7), 6, 9)
      : k === 'rock' ? clamp(17 - Math.floor(d / 3), 9, 17) : k === 'cliff' ? 8 : k === 'creek' ? 1 : k === 'pond' ? 2 : 0;
  }
  const kind = (x, z) => (inB(x, z) ? KIND[idx(x, z)] : 'sea');
  const dryHigh = k => k === 'land' || k === 'hill' || k === 'rock' || k === 'cliff';   // the kinds that get smoothed and feathered
  const touches = (x, z, pred, r = 1) => { for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if ((dx || dz) && pred(kind(x + dx, z + dz))) return true; return false; };
  const isSea = k => k === 'sea';
  const isNaturalCoast = (x, z) => !['c', 'M'].includes(tileChar(x, z));
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    const i = idx(x, z);
    if (KIND[i] === 'beach') raw[i] = inPlaza(x, z) || touches(x, z, isSea) ? 1 : touches(x, z, isSea, 2) ? 2 : 3;
  }

  // 2. smoothing: 7 x 7 box mean (outside the map and the sea count as 0), land only
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    const i = idx(x, z), k = KIND[i];
    if (!dryHigh(k)) { TOP[i] = raw[i]; continue; }
    let s = 0;
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) { const nx = x + dx, nz = z + dz; if (inB(nx, nz)) s += raw[idx(nx, nz)]; }
    TOP[i] = isNaturalCoast(x, z) && !locked(x, z) && touches(x, z, isSea) ? 1 : Math.max(k === 'cliff' ? 8 : 4, Math.round(s / 49));
  }

  // 3. feather the shore from the height of each beach cell
  const beachNearMeadow = (x, z) => KIND[idx(x, z)] === 'beach' && touches(x, z, k => k === 'meadow');
  // Chebyshev distance to the nearest beach bounds the shore band.
  const dist = new Int16Array(N).fill(-1), queue = [];
  for (let i = 0; i < N; i++) if (KIND[i] === 'beach') { dist[i] = 0; queue.push(i); }
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q], x = i % SIZE, z = (i / SIZE) | 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, nz = z + dz; if (inB(nx, nz) && dist[idx(nx, nz)] < 0) { dist[idx(nx, nz)] = dist[i] + 1; queue.push(idx(nx, nz)); } }
  }
  // Keep the pier connection one step above the low beach at the boardwalk end.
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    const i = idx(x, z);
    if (inBoardwalk(x, z)) {
      TOP[i] = 3;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, nz = z + dz;
        if (kind(nx, nz) === 'beach' && !inBoardwalk(nx, nz)) TOP[i] = Math.min(TOP[i], raw[idx(nx, nz)] + 1);
      }
    }
    else if (beachNearMeadow(x, z)) TOP[i] = 4;
  }
  {
    const [x0, x1, z0] = LAYOUT.beachPlaza;
    for (let z = z0; z <= z0 + 1; z++) for (let x = x0; x <= x1; x++) {
      if (touches(x, z, isSea)) continue;
      for (let dx = -1; dx <= 1; dx++) if (!isWater(x + dx, z - 1)) TOP[idx(x, z)] = Math.max(TOP[idx(x, z)], Math.min(3 - (z - z0), TOP[idx(x + dx, z - 1)] - 1));
    }
    // Ease the west corner into the existing beach while keeping the plaza apron flat.
    for (let dz = -1; dz <= 1; dz++) TOP[idx(x0, z0 + 2)] = Math.max(TOP[idx(x0, z0 + 2)], TOP[idx(x0 - 1, z0 + 2 + dz)] - 1);
  }
  const dryBand = (x, z) => inB(x, z) && dist[idx(x, z)] <= 3 && KIND[idx(x, z)] !== 'sea' && KIND[idx(x, z)] !== 'creek' && KIND[idx(x, z)] !== 'pond';
  const relaxBand = () => {
  for (let changed = true; changed;) {
    changed = false;
    for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
      const i = idx(x, z);
      if (!dryBand(x, z) || !dryHigh(KIND[i]) || PATH[i]) continue;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if ((!dx && !dz) || !dryBand(x + dx, z + dz)) continue;
        const lim = TOP[idx(x + dx, z + dz)] + 1;
        if (TOP[i] > lim) { TOP[i] = lim; changed = true; }
      }
    }
  }

  };
  relaxBand();

  // 4. path grading: along each route p_i = min_j(h_j + floor(|i - j| / 3)) on the feathered heights, a cut profile that never rises faster
  // than 1 per 3 cells. Where routes share a cell the lowest p wins. The span cells are skipped (they stay water); indexes keep counting over them.
  const hp = new Map();   // centre-line cell index -> graded top
  for (const [name, pts] of Object.entries(LAYOUT.routes)) {
    // Carry the yard grade through the shared pond trail entrance.
    const w = walkRoute(pts), h = w.map(([x, z], i) => (inSpan(x, z) ? null : (name === 'pondLink' && i === 0 ? hp.get(idx(x, z)) : undefined) ?? TOP[idx(x, z)]));
    for (let i = 0; i < w.length; i++) {
      if (h[i] === null) continue;
      let best = h[i];
      for (let j = 0; j < w.length; j++) if (h[j] !== null) best = Math.min(best, h[j] + Math.floor(Math.abs(i - j) / 3));
      const c = idx(w[i][0], w[i][1]);
      hp.set(c, Math.min(hp.get(c) ?? 99, best));
    }
  }
  // the cross cell of each leg cell, and the 2 x 2 at every turn and route end, take the graded value of the centre cell that owns them
  const owners = [];   // [claimed cell, owning centre cell]
  for (const pts of Object.values(LAYOUT.routes)) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const vertical = pts[i][0] === pts[i + 1][0];
      for (const [x, z] of walkRoute([pts[i], pts[i + 1]])) owners.push([vertical ? [x + 1, z] : [x, z + 1], [x, z]]);
    }
    pts.slice(1).forEach(([x, z]) => { for (const [dx, dz] of [[1, 0], [0, 1], [1, 1]]) owners.push([[x + dx, z + dz], [x, z]]); });
  }
  const claim = new Map();
  for (const [[nx, nz], [cx, cz]] of owners) {
    if (!inB(nx, nz) || inSpan(nx, nz) || inSpan(cx, cz)) continue;
    const k = KIND[idx(nx, nz)]; if (k === 'sea' || k === 'creek' || k === 'pond') continue;
    const c = idx(nx, nz); PATH[c] = 1;
    claim.set(c, Math.min(claim.has(c) ? claim.get(c) : 99, hp.get(idx(cx, cz))));
  }
  for (const [c, v] of claim) if (!hp.has(c) && KIND[c] !== 'beach' && !inBoardwalk(c % SIZE, (c / SIZE) | 0)) TOP[c] = Math.min(TOP[c], v);
  for (const [c, v] of hp) { if (KIND[c] !== 'beach' && !inBoardwalk(c % SIZE, (c / SIZE) | 0)) TOP[c] = v; PATH[c] = 1; }

  // 5. no walls beside a path: a dry cell next to a path and more than 2 above it drops to path + 2
  const next = TOP.slice();
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    const i = idx(x, z), k = KIND[i];
    if (PATH[i] || !dryHigh(k)) continue;
    let low = 99;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, nz = z + dz; if ((dx || dz) && inB(nx, nz) && PATH[idx(nx, nz)]) low = Math.min(low, TOP[idx(nx, nz)]); }
    if (low < 99 && TOP[i] > low + 2) next[i] = low + 2;
  }
  TOP.set(next);
  relaxBand();   // path cuts and path-side drops must not leave a step of 2 inside the shore band either
  // the meadow stays exactly 5, so a beach or a path side cell touching it never sits more than 1 below it (centre-line cells keep their cut profile)
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    const i = idx(x, z), k = KIND[i];
    if ((k === 'beach' || PATH[i]) && !hp.has(i) && touches(x, z, kk => kk === 'meadow')) TOP[i] = Math.max(TOP[i], 4);
  }

  // Level the plots without raising any shore band cell above its relaxed height.
  for (const r of [...Object.values(LAYOUT.sites), LAYOUT.rabbitTurtle.plot]) {
    const ids = []; let sum = 0, cap = Infinity;
    for (let z = r[2]; z <= r[3]; z++) for (let x = r[0]; x <= r[1]; x++) { const k = KIND[idx(x, z)]; if (k === 'sea' || k === 'creek' || k === 'pond') continue; ids.push(idx(x, z)); sum += TOP[idx(x, z)]; }
    for (const i of ids) if (dist[i] <= 3) cap = Math.min(cap, TOP[i]);
    const t = Math.min(cap, Math.round(sum / ids.length)); for (const i of ids) TOP[i] = t;
  }
  relaxBand();

  TOP[idx(pondStepX, pondStepZ)] = 3;   // one step from the pond bed to the trail at top 4

  // ripple sand: map tiles 4, and beach within 6 cells of the creek mouth (a creek cell that touches the sea)
  const mouth = [];
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) if (KIND[idx(x, z)] === 'creek' && touches(x, z, k => k === 'sea')) mouth.push([x, z]);
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    if (KIND[idx(x, z)] !== 'beach' || inPlaza(x, z)) continue;
    if (tileChar(x, z) === '4' || mouth.some(([mx, mz]) => Math.max(Math.abs(mx - x), Math.abs(mz - z)) <= 6)) RIPPLE[idx(x, z)] = 1;
  }
})();

export const topAt = (x, z) => (inB(x, z) ? TOP[idx(x, z)] : 0);
export const isPath = (x, z) => inB(x, z) && PATH[idx(x, z)] === 1;

export function columnAt(x, z) {
  const k = cellKind(x, z), top = topAt(x, z);
  let surface = 'grass';
  if (inPlaza(x, z)) surface = 'sand';
  else if (k === 'creek' || k === 'pond') surface = 'pebble_bed';
  else if (isPath(x, z)) surface = 'packed_trail';
  else if (k === 'rock') surface = top >= 14 ? 'shell_limestone' : 'basalt';
  else if (k === 'cliff') surface = 'basalt';
  else if (k === 'beach') surface = RIPPLE[idx(x, z)] ? 'ripple_sand' : 'chalk_sand';
  else if ((k === 'land' || k === 'hill') && inRect(LAYOUT.forest, x, z)) surface = 'moss_turf';
  else if (k === 'land' && touchesCreek(x, z)) surface = 'ochre_clay';
  return { top, surface, under: 'soil', soilDepth: 2, deep: 'stone' };   // under: 2 blocks of soil, then stone below
}
function touchesCreek(x, z) {
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if ((dx || dz) && cellKind(x + dx, z + dz) === 'creek') return true;
  return false;
}

// ---- trees: deterministic scatter on forest, hill and land cells; never on paths, protected cells, the meadow or beaches ----
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const TREE_CANOPY_RADIUS = 2;   // the lower leaf layers can fill every corner
export function treeCells(seed = 7) {
  const r = mulberry32(seed), out = [], taken = new Set();
  const spawnAt = new Set(LAYOUT.spawners.map(s => s.x + ',' + s.z));
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    const k = cellKind(x, z);
    if (k !== 'land' && k !== 'hill') continue;
    const roll = r(), hgt = 3 + Math.floor(r() * 3);   // always drawn, so the stream does not depend on the rules below
    if (isPath(x, z) || locked(x, z) || inRect(LAYOUT.meadow, x, z) || spawnAt.has(x + ',' + z)) continue;
    const p = inRect(LAYOUT.forest, x, z) ? .5 : k === 'hill' ? .08 : .05;
    if (roll >= p) continue;
    let near = false;
    for (let dz = -1; dz <= 1 && !near; dz++) for (let dx = -1; dx <= 1; dx++) if (taken.has((x + dx) + ',' + (z + dz))) { near = true; break; }
    if (near) continue;
    for (let dz = -TREE_CANOPY_RADIUS; dz <= TREE_CANOPY_RADIUS && !near; dz++) for (let dx = -TREE_CANOPY_RADIUS; dx <= TREE_CANOPY_RADIUS; dx++) if (isPath(x + dx, z + dz)) { near = true; break; }
    if (near) continue;
    taken.add(x + ',' + z); out.push([x, z, hgt]);
  }
  return out;
}

// the trees of the island: the layout's scatter minus any whose canopy (radius 2) would swallow the Trail Arch
// (and the construction sites, whose fences and boards would otherwise sit under leaves). Moved here from home-island.js (fix6) so it stays pure.
const CLEAR = [(([x, z]) => [x - 4, x + 4, z - 4, z + 5])(LAYOUT.rabbitTurtle.arch), ...Object.values(LAYOUT.sites).map(([x0, x1, z0, z1]) => [x0 - 3, x1 + 3, z0 - 3, z1 + 3])];
export const islandTrees = () => treeCells(7).filter(([x, z]) => !CLEAR.some(r => inRect(r, x, z)));
